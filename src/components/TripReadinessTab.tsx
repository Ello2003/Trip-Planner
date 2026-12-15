import React, { useMemo, useState } from 'react';
import { AppState, TravelTask } from '../types';
import {
  evaluateTripReadiness,
  READINESS_LEGAL_DISCLAIMER,
  READINESS_SCORING_METHODOLOGY,
  ReadinessState,
  ReadinessWarning
} from '../utils/tripReadinessEngine';
import { uid } from '../utils/helpers';
import { formatLocalDateKey } from '../utils/dateSafety';
import type { DashNavTab } from '../utils/uiPrefs';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Info,
  Plus,
  ShieldCheck
} from 'lucide-react';

interface TripReadinessTabProps {
  state: AppState;
  onSelectDashTab: (tab: DashNavTab) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onCreateTask: (task: TravelTask) => void;
  onShowToast: (msg: string) => void;
}

const STATE_LABEL: Record<ReadinessState, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  attention_required: 'Attention Required',
  ready: 'Ready',
  completed: 'Completed'
};

export const TripReadinessTab: React.FC<TripReadinessTabProps> = ({
  state,
  onSelectDashTab,
  onOpenTrip,
  onCreateTask,
  onShowToast
}) => {
  const activeTrips = useMemo(
    () =>
      (state.trips || [])
        .filter(t => t.status !== 'cancelled' && !t.isArchived)
        .sort((a, b) => {
          if (a.status === 'upcoming' && b.status !== 'upcoming') return -1;
          if (b.status === 'upcoming' && a.status !== 'upcoming') return 1;
          return (a.startDate || '9999').localeCompare(b.startDate || '9999');
        }),
    [state.trips]
  );

  const [selectedTripId, setSelectedTripId] = useState<string>(() => activeTrips[0]?.id || '');
  const [showOptional, setShowOptional] = useState<boolean>(
    state.settings.readinessShowOptionalDimensions !== false
  );

  const selectedTrip = activeTrips.find(t => t.id === selectedTripId) || activeTrips[0] || null;

  const portfolioAssessments = useMemo(
    () => activeTrips.map(t => evaluateTripReadiness(t, state)),
    [activeTrips, state]
  );

  const assessment = useMemo(
    () => (selectedTrip ? evaluateTripReadiness(selectedTrip, state) : null),
    [selectedTrip, state]
  );

  const handleActionWarning = (w: ReadinessWarning) => {
    if (!selectedTrip) return;
    if (w.targetTripTab) {
      onOpenTrip(selectedTrip.id, w.targetTripTab);
    } else {
      onSelectDashTab(w.targetTab);
    }
  };

  const handleTurnWarningIntoTask = (w: ReadinessWarning) => {
    if (!selectedTrip) return;
    const now = Date.now();
    onCreateTask({
      id: uid('task'),
      title: `${w.actionLabel} — ${selectedTrip.name}`,
      description: `${w.whatIsMissing} ${w.whyItMatters}`,
      tripId: selectedTrip.id,
      category: 'trip_prep',
      stage: 'before_departure',
      dueDate: selectedTrip.startDate || formatLocalDateKey(new Date()),
      priority: w.severity === 'critical' ? 'urgent' : 'high',
      completed: false,
      createdAt: now,
      updatedAt: now
    });
    onShowToast('Added preparation task from readiness warning');
  };

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="workspace-kicker">12-Dimension Dynamic Assessment · Mandatory vs Optional</div>
            <h1 className="detail-title">Trip Readiness Centre</h1>
            <p className="detail-sub">
              Live operational assessment computed directly from your saved travellers, documents, requirements, bookings, payments, packing, and deadlines.
            </p>
          </div>
          {activeTrips.length > 0 && (
            <select
              aria-label="Select trip to assess"
              value={selectedTrip?.id || ''}
              onChange={e => setSelectedTripId(e.target.value)}
              style={{ padding: '8px 12px', fontSize: '12.5px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.28)', background: 'rgba(255,255,255,0.12)', color: '#fff' }}
            >
              {activeTrips.map(t => (
                <option key={t.id} value={t.id} style={{ color: '#111' }}>
                  {t.name} ({t.startDate || t.year})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {!assessment || !selectedTrip ? (
        <div className="empty-state" style={{ padding: '36px' }}>
          Create an upcoming trip to activate the 12-dimension Trip Readiness Centre.
        </div>
      ) : (
        <>
          {/* Multi-trip comparison strip */}
          {portfolioAssessments.length > 1 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px', marginBottom: '18px' }}>
              {portfolioAssessments.slice(0, 6).map(a => (
                <button
                  key={a.tripId}
                  type="button"
                  onClick={() => setSelectedTripId(a.tripId)}
                  style={{
                    textAlign: 'left',
                    background: a.tripId === selectedTrip.id ? 'var(--navy)' : 'var(--paper-raised)',
                    color: a.tripId === selectedTrip.id ? '#fff' : 'var(--ink)',
                    border: '1px solid var(--paper-edge)',
                    borderRadius: '8px',
                    padding: '12px 14px',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '6px' }}>
                    <strong style={{ fontSize: '13.5px' }}>{a.tripName}</strong>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 700 }}>{a.score}%</span>
                  </div>
                  <div style={{ fontSize: '11px', opacity: 0.8, marginTop: '3px', fontFamily: 'var(--font-mono)' }}>
                    {STATE_LABEL[a.overallState]} · {a.mandatoryReadyCount}/{a.mandatoryTotalCount} mandatory
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Selected Trip Summary Panel */}
          <section style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '18px 20px', marginBottom: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', marginBottom: '12px' }}>
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--ink-soft)' }}>
                  {STATE_LABEL[assessment.overallState]} · Last assessed {new Date(assessment.assessedAtIso).toLocaleString()}
                </div>
                <h2 style={{ margin: '4px 0 4px', fontFamily: 'var(--font-display)', fontSize: '24px' }}>
                  {selectedTrip.name} — {assessment.score}% Readiness
                </h2>
                <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                  Mandatory ready: {assessment.mandatoryReadyCount}/{assessment.mandatoryTotalCount} · Optional ready: {assessment.optionalReadyCount}/{assessment.optionalTotalCount} · Tasks completed: {assessment.completedTaskCount}/{assessment.completedTaskCount + assessment.openTaskCount}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" className="btn-ghost btn-sm" onClick={() => setShowOptional(v => !v)}>
                  {showOptional ? 'Hide Optional Checks' : 'Show Optional Checks'}
                </button>
                <button type="button" className="btn-primary btn-sm" onClick={() => onOpenTrip(selectedTrip.id, 'plan')}>
                  Open Trip <ArrowRight size={13} />
                </button>
              </div>
            </div>

            <div className="readiness-track" style={{ marginBottom: '12px' }}>
              <span style={{ width: `${assessment.score}%`, display: 'block', height: '100%' }} />
            </div>

            <div style={{ fontSize: '12px', color: 'var(--ink-soft)', lineHeight: 1.5, display: 'grid', gap: '6px' }}>
              <div><Info size={12} style={{ display: 'inline', marginRight: '5px' }} /><strong>Scoring Methodology:</strong> {READINESS_SCORING_METHODOLOGY}</div>
              <div><ShieldCheck size={12} style={{ display: 'inline', marginRight: '5px' }} /><strong>Verification Notice:</strong> {READINESS_LEGAL_DISCLAIMER}</div>
            </div>
          </section>

          {/* 12 Readiness Dimensions Grid */}
          <section style={{ marginBottom: '20px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: '10px' }}>
              Readiness Dimensions ({assessment.dimensions.filter(d => showOptional || d.mandatory).length})
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '12px' }}>
              {assessment.dimensions
                .filter(d => showOptional || d.mandatory)
                .map(dim => (
                  <div
                    key={dim.id}
                    style={{
                      background: 'var(--paper-raised)',
                      border: dim.state === 'attention_required' ? '1px solid var(--red)' : '1px solid var(--paper-edge)',
                      borderRadius: '8px',
                      padding: '14px 16px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '10px'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <strong style={{ fontSize: '14px' }}>{dim.label}</strong>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '11px',
                            color:
                              dim.state === 'ready' || dim.state === 'completed'
                                ? 'var(--green)'
                                : dim.state === 'attention_required'
                                ? 'var(--red)'
                                : 'var(--brass-dark)'
                          }}
                        >
                          {STATE_LABEL[dim.state]}
                        </span>
                      </div>
                      <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-soft)', marginBottom: '6px' }}>
                        {dim.mandatory ? 'Mandatory' : 'Optional'} · {dim.earnedWeight}/{dim.weight} pts
                      </div>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink)' }}>{dim.summary}</div>
                      {dim.evidence.length > 0 && (
                        <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)', marginTop: '4px' }}>
                          {dim.evidence.join(' · ')}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() =>
                        dim.targetTripTab ? onOpenTrip(selectedTrip.id, dim.targetTripTab) : onSelectDashTab(dim.targetTab)
                      }
                    >
                      Review {dim.label} <ArrowRight size={12} />
                    </button>
                  </div>
                ))}
            </div>
          </section>

          {/* Actionable Warnings & Missing Information */}
          <section style={{ marginBottom: '20px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--brass-dark)', marginBottom: '10px' }}>
              Outstanding Actions & Critical Warnings ({assessment.warnings.length})
            </div>
            {assessment.warnings.length === 0 ? (
              <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '20px', display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--green)' }}>
                <CheckCircle2 size={18} />
                <span>No outstanding readiness warnings for {selectedTrip.name}.</span>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '10px' }}>
                {assessment.warnings.map(w => (
                  <div
                    key={w.id}
                    style={{
                      background: 'var(--paper-raised)',
                      border: '1px solid var(--paper-edge)',
                      borderRadius: '8px',
                      padding: '14px 16px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '12px',
                      flexWrap: 'wrap'
                    }}
                  >
                    <div style={{ flex: '1 1 320px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <AlertTriangle size={14} style={{ color: w.severity === 'critical' ? 'var(--red)' : 'var(--brass-dark)' }} />
                        <strong style={{ fontSize: '13.5px' }}>{w.whatIsMissing}</strong>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-soft)' }}>
                          {w.mandatory ? 'Mandatory' : 'Optional'} · {w.relatedRecordLabel}
                        </span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)', lineHeight: 1.45 }}>
                        Why it matters: {w.whyItMatters}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => handleTurnWarningIntoTask(w)}>
                        <Plus size={12} /> Add Task
                      </button>
                      <button type="button" className="btn-primary btn-sm" onClick={() => handleActionWarning(w)}>
                        {w.actionLabel} <ArrowRight size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Upcoming Deadlines */}
          {assessment.upcomingDeadlines.length > 0 && (
            <section>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--ink-soft)', marginBottom: '10px' }}>
                Upcoming Deadlines for {selectedTrip.name} ({assessment.upcomingDeadlines.length})
              </div>
              <div style={{ display: 'grid', gap: '8px' }}>
                {assessment.upcomingDeadlines.map((dl, idx) => (
                  <div
                    key={`${dl.label}-${idx}`}
                    style={{
                      background: 'var(--paper-raised)',
                      border: '1px solid var(--paper-edge)',
                      borderRadius: '8px',
                      padding: '10px 14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}>
                      <Clock size={13} style={{ color: 'var(--brass-dark)' }} />
                      <strong>{dl.label}</strong>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                        {dl.date} · {dl.source}
                      </span>
                    </div>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => onSelectDashTab(dl.targetTab)}>
                      Inspect <ArrowRight size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
