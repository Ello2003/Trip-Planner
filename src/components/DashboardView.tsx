import React, { useState } from 'react';
import { Trip, Category, Sheet, Settings } from '../types';
import {
  fmt,
  budgetCountedTotal,
  daysUntil,
  shortDate,
  tripDuration,
  countryFlagForTrip,
  dateKeyToLocalDate,
  addDaysToDateKey
} from '../utils/helpers';
import { DashboardCharts } from './DashboardCharts';
import { KPIBoard } from './KPIBoard';

interface DashboardViewProps {
  trips: Trip[];
  categories: Category[];
  sheets: Sheet[];
  settings: Settings;
  activeDashTab: 'trips' | 'charts';
  setActiveDashTab: (tab: 'trips' | 'charts') => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onNewTrip: () => void;
  onManageCategories: () => void;
  onUpdateTrip?: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onOpenSettings?: () => void;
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
  onOpenSettings
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('year-desc');
  const [showArchived, setShowArchived] = useState<boolean>(settings.defaultShowArchived ?? false);

  const archivedCount = trips.filter(t => t.status === 'archived' || !!t.isArchived).length;

  // Filter & sort
  let filtered = trips.filter(t => {
    const isArchived = t.status === 'archived' || !!t.isArchived;

    if (statusFilter === 'archived') {
      if (!isArchived) return false;
    } else if (statusFilter !== 'all') {
      if (t.status !== statusFilter) return false;
    } else {
      // statusFilter === 'all': hide archived trips unless showArchived toggle is on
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
      filtered.sort((a, b) => Number(b.budget) - Number(a.budget));
      break;
    case 'spend-desc':
      filtered.sort((a, b) => budgetCountedTotal(b) - budgetCountedTotal(a));
      break;
    default:
      filtered.sort((a, b) => b.year - a.year || (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  // Calculate upcoming plan items for "Up Next" strip (excluding archived)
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
  const overBudgetTrips = trips.filter(t =>
    t.status !== 'cancelled' && t.status !== 'archived' && !t.isArchived &&
    Number(t.budget || 0) > 0 && budgetCountedTotal(t) > Number(t.budget)
  );
  const planningGapTrips = commandTrips.filter(t => !t.startDate || !t.planItems?.some(i => i.status !== 'cancelled'));
  const shortlistCount = commandTrips.reduce((sum, t) =>
    sum + (t.research || []).filter(item => item.status === 'shortlisted').length, 0
  );
  const readinessTrips = [...commandTrips]
    .map(trip => {
      const checks = [
        { label: 'Travel dates', ready: !!trip.startDate && !!trip.endDate, tab: 'plan' },
        { label: 'Budget', ready: Number(trip.budget || 0) > 0, tab: 'budget' },
        { label: 'Itinerary', ready: (trip.planItems || []).some(item => item.status !== 'cancelled'), tab: 'plan' }
      ];
      const readyCount = checks.filter(check => check.ready).length;
      const nextStep = checks.find(check => !check.ready);
      return { trip, checks, readyCount, nextStep, percent: Math.round((readyCount / checks.length) * 100) };
    })
    .sort((a, b) => {
      if (a.trip.startDate && b.trip.startDate) return a.trip.startDate.localeCompare(b.trip.startDate);
      if (a.trip.startDate) return -1;
      if (b.trip.startDate) return 1;
      return a.percent - b.percent;
    })
    .slice(0, 4);

  const getSheetColor = (key: string) => {
    const s = sheets.find(sh => sh.key === key);
    return s ? s.color : '#5b6672';
  };

  const getStatusLabel = (t: Trip) => {
    if (t.status === 'archived' || t.isArchived) {
      return { cls: 'status-archived', text: '📦 Archived' };
    }
    const spent = budgetCountedTotal(t);
    if (t.status === 'cancelled') return { cls: 'status-cancelled', text: 'Cancelled' };
    if (spent > Number(t.budget || 0)) return { cls: 'status-over', text: 'Over Budget' };
    if (t.status === 'upcoming') return { cls: 'status-upcoming', text: 'Upcoming' };
    return { cls: 'status-completed', text: 'On Track' };
  };

  return (
    <main>
      <section className="command-hero" aria-labelledby="command-title">
        <div className="command-copy">
          <p className="command-eyebrow">TRIP PLANNER · TRAVEL COMMAND CENTRE</p>
          <h1 id="command-title">Every journey, in view.</h1>
          <p className="command-lede">Plan the details, watch the budget, and keep each trip moving from first idea to return home.</p>
          <div className="command-actions">
            <button className="btn-primary" onClick={onNewTrip}>Create a trip <span aria-hidden="true">↗</span></button>
            <button className="command-link" onClick={() => setActiveDashTab('charts')}>View travel overview</button>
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
            <span className="next-trip-open">Open trip <span aria-hidden="true">→</span></span>
          </> : <>
            <strong>Your next trip starts here</strong>
            <span>Add a trip to bring plans and progress into view.</span>
          </>}
        </button>
      </section>

      <KPIBoard trips={trips} />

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

      <section className="readiness-section" aria-labelledby="readiness-title">
        <div className="section-heading-row">
          <div>
            <p className="section-eyebrow">A simple checklist from your saved plans</p>
            <h2 id="readiness-title">Trip readiness</h2>
          </div>
          <span className="signals-note">Dates · budget · itinerary</span>
        </div>
        {readinessTrips.length ? (
          <div className="readiness-grid">
            {readinessTrips.map(({ trip, checks, readyCount, nextStep, percent }) => (
              <article className="readiness-card" key={trip.id}>
                <div className="readiness-card-head">
                  <div className="readiness-trip-copy">
                    <strong>{trip.name}</strong>
                    <span>{trip.startDate ? shortDate(trip.startDate) : 'Dates to be set'}{trip.country ? ` · ${trip.country}` : ''}</span>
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
                    <li key={check.label} className={check.ready ? 'complete' : ''}>
                      <span aria-hidden="true">{check.ready ? '✓' : '○'}</span> {check.label}
                    </li>
                  ))}
                </ul>
                <button
                  className="readiness-next"
                  type="button"
                  onClick={() => onOpenTrip(trip.id, nextStep?.tab || 'plan')}
                >
                  {nextStep ? `Add ${nextStep.label.toLowerCase()}` : 'Open trip overview'} <span aria-hidden="true">→</span>
                </button>
              </article>
            ))}
          </div>
        ) : (
          <div className="readiness-empty">Create an upcoming trip to see its dates, budget and itinerary checklist here.</div>
        )}
      </section>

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
                >
                  ⚙️ Settings
                </button>
              )}
            </div>

            {/* Dashboard Header Archive Toggle */}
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
                <span>📦 {showArchived ? 'Hide Archived' : 'Show Archived'}</span>
                {archivedCount > 0 && (
                  <span
                    style={{
                      fontSize: '10px',
                      fontFamily: 'var(--font-mono)',
                      padding: '1px 6px',
                      borderRadius: '10px',
                      background: showArchived ? 'var(--brass)' : 'var(--paper-edge)',
                      color: showArchived ? '#fff' : 'inherit'
                    }}
                  >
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
              <option value="archived">📦 Archived ({archivedCount})</option>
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
              {trips.length === 0
                ? 'No trips yet — add your first one above.'
                : 'No trips match that search/filter.'}
            </div>
          ) : (
            <div className="trips-grid">
              {filtered.map(t => {
                const spent = budgetCountedTotal(t);
                const budget = Number(t.budget || 0);
                const diff = budget - spent;
                const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
                const st = getStatusLabel(t);
                const fillColor = spent > budget ? 'var(--red)' : 'var(--green)';
                const perPerson = t.travelers > 1 ? spent / t.travelers : null;

                let countdown: string | null = null;
                if (t.status === 'upcoming' && t.startDate) {
                  const d = daysUntil(t.startDate);
                  countdown = d >= 0 ? `In ${d}d` : `${Math.abs(d)}d ago`;
                }

                const days = tripDuration(t);
                let datesLine = '';
                if (t.startDate) {
                  datesLine = shortDate(t.startDate) + (t.endDate && t.endDate !== t.startDate ? ' → ' + shortDate(t.endDate) : '');
                  if (days) datesLine += ` · ${days} day${days !== 1 ? 's' : ''}`;
                } else if (days) {
                  datesLine = `${days} day${days !== 1 ? 's' : ''}`;
                }

                const flag = countryFlagForTrip(t);
                const flagTitle = t.countryGuessed
                  ? 'Guessed from trip name — click Edit Trip to confirm'
                  : t.country;

                const isArchived = t.status === 'archived' || !!t.isArchived;

                return (
                  <div
                    className={`pass ${isArchived ? 'pass-archived' : ''}`}
                    key={t.id}
                    onClick={() => onOpenTrip(t.id)}
                    style={{
                      opacity: isArchived ? 0.88 : 1,
                      border: isArchived ? '1px dashed var(--brass)' : undefined
                    }}
                  >
                    <div className="pass-top">
                      <div className="pass-eyebrow">
                        <span>Boarding Pass</span>
                        <span className="chip-group" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <span className={`status-chip ${st.cls}`}>{st.text}</span>
                          {countdown && settings.showCountdownBadge !== false && (
                            <span className="countdown-chip">{countdown}</span>
                          )}
                          {onUpdateTrip && (
                            isArchived ? (
                              <button
                                type="button"
                                className="btn-ghost btn-sm"
                                style={{ fontSize: '10px', padding: '1px 7px', background: 'var(--paper-raised)' }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateTrip(
                                    { ...t, status: 'upcoming', isArchived: false, updatedAt: Date.now() },
                                    { action: 'trip-unarchived', detail: `Restored "${t.name}" from archive` }
                                  );
                                }}
                                title="Unarchive and restore to active dashboard"
                              >
                                Restore
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn-ghost btn-sm"
                                style={{ fontSize: '10px', padding: '1px 6px', opacity: 0.75 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateTrip(
                                    { ...t, status: 'archived', isArchived: true, updatedAt: Date.now() },
                                    { action: 'trip-archived', detail: `Archived trip "${t.name}"` }
                                  );
                                }}
                                title="Archive trip to hide from dashboard"
                              >
                                📦 Archive
                              </button>
                            )
                          )}
                        </span>
                      </div>

                      <div className="pass-name">
                        {flag && (
                          <span
                            className={`pass-flag ${t.countryGuessed ? 'pass-flag-guessed' : ''}`}
                            title={flagTitle}
                          >
                            {flag}{' '}
                          </span>
                        )}
                        {t.name}
                      </div>

                      {datesLine && <div className="pass-dates">{datesLine}</div>}

                      {/* Travel Manifest Badges — Toggled via Settings (Hidden by default for clean boarding pass) */}
                      {((settings.showLuggageBadges && t.luggageBags && t.luggageBags.length > 0) ||
                        (settings.showAttireBadges && t.outfits && t.outfits.length > 0) ||
                        (settings.showHaulBadges && ((t.hauls?.length || 0) + (t.loungeVisits?.length || 0)) > 0)) && (
                        <div className="flex flex-wrap gap-1.5 mb-2.5">
                          {settings.showLuggageBadges && t.luggageBags && t.luggageBags.length > 0 && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#eae4d3] border border-[#d5cbac] rounded text-[#1c2530] font-medium">
                              💼 {t.luggageBags.length} bag{t.luggageBags.length !== 1 ? 's' : ''}
                            </span>
                          )}
                          {settings.showAttireBadges && t.outfits && t.outfits.length > 0 && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#eae4d3] border border-[#d5cbac] rounded text-[#1c2530] font-medium">
                              👔 {t.outfits.length} look{t.outfits.length !== 1 ? 's' : ''}
                            </span>
                          )}
                          {settings.showHaulBadges && ((t.hauls?.length || 0) + (t.loungeVisits?.length || 0)) > 0 && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 bg-[#eae4d3] border border-[#d5cbac] rounded text-[#1c2530] font-medium">
                              ✨ {(t.hauls?.length || 0) + (t.loungeVisits?.length || 0)} hauls/lounges
                            </span>
                          )}
                        </div>
                      )}

                      <div className="pass-figures">
                        <span>Budget {fmt(budget)}</span>
                        <span className={diff < 0 ? 'diff-neg' : 'diff-pos'}>
                          {diff < 0 ? '-' : ''}{fmt(Math.abs(diff))}
                        </span>
                      </div>

                      {perPerson != null && (
                        <div className="pass-pp">
                          {fmt(perPerson)} / person ({t.travelers})
                        </div>
                      )}

                      <div className="pass-track">
                        <div className="pass-fill" style={{ width: `${pct}%`, background: fillColor }} />
                      </div>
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
        <DashboardCharts trips={trips} categories={categories} />
      )}
      </div>
    </main>
  );
};
