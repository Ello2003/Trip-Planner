import React, { useMemo, useState } from 'react';
import type {
  AppState,
  EvidenceQuality,
  ResearchCollection,
  ResearchDomain,
  ResearchLibraryItem,
  ResearchLifecycleStatus,
  ResearchSourceRef,
  SavedResearchSearch,
  TravelTask,
  Trip
} from '../types';
import { uid } from '../utils/helpers';
import { sanitizeExternalUrl } from '../utils/security';
import {
  RESEARCH_DOMAINS,
  RESEARCH_DOMAIN_LABELS,
  compareResearchItems,
  getPrimaryTraveller
} from '../utils/personalIntelligence';
import {
  Compass,
  Plus,
  FolderOpen,
  Star,
  Bookmark,
  Scale,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Trash2,
  Edit3,
  ListChecks,
  Globe,
  Info,
  Search
} from 'lucide-react';

interface DiscoverResearchTabProps {
  state: AppState;
  onUpdateCollections: (next: ResearchCollection[]) => void;
  onUpdateItems: (next: ResearchLibraryItem[]) => void;
  onUpdateSavedSearches: (next: SavedResearchSearch[]) => void;
  onPromoteToTripItinerary: (item: ResearchLibraryItem, tripId: string) => void;
  onCreateResearchTask: (task: TravelTask) => void;
  onSaveDestinationProfile: (item: ResearchLibraryItem) => void;
  onSelectTrip: (tripId: string, tab?: string) => void;
  onShowToast: (msg: string) => void;
}

const STATUS_LABELS: Record<ResearchLifecycleStatus, string> = {
  researching: 'Researching',
  shortlisted: 'Shortlisted',
  selected: 'Selected',
  added_to_trip: 'Added to Trip',
  visited: 'Visited',
  archived: 'Archived'
};

const EVIDENCE_LABELS: Record<EvidenceQuality, string> = {
  verified_source: 'Verified Source',
  secondary_source: 'Secondary Source',
  user_note: 'Personal Note',
  unverified: 'Unverified'
};

const splitLines = (raw: string) =>
  raw
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);

const splitCsv = (raw: string) =>
  raw
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

export const DiscoverResearchTab: React.FC<DiscoverResearchTabProps> = ({
  state,
  onUpdateCollections,
  onUpdateItems,
  onUpdateSavedSearches,
  onPromoteToTripItinerary,
  onCreateResearchTask,
  onSaveDestinationProfile,
  onSelectTrip,
  onShowToast
}) => {
  const [subTab, setSubTab] = useState<'library' | 'compare' | 'trip_bridge'>('library');
  const [query, setQuery] = useState('');
  const [domainFilter, setDomainFilter] = useState<ResearchDomain | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ResearchLifecycleStatus | 'all'>('all');
  const [collectionFilter, setCollectionFilter] = useState<string>('all');
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Modals
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<ResearchLibraryItem | null>(null);
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [promoteModalItem, setPromoteModalItem] = useState<ResearchLibraryItem | null>(null);
  const [promoteTripId, setPromoteTripId] = useState('');

  // Collection form
  const [colName, setColName] = useState('');
  const [colFolder, setColFolder] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colTags, setColTags] = useState('');

  // Item form
  const [itemTitle, setItemTitle] = useState('');
  const [itemDomain, setItemDomain] = useState<ResearchDomain>('city');
  const [itemCollectionId, setItemCollectionId] = useState('');
  const [itemFolder, setItemFolder] = useState('');
  const [itemDestLabel, setItemDestLabel] = useState('');
  const [itemDestId, setItemDestId] = useState('');
  const [itemTripId, setItemTripId] = useState('');
  const [itemStatus, setItemStatus] = useState<ResearchLifecycleStatus>('researching');
  const [itemFavourite, setItemFavourite] = useState(false);
  const [itemRating, setItemRating] = useState('');
  const [itemTags, setItemTags] = useState('');
  const [itemLocation, setItemLocation] = useState('');
  const [itemPrice, setItemPrice] = useState('');
  const [itemCurrency, setItemCurrency] = useState(state.settings?.homeCurrency || 'GBP');
  const [itemTravelTime, setItemTravelTime] = useState('');
  const [itemPros, setItemPros] = useState('');
  const [itemCons, setItemCons] = useState('');
  const [itemNotes, setItemNotes] = useState('');
  const [itemSources, setItemSources] = useState<ResearchSourceRef[]>([]);

  // Source draft inside item modal
  const [srcTitle, setSrcTitle] = useState('');
  const [srcUrl, setSrcUrl] = useState('');
  const [srcQuality, setSrcQuality] = useState<EvidenceQuality>('verified_source');
  const [srcConflict, setSrcConflict] = useState(false);
  const [srcVerify, setSrcVerify] = useState(false);

  const primaryTraveller = useMemo(() => getPrimaryTraveller(state), [state]);
  const collections = state.researchCollections || [];
  const items = state.researchItems || [];
  const savedSearches = state.savedResearchSearches || [];
  const activeTrips = useMemo(
    () => (state.trips || []).filter(t => t.status !== 'cancelled' && !t.isArchived),
    [state.trips]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter(it => {
      if (domainFilter !== 'all' && it.domain !== domainFilter) return false;
      if (statusFilter !== 'all' && it.status !== statusFilter) return false;
      if (collectionFilter !== 'all' && it.collectionId !== collectionFilter) return false;
      if (favouritesOnly && !it.favourite) return false;
      if (q) {
        const hay = `${it.title} ${it.destinationLabel || ''} ${it.location || ''} ${it.notes} ${(it.tags || []).join(' ')} ${RESEARCH_DOMAIN_LABELS[it.domain]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, domainFilter, statusFilter, collectionFilter, favouritesOnly, query]);

  const comparisonItems = useMemo(
    () => items.filter(it => compareIds.includes(it.id)),
    [items, compareIds]
  );

  const comparisonRows = useMemo(
    () => compareResearchItems(comparisonItems, primaryTraveller),
    [comparisonItems, primaryTraveller]
  );

  const tripBridgeRows = useMemo(() => {
    const rows: { trip: Trip; item: Trip['research'][number] }[] = [];
    (state.trips || []).forEach(trip => {
      (trip.research || []).forEach(item => {
        if (item.status !== 'dismissed') rows.push({ trip, item });
      });
    });
    return rows;
  }, [state.trips]);

  const openNewItem = (presetDomain: ResearchDomain = 'city') => {
    setEditingItem(null);
    setItemTitle('');
    setItemDomain(presetDomain);
    setItemCollectionId(collectionFilter !== 'all' ? collectionFilter : '');
    setItemFolder('');
    setItemDestLabel('');
    setItemDestId('');
    setItemTripId('');
    setItemStatus('researching');
    setItemFavourite(false);
    setItemRating('');
    setItemTags('');
    setItemLocation('');
    setItemPrice('');
    setItemCurrency(state.settings?.homeCurrency || 'GBP');
    setItemTravelTime('');
    setItemPros('');
    setItemCons('');
    setItemNotes('');
    setItemSources([]);
    setSrcTitle('');
    setSrcUrl('');
    setSrcQuality('verified_source');
    setSrcConflict(false);
    setSrcVerify(false);
    setShowItemModal(true);
  };

  const openEditItem = (it: ResearchLibraryItem) => {
    setEditingItem(it);
    setItemTitle(it.title);
    setItemDomain(it.domain);
    setItemCollectionId(it.collectionId || '');
    setItemFolder(it.folder || '');
    setItemDestLabel(it.destinationLabel || '');
    setItemDestId(it.destinationId || '');
    setItemTripId(it.tripId || '');
    setItemStatus(it.status);
    setItemFavourite(Boolean(it.favourite));
    setItemRating(it.rating != null ? String(it.rating) : '');
    setItemTags((it.tags || []).join(', '));
    setItemLocation(it.location || '');
    setItemPrice(it.priceEstimate != null ? String(it.priceEstimate) : '');
    setItemCurrency(it.currency || state.settings?.homeCurrency || 'GBP');
    setItemTravelTime(it.travelTimeMinutes != null ? String(it.travelTimeMinutes) : '');
    setItemPros((it.pros || []).join('\n'));
    setItemCons((it.cons || []).join('\n'));
    setItemNotes(it.notes || '');
    setItemSources(it.sourceRefs || []);
    setSrcTitle('');
    setSrcUrl('');
    setSrcQuality('verified_source');
    setSrcConflict(false);
    setSrcVerify(false);
    setShowItemModal(true);
  };

  const addSourceRef = () => {
    if (!srcTitle.trim()) return;
    const ref: ResearchSourceRef = {
      id: uid('src'),
      sourceTitle: srcTitle.trim(),
      sourceUrl: srcUrl.trim() || undefined,
      retrievedDate: new Date().toISOString().slice(0, 10),
      evidenceQuality: srcQuality,
      conflictingInfo: srcConflict,
      verificationRequired: srcVerify
    };
    setItemSources(prev => [...prev, ref]);
    setSrcTitle('');
    setSrcUrl('');
    setSrcConflict(false);
    setSrcVerify(false);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemTitle.trim()) {
      onShowToast('Research item title is required.');
      return;
    }
    const record: ResearchLibraryItem = {
      id: editingItem?.id || uid('rlib'),
      collectionId: itemCollectionId || null,
      folder: itemFolder.trim() || undefined,
      domain: itemDomain,
      title: itemTitle.trim(),
      destinationLabel: itemDestLabel.trim() || undefined,
      destinationId: itemDestId || null,
      tripId: itemTripId || null,
      status: itemStatus,
      favourite: itemFavourite,
      rating: itemRating.trim() ? Math.min(5, Math.max(1, Number(itemRating))) : null,
      tags: splitCsv(itemTags),
      notes: itemNotes.trim(),
      location: itemLocation.trim() || undefined,
      priceEstimate: itemPrice.trim() ? Number(itemPrice) : null,
      currency: itemCurrency || 'GBP',
      travelTimeMinutes: itemTravelTime.trim() ? Math.max(0, Number(itemTravelTime)) : null,
      pros: splitLines(itemPros),
      cons: splitLines(itemCons),
      sourceRefs: itemSources,
      photoIds: editingItem?.photoIds || [],
      promotedPlanItemId: editingItem?.promotedPlanItemId || null,
      createdAt: editingItem?.createdAt || Date.now(),
      updatedAt: Date.now()
    };

    const next = editingItem
      ? items.map(it => (it.id === editingItem.id ? record : it))
      : [record, ...items];
    onUpdateItems(next);
    setShowItemModal(false);
    onShowToast(editingItem ? `Updated "${record.title}"` : `Saved "${record.title}" to Discover & Research`);
  };

  const handleSaveCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!colName.trim()) return;
    const col: ResearchCollection = {
      id: uid('rcol'),
      name: colName.trim(),
      folder: colFolder.trim() || undefined,
      description: colDesc.trim() || undefined,
      tags: splitCsv(colTags),
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    onUpdateCollections([col, ...collections]);
    setColName('');
    setColFolder('');
    setColDesc('');
    setColTags('');
    setShowCollectionModal(false);
    onShowToast(`Created research collection "${col.name}"`);
  };

  const handleSaveCurrentSearch = () => {
    const label =
      query.trim() ||
      (domainFilter !== 'all' ? RESEARCH_DOMAIN_LABELS[domainFilter] : '') ||
      (statusFilter !== 'all' ? STATUS_LABELS[statusFilter] : '') ||
      'Filtered View';
    const next: SavedResearchSearch = {
      id: uid('rsch'),
      name: label,
      query: query.trim(),
      domain: domainFilter,
      status: statusFilter,
      collectionId: collectionFilter,
      createdAt: Date.now()
    };
    onUpdateSavedSearches([next, ...savedSearches].slice(0, 12));
    onShowToast(`Saved search "${next.name}"`);
  };

  const applySavedSearch = (s: SavedResearchSearch) => {
    setQuery(s.query || '');
    setDomainFilter(s.domain || 'all');
    setStatusFilter(s.status || 'all');
    setCollectionFilter(s.collectionId || 'all');
  };

  const toggleCompare = (id: string) => {
    setCompareIds(prev => {
      if (prev.includes(id)) return prev.filter(x => x !== id);
      if (prev.length >= 4) {
        onShowToast('Compare up to 4 alternatives at once.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const updateItemStatus = (item: ResearchLibraryItem, status: ResearchLifecycleStatus) => {
    onUpdateItems(items.map(it => (it.id === item.id ? { ...it, status, updatedAt: Date.now() } : it)));
    onShowToast(`Marked "${item.title}" as ${STATUS_LABELS[status]}`);
  };

  const toggleFavourite = (item: ResearchLibraryItem) => {
    onUpdateItems(items.map(it => (it.id === item.id ? { ...it, favourite: !it.favourite, updatedAt: Date.now() } : it)));
  };

  const handleDeleteItem = (item: ResearchLibraryItem) => {
    onUpdateItems(items.filter(it => it.id !== item.id));
    setCompareIds(prev => prev.filter(id => id !== item.id));
    onShowToast(`Deleted "${item.title}"`);
  };

  const handleCreateTaskForItem = (item: ResearchLibraryItem) => {
    const task: TravelTask = {
      id: uid('task'),
      title: `Verify & decide research item: ${item.title}`,
      description: `Research (${RESEARCH_DOMAIN_LABELS[item.domain]} · ${STATUS_LABELS[item.status]}). ${item.notes || 'Confirm details before adding to trip.'}`,
      tripId: item.tripId || null,
      category: 'trip_prep',
      priority: 'medium',
      completed: false,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    onCreateResearchTask(task);
  };

  const handleConfirmPromote = () => {
    if (!promoteModalItem || !promoteTripId) return;
    onPromoteToTripItinerary(promoteModalItem, promoteTripId);
    setPromoteModalItem(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--accent)]">
            Destination Discovery & Structured Research
          </span>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[var(--ink)]">
            Discover & Research
          </h2>
          <p className="mt-0.5 text-sm text-[var(--muted)]">
            Curate destinations, stays, dining, and logistics across 13 domains, track source quality, compare alternatives side by side, and promote shortlisted ideas into trips.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowCollectionModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--paper)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            <FolderOpen className="h-3.5 w-3.5" /> New Collection
          </button>
          <button
            onClick={() => openNewItem('city')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)] hover:opacity-95"
          >
            <Plus className="h-3.5 w-3.5" /> Add Research Item
          </button>
        </div>
      </div>

      {/* Honest Offline / Zero-Fabrication Disclosure */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--cream)]/60 p-3.5 text-xs text-[var(--ink)]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
        <div>
          <strong>Evidence & Offline Research Policy:</strong> Live external web browsing is not enabled in zero-cost mode. Prices, hours, and ratings are never fabricated—record your own verified source URLs and retrieval dates below. Promoting a research item adds an itinerary <strong>Idea</strong> and never creates a confirmed reservation.
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        <button
          onClick={() => setSubTab('library')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
            subTab === 'library'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <Compass className="h-3.5 w-3.5" /> Research Library ({items.length})
        </button>
        <button
          onClick={() => setSubTab('compare')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
            subTab === 'compare'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <Scale className="h-3.5 w-3.5" /> Compare Alternatives ({compareIds.length})
        </button>
        <button
          onClick={() => setSubTab('trip_bridge')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium ${
            subTab === 'trip_bridge'
              ? 'bg-[var(--navy)] text-[var(--paper)]'
              : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)] hover:bg-[var(--cream)]'
          }`}
        >
          <Globe className="h-3.5 w-3.5" /> Per-Trip Research Bridge ({tripBridgeRows.length})
        </button>
      </div>

      {/* SUB-TAB 1: RESEARCH LIBRARY & COLLECTIONS */}
      {subTab === 'library' && (
        <div className="space-y-4">
          {/* Collections strip */}
          {collections.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setCollectionFilter('all')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  collectionFilter === 'all'
                    ? 'bg-[var(--navy)] text-[var(--paper)]'
                    : 'border border-[var(--line)] bg-[var(--paper)] text-[var(--ink)]'
                }`}
              >
                All Collections ({items.length})
              </button>
              {collections.map(col => {
                const count = items.filter(it => it.collectionId === col.id).length;
                return (
                  <div key={col.id} className="inline-flex items-center rounded-lg border border-[var(--line)] bg-[var(--paper)]">
                    <button
                      onClick={() => setCollectionFilter(col.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-l-lg ${
                        collectionFilter === col.id ? 'bg-[var(--navy)] text-[var(--paper)]' : 'text-[var(--ink)] hover:bg-[var(--cream)]'
                      }`}
                    >
                      {col.folder ? `${col.folder} / ` : ''}{col.name} ({count})
                    </button>
                    <button
                      onClick={() => {
                        onUpdateCollections(collections.filter(c => c.id !== col.id));
                        if (collectionFilter === col.id) setCollectionFilter('all');
                      }}
                      className="px-2 py-1.5 text-[var(--muted)] hover:text-red-700"
                      title="Remove collection"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Filter & Search bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--muted)]" />
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search title, destination, tags, or notes…"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 py-1.5 pl-8 pr-3 text-xs text-[var(--ink)]"
              />
            </div>

            <select
              value={domainFilter}
              onChange={e => setDomainFilter(e.target.value as ResearchDomain | 'all')}
              className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-1.5 text-xs text-[var(--ink)]"
            >
              <option value="all">All 13 Domains</option>
              {RESEARCH_DOMAINS.map(d => (
                <option key={d} value={d}>{RESEARCH_DOMAIN_LABELS[d]}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as ResearchLifecycleStatus | 'all')}
              className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-1.5 text-xs text-[var(--ink)]"
            >
              <option value="all">All Lifecycle States</option>
              {(Object.keys(STATUS_LABELS) as ResearchLifecycleStatus[]).map(st => (
                <option key={st} value={st}>{STATUS_LABELS[st]}</option>
              ))}
            </select>

            <button
              onClick={() => setFavouritesOnly(v => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                favouritesOnly
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                  : 'border-[var(--line)] bg-[var(--paper)] text-[var(--muted)]'
              }`}
            >
              <Star className="h-3.5 w-3.5" /> Favourites
            </button>

            <button
              onClick={handleSaveCurrentSearch}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--cream)]/50 px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
            >
              <Bookmark className="h-3.5 w-3.5" /> Save Search
            </button>
          </div>

          {/* Saved Searches Strip */}
          {savedSearches.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono text-[10px] uppercase text-[var(--muted)]">Saved Searches:</span>
              {savedSearches.map(s => (
                <div key={s.id} className="inline-flex items-center rounded-md border border-[var(--line)] bg-[var(--cream)]/50">
                  <button
                    onClick={() => applySavedSearch(s)}
                    className="px-2 py-1 text-[11px] text-[var(--ink)] hover:underline"
                  >
                    {s.name}
                  </button>
                  <button
                    onClick={() => onUpdateSavedSearches(savedSearches.filter(x => x.id !== s.id))}
                    className="px-1.5 py-1 text-[var(--muted)] hover:text-red-700"
                    title="Delete saved search"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Items Grid */}
          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-10 text-center">
              <Compass className="mx-auto h-8 w-8 text-[var(--muted)]" />
              <h3 className="mt-3 font-serif text-lg text-[var(--ink)]">No research items match this filter</h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--muted)]">
                Add destinations, boutique hotels, restaurants, transport logistics, or seasonal notes to start building your reusable Travel Research Library.
              </p>
              <button
                onClick={() => openNewItem('accommodation')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)]"
              >
                <Plus className="h-3.5 w-3.5" /> Add First Research Item
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredItems.map(item => {
                const col = collections.find(c => c.id === item.collectionId);
                const linkedTrip = (state.trips || []).find(t => t.id === item.tripId);
                const isSelectedCompare = compareIds.includes(item.id);
                const hasVerifyFlag = (item.sourceRefs || []).some(s => s.verificationRequired || s.conflictingInfo);

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border bg-[var(--paper)] p-4 shadow-xs space-y-3 ${
                      isSelectedCompare ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/40' : 'border-[var(--line)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-[var(--line)] bg-[var(--cream)] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--ink)]">
                            {RESEARCH_DOMAIN_LABELS[item.domain]}
                          </span>
                          <span className="rounded border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-[var(--accent)]">
                            {STATUS_LABELS[item.status]}
                          </span>
                          {col && (
                            <span className="rounded border border-[var(--line)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)]">
                              {col.name}
                            </span>
                          )}
                          {hasVerifyFlag && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] text-amber-900">
                              <AlertTriangle className="h-2.5 w-2.5" /> Verify
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1.5 font-serif text-lg font-medium text-[var(--ink)]">{item.title}</h3>
                        <p className="text-xs text-[var(--muted)]">
                          {item.destinationLabel || item.location || 'Destination not specified'}
                          {item.priceEstimate != null ? ` · Est. ${item.currency || 'GBP'} ${item.priceEstimate}` : ''}
                          {item.rating != null ? ` · ${item.rating}/5` : ''}
                          {linkedTrip ? ` · Linked: ${linkedTrip.name}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => toggleFavourite(item)}
                          className={`rounded p-1.5 ${
                            item.favourite ? 'text-[var(--accent)]' : 'text-[var(--muted)] hover:bg-[var(--cream)]'
                          }`}
                          title="Toggle favourite"
                        >
                          <Star className={`h-3.5 w-3.5 ${item.favourite ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          onClick={() => openEditItem(item)}
                          className="rounded p-1.5 text-[var(--muted)] hover:bg-[var(--cream)] hover:text-[var(--ink)]"
                          title="Edit research item"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(item)}
                          className="rounded p-1.5 text-[var(--muted)] hover:bg-red-50 hover:text-red-700"
                          title="Delete item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {item.notes && <p className="text-xs text-[var(--ink)] leading-relaxed">{item.notes}</p>}

                    {/* Sources */}
                    {(item.sourceRefs || []).length > 0 && (
                      <div className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 p-2.5 space-y-1">
                        <div className="font-mono text-[10px] uppercase text-[var(--muted)]">
                          Recorded Sources ({item.sourceRefs.length})
                        </div>
                        {item.sourceRefs.map(src => (
                          <div key={src.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5 text-[var(--ink)]">
                              <span className="font-medium">{src.sourceTitle}</span>
                              <span className="font-mono text-[10px] text-[var(--muted)]">
                                ({EVIDENCE_LABELS[src.evidenceQuality]}
                                {src.retrievedDate ? ` · ${src.retrievedDate}` : ''})
                              </span>
                            </div>
                            {(() => {
                              const safeHref = sanitizeExternalUrl(src.sourceUrl);
                              if (!safeHref) return null;
                              return (
                                <a
                                  href={safeHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[var(--accent)] hover:underline"
                                >
                                  Source <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              );
                            })()}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Actions Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={() => toggleCompare(item.id)}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium ${
                            isSelectedCompare
                              ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                              : 'border-[var(--line)] text-[var(--ink)] hover:bg-[var(--cream)]'
                          }`}
                        >
                          <Scale className="h-3 w-3" /> {isSelectedCompare ? 'Comparing' : 'Compare'}
                        </button>

                        {item.status === 'researching' && (
                          <button
                            onClick={() => updateItemStatus(item, 'shortlisted')}
                            className="rounded border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--ink)] hover:bg-[var(--cream)]"
                          >
                            Shortlist
                          </button>
                        )}
                        {item.status === 'shortlisted' && (
                          <button
                            onClick={() => updateItemStatus(item, 'selected')}
                            className="rounded border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--ink)] hover:bg-[var(--cream)]"
                          >
                            Select
                          </button>
                        )}

                        <button
                          onClick={() => {
                            setPromoteModalItem(item);
                            setPromoteTripId(item.tripId || activeTrips[0]?.id || '');
                          }}
                          className="inline-flex items-center gap-1 rounded bg-[var(--navy)] px-2.5 py-1 text-[11px] font-medium text-[var(--paper)] hover:opacity-95"
                        >
                          <ArrowRight className="h-3 w-3" /> Add to Trip
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleCreateTaskForItem(item)}
                          className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--muted)] hover:bg-[var(--cream)] hover:text-[var(--ink)]"
                          title="Create follow-up task"
                        >
                          <ListChecks className="h-3 w-3" /> Task
                        </button>
                        <button
                          onClick={() => onSaveDestinationProfile(item)}
                          className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--muted)] hover:bg-[var(--cream)] hover:text-[var(--ink)]"
                          title="Save as permanent Travel Atlas Destination Profile"
                        >
                          <Globe className="h-3 w-3" /> Save to Atlas
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: COMPARISON WORKSPACE */}
      {subTab === 'compare' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-base font-medium text-[var(--ink)]">
                  Side-by-Side Research Comparison Matrix
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  Select 2 to 4 saved research items to compare price, location, rating, travel time, explicit preference alignment, and pros/cons. Unrecorded attributes are explicitly marked "Not recorded".
                </p>
              </div>
              {compareIds.length > 0 && (
                <button
                  onClick={() => setCompareIds([])}
                  className="rounded border border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted)] hover:bg-[var(--cream)]"
                >
                  Clear Selection
                </button>
              )}
            </div>

            {/* Quick picker chips */}
            {items.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {items.filter(it => it.status !== 'archived').slice(0, 14).map(it => {
                  const active = compareIds.includes(it.id);
                  return (
                    <button
                      key={it.id}
                      onClick={() => toggleCompare(it.id)}
                      className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                        active
                          ? 'border-[var(--navy)] bg-[var(--navy)] text-[var(--paper)]'
                          : 'border-[var(--line)] bg-[var(--cream)]/40 text-[var(--ink)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {it.title} ({RESEARCH_DOMAIN_LABELS[it.domain]})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {comparisonRows.length < 2 ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-10 text-center">
              <Scale className="mx-auto h-8 w-8 text-[var(--muted)]" />
              <h3 className="mt-3 font-serif text-lg text-[var(--ink)]">Select at least 2 items to compare</h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-[var(--muted)]">
                Choose hotels, destinations, restaurants, or excursions above (or click "Compare" on any Research Library card).
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[var(--line)] bg-[var(--paper)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--cream)]/50">
                    <th className="p-3 font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">Attribute</th>
                    {comparisonRows.map(row => (
                      <th key={row.itemId} className="p-3 min-w-[200px]">
                        <div className="font-serif text-sm font-medium text-[var(--ink)]">{row.title}</div>
                        <div className="font-mono text-[10px] uppercase text-[var(--muted)]">
                          {RESEARCH_DOMAIN_LABELS[row.domain]} · {STATUS_LABELS[row.status]}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Price Estimate</td>
                    {comparisonRows.map(r => (
                      <td key={r.itemId} className="p-3 font-mono text-[var(--ink)]">{r.priceDisplay}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Location</td>
                    {comparisonRows.map(r => (
                      <td key={r.itemId} className="p-3 text-[var(--ink)]">{r.locationDisplay}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Rating</td>
                    {comparisonRows.map(r => (
                      <td key={r.itemId} className="p-3 font-mono text-[var(--ink)]">{r.ratingDisplay}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Travel Time</td>
                    {comparisonRows.map(r => (
                      <td key={r.itemId} className="p-3 font-mono text-[var(--ink)]">{r.travelTimeDisplay}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Source Evidence</td>
                    {comparisonRows.map(r => (
                      <td key={r.itemId} className="p-3 text-[var(--ink)]">{r.sourceQualitySummary}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Explicit Preference Match</td>
                    {comparisonRows.map(r => (
                      <td key={r.itemId} className="p-3">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                            r.preferenceMatch.status === 'aligned'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : r.preferenceMatch.status === 'partial'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-[var(--line)] bg-[var(--cream)] text-[var(--muted)]'
                          }`}
                        >
                          {r.preferenceMatch.status}
                        </span>
                        <div className="mt-1 text-[11px] text-[var(--ink)]">{r.preferenceMatch.explanation}</div>
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Pros</td>
                    {comparisonRows.map(r => (
                      <td key={r.itemId} className="p-3 text-[var(--ink)]">
                        {r.pros.length ? r.pros.map((p, i) => <div key={i}>+ {p}</div>) : <span className="text-[var(--muted)]">Not recorded</span>}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Cons</td>
                    {comparisonRows.map(r => (
                      <td key={r.itemId} className="p-3 text-[var(--ink)]">
                        {r.cons.length ? r.cons.map((c, i) => <div key={i}>− {c}</div>) : <span className="text-[var(--muted)]">Not recorded</span>}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Missing Attributes</td>
                    {comparisonRows.map(r => (
                      <td key={r.itemId} className="p-3 text-[11px] text-amber-900">
                        {r.missingFields.length ? r.missingFields.join(', ') : <span className="text-emerald-800">Complete</span>}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-3 font-medium text-[var(--muted)]">Actions</td>
                    {comparisonRows.map(r => {
                      const fullItem = items.find(i => i.id === r.itemId)!;
                      return (
                        <td key={r.itemId} className="p-3">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              onClick={() => updateItemStatus(fullItem, 'selected')}
                              className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--ink)] hover:bg-[var(--cream)]"
                            >
                              <CheckCircle2 className="h-3 w-3" /> Select
                            </button>
                            <button
                              onClick={() => {
                                setPromoteModalItem(fullItem);
                                setPromoteTripId(fullItem.tripId || activeTrips[0]?.id || '');
                              }}
                              className="inline-flex items-center gap-1 rounded bg-[var(--navy)] px-2 py-1 text-[11px] text-[var(--paper)]"
                            >
                              <ArrowRight className="h-3 w-3" /> Add to Trip
                            </button>
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: EXISTING PER-TRIP RESEARCH BRIDGE */}
      {subTab === 'trip_bridge' && (
        <div className="space-y-3">
          <p className="text-xs text-[var(--muted)]">
            Live view of all per-trip Research sheet entries across your trips so nothing recorded inside individual trips is disconnected.
          </p>
          {tripBridgeRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] p-8 text-center text-xs text-[var(--muted)]">
              No per-trip research entries found yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {tripBridgeRows.slice(0, 36).map(({ trip, item }) => (
                <div key={`${trip.id}-${item.id}`} className="rounded-xl border border-[var(--line)] bg-[var(--paper)] p-3.5 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-[var(--muted)]">
                      <span>{item.sheet}</span>
                      <span>{trip.name}</span>
                    </div>
                    <h4 className="mt-1 font-serif text-base font-medium text-[var(--ink)]">{item.name}</h4>
                    {item.address && <p className="text-xs text-[var(--muted)] truncate">{item.address}</p>}
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--line)] pt-2">
                    <button
                      onClick={() => onSelectTrip(trip.id, 'research')}
                      className="text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      Open in Trip →
                    </button>
                    <button
                      onClick={() => {
                        const imported: ResearchLibraryItem = {
                          id: uid('rlib'),
                          domain: item.sheet.toLowerCase().includes('hotel')
                            ? 'accommodation'
                            : item.sheet.toLowerCase().includes('restaurant') || item.sheet.toLowerCase().includes('coffee') || item.sheet.toLowerCase().includes('bar')
                            ? 'restaurant'
                            : 'attraction',
                          title: item.name,
                          destinationLabel: trip.country || trip.name,
                          tripId: trip.id,
                          status: item.status === 'promoted' ? 'added_to_trip' : 'shortlisted',
                          rating: item.priority || null,
                          tags: [item.sheet],
                          notes: item.notes || '',
                          location: item.address || undefined,
                          priceEstimate: item.estCost ?? null,
                          currency: state.settings?.homeCurrency || 'GBP',
                          pros: [],
                          cons: [],
                          sourceRefs: (item.links || []).map(l => ({
                            id: uid('src'),
                            sourceTitle: l.label || 'Saved Link',
                            sourceUrl: l.url,
                            evidenceQuality: 'secondary_source' as EvidenceQuality
                          })),
                          photoIds: [],
                          createdAt: Date.now(),
                          updatedAt: Date.now()
                        };
                        onUpdateItems([imported, ...items]);
                        onShowToast(`Copied "${item.name}" into Discover & Research Library`);
                      }}
                      className="rounded border border-[var(--line)] px-2 py-0.5 text-[11px] text-[var(--ink)] hover:bg-[var(--cream)]"
                    >
                      Save to Library
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* New Collection Modal */}
      {showCollectionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--navy)]/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--paper)] p-6 shadow-2xl">
            <h3 className="font-serif text-xl font-medium text-[var(--ink)]">Create Research Collection</h3>
            <form onSubmit={handleSaveCollection} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Collection Name *</label>
                <input
                  required
                  value={colName}
                  onChange={e => setColName(e.target.value)}
                  placeholder="e.g. Kyoto Autumn Shortlist"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Folder (Optional)</label>
                <input
                  value={colFolder}
                  onChange={e => setColFolder(e.target.value)}
                  placeholder="e.g. East Asia"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Tags (comma-separated)</label>
                <input
                  value={colTags}
                  onChange={e => setColTags(e.target.value)}
                  placeholder="autumn, boutique, food"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Description</label>
                <textarea
                  rows={2}
                  value={colDesc}
                  onChange={e => setColDesc(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCollectionModal(false)} className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)]">
                  Create Collection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Research Item Modal */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--navy)]/45 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[var(--line)] bg-[var(--paper)] p-6 shadow-2xl">
            <h3 className="font-serif text-xl font-medium text-[var(--ink)]">
              {editingItem ? `Edit "${editingItem.title}"` : 'Add Discover & Research Item'}
            </h3>
            <form onSubmit={handleSaveItem} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Title *</label>
                  <input
                    required
                    value={itemTitle}
                    onChange={e => setItemTitle(e.target.value)}
                    placeholder="e.g. Hotel The Mitsui Kyoto"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Research Domain</label>
                  <select
                    value={itemDomain}
                    onChange={e => setItemDomain(e.target.value as ResearchDomain)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  >
                    {RESEARCH_DOMAINS.map(d => (
                      <option key={d} value={d}>{RESEARCH_DOMAIN_LABELS[d]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Lifecycle Status</label>
                  <select
                    value={itemStatus}
                    onChange={e => setItemStatus(e.target.value as ResearchLifecycleStatus)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  >
                    {(Object.keys(STATUS_LABELS) as ResearchLifecycleStatus[]).map(st => (
                      <option key={st} value={st}>{STATUS_LABELS[st]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Collection</label>
                  <select
                    value={itemCollectionId}
                    onChange={e => setItemCollectionId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  >
                    <option value="">No collection</option>
                    {collections.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Link to Trip</label>
                  <select
                    value={itemTripId}
                    onChange={e => setItemTripId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  >
                    <option value="">Unlinked / Future inspiration</option>
                    {activeTrips.map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.year})</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Destination / Country</label>
                  <input
                    value={itemDestLabel}
                    onChange={e => setItemDestLabel(e.target.value)}
                    placeholder="e.g. Kyoto, Japan"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Location / Neighbourhood</label>
                  <input
                    value={itemLocation}
                    onChange={e => setItemLocation(e.target.value)}
                    placeholder="e.g. Nakagyo Ward"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Tags</label>
                  <input
                    value={itemTags}
                    onChange={e => setItemTags(e.target.value)}
                    placeholder="boutique, walkable, quiet"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Est. Price</label>
                  <input
                    type="number"
                    step="0.01"
                    value={itemPrice}
                    onChange={e => setItemPrice(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Currency</label>
                  <input
                    value={itemCurrency}
                    onChange={e => setItemCurrency(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Travel Time (min)</label>
                  <input
                    type="number"
                    min={0}
                    value={itemTravelTime}
                    onChange={e => setItemTravelTime(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Personal Rating (1–5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    step="0.5"
                    value={itemRating}
                    onChange={e => setItemRating(e.target.value)}
                    placeholder="1–5"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Pros (one per line)</label>
                  <textarea
                    rows={2}
                    value={itemPros}
                    onChange={e => setItemPros(e.target.value)}
                    placeholder="Direct metro access&#10;Quiet courtyard rooms"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Cons (one per line)</label>
                  <textarea
                    rows={2}
                    value={itemCons}
                    onChange={e => setItemCons(e.target.value)}
                    placeholder="Higher weekend rate"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Research Notes</label>
                <textarea
                  rows={2}
                  value={itemNotes}
                  onChange={e => setItemNotes(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2"
                />
              </div>

              {/* Source References Builder */}
              <div className="rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 p-3 space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">
                  Evidence & Source References ({itemSources.length})
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <input
                    value={srcTitle}
                    onChange={e => setSrcTitle(e.target.value)}
                    placeholder="Source title (e.g. Official Hotel Site)"
                    className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1.5"
                  />
                  <input
                    value={srcUrl}
                    onChange={e => setSrcUrl(e.target.value)}
                    placeholder="https://… (optional)"
                    className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1.5"
                  />
                  <select
                    value={srcQuality}
                    onChange={e => setSrcQuality(e.target.value as EvidenceQuality)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1.5"
                  >
                    {(Object.keys(EVIDENCE_LABELS) as EvidenceQuality[]).map(q => (
                      <option key={q} value={q}>{EVIDENCE_LABELS[q]}</option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3 text-[11px]">
                    <label className="flex items-center gap-1">
                      <input type="checkbox" checked={srcConflict} onChange={e => setSrcConflict(e.target.checked)} />
                      Conflicting info
                    </label>
                    <label className="flex items-center gap-1">
                      <input type="checkbox" checked={srcVerify} onChange={e => setSrcVerify(e.target.checked)} />
                      Needs verification
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={addSourceRef}
                    className="rounded border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                  >
                    + Add Source
                  </button>
                </div>
                {itemSources.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {itemSources.map(s => (
                      <div key={s.id} className="flex items-center justify-between rounded border border-[var(--line)] bg-[var(--paper)] px-2.5 py-1 text-[11px]">
                        <span>
                          <strong>{s.sourceTitle}</strong> ({EVIDENCE_LABELS[s.evidenceQuality]})
                          {s.conflictingInfo ? ' · Conflict' : ''}
                          {s.verificationRequired ? ' · Verify' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => setItemSources(prev => prev.filter(x => x.id !== s.id))}
                          className="text-red-700 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--ink)]">
                <input type="checkbox" checked={itemFavourite} onChange={e => setItemFavourite(e.target.checked)} />
                Mark as Favourite
              </label>

              <div className="flex justify-end gap-2 border-t border-[var(--line)] pt-3">
                <button type="button" onClick={() => setShowItemModal(false)} className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs">
                  Cancel
                </button>
                <button type="submit" className="rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)]">
                  Save Research Item
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Promote Research Item to Trip Itinerary Modal */}
      {promoteModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--navy)]/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--paper)] p-6 shadow-2xl space-y-4">
            <h3 className="font-serif text-lg font-medium text-[var(--ink)]">
              Add "{promoteModalItem.title}" to Trip Itinerary
            </h3>
            <p className="text-xs text-[var(--muted)]">
              This adds the place to your selected trip&apos;s Itinerary as an <strong>Idea</strong> and updates the research item status to <strong>Added to Trip</strong>. It will <strong>not</strong> create a confirmed reservation.
            </p>
            <div>
              <label className="mb-1 block font-mono text-[10px] uppercase text-[var(--muted)]">Select Trip</label>
              <select
                value={promoteTripId}
                onChange={e => setPromoteTripId(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--cream)]/40 px-2.5 py-2 text-xs"
              >
                <option value="">Choose a trip…</option>
                {activeTrips.map(t => (
                  <option key={t.id} value={t.id}>{t.name} ({t.year})</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPromoteModalItem(null)}
                className="rounded-lg border border-[var(--line)] px-4 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                disabled={!promoteTripId}
                onClick={handleConfirmPromote}
                className="rounded-lg bg-[var(--navy)] px-4 py-2 text-xs font-medium text-[var(--paper)] disabled:opacity-40"
              >
                Add as Itinerary Idea
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
