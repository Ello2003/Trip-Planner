import React, { useState } from 'react';
import {
  RequirementVerificationStatus,
  TravelRequirementRecord,
  TravellerProfile,
  Trip
} from '../types';
import { uid } from '../utils/helpers';
import { sanitizeExternalUrl } from '../utils/security';
import { ShieldAlert, Plus, ExternalLink, Edit3, Trash2, Info } from 'lucide-react';

interface TravelRequirementsTabProps {
  requirements: TravelRequirementRecord[];
  trips: Trip[];
  travellers: TravellerProfile[];
  onUpdateRequirements: (next: TravelRequirementRecord[]) => void;
  onShowToast: (msg: string) => void;
}

const VERIFICATION_LABELS: Record<RequirementVerificationStatus, { label: string; color: string; bg: string }> = {
  verified_official: { label: 'Verified (Official Source)', color: '#137333', bg: '#e6f4ea' },
  user_entered: { label: 'User-Entered Note', color: '#203149', bg: '#ece8df' },
  unverified_reference: { label: 'Unverified Reference', color: '#9a5800', bg: '#fef7e0' },
  needs_review: { label: 'Needs Review', color: '#a63a2e', bg: '#fdecea' }
};

export const TravelRequirementsTab: React.FC<TravelRequirementsTabProps> = ({
  requirements,
  trips,
  travellers,
  onUpdateRequirements,
  onShowToast
}) => {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<TravelRequirementRecord | null>(null);

  const [country, setCountry] = useState('');
  const [destination, setDestination] = useState('');
  const [tripId, setTripId] = useState('');
  const [travellerId, setTravellerId] = useState('');
  const [travelDates, setTravelDates] = useState('');
  const [visaReq, setVisaReq] = useState('');
  const [passportReq, setPassportReq] = useState('');
  const [entryDoc, setEntryDoc] = useState('');
  const [transitReq, setTransitReq] = useState('');
  const [drivingReq, setDrivingReq] = useState('');
  const [insuranceReq, setInsuranceReq] = useState('');
  const [emergencyInfo, setEmergencyInfo] = useState('');
  const [guidance, setGuidance] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [dateChecked, setDateChecked] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<RequirementVerificationStatus>('user_entered');

  const openNew = () => {
    setEditing(null);
    setCountry('');
    setDestination('');
    setTripId(trips[0]?.id || '');
    setTravellerId(travellers[0]?.id || '');
    setTravelDates('');
    setVisaReq('');
    setPassportReq('');
    setEntryDoc('');
    setTransitReq('');
    setDrivingReq('');
    setInsuranceReq('');
    setEmergencyInfo('');
    setGuidance('');
    setSourceUrl('');
    setDateChecked(new Date().toISOString().slice(0, 10));
    setStatus('user_entered');
    setShowModal(true);
  };

  const openEdit = (r: TravelRequirementRecord) => {
    setEditing(r);
    setCountry(r.country);
    setDestination(r.destination || '');
    setTripId(r.tripId || '');
    setTravellerId(r.travellerId || '');
    setTravelDates(r.travelDates || '');
    setVisaReq(r.visaRequirements);
    setPassportReq(r.passportValidityRequirements);
    setEntryDoc(r.entryDocumentation);
    setTransitReq(r.transitRequirements);
    setDrivingReq(r.drivingRequirements);
    setInsuranceReq(r.insuranceConsiderations);
    setEmergencyInfo(r.localEmergencyInfo);
    setGuidance(r.generalGuidance);
    setSourceUrl(r.sourceUrl || '');
    setDateChecked(r.dateChecked || new Date().toISOString().slice(0, 10));
    setStatus(r.verificationStatus);
    setShowModal(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!country.trim()) {
      onShowToast('Country or destination is required');
      return;
    }
    const now = Date.now();
    const record: TravelRequirementRecord = {
      id: editing?.id || uid('req'),
      country: country.trim(),
      destination: destination.trim() || undefined,
      tripId: tripId || null,
      travellerId: travellerId || null,
      travelDates: travelDates.trim() || undefined,
      visaRequirements: visaReq.trim(),
      passportValidityRequirements: passportReq.trim(),
      entryDocumentation: entryDoc.trim(),
      transitRequirements: transitReq.trim(),
      drivingRequirements: drivingReq.trim(),
      insuranceConsiderations: insuranceReq.trim(),
      localEmergencyInfo: emergencyInfo.trim(),
      generalGuidance: guidance.trim(),
      sourceUrl: sourceUrl.trim() || undefined,
      dateChecked: dateChecked || undefined,
      verificationStatus: status,
      createdAt: editing?.createdAt || now,
      updatedAt: now
    };
    if (editing) {
      onUpdateRequirements(requirements.map(x => (x.id === editing.id ? record : x)));
      onShowToast('Requirement record updated');
    } else {
      onUpdateRequirements([record, ...requirements]);
      onShowToast('Requirement record added');
    }
    setShowModal(false);
  };

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', width: '100%' }}>
          <div>
            <div className="workspace-kicker">Entry Compliance & Verification Log</div>
            <h1 className="detail-title">Travel Requirements & Destination Info</h1>
            <p className="detail-sub">
              Track visa, passport validity, transit, driving, and insurance requirements with official source URLs and verification dates.
            </p>
          </div>
          <button type="button" className="btn primary" onClick={openNew} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Plus size={14} /> Add Requirement Record
          </button>
        </div>
      </div>

      <div style={{ marginBottom: '16px', padding: '10px 14px', borderRadius: '8px', background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--ink-soft)' }}>
        <Info size={16} style={{ color: 'var(--brass-dark)', flexShrink: 0 }} />
        <span>
          Requirements below are stored locally and clearly distinguish <strong>Official Source Verified</strong> records from <strong>User-Entered</strong> or <strong>Unverified</strong> notes. No live government embassy API feed is queried automatically.
        </span>
      </div>

      {requirements.length === 0 ? (
        <div className="empty-state">
          No travel requirement checklists recorded yet. Add destination entry rules, visa notes, and source links for your upcoming trips.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '14px' }}>
          {requirements.map(req => {
            const meta = VERIFICATION_LABELS[req.verificationStatus];
            const trip = trips.find(t => t.id === req.tripId);
            const tr = travellers.find(x => x.id === req.travellerId);

            return (
              <div key={req.id} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <ShieldAlert size={16} />
                      <strong style={{ fontSize: '17px', fontFamily: 'var(--font-display)' }}>
                        {req.country}{req.destination ? ` — ${req.destination}` : ''}
                      </strong>
                      <span style={{ fontSize: '11px', fontWeight: 600, padding: '2px 8px', borderRadius: '4px', background: meta.bg, color: meta.color }}>
                        {meta.label}
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      {trip && <span>Trip: {trip.name}</span>}
                      {tr && <span>Traveller: {tr.preferredName}</span>}
                      {req.dateChecked && <span>Checked: {req.dateChecked}</span>}
                      {(() => {
                        const safeHref = sanitizeExternalUrl(req.sourceUrl);
                        if (!safeHref) return null;
                        return (
                          <a href={safeHref} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--brass-dark)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            Official / Reference Source <ExternalLink size={11} />
                          </a>
                        );
                      })()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => openEdit(req)}><Edit3 size={13} /> Edit</button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      style={{ color: 'var(--red)' }}
                      onClick={() => {
                        onUpdateRequirements(requirements.filter(x => x.id !== req.id));
                        onShowToast('Requirement record removed');
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', fontSize: '12.5px' }}>
                  {req.visaRequirements && <div><strong>Visa:</strong> {req.visaRequirements}</div>}
                  {req.passportValidityRequirements && <div><strong>Passport Validity:</strong> {req.passportValidityRequirements}</div>}
                  {req.entryDocumentation && <div><strong>Entry Forms:</strong> {req.entryDocumentation}</div>}
                  {req.transitRequirements && <div><strong>Transit:</strong> {req.transitRequirements}</div>}
                  {req.drivingRequirements && <div><strong>Driving / IDP:</strong> {req.drivingRequirements}</div>}
                  {req.insuranceConsiderations && <div><strong>Insurance:</strong> {req.insuranceConsiderations}</div>}
                  {req.localEmergencyInfo && <div><strong>Emergency Numbers:</strong> {req.localEmergencyInfo}</div>}
                  {req.generalGuidance && <div><strong>Guidance:</strong> {req.generalGuidance}</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={editing ? 'Edit Travel Requirement' : 'Add Travel Requirement'}>
          <div className="modal-box wide">
            <h3>{editing ? 'Edit Destination Requirements' : 'Add Destination Requirements'}</h3>
            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Country *</label>
                  <input type="text" required placeholder="e.g. Japan" value={country} onChange={e => setCountry(e.target.value)} />
                </div>
                <div className="field">
                  <label>City / Region</label>
                  <input type="text" placeholder="Tokyo & Kyoto" value={destination} onChange={e => setDestination(e.target.value)} />
                </div>
                <div className="field">
                  <label>Linked Trip</label>
                  <select value={tripId} onChange={e => setTripId(e.target.value)}>
                    <option value="">General</option>
                    {trips.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Traveller</label>
                  <select value={travellerId} onChange={e => setTravellerId(e.target.value)}>
                    <option value="">All Travellers</option>
                    {travellers.map(t => <option key={t.id} value={t.id}>{t.preferredName}</option>)}
                  </select>
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Verification Status</label>
                  <select value={status} onChange={e => setStatus(e.target.value as RequirementVerificationStatus)}>
                    <option value="verified_official">Verified against official source</option>
                    <option value="user_entered">User-entered note</option>
                    <option value="unverified_reference">Unverified reference</option>
                    <option value="needs_review">Needs review</option>
                  </select>
                </div>
                <div className="field">
                  <label>Source URL</label>
                  <input type="url" placeholder="https://www.gov.uk/foreign-travel-advice/..." value={sourceUrl} onChange={e => setSourceUrl(e.target.value)} />
                </div>
                <div className="field">
                  <label>Date Checked</label>
                  <input type="date" value={dateChecked} onChange={e => setDateChecked(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Visa / ETA Requirements</label>
                  <input type="text" placeholder="Visa-free up to 90 days…" value={visaReq} onChange={e => setVisaReq(e.target.value)} />
                </div>
                <div className="field">
                  <label>Passport Validity Rules</label>
                  <input type="text" placeholder="Valid for duration of stay / 6 months…" value={passportReq} onChange={e => setPassportReq(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Entry Forms & Health Declarations</label>
                  <input type="text" placeholder="Visit Japan Web QR" value={entryDoc} onChange={e => setEntryDoc(e.target.value)} />
                </div>
                <div className="field">
                  <label>Transit Requirements</label>
                  <input type="text" value={transitReq} onChange={e => setTransitReq(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Driving / International Permit</label>
                  <input type="text" placeholder="1949 Geneva IDP required" value={drivingReq} onChange={e => setDrivingReq(e.target.value)} />
                </div>
                <div className="field">
                  <label>Local Emergency Info & Insurance</label>
                  <input type="text" placeholder="Police 110 · Ambulance 119" value={emergencyInfo} onChange={e => setEmergencyInfo(e.target.value)} />
                </div>
              </div>

              <div className="field">
                <label>General Guidance & Travel Dates</label>
                <input type="text" placeholder="Additional reminders…" value={guidance} onChange={e => setGuidance(e.target.value)} />
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save Requirement</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
