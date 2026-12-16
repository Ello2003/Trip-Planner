import React, { useState, useMemo } from 'react';
import {
  FlightSegment,
  ReservationItem,
  TransportSegment,
  TravellerProfile,
  Trip,
  TripCompanion,
  TripShareConfig,
  WalletDocument
} from '../types';
import { uid } from '../utils/helpers';
import {
  buildPortableSharePackage,
  defaultTripShareConfig,
  formatShareSummaryText,
  LocalShareBoundary
} from '../utils/tripSharing';
import { Share2, ShieldCheck, Copy, Download, Printer, UserPlus, Trash2, Info } from 'lucide-react';

interface TripSharingTabProps {
  trips: Trip[];
  travellers: TravellerProfile[];
  flights: FlightSegment[];
  transports: TransportSegment[];
  reservations: ReservationItem[];
  walletDocuments: WalletDocument[];
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onExportPDF: (trip: Trip) => void;
  onShowToast: (msg: string) => void;
}

export const TripSharingTab: React.FC<TripSharingTabProps> = ({
  trips,
  travellers,
  flights,
  transports,
  reservations,
  walletDocuments,
  onUpdateTrip,
  onExportPDF,
  onShowToast
}) => {
  const [selectedTripId, setSelectedTripId] = useState<string>(trips[0]?.id || '');
  const trip = trips.find(t => t.id === selectedTripId) || trips[0] || null;

  const [newCompanionTravellerId, setNewCompanionTravellerId] = useState<string>(travellers[0]?.id || '');
  const [newCompanionRole, setNewCompanionRole] = useState<TripCompanion['role']>('companion');

  const config: TripShareConfig | null = trip
    ? trip.shareConfig || defaultTripShareConfig(trip.id)
    : null;

  const updateConfig = (patch: Partial<TripShareConfig>) => {
    if (!trip || !config) return;
    const nextConfig: TripShareConfig = {
      ...config,
      ...patch,
      updatedAt: Date.now()
    };
    onUpdateTrip(
      { ...trip, shareConfig: nextConfig, updatedAt: Date.now() },
      { action: 'trip-share-updated', detail: `Updated sharing preferences on "${trip.name}"` }
    );
  };

  const sharePackage = useMemo(() => {
    if (!trip || !config) return null;
    return buildPortableSharePackage(trip, config, {
      travellers,
      flights,
      transports,
      reservations,
      walletDocuments
    });
  }, [trip, config, travellers, flights, transports, reservations, walletDocuments]);

  const summaryText = useMemo(
    () => (sharePackage ? formatShareSummaryText(sharePackage) : ''),
    [sharePackage]
  );

  // Exclude passport / national_id from selectable authorized docs in share UI for extra safety
  const shareableDocs = walletDocuments.filter(
    d => d.category !== 'passport' && d.category !== 'national_id'
  );

  const handleCopySummary = async () => {
    if (!summaryText) return;
    try {
      await navigator.clipboard.writeText(summaryText);
      onShowToast('Privacy-filtered itinerary summary copied to clipboard');
    } catch {
      onShowToast('Could not access clipboard — download the share file instead');
    }
  };

  const handleDownloadShareJson = () => {
    if (!sharePackage || !trip) return;
    const blob = new Blob([JSON.stringify(sharePackage, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${trip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-share.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onShowToast('Portable privacy-safe share package downloaded');
  };

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', width: '100%' }}>
          <div>
            <div className="workspace-kicker">Controlled Companion Exports · Strict Redaction</div>
            <h1 className="detail-title">Sharing & Companions</h1>
            <p className="detail-sub">
              Associate travel companions per trip and generate privacy-filtered itinerary summaries without exposing sensitive IDs or payment details.
            </p>
          </div>
          {trips.length > 0 && (
            <select
              value={trip?.id || ''}
              onChange={e => setSelectedTripId(e.target.value)}
              style={{ padding: '8px 12px', borderRadius: '6px', background: 'rgba(255,255,255,0.12)', color: '#fff', border: '1px solid rgba(255,255,255,0.28)' }}
            >
              {trips.map(t => (
                <option key={t.id} value={t.id} style={{ color: '#111' }}>{t.name} ({t.year})</option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div style={{ marginBottom: '16px', padding: '10px 14px', borderRadius: '8px', background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--ink-soft)' }}>
        <Info size={16} style={{ color: 'var(--brass-dark)', flexShrink: 0 }} />
        <span>
          <strong>{LocalShareBoundary.mode === 'local_export_only' ? 'Local Portable Export Mode:' : ''}</strong> No public unauthenticated web endpoints are deployed. Portable summaries strictly omit passport numbers, national IDs, payment cards, financial totals, and unselected documents.
        </span>
      </div>

      {!trip || !config ? (
        <div className="empty-state">Create a trip first to configure companions and controlled itinerary sharing.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 1fr) minmax(320px, 1.15fr)', gap: '18px', alignItems: 'start' }}>
          {/* Controls Column */}
          <div style={{ display: 'grid', gap: '16px' }}>
            {/* Companions */}
            <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
              <h3 style={{ fontSize: '15px', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UserPlus size={15} /> Trip Companions ({config.companions.length})
              </h3>
              {travellers.length === 0 ? (
                <p style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>Add Traveller Profiles first to associate companions with this trip.</p>
              ) : (
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <select value={newCompanionTravellerId} onChange={e => setNewCompanionTravellerId(e.target.value)} style={{ flex: 1, padding: '6px 8px', fontSize: '12px' }}>
                    {travellers.map(t => <option key={t.id} value={t.id}>{t.preferredName}</option>)}
                  </select>
                  <select value={newCompanionRole} onChange={e => setNewCompanionRole(e.target.value as any)} style={{ padding: '6px 8px', fontSize: '12px' }}>
                    <option value="primary">Primary</option>
                    <option value="companion">Companion</option>
                    <option value="emergency_contact">Emergency Contact</option>
                  </select>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => {
                      if (!newCompanionTravellerId) return;
                      if (config.companions.some(c => c.travellerId === newCompanionTravellerId)) {
                        onShowToast('Traveller is already in companion list');
                        return;
                      }
                      const nextComp: TripCompanion = {
                        id: uid('cmp'),
                        travellerId: newCompanionTravellerId,
                        role: newCompanionRole,
                        canReceiveItinerary: true
                      };
                      updateConfig({ companions: [...config.companions, nextComp] });
                    }}
                  >
                    Assign
                  </button>
                </div>
              )}

              <div style={{ display: 'grid', gap: '6px' }}>
                {config.companions.map(c => {
                  const tr = travellers.find(t => t.id === c.travellerId);
                  return (
                    <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'var(--paper)', borderRadius: '6px', border: '1px solid var(--paper-edge)', fontSize: '12.5px' }}>
                      <span>
                        <strong>{tr?.preferredName || 'Unknown Traveller'}</strong> · {c.role.replace(/_/g, ' ')}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        style={{ color: 'var(--red)' }}
                        onClick={() => updateConfig({ companions: config.companions.filter(x => x.id !== c.id) })}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Granular Inclusion Toggles */}
            <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
              <h3 style={{ fontSize: '15px', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={15} /> Shared Sections & Redaction
              </h3>
              <div style={{ display: 'grid', gap: '8px', fontSize: '13px' }}>
                {[
                  { key: 'includeOverview', label: 'Trip overview (dates & destination)' },
                  { key: 'includeFlights', label: 'Flight schedules (excludes prices & ticket #s)' },
                  { key: 'includeAccommodation', label: 'Accommodation addresses & check-in times' },
                  { key: 'includeTransport', label: 'Ground & rail transport timings' },
                  { key: 'includeItinerary', label: 'Planned itinerary activities' },
                  { key: 'includeEmergencyContacts', label: 'Traveller emergency contact numbers' },
                  { key: 'includeAuthorizedDocs', label: 'Explicitly authorized non-ID document references' }
                ].map(item => (
                  <label key={item.key} style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean((config as any)[item.key])}
                      onChange={e => updateConfig({ [item.key]: e.target.checked } as any)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>

              {config.includeAuthorizedDocs && (
                <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--paper-edge)' }}>
                  <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '6px' }}>
                    SELECT AUTHORIZED DOCS (PASSPORTS & IDs BLOCKED BY POLICY)
                  </div>
                  {shareableDocs.length === 0 ? (
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>No non-identity wallet documents available to authorize.</div>
                  ) : (
                    shareableDocs.map(d => {
                      const checked = config.authorizedDocIds.includes(d.id);
                      return (
                        <label key={d.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', marginBottom: '4px' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={e => {
                              const nextIds = e.target.checked
                                ? [...config.authorizedDocIds, d.id]
                                : config.authorizedDocIds.filter(x => x !== d.id);
                              updateConfig({ authorizedDocIds: nextIds });
                            }}
                          />
                          <span>{d.name} ({d.category.replace(/_/g, ' ')})</span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Preview & Export Column */}
          <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
              <h3 style={{ fontSize: '15px', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Share2 size={15} /> Privacy-Filtered Share Preview
              </h3>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button type="button" className="btn-ghost btn-sm" onClick={handleCopySummary}>
                  <Copy size={13} /> Copy Summary
                </button>
                <button type="button" className="btn-ghost btn-sm" onClick={handleDownloadShareJson}>
                  <Download size={13} /> Export Share JSON
                </button>
                <button type="button" className="btn-primary btn-sm" onClick={() => onExportPDF(trip)}>
                  <Printer size={13} /> Print Itinerary
                </button>
              </div>
            </div>

            <pre style={{
              margin: 0,
              padding: '14px',
              borderRadius: '8px',
              background: 'var(--paper)',
              border: '1px solid var(--paper-edge)',
              fontFamily: 'var(--font-mono)',
              fontSize: '11.5px',
              lineHeight: 1.55,
              whiteSpace: 'pre-wrap',
              maxHeight: '460px',
              overflowY: 'auto'
            }}>
              {summaryText}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
