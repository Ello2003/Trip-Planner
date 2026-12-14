import React, { useState, useMemo } from 'react';
import {
  FlightSegment,
  ReservationItem,
  TransportSegment,
  TravellerProfile,
  Trip
} from '../types';
import { buildMasterItineraryTimeline } from '../utils/masterItinerary';
import { Calendar, Clock, AlertTriangle, MapPin, Plane, Hotel, Train, Ticket, FileText, Users } from 'lucide-react';

interface MasterItineraryTabProps {
  trips: Trip[];
  reservations: ReservationItem[];
  flights?: FlightSegment[];
  transports?: TransportSegment[];
  travellers?: TravellerProfile[];
}

export const MasterItineraryTab: React.FC<MasterItineraryTabProps> = ({
  trips,
  reservations,
  flights = [],
  transports = [],
  travellers = []
}) => {
  const [selectedTripFilter, setSelectedTripFilter] = useState<string>('all');
  const [sectionFilter, setSectionFilter] = useState<'all' | 'flight' | 'accommodation' | 'transport' | 'activity'>('all');

  const timeline = useMemo(
    () => buildMasterItineraryTimeline(trips, reservations, flights, transports, travellers),
    [trips, reservations, flights, transports, travellers]
  );

  const filtered = timeline.filter(item => {
    if (selectedTripFilter !== 'all' && item.tripId !== selectedTripFilter) return false;
    if (sectionFilter !== 'all' && item.sectionGroup !== sectionFilter) return false;
    return true;
  });

  const getCategoryIcon = (cat: string, group: string) => {
    if (group === 'flight' || cat === 'air') return <Plane size={16} />;
    if (group === 'accommodation' || cat === 'accommodation') return <Hotel size={16} />;
    if (group === 'transport' || cat === 'transport') return <Train size={16} />;
    if (group === 'activity' || cat === 'activity') return <Ticket size={16} />;
    return <FileText size={16} />;
  };

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="workspace-kicker">Unified Journey Chronicle</div>
            <h1 className="detail-title">Master Travel Itinerary</h1>
            <p className="detail-sub">
              Chronological sequence of flights, hotel stays, ground transfers, bookings, and scheduled itinerary activities with overlap and buffer checks.
            </p>
          </div>
          <select
            value={selectedTripFilter}
            onChange={e => setSelectedTripFilter(e.target.value)}
            style={{ padding: '8px 12px', fontSize: '12px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.28)', background: 'rgba(255,255,255,0.12)', color: '#fff' }}
          >
            <option value="all" style={{ color: '#111' }}>All Trips Chronicle</option>
            {trips.map(t => (
              <option key={t.id} value={t.id} style={{ color: '#111' }}>{t.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Switcher */}
      <div className="tab-bar" style={{ marginBottom: '20px' }}>
        {[
          { id: 'all', label: `Full Timeline (${timeline.filter(i => selectedTripFilter === 'all' || i.tripId === selectedTripFilter).length})` },
          { id: 'flight', label: 'Flights' },
          { id: 'accommodation', label: 'Accommodation' },
          { id: 'transport', label: 'Transport' },
          { id: 'activity', label: 'Activities' }
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            className={`tab-btn ${sectionFilter === tab.id ? 'active' : ''}`}
            onClick={() => setSectionFilter(tab.id as any)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Timeline List */}
      <div style={{ position: 'relative', paddingLeft: '24px', borderLeft: '2px solid var(--paper-edge)', marginLeft: '12px' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: '40px 20px', color: 'var(--ink-soft)' }}>
            <Calendar size={28} style={{ opacity: 0.4, marginBottom: '8px' }} />
            <p>No journey events, flights, transport, or reservations scheduled for this filter.</p>
          </div>
        ) : (
          filtered.map((item, idx) => (
            <div key={`${item.id}-${idx}`} style={{ position: 'relative', marginBottom: '18px' }}>
              <div style={{
                position: 'absolute',
                left: '-31px',
                top: '6px',
                width: '12px',
                height: '12px',
                borderRadius: '50%',
                background: item.warnings.length > 0 ? 'var(--red)' : 'var(--brass)',
                border: '2px solid var(--paper)'
              }} />

              <div style={{
                background: 'var(--paper-raised)',
                border: '1px solid var(--paper-edge)',
                borderRadius: '10px',
                padding: '16px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', flexWrap: 'wrap' }}>
                    <Clock size={13} /> {item.startDate} at {item.startTime}
                    {item.endTime && ` → ${item.endDate !== item.startDate ? `${item.endDate} ` : ''}${item.endTime}`}
                    <span style={{ background: 'rgba(0,0,0,0.05)', padding: '2px 6px', borderRadius: '4px', textTransform: 'uppercase' }}>
                      {item.tripName}
                    </span>
                    {item.bookingReference && (
                      <span>Ref: {item.bookingReference}</span>
                    )}
                  </div>
                  {item.cost != null && (
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{item.currency} {item.cost.toFixed(2)}</div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '15px', fontWeight: 650, marginBottom: '4px' }}>
                  {getCategoryIcon(item.category, item.sectionGroup)}
                  <span>{item.title}</span>
                </div>

                {item.subtitle && (
                  <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginBottom: '4px', textTransform: 'capitalize' }}>
                    {item.subtitle}
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', fontSize: '12px', color: 'var(--ink-soft)' }}>
                  {item.location && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <MapPin size={13} /> {item.location}
                    </span>
                  )}
                  {item.travellerNames.length > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Users size={13} /> {item.travellerNames.join(', ')}
                    </span>
                  )}
                </div>

                {item.warnings.length > 0 && (
                  <div style={{ marginTop: '10px', padding: '8px 12px', borderRadius: '6px', background: '#fef7e0', border: '1px solid #fce8b2', fontSize: '12px', color: '#9a5800', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertTriangle size={15} />
                    <div>
                      {item.warnings.map((w, wi) => (
                        <div key={wi}>{w}</div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
