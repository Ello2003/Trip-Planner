import React, { useState } from 'react';
import {
  Archive,
  ArrowRight,
  ArrowUpRight,
  Check,
  Circle,
  Luggage,
  Settings as SettingsIcon,
  Shirt,
  ShoppingBag
} from 'lucide-react';
import { AppState, Trip, Category, Sheet, Settings } from '../types';
import {
  budgetCountedTotal,
  daysUntil,
  shortDate,
  tripDuration,
  countryFlagForTrip,
  dateKeyToLocalDate,
  addDaysToDateKey,
  formatUserDate
} from '../utils/helpers';
import { formatCurrencyAmount } from '../utils/currency';
import { getTripBudget, getTripBudgetBreakdown } from '../utils/budget';
import { resolveTripSettings } from '../utils/settingsRegistry';
import { evaluateTripReadiness } from '../utils/tripReadinessEngine';
import {
  buildConsolidatedWarnings,
  evaluateAutomationRules,
  rankContextualRecommendations
} from '../utils/personalIntelligence';
import { uid } from '../utils/helpers';
import type { TravelTask } from '../types';
import { DashboardCharts } from './DashboardCharts';
import { KPIBoard } from './KPIBoard';
import { MobileShellNav } from './MobileShellNav';
import type { DashNavTab } from '../utils/uiPrefs';

interface DashboardViewProps {
  trips: Trip[];
  categories: Category[];
  sheets: Sheet[];
  settings: Settings;
  activeDashTab: DashNavTab;
  setActiveDashTab: (tab: DashNavTab) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onNewTrip: () => void;
  onManageCategories: () => void;
  onUpdateTrip?: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onOpenSettings?: () => void;
  onDismissRecommendation?: (recId: string) => void;
  onCreateTask?: (task: TravelTask) => void;
  appState?: AppState;
  serviceCounts?: {
    upcomingFlights: number;
    expiringDocs: number;
    pendingInbox: number;
    insightsCount: number;
    openTasks?: number;
    overdueTasks?: number;
    activeReminders?: number;
    calendarConflicts?: number;
    countriesVisited?: number;
    financeWarnings?: number;
    journalCount?: number;
    archiveCount?: number;
  };
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  trips,
  categories,
  sheets,
  settings,
  activeDashTab,
  setActiveDashTab,
  onOpenTrip,
  onNewTrip,
  onManageCategories,
  onUpdateTrip,
  onOpenSettings,
  onDismissRecommendation,
  onCreateTask,
  appState,
  serviceCounts
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('year-desc');
  const [showArchived, setShowArchived] = useState<boolean>(settings.defaultShowArchived ?? false);

  const archivedCount = trips.filter(t => t.status === 'archived' || !!t.isArchived).length;

  let filtered = trips.filter(t => {
    const isArchived = t.status === 'archived' || !!t.isArchived;
    if (statusFilter === 'archived') {
      if (!isArchived) return false;
    } else if (statusFilter !== 'all') {
      if (t.status !== statusFilter) return false;
    } else {
      if (!showArchived && isArchived) return false;
    }
    if (search && !t.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  switch (sortBy) {
    case 'year-asc':
      filtered.sort((a, b) => a.year - b.year);
      break;
    case 'name':
      filtered.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'budget-desc':
      filtered.sort((a, b) => (getTripBudget(b) ?? -1) - (getTripBudget(a) ?? -1));
      break;
    case 'spend-desc':
      filtered.sort((a, b) => budgetCountedTotal(b) - budgetCountedTotal(a));
      break;
    default:
      filtered.sort((a, b) => b.year - a.year || (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  const now = new Date();
  const upcomingPlanItems: { trip: Trip; item: any; date: Date }[] = [];
  if (settings.showUpNextStrip !== false) {
    trips.forEach(t => {
      if (t.status === 'cancelled' || t.status === 'archived' || t.isArchived) return;
      t.planItems.forEach(item => {
        if (item.status === 'cancelled') return;
        let d: Date | null = null;
        if (t.timelineMode === 'dates') {
          if (item.date) d = dateKeyToLocalDate(item.date, item.time);
        } else if (item.dayNumber && t.startDate) {
          d = dateKeyToLocalDate(addDaysToDateKey(t.startDate, Number(item.dayNumber) - 1), item.time);
        }
        if (d && d >= now) {
          upcomingPlanItems.push({ trip: t, item, date: d });
        }
      });
    });
    upcomingPlanItems.sort((a, b) => a.date.getTime() - b.date.getTime());
  }
  const upNextList = upcomingPlanItems.slice(0, 5);

  const commandTrips = trips.filter(t => t.status === 'upcoming' && !t.isArchived);
  const nextTrip = [...commandTrips].sort((a, b) => {
    if (!a.startDate && !b.startDate) return 0;
    if (!a.startDate) return 1;
    if (!b.startDate) return -1;
    return a.startDate.localeCompare(b.startDate);
  })[0];
  const overBudgetTrips = trips.filter(t => {
    if (t.status === 'cancelled' || t.status === 'archived' || t.isArchived) return false;
    return getTripBudgetBreakdown(t, settings).isOverBudget;
  });
  const planningGapTrips = commandTrips.filter(t => !t.startDate || !t.planItems?.some(i => i.status !== 'cancelled'));
  const shortlistCount = commandTrips.reduce((sum, t) =>
    sum + (t.research || []).filter(item => item.status === 'shortlisted').length, 0
  );
  const readinessTrips = [...commandTrips]
    .map(trip => {
      if (appState) {
        const assessment = evaluateTripReadiness(trip, appState);
        const topDimensions = assessment.dimensions
          .filter(d => d.mandatory)
          .slice(0, 4)
          .map(d => ({
            label: d.label,
            ready: d.state === 'ready' || d.state === 'completed',
            tab: d.targetTripTab || 'plan',
            dashTab: d.targetTab
          }));
        const nextWarning = assessment.warnings[0] || null;
        return {
          trip,
          checks: topDimensions,
          readyCount: assessment.mandatoryReadyCount,
          mandatoryTotal: assessment.mandatoryTotalCount,
          warningCount: assessment.warnings.length,
          nextStep: nextWarning
            ? { label: nextWarning.actionLabel, tab: nextWarning.targetTripTab || 'plan', dashTab: nextWarning.targetTab }
            : null,
          percent: assessment.score
        };
      }
      const checks = [
        { label: 'Travel dates', ready: !!trip.startDate && !!trip.endDate, tab: 'plan', dashTab: undefined as DashNavTab | undefined },
        { label: 'Budget', ready: Number(trip.budget || 0) > 0, tab: 'budget', dashTab: undefined as DashNavTab | undefined },
        { label: 'Itinerary', ready: (trip.planItems || []).some(item => item.status !== 'cancelled'), tab: 'plan', dashTab: undefined as DashNavTab | undefined }
      ];
      const readyCount = checks.filter(check => check.ready).length;
      const nextStep = checks.find(check => !check.ready) || null;
      return {
        trip,
        checks,
        readyCount,
        mandatoryTotal: checks.length,
        warningCount: checks.length - readyCount,
        nextStep,
        percent: Math.round((readyCount / checks.length) * 100)
      };
    })
    .sort((a, b) => {
      if (a.trip.startDate && b.trip.startDate) return a.trip.startDate.localeCompare(b.trip.startDate);
      if (a.trip.startDate) return -1;
      if (b.trip.startDate) return 1;
      return a.percent - b.percent;
    })
    .slice(0, 4);

  const nextTripPacking = nextTrip?.packingList || [];
  const nextTripPackedCount = nextTripPacking.filter(p => p.packed).length;

  const getSheetColor = (key: string) => {
    const s = sheets.find(sh => sh.key === key);
    return s ? s.color : '#5b6672';
  };

  const getStatusLabel = (t: Trip) => {
    if (t.status === 'archived' || t.isArchived) {
      return { cls: 'status-archived', text: 'Archived', archived: true };
    }
    const bd = getTripBudgetBreakdown(t, settings);
    if (t.status === 'cancelled') return { cls: 'status-cancelled', text: 'Cancelled' };
    if (bd.isOverBudget) return { cls: 'status-over', text: 'Over Budget' };
    if (t.status === 'upcoming') return { cls: 'status-upcoming', text: 'Upcoming' };
    return { cls: 'status-completed', text: 'On Track' };
  };

  const hiddenSections = new Set(settings.dashboardHiddenSections || []);
  const showSec = (id: string) => !hiddenSections.has(id);

  return (
    <main>
      {showSec('hero') && (
      <section className="command-hero" aria-labelledby="command-title">
        <div className="command-copy">
          <p className="command-eyebrow">TRIP PLANNER · TRAVEL COMMAND CENTRE</p>
          <h1 id="command-title">Every journey, in view.</h1>
          <p className="command-lede">Plan the details, watch the budget, and keep each trip moving from first idea to return home.</p>
          <div className="command-actions">
            <button className="btn-primary" onClick={onNewTrip} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span>Create a trip</span>
              <ArrowUpRight size={15} strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button className="command-link" onClick={() => setActiveDashTab('travel_day')}>Travel Day</button>
            <button className="command-link" onClick={() => setActiveDashTab('calendar')}>Calendar</button>
            <button className="command-link" onClick={() => setActiveDashTab('assistant')}>Ask Assistant</button>
          </div>
        </div>
        <button
          type="button"
          className="next-trip-card"
          onClick={() => nextTrip && onOpenTrip(nextTrip.id, 'plan')}
          disabled={!nextTrip}
          aria-label={nextTrip ? `Open next trip ${nextTrip.name}` : 'No upcoming trips yet'}
        >
          <span className="next-trip-label">NEXT TRIP</span>
          {nextTrip ? <>
            <strong>{nextTrip.name}</strong>
            <span>{nextTrip.startDate ? shortDate(nextTrip.startDate) : 'Dates to be set'}{nextTrip.country ? ` · ${nextTrip.country}` : ''}</span>
            <span className="next-trip-open" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <span>Open trip</span>
              <ArrowRight size={12} strokeWidth={1.75} aria-hidden="true" />
            </span>
          </> : <>
            <strong>Your next trip starts here</strong>
            <span>Add a trip to bring plans and progress into view.</span>
          </>}
        </button>
      </section>
      )}

      {showSec('kpi') && <KPIBoard trips={trips} settings={settings} />}

      {showSec('signals') && (
      <section className="planning-signals" aria-labelledby="signals-title">
        <div className="section-heading-row">
          <div>
            <p className="section-eyebrow">A clear view of what needs attention</p>
            <h2 id="signals-title">Planning signals</h2>
          </div>
          <span className="signals-note">Based on your saved trip details</span>
        </div>
        <div className="signals-grid">
          <button className={`signal-card ${overBudgetTrips.length ? 'signal-alert' : ''}`} onClick={() => overBudgetTrips[0] && onOpenTrip(overBudgetTrips[0].id, 'budget')} disabled={!overBudgetTrips.length}>
            <span className="signal-index">01 · BUDGET</span>
            <strong>{overBudgetTrips.length ? `${overBudgetTrips.length} trip${overBudgetTrips.length === 1 ? '' : 's'} over budget` : 'Budgets in view'}</strong>
            <span>{overBudgetTrips.length ? `Review ${overBudgetTrips[0].name} and its actual expenses.` : 'No saved upcoming or completed trip currently exceeds its budget.'}</span>
            {overBudgetTrips.length > 0 && <span className="signal-action">Review budget <span aria-hidden="true">→</span></span>}
          </button>
          <button className={`signal-card ${planningGapTrips.length ? 'signal-warn' : ''}`} onClick={() => planningGapTrips[0] && onOpenTrip(planningGapTrips[0].id, 'plan')} disabled={!planningGapTrips.length}>
            <span className="signal-index">02 · ITINERARY</span>
            <strong>{planningGapTrips.length ? `${planningGapTrips.length} upcoming trip${planningGapTrips.length === 1 ? '' : 's'} to shape` : 'Itineraries underway'}</strong>
            <span>{planningGapTrips.length ? `${planningGapTrips[0].name} needs ${planningGapTrips[0].startDate ? 'a first plan item' : 'travel dates or a first plan item'}.` : 'Upcoming trips have dates and at least one saved plan item.'}</span>
            {planningGapTrips.length > 0 && <span className="signal-action">Open itinerary <span aria-hidden="true">→</span></span>}
          </button>
          <button className={`signal-card ${shortlistCount ? 'signal-info' : ''}`} onClick={() => {
            const trip = commandTrips.find(t => (t.research || []).some(item => item.status === 'shortlisted'));
            if (trip) onOpenTrip(trip.id, 'research');
          }} disabled={!shortlistCount}>
            <span className="signal-index">03 · RESEARCH</span>
            <strong>{shortlistCount ? `${shortlistCount} place${shortlistCount === 1 ? '' : 's'} shortlisted` : 'Keep good finds close'}</strong>
            <span>{shortlistCount ? 'Move a shortlisted place into a trip plan when you are ready.' : 'Shortlist researched places to see them here.'}</span>
            {shortlistCount > 0 && <span className="signal-action">Review research <span aria-hidden="true">→</span></span>}
          </button>
        </div>
      </section>
      )}

      {serviceCounts && (serviceCounts.upcomingFlights > 0 || serviceCounts.expiringDocs > 0 || serviceCounts.pendingInbox > 0 || serviceCounts.insightsCount > 0) && (
        <section className="planning-signals" style={{ marginTop: 0 }} aria-label="Traveller Services summary">
          <div className="signals-grid">
            <button type="button" className="signal-card" onClick={() => setActiveDashTab('flights_transport')}>
              <span className="signal-index">04 · FLIGHTS & TRANSIT</span>
              <strong>{serviceCounts.upcomingFlights} active flight segment{serviceCounts.upcomingFlights === 1 ? '' : 's'}</strong>
              <span>Review departures, connection buffers, and manual status history.</span>
              <span className="signal-action">Flights & Transport →</span>
            </button>
            <button type="button" className={`signal-card ${serviceCounts.expiringDocs ? 'signal-alert' : ''}`} onClick={() => setActiveDashTab('wallet')}>
              <span className="signal-index">05 · DOCUMENT WALLET</span>
              <strong>{serviceCounts.expiringDocs ? `${serviceCounts.expiringDocs} document expiry alert${serviceCounts.expiringDocs === 1 ? '' : 's'}` : 'Travel Wallet'}</strong>
              <span>{serviceCounts.expiringDocs ? 'Check passport validity & configured reminder lead times.' : 'Manage passports, visas, and insurance metadata.'}</span>
              <span className="signal-action">Document Wallet →</span>
            </button>
            <button type="button" className={`signal-card ${serviceCounts.pendingInbox || serviceCounts.insightsCount ? 'signal-warn' : ''}`} onClick={() => setActiveDashTab(serviceCounts.pendingInbox > 0 ? 'inbox' : 'assistant')}>
              <span className="signal-index">06 · ASSISTANT & INBOX</span>
              <strong>{serviceCounts.pendingInbox > 0 ? `${serviceCounts.pendingInbox} inbox confirmation${serviceCounts.pendingInbox === 1 ? '' : 's'}` : `${serviceCounts.insightsCount} travel insight${serviceCounts.insightsCount === 1 ? '' : 's'}`}</strong>
              <span>Inspect pending intake items and deterministic readiness checks.</span>
              <span className="signal-action">{serviceCounts.pendingInbox > 0 ? 'Travel Inbox →' : 'Travel Assistant →'}</span>
            </button>
          </div>
        </section>
      )}

      <section className="planning-signals" style={{ marginTop: 0 }} aria-label="Intelligent planning operations">
        <div className="signals-grid">
          <button
            type="button"
            className={`signal-card ${(serviceCounts?.calendarConflicts || 0) > 0 ? 'signal-warn' : ''}`}
            onClick={() => setActiveDashTab('calendar')}
          >
            <span className="signal-index">CALENDAR &amp; SCHEDULE</span>
            <strong>
              {(serviceCounts?.calendarConflicts || 0) > 0
                ? `${serviceCounts?.calendarConflicts} schedule alert${serviceCounts?.calendarConflicts === 1 ? '' : 's'}`
                : 'Unified Travel Calendar'}
            </strong>
            <span>
              {(serviceCounts?.calendarConflicts || 0) > 0
                ? 'Review overlapping bookings, tight transfers, or missing segments.'
                : 'Inspect monthly, weekly, daily, and timeline schedules across trips.'}
            </span>
            <span className="signal-action">Open Travel Calendar →</span>
          </button>

          <button
            type="button"
            className={`signal-card ${(serviceCounts?.overdueTasks || 0) > 0 ? 'signal-alert' : (serviceCounts?.activeReminders || 0) > 0 ? 'signal-warn' : ''}`}
            onClick={() => setActiveDashTab('tasks')}
          >
            <span className="signal-index">TASKS &amp; IN-APP REMINDERS</span>
            <strong>
              {(serviceCounts?.overdueTasks || 0) > 0
                ? `${serviceCounts?.overdueTasks} overdue task${serviceCounts?.overdueTasks === 1 ? '' : 's'}`
                : `${serviceCounts?.openTasks || 0} open task${serviceCounts?.openTasks === 1 ? '' : 's'} · ${serviceCounts?.activeReminders || 0} alert${serviceCounts?.activeReminders === 1 ? '' : 's'}`}
            </strong>
            <span>
              Track check-in windows, booking deadlines, and configurable in-app reminder rules.
            </span>
            <span className="signal-action">Tasks &amp; Reminders →</span>
          </button>

          <button
            type="button"
            className="signal-card"
            onClick={() => setActiveDashTab(nextTrip ? 'packing' : 'travel_day')}
          >
            <span className="signal-index">TRAVEL DAY &amp; PACKING</span>
            <strong>
              {nextTrip && nextTripPacking.length > 0
                ? `${nextTripPackedCount}/${nextTripPacking.length} packed · ${nextTrip.name}`
                : nextTrip
                  ? `Prepare ${nextTrip.name}`
                  : 'Packing & Travel Day'}
            </strong>
            <span>
              Generate contextual packing lists, reuse templates, or switch to Travel Day mode.
            </span>
            <span className="signal-action">{nextTrip ? 'Packing & Prep →' : 'Travel Day →'}</span>
          </button>
        </div>
      </section>

      <section className="planning-signals" style={{ marginTop: 0 }} aria-label="Atlas, Finance, Journal and Archive">
        <div className="signals-grid">
          <button type="button" className="signal-card" onClick={() => setActiveDashTab('atlas')}>
            <span className="signal-index">TRAVEL ATLAS</span>
            <strong>
              {serviceCounts?.countriesVisited ?? 0} countr{(serviceCounts?.countriesVisited ?? 0) === 1 ? 'y' : 'ies'} visited
            </strong>
            <span>Explore your world map, destination profiles, and honest visited vs planned stats.</span>
            <span className="signal-action">Open Travel Atlas →</span>
          </button>

          <button
            type="button"
            className={`signal-card ${(serviceCounts?.financeWarnings || 0) > 0 ? 'signal-alert' : ''}`}
            onClick={() => setActiveDashTab('charts')}
          >
            <span className="signal-index">TRAVEL FINANCE</span>
            <strong>
              {(serviceCounts?.financeWarnings || 0) > 0
                ? `${serviceCounts?.financeWarnings} budget alert${serviceCounts?.financeWarnings === 1 ? '' : 's'}`
                : 'Finance Intelligence'}
            </strong>
            <span>Track actual vs committed vs estimated spend, currencies, and category targets.</span>
            <span className="signal-action">Open Travel Finance →</span>
          </button>

          <button
            type="button"
            className="signal-card"
            onClick={() => setActiveDashTab((serviceCounts?.journalCount || 0) > 0 ? 'journal' : 'archive')}
          >
            <span className="signal-index">MEMORIES &amp; ARCHIVE</span>
            <strong>
              {serviceCounts?.journalCount ?? 0} journal{(serviceCounts?.journalCount ?? 0) === 1 ? '' : 's'} · {serviceCounts?.archiveCount ?? 0} archived trip{(serviceCounts?.archiveCount ?? 0) === 1 ? '' : 's'}
            </strong>
            <span>Write travel reflections, store photos, generate retrospectives, or reuse past trips.</span>
            <span className="signal-action">Open Journal &amp; Archive →</span>
          </button>
        </div>
      </section>

      {/* Prompt 7: Cross-Application Intelligence, Consolidated Warnings & Automation Proposals */}
      {appState && showSec('intelligence') && settings.showCommandCentreRecommendations !== false && (() => {
        const consolidatedWarnings = buildConsolidatedWarnings(appState).slice(0, 4);
        const recommendations = rankContextualRecommendations(appState).slice(0, 4);
        const automationProposals = evaluateAutomationRules(appState).slice(0, 3);
        const recentMemories = (appState.journalEntries || []).slice(0, 2);
        const researchAttention = (appState.researchItems || []).filter(
          r => r.status === 'shortlisted' || (r.sourceRefs || []).some(s => s.verificationRequired || s.conflictingInfo)
        ).length;
        if (
          consolidatedWarnings.length === 0 &&
          recommendations.length === 0 &&
          automationProposals.length === 0 &&
          recentMemories.length === 0 &&
          researchAttention === 0
        ) {
          return null;
        }
        return (
          <section className="planning-signals" style={{ marginTop: 0 }} aria-label="Cross-Application Travel Intelligence">
            <div className="section-heading-row">
              <div>
                <p className="section-eyebrow">Personal Travel Intelligence · Deduplicated &amp; Explainable</p>
                <h2>Recommended actions &amp; intelligence</h2>
              </div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setActiveDashTab('travellers')}>
                Personal Profile &amp; Insights →
              </button>
            </div>
            <div className="signals-grid">
              {/* Consolidated Warnings Card */}
              <div className="signal-card" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                <span className="signal-index">CONSOLIDATED WARNINGS ({consolidatedWarnings.length})</span>
                {consolidatedWarnings.length === 0 ? (
                  <span>No cross-workspace alerts right now.</span>
                ) : (
                  <div style={{ display: 'grid', gap: '6px', width: '100%' }}>
                    {consolidatedWarnings.map(w => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setActiveDashTab(w.targetTab)}
                        style={{
                          textAlign: 'left',
                          background: 'var(--paper)',
                          border: '1px solid var(--line)',
                          borderRadius: '6px',
                          padding: '7px 9px',
                          cursor: 'pointer'
                        }}
                      >
                        <strong style={{ display: 'block', fontSize: '12px' }}>{w.title}</strong>
                        <span style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>
                          {w.workspace} · {w.explanation}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Personalised Recommendations Card */}
              <div className="signal-card" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                <span className="signal-index">PERSONALISED RECOMMENDATIONS ({recommendations.length})</span>
                {recommendations.length === 0 ? (
                  <span>
                    Save explicit preferences in Travel Profile or shortlist items in Discover &amp; Research to see tailored matches.
                  </span>
                ) : (
                  <div style={{ display: 'grid', gap: '6px', width: '100%' }}>
                    {recommendations.map(rec => (
                      <div
                        key={rec.id}
                        style={{
                          background: 'var(--paper)',
                          border: '1px solid var(--line)',
                          borderRadius: '6px',
                          padding: '7px 9px'
                        }}
                      >
                        <strong style={{ display: 'block', fontSize: '12px' }}>{rec.title}</strong>
                        <span style={{ fontSize: '11px', color: 'var(--ink-soft)', display: 'block', marginTop: '2px' }}>
                          {rec.explanation}
                        </span>
                        <div style={{ display: 'flex', gap: '8px', marginTop: '6px', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            style={{ fontSize: '11px', padding: '2px 7px' }}
                            onClick={() => setActiveDashTab(rec.targetTab)}
                          >
                            {rec.actionLabel} →
                          </button>
                          {onDismissRecommendation && (
                            <button
                              type="button"
                              onClick={() => onDismissRecommendation(rec.id)}
                              style={{
                                background: 'none',
                                border: 'none',
                                fontSize: '11px',
                                color: 'var(--ink-soft)',
                                cursor: 'pointer'
                              }}
                            >
                              Dismiss
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Rule-Based Automation & Recent Memories Card */}
              <div className="signal-card" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                <span className="signal-index">AUTOMATION &amp; RESEARCH ({automationProposals.length})</span>
                <div style={{ display: 'grid', gap: '6px', width: '100%' }}>
                  {automationProposals.map(prop => (
                    <div
                      key={prop.id}
                      style={{
                        background: 'var(--paper)',
                        border: '1px solid var(--line)',
                        borderRadius: '6px',
                        padding: '7px 9px'
                      }}
                    >
                      <strong style={{ display: 'block', fontSize: '12px' }}>{prop.title}</strong>
                      <span style={{ fontSize: '11px', color: 'var(--ink-soft)', display: 'block' }}>
                        {prop.explanation}
                      </span>
                      <div style={{ display: 'flex', gap: '6px', marginTop: '5px' }}>
                        {prop.taskDraft && onCreateTask ? (
                          <button
                            type="button"
                            className="btn-primary btn-sm"
                            style={{ fontSize: '10.5px', padding: '2px 8px' }}
                            onClick={() =>
                              onCreateTask({
                                id: uid('task'),
                                title: prop.taskDraft!.title,
                                description: prop.taskDraft!.description,
                                tripId: prop.taskDraft!.tripId || null,
                                category: prop.taskDraft!.category,
                                dueDate: prop.taskDraft!.dueDate || null,
                                priority: prop.taskDraft!.priority,
                                completed: false,
                                createdAt: Date.now(),
                                updatedAt: Date.now()
                              })
                            }
                          >
                            Approve Task
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-ghost btn-sm"
                            style={{ fontSize: '10.5px', padding: '2px 8px' }}
                            onClick={() => setActiveDashTab(prop.targetTab)}
                          >
                            Review →
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {researchAttention > 0 && (
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      style={{ justifyContent: 'flex-start', fontSize: '11px' }}
                      onClick={() => setActiveDashTab('discover')}
                    >
                      {researchAttention} shortlisted/unverified research item(s) → Discover &amp; Research
                    </button>
                  )}
                  {recentMemories.length > 0 && (
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      style={{ justifyContent: 'flex-start', fontSize: '11px' }}
                      onClick={() => setActiveDashTab('journal')}
                    >
                      Latest memory: “{recentMemories[0].title}” ({recentMemories[0].date}) →
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {showSec('readiness') && (
      <section className="readiness-section" aria-labelledby="readiness-title">
        <div className="section-heading-row">
          <div>
            <p className="section-eyebrow">12-dimension readiness from your saved records</p>
            <h2 id="readiness-title">Trip readiness</h2>
          </div>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => setActiveDashTab('readiness')}
          >
            Open Readiness Centre →
          </button>
        </div>
        {readinessTrips.length ? (
          <div className="readiness-grid">
            {readinessTrips.map(({ trip, checks, readyCount, mandatoryTotal, warningCount, nextStep, percent }) => (
              <article className="readiness-card" key={trip.id}>
                <div className="readiness-card-head">
                  <div className="readiness-trip-copy">
                    <strong>{trip.name}</strong>
                    <span>
                      {trip.startDate ? shortDate(trip.startDate) : 'Dates to be set'}
                      {trip.country ? ` · ${trip.country}` : ''}
                      {` · ${readyCount}/${mandatoryTotal} mandatory`}
                    </span>
                  </div>
                  <span className="readiness-percent">{percent}%</span>
                </div>
                <div
                  className="readiness-track"
                  role="progressbar"
                  aria-label={`${trip.name} readiness`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={percent}
                >
                  <span style={{ width: `${percent}%` }} />
                </div>
                <ul className="readiness-checks">
                  {checks.map(check => (
                    <li key={check.label} className={check.ready ? 'complete' : ''} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      {check.ready ? <Check size={11} strokeWidth={2} aria-hidden="true" /> : <Circle size={9} strokeWidth={1.75} aria-hidden="true" />}
                      <span>{check.label}</span>
                    </li>
                  ))}
                </ul>
                <button
                  className="readiness-next"
                  type="button"
                  onClick={() => {
                    if (nextStep?.dashTab) {
                      setActiveDashTab(nextStep.dashTab);
                    } else {
                      onOpenTrip(trip.id, nextStep?.tab || 'plan');
                    }
                  }}
                >
                  <span>{nextStep ? nextStep.label : warningCount === 0 ? 'All checks ready · View trip' : 'Inspect readiness'}</span>
                  <ArrowRight size={12} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="readiness-empty">Create an upcoming trip to see its 12-dimension readiness score here.</div>
        )}
      </section>
      )}

      <div className="tab-bar" role="tablist" aria-label="Dashboard views">
        <button
          role="tab"
          id="dashboard-tab-trips"
          aria-controls="dashboard-panel"
          aria-selected={activeDashTab === 'trips'}
          className={`tab-btn ${activeDashTab === 'trips' ? 'active' : ''}`}
          onClick={() => setActiveDashTab('trips')}
        >
          Trips
        </button>
        <button
          role="tab"
          id="dashboard-tab-reservations"
          aria-controls="dashboard-panel"
          aria-selected={activeDashTab === 'reservations'}
          className={`tab-btn ${activeDashTab === 'reservations' ? 'active' : ''}`}
          onClick={() => setActiveDashTab('reservations')}
        >
          Reservations
        </button>
        <button
          role="tab"
          id="dashboard-tab-inbox"
          aria-controls="dashboard-panel"
          aria-selected={activeDashTab === 'inbox'}
          className={`tab-btn ${activeDashTab === 'inbox' ? 'active' : ''}`}
          onClick={() => setActiveDashTab('inbox')}
        >
          Travel Inbox
        </button>
        <button
          role="tab"
          id="dashboard-tab-master_itinerary"
          aria-controls="dashboard-panel"
          aria-selected={activeDashTab === 'master_itinerary'}
          className={`tab-btn ${activeDashTab === 'master_itinerary' ? 'active' : ''}`}
          onClick={() => setActiveDashTab('master_itinerary')}
        >
          Master Itinerary
        </button>
        <button
          role="tab"
          id="dashboard-tab-charts"
          aria-controls="dashboard-panel"
          aria-selected={activeDashTab === 'charts'}
          className={`tab-btn ${activeDashTab === 'charts' ? 'active' : ''}`}
          onClick={() => setActiveDashTab('charts')}
        >
          Charts
        </button>
      </div>

      <div
        role="tabpanel"
        id="dashboard-panel"
        aria-labelledby={`dashboard-tab-${activeDashTab}`}
        tabIndex={0}
      >
      {activeDashTab === 'trips' ? (
        <div>
          {upNextList.length > 0 && (
            <div className="chart-card upnext-card">
              <h3>Up Next</h3>
              {upNextList.map(({ trip, item, date }) => {
                const diffDays = Math.round((date.getTime() - Date.now()) / 86400000);
                const when = diffDays <= 0 ? 'Today' : diffDays === 1 ? 'Tomorrow' : `In ${diffDays} days`;
                const dateLabel =
                  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) +
                  (item.time ? ' · ' + item.time : '');
                return (
                  <button
                    type="button"
                    className="upnext-row"
                    key={`${trip.id}-${item.id}`}
                    onClick={() => onOpenTrip(trip.id, 'plan')}
                    aria-label={`Open ${trip.name} itinerary: ${item.name}, ${dateLabel}`}
                  >
                    <span className="upnext-dot" style={{ background: getSheetColor(item.sheet) }} />
                    <div className="upnext-main">
                      <div className="upnext-name">{item.name}</div>
                      <div className="upnext-sub">
                        {item.sheet} · {trip.name} · {dateLabel}
                      </div>
                    </div>
                    <div className="countdown-chip">{when}</div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="toolbar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button className="btn-primary" onClick={onNewTrip}>
                + New Trip
              </button>
              <button className="btn-ghost" onClick={onManageCategories}>
                Categories
              </button>
              {onOpenSettings && (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={onOpenSettings}
                  title="Feature Customisation & Global Settings"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <SettingsIcon size={14} strokeWidth={1.75} />
                  <span>Settings</span>
                </button>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className={`btn-ghost ${showArchived ? 'active' : ''}`}
                onClick={() => setShowArchived(prev => !prev)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderColor: showArchived ? 'var(--brass)' : undefined,
                  background: showArchived ? 'var(--paper-raised)' : undefined,
                  fontWeight: showArchived ? 600 : 400
                }}
                title={showArchived ? 'Hide archived trips from view' : 'Show archived trips on dashboard'}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Archive size={14} strokeWidth={1.75} />
                  <span>{showArchived ? 'Hide Archived' : 'Show Archived'}</span>
                </span>
                {archivedCount > 0 && (
                  <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', padding: '1px 6px', borderRadius: '10px', background: showArchived ? 'var(--brass)' : 'var(--paper-edge)', color: showArchived ? '#fff' : 'inherit' }}>
                    {archivedCount}
                  </span>
                )}
              </button>
            </div>
          </div>

          <div className="filter-bar">
            <input
              type="text"
              aria-label="Search trips"
              placeholder="Search trips…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="all">All active statuses</option>
              <option value="upcoming">Upcoming</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="archived">Archived ({archivedCount})</option>
            </select>
            <select value={sortBy} onChange={e => setSortBy(e.target.value)}>
              <option value="year-desc">Newest first</option>
              <option value="year-asc">Oldest first</option>
              <option value="name">Name A–Z</option>
              <option value="budget-desc">Budget: high–low</option>
              <option value="spend-desc">Spend: high–low</option>
            </select>
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state">
              {trips.length === 0 ? 'No trips yet — add your first one above.' : 'No trips match that search/filter.'}
            </div>
          ) : (
            <div className="trips-grid">
              {filtered.map(t => {
                const eff = resolveTripSettings(settings, t);
                const bd = getTripBudgetBreakdown(t, settings);
                const diff = bd.remaining ?? 0;
                const pct = bd.usedPct != null ? Math.min(100, bd.usedPct) : 0;
                const st = getStatusLabel(t);
                const fillColor = bd.isOverBudget ? 'var(--red)' : 'var(--green)';
                const perPerson = bd.spentPerPerson;
                let countdown: string | null = null;
                if (t.status === 'upcoming' && t.startDate) {
                  const d = daysUntil(t.startDate);
                  countdown = d >= 0 ? `In ${d}d` : `${Math.abs(d)}d ago`;
                }
                const days = tripDuration(t);
                const flag = countryFlagForTrip(t);
                const flagTitle = t.countryGuessed ? 'Guessed from trip name — click Edit Trip to confirm' : t.country;
                const isArchived = t.status === 'archived' || !!t.isArchived;
                const datesLineEffective =
                  t.startDate
                    ? formatUserDate(t.startDate, eff) +
                      (t.endDate && t.endDate !== t.startDate ? ' → ' + formatUserDate(t.endDate, eff) : '') +
                      (days ? ` · ${days} day${days !== 1 ? 's' : ''}` : '')
                    : days
                    ? `${days} day${days !== 1 ? 's' : ''}`
                    : '';
                const tripCur = bd.currency;
                return (
                  <div
                    className={`pass ${isArchived ? 'pass-archived' : ''}`}
                    key={t.id}
                    onClick={() => onOpenTrip(t.id)}
                    style={{ opacity: isArchived ? 0.88 : 1, border: isArchived ? '1px dashed var(--brass)' : undefined }}
                  >
                    <div className="pass-top">
                      <div className="pass-eyebrow">
                        <span>Boarding Pass</span>
                        <span className="chip-group" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          {settings.tripCardShowStatusChip !== false && (
                            <span className={`status-chip ${st.cls}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              {st.archived && <Archive size={11} strokeWidth={1.75} />}
                              <span>{st.text}</span>
                            </span>
                          )}
                          {countdown && settings.showCountdownBadge !== false && (
                            <span className="countdown-chip">{countdown}</span>
                          )}
                          {onUpdateTrip && (
                            isArchived ? (
                              <button type="button" className="btn-ghost btn-sm" style={{ fontSize: '10px', padding: '1px 7px', background: 'var(--paper-raised)' }} onClick={(e) => { e.stopPropagation(); onUpdateTrip({ ...t, status: 'upcoming', isArchived: false, updatedAt: Date.now() }, { action: 'trip-unarchived', detail: `Restored "${t.name}" from archive` }); }} title="Unarchive and restore to active dashboard">Restore</button>
                            ) : (
                              <button type="button" className="btn-ghost btn-sm" style={{ fontSize: '10px', padding: '1px 6px', opacity: 0.75, display: 'inline-flex', alignItems: 'center', gap: '4px' }} onClick={(e) => { e.stopPropagation(); onUpdateTrip({ ...t, status: 'archived', isArchived: true, updatedAt: Date.now() }, { action: 'trip-archived', detail: `Archived trip "${t.name}"` }); }} title="Archive trip to hide from dashboard">
                                <Archive size={11} strokeWidth={1.75} />
                                <span>Archive</span>
                              </button>
                            )
                          )}
                        </span>
                      </div>
                      <div className="pass-name">
                        {settings.tripCardShowCountry !== false && flag && (<span className={`pass-flag ${t.countryGuessed ? 'pass-flag-guessed' : ''}`} title={flagTitle}>{flag}{' '}</span>)}
                        {t.name}
                      </div>
                      {settings.tripCardShowDates !== false && datesLineEffective && <div className="pass-dates">{datesLineEffective}</div>}
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', margin: '4px 0 6px' }}>
                        {settings.showLuggageBadges && t.luggageBags && t.luggageBags.length > 0 && (
                          <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', padding: '1px 6px', background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '4px', color: 'var(--ink-soft)', display: 'inline-flex', alignItems: 'center', gap: '4px' }} title={`${t.luggageBags.length} luggage bag(s)`}>
                            <Luggage size={11} strokeWidth={1.75} />
                            <span>{t.luggageBags.length} bag{t.luggageBags.length === 1 ? '' : 's'}</span>
                          </span>
                        )}
                        {settings.showAttireBadges && t.outfits && t.outfits.length > 0 && (
                          <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', padding: '1px 6px', background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '4px', color: 'var(--ink-soft)', display: 'inline-flex', alignItems: 'center', gap: '4px' }} title={`${t.outfits.length} outfit(s)`}>
                            <Shirt size={11} strokeWidth={1.75} />
                            <span>{t.outfits.length} outfit{t.outfits.length === 1 ? '' : 's'}</span>
                          </span>
                        )}
                        {settings.showHaulBadges && t.hauls && t.hauls.length > 0 && (
                          <span style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', padding: '1px 6px', background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '4px', color: 'var(--ink-soft)', display: 'inline-flex', alignItems: 'center', gap: '4px' }} title={`${t.hauls.length} haul item(s)`}>
                            <ShoppingBag size={11} strokeWidth={1.75} />
                            <span>{t.hauls.length} haul{t.hauls.length === 1 ? '' : 's'}</span>
                          </span>
                        )}
                      </div>
                      {settings.tripCardShowBudgetBar !== false && (
                        <>
                          <div className="pass-figures tabular-nums">
                            <span>
                              Budget {bd.hasExplicitBudget ? formatCurrencyAmount(bd.budgetAmount, tripCur, eff) : 'Not set'}
                            </span>
                            <span className={bd.isOverBudget ? 'diff-neg' : 'diff-pos'}>
                              {bd.hasExplicitBudget ? (
                                <>
                                  {bd.isOverBudget ? '-' : ''}
                                  {formatCurrencyAmount(Math.abs(diff), tripCur, eff)} {bd.isOverBudget ? 'over' : 'left'}
                                </>
                              ) : (
                                `${formatCurrencyAmount(bd.actualSpend, tripCur, eff)} spent`
                              )}
                            </span>
                          </div>
                          {settings.tripCardShowPerPerson !== false && perPerson != null && (
                            <div className="pass-pp tabular-nums">
                              {formatCurrencyAmount(perPerson, tripCur, eff)} spent / person ({t.travelers})
                            </div>
                          )}
                          <div className="pass-track">
                            <div className="pass-fill" style={{ width: `${pct}%`, background: fillColor }} />
                          </div>
                        </>
                      )}
                    </div>
                    <div className="perforation" />
                    <div className="pass-bottom">
                      <div className="barcode" />
                      <div className="pass-year">{t.year}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <DashboardCharts trips={trips} categories={categories} settings={settings} />
      )}
      </div>

      <MobileShellNav
        active={activeDashTab === 'charts' ? 'charts' : activeDashTab === 'settings' ? 'settings' : 'trips'}
        onTrips={() => setActiveDashTab('trips')}
        onCharts={() => setActiveDashTab('charts')}
        onNewTrip={onNewTrip}
        onSettings={() => onOpenSettings && onOpenSettings()}
      />
    </main>
  );
};
