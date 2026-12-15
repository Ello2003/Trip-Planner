import React, { useEffect, useMemo, useState } from 'react';
import {
  Map as MapIcon,
  Globe,
  MapPin,
  Star,
  Heart,
  Plus,
  Search,
  Compass,
  BookOpen,
  Image as ImageIcon,
  AlertCircle,
  Check,
  Trash2,
  ArrowUpRight,
  Layers
} from 'lucide-react';
import { Map as GoogleMap, AdvancedMarker } from '@vis.gl/react-google-maps';
import type {
  AppState,
  DestinationClassification,
  DestinationProfile,
  DestinationSavedPlace,
  MediaAsset
} from '../types';
import type { DashNavTab } from '../utils/uiPrefs';
import {
  buildTravelAtlas,
  upsertDestinationProfile,
  resolveDestinationCoords,
  type AtlasDestinationNode
} from '../utils/travelAtlas';
import { getGoogleMapsApiKey } from '../utils/mapsHelper';
import { getDocBlob } from '../utils/docStore';
import { uid } from '../utils/helpers';

interface TravelAtlasTabProps {
  state: AppState;
  onUpdateDestinations: (next: DestinationProfile[]) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onNavigateWorkspace: (tab: DashNavTab) => void;
  onShowToast: (msg: string) => void;
}

const CLASSIFICATION_META: Record<
  DestinationClassification,
  { label: string; color: string; bg: string; border: string }
> = {
  visited: { label: 'Visited', color: '#13293D', bg: '#E6ECF2', border: '#13293D' },
  booked: { label: 'Booked Upcoming', color: '#8A6320', bg: '#F7EFE1', border: '#B8874F' },
  planned: { label: 'Planned', color: '#334E68', bg: '#EDF2F7', border: '#627D98' },
  researched: { label: 'Researched', color: '#5A554E', bg: '#F2EFEA', border: '#B5AEA3' }
};

function projectToSvg(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng + 180) / 360) * 1000;
  const y = ((90 - lat) / 180) * 480;
  return {
    x: Math.max(16, Math.min(984, x)),
    y: Math.max(16, Math.min(464, y))
  };
}

/** Isolated Google Maps view — only mounted when APIProvider is active. */
const AtlasGoogleMapView: React.FC<{
  nodes: AtlasDestinationNode[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
}> = ({ nodes, selectedKey, onSelect }) => {
  const plotted = nodes.filter(n => n.lat != null && n.lng != null);
  const selected = plotted.find(n => n.key === selectedKey) || plotted[0];
  const center = selected
    ? { lat: selected.lat!, lng: selected.lng! }
    : { lat: 30, lng: 10 };

  return (
    <div style={{ width: '100%', height: '340px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--paper-edge)' }}>
      <GoogleMap
        defaultCenter={center}
        defaultZoom={2}
        mapId="TRAVEL_ATLAS_MAP"
        gestureHandling="cooperative"
        disableDefaultUI={false}
        style={{ width: '100%', height: '100%' }}
      >
        {plotted.map(node => {
          const meta = CLASSIFICATION_META[node.classification];
          const isSelected = node.key === selectedKey;
          return (
            <AdvancedMarker
              key={node.key}
              position={{ lat: node.lat!, lng: node.lng! }}
              title={`${node.name} (${meta.label})`}
              onClick={() => onSelect(node.key)}
            >
              <div
                style={{
                  width: isSelected ? '18px' : '13px',
                  height: isSelected ? '18px' : '13px',
                  borderRadius: '50%',
                  background: meta.color,
                  border: `2px solid ${isSelected ? '#B8874F' : '#FAF8F4'}`,
                  boxShadow: '0 2px 6px rgba(19,41,61,0.35)',
                  cursor: 'pointer'
                }}
              />
            </AdvancedMarker>
          );
        })}
      </GoogleMap>
    </div>
  );
};

export const TravelAtlasTab: React.FC<TravelAtlasTabProps> = ({
  state,
  onUpdateDestinations,
  onOpenTrip,
  onNavigateWorkspace,
  onShowToast
}) => {
  const atlas = useMemo(() => buildTravelAtlas(state), [state]);
  const hasGoogleMapsKey = Boolean(getGoogleMapsApiKey(state.settings));

  const [mapMode, setMapMode] = useState<'svg' | 'google'>('svg');
  const [filterClass, setFilterClass] = useState<'all' | DestinationClassification | 'favourites'>('all');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showResearched, setShowResearched] = useState<boolean>(
    state.settings.atlasShowResearchedDestinations !== false
  );
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add destination modal state
  const [newCountry, setNewCountry] = useState('');
  const [newCity, setNewCity] = useState('');
  const [newRegion, setNewRegion] = useState('');
  const [newClassification, setNewClassification] = useState<'researched' | 'visited'>('researched');
  const [newNotes, setNewNotes] = useState('');
  const [newFavourite, setNewFavourite] = useState(false);

  // Inspector edit state
  const [editNotes, setEditNotes] = useState('');
  const [editObservations, setEditObservations] = useState('');
  const [newPlaceName, setNewPlaceName] = useState('');
  const [newPlaceCategory, setNewPlaceCategory] = useState('Landmark');
  const [newPlaceNotes, setNewPlaceNotes] = useState('');
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});

  const regions = useMemo(() => {
    const set = new Set<string>();
    atlas.destinations.forEach(d => {
      if (d.region) set.add(d.region);
    });
    return [...set].sort();
  }, [atlas.destinations]);

  const filteredDestinations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return atlas.destinations.filter(d => {
      if (!showResearched && d.classification === 'researched' && filterClass !== 'researched') {
        return false;
      }
      if (filterClass === 'favourites' && !d.favourite) return false;
      if (filterClass !== 'all' && filterClass !== 'favourites' && d.classification !== filterClass) {
        return false;
      }
      if (regionFilter !== 'all' && d.region !== regionFilter) return false;
      if (q) {
        const hay = `${d.name} ${d.country} ${d.city || ''} ${d.region} ${d.notes} ${d.observations}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [atlas.destinations, filterClass, regionFilter, search, showResearched]);

  const selectedNode = useMemo(() => {
    if (selectedKey) {
      const found = atlas.destinations.find(d => d.key === selectedKey);
      if (found) return found;
    }
    return filteredDestinations[0] || atlas.destinations[0] || null;
  }, [atlas.destinations, filteredDestinations, selectedKey]);

  useEffect(() => {
    if (selectedNode) {
      setEditNotes(selectedNode.notes || '');
      setEditObservations(selectedNode.observations || '');
    }
  }, [selectedNode?.key, selectedNode?.notes, selectedNode?.observations]);

  // Load IndexedDB photo previews for selected destination
  useEffect(() => {
    let active = true;
    const createdUrls: string[] = [];
    const loadPhotos = async (photos: MediaAsset[]) => {
      const next: Record<string, string> = {};
      for (const p of photos.slice(0, 8)) {
        const blob = await getDocBlob(p.blobId);
        if (blob && active) {
          const url = URL.createObjectURL(blob);
          createdUrls.push(url);
          next[p.id] = url;
        }
      }
      if (active) setPhotoUrls(next);
    };
    if (selectedNode && selectedNode.photos.length > 0) {
      loadPhotos(selectedNode.photos);
    } else {
      setPhotoUrls({});
    }
    return () => {
      active = false;
      createdUrls.forEach(u => URL.revokeObjectURL(u));
    };
  }, [selectedNode?.key, selectedNode?.photos.length]);

  const saveNodeProfile = (
    node: AtlasDestinationNode,
    patch: Partial<Omit<DestinationProfile, 'id' | 'createdAt' | 'updatedAt'>>
  ) => {
    const existingProfile = node.profile;
    const res = upsertDestinationProfile(state.destinations || [], {
      id: existingProfile?.id,
      name: patch.name ?? existingProfile?.name ?? node.name,
      country: patch.country ?? node.country,
      city: patch.city ?? node.city,
      region: patch.region ?? node.region,
      lat: patch.lat !== undefined ? patch.lat : node.lat,
      lng: patch.lng !== undefined ? patch.lng : node.lng,
      classification: patch.classification ?? existingProfile?.classification ?? node.classification,
      favourite: patch.favourite !== undefined ? patch.favourite : node.favourite,
      rating: patch.rating !== undefined ? patch.rating : node.rating,
      notes: patch.notes !== undefined ? patch.notes : node.notes,
      observations: patch.observations !== undefined ? patch.observations : node.observations,
      savedPlaces: patch.savedPlaces ?? existingProfile?.savedPlaces ?? [],
      photoIds: patch.photoIds ?? existingProfile?.photoIds ?? []
    });
    onUpdateDestinations(res.list);
  };

  const handleAddSavedPlace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedNode || !newPlaceName.trim()) return;
    const existingPlaces = selectedNode.profile?.savedPlaces || [];
    const nextPlace: DestinationSavedPlace = {
      id: uid('dplace'),
      name: newPlaceName.trim(),
      category: newPlaceCategory.trim() || 'Place',
      note: newPlaceNotes.trim() || undefined
    };
    saveNodeProfile(selectedNode, { savedPlaces: [...existingPlaces, nextPlace] });
    setNewPlaceName('');
    setNewPlaceNotes('');
    onShowToast(`Saved "${nextPlace.name}" to ${selectedNode.name}`);
  };

  const handleRemoveSavedPlace = (placeId: string) => {
    if (!selectedNode) return;
    const nextPlaces = (selectedNode.profile?.savedPlaces || []).filter(p => p.id !== placeId);
    saveNodeProfile(selectedNode, { savedPlaces: nextPlaces });
  };

  const handleCreateDestination = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCountry.trim()) return;
    const geo = resolveDestinationCoords(newCountry.trim(), newCity.trim() || undefined);
    const displayName = newCity.trim() ? `${newCity.trim()}, ${newCountry.trim()}` : newCountry.trim();
    const res = upsertDestinationProfile(state.destinations || [], {
      name: displayName,
      country: newCountry.trim(),
      city: newCity.trim() || undefined,
      region: newRegion.trim() || geo.region,
      lat: geo.lat,
      lng: geo.lng,
      classification: newClassification,
      favourite: newFavourite,
      rating: null,
      notes: newNotes.trim(),
      observations: '',
      savedPlaces: [],
      photoIds: []
    });
    onUpdateDestinations(res.list);
    setSelectedKey(`${newCountry.trim().toLowerCase()}::${newCity.trim().toLowerCase()}`);
    setNewCountry('');
    setNewCity('');
    setNewRegion('');
    setNewNotes('');
    setNewFavourite(false);
    setShowAddModal(false);
    onShowToast(`Saved destination profile "${displayName}"`);
  };

  const { stats } = atlas;
  const plottedNodes = filteredDestinations.filter(d => d.lat != null && d.lng != null);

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
            GEOGRAPHIC OVERVIEW &amp; DESTINATION PROFILES
          </p>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '28px', color: 'var(--ink)' }}>
            Travel Atlas
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: 'var(--ink-soft)', maxWidth: '640px' }}>
            Every country and city across your completed history, confirmed bookings, upcoming plans, and research. Planned trips are never counted as completed visits.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {hasGoogleMapsKey && (
            <div style={{ display: 'inline-flex', border: '1px solid var(--paper-edge)', borderRadius: '6px', overflow: 'hidden', background: 'var(--paper)' }}>
              <button
                type="button"
                className="btn-ghost btn-sm"
                style={{
                  border: 'none',
                  borderRadius: 0,
                  background: mapMode === 'svg' ? 'var(--navy)' : 'transparent',
                  color: mapMode === 'svg' ? '#FAF8F4' : 'var(--ink)'
                }}
                onClick={() => setMapMode('svg')}
              >
                <Globe size={13} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
                Atlas Map
              </button>
              <button
                type="button"
                className="btn-ghost btn-sm"
                style={{
                  border: 'none',
                  borderRadius: 0,
                  background: mapMode === 'google' ? 'var(--navy)' : 'transparent',
                  color: mapMode === 'google' ? '#FAF8F4' : 'var(--ink)'
                }}
                onClick={() => setMapMode('google')}
              >
                <MapIcon size={13} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
                Google Maps
              </button>
            </div>
          )}
          <button type="button" className="btn-primary btn-sm" onClick={() => setShowAddModal(true)}>
            <Plus size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
            Add Destination
          </button>
        </div>
      </section>

      {/* Honest Travel Statistics Strip */}
      <section
        aria-label="Travel footprint statistics"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '12px'
        }}
      >
        {[
          { label: 'COUNTRIES VISITED', value: String(stats.countriesVisited), sub: `${stats.countriesPlannedOrBooked} planned / booked` },
          { label: 'CITIES VISITED', value: String(stats.citiesVisited), sub: 'Completed trips only' },
          { label: 'TRIPS COMPLETED', value: String(stats.tripsCompleted), sub: `${stats.tripsUpcoming} upcoming` },
          { label: 'RECORDED TRAVEL DAYS', value: String(stats.totalRecordedTravelDays), sub: stats.completedTripsMissingDates > 0 ? `${stats.completedTripsMissingDates} undated trip(s)` : 'Across completed trips' },
          { label: 'REPEAT DESTINATIONS', value: String(stats.repeatDestinationsCount), sub: '2+ linked trips' },
          { label: 'FAVOURITES', value: String(stats.favouriteDestinationsCount), sub: `${stats.destinationsResearched} researched` }
        ].map(stat => (
          <div
            key={stat.label}
            style={{
              background: 'var(--paper)',
              border: '1px solid var(--paper-edge)',
              borderRadius: '8px',
              padding: '14px 16px'
            }}
          >
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', letterSpacing: '0.08em', color: 'var(--ink-soft)' }}>
              {stat.label}
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 600, color: 'var(--navy)', margin: '4px 0 2px' }}>
              {stat.value}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>{stat.sub}</div>
          </div>
        ))}
      </section>

      {/* Incomplete Data Disclosure */}
      {state.settings.atlasShowIncompleteDataNotices !== false && stats.incompleteDataNotices.length > 0 && (
        <div
          style={{
            background: 'var(--paper-warm)',
            border: '1px solid var(--paper-edge)',
            borderRadius: '8px',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px',
            fontSize: '12px',
            color: 'var(--ink-soft)'
          }}
        >
          <AlertCircle size={15} style={{ color: 'var(--brass-dark)', flexShrink: 0, marginTop: '2px' }} />
          <div>
            <strong style={{ color: 'var(--ink)' }}>Data completeness disclosure:</strong>{' '}
            {stats.incompleteDataNotices.join(' ')}
          </div>
        </div>
      )}

      {/* Interactive Map Section */}
      <section
        style={{
          background: 'var(--paper)',
          border: '1px solid var(--paper-edge)',
          borderRadius: '10px',
          padding: '16px'
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Compass size={16} />
            <strong style={{ fontSize: '14px', color: 'var(--ink)' }}>
              Interactive Destination Map ({plottedNodes.length} plotted)
            </strong>
          </div>
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>
            {(['visited', 'booked', 'planned', 'researched'] as DestinationClassification[]).map(cls => (
              <span key={cls} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <span
                  style={{
                    width: '9px',
                    height: '9px',
                    borderRadius: '50%',
                    background: CLASSIFICATION_META[cls].color,
                    display: 'inline-block'
                  }}
                />
                {CLASSIFICATION_META[cls].label}
              </span>
            ))}
          </div>
        </div>

        {mapMode === 'google' && hasGoogleMapsKey ? (
          <AtlasGoogleMapView
            nodes={plottedNodes}
            selectedKey={selectedNode?.key || null}
            onSelect={setSelectedKey}
          />
        ) : (
          <div
            style={{
              position: 'relative',
              background: '#EFECE5',
              borderRadius: '8px',
              border: '1px solid var(--paper-edge)',
              overflow: 'hidden'
            }}
          >
            <svg
              viewBox="0 0 1000 480"
              role="img"
              aria-label="World Travel Atlas Map"
              style={{ width: '100%', height: 'auto', display: 'block', minHeight: '240px', maxHeight: '360px' }}
            >
              {/* Subtle Cartographic Graticule */}
              {[120, 240, 360].map(y => (
                <line key={`lat-${y}`} x1="0" y1={y} x2="1000" y2={y} stroke="#DCD6CA" strokeWidth="0.8" strokeDasharray="3 4" />
              ))}
              {[200, 400, 500, 600, 800].map(x => (
                <line key={`lng-${x}`} x1={x} y1="0" x2={x} y2="480" stroke="#DCD6CA" strokeWidth="0.8" strokeDasharray="3 4" />
              ))}

              {/* Simplified Editorial Landmass Silhouettes */}
              <g fill="#E2DDD2" stroke="#C9C1B2" strokeWidth="1">
                {/* North America */}
                <path d="M 85 95 L 180 70 L 295 85 L 325 145 L 275 185 L 245 215 L 220 235 L 185 205 L 145 165 L 105 140 Z" />
                {/* South America */}
                <path d="M 260 250 L 325 255 L 365 305 L 335 375 L 300 430 L 275 415 L 265 335 L 245 280 Z" />
                {/* Europe */}
                <path d="M 455 85 L 545 75 L 590 110 L 575 155 L 520 165 L 470 155 L 455 120 Z" />
                {/* Africa */}
                <path d="M 460 175 L 545 170 L 605 225 L 590 315 L 545 380 L 505 350 L 485 275 L 445 230 Z" />
                {/* Asia */}
                <path d="M 575 80 L 760 75 L 860 115 L 890 170 L 820 225 L 745 250 L 680 230 L 615 205 L 580 155 Z" />
                {/* Oceania */}
                <path d="M 790 300 L 885 295 L 915 350 L 875 395 L 800 375 Z" />
                <path d="M 930 370 L 960 365 L 955 410 L 925 405 Z" />
              </g>

              {/* Destination Markers */}
              {plottedNodes.map(node => {
                const { x, y } = projectToSvg(node.lat!, node.lng!);
                const meta = CLASSIFICATION_META[node.classification];
                const isSelected = selectedNode?.key === node.key;
                return (
                  <g
                    key={node.key}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedKey(node.key)}
                  >
                    {isSelected && (
                      <circle cx={x} cy={y} r={14} fill={meta.color} fillOpacity={0.16} stroke="#9C7A3C" strokeWidth={1.5} />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 7.5 : 5.5}
                      fill={meta.color}
                      stroke="#FAF8F4"
                      strokeWidth={1.8}
                    />
                    <title>{`${node.name} — ${meta.label} (${node.trips.length} trip${node.trips.length === 1 ? '' : 's'})`}</title>
                  </g>
                );
              })}
            </svg>
            <div style={{ padding: '8px 12px', fontSize: '11.5px', color: 'var(--ink-soft)', borderTop: '1px solid var(--paper-edge)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <span>Click any destination pin to inspect trips, saved places, notes, journals, and photos.</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>
                {hasGoogleMapsKey ? 'Offline Atlas · Google Maps available above' : 'Zero-cost Offline World Atlas'}
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Filter Bar */}
      <section style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ink-soft)' }} />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Filter countries, cities, notes…"
            style={{ width: '100%', paddingLeft: '32px' }}
          />
        </div>
        <select
          value={filterClass}
          onChange={e => setFilterClass(e.target.value as typeof filterClass)}
          aria-label="Filter by destination status"
          style={{ minWidth: '165px' }}
        >
          <option value="all">All statuses</option>
          <option value="visited">Visited ({atlas.destinations.filter(d => d.classification === 'visited').length})</option>
          <option value="booked">Booked Upcoming ({atlas.destinations.filter(d => d.classification === 'booked').length})</option>
          <option value="planned">Planned ({atlas.destinations.filter(d => d.classification === 'planned').length})</option>
          <option value="researched">Researched ({atlas.destinations.filter(d => d.classification === 'researched').length})</option>
          <option value="favourites">Favourites ({stats.favouriteDestinationsCount})</option>
        </select>
        <select
          value={regionFilter}
          onChange={e => setRegionFilter(e.target.value)}
          aria-label="Filter by region"
          style={{ minWidth: '150px' }}
        >
          <option value="all">All regions</option>
          {regions.map(r => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: 'var(--ink-soft)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={showResearched}
            onChange={e => setShowResearched(e.target.checked)}
          />
          Include researched
        </label>
      </section>

      {/* Main Two-Column Directory & Destination Profile Inspector */}
      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '16px',
          alignItems: 'start'
        }}
      >
        {/* Destination List */}
        <div
          style={{
            background: 'var(--paper)',
            border: '1px solid var(--paper-edge)',
            borderRadius: '10px',
            overflow: 'hidden'
          }}
        >
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)', fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>
            DESTINATIONS ({filteredDestinations.length})
          </div>
          {filteredDestinations.length === 0 ? (
            <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--ink-soft)', fontSize: '13px' }}>
              No destinations match the current filters. Add a destination profile or assign countries to your trips.
            </div>
          ) : (
            <div style={{ maxHeight: '580px', overflowY: 'auto' }}>
              {filteredDestinations.map(node => {
                const meta = CLASSIFICATION_META[node.classification];
                const isSelected = selectedNode?.key === node.key;
                return (
                  <button
                    key={node.key}
                    type="button"
                    onClick={() => setSelectedKey(node.key)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '13px 16px',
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '14px', color: 'var(--ink)' }}>{node.name}</strong>
                        {node.favourite && <Heart size={13} fill="#9C7A3C" color="#9C7A3C" />}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '3px' }}>
                        {node.region}
                        {node.visitCount > 0 ? ` · ${node.visitCount} completed visit${node.visitCount === 1 ? '' : 's'}` : ''}
                        {node.upcomingTrips.length > 0 ? ` · ${node.upcomingTrips.length} upcoming` : ''}
                      </div>
                      <div style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginTop: '4px' }}>
                        {node.trips.length} trip{node.trips.length === 1 ? '' : 's'} · {node.journalEntries.length} journal · {node.photos.length} photo{node.photos.length === 1 ? '' : 's'}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '10.5px',
                        fontFamily: 'var(--font-mono)',
                        padding: '3px 7px',
                        borderRadius: '4px',
                        background: meta.bg,
                        color: meta.color,
                        border: `1px solid ${meta.border}`,
                        whiteSpace: 'nowrap',
                        flexShrink: 0
                      }}
                    >
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Destination Profile Inspector */}
        <div
          style={{
            background: 'var(--paper)',
            border: '1px solid var(--paper-edge)',
            borderRadius: '10px',
            padding: '18px'
          }}
        >
          {!selectedNode ? (
            <div style={{ padding: '32px 12px', textAlign: 'center', color: 'var(--ink-soft)', fontSize: '13px' }}>
              Select a destination from the map or list to inspect and enrich its profile.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-soft)', letterSpacing: '0.06em' }}>
                    {selectedNode.region.toUpperCase()} · {CLASSIFICATION_META[selectedNode.classification].label.toUpperCase()}
                  </div>
                  <h2 style={{ margin: '3px 0 0', fontFamily: 'var(--font-display)', fontSize: '22px', color: 'var(--ink)' }}>
                    {selectedNode.name}
                  </h2>
                  <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '3px' }}>
                    {selectedNode.lastVisitedYear ? `Last visited ${selectedNode.lastVisitedYear}` : 'No completed visit recorded yet'}
                    {selectedNode.nextPlannedDate ? ` · Next planned ${selectedNode.nextPlannedDate}` : ''}
                    {selectedNode.lat != null && selectedNode.lng != null
                      ? ` · ${selectedNode.lat.toFixed(2)}, ${selectedNode.lng.toFixed(2)}`
                      : ' · Coordinates unset'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => {
                    saveNodeProfile(selectedNode, { favourite: !selectedNode.favourite });
                    onShowToast(selectedNode.favourite ? 'Removed from favourites' : 'Marked as favourite destination');
                  }}
                  title="Toggle favourite destination"
                >
                  <Heart
                    size={14}
                    fill={selectedNode.favourite ? '#9C7A3C' : 'none'}
                    color={selectedNode.favourite ? '#9C7A3C' : 'currentColor'}
                    style={{ marginRight: '5px', verticalAlign: '-2px' }}
                  />
                  {selectedNode.favourite ? 'Favourite' : 'Mark Favourite'}
                </button>
              </div>

              {/* Personal Rating */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'var(--paper-warm)', borderRadius: '6px', border: '1px solid var(--paper-edge)' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--ink)' }}>Personal Destination Rating</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {[1, 2, 3, 4, 5].map(star => {
                    const active = (selectedNode.rating || 0) >= star;
                    return (
                      <button
                        key={star}
                        type="button"
                        aria-label={`Rate ${star} out of 5`}
                        onClick={() => saveNodeProfile(selectedNode, { rating: selectedNode.rating === star ? null : star })}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px' }}
                      >
                        <Star size={16} fill={active ? '#9C7A3C' : 'none'} color={active ? '#9C7A3C' : '#9B9488'} />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Notes & Observations */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className="field" style={{ margin: 0 }}>
                  <label>Personal Notes</label>
                  <textarea
                    rows={2}
                    value={editNotes}
                    onChange={e => setEditNotes(e.target.value)}
                    placeholder="Best neighbourhoods, favourite seasons, transit tips…"
                  />
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label>Travel Observations &amp; Repeat-Visit Reminders</label>
                  <textarea
                    rows={2}
                    value={editObservations}
                    onChange={e => setEditObservations(e.target.value)}
                    placeholder="What worked well, what to do differently next time…"
                  />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    onClick={() => {
                      saveNodeProfile(selectedNode, { notes: editNotes, observations: editObservations });
                      onShowToast(`Saved profile notes for ${selectedNode.name}`);
                    }}
                  >
                    <Check size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                    Save Profile Notes
                  </button>
                </div>
              </div>

              {/* Saved Places */}
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
                <div style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '8px' }}>
                  SAVED PLACES ({selectedNode.profile?.savedPlaces?.length || 0})
                </div>
                {(selectedNode.profile?.savedPlaces || []).length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
                    {(selectedNode.profile?.savedPlaces || []).map(pl => (
                      <div
                        key={pl.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          background: 'var(--paper-warm)',
                          borderRadius: '6px',
                          border: '1px solid var(--paper-edge)',
                          fontSize: '12.5px'
                        }}
                      >
                        <div>
                          <strong>{pl.name}</strong>{' '}
                          <span style={{ fontSize: '11px', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)' }}>({pl.category})</span>
                          {pl.note && <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>{pl.note}</div>}
                        </div>
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          onClick={() => handleRemoveSavedPlace(pl.id)}
                          aria-label={`Remove ${pl.name}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <form onSubmit={handleAddSavedPlace} style={{ display: 'grid', gridTemplateColumns: '1fr 110px auto', gap: '6px' }}>
                  <input
                    type="text"
                    value={newPlaceName}
                    onChange={e => setNewPlaceName(e.target.value)}
                    placeholder="Add saved restaurant, museum, hotel…"
                  />
                  <input
                    type="text"
                    value={newPlaceCategory}
                    onChange={e => setNewPlaceCategory(e.target.value)}
                    placeholder="Category"
                  />
                  <button type="submit" className="btn-ghost btn-sm">Add</button>
                </form>
              </div>

              {/* Linked Trips */}
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '12px' }}>
                <div style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '8px' }}>
                  LINKED TRIPS ({selectedNode.trips.length})
                </div>
                {selectedNode.trips.length === 0 ? (
                  <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>No trips linked to this destination yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {selectedNode.trips.map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onOpenTrip(t.id, 'plan')}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '9px 12px',
                          background: 'var(--paper-warm)',
                          border: '1px solid var(--paper-edge)',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          textAlign: 'left'
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>{t.name}</strong>
                          <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>
                            {t.startDate || t.year} · {t.status}
                          </div>
                        </div>
                        <ArrowUpRight size={14} color="var(--ink-soft)" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Linked Journals & Photos */}
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '12px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <BookOpen size={12} /> JOURNALS ({selectedNode.journalEntries.length})
                  </div>
                  {selectedNode.journalEntries.length === 0 ? (
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>None recorded yet.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {selectedNode.journalEntries.slice(0, 3).map(j => (
                        <button
                          key={j.id}
                          type="button"
                          className="btn-ghost btn-sm"
                          style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                          onClick={() => onNavigateWorkspace('journal')}
                        >
                          {j.title} ({j.date})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <ImageIcon size={12} /> PHOTOS ({selectedNode.photos.length})
                  </div>
                  {selectedNode.photos.length === 0 ? (
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>No photos attached yet.</div>
                  ) : (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '6px' }}>
                      {selectedNode.photos.slice(0, 6).map(p => (
                        <div
                          key={p.id}
                          title={p.caption || p.fileName}
                          style={{
                            aspectRatio: '1',
                            borderRadius: '4px',
                            overflow: 'hidden',
                            background: 'var(--paper-warm)',
                            border: '1px solid var(--paper-edge)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '10px',
                            color: 'var(--ink-soft)'
                          }}
                        >
                          {photoUrls[p.id] ? (
                            <img src={photoUrls[p.id]} alt={p.caption || p.fileName} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                          ) : (
                            <ImageIcon size={14} />
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Bottom Geographic Analytics Strip */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
        <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <MapPin size={13} /> MOST FREQUENTLY VISITED COUNTRIES
          </div>
          {stats.mostVisitedCountries.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--ink-soft)' }}>Record countries on your trips to see visit frequency.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {stats.mostVisitedCountries.map(row => (
                <div key={row.country} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                  <strong style={{ color: 'var(--ink)' }}>{row.country}</strong>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-soft)' }}>
                    {row.completedTrips} completed · {row.totalTrips} total
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Layers size={13} /> GEOGRAPHIC DISTRIBUTION BY REGION
          </div>
          {stats.regionDistribution.length === 0 ? (
            <div style={{ fontSize: '13px', color: 'var(--ink-soft)' }}>No geographic regions recorded yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {stats.regionDistribution.map(row => (
                <div key={row.region} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13px' }}>
                  <strong style={{ color: 'var(--ink)' }}>{row.region}</strong>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-soft)' }}>
                    {row.visitedCount} visited · {row.plannedCount} planned/booked
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Add Destination Modal */}
      {showAddModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Add Destination Profile" onClick={() => setShowAddModal(false)}>
          <div className="modal-box" onClick={e => e.stopPropagation()}>
            <h2 style={{ marginTop: 0, fontFamily: 'var(--font-display)' }}>Add Destination Profile</h2>
            <p style={{ fontSize: '12.5px', color: 'var(--ink-soft)', marginTop: '-6px' }}>
              Destination profiles are stored once and automatically reused across trips, journals, and photos.
            </p>
            <form onSubmit={handleCreateDestination} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field" style={{ margin: 0 }}>
                  <label>Country *</label>
                  <input
                    type="text"
                    required
                    value={newCountry}
                    onChange={e => setNewCountry(e.target.value)}
                    placeholder="e.g. Japan"
                  />
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label>City (optional)</label>
                  <input
                    type="text"
                    value={newCity}
                    onChange={e => setNewCity(e.target.value)}
                    placeholder="e.g. Kyoto"
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div className="field" style={{ margin: 0 }}>
                  <label>Region (auto-detected if blank)</label>
                  <input
                    type="text"
                    value={newRegion}
                    onChange={e => setNewRegion(e.target.value)}
                    placeholder="e.g. Asia"
                  />
                </div>
                <div className="field" style={{ margin: 0 }}>
                  <label>Initial Status</label>
                  <select
                    value={newClassification}
                    onChange={e => setNewClassification(e.target.value as 'researched' | 'visited')}
                  >
                    <option value="researched">Researched / Wishlist</option>
                    <option value="visited">Previously Visited (Historical)</option>
                  </select>
                </div>
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label>Notes</label>
                <textarea
                  rows={3}
                  value={newNotes}
                  onChange={e => setNewNotes(e.target.value)}
                  placeholder="Personal notes, areas to stay, ideas…"
                />
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={newFavourite}
                  onChange={e => setNewFavourite(e.target.checked)}
                />
                Mark as favourite destination
              </label>
              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save Destination</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};
