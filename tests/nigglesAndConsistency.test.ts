import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeTripEstimatedTotal,
  convertTripAmount,
  formatBudgetInputValue,
  getPortfolioBudgetTotals,
  getTripBudget,
  getTripBudgetBreakdown,
  parseBudgetInput,
  resolveTripCurrency
} from '../src/utils/budget.ts';
import { buildFinanceIntelligence } from '../src/utils/financeIntelligence.ts';
import { buildTravelCalendar, resolveTripCalendarAnchorDate } from '../src/utils/travelCalendar.ts';
import { loadGlobalUi, saveGlobalUi } from '../src/utils/uiPrefs.ts';
import { countryFlag, countryFlagForTrip, formatUserDate, formatUserTime } from '../src/utils/helpers.ts';
import { defaultCategories, defaultSettings, defaultSheets } from '../src/utils/storage.ts';
import type { AppState, Trip } from '../src/types.ts';

function installMemoryStorage() {
  const store = new Map<string, string>();
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    }
  };
}

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip_santorini',
    name: 'Santorini',
    year: 2026,
    status: 'upcoming',
    budget: 4000,
    startDate: '2026-07-12',
    endDate: '2026-07-19',
    travelers: 2,
    notes: '',
    expenses: [
      { id: 'exp_1', description: 'Cave Suite Deposit', category: 'Hotel', quantity: 1, unitCost: 900 },
      { id: 'exp_2', description: 'Aegean Flights', category: 'Flight', quantity: 2, unitCost: 225 }
    ],
    planItems: [
      {
        id: 'plan_1',
        sheet: 'Activities',
        name: 'Caldera Sunset Catamaran',
        dayNumber: 2,
        date: '2026-07-13',
        time: '16:30',
        cost: 160,
        estimateQuantity: 2,
        notes: ''
      }
    ],
    timelineMode: 'days',
    research: [],
    packingList: [],
    country: 'Greece',
    countryGuessed: false,
    mapEmbedUrl: '',
    manualEstimates: [
      { id: 'est_1', sheet: 'Food', label: 'Seafood tavernas', unitCost: 120, quantity: 4 }
    ],
    hiddenSheets: [],
    sectionMapUrls: {},
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides
  };
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    categories: defaultCategories(),
    sheets: defaultSheets(),
    trips: [makeTrip()],
    trash: { trips: [], expenses: [] },
    activityLog: [],
    settings: defaultSettings(),
    reservations: [],
    travelInbox: [],
    flightSegments: [],
    transportSegments: [],
    travellers: [],
    walletDocuments: [],
    travelRequirements: [],
    loyaltyPrograms: [],
    travelTasks: [],
    packingTemplates: [],
    journalEntries: [],
    tripFeedback: [],
    savedPlaces: [],
    dismissedRows: [],
    ...overrides
  };
}

describe('Niggle One — Authoritative Trip Budget & Multi-Currency Consistency', () => {
  it('preserves existing budget values, legitimate 0 budgets, and distinguishes unset budgets', () => {
    const santorini = makeTrip({ budget: 4000 });
    assert.equal(getTripBudget(santorini), 4000);
    assert.equal(formatBudgetInputValue(santorini), '4000');

    const zeroTrip = makeTrip({ id: 'trip_edinburgh', name: 'Edinburgh', budget: 0 });
    assert.equal(getTripBudget(zeroTrip), 0);
    assert.equal(formatBudgetInputValue(zeroTrip), '0');

    const unsetTrip = makeTrip({ id: 'trip_unset', budget: undefined as unknown as number });
    assert.equal(getTripBudget(unsetTrip), null);
    assert.equal(formatBudgetInputValue(unsetTrip), '');
  });

  it('validates user-entered budgets without silently turning invalid input into 0', () => {
    assert.deepEqual(parseBudgetInput('4000'), { valid: true, value: 4000 });
    assert.deepEqual(parseBudgetInput('0.00'), { valid: true, value: 0 });
    assert.deepEqual(parseBudgetInput('0'), { valid: true, value: 0 });

    const neg = parseBudgetInput('-250');
    assert.equal(neg.valid, false);
    assert.match(neg.error || '', /negative/i);

    const alpha = parseBudgetInput('abc');
    assert.equal(alpha.valid, false);

    const blankRequired = parseBudgetInput('   ');
    assert.equal(blankRequired.valid, false);

    assert.deepEqual(parseBudgetInput('', { allowEmpty: true }), { valid: true, value: null });
  });

  it('separates confirmed actual spend from planned estimates and calculates per-person figures', () => {
    const trip = makeTrip({ budget: 4000, travelers: 2 });
    const breakdown = getTripBudgetBreakdown(trip, defaultSettings());

    // Actual spend: 900 + 2*225 = 1350
    assert.equal(breakdown.actualSpend, 1350);
    // Estimates: plan (2*160 = 320) + manual (4*120 = 480) = 800
    assert.equal(computeTripEstimatedTotal(trip), 800);
    assert.equal(breakdown.estimatedTotal, 800);

    assert.equal(breakdown.budget, 4000);
    assert.equal(breakdown.hasExplicitBudget, true);
    assert.equal(breakdown.remaining, 2650);
    assert.equal(breakdown.isOverBudget, false);
    assert.equal(breakdown.budgetPerPerson, 2000);
    assert.equal(breakdown.spentPerPerson, 675);
    assert.equal(breakdown.usedPct, 34);

    // Explicit £0.00 budget stays explicit and flags overrun accurately
    const zeroBreakdown = getTripBudgetBreakdown(
      makeTrip({
        budget: 0,
        expenses: [{ id: 'e_tea', description: 'Cream tea', category: 'Food', quantity: 1, unitCost: 24 }]
      }),
      defaultSettings()
    );
    assert.equal(zeroBreakdown.budget, 0);
    assert.equal(zeroBreakdown.hasExplicitBudget, true);
    assert.equal(zeroBreakdown.remaining, -24);
    assert.equal(zeroBreakdown.isOverBudget, true);
    assert.equal(zeroBreakdown.overBudgetBy, 24);
    assert.equal(zeroBreakdown.usedPct, null);
  });

  it('converts multi-currency trip totals consistently across KPI portfolio & finance intelligence', () => {
    const settings = { ...defaultSettings(), homeCurrency: 'GBP' };
    const eurTrip = makeTrip({
      id: 'trip_lyon',
      name: 'Lyon',
      budget: 1000,
      homeCurrency: 'EUR',
      expenses: [{ id: 'e_eur', description: 'Hotel', category: 'Hotel', quantity: 1, unitCost: 500 }],
      planItems: [],
      manualEstimates: []
    });
    const gbpTrip = makeTrip({
      id: 'trip_edinburgh',
      name: 'Edinburgh',
      budget: 500,
      homeCurrency: 'GBP',
      expenses: [{ id: 'e_gbp', description: 'Train', category: 'Transportation', quantity: 1, unitCost: 200 }],
      planItems: [],
      manualEstimates: []
    });

    assert.equal(resolveTripCurrency(eurTrip, settings), 'EUR');
    const convertedBudget = convertTripAmount(1000, eurTrip, 'GBP', settings);
    const convertedSpend = convertTripAmount(500, eurTrip, 'GBP', settings);
    assert.ok(convertedBudget > 0 && convertedBudget !== 1000);

    const portfolio = getPortfolioBudgetTotals([eurTrip, gbpTrip], settings);
    assert.equal(portfolio.currency, 'GBP');
    assert.equal(portfolio.hasMultiCurrencyTrips, true);
    assert.equal(portfolio.totalBudget, Math.round((convertedBudget + 500) * 100) / 100);
    assert.equal(portfolio.totalSpent, Math.round((convertedSpend + 200) * 100) / 100);

    const report = buildFinanceIntelligence(makeState({ trips: [eurTrip, gbpTrip], settings }));
    assert.equal(report.totals.budgeted, portfolio.totalBudget);
    assert.equal(report.totals.actualSpend, portfolio.totalSpent);
  });
});

describe('Niggle Two — Integrated In-Trip Calendar & Preference Formatting', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  it('anchors calendar to focused trip startDate or earliest scheduled trip event', () => {
    const datedTrip = makeTrip({ id: 'trip_santorini', startDate: '2026-07-12' });
    const undatedTrip = makeTrip({
      id: 'trip_undated',
      startDate: '',
      endDate: '',
      planItems: [
        { id: 'p_late', sheet: 'Activities', name: 'Museum', date: '2026-09-20', notes: '' },
        { id: 'p_early', sheet: 'Activities', name: 'Arrival Walk', date: '2026-09-14', notes: '' }
      ]
    });
    const emptyUndated = makeTrip({ id: 'trip_empty', startDate: '', endDate: '', planItems: [] });
    const state = makeState({
      trips: [datedTrip, undatedTrip, emptyUndated],
      travelTasks: [
        {
          id: 'task_1',
          tripId: 'trip_undated',
          title: 'Book ferry',
          category: 'booking',
          dueDate: '2026-09-10',
          priority: 'high',
          completed: false,
          createdAt: 1,
          updatedAt: 1
        }
      ]
    });

    assert.equal(resolveTripCalendarAnchorDate(state, 'trip_santorini', '2026-01-01'), '2026-07-12');
    assert.equal(resolveTripCalendarAnchorDate(state, 'trip_undated', '2026-01-01'), '2026-09-10');
    assert.equal(resolveTripCalendarAnchorDate(state, 'trip_empty', '2026-01-01'), '2026-01-01');
  });

  it('filters calendar events cleanly to a single trip across flights, reservations, plan items & tasks', () => {
    const t1 = makeTrip({ id: 'trip_a', name: 'Trip A' });
    const t2 = makeTrip({
      id: 'trip_b',
      name: 'Trip B',
      planItems: [{ id: 'p_b', sheet: 'Activities', name: 'Louvre', date: '2026-08-05', notes: '' }]
    });
    const state = makeState({
      trips: [t1, t2],
      flightSegments: [
        {
          id: 'flt_a',
          tripId: 'trip_a',
          airline: 'BA',
          flightNumber: 'BA632',
          departureAirport: 'Heathrow',
          departureAirportCode: 'LHR',
          arrivalAirport: 'Santorini',
          arrivalAirportCode: 'JTR',
          departureDate: '2026-07-12',
          departureTime: '08:15',
          arrivalDate: '2026-07-12',
          arrivalTime: '14:00',
          status: 'confirmed',
          createdAt: 1,
          updatedAt: 1
        }
      ],
      reservations: [
        {
          id: 'res_b',
          tripId: 'trip_b',
          category: 'accommodation',
          supplier: 'Hotel B',
          title: 'Hotel B',
          status: 'confirmed',
          paymentStatus: 'paid',
          startDate: '2026-08-05',
          endDate: '2026-08-07',
          createdAt: 1,
          updatedAt: 1
        }
      ]
    });

    const calA = buildTravelCalendar(state, 'trip_a');
    assert.ok(calA.events.length >= 2);
    assert.ok(calA.events.every(ev => ev.tripId === 'trip_a'));
  });

  it('persists active calendar workspace and Back-to-Trip return context across reloads', () => {
    saveGlobalUi({
      activeDashTab: 'calendar',
      activeTripId: null,
      calendarReturnTrip: { tripId: 'trip_santorini', tripTab: 'budget' }
    });

    const restored = loadGlobalUi();
    assert.equal(restored.activeDashTab, 'calendar');
    assert.deepEqual(restored.calendarReturnTrip, { tripId: 'trip_santorini', tripTab: 'budget' });

    saveGlobalUi({
      activeDashTab: 'trips',
      activeTripId: 'trip_santorini',
      activeTripTab: 'budget',
      calendarReturnTrip: null
    });
    const afterReturn = loadGlobalUi();
    assert.equal(afterReturn.activeTripId, 'trip_santorini');
    assert.equal(afterReturn.activeTripTab, 'budget');
    assert.equal(afterReturn.calendarReturnTrip, null);
  });

  it('formats dates and times cleanly according to global/trip Settings formats', () => {
    assert.equal(formatUserDate('2026-07-12', { dateFormat: 'DD/MM/YYYY' }), '12/07/2026');
    assert.equal(formatUserDate('2026-07-12', { dateFormat: 'YYYY-MM-DD' }), '2026-07-12');
    assert.equal(formatUserDate('2026-07-12', { dateFormat: 'MMM D, YYYY' }), 'Jul 12, 2026');
    assert.equal(formatUserTime('16:30', { timeFormat: '24h' }), '16:30');
    assert.equal(formatUserTime('16:30', { timeFormat: '12h' }), '4:30 PM');
  });
});

describe('Application-Wide Monochromatic Icon & Typography Consistency Audit', () => {
  it('removes decorative emojis and icon glyphs from UI components while keeping country flags and ratings', () => {
    const componentsDir = path.resolve(process.cwd(), 'src/components');
    const files = fs.readdirSync(componentsDir).filter(f => f.endsWith('.tsx') || f.endsWith('.ts'));
    const bannedUiGlyphs = /[🗺⚙️🔍🎒📊📝👔🛍📄🖼️📎🔄💱↺↻✕🗑📋📷🧭🗓✈🚆🏨💰📅✅✔⚠]/u;

    const offenders: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(path.join(componentsDir, file), 'utf8');
      if (bannedUiGlyphs.test(content)) {
        offenders.push(file);
      }
    }
    assert.deepEqual(offenders, [], `Found banned decorative UI emojis/glyphs in: ${offenders.join(', ')}`);

    // Country flags remain intact
    assert.equal(countryFlag('GR'), '🇬🇷');
    assert.equal(countryFlag('JP'), '🇯🇵');
    assert.equal(countryFlagForTrip(makeTrip({ country: 'Greece' })), '🇬🇷');
  });

  it('standardises Header icons without legacy colored .ico-* overrides and enables scaled typography + tabular-nums CSS', () => {
    const headerSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/Header.tsx'), 'utf8');
    assert.equal(/ico-(brass|ochre|blue|green)/.test(headerSrc), false);

    const editorialCss = fs.readFileSync(path.resolve(process.cwd(), 'src/editorial.css'), 'utf8');
    assert.match(editorialCss, /--type-scale:\s*0\.92/);
    assert.match(editorialCss, /--type-scale:\s*1\.12/);
    assert.match(editorialCss, /font-variant-numeric:\s*tabular-nums/);
    assert.match(editorialCss, /svg\.lucide/);

    const utilityCss = fs.readFileSync(path.resolve(process.cwd(), 'src/utility-bridge.css'), 'utf8');
    assert.match(utilityCss, /\.tabular-nums/);
    assert.match(utilityCss, /var\(--type-scale/);
  });
});
