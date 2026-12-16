import { SHEET_TO_CAT } from '../types.ts';
import type { AppState, AutomationRule, Category, Sheet, Settings, Trip, PlanItem, ManualEstimate, Expense, HistoryEntry } from '../types.ts';
import { uid, guessCountryFromName, emptyTripNotes } from './helpers.ts';
import { slimDocumentsForPersist } from './docStore.ts';
import { defaultReminderRules } from './tasksReminders.ts';
import { validateSettings } from './settingsRegistry.ts';

export const STORAGE_KEY = 'trips-data';
export const HISTORY_KEY = 'trips-data-history';
export const MAX_HISTORY_DAYS = 14;

export function defaultAutomationRules(): AutomationRule[] {
  return [
    {
      id: 'document_expiry_prep',
      label: 'Document expiry preparation tasks',
      description: 'Suggest renewal or verification tasks when a passport, visa, or insurance document approaches expiry or conflicts with an upcoming trip.',
      enabled: true,
      leadDays: 180
    },
    {
      id: 'missing_research_before_departure',
      label: 'Missing research before departure',
      description: 'Highlight upcoming trips with no saved destination or itinerary research items inside the lead window.',
      enabled: true,
      leadDays: 30
    },
    {
      id: 'unresolved_trip_prep',
      label: 'Unresolved trip preparation',
      description: 'Surface high-priority readiness gaps (missing bookings, unverified requirements, or incomplete packing) ahead of departure.',
      enabled: true,
      leadDays: 21
    },
    {
      id: 'budget_threshold_warning',
      label: 'Budget threshold warnings',
      description: 'Alert in-app when committed plus actual expenditure approaches or exceeds your configured budget warning threshold.',
      enabled: true
    },
    {
      id: 'travel_document_requirements',
      label: 'Travel document requirements',
      description: 'Flag upcoming international trips that have no destination entry requirements logged yet.',
      enabled: true,
      leadDays: 60
    },
    {
      id: 'post_trip_followup',
      label: 'Post-trip follow-up tasks',
      description: 'Propose retrospective, expense reconciliation, and archival check-ins after a trip end date passes.',
      enabled: true,
      leadDays: 7
    },
    {
      id: 'incomplete_journal_records',
      label: 'Incomplete journal records',
      description: 'Surface draft journal entries or completed trips with zero recorded memories so nothing is forgotten.',
      enabled: true
    }
  ];
}

export function defaultCategories(): Category[] {
  return [
    { name: 'Flights', color: '#b8874f' },
    { name: 'Hotels', color: '#35695c' },
    { name: 'Transportation', color: '#35597a' },
    { name: 'Food & Drink', color: '#a63a2e' },
    { name: 'Shopping', color: '#6a4a6e' },
    { name: 'Spends', color: '#9c5a3f' },
    { name: 'Excursions', color: '#4a8a86' },
    { name: 'Misc', color: '#8a7a3a' },
    { name: 'Other', color: '#5b6672' }
  ];
}

export function defaultSheets(): Sheet[] {
  return [
    { key: 'Hotels', color: '#35695c' },
    { key: 'Restaurants', color: '#8a7a3a' },
    { key: 'Cheap Eats', color: '#b8874f' },
    { key: 'Bars', color: '#6a4a6e' },
    { key: 'Coffee Shops', color: '#9c6b3f' },
    { key: 'Activities', color: '#35597a' },
    { key: 'Sights', color: '#4a8a86' },
    { key: 'Things To Do', color: '#9c5a3f' },
    { key: 'Transport / Transfers', color: '#5b6672' }
  ];
}

export function defaultSettings(): Settings {
  return {
    mapsApiKey: '',
    homeCurrency: 'GBP',
    githubEnabled: false,
    githubToken: '',
    githubOwner: '',
    githubRepo: '',
    githubPath: 'data.json',
    githubBranch: 'main',
    githubSha: null,
    githubLastSyncAt: null,
    tripTabOrder: ['budget', 'charts', 'plan', 'research', 'notes', 'posttrip', 'packing', 'attire', 'hauls'],
    disabledTabs: ['attire', 'hauls'],
    showHaulBadges: false,
    showAttireBadges: false,
    showLuggageBadges: false,
    showCountdownBadge: true,
    showUpNextStrip: true,
    showItineraryMap: true,
    showResearchMap: true,
    enableCurrencyConverter: true,
    defaultShowArchived: false,
    documentExpiryReminderDays: 180,
    secondaryReminderDays: 30,
    defaultCalendarView: 'month',
    defaultTaskPriority: 'medium',
    inAppRemindersEnabled: true,
    reminderRules: defaultReminderRules(),
    packingIncludeWeatherGuidance: true,
    readinessShowOptionalDimensions: true,
    assistantConfirmActions: true,
    assistantShowEvidenceDetails: true,
    financeWarningThresholdPct: 85,
    financeShowEstimatesInSummary: true,
    journalDefaultStatus: 'published',
    atlasShowResearchedDestinations: true,
    atlasShowIncompleteDataNotices: true,
    archiveIncludeCancelled: true,
    personalisationEnabled: true,
    showInferredPreferences: true,
    allowPreferenceSuggestions: true,
    maskSensitiveWalletInUI: true,
    excludePrivateDataFromSearchAndAI: true,
    showCommandCentreRecommendations: true,
    automationRules: defaultAutomationRules(),

    // Settings & Personalisation Transformation (Areas A–K)
    activeProfileId: 'balanced',
    themeMode: 'editorial_light',
    accentPalette: 'brass',
    typographyScale: 'standard',
    fontStyle: 'editorial_serif',
    uiDensity: 'comfortable',
    cardStyle: 'elevated',
    motionPreference: 'full',
    highContrastMode: false,

    dashboardLayoutPreset: 'standard',
    dashboardSectionOrder: ['hero', 'kpi', 'signals', 'intelligence', 'readiness', 'trips_grid'],
    dashboardHiddenSections: [],
    tripCardShowDates: true,
    tripCardShowCountry: true,
    tripCardShowBudgetBar: true,
    tripCardShowPerPerson: true,
    tripCardShowStatusChip: true,

    hiddenDashTabs: [],
    pinnedDashTabs: ['trips', 'calendar', 'reservations'],
    dashNavOrder: [
      'trips',
      'calendar',
      'inbox',
      'reservations',
      'itinerary',
      'flights_transport',
      'discover',
      'atlas',
      'journal',
      'archive',
      'charts',
      'tasks',
      'packing',
      'travellers',
      'wallet',
      'requirements',
      'loyalty',
      'documents',
      'assistant',
      'settings'
    ],
    sidebarBehavior: 'remember',
    defaultLandingTab: 'trips',
    enableKeyboardShortcuts: true,

    defaultTripStatus: 'upcoming',
    defaultTripTravelers: 2,
    defaultTripCategory: 'Leisure',
    customTripCategories: ['Leisure', 'City Break', 'Business', 'Family'],
    defaultTimelineMode: 'days',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '24h',
    preferredTimezone: 'Europe/London',
    connectionBufferWarningMins: 90,

    defaultReservationCategory: 'accommodation',
    customReservationCategories: ['Lounge Access', 'Car Rental', 'Fine Dining', 'Private Guide'],
    defaultReservationStatus: 'confirmed',
    reservationsDefaultSort: 'date',
    inboxExtractionConfidenceThreshold: 0.75,
    inboxDuplicateSensitivity: 'balanced',
    inboxSuggestTripAssociation: true,
    inboxAutoNamingFormat: 'supplier_dest',

    currencySymbolPosition: 'before',
    financeDecimals: 2,
    financeRoundingMode: 'nearest',
    financeShowCostBreakdownByCategory: true,
    financeShowExchangeRateSource: true,

    journalDefaultLayout: 'cards',
    journalDefaultCategories: ['Highlights', 'Food & Drink', 'Culture & Sights', 'Transit & Logistics'],
    journalShowGeoPins: true,
    notesPracticalOrder: 'standard',
    journalIncludeInGlobalSearch: true,
    journalPrivacyDefault: 'private_local',

    packingDefaultView: 'checklist',
    packingDefaultQuantity: 1,
    packingWeightUnit: 'kg',
    packingTempUnit: 'C',
    packingShowCompletionPct: true,
    packingCustomCategories: ['Clothing', 'Footwear', 'Toiletries', 'Electronics', 'Documents', 'Health'],

    assistantSuggestionMode: 'proactive',
    assistantWarningSensitivity: 'all',
    mapDistanceUnit: 'km',
    mapMarkerClustering: true,
    mapDefaultLayer: 'roadmap',

    reminderDefaultPriority: 'high',
    reminderCategoriesEnabled: ['documents', 'reservations', 'tasks', 'calendar', 'readiness'],

    autoBackupReminderDays: 14
  };
}

export function resolveExpenseCategory(name: string, categories: Category[]): string {
  return categories.some(c => c.name === name) ? name : 'Other';
}

export function estimateOwners(t: Trip, categories: Category[]) {
  const owners: {
    o: PlanItem | ManualEstimate;
    kind: 'plan' | 'manual';
    name: string;
    category: string;
    quantity: number;
    unit: number;
    visited: boolean;
  }[] = [];

  (t.planItems || []).forEach(i => {
    if (i.cost == null) return;
    owners.push({
      o: i,
      kind: 'plan',
      name: i.name,
      category: i.estimateCategory || resolveExpenseCategory(SHEET_TO_CAT[i.sheet] || 'Other', categories),
      quantity: i.estimateQuantity == null ? 1 : i.estimateQuantity,
      unit: Number(i.cost) || 0,
      visited: !!i.visited
    });
  });

  (t.manualEstimates || []).forEach(m => {
    owners.push({
      o: m,
      kind: 'manual',
      name: m.description,
      category: m.category,
      quantity: m.quantity == null ? 1 : m.quantity,
      unit: Number(m.unitCost) || 0,
      visited: false
    });
  });

  return owners;
}

export function syncActualRows(t: Trip, categories: Category[]): boolean {
  let changed = false;
  estimateOwners(t, categories).forEach(x => {
    const o = x.o as any;
    let e = o.actualExpenseId ? t.expenses.find(z => z.id === o.actualExpenseId) : null;
    if (!e && !o.actualExpenseId && o.linkedExpenseId) {
      e = t.expenses.find(z => z.id === o.linkedExpenseId);
    }
    if (!e) {
      if (o.actualExpenseId || o.actualSkipped) return;
      const qty = Math.max(0, Number(x.quantity) || 0);
      const newExp: Expense = {
        id: uid('exp'),
        description: x.name,
        category: x.category,
        quantity: qty,
        unitCost: x.visited ? x.unit : null
      };
      t.expenses.push(newExp);
      o.actualExpenseId = newExp.id;
      changed = true;
      return;
    }
    if (!o.actualExpenseId) {
      o.actualExpenseId = e.id;
      changed = true;
    }
    if (e.unitCost == null && e.mirror !== false) {
      const qty = Math.max(0, Number(x.quantity) || 0);
      if (e.description !== x.name) {
        e.description = x.name;
        changed = true;
      }
      if (e.category !== x.category) {
        e.category = x.category;
        changed = true;
      }
      if (Number(e.quantity) !== qty) {
        e.quantity = qty;
        changed = true;
      }
    }
  });
  return changed;
}

export function removeBlankActual(t: Trip, owner: { actualExpenseId?: string | null }) {
  if (!owner || !owner.actualExpenseId) return;
  const e = t.expenses.find(x => x.id === owner.actualExpenseId);
  if (e && e.unitCost == null) {
    t.expenses = t.expenses.filter(x => x.id !== e.id);
  }
}

export function ensureActualExpense(t: Trip, item: PlanItem, categories: Category[], allowZeroCost = false): Expense | null {
  if (!item) return null;
  if (!allowZeroCost && (item.cost == null || Number(item.cost) <= 0)) return null;
  const category = item.estimateCategory || resolveExpenseCategory(SHEET_TO_CAT[item.sheet] || 'Other', categories);
  const quantity = Math.max(0, Number(item.estimateQuantity == null ? 1 : item.estimateQuantity) || 0);
  let expense = item.actualExpenseId ? t.expenses.find(e => e.id === item.actualExpenseId) : null;
  if (!expense) {
    expense = {
      id: uid('exp'),
      description: item.name,
      category,
      quantity: quantity > 0 ? quantity : 1,
      unitCost: item.cost != null ? Math.max(0, Number(item.cost) || 0) : (allowZeroCost ? null : 0),
      mirror: false
    };
    t.expenses = [...t.expenses, expense];
    item.actualExpenseId = expense.id;
  } else if (expense.unitCost == null && item.cost != null) {
    expense.category = category;
    expense.quantity = quantity;
    expense.unitCost = Math.max(0, Number(item.cost) || 0);
  }
  return expense;
}

export function migrateState(state: any): AppState {
  // Never normalize the caller's parsed/imported object in place. Unknown and legacy
  // fields travel through the clone so a failed load cannot partially mutate a source.
  state = JSON.parse(JSON.stringify(state || {}));
  if (!Array.isArray(state.trips)) state.trips = [];
  if (!state.categories || !state.categories.length) state.categories = defaultCategories();
  ['Food & Drink', 'Shopping'].forEach(name => {
    if (!state.categories.some((c: Category) => c.name === name)) {
      const src = defaultCategories().find(c => c.name === name);
      if (src) state.categories.push({ name, color: src.color });
    }
  });

  if (!Array.isArray(state.sheets) || !state.sheets.length) state.sheets = defaultSheets();
  defaultSheets().forEach(s => {
    if (!state.sheets.some((x: Sheet) => x.key === s.key)) state.sheets.push(s);
  });

  if (!state.trash) state.trash = { trips: [], expenses: [] };
  if (!state.trash.trips) state.trash.trips = [];
  if (!state.trash.expenses) state.trash.expenses = [];
  if (!state.activityLog) state.activityLog = [];
  if (!state.settings) state.settings = defaultSettings();

  const sDefaults = defaultSettings();
  Object.keys(sDefaults).forEach(k => {
    if ((state.settings as any)[k] === undefined) (state.settings as any)[k] = (sDefaults as any)[k];
  });
  const { sanitized } = validateSettings(state.settings);
  state.settings = sanitized;
  if (!Array.isArray(state.settings.tripTabOrder)) {
    state.settings.tripTabOrder = sDefaults.tripTabOrder.slice();
  }
  sDefaults.tripTabOrder.forEach(key => {
    if (!state.settings.tripTabOrder.includes(key)) state.settings.tripTabOrder.push(key);
  });
  // Drop unknown keys and duplicates from older saves
  const known = new Set(sDefaults.tripTabOrder);
  const seen = new Set<string>();
  state.settings.tripTabOrder = state.settings.tripTabOrder.filter(k => {
    if (!known.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (!Array.isArray(state.settings.disabledTabs)) {
    state.settings.disabledTabs = ['attire', 'hauls'];
  }

  (state.trips || []).forEach((t: Trip) => {
    if (t.travelers == null) t.travelers = 2;
    if (t.status === undefined) t.status = 'upcoming';
    if (t.isArchived === undefined) t.isArchived = t.status === 'archived';
    if (t.startDate === undefined) t.startDate = null;
    if (t.endDate === undefined) t.endDate = null;
    if (t.notes === undefined) t.notes = '';
    if (!Array.isArray(t.expenses)) t.expenses = [];
    if (!Array.isArray(t.planItems)) t.planItems = [];
    if (t.timelineMode === undefined || t.timelineMode === null) t.timelineMode = 'days';
    if (t.timelineManualOrder === undefined) t.timelineManualOrder = true;
    if (!Array.isArray(t.research)) t.research = [];
    if (!Array.isArray(t.packingList)) t.packingList = [];
    if (!Array.isArray(t.documents)) t.documents = [];
    if (!Array.isArray(t.luggageBags)) t.luggageBags = [];
    if (!Array.isArray(t.outfits)) t.outfits = [];
    if (!Array.isArray(t.hauls)) t.hauls = [];
    if (!Array.isArray(t.loungeVisits)) t.loungeVisits = [];

    // Trip Notes & Web Clips (migrates the legacy single-line note once)
    if (!t.tripNotes || typeof t.tripNotes !== 'object') t.tripNotes = emptyTripNotes();
    const tn = t.tripNotes;
    if (!Array.isArray(tn.entries)) tn.entries = [];
    if (!Array.isArray(tn.clips)) tn.clips = [];
    // Keep legacy notes data readable even when a current screen no longer edits it.
    if (!Array.isArray(tn.pins)) tn.pins = [];
    if (!tn.practical || typeof tn.practical !== 'object') tn.practical = emptyTripNotes().practical;
    if (!Array.isArray(tn.practical.apps)) tn.practical.apps = [];
    if (typeof tn.practical.currency !== 'string') tn.practical.currency = '';
    if (typeof tn.practical.emergency !== 'string') tn.practical.emergency = '';
    if (!['', 'low', 'medium', 'high'].includes(tn.practical.safety)) tn.practical.safety = '';
    if (!tn.legacyMigrated) {
      if (typeof t.notes === 'string' && t.notes.trim() && tn.entries.length === 0) {
        tn.entries.push({ id: uid('note'), text: t.notes.trim(), kind: 'note', createdAt: t.createdAt || Date.now() });
      }
      tn.legacyMigrated = true;
    }

    if (t.country === undefined) t.country = '';
    if (t.countryGuessed === undefined) t.countryGuessed = false;
    if (t.mapEmbedUrl === undefined) t.mapEmbedUrl = '';
    if (!Array.isArray(t.manualEstimates)) t.manualEstimates = [];
    t.manualEstimates.forEach((m: any) => {
      if (m.description === undefined) {
        m.description = m.name || 'Estimate';
        m.quantity = 1;
        m.unitCost = m.cost != null ? m.cost : 0;
      }
    });
    if (!Array.isArray(t.hiddenSheets)) t.hiddenSheets = [];
    if (!t.sectionMapUrls || typeof t.sectionMapUrls !== 'object') t.sectionMapUrls = {};
    if (!t.country) {
      const guess = guessCountryFromName(t.name);
      if (guess) {
        t.country = guess;
        t.countryGuessed = true;
      }
    }
    t.planItems.forEach((i: any) => {
      if (i.estimateQuantity === undefined) i.estimateQuantity = 1;
      // Keep legacy sheet names intact; the UI can present aliases without rewriting data.
      if (!i.estimateCategory) i.estimateCategory = resolveExpenseCategory(SHEET_TO_CAT[i.sheet] || 'Other', state.categories);
      if (!i.estimateOriginal) {
        i.estimateOriginal = { name: i.name, sheet: i.sheet, category: i.estimateCategory, quantity: i.estimateQuantity, cost: i.cost };
      }
      if (!Array.isArray(i.links)) {
        i.links = i.link ? [{ id: uid('link'), label: '', url: i.link }] : [];
      }
      if (i.visited === undefined) i.visited = false;
      if (i.actualExpenseId === undefined) i.actualExpenseId = null;
      if (i.actualNotes === undefined) i.actualNotes = '';
      if (i.actualRating === undefined) i.actualRating = null;
    });

    t.expenses.forEach(e => {
      if (e.notes === undefined) e.notes = '';
      if (e.rating === undefined) e.rating = null;
    });

    t.research.forEach((i: any) => {
      if (!Array.isArray(i.links)) {
        i.links = i.link ? [{ id: uid('link'), label: '', url: i.link }] : [];
      }
    });
  });

  if (!Array.isArray(state.reservations)) state.reservations = [];
  if (!Array.isArray(state.travelInbox)) state.travelInbox = [];
  if (!Array.isArray(state.flightSegments)) state.flightSegments = [];
  if (!Array.isArray(state.transportSegments)) state.transportSegments = [];
  if (!Array.isArray(state.travellers)) state.travellers = [];
  if (!Array.isArray(state.walletDocuments)) state.walletDocuments = [];
  if (!Array.isArray(state.travelRequirements)) state.travelRequirements = [];
  if (!Array.isArray(state.loyaltyMemberships)) state.loyaltyMemberships = [];
  if (!Array.isArray(state.travelTasks)) state.travelTasks = [];
  if (!Array.isArray(state.packingTemplates)) state.packingTemplates = [];
  if (!Array.isArray(state.dismissedReminderIds)) state.dismissedReminderIds = [];
  if (!Array.isArray(state.destinations)) state.destinations = [];
  if (!Array.isArray(state.journalEntries)) state.journalEntries = [];
  if (!Array.isArray(state.mediaAssets)) state.mediaAssets = [];
  if (!Array.isArray(state.researchCollections)) state.researchCollections = [];
  if (!Array.isArray(state.researchItems)) state.researchItems = [];
  if (!Array.isArray(state.savedResearchSearches)) state.savedResearchSearches = [];
  if (!Array.isArray(state.dismissedInferredPreferenceIds)) state.dismissedInferredPreferenceIds = [];
  if (!Array.isArray(state.dismissedRecommendationIds)) state.dismissedRecommendationIds = [];
  if (!Array.isArray(state.assistantThreads)) state.assistantThreads = [];
  if (!Array.isArray(state.settings.reminderRules) || state.settings.reminderRules.length === 0) {
    state.settings.reminderRules = defaultReminderRules();
  }
  if (!Array.isArray(state.settings.automationRules) || state.settings.automationRules.length === 0) {
    state.settings.automationRules = defaultAutomationRules();
  }

  (state.trips || []).forEach((t: Trip) => {
    if (!Array.isArray(t.travellerIds)) t.travellerIds = [];
    if (t.categoryBudgets && typeof t.categoryBudgets !== 'object') t.categoryBudgets = {};
    if (t.budgetHistory && !Array.isArray(t.budgetHistory)) t.budgetHistory = [];
    if (t.settingsOverride && typeof t.settingsOverride !== 'object') t.settingsOverride = undefined;
  });

  return state as AppState;
}

export function defaultSeedState(): AppState {
  return {
    categories: defaultCategories(),
    sheets: defaultSheets(),
    trips: [],
    trash: { trips: [], expenses: [] },
    activityLog: [{ id: uid('log'), ts: Date.now(), action: 'setup', detail: 'Ledger initialised' }],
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
    packingTemplates: [],
    dismissedReminderIds: [],
    destinations: [],
    journalEntries: [],
    mediaAssets: [],
    researchCollections: [],
    researchItems: [],
    savedResearchSearches: [],
    dismissedInferredPreferenceIds: [],
    dismissedRecommendationIds: [],
    assistantThreads: []
  };
}

export async function loadInitialState(): Promise<AppState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return migrateState(parsed);
    }
  } catch (e) {
    console.warn('Could not read from localStorage', e);
  }

  // Fallback: try to fetch from data.json (which contains the repo's real initial trips!)
  try {
    const res = await fetch('/data.json');
    if (res.ok) {
      const json = await res.json();
      if (json && Array.isArray(json.trips)) {
        const state = {
          categories: json.categories || defaultCategories(),
          sheets: json.sheets || defaultSheets(),
          trips: json.trips,
          trash: json.trash || { trips: [], expenses: [] },
          activityLog: json.activityLog || [{ id: uid('log'), ts: Date.now(), action: 'setup', detail: 'Loaded initial data from data.json' }],
          settings: json.settings || defaultSettings()
        };
        // Loading the repository seed is a read operation. The first explicit user
        // edit will persist it through the normal save path.
        return migrateState(state);
      }
    }
  } catch (err) {
    console.warn('Failed to load /data.json', err);
  }

  return defaultSeedState();
}

export function saveStateToLocalStorage(state: AppState): boolean {
  try {
    // Strip document payloads — binaries live in IndexedDB
    const slim: AppState = {
      ...state,
      trips: (state.trips || []).map(tr => ({
        ...tr,
        documents: slimDocumentsForPersist(tr.documents)
      })),
      travelInbox: slimDocumentsForPersist(state.travelInbox || [])
    };
    const payload = JSON.stringify(slim);
    localStorage.setItem(STORAGE_KEY, payload);
    return localStorage.getItem(STORAGE_KEY) === payload;
  } catch (e) {
    console.error('Storage save error', e);
    return false;
  }
}

export function snapshotHistory(state: AppState) {
  try {
    const dateKey = new Date().toISOString().slice(0, 10);
    let history: HistoryEntry[] = [];
    try {
      history = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    } catch (_) {
      history = [];
    }
    const syncable = {
      categories: state.categories,
      sheets: state.sheets,
      trips: state.trips,
      trash: state.trash,
      activityLog: state.activityLog,
      reservations: state.reservations || [],
      travelInbox: slimDocumentsForPersist(state.travelInbox || []),
      flightSegments: state.flightSegments || [],
      transportSegments: state.transportSegments || [],
      travellers: state.travellers || [],
      walletDocuments: state.walletDocuments || [],
      travelRequirements: state.travelRequirements || [],
      loyaltyMemberships: state.loyaltyMemberships || [],
      travelTasks: state.travelTasks || [],
      packingTemplates: state.packingTemplates || [],
      dismissedReminderIds: state.dismissedReminderIds || [],
      destinations: state.destinations || [],
      journalEntries: state.journalEntries || [],
      mediaAssets: state.mediaAssets || [],
      researchCollections: state.researchCollections || [],
      researchItems: state.researchItems || [],
      savedResearchSearches: state.savedResearchSearches || [],
      dismissedInferredPreferenceIds: state.dismissedInferredPreferenceIds || [],
      dismissedRecommendationIds: state.dismissedRecommendationIds || [],
      assistantThreads: state.assistantThreads || []
    };
    const snapshot = JSON.stringify(syncable);
    const idx = history.findIndex(h => h.dateKey === dateKey);
    if (idx >= 0) {
      history[idx] = { dateKey, timestamp: Date.now(), snapshot };
    } else {
      history.push({ dateKey, timestamp: Date.now(), snapshot });
    }
    history.sort((a, b) => a.timestamp - b.timestamp);
    if (history.length > MAX_HISTORY_DAYS) {
      history = history.slice(history.length - MAX_HISTORY_DAYS);
    }
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch (_) {}
}

export function loadHistory(): HistoryEntry[] {
  try {
    const history = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
    return Array.isArray(history) ? history.sort((a, b) => b.timestamp - a.timestamp) : [];
  } catch (_) {
    return [];
  }
}
