import type { Settings, Trip, TripOverridableSettingKey } from '../types.ts';
import { defaultReminderRules } from './tasksReminders.ts';

export type SettingsCategoryCode =
  | 'appearance'
  | 'dashboard'
  | 'navigation'
  | 'trips'
  | 'inbox'
  | 'finance'
  | 'journal'
  | 'packing'
  | 'intelligence'
  | 'notifications'
  | 'data';

export type SettingInputType = 'boolean' | 'string' | 'number' | 'select' | 'string_list';

export interface SettingDefinition {
  id: keyof Settings;
  category: SettingsCategoryCode;
  group: 'basic' | 'advanced';
  label: string;
  description: string;
  keywords: string[];
  type: SettingInputType;
  options?: { label: string; value: string | number }[];
  min?: number;
  max?: number;
  step?: number;
  defaultValue: unknown;
  scope: 'global' | 'trip' | 'system';
  tripOverridable?: boolean;
  consumerModule: string;
  unavailableNote?: string;
  validator?: (val: unknown) => boolean;
}

export const DEFAULT_TRIP_TAB_ORDER: string[] = [
  'budget',
  'charts',
  'plan',
  'research',
  'notes',
  'posttrip',
  'packing',
  'attire',
  'hauls'
];

export const DEFAULT_DASHBOARD_SECTION_ORDER: string[] = [
  'hero',
  'kpi',
  'signals',
  'intelligence',
  'readiness',
  'trips_grid'
];

export const DEFAULT_DASH_NAV_ORDER: string[] = [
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
];

export const SETTINGS_CATEGORIES: {
  code: SettingsCategoryCode;
  title: string;
  iconKey: string;
  description: string;
}[] = [
  {
    code: 'appearance',
    title: 'Personalisation & Appearance',
    iconKey: 'palette',
    description: 'Themes, accent palette, typography scaling, density, card styling, motion, contrast & privacy masking.'
  },
  {
    code: 'dashboard',
    title: 'Dashboard & Home',
    iconKey: 'home',
    description: 'Command Centre layout presets, section ordering, widget visibility & trip card fields.'
  },
  {
    code: 'navigation',
    title: 'Navigation & Workspace',
    iconKey: 'compass',
    description: 'Visible workspaces, sidebar ordering, pinned tabs, sidebar behaviour, landing page & keyboard shortcuts.'
  },
  {
    code: 'trips',
    title: 'Trips & Planning',
    iconKey: 'plane',
    description: 'Default trip defaults, custom categories, date/time formats, timezone, connections, calendar & archive rules.'
  },
  {
    code: 'inbox',
    title: 'Travel Inbox & Reservations',
    iconKey: 'inbox',
    description: 'Reservation defaults, extraction confidence thresholds, duplicate sensitivity, auto-naming & manual review safeguards.'
  },
  {
    code: 'finance',
    title: 'Travel Finance',
    iconKey: 'banknote',
    description: 'Home currency, symbol placement, decimals, rounding mode, budget warnings & exchange-rate disclosures.'
  },
  {
    code: 'journal',
    title: 'Journal & Knowledge',
    iconKey: 'book',
    description: 'Journal draft defaults, display layout, categories, geo pins, practical notes order & global search indexing.'
  },
  {
    code: 'packing',
    title: 'Packing & Preparation',
    iconKey: 'luggage',
    description: 'Default packing view, quantities, weight & climate units, completion indicators & custom categories.'
  },
  {
    code: 'intelligence',
    title: 'Travel Intelligence & Maps',
    iconKey: 'sparkles',
    description: 'Assistant proactivity, warning sensitivity, confirmation safeguards, readiness dimensions & map layers.'
  },
  {
    code: 'notifications',
    title: 'Notifications & Reminders',
    iconKey: 'bell',
    description: 'In-app reminder engine, document expiry lead times, priority defaults & local-first delivery disclosures.'
  },
  {
    code: 'data',
    title: 'Data, Privacy & Integrations',
    iconKey: 'shield',
    description: 'JSON/ZIP exports, backup vault, storage footprint, Firebase sync status, GitHub sync & Maps credentials.'
  }
];

export const TRIP_OVERRIDABLE_KEYS: TripOverridableSettingKey[] = [
  'homeCurrency',
  'financeWarningThresholdPct',
  'financeDecimals',
  'financeRoundingMode',
  'defaultTimelineMode',
  'dateFormat',
  'timeFormat',
  'preferredTimezone',
  'connectionBufferWarningMins',
  'packingWeightUnit',
  'packingTempUnit',
  'packingDefaultQuantity',
  'assistantWarningSensitivity',
  'showItineraryMap',
  'showResearchMap',
  'readinessShowOptionalDimensions',
  'mapDistanceUnit'
];

const enumValidator = (allowed: readonly (string | number)[]) => (val: unknown) =>
  allowed.includes(val as string | number);

const numberRange = (min: number, max: number) => (val: unknown) =>
  typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;

const boolValidator = (val: unknown) => typeof val === 'boolean';

export const SETTINGS_REGISTRY: SettingDefinition[] = [
  // ======================== A. PERSONALISATION & APPEARANCE ========================
  {
    id: 'themeMode',
    category: 'appearance',
    group: 'basic',
    label: 'Interface Theme',
    description: 'Switch between Editorial Light ivory, Editorial Dark evening ink, and High Contrast surfaces.',
    keywords: ['theme', 'dark', 'light', 'night', 'contrast', 'color', 'colour', 'ivory'],
    type: 'select',
    options: [
      { label: 'Editorial Light (Ivory)', value: 'editorial_light' },
      { label: 'Editorial Dark (Night Ink)', value: 'editorial_dark' },
      { label: 'High Contrast (Accessibility)', value: 'high_contrast' }
    ],
    defaultValue: 'editorial_light',
    scope: 'global',
    consumerModule: 'App root theme tokens',
    validator: enumValidator(['editorial_light', 'editorial_dark', 'high_contrast'])
  },
  {
    id: 'accentPalette',
    category: 'appearance',
    group: 'basic',
    label: 'Accent Colour Palette',
    description: 'Restrained accent hue applied across primary actions, active navigation markers, and focus rings.',
    keywords: ['accent', 'brass', 'blue', 'forest', 'plum', 'palette', 'tint'],
    type: 'select',
    options: [
      { label: 'Burnished Brass (Default)', value: 'brass' },
      { label: 'Deep Slate Blue', value: 'slate_blue' },
      { label: 'British Forest Green', value: 'forest' },
      { label: 'Muted Damson Plum', value: 'plum' }
    ],
    defaultValue: 'brass',
    scope: 'global',
    consumerModule: 'App root accent tokens',
    validator: enumValidator(['brass', 'slate_blue', 'forest', 'plum'])
  },
  {
    id: 'typographyScale',
    category: 'appearance',
    group: 'basic',
    label: 'Typography Text Scale',
    description: 'Adjust text scale across headings, forms, and ledger tables.',
    keywords: ['font', 'size', 'text', 'smaller', 'larger', 'scale', 'readability', 'zoom'],
    type: 'select',
    options: [
      { label: 'Compact (13px base)', value: 'compact' },
      { label: 'Standard (14.5px base)', value: 'standard' },
      { label: 'Comfortable (16px base)', value: 'comfortable' }
    ],
    defaultValue: 'standard',
    scope: 'global',
    consumerModule: 'App root typography tokens',
    validator: enumValidator(['compact', 'standard', 'comfortable'])
  },
  {
    id: 'fontStyle',
    category: 'appearance',
    group: 'advanced',
    label: 'Heading Typography Pairing',
    description: 'Use Fraunces editorial serif headings or crisp Plus Jakarta Sans throughout.',
    keywords: ['serif', 'sans', 'font', 'editorial', 'fraunces', 'typography'],
    type: 'select',
    options: [
      { label: 'Editorial Serif Headings', value: 'editorial_serif' },
      { label: 'Clean Sans Headings', value: 'clean_sans' }
    ],
    defaultValue: 'editorial_serif',
    scope: 'global',
    consumerModule: 'App root font pairing',
    validator: enumValidator(['editorial_serif', 'clean_sans'])
  },
  {
    id: 'uiDensity',
    category: 'appearance',
    group: 'basic',
    label: 'Interface Density',
    description: 'Control vertical rhythm, card padding, and row spacing across workspaces.',
    keywords: ['density', 'compact', 'spacious', 'smaller', 'tighter', 'padding', 'spacing'],
    type: 'select',
    options: [
      { label: 'Compact', value: 'compact' },
      { label: 'Comfortable', value: 'comfortable' },
      { label: 'Spacious', value: 'spacious' }
    ],
    defaultValue: 'comfortable',
    scope: 'global',
    consumerModule: 'App root spacing tokens',
    validator: enumValidator(['compact', 'comfortable', 'spacious'])
  },
  {
    id: 'cardStyle',
    category: 'appearance',
    group: 'advanced',
    label: 'Card Surface Style',
    description: 'Select single-elevation vellum cards, crisp hairline borders, or flat ledger surfaces.',
    keywords: ['card', 'border', 'shadow', 'flat', 'elevated', 'surface'],
    type: 'select',
    options: [
      { label: 'Soft Editorial Elevation', value: 'elevated' },
      { label: 'Crisp Bordered', value: 'bordered' },
      { label: 'Minimal Flat', value: 'flat' }
    ],
    defaultValue: 'elevated',
    scope: 'global',
    consumerModule: 'App root card surfaces',
    validator: enumValidator(['elevated', 'bordered', 'flat'])
  },
  {
    id: 'motionPreference',
    category: 'appearance',
    group: 'advanced',
    label: 'Motion & Transitions',
    description: 'Reduce or disable UI transitions and hover motion for comfort and accessibility.',
    keywords: ['motion', 'animation', 'reduced', 'none', 'accessibility'],
    type: 'select',
    options: [
      { label: 'Full Editorial Transitions', value: 'full' },
      { label: 'Reduced Motion', value: 'reduced' },
      { label: 'No Animations', value: 'none' }
    ],
    defaultValue: 'full',
    scope: 'global',
    consumerModule: 'App root animation tokens',
    validator: enumValidator(['full', 'reduced', 'none'])
  },
  {
    id: 'highContrastMode',
    category: 'appearance',
    group: 'advanced',
    label: 'Boost Border & Text Contrast',
    description: 'Increase border definition and secondary label contrast independent of theme.',
    keywords: ['contrast', 'accessibility', 'borders', 'legibility'],
    type: 'boolean',
    defaultValue: false,
    scope: 'global',
    consumerModule: 'App root contrast layer',
    validator: boolValidator
  },
  {
    id: 'maskSensitiveWalletInUI',
    category: 'appearance',
    group: 'basic',
    label: 'Mask Sensitive Wallet Identifiers',
    description: 'Hide passport numbers, national IDs, and loyalty numbers until explicitly revealed.',
    keywords: ['mask', 'hide', 'privacy', 'passport', 'wallet', 'redact', 'sensitive'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Document Wallet, Travellers & Loyalty',
    validator: boolValidator
  },
  {
    id: 'showLuggageBadges',
    category: 'appearance',
    group: 'advanced',
    label: 'Show Luggage Badges on Trips',
    description: 'Display packed luggage count badges on trip overview cards.',
    keywords: ['badges', 'luggage', 'baggage', 'cards'],
    type: 'boolean',
    defaultValue: false,
    scope: 'global',
    consumerModule: 'Dashboard trip cards',
    validator: boolValidator
  },
  {
    id: 'showAttireBadges',
    category: 'appearance',
    group: 'advanced',
    label: 'Show Attire Badges on Trips',
    description: 'Display outfit planning indicators on trip overview cards.',
    keywords: ['badges', 'attire', 'outfits', 'cards'],
    type: 'boolean',
    defaultValue: false,
    scope: 'global',
    consumerModule: 'Dashboard trip cards',
    validator: boolValidator
  },
  {
    id: 'showHaulBadges',
    category: 'appearance',
    group: 'advanced',
    label: 'Show Haul Badges on Trips',
    description: 'Display haul and shopping record badges on trip overview cards.',
    keywords: ['badges', 'haul', 'shopping', 'cards'],
    type: 'boolean',
    defaultValue: false,
    scope: 'global',
    consumerModule: 'Dashboard trip cards',
    validator: boolValidator
  },

  // ======================== B. DASHBOARD & HOME ========================
  {
    id: 'dashboardLayoutPreset',
    category: 'dashboard',
    group: 'basic',
    label: 'Dashboard Layout Preset',
    description: 'Choose Standard portfolio balance, Compact executive summary, or Planner readiness emphasis.',
    keywords: ['dashboard', 'home', 'layout', 'preset', 'command centre'],
    type: 'select',
    options: [
      { label: 'Standard Editorial Portfolio', value: 'standard' },
      { label: 'Compact Summary', value: 'compact' },
      { label: 'Detailed Planner Focus', value: 'planner' }
    ],
    defaultValue: 'standard',
    scope: 'global',
    consumerModule: 'Command Centre Dashboard',
    validator: enumValidator(['standard', 'compact', 'planner'])
  },
  {
    id: 'dashboardSectionOrder',
    category: 'dashboard',
    group: 'advanced',
    label: 'Dashboard Section Order',
    description: 'Sequence of Command Centre sections: Hero, KPI strip, Signals, Intelligence, Readiness & Trips.',
    keywords: ['section', 'order', 'reorder', 'widgets', 'dashboard'],
    type: 'string_list',
    defaultValue: DEFAULT_DASHBOARD_SECTION_ORDER,
    scope: 'global',
    consumerModule: 'Command Centre Dashboard'
  },
  {
    id: 'dashboardHiddenSections',
    category: 'dashboard',
    group: 'advanced',
    label: 'Hidden Dashboard Sections',
    description: 'Temporarily hide optional Command Centre blocks without deleting underlying data.',
    keywords: ['hide', 'section', 'widget', 'dashboard'],
    type: 'string_list',
    defaultValue: [],
    scope: 'global',
    consumerModule: 'Command Centre Dashboard'
  },
  {
    id: 'showUpNextStrip',
    category: 'dashboard',
    group: 'basic',
    label: 'Show Next Trip Spotlight Strip',
    description: 'Feature the closest upcoming journey prominently in the Command Centre hero.',
    keywords: ['up next', 'upcoming', 'spotlight', 'hero'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Command Centre Dashboard',
    validator: boolValidator
  },
  {
    id: 'showCommandCentreRecommendations',
    category: 'dashboard',
    group: 'basic',
    label: 'Show Planning Signals & Recommendations',
    description: 'Surface proactive planning recommendations and operational alerts on Home.',
    keywords: ['recommendations', 'signals', 'warnings', 'command centre'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Command Centre Dashboard',
    validator: boolValidator
  },
  {
    id: 'showCountdownBadge',
    category: 'dashboard',
    group: 'basic',
    label: 'Show Departure Countdown Badges',
    description: 'Display days-until departure countdown pills on upcoming trip cards.',
    keywords: ['countdown', 'days until', 'badge', 'cards'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Command Centre Dashboard',
    validator: boolValidator
  },
  {
    id: 'tripCardShowDates',
    category: 'dashboard',
    group: 'basic',
    label: 'Trip Cards: Show Travel Dates',
    description: 'Include departure and return dates on trip grid cards.',
    keywords: ['card', 'dates', 'trip card'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Command Centre Trip Grid',
    validator: boolValidator
  },
  {
    id: 'tripCardShowCountry',
    category: 'dashboard',
    group: 'basic',
    label: 'Trip Cards: Show Country / Flag',
    description: 'Display destination country metadata on trip cards.',
    keywords: ['card', 'country', 'flag'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Command Centre Trip Grid',
    validator: boolValidator
  },
  {
    id: 'tripCardShowBudgetBar',
    category: 'dashboard',
    group: 'basic',
    label: 'Trip Cards: Show Budget Progress',
    description: 'Display total spend and budget utilisation meters on trip cards.',
    keywords: ['card', 'budget', 'spend', 'bar', 'hide finances'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Command Centre Trip Grid',
    validator: boolValidator
  },
  {
    id: 'tripCardShowPerPerson',
    category: 'dashboard',
    group: 'advanced',
    label: 'Trip Cards: Show Per-Traveller Cost',
    description: 'Include estimated cost per traveller beneath the trip spend total.',
    keywords: ['card', 'per person', 'traveller', 'cost'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Command Centre Trip Grid',
    validator: boolValidator
  },
  {
    id: 'tripCardShowStatusChip',
    category: 'dashboard',
    group: 'advanced',
    label: 'Trip Cards: Show Status Label',
    description: 'Show status metadata such as Upcoming, Completed, or Archived on trip cards.',
    keywords: ['card', 'status', 'upcoming', 'completed'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Command Centre Trip Grid',
    validator: boolValidator
  },

  // ======================== C. NAVIGATION & WORKSPACE ========================
  {
    id: 'sidebarBehavior',
    category: 'navigation',
    group: 'basic',
    label: 'Sidebar Behaviour',
    description: 'Start expanded, start compact, or remember your last sidebar state.',
    keywords: ['sidebar', 'rail', 'collapse', 'expand', 'navigation'],
    type: 'select',
    options: [
      { label: 'Remember Last State', value: 'remember' },
      { label: 'Always Start Expanded', value: 'expanded' },
      { label: 'Always Start Compact', value: 'compact' }
    ],
    defaultValue: 'remember',
    scope: 'global',
    consumerModule: 'Sidebar shell',
    validator: enumValidator(['remember', 'expanded', 'compact'])
  },
  {
    id: 'defaultLandingTab',
    category: 'navigation',
    group: 'basic',
    label: 'Default Startup Destination',
    description: 'Choose which top-level workspace opens when launching Trip Planner.',
    keywords: ['startup', 'landing', 'home', 'open', 'default page'],
    type: 'select',
    options: [
      { label: 'Command Centre / My Trips', value: 'trips' },
      { label: 'Travel Calendar', value: 'calendar' },
      { label: 'Master Itinerary', value: 'itinerary' },
      { label: 'Travel Inbox', value: 'inbox' },
      { label: 'Reservation Centre', value: 'reservations' },
      { label: 'Flights & Transport', value: 'flights_transport' },
      { label: 'Travel Assistant', value: 'assistant' }
    ],
    defaultValue: 'trips',
    scope: 'global',
    consumerModule: 'App startup router',
    validator: enumValidator(['trips', 'calendar', 'itinerary', 'inbox', 'reservations', 'flights_transport', 'assistant'])
  },
  {
    id: 'enableKeyboardShortcuts',
    category: 'navigation',
    group: 'basic',
    label: 'Enable Keyboard Shortcuts',
    description: 'Allow Cmd/Ctrl+K quick search palette and workspace keyboard shortcuts.',
    keywords: ['keyboard', 'shortcuts', 'cmd+k', 'command palette'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Global keyboard listener',
    validator: boolValidator
  },
  {
    id: 'hiddenDashTabs',
    category: 'navigation',
    group: 'advanced',
    label: 'Hidden Sidebar Workspaces',
    description: 'Hide secondary navigation items from the sidebar without losing data or features.',
    keywords: ['hide', 'menu', 'sidebar', 'destinations', 'tabs'],
    type: 'string_list',
    defaultValue: [],
    scope: 'global',
    consumerModule: 'Sidebar navigation'
  },
  {
    id: 'pinnedDashTabs',
    category: 'navigation',
    group: 'basic',
    label: 'Pinned Quick-Access Workspaces',
    description: 'Pin frequently used destinations to a dedicated Pinned section at the top of the sidebar.',
    keywords: ['pin', 'favourites', 'favorites', 'quick access', 'sidebar'],
    type: 'string_list',
    defaultValue: ['trips', 'calendar', 'reservations'],
    scope: 'global',
    consumerModule: 'Sidebar pinned group'
  },
  {
    id: 'dashNavOrder',
    category: 'navigation',
    group: 'advanced',
    label: 'Sidebar Navigation Order',
    description: 'Custom ordering of primary workspaces across the sidebar navigation.',
    keywords: ['order', 'reorder', 'sidebar', 'menu'],
    type: 'string_list',
    defaultValue: DEFAULT_DASH_NAV_ORDER,
    scope: 'global',
    consumerModule: 'Sidebar navigation'
  },
  {
    id: 'tripTabOrder',
    category: 'navigation',
    group: 'advanced',
    label: 'Trip Workspace Tab Order',
    description: 'Sequence of inner tabs shown inside individual Trip workspaces.',
    keywords: ['trip tabs', 'budget', 'itinerary', 'packing', 'order'],
    type: 'string_list',
    defaultValue: DEFAULT_TRIP_TAB_ORDER,
    scope: 'global',
    consumerModule: 'Trip Detail Workspace'
  },

  // ======================== D. TRIPS & PLANNING ========================
  {
    id: 'defaultTripStatus',
    category: 'trips',
    group: 'basic',
    label: 'Default Status for New Trips',
    description: 'Pre-select Upcoming or Completed when logging a new trip.',
    keywords: ['new trip', 'status', 'upcoming', 'completed'],
    type: 'select',
    options: [
      { label: 'Upcoming', value: 'upcoming' },
      { label: 'Completed', value: 'completed' }
    ],
    defaultValue: 'upcoming',
    scope: 'global',
    consumerModule: 'New Trip modal',
    validator: enumValidator(['upcoming', 'completed'])
  },
  {
    id: 'defaultTripTravelers',
    category: 'trips',
    group: 'basic',
    label: 'Default Traveller Count',
    description: 'Pre-filled traveller headcount when creating a new trip (for per-person metrics).',
    keywords: ['travellers', 'travelers', 'headcount', 'people', 'party'],
    type: 'number',
    min: 1,
    max: 20,
    step: 1,
    defaultValue: 2,
    scope: 'global',
    consumerModule: 'New Trip modal',
    validator: numberRange(1, 20)
  },
  {
    id: 'defaultTripCategory',
    category: 'trips',
    group: 'advanced',
    label: 'Default Trip Category',
    description: 'Default trip classification label for newly created journeys.',
    keywords: ['category', 'leisure', 'business', 'family'],
    type: 'string',
    defaultValue: 'Leisure',
    scope: 'global',
    consumerModule: 'Trips metadata'
  },
  {
    id: 'customTripCategories',
    category: 'trips',
    group: 'advanced',
    label: 'Custom Trip Categories',
    description: 'Additional personal categories (e.g. Sabbatical, Expedition, City Break).',
    keywords: ['custom', 'categories', 'tags', 'trips'],
    type: 'string_list',
    defaultValue: ['Leisure', 'City Break', 'Business', 'Family'],
    scope: 'global',
    consumerModule: 'Trips metadata'
  },
  {
    id: 'defaultTimelineMode',
    category: 'trips',
    group: 'basic',
    label: 'Default Itinerary Timeline Mode',
    description: 'Use numbered Day 1/Day 2 grouping or calendar Dates when starting a trip timeline.',
    keywords: ['timeline', 'days', 'dates', 'itinerary'],
    type: 'select',
    options: [
      { label: 'Numbered Days (Day 1, Day 2)', value: 'days' },
      { label: 'Calendar Dates', value: 'dates' }
    ],
    defaultValue: 'days',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Trip Plan & Itinerary',
    validator: enumValidator(['days', 'dates'])
  },
  {
    id: 'dateFormat',
    category: 'trips',
    group: 'basic',
    label: 'Preferred Date Format',
    description: 'Display format for dates across dashboards, itineraries, and reservations.',
    keywords: ['date', 'format', 'dd/mm/yyyy', 'iso', 'us'],
    type: 'select',
    options: [
      { label: 'DD/MM/YYYY (15/06/2026)', value: 'DD/MM/YYYY' },
      { label: 'YYYY-MM-DD (2026-06-15)', value: 'YYYY-MM-DD' },
      { label: 'MMM D, YYYY (15 Jun 2026)', value: 'MMM D, YYYY' }
    ],
    defaultValue: 'DD/MM/YYYY',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Global date formatter',
    validator: enumValidator(['DD/MM/YYYY', 'YYYY-MM-DD', 'MMM D, YYYY'])
  },
  {
    id: 'timeFormat',
    category: 'trips',
    group: 'basic',
    label: 'Preferred Time Format',
    description: 'Display schedule and departure times using 24-hour or 12-hour AM/PM clocks.',
    keywords: ['time', '24h', '12h', 'am/pm', 'clock'],
    type: 'select',
    options: [
      { label: '24-hour (14:30)', value: '24h' },
      { label: '12-hour (2:30 PM)', value: '12h' }
    ],
    defaultValue: '24h',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Global time formatter',
    validator: enumValidator(['24h', '12h'])
  },
  {
    id: 'preferredTimezone',
    category: 'trips',
    group: 'advanced',
    label: 'Home / Reference Timezone',
    description: 'Reference timezone label used when reviewing local departure/arrival legs.',
    keywords: ['timezone', 'utc', 'london', 'gmt'],
    type: 'select',
    options: [
      { label: 'Europe/London (GMT/BST)', value: 'Europe/London' },
      { label: 'UTC', value: 'UTC' },
      { label: 'Europe/Paris (CET)', value: 'Europe/Paris' },
      { label: 'America/New_York (ET)', value: 'America/New_York' },
      { label: 'Asia/Tokyo (JST)', value: 'Asia/Tokyo' }
    ],
    defaultValue: 'Europe/London',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Flights & Schedule reference'
  },
  {
    id: 'connectionBufferWarningMins',
    category: 'trips',
    group: 'basic',
    label: 'Connection Buffer Warning (Minutes)',
    description: 'Warn when flight or rail connections fall below this layover buffer.',
    keywords: ['connection', 'layover', 'transfer', 'buffer', 'minutes', 'flight'],
    type: 'number',
    min: 15,
    max: 480,
    step: 5,
    defaultValue: 90,
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Flights & Assistant connection checks',
    validator: numberRange(15, 480)
  },
  {
    id: 'defaultCalendarView',
    category: 'trips',
    group: 'basic',
    label: 'Default Travel Calendar View',
    description: 'Initial layout when opening the unified Travel Calendar.',
    keywords: ['calendar', 'month', 'week', 'day', 'timeline', 'upcoming'],
    type: 'select',
    options: [
      { label: 'Monthly Grid', value: 'month' },
      { label: 'Weekly Grid', value: 'week' },
      { label: 'Daily Schedule', value: 'day' },
      { label: 'Chronological Timeline', value: 'timeline' },
      { label: 'Upcoming List', value: 'upcoming' }
    ],
    defaultValue: 'month',
    scope: 'global',
    consumerModule: 'Travel Calendar',
    validator: enumValidator(['month', 'week', 'day', 'timeline', 'upcoming'])
  },
  {
    id: 'defaultTaskPriority',
    category: 'trips',
    group: 'basic',
    label: 'Default Task Priority',
    description: 'Initial priority assigned to newly added travel preparation tasks.',
    keywords: ['task', 'priority', 'urgent', 'high', 'medium', 'low'],
    type: 'select',
    options: [
      { label: 'Low', value: 'low' },
      { label: 'Medium', value: 'medium' },
      { label: 'High', value: 'high' },
      { label: 'Urgent', value: 'urgent' }
    ],
    defaultValue: 'medium',
    scope: 'global',
    consumerModule: 'Tasks & Reminders',
    validator: enumValidator(['low', 'medium', 'high', 'urgent'])
  },
  {
    id: 'defaultShowArchived',
    category: 'trips',
    group: 'advanced',
    label: 'Show Archived Trips on Command Centre',
    description: 'Include archived historical journeys in the default Command Centre view.',
    keywords: ['archive', 'archived', 'past', 'trips'],
    type: 'boolean',
    defaultValue: false,
    scope: 'global',
    consumerModule: 'Command Centre Trip Grid',
    validator: boolValidator
  },
  {
    id: 'archiveIncludeCancelled',
    category: 'trips',
    group: 'advanced',
    label: 'Include Cancelled Trips in Archive',
    description: 'Retain cancelled or deferred trips within the Trip Archive ledger.',
    keywords: ['archive', 'cancelled', 'history'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Trip Archive',
    validator: boolValidator
  },

  // ======================== E. TRAVEL INBOX & RESERVATIONS ========================
  {
    id: 'defaultReservationCategory',
    category: 'inbox',
    group: 'basic',
    label: 'Default Reservation Category',
    description: 'Pre-selected category when manually logging a new booking.',
    keywords: ['reservation', 'booking', 'category', 'hotel', 'flight'],
    type: 'select',
    options: [
      { label: 'Air Travel', value: 'air' },
      { label: 'Accommodation', value: 'accommodation' },
      { label: 'Rail / Ferry / Ground Transport', value: 'transport' },
      { label: 'Activities & Dining', value: 'activity' },
      { label: 'Other', value: 'other' }
    ],
    defaultValue: 'accommodation',
    scope: 'global',
    consumerModule: 'Reservation Centre',
    validator: enumValidator(['air', 'accommodation', 'transport', 'activity', 'other'])
  },
  {
    id: 'defaultReservationStatus',
    category: 'inbox',
    group: 'basic',
    label: 'Default Reservation Status',
    description: 'Initial status assigned to manually created reservations.',
    keywords: ['reservation', 'status', 'confirmed', 'pending'],
    type: 'select',
    options: [
      { label: 'Confirmed', value: 'confirmed' },
      { label: 'Pending Verification', value: 'pending' }
    ],
    defaultValue: 'confirmed',
    scope: 'global',
    consumerModule: 'Reservation Centre',
    validator: enumValidator(['confirmed', 'pending'])
  },
  {
    id: 'reservationsDefaultSort',
    category: 'inbox',
    group: 'basic',
    label: 'Default Reservation Sort Order',
    description: 'Order bookings in the Reservation Centre by date, supplier, or category.',
    keywords: ['sort', 'reservations', 'order', 'supplier', 'date'],
    type: 'select',
    options: [
      { label: 'Chronological Date', value: 'date' },
      { label: 'Supplier Name (A–Z)', value: 'supplier' },
      { label: 'Category', value: 'category' }
    ],
    defaultValue: 'date',
    scope: 'global',
    consumerModule: 'Reservation Centre',
    validator: enumValidator(['date', 'supplier', 'category'])
  },
  {
    id: 'customReservationCategories',
    category: 'inbox',
    group: 'advanced',
    label: 'Custom Reservation Sub-Labels',
    description: 'Optional personal labels for organising specialist bookings (e.g. Lounge, Theatre, Rail Pass).',
    keywords: ['reservation', 'custom', 'labels', 'categories'],
    type: 'string_list',
    defaultValue: ['Lounge Access', 'Car Rental', 'Fine Dining', 'Private Guide'],
    scope: 'global',
    consumerModule: 'Reservation Centre'
  },
  {
    id: 'inboxExtractionConfidenceThreshold',
    category: 'inbox',
    group: 'basic',
    label: 'Extraction Confidence Review Threshold',
    description: 'Bookings parsed below this score (0.50–0.95) are explicitly flagged for closer review. Uncertain records never auto-approve.',
    keywords: ['inbox', 'confidence', 'extraction', 'threshold', 'parse'],
    type: 'number',
    min: 0.5,
    max: 0.95,
    step: 0.05,
    defaultValue: 0.75,
    scope: 'global',
    consumerModule: 'Travel Inbox extraction review',
    validator: numberRange(0.5, 0.95)
  },
  {
    id: 'inboxDuplicateSensitivity',
    category: 'inbox',
    group: 'basic',
    label: 'Duplicate Detection Sensitivity',
    description: 'Strict matches exact booking references; Balanced checks supplier + date; Relaxed also checks overlapping spend/city.',
    keywords: ['duplicate', 'matching', 'inbox', 'sensitivity'],
    type: 'select',
    options: [
      { label: 'Strict (Exact booking reference)', value: 'strict' },
      { label: 'Balanced (Reference or Supplier + Date)', value: 'balanced' },
      { label: 'Relaxed (Broad fuzzy match)', value: 'relaxed' }
    ],
    defaultValue: 'balanced',
    scope: 'global',
    consumerModule: 'Travel Inbox deduplication',
    validator: enumValidator(['strict', 'balanced', 'relaxed'])
  },
  {
    id: 'inboxSuggestTripAssociation',
    category: 'inbox',
    group: 'advanced',
    label: 'Suggest Matching Trip During Import',
    description: 'Automatically propose matching active trips based on extracted confirmation dates and destinations.',
    keywords: ['inbox', 'trip', 'match', 'suggest', 'associate'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Inbox importer',
    validator: boolValidator
  },
  {
    id: 'inboxAutoNamingFormat',
    category: 'inbox',
    group: 'advanced',
    label: 'Imported Record Naming Format',
    description: 'Format suggested when naming newly extracted Inbox confirmation items.',
    keywords: ['naming', 'format', 'inbox', 'title'],
    type: 'select',
    options: [
      { label: 'Supplier · Destination', value: 'supplier_dest' },
      { label: 'Category · Booking Reference', value: 'category_ref' },
      { label: 'Original File Name', value: 'filename' }
    ],
    defaultValue: 'supplier_dest',
    scope: 'global',
    consumerModule: 'Travel Inbox importer',
    validator: enumValidator(['supplier_dest', 'category_ref', 'filename'])
  },

  // ======================== F. TRAVEL FINANCE ========================
  {
    id: 'homeCurrency',
    category: 'finance',
    group: 'basic',
    label: 'Home / Reporting Currency',
    description: 'Base currency used across portfolio summaries, budgets, and currency conversions.',
    keywords: ['currency', 'money', 'gbp', 'usd', 'eur', 'pound', 'dollar', 'home'],
    type: 'select',
    options: [
      { label: 'GBP (£)', value: 'GBP' },
      { label: 'USD ($)', value: 'USD' },
      { label: 'EUR (€)', value: 'EUR' },
      { label: 'CHF (CHF)', value: 'CHF' },
      { label: 'AUD (A$)', value: 'AUD' },
      { label: 'CAD (C$)', value: 'CAD' },
      { label: 'JPY (¥)', value: 'JPY' }
    ],
    defaultValue: 'GBP',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Travel Finance, Budgets & Dashboard',
    validator: enumValidator(['GBP', 'USD', 'EUR', 'CHF', 'AUD', 'CAD', 'JPY'])
  },
  {
    id: 'currencySymbolPosition',
    category: 'finance',
    group: 'advanced',
    label: 'Currency Symbol Position',
    description: 'Place the currency symbol before (£120.00) or after (120.00 £) amounts.',
    keywords: ['symbol', 'before', 'after', 'currency', 'format'],
    type: 'select',
    options: [
      { label: 'Before amount (£120.00)', value: 'before' },
      { label: 'After amount (120.00 £)', value: 'after' }
    ],
    defaultValue: 'before',
    scope: 'global',
    consumerModule: 'Global currency formatter',
    validator: enumValidator(['before', 'after'])
  },
  {
    id: 'financeDecimals',
    category: 'finance',
    group: 'basic',
    label: 'Decimal Places',
    description: 'Format financial summaries with 2 decimal places or rounded whole units.',
    keywords: ['decimals', 'cents', 'pence', 'whole numbers', 'rounding'],
    type: 'select',
    options: [
      { label: '2 decimals (£125.50)', value: 2 },
      { label: '0 decimals (£126)', value: 0 }
    ],
    defaultValue: 2,
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Global currency formatter',
    validator: (val: unknown) => val === 0 || val === 2
  },
  {
    id: 'financeRoundingMode',
    category: 'finance',
    group: 'advanced',
    label: 'Currency Rounding Method',
    description: 'Rounding mode applied when formatting converted or truncated amounts.',
    keywords: ['rounding', 'nearest', 'floor', 'ceil', 'currency'],
    type: 'select',
    options: [
      { label: 'Standard Nearest', value: 'nearest' },
      { label: 'Round Down (Floor)', value: 'floor' },
      { label: 'Round Up (Ceiling)', value: 'ceil' }
    ],
    defaultValue: 'nearest',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Global currency formatter',
    validator: enumValidator(['nearest', 'floor', 'ceil'])
  },
  {
    id: 'financeWarningThresholdPct',
    category: 'finance',
    group: 'basic',
    label: 'Budget Warning Threshold (%)',
    description: 'Trigger budget attention alerts when committed/actual spend crosses this percentage.',
    keywords: ['budget', 'warning', 'threshold', 'percent', 'overspend'],
    type: 'number',
    min: 10,
    max: 100,
    step: 5,
    defaultValue: 85,
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Finance Intelligence & Assistant',
    validator: numberRange(10, 100)
  },
  {
    id: 'financeShowEstimatesInSummary',
    category: 'finance',
    group: 'basic',
    label: 'Include Unspent Estimates in Totals',
    description: 'Include planned unvisited estimates alongside committed expenses in financial rollups.',
    keywords: ['estimates', 'budget', 'actual', 'summary'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Finance Intelligence',
    validator: boolValidator
  },
  {
    id: 'financeShowCostBreakdownByCategory',
    category: 'finance',
    group: 'advanced',
    label: 'Show Category Cost Breakdown Charts',
    description: 'Display detailed category spend breakdowns inside Travel Finance.',
    keywords: ['breakdown', 'categories', 'charts', 'finance'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Finance workspace',
    validator: boolValidator
  },
  {
    id: 'enableCurrencyConverter',
    category: 'finance',
    group: 'basic',
    label: 'Enable Currency Converter Tool',
    description: 'Show quick conversion widgets using local reference exchange rates.',
    keywords: ['converter', 'fx', 'exchange rate', 'currency'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Finance & Expense modals',
    validator: boolValidator
  },
  {
    id: 'financeShowExchangeRateSource',
    category: 'finance',
    group: 'advanced',
    label: 'Show Exchange Rate Source & Baseline Date',
    description: 'Display transparent attribution for built-in cached reference FX rates.',
    keywords: ['fx', 'source', 'ecb', 'rates', 'disclosure'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Finance workspace',
    validator: boolValidator
  },

  // ======================== G. JOURNAL & KNOWLEDGE ========================
  {
    id: 'journalDefaultStatus',
    category: 'journal',
    group: 'basic',
    label: 'Default Journal Entry Status',
    description: 'Initial status for new Travel Journal entries and post-trip retrospectives.',
    keywords: ['journal', 'draft', 'published', 'memories'],
    type: 'select',
    options: [
      { label: 'Published', value: 'published' },
      { label: 'Draft (Review later)', value: 'draft' }
    ],
    defaultValue: 'published',
    scope: 'global',
    consumerModule: 'Travel Journal',
    validator: enumValidator(['published', 'draft'])
  },
  {
    id: 'journalDefaultLayout',
    category: 'journal',
    group: 'basic',
    label: 'Default Journal Display Layout',
    description: 'Choose editorial cards, chronological timeline, or dense compact list in Journal.',
    keywords: ['journal', 'layout', 'cards', 'timeline', 'compact'],
    type: 'select',
    options: [
      { label: 'Editorial Cards', value: 'cards' },
      { label: 'Chronological Timeline', value: 'timeline' },
      { label: 'Compact Ledger List', value: 'compact_list' }
    ],
    defaultValue: 'cards',
    scope: 'global',
    consumerModule: 'Travel Journal',
    validator: enumValidator(['cards', 'timeline', 'compact_list'])
  },
  {
    id: 'journalDefaultCategories',
    category: 'journal',
    group: 'advanced',
    label: 'Preferred Journal Categories',
    description: 'Curated memory categories presented when tagging new journal entries.',
    keywords: ['journal', 'tags', 'categories', 'food', 'culture'],
    type: 'string_list',
    defaultValue: ['Highlights', 'Food & Drink', 'Culture & Sights', 'Transit & Logistics'],
    scope: 'global',
    consumerModule: 'Travel Journal'
  },
  {
    id: 'journalShowGeoPins',
    category: 'journal',
    group: 'basic',
    label: 'Show Location & Geo Pins on Memories',
    description: 'Display saved destination coordinates and location labels alongside entries.',
    keywords: ['geo', 'pins', 'location', 'journal', 'coordinates'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Journal',
    validator: boolValidator
  },
  {
    id: 'notesPracticalOrder',
    category: 'journal',
    group: 'advanced',
    label: 'Trip Notes Practical Info Order',
    description: 'Show emergency contacts and safety notes first or follow standard note layout.',
    keywords: ['notes', 'emergency', 'practical', 'safety', 'order'],
    type: 'select',
    options: [
      { label: 'Standard (Notes → Clips → Practical)', value: 'standard' },
      { label: 'Emergency & Safety First', value: 'emergency_first' }
    ],
    defaultValue: 'standard',
    scope: 'global',
    consumerModule: 'Trip Notes tab',
    validator: enumValidator(['standard', 'emergency_first'])
  },
  {
    id: 'journalIncludeInGlobalSearch',
    category: 'journal',
    group: 'basic',
    label: 'Include Journal in Global Search (Cmd+K)',
    description: 'Index published and draft journal reflections inside Command Palette search.',
    keywords: ['search', 'journal', 'cmd+k', 'index'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Global Search engine',
    validator: boolValidator
  },
  {
    id: 'journalPrivacyDefault',
    category: 'journal',
    group: 'advanced',
    label: 'Default Journal Sharing Posture',
    description: 'Keep journal entries private local-only by default or mark eligible for trip shares.',
    keywords: ['privacy', 'share', 'journal', 'local'],
    type: 'select',
    options: [
      { label: 'Private Local-Only', value: 'private_local' },
      { label: 'Shareable with Trip Summary', value: 'shareable' }
    ],
    defaultValue: 'private_local',
    scope: 'global',
    consumerModule: 'Travel Journal & Sharing',
    validator: enumValidator(['private_local', 'shareable'])
  },

  // ======================== H. PACKING & PREPARATION ========================
  {
    id: 'packingDefaultView',
    category: 'packing',
    group: 'basic',
    label: 'Default Packing Workspace Layout',
    description: 'Open Packing grouped by Checklist, Packing Category, or Journey Stage.',
    keywords: ['packing', 'view', 'checklist', 'category', 'stage'],
    type: 'select',
    options: [
      { label: 'Unified Checklist', value: 'checklist' },
      { label: 'Grouped by Category', value: 'by_category' },
      { label: 'Grouped by Travel Stage', value: 'by_stage' }
    ],
    defaultValue: 'checklist',
    scope: 'global',
    consumerModule: 'Packing & Preparation',
    validator: enumValidator(['checklist', 'by_category', 'by_stage'])
  },
  {
    id: 'packingDefaultQuantity',
    category: 'packing',
    group: 'basic',
    label: 'Default New Packing Item Quantity',
    description: 'Initial item count when adding a new entry to a packing list.',
    keywords: ['packing', 'quantity', 'count', 'default'],
    type: 'number',
    min: 1,
    max: 20,
    step: 1,
    defaultValue: 1,
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Packing Workspace & Trip Packing',
    validator: numberRange(1, 20)
  },
  {
    id: 'packingWeightUnit',
    category: 'packing',
    group: 'basic',
    label: 'Luggage Weight Units',
    description: 'Preferred weight unit for luggage allowances and bag weight estimates.',
    keywords: ['weight', 'kg', 'lb', 'pounds', 'kilograms', 'luggage'],
    type: 'select',
    options: [
      { label: 'Kilograms (kg)', value: 'kg' },
      { label: 'Pounds (lb)', value: 'lb' }
    ],
    defaultValue: 'kg',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Packing & Luggage workspace',
    validator: enumValidator(['kg', 'lb'])
  },
  {
    id: 'packingTempUnit',
    category: 'packing',
    group: 'basic',
    label: 'Climate / Temperature Units',
    description: 'Preferred temperature unit in climate and packing guidance notices.',
    keywords: ['temperature', 'celsius', 'fahrenheit', 'weather', 'climate'],
    type: 'select',
    options: [
      { label: 'Celsius (°C)', value: 'C' },
      { label: 'Fahrenheit (°F)', value: 'F' }
    ],
    defaultValue: 'C',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Packing weather guidance',
    validator: enumValidator(['C', 'F'])
  },
  {
    id: 'packingShowCompletionPct',
    category: 'packing',
    group: 'advanced',
    label: 'Show Packing Completion Percentage',
    description: 'Display progress percentages alongside packed item counts.',
    keywords: ['completion', 'progress', 'percentage', 'packing'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Packing & Readiness',
    validator: boolValidator
  },
  {
    id: 'packingIncludeWeatherGuidance',
    category: 'packing',
    group: 'basic',
    label: 'Include Climate Packing Guidance',
    description: 'Display seasonal climate guidance notices (local heuristic; live weather APIs are not active).',
    keywords: ['weather', 'climate', 'packing', 'suggestions'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Packing intelligence',
    unavailableNote: 'Uses destination & date heuristics; live weather forecast APIs are inactive in £0 local-first builds.',
    validator: boolValidator
  },
  {
    id: 'packingCustomCategories',
    category: 'packing',
    group: 'advanced',
    label: 'Custom Packing Categories',
    description: 'Personal packing sections added to item pickers alongside defaults.',
    keywords: ['packing', 'categories', 'custom', 'luggage'],
    type: 'string_list',
    defaultValue: ['Clothing', 'Footwear', 'Toiletries', 'Electronics', 'Documents', 'Health'],
    scope: 'global',
    consumerModule: 'Packing & Preparation'
  },

  // ======================== I. TRAVEL INTELLIGENCE & MAPS ========================
  {
    id: 'assistantSuggestionMode',
    category: 'intelligence',
    group: 'basic',
    label: 'Travel Assistant Suggestion Mode',
    description: 'Surface proactive planning insights automatically or display guidance only when asked.',
    keywords: ['assistant', 'proactive', 'on demand', 'travel day', 'quick mode'],
    type: 'select',
    options: [
      { label: 'Proactive Signals & Prompts', value: 'proactive' },
      { label: 'On-Demand Q&A Only', value: 'on_demand' }
    ],
    defaultValue: 'proactive',
    scope: 'global',
    consumerModule: 'Travel Assistant & Dashboard',
    validator: enumValidator(['proactive', 'on_demand'])
  },
  {
    id: 'assistantWarningSensitivity',
    category: 'intelligence',
    group: 'basic',
    label: 'Assistant Warning Sensitivity',
    description: 'Control whether informational, attention, or only critical warnings are surfaced.',
    keywords: ['warning', 'sensitivity', 'alerts', 'critical', 'assistant'],
    type: 'select',
    options: [
      { label: 'All Insights (Critical, Attention & Info)', value: 'all' },
      { label: 'Important & Critical Only', value: 'important_only' },
      { label: 'Critical Issues Only', value: 'critical_only' }
    ],
    defaultValue: 'all',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Travel Assistant insights engine',
    validator: enumValidator(['all', 'important_only', 'critical_only'])
  },
  {
    id: 'assistantConfirmActions',
    category: 'intelligence',
    group: 'basic',
    label: 'Require Manual Confirmation for Actions',
    description: 'Require explicit approval before Assistant proposals create tasks, budget items, or journal drafts.',
    keywords: ['confirm', 'approval', 'safety', 'assistant'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Assistant actions',
    validator: boolValidator
  },
  {
    id: 'assistantShowEvidenceDetails',
    category: 'intelligence',
    group: 'advanced',
    label: 'Show 6-Tier Evidence Classification',
    description: 'Display provenance labels (Recorded Booking, Inference, Estimate) alongside assistant answers.',
    keywords: ['evidence', 'provenance', 'citations', 'assistant'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Assistant responses',
    validator: boolValidator
  },
  {
    id: 'personalisationEnabled',
    category: 'intelligence',
    group: 'basic',
    label: 'Enable Personal Travel Intelligence',
    description: 'Use local trip history and preferences to tailor recommendations across Discover & Assistant.',
    keywords: ['personalisation', 'intelligence', 'learning', 'ai'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Personal Intelligence engine',
    validator: boolValidator
  },
  {
    id: 'showInferredPreferences',
    category: 'intelligence',
    group: 'advanced',
    label: 'Show Inferred Travel Patterns',
    description: 'Surface observable habits derived from your saved trips and bookings.',
    keywords: ['inferred', 'habits', 'patterns', 'preferences'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Profile & Intelligence',
    validator: boolValidator
  },
  {
    id: 'allowPreferenceSuggestions',
    category: 'intelligence',
    group: 'advanced',
    label: 'Allow Preference Promotion Prompts',
    description: 'Suggest saving recurring inferred habits as confirmed traveller preferences.',
    keywords: ['suggest', 'promote', 'preferences'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Profile & Intelligence',
    validator: boolValidator
  },
  {
    id: 'excludePrivateDataFromSearchAndAI',
    category: 'intelligence',
    group: 'basic',
    label: 'Isolate Sensitive Documents from Search & AI',
    description: 'Keep passport numbers, national IDs, and private notes excluded from Global Search and Assistant context.',
    keywords: ['privacy', 'search', 'ai', 'passport', 'redact', 'exclude'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Global Search & Assistant',
    validator: boolValidator
  },
  {
    id: 'readinessShowOptionalDimensions',
    category: 'intelligence',
    group: 'advanced',
    label: 'Include Optional Dimensions in Readiness',
    description: 'Factor supplementary packing and attire prep into trip readiness score calculations.',
    keywords: ['readiness', 'score', 'optional', 'dimensions'],
    type: 'boolean',
    defaultValue: true,
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Trip Readiness Engine',
    validator: boolValidator
  },
  {
    id: 'mapDistanceUnit',
    category: 'intelligence',
    group: 'basic',
    label: 'Map Distance Units',
    description: 'Display map scale bars and proximity distances in kilometres or miles.',
    keywords: ['map', 'km', 'miles', 'distance', 'units'],
    type: 'select',
    options: [
      { label: 'Kilometres (km)', value: 'km' },
      { label: 'Miles (mi)', value: 'mi' }
    ],
    defaultValue: 'km',
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'TripMap & ResearchMap',
    validator: enumValidator(['km', 'mi'])
  },
  {
    id: 'mapDefaultLayer',
    category: 'intelligence',
    group: 'advanced',
    label: 'Default Map Base Layer',
    description: 'Select standard Roadmap, Terrain relief, or Satellite tiles when supported by map provider.',
    keywords: ['map', 'layer', 'satellite', 'terrain', 'roadmap'],
    type: 'select',
    options: [
      { label: 'Editorial Roadmap', value: 'roadmap' },
      { label: 'Topographic Terrain', value: 'terrain' },
      { label: 'Satellite Imagery', value: 'satellite' }
    ],
    defaultValue: 'roadmap',
    scope: 'global',
    consumerModule: 'TripMap, ResearchMap & Atlas',
    validator: enumValidator(['roadmap', 'terrain', 'satellite'])
  },
  {
    id: 'mapMarkerClustering',
    category: 'intelligence',
    group: 'advanced',
    label: 'Cluster Dense Map Pins',
    description: 'Group nearby itinerary or research pins when viewing high-density regions.',
    keywords: ['cluster', 'markers', 'pins', 'map'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'TripMap & ResearchMap',
    validator: boolValidator
  },
  {
    id: 'showItineraryMap',
    category: 'intelligence',
    group: 'basic',
    label: 'Show Interactive Itinerary Map',
    description: 'Render interactive location maps alongside Trip Plan items.',
    keywords: ['itinerary', 'map', 'places'],
    type: 'boolean',
    defaultValue: true,
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Trip Plan workspace',
    validator: boolValidator
  },
  {
    id: 'showResearchMap',
    category: 'intelligence',
    group: 'basic',
    label: 'Show Research & Discovery Map',
    description: 'Render interactive maps inside Trip Research & Discover views.',
    keywords: ['research', 'map', 'discover'],
    type: 'boolean',
    defaultValue: true,
    scope: 'trip',
    tripOverridable: true,
    consumerModule: 'Trip Research workspace',
    validator: boolValidator
  },
  {
    id: 'atlasShowResearchedDestinations',
    category: 'intelligence',
    group: 'advanced',
    label: 'Include Researched Destinations in Atlas',
    description: 'Plot shortlisted future destinations alongside booked and visited countries in Travel Atlas.',
    keywords: ['atlas', 'countries', 'destinations', 'research'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Atlas',
    validator: boolValidator
  },
  {
    id: 'atlasShowIncompleteDataNotices',
    category: 'intelligence',
    group: 'advanced',
    label: 'Show Data Completeness Notices in Atlas',
    description: 'Disclose when historical trips lack date or country metadata for accurate mapping.',
    keywords: ['atlas', 'incomplete', 'notices', 'disclosures'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Travel Atlas',
    validator: boolValidator
  },

  // ======================== J. NOTIFICATIONS & REMINDERS ========================
  {
    id: 'inAppRemindersEnabled',
    category: 'notifications',
    group: 'basic',
    label: 'Enable In-App Reminder Engine',
    description: 'Compute upcoming check-in, expiry, deadline, and task reminders inside Trip Planner.',
    keywords: ['reminders', 'notifications', 'alerts', 'in-app', 'turn on'],
    type: 'boolean',
    defaultValue: true,
    scope: 'global',
    consumerModule: 'Tasks & Reminders engine',
    unavailableNote: 'In-app reminders only; device push, email, and SMS alerts are inactive in £0 local-first mode.',
    validator: boolValidator
  },
  {
    id: 'documentExpiryReminderDays',
    category: 'notifications',
    group: 'basic',
    label: 'Primary Document Expiry Warning Lead (Days)',
    description: 'Days before expiry to warn on passports, visas, and travel insurance policies (30–730).',
    keywords: ['passport', 'visa', 'expiry', 'lead', 'days', 'warning', 'insurance'],
    type: 'number',
    min: 30,
    max: 730,
    step: 15,
    defaultValue: 180,
    scope: 'global',
    consumerModule: 'Document Wallet & Assistant',
    validator: numberRange(30, 730)
  },
  {
    id: 'secondaryReminderDays',
    category: 'notifications',
    group: 'basic',
    label: 'Urgent Document Expiry Lead (Days)',
    description: 'Escalated critical warning threshold when a document approaches expiry (7–180 days).',
    keywords: ['urgent', 'critical', 'passport', 'expiry', 'days'],
    type: 'number',
    min: 7,
    max: 180,
    step: 1,
    defaultValue: 30,
    scope: 'global',
    consumerModule: 'Document Wallet & Assistant',
    validator: numberRange(7, 180)
  },
  {
    id: 'reminderDefaultPriority',
    category: 'notifications',
    group: 'advanced',
    label: 'Default Priority for Converted Reminders',
    description: 'Priority assigned when promoting an in-app reminder into an actionable travel task.',
    keywords: ['reminder', 'priority', 'task', 'urgent'],
    type: 'select',
    options: [
      { label: 'Low', value: 'low' },
      { label: 'Medium', value: 'medium' },
      { label: 'High', value: 'high' },
      { label: 'Urgent', value: 'urgent' }
    ],
    defaultValue: 'high',
    scope: 'global',
    consumerModule: 'Tasks & Reminders',
    validator: enumValidator(['low', 'medium', 'high', 'urgent'])
  },
  {
    id: 'reminderCategoriesEnabled',
    category: 'notifications',
    group: 'basic',
    label: 'Enabled In-App Reminder Categories',
    description: 'Choose which record types generate active in-app reminders.',
    keywords: ['categories', 'documents', 'reservations', 'tasks', 'calendar'],
    type: 'string_list',
    defaultValue: ['documents', 'reservations', 'tasks', 'calendar', 'readiness'],
    scope: 'global',
    consumerModule: 'In-app Reminder Evaluator'
  },

  // ======================== K. DATA, PRIVACY & INTEGRATIONS ========================
  {
    id: 'autoBackupReminderDays',
    category: 'data',
    group: 'basic',
    label: 'Local Backup Reminder Interval (Days)',
    description: 'Suggest downloading a JSON/ZIP backup after this many days without a manual export (0 disables).',
    keywords: ['backup', 'reminder', 'export', 'zip', 'json', 'days'],
    type: 'number',
    min: 0,
    max: 90,
    step: 1,
    defaultValue: 14,
    scope: 'system',
    consumerModule: 'Data & Backup workspace',
    validator: numberRange(0, 90)
  },
  {
    id: 'githubEnabled',
    category: 'data',
    group: 'advanced',
    label: 'Enable GitHub Repository Sync',
    description: 'Synchronise your local JSON ledger to a private GitHub repository using a Personal Access Token.',
    keywords: ['github', 'sync', 'cloud', 'backup', 'repository'],
    type: 'boolean',
    defaultValue: false,
    scope: 'system',
    consumerModule: 'GitHub Sync integration',
    validator: boolValidator
  }
];

export function getSettingDefinition(id: keyof Settings | string): SettingDefinition | undefined {
  return SETTINGS_REGISTRY.find(s => s.id === id);
}

export function validateSettingValue(id: keyof Settings | string, value: unknown): boolean {
  const def = getSettingDefinition(id);
  if (!def) return true;
  if (def.validator) return def.validator(value);
  if (def.type === 'boolean') return typeof value === 'boolean';
  if (def.type === 'number') {
    if (typeof value !== 'number' || !Number.isFinite(value)) return false;
    if (def.min != null && value < def.min) return false;
    if (def.max != null && value > def.max) return false;
    return true;
  }
  if (def.type === 'select' && def.options) {
    return def.options.some(o => o.value === value);
  }
  if (def.type === 'string_list') {
    return Array.isArray(value);
  }
  return true;
}

export function validateSettings(settings: Partial<Settings>): {
  valid: boolean;
  sanitized: Partial<Settings>;
  errors: { key: string; message: string }[];
} {
  const errors: { key: string; message: string }[] = [];
  const sanitized: Record<string, unknown> = { ...settings };

  SETTINGS_REGISTRY.forEach(def => {
    const val = sanitized[def.id];
    if (val === undefined) return;
    if (!validateSettingValue(def.id, val)) {
      errors.push({
        key: String(def.id),
        message: `Invalid value for ${def.label}; restored safe default.`
      });
      sanitized[def.id] = Array.isArray(def.defaultValue)
        ? [...def.defaultValue]
        : def.defaultValue;
    }
  });

  // Ensure secondary document expiry lead never exceeds primary lead
  const pLead = typeof sanitized.documentExpiryReminderDays === 'number' ? sanitized.documentExpiryReminderDays : 180;
  const sLead = typeof sanitized.secondaryReminderDays === 'number' ? sanitized.secondaryReminderDays : 30;
  if (sLead > pLead) {
    sanitized.secondaryReminderDays = Math.min(pLead, 30);
  }

  return {
    valid: errors.length === 0,
    sanitized: sanitized as Partial<Settings>,
    errors
  };
}

export function resetSingleSetting(currentSettings: Settings, settingId: keyof Settings): Settings {
  const def = getSettingDefinition(settingId);
  if (!def) return currentSettings;
  const resetVal = Array.isArray(def.defaultValue) ? [...def.defaultValue] : def.defaultValue;
  return {
    ...currentSettings,
    [settingId]: resetVal
  };
}

export function resetCategoryToDefaults(
  currentSettings: Settings,
  category: SettingsCategoryCode
): Settings {
  const next: Record<string, unknown> = { ...currentSettings };
  SETTINGS_REGISTRY.filter(def => def.category === category).forEach(def => {
    // Preserve sensitive credentials & tokens when resetting Data category preferences
    if (def.id === 'githubEnabled' && category === 'data') {
      next[def.id] = false;
      return;
    }
    next[def.id] = Array.isArray(def.defaultValue) ? [...def.defaultValue] : def.defaultValue;
  });
  return next as unknown as Settings;
}

export function restoreDefaultConfiguration(currentSettings?: Partial<Settings>): Settings {
  const base: Record<string, unknown> = {
    mapsApiKey: currentSettings?.mapsApiKey ?? '',
    githubToken: currentSettings?.githubToken ?? '',
    githubOwner: currentSettings?.githubOwner ?? '',
    githubRepo: currentSettings?.githubRepo ?? '',
    githubPath: currentSettings?.githubPath ?? 'data.json',
    githubBranch: currentSettings?.githubBranch ?? 'main',
    githubSha: currentSettings?.githubSha ?? null,
    githubLastSyncAt: currentSettings?.githubLastSyncAt ?? null,
    disabledTabs: ['attire', 'hauls'],
    activeProfileId: 'balanced',
    reminderRules: defaultReminderRules()
  };

  SETTINGS_REGISTRY.forEach(def => {
    base[def.id] = Array.isArray(def.defaultValue) ? [...def.defaultValue] : def.defaultValue;
  });

  return base as unknown as Settings;
}

/**
 * Resolves effective settings for a specific trip, cleanly inheriting
 * global Settings wherever trip.settingsOverride omits a value.
 */
export function resolveTripSettings(globalSettings: Settings, trip?: Trip | null): Settings {
  if (!trip || !trip.settingsOverride) return globalSettings;
  const merged: Record<string, unknown> = { ...globalSettings };
  (Object.keys(trip.settingsOverride) as TripOverridableSettingKey[]).forEach(key => {
    const v = trip.settingsOverride?.[key];
    if (v !== undefined) merged[key] = v;
  });
  return merged as unknown as Settings;
}

export interface SettingDiffEntry {
  id: string;
  label: string;
  category: SettingsCategoryCode;
  before: unknown;
  after: unknown;
}

export function diffSettings(a: Partial<Settings>, b: Partial<Settings>): SettingDiffEntry[] {
  const diffs: SettingDiffEntry[] = [];
  SETTINGS_REGISTRY.forEach(def => {
    const av = (a as Record<string, unknown>)[def.id];
    const bv = (b as Record<string, unknown>)[def.id];
    const before = av === undefined ? def.defaultValue : av;
    const after = bv === undefined ? def.defaultValue : bv;
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      diffs.push({
        id: String(def.id),
        label: def.label,
        category: def.category,
        before,
        after
      });
    }
  });
  return diffs;
}
