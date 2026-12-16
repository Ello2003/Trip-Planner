import React, { useMemo, useState } from 'react';
import {
  AppState,
  PreparationStage,
  ReminderRule,
  Settings,
  TravelTask,
  TravelTaskCategory,
  TravelTaskPriority
} from '../types';
import {
  classifyTaskTiming,
  defaultReminderRules,
  evaluateInAppReminders,
  NOTIFICATION_CAPABILITIES
} from '../utils/tasksReminders';
import { formatLocalDateKey } from '../utils/dateSafety';
import { PREPARATION_STAGES } from '../utils/packingIntelligence';
import { formatUserDate, formatUserTime, uid } from '../utils/helpers';
import type { DashNavTab } from '../utils/uiPrefs';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  CheckCircle2,
  CheckSquare,
  Edit3,
  Info,
  Plus,
  Search,
  Trash2
} from 'lucide-react';

interface TasksRemindersTabProps {
  state: AppState;
  onUpdateTasks: (tasks: TravelTask[]) => void;
  onUpdateSettings: (settings: Settings) => void;
  onDismissReminder: (reminderId: string) => void;
  onResetDismissedReminders: () => void;
  onSelectDashTab: (tab: DashNavTab) => void;
  onShowToast: (msg: string) => void;
}

const TASK_CATEGORIES: { id: TravelTaskCategory; label: string }[] = [
  { id: 'personal', label: 'Personal Travel Task' },
  { id: 'trip_prep', label: 'Trip Preparation' },
  { id: 'booking_deadline', label: 'Booking Deadline' },
  { id: 'check_in', label: 'Check-in Reminder' },
  { id: 'payment_deadline', label: 'Payment Deadline' },
  { id: 'document_renewal', label: 'Document Renewal' },
  { id: 'packing', label: 'Packing Task' },
  { id: 'activity_prep', label: 'Activity Preparation' },
  { id: 'departure', label: 'Departure Reminder' },
  { id: 'return_home', label: 'Return-Home Task' }
];

export const TasksRemindersTab: React.FC<TasksRemindersTabProps> = ({
  state,
  onUpdateTasks,
  onUpdateSettings,
  onDismissReminder,
  onResetDismissedReminders,
  onSelectDashTab,
  onShowToast
}) => {
  const todayKey = useMemo(() => formatLocalDateKey(new Date()), []);
  const [sectionTab, setSectionTab] = useState<'tasks' | 'reminders' | 'rules'>('tasks');
  const [timingFilter, setTimingFilter] = useState<'all' | 'overdue' | 'upcoming' | 'completed'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TravelTaskPriority>('all');
  const [tripFilter, setTripFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Task create/edit modal state
  const [editingTask, setEditingTask] = useState<TravelTask | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tripId, setTripId] = useState('');
  const [category, setCategory] = useState<TravelTaskCategory>('trip_prep');
  const [stage, setStage] = useState<PreparationStage>('before_departure');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<TravelTaskPriority>(state.settings.defaultTaskPriority || 'medium');
  const [relatedReservationId, setRelatedReservationId] = useState('');
  const [relatedDocumentId, setRelatedDocumentId] = useState('');
  const [notes, setNotes] = useState('');

  const tasks = state.travelTasks || [];
  const remindersEnabled = state.settings.inAppRemindersEnabled !== false;
  const reminders = useMemo(() => (remindersEnabled ? evaluateInAppReminders(state) : []), [state, remindersEnabled]);
  const activeReminders = reminders.filter(r => !r.dismissed);
  const reminderRules: ReminderRule[] =
    state.settings.reminderRules && state.settings.reminderRules.length > 0
      ? state.settings.reminderRules
      : defaultReminderRules();

  const tripNameById = useMemo(() => new Map(state.trips.map(t => [t.id, t.name])), [state.trips]);

  const counts = useMemo(() => {
    let overdue = 0;
    let upcoming = 0;
    let completed = 0;
    tasks.forEach(t => {
      const cls = classifyTaskTiming(t, todayKey);
      if (cls === 'completed') completed++;
      else if (cls === 'overdue') overdue++;
      else upcoming++;
    });
    return { overdue, upcoming, completed, total: tasks.length };
  }, [tasks, todayKey]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter(t => {
        const cls = classifyTaskTiming(t, todayKey);
        if (timingFilter === 'overdue' && cls !== 'overdue') return false;
        if (timingFilter === 'upcoming' && (cls === 'completed' || cls === 'overdue')) return false;
        if (timingFilter === 'completed' && cls !== 'completed') return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (tripFilter !== 'all' && t.tripId !== tripFilter) return false;
        if (q) {
          const hay = `${t.title} ${t.description || ''} ${t.notes || ''} ${t.category}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return Number(a.completed) - Number(b.completed);
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return b.updatedAt - a.updatedAt;
      });
  }, [tasks, timingFilter, priorityFilter, tripFilter, searchQuery, todayKey]);

  const openCreateModal = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setTripId(tripFilter !== 'all' ? tripFilter : '');
    setCategory('trip_prep');
    setStage('before_departure');
    setDueDate(todayKey);
    setDueTime('');
    setPriority(state.settings.defaultTaskPriority || 'medium');
    setRelatedReservationId('');
    setRelatedDocumentId('');
    setNotes('');
    setShowModal(true);
  };

  const openEditModal = (t: TravelTask) => {
    setEditingTask(t);
    setTitle(t.title);
    setDescription(t.description || '');
    setTripId(t.tripId || '');
    setCategory(t.category);
    setStage(t.stage || 'before_departure');
    setDueDate(t.dueDate || '');
    setDueTime(t.dueTime || '');
    setPriority(t.priority);
    setRelatedReservationId(t.relatedReservationId || '');
    setRelatedDocumentId(t.relatedDocumentId || '');
    setNotes(t.notes || '');
    setShowModal(true);
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = Date.now();
    if (editingTask) {
      const updated = tasks.map(t =>
        t.id === editingTask.id
          ? {
              ...t,
              title: title.trim(),
              description: description.trim() || undefined,
              tripId: tripId || null,
              category,
              stage,
              dueDate: dueDate || null,
              dueTime: dueTime || null,
              priority,
              relatedReservationId: relatedReservationId || null,
              relatedDocumentId: relatedDocumentId || null,
              notes: notes.trim() || undefined,
              updatedAt: now
            }
          : t
      );
      onUpdateTasks(updated);
      onShowToast('Task updated');
    } else {
      const created: TravelTask = {
        id: uid('task'),
        title: title.trim(),
        description: description.trim() || undefined,
        tripId: tripId || null,
        category,
        stage,
        dueDate: dueDate || null,
        dueTime: dueTime || null,
        priority,
        completed: false,
        relatedReservationId: relatedReservationId || null,
        relatedDocumentId: relatedDocumentId || null,
        notes: notes.trim() || undefined,
        createdAt: now,
        updatedAt: now
      };
      onUpdateTasks([created, ...tasks]);
      onShowToast('Travel task created');
    }
    setShowModal(false);
  };

  const handleToggleComplete = (taskId: string) => {
    const now = Date.now();
    onUpdateTasks(
      tasks.map(t =>
        t.id === taskId ? { ...t, completed: !t.completed, completedAt: !t.completed ? now : null, updatedAt: now } : t
      )
    );
  };

  const handleDeleteTask = (task: TravelTask) => {
    if (!window.confirm(`Delete travel task "${task.title}"?`)) return;
    onUpdateTasks(tasks.filter(t => t.id !== task.id));
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.delete(task.id);
      return next;
    });
    onShowToast('Task deleted');
  };

  const handleBulkComplete = () => {
    if (selectedIds.size === 0) return;
    const now = Date.now();
    onUpdateTasks(
      tasks.map(t => (selectedIds.has(t.id) ? { ...t, completed: true, completedAt: now, updatedAt: now } : t))
    );
    const count = selectedIds.size;
    setSelectedIds(new Set());
    onShowToast(`Marked ${count} task(s) complete`);
  };

  const handleUpdateRule = (ruleId: string, patch: Partial<ReminderRule>) => {
    const nextRules = reminderRules.map(r => (r.id === ruleId ? { ...r, ...patch } : r));
    onUpdateSettings({ ...state.settings, reminderRules: nextRules });
    onShowToast('Reminder rule updated');
  };

  const handleConvertReminderToTask = (rem: (typeof activeReminders)[number]) => {
    const now = Date.now();
    const created: TravelTask = {
      id: uid('task'),
      title: rem.title,
      description: rem.detail,
      tripId: rem.tripId || null,
      category: rem.sourceType === 'wallet_doc' ? 'document_renewal' : 'trip_prep',
      stage: 'before_departure',
      dueDate: rem.eventDate || rem.triggerDate || todayKey,
      dueTime: null,
      priority: state.settings.reminderDefaultPriority || 'high',
      completed: false,
      createdAt: now,
      updatedAt: now
    };
    onUpdateTasks([created, ...tasks]);
    onDismissReminder(rem.id);
    onShowToast(`Converted reminder to ${created.priority}-priority task`);
  };

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="workspace-kicker">Deadlines, Preparation & In-App Alerts</div>
            <h1 className="detail-title">Travel Tasks & Reminders</h1>
            <p className="detail-sub">
              Manage personal travel tasks, booking and payment deadlines, document renewals, and relative in-app reminder rules.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn-ghost btn-sm" onClick={() => onSelectDashTab('calendar')}>
              <Calendar size={14} /> Open Calendar
            </button>
            <button type="button" className="btn-primary btn-sm" onClick={openCreateModal}>
              <Plus size={14} /> New Travel Task
            </button>
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="tab-bar" role="tablist" style={{ marginBottom: '16px' }}>
        <button type="button" role="tab" aria-selected={sectionTab === 'tasks'} className={`tab-btn ${sectionTab === 'tasks' ? 'active' : ''}`} onClick={() => setSectionTab('tasks')}>
          Task Lists ({counts.total})
        </button>
        <button type="button" role="tab" aria-selected={sectionTab === 'reminders'} className={`tab-btn ${sectionTab === 'reminders' ? 'active' : ''}`} onClick={() => setSectionTab('reminders')}>
          In-App Reminders ({activeReminders.length})
        </button>
        <button type="button" role="tab" aria-selected={sectionTab === 'rules'} className={`tab-btn ${sectionTab === 'rules' ? 'active' : ''}`} onClick={() => setSectionTab('rules')}>
          Reminder Rules ({reminderRules.filter(r => r.enabled).length}/{reminderRules.length})
        </button>
      </div>

      {sectionTab === 'tasks' && (
        <>
          {/* Filter & Bulk Action Controls */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { id: 'all', label: `All (${counts.total})` },
                { id: 'overdue', label: `Overdue (${counts.overdue})` },
                { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
                { id: 'completed', label: `Completed (${counts.completed})` }
              ].map(f => (
                <button
                  key={f.id}
                  type="button"
                  className={`btn-sm ${timingFilter === f.id ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setTimingFilter(f.id as any)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value as any)} style={{ padding: '6px 9px', fontSize: '12px' }} aria-label="Filter by priority">
                <option value="all">All Priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
              <select value={tripFilter} onChange={e => setTripFilter(e.target.value)} style={{ padding: '6px 9px', fontSize: '12px' }} aria-label="Filter by trip">
                <option value="all">All Trips</option>
                {state.trips.filter(t => !t.isArchived).map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: '9px', top: '9px', color: 'var(--ink-soft)' }} />
                <input
                  type="text"
                  placeholder="Search tasks…"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{ padding: '6px 10px 6px 28px', fontSize: '12px', width: '180px' }}
                />
              </div>
              {selectedIds.size > 0 && (
                <button type="button" className="btn-primary btn-sm" onClick={handleBulkComplete}>
                  <CheckSquare size={13} /> Complete Selected ({selectedIds.size})
                </button>
              )}
            </div>
          </div>

          {filteredTasks.length === 0 ? (
            <div className="empty-state" style={{ padding: '32px' }}>
              No travel tasks match this filter. Create a task or add one from the Travel Assistant or Calendar.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {filteredTasks.map(task => {
                const timing = classifyTaskTiming(task, todayKey);
                const isSelected = selectedIds.has(task.id);
                return (
                  <div
                    key={task.id}
                    style={{
                      background: 'var(--paper-raised)',
                      border: timing === 'overdue' ? '1px solid var(--red)' : '1px solid var(--paper-edge)',
                      borderRadius: '8px',
                      padding: '13px 16px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: '1 1 300px' }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={e => {
                          setSelectedIds(prev => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(task.id);
                            else next.delete(task.id);
                            return next;
                          });
                        }}
                        aria-label={`Select task ${task.title} for bulk action`}
                        style={{ marginTop: '4px', width: 'auto' }}
                      />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '14px', textDecoration: task.completed ? 'line-through' : 'none', color: task.completed ? 'var(--ink-soft)' : 'var(--ink)' }}>
                            {task.title}
                          </strong>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: timing === 'overdue' ? 'var(--red)' : 'var(--ink-soft)' }}>
                            {task.priority} · {task.category.replace(/_/g, ' ')}
                            {task.dueDate
                              ? ` · Due ${formatUserDate(task.dueDate, state.settings)}${task.dueTime ? ` ${formatUserTime(task.dueTime, state.settings)}` : ''}`
                              : ' · Unscheduled'}
                            {timing === 'overdue' ? ' · OVERDUE' : ''}
                          </span>
                        </div>
                        {task.description && (
                          <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)', marginTop: '3px' }}>{task.description}</div>
                        )}
                        <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)', marginTop: '4px' }}>
                          {[
                            task.tripId ? tripNameById.get(task.tripId) : 'General',
                            task.stage ? `Stage: ${task.stage.replace(/_/g, ' ')}` : ''
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => handleToggleComplete(task.id)}
                      >
                        <CheckCircle2 size={13} /> {task.completed ? 'Reopen' : 'Complete'}
                      </button>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => openEditModal(task)} aria-label="Edit task">
                        <Edit3 size={13} />
                      </button>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => handleDeleteTask(task)} aria-label="Delete task">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {sectionTab === 'reminders' && (
        <div>
          <div style={{ padding: '12px 14px', borderRadius: '8px', background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12.5px', color: 'var(--ink-soft)', flex: '1 1 320px' }}>
              <Info size={16} style={{ color: 'var(--brass-dark)', flexShrink: 0 }} />
              <span>{NOTIFICATION_CAPABILITIES.summary}</span>
            </div>
            {(state.dismissedReminderIds?.length || 0) > 0 && (
              <button type="button" className="btn-ghost btn-sm" onClick={onResetDismissedReminders}>
                Restore Dismissed ({state.dismissedReminderIds?.length})
              </button>
            )}
          </div>

          {!remindersEnabled ? (
            <div className="empty-state" style={{ padding: '28px' }}>
              <Bell size={22} style={{ opacity: 0.4, marginBottom: '6px' }} />
              <div style={{ marginBottom: '10px' }}>In-app reminders are currently paused in Personalisation & Control Settings.</div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => onSelectDashTab('settings')}>
                Configure Notifications in Settings
              </button>
            </div>
          ) : activeReminders.length === 0 ? (
            <div className="empty-state" style={{ padding: '32px' }}>
              <Bell size={22} style={{ opacity: 0.4, marginBottom: '6px' }} />
              <div>No active in-app reminders within the current 14-day horizon.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px' }}>
              {activeReminders.map(rem => (
                <div
                  key={rem.id}
                  style={{
                    background: 'var(--paper-raised)',
                    border: '1px solid var(--paper-edge)',
                    borderRadius: '8px',
                    padding: '13px 16px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    flexWrap: 'wrap'
                  }}
                >
                  <div style={{ flex: '1 1 300px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '3px' }}>
                      <AlertTriangle
                        size={14}
                        style={{ color: rem.severity === 'critical' ? 'var(--red)' : 'var(--brass-dark)' }}
                      />
                      <strong style={{ fontSize: '14px' }}>{rem.title}</strong>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-soft)' }}>
                        in-app · {rem.anchor.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>{rem.detail}</div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => handleConvertReminderToTask(rem)}
                      title={`Create travel task (${state.settings.reminderDefaultPriority || 'high'} priority)`}
                    >
                      <Plus size={12} /> Task
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => {
                        if (rem.sourceType === 'wallet_doc') onSelectDashTab('wallet');
                        else if (rem.sourceType === 'flight' || rem.sourceType === 'transport') onSelectDashTab('flights_transport');
                        else if (rem.sourceType === 'reservation') onSelectDashTab('reservations');
                        else onSelectDashTab('calendar');
                      }}
                    >
                      Inspect <ArrowRight size={12} />
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => onDismissReminder(rem.id)}>
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {sectionTab === 'rules' && (
        <div style={{ display: 'grid', gap: '10px' }}>
          <div style={{ padding: '12px 14px', borderRadius: '8px', background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', fontSize: '12.5px', color: 'var(--ink-soft)' }}>
            Configure when in-app reminders surface relative to departures, arrivals, check-in, reservation times, payment deadlines, document expiry, and activities. Channel: <strong>In-app only</strong> (device push and closed-app background alerts are not active).
          </div>
          {reminderRules.map(rule => (
            <div
              key={rule.id}
              style={{
                background: 'var(--paper-raised)',
                border: '1px solid var(--paper-edge)',
                borderRadius: '8px',
                padding: '12px 16px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >
              <div>
                <strong style={{ fontSize: '13.5px' }}>{rule.label}</strong>
                <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)' }}>
                  Anchor: {rule.anchor.replace(/_/g, ' ')} · Offset: {Math.abs(rule.offsetHours)}h before · In-app notification
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span>Hours before:</span>
                  <input
                    type="number"
                    min={1}
                    max={8760}
                    value={Math.abs(rule.offsetHours)}
                    onChange={e =>
                      handleUpdateRule(rule.id, { offsetHours: -Math.max(1, Number(e.target.value) || 24) })
                    }
                    style={{ width: '76px', padding: '4px 6px', fontSize: '12px', fontFamily: 'var(--font-mono)' }}
                  />
                </label>
                <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={e => handleUpdateRule(rule.id, { enabled: e.target.checked })}
                    style={{ width: 'auto' }}
                  />
                  <span>{rule.enabled ? 'Enabled' : 'Paused'}</span>
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Task Create / Edit Modal */}
      {showModal && (
        <div className="modal-backdrop open" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '560px' }}>
            <h3 style={{ marginTop: 0, fontFamily: 'var(--font-display)' }}>
              {editingTask ? 'Edit Travel Task' : 'New Travel Task'}
            </h3>
            <form onSubmit={handleSaveTask}>
              <div className="field">
                <label>Title</label>
                <input type="text" value={title} onChange={e => setTitle(e.target.value)} required autoFocus placeholder="e.g., Check in online 24h before departure" />
              </div>
              <div className="field">
                <label>Description (optional)</label>
                <input type="text" value={description} onChange={e => setDescription(e.target.value)} placeholder="Details or checklist steps" />
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Associated Trip</label>
                  <select value={tripId} onChange={e => setTripId(e.target.value)}>
                    <option value="">General / Portfolio-wide</option>
                    {state.trips.filter(t => !t.isArchived).map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Category</label>
                  <select value={category} onChange={e => setCategory(e.target.value as TravelTaskCategory)}>
                    {TASK_CATEGORIES.map(c => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Preparation Stage</label>
                  <select value={stage} onChange={e => setStage(e.target.value as PreparationStage)}>
                    {PREPARATION_STAGES.map(s => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Due Date</label>
                  <input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
                </div>
                <div className="field">
                  <label>Due Time (optional)</label>
                  <input type="time" value={dueTime} onChange={e => setDueTime(e.target.value)} />
                </div>
                <div className="field">
                  <label>Priority</label>
                  <select value={priority} onChange={e => setPriority(e.target.value as TravelTaskPriority)}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div className="field-row">
                <div className="field">
                  <label>Related Reservation (optional)</label>
                  <select value={relatedReservationId} onChange={e => setRelatedReservationId(e.target.value)}>
                    <option value="">None</option>
                    {(state.reservations || []).map(r => (
                      <option key={r.id} value={r.id}>{r.supplier} ({r.bookingReference})</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Related Document (optional)</label>
                  <select value={relatedDocumentId} onChange={e => setRelatedDocumentId(e.target.value)}>
                    <option value="">None</option>
                    {(state.walletDocuments || []).map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Notes (optional)</label>
                <textarea rows={2} value={notes} onChange={e => setNotes(e.target.value)} />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">{editingTask ? 'Save Changes' : 'Create Task'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
