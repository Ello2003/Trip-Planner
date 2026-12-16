import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Plus,
  Search,
  Heart,
  Star,
  Clock,
  Image as ImageIcon,
  Upload,
  Pencil,
  Trash2,
  Sparkles,
  Check,
  ArrowUpRight,
  Tag,
  FileText,
  X,
  MapPin
} from 'lucide-react';
import type { AppState, JournalEntry, MediaAsset, Trip } from '../types';
import type { DashNavTab } from '../utils/uiPrefs';
import {
  buildMemoryTimeline,
  generateGroundedTripRetrospective,
  type GroundedRetrospective
} from '../utils/travelJournal';
import { DOC_MAX_BYTES, getDocBlob, putDocBlob } from '../utils/docStore';
import { uid, formatUserDate, formatUserTime } from '../utils/helpers';

interface TravelJournalTabProps {
  state: AppState;
  onUpdateJournalEntries: (next: JournalEntry[]) => void;
  onUpdateMediaAssets: (next: MediaAsset[]) => void;
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onNavigateWorkspace: (tab: DashNavTab) => void;
  onShowToast: (msg: string) => void;
}

type JournalSubTab = 'entries' | 'timeline' | 'retrospectives';

/** Safe structured markdown-like renderer (no dangerouslySetInnerHTML). */
const StructuredJournalBody: React.FC<{ text: string }> = ({ text }) => {
  const lines = (text || '').split('\n');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13.5px', lineHeight: 1.65, color: 'var(--ink)' }}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} style={{ height: '4px' }} />;
        if (trimmed.startsWith('## ')) {
          return (
            <h4 key={idx} style={{ margin: '6px 0 2px', fontFamily: 'var(--font-display)', fontSize: '16px', color: 'var(--navy)' }}>
              {trimmed.slice(3)}
            </h4>
          );
        }
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={idx}
              style={{
                margin: '4px 0',
                padding: '6px 12px',
                background: 'var(--paper-warm)',
                borderRadius: '6px',
                fontStyle: 'italic',
                color: 'var(--ink-soft)'
              }}
            >
              {trimmed.slice(2)}
            </blockquote>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('• ')) {
          return (
            <div key={idx} style={{ paddingLeft: '14px', position: 'relative' }}>
              <span style={{ position: 'absolute', left: '2px', color: 'var(--brass-dark)' }}>•</span>
              {trimmed.slice(2)}
            </div>
          );
        }
        return <p key={idx} style={{ margin: 0 }}>{line}</p>;
      })}
    </div>
  );
};

export const TravelJournalTab: React.FC<TravelJournalTabProps> = ({
  state,
  onUpdateJournalEntries,
  onUpdateMediaAssets,
  onUpdateTrip,
  onOpenTrip,
  onNavigateWorkspace,
  onShowToast
}) => {
  const defaultLayout = state.settings.journalDefaultLayout || 'cards';
  const showGeoPins = state.settings.journalShowGeoPins !== false;
  const preferredTags = state.settings.journalDefaultCategories || [];
  const privacyPosture = state.settings.journalPrivacyDefault || 'private_local';
  const [subTab, setSubTab] = useState<JournalSubTab>(() => (defaultLayout === 'timeline' ? 'timeline' : 'entries'));
  const [search, setSearch] = useState('');
  const [tripFilter, setTripFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [favouritesOnly, setFavouritesOnly] = useState(false);

  // Entry editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState('');
  const [tripId, setTripId] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [destinationLabel, setDestinationLabel] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>(state.settings.journalDefaultStatus || 'published');
  const [favourite, setFavourite] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [tagsInput, setTagsInput] = useState('');
  const [body, setBody] = useState('');
  const [personalNotes, setPersonalNotes] = useState('');
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [photoCaptionDraft, setPhotoCaptionDraft] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Retrospective workspace state
  const [retroTripId, setRetroTripId] = useState<string>(() => {
    const completed = (state.trips || []).find(t => t.status === 'completed' || t.isArchived);
    return completed?.id || state.trips[0]?.id || '';
  });
  const [retrospective, setRetrospective] = useState<GroundedRetrospective | null>(null);
  const [retroDraftText, setRetroDraftText] = useState('');

  // Media blob URLs cache
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    const created: string[] = [];
    const loadAll = async () => {
      const next: Record<string, string> = {};
      for (const m of (state.mediaAssets || []).slice(0, 60)) {
        const blob = await getDocBlob(m.blobId);
        if (blob && active) {
          const url = URL.createObjectURL(blob);
          created.push(url);
          next[m.id] = url;
        }
      }
      if (active) setBlobUrls(next);
    };
    loadAll();
    return () => {
      active = false;
      created.forEach(u => URL.revokeObjectURL(u));
    };
  }, [state.mediaAssets]);

  const timeline = useMemo(() => buildMemoryTimeline(state), [state]);
  const tripMap = useMemo(() => new Map((state.trips || []).map(t => [t.id, t])), [state.trips]);
  const destMap = useMemo(() => new Map((state.destinations || []).map(d => [d.id, d])), [state.destinations]);
  const mediaMap = useMemo(() => new Map((state.mediaAssets || []).map(m => [m.id, m])), [state.mediaAssets]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...(state.journalEntries || [])]
      .filter(entry => {
        if (tripFilter !== 'all' && entry.tripId !== tripFilter) return false;
        if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
        if (favouritesOnly && !entry.favourite) return false;
        if (q) {
          const tName = entry.tripId ? tripMap.get(entry.tripId)?.name || '' : '';
          const dName = entry.destinationId ? destMap.get(entry.destinationId)?.name || '' : entry.destinationLabel || '';
          const hay = `${entry.title} ${entry.body} ${entry.personalNotes || ''} ${entry.tags.join(' ')} ${tName} ${dName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
  }, [state.journalEntries, tripFilter, statusFilter, favouritesOnly, search, tripMap, destMap]);

  const openNewEditor = (prefill?: Partial<JournalEntry>) => {
    setEditingId(null);
    setTitle(prefill?.title || '');
    setDate(prefill?.date || new Date().toISOString().slice(0, 10));
    setTime(prefill?.time || '');
    setTripId(prefill?.tripId || '');
    setDestinationId(prefill?.destinationId || '');
    setDestinationLabel(prefill?.destinationLabel || '');
    setStatus(prefill?.status || state.settings.journalDefaultStatus || 'published');
    setFavourite(Boolean(prefill?.favourite));
    setRating(prefill?.rating ?? null);
    setTagsInput((prefill?.tags || []).join(', '));
    setBody(prefill?.body || '');
    setPersonalNotes(prefill?.personalNotes || '');
    setSelectedPhotoIds(prefill?.photoIds || []);
    setPhotoCaptionDraft('');
    setEditorOpen(true);
  };

  const openEditEditor = (entry: JournalEntry) => {
    setEditingId(entry.id);
    setTitle(entry.title);
    setDate(entry.date);
    setTime(entry.time || '');
    setTripId(entry.tripId || '');
    setDestinationId(entry.destinationId || '');
    setDestinationLabel(entry.destinationLabel || '');
    setStatus(entry.status);
    setFavourite(entry.favourite);
    setRating(entry.rating ?? null);
    setTagsInput((entry.tags || []).join(', '));
    setBody(entry.body);
    setPersonalNotes(entry.personalNotes || '');
    setSelectedPhotoIds(entry.photoIds || []);
    setPhotoCaptionDraft('');
    setEditorOpen(true);
  };

  const handleUploadPhoto = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newAssets: MediaAsset[] = [];
    const newIds: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (file.size > DOC_MAX_BYTES) {
        onShowToast(`"${file.name}" exceeds the 40 MB local IndexedDB limit.`);
        continue;
      }
      const assetId = uid('media');
      const blobId = `media_blob_${assetId}`;
      await putDocBlob(blobId, tripId || 'journal', file.name, file.type || 'image/jpeg', file);
      const asset: MediaAsset = {
        id: assetId,
        blobId,
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        size: file.size,
        caption: photoCaptionDraft.trim() || file.name.replace(/\.[^.]+$/, ''),
        takenDate: date || new Date().toISOString().slice(0, 10),
        tripId: tripId || null,
        destinationId: destinationId || null,
        createdAt: Date.now()
      };
      newAssets.push(asset);
      newIds.push(asset.id);
    }
    if (newAssets.length > 0) {
      onUpdateMediaAssets([...newAssets, ...(state.mediaAssets || [])]);
      setSelectedPhotoIds(prev => Array.from(new Set([...prev, ...newIds])));
      setPhotoCaptionDraft('');
      onShowToast(`Stored ${newAssets.length} photograph${newAssets.length === 1 ? '' : 's'} in local library`);
    }
  };

  const handleSaveEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const now = Date.now();
    const parsedTags = tagsInput
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);
    const chosenDest = destinationId ? destMap.get(destinationId) : undefined;

    if (editingId) {
      const next = (state.journalEntries || []).map(entry =>
        entry.id === editingId
          ? {
              ...entry,
              title: title.trim(),
              date: date || entry.date,
              time: time.trim() || null,
              tripId: tripId || null,
              destinationId: destinationId || null,
              destinationLabel: chosenDest?.name || destinationLabel.trim() || undefined,
              status,
              favourite,
              rating,
              tags: parsedTags,
              body,
              personalNotes: personalNotes.trim() || undefined,
              photoIds: selectedPhotoIds,
              updatedAt: now
            }
          : entry
      );
      onUpdateJournalEntries(next);
      onShowToast('Journal entry updated');
    } else {
      const created: JournalEntry = {
        id: uid('jrn'),
        title: title.trim(),
        date: date || new Date().toISOString().slice(0, 10),
        time: time.trim() || null,
        tripId: tripId || null,
        destinationId: destinationId || null,
        destinationLabel: chosenDest?.name || destinationLabel.trim() || undefined,
        status,
        favourite,
        rating,
        tags: parsedTags,
        body,
        personalNotes: personalNotes.trim() || undefined,
        photoIds: selectedPhotoIds,
        createdAt: now,
        updatedAt: now
      };
      onUpdateJournalEntries([created, ...(state.journalEntries || [])]);
      onShowToast(status === 'draft' ? 'Saved journal draft' : 'Published journal entry');
    }
    setEditorOpen(false);
  };

  const handleDeleteEntry = (entry: JournalEntry) => {
    if (!window.confirm(`Delete journal entry "${entry.title}"? Attached photos remain safely in your Media Library.`)) {
      return;
    }
    onUpdateJournalEntries((state.journalEntries || []).filter(j => j.id !== entry.id));
    onShowToast('Journal entry deleted');
  };

  const appendFormatting = (snippet: string) => {
    setBody(prev => (prev ? `${prev}\n${snippet}` : snippet));
  };

  const handleGenerateRetrospective = () => {
    const trip = state.trips.find(t => t.id === retroTripId);
    if (!trip) return;
    const generated = generateGroundedTripRetrospective(trip, state);
    setRetrospective(generated);
    setRetroDraftText(generated.synthesisedNarrative);
    onShowToast(`Generated grounded retrospective for ${trip.name}`);
  };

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
            FIELD NOTES, PHOTOGRAPHS &amp; GROUNDED RETROSPECTIVES
          </p>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '28px', color: 'var(--ink)' }}>
            Journal &amp; Memories
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: 'var(--ink-soft)', maxWidth: '660px' }}>
            Record draft or published travel entries linked to trips, destinations, and local IndexedDB photographs—or review your chronological Memory Timeline and factual Trip Retrospectives.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn-primary btn-sm" onClick={() => openNewEditor()}>
            <Plus size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
            New Journal Entry
          </button>
        </div>
      </section>

      {/* Sub-Tabs */}
      <div className="tab-bar" role="tablist" aria-label="Journal and Memories views">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'entries'}
          className={`tab-btn ${subTab === 'entries' ? 'active' : ''}`}
          onClick={() => setSubTab('entries')}
        >
          Journal Entries ({(state.journalEntries || []).length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'timeline'}
          className={`tab-btn ${subTab === 'timeline' ? 'active' : ''}`}
          onClick={() => setSubTab('timeline')}
        >
          Memory Timeline ({timeline.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'retrospectives'}
          className={`tab-btn ${subTab === 'retrospectives' ? 'active' : ''}`}
          onClick={() => setSubTab('retrospectives')}
        >
          Trip Retrospectives
        </button>
      </div>

      {/* TAB 1: JOURNAL ENTRIES */}
      {subTab === 'entries' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-soft)' }} />
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search titles, stories, tags, trips…"
                style={{ width: '100%', paddingLeft: '32px' }}
              />
            </div>
            <select value={tripFilter} onChange={e => setTripFilter(e.target.value)} aria-label="Filter by trip">
              <option value="all">All trips</option>
              {(state.trips || []).map(t => (
                <option key={t.id} value={t.id}>{t.name} ({t.year})</option>
              ))}
            </select>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as typeof statusFilter)} aria-label="Filter by status">
              <option value="all">Published &amp; Drafts</option>
              <option value="published">Published only</option>
              <option value="draft">Drafts only</option>
            </select>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', cursor: 'pointer', color: 'var(--ink-soft)' }}>
              <input type="checkbox" checked={favouritesOnly} onChange={e => setFavouritesOnly(e.target.checked)} />
              Favourites only
            </label>
          </div>

          {filteredEntries.length === 0 ? (
            <div style={{ padding: '40px 20px', textAlign: 'center', background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px' }}>
              <BookOpen size={24} style={{ color: 'var(--ink-soft)', marginBottom: '8px' }} />
              <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--ink)' }}>No journal entries yet</div>
              <p style={{ fontSize: '13px', color: 'var(--ink-soft)', maxWidth: '420px', margin: '6px auto 14px' }}>
                Capture trip reflections, dining notes, and local photographs linked to your journeys and Travel Atlas destinations.
              </p>
              <button type="button" className="btn-primary btn-sm" onClick={() => openNewEditor()}>
                Write First Entry
              </button>
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: defaultLayout === 'compact_list' ? '1fr' : 'repeat(auto-fit, minmax(340px, 1fr))',
                gap: defaultLayout === 'compact_list' ? '10px' : '16px'
              }}
            >
              {filteredEntries.map(entry => {
                const linkedTrip = entry.tripId ? tripMap.get(entry.tripId) : undefined;
                const linkedDest = entry.destinationId ? destMap.get(entry.destinationId) : undefined;
                const attachedPhotos = (entry.photoIds || [])
                  .map(pid => mediaMap.get(pid))
                  .filter((m): m is MediaAsset => Boolean(m));

                return (
                  <article
                    key={entry.id}
                    style={{
                      background: 'var(--paper)',
                      border: '1px solid var(--paper-edge)',
                      borderRadius: '10px',
                      padding: defaultLayout === 'compact_list' ? '12px 16px' : '18px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: defaultLayout === 'compact_list' ? '8px' : '12px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>
                          <span>
                            {formatUserDate(entry.date, state.settings)}
                            {entry.time ? ` · ${formatUserTime(entry.time, state.settings)}` : ''}
                          </span>
                          <span style={{ color: entry.status === 'draft' ? '#8A6320' : '#256B54', fontWeight: 600 }}>
                            {entry.status.toUpperCase()}
                          </span>
                          <span>{privacyPosture === 'shareable' ? 'SHAREABLE' : 'PRIVATE'}</span>
                          {entry.rating != null && <span>★ {entry.rating}/5</span>}
                        </div>
                        <h3 style={{ margin: '4px 0 0', fontFamily: 'var(--font-display)', fontSize: '19px', color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {entry.title}
                          {entry.favourite && <Heart size={14} fill="#9C7A3C" color="#9C7A3C" />}
                        </h3>
                        {(linkedTrip || (showGeoPins && (linkedDest || entry.destinationLabel))) && (
                          <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '3px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            {linkedTrip && (
                              <button
                                type="button"
                                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--navy)', textDecoration: 'underline', cursor: 'pointer', fontSize: '12px' }}
                                onClick={() => onOpenTrip(linkedTrip.id, 'notes')}
                              >
                                {linkedTrip.name}
                              </button>
                            )}
                            {showGeoPins && (linkedDest || entry.destinationLabel) && (
                              <button
                                type="button"
                                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--brass-dark)', textDecoration: 'underline', cursor: 'pointer', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                                onClick={() => onNavigateWorkspace('atlas')}
                              >
                                <MapPin size={11} strokeWidth={1.75} />
                                <span>{linkedDest?.name || entry.destinationLabel}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => openEditEditor(entry)} aria-label={`Edit ${entry.title}`}>
                          <Pencil size={13} />
                        </button>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => handleDeleteEntry(entry)} aria-label={`Delete ${entry.title}`}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <StructuredJournalBody text={entry.body} />

                    {entry.personalNotes && (
                      <div style={{ fontSize: '12px', color: 'var(--ink-soft)', background: 'var(--paper-warm)', padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--paper-edge)' }}>
                        <strong>Private note:</strong> {entry.personalNotes}
                      </div>
                    )}

                    {attachedPhotos.length > 0 && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '8px' }}>
                        {attachedPhotos.map(p => (
                          <figure key={p.id} style={{ margin: 0 }}>
                            <div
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
                              {blobUrls[p.id] ? (
                                <img src={blobUrls[p.id]} alt={p.caption || p.fileName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              ) : (
                                <ImageIcon size={16} color="var(--ink-soft)" />
                              )}
                            </div>
                            {p.caption && (
                              <figcaption style={{ fontSize: '10.5px', color: 'var(--ink-soft)', marginTop: '3px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {p.caption}
                              </figcaption>
                            )}
                          </figure>
                        ))}
                      </div>
                    )}

                    {entry.tags.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>
                        <Tag size={11} style={{ marginTop: '2px' }} />
                        {entry.tags.map(tag => (
                          <span key={tag}>#{tag}</span>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: MEMORY TIMELINE */}
      {subTab === 'timeline' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {timeline.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', color: 'var(--ink-soft)' }}>
              Complete a trip, mark visited places, upload photos, or write a journal entry to build your chronological Memory Timeline.
            </div>
          ) : (
            timeline.map(item => (
              <article
                key={item.id}
                style={{
                  background: 'var(--paper)',
                  border: '1px solid var(--paper-edge)',
                  borderRadius: '10px',
                  padding: '15px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                  <div>
                    <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={12} /> {item.date} · {item.subtitle}
                    </div>
                    <h3 style={{ margin: '3px 0 0', fontFamily: 'var(--font-display)', fontSize: '17px', color: 'var(--ink)' }}>
                      {item.title}
                    </h3>
                  </div>
                  {item.tripId ? (
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => onOpenTrip(item.tripId!, item.targetTripTab || 'posttrip')}
                    >
                      Open Trip <ArrowUpRight size={13} style={{ marginLeft: '3px', verticalAlign: '-2px' }} />
                    </button>
                  ) : item.kind === 'journal_entry' ? (
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={() => {
                        const found = (state.journalEntries || []).find(j => j.id === item.sourceId);
                        if (found) openEditEditor(found);
                      }}
                    >
                      Open Entry
                    </button>
                  ) : null}
                </div>
                {item.excerpt && (
                  <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink-soft)', lineHeight: 1.55 }}>{item.excerpt}</p>
                )}
                {item.photoIds.length > 0 && (
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {item.photoIds.slice(0, 4).map(pid => (
                      <div
                        key={pid}
                        style={{
                          width: '88px',
                          height: '66px',
                          borderRadius: '6px',
                          overflow: 'hidden',
                          background: 'var(--paper-warm)',
                          border: '1px solid var(--paper-edge)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        {blobUrls[pid] ? (
                          <img src={blobUrls[pid]} alt="Memory thumbnail" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        ) : (
                          <ImageIcon size={15} color="var(--ink-soft)" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      )}

      {/* TAB 3: GROUNDED TRIP RETROSPECTIVES */}
      {subTab === 'retrospectives' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            style={{
              background: 'var(--paper)',
              border: '1px solid var(--paper-edge)',
              borderRadius: '10px',
              padding: '16px',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              alignItems: 'flex-end'
            }}
          >
            <div className="field" style={{ margin: 0, flex: '1 1 260px' }}>
              <label>Select Trip for Grounded Retrospective</label>
              <select value={retroTripId} onChange={e => setRetroTripId(e.target.value)}>
                <option value="">Choose a trip…</option>
                {(state.trips || []).map(t => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.year} · {t.status})
                  </option>
                ))}
              </select>
            </div>
            <button type="button" className="btn-primary btn-sm" disabled={!retroTripId} onClick={handleGenerateRetrospective}>
              <Sparkles size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
              Generate Grounded Retrospective
            </button>
          </div>

          {retrospective && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '16px' }}>
              {/* Recorded Facts */}
              <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--navy)', fontWeight: 600 }}>
                  RECORDED TRIP FACTS (SOURCE OF TRUTH)
                </div>
                <div style={{ fontSize: '13px', color: 'var(--ink)' }}>
                  <strong>Journey:</strong> {retrospective.tripName} · {retrospective.factualRecord.destination}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--ink)' }}>
                  <strong>Dates:</strong> {retrospective.factualRecord.datesLabel}
                  {retrospective.factualRecord.durationDays ? ` (${retrospective.factualRecord.durationDays} days)` : ''}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--ink)' }}>
                  <strong>Recorded Spend:</strong> {retrospective.factualRecord.actualSpendFormatted} (Budget {retrospective.factualRecord.budgetFormatted})
                </div>
                <div style={{ fontSize: '13px', color: 'var(--ink)' }}>
                  <strong>Visited Places ({retrospective.factualRecord.visitedPlaces.length}):</strong>{' '}
                  {retrospective.factualRecord.visitedPlaces.length > 0
                    ? retrospective.factualRecord.visitedPlaces.join(', ')
                    : 'None marked visited'}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--ink)' }}>
                  <strong>Confirmed Bookings ({retrospective.factualRecord.confirmedBookings.length}):</strong>{' '}
                  {retrospective.factualRecord.confirmedBookings.length > 0
                    ? retrospective.factualRecord.confirmedBookings.join('; ')
                    : 'None linked'}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--ink)' }}>
                  <strong>Journals &amp; Photos:</strong> {retrospective.factualRecord.journalTitles.length} journal(s) · {retrospective.factualRecord.photoCount} photo(s)
                </div>
                {retrospective.missingDataNotes.length > 0 && (
                  <div style={{ fontSize: '12px', color: 'var(--ink-soft)', background: 'var(--paper-warm)', padding: '10px', borderRadius: '6px', border: '1px solid var(--paper-edge)' }}>
                    <strong>Missing data disclosures:</strong>
                    <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                      {retrospective.missingDataNotes.map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Synthesised Narrative Draft */}
              <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--brass-dark)', fontWeight: 600 }}>
                  SYNTHESISED NARRATIVE DRAFT (LOCAL £0 — EDITABLE)
                </div>
                <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--ink-soft)' }}>
                  {retrospective.groundingDisclosure}
                </p>
                <textarea
                  rows={8}
                  value={retroDraftText}
                  onChange={e => setRetroDraftText(e.target.value)}
                  style={{ width: '100%', lineHeight: 1.55 }}
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn-ghost btn-sm"
                    onClick={() => {
                      const trip = state.trips.find(t => t.id === retrospective.tripId);
                      if (!trip) return;
                      onUpdateTrip(
                        { ...trip, archiveRetrospective: retroDraftText, updatedAt: Date.now() },
                        { action: 'trip-retrospective-saved', detail: `Saved archive retrospective for "${trip.name}"` }
                      );
                      onShowToast('Saved retrospective to Trip Archive');
                    }}
                  >
                    <Check size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                    Save to Trip Archive
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => {
                      openNewEditor({
                        title: `${retrospective.tripName} — Retrospective`,
                        date: new Date().toISOString().slice(0, 10),
                        tripId: retrospective.tripId,
                        destinationLabel: retrospective.factualRecord.destination,
                        body: retroDraftText,
                        tags: ['retrospective'],
                        photoIds: retrospective.factualRecord.photoIds.slice(0, 6)
                      });
                    }}
                  >
                    <FileText size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                    Save as Journal Entry
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Journal Entry Editor Modal */}
      {editorOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Journal Entry Editor" onClick={() => setEditorOpen(false)}>
          <div className="modal-box wide" onClick={e => e.stopPropagation()} style={{ maxHeight: '88vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h2 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>
                {editingId ? 'Edit Journal Entry' : 'New Travel Journal Entry'}
              </h2>
              <button type="button" className="btn-ghost btn-sm" onClick={() => setEditorOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleSaveEntry} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field" style={{ margin: 0 }}>
                <label>Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder="e.g. Morning walk through Higashiyama"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                <div className="field" style={{ margin: 0 }}>
                  <label>Date *</label>
                  <input type="date" required value={date} onChange={e => setDate(e.target.value)} />
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label>Time (optional)</label>
                  <input type="time" value={time} onChange={e => setTime(e.target.value)} />
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label>Status</label>
                  <select value={status} onChange={e => setStatus(e.target.value as 'draft' | 'published')}>
                    <option value="published">Published</option>
                    <option value="draft">Draft</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                <div className="field" style={{ margin: 0 }}>
                  <label>Link Trip</label>
                  <select value={tripId} onChange={e => setTripId(e.target.value)}>
                    <option value="">No specific trip</option>
                    {(state.trips || []).map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.year})</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label>Link Saved Destination</label>
                  <select value={destinationId} onChange={e => setDestinationId(e.target.value)}>
                    <option value="">None / Custom label</option>
                    {(state.destinations || []).map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label>Or Destination Label</label>
                  <input
                    type="text"
                    value={destinationLabel}
                    onChange={e => setDestinationLabel(e.target.value)}
                    placeholder="e.g. Kyoto, Japan"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', alignItems: 'center' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={favourite} onChange={e => setFavourite(e.target.checked)} />
                  Mark as Favourite
                </label>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12.5px' }}>
                  <span>Rating:</span>
                  {[1, 2, 3, 4, 5].map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setRating(rating === s ? null : s)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px' }}
                    >
                      <Star size={15} fill={(rating || 0) >= s ? '#9C7A3C' : 'none'} color={(rating || 0) >= s ? '#9C7A3C' : '#9B9488'} />
                    </button>
                  ))}
                </div>
                <div className="field" style={{ margin: 0, flex: '1 1 180px' }}>
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={e => setTagsInput(e.target.value)}
                    placeholder="Tags (comma-separated, e.g. food, architecture)"
                  />
                  {preferredTags.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                      {preferredTags.map(tag => (
                        <button
                          key={tag}
                          type="button"
                          className="btn-ghost btn-sm"
                          style={{ fontSize: '10.5px', padding: '2px 6px' }}
                          onClick={() => {
                            const cur = tagsInput.split(',').map(x => x.trim()).filter(Boolean);
                            if (!cur.includes(tag)) setTagsInput([...cur, tag].join(', '));
                          }}
                        >
                          + {tag}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Formatting toolbar + Body */}
              <div className="field" style={{ margin: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', flexWrap: 'wrap', gap: '6px' }}>
                  <label style={{ margin: 0 }}>Journal Narrative</label>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => appendFormatting('## Section Heading')}>Heading</button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => appendFormatting('> Memorable quote or highlight')}>Quote</button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => appendFormatting('- Highlight item')}>Bullet</button>
                  </div>
                </div>
                <textarea
                  rows={6}
                  value={body}
                  onChange={e => setBody(e.target.value)}
                  placeholder="Write your travel reflection, memorable moments, or field notes…"
                />
              </div>

              <div className="field" style={{ margin: 0 }}>
                <label>Private Personal Notes (optional)</label>
                <input
                  type="text"
                  value={personalNotes}
                  onChange={e => setPersonalNotes(e.target.value)}
                  placeholder="Optional reminder for future visits"
                />
              </div>

              {/* Photo Upload & Reuse Library */}
              <div style={{ padding: '12px', background: 'var(--paper-warm)', borderRadius: '8px', border: '1px solid var(--paper-edge)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <strong style={{ fontSize: '12.5px', color: 'var(--ink)' }}>
                    Photographs ({selectedPhotoIds.length} attached · stored once in IndexedDB)
                  </strong>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="text"
                      value={photoCaptionDraft}
                      onChange={e => setPhotoCaptionDraft(e.target.value)}
                      placeholder="Caption for upload (optional)"
                      style={{ fontSize: '12px', padding: '5px 8px' }}
                    />
                    <button type="button" className="btn-ghost btn-sm" onClick={() => fileInputRef.current?.click()}>
                      <Upload size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                      Upload Photo(s)
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={e => {
                        handleUploadPhoto(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </div>
                </div>

                {(state.mediaAssets || []).length > 0 && (
                  <div>
                    <div style={{ fontSize: '11px', color: 'var(--ink-soft)', marginBottom: '6px' }}>
                      Click any library photo to attach or detach without duplicating files:
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(84px, 1fr))', gap: '6px', maxHeight: '150px', overflowY: 'auto' }}>
                      {(state.mediaAssets || []).map(asset => {
                        const attached = selectedPhotoIds.includes(asset.id);
                        return (
                          <button
                            key={asset.id}
                            type="button"
                            onClick={() =>
                              setSelectedPhotoIds(prev =>
                                prev.includes(asset.id) ? prev.filter(id => id !== asset.id) : [...prev, asset.id]
                              )
                            }
                            style={{
                              padding: '3px',
                              borderRadius: '6px',
                              border: `2px solid ${attached ? 'var(--brass)' : 'var(--paper-edge)'}`,
                              background: attached ? '#F7EFE1' : 'var(--paper)',
                              cursor: 'pointer',
                              textAlign: 'left'
                            }}
                            title={asset.caption || asset.fileName}
                          >
                            <div style={{ aspectRatio: '4 / 3', overflow: 'hidden', borderRadius: '4px', background: '#E8E4DC', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                              {blobUrls[asset.id] ? (
                                <img src={blobUrls[asset.id]} alt={asset.caption || asset.fileName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              ) : (
                                <ImageIcon size={14} color="var(--ink-soft)" />
                              )}
                            </div>
                            <div style={{ fontSize: '9.5px', color: 'var(--ink)', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '3px' }}>
                              {attached && <Check size={10} strokeWidth={2} style={{ flexShrink: 0 }} />}
                              <span>{asset.caption || asset.fileName}</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setEditorOpen(false)}>Cancel</button>
                <button type="submit" className="btn-primary">
                  {editingId ? 'Save Changes' : status === 'draft' ? 'Save Draft' : 'Publish Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
