import type {
  ReservationItem,
  Trip,
  FlightSegment,
  TransportSegment,
  TravellerProfile
} from '../types.ts';

export interface MasterTimelineItem {
  id: string;
  tripId: string;
  tripName: string;
  title: string;
  subtitle?: string;
  category: string;
  sectionGroup: 'flight' | 'transport' | 'accommodation' | 'activity' | 'other';
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  location: string;
  supplier: string;
  bookingReference?: string;
  status: string;
  cost: number | null;
  currency: string;
  travellerNames: string[];
  sourceType: 'reservation' | 'itinerary' | 'flight' | 'transport';
  sourceId: string;
  warnings: string[];
}

function resolveTravellerNames(ids: string[] | undefined, travellers: TravellerProfile[]): string[] {
  if (!Array.isArray(ids) || !ids.length) return [];
  return ids
    .map(id => {
      const tr = travellers.find(t => t.id === id);
      return tr ? tr.preferredName || tr.legalTravelName : '';
    })
    .filter(Boolean);
}

function mapResSectionGroup(cat: string): MasterTimelineItem['sectionGroup'] {
  if (cat === 'air') return 'flight';
  if (cat === 'accommodation') return 'accommodation';
  if (cat === 'transport') return 'transport';
  if (cat === 'activity') return 'activity';
  return 'other';
}

function mapPlanSectionGroup(sheet: string): MasterTimelineItem['sectionGroup'] {
  const lower = (sheet || '').toLowerCase();
  if (lower.includes('hotel')) return 'accommodation';
  if (lower.includes('transport') || lower.includes('transfer')) return 'transport';
  return 'activity';
}

export function buildMasterItineraryTimeline(
  trips: Trip[],
  reservations: ReservationItem[],
  flightSegments: FlightSegment[] = [],
  transportSegments: TransportSegment[] = [],
  travellers: TravellerProfile[] = []
): MasterTimelineItem[] {
  const items: MasterTimelineItem[] = [];
  const tripMap = new Map(trips.map(t => [t.id, t]));
  const flightReservationIds = new Set(
    flightSegments.map(f => f.reservationId).filter((id): id is string => Boolean(id))
  );
  const transportReservationIds = new Set(
    transportSegments.map(t => t.reservationId).filter((id): id is string => Boolean(id))
  );

  // 1. Flight segments (multi-leg aware)
  flightSegments.forEach(f => {
    const trip = tripMap.get(f.tripId);
    const tNames = resolveTravellerNames(f.travellerIds, travellers);
    if (!tNames.length && f.passengerName) tNames.push(f.passengerName);
    const termNote = [
      f.departureTerminal ? `Dep T${f.departureTerminal}` : '',
      f.arrivalTerminal ? `Arr T${f.arrivalTerminal}` : ''
    ]
      .filter(Boolean)
      .join(' · ');

    items.push({
      id: `flt-${f.id}`,
      tripId: f.tripId,
      tripName: trip?.name || 'General Journey',
      title: `${f.airline} ${f.flightNumber} · ${f.departureAirportCode || f.departureAirport} → ${f.arrivalAirportCode || f.arrivalAirport}`,
      subtitle: termNote || f.cabinClass || undefined,
      category: 'air',
      sectionGroup: 'flight',
      startDate: f.departureDate || trip?.startDate || '2030-01-01',
      startTime: f.departureTime || '09:00',
      endDate: f.arrivalDate || f.departureDate || trip?.startDate || '2030-01-01',
      endTime: f.arrivalTime || '11:00',
      location: `${f.departureAirportCode || f.departureAirport} → ${f.arrivalAirportCode || f.arrivalAirport}`,
      supplier: f.airline,
      bookingReference: f.bookingReference,
      status: f.status,
      cost: null,
      currency: 'GBP',
      travellerNames: tNames,
      sourceType: 'flight',
      sourceId: f.id,
      warnings: []
    });
  });

  // 2. Ground / Sea Transport segments
  transportSegments.forEach(tr => {
    const trip = tripMap.get(tr.tripId);
    const tNames = resolveTravellerNames(tr.travellerIds, travellers);
    items.push({
      id: `trn-${tr.id}`,
      tripId: tr.tripId,
      tripName: trip?.name || 'General Journey',
      title: `${tr.operator} · ${tr.departurePoint} → ${tr.arrivalPoint}`,
      subtitle: `${tr.mode.replace(/_/g, ' ')}${tr.seatOrCarriage ? ` · ${tr.seatOrCarriage}` : ''}`,
      category: 'transport',
      sectionGroup: 'transport',
      startDate: tr.departureDate || trip?.startDate || '2030-01-01',
      startTime: tr.departureTime || '09:00',
      endDate: tr.arrivalDate || tr.departureDate || trip?.startDate || '2030-01-01',
      endTime: tr.arrivalTime || '10:30',
      location: `${tr.departurePoint} → ${tr.arrivalPoint}`,
      supplier: tr.operator,
      bookingReference: tr.ticketReference,
      status: tr.status,
      cost: tr.cost,
      currency: tr.currency || 'GBP',
      travellerNames: tNames,
      sourceType: 'transport',
      sourceId: tr.id,
      warnings: []
    });
  });

  // 3. Reservations & Plan Items grouped cleanly
  reservations.forEach(r => {
    // Avoid duplicate rows when a dedicated flightSegment or transportSegment represents the same reservation
    if (r.category === 'air' && flightReservationIds.has(r.id)) return;
    if (r.category === 'transport' && transportReservationIds.has(r.id)) return;
    const trip = tripMap.get(r.tripId);
    const tNames = resolveTravellerNames(r.travellerIds, travellers);
    items.push({
      id: `res-${r.id}`,
      tripId: r.tripId,
      tripName: trip?.name || 'General Journey',
      title: `${r.supplier} (${r.customCategoryLabel || r.category})`,
      subtitle: r.accommodationDetails?.roomType || r.activityDetails?.meetingPoint || undefined,
      category: r.category,
      sectionGroup: mapResSectionGroup(r.category),
      startDate: r.startDate || trip?.startDate || '2030-01-01',
      startTime: r.startTime || '09:00',
      endDate: r.endDate || r.startDate || trip?.startDate || '2030-01-01',
      endTime: r.endTime || '10:00',
      location: r.location || '',
      supplier: r.supplier,
      bookingReference: r.bookingReference,
      status: r.status,
      cost: r.cost,
      currency: r.currency || 'GBP',
      travellerNames: tNames,
      sourceType: 'reservation',
      sourceId: r.id,
      warnings: []
    });
  });

  trips.forEach(trip => {
    (trip.planItems || []).forEach(p => {
      if (!p.date) return;
      items.push({
        id: `plan-${p.id}`,
        tripId: trip.id,
        tripName: trip.name,
        title: p.name,
        category: p.sheet,
        sectionGroup: mapPlanSectionGroup(p.sheet),
        startDate: p.date,
        startTime: p.time || '10:00',
        endDate: p.endDate || p.date,
        endTime: p.time ? addMinutes(p.time, 60) : '12:00',
        location: p.location || '',
        supplier: p.name,
        status: p.status,
        cost: p.cost,
        currency: p.currency || 'GBP',
        travellerNames: [],
        sourceType: 'itinerary',
        sourceId: p.id,
        warnings: []
      });
    });
  });

  // Sort chronologically by start date & time
  items.sort((a, b) => {
    const dtA = `${a.startDate} ${a.startTime}`;
    const dtB = `${b.startDate} ${b.startTime}`;
    return dtA.localeCompare(dtB);
  });

  // Gap & overlap analysis (skip cancelled items)
  for (let i = 0; i < items.length - 1; i++) {
    const curr = items[i];
    const next = items[i + 1];
    if (curr.status === 'cancelled' || next.status === 'cancelled') continue;

    if (curr.endDate === next.startDate && curr.startDate === next.startDate) {
      const minsBetween = getMinutesDifference(curr.endDate, curr.endTime, next.startDate, next.startTime);
      if (minsBetween < 0) {
        curr.warnings.push(`Overlaps with "${next.title}"`);
        next.warnings.push(`Overlaps with "${curr.title}"`);
      } else if (minsBetween < 45 && (curr.sectionGroup === 'flight' || curr.sectionGroup === 'transport')) {
        next.warnings.push(`Short buffer (${minsBetween} mins after ${curr.supplier})`);
      }
    }
  }

  return items;
}

function addMinutes(timeStr: string, mins: number): string {
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return '12:00';
  const total = h * 60 + m + mins;
  const nh = Math.floor(total / 60) % 24;
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

function getMinutesDifference(date1: string, time1: string, date2: string, time2: string): number {
  const d1 = new Date(`${date1}T${time1 || '00:00'}:00`).getTime();
  const d2 = new Date(`${date2}T${time2 || '00:00'}:00`).getTime();
  if (!isNaN(d1) && !isNaN(d2)) {
    return Math.round((d2 - d1) / 60000);
  }
  const [h1, m1] = time1.split(':').map(Number);
  const [h2, m2] = time2.split(':').map(Number);
  return ((h2 || 0) * 60 + (m2 || 0)) - ((h1 || 0) * 60 + (m1 || 0));
}
