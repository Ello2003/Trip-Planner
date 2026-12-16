import React, { useState, useMemo } from 'react';
import {
  FlightSegment,
  FlightStatus,
  ReservationItem,
  Settings,
  TransportMode,
  TransportSegment,
  TravellerProfile,
  Trip
} from '../types';
import { uid, formatUserDate, formatUserTime } from '../utils/helpers';
import {
  analyzeFlightConnections,
  buildMultimodalMovements,
  ManualFlightStatusBoundary
} from '../utils/flightTransport';
import { resolveTripSettings } from '../utils/settingsRegistry';
import { formatCurrencyAmount } from '../utils/currency';
import {
  PlaneTakeoff,
  Train,
  AlertTriangle,
  Plus,
  Clock,
  GitBranch,
  Trash2,
  CheckCircle2,
  Info,
  Edit3
} from 'lucide-react';

interface FlightsTransportTabProps {
  trips: Trip[];
  reservations: ReservationItem[];
  flights: FlightSegment[];
  transports: TransportSegment[];
  travellers: TravellerProfile[];
  settings?: Settings;
  onUpdateFlights: (next: FlightSegment[]) => void;
  onUpdateTransports: (next: TransportSegment[]) => void;
  onShowToast: (msg: string) => void;
}

const FLIGHT_STATUS_LABELS: Record<FlightStatus, string> = {
  scheduled: 'Scheduled',
  check_in_available: 'Check-in Open',
  check_in_completed: 'Checked In',
  boarding: 'Boarding',
  departed: 'Departed',
  delayed: 'Delayed',
  cancelled: 'Cancelled',
  landed: 'Landed',
  arrived: 'Arrived'
};

const TRANSPORT_MODES: { value: TransportMode; label: string }[] = [
  { value: 'rail', label: 'Rail' },
  { value: 'high_speed_rail', label: 'High-Speed Rail' },
  { value: 'sleeper_train', label: 'Sleeper Train' },
  { value: 'bus', label: 'Bus' },
  { value: 'coach', label: 'Coach' },
  { value: 'car_hire', label: 'Car Hire' },
  { value: 'taxi', label: 'Taxi' },
  { value: 'private_transfer', label: 'Private Transfer' },
  { value: 'ferry', label: 'Ferry' },
  { value: 'cruise', label: 'Cruise' },
  { value: 'other', label: 'Other' }
];

export const FlightsTransportTab: React.FC<FlightsTransportTabProps> = ({
  trips,
  reservations,
  flights,
  transports,
  travellers,
  settings,
  onUpdateFlights,
  onUpdateTransports,
  onShowToast
}) => {
  const [subView, setSubView] = useState<'flights' | 'connections' | 'ground' | 'multimodal'>('flights');
  const [tripFilter, setTripFilter] = useState<string>('all');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'upcoming' | 'past'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [showFlightModal, setShowFlightModal] = useState(false);
  const [editingFlight, setEditingFlight] = useState<FlightSegment | null>(null);
  const [showTransportModal, setShowTransportModal] = useState(false);
  const [editingTransport, setEditingTransport] = useState<TransportSegment | null>(null);

  // Flight form fields
  const [fTripId, setFTripId] = useState(trips[0]?.id || '');
  const [fJourneyId, setFJourneyId] = useState('');
  const [fLegOrder, setFLegOrder] = useState(1);
  const [fAirline, setFAirline] = useState('');
  const [fOperatingAirline, setFOperatingAirline] = useState('');
  const [fFlightNumber, setFFlightNumber] = useState('');
  const [fBookingRef, setFBookingRef] = useState('');
  const [fTicketNumber, setFTicketNumber] = useState('');
  const [fDepAirport, setFDepAirport] = useState('');
  const [fDepCode, setFDepCode] = useState('');
  const [fArrAirport, setFArrAirport] = useState('');
  const [fArrCode, setFArrCode] = useState('');
  const [fDepTerm, setFDepTerm] = useState('');
  const [fArrTerm, setFArrTerm] = useState('');
  const [fDepGate, setFDepGate] = useState('');
  const [fDepDate, setFDepDate] = useState(new Date().toISOString().slice(0, 10));
  const [fDepTime, setFDepTime] = useState('09:00');
  const [fArrDate, setFArrDate] = useState(new Date().toISOString().slice(0, 10));
  const [fArrTime, setFArrTime] = useState('12:00');
  const [fSeat, setFSeat] = useState('');
  const [fCabin, setFCabin] = useState('Economy');
  const [fBaggage, setFBaggage] = useState('1 checked + 1 cabin');
  const [fCheckInStatus, setFCheckInStatus] = useState<'not_open' | 'open' | 'completed'>('not_open');
  const [fTravellerIds, setFTravellerIds] = useState<string[]>([]);
  const [fNotes, setFNotes] = useState('');

  // Transport form fields
  const [tTripId, setTTripId] = useState(trips[0]?.id || '');
  const [tMode, setTMode] = useState<TransportMode>('rail');
  const [tOperator, setTOperator] = useState('');
  const [tRoute, setTRoute] = useState('');
  const [tDepPoint, setTDepPoint] = useState('');
  const [tArrPoint, setTArrPoint] = useState('');
  const [tDepDate, setTDepDate] = useState(new Date().toISOString().slice(0, 10));
  const [tDepTime, setTDepTime] = useState('10:00');
  const [tArrDate, setTArrDate] = useState(new Date().toISOString().slice(0, 10));
  const [tArrTime, setTArrTime] = useState('12:00');
  const [tSeat, setTSeat] = useState('');
  const [tRef, setTRef] = useState('');
  const [tPickup, setTPickup] = useState('');
  const [tDropoff, setTDropoff] = useState('');
  const [tCollectNote, setTCollectNote] = useState('');
  const [tCost, setTCost] = useState<string>('');
  const [tTravellerIds, setTTravellerIds] = useState<string[]>([]);

  const todayIso = new Date().toISOString().slice(0, 10);

  const openNewFlight = (prefillJourneyId?: string, prefillLegOrder?: number) => {
    setEditingFlight(null);
    setFTripId(trips[0]?.id || '');
    setFJourneyId(prefillJourneyId || uid('jrn'));
    setFLegOrder(prefillLegOrder || 1);
    setFAirline('');
    setFOperatingAirline('');
    setFFlightNumber('');
    setFBookingRef('');
    setFTicketNumber('');
    setFDepAirport('');
    setFDepCode('');
    setFArrAirport('');
    setFArrCode('');
    setFDepTerm('');
    setFArrTerm('');
    setFDepGate('');
    setFDepDate(trips[0]?.startDate || todayIso);
    setFDepTime('09:00');
    setFArrDate(trips[0]?.startDate || todayIso);
    setFArrTime('12:00');
    setFSeat('');
    setFCabin('Economy');
    setFBaggage('1 checked + 1 cabin');
    setFCheckInStatus('not_open');
    setFTravellerIds(travellers[0] ? [travellers[0].id] : []);
    setFNotes('');
    setShowFlightModal(true);
  };

  const openEditFlight = (seg: FlightSegment) => {
    setEditingFlight(seg);
    setFTripId(seg.tripId);
    setFJourneyId(seg.journeyId);
    setFLegOrder(seg.legOrder);
    setFAirline(seg.airline);
    setFOperatingAirline(seg.operatingAirline || '');
    setFFlightNumber(seg.flightNumber);
    setFBookingRef(seg.bookingReference);
    setFTicketNumber(seg.ticketNumber || '');
    setFDepAirport(seg.departureAirport);
    setFDepCode(seg.departureAirportCode);
    setFArrAirport(seg.arrivalAirport);
    setFArrCode(seg.arrivalAirportCode);
    setFDepTerm(seg.departureTerminal || '');
    setFArrTerm(seg.arrivalTerminal || '');
    setFDepGate(seg.departureGate || '');
    setFDepDate(seg.departureDate);
    setFDepTime(seg.departureTime);
    setFArrDate(seg.arrivalDate);
    setFArrTime(seg.arrivalTime);
    setFSeat(seg.seat || '');
    setFCabin(seg.cabinClass || 'Economy');
    setFBaggage(seg.baggageAllowance || '');
    setFCheckInStatus(seg.checkInStatus || 'not_open');
    setFTravellerIds(seg.travellerIds || []);
    setFNotes(seg.notes || '');
    setShowFlightModal(true);
  };

  const handleSaveFlight = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fAirline.trim() || !fFlightNumber.trim() || !fDepCode.trim() || !fArrCode.trim()) {
      onShowToast('Airline, flight number, and airport codes are required');
      return;
    }
    const now = Date.now();
    if (editingFlight) {
      const updated: FlightSegment = {
        ...editingFlight,
        tripId: fTripId,
        journeyId: fJourneyId || editingFlight.journeyId,
        legOrder: Number(fLegOrder) || 1,
        airline: fAirline.trim(),
        operatingAirline: fOperatingAirline.trim() || undefined,
        flightNumber: fFlightNumber.trim().toUpperCase(),
        bookingReference: fBookingRef.trim().toUpperCase(),
        ticketNumber: fTicketNumber.trim() || undefined,
        departureAirport: fDepAirport.trim() || fDepCode.trim().toUpperCase(),
        departureAirportCode: fDepCode.trim().toUpperCase(),
        arrivalAirport: fArrAirport.trim() || fArrCode.trim().toUpperCase(),
        arrivalAirportCode: fArrCode.trim().toUpperCase(),
        departureTerminal: fDepTerm.trim() || undefined,
        arrivalTerminal: fArrTerm.trim() || undefined,
        departureGate: fDepGate.trim() || undefined,
        departureDate: fDepDate,
        departureTime: fDepTime,
        arrivalDate: fArrDate,
        arrivalTime: fArrTime,
        seat: fSeat.trim() || undefined,
        cabinClass: fCabin.trim() || undefined,
        baggageAllowance: fBaggage.trim() || undefined,
        checkInStatus: fCheckInStatus,
        travellerIds: fTravellerIds,
        notes: fNotes.trim() || undefined,
        updatedAt: now
      };
      onUpdateFlights(flights.map(f => (f.id === editingFlight.id ? updated : f)));
      onShowToast('Flight segment updated');
    } else {
      const created: FlightSegment = {
        id: uid('flt'),
        journeyId: fJourneyId || uid('jrn'),
        legOrder: Number(fLegOrder) || 1,
        tripId: fTripId,
        airline: fAirline.trim(),
        operatingAirline: fOperatingAirline.trim() || undefined,
        flightNumber: fFlightNumber.trim().toUpperCase(),
        bookingReference: fBookingRef.trim().toUpperCase() || 'PENDING',
        ticketNumber: fTicketNumber.trim() || undefined,
        departureAirport: fDepAirport.trim() || fDepCode.trim().toUpperCase(),
        departureAirportCode: fDepCode.trim().toUpperCase(),
        arrivalAirport: fArrAirport.trim() || fArrCode.trim().toUpperCase(),
        arrivalAirportCode: fArrCode.trim().toUpperCase(),
        departureTerminal: fDepTerm.trim() || undefined,
        arrivalTerminal: fArrTerm.trim() || undefined,
        departureGate: fDepGate.trim() || undefined,
        departureDate: fDepDate,
        departureTime: fDepTime,
        arrivalDate: fArrDate,
        arrivalTime: fArrTime,
        seat: fSeat.trim() || undefined,
        cabinClass: fCabin.trim() || undefined,
        baggageAllowance: fBaggage.trim() || undefined,
        checkInStatus: fCheckInStatus,
        travellerIds: fTravellerIds,
        status: 'scheduled',
        statusSource: 'manual',
        statusUpdatedAt: now,
        statusHistory: [{ id: uid('fsh'), ts: now, status: 'scheduled', source: 'manual', note: 'Segment created' }],
        notes: fNotes.trim() || undefined,
        createdAt: now,
        updatedAt: now
      };
      onUpdateFlights([created, ...flights]);
      onShowToast('Flight segment added');
    }
    setShowFlightModal(false);
  };

  const handleManualFlightStatusChange = (seg: FlightSegment, nextStatus: FlightStatus) => {
    const now = Date.now();
    const entry = {
      id: uid('fsh'),
      ts: now,
      status: nextStatus,
      source: 'manual' as const,
      note: 'Updated manually in Flights & Transport Centre'
    };
    onUpdateFlights(
      flights.map(f =>
        f.id === seg.id
          ? {
              ...f,
              status: nextStatus,
              statusSource: 'manual',
              statusUpdatedAt: now,
              statusHistory: [entry, ...(f.statusHistory || [])],
              updatedAt: now
            }
          : f
      )
    );
    onShowToast(`${seg.flightNumber} marked ${FLIGHT_STATUS_LABELS[nextStatus]}`);
  };

  const openNewTransport = () => {
    setEditingTransport(null);
    setTTripId(trips[0]?.id || '');
    setTMode('rail');
    setTOperator('');
    setTRoute('');
    setTDepPoint('');
    setTArrPoint('');
    setTDepDate(trips[0]?.startDate || todayIso);
    setTDepTime('10:00');
    setTArrDate(trips[0]?.startDate || todayIso);
    setTArrTime('12:00');
    setTSeat('');
    setTRef('');
    setTPickup('');
    setTDropoff('');
    setTCollectNote('');
    setTCost('');
    setTTravellerIds(travellers[0] ? [travellers[0].id] : []);
    setShowTransportModal(true);
  };

  const openEditTransport = (tr: TransportSegment) => {
    setEditingTransport(tr);
    setTTripId(tr.tripId);
    setTMode(tr.mode);
    setTOperator(tr.operator);
    setTRoute(tr.route);
    setTDepPoint(tr.departurePoint);
    setTArrPoint(tr.arrivalPoint);
    setTDepDate(tr.departureDate);
    setTDepTime(tr.departureTime);
    setTArrDate(tr.arrivalDate);
    setTArrTime(tr.arrivalTime);
    setTSeat(tr.seatOrCarriage || '');
    setTRef(tr.ticketReference || '');
    setTPickup(tr.pickupLocation || '');
    setTDropoff(tr.dropoffLocation || '');
    setTCollectNote(tr.collectionInstructions || '');
    setTCost(tr.cost != null ? String(tr.cost) : '');
    setTTravellerIds(tr.travellerIds || []);
    setShowTransportModal(true);
  };

  const handleSaveTransport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tOperator.trim() || !tDepPoint.trim() || !tArrPoint.trim()) {
      onShowToast('Operator, departure point, and arrival point are required');
      return;
    }
    const now = Date.now();
    const numericCost = tCost.trim() === '' ? null : Number(tCost);
    if (editingTransport) {
      const updated: TransportSegment = {
        ...editingTransport,
        tripId: tTripId,
        mode: tMode,
        operator: tOperator.trim(),
        route: tRoute.trim() || `${tDepPoint.trim()} → ${tArrPoint.trim()}`,
        departurePoint: tDepPoint.trim(),
        arrivalPoint: tArrPoint.trim(),
        departureDate: tDepDate,
        departureTime: tDepTime,
        arrivalDate: tArrDate,
        arrivalTime: tArrTime,
        seatOrCarriage: tSeat.trim() || undefined,
        ticketReference: tRef.trim() || undefined,
        pickupLocation: tPickup.trim() || undefined,
        dropoffLocation: tDropoff.trim() || undefined,
        collectionInstructions: tCollectNote.trim() || undefined,
        cost: Number.isFinite(numericCost) ? numericCost : null,
        travellerIds: tTravellerIds,
        updatedAt: now
      };
      onUpdateTransports(transports.map(t => (t.id === editingTransport.id ? updated : t)));
      onShowToast('Transport segment updated');
    } else {
      const created: TransportSegment = {
        id: uid('trn'),
        tripId: tTripId,
        mode: tMode,
        operator: tOperator.trim(),
        route: tRoute.trim() || `${tDepPoint.trim()} → ${tArrPoint.trim()}`,
        departurePoint: tDepPoint.trim(),
        arrivalPoint: tArrPoint.trim(),
        departureDate: tDepDate,
        departureTime: tDepTime,
        arrivalDate: tArrDate,
        arrivalTime: tArrTime,
        seatOrCarriage: tSeat.trim() || undefined,
        ticketReference: tRef.trim() || undefined,
        pickupLocation: tPickup.trim() || undefined,
        dropoffLocation: tDropoff.trim() || undefined,
        collectionInstructions: tCollectNote.trim() || undefined,
        cost: Number.isFinite(numericCost) ? numericCost : null,
        currency: 'GBP',
        travellerIds: tTravellerIds,
        status: 'confirmed',
        createdAt: now,
        updatedAt: now
      };
      onUpdateTransports([created, ...transports]);
      onShowToast('Ground transport added');
    }
    setShowTransportModal(false);
  };

  // Reservations with category air not yet in flights (for quick import)
  const unlinkedAirReservations = reservations.filter(
    r => r.category === 'air' && !flights.some(f => f.reservationId === r.id)
  );

  const importFromAirReservation = (res: ReservationItem) => {
    const now = Date.now();
    const seg: FlightSegment = {
      id: uid('flt'),
      journeyId: uid('jrn'),
      legOrder: 1,
      tripId: res.tripId,
      reservationId: res.id,
      airline: res.airDetails?.airline || res.supplier,
      flightNumber: res.airDetails?.flightNumber || 'FLIGHT',
      bookingReference: res.bookingReference,
      departureAirport: res.airDetails?.departureAirport || res.location || 'Origin',
      departureAirportCode: (res.airDetails?.departureAirport || 'DEP').slice(0, 3).toUpperCase(),
      arrivalAirport: res.airDetails?.arrivalAirport || 'Destination',
      arrivalAirportCode: (res.airDetails?.arrivalAirport || 'ARR').slice(0, 3).toUpperCase(),
      departureTerminal: res.airDetails?.departureTerminal,
      arrivalTerminal: res.airDetails?.arrivalTerminal,
      departureDate: res.startDate || todayIso,
      departureTime: res.startTime || '09:00',
      arrivalDate: res.endDate || res.startDate || todayIso,
      arrivalTime: res.endTime || '12:00',
      seat: res.airDetails?.seat,
      baggageAllowance: res.airDetails?.baggageAllowance,
      travellerIds: res.travellerIds || [],
      status: 'scheduled',
      statusSource: 'manual',
      statusUpdatedAt: now,
      statusHistory: [{ id: uid('fsh'), ts: now, status: 'scheduled', source: 'manual', note: 'Imported from Reservation Centre' }],
      createdAt: now,
      updatedAt: now
    };
    onUpdateFlights([seg, ...flights]);
    onShowToast(`Linked flight segment from ${res.supplier} (${res.bookingReference})`);
  };

  const filteredFlights = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return flights
      .filter(f => {
        if (tripFilter !== 'all' && f.tripId !== tripFilter) return false;
        if (scopeFilter === 'upcoming' && f.departureDate < todayIso) return false;
        if (scopeFilter === 'past' && f.departureDate >= todayIso) return false;
        if (q) {
          return (
            f.airline.toLowerCase().includes(q) ||
            f.flightNumber.toLowerCase().includes(q) ||
            f.bookingReference.toLowerCase().includes(q) ||
            f.departureAirportCode.toLowerCase().includes(q) ||
            f.arrivalAirportCode.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => `${a.departureDate} ${a.departureTime}`.localeCompare(`${b.departureDate} ${b.departureTime}`));
  }, [flights, tripFilter, scopeFilter, searchQuery, todayIso]);

  const getTripEffSettings = (tripId: string): Settings | undefined => {
    if (!settings) return undefined;
    const t = trips.find(x => x.id === tripId);
    return resolveTripSettings(settings, t);
  };

  const connections = useMemo(() => {
    const byTrip = new Map<string, FlightSegment[]>();
    filteredFlights.forEach(f => {
      const list = byTrip.get(f.tripId) || [];
      list.push(f);
      byTrip.set(f.tripId, list);
    });
    const merged: ReturnType<typeof analyzeFlightConnections> = [];
    byTrip.forEach((segs, tripId) => {
      const eff = settings ? resolveTripSettings(settings, trips.find(t => t.id === tripId)) : undefined;
      merged.push(...analyzeFlightConnections(segs, eff?.connectionBufferWarningMins ?? 90));
    });
    return merged;
  }, [filteredFlights, settings, trips]);

  const filteredTransports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transports
      .filter(t => {
        if (tripFilter !== 'all' && t.tripId !== tripFilter) return false;
        if (scopeFilter === 'upcoming' && t.departureDate < todayIso) return false;
        if (scopeFilter === 'past' && t.departureDate >= todayIso) return false;
        if (q) {
          return (
            t.operator.toLowerCase().includes(q) ||
            t.route.toLowerCase().includes(q) ||
            t.departurePoint.toLowerCase().includes(q) ||
            t.arrivalPoint.toLowerCase().includes(q) ||
            (t.ticketReference || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => `${a.departureDate} ${a.departureTime}`.localeCompare(`${b.departureDate} ${b.departureTime}`));
  }, [transports, tripFilter, scopeFilter, searchQuery, todayIso]);

  const multimodal = useMemo(
    () => buildMultimodalMovements(filteredFlights, filteredTransports, trips),
    [filteredFlights, filteredTransports, trips]
  );

  const tripName = (id: string) => trips.find(t => t.id === id)?.name || 'Unassigned';

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px', width: '100%' }}>
          <div>
            <div className="workspace-kicker">Air, Rail, Car Hire & Sea Transit</div>
            <h1 className="detail-title">Flights & Transport Centre</h1>
            <p className="detail-sub">
              Multi-leg journeys, layover connection checks, ground transfers, and manual status history.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" className="btn primary" onClick={() => openNewFlight()} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Plus size={14} /> Add Flight Leg
            </button>
            <button type="button" className="btn" onClick={openNewTransport} style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', border: '1px solid rgba(255,255,255,0.24)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Train size={14} /> Add Ground Transport
            </button>
          </div>
        </div>
      </div>

      {/* Honest status mode disclosure */}
      <div className="info-banner" style={{ marginBottom: '16px', padding: '10px 14px', borderRadius: '8px', background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', color: 'var(--ink-soft)' }}>
        <Info size={16} style={{ flexShrink: 0, color: 'var(--brass-dark)' }} />
        <span>
          <strong>{ManualFlightStatusBoundary.label}:</strong> Flight and transit statuses reflect manual or last-known entries with full change timestamps; live airline telemetry feeds are not connected in local-first mode.
        </span>
      </div>

      {unlinkedAirReservations.length > 0 && (
        <div style={{ marginBottom: '16px', padding: '12px 14px', borderRadius: '8px', background: '#faf4e6', border: '1px solid var(--brass-soft)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <span style={{ fontSize: '12.5px', color: 'var(--ink)' }}>
            <strong>{unlinkedAirReservations.length}</strong> air reservation(s) in Reservation Centre do not yet have detailed flight legs.
          </span>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {unlinkedAirReservations.slice(0, 3).map(r => (
              <button key={r.id} type="button" className="btn-ghost btn-sm" onClick={() => importFromAirReservation(r)}>
                + Create flight leg from {r.supplier} ({r.bookingReference})
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sub-navigation + Filters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div className="tab-bar" style={{ margin: 0, borderBottom: 'none' }}>
          <button type="button" className={`tab-btn ${subView === 'flights' ? 'active' : ''}`} onClick={() => setSubView('flights')}>
            Flights ({filteredFlights.length})
          </button>
          <button type="button" className={`tab-btn ${subView === 'connections' ? 'active' : ''}`} onClick={() => setSubView('connections')}>
            Connections & Layovers ({connections.length})
          </button>
          <button type="button" className={`tab-btn ${subView === 'ground' ? 'active' : ''}`} onClick={() => setSubView('ground')}>
            Ground & Sea ({filteredTransports.length})
          </button>
          <button type="button" className={`tab-btn ${subView === 'multimodal' ? 'active' : ''}`} onClick={() => setSubView('multimodal')}>
            Multi-Modal Timeline ({multimodal.length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <select value={scopeFilter} onChange={e => setScopeFilter(e.target.value as any)} style={{ padding: '6px 10px', fontSize: '12px' }}>
            <option value="all">All Dates</option>
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </select>
          <select value={tripFilter} onChange={e => setTripFilter(e.target.value)} style={{ padding: '6px 10px', fontSize: '12px' }}>
            <option value="all">All Trips</option>
            {trips.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input
            type="text"
            placeholder="Search flight, airport, ref…"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ padding: '6px 10px', fontSize: '12px', width: '190px' }}
          />
        </div>
      </div>

      {/* FLIGHTS VIEW */}
      {subView === 'flights' && (
        <div style={{ display: 'grid', gap: '12px' }}>
          {filteredFlights.length === 0 ? (
            <div className="empty-state">No flight segments recorded matching your filters. Add a flight leg above to track departures, terminals, and layovers.</div>
          ) : (
            filteredFlights.map(seg => {
              const assignedNames = (seg.travellerIds || [])
                .map(id => travellers.find(t => t.id === id)?.preferredName)
                .filter(Boolean);
              const journeyLegCount = flights.filter(f => f.journeyId === seg.journeyId).length;
              return (
                <div key={seg.id} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px 18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                        <PlaneTakeoff size={16} />
                        <strong style={{ fontSize: '16px', fontFamily: 'var(--font-display)' }}>
                          {seg.airline} {seg.flightNumber}
                        </strong>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-soft)' }}>
                          PNR: {seg.bookingReference}
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>
                          · {tripName(seg.tripId)} · Leg {seg.legOrder} of {journeyLegCount}
                        </span>
                      </div>

                      <div style={{ fontSize: '18px', fontWeight: 600, letterSpacing: '-0.01em', margin: '6px 0' }}>
                        {seg.departureAirportCode} {seg.departureTerminal ? `(T${seg.departureTerminal})` : ''} → {seg.arrivalAirportCode} {seg.arrivalTerminal ? `(T${seg.arrivalTerminal})` : ''}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', fontSize: '12px', color: 'var(--ink-soft)' }}>
                        <span>
                          <Clock size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> Dep:{' '}
                          {formatUserDate(seg.departureDate, getTripEffSettings(seg.tripId))}{' '}
                          {formatUserTime(seg.departureTime, getTripEffSettings(seg.tripId))}
                        </span>
                        <span>
                          Arr: {formatUserDate(seg.arrivalDate, getTripEffSettings(seg.tripId))}{' '}
                          {formatUserTime(seg.arrivalTime, getTripEffSettings(seg.tripId))}
                        </span>
                        {seg.seat && <span>Seat: <strong>{seg.seat}</strong></span>}
                        {seg.cabinClass && <span>Cabin: {seg.cabinClass}</span>}
                        {seg.baggageAllowance && <span>Baggage: {seg.baggageAllowance}</span>}
                        {assignedNames.length > 0 && <span>Travellers: {assignedNames.join(', ')}</span>}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <select
                        aria-label={`Flight status for ${seg.flightNumber}`}
                        value={seg.status}
                        onChange={e => handleManualFlightStatusChange(seg, e.target.value as FlightStatus)}
                        style={{ padding: '5px 8px', fontSize: '12px', fontWeight: 600 }}
                      >
                        {Object.entries(FLIGHT_STATUS_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => openNewFlight(seg.journeyId, journeyLegCount + 1)}
                        title="Add connecting flight leg to this journey"
                      >
                        <GitBranch size={13} /> + Connecting Leg
                      </button>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => openEditFlight(seg)}>
                        <Edit3 size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        style={{ color: 'var(--red)' }}
                        onClick={() => {
                          onUpdateFlights(flights.filter(f => f.id !== seg.id));
                          onShowToast('Flight segment removed');
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div style={{ marginTop: '8px', fontSize: '11px', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)' }}>
                    Status source: {seg.statusSource} · Updated {new Date(seg.statusUpdatedAt).toLocaleString()} · Check-in: {(seg.checkInStatus || 'not_open').replace(/_/g, ' ')}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* CONNECTIONS VIEW */}
      {subView === 'connections' && (
        <div style={{ display: 'grid', gap: '12px' }}>
          {connections.length === 0 ? (
            <div className="empty-state">No multi-leg flight journeys detected yet. Use “+ Connecting Leg” on any flight to inspect transfer timing, terminal changes, and airport switches.</div>
          ) : (
            connections.map(c => (
              <div key={c.id} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px 18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {c.severity === 'critical' ? (
                      <AlertTriangle size={16} style={{ color: 'var(--red)' }} />
                    ) : c.severity === 'attention' ? (
                      <AlertTriangle size={16} style={{ color: 'var(--brass-dark)' }} />
                    ) : (
                      <CheckCircle2 size={16} style={{ color: 'var(--green)' }} />
                    )}
                    <strong>
                      {c.fromLeg.airline} {c.fromLeg.flightNumber} ({c.fromLeg.arrivalAirportCode}) → {c.toLeg.airline} {c.toLeg.flightNumber} ({c.toLeg.departureAirportCode})
                    </strong>
                  </div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', fontWeight: 600 }}>
                    {c.layoverLabel} · {c.kind.replace(/_/g, ' ').toUpperCase()}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--ink-soft)', lineHeight: 1.5 }}>{c.explanation}</p>
              </div>
            ))
          )}
        </div>
      )}

      {/* GROUND & SEA TRANSPORT VIEW */}
      {subView === 'ground' && (
        <div style={{ display: 'grid', gap: '12px' }}>
          {filteredTransports.length === 0 ? (
            <div className="empty-state">No rail, bus, car hire, transfer, ferry, or cruise segments logged yet.</div>
          ) : (
            filteredTransports.map(tr => (
              <div key={tr.id} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px 18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <Train size={16} />
                      <strong style={{ fontSize: '15px' }}>{tr.operator}</strong>
                      <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', textTransform: 'uppercase' }}>
                        {tr.mode.replace(/_/g, ' ')}
                      </span>
                      <span style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>· {tripName(tr.tripId)}</span>
                    </div>
                    <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '4px' }}>
                      {tr.departurePoint} → {tr.arrivalPoint}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                      <span>
                        Dep: {formatUserDate(tr.departureDate, getTripEffSettings(tr.tripId))}{' '}
                        {formatUserTime(tr.departureTime, getTripEffSettings(tr.tripId))}
                      </span>
                      <span>
                        Arr: {formatUserDate(tr.arrivalDate, getTripEffSettings(tr.tripId))}{' '}
                        {formatUserTime(tr.arrivalTime, getTripEffSettings(tr.tripId))}
                      </span>
                      {tr.ticketReference && <span style={{ fontFamily: 'var(--font-mono)' }}>Ref: {tr.ticketReference}</span>}
                      {tr.seatOrCarriage && <span>Seat/Carriage: {tr.seatOrCarriage}</span>}
                      {tr.cost != null && (
                        <span>
                          Cost: {formatCurrencyAmount(tr.cost, tr.currency || getTripEffSettings(tr.tripId)?.homeCurrency || 'GBP', getTripEffSettings(tr.tripId))}
                        </span>
                      )}
                    </div>
                    {tr.collectionInstructions && (
                      <div style={{ fontSize: '12px', marginTop: '6px', color: 'var(--ink)' }}>
                        Instructions: {tr.collectionInstructions}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn-ghost btn-sm" onClick={() => openEditTransport(tr)}>
                      <Edit3 size={13} /> Edit
                    </button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      style={{ color: 'var(--red)' }}
                      onClick={() => {
                        onUpdateTransports(transports.filter(x => x.id !== tr.id));
                        onShowToast('Transport segment removed');
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MULTI-MODAL VIEW */}
      {subView === 'multimodal' && (
        <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', overflow: 'hidden' }}>
          {multimodal.length === 0 ? (
            <div style={{ padding: '36px', textAlign: 'center', color: 'var(--ink-soft)' }}>No flight or transport movements to order chronologically.</div>
          ) : (
            <table className="exp-table" style={{ width: '100%' }}>
              <thead>
                <tr>
                  <th>Date & Time</th>
                  <th>Mode</th>
                  <th>Operator & Service</th>
                  <th>Route</th>
                  <th>Trip</th>
                  <th>Ref</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {multimodal.map(m => (
                  <tr key={m.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                      {formatUserDate(m.departureDate, getTripEffSettings(m.tripId))} {formatUserTime(m.departureTime, getTripEffSettings(m.tripId))}
                    </td>
                    <td style={{ textTransform: 'capitalize', fontSize: '12px' }}>{m.modeLabel}</td>
                    <td><strong>{m.title}</strong></td>
                    <td>{m.origin} → {m.destination}</td>
                    <td style={{ fontSize: '12px' }}>{m.tripName}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>{m.reference}</td>
                    <td style={{ textTransform: 'capitalize', fontSize: '12px' }}>{m.status.replace(/_/g, ' ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* FLIGHT MODAL */}
      {showFlightModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={editingFlight ? 'Edit Flight Segment' : 'Add Flight Segment'}>
          <div className="modal-box wide">
            <h3>{editingFlight ? 'Edit Flight Segment' : 'Add Flight Segment'}</h3>
            <form onSubmit={handleSaveFlight} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 100px', gap: '10px' }}>
                <div className="field">
                  <label>Trip</label>
                  <select value={fTripId} onChange={e => setFTripId(e.target.value)}>
                    {trips.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Journey ID (groups connecting legs)</label>
                  <input type="text" value={fJourneyId} onChange={e => setFJourneyId(e.target.value)} />
                </div>
                <div className="field">
                  <label>Leg #</label>
                  <input type="number" min={1} value={fLegOrder} onChange={e => setFLegOrder(Number(e.target.value) || 1)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Airline *</label>
                  <input type="text" required placeholder="e.g. British Airways" value={fAirline} onChange={e => setFAirline(e.target.value)} />
                </div>
                <div className="field">
                  <label>Flight Number *</label>
                  <input type="text" required placeholder="e.g. BA178" value={fFlightNumber} onChange={e => setFFlightNumber(e.target.value)} />
                </div>
                <div className="field">
                  <label>Booking Ref / PNR</label>
                  <input type="text" placeholder="e.g. XYZ999" value={fBookingRef} onChange={e => setFBookingRef(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '110px 1fr 90px 110px 1fr 90px', gap: '8px' }}>
                <div className="field">
                  <label>From IATA *</label>
                  <input type="text" required placeholder="LHR" maxLength={4} value={fDepCode} onChange={e => setFDepCode(e.target.value)} />
                </div>
                <div className="field">
                  <label>Departure Airport</label>
                  <input type="text" placeholder="London Heathrow" value={fDepAirport} onChange={e => setFDepAirport(e.target.value)} />
                </div>
                <div className="field">
                  <label>Terminal</label>
                  <input type="text" placeholder="5" value={fDepTerm} onChange={e => setFDepTerm(e.target.value)} />
                </div>
                <div className="field">
                  <label>To IATA *</label>
                  <input type="text" required placeholder="HND" maxLength={4} value={fArrCode} onChange={e => setFArrCode(e.target.value)} />
                </div>
                <div className="field">
                  <label>Arrival Airport</label>
                  <input type="text" placeholder="Tokyo Haneda" value={fArrAirport} onChange={e => setFArrAirport(e.target.value)} />
                </div>
                <div className="field">
                  <label>Terminal</label>
                  <input type="text" placeholder="3" value={fArrTerm} onChange={e => setFArrTerm(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Departure Date</label>
                  <input type="date" value={fDepDate} onChange={e => setFDepDate(e.target.value)} />
                </div>
                <div className="field">
                  <label>Departure Time</label>
                  <input type="time" value={fDepTime} onChange={e => setFDepTime(e.target.value)} />
                </div>
                <div className="field">
                  <label>Arrival Date</label>
                  <input type="date" value={fArrDate} onChange={e => setFArrDate(e.target.value)} />
                </div>
                <div className="field">
                  <label>Arrival Time</label>
                  <input type="time" value={fArrTime} onChange={e => setFArrTime(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Seat</label>
                  <input type="text" placeholder="14A" value={fSeat} onChange={e => setFSeat(e.target.value)} />
                </div>
                <div className="field">
                  <label>Cabin Class</label>
                  <input type="text" value={fCabin} onChange={e => setFCabin(e.target.value)} />
                </div>
                <div className="field">
                  <label>Baggage Allowance</label>
                  <input type="text" value={fBaggage} onChange={e => setFBaggage(e.target.value)} />
                </div>
                <div className="field">
                  <label>Check-in Status</label>
                  <select value={fCheckInStatus} onChange={e => setFCheckInStatus(e.target.value as any)}>
                    <option value="not_open">Not open</option>
                    <option value="open">Open</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>

              {travellers.length > 0 && (
                <div className="field">
                  <label>Assigned Travellers</label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {travellers.map(tr => {
                      const active = fTravellerIds.includes(tr.id);
                      return (
                        <button
                          key={tr.id}
                          type="button"
                          className={active ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
                          onClick={() => setFTravellerIds(prev => active ? prev.filter(id => id !== tr.id) : [...prev, tr.id])}
                        >
                          {tr.preferredName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowFlightModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save Flight Segment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TRANSPORT MODAL */}
      {showTransportModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={editingTransport ? 'Edit Transport' : 'Add Ground Transport'}>
          <div className="modal-box wide">
            <h3>{editingTransport ? 'Edit Ground / Sea Transport' : 'Add Ground / Sea Transport'}</h3>
            <form onSubmit={handleSaveTransport} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Trip</label>
                  <select value={tTripId} onChange={e => setTTripId(e.target.value)}>
                    {trips.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Mode</label>
                  <select value={tMode} onChange={e => setTMode(e.target.value as TransportMode)}>
                    {TRANSPORT_MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </div>
                <div className="field">
                  <label>Operator *</label>
                  <input type="text" required placeholder="e.g. Eurostar, JR East, Avis" value={tOperator} onChange={e => setTOperator(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Departure Point *</label>
                  <input type="text" required placeholder="St Pancras / Terminal 5" value={tDepPoint} onChange={e => setTDepPoint(e.target.value)} />
                </div>
                <div className="field">
                  <label>Arrival Point *</label>
                  <input type="text" required placeholder="Paris Gare du Nord" value={tArrPoint} onChange={e => setTArrPoint(e.target.value)} />
                </div>
                <div className="field">
                  <label>Ticket Reference</label>
                  <input type="text" placeholder="REF-991" value={tRef} onChange={e => setTRef(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
                <div className="field">
                  <label>Departure Date</label>
                  <input type="date" value={tDepDate} onChange={e => setTDepDate(e.target.value)} />
                </div>
                <div className="field">
                  <label>Departure Time</label>
                  <input type="time" value={tDepTime} onChange={e => setTDepTime(e.target.value)} />
                </div>
                <div className="field">
                  <label>Arrival Date</label>
                  <input type="date" value={tArrDate} onChange={e => setTArrDate(e.target.value)} />
                </div>
                <div className="field">
                  <label>Arrival Time</label>
                  <input type="time" value={tArrTime} onChange={e => setTArrTime(e.target.value)} />
                </div>
              </div>

              <div className="field-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 120px', gap: '10px' }}>
                <div className="field">
                  <label>Seat / Carriage / Vehicle</label>
                  <input type="text" placeholder="Coach 7 Seat 42" value={tSeat} onChange={e => setTSeat(e.target.value)} />
                </div>
                <div className="field">
                  <label>Collection / Return Instructions</label>
                  <input type="text" placeholder="Desk at arrivals hall…" value={tCollectNote} onChange={e => setTCollectNote(e.target.value)} />
                </div>
                <div className="field">
                  <label>Cost (£)</label>
                  <input type="number" step="0.01" value={tCost} onChange={e => setTCost(e.target.value)} />
                </div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-ghost" onClick={() => setShowTransportModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Save Transport</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
