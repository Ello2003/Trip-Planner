import React, { useMemo, useState } from 'react';
import { AppState, TravelTask } from '../types';
import { buildTravelDayView, selectDefaultTravelDayTrip } from '../utils/travelDay';
import { formatReadableDate } from '../utils/dateSafety';
import { maskDocumentReference } from '../utils/travelWallet';
import type { DashNavTab } from '../utils/uiPrefs';
import {
  ArrowRight,
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Hotel,
  MapPin,
  Phone,
  Plane,
  Sparkles,
  TicketCheck,
  Train,
  WalletCards
} from 'lucide-react';

interface TravelDayTabProps {
  state: AppState;
  onUpdateTasks: (tasks: TravelTask[]) => void;
  onSelectDashTab: (tab: DashNavTab) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onShowToast: (msg: string) => void;
}

export const TravelDayTab: React.FC<TravelDayTabProps> = ({
  state,
  onUpdateTasks,
  onSelectDashTab,
  onOpenTrip,
  onShowToast
}) => {
  const defaultTrip = useMemo(() => selectDefaultTravelDayTrip(state.trips || []), [state.trips]);
  const [selectedTripId, setSelectedTripId] = useState<string>(defaultTrip?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>('');

  const model = useMemo(
    () => buildTravelDayView(state, selectedTripId || defaultTrip?.id || null, selectedDate || null),
    [state, selectedTripId, defaultTrip, selectedDate]
  );

  const localNowClock = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const localTzName = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Device local time';

  const handleToggleTask = (taskId: string) => {
    const now = Date.now();
    onUpdateTasks(
      (state.travelTasks || []).map(t =>
        t.id === taskId ? { ...t, completed: !t.completed, completedAt: !t.completed ? now : null, updatedAt: now } : t
      )
    );
    onShowToast('Travel day task updated');
  };

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="workspace-kicker">
              Travel Day Command Centre · Device Clock {localNowClock} ({localTzName})
            </div>
            <h1 className="detail-title">
              {model.trip ? model.trip.name : 'Travel Day Operations'}
            </h1>
            <p className="detail-sub">
              {model.trip
                ? `${model.tripPhaseLabel} · Viewing ${formatReadableDate(model.activeDate)} (event times shown in local destination/departure time)`
                : 'Select or create a trip to display its chronological Travel Day brief.'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {state.trips.length > 0 && (
              <select
                aria-label="Select trip for Travel Day"
                value={model.trip?.id || ''}
                onChange={e => {
                  setSelectedTripId(e.target.value);
                  setSelectedDate('');
                }}
                style={{ padding: '8px 12px', fontSize: '12px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.28)', background: 'rgba(255,255,255,0.12)', color: '#fff' }}
              >
                {state.trips.filter(t => !t.isArchived).map(t => (
                  <option key={t.id} value={t.id} style={{ color: '#111' }}>{t.name}</option>
                ))}
              </select>
            )}
            {model.availableDates.length > 0 && (
              <select
                aria-label="Select travel date"
                value={model.activeDate}
                onChange={e => setSelectedDate(e.target.value)}
                style={{ padding: '8px 12px', fontSize: '12px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.28)', background: 'rgba(255,255,255,0.12)', color: '#fff' }}
              >
                {model.availableDates.map(d => (
                  <option key={d} value={d} style={{ color: '#111' }}>{formatReadableDate(d)}</option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>

      {!model.trip ? (
        <div className="empty-state" style={{ padding: '36px' }}>
          No active trip available. Create a trip with flights, transport, or reservations to activate Travel Day mode.
        </div>
      ) : (
        <>
          {/* Mobile-First Quick Action Bar (>=44px tap targets) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '8px', marginBottom: '18px' }}>
            {[
              { label: 'Flights & Tickets', icon: <Plane size={15} />, action: () => onSelectDashTab('flights_transport') },
              { label: 'Bookings & Hotel', icon: <TicketCheck size={15} />, action: () => onSelectDashTab('reservations') },
              { label: 'Document Wallet', icon: <WalletCards size={15} />, action: () => onSelectDashTab('wallet') },
              { label: 'Full Itinerary', icon: <Calendar size={15} />, action: () => onOpenTrip(model.trip!.id, 'plan') },
              { label: 'Travel Assistant', icon: <Sparkles size={15} />, action: () => onSelectDashTab('assistant') }
            ].map(btn => (
              <button
                key={btn.label}
                type="button"
                className="btn-ghost"
                onClick={btn.action}
                style={{ minHeight: '44px', justifyContent: 'center', fontSize: '12.5px', fontWeight: 600 }}
              >
                {btn.icon} <span>{btn.label}</span>
              </button>
            ))}
          </div>

          {/* Next Event Spotlight */}
          <section
            style={{
              background: 'var(--navy)',
              color: '#f8f5ef',
              borderRadius: '10px',
              padding: '18px 20px',
              marginBottom: '18px'
            }}
          >
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--brass)', marginBottom: '6px' }}>
              Next Scheduled Event · {formatReadableDate(model.activeDate)}
            </div>
            {model.nextEvent ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: '0 0 4px', fontFamily: 'var(--font-display)', fontSize: '22px', color: '#fff' }}>
                    {model.nextEvent.title}
                  </h2>
                  <div style={{ fontSize: '13px', opacity: 0.9 }}>
                    {model.nextEvent.timeContext}
                    {model.nextEvent.location ? ` · ${model.nextEvent.location}` : ''}
                    {model.nextEvent.reference ? ` · Ref ${model.nextEvent.reference}` : ''}
                  </div>
                  <div style={{ fontSize: '12px', opacity: 0.78, marginTop: '4px' }}>{model.nextEvent.detail}</div>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }}
                  onClick={() => onSelectDashTab(model.nextEvent!.targetTab)}
                >
                  Open Details <ArrowRight size={13} />
                </button>
              </div>
            ) : (
              <div style={{ fontSize: '13.5px', opacity: 0.88 }}>
                No timed milestones recorded on {formatReadableDate(model.activeDate)}. Choose another trip date or add flights/bookings.
              </div>
            )}
          </section>

          {/* Responsive Two-Column Operational Layout */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px', alignItems: 'start' }}>
            {/* Column 1: Chronological Travel Day Journey Timeline */}
            <section style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '19px' }}>Journey Sequence</h2>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                  {model.milestones.length} milestone{model.milestones.length === 1 ? '' : 's'}
                </span>
              </div>

              {model.milestones.length === 0 ? (
                <div style={{ fontSize: '13px', color: 'var(--ink-soft)', padding: '16px 0' }}>
                  No recorded flights, transfers, hotel check-ins, or tasks for {model.activeDate}.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '10px' }}>
                  {model.milestones.map(ms => (
                    <div
                      key={ms.id}
                      style={{
                        padding: '12px 14px',
                        background: 'var(--paper)',
                        border: '1px solid var(--paper-edge)',
                        borderRadius: '8px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--navy)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <Clock size={12} /> {ms.timeContext}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', textTransform: 'uppercase', color: ms.basis === 'estimated' ? 'var(--brass-dark)' : 'var(--green)' }}>
                          {ms.basis === 'estimated' ? 'Estimated Advisory' : 'Recorded Booking'}
                        </span>
                      </div>
                      <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--ink)' }}>{ms.title}</div>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)', marginTop: '3px', lineHeight: 1.45 }}>
                        {ms.detail}
                      </div>
                      {ms.basisExplanation && (
                        <div style={{ fontSize: '11px', color: 'var(--brass-dark)', marginTop: '4px' }}>
                          Note: {ms.basisExplanation}
                        </div>
                      )}
                      {(ms.reference || ms.location) && (
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)', marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                          {ms.reference && <span>Ref: {ms.reference}</span>}
                          {ms.location && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <MapPin size={11} /> {ms.location}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Column 2: References, Accommodation, Documents, Contacts & Tasks */}
            <div style={{ display: 'grid', gap: '14px' }}>
              {/* Accommodation & Transport References */}
              <section style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)', marginBottom: '10px' }}>
                  <Hotel size={14} /> Accommodation & Booking References
                </div>
                {model.accommodationsRelevant.length === 0 ? (
                  <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>No accommodation reservation recorded for this trip.</div>
                ) : (
                  <div style={{ display: 'grid', gap: '8px' }}>
                    {model.accommodationsRelevant.map(acc => (
                      <div key={acc.id} style={{ padding: '10px 12px', background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '6px', fontSize: '12.5px' }}>
                        <strong>{acc.supplier}</strong> · <span style={{ fontFamily: 'var(--font-mono)' }}>Ref {acc.bookingReference}</span>
                        <div style={{ color: 'var(--ink-soft)', marginTop: '2px' }}>
                          {acc.startDate || 'TBD'} → {acc.endDate || 'TBD'}
                          {acc.address || acc.location ? ` · ${acc.address || acc.location}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {model.transportsOnDay.length > 0 && (
                  <div style={{ marginTop: '10px', display: 'grid', gap: '6px' }}>
                    {model.transportsOnDay.map(tr => (
                      <div key={tr.id} style={{ fontSize: '12px', color: 'var(--ink-soft)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Train size={12} /> {tr.operator}: {tr.departurePoint} → {tr.arrivalPoint} ({tr.ticketReference || 'No ref'})
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Travel Wallet Documents */}
              <section style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)' }}>
                    <FileText size={14} /> Linked Documents ({model.relevantDocuments.length})
                  </span>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => onSelectDashTab('wallet')}>
                    Open Wallet
                  </button>
                </div>
                {model.relevantDocuments.length === 0 ? (
                  <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>No passport, insurance, or ticket files linked in Document Wallet.</div>
                ) : (
                  <div style={{ display: 'grid', gap: '6px' }}>
                    {model.relevantDocuments.map(doc => (
                      <div key={doc.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12.5px', padding: '7px 10px', background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '6px' }}>
                        <div>
                          <strong>{doc.name}</strong>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                            Ref {maskDocumentReference(doc.referenceNumber)}{doc.expiryDate ? ` · Exp ${doc.expiryDate}` : ''}
                          </div>
                        </div>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-soft)' }}>{doc.category.replace(/_/g, ' ')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Emergency & Important Contacts */}
              <section style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)', marginBottom: '10px' }}>
                  <Phone size={14} /> Important & Emergency Contacts
                </div>
                {model.emergencyContacts.length === 0 ? (
                  <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>No emergency contacts recorded in Traveller Profiles or Travel Requirements.</div>
                ) : (
                  <div style={{ display: 'grid', gap: '8px' }}>
                    {model.emergencyContacts.map((c, idx) => (
                      <div key={idx} style={{ padding: '8px 10px', background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '6px', fontSize: '12.5px' }}>
                        <strong>{c.label}</strong>
                        <div style={{ color: 'var(--ink-soft)' }}>{c.detail} · <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink)' }}>{c.phone}</span></div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Outstanding Actions & In-App Reminders */}
              <section style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)' }}>
                    <Bell size={14} /> Actions & In-App Reminders
                  </span>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => onSelectDashTab('tasks')}>
                    All Tasks
                  </button>
                </div>
                {model.outstandingTasks.length === 0 && model.activeReminders.length === 0 ? (
                  <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>No open tasks or active reminders for this trip.</div>
                ) : (
                  <div style={{ display: 'grid', gap: '8px' }}>
                    {model.outstandingTasks.slice(0, 5).map(t => (
                      <div key={t.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', padding: '8px 10px', background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '6px', fontSize: '12.5px' }}>
                        <div>
                          <strong>{t.title}</strong>
                          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                            {t.dueDate ? `Due ${t.dueDate}` : 'Unscheduled'} · {t.priority}
                          </div>
                        </div>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => handleToggleTask(t.id)} style={{ minHeight: '36px' }}>
                          <CheckCircle2 size={13} /> Done
                        </button>
                      </div>
                    ))}
                    {model.activeReminders.slice(0, 3).map(rem => (
                      <div key={rem.id} style={{ padding: '8px 10px', background: 'var(--paper)', border: '1px solid var(--line)', borderRadius: '6px', fontSize: '12px', color: 'var(--ink-soft)' }}>
                        <strong style={{ color: 'var(--ink)', display: 'block' }}>{rem.title}</strong>
                        <span>{rem.detail}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
