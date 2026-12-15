import React, { useState } from 'react';
import { Trip } from '../types';
import { shortDate, countryFlagForTrip } from '../utils/helpers';
import { Search, Map as MapIcon, BookOpen, Luggage, ArrowRight, CheckCircle2 } from 'lucide-react';

interface CrossTripProps {
  trips: Trip[];
  onOpenTrip: (tripId: string, initialTab?: string) => void;
}

export const DiscoverResearchView: React.FC<CrossTripProps> = ({ trips, onOpenTrip }) => {
  const [query, setQuery] = useState('');
  const allItems = trips.flatMap(t =>
    (t.research || []).map(r => ({ trip: t, item: r }))
  ).filter(({ trip, item }) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.sheet.toLowerCase().includes(q) ||
      trip.name.toLowerCase().includes(q) ||
      (item.address || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div>
          <div className="workspace-kicker">Cross-Trip Places & Shortlists</div>
          <h1 className="detail-title">Discover & Research</h1>
          <p className="detail-sub">All researched restaurants, hotels, sights, and shortlisted venues across your trips.</p>
        </div>
      </div>

      <div style={{ marginBottom: '16px', display: 'flex', gap: '10px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 280px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '12px', color: 'var(--ink-soft)' }} />
          <input
            type="text"
            placeholder="Filter researched places across all trips…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            style={{ width: '100%', padding: '8px 12px 8px 32px', fontSize: '13px' }}
          />
        </div>
      </div>

      {allItems.length === 0 ? (
        <div className="empty-state">No research places saved yet across your trips. Open any trip’s Research tab to curate spots.</div>
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {allItems.slice(0, 80).map(({ trip, item }) => (
            <div key={`${trip.id}-${item.id}`} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <strong>{item.name}</strong>
                  <span style={{ fontSize: '11px', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)' }}>{item.sheet} · {item.status}</span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '3px' }}>
                  {trip.name}{item.address ? ` · ${item.address}` : ''}
                </div>
              </div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => onOpenTrip(trip.id, 'research')}>
                Open in {trip.name} <ArrowRight size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const TravelAtlasView: React.FC<CrossTripProps> = ({ trips, onOpenTrip }) => {
  const byCountry = new Map<string, Trip[]>();
  trips.forEach(t => {
    const key = (t.country || 'Unspecified').trim();
    const list = byCountry.get(key) || [];
    list.push(t);
    byCountry.set(key, list);
  });

  const entries = [...byCountry.entries()].sort((a, b) => b[1].length - a[1].length);

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div>
          <div className="workspace-kicker">Destinations & Footprint</div>
          <h1 className="detail-title">Travel Atlas</h1>
          <p className="detail-sub">Countries and destinations recorded across {trips.length} logged trip(s).</p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="empty-state">No destinations logged yet. Add a country to your trips to populate Travel Atlas.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
          {entries.map(([country, list]) => (
            <div key={country} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <strong style={{ fontSize: '17px', fontFamily: 'var(--font-display)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapIcon size={15} /> {countryFlagForTrip(list[0])} {country}
                </strong>
                <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>{list.length} trip{list.length === 1 ? '' : 's'}</span>
              </div>
              <div style={{ display: 'grid', gap: '6px' }}>
                {list.map(t => (
                  <button key={t.id} type="button" className="btn-ghost btn-sm" style={{ justifyContent: 'space-between', width: '100%' }} onClick={() => onOpenTrip(t.id, 'plan')}>
                    <span>{t.name} ({t.year})</span>
                    <ArrowRight size={12} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const JournalMemoriesView: React.FC<CrossTripProps> = ({ trips, onOpenTrip }) => {
  const tripsWithNotesOrVisited = trips.filter(
    t =>
      (t.tripNotes?.entries?.length || 0) > 0 ||
      (t.planItems || []).some(p => p.visited) ||
      Boolean(t.notes?.trim())
  );

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div>
          <div className="workspace-kicker">Field Notes & Visited Reflections</div>
          <h1 className="detail-title">Journal & Memories</h1>
          <p className="detail-sub">Notes, web clips, and visited place reviews recorded across your journeys.</p>
        </div>
      </div>

      {tripsWithNotesOrVisited.length === 0 ? (
        <div className="empty-state">No journal notes or visited reflections recorded yet. Open a trip’s Notes or Visited tab to log memories.</div>
      ) : (
        <div style={{ display: 'grid', gap: '14px' }}>
          {tripsWithNotesOrVisited.map(t => {
            const visitedCount = (t.planItems || []).filter(p => p.visited).length;
            const noteEntries = t.tripNotes?.entries || [];
            return (
              <div key={t.id} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px 18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <BookOpen size={16} />
                    <strong style={{ fontSize: '17px', fontFamily: 'var(--font-display)' }}>{t.name}</strong>
                    <span style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>{t.startDate ? shortDate(t.startDate) : t.year}</span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => onOpenTrip(t.id, 'notes')}>Open Notes</button>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => onOpenTrip(t.id, 'posttrip')}>Visited ({visitedCount})</button>
                  </div>
                </div>
                {noteEntries.slice(0, 3).map(ne => (
                  <p key={ne.id} style={{ margin: '4px 0', fontSize: '13px', color: 'var(--ink-soft)' }}>• {ne.text}</p>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const PackingPrepView: React.FC<CrossTripProps> = ({ trips, onOpenTrip }) => {
  const active = trips.filter(t => t.status !== 'cancelled' && !t.isArchived);

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div>
          <div className="workspace-kicker">Checklists, Luggage & Preparation</div>
          <h1 className="detail-title">Packing & Preparation</h1>
          <p className="detail-sub">Live packing completion status across all upcoming and active trips.</p>
        </div>
      </div>

      {active.length === 0 ? (
        <div className="empty-state">No active trips found.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
          {active.map(t => {
            const total = t.packingList?.length || 0;
            const packed = (t.packingList || []).filter(p => p.packed).length;
            const pct = total > 0 ? Math.round((packed / total) * 100) : 0;
            return (
              <div key={t.id} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Luggage size={15} /> {t.name}
                  </strong>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{packed}/{total}</span>
                </div>
                <div className="readiness-track" style={{ marginBottom: '10px' }}>
                  <span style={{ width: `${pct}%`, display: 'block', height: '100%' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: 'var(--ink-soft)' }}>
                  <span>{total === 0 ? 'Checklist empty' : pct === 100 ? <><CheckCircle2 size={12} style={{ display: 'inline' }} /> All packed</> : `${pct}% ready`}</span>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => onOpenTrip(t.id, 'packing')}>
                    Open Packing <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
