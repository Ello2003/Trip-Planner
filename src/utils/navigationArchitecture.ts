import { TRIP_TAB_LABELS, type Settings, type TrashTrip, type Trip } from '../types.ts';
import type { DashNavTab } from './uiPrefs.ts';

export type NavigationScope = 'global' | 'trip_detail' | 'trip_workspace';

export type ContextCapability = 'global_only' | 'trip_capable' | 'trip_anchored';

export interface TripOriginContext {
  tripId: string;
  tripTab: string;
}

export interface WorkspaceViewState {
  subView?: string;
  detailId?: string;
  detailLabel?: string;
  searchQuery?: string;
  tripFilter?: string;
  categoryFilter?: string;
  statusFilter?: string;
  calendarDate?: string;
  calendarView?: string;
  scrollY?: number;
}

export interface AppRoute {
  scope: NavigationScope;
  dashTab: DashNavTab;
  tripId: string | null;
  tripTab: string;
  originTrip: TripOriginContext | null;
  viewState?: WorkspaceViewState;
}

export interface BreadcrumbSegment {
  id: string;
  label: string;
  kind: 'root' | 'trip' | 'workspace' | 'trip_tab' | 'detail';
  isCurrent: boolean;
  action?:
    | { type: 'global_tab'; dashTab: DashNavTab }
    | { type: 'trip_detail'; tripId: string; tripTab: string }
    | { type: 'clear_detail' };
}

export interface PrincipalDestinationSpec {
  id: string;
  order: number;
  name: string;
  primaryTab: DashNavTab;
  childTabs: DashNavTab[];
  purpose: string;
  parentId: string | null;
  contextSupport: 'global' | 'trip' | 'both';
  connectsTo: string[];
  defaultReturnTripTab: string;
}

export interface WorkspaceNavMeta {
  id: DashNavTab;
  principalDestinationId: string;
  title: string;
  shortTitle: string;
  parentTab: DashNavTab | null;
  contextMode: ContextCapability;
  defaultReturnTripTab: string;
  connectedTabs: DashNavTab[];
  supportsDetailBreadcrumb: boolean;
}

export interface TripWorkspaceLink {
  id: string;
  label: string;
  shortLabel: string;
  kind: 'trip_tab' | 'workspace';
  targetTab: string; // tripTab when kind === 'trip_tab', DashNavTab when kind === 'workspace'
  defaultReturnTripTab: string;
}

export const KNOWN_TRIP_TABS = [
  'budget',
  'charts',
  'plan',
  'research',
  'notes',
  'posttrip',
  'packing',
  'attire',
  'hauls'
] as const;

export const PRINCIPAL_DESTINATIONS: PrincipalDestinationSpec[] = [
  {
    id: 'command_centre',
    order: 1,
    name: 'Command Centre',
    primaryTab: 'trips',
    childTabs: ['travel_day', 'readiness', 'tasks'],
    purpose: 'Executive travel overview, upcoming spotlights, action alerts, KPI portfolio metrics, and quick workspace access.',
    parentId: null,
    contextSupport: 'global',
    connectsTo: ['my_trips', 'itinerary_calendar', 'reservations', 'travel_finance', 'discover_research', 'travel_assistant', 'settings'],
    defaultReturnTripTab: 'budget'
  },
  {
    id: 'discover_research',
    order: 2,
    name: 'Discover & Research',
    primaryTab: 'discover',
    childTabs: [],
    purpose: 'Cross-trip research library, destination collections, side-by-side comparison matrix, and promotion to trip itineraries.',
    parentId: 'command_centre',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'travel_atlas', 'itinerary_calendar'],
    defaultReturnTripTab: 'research'
  },
  {
    id: 'my_trips',
    order: 3,
    name: 'My Trips',
    primaryTab: 'trips',
    childTabs: ['archive'],
    purpose: 'Trip portfolio management and the central Trip Detail workspace (overview, budget, charts, itinerary, research, notes, visited, packing).',
    parentId: 'command_centre',
    contextSupport: 'both',
    connectsTo: ['itinerary_calendar', 'reservations', 'flights_transport', 'travel_finance', 'packing_prep', 'journal_memories', 'travel_atlas', 'travel_profile_wallet', 'settings'],
    defaultReturnTripTab: 'budget'
  },
  {
    id: 'itinerary_calendar',
    order: 4,
    name: 'Itinerary & Calendar',
    primaryTab: 'calendar',
    childTabs: ['master_itinerary'],
    purpose: 'Unified month/week/day/timeline Travel Calendar, Master Travel Itinerary chronicle, and scheduling conflict checks.',
    parentId: 'my_trips',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'reservations', 'flights_transport', 'packing_prep'],
    defaultReturnTripTab: 'plan'
  },
  {
    id: 'reservations',
    order: 5,
    name: 'Reservations',
    primaryTab: 'reservations',
    childTabs: ['inbox'],
    purpose: 'Booking records, confirmation references, payment/cancellation tracking, and Travel Inbox document extraction.',
    parentId: 'my_trips',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'itinerary_calendar', 'flights_transport', 'travel_finance'],
    defaultReturnTripTab: 'plan'
  },
  {
    id: 'flights_transport',
    order: 6,
    name: 'Flights & Transport',
    primaryTab: 'flights_transport',
    childTabs: [],
    purpose: 'Multi-leg flight segments, layover connection risk checks, rail/ferry/car hire, and multimodal transit sequence.',
    parentId: 'my_trips',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'reservations', 'itinerary_calendar', 'travel_profile_wallet'],
    defaultReturnTripTab: 'plan'
  },
  {
    id: 'travel_profile_wallet',
    order: 7,
    name: 'Travel Profile & Wallet',
    primaryTab: 'wallet',
    childTabs: ['travellers', 'requirements', 'loyalty', 'sharing'],
    purpose: 'Traveller preferences, passports & document vault with masking, entry requirements, loyalty programmes, and companion sharing.',
    parentId: 'command_centre',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'flights_transport', 'packing_prep', 'travel_assistant'],
    defaultReturnTripTab: 'notes'
  },
  {
    id: 'travel_atlas',
    order: 8,
    name: 'Travel Atlas',
    primaryTab: 'atlas',
    childTabs: [],
    purpose: 'Interactive geographic memory and planned destination map distinguishing visited vs booked vs planned vs researched places.',
    parentId: 'command_centre',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'discover_research', 'journal_memories'],
    defaultReturnTripTab: 'plan'
  },
  {
    id: 'journal_memories',
    order: 9,
    name: 'Journal & Memories',
    primaryTab: 'journal',
    childTabs: [],
    purpose: 'Chronological trip diaries, photo gallery links, and grounded trip retrospectives.',
    parentId: 'my_trips',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'travel_atlas'],
    defaultReturnTripTab: 'notes'
  },
  {
    id: 'travel_finance',
    order: 10,
    name: 'Travel Finance',
    primaryTab: 'charts',
    childTabs: [],
    purpose: 'Multi-currency expense ledger, budget targets, actual vs committed vs estimated tracking, and exchange-rate reporting.',
    parentId: 'my_trips',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'reservations'],
    defaultReturnTripTab: 'budget'
  },
  {
    id: 'packing_prep',
    order: 11,
    name: 'Packing & Preparation',
    primaryTab: 'packing',
    childTabs: ['readiness', 'tasks', 'travel_day'],
    purpose: 'Trip packing lists, reusable templates, 12-dimension Trip Readiness checks, preparation tasks, and Travel Day execution.',
    parentId: 'my_trips',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'itinerary_calendar', 'travel_profile_wallet'],
    defaultReturnTripTab: 'packing'
  },
  {
    id: 'travel_assistant',
    order: 12,
    name: 'Travel Assistant',
    primaryTab: 'assistant',
    childTabs: [],
    purpose: 'Grounded 6-tier evidence assistant with confirmation-gated trip and task actions.',
    parentId: 'command_centre',
    contextSupport: 'both',
    connectsTo: ['my_trips', 'itinerary_calendar', 'reservations', 'travel_finance', 'packing_prep'],
    defaultReturnTripTab: 'plan'
  },
  {
    id: 'settings_personalisation',
    order: 13,
    name: 'Settings & Personalisation',
    primaryTab: 'settings',
    childTabs: [],
    purpose: 'Personalisation & Control Centre, custom profiles, per-trip overrides, navigation customization, and local/ZIP/GitHub backups.',
    parentId: 'command_centre',
    contextSupport: 'both',
    connectsTo: ['command_centre', 'my_trips'],
    defaultReturnTripTab: 'budget'
  }
];

export const WORKSPACE_CATALOG: Record<DashNavTab, WorkspaceNavMeta> = {
  trips: {
    id: 'trips',
    principalDestinationId: 'command_centre',
    title: 'Command Centre & My Trips',
    shortTitle: 'My Trips',
    parentTab: null,
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'budget',
    connectedTabs: ['calendar', 'reservations', 'charts', 'discover', 'readiness', 'travel_day'],
    supportsDetailBreadcrumb: false
  },
  discover: {
    id: 'discover',
    principalDestinationId: 'discover_research',
    title: 'Discover & Research',
    shortTitle: 'Discover',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'research',
    connectedTabs: ['atlas', 'calendar', 'trips'],
    supportsDetailBreadcrumb: true
  },
  calendar: {
    id: 'calendar',
    principalDestinationId: 'itinerary_calendar',
    title: 'Travel Calendar',
    shortTitle: 'Calendar',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['master_itinerary', 'reservations', 'flights_transport', 'tasks'],
    supportsDetailBreadcrumb: true
  },
  master_itinerary: {
    id: 'master_itinerary',
    principalDestinationId: 'itinerary_calendar',
    title: 'Master Travel Itinerary',
    shortTitle: 'Master Itinerary',
    parentTab: 'calendar',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['calendar', 'reservations', 'flights_transport'],
    supportsDetailBreadcrumb: true
  },
  reservations: {
    id: 'reservations',
    principalDestinationId: 'reservations',
    title: 'Reservations',
    shortTitle: 'Reservations',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['inbox', 'calendar', 'flights_transport', 'charts'],
    supportsDetailBreadcrumb: true
  },
  inbox: {
    id: 'inbox',
    principalDestinationId: 'reservations',
    title: 'Travel Inbox',
    shortTitle: 'Inbox',
    parentTab: 'reservations',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['reservations', 'flights_transport'],
    supportsDetailBreadcrumb: true
  },
  flights_transport: {
    id: 'flights_transport',
    principalDestinationId: 'flights_transport',
    title: 'Flights & Transport',
    shortTitle: 'Flights & Transit',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['reservations', 'calendar', 'travel_day', 'loyalty'],
    supportsDetailBreadcrumb: true
  },
  travellers: {
    id: 'travellers',
    principalDestinationId: 'travel_profile_wallet',
    title: 'Travel Profile & Travellers',
    shortTitle: 'Profiles',
    parentTab: 'wallet',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'notes',
    connectedTabs: ['wallet', 'requirements', 'loyalty', 'sharing'],
    supportsDetailBreadcrumb: true
  },
  wallet: {
    id: 'wallet',
    principalDestinationId: 'travel_profile_wallet',
    title: 'Document Wallet',
    shortTitle: 'Wallet',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'notes',
    connectedTabs: ['travellers', 'requirements', 'loyalty', 'readiness'],
    supportsDetailBreadcrumb: true
  },
  requirements: {
    id: 'requirements',
    principalDestinationId: 'travel_profile_wallet',
    title: 'Travel Requirements',
    shortTitle: 'Requirements',
    parentTab: 'wallet',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'notes',
    connectedTabs: ['wallet', 'readiness', 'tasks'],
    supportsDetailBreadcrumb: true
  },
  loyalty: {
    id: 'loyalty',
    principalDestinationId: 'travel_profile_wallet',
    title: 'Loyalty & Clubs',
    shortTitle: 'Loyalty',
    parentTab: 'wallet',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'notes',
    connectedTabs: ['wallet', 'flights_transport', 'travellers'],
    supportsDetailBreadcrumb: true
  },
  sharing: {
    id: 'sharing',
    principalDestinationId: 'travel_profile_wallet',
    title: 'Sharing & Companions',
    shortTitle: 'Sharing',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'notes',
    connectedTabs: ['travellers', 'wallet'],
    supportsDetailBreadcrumb: false
  },
  atlas: {
    id: 'atlas',
    principalDestinationId: 'travel_atlas',
    title: 'Travel Atlas',
    shortTitle: 'Atlas',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['discover', 'journal', 'archive'],
    supportsDetailBreadcrumb: true
  },
  journal: {
    id: 'journal',
    principalDestinationId: 'journal_memories',
    title: 'Journal & Memories',
    shortTitle: 'Journal',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'notes',
    connectedTabs: ['atlas', 'archive'],
    supportsDetailBreadcrumb: true
  },
  archive: {
    id: 'archive',
    principalDestinationId: 'my_trips',
    title: 'Trip Archive',
    shortTitle: 'Archive',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'budget',
    connectedTabs: ['journal', 'atlas', 'charts'],
    supportsDetailBreadcrumb: true
  },
  charts: {
    id: 'charts',
    principalDestinationId: 'travel_finance',
    title: 'Travel Finance',
    shortTitle: 'Finance',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'budget',
    connectedTabs: ['reservations', 'archive'],
    supportsDetailBreadcrumb: true
  },
  packing: {
    id: 'packing',
    principalDestinationId: 'packing_prep',
    title: 'Packing & Preparation',
    shortTitle: 'Packing',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'packing',
    connectedTabs: ['readiness', 'tasks', 'travel_day'],
    supportsDetailBreadcrumb: true
  },
  readiness: {
    id: 'readiness',
    principalDestinationId: 'packing_prep',
    title: 'Trip Readiness',
    shortTitle: 'Readiness',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['tasks', 'packing', 'wallet', 'requirements', 'travel_day'],
    supportsDetailBreadcrumb: true
  },
  tasks: {
    id: 'tasks',
    principalDestinationId: 'packing_prep',
    title: 'Tasks & Reminders',
    shortTitle: 'Tasks',
    parentTab: 'readiness',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['calendar', 'readiness', 'packing'],
    supportsDetailBreadcrumb: true
  },
  travel_day: {
    id: 'travel_day',
    principalDestinationId: 'packing_prep',
    title: 'Travel Day Operations',
    shortTitle: 'Travel Day',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['flights_transport', 'reservations', 'wallet', 'calendar'],
    supportsDetailBreadcrumb: false
  },
  assistant: {
    id: 'assistant',
    principalDestinationId: 'travel_assistant',
    title: 'Travel Assistant',
    shortTitle: 'Assistant',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'plan',
    connectedTabs: ['trips', 'calendar', 'readiness', 'charts'],
    supportsDetailBreadcrumb: false
  },
  settings: {
    id: 'settings',
    principalDestinationId: 'settings_personalisation',
    title: 'Settings & Personalisation',
    shortTitle: 'Settings',
    parentTab: 'trips',
    contextMode: 'trip_capable',
    defaultReturnTripTab: 'budget',
    connectedTabs: ['trips'],
    supportsDetailBreadcrumb: true
  }
};

export const TRIP_CONTEXT_LINKS: TripWorkspaceLink[] = [
  { id: 'overview', label: 'Overview & Budget', shortLabel: 'Budget', kind: 'trip_tab', targetTab: 'budget', defaultReturnTripTab: 'budget' },
  { id: 'plan', label: 'Itinerary', shortLabel: 'Itinerary', kind: 'trip_tab', targetTab: 'plan', defaultReturnTripTab: 'plan' },
  { id: 'calendar', label: 'Calendar', shortLabel: 'Calendar', kind: 'workspace', targetTab: 'calendar', defaultReturnTripTab: 'plan' },
  { id: 'reservations', label: 'Reservations', shortLabel: 'Bookings', kind: 'workspace', targetTab: 'reservations', defaultReturnTripTab: 'plan' },
  { id: 'flights_transport', label: 'Flights & Transit', shortLabel: 'Flights', kind: 'workspace', targetTab: 'flights_transport', defaultReturnTripTab: 'plan' },
  { id: 'charts', label: 'Finance', shortLabel: 'Finance', kind: 'workspace', targetTab: 'charts', defaultReturnTripTab: 'budget' },
  { id: 'packing', label: 'Packing & Prep', shortLabel: 'Packing', kind: 'workspace', targetTab: 'packing', defaultReturnTripTab: 'packing' },
  { id: 'discover', label: 'Research', shortLabel: 'Research', kind: 'workspace', targetTab: 'discover', defaultReturnTripTab: 'research' },
  { id: 'atlas', label: 'Maps & Atlas', shortLabel: 'Atlas', kind: 'workspace', targetTab: 'atlas', defaultReturnTripTab: 'plan' },
  { id: 'journal', label: 'Journal', shortLabel: 'Journal', kind: 'workspace', targetTab: 'journal', defaultReturnTripTab: 'notes' },
  { id: 'readiness', label: 'Readiness', shortLabel: 'Readiness', kind: 'workspace', targetTab: 'readiness', defaultReturnTripTab: 'plan' },
  { id: 'tasks', label: 'Tasks', shortLabel: 'Tasks', kind: 'workspace', targetTab: 'tasks', defaultReturnTripTab: 'plan' },
  { id: 'travel_day', label: 'Travel Day', shortLabel: 'Travel Day', kind: 'workspace', targetTab: 'travel_day', defaultReturnTripTab: 'plan' },
  { id: 'wallet', label: 'Docs & Wallet', shortLabel: 'Wallet', kind: 'workspace', targetTab: 'wallet', defaultReturnTripTab: 'notes' },
  { id: 'settings', label: 'Trip Settings', shortLabel: 'Overrides', kind: 'workspace', targetTab: 'settings', defaultReturnTripTab: 'budget' }
];

const VALID_DASH_TABS = new Set<string>(Object.keys(WORKSPACE_CATALOG));
const KNOWN_TRIP_TAB_SET = new Set<string>(KNOWN_TRIP_TABS);

export function normalizeDashTab(raw: string | undefined | null): DashNavTab {
  if (!raw) return 'trips';
  if (raw === 'itinerary') return 'master_itinerary';
  if (VALID_DASH_TABS.has(raw)) return raw as DashNavTab;
  return 'trips';
}

export function normalizeLandingTab(raw: string | undefined | null, settings?: Settings): DashNavTab {
  const candidate = normalizeDashTab(raw);
  const hidden = new Set(settings?.hiddenDashTabs || []);
  // Safety: never lock the user onto a hidden landing tab (always allow 'trips' & 'settings')
  if (candidate !== 'trips' && candidate !== 'settings' && hidden.has(candidate)) {
    return 'trips';
  }
  return candidate;
}

export function isValidTripTab(tab: string | undefined | null): tab is string {
  return Boolean(tab && KNOWN_TRIP_TAB_SET.has(tab));
}

export function getTripTabDisplayLabel(tab: string): string {
  return TRIP_TAB_LABELS[tab] || (tab === 'budget' ? 'Budget' : tab);
}

export function getDefaultReturnTabForWorkspace(dashTab: DashNavTab, fallbackTripTab = 'budget'): string {
  return WORKSPACE_CATALOG[dashTab]?.defaultReturnTripTab || fallbackTripTab || 'budget';
}

export function serializeRouteToHash(route: AppRoute): string {
  const vs = route.viewState || {};
  const params = new URLSearchParams();

  if (route.scope === 'trip_detail' && route.tripId) {
    const cleanTab = isValidTripTab(route.tripTab) ? route.tripTab : 'budget';
    const base = `#/trip/${encodeURIComponent(route.tripId)}/${encodeURIComponent(cleanTab)}`;
    if (vs.detailId) params.set('detail', vs.detailId);
    if (vs.subView) params.set('view', vs.subView);
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }

  if (route.scope === 'trip_workspace') {
    const base = `#/workspace/${encodeURIComponent(route.dashTab)}`;
    if (route.originTrip?.tripId) {
      params.set('trip', route.originTrip.tripId);
      if (route.originTrip.tripTab) {
        params.set('returnTab', route.originTrip.tripTab);
      }
    }
    if (vs.subView) params.set('view', vs.subView);
    if (vs.detailId) params.set('detail', vs.detailId);
    if (vs.detailLabel) params.set('detailLabel', vs.detailLabel);
    if (vs.searchQuery) params.set('q', vs.searchQuery);
    if (vs.tripFilter && vs.tripFilter !== 'all') params.set('tf', vs.tripFilter);
    if (vs.categoryFilter && vs.categoryFilter !== 'all') params.set('cat', vs.categoryFilter);
    if (vs.statusFilter && vs.statusFilter !== 'all') params.set('st', vs.statusFilter);
    if (vs.calendarDate) params.set('cd', vs.calendarDate);
    if (vs.calendarView) params.set('cv', vs.calendarView);
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }

  // Global route
  const base = route.dashTab === 'trips' ? '#/' : `#/workspace/${encodeURIComponent(route.dashTab)}`;
  if (vs.subView) params.set('view', vs.subView);
  if (vs.detailId) params.set('detail', vs.detailId);
  if (vs.detailLabel) params.set('detailLabel', vs.detailLabel);
  if (vs.searchQuery) params.set('q', vs.searchQuery);
  if (vs.tripFilter && vs.tripFilter !== 'all') params.set('tf', vs.tripFilter);
  if (vs.categoryFilter && vs.categoryFilter !== 'all') params.set('cat', vs.categoryFilter);
  if (vs.statusFilter && vs.statusFilter !== 'all') params.set('st', vs.statusFilter);
  if (vs.calendarDate) params.set('cd', vs.calendarDate);
  if (vs.calendarView) params.set('cv', vs.calendarView);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function parseHashToRoute(rawHash: string): AppRoute | null {
  if (!rawHash || rawHash === '#' || rawHash === '#/') {
    return rawHash === '#/'
      ? { scope: 'global', dashTab: 'trips', tripId: null, tripTab: 'budget', originTrip: null }
      : null;
  }

  const trimmed = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  if (!trimmed.startsWith('/')) return null;

  const [pathPart, queryPart] = trimmed.split('?');
  const segments = pathPart.split('/').filter(Boolean).map(s => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  const params = new URLSearchParams(queryPart || '');

  const viewState: WorkspaceViewState = {};
  const assignIf = (k: keyof WorkspaceViewState, paramName: string) => {
    const v = params.get(paramName);
    if (v) (viewState as Record<string, string>)[k] = v;
  };
  assignIf('subView', 'view');
  assignIf('detailId', 'detail');
  assignIf('detailLabel', 'detailLabel');
  assignIf('searchQuery', 'q');
  assignIf('tripFilter', 'tf');
  assignIf('categoryFilter', 'cat');
  assignIf('statusFilter', 'st');
  assignIf('calendarDate', 'cd');
  assignIf('calendarView', 'cv');
  const hasViewState = Object.keys(viewState).length > 0;

  if (segments.length === 0 || (segments.length === 1 && segments[0] === 'trips')) {
    return {
      scope: 'global',
      dashTab: 'trips',
      tripId: null,
      tripTab: 'budget',
      originTrip: null,
      ...(hasViewState ? { viewState } : {})
    };
  }

  if (segments[0] === 'trip' && segments[1]) {
    const tripId = segments[1];
    const tripTab = isValidTripTab(segments[2]) ? segments[2] : 'budget';
    return {
      scope: 'trip_detail',
      dashTab: 'trips',
      tripId,
      tripTab,
      originTrip: { tripId, tripTab },
      ...(hasViewState ? { viewState } : {})
    };
  }

  if (segments[0] === 'workspace' && segments[1]) {
    const dashTab = normalizeDashTab(segments[1]);
    const originTripId = params.get('trip');
    const originReturnTab = params.get('returnTab');
    if (originTripId) {
      const returnTab = isValidTripTab(originReturnTab)
        ? originReturnTab
        : getDefaultReturnTabForWorkspace(dashTab, 'budget');
      return {
        scope: 'trip_workspace',
        dashTab,
        tripId: null,
        tripTab: returnTab,
        originTrip: { tripId: originTripId, tripTab: returnTab },
        ...(hasViewState ? { viewState } : {})
      };
    }
    return {
      scope: 'global',
      dashTab,
      tripId: null,
      tripTab: 'budget',
      originTrip: null,
      ...(hasViewState ? { viewState } : {})
    };
  }

  // Fallback shorthand like #/reservations or #/calendar
  if (segments.length === 1 && VALID_DASH_TABS.has(segments[0])) {
    const dashTab = normalizeDashTab(segments[0]);
    const originTripId = params.get('trip');
    if (originTripId) {
      const returnTab = isValidTripTab(params.get('returnTab'))
        ? params.get('returnTab')!
        : getDefaultReturnTabForWorkspace(dashTab, 'budget');
      return {
        scope: 'trip_workspace',
        dashTab,
        tripId: null,
        tripTab: returnTab,
        originTrip: { tripId: originTripId, tripTab: returnTab },
        ...(hasViewState ? { viewState } : {})
      };
    }
    return {
      scope: 'global',
      dashTab,
      tripId: null,
      tripTab: 'budget',
      originTrip: null,
      ...(hasViewState ? { viewState } : {})
    };
  }

  return null;
}

export interface ResolvedRouteResult {
  route: AppRoute;
  activeTrip: Trip | null;
  originTripRecord: Trip | null;
  missingTripNotice: {
    missingTripId: string;
    inTrash: boolean;
    trashedTripName?: string;
    contextKind: 'trip_detail' | 'trip_workspace';
  } | null;
}

export function resolveRouteSafely(
  route: AppRoute,
  trips: Trip[],
  trashedTrips: TrashTrip[] = [],
  settings?: Settings
): ResolvedRouteResult {
  const tripMap = new Map(trips.map(t => [t.id, t]));
  const trashMap = new Map(trashedTrips.map(t => [t.id, t]));

  if (route.scope === 'trip_detail') {
    const found = route.tripId ? tripMap.get(route.tripId) || null : null;
    if (!found) {
      const trashed = route.tripId ? trashMap.get(route.tripId) : undefined;
      return {
        route: {
          scope: 'global',
          dashTab: 'trips',
          tripId: null,
          tripTab: 'budget',
          originTrip: null
        },
        activeTrip: null,
        originTripRecord: null,
        missingTripNotice: route.tripId
          ? {
              missingTripId: route.tripId,
              inTrash: Boolean(trashed),
              trashedTripName: trashed?.name,
              contextKind: 'trip_detail'
            }
          : null
      };
    }
    const cleanTab = isValidTripTab(route.tripTab) ? route.tripTab : 'budget';
    return {
      route: {
        ...route,
        dashTab: 'trips',
        tripId: found.id,
        tripTab: cleanTab,
        originTrip: { tripId: found.id, tripTab: cleanTab }
      },
      activeTrip: found,
      originTripRecord: found,
      missingTripNotice: null
    };
  }

  if (route.scope === 'trip_workspace') {
    const dashTab = normalizeDashTab(route.dashTab);
    const originId = route.originTrip?.tripId || null;
    const foundOrigin = originId ? tripMap.get(originId) || null : null;
    if (!foundOrigin && originId) {
      const trashed = trashMap.get(originId);
      return {
        route: {
          ...route,
          dashTab,
          tripId: null,
          originTrip: route.originTrip
        },
        activeTrip: null,
        originTripRecord: null,
        missingTripNotice: {
          missingTripId: originId,
          inTrash: Boolean(trashed),
          trashedTripName: trashed?.name,
          contextKind: 'trip_workspace'
        }
      };
    }
    return {
      route: {
        ...route,
        dashTab,
        tripId: null
      },
      activeTrip: null,
      originTripRecord: foundOrigin,
      missingTripNotice: null
    };
  }

  // Global scope — never invent a trip association
  const dashTab = route.dashTab === 'trips' ? 'trips' : normalizeLandingTab(route.dashTab, settings);
  return {
    route: {
      ...route,
      scope: 'global',
      dashTab,
      tripId: null,
      originTrip: null
    },
    activeTrip: null,
    originTripRecord: null,
    missingTripNotice: null
  };
}

export function buildBreadcrumbs(params: {
  route: AppRoute;
  activeTrip: Trip | null;
  originTripRecord: Trip | null;
  detailLabel?: string | null;
  previousGlobalTab?: DashNavTab;
}): BreadcrumbSegment[] {
  const { route, activeTrip, originTripRecord, detailLabel, previousGlobalTab } = params;
  const segments: BreadcrumbSegment[] = [];
  const hasDetail = Boolean(detailLabel && detailLabel.trim());

  if (route.scope === 'trip_detail' && activeTrip) {
    const tripTabLabel = getTripTabDisplayLabel(route.tripTab || 'budget');
    segments.push({
      id: 'root-trips',
      label: 'My Trips',
      kind: 'root',
      isCurrent: false,
      action: { type: 'global_tab', dashTab: 'trips' }
    });
    segments.push({
      id: `trip-${activeTrip.id}`,
      label: activeTrip.name,
      kind: 'trip',
      isCurrent: false,
      action: { type: 'trip_detail', tripId: activeTrip.id, tripTab: 'budget' }
    });
    segments.push({
      id: `trip-tab-${route.tripTab}`,
      label: tripTabLabel,
      kind: 'trip_tab',
      isCurrent: !hasDetail,
      action: hasDetail ? { type: 'clear_detail' } : undefined
    });
    if (hasDetail && detailLabel) {
      segments.push({
        id: 'detail-current',
        label: detailLabel.trim(),
        kind: 'detail',
        isCurrent: true
      });
    }
    return segments;
  }

  if (route.scope === 'trip_workspace') {
    const meta = WORKSPACE_CATALOG[route.dashTab];
    segments.push({
      id: 'root-trips',
      label: 'My Trips',
      kind: 'root',
      isCurrent: false,
      action: { type: 'global_tab', dashTab: 'trips' }
    });

    if (originTripRecord) {
      segments.push({
        id: `origin-trip-${originTripRecord.id}`,
        label: originTripRecord.name,
        kind: 'trip',
        isCurrent: false,
        action: {
          type: 'trip_detail',
          tripId: originTripRecord.id,
          tripTab: route.originTrip?.tripTab || meta?.defaultReturnTripTab || 'budget'
        }
      });
    } else if (route.originTrip?.tripId) {
      segments.push({
        id: 'origin-trip-missing',
        label: 'Unavailable Trip',
        kind: 'trip',
        isCurrent: false,
        action: { type: 'global_tab', dashTab: 'trips' }
      });
    }

    // If workspace has a semantic parent different from 'trips' & different from itself (e.g. Calendar -> Master Itinerary)
    if (meta?.parentTab && meta.parentTab !== 'trips' && meta.parentTab !== route.dashTab) {
      // Keep breadcrumb concise: show parent only when it's distinct & clarifying
      const parentMeta = WORKSPACE_CATALOG[meta.parentTab];
      if (parentMeta && parentMeta.id !== 'wallet' && parentMeta.id !== 'readiness') {
        segments.push({
          id: `parent-${parentMeta.id}`,
          label: parentMeta.shortTitle,
          kind: 'workspace',
          isCurrent: false,
          action: { type: 'global_tab', dashTab: parentMeta.id }
        });
      }
    }

    segments.push({
      id: `workspace-${route.dashTab}`,
      label: meta?.shortTitle || route.dashTab,
      kind: 'workspace',
      isCurrent: !hasDetail,
      action: hasDetail ? { type: 'clear_detail' } : undefined
    });

    if (hasDetail && detailLabel) {
      segments.push({
        id: 'detail-current',
        label: detailLabel.trim(),
        kind: 'detail',
        isCurrent: true
      });
    }
    return segments;
  }

  // Global scope
  if (route.dashTab === 'trips') {
    segments.push({
      id: 'root-command',
      label: 'Command Centre',
      kind: 'root',
      isCurrent: !hasDetail,
      action: hasDetail ? { type: 'clear_detail' } : undefined
    });
    if (hasDetail && detailLabel) {
      segments.push({
        id: 'detail-current',
        label: detailLabel.trim(),
        kind: 'detail',
        isCurrent: true
      });
    }
    return segments;
  }

  const meta = WORKSPACE_CATALOG[route.dashTab];
  if (route.dashTab === 'settings' && previousGlobalTab && previousGlobalTab !== 'trips' && previousGlobalTab !== 'settings') {
    const prevMeta = WORKSPACE_CATALOG[previousGlobalTab];
    segments.push({
      id: 'root-command',
      label: 'Command Centre',
      kind: 'root',
      isCurrent: false,
      action: { type: 'global_tab', dashTab: 'trips' }
    });
    if (prevMeta) {
      segments.push({
        id: `prev-${prevMeta.id}`,
        label: prevMeta.shortTitle,
        kind: 'workspace',
        isCurrent: false,
        action: { type: 'global_tab', dashTab: prevMeta.id }
      });
    }
  } else {
    segments.push({
      id: 'root-command',
      label: 'Command Centre',
      kind: 'root',
      isCurrent: false,
      action: { type: 'global_tab', dashTab: 'trips' }
    });
    if (meta?.parentTab && meta.parentTab !== 'trips' && meta.parentTab !== route.dashTab) {
      const parentMeta = WORKSPACE_CATALOG[meta.parentTab];
      if (parentMeta) {
        segments.push({
          id: `parent-${parentMeta.id}`,
          label: parentMeta.shortTitle,
          kind: 'workspace',
          isCurrent: false,
          action: { type: 'global_tab', dashTab: parentMeta.id }
        });
      }
    }
  }

  segments.push({
    id: `workspace-${route.dashTab}`,
    label: meta?.title || route.dashTab,
    kind: 'workspace',
    isCurrent: !hasDetail,
    action: hasDetail ? { type: 'clear_detail' } : undefined
  });

  if (hasDetail && detailLabel) {
    segments.push({
      id: 'detail-current',
      label: detailLabel.trim(),
      kind: 'detail',
      isCurrent: true
    });
  }

  return segments;
}

export function getRouteDocumentTitle(params: {
  route: AppRoute;
  activeTrip: Trip | null;
  originTripRecord: Trip | null;
  detailLabel?: string | null;
}): string {
  const crumbs = buildBreadcrumbs(params);
  const trail = crumbs.map(c => c.label).reverse().slice(0, 2).join(' · ');
  return trail ? `${trail} — Trip Planner` : 'Trip Planner';
}
