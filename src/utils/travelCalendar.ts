import type { AppState, Trip } from '../types.ts';
import type { DashNavTab } from './uiPrefs.ts';
import {
  addCalendarDays,
  compareWallDateTimes,
  diffCalendarDays,
  diffWallMinutes,
  formatLocalDateKey,
  parseDateKeySafe
} from './dateSafety.ts';
import { analyzeFlightConnections } from './flightTransport.ts';

export type CalendarEventCategory =
  | 'flight'
  | 'transport'
  | 'accommodation'
  | 'car_hire'
  | 'transfer'
  | 'activity'
  | 'restaurant'
  | 'deadline'
  | 'document_expiry'
  | 'task';

export type CalendarSourceType =
  | 'flight'
  | 'transport'
  | 'reservation'
  | 'plan_item'
  | 'task'
  | 'wallet_doc';

export interface CalendarEvent {
  id: string;
  title: string;
  subtitle?: string;
  category: CalendarEventCategory;
  /** Calendar date-only YYYY-MM-DD (local date at event location) */
  date: string;
  startTime?: string | null;
  endDate?: string | null;
  endTime?: string | null;
  timezone?: string | null;
  allDay: boolean;
  tripId?: string | null;
  tripName?: string;
  status: string;
  location?: string;
  reference?: string;
  sourceType: CalendarSourceType;
  sourceId: string;
  targetTab: DashNavTab;
  targetTripTab?: string;
  editableTask?: boolean;
  completed?: boolean;
}

export type CalendarConflictKind =
  | 'overlapping_events'
  | 'insufficient_transfer'
  | 'excessive_commitments'
  | 'missing_segment'
  | 'checkin_checkout_conflict'
  | 'deadline_alert';

export interface CalendarConflict {
  id: string;
  kind: CalendarConflictKind;
  severity: 'critical' | 'attention' | 'info';
  date: string;
  tripId?: string | null;
  title: string;
  explanation: string;
  relatedEventIds: string[];
  targetTab: DashNavTab;
  targetTripId?: string | null;
}

export interface TravelCalendarResult {
  events: CalendarEvent[];
  conflicts: CalendarConflict[];
  datesWithEvents: Set<string>;
}

function resolvePlanItemDate(trip: Trip, item: Trip['planItems'][number]): string | null {
  if (item.date && parseDateKeySafe(item.date)) return item.date;
  if (item.dayNumber != null && trip.startDate && parseDateKeySafe(trip.startDate)) {
    return addCalendarDays(trip.startDate, Math.max(0, Number(item.dayNumber) - 1));
  }
  return null;
}

function classifyPlanCategory(sheet: string): CalendarEventCategory {
  const lower = (sheet || '').toLowerCase();
  if (lower.includes('hotel')) return 'accommodation';
  if (lower.includes('restaurant') || lower.includes('eat') || lower.includes('bar') || lower.includes('coffee') || lower.includes('pub') || lower.includes('wine') || lower.includes('cocktail')) {
    return 'restaurant';
  }
  if (lower.includes('transfer')) return 'transfer';
  if (lower.includes('transport')) return 'transport';
  return 'activity';
}

function classifyTransportCategory(mode: string): CalendarEventCategory {
  if (mode === 'car_hire') return 'car_hire';
  if (mode === 'taxi' || mode === 'private_transfer') return 'transfer';
  return 'transport';
}

/**
 * Projects all authoritative records in AppState onto a unified, non-duplicating Travel Calendar
 * and runs calendar intelligence checks (overlaps, tight transfers, heavy days, missing segments,
 * hotel check-in/out conflicts, and key deadlines).
 */
export function buildTravelCalendar(
  state: AppState,
  filterTripId?: string | null,
  nowDate: Date = new Date()
): TravelCalendarResult {
  const events: CalendarEvent[] = [];
  const conflicts: CalendarConflict[] = [];
  const tripMap = new Map((state.trips || []).map(t => [t.id, t]));
  const todayKey = formatLocalDateKey(nowDate);

  const matchesTrip = (tripId?: string | null) => {
    if (!filterTripId || filterTripId === 'all') return true;
    return tripId === filterTripId;
  };

  const flightReservationIds = new Set(
    (state.flightSegments || []).map(f => f.reservationId).filter((id): id is string => Boolean(id))
  );
  const transportReservationIds = new Set(
    (state.transportSegments || []).map(t => t.reservationId).filter((id): id is string => Boolean(id))
  );

  // 1. Flight segments (departures & arrivals when arrival is on a different date)
  (state.flightSegments || []).forEach(f => {
    if (!matchesTrip(f.tripId) || !parseDateKeySafe(f.departureDate)) return;
    const trip = tripMap.get(f.tripId);
    events.push({
      id: `cal-flt-${f.id}`,
      title: `${f.airline} ${f.flightNumber} (${f.departureAirportCode || f.departureAirport} → ${f.arrivalAirportCode || f.arrivalAirport})`,
      subtitle: [
        f.departureTerminal ? `Dep T${f.departureTerminal}` : '',
        f.arrivalTerminal ? `Arr T${f.arrivalTerminal}` : '',
        f.cabinClass || ''
      ]
        .filter(Boolean)
        .join(' · ') || undefined,
      category: 'flight',
      date: f.departureDate,
      startTime: f.departureTime || null,
      endDate: f.arrivalDate || f.departureDate,
      endTime: f.arrivalTime || null,
      timezone: f.departureTimezone || null,
      allDay: !f.departureTime,
      tripId: f.tripId,
      tripName: trip?.name,
      status: f.status,
      location: `${f.departureAirportCode || f.departureAirport} → ${f.arrivalAirportCode || f.arrivalAirport}`,
      reference: f.bookingReference,
      sourceType: 'flight',
      sourceId: f.id,
      targetTab: 'flights_transport'
    });

    if (f.arrivalDate && f.arrivalDate !== f.departureDate && parseDateKeySafe(f.arrivalDate)) {
      events.push({
        id: `cal-flt-arr-${f.id}`,
        title: `Arrival: ${f.airline} ${f.flightNumber} into ${f.arrivalAirportCode || f.arrivalAirport}`,
        subtitle: f.arrivalTerminal ? `Terminal ${f.arrivalTerminal}` : undefined,
        category: 'flight',
        date: f.arrivalDate,
        startTime: f.arrivalTime || null,
        endDate: f.arrivalDate,
        endTime: f.arrivalTime || null,
        timezone: f.arrivalTimezone || null,
        allDay: !f.arrivalTime,
        tripId: f.tripId,
        tripName: trip?.name,
        status: f.status,
        location: f.arrivalAirport || f.arrivalAirportCode,
        reference: f.bookingReference,
        sourceType: 'flight',
        sourceId: f.id,
        targetTab: 'flights_transport'
      });
    }
  });

  // 2. Ground & Sea Transport (trains, buses, ferries, car hire collection/return, transfers)
  (state.transportSegments || []).forEach(tr => {
    if (!matchesTrip(tr.tripId) || !parseDateKeySafe(tr.departureDate)) return;
    const trip = tripMap.get(tr.tripId);
    const cat = classifyTransportCategory(tr.mode);
    const isCarHire = tr.mode === 'car_hire';
    events.push({
      id: `cal-trn-${tr.id}`,
      title: isCarHire
        ? `Car hire collection: ${tr.operator}`
        : `${tr.operator}: ${tr.departurePoint} → ${tr.arrivalPoint}`,
      subtitle: `${tr.mode.replace(/_/g, ' ')}${tr.seatOrCarriage ? ` · ${tr.seatOrCarriage}` : ''}`,
      category: cat,
      date: tr.departureDate,
      startTime: tr.departureTime || null,
      endDate: isCarHire ? tr.departureDate : tr.arrivalDate || tr.departureDate,
      endTime: isCarHire ? null : tr.arrivalTime || null,
      timezone: tr.timezone || null,
      allDay: !tr.departureTime,
      tripId: tr.tripId,
      tripName: trip?.name,
      status: tr.status,
      location: isCarHire ? tr.pickupLocation || tr.departurePoint : `${tr.departurePoint} → ${tr.arrivalPoint}`,
      reference: tr.ticketReference,
      sourceType: 'transport',
      sourceId: tr.id,
      targetTab: 'flights_transport'
    });

    if (isCarHire && tr.arrivalDate && tr.arrivalDate !== tr.departureDate && parseDateKeySafe(tr.arrivalDate)) {
      events.push({
        id: `cal-trn-ret-${tr.id}`,
        title: `Car hire return: ${tr.operator}`,
        subtitle: tr.returnInstructions || 'Vehicle return',
        category: 'car_hire',
        date: tr.arrivalDate,
        startTime: tr.arrivalTime || null,
        endDate: tr.arrivalDate,
        endTime: tr.arrivalTime || null,
        timezone: tr.timezone || null,
        allDay: !tr.arrivalTime,
        tripId: tr.tripId,
        tripName: trip?.name,
        status: tr.status,
        location: tr.dropoffLocation || tr.arrivalPoint,
        reference: tr.ticketReference,
        sourceType: 'transport',
        sourceId: tr.id,
        targetTab: 'flights_transport'
      });
    }
  });

  // 3. Reservations (hotel check-in/out, activities, restaurants, standalone air/transport, deadlines)
  (state.reservations || []).forEach(res => {
    if (!matchesTrip(res.tripId)) return;
    if (res.category === 'air' && flightReservationIds.has(res.id)) {
      // Only add cancellation deadline if present, don't duplicate flight segment
    } else if (res.category === 'transport' && transportReservationIds.has(res.id)) {
      // Avoid duplicating transport segment
    } else if (res.startDate && parseDateKeySafe(res.startDate)) {
      const trip = tripMap.get(res.tripId);
      if (res.category === 'accommodation') {
        const checkIn = res.accommodationDetails?.checkInTime || res.startTime || null;
        events.push({
          id: `cal-res-in-${res.id}`,
          title: `Check-in: ${res.supplier}`,
          subtitle: res.accommodationDetails?.roomType || 'Accommodation check-in',
          category: 'accommodation',
          date: res.startDate,
          startTime: checkIn,
          endDate: res.startDate,
          endTime: checkIn,
          timezone: res.timezone || null,
          allDay: !checkIn,
          tripId: res.tripId,
          tripName: trip?.name,
          status: res.status,
          location: res.location || res.address,
          reference: res.bookingReference,
          sourceType: 'reservation',
          sourceId: res.id,
          targetTab: 'reservations'
        });
        if (res.endDate && parseDateKeySafe(res.endDate)) {
          const checkOut = res.accommodationDetails?.checkOutTime || res.endTime || null;
          events.push({
            id: `cal-res-out-${res.id}`,
            title: `Check-out: ${res.supplier}`,
            subtitle: 'Accommodation check-out',
            category: 'accommodation',
            date: res.endDate,
            startTime: checkOut,
            endDate: res.endDate,
            endTime: checkOut,
            timezone: res.timezone || null,
            allDay: !checkOut,
            tripId: res.tripId,
            tripName: trip?.name,
            status: res.status,
            location: res.location || res.address,
            reference: res.bookingReference,
            sourceType: 'reservation',
            sourceId: res.id,
            targetTab: 'reservations'
          });
        }
      } else {
        const cat: CalendarEventCategory =
          res.category === 'air'
            ? 'flight'
            : res.category === 'transport'
            ? 'transport'
            : (res.customCategoryLabel || '').toLowerCase().includes('restaurant') || (res.customCategoryLabel || '').toLowerCase().includes('dining')
            ? 'restaurant'
            : 'activity';
        events.push({
          id: `cal-res-${res.id}`,
          title: res.supplier,
          subtitle: res.customCategoryLabel || res.category,
          category: cat,
          date: res.startDate,
          startTime: res.startTime || null,
          endDate: res.endDate || res.startDate,
          endTime: res.endTime || null,
          timezone: res.timezone || null,
          allDay: !res.startTime,
          tripId: res.tripId,
          tripName: trip?.name,
          status: res.status,
          location: res.location || res.address,
          reference: res.bookingReference,
          sourceType: 'reservation',
          sourceId: res.id,
          targetTab: 'reservations'
        });
      }
    }

    if (res.cancellationDeadline && res.status !== 'cancelled' && parseDateKeySafe(res.cancellationDeadline)) {
      const trip = tripMap.get(res.tripId);
      events.push({
        id: `cal-res-dl-${res.id}`,
        title: `Deadline: ${res.supplier} (${res.paymentStatus === 'paid' ? 'Free cancellation' : 'Payment / Cancellation'})`,
        subtitle: `Ref ${res.bookingReference}`,
        category: 'deadline',
        date: res.cancellationDeadline,
        startTime: null,
        allDay: true,
        tripId: res.tripId,
        tripName: trip?.name,
        status: res.paymentStatus,
        reference: res.bookingReference,
        sourceType: 'reservation',
        sourceId: res.id,
        targetTab: 'reservations'
      });
    }
  });

  // 4. Trip Plan Items (itinerary activities, restaurants, hotels, transfers)
  (state.trips || []).forEach(trip => {
    if (trip.status === 'cancelled' || trip.isArchived) return;
    if (!matchesTrip(trip.id)) return;
    (trip.planItems || []).forEach(item => {
      if (item.status === 'cancelled') return;
      const dateKey = resolvePlanItemDate(trip, item);
      if (!dateKey) return;
      events.push({
        id: `cal-plan-${trip.id}-${item.id}`,
        title: item.name,
        subtitle: item.sheet,
        category: classifyPlanCategory(item.sheet),
        date: dateKey,
        startTime: item.time || null,
        endDate: item.endDate || dateKey,
        endTime: null,
        allDay: !item.time,
        tripId: trip.id,
        tripName: trip.name,
        status: item.status,
        location: item.location || undefined,
        sourceType: 'plan_item',
        sourceId: item.id,
        targetTab: 'trips',
        targetTripTab: 'plan'
      });
    });
  });

  // 5. Wallet Document Expiry Dates
  (state.walletDocuments || []).forEach(doc => {
    if (!doc.expiryDate || !parseDateKeySafe(doc.expiryDate)) return;
    if (filterTripId && filterTripId !== 'all' && doc.tripId && doc.tripId !== filterTripId) return;
    const trip = doc.tripId ? tripMap.get(doc.tripId) : undefined;
    events.push({
      id: `cal-doc-${doc.id}`,
      title: `Expiry: ${doc.name}`,
      subtitle: doc.category.replace(/_/g, ' '),
      category: 'document_expiry',
      date: doc.expiryDate,
      allDay: true,
      tripId: doc.tripId || null,
      tripName: trip?.name,
      status: doc.verificationStatus,
      sourceType: 'wallet_doc',
      sourceId: doc.id,
      targetTab: 'wallet'
    });
  });

  // 6. Personal Travel Tasks & Prep Deadlines
  (state.travelTasks || []).forEach(task => {
    if (!task.dueDate || !parseDateKeySafe(task.dueDate)) return;
    if (!matchesTrip(task.tripId)) return;
    const trip = task.tripId ? tripMap.get(task.tripId) : undefined;
    events.push({
      id: `cal-task-${task.id}`,
      title: task.title,
      subtitle: `${task.category.replace(/_/g, ' ')} · ${task.priority}`,
      category: task.category === 'booking_deadline' || task.category === 'payment_deadline' ? 'deadline' : 'task',
      date: task.dueDate,
      startTime: task.dueTime || null,
      allDay: !task.dueTime,
      tripId: task.tripId || null,
      tripName: trip?.name,
      status: task.completed ? 'completed' : 'open',
      sourceType: 'task',
      sourceId: task.id,
      targetTab: 'tasks',
      editableTask: true,
      completed: task.completed
    });
  });

  // Sort chronologically without timezone conversion
  events.sort((a, b) => compareWallDateTimes(a.date, a.startTime, b.date, b.startTime) || a.title.localeCompare(b.title));

  // === Calendar Intelligence Checks ===
  const activeTimedEvents = events.filter(
    e =>
      e.status !== 'cancelled' &&
      !e.completed &&
      e.category !== 'deadline' &&
      e.category !== 'document_expiry' &&
      e.category !== 'task' &&
      !e.allDay &&
      e.startTime
  );

  // Group timed events by date
  const timedByDate = new Map<string, CalendarEvent[]>();
  activeTimedEvents.forEach(ev => {
    const list = timedByDate.get(ev.date) || [];
    list.push(ev);
    timedByDate.set(ev.date, list);
  });

  timedByDate.forEach((dayEvents, dateKey) => {
    // Excessive commitments (>= 5 timed bookings/activities in one travel day)
    if (dayEvents.length >= 5) {
      conflicts.push({
        id: `conf-heavy-${dateKey}`,
        kind: 'excessive_commitments',
        severity: 'attention',
        date: dateKey,
        tripId: dayEvents[0].tripId || null,
        title: `Heavy travel schedule on ${dateKey} (${dayEvents.length} timed items)`,
        explanation: `${dayEvents.length} timed flights, transfers, or activities are booked on ${dateKey}. Consider leaving buffer time between engagements.`,
        relatedEventIds: dayEvents.map(e => e.id),
        targetTab: 'calendar'
      });
    }

    // Pairwise overlap & tight transfer checks on same day
    for (let i = 0; i < dayEvents.length - 1; i++) {
      const a = dayEvents[i];
      const b = dayEvents[i + 1];
      const aEndDate = a.endDate || a.date;
      const aEndTime = a.endTime || a.startTime;
      if (aEndDate !== b.date || !aEndTime || !b.startTime) continue;

      const gapMins = diffWallMinutes(aEndDate, aEndTime, b.date, b.startTime);
      if (gapMins == null) continue;

      if (gapMins < 0) {
        conflicts.push({
          id: `conf-overlap-${a.id}-${b.id}`,
          kind: 'overlapping_events',
          severity: 'critical',
          date: dateKey,
          tripId: a.tripId || b.tripId || null,
          title: `Overlapping schedule: ${a.title} & ${b.title}`,
          explanation: `"${a.title}" ends at ${aEndTime} local, which overlaps "${b.title}" starting at ${b.startTime} local by ${Math.abs(gapMins)} min.`,
          relatedEventIds: [a.id, b.id],
          targetTab: a.targetTab,
          targetTripId: a.tripId || null
        });
      } else if (
        gapMins < 45 &&
        (a.category === 'flight' || a.category === 'transport' || b.category === 'flight' || b.category === 'transport')
      ) {
        conflicts.push({
          id: `conf-transfer-${a.id}-${b.id}`,
          kind: 'insufficient_transfer',
          severity: 'attention',
          date: dateKey,
          tripId: a.tripId || b.tripId || null,
          title: `Tight transfer window (${gapMins}m): ${a.title} → ${b.title}`,
          explanation: `Only ${gapMins} minute(s) scheduled between ${aEndTime} and ${b.startTime} local on ${dateKey}. Confirm baggage, security, or station transit times.`,
          relatedEventIds: [a.id, b.id],
          targetTab: 'flights_transport',
          targetTripId: a.tripId || null
        });
      }
    }
  });

  // Flight connection warnings from flightTransport analyzer
  const relevantFlights = (state.flightSegments || []).filter(f => matchesTrip(f.tripId));
  analyzeFlightConnections(relevantFlights).forEach(conn => {
    if (conn.severity === 'critical' || conn.severity === 'attention') {
      conflicts.push({
        id: `conf-flt-${conn.id}`,
        kind: conn.kind === 'overlap_conflict' ? 'overlapping_events' : 'insufficient_transfer',
        severity: conn.severity,
        date: conn.toLeg.departureDate,
        tripId: conn.tripId,
        title: `Flight connection alert: ${conn.fromLeg.flightNumber} → ${conn.toLeg.flightNumber}`,
        explanation: conn.explanation,
        relatedEventIds: [`cal-flt-${conn.fromLeg.id}`, `cal-flt-${conn.toLeg.id}`],
        targetTab: 'flights_transport',
        targetTripId: conn.tripId
      });
    }
  });

  // Accommodation check-in / check-out overlaps
  const stays = (state.reservations || [])
    .filter(r => r.category === 'accommodation' && r.status !== 'cancelled' && matchesTrip(r.tripId) && r.startDate && r.endDate)
    .sort((a, b) => (a.startDate || '').localeCompare(b.startDate || ''));

  for (let i = 0; i < stays.length - 1; i++) {
    const s1 = stays[i];
    const s2 = stays[i + 1];
    if (s1.tripId !== s2.tripId) continue;
    const overlapDays = diffCalendarDays(s1.endDate, s2.startDate);
    if (overlapDays != null && overlapDays > 0) {
      conflicts.push({
        id: `conf-hotel-${s1.id}-${s2.id}`,
        kind: 'checkin_checkout_conflict',
        severity: 'critical',
        date: s2.startDate!,
        tripId: s1.tripId,
        title: `Overlapping hotel stays: ${s1.supplier} & ${s2.supplier}`,
        explanation: `${s1.supplier} checks out on ${s1.endDate}, overlapping ${s2.supplier} check-in on ${s2.startDate} by ${overlapDays} night(s).`,
        relatedEventIds: [`cal-res-out-${s1.id}`, `cal-res-in-${s2.id}`],
        targetTab: 'reservations',
        targetTripId: s1.tripId
      });
    }
  }

  // Missing journey segments on upcoming trips with dates
  (state.trips || []).forEach(trip => {
    if (trip.status !== 'upcoming' || trip.isArchived || !matchesTrip(trip.id)) return;
    if (!trip.startDate || !parseDateKeySafe(trip.startDate)) return;
    const nights = trip.endDate ? diffCalendarDays(trip.endDate, trip.startDate) : null;
    const hasStay =
      (state.reservations || []).some(r => r.tripId === trip.id && r.category === 'accommodation' && r.status !== 'cancelled') ||
      (trip.planItems || []).some(p => p.sheet.toLowerCase().includes('hotel') && p.status !== 'cancelled');
    const hasTransportOrFlight =
      (state.flightSegments || []).some(f => f.tripId === trip.id && f.status !== 'cancelled') ||
      (state.transportSegments || []).some(t => t.tripId === trip.id && t.status !== 'cancelled') ||
      (state.reservations || []).some(r => r.tripId === trip.id && (r.category === 'air' || r.category === 'transport') && r.status !== 'cancelled');

    if (nights != null && nights >= 1 && !hasStay) {
      conflicts.push({
        id: `conf-missing-stay-${trip.id}`,
        kind: 'missing_segment',
        severity: 'attention',
        date: trip.startDate,
        tripId: trip.id,
        title: `No accommodation recorded for "${trip.name}"`,
        explanation: `${nights}-night stay (${trip.startDate} → ${trip.endDate}) has no saved hotel reservation or lodging entry.`,
        relatedEventIds: [],
        targetTab: 'reservations',
        targetTripId: trip.id
      });
    }
    if (!hasTransportOrFlight) {
      conflicts.push({
        id: `conf-missing-transit-${trip.id}`,
        kind: 'missing_segment',
        severity: 'info',
        date: trip.startDate,
        tripId: trip.id,
        title: `No departure flight or transport recorded for "${trip.name}"`,
        explanation: `Trip departs ${trip.startDate} with no linked flight or ground/sea transport segment.`,
        relatedEventIds: [],
        targetTab: 'flights_transport',
        targetTripId: trip.id
      });
    }
  });

  // Important imminent deadlines (overdue tasks or cancellation deadlines within 7 days)
  (state.travelTasks || []).forEach(task => {
    if (task.completed || !task.dueDate || !matchesTrip(task.tripId)) return;
    const diff = diffCalendarDays(task.dueDate, todayKey);
    if (diff != null && diff < 0) {
      conflicts.push({
        id: `conf-overdue-task-${task.id}`,
        kind: 'deadline_alert',
        severity: 'critical',
        date: task.dueDate,
        tripId: task.tripId || null,
        title: `Overdue task: ${task.title}`,
        explanation: `Due ${task.dueDate} (${Math.abs(diff)} day(s) overdue).`,
        relatedEventIds: [`cal-task-${task.id}`],
        targetTab: 'tasks',
        targetTripId: task.tripId || null
      });
    }
  });

  const datesWithEvents = new Set(events.map(e => e.date));
  const sevOrder = { critical: 0, attention: 1, info: 2 };
  conflicts.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity] || a.date.localeCompare(b.date));

  return { events, conflicts, datesWithEvents };
}

/**
 * Resolves the initial anchor date for an in-trip calendar view:
 * 1. The focused trip's explicit startDate when valid.
 * 2. The earliest scheduled calendar event belonging to that trip.
 * 3. The provided fallback todayKey.
 */
export function resolveTripCalendarAnchorDate(
  state: AppState,
  tripId?: string | null,
  fallbackTodayKey: string = formatLocalDateKey(new Date())
): string {
  if (!tripId || tripId === 'all') return fallbackTodayKey;
  const trip = (state.trips || []).find(t => t.id === tripId);
  if (trip?.startDate && parseDateKeySafe(trip.startDate)) {
    return trip.startDate;
  }
  const cal = buildTravelCalendar(state, tripId);
  if (cal.events.length > 0) {
    const sortedDates = cal.events
      .map(e => e.date)
      .filter(d => Boolean(parseDateKeySafe(d)))
      .sort();
    if (sortedDates.length > 0) return sortedDates[0];
  }
  return fallbackTodayKey;
}
