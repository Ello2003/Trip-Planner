import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Copy,
  Search,
  Upload,
  Image as ImageIcon,
  ArrowUpRight,
  BookOpen,
  Receipt,
  Calendar,
  FileText,
  Check,
  X
} from 'lucide-react';
import type { AppState, MediaAsset, TravelTask, Trip } from '../types';
import type { DashNavTab } from '../utils/uiPrefs';
import {
  buildArchiveRecords,
  cloneTripFromHistoricalReference,
  type ArchiveTripRecord
} from '../utils/tripArchive';
import { DOC_MAX_BYTES, getDocBlob, putDocBlob } from '../utils/docStore';
import { fmt, uid } from '../utils/helpers';

interface TripArchiveTabProps {
  state: AppState;
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onCompleteTrip: (trip: Trip) => void;
  onCloneTripFromArchive: (newTrip: Trip, newTasks: TravelTask[], sourceTripName: string) => void;
  onUpdateMediaAssets: (next: MediaAsset[]) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onNavigateWorkspace: (tab: DashNavTab) => void;
  onShowToast: (msg: string) => void;
}

export const TripArchiveTab: React.FC<TripArchiveTabProps> = ({
  state,
  onUpdateTrip,
  onCompleteTrip,
  onCloneTripFromArchive,
  onUpdateMediaAssets,
  onOpenTrip,
  onNavigateWorkspace,
  onShowToast
}) => {
  const includeCancelledDefault = state.settings.archiveIncludeCancelled !== false;
  const [includeCancelled, setIncludeCancelled] = useState(includeCancelledDefault);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'archived' | 'cancelled'>('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  // Complete active trip selector
  const upcomingTrips = useMemo(
    () => (state.trips || []).filter(t => t.status === 'upcoming' && !t.isArchived),
    [state.trips]
  );
  const [tripToCompleteId, setTripToCompleteId] = useState<string>('');

  // Retrospective note draft
  const [retroNoteDraft, setRetroNoteDraft] = useState('');

  // Clone modal state
  const [cloneSource, setCloneSource] = useState<Trip | null>(null);
  const [cloneName, setCloneName] = useState('');
  const [cloneYear, setCloneYear] = useState(String(new Date().getFullYear() + 1));
  const [cloneStart, setCloneStart] = useState('');
  const [cloneEnd, setCloneEnd] = useState('');
  const [copyItinerary, setCopyItinerary] = useState(true);
  const [copyDestination, setCopyDestination] = useState(true);
  const [copyPacking, setCopyPacking] = useState(true);
  const [copyTasks, setCopyTasks] = useState(true);
  const [copyNotes, setCopyNotes] = useState(true);
  const [copyPreferredRefs, setCopyPreferredRefs] = useState(true);

  // Photo previews for selected archive trip
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const photoInputRef = useRef<HTMLInputElement>(null);

  const archiveRecords = useMemo(
    () => buildArchiveRecords(state, includeCancelled),
    [state, includeCancelled]
  );

  const years = useMemo(() => {
    const set = new Set<number>();
    archiveRecords.forEach(r => set.add(r.trip.year));
    return [...set].sort((a, b) => b - a);
  }, [archiveRecords]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return archiveRecords.filter(r => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'archived') {
          if (r.trip.status !== 'archived' && !r.trip.isArchived) return false;
        } else if (r.trip.status !== statusFilter) {
          return false;
        }
      }
      if (yearFilter !== 'all' && String(r.trip.year) !== yearFilter) return false;
      if (q) {
        const hay = `${r.trip.name} ${r.trip.country || ''} ${r.trip.year} ${r.trip.archiveRetrospective || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [archiveRecords, statusFilter, yearFilter, search]);

  const selectedRecord: ArchiveTripRecord | null = useMemo(() => {
    if (selectedTripId) {
      const found = archiveRecords.find(r => r.trip.id === selectedTripId);
      if (found) return found;
    }
    return filteredRecords[0] || archiveRecords[0] || null;
  }, [archiveRecords, filteredRecords, selectedTripId]);

  useEffect(() => {
    if (selectedRecord) {
      setRetroNoteDraft(selectedRecord.trip.archiveRetrospective || '');
    }
  }, [selectedRecord?.trip.id, selectedRecord?.trip.archiveRetrospective]);

  const selectedTripPhotos = useMemo(() => {
    if (!selectedRecord) return [];
    return (state.mediaAssets || []).filter(m => m.tripId === selectedRecord.trip.id);
  }, [state.mediaAssets, selectedRecord?.trip.id]);

  useEffect(() => {
    let active = true;
    const created: string[] = [];
    const load = async () => {
      const next: Record<string, string> = {};
      for (const p of selectedTripPhotos.slice(0, 12)) {
        const blob = await getDocBlob(p.blobId);
        if (blob && active) {
          const url = URL.createObjectURL(blob);
          created.push(url);
          next[p.id] = url;
        }
      }
      if (active) setPhotoUrls(next);
    };
    load();
    return () => {
      active = false;
      created.forEach(u => URL.revokeObjectURL(u));
    };
  }, [selectedTripPhotos]);

  const handleConfirmCompleteTrip = () => {
    const trip = upcomingTrips.find(t => t.id === tripToCompleteId);
    if (!trip) return;
    if (
      !window.confirm(
        `Mark "${trip.name}" as Completed?\n\nAll itinerary items, reservations, expenses, notes, documents, and timestamps will be preserved safely and reflected in your Travel Atlas and Trip Archive.`
      )
    ) {
      return;
    }
    onCompleteTrip(trip);
    setSelectedTripId(trip.id);
    setTripToCompleteId('');
  };

  const handleSaveRetrospectiveNote = () => {
    if (!selectedRecord) return;
    const existing = selectedRecord.trip.archiveRetrospective || '';
    if (existing && existing !== retroNoteDraft && !window.confirm('Update the saved retrospective note for this historical trip?')) {
      return;
    }
    onUpdateTrip(
      {
        ...selectedRecord.trip,
        archiveRetrospective: retroNoteDraft.trim(),
        updatedAt: Date.now()
      },
      {
        action: 'archive-retrospective-updated',
        detail: `Updated historical retrospective note for "${selectedRecord.trip.name}"`
      }
    );
    onShowToast('Saved retrospective note');
  };

  const handleAddMissingPhoto = async (files: FileList | null) => {
    if (!selectedRecord || !files || files.length === 0) return;
    const added: MediaAsset[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > DOC_MAX_BYTES) {
        onShowToast(`"${file.name}" exceeds 40 MB limit`);
        continue;
      }
      const assetId = uid('media');
      const blobId = `media_blob_${assetId}`;
      await putDocBlob(blobId, selectedRecord.trip.id, file.name, file.type || 'image/jpeg', file);
      added.push({
        id: assetId,
        blobId,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        size: file.size,
        caption: file.name.replace(/\.[^.]+$/, ''),
        takenDate: selectedRecord.trip.startDate || `${selectedRecord.trip.year}-01-01`,
        tripId: selectedRecord.trip.id,
        createdAt: Date.now()
      });
    }
    if (added.length > 0) {
      onUpdateMediaAssets([...added, ...(state.mediaAssets || [])]);
      onShowToast(`Added ${added.length} photo${added.length === 1 ? '' : 's'} to ${selectedRecord.trip.name}`);
    }
  };

  const openCloneModal = (trip: Trip) => {
    setCloneSource(trip);
    setCloneName(`${trip.name} (Return Trip)`);
    setCloneYear(String(Math.max(new Date().getFullYear(), trip.year + 1)));
    setCloneStart('');
    setCloneEnd('');
    setCopyItinerary(true);
    setCopyDestination(true);
    setCopyPacking(true);
    setCopyTasks(true);
    setCopyNotes(true);
    setCopyPreferredRefs(true);
  };

  const handleConfirmClone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloneSource || !cloneName.trim()) return;
    const { newTrip, newTasks } = cloneTripFromHistoricalReference(cloneSource, state, {
      newName: cloneName.trim(),
      newYear: Number(cloneYear) || new Date().getFullYear(),
      newStartDate: cloneStart || null,
      newEndDate: cloneEnd || null,
      copyItinerary,
      copyDestination,
      copyPacking,
      copyTasks,
      copyNotes,
      copyPreferredRefs
    });
    onCloneTripFromArchive(newTrip, newTasks, cloneSource.name);
    setCloneSource(null);
  };

  const selectedReservations = useMemo(() => {
    if (!selectedRecord) return [];
    return (state.reservations || []).filter(r => r.tripId === selectedRecord.trip.id);
  }, [state.reservations, selectedRecord?.trip.id]);

  const selectedJournals = useMemo(() => {
    if (!selectedRecord) return [];
    return (state.journalEntries || []).filter(j => j.tripId === selectedRecord.trip.id);
  }, [state.journalEntries, selectedRecord?.trip.id]);

  return (
    <main style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Editorial Header */}
      <section
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '16px',
          paddingBottom: '16px',
          borderBottom: '1px solid var(--line)'
        }}
      >
        <div>
          <p className="section-eyebrow" style={{ marginBottom: '4px' }}>
            HISTORICAL TRAVEL ARCHIVE &amp; SAFE TRIP REUSE
          </p>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '28px', color: 'var(--ink)' }}>
            Trip Archive
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: 'var(--ink-soft)', maxWidth: '680px' }}>
            Preserve completed, archived, and cancelled journeys with full itineraries, bookings, expenses, journals, and photographs—or reuse any past trip as an independent template without altering history.
          </p>
        </div>

        {upcomingTrips.length > 0 && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              value={tripToCompleteId}
              onChange={e => setTripToCompleteId(e.target.value)}
              aria-label="Select upcoming trip to mark completed"
            >
              <option value="">Complete an active trip…</option>
              {upcomingTrips.map(t => (
                <option key={t.id} value={t.id}>{t.name} ({t.year})</option>
              ))}
            </select>
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={!tripToCompleteId}
              onClick={handleConfirmCompleteTrip}
            >
              <CheckCircle2 size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
              Mark Completed
            </button>
          </div>
        )}
      </section>

      {/* Filters */}
      <section style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-soft)' }} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search archived trips, countries, retrospectives…"
            style={{ width: '100%', paddingLeft: '32px' }}
          />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)} aria-label="Filter archive by status">
          <option value="all">All historical statuses</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
          {includeCancelled && <option value="cancelled">Cancelled</option>}
        </select>
        <select value={yearFilter} onChange={e => setYearFilter(e.target.value)} aria-label="Filter archive by year">
          <option value="all">All years</option>
          {years.map(y => (
            <option key={y} value={String(y)}>{y}</option>
          ))}
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: 'var(--ink-soft)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={includeCancelled}
            onChange={e => setIncludeCancelled(e.target.checked)}
          />
          Include cancelled trips
        </label>
      </section>

      {/* Main Split View */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', alignItems: 'start' }}>
        {/* Historical Trip List */}
        <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)', fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>
            HISTORICAL TRIPS ({filteredRecords.length})
          </div>
          {filteredRecords.length === 0 ? (
            <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--ink-soft)', fontSize: '13px' }}>
              <Archive size={22} style={{ marginBottom: '8px', opacity: 0.7 }} />
              <div>No archived or completed trips match your current filter.</div>
            </div>
          ) : (
            <div style={{ maxHeight: '620px', overflowY: 'auto' }}>
              {filteredRecords.map(rec => {
                const isSelected = selectedRecord?.trip.id === rec.trip.id;
                const st = rec.trip.isArchived ? 'archived' : rec.trip.status;
                return (
                  <button
                    key={rec.trip.id}
                    type="button"
                    onClick={() => setSelectedTripId(rec.trip.id)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '14px 16px',
                      background: isSelected ? 'var(--paper-warm)' : 'transparent',
                      border: 'none',
                      borderBottom: '1px solid var(--line)',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      gap: '10px'
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ fontSize: '14.5px', color: 'var(--ink)' }}>{rec.trip.name}</strong>
                      <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '3px' }}>
                        {rec.trip.year}
                        {rec.trip.country ? ` · ${rec.trip.country}` : ''}
                        {rec.durationDays ? ` · ${rec.durationDays}d` : ''}
                        {` · ${fmt(rec.totalSpent)}`}
                      </div>
                      <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginTop: '4px' }}>
                        {rec.reservationCount} bookings · {rec.expenseCount} expenses · {rec.journalCount} journals · {rec.photoCount} photos
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontFamily: 'var(--font-mono)',
                        padding: '2px 7px',
                        borderRadius: '4px',
                        border: '1px solid var(--paper-edge)',
                        background: st === 'completed' ? '#E6ECF2' : 'var(--paper)',
                        color: st === 'completed' ? 'var(--navy)' : 'var(--ink-soft)',
                        textTransform: 'uppercase',
                        flexShrink: 0
                      }}
                    >
                      {st}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Historical Trip Inspector */}
        <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '18px' }}>
          {!selectedRecord ? (
            <div style={{ padding: '32px 12px', textAlign: 'center', color: 'var(--ink-soft)', fontSize: '13px' }}>
              Select a historical trip to inspect preserved records, add retrospective notes, or reuse it as a reference.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                    {selectedRecord.trip.year} · {selectedRecord.trip.country || 'Destination unspecified'} · {selectedRecord.trip.status.toUpperCase()}
                  </div>
                  <h2 style={{ margin: '3px 0 0', fontFamily: 'var(--font-display)', fontSize: '22px', color: 'var(--ink)' }}>
                    {selectedRecord.trip.name}
                  </h2>
                  <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '3px' }}>
                    {selectedRecord.trip.startDate ? `${selectedRecord.trip.startDate} → ${selectedRecord.trip.endDate || 'TBD'}` : 'Exact dates unrecorded'}
                    {selectedRecord.trip.completedAt ? ` · Completed ${new Date(selectedRecord.trip.completedAt).toISOString().slice(0, 10)}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => openCloneModal(selectedRecord.trip)}
                  >
                    <Copy size={13} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
                    Reuse as Reference
                  </button>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => onOpenTrip(selectedRecord.trip.id, 'budget')}
                  >
                    Open Full Trip <ArrowUpRight size={13} style={{ marginLeft: '3px', verticalAlign: '-2px' }} />
                  </button>
                </div>
              </div>

              {/* Preserved Summary Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))', gap: '8px' }}>
                {[
                  { label: 'TOTAL SPENT', value: fmt(selectedRecord.totalSpent) },
                  { label: 'BUDGET', value: fmt(Number(selectedRecord.trip.budget || 0)) },
                  { label: 'BOOKINGS', value: String(selectedRecord.reservationCount + selectedRecord.flightCount) },
                  { label: 'VISITED', value: String(selectedRecord.visitedPlacesCount) },
                  { label: 'DOCUMENTS', value: String(selectedRecord.documentCount) }
                ].map(m => (
                  <div key={m.label} style={{ padding: '10px', background: 'var(--paper-warm)', borderRadius: '6px', border: '1px solid var(--paper-edge)' }}>
                    <div style={{ fontSize: '9.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>{m.label}</div>
                    <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--navy)', marginTop: '2px' }}>{m.value}</div>
                  </div>
                ))}
              </div>

              {/* Retrospective Note */}
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '6px' }}>
                  HISTORICAL RETROSPECTIVE NOTE
                </label>
                <textarea
                  rows={3}
                  value={retroNoteDraft}
                  onChange={e => setRetroNoteDraft(e.target.value)}
                  placeholder="Record lessons learned, favourite areas, or what you would repeat on a return visit…"
                  style={{ width: '100%' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => onOpenTrip(selectedRecord.trip.id, 'budget')}>
                      <Receipt size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                      Edit Expenses
                    </button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => onNavigateWorkspace('journal')}>
                      <BookOpen size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                      Journals ({selectedJournals.length})
                    </button>
                  </div>
                  <button type="button" className="btn-primary btn-sm" onClick={handleSaveRetrospectiveNote}>
                    <Check size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                    Save Retrospective Note
                  </button>
                </div>
              </div>

              {/* Preserved Itinerary & Reservations Preview */}
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={12} /> ITINERARY ITEMS ({selectedRecord.trip.planItems.length})
                  </div>
                  {selectedRecord.trip.planItems.length === 0 ? (
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>No itinerary items recorded.</div>
                  ) : (
                    <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12.5px', color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {selectedRecord.trip.planItems.slice(0, 5).map(p => (
                        <li key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <span>{p.name}</span>
                          {p.visited && <Check size={12} strokeWidth={2} aria-label="Visited" />}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <FileText size={12} /> RESERVATIONS ({selectedReservations.length})
                  </div>
                  {selectedReservations.length === 0 ? (
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>No linked bookings recorded.</div>
                  ) : (
                    <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12.5px', color: 'var(--ink)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {selectedReservations.slice(0, 5).map(r => (
                        <li key={r.id}>
                          {r.supplier} ({r.bookingReference})
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Archived Trip Photos + Add Missing Photo */}
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>
                    TRIP PHOTOGRAPHS ({selectedTripPhotos.length})
                  </span>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => photoInputRef.current?.click()}>
                    <Upload size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                    Add Missing Photo
                  </button>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    hidden
                    onChange={e => {
                      handleAddMissingPhoto(e.target.files);
                      e.target.value = '';
                    }}
                  />
                </div>
                {selectedTripPhotos.length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>No photographs attached to this archived trip yet.</div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: '8px' }}>
                    {selectedTripPhotos.slice(0, 8).map(p => (
                      <div
                        key={p.id}
                        title={p.caption || p.fileName}
                        style={{
                          aspectRatio: '4 / 3',
                          borderRadius: '6px',
                          overflow: 'hidden',
                          background: 'var(--paper-warm)',
                          border: '1px solid var(--paper-edge)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        {photoUrls[p.id] ? (
                          <img src={photoUrls[p.id]} alt={p.caption || p.fileName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <ImageIcon size={15} color="var(--ink-soft)" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Reuse Previous Trip as Reference Modal */}
      {cloneSource && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Reuse Historical Trip as Reference" onClick={() => setCloneSource(null)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>Reuse Trip as Reference</h2>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setCloneSource(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: '12.5px', color: 'var(--ink-soft)', marginTop: 0 }}>
              Creates a brand-new independent upcoming trip inspired by <strong>{cloneSource.name}</strong>. The original historical trip, expenses, bookings, and journals are never modified.
            </p>
            <form onSubmit={handleConfirmClone} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px', gap: '10px' }}>
                <div className="field" style={{ margin: 0 }}>
                  <label>New Trip Name *</label>
                  <input type="text" required value={cloneName} onChange={e => setCloneName(e.target.value)} />
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label>Year *</label>
                  <input type="number" required value={cloneYear} onChange={e => setCloneYear(e.target.value)} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field" style={{ margin: 0 }}>
                  <label>New Start Date (optional)</label>
                  <input type="date" value={cloneStart} onChange={e => setCloneStart(e.target.value)} />
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label>New End Date (optional)</label>
                  <input type="date" value={cloneEnd} onChange={e => setCloneEnd(e.target.value)} />
                </div>
              </div>

              <div style={{ padding: '12px', background: 'var(--paper-warm)', borderRadius: '8px', border: '1px solid var(--paper-edge)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>
                  SELECT ELEMENTS TO COPY INTO NEW INDEPENDENT TRIP
                </div>
                {[
                  { checked: copyDestination, set: setCopyDestination, label: 'Destination country & currency defaults' },
                  { checked: copyItinerary, set: setCopyItinerary, label: 'Itinerary structure (reset to fresh idea status, unvisited)' },
                  { checked: copyPacking, set: setCopyPacking, label: 'Packing list (reset to unpacked)' },
                  { checked: copyTasks, set: setCopyTasks, label: 'Preparation tasks (reset to incomplete)' },
                  { checked: copyNotes, set: setCopyNotes, label: 'Useful trip notes & practical references' },
                  { checked: copyPreferredRefs, set: setCopyPreferredRefs, label: 'Preferred hotels & top-rated activities as shortlisted Research' }
                ].map(opt => (
                  <label key={opt.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={opt.checked} onChange={e => opt.set(e.target.checked)} />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setCloneSource(null)}>Cancel</button>
                <button type="submit" className="btn-primary">Create Independent New Trip</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
