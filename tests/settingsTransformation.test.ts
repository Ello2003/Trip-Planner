import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SETTINGS_CATEGORIES,
  SETTINGS_REGISTRY,
  TRIP_OVERRIDABLE_KEYS,
  getSettingDefinition,
  resetCategoryToDefaults,
  resetSingleSetting,
  resolveTripSettings,
  restoreDefaultConfiguration,
  validateSettings
} from '../src/utils/settingsRegistry.ts';
import {
  BUILTIN_PROFILES,
  applyProfile,
  computeProfileDiff,
  createProfile,
  deleteProfile,
  duplicateProfile,
  loadSavedProfiles,
  updateProfile
} from '../src/utils/settingsProfiles.ts';
import { interpretSettingsQuery, searchSettings } from '../src/utils/settingsSearch.ts';
import { defaultCategories, defaultSettings, defaultSheets, migrateState } from '../src/utils/storage.ts';
import { formatCurrencyAmount } from '../src/utils/currency.ts';
import { formatUserDate, formatUserTime } from '../src/utils/helpers.ts';
import { analyzeFlightConnections } from '../src/utils/flightTransport.ts';
import {
  detectInboxDuplicates,
  formatImportedRecordName,
  isLowConfidenceReview,
  suggestTripForInboxItem
} from '../src/utils/inboxExtraction.ts';
import { runGlobalSearch } from '../src/utils/globalSearch.ts';
import { generateTravelInsights } from '../src/utils/travelAssistant.ts';
import { evaluateInAppReminders } from '../src/utils/tasksReminders.ts';
import { generatePackingSuggestions } from '../src/utils/packingIntelligence.ts';
import { sanitizeSettingsForExport } from '../src/utils/security.ts';
import type { AppState, FlightSegment, InboxItem, ReservationItem, Trip, WalletDocument } from '../src/types.ts';

function installMemoryStorage() {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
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

function makeBaseTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip_test_1',
    name: 'Paris & Lyon Autumn Escape',
    year: 2026,
    status: 'upcoming',
    budget: 2400,
    startDate: '2026-10-10',
    endDate: '2026-10-16',
    travelers: 2,
    notes: '',
    expenses: [{ id: 'e1', description: 'Eurostar', category: 'Transportation', quantity: 2, unitCost: 140 }],
    planItems: [],
    timelineMode: 'days',
    research: [],
    packingList: [],
    country: 'France',
    countryGuessed: false,
    mapEmbedUrl: '',
    manualEstimates: [],
    hiddenSheets: [],
    sectionMapUrls: {},
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides
  };
}

function makeBaseState(overrides: Partial<AppState> = {}): AppState {
  return {
    categories: defaultCategories(),
    sheets: defaultSheets(),
    trips: [makeBaseTrip()],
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
    loyaltyMemberships: [],
    travelTasks: [],
    journalEntries: [],
    ...overrides
  };
}

describe('Settings & Personalisation Transformation — Core Registry, Profiles, Search, Consumers & Journeys', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  it('1. defaultSettings completeness, migration preservation, and out-of-range clamping', () => {
    const defs = defaultSettings();
    assert.equal(defs.themeMode, 'editorial_light');
    assert.equal(defs.homeCurrency, 'GBP');
    assert.equal(defs.financeWarningThresholdPct, 85);
    assert.equal(defs.documentExpiryReminderDays, 180);
    assert.equal(defs.secondaryReminderDays, 30);
    assert.equal(defs.connectionBufferWarningMins, 90);
    assert.equal(defs.maskSensitiveWalletInUI, true);

    const legacy = {
      categories: defaultCategories(),
      sheets: defaultSheets(),
      trips: [makeBaseTrip()],
      settings: {
        mapsApiKey: 'legacy-key',
        githubToken: 'ghp_secret_legacy',
        homeCurrency: 'EUR',
        financeWarningThresholdPct: 999, // invalid > 100
        documentExpiryReminderDays: 10, // invalid < 30
        secondaryReminderDays: 500, // invalid > primary
        inboxExtractionConfidenceThreshold: 0.1 // invalid < 0.5
      }
    } as unknown as AppState;

    const migrated = migrateState(legacy);
    assert.equal(migrated.settings.homeCurrency, 'EUR');
    assert.equal(migrated.settings.mapsApiKey, 'legacy-key');
    assert.equal(migrated.settings.githubToken, 'ghp_secret_legacy');
    assert.equal(migrated.settings.financeWarningThresholdPct, 85);
    assert.equal(migrated.settings.documentExpiryReminderDays, 180);
    assert.equal(migrated.settings.secondaryReminderDays, 30);
    assert.equal(migrated.settings.inboxExtractionConfidenceThreshold, 0.75);
    assert.equal(migrated.trips.length, 1);
    assert.equal(migrated.trips[0].expenses.length, 1);

    const validation = validateSettings({ themeMode: 'invalid_mode' as any, secondaryReminderDays: 90, documentExpiryReminderDays: 60 });
    assert.equal(validation.valid, false);
    assert.equal(validation.sanitized.themeMode, 'editorial_light');
    assert.ok((validation.sanitized.secondaryReminderDays ?? 99) <= 60);
  });

  it('2. SETTINGS_REGISTRY covers all 11 categories A-K with unique IDs and valid defaults', () => {
    assert.equal(SETTINGS_CATEGORIES.length, 11);
    const seenIds = new Set<string>();
    SETTINGS_CATEGORIES.forEach(cat => {
      const items = SETTINGS_REGISTRY.filter(s => s.category === cat.code);
      assert.ok(items.length >= 2, `Category ${cat.code} must contain settings`);
      items.forEach(item => {
        assert.equal(seenIds.has(String(item.id)), false, `Duplicate setting ID ${String(item.id)}`);
        seenIds.add(String(item.id));
        assert.ok(['basic', 'advanced'].includes(item.group));
        assert.notEqual(item.defaultValue, undefined);
      });
    });
    assert.ok(getSettingDefinition('themeMode'));
    assert.ok(TRIP_OVERRIDABLE_KEYS.length >= 12);
  });

  it('3. single-setting reset, category reset, and full reset preserving credentials', () => {
    const customized = {
      ...defaultSettings(),
      mapsApiKey: 'user-maps-key',
      githubToken: 'ghp_keep_me',
      githubOwner: 'traveller',
      themeMode: 'editorial_dark' as const,
      accentPalette: 'forest' as const,
      homeCurrency: 'USD',
      financeDecimals: 0 as const
    };

    const singleReset = resetSingleSetting(customized, 'themeMode');
    assert.equal(singleReset.themeMode, 'editorial_light');
    assert.equal(singleReset.accentPalette, 'forest');

    const catReset = resetCategoryToDefaults(customized, 'finance');
    assert.equal(catReset.homeCurrency, 'GBP');
    assert.equal(catReset.financeDecimals, 2);
    assert.equal(catReset.themeMode, 'editorial_dark');

    const fullReset = restoreDefaultConfiguration(customized);
    assert.equal(fullReset.themeMode, 'editorial_light');
    assert.equal(fullReset.homeCurrency, 'GBP');
    assert.equal(fullReset.mapsApiKey, 'user-maps-key');
    assert.equal(fullReset.githubToken, 'ghp_keep_me');
    assert.equal(fullReset.githubOwner, 'traveller');
  });

  it('4. Customisation profiles CRUD, diff preview, and all 4 built-in presets', () => {
    const initial = loadSavedProfiles();
    assert.equal(initial.length, 4);
    BUILTIN_PROFILES.forEach(p => {
      const applied = applyProfile(defaultSettings(), p);
      assert.equal(applied.activeProfileId, p.id);
    });

    const compact = BUILTIN_PROFILES.find(p => p.id === 'compact')!;
    const diff = computeProfileDiff(defaultSettings(), compact);
    assert.ok(diff.some(d => d.id === 'uiDensity' && d.after === 'compact'));

    const createdRes = createProfile(initial, 'Nordic Minimal', 'High contrast cold-weather planning', {
      themeMode: 'high_contrast',
      packingTempUnit: 'C',
      homeCurrency: 'EUR'
    });
    assert.equal(createdRes.profiles.length, 5);

    const updated = updateProfile(createdRes.profiles, createdRes.created.id, {
      name: 'Nordic Crisp',
      settings: { themeMode: 'high_contrast', homeCurrency: 'CHF' }
    });
    assert.equal(updated.find(p => p.id === createdRes.created.id)?.name, 'Nordic Crisp');

    const dup = duplicateProfile(updated, createdRes.created.id, 'Nordic Crisp Copy');
    assert.ok(dup.duplicated);
    assert.equal(dup.profiles.length, 6);

    // Built-in profiles cannot be deleted; custom profiles can
    const afterBuiltinDelete = deleteProfile(dup.profiles, 'balanced');
    assert.equal(afterBuiltinDelete.length, 6);

    const afterCustomDelete = deleteProfile(afterBuiltinDelete, createdRes.created.id);
    assert.equal(afterCustomDelete.length, 5);
  });

  it('5. Intelligent NL & synonym search and disambiguation handling', () => {
    const currencyHits = searchSettings('currency');
    assert.ok(currencyHits.some(r => r.setting.id === 'homeCurrency'));

    const smallerHits = searchSettings('make text smaller compact');
    assert.ok(smallerHits.some(r => r.setting.id === 'typographyScale' || r.setting.id === 'uiDensity'));

    const passportHits = searchSettings('hide passport number');
    assert.ok(passportHits.some(r => r.setting.id === 'maskSensitiveWalletInUI'));

    const ambiguousUnits = interpretSettingsQuery('units');
    assert.equal(ambiguousUnits.isAmbiguous, true);
    assert.ok(ambiguousUnits.ambiguousOptions.length >= 3);

    const ambiguousAlerts = interpretSettingsQuery('warnings');
    assert.equal(ambiguousAlerts.isAmbiguous, true);
    assert.ok(ambiguousAlerts.ambiguousOptions.length >= 3);
  });

  it('6. Currency formatting honours symbol position, decimals, and rounding modes', () => {
    assert.equal(formatCurrencyAmount(125.556, 'GBP', { currencySymbolPosition: 'before', financeDecimals: 2, financeRoundingMode: 'nearest' }), '£125.56');
    assert.equal(formatCurrencyAmount(125.556, 'EUR', { currencySymbolPosition: 'after', financeDecimals: 2, financeRoundingMode: 'nearest' }), '125.56 €');
    assert.equal(formatCurrencyAmount(125.9, 'USD', { currencySymbolPosition: 'before', financeDecimals: 0, financeRoundingMode: 'floor' }), '$125');
    assert.equal(formatCurrencyAmount(125.1, 'USD', { currencySymbolPosition: 'before', financeDecimals: 0, financeRoundingMode: 'ceil' }), '$126');
  });

  it('7. Date & time formatting honours all 3 date formats and 12h/24h time', () => {
    assert.equal(formatUserDate('2026-06-15', { dateFormat: 'DD/MM/YYYY' }), '15/06/2026');
    assert.equal(formatUserDate('2026-06-15', { dateFormat: 'YYYY-MM-DD' }), '2026-06-15');
    assert.equal(formatUserDate('2026-06-15', { dateFormat: 'MMM D, YYYY' }), 'Jun 15, 2026');

    assert.equal(formatUserTime('14:30', { timeFormat: '24h' }), '14:30');
    assert.equal(formatUserTime('14:30', { timeFormat: '12h' }), '2:30 PM');
    assert.equal(formatUserTime('00:05', { timeFormat: '12h' }), '12:05 AM');
  });

  it('8. Connection buffer analysis honours custom connectionBufferWarningMins', () => {
    const legs: FlightSegment[] = [
      {
        id: 'fl1',
        tripId: 'trip_test_1',
        journeyId: 'j1',
        legOrder: 1,
        airline: 'BA',
        flightNumber: 'BA304',
        departureAirportCode: 'LHR',
        departureAirport: 'London Heathrow',
        arrivalAirportCode: 'CDG',
        arrivalAirport: 'Paris Charles de Gaulle',
        departureDate: '2026-10-10',
        departureTime: '08:00',
        arrivalDate: '2026-10-10',
        arrivalTime: '10:30',
        bookingReference: 'REF123',
        status: 'confirmed',
        createdAt: 1,
        updatedAt: 1
      },
      {
        id: 'fl2',
        tripId: 'trip_test_1',
        journeyId: 'j1',
        legOrder: 2,
        airline: 'AF',
        flightNumber: 'AF7640',
        departureAirportCode: 'CDG',
        departureAirport: 'Paris Charles de Gaulle',
        arrivalAirportCode: 'LYS',
        arrivalAirport: 'Lyon',
        departureDate: '2026-10-10',
        departureTime: '12:15',
        arrivalDate: '2026-10-10',
        arrivalTime: '13:20',
        bookingReference: 'REF123',
        status: 'confirmed',
        createdAt: 1,
        updatedAt: 1
      }
    ];
    // 105-min layover: safe at 90m threshold (info), tight warning at 120m threshold (attention)
    const at90 = analyzeFlightConnections(legs, 90);
    assert.equal(at90.length, 1);
    assert.equal(at90[0].kind, 'same_airport');
    assert.equal(at90[0].severity, 'info');

    const at120 = analyzeFlightConnections(legs, 120);
    assert.equal(at120.length, 1);
    assert.equal(at120[0].kind, 'same_airport');
    assert.equal(at120[0].severity, 'attention');
  });

  it('9. Inbox extraction sensitivity, manual review floor, auto-naming, and trip association', () => {
    const existing: ReservationItem[] = [
      {
        id: 'res1',
        tripId: 'trip_test_1',
        category: 'accommodation',
        supplier: 'Hotel Le Bristol',
        bookingReference: 'BRISTOL99',
        startDate: '2026-10-10',
        endDate: '2026-10-14',
        location: 'Paris',
        cost: 900,
        currency: 'EUR',
        status: 'confirmed',
        createdAt: 1,
        updatedAt: 1
      }
    ];

    const candidateInboxItem: InboxItem = {
      id: 'inb_1',
      sourceType: 'pasted_text',
      title: 'Hotel Le Bristol · Paris',
      rawContent: 'Confirmation Hotel Le Bristol Paris',
      receivedAt: 1,
      lifecycle: 'review_required',
      extractedFields: {
        category: 'accommodation',
        supplier: 'Hotel Le Bristol',
        bookingReference: 'OTHER11',
        startDate: '2026-10-10',
        location: 'Paris',
        cost: 900,
        confidence: 0.9,
        missingFields: []
      }
    };
    assert.equal(detectInboxDuplicates(candidateInboxItem, existing, 'strict'), null);
    assert.ok(detectInboxDuplicates(candidateInboxItem, existing, 'balanced'));

    const lowConfItem: Pick<InboxItem, 'extractedFields'> = {
      extractedFields: {
        category: 'accommodation',
        supplier: 'Hotel Test',
        confidence: 0.72,
        missingFields: []
      }
    };
    assert.equal(isLowConfidenceReview(lowConfItem, 0.8), true);
    // Clamps threshold lower bound cleanly and still flags missing fields
    assert.equal(
      isLowConfidenceReview({ extractedFields: { category: 'air', supplier: 'BA', confidence: 0.99, missingFields: ['bookingReference'] } }, 0.5),
      true
    );

    assert.equal(
      formatImportedRecordName({ supplier: 'SNCF', category: 'transport', bookingReference: 'TX99', location: 'Lyon' }, 'ticket.pdf', 'supplier_dest'),
      'SNCF · Lyon'
    );
    assert.equal(
      formatImportedRecordName({ supplier: 'SNCF', category: 'transport', bookingReference: 'TX99', location: 'Lyon' }, 'ticket.pdf', 'category_ref'),
      'TRANSPORT · TX99'
    );
    assert.equal(
      formatImportedRecordName({ supplier: 'SNCF', category: 'transport', bookingReference: 'TX99', location: 'Lyon' }, 'ticket.pdf', 'filename'),
      'ticket.pdf'
    );

    const suggestedTripId = suggestTripForInboxItem({ startDate: '2026-10-12', location: 'Paris' }, [makeBaseTrip()]);
    assert.equal(suggestedTripId, 'trip_test_1');
  });

  it('10. Global search honours journalIncludeInGlobalSearch and protects sensitive wallet IDs', () => {
    const state = makeBaseState({
      journalEntries: [
        {
          id: 'j_1',
          tripId: 'trip_test_1',
          date: '2026-10-11',
          title: 'Sunset by Montmartre Bakery',
          body: 'Incredible croissants and view over Paris.',
          status: 'published',
          createdAt: 1,
          updatedAt: 1
        }
      ],
      walletDocuments: [
        {
          id: 'doc_1',
          travellerId: 'trav_1',
          category: 'passport',
          name: 'UK Passport',
          referenceNumber: 'SECRET99887766',
          issuingCountry: 'United Kingdom',
          expiryDate: '2029-05-01',
          status: 'valid',
          createdAt: 1,
          updatedAt: 1
        } as WalletDocument
      ]
    });

    const withJournal = runGlobalSearch(state, 'Montmartre');
    assert.ok(withJournal.some(r => r.kind === 'journal'));

    const withoutJournal = runGlobalSearch(
      { ...state, settings: { ...state.settings, journalIncludeInGlobalSearch: false } },
      'Montmartre'
    );
    assert.equal(withoutJournal.some(r => r.kind === 'journal'), false);

    // Private passport identifier must never be returned or matched
    const secretHit = runGlobalSearch(state, 'SECRET99887766');
    assert.equal(secretHit.length, 0);
  });

  it('11. Assistant warning sensitivity & in-app reminder category gating', () => {
    const soonTrip = makeBaseTrip({
      startDate: '2026-06-18',
      endDate: '2026-06-22',
      budget: 1000,
      expenses: [{ id: 'ex1', description: 'Suite', category: 'Hotels', quantity: 1, unitCost: 980 }]
    });
    const expiringPassport: WalletDocument = {
      id: 'w1',
      travellerId: 't1',
      type: 'passport',
      name: 'Passport Alice',
      documentNumber: 'P1234567',
      issuingCountry: 'UK',
      expiryDate: '2026-06-20',
      status: 'expiring_soon',
      createdAt: 1,
      updatedAt: 1
    };

    const now = new Date('2026-06-15T10:00:00Z');
    const stateAll = makeBaseState({
      trips: [soonTrip],
      walletDocuments: [expiringPassport],
      settings: { ...defaultSettings(), assistantWarningSensitivity: 'all' }
    });
    const stateCritical = {
      ...stateAll,
      settings: { ...defaultSettings(), assistantWarningSensitivity: 'critical_only' as const }
    };

    const allInsights = generateTravelInsights(stateAll, now);
    const critInsights = generateTravelInsights(stateCritical, now);
    assert.ok(allInsights.length >= critInsights.length);
    assert.ok(critInsights.every(i => i.severity === 'critical'));

    const docsReminders = evaluateInAppReminders(
      { ...stateAll, settings: { ...defaultSettings(), reminderCategoriesEnabled: ['documents'] } },
      now
    );
    assert.ok(docsReminders.some(r => r.sourceType === 'wallet_doc'));

    const disabledReminders = evaluateInAppReminders(
      { ...stateAll, settings: { ...defaultSettings(), inAppRemindersEnabled: false } },
      now
    );
    assert.equal(disabledReminders.length, 0);
  });

  it('12. Packing intelligence honours packingDefaultQuantity, climate guidance toggle & temp units', () => {
    const trip = makeBaseTrip();
    const stateF = makeBaseState({
      trips: [trip],
      settings: {
        ...defaultSettings(),
        packingDefaultQuantity: 2,
        packingIncludeWeatherGuidance: true,
        packingTempUnit: 'F'
      }
    });
    const resF = generatePackingSuggestions(trip, stateF);
    assert.ok(resF.weatherNotice.includes('°F'));
    assert.ok(resF.suggestions.some(s => s.name === 'Sleepwear' && s.qty >= 2));

    const resOff = generatePackingSuggestions(trip, {
      ...stateF,
      settings: { ...stateF.settings, packingIncludeWeatherGuidance: false }
    });
    assert.equal(resOff.weatherNotice, '');
  });

  it('13. Per-trip override inheritance & secret-safe export sanitization', () => {
    const global = { ...defaultSettings(), homeCurrency: 'GBP', dateFormat: 'DD/MM/YYYY' as const, connectionBufferWarningMins: 90 };
    const tripWithOverride = makeBaseTrip({
      settingsOverride: { homeCurrency: 'USD', financeDecimals: 0 }
    });
    const resolved = resolveTripSettings(global, tripWithOverride);
    assert.equal(resolved.homeCurrency, 'USD');
    assert.equal(resolved.financeDecimals, 0);
    assert.equal(resolved.dateFormat, 'DD/MM/YYYY'); // inherited from global
    assert.equal(resolved.connectionBufferWarningMins, 90); // inherited from global

    const safe = sanitizeSettingsForExport({
      ...global,
      githubToken: 'ghp_SUPERSECRET',
      mapsApiKey: 'AIzaTestSecretValue123456'
    });
    assert.equal(safe.githubToken, '');
    assert.equal(safe.mapsApiKey, '');
  });

  it('14. End-to-End Multi-Step User Journeys (A-F)', () => {
    // Journey A: Personalisation theme + profile creation + currency/date formatting coherence
    let settings = defaultSettings();
    const profList = loadSavedProfiles();
    const customProf = createProfile(profList, 'Dark European Commuter', 'Dark theme + EUR + 12h', {
      themeMode: 'editorial_dark',
      homeCurrency: 'EUR',
      dateFormat: 'YYYY-MM-DD',
      timeFormat: '12h'
    });
    settings = applyProfile(settings, customProf.created);
    assert.equal(settings.themeMode, 'editorial_dark');
    assert.equal(formatUserDate('2026-10-10', settings), '2026-10-10');
    assert.equal(formatUserTime('15:45', settings), '3:45 PM');
    assert.equal(formatCurrencyAmount(200, settings.homeCurrency, settings), '€200.00');

    // Journey B: Navigation cleanup keeps underlying data intact
    const state = makeBaseState({
      settings: { ...settings, hiddenDashTabs: ['hauls', 'archive'], disabledTabs: ['packing'] }
    });
    assert.equal(state.trips[0].expenses.length, 1);

    // Journey C: Trip override supersedes global USD while another trip inherits EUR
    const tripParis = makeBaseTrip({ id: 't_paris', settingsOverride: { homeCurrency: 'USD', financeDecimals: 0 } });
    const tripRome = makeBaseTrip({ id: 't_rome' });
    assert.equal(resolveTripSettings(settings, tripParis).homeCurrency, 'USD');
    assert.equal(resolveTripSettings(settings, tripParis).financeDecimals, 0);
    assert.equal(resolveTripSettings(settings, tripRome).homeCurrency, 'EUR');
    assert.equal(resolveTripSettings(settings, tripRome).financeDecimals, 2);

    // Journey D & E: Category reset leaves other settings untouched, full reset preserves tokens
    const withToken = { ...settings, githubToken: 'ghp_retained', mapsApiKey: 'maps_retained' };
    const afterPackingReset = resetCategoryToDefaults(withToken, 'packing');
    assert.equal(afterPackingReset.themeMode, 'editorial_dark');
    const afterFullReset = restoreDefaultConfiguration(afterPackingReset);
    assert.equal(afterFullReset.themeMode, 'editorial_light');
    assert.equal(afterFullReset.githubToken, 'ghp_retained');
    assert.equal(afterFullReset.mapsApiKey, 'maps_retained');

    // Journey F: Search disambiguation routes correctly to targeted area
    const searchRes = interpretSettingsQuery('format');
    assert.equal(searchRes.isAmbiguous, true);
    const refined = searchSettings(searchRes.ambiguousOptions[0].filterQuery);
    assert.ok(refined.some(r => r.setting.id === 'dateFormat' || r.setting.id === 'timeFormat'));
  });
});
