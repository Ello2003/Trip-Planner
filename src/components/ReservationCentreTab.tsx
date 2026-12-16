import React, { useState } from 'react';
import {
  Expense,
  PaymentStatus,
  ReservationCategory,
  ReservationItem,
  ReservationStatus,
  Settings,
  TravellerProfile,
  Trip
} from '../types';
import { uid, formatUserDate, formatUserTime } from '../utils/helpers';
import { formatCurrencyAmount } from '../utils/currency';
import { resolveTripSettings } from '../utils/settingsRegistry';
import {
  Plane,
  Hotel,
  Train,
  Ticket,
  Plus,
  Search,
  Calendar,
  FileText,
  ChevronRight,
  Link2,
  Edit3,
  Trash2,
  CheckCircle2
} from 'lucide-react';

interface ReservationCentreTabProps {
  reservations: ReservationItem[];
  trips: Trip[];
  travellers: TravellerProfile[];
  settings?: Settings;
  onUpdateReservations: (res: ReservationItem[]) => void;
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onShowToast: (msg: string) => void;
}

const RES_STATUSES: ReservationStatus[] = [
  'confirmed',
  'pending',
  'awaiting_payment',
  'paid',
  'changed',
  'needs_attention',
  'refund_pending',
  'refund_received',
  'cancelled'
];

export const ReservationCentreTab: React.FC<ReservationCentreTabProps> = ({
  reservations,
  trips,
  travellers,
  settings,
  onUpdateReservations,
  onUpdateTrip,
  onShowToast
}) => {
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTripFilter, setSelectedTripFilter] = useState<string>('all');
  const [activeReservation, setActiveReservation] = useState<ReservationItem | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingRes, setEditingRes] = useState<ReservationItem | null>(null);

  // Reservation form state
  const [fTripId, setFTripId] = useState(trips[0]?.id || '');
  const [fCategory, setFCategory] = useState<ReservationCategory>(settings?.defaultReservationCategory || 'air');
  const [fCustomCat, setFCustomCat] = useState('');
  const [fSupplier, setFSupplier] = useState('');
  const [fRef, setFRef] = useState('');
  const [fStatus, setFStatus] = useState<ReservationStatus>(settings?.defaultReservationStatus || 'confirmed');
  const [fPaymentStatus, setFPaymentStatus] = useState<PaymentStatus>('paid');
  const [fStartDate, setFStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [fStartTime, setFStartTime] = useState('09:00');
  const [fEndDate, setFEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [fEndTime, setFEndTime] = useState('12:00');
  const [fLocation, setFLocation] = useState('');
  const [fCost, setFCost] = useState<string>('0');
  const [fCurrency, setFCurrency] = useState(settings?.homeCurrency || 'GBP');
  const [fAmountPaid, setFAmountPaid] = useState<string>('');
  const [fRefundAmount, setFRefundAmount] = useState<string>('');
  const [fCancelCharge, setFCancelCharge] = useState<string>('');
  const [fCancelDeadline, setFCancelDeadline] = useState('');
  const [fTravellerIds, setFTravellerIds] = useState<string[]>([]);
  const [fNotes, setFNotes] = useState('');

  const openNewModal = () => {
    setEditingRes(null);
    setFTripId(trips[0]?.id || '');
    setFCategory(settings?.defaultReservationCategory || 'accommodation');
    setFCustomCat('');
    setFSupplier('');
    setFRef('');
    setFStatus(settings?.defaultReservationStatus || 'confirmed');
    setFPaymentStatus('paid');
    setFStartDate(trips[0]?.startDate || new Date().toISOString().slice(0, 10));
    setFStartTime('09:00');
    setFEndDate(trips[0]?.startDate || new Date().toISOString().slice(0, 10));
    setFEndTime('12:00');
    setFLocation('');
    setFCost('0');
    setFCurrency(settings?.homeCurrency || 'GBP');
    setFAmountPaid('');
    setFRefundAmount('');
    setFCancelCharge('');
    setFCancelDeadline('');
    setFTravellerIds(travellers[0] ? [travellers[0].id] : []);
    setFNotes('');
    setShowFormModal(true);
  };

  const openEditModal = (r: ReservationItem) => {
    setEditingRes(r);
    setFTripId(r.tripId);
    setFCategory(r.category);
    setFCustomCat(r.customCategoryLabel || '');
    setFSupplier(r.supplier);
    setFRef(r.bookingReference);
    setFStatus(r.status);
    setFPaymentStatus(r.paymentStatus);
    setFStartDate(r.startDate || '');
    setFStartTime(r.startTime || '');
    setFEndDate(r.endDate || '');
    setFEndTime(r.endTime || '');
    setFLocation(r.location || '');
    setFCost(r.cost != null ? String(r.cost) : '');
    setFCurrency(r.currency || 'GBP');
    setFAmountPaid(r.amountPaid != null ? String(r.amountPaid) : '');
    setFRefundAmount(r.refundAmount != null ? String(r.refundAmount) : '');
    setFCancelCharge(r.cancellationCharge != null ? String(r.cancellationCharge) : '');
    setFCancelDeadline(r.cancellationDeadline || '');
    setFTravellerIds(r.travellerIds || []);
    setFNotes(r.notes || '');
    setShowFormModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fSupplier.trim()) {
      onShowToast('Please provide a supplier name');
      return;
    }
    const now = Date.now();
    const numOrNull = (val: string) => {
      if (val.trim() === '') return null;
      const n = Number(val);
      return Number.isFinite(n) ? n : null;
    };

    if (editingRes) {
      const updated: ReservationItem = {
        ...editingRes,
        tripId: fTripId || editingRes.tripId,
        category: fCategory,
        customCategoryLabel: fCategory === 'other' && fCustomCat.trim() ? fCustomCat.trim() : undefined,
        supplier: fSupplier.trim(),
        bookingReference: fRef.trim() || editingRes.bookingReference,
        status: fStatus,
        paymentStatus: fPaymentStatus,
        startDate: fStartDate || null,
        startTime: fStartTime || null,
        endDate: fEndDate || null,
        endTime: fEndTime || null,
        location: fLocation.trim() || undefined,
        cost: numOrNull(fCost),
        currency: fCurrency.trim().toUpperCase() || 'GBP',
        amountPaid: numOrNull(fAmountPaid),
        refundAmount: numOrNull(fRefundAmount),
        cancellationCharge: numOrNull(fCancelCharge),
        cancellationDeadline: fCancelDeadline || null,
        travellerIds: fTravellerIds,
        notes: fNotes.trim() || undefined,
        updatedAt: now,
        changeHistory: [
          { id: uid('ch'), ts: now, action: 'edited', details: `Updated (${fStatus}, ${fPaymentStatus})` },
          ...(editingRes.changeHistory || [])
        ]
      };
      onUpdateReservations(reservations.map(r => (r.id === editingRes.id ? updated : r)));
      if (activeReservation?.id === editingRes.id) setActiveReservation(updated);
      onShowToast('Reservation updated');
    } else {
      const res: ReservationItem = {
        id: uid('res'),
        tripId: fTripId || trips[0]?.id || 'default',
        category: fCategory,
        customCategoryLabel: fCategory === 'other' && fCustomCat.trim() ? fCustomCat.trim() : undefined,
        supplier: fSupplier.trim(),
        bookingReference: fRef.trim() || 'BK-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
        status: fStatus,
        paymentStatus: fPaymentStatus,
        startDate: fStartDate || null,
        startTime: fStartTime || null,
        endDate: fEndDate || null,
        endTime: fEndTime || null,
        location: fLocation.trim() || undefined,
        cost: numOrNull(fCost),
        currency: fCurrency.trim().toUpperCase() || 'GBP',
        amountPaid: numOrNull(fAmountPaid),
        refundAmount: numOrNull(fRefundAmount),
        cancellationCharge: numOrNull(fCancelCharge),
        cancellationDeadline: fCancelDeadline || null,
        travellerIds: fTravellerIds,
        notes: fNotes.trim() || undefined,
        createdAt: now,
        updatedAt: now,
        changeHistory: [{ id: uid('ch'), ts: now, action: 'created', details: 'Reservation created' }]
      };
      onUpdateReservations([res, ...reservations]);
      onShowToast('Reservation created');
    }
    setShowFormModal(false);
  };

  /**
   * Non-duplicating expense link: creates a single linked Expense row on the trip's ledger
   * if one is not already linked (never double-counts).
   */
  const handleSyncToTripBudget = (res: ReservationItem) => {
    const trip = trips.find(t => t.id === res.tripId);
    if (!trip) {
      onShowToast('Reservation is not linked to an active trip');
      return;
    }
    if (res.linkedExpenseId && trip.expenses.some(e => e.id === res.linkedExpenseId)) {
      onShowToast('Already linked to an expense row in this trip’s Budget');
      return;
    }

    const catMap: Record<ReservationCategory, string> = {
      air: 'Flights',
      accommodation: 'Hotels',
      transport: 'Transportation',
      activity: 'Excursions',
      other: 'Misc'
    };
    const expense: Expense = {
      id: uid('exp'),
      description: `${res.supplier} (${res.bookingReference})`,
      category: catMap[res.category] || 'Misc',
      quantity: 1,
      unitCost: Math.max(0, Number(res.cost) || 0),
      currency: res.currency || 'GBP',
      mirror: false,
      notes: `Linked from Reservation ${res.id}`
    };
    onUpdateTrip(
      { ...trip, expenses: [...trip.expenses, expense], updatedAt: Date.now() },
      { action: 'reservation-linked-expense', detail: `Linked "${res.supplier}" to ${trip.name} budget` }
    );
    const updatedRes: ReservationItem = {
      ...res,
      linkedExpenseId: expense.id,
      updatedAt: Date.now(),
      changeHistory: [
        { id: uid('ch'), ts: Date.now(), action: 'budget_linked', details: `Linked to Trip Expense ${expense.id}` },
        ...(res.changeHistory || [])
      ]
    };
    onUpdateReservations(reservations.map(r => (r.id === res.id ? updatedRes : r)));
    setActiveReservation(updatedRes);
    onShowToast(`Linked "${res.supplier}" to ${trip.name} Budget (no duplicates)`);
  };

  const sortMode = settings?.reservationsDefaultSort || 'date';
  const filtered = reservations
    .filter(r => {
      if (activeCategory !== 'all' && r.category !== activeCategory) return false;
      if (selectedTripFilter !== 'all' && r.tripId !== selectedTripFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          r.supplier.toLowerCase().includes(q) ||
          r.bookingReference.toLowerCase().includes(q) ||
          (r.location && r.location.toLowerCase().includes(q)) ||
          (r.customCategoryLabel && r.customCategoryLabel.toLowerCase().includes(q))
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortMode === 'supplier') return (a.supplier || '').localeCompare(b.supplier || '');
      if (sortMode === 'category') return (a.category || '').localeCompare(b.category || '');
      return `${a.startDate || '9999-12-31'} ${a.startTime || ''}`.localeCompare(`${b.startDate || '9999-12-31'} ${b.startTime || ''}`);
    });

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'air': return <Plane size={16} />;
      case 'accommodation': return <Hotel size={16} />;
      case 'transport': return <Train size={16} />;
      case 'activity': return <Ticket size={16} />;
      default: return <FileText size={16} />;
    }
  };

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="workspace-kicker">Structured Bookings & Confirmations</div>
            <h1 className="detail-title">Reservation Centre</h1>
            <p className="detail-sub">
              The structured source of truth for flights, accommodation, transport, excursions, custom bookings, payment status, and cancellation deadlines.
            </p>
          </div>
          <button type="button" className="btn primary" onClick={openNewModal} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Plus size={14} /> Add Reservation
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="tab-bar" style={{ margin: 0, borderBottom: 'none' }}>
          {['all', 'air', 'accommodation', 'transport', 'activity', 'other'].map(cat => (
            <button
              key={cat}
              type="button"
              className={`tab-btn ${activeCategory === cat ? 'active' : ''}`}
              onClick={() => setActiveCategory(cat)}
              style={{ textTransform: 'capitalize' }}
            >
              {cat === 'other' ? 'Other / Custom' : cat}
            </button>
          ))}
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <select
            value={selectedTripFilter}
            onChange={e => setSelectedTripFilter(e.target.value)}
            style={{ padding: '6px 10px', fontSize: '12px' }}
          >
            <option value="all">All Trips</option>
            {trips.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>

          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--ink-soft)' }} />
            <input
              type="text"
              placeholder="Search supplier, ref…"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ padding: '6px 10px 6px 30px', fontSize: '12px', width: '200px' }}
            />
          </div>
        </div>
      </div>

      {/* Reservation Table */}
      <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '12px', overflow: 'hidden' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: '50px', textAlign: 'center', color: 'var(--ink-soft)' }}>
            <Calendar size={32} style={{ opacity: 0.4, marginBottom: '12px' }} />
            <p>No reservations found. Add a reservation or ingest confirmations via Travel Inbox.</p>
          </div>
        ) : (
          <table className="exp-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>Category & Supplier</th>
                <th>Booking Ref</th>
                <th>Dates</th>
                <th>Trip</th>
                <th>Cost & Payment</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(res => {
                const trip = trips.find(t => t.id === res.tripId);
                const eff = settings ? resolveTripSettings(settings, trip) : undefined;
                const isLinkedToBudget = Boolean(res.linkedExpenseId && trip?.expenses.some(e => e.id === res.linkedExpenseId));
                return (
                  <tr key={res.id} style={{ cursor: 'pointer' }} onClick={() => setActiveReservation(res)}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 600 }}>
                        {getCategoryIcon(res.category)}
                        <div>
                          <div>{res.supplier}</div>
                          <div style={{ fontSize: '11px', color: 'var(--ink-soft)', fontWeight: 400, textTransform: 'capitalize' }}>
                            {res.customCategoryLabel || res.category}
                            {isLinkedToBudget ? ' · Linked to Budget' : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ fontFamily: 'var(--font-mono)' }}>{res.bookingReference}</td>
                    <td>{res.startDate ? formatUserDate(res.startDate, eff) : '—'}</td>
                    <td>{trip?.name || 'General'}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {res.cost != null ? formatCurrencyAmount(res.cost, res.currency || eff?.homeCurrency || 'GBP', eff) : '—'}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--ink-soft)', textTransform: 'capitalize' }}>
                        {res.paymentStatus.replace(/_/g, ' ')}
                      </div>
                    </td>
                    <td>
                      <span style={{
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 600,
                        background: res.status === 'cancelled' ? '#fdecea' : res.status === 'confirmed' || res.status === 'paid' ? '#e6f4ea' : '#fef7e0',
                        color: res.status === 'cancelled' ? '#a63a2e' : res.status === 'confirmed' || res.status === 'paid' ? '#137333' : '#9a5800',
                        textTransform: 'capitalize'
                      }}>
                        {res.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <ChevronRight size={16} style={{ color: 'var(--ink-soft)' }} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Add / Edit Reservation Modal */}
      {showFormModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={editingRes ? 'Edit Reservation' : 'Add Reservation'}>
          <div className="modal-box wide">
            <h3>{editingRes ? 'Edit Reservation' : 'Add New Reservation'}</h3>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Trip</label>
                  <select value={fTripId} onChange={e => setFTripId(e.target.value)}>
                    {trips.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Category</label>
                  <select value={fCategory} onChange={e => setFCategory(e.target.value as ReservationCategory)}>
                    <option value="air">Air Travel</option>
                    <option value="accommodation">Accommodation</option>
                    <option value="transport">Ground & Sea Transport</option>
                    <option value="activity">Activity & Dining</option>
                    <option value="other">Other / Custom</option>
                  </select>
                </div>
                {fCategory === 'other' ? (
                  <div className="field">
                    <label>Custom Category Label</label>
                    <input
                      type="text"
                      list="custom-res-cat-list"
                      placeholder="e.g. Airport Lounge / Theatre"
                      value={fCustomCat}
                      onChange={e => setFCustomCat(e.target.value)}
                    />
                    {(settings?.customReservationCategories?.length || 0) > 0 && (
                      <datalist id="custom-res-cat-list">
                        {settings!.customReservationCategories!.map(lbl => (
                          <option key={lbl} value={lbl} />
                        ))}
                      </datalist>
                    )}
                  </div>
                ) : (
                  <div className="field">
                    <label>Booking Reference / PNR</label>
                    <input type="text" placeholder="e.g. ABC1234" value={fRef} onChange={e => setFRef(e.target.value)} />
                  </div>
                )}
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Supplier / Provider *</label>
                  <input type="text" required placeholder="e.g. British Airways, Park Hyatt" value={fSupplier} onChange={e => setFSupplier(e.target.value)} />
                </div>
                <div className="field">
                  <label>Location / Property Address</label>
                  <input type="text" placeholder="City, terminal, or address" value={fLocation} onChange={e => setFLocation(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Start Date</label>
                  <input type="date" value={fStartDate} onChange={e => setFStartDate(e.target.value)} />
                </div>
                <div className="field">
                  <label>Start Time</label>
                  <input type="time" value={fStartTime} onChange={e => setFStartTime(e.target.value)} />
                </div>
                <div className="field">
                  <label>End Date</label>
                  <input type="date" value={fEndDate} onChange={e => setFEndDate(e.target.value)} />
                </div>
                <div className="field">
                  <label>Cancellation Deadline</label>
                  <input type="date" value={fCancelDeadline} onChange={e => setFCancelDeadline(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Booking Status</label>
                  <select value={fStatus} onChange={e => setFStatus(e.target.value as ReservationStatus)}>
                    {RES_STATUSES.map(st => <option key={st} value={st}>{st.replace(/_/g, ' ')}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Payment Status</label>
                  <select value={fPaymentStatus} onChange={e => setFPaymentStatus(e.target.value as PaymentStatus)}>
                    <option value="paid">Paid</option>
                    <option value="part_paid">Part Paid</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>
                <div className="field">
                  <label>Total Cost</label>
                  <input type="number" step="0.01" value={fCost} onChange={e => setFCost(e.target.value)} />
                </div>
                <div className="field">
                  <label>Currency</label>
                  <input type="text" value={fCurrency} onChange={e => setFCurrency(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Amount Paid</label>
                  <input type="number" step="0.01" placeholder="Optional" value={fAmountPaid} onChange={e => setFAmountPaid(e.target.value)} />
                </div>
                <div className="field">
                  <label>Refund Amount</label>
                  <input type="number" step="0.01" placeholder="Optional" value={fRefundAmount} onChange={e => setFRefundAmount(e.target.value)} />
                </div>
                <div className="field">
                  <label>Cancellation Charge</label>
                  <input type="number" step="0.01" placeholder="Optional" value={fCancelCharge} onChange={e => setFCancelCharge(e.target.value)} />
                </div>
              </div>

              {travellers.length > 0 && (
                <div className="field">
                  <label>Travellers</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {travellers.map(tr => {
                      const active = fTravellerIds.includes(tr.id);
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          className={active ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
                          onClick={() => setFTravellerIds(prev => active ? prev.filter(x => x !== tr.id) : [...prev, tr.id])}
                        >
                          {tr.preferredName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="field">
                <label>Notes</label>
                <input type="text" value={fNotes} onChange={e => setFNotes(e.target.value)} />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowFormModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save Reservation</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail View Modal */}
      {activeReservation && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={`Reservation details for ${activeReservation.supplier}`}>
          <div className="modal-box wide">
            <h3>{activeReservation.supplier}</h3>
            <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginBottom: '16px', textTransform: 'capitalize' }}>
              {activeReservation.customCategoryLabel || activeReservation.category} · Ref: <span style={{ fontFamily: 'var(--font-mono)' }}>{activeReservation.bookingReference}</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '16px' }}>
              <div style={{ padding: '12px', background: 'var(--paper-raised)', borderRadius: '8px' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>Status</div>
                <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{activeReservation.status.replace(/_/g, ' ')}</div>
              </div>
              <div style={{ padding: '12px', background: 'var(--paper-raised)', borderRadius: '8px' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>Cost & Payment</div>
                <div style={{ fontWeight: 600 }}>
                  {activeReservation.cost != null ? formatCurrencyAmount(activeReservation.cost, activeReservation.currency || settings?.homeCurrency || 'GBP', settings) : '—'} ({activeReservation.paymentStatus.replace(/_/g, ' ')})
                </div>
              </div>
              <div style={{ padding: '12px', background: 'var(--paper-raised)', borderRadius: '8px' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>Dates</div>
                <div style={{ fontWeight: 600 }}>
                  {activeReservation.startDate ? formatUserDate(activeReservation.startDate, settings) : '—'}{' '}
                  {activeReservation.startTime ? formatUserTime(activeReservation.startTime, settings) : ''}
                </div>
              </div>
              {activeReservation.cancellationDeadline && (
                <div style={{ padding: '12px', background: 'var(--paper-raised)', borderRadius: '8px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>Cancellation Deadline</div>
                  <div style={{ fontWeight: 600 }}>{formatUserDate(activeReservation.cancellationDeadline, settings)}</div>
                </div>
              )}
            </div>

            {activeReservation.notes && (
              <p style={{ fontSize: '13px', color: 'var(--ink-soft)', marginBottom: '14px' }}>{activeReservation.notes}</p>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', paddingTop: '12px', borderTop: '1px solid var(--paper-edge)' }}>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" className="btn-ghost btn-sm" onClick={() => openEditModal(activeReservation)}>
                  <Edit3 size={13} /> Edit Reservation
                </button>
                {activeReservation.linkedExpenseId ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--green)' }}>
                    <CheckCircle2 size={14} /> Linked to Trip Budget
                  </span>
                ) : (
                  <button type="button" className="btn-ghost btn-sm" onClick={() => handleSyncToTripBudget(activeReservation)}>
                    <Link2 size={13} /> Sync Cost to Trip Budget
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  style={{ color: 'var(--red)' }}
                  onClick={() => {
                    onUpdateReservations(reservations.filter(r => r.id !== activeReservation.id));
                    setActiveReservation(null);
                    onShowToast('Reservation deleted');
                  }}
                >
                  <Trash2 size={13} /> Delete
                </button>
                <button type="button" className="btn-primary btn-sm" onClick={() => setActiveReservation(null)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
