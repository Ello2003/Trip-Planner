import React, { useEffect } from 'react';
import { loadTripUi, saveTripUi } from '../utils/uiPrefs';
import { Trip, Category, Sheet, Settings, PlanItem, ResearchItem, TravellerProfile } from '../types';
import {
  budgetCountedTotal,
  tripDuration,
  countryFlagForTrip,
  daysUntil,
  formatUserDate
} from '../utils/helpers';
import {
  Archive,
  ArrowLeft,
  Coins,
  Columns,
  List,
  Map as MapIcon,
  Settings as SettingsIcon
} from 'lucide-react';
import { BudgetTab } from './BudgetTab';
import { TripChartsTab } from './TripChartsTab';
import { PlanTab } from './PlanTab';
import { ResearchTab } from './ResearchTab';
import { VisitedTab } from './VisitedTab';
import { PackingTab } from './PackingTab';
import { AttireTab } from './AttireTab';
import { HaulsTab } from './HaulsTab';
import { NotesTab } from './NotesTab';
import { MobileBottomTabs } from './MobileBottomTabs';
import { TripMap } from './TripMap';
import { ensureActualExpense } from '../utils/storage';
import { formatCurrencyAmount } from '../utils/currency';
import { getTripBudgetBreakdown } from '../utils/budget';
import { resolveTripSettings } from '../utils/settingsRegistry';
import type { DashNavTab } from '../utils/uiPrefs';

interface TripDetailViewProps {
  trip: Trip;
  categories: Category[];
  sheets: Sheet[];
  travellers?: TravellerProfile[];
  onRenameSheet?: (from: string, to: string) => string | null;
  onRecolorSheet?: (key: string, color: string) => void;
  onReorderSheets?: (sheets: Sheet[]) => void;
  settings: Settings;
  activeTripTab: string;
  setActiveTripTab: (tab: string) => void;
  onBackToDashboard: () => void;
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onEditTrip: () => void;
  onDuplicateTrip: () => void;
  onDeleteTrip: () => void;
  onOpenReorderTabs: () => void;
  onOpenAddExpenseModal: () => void;
  onOpenAddEstimateModal: () => void;
  onOpenAddPlanModal: (defaultSheet?: string, prefill?: any) => void;
  onOpenEditPlanModal: (item: PlanItem) => void;
  onMoveToResearch: (item: PlanItem) => void;
  onOpenAddResearchModal: (defaultSheet?: string) => void;
  onOpenEditResearchModal: (item: ResearchItem) => void;
  onPromoteToPlan: (item: ResearchItem) => void;
  onQuickPromoteToPlan?: (item: ResearchItem) => void;
  onOpenAddPackingModal: (defaultCat?: string) => void;
  onManageSheets: () => void;
  onOpenMapSettings: () => void;
  onExportPDF: () => void;
  onShowToast: (msg: string) => void;
  onOpenCurrencyConverter?: () => void;
  onNavigateWorkspace?: (tab: DashNavTab) => void;
  onCompleteTrip?: () => void;
}

export const TripDetailView: React.FC<TripDetailViewProps> = ({
  trip,
  categories,
  sheets,
  travellers = [],
  onRenameSheet,
  onRecolorSheet,
  onReorderSheets,
  settings,
  activeTripTab,
  setActiveTripTab,
  onBackToDashboard,
  onUpdateTrip,
  onEditTrip,
  onDuplicateTrip,
  onDeleteTrip,
  onOpenReorderTabs,
  onOpenAddExpenseModal,
  onOpenAddEstimateModal,
  onOpenAddPlanModal,
  onOpenEditPlanModal,
  onMoveToResearch,
  onOpenAddResearchModal,
  onOpenEditResearchModal,
  onPromoteToPlan,
  onQuickPromoteToPlan,
  onOpenAddPackingModal,
  onManageSheets,
  onOpenMapSettings,
  onExportPDF,
  onShowToast,
  onOpenCurrencyConverter,
  onNavigateWorkspace,
  onCompleteTrip
}) => {
  const _prefs = loadTripUi(trip.id);
  const [showMapBanner, setShowMapBanner] = React.useState<boolean>(() => !!_prefs.showMapBanner);
  const [planViewMode, setPlanViewMode] = React.useState<'both' | 'timeline' | 'map'>(() => _prefs.planViewMode || 'both');

  useEffect(() => {
    const pref = loadTripUi(trip.id);
    setShowMapBanner(!!pref.showMapBanner);
    setPlanViewMode(pref.planViewMode || 'both');
  }, [trip.id]);


  const handleToggleVisited = (item: PlanItem) => {
    const copyTrip = { ...trip };
    const updatedPlan = copyTrip.planItems.map(p => {
      if (p.id !== item.id) return p;
      const willVisit = !p.visited;
      const updated = { ...p, visited: willVisit };
      if (willVisit) {
        ensureActualExpense(copyTrip, updated, categories, true);
      }
      return updated;
    });

    onUpdateTrip(
      {
        ...copyTrip,
        planItems: updatedPlan,
        updatedAt: Date.now()
      },
      {
        action: item.visited ? 'plan-unmarked-visited' : 'plan-marked-visited',
        detail: `${item.visited ? 'Unmarked' : 'Marked'} "${item.name}" as visited on ${trip.name}`
      }
    );
  };

  const effSettings = React.useMemo(() => resolveTripSettings(settings, trip), [settings, trip]);
  const budgetBreakdown = React.useMemo(
    () => getTripBudgetBreakdown(trip, settings),
    [trip, settings]
  );
  const tripCurrency = budgetBreakdown.currency;
  const hasTripOverrides = Boolean(
    trip.settingsOverride && Object.values(trip.settingsOverride).some(v => v !== undefined)
  );

  const budgetSpent = budgetBreakdown.actualSpend;
  const diff = budgetBreakdown.remaining ?? 0;
  const perPerson = budgetBreakdown.spentPerPerson;

  const flag = countryFlagForTrip(trip);
  const flagTitle = trip.countryGuessed
    ? 'Guessed from trip name — click Edit Trip to confirm'
    : trip.country;

  let dateSub = `${trip.year} · ${trip.status}`;
  if (trip.startDate) {
    dateSub += ` · ${formatUserDate(trip.startDate, effSettings)}${trip.endDate ? ' → ' + formatUserDate(trip.endDate, effSettings) : ''}`;
  }
  const detailDays = tripDuration(trip);
  if (detailDays) {
    dateSub += ` · ${detailDays} day${detailDays !== 1 ? 's' : ''}`;
  }
  if (trip.status === 'upcoming' && trip.startDate) {
    const d = daysUntil(trip.startDate);
    dateSub += ` · ${d >= 0 ? 'in ' + d + ' days' : Math.abs(d) + ' days ago'}`;
  }

  const packingCount = trip.packingList.length
    ? ` (${trip.packingList.filter(p => p.packed).length}/${trip.packingList.length})`
    : '';

  const KNOWN_TABS = new Set(['budget', 'charts', 'plan', 'research', 'notes', 'posttrip', 'packing', 'attire', 'hauls']);
  const disabledTabsSet = new Set(effSettings.disabledTabs || ['attire', 'hauls']);
  // Only real modules, enabled, unique — drops orphans / duplicates left in saved order
  const visibleTabs = Array.from(
    new Set((settings.tripTabOrder || []).filter(k => KNOWN_TABS.has(k) && !disabledTabsSet.has(k)))
  );

  React.useEffect(() => {
    if (disabledTabsSet.has(activeTripTab)) {
      setActiveTripTab(visibleTabs[0] || 'budget');
    }
  }, [activeTripTab, settings.disabledTabs]);

  const renderTabButton = (key: string) => {
    let label = 'Tab';
    let count = '';
    if (key === 'budget') label = 'Budget';
    if (key === 'charts') label = 'Charts';
    if (key === 'plan') {
      label = 'Plan';
      if (trip.planItems.length) count = ` (${trip.planItems.length})`;
    }
    if (key === 'packing') {
      label = 'Packing';
      count = packingCount;
    }
    if (key === 'attire') {
      label = 'Attire & Bags';
      const outfitCount = trip.outfits?.length || 0;
      if (outfitCount) count = ` (${outfitCount})`;
    }
    if (key === 'hauls') {
      label = 'Lounges & Hauls';
      const haulsCount = (trip.hauls?.length || 0) + (trip.loungeVisits?.length || 0);
      if (haulsCount) count = ` (${haulsCount})`;
    }
    if (key === 'research') {
      label = 'Research';
      if (trip.research.length) count = ` (${trip.research.length})`;
    }
    if (key === 'notes') {
      label = 'Notes';
    }
    if (key === 'posttrip') {
      label = 'Visited';
      const visitedCount = trip.planItems.filter(p => p.visited).length;
      if (visitedCount) count = ` (${visitedCount})`;
    }

    return (
      <button
        key={key}
        role="tab"
        aria-selected={activeTripTab === key}
        aria-controls={`trip-panel-${key}`}
        id={`trip-tab-${key}`}
        className={`tab-btn ${activeTripTab === key ? 'active' : ''}`}
        onClick={() => setActiveTripTab(key)}
      >
        {label}
        {count}
      </button>
    );
  };

  return (
    <main>
      <button className="btn-ghost back-btn" onClick={onBackToDashboard} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
        <ArrowLeft size={14} strokeWidth={1.75} />
        <span>All Trips</span>
      </button>

      {(trip.status === 'archived' || trip.isArchived) && (
        <div
          style={{
            margin: '12px 0 16px',
            padding: '10px 16px',
            background: 'var(--paper-raised)',
            border: '1px dashed var(--brass)',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            fontSize: '13px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Archive size={16} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            <span>
              <strong>Archived Trip:</strong> This trip is currently hidden from the main dashboard.
            </span>
          </div>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => {
              onUpdateTrip(
                { ...trip, status: 'upcoming', isArchived: false, updatedAt: Date.now() },
                { action: 'trip-unarchived', detail: `Restored "${trip.name}" to active status` }
              );
            }}
          >
            Restore to Active
          </button>
        </div>
      )}

      <div className="detail-header" aria-labelledby="trip-title">
        <div>
          <div className="detail-title" id="trip-title">
            {flag && (
              <span
                className={`pass-flag ${trip.countryGuessed ? 'pass-flag-guessed' : ''}`}
                title={flagTitle}
              >
                {flag}{' '}
              </span>
            )}
            {trip.name}
            {(trip.status === 'archived' || trip.isArchived) && (
              <span
                style={{
                  marginLeft: '10px',
                  fontSize: '11px',
                  fontFamily: 'var(--font-mono)',
                  padding: '2px 8px',
                  borderRadius: '10px',
                  background: 'var(--paper-edge)',
                  color: 'var(--ink-soft)',
                  verticalAlign: 'middle',
                  fontWeight: 500,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Archive size={11} strokeWidth={1.75} />
                <span>Archived</span>
              </span>
            )}
          </div>
          <div className="detail-sub">
            {dateSub}
            {hasTripOverrides && (
              <span style={{ marginLeft: '10px', fontFamily: 'var(--font-mono)', fontSize: '11px', opacity: 0.85 }}>
                · Custom Trip Overrides Active
              </span>
            )}
          </div>
        </div>

        <div className="detail-figs">
          <div className="detail-fig">
            <div className="label">Budget</div>
            <div className="value tabular-nums">
              {budgetBreakdown.hasExplicitBudget
                ? formatCurrencyAmount(budgetBreakdown.budgetAmount, tripCurrency, effSettings)
                : 'Not set'}
            </div>
          </div>
          <div className="detail-fig">
            <div className="label">Confirmed Spend</div>
            <div className="value tabular-nums">{formatCurrencyAmount(budgetSpent, tripCurrency, effSettings)}</div>
          </div>
          <div className="detail-fig">
            <div className="label">{budgetBreakdown.isOverBudget ? 'Over Budget' : 'Remaining'}</div>
            <div
              className="value tabular-nums"
              style={{
                color: !budgetBreakdown.hasExplicitBudget
                  ? 'inherit'
                  : budgetBreakdown.isOverBudget
                  ? '#e0897c'
                  : '#8fd6c3'
              }}
            >
              {budgetBreakdown.hasExplicitBudget ? (
                <>
                  {budgetBreakdown.isOverBudget ? '-' : ''}
                  {formatCurrencyAmount(Math.abs(diff), tripCurrency, effSettings)}
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
          {perPerson != null && (
            <div className="detail-fig">
              <div className="label">Spent / Person ({trip.travelers})</div>
              <div className="value tabular-nums">{formatCurrencyAmount(perPerson, tripCurrency, effSettings)}</div>
            </div>
          )}
        </div>
      </div>

      <div className="toolbar">
        {effSettings.showItineraryMap !== false && (
          <button
            className={`btn-ghost ${showMapBanner ? 'active' : ''}`}
            onClick={() => {
              const next = !showMapBanner;
              setShowMapBanner(next);
              saveTripUi(trip.id, { showMapBanner: next });
            }}
            style={{ borderColor: showMapBanner ? 'var(--brass)' : undefined, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <MapIcon size={14} strokeWidth={1.75} />
            <span>{showMapBanner ? 'Hide Map Banner' : 'Itinerary Map'}</span>
          </button>
        )}
        {effSettings.enableCurrencyConverter !== false && onOpenCurrencyConverter && (
          <button
            type="button"
            className="btn-ghost"
            onClick={onOpenCurrencyConverter}
            title="Open Currency Converter"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Coins size={14} strokeWidth={1.75} />
            <span>Currency</span>
          </button>
        )}
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            const isNowArchived = trip.status === 'archived' || !!trip.isArchived;
            const nextStatus = isNowArchived ? 'upcoming' : 'archived';
            onUpdateTrip(
              {
                ...trip,
                status: nextStatus,
                isArchived: !isNowArchived,
                updatedAt: Date.now()
              },
              {
                action: isNowArchived ? 'trip-unarchived' : 'trip-archived',
                detail: `${isNowArchived ? 'Unarchived' : 'Archived'} "${trip.name}"`
              }
            );
          }}
          title={trip.status === 'archived' ? 'Restore to active trips' : 'Archive and hide from main dashboard'}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Archive size={14} strokeWidth={1.75} />
          <span>{trip.status === 'archived' || trip.isArchived ? 'Unarchive Trip' : 'Archive Trip'}</span>
        </button>
        <button className="btn-ghost" onClick={onEditTrip}>
          Edit Trip Details
        </button>
        {onNavigateWorkspace && (
          <>
            <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('calendar')}>
              Calendar
            </button>
            <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('readiness')}>
              Readiness
            </button>
            <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('travel_day')}>
              Travel Day
            </button>
            <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('reservations')}>
              Bookings
            </button>
            <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('flights_transport')}>
              Flights & Transit
            </button>
            <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('sharing')}>
              Share & Companions
            </button>
            <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('charts')}>
              Finance
            </button>
            <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('journal')}>
              Journal
            </button>
            <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('atlas')}>
              Atlas
            </button>
            {trip.status === 'upcoming' && !trip.isArchived && onCompleteTrip && (
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  if (window.confirm(`Mark "${trip.name}" as Completed?\n\nAll itinerary items, reservations, expenses, notes, documents, and timestamps will be preserved in your Trip Archive and Travel Atlas.`)) {
                    onCompleteTrip();
                  }
                }}
              >
                Mark Completed
              </button>
            )}
            {(trip.status === 'completed' || trip.status === 'archived' || trip.isArchived) && (
              <button type="button" className="btn-ghost" onClick={() => onNavigateWorkspace('archive')}>
                View in Archive
              </button>
            )}
          </>
        )}
        {travellers.length > 0 && (trip.travellerIds?.length || 0) > 0 && (
          <span style={{ fontSize: '12px', color: 'var(--ink-soft)', marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
            Travellers: {travellers.filter(tr => trip.travellerIds?.includes(tr.id)).map(tr => tr.preferredName).join(', ')}
          </span>
        )}
        <button className="btn-ghost" onClick={onDuplicateTrip}>
          Duplicate as New Trip
        </button>
        <button className="btn-danger" onClick={onDeleteTrip}>
          Delete Trip
        </button>
      </div>

      {showMapBanner && (
        <TripMap
          trip={trip}
          sheets={sheets}
          categories={categories}
          settings={effSettings}
          onOpenMapSettings={onOpenMapSettings}
          onUpdateTrip={onUpdateTrip}
          onToggleVisited={handleToggleVisited}
        />
      )}

      <div className="tab-bar">
        <div className="trip-tab-list" role="tablist" aria-label={`${trip.name} sections`}>
          {visibleTabs.map(renderTabButton)}
        </div>
        <button
          className="btn-ghost btn-sm"
          onClick={onOpenReorderTabs}
          title="Customize & Reorder Tabs"
          style={{
            alignSelf: 'center',
            padding: '5px 10px',
            fontSize: '0.82rem',
            marginLeft: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px'
          }}
        >
          <SettingsIcon size={13} strokeWidth={1.75} />
          <span>Tabs</span>
        </button>
      </div>

      <div
        role="tabpanel"
        id={`trip-panel-${activeTripTab}`}
        aria-labelledby={`trip-tab-${activeTripTab}`}
        tabIndex={0}
      >
      {activeTripTab === 'budget' && (
        <BudgetTab
          trip={trip}
          categories={categories}
          settings={settings}
          onUpdateTrip={onUpdateTrip}
          onOpenAddExpenseModal={onOpenAddExpenseModal}
          onOpenAddEstimateModal={onOpenAddEstimateModal}
          onOpenCurrencyConverter={onOpenCurrencyConverter}
          onEditTrip={onEditTrip}
        />
      )}

      {activeTripTab === 'charts' && (
        <TripChartsTab trip={trip} categories={categories} settings={settings} />
      )}

      {activeTripTab === 'plan' && (
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '12px',
              padding: '6px 12px',
              background: 'var(--paper-raised)',
              border: '1px solid var(--paper-edge)',
              borderRadius: '6px',
              flexWrap: 'wrap',
              gap: '8px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--ink)' }}>
                View:
              </span>
              <div style={{ display: 'inline-flex', gap: '4px' }}>
                <button
                  type="button"
                  className={`btn-ghost btn-sm ${planViewMode === 'both' ? 'active' : ''}`}
                  onClick={() => { setPlanViewMode('both'); saveTripUi(trip.id, { planViewMode: 'both' }); }}
                  style={{
                    fontSize: '11px',
                    padding: '3px 8px',
                    background: planViewMode === 'both' ? 'var(--brass)' : 'transparent',
                    color: planViewMode === 'both' ? '#fff' : 'inherit',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Columns size={12} strokeWidth={1.75} />
                  <span>Map &amp; Timeline</span>
                </button>
                <button
                  type="button"
                  className={`btn-ghost btn-sm ${planViewMode === 'timeline' ? 'active' : ''}`}
                  onClick={() => { setPlanViewMode('timeline'); saveTripUi(trip.id, { planViewMode: 'timeline' }); }}
                  style={{
                    fontSize: '11px',
                    padding: '3px 8px',
                    background: planViewMode === 'timeline' ? 'var(--brass)' : 'transparent',
                    color: planViewMode === 'timeline' ? '#fff' : 'inherit',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <List size={12} strokeWidth={1.75} />
                  <span>Timeline Only</span>
                </button>
                <button
                  type="button"
                  className={`btn-ghost btn-sm ${planViewMode === 'map' ? 'active' : ''}`}
                  onClick={() => { setPlanViewMode('map'); saveTripUi(trip.id, { planViewMode: 'map' }); }}
                  style={{
                    fontSize: '11px',
                    padding: '3px 8px',
                    background: planViewMode === 'map' ? 'var(--brass)' : 'transparent',
                    color: planViewMode === 'map' ? '#fff' : 'inherit',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <MapIcon size={12} strokeWidth={1.75} />
                  <span>Map Only</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={onOpenMapSettings}
              title="Configure Google Maps API Key"
              style={{ fontSize: '11px', padding: '3px 8px', fontFamily: 'var(--font-mono)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <SettingsIcon size={12} strokeWidth={1.75} />
              <span>Maps Key</span>
            </button>
          </div>

          {(planViewMode === 'both' || planViewMode === 'map') && !showMapBanner && (
            <TripMap
              trip={trip}
              sheets={sheets}
              categories={categories}
              settings={effSettings}
              onOpenMapSettings={onOpenMapSettings}
              onUpdateTrip={onUpdateTrip}
              onToggleVisited={handleToggleVisited}
            />
          )}

          {planViewMode !== 'map' && (
            <PlanTab
              trip={trip}
              sheets={sheets}
              categories={categories}
              onRenameSheet={onRenameSheet}
              onRecolorSheet={onRecolorSheet}
              onReorderSheets={onReorderSheets}
              onUpdateTrip={onUpdateTrip}
              onOpenAddPlanModal={onOpenAddPlanModal}
              onOpenEditPlanModal={onOpenEditPlanModal}
              onMoveToResearch={onMoveToResearch}
              onManageSheets={onManageSheets}
              onExportPDF={onExportPDF}
              onOpenCurrencyConverter={onOpenCurrencyConverter}
            />
          )}
        </div>
      )}


      {activeTripTab === 'attire' && (
        <AttireTab trip={trip} onUpdateTrip={onUpdateTrip} />
      )}

      {activeTripTab === 'hauls' && (
        <HaulsTab trip={trip} onUpdateTrip={onUpdateTrip} />
      )}

      {activeTripTab === 'research' && (
        <ResearchTab
          trip={trip}
          sheets={sheets}
          categories={categories}
          settings={effSettings}
          onRenameSheet={onRenameSheet}
          onRecolorSheet={onRecolorSheet}
          onReorderSheets={onReorderSheets}
          onUpdateTrip={onUpdateTrip}
          onOpenAddResearchModal={onOpenAddResearchModal}
          onOpenEditResearchModal={onOpenEditResearchModal}
          onPromoteToPlan={onPromoteToPlan}
          onQuickPromoteToPlan={onQuickPromoteToPlan}
          onManageSheets={onManageSheets}
          onOpenMapSettings={onOpenMapSettings}
        />
      )}

      {activeTripTab === 'posttrip' && (
        <VisitedTab
          trip={trip}
          sheets={sheets}
          categories={categories}
          onRenameSheet={onRenameSheet}
          onRecolorSheet={onRecolorSheet}
          onUpdateTrip={onUpdateTrip}
        />
      )}

      {activeTripTab === 'notes' && (
        <NotesTab trip={trip} settings={effSettings} onUpdateTrip={onUpdateTrip} onShowToast={onShowToast} />
      )}

      {activeTripTab === 'packing' && (
        <PackingTab
          trip={trip}
          settings={effSettings}
          onUpdateTrip={onUpdateTrip}
          onOpenAddPackingModal={onOpenAddPackingModal}
          onShowToast={onShowToast}
        />
      )}
      </div>

      <MobileBottomTabs tabs={visibleTabs} active={activeTripTab} onChange={setActiveTripTab} />
    </main>
  );
};
