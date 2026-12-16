import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  CalendarViewMode,
  TRIP_TAB_LABELS,
  TravelTask,
  TravelTaskCategory,
  TravelTaskPriority
} from '../types';
import {
  buildTravelCalendar,
  CalendarEvent,
  CalendarEventCategory,
  resolveTripCalendarAnchorDate
} from '../utils/travelCalendar';
import {
  addCalendarDays,
  buildMonthGrid,
  buildWeekDateKeys,
  formatLocalDateKey,
  formatLocalTimeContext,
  formatMonthTitle,
  parseDateKeySafe
} from '../utils/dateSafety';
import {
  countryFlagForTrip,
  formatUserDate,
  formatUserTime,
  uid
} from '../utils/helpers';
import { resolveTripSettings } from '../utils/settingsRegistry';
import type { DashNavTab } from '../utils/uiPrefs';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Hotel,
  MapPin,
  Plane,
  Plus,
  Search,
  ShieldAlert,
  Train,
  Ticket,
  Utensils,
  X
} from 'lucide-react';

interface TravelCalendarTabProps {
  state: AppState;
  onUpdateTasks: (tasks: TravelTask[]) => void;
  onSelectDashTab: (tab: DashNavTab) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onShowToast: (msg: string) => void;
  focusedTripId?: string | null;
  returnTripContext?: { tripId: string; tripTab: string } | null;
  onReturnToTrip?: (tripId: string, tripTab: string) => void;
  onClearTripContext?: () => void;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const CATEGORY_OPTIONS: { id: 'all' | CalendarEventCategory; label: string }[] = [
  { id: 'all', label: 'All Categories' },
  { id: 'flight', label: 'Flights' },
  { id: 'transport', label: 'Rail / Bus / Ferry' },
  { id: 'car_hire', label: 'Car Hire' },
  { id: 'transfer', label: 'Transfers' },
  { id: 'accommodation', label: 'Accommodation' },
  { id: 'activity', label: 'Activities' },
  { id: 'restaurant', label: 'Restaurants' },
  { id: 'deadline', label: 'Deadlines' },
  { id: 'document_expiry', label: 'Document Expiries' },
  { id: 'task', label: 'Travel Tasks' }
];

export const TravelCalendarTab: React.FC<TravelCalendarTabProps> = ({
  state,
  onUpdateTasks,
  onSelectDashTab,
  onOpenTrip,
  onShowToast,
  focusedTripId = null,
  returnTripContext = null,
  onReturnToTrip,
  onClearTripContext
}) => {
  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);
  const [tripFilter, setTripFilter] = useState<string>(() => focusedTripId || 'all');
  const effectiveTripId = tripFilter !== 'all' ? tripFilter : focusedTripId;

  const activeFocusedTrip = useMemo(
    () => (effectiveTripId ? (state.trips || []).find(t => t.id === effectiveTripId) || null : null),
    [state.trips, effectiveTripId]
  );
  const returnTrip = useMemo(
    () => (returnTripContext?.tripId ? (state.trips || []).find(t => t.id === returnTripContext.tripId) || null : null),
    [state.trips, returnTripContext?.tripId]
  );
  const effSettings = useMemo(
    () => resolveTripSettings(state.settings, activeFocusedTrip || returnTrip),
    [state.settings, activeFocusedTrip, returnTrip]
  );

  const [viewMode, setViewMode] = useState<CalendarViewMode>(
    effSettings.defaultCalendarView || state.settings.defaultCalendarView || 'month'
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | CalendarEventCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [anchorDate, setAnchorDate] = useState<string>(() => {
    if (focusedTripId) {
      return resolveTripCalendarAnchorDate(state, focusedTripId, todayKey);
    }
    const upcoming = (state.trips || [])
      .filter(t => t.status === 'upcoming' && !t.isArchived && t.startDate)
      .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''))[0];
    return upcoming?.startDate && upcoming.startDate >= todayKey ? upcoming.startDate : todayKey;
  });

  // Sync focus & anchor date when entered from a trip or once state hydrates after a reload
  const hydratedFocusRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusedTripId) {
      hydratedFocusRef.current = null;
      return;
    }
    setTripFilter(focusedTripId);
    const hasLoadedTrip = (state.trips || []).some(t => t.id === focusedTripId);
    if (hasLoadedTrip && hydratedFocusRef.current !== focusedTripId) {
      hydratedFocusRef.current = focusedTripId;
      setAnchorDate(resolveTripCalendarAnchorDate(state, focusedTripId, todayKey));
    }
  }, [focusedTripId, state.trips, todayKey]);

  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);

  // Quick Task Create state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDate, setNewTaskDate] = useState(anchorDate);
  const [newTaskTime, setNewTaskTime] = useState('');
  const [newTaskTripId, setNewTaskTripId] = useState<string>(() => focusedTripId || '');
  const [newTaskCategory, setNewTaskCategory] = useState<TravelTaskCategory>('personal');
  const [newTaskPriority, setNewTaskPriority] = useState<TravelTaskPriority>(
    state.settings.defaultTaskPriority || 'medium'
  );
  const [newTaskNotes, setNewTaskNotes] = useState('');

  // Inline Task Edit state (when a task event is selected)
  const [editingTaskTitle, setEditingTaskTitle] = useState('');
  const [editingTaskDate, setEditingTaskDate] = useState('');
  const [editingTaskTime, setEditingTaskTime] = useState('');
  const [editingTaskPriority, setEditingTaskPriority] = useState<TravelTaskPriority>('medium');

  const calendarData = useMemo(
    () => buildTravelCalendar(state, tripFilter === 'all' ? null : tripFilter),
    [state, tripFilter]
  );

  const formatCalendarDateLabel = (dateKey: string) => {
    const p = parseDateKeySafe(dateKey);
    if (!p) return formatUserDate(dateKey, effSettings);
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dow = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0)).getUTCDay();
    return `${weekdays[dow]}, ${formatUserDate(dateKey, effSettings)}`;
  };

  const formatEventTimeLabel = (timeStr?: string | null) => {
    if (!timeStr) return null;
    return formatUserTime(timeStr, effSettings);
  };

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return calendarData.events.filter(ev => {
      if (categoryFilter !== 'all' && ev.category !== categoryFilter) return false;
      if (statusFilter === 'completed' && !ev.completed && ev.status !== 'completed') return false;
      if (statusFilter === 'active' && (ev.completed || ev.status === 'cancelled' || ev.status === 'completed')) return false;
      if (q) {
        const hay = `${ev.title} ${ev.subtitle || ''} ${ev.location || ''} ${ev.reference || ''} ${ev.tripName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [calendarData.events, categoryFilter, statusFilter, searchQuery]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    filteredEvents.forEach(ev => {
      const list = map.get(ev.date) || [];
      list.push(ev);
      map.set(ev.date, list);
    });
    return map;
  }, [filteredEvents]);

  const anchorParts = parseDateKeySafe(anchorDate) || parseDateKeySafe(todayKey)!;
  const monthGrid = useMemo(() => buildMonthGrid(anchorParts.year, anchorParts.month), [anchorParts.year, anchorParts.month]);
  const weekDays = useMemo(() => buildWeekDateKeys(anchorDate), [anchorDate]);

  const stepPeriod = (dir: -1 | 1) => {
    if (viewMode === 'month') {
      const nextMonth = anchorParts.month + dir;
      const d = new Date(Date.UTC(anchorParts.year, nextMonth - 1, 1, 12, 0, 0));
      setAnchorDate(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`);
    } else if (viewMode === 'week') {
      const next = addCalendarDays(anchorDate, dir * 7);
      if (next) setAnchorDate(next);
    } else {
      const next = addCalendarDays(anchorDate, dir);
      if (next) setAnchorDate(next);
    }
  };

  const openEventInspector = (ev: CalendarEvent) => {
    setSelectedEvent(ev);
    if (ev.sourceType === 'task') {
      const t = (state.travelTasks || []).find(task => task.id === ev.sourceId);
      if (t) {
        setEditingTaskTitle(t.title);
        setEditingTaskDate(t.dueDate || '');
        setEditingTaskTime(t.dueTime || '');
        setEditingTaskPriority(t.priority);
      }
    }
  };

  const handleToggleTaskFromCalendar = (taskId: string) => {
    const now = Date.now();
    const next = (state.travelTasks || []).map(t =>
      t.id === taskId ? { ...t, completed: !t.completed, completedAt: !t.completed ? now : null, updatedAt: now } : t
    );
    onUpdateTasks(next);
    if (selectedEvent && selectedEvent.sourceId === taskId) {
      setSelectedEvent(prev => (prev ? { ...prev, completed: !prev.completed, status: !prev.completed ? 'completed' : 'open' } : null));
    }
    onShowToast('Task status updated');
  };

  const handleSaveTaskEdits = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEvent || selectedEvent.sourceType !== 'task' || !editingTaskTitle.trim()) return;
    const now = Date.now();
    const next = (state.travelTasks || []).map(t =>
      t.id === selectedEvent.sourceId
        ? {
            ...t,
            title: editingTaskTitle.trim(),
            dueDate: editingTaskDate || null,
            dueTime: editingTaskTime || null,
            priority: editingTaskPriority,
            updatedAt: now
          }
        : t
    );
    onUpdateTasks(next);
    setSelectedEvent(prev =>
      prev
        ? {
            ...prev,
            title: editingTaskTitle.trim(),
            date: editingTaskDate || prev.date,
            startTime: editingTaskTime || null
          }
        : null
    );
    onShowToast('Task updated across Calendar and Task Workspace');
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const now = Date.now();
    const created: TravelTask = {
      id: uid('task'),
      title: newTaskTitle.trim(),
      tripId: newTaskTripId || (tripFilter !== 'all' ? tripFilter : null),
      category: newTaskCategory,
      dueDate: newTaskDate || anchorDate,
      dueTime: newTaskTime || null,
      priority: newTaskPriority,
      completed: false,
      notes: newTaskNotes.trim() || undefined,
      createdAt: now,
      updatedAt: now
    };
    onUpdateTasks([created, ...(state.travelTasks || [])]);
    setNewTaskTitle('');
    setNewTaskTime('');
    setNewTaskNotes('');
    setShowAddTaskModal(false);
    onShowToast('Personal travel task added');
  };

  const navigateToSource = (ev: CalendarEvent) => {
    if (ev.tripId && (ev.sourceType === 'plan_item' || ev.targetTripTab)) {
      onOpenTrip(ev.tripId, ev.targetTripTab || 'plan');
    } else {
      onSelectDashTab(ev.targetTab);
    }
  };

  const renderCategoryIcon = (cat: CalendarEventCategory) => {
    switch (cat) {
      case 'flight':
        return <Plane size={13} strokeWidth={1.8} />;
      case 'transport':
      case 'car_hire':
      case 'transfer':
        return <Train size={13} strokeWidth={1.8} />;
      case 'accommodation':
        return <Hotel size={13} strokeWidth={1.8} />;
      case 'restaurant':
        return <Utensils size={13} strokeWidth={1.8} />;
      case 'document_expiry':
      case 'deadline':
        return <ShieldAlert size={13} strokeWidth={1.8} />;
      case 'task':
        return <CheckCircle2 size={13} strokeWidth={1.8} />;
      default:
        return <Ticket size={13} strokeWidth={1.8} />;
    }
  };

  const upcomingOverview = useMemo(
    () => filteredEvents.filter(e => e.date >= todayKey).slice(0, 35),
    [filteredEvents, todayKey]
  );

  const bannerTrip = returnTrip || (tripFilter !== 'all' ? activeFocusedTrip : null);

  return (
    <div className="trip-workspace">
      {bannerTrip && (
        <div
          role="region"
          aria-label="In-trip calendar context"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            marginBottom: '14px',
            padding: '12px 16px',
            background: 'var(--paper-raised)',
            border: '1px solid var(--brass)',
            borderRadius: '10px'
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--brass-dark)', fontWeight: 700 }}>
                In-Trip Calendar
              </span>
              <span style={{ fontSize: '14.5px', fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--ink)' }}>
                {countryFlagForTrip(bannerTrip) ? `${countryFlagForTrip(bannerTrip)} ` : ''}
                {bannerTrip.name}
              </span>
              {tripFilter === 'all' && returnTrip && (
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', padding: '1px 6px', borderRadius: '4px', background: 'var(--paper)', border: '1px solid var(--paper-edge)', color: 'var(--ink-soft)' }}>
                  Showing all trips
                </span>
              )}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)' }}>
              {bannerTrip.startDate
                ? `${formatUserDate(bannerTrip.startDate, effSettings)}${bannerTrip.endDate ? ` → ${formatUserDate(bannerTrip.endDate, effSettings)}` : ''}`
                : 'Dates to be set'}
              {' · '}
              {filteredEvents.length} scheduled item{filteredEvents.length === 1 ? '' : 's'}
              {effSettings.preferredTimezone ? ` · ${effSettings.preferredTimezone}` : ''}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            {tripFilter !== 'all' ? (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => setTripFilter('all')}
              >
                Show All Trips
              </button>
            ) : returnTrip ? (
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => {
                  setTripFilter(returnTrip.id);
                  setAnchorDate(resolveTripCalendarAnchorDate(state, returnTrip.id, todayKey));
                }}
              >
                Focus {returnTrip.name}
              </button>
            ) : null}

            {returnTrip && onReturnToTrip ? (
              <button
                type="button"
                className="btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                onClick={() => onReturnToTrip(returnTrip.id, returnTripContext?.tripTab || 'plan')}
              >
                <ArrowLeft size={14} strokeWidth={1.75} />
                <span>
                  Back to {returnTrip.name}
                  {returnTripContext?.tripTab && returnTripContext.tripTab !== 'plan'
                    ? ` (${TRIP_TAB_LABELS[returnTripContext.tripTab] || returnTripContext.tripTab})`
                    : ''}
                </span>
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                onClick={() => onOpenTrip(bannerTrip.id, 'plan')}
              >
                <ArrowLeft size={14} strokeWidth={1.75} />
                <span>Open {bannerTrip.name}</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="workspace-kicker">
              {activeFocusedTrip ? `${activeFocusedTrip.name} · Trip Schedule` : 'Unified Schedule · Single Source of Truth'}
            </div>
            <h1 className="detail-title">
              {activeFocusedTrip ? `${activeFocusedTrip.name} Calendar` : 'Travel Calendar'}
            </h1>
            <p className="detail-sub">
              Flights, transport, check-ins, dining, activities, document expiries, and personal preparation tasks—projected directly from authoritative records in local event time
              {effSettings.preferredTimezone ? ` (${effSettings.preferredTimezone})` : ''}.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              onClick={() => {
                setNewTaskDate(anchorDate);
                setNewTaskTripId(tripFilter !== 'all' ? tripFilter : (focusedTripId || ''));
                setShowAddTaskModal(true);
              }}
            >
              <Plus size={14} strokeWidth={1.75} />
              <span>Add Travel Task</span>
            </button>
          </div>
        </div>
      </div>

      {/* View Switcher & Filters */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
        <div className="tab-bar" role="tablist" aria-label="Calendar view mode" style={{ marginBottom: 0 }}>
          {[
            { id: 'month', label: 'Monthly' },
            { id: 'week', label: 'Weekly' },
            { id: 'day', label: 'Daily Agenda' },
            { id: 'timeline', label: 'Timeline' },
            { id: 'upcoming', label: 'Upcoming Overview' }
          ].map(v => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={viewMode === v.id}
              className={`tab-btn ${viewMode === v.id ? 'active' : ''}`}
              onClick={() => setViewMode(v.id as CalendarViewMode)}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            aria-label="Filter calendar by trip"
            value={tripFilter}
            onChange={e => {
              const val = e.target.value;
              setTripFilter(val);
              if (val !== 'all') {
                setAnchorDate(resolveTripCalendarAnchorDate(state, val, todayKey));
              } else if (!returnTrip && onClearTripContext) {
                onClearTripContext();
              }
            }}
            style={{ padding: '7px 10px', fontSize: '12px' }}
          >
            <option value="all">All Trips (Multi-Trip)</option>
            {state.trips.filter(t => !t.isArchived).map(t => (
              <option key={t.id} value={t.id}>{t.name} ({t.year})</option>
            ))}
          </select>

          <select
            aria-label="Filter calendar by category"
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value as any)}
            style={{ padding: '7px 10px', fontSize: '12px' }}
          >
            {CATEGORY_OPTIONS.map(c => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>

          <select
            aria-label="Filter calendar by status"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as any)}
            style={{ padding: '7px 10px', fontSize: '12px' }}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active / Open</option>
            <option value="completed">Completed</option>
          </select>
        </div>
      </div>

      {/* Search & Date Navigation Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '16px', padding: '10px 14px', background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '8px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn-ghost btn-sm" onClick={() => stepPeriod(-1)} aria-label="Previous period">
            <ChevronLeft size={14} />
          </button>
          <strong style={{ fontFamily: 'var(--font-display)', fontSize: '17px', minWidth: '175px', textAlign: 'center' }}>
            {viewMode === 'month'
              ? formatMonthTitle(anchorParts.year, anchorParts.month)
              : viewMode === 'week'
              ? `Week of ${formatUserDate(weekDays[0], effSettings)}`
              : formatCalendarDateLabel(anchorDate)}
          </strong>
          <button type="button" className="btn-ghost btn-sm" onClick={() => stepPeriod(1)} aria-label="Next period">
            <ChevronRight size={14} />
          </button>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setAnchorDate(todayKey)}>
            Today
          </button>
          <input
            type="date"
            aria-label="Jump to date"
            value={anchorDate}
            onChange={e => e.target.value && setAnchorDate(e.target.value)}
            style={{ padding: '5px 8px', fontSize: '12px', fontFamily: 'var(--font-mono)' }}
          />
        </div>

        <div style={{ position: 'relative', flex: '0 1 260px', width: '100%' }}>
          <Search size={13} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--ink-soft)' }} />
          <input
            type="text"
            placeholder="Search events, refs, locations…"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ width: '100%', padding: '6px 10px 6px 30px', fontSize: '12.5px' }}
          />
        </div>
      </div>

      {/* Calendar Intelligence Alerts */}
      {calendarData.conflicts.length > 0 && (
        <section
          aria-label="Calendar intelligence warnings"
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            background: 'var(--paper-raised)',
            border: '1px solid var(--paper-edge)',
            borderRadius: '8px'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--brass-dark)', fontWeight: 600 }}>
              Calendar Intelligence · {calendarData.conflicts.length} alert{calendarData.conflicts.length === 1 ? '' : 's'} detected
            </span>
          </div>
          <div style={{ display: 'grid', gap: '8px' }}>
            {calendarData.conflicts.slice(0, 5).map(conf => (
              <div
                key={conf.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                  flexWrap: 'wrap',
                  paddingTop: '6px',
                  borderTop: '1px solid var(--line)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', flex: '1 1 260px' }}>
                  <AlertTriangle
                    size={14}
                    style={{
                      color: conf.severity === 'critical' ? 'var(--red)' : 'var(--brass-dark)',
                      marginTop: '2px',
                      flexShrink: 0
                    }}
                  />
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--ink)' }}>{conf.title}</div>
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>{conf.explanation}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => {
                      setAnchorDate(conf.date);
                      setViewMode('day');
                    }}
                  >
                    Jump to {formatUserDate(conf.date, effSettings)}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => onSelectDashTab(conf.targetTab)}
                  >
                    Inspect <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Calendar Canvas */}
      {viewMode === 'month' && (
        <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', borderBottom: '1px solid var(--paper-edge)', background: 'var(--paper)' }}>
            {WEEKDAY_LABELS.map(d => (
              <div key={d} style={{ padding: '8px 10px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)', textAlign: 'center' }}>
                {d}
              </div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {monthGrid.map(cell => {
              const dayEvents = eventsByDate.get(cell.dateKey) || [];
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === anchorDate;
              return (
                <div
                  key={cell.dateKey}
                  style={{
                    minHeight: '102px',
                    padding: '6px',
                    borderRight: '1px solid var(--line)',
                    borderBottom: '1px solid var(--line)',
                    background: isSelected ? 'rgba(184, 135, 79, 0.08)' : cell.inMonth ? 'var(--paper-raised)' : 'var(--paper)',
                    opacity: cell.inMonth ? 1 : 0.62
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorDate(cell.dateKey);
                        setViewMode('day');
                      }}
                      style={{
                        border: 'none',
                        background: isToday ? 'var(--navy)' : 'transparent',
                        color: isToday ? '#fff' : 'var(--ink)',
                        borderRadius: '4px',
                        padding: '1px 5px',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '11px',
                        fontWeight: isToday ? 700 : 500,
                        cursor: 'pointer'
                      }}
                    >
                      {cell.day}
                    </button>
                    {dayEvents.length > 0 && (
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)' }}>
                        {dayEvents.length}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'grid', gap: '3px' }}>
                    {dayEvents.slice(0, 3).map(ev => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => openEventInspector(ev)}
                        style={{
                          textAlign: 'left',
                          border: '1px solid var(--paper-edge)',
                          background: ev.completed ? 'transparent' : 'var(--paper)',
                          color: ev.completed ? 'var(--ink-soft)' : 'var(--ink)',
                          textDecoration: ev.completed ? 'line-through' : 'none',
                          borderRadius: '4px',
                          padding: '3px 5px',
                          fontSize: '11px',
                          cursor: 'pointer',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                        title={`${ev.startTime ? `${formatEventTimeLabel(ev.startTime)} ` : ''}${ev.title}`}
                      >
                        {ev.startTime ? `${formatEventTimeLabel(ev.startTime)} ` : ''}
                        {ev.title}
                      </button>
                    ))}
                    {dayEvents.length > 3 && (
                      <button
                        type="button"
                        onClick={() => {
                          setAnchorDate(cell.dateKey);
                          setViewMode('day');
                        }}
                        style={{ border: 'none', background: 'transparent', color: 'var(--brass-dark)', fontSize: '10.5px', textAlign: 'left', cursor: 'pointer', padding: '1px 4px' }}
                      >
                        +{dayEvents.length - 3} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {viewMode === 'week' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px' }}>
          {weekDays.map(dateKey => {
            const list = eventsByDate.get(dateKey) || [];
            const isToday = dateKey === todayKey;
            return (
              <div
                key={dateKey}
                style={{
                  background: 'var(--paper-raised)',
                  border: isToday ? '1px solid var(--navy)' : '1px solid var(--paper-edge)',
                  borderRadius: '8px',
                  padding: '12px',
                  minHeight: '220px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', paddingBottom: '6px', borderBottom: '1px solid var(--line)' }}>
                  <strong style={{ fontSize: '12.5px' }}>{formatCalendarDateLabel(dateKey)}</strong>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    style={{ padding: '2px 6px', fontSize: '11px' }}
                    onClick={() => {
                      setNewTaskDate(dateKey);
                      setShowAddTaskModal(true);
                    }}
                    title="Add task on this date"
                  >
                    +
                  </button>
                </div>
                {list.length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>No events</div>
                ) : (
                  <div style={{ display: 'grid', gap: '6px' }}>
                    {list.map(ev => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => openEventInspector(ev)}
                        style={{
                          textAlign: 'left',
                          background: 'var(--paper)',
                          border: '1px solid var(--paper-edge)',
                          borderRadius: '6px',
                          padding: '7px 8px',
                          cursor: 'pointer'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-soft)' }}>
                          {renderCategoryIcon(ev.category)}
                          <span>{formatEventTimeLabel(ev.startTime) || 'All day'}</span>
                        </div>
                        <div style={{ fontSize: '12px', fontWeight: 600, marginTop: '2px', textDecoration: ev.completed ? 'line-through' : 'none' }}>
                          {ev.title}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'day' && (
        <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '20px' }}>{formatCalendarDateLabel(anchorDate)}</h2>
              <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                {(eventsByDate.get(anchorDate) || []).length} scheduled item(s) · times shown in local event time
                {effSettings.preferredTimezone ? ` (${effSettings.preferredTimezone})` : ''}
              </div>
            </div>
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => {
                setNewTaskDate(anchorDate);
                setShowAddTaskModal(true);
              }}
            >
              <Plus size={13} /> Add task for this date
            </button>
          </div>
          {(eventsByDate.get(anchorDate) || []).length === 0 ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-soft)', fontSize: '13px' }}>
              No commitments or tasks scheduled on {formatUserDate(anchorDate, effSettings)}.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {(eventsByDate.get(anchorDate) || []).map(ev => (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '10px',
                    padding: '12px 14px',
                    background: 'var(--paper)',
                    border: '1px solid var(--paper-edge)',
                    borderRadius: '8px'
                  }}
                >
                  <div style={{ flex: '1 1 280px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)', marginBottom: '4px' }}>
                      {renderCategoryIcon(ev.category)}
                      <span>{formatLocalTimeContext(formatEventTimeLabel(ev.startTime), ev.timezone || effSettings.preferredTimezone)}</span>
                      {ev.tripName && <span>· {ev.tripName}</span>}
                      {ev.reference && <span>· Ref {ev.reference}</span>}
                    </div>
                    <div style={{ fontSize: '14px', fontWeight: 600, textDecoration: ev.completed ? 'line-through' : 'none' }}>
                      {ev.title}
                    </div>
                    {(ev.subtitle || ev.location) && (
                      <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '2px' }}>
                        {[ev.subtitle, ev.location].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {ev.editableTask && (
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => handleToggleTaskFromCalendar(ev.sourceId)}
                      >
                        {ev.completed ? 'Reopen' : 'Mark Complete'}
                      </button>
                    )}
                    <button type="button" className="btn-ghost btn-sm" onClick={() => openEventInspector(ev)}>
                      Details
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => navigateToSource(ev)}>
                      Open Record <ArrowRight size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {(viewMode === 'timeline' || viewMode === 'upcoming') && (
        <div style={{ display: 'grid', gap: '10px' }}>
          {(viewMode === 'upcoming' ? upcomingOverview : filteredEvents).length === 0 ? (
            <div className="empty-state">
              <CalendarIcon size={24} style={{ opacity: 0.4, marginBottom: '6px' }} />
              <div>No calendar events match your current filters.</div>
            </div>
          ) : (
            (viewMode === 'upcoming' ? upcomingOverview : filteredEvents).map(ev => (
              <div
                key={ev.id}
                style={{
                  background: 'var(--paper-raised)',
                  border: '1px solid var(--paper-edge)',
                  borderRadius: '8px',
                  padding: '13px 16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px'
                }}
              >
                <div style={{ flex: '1 1 300px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)', flexWrap: 'wrap' }}>
                    <Clock size={12} />
                    <span>{formatUserDate(ev.date, effSettings)}</span>
                    <span>· {formatLocalTimeContext(formatEventTimeLabel(ev.startTime), ev.timezone || effSettings.preferredTimezone)}</span>
                    <span>· {ev.category.replace(/_/g, ' ')}</span>
                    {ev.tripName && <span>· {ev.tripName}</span>}
                    {ev.reference && <span>· Ref {ev.reference}</span>}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '14.5px', fontWeight: 600, marginTop: '4px', textDecoration: ev.completed ? 'line-through' : 'none' }}>
                    {renderCategoryIcon(ev.category)}
                    <span>{ev.title}</span>
                  </div>
                  {ev.location && (
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <MapPin size={12} /> {ev.location}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {ev.editableTask && (
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => handleToggleTaskFromCalendar(ev.sourceId)}
                    >
                      {ev.completed ? 'Reopen' : 'Complete'}
                    </button>
                  )}
                  <button type="button" className="btn-ghost btn-sm" onClick={() => openEventInspector(ev)}>
                    Inspect
                  </button>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => navigateToSource(ev)}>
                    Source <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Event Inspector Modal */}
      {selectedEvent && (
        <div className="modal-backdrop open" onClick={() => setSelectedEvent(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-soft)' }}>
                  {selectedEvent.category.replace(/_/g, ' ')} · {selectedEvent.sourceType.replace(/_/g, ' ')}
                </div>
                <h3 style={{ margin: '4px 0 0', fontFamily: 'var(--font-display)', fontSize: '20px' }}>
                  {selectedEvent.title}
                </h3>
              </div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setSelectedEvent(null)} aria-label="Close">
                <X size={15} />
              </button>
            </div>

            <div style={{ fontSize: '13px', color: 'var(--ink-soft)', display: 'grid', gap: '6px', marginBottom: '14px' }}>
              <div><strong>Date & Local Time:</strong> {formatCalendarDateLabel(selectedEvent.date)} · {formatLocalTimeContext(formatEventTimeLabel(selectedEvent.startTime), selectedEvent.timezone || effSettings.preferredTimezone)}</div>
              {selectedEvent.tripName && <div><strong>Trip:</strong> {selectedEvent.tripName}</div>}
              {selectedEvent.location && <div><strong>Location:</strong> {selectedEvent.location}</div>}
              {selectedEvent.reference && <div><strong>Reference:</strong> {selectedEvent.reference}</div>}
              <div><strong>Status:</strong> {selectedEvent.status}</div>
            </div>

            {selectedEvent.editableTask ? (
              <form onSubmit={handleSaveTaskEdits} style={{ borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', color: 'var(--brass-dark)', marginBottom: '8px' }}>
                  Edit Authoritative Travel Task
                </div>
                <div className="field">
                  <label>Task Title</label>
                  <input type="text" value={editingTaskTitle} onChange={e => setEditingTaskTitle(e.target.value)} required />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label>Due Date</label>
                    <input type="date" value={editingTaskDate} onChange={e => setEditingTaskDate(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Time (optional)</label>
                    <input type="time" value={editingTaskTime} onChange={e => setEditingTaskTime(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>Priority</label>
                    <select value={editingTaskPriority} onChange={e => setEditingTaskPriority(e.target.value as TravelTaskPriority)}>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                  </div>
                </div>
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => handleToggleTaskFromCalendar(selectedEvent.sourceId)}
                  >
                    {selectedEvent.completed ? 'Mark Incomplete' : 'Mark Complete'}
                  </button>
                  <button type="submit" className="btn-primary">
                    Save Changes
                  </button>
                </div>
              </form>
            ) : (
              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setSelectedEvent(null)}>
                  Close
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    const ev = selectedEvent;
                    setSelectedEvent(null);
                    navigateToSource(ev);
                  }}
                >
                  Open Authoritative Record <ArrowRight size={13} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Create Task Modal */}
      {showAddTaskModal && (
        <div className="modal-backdrop open" onClick={() => setShowAddTaskModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '500px' }}>
            <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)' }}>Add Personal Travel Task</h3>
            <form onSubmit={handleCreateTask}>
              <div className="field">
                <label>Title</label>
                <input
                  type="text"
                  placeholder="e.g., Confirm airport transfer pickup"
                  value={newTaskTitle}
                  onChange={e => setNewTaskTitle(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Due Date</label>
                  <input type="date" value={newTaskDate} onChange={e => setNewTaskDate(e.target.value)} />
                </div>
                <div className="field">
                  <label>Time (optional)</label>
                  <input type="time" value={newTaskTime} onChange={e => setNewTaskTime(e.target.value)} />
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Associated Trip</label>
                  <select value={newTaskTripId} onChange={e => setNewTaskTripId(e.target.value)}>
                    <option value="">General / All Trips</option>
                    {state.trips.filter(t => !t.isArchived).map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Category</label>
                  <select value={newTaskCategory} onChange={e => setNewTaskCategory(e.target.value as TravelTaskCategory)}>
                    <option value="personal">Personal Travel Task</option>
                    <option value="trip_prep">Trip Preparation</option>
                    <option value="booking_deadline">Booking Deadline</option>
                    <option value="check_in">Check-in Reminder</option>
                    <option value="payment_deadline">Payment Deadline</option>
                    <option value="document_renewal">Document Renewal</option>
                    <option value="packing">Packing Task</option>
                    <option value="activity_prep">Activity Preparation</option>
                    <option value="departure">Departure Reminder</option>
                    <option value="return_home">Return-Home Task</option>
                  </select>
                </div>
                <div className="field">
                  <label>Priority</label>
                  <select value={newTaskPriority} onChange={e => setNewTaskPriority(e.target.value as TravelTaskPriority)}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Notes (optional)</label>
                <textarea rows={2} value={newTaskNotes} onChange={e => setNewTaskNotes(e.target.value)} />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowAddTaskModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Create Task</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
