import React, { useState } from 'react';
import {
  LoyaltyCategory,
  LoyaltyMembership,
  ReservationItem,
  TravellerProfile
} from '../types';
import { uid } from '../utils/helpers';
import { Award, Plus, Edit3, Trash2, History, Info, TrendingUp } from 'lucide-react';

interface LoyaltyTabProps {
  memberships: LoyaltyMembership[];
  travellers: TravellerProfile[];
  reservations: ReservationItem[];
  onUpdateMemberships: (next: LoyaltyMembership[]) => void;
  onShowToast: (msg: string) => void;
}

const LOYALTY_CATEGORIES: { value: LoyaltyCategory; label: string }[] = [
  { value: 'airline', label: 'Airline Frequent Flyer' },
  { value: 'hotel', label: 'Hotel Loyalty' },
  { value: 'rail_transport', label: 'Rail & Transport' },
  { value: 'lounge_club', label: 'Lounge & Membership Club' },
  { value: 'other', label: 'Other Programme' }
];

export const LoyaltyTab: React.FC<LoyaltyTabProps> = ({
  memberships,
  travellers,
  reservations,
  onUpdateMemberships,
  onShowToast
}) => {
  const [catFilter, setCatFilter] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<LoyaltyMembership | null>(null);
  const [balanceTarget, setBalanceTarget] = useState<LoyaltyMembership | null>(null);
  const [newBalanceVal, setNewBalanceVal] = useState<string>('0');
  const [newBalanceNote, setNewBalanceNote] = useState('');

  const [category, setCategory] = useState<LoyaltyCategory>('airline');
  const [programmeName, setProgrammeName] = useState('');
  const [provider, setProvider] = useState('');
  const [membershipNumber, setMembershipNumber] = useState('');
  const [memberName, setMemberName] = useState('');
  const [travellerId, setTravellerId] = useState(travellers[0]?.id || '');
  const [tier, setTier] = useState('');
  const [pointsBalance, setPointsBalance] = useState<number>(0);
  const [expiryDate, setExpiryDate] = useState('');
  const [qualPeriod, setQualPeriod] = useState('');
  const [benefits, setBenefits] = useState('');
  const [notes, setNotes] = useState('');

  const openNew = () => {
    setEditing(null);
    setCategory('airline');
    setProgrammeName('');
    setProvider('');
    setMembershipNumber('');
    setMemberName(travellers[0]?.legalTravelName || '');
    setTravellerId(travellers[0]?.id || '');
    setTier('');
    setPointsBalance(0);
    setExpiryDate('');
    setQualPeriod('');
    setBenefits('');
    setNotes('');
    setShowModal(true);
  };

  const openEdit = (m: LoyaltyMembership) => {
    setEditing(m);
    setCategory(m.category);
    setProgrammeName(m.programmeName);
    setProvider(m.provider);
    setMembershipNumber(m.membershipNumber);
    setMemberName(m.memberName);
    setTravellerId(m.travellerId || '');
    setTier(m.tier || '');
    setPointsBalance(m.pointsBalance);
    setExpiryDate(m.expiryDate || '');
    setQualPeriod(m.qualificationPeriod || '');
    setBenefits(m.statusBenefits || '');
    setNotes(m.notes || '');
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!programmeName.trim() || !provider.trim()) {
      onShowToast('Programme name and provider are required');
      return;
    }
    const now = Date.now();
    if (editing) {
      const balanceChanged = Number(pointsBalance) !== editing.pointsBalance;
      const history = balanceChanged
        ? [
            {
              id: uid('lbh'),
              ts: now,
              previousBalance: editing.pointsBalance,
              newBalance: Number(pointsBalance) || 0,
              delta: (Number(pointsBalance) || 0) - editing.pointsBalance,
              note: 'Edited via membership details'
            },
            ...(editing.balanceHistory || [])
          ]
        : editing.balanceHistory || [];

      const updated: LoyaltyMembership = {
        ...editing,
        category,
        programmeName: programmeName.trim(),
        provider: provider.trim(),
        membershipNumber: membershipNumber.trim(),
        memberName: memberName.trim() || 'Primary Member',
        travellerId: travellerId || null,
        tier: tier.trim() || undefined,
        pointsBalance: Number(pointsBalance) || 0,
        balanceUpdatedAt: balanceChanged ? now : editing.balanceUpdatedAt,
        expiryDate: expiryDate || null,
        qualificationPeriod: qualPeriod.trim() || undefined,
        statusBenefits: benefits.trim() || undefined,
        notes: notes.trim() || undefined,
        balanceHistory: history,
        updatedAt: now
      };
      onUpdateMemberships(memberships.map(m => (m.id === editing.id ? updated : m)));
      onShowToast('Loyalty membership updated');
    } else {
      const initialPts = Number(pointsBalance) || 0;
      const created: LoyaltyMembership = {
        id: uid('loy'),
        category,
        programmeName: programmeName.trim(),
        provider: provider.trim(),
        membershipNumber: membershipNumber.trim(),
        memberName: memberName.trim() || 'Primary Member',
        travellerId: travellerId || null,
        tier: tier.trim() || undefined,
        pointsBalance: initialPts,
        balanceUpdatedAt: now,
        expiryDate: expiryDate || null,
        qualificationPeriod: qualPeriod.trim() || undefined,
        statusBenefits: benefits.trim() || undefined,
        notes: notes.trim() || undefined,
        balanceHistory: [
          {
            id: uid('lbh'),
            ts: now,
            previousBalance: 0,
            newBalance: initialPts,
            delta: initialPts,
            note: 'Initial balance logged'
          }
        ],
        createdAt: now,
        updatedAt: now
      };
      onUpdateMemberships([created, ...memberships]);
      onShowToast('Loyalty membership added');
    }
    setShowModal(false);
  };

  const handleUpdateBalance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanceTarget) return;
    const nextVal = Number(newBalanceVal);
    if (Number.isNaN(nextVal)) return;
    const now = Date.now();
    const entry = {
      id: uid('lbh'),
      ts: now,
      previousBalance: balanceTarget.pointsBalance,
      newBalance: nextVal,
      delta: nextVal - balanceTarget.pointsBalance,
      note: newBalanceNote.trim() || 'Manual balance update'
    };
    onUpdateMemberships(
      memberships.map(m =>
        m.id === balanceTarget.id
          ? {
              ...m,
              pointsBalance: nextVal,
              balanceUpdatedAt: now,
              balanceHistory: [entry, ...(m.balanceHistory || [])],
              updatedAt: now
            }
          : m
      )
    );
    setBalanceTarget(null);
    setNewBalanceNote('');
    onShowToast(`Updated ${balanceTarget.programmeName} balance`);
  };

  const filtered = memberships.filter(m => catFilter === 'all' || m.category === catFilter);

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', width: '100%' }}>
          <div>
            <div className="workspace-kicker">Memberships, Tiers & Points History</div>
            <h1 className="detail-title">Loyalty & Clubs</h1>
            <p className="detail-sub">
              Keep frequent flyer, hotel, rail, and lounge memberships organized alongside reservations and balance audit history.
            </p>
          </div>
          <button type="button" className="btn primary" onClick={openNew} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Plus size={14} /> Add Membership
          </button>
        </div>
      </div>

      <div style={{ marginBottom: '16px', padding: '10px 14px', borderRadius: '8px', background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--ink-soft)' }}>
        <Info size={16} style={{ color: 'var(--brass-dark)', flexShrink: 0 }} />
        <span>
          <strong>Manual Balance Tracking:</strong> Points, miles, and tier balances are user-updated locally with audited change timestamps (not synced live via airline/hotel APIs).
        </span>
      </div>

      <div className="tab-bar" style={{ marginBottom: '16px' }}>
        <button type="button" className={`tab-btn ${catFilter === 'all' ? 'active' : ''}`} onClick={() => setCatFilter('all')}>
          All ({memberships.length})
        </button>
        {LOYALTY_CATEGORIES.map(c => (
          <button key={c.value} type="button" className={`tab-btn ${catFilter === c.value ? 'active' : ''}`} onClick={() => setCatFilter(c.value)}>
            {c.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">No loyalty programmes or club memberships recorded yet.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
          {filtered.map(m => {
            const tr = travellers.find(t => t.id === m.travellerId);
            const matchingBookings = reservations.filter(r =>
              r.supplier.toLowerCase().includes(m.provider.toLowerCase()) ||
              m.linkedReservationIds?.includes(r.id)
            ).length;

            return (
              <div key={m.id} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '11px', padding: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <Award size={16} />
                      <strong style={{ fontSize: '17px', fontFamily: 'var(--font-display)' }}>{m.programmeName}</strong>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '2px' }}>
                      {m.provider} {m.tier ? `· ${m.tier}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => openEdit(m)}><Edit3 size={13} /></button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      style={{ color: 'var(--red)' }}
                      onClick={() => {
                        onUpdateMemberships(memberships.filter(x => x.id !== m.id));
                        onShowToast('Membership removed');
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 12px', borderRadius: '8px', background: 'var(--paper)', border: '1px solid var(--paper-edge)', marginBottom: '10px' }}>
                  <div>
                    <div style={{ fontSize: '10px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', textTransform: 'uppercase' }}>
                      Manual Points / Miles
                    </div>
                    <div style={{ fontSize: '22px', fontFamily: 'var(--font-display)', fontWeight: 500 }}>
                      {m.pointsBalance.toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => {
                      setBalanceTarget(m);
                      setNewBalanceVal(String(m.pointsBalance));
                      setNewBalanceNote('');
                    }}
                  >
                    <TrendingUp size={13} /> Update Balance
                  </button>
                </div>

                <div style={{ fontSize: '12px', color: 'var(--ink-soft)', display: 'grid', gap: '4px' }}>
                  <div>Member #: <code style={{ fontFamily: 'var(--font-mono)' }}>{m.membershipNumber || '—'}</code></div>
                  {tr && <div>Traveller: {tr.preferredName}</div>}
                  {m.expiryDate && <div>Expiry: <strong>{m.expiryDate}</strong></div>}
                  {m.statusBenefits && <div>Benefits: {m.statusBenefits}</div>}
                  <div>Matching provider bookings: {matchingBookings}</div>
                </div>

                {(m.balanceHistory || []).length > 0 && (
                  <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--paper-edge)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 600, marginBottom: '4px' }}>
                      <History size={12} /> Recent Balance Log
                    </div>
                    {m.balanceHistory.slice(0, 2).map(h => (
                      <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{new Date(h.ts).toLocaleDateString()} · {h.note || 'Update'}</span>
                        <span style={{ fontFamily: 'var(--font-mono)' }}>{h.delta >= 0 ? `+${h.delta}` : h.delta}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={editing ? 'Edit Membership' : 'Add Membership'}>
          <div className="modal-box wide">
            <h3>{editing ? 'Edit Loyalty Membership' : 'Add Loyalty Membership'}</h3>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Category</label>
                  <select value={category} onChange={e => setCategory(e.target.value as LoyaltyCategory)}>
                    {LOYALTY_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Programme Name *</label>
                  <input type="text" required placeholder="e.g. Executive Club" value={programmeName} onChange={e => setProgrammeName(e.target.value)} />
                </div>
                <div className="field">
                  <label>Provider / Airline / Chain *</label>
                  <input type="text" required placeholder="e.g. British Airways" value={provider} onChange={e => setProvider(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Membership Number</label>
                  <input type="text" value={membershipNumber} onChange={e => setMembershipNumber(e.target.value)} />
                </div>
                <div className="field">
                  <label>Traveller</label>
                  <select value={travellerId} onChange={e => setTravellerId(e.target.value)}>
                    <option value="">Unassigned</option>
                    {travellers.map(t => <option key={t.id} value={t.id}>{t.preferredName}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Tier / Status</label>
                  <input type="text" placeholder="Silver / Gold" value={tier} onChange={e => setTier(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Current Points / Miles Balance</label>
                  <input type="number" value={pointsBalance} onChange={e => setPointsBalance(Number(e.target.value) || 0)} />
                </div>
                <div className="field">
                  <label>Points / Tier Expiry Date</label>
                  <input type="date" value={expiryDate} onChange={e => setExpiryDate(e.target.value)} />
                </div>
                <div className="field">
                  <label>Status Benefits</label>
                  <input type="text" placeholder="Lounge access, priority boarding" value={benefits} onChange={e => setBenefits(e.target.value)} />
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save Membership</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {balanceTarget && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Update Loyalty Balance">
          <div className="modal-box">
            <h3>Update Balance · {balanceTarget.programmeName}</h3>
            <form onSubmit={handleUpdateBalance} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field">
                <label>New Balance (Current: {balanceTarget.pointsBalance.toLocaleString()})</label>
                <input type="number" required value={newBalanceVal} onChange={e => setNewBalanceVal(e.target.value)} autoFocus />
              </div>
              <div className="field">
                <label>Audit Note</label>
                <input type="text" placeholder="e.g. Credited flight BA178" value={newBalanceNote} onChange={e => setNewBalanceNote(e.target.value)} />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setBalanceTarget(null)}>Cancel</button>
                <button type="submit" className="btn-primary">Record Balance Update</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
