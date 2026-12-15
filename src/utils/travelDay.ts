import type {
  AppState,
  FlightSegment,
  ReservationItem,
  TransportSegment,
  TravelTask,
  Trip,
  WalletDocument
} from '../types.ts';
import type { DashNavTab } from './uiPrefs.ts';
import {
  compareWallDateTimes,
  diffCalendarDays,
  formatLocalDateKey,
  formatLocalTimeContext,
  parseDateKeySafe,
  shiftWallDateTime
} from './dateSafety.ts';
import { evaluateInAppReminders, type InAppReminder } from './tasksReminders.ts';

export type TravelDayMilestoneKind =
  | 'preparation'
  | 'accommodation_departure'
  | 'airport_station_arrival'
  | 'check_in'
  | 'boarding'
  | 'departure'
  | 'connection'
  | 'arrival'
  | 'transfer'
  | 'accommodation_check_in'
  | 'activity'
  | 'task';

export interface TravelDayMilestone {
  id: string;
  kind: TravelDayMilestoneKind;
  date: string;
  time: string | null;
  timeContext: string;
  title: string;
  detail: string;
  location?: string;
  reference?: string;
  /** Clearly distinguishes recorded booking facts from estimated preparation milestones */
  basis: 'recorded' | 'estimated';
  basisExplanation?: string;
  status: string;
  targetTab: DashNavTab;
  sourceId?: string;
}

export interface TravelDayModel {
  trip: Trip | null;
  activeDate: string;
  availableDates: string[];
  tripPhaseLabel: string;
  nextEvent: TravelDayMilestone | null;
  milestones: TravelDayMilestone[];
  flightsOnDay: FlightSegment[];
  transportsOnDay: TransportSegment[];
  accommodationsRelevant: ReservationItem[];
  relevantDocuments: WalletDocument[];
  emergencyContacts: { label: string; detail: string; phone: string }[];
  outstandingTasks: TravelTask[];
  activeReminders: InAppReminder[];
}

export function selectDefaultTravelDayTrip(trips: Trip[], nowDate: Date = new Date()): Trip | null {
  const todayKey = formatLocalDateKey(nowDate);
  const active = (trips || []).filter(t => t.status !== 'cancelled' && !t.isArchived);
  if (!active.length) return null;

  // 1. Currently underway trip (startDate <= today <= endDate)
  const underway = active.find(
    t => t.startDate && t.endDate && t.startDate <= todayKey && todayKey <= t.endDate
  );
  if (underway) return underway;

  // 2. Nearest upcoming trip with startDate >= today
  const upcomingDated = active
    .filter(t => t.status === 'upcoming' && t.startDate && t.startDate >= todayKey)
    .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));
  if (upcomingDated.length) return upcomingDated[0];

  // 3. Any upcoming trip, else most recent trip
  const anyUpcoming = active.find(t => t.status === 'upcoming');
  return anyUpcoming || active[0];
}

export function buildTravelDayView(
  state: AppState,
  tripId?: string | null,
  selectedDateKey?: string | null,
  nowDate: Date = new Date()
): TravelDayModel {
  const todayKey = formatLocalDateKey(nowDate);
  const trip =
    (tripId ? (state.trips || []).find(t => t.id === tripId) : null) ||
    selectDefaultTravelDayTrip(state.trips || [], nowDate);

  if (!trip) {
    return {
      trip: null,
      activeDate: todayKey,
      availableDates: [todayKey],
      tripPhaseLabel: 'No active trip selected',
      nextEvent: null,
      milestones: [],
      flightsOnDay: [],
      transportsOnDay: [],
      accommodationsRelevant: [],
      relevantDocuments: [],
      emergencyContacts: [],
      outstandingTasks: [],
      activeReminders: []
    };
  }

  // Collect all meaningful dates for this trip
  const dateSet = new Set<string>();
  if (trip.startDate && parseDateKeySafe(trip.startDate)) dateSet.add(trip.startDate);
  if (trip.endDate && parseDateKeySafe(trip.endDate)) dateSet.add(trip.endDate);

  const tripFlights = (state.flightSegments || []).filter(f => f.tripId === trip.id && f.status !== 'cancelled');
  const tripTransports = (state.transportSegments || []).filter(t => t.tripId === trip.id && t.status !== 'cancelled');
  const tripReservations = (state.reservations || []).filter(r => r.tripId === trip.id && r.status !== 'cancelled');
  const tripTasks = (state.travelTasks || []).filter(t => t.tripId === trip.id);

  tripFlights.forEach(f => {
    if (parseDateKeySafe(f.departureDate)) dateSet.add(f.departureDate);
    if (parseDateKeySafe(f.arrivalDate)) dateSet.add(f.arrivalDate);
  });
  tripTransports.forEach(t => {
    if (parseDateKeySafe(t.departureDate)) dateSet.add(t.departureDate);
    if (parseDateKeySafe(t.arrivalDate)) dateSet.add(t.arrivalDate);
  });
  tripReservations.forEach(r => {
    if (r.startDate && parseDateKeySafe(r.startDate)) dateSet.add(r.startDate);
    if (r.endDate && parseDateKeySafe(r.endDate)) dateSet.add(r.endDate);
  });
  (trip.planItems || []).forEach(p => {
    if (p.date && p.status !== 'cancelled' && parseDateKeySafe(p.date)) dateSet.add(p.date);
  });

  const availableDates = [...dateSet].sort();
  let activeDate = selectedDateKey && parseDateKeySafe(selectedDateKey) ? selectedDateKey : '';
  if (!activeDate) {
    if (trip.startDate && trip.endDate && todayKey >= trip.startDate && todayKey <= trip.endDate) {
      activeDate = todayKey;
    } else if (availableDates.length > 0) {
      activeDate = availableDates.find(d => d >= todayKey) || availableDates[0];
    } else {
      activeDate = todayKey;
    }
  }
  if (!availableDates.includes(activeDate)) availableDates.unshift(activeDate);

  let tripPhaseLabel = 'Scheduled travel day';
  if (trip.startDate && trip.endDate) {
    if (todayKey >= trip.startDate && todayKey <= trip.endDate) {
      const dayNum = (diffCalendarDays(activeDate, trip.startDate) ?? 0) + 1;
      tripPhaseLabel = `Trip underway · Day ${Math.max(1, dayNum)}`;
    } else if (todayKey < trip.startDate) {
      const daysToGo = diffCalendarDays(trip.startDate, todayKey);
      tripPhaseLabel = daysToGo != null ? `Departs in ${daysToGo} day${daysToGo === 1 ? '' : 's'}` : 'Upcoming trip';
    } else {
      tripPhaseLabel = 'Completed / past dates';
    }
  }

  const milestones: TravelDayMilestone[] = [];
  const flightsOnDay = tripFlights.filter(f => f.departureDate === activeDate || f.arrivalDate === activeDate);
  const transportsOnDay = tripTransports.filter(t => t.departureDate === activeDate || t.arrivalDate === activeDate);

  // Flights & clearly marked estimated airport arrival milestones
  flightsOnDay.forEach(f => {
    if (f.departureDate === activeDate) {
      if (f.departureTime) {
        const estArrival = shiftWallDateTime(f.departureDate, f.departureTime, -120);
        if (estArrival && estArrival.dateKey === activeDate) {
          milestones.push({
            id: `td-est-arr-${f.id}`,
            kind: 'airport_station_arrival',
            date: estArrival.dateKey,
            time: estArrival.time,
            timeContext: formatLocalTimeContext(estArrival.time, f.departureTimezone),
            title: `Recommended airport arrival (${f.departureAirportCode || f.departureAirport})`,
            detail: `Estimated 2 hours before ${f.airline} ${f.flightNumber} departure. Check carrier guidance for international flights (often 3h).`,
            location: `${f.departureAirportCode || f.departureAirport}${f.departureTerminal ? ` · Terminal ${f.departureTerminal}` : ''}`,
            reference: f.bookingReference,
            basis: 'estimated',
            basisExplanation: 'Derived from recorded flight departure minus 2h buffer — verify airline bag-drop cutoff.',
            status: 'advisory',
            targetTab: 'flights_transport',
            sourceId: f.id
          });
        }
      }

      if (f.boardingInfo) {
        milestones.push({
          id: `td-brd-${f.id}`,
          kind: 'boarding',
          date: f.departureDate,
          time: f.departureTime ? shiftWallDateTime(f.departureDate, f.departureTime, -40)?.time || f.departureTime : null,
          timeContext: f.boardingInfo,
          title: `Boarding info: ${f.airline} ${f.flightNumber}`,
          detail: `${f.boardingInfo}${f.departureGate ? ` · Gate ${f.departureGate}` : ''}`,
          location: f.departureAirportCode || f.departureAirport,
          reference: f.bookingReference,
          basis: 'recorded',
          status: f.status,
          targetTab: 'flights_transport',
          sourceId: f.id
        });
      }

      milestones.push({
        id: `td-dep-${f.id}`,
        kind: 'departure',
        date: f.departureDate,
        time: f.departureTime || null,
        timeContext: formatLocalTimeContext(f.departureTime, f.departureTimezone),
        title: `Flight Departure: ${f.airline} ${f.flightNumber} (${f.departureAirportCode} → ${f.arrivalAirportCode})`,
        detail: [
          f.departureTerminal ? `Terminal ${f.departureTerminal}` : '',
          f.departureGate ? `Gate ${f.departureGate}` : '',
          f.seat ? `Seat ${f.seat}` : '',
          `Check-in: ${(f.checkInStatus || 'not_open').replace(/_/g, ' ')}`
        ]
          .filter(Boolean)
          .join(' · '),
        location: f.departureAirport || f.departureAirportCode,
        reference: f.bookingReference,
        basis: 'recorded',
        status: f.status,
        targetTab: 'flights_transport',
        sourceId: f.id
      });
    }

    if (f.arrivalDate === activeDate) {
      milestones.push({
        id: `td-arr-${f.id}`,
        kind: 'arrival',
        date: f.arrivalDate,
        time: f.arrivalTime || null,
        timeContext: formatLocalTimeContext(f.arrivalTime, f.arrivalTimezone),
        title: `Flight Arrival: ${f.airline} ${f.flightNumber} at ${f.arrivalAirportCode || f.arrivalAirport}`,
        detail: [
          f.arrivalTerminal ? `Terminal ${f.arrivalTerminal}` : '',
          f.arrivalGate ? `Gate ${f.arrivalGate}` : '',
          f.baggageAllowance ? `Baggage: ${f.baggageAllowance}` : ''
        ]
          .filter(Boolean)
          .join(' · ') || 'Scheduled arrival',
        location: f.arrivalAirport || f.arrivalAirportCode,
        reference: f.bookingReference,
        basis: 'recorded',
        status: f.status,
        targetTab: 'flights_transport',
        sourceId: f.id
      });
    }
  });

  // Ground/Sea transports & transfers
  transportsOnDay.forEach(tr => {
    const isTransfer = tr.mode === 'taxi' || tr.mode === 'private_transfer';
    milestones.push({
      id: `td-trn-${tr.id}`,
      kind: isTransfer ? 'transfer' : 'departure',
      date: tr.departureDate,
      time: tr.departureTime || null,
      timeContext: formatLocalTimeContext(tr.departureTime, tr.timezone),
      title: `${tr.operator}: ${tr.departurePoint} → ${tr.arrivalPoint}`,
      detail: `${tr.mode.replace(/_/g, ' ')}${tr.seatOrCarriage ? ` · ${tr.seatOrCarriage}` : ''}${tr.pickupLocation ? ` · Pickup: ${tr.pickupLocation}` : ''}`,
      location: tr.departurePoint,
      reference: tr.ticketReference,
      basis: 'recorded',
      status: tr.status,
      targetTab: 'flights_transport',
      sourceId: tr.id
    });
  });

  // Accommodation check-out / check-in on activeDate
  const accommodationsRelevant = tripReservations.filter(
    r =>
      r.category === 'accommodation' &&
      ((r.startDate && r.endDate && activeDate >= r.startDate && activeDate <= r.endDate) ||
        r.startDate === activeDate ||
        r.endDate === activeDate)
  );

  accommodationsRelevant.forEach(acc => {
    if (acc.endDate === activeDate) {
      const outTime = acc.accommodationDetails?.checkOutTime || acc.endTime || null;
      milestones.push({
        id: `td-acc-out-${acc.id}`,
        kind: 'accommodation_departure',
        date: activeDate,
        time: outTime,
        timeContext: formatLocalTimeContext(outTime, acc.timezone),
        title: `Check-out: ${acc.supplier}`,
        detail: acc.address || acc.location || 'Accommodation departure',
        location: acc.address || acc.location,
        reference: acc.bookingReference,
        basis: 'recorded',
        status: acc.status,
        targetTab: 'reservations',
        sourceId: acc.id
      });
    }
    if (acc.startDate === activeDate) {
      const inTime = acc.accommodationDetails?.checkInTime || acc.startTime || null;
      milestones.push({
        id: `td-acc-in-${acc.id}`,
        kind: 'accommodation_check_in',
        date: activeDate,
        time: inTime,
        timeContext: formatLocalTimeContext(inTime, acc.timezone),
        title: `Check-in: ${acc.supplier}`,
        detail: [acc.accommodationDetails?.roomType, acc.address || acc.location].filter(Boolean).join(' · ') || 'Accommodation check-in',
        location: acc.address || acc.location,
        reference: acc.bookingReference,
        basis: 'recorded',
        status: acc.status,
        targetTab: 'reservations',
        sourceId: acc.id
      });
    }
  });

  // Activities & Plan items on activeDate
  (trip.planItems || []).forEach(p => {
    if (p.status === 'cancelled' || p.date !== activeDate) return;
    milestones.push({
      id: `td-plan-${p.id}`,
      kind: 'activity',
      date: activeDate,
      time: p.time || null,
      timeContext: formatLocalTimeContext(p.time, null),
      title: `${p.name} (${p.sheet})`,
      detail: p.notes || p.location || 'Planned itinerary item',
      location: p.location || undefined,
      basis: 'recorded',
      status: p.status,
      targetTab: 'trips',
      sourceId: p.id
    });
  });

  // Travel-day preparation tasks
  const dayTasks = tripTasks.filter(
    t => !t.completed && (t.dueDate === activeDate || t.stage === 'departure_day' || t.stage === 'during_travel')
  );
  dayTasks.forEach(t => {
    milestones.push({
      id: `td-task-${t.id}`,
      kind: t.stage === 'departure_day' ? 'preparation' : 'task',
      date: t.dueDate || activeDate,
      time: t.dueTime || null,
      timeContext: t.dueTime ? `${t.dueTime} local` : 'Task',
      title: `Task: ${t.title}`,
      detail: `${t.category.replace(/_/g, ' ')} · Priority: ${t.priority}`,
      basis: 'recorded',
      status: 'open',
      targetTab: 'tasks',
      sourceId: t.id
    });
  });

  milestones.sort((a, b) => compareWallDateTimes(a.date, a.time, b.date, b.time));

  // Relevant wallet documents
  const involvedTravellerIds = new Set(trip.travellerIds || []);
  const relevantDocuments = (state.walletDocuments || []).filter(
    d =>
      d.tripId === trip.id ||
      (d.holderTravellerId && involvedTravellerIds.has(d.holderTravellerId)) ||
      (!d.tripId && (d.category === 'passport' || d.category === 'travel_insurance' || d.category === 'visa'))
  );

  // Emergency contacts from Traveller Profiles, Trip Notes practical info, and Travel Requirements
  const emergencyContacts: TravelDayModel['emergencyContacts'] = [];
  (state.travellers || [])
    .filter(tr => involvedTravellerIds.has(tr.id) || (involvedTravellerIds.size === 0 && tr.isPrimary))
    .forEach(tr => {
      if (tr.emergencyContact?.name && tr.emergencyContact?.phone) {
        emergencyContacts.push({
          label: `${tr.preferredName}'s Emergency Contact`,
          detail: `${tr.emergencyContact.name} (${tr.emergencyContact.relationship})`,
          phone: tr.emergencyContact.phone
        });
      }
    });
  if (trip.tripNotes?.practical?.emergency) {
    emergencyContacts.push({
      label: `${trip.country || trip.name} Local Emergency`,
      detail: 'Recorded in Trip Notes',
      phone: trip.tripNotes.practical.emergency
    });
  }
  (state.travelRequirements || [])
    .filter(r => r.tripId === trip.id || (trip.country && r.country.toLowerCase() === trip.country.toLowerCase()))
    .forEach(r => {
      if (r.localEmergencyInfo?.trim()) {
        emergencyContacts.push({
          label: `${r.country} Emergency Info`,
          detail: 'Recorded in Travel Requirements',
          phone: r.localEmergencyInfo
        });
      }
    });

  const activeReminders = evaluateInAppReminders(state, nowDate).filter(
    r => !r.dismissed && (!r.tripId || r.tripId === trip.id)
  );

  const nextEvent =
    milestones.find(m => m.basis === 'recorded' && m.status !== 'completed' && m.status !== 'arrived') ||
    milestones[0] ||
    null;

  return {
    trip,
    activeDate,
    availableDates,
    tripPhaseLabel,
    nextEvent,
    milestones,
    flightsOnDay,
    transportsOnDay,
    accommodationsRelevant:
      accommodationsRelevant.length > 0
        ? accommodationsRelevant
        : tripReservations.filter(r => r.category === 'accommodation'),
    relevantDocuments,
    emergencyContacts,
    outstandingTasks: tripTasks.filter(t => !t.completed),
    activeReminders
  };
}
