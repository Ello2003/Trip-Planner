import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type {
  AppState,
  FlightSegment,
  ReservationItem,
  TravelRequirementRecord,
  TravelTask,
  TravellerProfile,
  Trip,
  WalletDocument
} from '../src/types.ts';
import { defaultSeedState, migrateState } from '../src/utils/storage.ts';
import {
  parseDateKeySafe,
  addCalendarDays,
  diffCalendarDays,
  shiftWallDateTime,
  compareWallDateTimes,
  diffWallMinutes,
  buildMonthGrid,
  buildWeekDateKeys
} from '../src/utils/dateSafety.ts';
import { buildTravelCalendar } from '../src/utils/travelCalendar.ts';
import {
  NOTIFICATION_CAPABILITIES,
  defaultReminderRules,
  evaluateInAppReminders,
  classifyTaskTiming
} from '../src/utils/tasksReminders.ts';
import {
  evaluateTripReadiness,
  READINESS_LEGAL_DISCLAIMER,
  READINESS_SCORING_METHODOLOGY
} from '../src/utils/tripReadinessEngine.ts';
import {
  answerTravelQuestion,
  ASSISTANT_SAMPLE_QUESTIONS,
  generateTravelInsights
} from '../src/utils/travelAssistant.ts';
import { buildTravelDayView, selectDefaultTravelDayTrip } from '../src/utils/travelDay.ts';
import {
  generatePackingSuggestions,
  clonePackingListToTrip,
  createTemplateFromTrip,
  applyTemplateToTrip,
  PREPARATION_STAGES
} from '../src/utils/packingIntelligence.ts';
import { runGlobalSearch } from '../src/utils/globalSearch.ts';

function makeBaseTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-tokyo-2026',
    name: 'Tokyo Autumn Expedition',
    year: 2026,
    status: 'upcoming',
    isArchived: false,
    budget: 3500,
    startDate: '2026-10-12',
    endDate: '2026-10-20',
    travelers: 2,
    notes: '',
    expenses: [],
    planItems: [],
    timelineMode: 'dates',
    timelineManualOrder: false,
    research: [],
    packingList: [],
    luggageBags: [],
    outfits: [],
    hauls: [],
    loungeVisits: [],
    country: 'Japan',
    countryGuessed: false,
    homeCurrency: 'GBP',
    defaultExpenseCurrency: 'JPY',
    mapEmbedUrl: '',
    manualEstimates: [],
    hiddenSheets: [],
    sectionMapUrls: {},
    travellerIds: [],
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides
  };
}

function makeFlight(overrides: Partial<FlightSegment>): FlightSegment {
  return {
    id: 'fl-default',
    tripId: 'trip-tokyo-2026',
    airline: 'Japan Airlines',
    flightNumber: 'JL044',
    bookingReference: 'JL998K',
    departureAirport: 'London Heathrow',
    departureAirportCode: 'LHR',
    arrivalAirport: 'Tokyo Haneda',
    arrivalAirportCode: 'HND',
    departureDate: '2026-10-12',
    departureTime: '19:15',
    arrivalDate: '2026-10-13',
    arrivalTime: '17:00',
    departureTimezone: 'Europe/London',
    arrivalTimezone: 'Asia/Tokyo',
    status: 'scheduled',
    statusSource: 'manual',
    statusUpdatedAt: 1700000000000,
    statusHistory: [],
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

function makeReservation(overrides: Partial<ReservationItem>): ReservationItem {
  return {
    id: 'res-default',
    tripId: 'trip-tokyo-2026',
    category: 'accommodation',
    supplier: 'Park Hotel Tokyo',
    bookingReference: 'PHT-4410',
    status: 'confirmed',
    paymentStatus: 'paid',
    startDate: '2026-10-13',
    startTime: '15:00',
    endDate: '2026-10-20',
    endTime: '11:00',
    location: 'Shiodome, Tokyo',
    cost: 1400,
    currency: 'GBP',
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

function makeTraveller(overrides: Partial<TravellerProfile> = {}): TravellerProfile {
  return {
    id: 'trav-1',
    isPrimary: true,
    preferredName: 'Alex',
    legalTravelName: 'Alex Mercer',
    nationalities: ['British'],
    email: 'alex@example.com',
    phone: '+44 7700 900123',
    emergencyContact: {
      name: 'Sam Mercer',
      relationship: 'Partner',
      phone: '+44 7700 900456'
    },
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

function makeWalletDoc(overrides: Partial<WalletDocument>): WalletDocument {
  return {
    id: 'doc-1',
    category: 'passport',
    name: 'UK Passport',
    issuingCountry: 'United Kingdom',
    holderTravellerId: 'trav-1',
    expiryDate: '2031-08-01',
    referenceNumber: '532198765',
    tripId: 'trip-tokyo-2026',
    verificationStatus: 'verified',
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

function makeRequirement(overrides: Partial<TravelRequirementRecord> = {}): TravelRequirementRecord {
  return {
    id: 'req-jp',
    country: 'Japan',
    tripId: 'trip-tokyo-2026',
    travellerId: 'trav-1',
    visaRequirements: 'Visa-free short stay up to 90 days for UK passport holders (verify officially).',
    passportValidityRequirements: 'Valid for duration of stay.',
    entryDocumentation: 'Visit Japan Web QR',
    transitRequirements: 'None',
    drivingRequirements: 'IDP 1949 required if driving',
    insuranceConsiderations: 'Comprehensive medical cover recommended',
    localEmergencyInfo: '110 Police / 119 Ambulance',
    generalGuidance: 'Carry passport at all times.',
    verificationStatus: 'verified_official',
    createdAt: 1,
    updatedAt: 1,
    ...overrides
  };
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  const base = defaultSeedState();
  return {
    ...base,
    trips: [],
    reservations: [],
    flightSegments: [],
    transportSegments: [],
    travellers: [],
    walletDocuments: [],
    travelRequirements: [],
    loyaltyMemberships: [],
    travelInbox: [],
    travelTasks: [],
    packingTemplates: [],
    dismissedReminderIds: [],
    ...overrides
  };
}

describe('Prompt 5 — Timezone & Date-Only Safety', () => {
  it('handles calendar date-only arithmetic across month/year boundaries without UTC drift', () => {
    const parsed = parseDateKeySafe('2026-10-12');
    assert.deepEqual(parsed, { year: 2026, month: 10, day: 12 });
    assert.equal(parseDateKeySafe('2026-02-30'), null);
    assert.equal(addCalendarDays('2026-10-31', 1), '2026-11-01');
    assert.equal(addCalendarDays('2026-12-31', 1), '2027-01-01');
    assert.equal(diffCalendarDays('2026-10-20', '2026-10-12'), 8);

    const shifted = shiftWallDateTime('2026-10-12', '01:30', -180);
    assert.ok(shifted);
    assert.equal(shifted.dateKey, '2026-10-11');
    assert.equal(shifted.time, '22:30');

    assert.ok(compareWallDateTimes('2026-10-12', '09:00', '2026-10-12', '10:30') < 0);
    assert.equal(diffWallMinutes('2026-10-12', '09:00', '2026-10-12', '10:30'), 90);

    const grid = buildMonthGrid(2026, 10);
    assert.equal(grid.length, 42);
    const week = buildWeekDateKeys('2026-10-14');
    assert.equal(week.length, 7);
    assert.equal(week[0], '2026-10-12');
    assert.equal(week[6], '2026-10-18');
  });
});

describe('Journey A — Complete Trip Preparation & 12-Dimension Readiness', () => {
  it('dynamically recalculates all 12 readiness dimensions with transparent weights and mandatory separation', () => {
    const now = new Date(2026, 9, 5, 10, 0); // 2026-10-05
    const trip = makeBaseTrip();
    const emptyState = makeState({ trips: [trip] });

    const initial = evaluateTripReadiness(trip, emptyState, now);
    assert.equal(initial.dimensions.length, 12);
    assert.equal(initial.methodologyNote, READINESS_SCORING_METHODOLOGY);
    assert.equal(initial.legalDisclaimer, READINESS_LEGAL_DISCLAIMER);
    assert.ok(initial.score < 50, `Expected low initial readiness score, got ${initial.score}`);
    assert.ok(initial.warnings.length >= 4, 'Expected multiple actionable warnings on an unprepared trip');
    assert.ok(initial.mandatoryTotalCount > 0 && initial.optionalTotalCount > 0);
    assert.ok(initial.warnings.every(w => w.whatIsMissing && w.whyItMatters && w.actionLabel));

    const preparedTrip = makeBaseTrip({
      travellerIds: ['trav-1'],
      packingList: [
        { id: 'p1', category: 'Documents', name: 'Passport', qty: 1, packed: true },
        { id: 'p2', category: 'Clothing', name: 'Walking shoes', qty: 1, packed: true }
      ],
      planItems: [
        {
          id: 'plan-1',
          sheet: 'Sightseeing',
          name: 'Senso-ji Temple',
          status: 'booked',
          date: '2026-10-13',
          endDate: null,
          time: '09:30',
          dayNumber: 2,
          dayNumberEnd: null,
          location: 'Asakusa',
          links: [],
          cost: 0,
          linkedExpenseId: null,
          actualExpenseId: null,
          notes: '',
          visited: false,
          priority: 1
        }
      ],
      expenses: [
        {
          id: 'exp-1',
          description: 'Flight & Hotel',
          category: 'Flights',
          quantity: 1,
          unitCost: 1800
        }
      ]
    });

    const preparedState = makeState({
      trips: [preparedTrip],
      travellers: [makeTraveller()],
      walletDocuments: [
        makeWalletDoc({ id: 'doc-pass', category: 'passport', name: 'UK Passport', expiryDate: '2031-08-01' }),
        makeWalletDoc({ id: 'doc-ins', category: 'travel_insurance', name: 'Annual Worldwide Insurance', expiryDate: '2027-01-01' })
      ],
      travelRequirements: [makeRequirement()],
      flightSegments: [makeFlight({ id: 'fl-1', tripId: preparedTrip.id })],
      transportSegments: [
        {
          id: 'tr-1',
          tripId: preparedTrip.id,
          mode: 'private_transfer',
          operator: 'Airport Limousine',
          route: 'HND -> Shiodome',
          departurePoint: 'Haneda Terminal 3',
          arrivalPoint: 'Park Hotel Tokyo',
          departureDate: '2026-10-13',
          departureTime: '18:00',
          arrivalDate: '2026-10-13',
          arrivalTime: '18:45',
          cost: 20,
          currency: 'GBP',
          status: 'confirmed',
          createdAt: 1,
          updatedAt: 1
        }
      ],
      reservations: [
        makeReservation({ id: 'res-hotel', tripId: preparedTrip.id, category: 'accommodation' }),
        makeReservation({
          id: 'res-act',
          tripId: preparedTrip.id,
          category: 'activity',
          supplier: 'TeamLab Planets',
          bookingReference: 'TL-881',
          startDate: '2026-10-14',
          startTime: '10:00',
          endDate: '2026-10-14',
          endTime: '12:00',
          cost: 35
        })
      ],
      travelTasks: [
        {
          id: 'task-1',
          tripId: preparedTrip.id,
          title: 'Complete online check-in',
          category: 'check_in',
          priority: 'high',
          dueDate: '2026-10-11',
          completed: true,
          completedAt: 1700000001000,
          createdAt: 1,
          updatedAt: 1
        }
      ]
    });

    const ready = evaluateTripReadiness(preparedTrip, preparedState, now);
    assert.ok(ready.score > initial.score + 40, `Expected substantial readiness increase (${initial.score} -> ${ready.score})`);
    assert.equal(ready.mandatoryReadyCount, ready.mandatoryTotalCount);
    assert.equal(ready.overallState, 'ready');
  });
});

describe('Journey B — Unified Calendar Projection, Conflict Detection & Authoritative Sync', () => {
  it('projects multi-trip records, detects overlaps/tight transfers/heavy days/hotel conflicts, and stays synchronized with task edits', () => {
    const now = new Date(2026, 9, 10, 9, 0);
    const trip1 = makeBaseTrip();
    const trip2 = makeBaseTrip({
      id: 'trip-paris',
      name: 'Paris Weekend',
      startDate: '2026-11-06',
      endDate: '2026-11-08',
      country: 'France'
    });

    const task: TravelTask = {
      id: 'task-checkin',
      tripId: trip1.id,
      title: 'Confirm Shinkansen seats',
      category: 'trip_prep',
      priority: 'high',
      dueDate: '2026-10-14',
      dueTime: '09:00',
      completed: false,
      createdAt: 1,
      updatedAt: 1
    };

    const state = makeState({
      trips: [trip1, trip2],
      flightSegments: [
        makeFlight({
          id: 'fl-a',
          tripId: trip1.id,
          airline: 'BA',
          flightNumber: 'BA007',
          departureAirportCode: 'LHR',
          departureDate: '2026-10-12',
          departureTime: '09:00',
          arrivalAirportCode: 'HND',
          arrivalDate: '2026-10-12',
          arrivalTime: '14:00'
        }),
        makeFlight({
          id: 'fl-b',
          tripId: trip1.id,
          airline: 'ANA',
          flightNumber: 'NH025',
          departureAirportCode: 'HND',
          departureDate: '2026-10-12',
          departureTime: '14:30',
          arrivalAirportCode: 'ITM',
          arrivalDate: '2026-10-12',
          arrivalTime: '15:35'
        })
      ],
      reservations: [
        makeReservation({
          id: 'res-h1',
          tripId: trip1.id,
          category: 'accommodation',
          supplier: 'Hotel Granvia',
          startDate: '2026-10-12',
          startTime: '15:00',
          endDate: '2026-10-16',
          endTime: '11:00'
        }),
        makeReservation({
          id: 'res-h2',
          tripId: trip1.id,
          category: 'accommodation',
          supplier: 'Shinjuku Prince Hotel',
          startDate: '2026-10-14',
          startTime: '15:00',
          endDate: '2026-10-18',
          endTime: '11:00'
        }),
        makeReservation({
          id: 'res-act1',
          tripId: trip1.id,
          category: 'activity',
          supplier: 'TeamLab Planets',
          startDate: '2026-10-14',
          startTime: '10:00',
          endDate: '2026-10-14',
          endTime: '12:00'
        }),
        makeReservation({
          id: 'res-act2',
          tripId: trip1.id,
          category: 'activity',
          supplier: 'Sushi Dai Counter',
          startDate: '2026-10-14',
          startTime: '11:00',
          endDate: '2026-10-14',
          endTime: '12:30'
        }),
        makeReservation({
          id: 'res-act3',
          tripId: trip1.id,
          category: 'activity',
          supplier: 'Tsukiji Market Walk',
          startDate: '2026-10-14',
          startTime: '13:00',
          endDate: '2026-10-14',
          endTime: '14:30'
        }),
        makeReservation({
          id: 'res-act4',
          tripId: trip1.id,
          category: 'activity',
          supplier: 'Hamarikyu Gardens',
          startDate: '2026-10-14',
          startTime: '15:00',
          endDate: '2026-10-14',
          endTime: '16:30'
        }),
        makeReservation({
          id: 'res-act5',
          tripId: trip1.id,
          category: 'activity',
          supplier: 'Ginza Yakitori',
          startDate: '2026-10-14',
          startTime: '18:00',
          endDate: '2026-10-14',
          endTime: '20:00'
        })
      ],
      travelTasks: [task]
    });

    const calendar = buildTravelCalendar(state, 'all', now);
    const conflictKinds = new Set(calendar.conflicts.map(c => c.kind));
    assert.ok(conflictKinds.has('overlapping_events'), 'Should detect overlapping reservations');
    assert.ok(conflictKinds.has('insufficient_transfer'), 'Should detect tight 30-min flight transfer');
    assert.ok(conflictKinds.has('checkin_checkout_conflict'), 'Should detect overlapping hotel stays');
    assert.ok(conflictKinds.has('excessive_commitments'), 'Should detect heavily scheduled day');
    assert.ok(conflictKinds.has('missing_segment'), 'Should detect Paris trip missing flights/accommodation');

    // Editing authoritative task date updates the Calendar projection without creating duplicates
    const updatedState: AppState = {
      ...state,
      travelTasks: [{ ...task, dueDate: '2026-10-15' }]
    };
    const updatedCalendar = buildTravelCalendar(updatedState, 'all', now);
    const matchingTasks = updatedCalendar.events.filter(e => e.sourceType === 'task' && e.sourceId === task.id);
    assert.equal(matchingTasks.length, 1);
    assert.equal(matchingTasks[0].date, '2026-10-15');
  });

  it('honestly discloses in-app-only reminder capabilities and evaluates configurable relative rules', () => {
    const now = new Date(2026, 9, 11, 10, 0); // 2026-10-11 10:00
    assert.equal(NOTIFICATION_CAPABILITIES.inAppRemindersSupported, true);
    assert.equal(NOTIFICATION_CAPABILITIES.devicePushSupported, false);
    assert.equal(NOTIFICATION_CAPABILITIES.backgroundAlertsSupported, false);

    const trip = makeBaseTrip();
    const state = makeState({
      trips: [trip],
      flightSegments: [
        makeFlight({
          id: 'fl-next',
          tripId: trip.id,
          airline: 'BA',
          flightNumber: 'BA007',
          departureDate: '2026-10-12',
          departureTime: '09:00',
          arrivalDate: '2026-10-13',
          arrivalTime: '07:00'
        })
      ],
      travelTasks: [
        {
          id: 't-overdue',
          tripId: trip.id,
          title: 'Submit seat preference',
          category: 'trip_prep',
          priority: 'high',
          dueDate: '2026-10-09',
          completed: false,
          createdAt: 1,
          updatedAt: 1
        }
      ]
    });

    assert.equal(classifyTaskTiming(state.travelTasks[0], '2026-10-11'), 'overdue');
    const reminders = evaluateInAppReminders(state, now);
    assert.ok(reminders.length >= 2, 'Expected flight departure/check-in and task reminders');
    assert.ok(reminders.every(r => r.channel === 'in_app_only'));
    assert.ok(defaultReminderRules().length >= 8);
  });
});

describe('Journey C — Interactive Evidence-Based Travel Assistant', () => {
  it('separates Recorded Facts, Inferred Guidance, Missing Info, Uncertainty Note, and confirmation-gated task creation across sample queries', () => {
    const now = new Date(2026, 9, 10, 9, 0);
    const trip = makeBaseTrip({ travellerIds: ['trav-1'] });
    const state = makeState({
      trips: [trip],
      travellers: [makeTraveller({ id: 'trav-1', preferredName: 'Jordan', legalTravelName: 'Jordan Lee' })],
      walletDocuments: [
        makeWalletDoc({
          id: 'doc-expiring',
          holderTravellerId: 'trav-1',
          tripId: trip.id,
          category: 'passport',
          name: 'UK Passport',
          expiryDate: '2026-11-15'
        })
      ],
      flightSegments: [
        makeFlight({
          id: 'fl-1',
          tripId: trip.id,
          departureDate: '2026-10-12',
          departureTime: '19:00',
          arrivalDate: '2026-10-13',
          arrivalTime: '16:45'
        })
      ],
      reservations: [
        makeReservation({
          id: 'res-unpaid',
          tripId: trip.id,
          category: 'accommodation',
          supplier: 'Cerulean Tower',
          paymentStatus: 'part_paid',
          deadlineDate: '2026-10-11',
          cost: 1200,
          currency: 'GBP'
        })
      ]
    });

    assert.ok(ASSISTANT_SAMPLE_QUESTIONS.length >= 11);

    const prepAnswer = answerTravelQuestion('What do I need to do before my next trip?', state, trip.id, now);
    assert.ok(prepAnswer.summary.length > 0);
    assert.ok(prepAnswer.uncertaintyNote.length > 0);
    assert.ok(prepAnswer.proposedActions.some(a => a.kind === 'create_task' && a.requiresConfirmation === true));

    const docsAnswer = answerTravelQuestion('What documents are approaching expiry?', state, trip.id, now);
    assert.ok(docsAnswer.facts.some(f => f.label.includes('Passport') || f.detail.includes('2026-11-15')));

    const leaveAnswer = answerTravelQuestion('What time do I need to leave?', state, trip.id, now);
    assert.ok(leaveAnswer.facts.some(f => f.detail.includes('19:00')));
    assert.ok(leaveAnswer.inferences.length > 0, 'Departure preparation guidance must be labelled as an inference');

    const payAnswer = answerTravelQuestion('What remains to be paid?', state, trip.id, now);
    assert.ok(payAnswer.facts.some(f => f.label.includes('Cerulean Tower')));

    const deadlinesAnswer = answerTravelQuestion('What are my next three travel deadlines?', state, trip.id, now);
    assert.ok(deadlinesAnswer.facts.length >= 1);

    const insights = generateTravelInsights(state, now);
    assert.ok(insights.length >= 1);
  });
});

describe('Journey D — Travel Day Command Centre', () => {
  it('selects the active/upcoming trip and distinguishes Recorded booking facts from Estimated milestones', () => {
    const now = new Date(2026, 9, 12, 8, 0); // Departure day 2026-10-12
    const trip = makeBaseTrip({ travellerIds: ['trav-1'] });
    const state = makeState({
      trips: [trip],
      travellers: [
        makeTraveller({
          id: 'trav-1',
          preferredName: 'Taylor',
          legalTravelName: 'Taylor Reed',
          emergencyContact: {
            name: 'Morgan Reed',
            relationship: 'Spouse',
            phone: '+44 7700 900777'
          }
        })
      ],
      walletDocuments: [
        makeWalletDoc({
          id: 'doc-p1',
          holderTravellerId: 'trav-1',
          tripId: trip.id,
          category: 'passport',
          name: 'Passport',
          referenceNumber: 'AB1234567',
          expiryDate: '2030-05-01'
        })
      ],
      flightSegments: [
        makeFlight({
          id: 'fl-day',
          tripId: trip.id,
          airline: 'British Airways',
          flightNumber: 'BA007',
          bookingReference: 'PNR77K',
          departureAirportCode: 'LHR',
          departureTerminal: 'T5',
          departureDate: '2026-10-12',
          departureTime: '14:30',
          arrivalAirportCode: 'HND',
          arrivalDate: '2026-10-13',
          arrivalTime: '11:30'
        })
      ],
      reservations: [
        makeReservation({
          id: 'res-h',
          tripId: trip.id,
          category: 'accommodation',
          supplier: 'Andaz Tokyo',
          bookingReference: 'HY-1102',
          startDate: '2026-10-12',
          startTime: '15:00',
          endDate: '2026-10-20',
          endTime: '11:00',
          location: 'Toranomon Hills'
        })
      ],
      travelTasks: [
        {
          id: 'td-task',
          tripId: trip.id,
          title: 'Download offline Tokyo map',
          category: 'departure',
          priority: 'medium',
          dueDate: '2026-10-12',
          completed: false,
          createdAt: 1,
          updatedAt: 1
        }
      ]
    });

    const chosen = selectDefaultTravelDayTrip(state.trips, now);
    assert.equal(chosen?.id, trip.id);

    const model = buildTravelDayView(state, trip.id, '2026-10-12', now);
    assert.equal(model.activeDate, '2026-10-12');
    assert.ok(model.milestones.some(m => m.basis === 'recorded' && m.kind === 'departure'));
    assert.ok(model.milestones.some(m => m.basis === 'estimated' && m.kind === 'airport_station_arrival'));
    assert.ok(model.nextEvent !== null);
    assert.equal(model.relevantDocuments.length, 1);
    assert.ok(model.emergencyContacts.some(c => c.phone === '+44 7700 900777'));
    assert.equal(model.outstandingTasks.length, 1);
  });
});

describe('Journey E — Contextual Packing Suggestions, Templates & Non-Mutating Trip Copy', () => {
  it('generates unpacked suggested items, saves reusable templates, and copies to another trip without mutating source', () => {
    const tripA = makeBaseTrip({
      id: 'trip-a',
      name: 'Swiss Alps Winter',
      country: 'Switzerland',
      startDate: '2026-12-10',
      endDate: '2026-12-17',
      packingList: [
        { id: 'orig-1', category: 'Clothing', name: 'Merino base layer', qty: 2, packed: true, notes: '200gsm' }
      ]
    });
    const tripB = makeBaseTrip({
      id: 'trip-b',
      name: 'Kyoto Spring',
      country: 'Japan',
      startDate: '2027-04-02',
      endDate: '2027-04-09',
      packingList: []
    });

    const state = makeState({ trips: [tripA, tripB] });
    const suggestionRes = generatePackingSuggestions(tripA, state);
    assert.ok(suggestionRes.suggestions.length >= 8);
    assert.ok(suggestionRes.suggestions.every(s => s.isSuggested === true && s.packed === false));
    assert.ok(suggestionRes.weatherNotice.toLowerCase().includes('live weather'));

    const enrichedTripA: Trip = {
      ...tripA,
      packingList: [...tripA.packingList, ...suggestionRes.suggestions.slice(0, 3)]
    };

    // Save template from Trip A and apply to Trip B
    const template = createTemplateFromTrip(enrichedTripA, 'Winter Mountain Kit', 'Cold climate gear');
    assert.equal(template.items.length, enrichedTripA.packingList.length);
    const appliedToB = applyTemplateToTrip(template, tripB);
    assert.equal(appliedToB.length, template.items.length);
    assert.ok(appliedToB.every(i => i.packed === false));

    // Direct non-mutating copy from Trip A to Trip B
    const beforeSnapshot = JSON.stringify(enrichedTripA.packingList);
    const copiedToB = clonePackingListToTrip(enrichedTripA, tripB);
    assert.equal(copiedToB.length, enrichedTripA.packingList.length);
    assert.ok(copiedToB.every(i => i.packed === false));
    // Mutating copied list must not alter Trip A
    copiedToB[0].packed = true;
    copiedToB[0].name = 'Changed item';
    assert.equal(JSON.stringify(enrichedTripA.packingList), beforeSnapshot);
    assert.equal(enrichedTripA.packingList[0].packed, true);
    assert.equal(PREPARATION_STAGES.length, 6);
  });
});

describe('Migration Safety & Global Search Integration', () => {
  it('migrates legacy v1.28 state non-destructively and indexes tasks and packing templates in global search', () => {
    const legacy = {
      version: 11,
      trips: [makeBaseTrip({ id: 'legacy-trip-1', name: 'Lisbon 2025' })],
      categories: [],
      sheets: [],
      settings: {
        homeCurrency: 'EUR',
        showCountdownBadge: false
      }
    };

    const migrated = migrateState(legacy);
    assert.equal(migrated.trips.length, 1);
    assert.equal(migrated.trips[0].id, 'legacy-trip-1');
    assert.equal(migrated.settings.homeCurrency, 'EUR');
    assert.equal(migrated.settings.showCountdownBadge, false);
    assert.equal(migrated.settings.defaultCalendarView, 'month');
    assert.equal(migrated.settings.inAppRemindersEnabled, true);
    assert.ok(Array.isArray(migrated.travelTasks));
    assert.ok(Array.isArray(migrated.packingTemplates));
    assert.ok(Array.isArray(migrated.dismissedReminderIds));

    migrated.travelTasks.push({
      id: 't-search',
      tripId: 'legacy-trip-1',
      title: 'Renew Lisbon transit card',
      category: 'trip_prep',
      priority: 'medium',
      dueDate: '2026-09-01',
      completed: false,
      createdAt: 1,
      updatedAt: 1
    });
    migrated.packingTemplates.push({
      id: 'tpl-search',
      name: 'City Break Ultralight',
      items: [{ category: 'Clothing', name: 'Linen shirt', qty: 2 }],
      createdAt: 1,
      updatedAt: 1
    });

    const taskHits = runGlobalSearch(migrated, 'Lisbon transit');
    assert.ok(taskHits.some(r => r.kind === 'task' && r.targetDashTab === 'tasks'));

    const tplHits = runGlobalSearch(migrated, 'Ultralight');
    assert.ok(tplHits.some(r => r.kind === 'packing_template' && r.targetDashTab === 'packing'));
  });
});
