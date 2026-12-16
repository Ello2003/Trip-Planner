import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  AppState,
  Trip,
  Category,
  Sheet,
  Settings,
  PlanItem,
  ResearchItem,
  HistoryEntry,
  ReservationItem,
  InboxItem,
  FlightSegment,
  TransportSegment,
  TravellerProfile,
  WalletDocument,
  TravelRequirementRecord,
  LoyaltyMembership,
  TravelTask,
  PackingTemplate,
  DestinationProfile,
  JournalEntry,
  MediaAsset,
  ResearchCollection,
  ResearchLibraryItem,
  SavedResearchSearch,
  AssistantConversationThread,
  APP_VERSION
} from './types';
import {
  loadInitialState,
  saveStateToLocalStorage,
  snapshotHistory,
  loadHistory,
  defaultSeedState,
  resolveExpenseCategory
} from './utils/storage';
import { loadGlobalUi, saveGlobalUi, type DashNavTab } from './utils/uiPrefs';
import { buildReplacementPreview, replaceLedgerSnapshot, type LedgerSnapshot } from './utils/preservation';
import { uid, singleLine, fmt, renameSheetsInState, renameExpenseCategoriesInState } from './utils/helpers';
import { formatCurrencyAmount } from './utils/currency';
import { resolveTripCurrency } from './utils/budget';
import { deleteDocBlobsForTrip } from './utils/docStore';
import { exportZipArchive, inspectZipArchive, restoreZipArchive } from './utils/zipBackup';
import { sanitizeSettingsForExport } from './utils/security';
import { resolveTripSettings } from './utils/settingsRegistry';
import { resolveSyncConflict, type ConflictResolutionStrategy, type SyncConflictRecord } from './utils/cloudSyncEngine';
import { runDataIntegrityAudit } from './utils/dataIntegrity';
import { generateTravelInsights, type AssistantActionProposal } from './utils/travelAssistant';
import { evaluateDocumentExpiry } from './utils/travelWallet';
import { evaluateInAppReminders, classifyTaskTiming } from './utils/tasksReminders';
import { formatLocalDateKey } from './utils/dateSafety';
import { buildTravelCalendar } from './utils/travelCalendar';
import { buildTravelAtlas, upsertDestinationProfile } from './utils/travelAtlas';
import { buildFinanceIntelligence } from './utils/financeIntelligence';
import { buildArchiveRecords, completeTripSafely } from './utils/tripArchive';
import {
  githubConfigured,
  githubPushRemote,
  githubFetchRemote,
  githubUserError
} from './utils/githubSync';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { SettingsWorkspace } from './components/SettingsWorkspace';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { DashboardView } from './components/DashboardView';
import { TripDetailView } from './components/TripDetailView';
import { ReservationCentreTab } from './components/ReservationCentreTab';
import { TravelInboxTab } from './components/TravelInboxTab';
import { MasterItineraryTab } from './components/MasterItineraryTab';
import { FlightsTransportTab } from './components/FlightsTransportTab';
import { TravellerProfilesTab } from './components/TravellerProfilesTab';
import { TravelWalletTab } from './components/TravelWalletTab';
import { TravelRequirementsTab } from './components/TravelRequirementsTab';
import { LoyaltyTab } from './components/LoyaltyTab';
import { TripSharingTab } from './components/TripSharingTab';
import { TravelAssistantTab } from './components/TravelAssistantTab';
import { TravelCalendarTab } from './components/TravelCalendarTab';
import { TasksRemindersTab } from './components/TasksRemindersTab';
import { TripReadinessTab } from './components/TripReadinessTab';
import { TravelDayTab } from './components/TravelDayTab';
import { PackingWorkspaceTab } from './components/PackingWorkspaceTab';
import { TravelAtlasTab } from './components/TravelAtlasTab';
import { TravelFinanceTab } from './components/TravelFinanceTab';
import { TravelJournalTab } from './components/TravelJournalTab';
import { TripArchiveTab } from './components/TripArchiveTab';
import { DiscoverResearchTab } from './components/DiscoverResearchTab';
import { PrintArea } from './components/PrintArea';
import { useFirebase } from './context/FirebaseContext';
import { VersionHistoryModal } from './components/VersionHistoryModal';
import {
  TripModal,
  ExpenseModal,
  AddEstimateModal,
  PlanItemModal,
  ResearchItemModal,
  PackingItemModal,
  CategoriesModal,
  ManageSheetsModal,
  ReorderTabsModal,
  TrashModal,
  ActivityLogModal,
  BackupHistoryModal,
  GithubSyncModal,
  MapSettingsModal,
  SettingsModal
} from './components/Modals';
import { CurrencyConverterModal } from './components/CurrencyConverterModal';
import { BackupManagerModal } from './components/BackupManagerModal';
import { SyncConflictModal } from './components/SyncConflictModal';
import { APIProvider } from '@vis.gl/react-google-maps';
import { getGoogleMapsApiKey } from './utils/mapsHelper';

const MAX_UNDO = 40;

function mergeActivityLogs(...logs: AppState['activityLog'][]): AppState['activityLog'] {
  const byId = new Map<string, AppState['activityLog'][number]>();
  logs.flat().forEach(entry => byId.set(entry.id, entry));
  return [...byId.values()].sort((a, b) => b.ts - a.ts).slice(0, 200);
}

export const App: React.FC = () => {
  const {
    user,
    syncStatus: cloudSyncStatus,
    pendingCount,
    conflicts,
    signInWithGoogle,
    signOutUser,
    syncTripToCloud,
    retryPendingSync,
    clearConflict
  } = useFirebase();

  const [state, setState] = useState<AppState>(defaultSeedState);
  const _ui0 = loadGlobalUi();
  const [activeTripId, setActiveTripId] = useState<string | null>(() => _ui0.activeTripId ?? null);
  const [activeTripTab, setActiveTripTab] = useState<string>(() => _ui0.activeTripTab || 'budget');
  const [activeDashTab, setActiveDashTab] = useState<DashNavTab>(() => (_ui0.activeDashTab as DashNavTab) || 'trips');
  const [recentDashTabs, setRecentDashTabs] = useState<DashNavTab[]>(() => _ui0.recentDashTabs || []);
  const [calendarReturnTrip, setCalendarReturnTrip] = useState<{ tripId: string; tripTab: string } | null>(
    () => _ui0.calendarReturnTrip ?? null
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => Boolean(_ui0.sidebarCollapsed));
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [liveSettingsDraft, setLiveSettingsDraft] = useState<Settings | null>(null);
  const previousNonSettingsTabRef = useRef<DashNavTab>('trips');

  useEffect(() => {
    saveGlobalUi({
      activeTripId,
      activeTripTab,
      activeDashTab,
      sidebarCollapsed,
      recentDashTabs,
      calendarReturnTrip
    });
  }, [activeTripId, activeTripTab, activeDashTab, sidebarCollapsed, recentDashTabs, calendarReturnTrip]);

  // Undo / Redo
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const lastSavedSnapshotRef = useRef<string | null>(null);
  const isApplyingUndoRedoRef = useRef(false);

  // Status flags
  const [saveFlagVisible, setSaveFlagVisible] = useState(false);
  const [syncStatus, setSyncStatus] = useState<{ kind: string; text: string } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const toastTimerRef = useRef<any>(null);
  const githubSyncTimerRef = useRef<any>(null);

  // Modals state
  const [modalType, setModalType] = useState<string | null>(null);
  const [modalPayload, setModalPayload] = useState<any>(null);

  // Print state
  const [printingTrip, setPrintingTrip] = useState<Trip | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2200);
  }, []);

  const logEvent = useCallback((action: string, detail: string) => {
    setState(prev => {
      const newLog = [{ id: uid('log'), ts: Date.now(), action, detail }, ...prev.activityLog];
      if (newLog.length > 200) newLog.length = 200;
      return { ...prev, activityLog: newLog };
    });
  }, []);

  // Save state helper with Undo snapshot tracking
  const persistState = useCallback(
    (nextState: AppState) => {
      saveStateToLocalStorage(nextState);
      snapshotHistory(nextState);

      const currentSnapshot = JSON.stringify({
        categories: nextState.categories,
        sheets: nextState.sheets,
        trips: nextState.trips,
        trash: nextState.trash,
        activityLog: nextState.activityLog
      });

      if (!isApplyingUndoRedoRef.current) {
        if (
          lastSavedSnapshotRef.current !== null &&
          lastSavedSnapshotRef.current !== currentSnapshot
        ) {
          setUndoStack(prev => {
            const next = [...prev, lastSavedSnapshotRef.current!];
            if (next.length > MAX_UNDO) next.shift();
            return next;
          });
          setRedoStack([]);
        }
        lastSavedSnapshotRef.current = currentSnapshot;
      }

      setSaveFlagVisible(true);
      setTimeout(() => setSaveFlagVisible(false), 1200);

      // Trigger debounced github sync if configured
      if (githubConfigured(nextState.settings)) {
        if (githubSyncTimerRef.current) clearTimeout(githubSyncTimerRef.current);
        setSyncStatus({ kind: 'syncing', text: 'Sync pending…' });
        githubSyncTimerRef.current = setTimeout(async () => {
          setSyncStatus({ kind: 'syncing', text: 'Syncing…' });
          try {
            const sha = await githubPushRemote(nextState);
            nextState.settings.githubSha = sha;
            nextState.settings.githubLastSyncAt = Date.now();
            saveStateToLocalStorage(nextState);
            const timeStr = new Date(nextState.settings.githubLastSyncAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit'
            });
            setSyncStatus({ kind: '', text: `Synced ${timeStr}` });
          } catch (err: any) {
            setSyncStatus({
              kind: 'error',
              text: githubUserError('push', err)
            });
          }
        }, 4000);
      }
    },
    []
  );

  // Load initial data on mount
  useEffect(() => {
    loadInitialState().then(initialState => {
      setState(initialState);
      lastSavedSnapshotRef.current = JSON.stringify({
        categories: initialState.categories,
        sheets: initialState.sheets,
        trips: initialState.trips,
        trash: initialState.trash,
        activityLog: initialState.activityLog
      });
      if (githubConfigured(initialState.settings)) {
        setSyncStatus({ kind: '', text: 'GitHub Sync enabled' });
      }
      if (initialState.settings.sidebarBehavior === 'expanded') {
        setSidebarCollapsed(false);
      } else if (initialState.settings.sidebarBehavior === 'compact') {
        setSidebarCollapsed(true);
      }
      if (!_ui0.activeTripId && (!_ui0.activeDashTab || _ui0.activeDashTab === 'trips') && initialState.settings.defaultLandingTab) {
        setActiveDashTab(initialState.settings.defaultLandingTab as DashNavTab);
      }
    });
  }, []);

  // Update whole state with persistence
  const updateState = useCallback(
    (updater: (prev: AppState) => AppState) => {
      setState(prev => {
        const next = updater(prev);
        persistState(next);
        return next;
      });
    },
    [persistState]
  );

  const handleUpdateReservations = useCallback((nextReservations: ReservationItem[]) => {
    updateState(prev => ({ ...prev, reservations: nextReservations }));
  }, [updateState]);

  const handleUpdateInbox = useCallback((nextInbox: InboxItem[]) => {
    updateState(prev => ({ ...prev, travelInbox: nextInbox }));
  }, [updateState]);

  const handleCreateReservation = useCallback((res: ReservationItem) => {
    updateState(prev => ({ ...prev, reservations: [res, ...prev.reservations] }));
  }, [updateState]);

  const handleUpdateFlights = useCallback((nextFlights: FlightSegment[]) => {
    updateState(prev => ({ ...prev, flightSegments: nextFlights }));
  }, [updateState]);

  const handleUpdateTransports = useCallback((nextTransports: TransportSegment[]) => {
    updateState(prev => ({ ...prev, transportSegments: nextTransports }));
  }, [updateState]);

  const handleUpdateTravellers = useCallback((nextTravellers: TravellerProfile[]) => {
    updateState(prev => ({ ...prev, travellers: nextTravellers }));
  }, [updateState]);

  const handleUpdateWalletDocs = useCallback((nextDocs: WalletDocument[]) => {
    updateState(prev => ({ ...prev, walletDocuments: nextDocs }));
  }, [updateState]);

  const handleUpdateRequirements = useCallback((nextReqs: TravelRequirementRecord[]) => {
    updateState(prev => ({ ...prev, travelRequirements: nextReqs }));
  }, [updateState]);

  const handleUpdateLoyalty = useCallback((nextLoyalty: LoyaltyMembership[]) => {
    updateState(prev => ({ ...prev, loyaltyMemberships: nextLoyalty }));
  }, [updateState]);

  const handleUpdateTasks = useCallback((nextTasks: TravelTask[]) => {
    updateState(prev => ({ ...prev, travelTasks: nextTasks }));
  }, [updateState]);

  const handleCreateTask = useCallback((task: TravelTask) => {
    updateState(prev => ({
      ...prev,
      travelTasks: [task, ...(prev.travelTasks || [])]
    }));
  }, [updateState]);

  const handleUpdatePackingTemplates = useCallback((nextTemplates: PackingTemplate[]) => {
    updateState(prev => ({ ...prev, packingTemplates: nextTemplates }));
  }, [updateState]);

  const handleDismissReminder = useCallback((reminderId: string) => {
    updateState(prev => ({
      ...prev,
      dismissedReminderIds: Array.from(new Set([...(prev.dismissedReminderIds || []), reminderId]))
    }));
  }, [updateState]);

  const handleResetDismissedReminders = useCallback(() => {
    updateState(prev => ({
      ...prev,
      dismissedReminderIds: []
    }));
  }, [updateState]);

  const handleUpdateSettings = useCallback((nextSettings: Settings) => {
    updateState(prev => ({ ...prev, settings: nextSettings }));
  }, [updateState]);

  const handleUpdateDestinations = useCallback((nextDestinations: DestinationProfile[]) => {
    updateState(prev => ({ ...prev, destinations: nextDestinations }));
  }, [updateState]);

  const handleUpdateJournalEntries = useCallback((nextEntries: JournalEntry[]) => {
    updateState(prev => ({ ...prev, journalEntries: nextEntries }));
  }, [updateState]);

  const handleUpdateMediaAssets = useCallback((nextMedia: MediaAsset[]) => {
    updateState(prev => ({ ...prev, mediaAssets: nextMedia }));
  }, [updateState]);

  const handleUpdateResearchCollections = useCallback((nextCols: ResearchCollection[]) => {
    updateState(prev => ({ ...prev, researchCollections: nextCols }));
  }, [updateState]);

  const handleUpdateResearchItems = useCallback((nextItems: ResearchLibraryItem[]) => {
    updateState(prev => ({ ...prev, researchItems: nextItems }));
  }, [updateState]);

  const handleUpdateSavedResearchSearches = useCallback((nextSearches: SavedResearchSearch[]) => {
    updateState(prev => ({ ...prev, savedResearchSearches: nextSearches }));
  }, [updateState]);

  const handleDismissInferredPreference = useCallback((inferredId: string) => {
    updateState(prev => ({
      ...prev,
      dismissedInferredPreferenceIds: Array.from(
        new Set([...(prev.dismissedInferredPreferenceIds || []), inferredId])
      )
    }));
    showToast('Inferred preference dismissed');
  }, [updateState, showToast]);

  const handleResetDismissedInferred = useCallback(() => {
    updateState(prev => ({ ...prev, dismissedInferredPreferenceIds: [] }));
    showToast('Restored dismissed inferred signals');
  }, [updateState, showToast]);

  const handleDismissRecommendation = useCallback((recId: string) => {
    updateState(prev => ({
      ...prev,
      dismissedRecommendationIds: Array.from(
        new Set([...(prev.dismissedRecommendationIds || []), recId])
      )
    }));
    showToast('Recommendation dismissed');
  }, [updateState, showToast]);

  const handleUpdateAssistantThreads = useCallback((nextThreads: AssistantConversationThread[]) => {
    updateState(prev => ({ ...prev, assistantThreads: nextThreads }));
  }, [updateState]);

  const handlePromoteLibraryItemToTrip = useCallback((item: ResearchLibraryItem, tripId: string) => {
    const targetTrip = state.trips.find(t => t.id === tripId);
    if (!targetTrip) {
      showToast('Selected trip not found.');
      return;
    }
    const sheet =
      item.domain === 'accommodation'
        ? 'Hotels'
        : item.domain === 'restaurant'
        ? 'Restaurants'
        : item.domain === 'transport' || item.domain === 'logistics'
        ? 'Transport / Transfers'
        : 'Things To Do';
    const newPlan: PlanItem = {
      id: uid('plan'),
      sheet,
      name: item.title,
      status: 'idea',
      date: targetTrip.startDate || null,
      endDate: null,
      time: null,
      dayNumber: targetTrip.timelineMode === 'days' ? 1 : null,
      dayNumberEnd: null,
      location: item.location || item.destinationLabel || '',
      links: (item.sourceRefs || [])
        .filter(s => s.sourceUrl)
        .map(s => ({ id: uid('link'), label: s.sourceTitle, url: s.sourceUrl! })),
      cost: item.priceEstimate ?? null,
      currency: item.currency || state.settings?.homeCurrency || 'GBP',
      linkedExpenseId: null,
      actualExpenseId: null,
      notes: item.notes || '',
      visited: false,
      priority: item.rating ? Math.round(item.rating) : null,
      estimateCategory: resolveExpenseCategory(sheet, state.categories)
    };
    updateState(prev => ({
      ...prev,
      trips: prev.trips.map(t =>
        t.id === tripId ? { ...t, planItems: [...t.planItems, newPlan], updatedAt: Date.now() } : t
      ),
      researchItems: (prev.researchItems || []).map(r =>
        r.id === item.id
          ? { ...r, status: 'added_to_trip', tripId, promotedPlanItemId: newPlan.id, updatedAt: Date.now() }
          : r
      ),
      activityLog: [
        {
          id: uid('log'),
          ts: Date.now(),
          action: 'research-promoted-to-trip',
          detail: `Added "${item.title}" to "${targetTrip.name}" itinerary as Idea (not a confirmed reservation)`
        },
        ...prev.activityLog
      ].slice(0, 200)
    }));
    showToast(`Added "${item.title}" to ${targetTrip.name} itinerary (Idea)`);
  }, [state.trips, state.categories, state.settings?.homeCurrency, updateState, showToast]);

  const handleSaveDestinationFromResearch = useCallback((item: ResearchLibraryItem) => {
    const destName = item.destinationLabel || item.title;
    const parts = destName.split(',').map(s => s.trim());
    const country = parts.length > 1 ? parts[parts.length - 1] : destName;
    const city = parts.length > 1 ? parts[0] : item.domain === 'city' ? item.title : '';
    const { list: nextDestinations } = upsertDestinationProfile(state.destinations || [], {
      name: item.title,
      country,
      city: city || undefined,
      notes: item.notes || '',
      favourite: Boolean(item.favourite),
      classification: 'researched'
    });
    updateState(prev => ({ ...prev, destinations: nextDestinations }));
    showToast(`Saved "${item.title}" to Travel Atlas Destination Profiles`);
  }, [state.destinations, updateState, showToast]);

  const handleExecuteAssistantAction = useCallback((proposal: AssistantActionProposal) => {
    const now = Date.now();
    if (proposal.kind === 'add_research_item' && proposal.researchDraft) {
      const newItem: ResearchLibraryItem = {
        id: uid('rlib'),
        domain: proposal.researchDraft.domain,
        title: proposal.researchDraft.title,
        destinationLabel: proposal.researchDraft.destinationLabel,
        tripId: proposal.researchDraft.tripId || null,
        status: 'researching',
        tags: ['assistant'],
        notes: proposal.researchDraft.notes,
        pros: [],
        cons: [],
        sourceRefs: [],
        photoIds: [],
        createdAt: now,
        updatedAt: now
      };
      updateState(prev => ({ ...prev, researchItems: [newItem, ...(prev.researchItems || [])] }));
      showToast(`Saved research item: "${newItem.title}"`);
      return;
    }
    if (proposal.kind === 'add_itinerary_suggestion' && proposal.itineraryDraft) {
      const d = proposal.itineraryDraft;
      const target = state.trips.find(t => t.id === d.tripId);
      if (!target) return;
      const newPlan: PlanItem = {
        id: uid('plan'),
        sheet: d.sheet,
        name: d.name,
        status: 'idea',
        date: target.startDate || null,
        endDate: null,
        time: null,
        dayNumber: target.timelineMode === 'days' ? 1 : null,
        dayNumberEnd: null,
        location: d.location || '',
        links: [],
        cost: null,
        linkedExpenseId: null,
        actualExpenseId: null,
        notes: d.notes || '',
        visited: false,
        priority: null,
        estimateCategory: resolveExpenseCategory(d.sheet, state.categories)
      };
      updateState(prev => ({
        ...prev,
        trips: prev.trips.map(t =>
          t.id === d.tripId ? { ...t, planItems: [...t.planItems, newPlan], updatedAt: now } : t
        )
      }));
      showToast(`Added "${d.name}" to ${target.name} itinerary (Idea)`);
      return;
    }
    if (proposal.kind === 'add_packing_item' && proposal.packingDraft) {
      const d = proposal.packingDraft;
      updateState(prev => ({
        ...prev,
        trips: prev.trips.map(t =>
          t.id === d.tripId
            ? {
                ...t,
                packingList: [
                  ...(t.packingList || []),
                  { id: uid('pack'), name: d.name, category: d.category, qty: d.qty, packed: false }
                ],
                updatedAt: now
              }
            : t
        )
      }));
      showToast(`Added "${d.name}" to packing list`);
      return;
    }
    if (proposal.kind === 'create_journal_draft' && proposal.journalDraft) {
      const d = proposal.journalDraft;
      const entry: JournalEntry = {
        id: uid('jrn'),
        title: d.title,
        date: d.date,
        tripId: d.tripId || null,
        body: d.body,
        status: 'draft',
        tags: [],
        photoIds: [],
        createdAt: now,
        updatedAt: now
      };
      updateState(prev => ({ ...prev, journalEntries: [entry, ...(prev.journalEntries || [])] }));
      showToast(`Created draft journal entry: "${entry.title}"`);
      return;
    }
    if (proposal.kind === 'create_budget_entry' && proposal.budgetDraft) {
      const d = proposal.budgetDraft;
      updateState(prev => ({
        ...prev,
        trips: prev.trips.map(t =>
          t.id === d.tripId
            ? {
                ...t,
                expenses: [
                  ...t.expenses,
                  {
                    id: uid('exp'),
                    description: d.description,
                    category: d.category,
                    quantity: d.quantity,
                    unitCost: d.unitCost
                  }
                ],
                updatedAt: now
              }
            : t
        )
      }));
      showToast(`Recorded expense: "${d.description}"`);
      return;
    }
    if (proposal.kind === 'save_destination' && proposal.destinationDraft) {
      const d = proposal.destinationDraft;
      const { list: nextDestinations } = upsertDestinationProfile(state.destinations || [], {
        name: d.name,
        country: d.country,
        city: d.city || undefined,
        notes: d.notes || '',
        classification: 'researched'
      });
      updateState(prev => ({ ...prev, destinations: nextDestinations }));
      showToast(`Saved destination: "${d.name}"`);
    }
  }, [state.trips, state.categories, state.destinations, updateState, showToast]);

  const handleCompleteTrip = useCallback((trip: Trip) => {
    const completed = completeTripSafely(trip);
    updateState(prev => ({
      ...prev,
      trips: prev.trips.map(t => (t.id === trip.id ? completed : t)),
      activityLog: [
        { id: uid('log'), ts: Date.now(), action: 'trip-completed', detail: `Marked "${trip.name}" as completed and preserved in Trip Archive` },
        ...prev.activityLog
      ].slice(0, 200)
    }));
    syncTripToCloud(completed, trip.updatedAt ?? null).catch(() => {});
    showToast(`Marked "${trip.name}" as completed`);
  }, [updateState, syncTripToCloud, showToast]);

  const handleCloneTripFromArchive = useCallback((newTrip: Trip, newTasks: TravelTask[], sourceTripName: string) => {
    updateState(prev => ({
      ...prev,
      trips: [...prev.trips, newTrip],
      travelTasks: [...newTasks, ...(prev.travelTasks || [])],
      activityLog: [
        {
          id: uid('log'),
          ts: Date.now(),
          action: 'trip-cloned-from-archive',
          detail: `Created new upcoming trip "${newTrip.name}" using "${sourceTripName}" as reference`
        },
        ...prev.activityLog
      ].slice(0, 200)
    }));
    syncTripToCloud(newTrip, null).catch(() => {});
    setActiveTripId(newTrip.id);
    setActiveTripTab('plan');
    showToast(`Created "${newTrip.name}" from historical reference`);
  }, [updateState, syncTripToCloud, showToast]);

  // Inline edits of Plan / Research / Visited section headers
  const handleRenameSheet = useCallback(
    (from: string, to: string): string | null => {
      const name = to.trim();
      if (!name) return 'Name can\u2019t be empty';
      if (state.sheets.some(s => s.key !== from && s.key.toLowerCase() === name.toLowerCase())) {
        return 'That name is already used';
      }
      updateState(prev =>
        renameSheetsInState(
          { ...prev, sheets: prev.sheets.map(s => (s.key === from ? { ...s, key: name } : s)) },
          [{ from, to: name }]
        )
      );
      return null;
    },
    [state.sheets, updateState]
  );

  const handleRecolorSheet = useCallback(
    (key: string, color: string) => {
      updateState(prev => ({ ...prev, sheets: prev.sheets.map(s => (s.key === key ? { ...s, color } : s)) }));
    },
    [updateState]
  );

  const handleReorderSheets = useCallback(
    (nextSheets: Sheet[]) => {
      updateState(prev => ({ ...prev, sheets: nextSheets }));
    },
    [updateState]
  );

  // Update specific trip
  const handleUpdateTrip = useCallback(
    (updatedTrip: Trip, logAction?: { action: string; detail: string }) => {
      const previousTrip = state.trips.find(trip => trip.id === updatedTrip.id);
      updateState(prev => {
        const nextTrips = prev.trips.map(t => (t.id === updatedTrip.id ? updatedTrip : t));
        let nextLog = prev.activityLog;
        if (logAction) {
          nextLog = [{ id: uid('log'), ts: Date.now(), ...logAction }, ...prev.activityLog];
          if (nextLog.length > 200) nextLog.length = 200;
        }
        return {
          ...prev,
          trips: nextTrips,
          activityLog: nextLog
        };
      });
      syncTripToCloud(updatedTrip, previousTrip?.updatedAt ?? null).then(saved => {
        if (!saved && user) showToast('Cloud copy differs or is missing. Local edits were kept; no cloud data was replaced.');
      });
    },
    [state.trips, updateState, syncTripToCloud, user, showToast]
  );

  // Undo / Redo
  const handleUndo = useCallback(() => {
    if (!undoStack.length) {
      showToast('Nothing to undo');
      return;
    }
    const current = JSON.stringify({
      categories: state.categories,
      sheets: state.sheets,
      trips: state.trips,
      trash: state.trash,
      activityLog: state.activityLog
    });
    const prev = undoStack[undoStack.length - 1];
    setRedoStack(r => [...r, current]);
    setUndoStack(u => u.slice(0, u.length - 1));

    isApplyingUndoRedoRef.current = true;
    try {
      const parsed = JSON.parse(prev);
      setState(old => {
        const next = {
          ...old,
          categories: parsed.categories,
          sheets: parsed.sheets,
          trips: parsed.trips,
          trash: parsed.trash,
          activityLog: parsed.activityLog
        };
        saveStateToLocalStorage(next);
        return next;
      });
      lastSavedSnapshotRef.current = prev;
      showToast('Undone');
    } finally {
      isApplyingUndoRedoRef.current = false;
    }
  }, [undoStack, state, showToast]);

  const handleRedo = useCallback(() => {
    if (!redoStack.length) {
      showToast('Nothing to redo');
      return;
    }
    const current = JSON.stringify({
      categories: state.categories,
      sheets: state.sheets,
      trips: state.trips,
      trash: state.trash,
      activityLog: state.activityLog
    });
    const nextSnapshot = redoStack[redoStack.length - 1];
    setUndoStack(u => [...u, current]);
    setRedoStack(r => r.slice(0, r.length - 1));

    isApplyingUndoRedoRef.current = true;
    try {
      const parsed = JSON.parse(nextSnapshot);
      setState(old => {
        const next = {
          ...old,
          categories: parsed.categories,
          sheets: parsed.sheets,
          trips: parsed.trips,
          trash: parsed.trash,
          activityLog: parsed.activityLog
        };
        saveStateToLocalStorage(next);
        return next;
      });
      lastSavedSnapshotRef.current = nextSnapshot;
      showToast('Redone');
    } finally {
      isApplyingUndoRedoRef.current = false;
    }
  }, [redoStack, state, showToast]);

  // Global keyboard shortcuts for Ctrl+Z, Ctrl+Shift+Z, and Ctrl/Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (state.settings.enableKeyboardShortcuts === false) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(v => !v);
        return;
      }
      const target = e.target as HTMLElement;
      const tag = (target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo, state.settings.enableKeyboardShortcuts]);

  // Export & Import JSON + ZIP backup
  const handleExportBackup = () => {
    const payload = {
      categories: state.categories,
      sheets: state.sheets,
      trips: state.trips,
      trash: state.trash,
      activityLog: state.activityLog,
      reservations: state.reservations,
      travelInbox: state.travelInbox,
      flightSegments: state.flightSegments,
      transportSegments: state.transportSegments,
      travellers: state.travellers,
      walletDocuments: state.walletDocuments,
      travelRequirements: state.travelRequirements,
      loyaltyMemberships: state.loyaltyMemberships,
      travelTasks: state.travelTasks,
      packingTemplates: state.packingTemplates,
      dismissedReminderIds: state.dismissedReminderIds,
      destinations: state.destinations,
      journalEntries: state.journalEntries,
      mediaAssets: state.mediaAssets,
      researchCollections: state.researchCollections,
      researchItems: state.researchItems,
      savedResearchSearches: state.savedResearchSearches,
      dismissedInferredPreferenceIds: state.dismissedInferredPreferenceIds,
      dismissedRecommendationIds: state.dismissedRecommendationIds,
      assistantThreads: state.assistantThreads,
      settings: sanitizeSettingsForExport(state.settings),
      _exportedByVersion: APP_VERSION
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `travel-ledger-v${APP_VERSION}-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    logEvent('backup-exported', `Exported a JSON backup (v${APP_VERSION})`);
    showToast('Backup downloaded');
  };

  const handleExportZipArchive = async () => {
    try {
      const zipBytes = await exportZipArchive(state);
      const blob = new Blob([zipBytes], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `trip-planner-v${APP_VERSION}-archive-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      logEvent('zip-backup-exported', `Exported full ZIP archive (v${APP_VERSION})`);
      showToast('Full ZIP archive downloaded');
    } catch (err) {
      console.error(err);
      showToast('Failed to export ZIP archive');
    }
  };

  const handleRestoreZipArchive = async (file: File) => {
    try {
      // 1. Read-only validation & integrity check BEFORE writing any attachment blobs to IndexedDB
      const inspected = await inspectZipArchive(file);
      const incoming = inspected.state as LedgerSnapshot;
      const integrityNote = inspected.integrity.healthy
        ? `Integrity check passed (${inspected.integrity.counts.trips} trips, ${inspected.attachmentEntriesCount} attachments).`
        : `Integrity notices: ${inspected.integrity.issues.length} item(s) flagged.`;
      if (!window.confirm(`${buildReplacementPreview(state, incoming, 'ZIP archive restore')}\n\n${integrityNote}`)) {
        return;
      }
      // 2. Commit attachment blobs & ledger state only after explicit confirmation
      const restored = await restoreZipArchive(file);
      updateState(prev => {
        const now = Date.now();
        const replaced = replaceLedgerSnapshot(prev, restored.state as LedgerSnapshot, now);
        return {
          ...replaced,
          activityLog: mergeActivityLogs(
            [
              {
                id: uid('log'),
                ts: now,
                action: 'zip-backup-restored',
                detail: `Restored ZIP archive (${restored.manifest.tripCount} trips, ${restored.restoredAttachmentsCount} attachment blobs)`
              }
            ],
            replaced.activityLog
          )
        };
      });
      showToast(
        restored.failedAttachmentsCount > 0
          ? `Restored ZIP archive (${restored.restoredAttachmentsCount} files restored, ${restored.failedAttachmentsCount} skipped)`
          : `Restored ZIP archive (${restored.restoredAttachmentsCount} files restored)`
      );
    } catch (err: any) {
      console.error(err);
      showToast(err?.message || 'Could not restore ZIP archive — verify it is a valid Trip Planner archive');
    }
  };

  // GitHub sync actions (used from Settings > Data & Sync)
  const handleGithubPush = async () => {
            try {
              setSyncStatus({ kind: 'syncing', text: 'Pushing…' });
              await githubPushRemote(state);
              setSyncStatus({ kind: '', text: 'Pushed successfully' });
              showToast('Pushed to GitHub');
            } catch (err: any) {
              setSyncStatus({ kind: 'error', text: githubUserError('push', err) });
              console.error('GitHub push failed', err); showToast(githubUserError('push', err));
            }
  };

  const pullGithubRemote = async (): Promise<boolean> => {
    const remote = await githubFetchRemote(state.settings);
    if (!remote.exists || !remote.json || !Array.isArray(remote.json.trips)) {
      throw new Error('github-no-valid-backup');
    }
    const incoming = remote.json as LedgerSnapshot;
    if (!window.confirm(buildReplacementPreview(state, incoming, 'GitHub backup'))) return false;

    updateState(prev => {
      const now = Date.now();
      const replaced = replaceLedgerSnapshot(prev, incoming, now);
      return {
        ...replaced,
        activityLog: mergeActivityLogs([{
          id: uid('log'), ts: now, action: 'github-pulled', detail: 'Replaced active trips from the configured GitHub backup'
        }], replaced.activityLog),
        settings: { ...prev.settings, githubSha: remote.sha, githubLastSyncAt: now }
      };
    });
    showToast('Pulled from GitHub');
    return true;
  };

  const handleGithubPull = async () => {
    try {
      setSyncStatus({ kind: 'syncing', text: 'Pulling…' });
      const pulled = await pullGithubRemote();
      if (pulled) setSyncStatus({ kind: '', text: 'Pulled successfully' });
    } catch (err: any) {
      setSyncStatus({ kind: 'error', text: githubUserError('pull', err) });
      showToast(githubUserError('pull', err));
    }
  };

  const handleImportBackup = (file: File) => {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const parsed = JSON.parse(e.target?.result as string);
        if (!parsed || typeof parsed !== 'object' || !parsed.trips || !Array.isArray(parsed.trips)) {
          showToast('Could not read that file — verify it is a valid Trip Planner JSON backup');
          return;
        }
        const incoming = parsed as LedgerSnapshot;
        const previewAudit = runDataIntegrityAudit({ ...state, ...incoming } as AppState);
        const auditSummary = previewAudit.healthy
          ? 'Validation passed: no duplicate IDs or corrupted values.'
          : `Validation notices: ${previewAudit.issues.length} item(s) noted.`;
        if (!window.confirm(`${buildReplacementPreview(state, incoming, 'JSON backup import')}\n\n${auditSummary}`)) {
          return;
        }

        updateState(prev => {
          const now = Date.now();
          const replaced = replaceLedgerSnapshot(prev, incoming, now);
          return {
            ...replaced,
            activityLog: mergeActivityLogs(
              [{
                id: uid('log'),
                ts: now,
                action: 'backup-imported',
                detail: `Imported ${parsed.trips.length} trip(s) from backup`
              }],
              replaced.activityLog
            )
          };
        });
        showToast('Backup imported');
      } catch (_) {
        showToast('Could not read that file — verify it is valid Trip Planner JSON');
      }
    };
    reader.readAsText(file);
  };

  const handleResolveSyncConflict = useCallback(
    async (conflict: SyncConflictRecord, strategy: ConflictResolutionStrategy) => {
      const outcome = resolveSyncConflict(conflict, strategy, state.trips);
      updateState(prev => ({
        ...prev,
        trips: outcome.nextTrips,
        trash: outcome.displacedTripForTrash
          ? { ...prev.trash, trips: [outcome.displacedTripForTrash, ...prev.trash.trips] }
          : prev.trash,
        activityLog: [
          { id: uid('log'), ts: Date.now(), action: 'cloud-conflict-resolved', detail: outcome.actionNote },
          ...prev.activityLog
        ].slice(0, 200)
      }));
      clearConflict(conflict.tripId);
      if (outcome.tripToUpload) {
        const ok = await syncTripToCloud(outcome.tripToUpload, outcome.expectedRemoteUpdatedAt);
        if (ok) {
          showToast(outcome.actionNote);
        } else {
          showToast('Saved locally; cloud upload will retry when connection stabilises.');
        }
      } else {
        showToast(outcome.actionNote);
      }
    },
    [state.trips, updateState, clearConflict, syncTripToCloud, showToast]
  );

  // Duplicate / Delete Trip
  const handleDuplicateTrip = (trip: Trip) => {
    const copy: Trip = {
      ...JSON.parse(JSON.stringify(trip)),
      id: uid('trip'),
      name: trip.name + ' (copy)',
      year: trip.year + 1,
      status: 'upcoming',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    updateState(prev => ({
      ...prev,
      trips: [...prev.trips, copy],
      activityLog: [
        { id: uid('log'), ts: Date.now(), action: 'trip-duplicated', detail: `Duplicated "${trip.name}" as "${copy.name}"` },
        ...prev.activityLog
      ]
    }));
    setActiveTripId(copy.id);
    syncTripToCloud(copy, null).then(saved => {
      if (!saved && user) showToast('Cloud copy already exists or could not be checked. Local trip was kept; no cloud data was replaced.');
    });
    showToast('Trip duplicated');
  };

  const handleDeleteTrip = (trip: Trip) => {
    updateState(prev => ({
      ...prev,
      trips: prev.trips.filter(t => t.id !== trip.id),
      trash: {
        ...prev.trash,
        trips: [{ ...trip, deletedAt: Date.now() }, ...prev.trash.trips]
      },
      activityLog: [
        { id: uid('log'), ts: Date.now(), action: 'trip-deleted', detail: `Deleted trip "${trip.name}"` },
        ...prev.activityLog
      ]
    }));
    // Keep the cloud copy as a recoverable record; local delete remains a soft delete.
    setActiveTripId(null);
    showToast('Trip moved to trash');
  };

  // Move Plan item to Research
  const handleMoveToResearch = (item: PlanItem) => {
    if (!currentTrip) return;
    const newRes: ResearchItem = {
      id: uid('res'),
      sheet: item.sheet,
      name: item.name,
      address: item.location || '',
      lat: null,
      lng: null,
      priceLevel: null,
      priority: item.priority ?? null,
      estCost: item.cost,
      notes: item.notes || '',
      links: (item.links || []).map(l => ({ ...l, id: uid('link') })),
      status: 'researching',
      linkedPlanItemId: null,
      createdAt: Date.now()
    };

    handleUpdateTrip(
      {
        ...currentTrip,
        planItems: currentTrip.planItems.filter(p => p.id !== item.id),
        research: [...currentTrip.research, newRes]
      },
      { action: 'plan-moved-to-research', detail: `Moved "${item.name}" from Plan back to Research on ${currentTrip.name}` }
    );
    showToast('Moved to Research');
  };

  // Promote Research item to Plan
  const handlePromoteToPlan = (item: ResearchItem) => {
    if (!currentTrip) return;
    const newPlan: PlanItem = {
      id: uid('plan'),
      sheet: item.sheet,
      name: item.name,
      status: 'idea',
      date: currentTrip.startDate || null,
      endDate: null,
      time: null,
      dayNumber: currentTrip.timelineMode === 'days' ? 1 : null,
      dayNumberEnd: null,
      location: item.address || '',
      links: (item.links || []).map(l => ({ ...l, id: uid('link') })),
      cost: item.estCost,
      linkedExpenseId: null,
      actualExpenseId: null,
      notes: item.notes || '',
      visited: false,
      priority: item.priority ?? null,
      estimateCategory: resolveExpenseCategory(item.sheet, state.categories)
    };

    const updatedResearch = currentTrip.research.map(r =>
      r.id === item.id ? { ...r, status: 'promoted' as const, linkedPlanItemId: newPlan.id } : r
    );

    handleUpdateTrip(
      {
        ...currentTrip,
        planItems: [...currentTrip.planItems, newPlan],
        research: updatedResearch
      },
      { action: 'research-promoted', detail: `Promoted "${item.name}" to Plan on ${currentTrip.name}` }
    );

    // Stay on Research after promote
    setModalType('editPlanItem');
    setModalPayload({ item: newPlan });
    showToast('Added to Plan — still on Research');
  };

  // Quick promote: add with existing info only, no modal
  const handleQuickPromoteToPlan = (item: ResearchItem) => {
    if (!currentTrip) return;
    const newPlan: PlanItem = {
      id: uid('plan'),
      sheet: item.sheet,
      name: item.name,
      status: 'idea',
      date: currentTrip.startDate || null,
      endDate: null,
      time: null,
      dayNumber: currentTrip.timelineMode === 'days' ? 1 : null,
      dayNumberEnd: null,
      location: item.address || '',
      links: (item.links || []).map(l => ({ ...l, id: uid('link') })),
      cost: item.estCost,
      linkedExpenseId: null,
      actualExpenseId: null,
      notes: item.notes || '',
      visited: false,
      priority: item.priority ?? null,
      estimateCategory: resolveExpenseCategory(item.sheet, state.categories)
    };
    const updatedResearch = currentTrip.research.map(r =>
      r.id === item.id ? { ...r, status: 'promoted' as const, linkedPlanItemId: newPlan.id } : r
    );
    handleUpdateTrip(
      {
        ...currentTrip,
        planItems: [...currentTrip.planItems, newPlan],
        research: updatedResearch
      },
      { action: 'research-promoted', detail: `Quick-added "${item.name}" to Plan on ${currentTrip.name}` }
    );
    showToast(`Quick-added "${item.name}" to Plan`);
  };

  // Print export handler
  const handleExportPDF = (trip: Trip) => {
    setPrintingTrip(trip);
    logEvent('plan-pdf-exported', `Exported Plan PDF for ${trip.name}`);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const currentTrip = state.trips.find(t => t.id === activeTripId) || null;
  const effectiveApiKey = getGoogleMapsApiKey(state.settings);

  const primaryLead = state.settings.documentExpiryReminderDays ?? 180;
  const secondaryLead = state.settings.secondaryReminderDays ?? 30;
  const todayKey = formatLocalDateKey();

  const expiringDocsCount = useMemo(
    () =>
      (state.walletDocuments || []).filter(d => {
        const st = evaluateDocumentExpiry(d, state.trips, primaryLead, secondaryLead).expiryState;
        return st === 'expired' || st === 'critical' || st === 'expiring_soon';
      }).length,
    [state.walletDocuments, state.trips, primaryLead, secondaryLead]
  );
  const inboxPendingCount = useMemo(
    () =>
      (state.travelInbox || []).filter(
        i => i.lifecycle === 'review_required' || i.lifecycle === 'duplicate_suspected' || i.lifecycle === 'needs_attention'
      ).length,
    [state.travelInbox]
  );
  const upcomingFlightsCount = useMemo(
    () =>
      (state.flightSegments || []).filter(
        f => f.status !== 'cancelled' && f.status !== 'arrived' && f.status !== 'landed'
      ).length,
    [state.flightSegments]
  );
  const insightsCount = useMemo(() => generateTravelInsights(state).length, [state]);
  const openTasksCount = useMemo(() => (state.travelTasks || []).filter(t => !t.completed).length, [state.travelTasks]);
  const overdueTasksCount = useMemo(
    () => (state.travelTasks || []).filter(t => !t.completed && classifyTaskTiming(t, todayKey) === 'overdue').length,
    [state.travelTasks, todayKey]
  );
  const activeRemindersCount = useMemo(
    () =>
      state.settings.inAppRemindersEnabled === false
        ? 0
        : evaluateInAppReminders(state).filter(r => !r.dismissed).length,
    [state]
  );
  const calendarConflictsCount = useMemo(() => buildTravelCalendar(state).conflicts.length, [state]);
  const atlasCountriesVisited = useMemo(() => buildTravelAtlas(state).stats.countriesVisited, [state]);
  const financeWarningsCount = useMemo(() => buildFinanceIntelligence(state).warnings.length, [state]);
  const journalEntriesCount = (state.journalEntries || []).length;
  const archiveTripsCount = useMemo(
    () => buildArchiveRecords(state, state.settings.archiveIncludeCancelled !== false).length,
    [state]
  );

  const sidebarCounts = useMemo(
    () => ({
      inboxPending: inboxPendingCount,
      reservationsActive: (state.reservations || []).filter(r => r.status !== 'cancelled').length,
      upcomingFlights: upcomingFlightsCount,
      expiringDocs: expiringDocsCount,
      insightsCount,
      upcomingTrips: (state.trips || []).filter(t => t.status === 'upcoming' && !t.isArchived).length,
      openTasks: openTasksCount,
      activeReminders: activeRemindersCount,
      archiveCount: archiveTripsCount,
      financeWarnings: financeWarningsCount
    }),
    [
      inboxPendingCount,
      state.reservations,
      upcomingFlightsCount,
      expiringDocsCount,
      insightsCount,
      state.trips,
      openTasksCount,
      activeRemindersCount,
      archiveTripsCount,
      financeWarningsCount
    ]
  );

  const handleSelectDashTab = (tab: DashNavTab) => {
    setActiveTripId(null);
    if (tab !== 'calendar') {
      setCalendarReturnTrip(null);
    }
    if (tab !== 'settings') {
      previousNonSettingsTabRef.current = tab;
      setRecentDashTabs(prev => [tab, ...prev.filter(x => x !== tab)].slice(0, 5));
    } else if (activeDashTab !== 'settings') {
      previousNonSettingsTabRef.current = activeDashTab;
    }
    setActiveDashTab(tab);
  };

  const handleNavigateFromTrip = (trip: Trip, tripTab: string, targetDashTab: DashNavTab) => {
    setActiveTripId(null);
    if (targetDashTab === 'calendar') {
      setCalendarReturnTrip({ tripId: trip.id, tripTab: tripTab || 'plan' });
    } else {
      setCalendarReturnTrip(null);
    }
    previousNonSettingsTabRef.current = targetDashTab;
    setRecentDashTabs(prev => [targetDashTab, ...prev.filter(x => x !== targetDashTab)].slice(0, 5));
    setActiveDashTab(targetDashTab);
  };

  const appearanceSettings = liveSettingsDraft || state.settings;

  const appContent = (
    <div
      id="travel-ledger-root"
      data-theme={appearanceSettings.themeMode || 'editorial_light'}
      data-accent={appearanceSettings.accentPalette || 'brass'}
      data-font-scale={appearanceSettings.typographyScale || 'standard'}
      data-font-style={appearanceSettings.fontStyle || 'editorial_serif'}
      data-density={appearanceSettings.uiDensity || 'comfortable'}
      data-card-style={appearanceSettings.cardStyle || 'elevated'}
      data-motion={appearanceSettings.motionPreference || 'full'}
      data-contrast={appearanceSettings.highContrastMode ? 'true' : 'false'}
    >
      {quotaExceeded && (
        <div style={{
          background: '#fffbeb',
          borderBottom: '1px solid #fde68a',
          color: '#78350f',
          padding: '10px 16px',
          fontSize: '13px',
          textAlign: 'center',
          position: 'sticky',
          top: 0,
          zIndex: 9999,
          boxShadow: '0 2px 4px rgba(0,0,0,0.06)'
        }}>
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              style={{ textDecoration: 'underline', fontWeight: 600, color: '#451a03' }}
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <div className="wrap">
        <Header
          canUndo={undoStack.length > 0}
          canRedo={redoStack.length > 0}
          onUndo={handleUndo}
          onRedo={handleRedo}
          saveFlagVisible={saveFlagVisible}
          syncStatus={syncStatus}
          onOpenChangelog={() => setModalType('changelog')}
          onOpenSettings={() => handleSelectDashTab('settings')}
          onHomeClick={() => handleSelectDashTab('trips')}
          onOpenCurrencyConverter={() => setModalType('currencyConverter')}
          onToggleMobileMenu={() => setMobileMenuOpen(v => !v)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          user={user}
          cloudSyncStatus={cloudSyncStatus}
          pendingSyncCount={pendingCount}
          conflictCount={conflicts.length}
          onOpenConflicts={() => setModalType('syncConflicts')}
          onRetrySync={() => {
            retryPendingSync().then(res => {
              if (res.conflictCount > 0) {
                setModalType('syncConflicts');
              } else if (res.syncedCount > 0) {
                showToast(`Synchronised ${res.syncedCount} pending change(s)`);
              } else {
                showToast('No pending cloud changes to sync');
              }
            });
          }}
          onSignInGoogle={signInWithGoogle}
          onSignOut={signOutUser}
        />

        <div className={`workspace-shell ${sidebarCollapsed ? 'rail-collapsed' : ''}`}>
          <Sidebar
            activeDashTab={activeDashTab}
            activeTripId={activeTripId}
            activeTripName={currentTrip?.name || null}
            collapsed={sidebarCollapsed}
            mobileOpen={mobileMenuOpen}
            counts={sidebarCounts}
            settings={appearanceSettings}
            recentDashTabs={recentDashTabs}
            onToggleCollapse={() => setSidebarCollapsed(v => !v)}
            onCloseMobile={() => setMobileMenuOpen(false)}
            onSelectDashTab={handleSelectDashTab}
            onOpenSettings={() => handleSelectDashTab('settings')}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            onReturnToActiveTrip={() => {
              if (currentTrip) setActiveTripId(currentTrip.id);
            }}
          />

          <div className="workspace-main">
            {!currentTrip ? (
              <>
                {activeDashTab === 'reservations' ? (
                  <ReservationCentreTab
                    reservations={state.reservations || []}
                    trips={state.trips}
                    travellers={state.travellers || []}
                    settings={state.settings}
                    onUpdateReservations={handleUpdateReservations}
                    onUpdateTrip={handleUpdateTrip}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'inbox' ? (
                  <TravelInboxTab
                    inbox={state.travelInbox || []}
                    trips={state.trips}
                    reservations={state.reservations || []}
                    settings={state.settings}
                    onUpdateInbox={handleUpdateInbox}
                    onCreateReservation={handleCreateReservation}
                    onUpdateReservations={handleUpdateReservations}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'master_itinerary' ? (
                  <MasterItineraryTab
                    trips={state.trips}
                    reservations={state.reservations || []}
                    flights={state.flightSegments || []}
                    transports={state.transportSegments || []}
                    travellers={state.travellers || []}
                  />
                ) : activeDashTab === 'flights_transport' ? (
                  <FlightsTransportTab
                    trips={state.trips}
                    reservations={state.reservations || []}
                    flights={state.flightSegments || []}
                    transports={state.transportSegments || []}
                    travellers={state.travellers || []}
                    settings={state.settings}
                    onUpdateFlights={handleUpdateFlights}
                    onUpdateTransports={handleUpdateTransports}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'travellers' ? (
                  <TravellerProfilesTab
                    state={state}
                    travellers={state.travellers || []}
                    trips={state.trips}
                    flights={state.flightSegments || []}
                    reservations={state.reservations || []}
                    walletDocuments={state.walletDocuments || []}
                    loyaltyMemberships={state.loyaltyMemberships || []}
                    onUpdateTravellers={handleUpdateTravellers}
                    onDismissInferredPreference={handleDismissInferredPreference}
                    onResetDismissedInferred={handleResetDismissedInferred}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'wallet' ? (
                  <TravelWalletTab
                    documents={state.walletDocuments || []}
                    travellers={state.travellers || []}
                    trips={state.trips}
                    loyaltyMemberships={state.loyaltyMemberships || []}
                    settings={state.settings}
                    onUpdateDocuments={handleUpdateWalletDocs}
                    onNavigateTab={handleSelectDashTab}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'requirements' ? (
                  <TravelRequirementsTab
                    requirements={state.travelRequirements || []}
                    trips={state.trips}
                    travellers={state.travellers || []}
                    onUpdateRequirements={handleUpdateRequirements}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'loyalty' ? (
                  <LoyaltyTab
                    memberships={state.loyaltyMemberships || []}
                    travellers={state.travellers || []}
                    reservations={state.reservations || []}
                    onUpdateMemberships={handleUpdateLoyalty}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'sharing' ? (
                  <TripSharingTab
                    trips={state.trips}
                    travellers={state.travellers || []}
                    flights={state.flightSegments || []}
                    transports={state.transportSegments || []}
                    reservations={state.reservations || []}
                    walletDocuments={state.walletDocuments || []}
                    onUpdateTrip={handleUpdateTrip}
                    onExportPDF={handleExportPDF}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'assistant' ? (
                  <TravelAssistantTab
                    state={state}
                    onSelectDashTab={handleSelectDashTab}
                    onOpenTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'budget');
                    }}
                    onCreateTask={handleCreateTask}
                    onExecuteAssistantAction={handleExecuteAssistantAction}
                    onUpdateThreads={handleUpdateAssistantThreads}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'calendar' ? (
                  <TravelCalendarTab
                    state={state}
                    onUpdateTasks={handleUpdateTasks}
                    onSelectDashTab={handleSelectDashTab}
                    onOpenTrip={(id, initialTab) => {
                      setCalendarReturnTrip(null);
                      setActiveDashTab('trips');
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'plan');
                    }}
                    focusedTripId={calendarReturnTrip?.tripId ?? null}
                    returnTripContext={calendarReturnTrip}
                    onReturnToTrip={(tripId, tripTab) => {
                      setCalendarReturnTrip(null);
                      setActiveDashTab('trips');
                      setActiveTripId(tripId);
                      setActiveTripTab(tripTab || 'plan');
                    }}
                    onClearTripContext={() => setCalendarReturnTrip(null)}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'tasks' ? (
                  <TasksRemindersTab
                    state={state}
                    onUpdateTasks={handleUpdateTasks}
                    onUpdateSettings={handleUpdateSettings}
                    onDismissReminder={handleDismissReminder}
                    onResetDismissedReminders={handleResetDismissedReminders}
                    onSelectDashTab={handleSelectDashTab}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'readiness' ? (
                  <TripReadinessTab
                    state={state}
                    onSelectDashTab={handleSelectDashTab}
                    onOpenTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'plan');
                    }}
                    onCreateTask={handleCreateTask}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'travel_day' ? (
                  <TravelDayTab
                    state={state}
                    onUpdateTasks={handleUpdateTasks}
                    onSelectDashTab={handleSelectDashTab}
                    onOpenTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'plan');
                    }}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'discover' ? (
                  <DiscoverResearchTab
                    state={state}
                    onUpdateCollections={handleUpdateResearchCollections}
                    onUpdateItems={handleUpdateResearchItems}
                    onUpdateSavedSearches={handleUpdateSavedResearchSearches}
                    onPromoteToTripItinerary={handlePromoteLibraryItemToTrip}
                    onCreateResearchTask={task => {
                      handleCreateTask(task);
                      showToast(`Created task: "${task.title}"`);
                    }}
                    onSaveDestinationProfile={handleSaveDestinationFromResearch}
                    onSelectTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'research');
                    }}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'atlas' ? (
                  <TravelAtlasTab
                    state={state}
                    onUpdateDestinations={handleUpdateDestinations}
                    onOpenTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'plan');
                    }}
                    onNavigateWorkspace={handleSelectDashTab}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'charts' ? (
                  <TravelFinanceTab
                    state={state}
                    onUpdateTrip={handleUpdateTrip}
                    onOpenTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'budget');
                    }}
                    onManageCategories={() => setModalType('categories')}
                    onOpenCurrencyConverter={() => setModalType('currencyConverter')}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'journal' ? (
                  <TravelJournalTab
                    state={state}
                    onUpdateJournalEntries={handleUpdateJournalEntries}
                    onUpdateMediaAssets={handleUpdateMediaAssets}
                    onUpdateTrip={handleUpdateTrip}
                    onOpenTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'notes');
                    }}
                    onNavigateWorkspace={handleSelectDashTab}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'archive' ? (
                  <TripArchiveTab
                    state={state}
                    onUpdateTrip={handleUpdateTrip}
                    onCompleteTrip={handleCompleteTrip}
                    onCloneTripFromArchive={handleCloneTripFromArchive}
                    onUpdateMediaAssets={handleUpdateMediaAssets}
                    onOpenTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'budget');
                    }}
                    onNavigateWorkspace={handleSelectDashTab}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'packing' ? (
                  <PackingWorkspaceTab
                    state={state}
                    onUpdateTrip={handleUpdateTrip}
                    onUpdateTemplates={handleUpdatePackingTemplates}
                    onUpdateTasks={handleUpdateTasks}
                    onOpenTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      setActiveTripTab(initialTab || 'packing');
                    }}
                    onShowToast={showToast}
                  />
                ) : activeDashTab === 'settings' ? (
                  <SettingsWorkspace
                    settings={state.settings}
                    trips={state.trips}
                    user={user}
                    cloudSyncStatus={cloudSyncStatus}
                    previousTabLabel={previousNonSettingsTabRef.current === 'trips' ? 'Command Centre' : previousNonSettingsTabRef.current.replace(/_/g, ' ')}
                    onDraftChange={setLiveSettingsDraft}
                    onBack={() => handleSelectDashTab(previousNonSettingsTabRef.current || 'trips')}
                    onSaveSettings={newSettings => {
                      updateState(prev => ({ ...prev, settings: newSettings }));
                      setLiveSettingsDraft(null);
                    }}
                    onUpdateTrip={handleUpdateTrip}
                    onOpenReorderTabs={() => setModalType('reorderTabs')}
                    onOpenGithubSync={() => setModalType('githubSync')}
                    onOpenBackupManager={() => setModalType('backupHistory')}
                    onOpenMapSettings={() => setModalType('mapSettings')}
                    onExportBackup={handleExportBackup}
                    onImportBackup={handleImportBackup}
                    onExportZipArchive={handleExportZipArchive}
                    onRestoreZipArchive={handleRestoreZipArchive}
                    onOpenTrash={() => setModalType('trash')}
                    onOpenActivityLog={() => setModalType('activityLog')}
                    onManageCategories={() => setModalType('categories')}
                    githubConfigured={githubConfigured(state.settings)}
                    onGithubPush={handleGithubPush}
                    onGithubPull={handleGithubPull}
                    onShowToast={showToast}
                  />
                ) : (
                  <DashboardView
                    trips={state.trips}
                    categories={state.categories}
                    sheets={state.sheets}
                    settings={state.settings}
                    activeDashTab={activeDashTab}
                    setActiveDashTab={handleSelectDashTab}
                    onOpenTrip={(id, initialTab) => {
                      setActiveTripId(id);
                      if (initialTab) setActiveTripTab(initialTab);
                      else setActiveTripTab('budget');
                    }}
                    onNewTrip={() => setModalType('newTrip')}
                    onManageCategories={() => setModalType('categories')}
                    onUpdateTrip={handleUpdateTrip}
                    onOpenSettings={() => handleSelectDashTab('settings')}
                    onDismissRecommendation={handleDismissRecommendation}
                    onCreateTask={task => {
                      handleCreateTask(task);
                      showToast(`Created task: "${task.title}"`);
                    }}
                    appState={state}
                    serviceCounts={{
                      upcomingFlights: upcomingFlightsCount,
                      expiringDocs: expiringDocsCount,
                      pendingInbox: inboxPendingCount,
                      insightsCount,
                      openTasks: openTasksCount,
                      overdueTasks: overdueTasksCount,
                      activeReminders: activeRemindersCount,
                      calendarConflicts: calendarConflictsCount,
                      countriesVisited: atlasCountriesVisited,
                      financeWarnings: financeWarningsCount,
                      journalCount: journalEntriesCount,
                      archiveCount: archiveTripsCount
                    }}
                  />
                )}
              </>
            ) : (
              <TripDetailView
                key={currentTrip.id}
                trip={currentTrip}
                categories={state.categories}
                sheets={state.sheets}
                travellers={state.travellers || []}
                onRenameSheet={handleRenameSheet}
                onRecolorSheet={handleRecolorSheet}
                onReorderSheets={handleReorderSheets}
                settings={state.settings}
                activeTripTab={activeTripTab}
                setActiveTripTab={setActiveTripTab}
                onBackToDashboard={() => {
                  setActiveTripId(null);
                  setActiveDashTab('trips');
                }}
                onUpdateTrip={handleUpdateTrip}
                onEditTrip={() => {
                  setModalType('editTrip');
                  setModalPayload({ trip: currentTrip });
                }}
                onDuplicateTrip={() => handleDuplicateTrip(currentTrip)}
                onDeleteTrip={() => handleDeleteTrip(currentTrip)}
                onOpenReorderTabs={() => setModalType('reorderTabs')}
                onOpenAddExpenseModal={() => setModalType('addExpense')}
                onOpenAddEstimateModal={() => setModalType('addEstimate')}
                onOpenAddPlanModal={(defaultSheet, prefill) => {
                  setModalType('addPlanItem');
                  setModalPayload({ defaultSheet, prefill });
                }}
                onOpenEditPlanModal={item => {
                  setModalType('editPlanItem');
                  setModalPayload({ item });
                }}
                onMoveToResearch={handleMoveToResearch}
                onOpenAddResearchModal={defaultSheet => {
                  setModalType('addResearchItem');
                  setModalPayload({ defaultSheet });
                }}
                onOpenEditResearchModal={item => {
                  setModalType('editResearchItem');
                  setModalPayload({ item });
                }}
                onPromoteToPlan={handlePromoteToPlan}
                onQuickPromoteToPlan={handleQuickPromoteToPlan}
                onOpenAddPackingModal={defaultCat => {
                  setModalType('addPackingItem');
                  setModalPayload({ defaultCat });
                }}
                onManageSheets={() => setModalType('manageSheets')}
                onOpenMapSettings={() => setModalType('mapSettings')}
                onExportPDF={() => handleExportPDF(currentTrip)}
                onShowToast={showToast}
                onOpenCurrencyConverter={() => setModalType('currencyConverter')}
                onNavigateWorkspace={tab => handleNavigateFromTrip(currentTrip, activeTripTab, tab)}
                onCompleteTrip={() => handleCompleteTrip(currentTrip)}
              />
            )}
          </div>
        </div>

        <div style={{ height: 36 }} />

        {commandPaletteOpen && (
          <CommandPaletteModal
            state={state}
            onClose={() => setCommandPaletteOpen(false)}
            onSelectDashTab={handleSelectDashTab}
            onOpenTrip={(id, initialTab) => {
              setActiveTripId(id);
              setActiveTripTab(initialTab || 'budget');
            }}
            onNewTrip={() => setModalType('newTrip')}
            onOpenSettings={() => handleSelectDashTab('settings')}
          />
        )}

        {/* Toast */}
        <div className={`toast ${toastMessage ? 'show' : ''}`}>
          {toastMessage}
        </div>

        {/* Printable Area */}
        <PrintArea trip={printingTrip} sheets={state.sheets} />

        {/* Modals */}
        {modalType === 'newTrip' && (
          <TripModal
            settings={state.settings}
            onClose={() => setModalType(null)}
            onSave={tripData => {
              const newT: Trip = {
                id: uid('trip'),
                name: tripData.name!,
                year: tripData.year!,
                status: tripData.status || state.settings.defaultTripStatus || 'upcoming',
                isArchived: (tripData.status || state.settings.defaultTripStatus) === 'archived',
                budget: tripData.budget!,
                startDate: tripData.startDate || null,
                endDate: tripData.endDate || null,
                travelers: tripData.travelers || state.settings.defaultTripTravelers || 2,
                notes: '',
                expenses: [],
                planItems: [],
                timelineMode: state.settings.defaultTimelineMode || 'days',
                timelineManualOrder: true,
                research: [],
                packingList: [],
                luggageBags: [],
                outfits: [],
                hauls: [],
                loungeVisits: [],
                country: tripData.country || '',
                countryGuessed: false,
                homeCurrency: tripData.homeCurrency || state.settings.homeCurrency || 'GBP',
                defaultExpenseCurrency: tripData.defaultExpenseCurrency || undefined,
                mapEmbedUrl: '',
                manualEstimates: [],
                hiddenSheets: [],
                sectionMapUrls: {},
                createdAt: Date.now(),
                updatedAt: Date.now()
              };
              updateState(prev => ({
                ...prev,
                trips: [...prev.trips, newT],
                activityLog: [
                  { id: uid('log'), ts: Date.now(), action: 'trip-created', detail: `Created trip "${newT.name}"` },
                  ...prev.activityLog
                ]
              }));
              syncTripToCloud(newT, null).then(saved => {
                if (!saved && user) showToast('Cloud copy already exists or could not be checked. Local trip was kept; no cloud data was replaced.');
              });
              setActiveTripId(newT.id);
              setModalType(null);
            }}
          />
        )}

        {modalType === 'editTrip' && modalPayload?.trip && (
          <TripModal
            existing={modalPayload.trip}
            settings={state.settings}
            onClose={() => setModalType(null)}
            onSave={tripData => {
              const prevTrip: Trip = modalPayload.trip;
              const prevBudget = Number(prevTrip.budget) || 0;
              const nextBudget = tripData.budget ?? prevBudget;
              const nextHistory = [...(prevTrip.budgetHistory || [])];
              if (tripData.budget !== undefined && tripData.budget !== prevTrip.budget) {
                nextHistory.unshift({
                  id: uid('bhist'),
                  ts: Date.now(),
                  previousBudget: prevBudget,
                  newBudget: nextBudget,
                  note: 'Updated in Edit Trip Details'
                });
              }
              handleUpdateTrip(
                {
                  ...prevTrip,
                  ...tripData,
                  budgetHistory: nextHistory.slice(0, 40),
                  isArchived: tripData.status ? tripData.status === 'archived' : prevTrip.isArchived,
                  updatedAt: Date.now()
                },
                { action: 'trip-edited', detail: `Updated details for "${tripData.name}"` }
              );
              setModalType(null);
            }}
          />
        )}

        {modalType === 'addExpense' && currentTrip && (
          <ExpenseModal
            trip={currentTrip}
            categories={state.categories}
            settings={state.settings}
            onClose={() => setModalType(null)}
            onAddNewCategory={(name, color) => {
              updateState(prev => ({
                ...prev,
                categories: [...prev.categories, { name, color }]
              }));
            }}
            onSave={expData => {
              const newExp = {
                id: uid('exp'),
                description: expData.description,
                category: expData.category,
                quantity: expData.quantity,
                unitCost: expData.unitCost,
                currency: expData.currency,
                originalCost: expData.originalCost,
                exchangeRate: expData.exchangeRate,
                homeCurrency: expData.homeCurrency
              };
              const tripCur = newExp.homeCurrency || resolveTripCurrency(currentTrip, state.settings);
              handleUpdateTrip(
                {
                  ...currentTrip,
                  expenses: [...currentTrip.expenses, newExp],
                  updatedAt: Date.now()
                },
                {
                  action: 'expense-added',
                  detail: `Added "${newExp.description}" (${formatCurrencyAmount(newExp.quantity * newExp.unitCost, tripCur, state.settings)}) to ${currentTrip.name}`
                }
              );
              setModalType(null);
            }}
          />
        )}

        {modalType === 'addEstimate' && currentTrip && (
          <AddEstimateModal
            trip={currentTrip}
            categories={state.categories}
            settings={state.settings}
            onClose={() => setModalType(null)}
            onSave={estData => {
              const newEst = {
                id: uid('est'),
                description: estData.description,
                category: estData.category,
                quantity: estData.quantity,
                unitCost: estData.unitCost,
                currency: estData.currency,
                originalCost: estData.originalCost,
                exchangeRate: estData.exchangeRate,
                homeCurrency: estData.homeCurrency
              };
              const tripCur = newEst.homeCurrency || resolveTripCurrency(currentTrip, state.settings);
              handleUpdateTrip(
                {
                  ...currentTrip,
                  manualEstimates: [...currentTrip.manualEstimates, newEst],
                  updatedAt: Date.now()
                },
                {
                  action: 'estimate-added',
                  detail: `Added estimate "${newEst.description}" (${formatCurrencyAmount(newEst.quantity * newEst.unitCost, tripCur, state.settings)}) to ${currentTrip.name}`
                }
              );
              setModalType(null);
            }}
          />
        )}

        {modalType === 'addPlanItem' && currentTrip && (
          <PlanItemModal
            trip={currentTrip}
            sheets={state.sheets}
            categories={state.categories}
            settings={state.settings}
            defaultSheet={modalPayload?.defaultSheet}
            prefill={modalPayload?.prefill}
            onClose={() => setModalType(null)}
            onSave={(itemData, wantLinkExpense) => {
              const newItem: PlanItem = {
                id: uid('plan'),
                sheet: itemData.sheet!,
                name: itemData.name!,
                status: itemData.status || 'idea',
                date: itemData.date || null,
                endDate: itemData.endDate || null,
                time: itemData.time || null,
                dayNumber: itemData.dayNumber || null,
                dayNumberEnd: itemData.dayNumberEnd || null,
                location: itemData.location || '',
                links: itemData.links || [],
                cost: itemData.cost != null ? itemData.cost : null,
                linkedExpenseId: null,
                actualExpenseId: null,
                notes: itemData.notes || '',
                visited: false,
                estimateCategory: itemData.estimateCategory,
                estimateQuantity: 1,
                currency: itemData.currency,
                originalCost: itemData.originalCost,
                exchangeRate: itemData.exchangeRate,
                homeCurrency: itemData.homeCurrency
              };

              let updatedExpenses = currentTrip.expenses;
              if (wantLinkExpense && newItem.cost != null && newItem.cost > 0) {
                const linkedExp = {
                  id: uid('exp'),
                  description: newItem.name,
                  category: newItem.estimateCategory || 'Other',
                  quantity: 1,
                  unitCost: newItem.cost,
                  currency: newItem.currency,
                  originalCost: newItem.originalCost,
                  exchangeRate: newItem.exchangeRate,
                  homeCurrency: newItem.homeCurrency
                };
                updatedExpenses = [...updatedExpenses, linkedExp];
                newItem.linkedExpenseId = linkedExp.id;
              }

              handleUpdateTrip(
                {
                  ...currentTrip,
                  planItems: [...currentTrip.planItems, newItem],
                  expenses: updatedExpenses,
                  updatedAt: Date.now()
                },
                { action: 'plan-item-added', detail: `Added "${newItem.name}" (${newItem.sheet}) on ${currentTrip.name}` }
              );
              setModalType(null);
            }}
          />
        )}

        {modalType === 'editPlanItem' && currentTrip && modalPayload?.item && (
          <PlanItemModal
            trip={currentTrip}
            sheets={state.sheets}
            categories={state.categories}
            settings={state.settings}
            existing={modalPayload.item}
            onClose={() => setModalType(null)}
            onSave={(itemData, wantLinkExpense) => {
              const copyTrip = { ...currentTrip };
              let updatedExpenses = [...copyTrip.expenses];
              const cost = itemData.cost != null ? itemData.cost : null;

              if (wantLinkExpense && cost != null && cost > 0) {
                if (modalPayload.item.linkedExpenseId) {
                  updatedExpenses = updatedExpenses.map(e =>
                    e.id === modalPayload.item.linkedExpenseId
                      ? {
                          ...e,
                          description: itemData.name!,
                          unitCost: cost,
                          currency: itemData.currency,
                          originalCost: itemData.originalCost,
                          exchangeRate: itemData.exchangeRate,
                          homeCurrency: itemData.homeCurrency
                        }
                      : e
                  );
                } else {
                  const linkedExp = {
                    id: uid('exp'),
                    description: itemData.name!,
                    category: itemData.estimateCategory || 'Other',
                    quantity: 1,
                    unitCost: cost,
                    currency: itemData.currency,
                    originalCost: itemData.originalCost,
                    exchangeRate: itemData.exchangeRate,
                    homeCurrency: itemData.homeCurrency
                  };
                  updatedExpenses.push(linkedExp);
                  itemData.linkedExpenseId = linkedExp.id;
                }
              } else if (modalPayload.item.linkedExpenseId) {
                updatedExpenses = updatedExpenses.filter(e => e.id !== modalPayload.item.linkedExpenseId);
                itemData.linkedExpenseId = null;
              }

              const updatedPlan = copyTrip.planItems.map(p =>
                p.id === modalPayload.item.id ? { ...p, ...itemData } : p
              );

              handleUpdateTrip(
                {
                  ...copyTrip,
                  planItems: updatedPlan,
                  expenses: updatedExpenses,
                  updatedAt: Date.now()
                },
                { action: 'plan-item-edited', detail: `Updated "${itemData.name}" on ${currentTrip.name}` }
              );
              setModalType(null);
            }}
          />
        )}

        {modalType === 'addResearchItem' && currentTrip && (
          <ResearchItemModal
            sheets={state.sheets}
            defaultSheet={modalPayload?.defaultSheet}
            settings={state.settings}
            onClose={() => setModalType(null)}
            onSave={itemData => {
              const newRes: ResearchItem = {
                id: uid('res'),
                sheet: itemData.sheet!,
                name: itemData.name!,
                address: itemData.address || '',
                lat: itemData.lat ?? null,
                lng: itemData.lng ?? null,
                priceLevel: itemData.priceLevel ?? null,
                priority: itemData.priority ?? null,
                estCost: itemData.estCost ?? null,
                notes: itemData.notes || '',
                links: itemData.links || [],
                status: itemData.status || 'researching',
                linkedPlanItemId: null,
                createdAt: Date.now()
              };

              handleUpdateTrip(
                {
                  ...currentTrip,
                  research: [...currentTrip.research, newRes],
                  updatedAt: Date.now()
                },
                { action: 'research-added', detail: `Added "${newRes.name}" to ${currentTrip.name} research` }
              );
              setModalType(null);
            }}
          />
        )}

        {modalType === 'editResearchItem' && currentTrip && modalPayload?.item && (
          <ResearchItemModal
            sheets={state.sheets}
            existing={modalPayload.item}
            settings={state.settings}
            onClose={() => setModalType(null)}
            onSave={itemData => {
              const prev = modalPayload.item as ResearchItem;
              const nextStatus = (itemData.status as ResearchItem['status'] | undefined) || prev.status;

              let planItems = currentTrip.planItems;
              let linkedPlanItemId = prev.linkedPlanItemId;
              let action = 'research-edited';
              let detail = `Updated "${itemData.name || prev.name}" in ${currentTrip.name} research`;

              // If a promoted research item is dismissed, remove it from Plan too
              if (nextStatus === 'dismissed') {
                const planId = prev.linkedPlanItemId;
                if (planId) {
                  planItems = planItems.filter(p => p.id !== planId);
                  linkedPlanItemId = null;
                  action = 'research-dismissed-plan-removed';
                  detail = `Dismissed "${itemData.name || prev.name}" and removed linked Plan item on ${currentTrip.name}`;
                } else if (prev.status === 'promoted') {
                  // Fallback when link id is missing: same name + sheet
                  const match = planItems.find(
                    p => p.name === prev.name && p.sheet === (itemData.sheet || prev.sheet)
                  );
                  if (match) {
                    planItems = planItems.filter(p => p.id !== match.id);
                    action = 'research-dismissed-plan-removed';
                    detail = `Dismissed "${itemData.name || prev.name}" and removed Plan item on ${currentTrip.name}`;
                  }
                  linkedPlanItemId = null;
                } else {
                  linkedPlanItemId = null;
                }
              }

              const updatedResearch = currentTrip.research.map(r =>
                r.id === prev.id
                  ? {
                      ...r,
                      ...itemData,
                      linkedPlanItemId:
                        nextStatus === 'dismissed' ? null : linkedPlanItemId ?? r.linkedPlanItemId
                    }
                  : r
              );

              handleUpdateTrip(
                {
                  ...currentTrip,
                  research: updatedResearch,
                  planItems,
                  updatedAt: Date.now()
                },
                { action, detail }
              );
              setModalType(null);
            }}
          />
        )}

        {modalType === 'addPackingItem' && currentTrip && (
          <PackingItemModal
            defaultCategory={modalPayload?.defaultCat}
            settings={resolveTripSettings(state.settings, currentTrip)}
            onClose={() => setModalType(null)}
            onSave={itemData => {
              const newPack = {
                id: uid('pack'),
                name: itemData.name,
                category: itemData.category,
                qty: itemData.qty,
                packed: false
              };
              handleUpdateTrip(
                {
                  ...currentTrip,
                  packingList: [...currentTrip.packingList, newPack],
                  updatedAt: Date.now()
                },
                { action: 'packing-item-added', detail: `Added "${newPack.name}" to ${currentTrip.name} packing list` }
              );
              setModalType(null);
            }}
          />
        )}

        {modalType === 'categories' && (
          <CategoriesModal
            categories={state.categories}
            trips={state.trips}
            onClose={() => setModalType(null)}
            onUpdateCategories={(newCats, changes) => {
              updateState(prev =>
                renameExpenseCategoriesInState({ ...prev, categories: newCats }, changes || [])
              );
            }}
            onShowToast={showToast}
          />
        )}

        {modalType === 'manageSheets' && (
          <ManageSheetsModal
            trip={currentTrip}
            sheets={state.sheets}
            onClose={() => setModalType(null)}
            onUpdateSheets={(newSheets, changes) => {
              updateState(prev => renameSheetsInState({ ...prev, sheets: newSheets }, changes || []));
            }}
            onUpdateTripHiddenSheets={hidden => {
              if (currentTrip) {
                handleUpdateTrip({ ...currentTrip, hiddenSheets: hidden });
              }
            }}
            onShowToast={showToast}
          />
        )}

        {modalType === 'reorderTabs' && (
          <ReorderTabsModal
            tabOrder={state.settings.tripTabOrder}
            disabledTabs={state.settings.disabledTabs}
            onClose={() => setModalType(null)}
            onUpdateTabOrder={newOrder => {
              updateState(prev => ({
                ...prev,
                settings: { ...prev.settings, tripTabOrder: newOrder }
              }));
            }}
            onUpdateDisabledTabs={newDisabled => {
              updateState(prev => ({
                ...prev,
                settings: { ...prev.settings, disabledTabs: newDisabled }
              }));
            }}
          />
        )}

        {modalType === 'trash' && (
          <TrashModal
            trash={state.trash}
            onClose={() => setModalType(null)}
            onRestoreTrip={idx => {
              const tripToRestore = state.trash.trips[idx];
              const cleanTrip = { ...tripToRestore };
              delete (cleanTrip as any).deletedAt;
              if (state.trips.some(t => t.id === cleanTrip.id)) {
                showToast('A trip with this ID is already active');
                return;
              }
              updateState(prev => ({
                ...prev,
                trips: [...prev.trips, cleanTrip],
                trash: {
                  ...prev.trash,
                  trips: prev.trash.trips.filter((_, i) => i !== idx)
                },
                activityLog: [
                  { id: uid('log'), ts: Date.now(), action: 'trip-restored', detail: `Restored trip "${cleanTrip.name}" from trash` },
                  ...prev.activityLog
                ]
              }));
              showToast('Trip restored');
            }}
            onRestoreExpense={idx => {
              const item = state.trash.expenses[idx];
              const trip = state.trips.find(t => t.id === item.tripId);
              if (!trip) {
                alert('The original trip no longer exists, so this expense cannot be restored.');
                return;
              }
              if (trip.expenses.some(e => e.id === item.expense.id)) {
                showToast('That expense is already active');
                return;
              }
              const updatedExpenses = [...trip.expenses, item.expense];
              handleUpdateTrip(
                {
                  ...trip,
                  expenses: updatedExpenses,
                  updatedAt: Date.now()
                },
                { action: 'expense-restored', detail: `Restored "${item.expense.description}" to ${trip.name}` }
              );
              updateState(prev => ({
                ...prev,
                trash: {
                  ...prev.trash,
                  expenses: prev.trash.expenses.filter((_, i) => i !== idx)
                }
              }));
              showToast('Expense restored');
            }}
            onEmptyTrash={() => {
              const itemCount = state.trash.trips.length + state.trash.expenses.length;
              if (!window.confirm(`Permanently remove ${itemCount} trashed record(s)? This cannot be undone.`)) return;
              state.trash.trips.forEach(t => deleteDocBlobsForTrip(t.id));
              updateState(prev => ({
                ...prev,
                trash: { trips: [], expenses: [] },
                activityLog: [
                  { id: uid('log'), ts: Date.now(), action: 'trash-emptied', detail: 'Trash emptied permanently' },
                  ...prev.activityLog
                ]
              }));
              showToast('Trash emptied');
            }}
          />
        )}

        {modalType === 'activityLog' && (
          <ActivityLogModal
            log={state.activityLog}
            onClose={() => setModalType(null)}
          />
        )}

        {modalType === 'backupHistory' && (
          <BackupManagerModal
            currentState={state}
            localHistory={loadHistory()}
            onClose={() => setModalType(null)}
            onRestoreState={(restoredState, note) => {
              updateState(prev => {
                const now = Date.now();
                const replaced = replaceLedgerSnapshot(prev, restoredState, now);
                return {
                  ...replaced,
                  activityLog: mergeActivityLogs([
                    { id: uid('log'), ts: now, action: 'history-restored', detail: `Full ledger restored: ${note}` }
                  ], replaced.activityLog)
                };
              });
              setModalType(null);
              showToast('Ledger successfully restored');
            }}
            onRestoreSingleTrip={tripToRestore => {
              updateState(prev => {
                const displaced = prev.trips.find(t => t.id === tripToRestore.id);
                const exists = !!displaced;
                const updatedTrips = exists
                  ? prev.trips.map(t => (t.id === tripToRestore.id ? tripToRestore : t))
                  : [...prev.trips, tripToRestore];
                return {
                  ...prev,
                  trips: updatedTrips,
                  trash: displaced ? {
                    ...prev.trash,
                    trips: [...prev.trash.trips, { ...displaced, deletedAt: Date.now() }]
                  } : prev.trash,
                  activityLog: mergeActivityLogs([{
                      id: uid('log'),
                      ts: Date.now(),
                      action: 'trip-restored',
                      detail: `Restored trip "${tripToRestore.name}" from backup snapshot`
                    }], prev.activityLog)
                };
              });
              showToast(`Restored "${tripToRestore.name}"`);
            }}
            onShowToast={showToast}
          />
        )}

        {modalType === 'githubSync' && (
          <GithubSyncModal
            settings={state.settings}
            onClose={() => setModalType(null)}
            onSaveSettings={newSettings => {
              updateState(prev => ({
                ...prev,
                settings: newSettings
              }));
              showToast('Settings saved');
            }}
            onPushNow={async () => {
              const sha = await githubPushRemote(state);
              updateState(prev => ({
                ...prev,
                settings: {
                  ...prev.settings,
                  githubSha: sha,
                  githubLastSyncAt: Date.now()
                }
              }));
              showToast('Pushed to GitHub');
            }}
            onPullNow={async () => {
              return pullGithubRemote();
            }}
          />
        )}

        {modalType === 'mapSettings' && (
          <MapSettingsModal
            apiKey={state.settings.mapsApiKey}
            onClose={() => setModalType(null)}
            onSave={newKey => {
              updateState(prev => ({
                ...prev,
                settings: { ...prev.settings, mapsApiKey: newKey }
              }));
              setModalType(null);
              showToast('Map settings saved');
            }}
          />
        )}

        {modalType === 'changelog' && (
          <VersionHistoryModal isOpen={true} onClose={() => setModalType(null)} />
        )}

        {modalType === 'currencyConverter' && (
          <CurrencyConverterModal
            trip={currentTrip}
            settings={state.settings}
            onClose={() => setModalType(null)}
            onUpdateTrip={updated => {
              handleUpdateTrip(updated, {
                action: 'currency-settings-updated',
                detail: `Updated currency settings for ${updated.name}`
              });
              showToast('Trip currency updated');
            }}
            onSaveSettings={newSettings => {
              updateState(prev => ({ ...prev, settings: newSettings }));
              showToast('Default currency updated in settings');
            }}
          />
        )}

        {modalType === 'syncConflicts' && (
          <SyncConflictModal
            conflicts={conflicts}
            onResolve={handleResolveSyncConflict}
            onClose={() => setModalType(null)}
          />
        )}

        {modalType === 'settings' && (
          <SettingsModal
            settings={state.settings}
            onClose={() => setModalType(null)}
            onSaveSettings={newSettings => {
              updateState(prev => ({ ...prev, settings: newSettings }));
              showToast('Settings saved');
            }}
            onOpenReorderTabs={() => setModalType('reorderTabs')}
            onOpenGithubSync={() => setModalType('githubSync')}
            onOpenBackupManager={() => setModalType('backupHistory')}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onExportZipArchive={handleExportZipArchive}
            onRestoreZipArchive={handleRestoreZipArchive}
            onOpenTrash={() => setModalType('trash')}
            onOpenActivityLog={() => setModalType('activityLog')}
            onManageCategories={() => setModalType('categories')}
            githubConfigured={githubConfigured(state.settings)}
            onGithubPush={handleGithubPush}
            onGithubPull={handleGithubPull}
            onShowToast={showToast}
          />
        )}
      </div>
    </div>
  );

  return effectiveApiKey ? (
    <APIProvider
      apiKey={effectiveApiKey}
      libraries={['places', 'marker', 'geocoding']}
      onError={() => {
        window.dispatchEvent(new CustomEvent('gmp-load-error'));
      }}
    >
      {appContent}
    </APIProvider>
  ) : (
    appContent
  );
};
