import type {
  AppState,
  ReminderAnchor,
  ReminderRule,
  TravelTask
} from '../types.ts';
import {
  diffCalendarDays,
  formatLocalDateKey,
  parseDateKeySafe,
  shiftWallDateTime
} from './dateSafety.ts';
import { evaluateDocumentExpiry } from './travelWallet.ts';

/**
 * Honest disclosure of notification infrastructure capabilities in local-first £0 mode.
 */
export const NOTIFICATION_CAPABILITIES = {
  inAppRemindersSupported: true,
  devicePushSupported: false,
  backgroundAlertsSupported: false,
  summary:
    'Reminders operate as in-app notifications computed from your saved records when Trip Planner is open. Device push notifications and closed-app background alerts are not active in this local-first £0 build.'
} as const;

export function defaultReminderRules(): ReminderRule[] {
  return [
    {
      id: 'rule-departure-24h',
      label: 'Flight / Transport Departure (24h before)',
      anchor: 'departure',
      offsetHours: -24,
      enabled: true,
      channel: 'in_app_only'
    },
    {
      id: 'rule-checkin-24h',
      label: 'Flight & Hotel Check-in (24h before)',
      anchor: 'check_in',
      offsetHours: -24,
      enabled: true,
      channel: 'in_app_only'
    },
    {
      id: 'rule-arrival-3h',
      label: 'Arrival & Transfer Prep (3h before)',
      anchor: 'arrival',
      offsetHours: -3,
      enabled: true,
      channel: 'in_app_only'
    },
    {
      id: 'rule-reservation-2h',
      label: 'Reservation & Activity Time (2h before)',
      anchor: 'reservation_time',
      offsetHours: -2,
      enabled: true,
      channel: 'in_app_only'
    },
    {
      id: 'rule-payment-72h',
      label: 'Payment & Cancellation Deadline (3 days before)',
      anchor: 'payment_deadline',
      offsetHours: -72,
      enabled: true,
      channel: 'in_app_only'
    },
    {
      id: 'rule-doc-expiry-180d',
      label: 'Document Expiry Warning (configured lead days)',
      anchor: 'document_expiry',
      offsetHours: -180 * 24,
      enabled: true,
      channel: 'in_app_only'
    },
    {
      id: 'rule-activity-2h',
      label: 'Scheduled Activity Date (2h before)',
      anchor: 'activity_date',
      offsetHours: -2,
      enabled: true,
      channel: 'in_app_only'
    },
    {
      id: 'rule-task-24h',
      label: 'Personal Travel Task Due (24h before)',
      anchor: 'task_due',
      offsetHours: -24,
      enabled: true,
      channel: 'in_app_only'
    }
  ];
}

export interface InAppReminder {
  id: string;
  ruleId: string;
  anchor: ReminderAnchor;
  title: string;
  detail: string;
  triggerDate: string;
  triggerTime?: string;
  eventDate: string;
  eventTime?: string;
  severity: 'critical' | 'attention' | 'info';
  tripId?: string | null;
  sourceType: 'flight' | 'transport' | 'reservation' | 'plan_item' | 'wallet_doc' | 'task';
  sourceId: string;
  channel: 'in_app_only';
  dismissed: boolean;
}

function isWithinReminderHorizon(
  triggerDate: string,
  eventDate: string,
  todayKey: string,
  lookaheadDays = 14
): boolean {
  const daysToTrigger = diffCalendarDays(triggerDate, todayKey);
  const daysToEvent = diffCalendarDays(eventDate, todayKey);
  if (daysToTrigger == null || daysToEvent == null) return false;
  // Show if trigger is already active (<= 0) and event hasn't passed by more than 2 days, OR trigger is within next lookaheadDays
  return (daysToTrigger <= 0 && daysToEvent >= -2) || (daysToTrigger > 0 && daysToTrigger <= lookaheadDays);
}

export function evaluateInAppReminders(
  state: AppState,
  nowDate: Date = new Date(),
  lookaheadDays = 14
): InAppReminder[] {
  if (state.settings?.inAppRemindersEnabled === false) return [];
  const rules = (state.settings?.reminderRules && state.settings.reminderRules.length > 0
    ? state.settings.reminderRules
    : defaultReminderRules()
  ).filter(r => r.enabled);

  const dismissedSet = new Set(state.dismissedReminderIds || []);
  const todayKey = formatLocalDateKey(nowDate);
  const reminders: InAppReminder[] = [];

  const ruleFor = (anchor: ReminderAnchor) => rules.filter(r => r.anchor === anchor);

  // 1. Flight departure, check-in, and arrival reminders
  (state.flightSegments || []).forEach(flt => {
    if (flt.status === 'cancelled' || flt.status === 'arrived' || flt.status === 'landed') return;
    if (parseDateKeySafe(flt.departureDate)) {
      ruleFor('departure').forEach(rule => {
        const shifted = shiftWallDateTime(flt.departureDate, flt.departureTime || '09:00', rule.offsetHours * 60);
        if (!shifted || !isWithinReminderHorizon(shifted.dateKey, flt.departureDate, todayKey, lookaheadDays)) return;
        const id = `rem-${rule.id}-${flt.id}`;
        const daysLeft = diffCalendarDays(flt.departureDate, todayKey) ?? 0;
        reminders.push({
          id,
          ruleId: rule.id,
          anchor: 'departure',
          title: `Flight departure: ${flt.airline} ${flt.flightNumber} (${flt.departureAirportCode} → ${flt.arrivalAirportCode})`,
          detail: `Scheduled ${flt.departureDate} at ${flt.departureTime || 'TBD'} local · Ref ${flt.bookingReference}`,
          triggerDate: shifted.dateKey,
          triggerTime: shifted.time,
          eventDate: flt.departureDate,
          eventTime: flt.departureTime,
          severity: daysLeft <= 1 ? 'critical' : 'attention',
          tripId: flt.tripId,
          sourceType: 'flight',
          sourceId: flt.id,
          channel: 'in_app_only',
          dismissed: dismissedSet.has(id)
        });
      });

      if (flt.checkInStatus !== 'completed') {
        ruleFor('check_in').forEach(rule => {
          const shifted = shiftWallDateTime(flt.departureDate, flt.departureTime || '09:00', rule.offsetHours * 60);
          if (!shifted || !isWithinReminderHorizon(shifted.dateKey, flt.departureDate, todayKey, lookaheadDays)) return;
          const id = `rem-${rule.id}-checkin-${flt.id}`;
          const daysLeft = diffCalendarDays(flt.departureDate, todayKey) ?? 0;
          reminders.push({
            id,
            ruleId: rule.id,
            anchor: 'check_in',
            title: `Check-in open/due: ${flt.airline} ${flt.flightNumber}`,
            detail: `Check-in status is "${(flt.checkInStatus || 'not_open').replace(/_/g, ' ')}" for ${flt.departureDate} departure.`,
            triggerDate: shifted.dateKey,
            triggerTime: shifted.time,
            eventDate: flt.departureDate,
            eventTime: flt.departureTime,
            severity: daysLeft <= 1 ? 'critical' : 'attention',
            tripId: flt.tripId,
            sourceType: 'flight',
            sourceId: flt.id,
            channel: 'in_app_only',
            dismissed: dismissedSet.has(id)
          });
        });
      }
    }

    if (parseDateKeySafe(flt.arrivalDate)) {
      ruleFor('arrival').forEach(rule => {
        const shifted = shiftWallDateTime(flt.arrivalDate, flt.arrivalTime || '12:00', rule.offsetHours * 60);
        if (!shifted || !isWithinReminderHorizon(shifted.dateKey, flt.arrivalDate, todayKey, lookaheadDays)) return;
        const id = `rem-${rule.id}-arr-${flt.id}`;
        reminders.push({
          id,
          ruleId: rule.id,
          anchor: 'arrival',
          title: `Arrival into ${flt.arrivalAirportCode}: ${flt.airline} ${flt.flightNumber}`,
          detail: `Arrives ${flt.arrivalDate} at ${flt.arrivalTime || 'TBD'} local. Confirm transfer & accommodation check-in.`,
          triggerDate: shifted.dateKey,
          triggerTime: shifted.time,
          eventDate: flt.arrivalDate,
          eventTime: flt.arrivalTime,
          severity: 'info',
          tripId: flt.tripId,
          sourceType: 'flight',
          sourceId: flt.id,
          channel: 'in_app_only',
          dismissed: dismissedSet.has(id)
        });
      });
    }
  });

  // 2. Ground/Sea transport departures
  (state.transportSegments || []).forEach(tr => {
    if (tr.status === 'cancelled' || tr.status === 'completed') return;
    if (!parseDateKeySafe(tr.departureDate)) return;
    ruleFor('departure').forEach(rule => {
      const shifted = shiftWallDateTime(tr.departureDate, tr.departureTime || '09:00', rule.offsetHours * 60);
      if (!shifted || !isWithinReminderHorizon(shifted.dateKey, tr.departureDate, todayKey, lookaheadDays)) return;
      const id = `rem-${rule.id}-trn-${tr.id}`;
      const daysLeft = diffCalendarDays(tr.departureDate, todayKey) ?? 0;
      reminders.push({
        id,
        ruleId: rule.id,
        anchor: 'departure',
        title: `Transport departure: ${tr.operator} (${tr.departurePoint} → ${tr.arrivalPoint})`,
        detail: `${tr.mode.replace(/_/g, ' ')} on ${tr.departureDate} at ${tr.departureTime || 'TBD'} local${tr.ticketReference ? ` · Ref ${tr.ticketReference}` : ''}`,
        triggerDate: shifted.dateKey,
        triggerTime: shifted.time,
        eventDate: tr.departureDate,
        eventTime: tr.departureTime,
        severity: daysLeft <= 1 ? 'critical' : 'attention',
        tripId: tr.tripId,
        sourceType: 'transport',
        sourceId: tr.id,
        channel: 'in_app_only',
        dismissed: dismissedSet.has(id)
      });
    });
  });

  // 3. Reservations: check-in, reservation time, cancellation / payment deadlines
  (state.reservations || []).forEach(res => {
    if (res.status === 'cancelled') return;

    if (res.category === 'accommodation' && res.startDate && parseDateKeySafe(res.startDate)) {
      ruleFor('check_in').forEach(rule => {
        const shifted = shiftWallDateTime(
          res.startDate!,
          res.accommodationDetails?.checkInTime || res.startTime || '15:00',
          rule.offsetHours * 60
        );
        if (!shifted || !isWithinReminderHorizon(shifted.dateKey, res.startDate!, todayKey, lookaheadDays)) return;
        const id = `rem-${rule.id}-hotel-${res.id}`;
        reminders.push({
          id,
          ruleId: rule.id,
          anchor: 'check_in',
          title: `Hotel check-in: ${res.supplier}`,
          detail: `Check-in ${res.startDate}${res.accommodationDetails?.checkInTime ? ` from ${res.accommodationDetails.checkInTime}` : ''} · Ref ${res.bookingReference}`,
          triggerDate: shifted.dateKey,
          triggerTime: shifted.time,
          eventDate: res.startDate!,
          eventTime: res.accommodationDetails?.checkInTime || res.startTime || undefined,
          severity: 'attention',
          tripId: res.tripId,
          sourceType: 'reservation',
          sourceId: res.id,
          channel: 'in_app_only',
          dismissed: dismissedSet.has(id)
        });
      });
    } else if (res.startDate && parseDateKeySafe(res.startDate)) {
      ruleFor('reservation_time').forEach(rule => {
        const shifted = shiftWallDateTime(res.startDate!, res.startTime || '10:00', rule.offsetHours * 60);
        if (!shifted || !isWithinReminderHorizon(shifted.dateKey, res.startDate!, todayKey, lookaheadDays)) return;
        const id = `rem-${rule.id}-res-${res.id}`;
        reminders.push({
          id,
          ruleId: rule.id,
          anchor: 'reservation_time',
          title: `Upcoming booking: ${res.supplier}`,
          detail: `${res.startDate}${res.startTime ? ` at ${res.startTime} local` : ''} · Ref ${res.bookingReference}`,
          triggerDate: shifted.dateKey,
          triggerTime: shifted.time,
          eventDate: res.startDate!,
          eventTime: res.startTime || undefined,
          severity: 'info',
          tripId: res.tripId,
          sourceType: 'reservation',
          sourceId: res.id,
          channel: 'in_app_only',
          dismissed: dismissedSet.has(id)
        });
      });
    }

    if (res.cancellationDeadline && parseDateKeySafe(res.cancellationDeadline)) {
      ruleFor('payment_deadline').forEach(rule => {
        const shifted = shiftWallDateTime(res.cancellationDeadline!, '09:00', rule.offsetHours * 60);
        if (!shifted || !isWithinReminderHorizon(shifted.dateKey, res.cancellationDeadline!, todayKey, lookaheadDays)) return;
        const id = `rem-${rule.id}-cxl-${res.id}`;
        const daysLeft = diffCalendarDays(res.cancellationDeadline, todayKey) ?? 0;
        reminders.push({
          id,
          ruleId: rule.id,
          anchor: 'payment_deadline',
          title: `Cancellation / payment deadline: ${res.supplier}`,
          detail: `Deadline ${res.cancellationDeadline} (${daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `${daysLeft}d remaining`}) · Payment: ${res.paymentStatus.replace(/_/g, ' ')}`,
          triggerDate: shifted.dateKey,
          triggerTime: shifted.time,
          eventDate: res.cancellationDeadline!,
          severity: daysLeft <= 3 ? 'critical' : 'attention',
          tripId: res.tripId,
          sourceType: 'reservation',
          sourceId: res.id,
          channel: 'in_app_only',
          dismissed: dismissedSet.has(id)
        });
      });
    }
  });

  // 4. Document expiry reminders
  const docRules = ruleFor('document_expiry');
  if (docRules.length > 0) {
    const primaryLead = state.settings?.documentExpiryReminderDays ?? 180;
    const secondaryLead = state.settings?.secondaryReminderDays ?? 30;
    (state.walletDocuments || []).forEach(doc => {
      if (!doc.expiryDate || !parseDateKeySafe(doc.expiryDate)) return;
      const assessment = evaluateDocumentExpiry(doc, state.trips || [], primaryLead, secondaryLead, nowDate);
      if (
        assessment.expiryState === 'expired' ||
        assessment.expiryState === 'critical' ||
        assessment.expiryState === 'expiring_soon' ||
        assessment.tripConflicts.length > 0
      ) {
        const rule = docRules[0];
        const id = `rem-${rule.id}-doc-${doc.id}`;
        reminders.push({
          id,
          ruleId: rule.id,
          anchor: 'document_expiry',
          title: `Document validity alert: ${doc.name}`,
          detail:
            assessment.tripConflicts[0]?.reason ||
            (assessment.daysRemaining != null && assessment.daysRemaining < 0
              ? `Expired ${Math.abs(assessment.daysRemaining)} day(s) ago (${doc.expiryDate}).`
              : `Expires ${doc.expiryDate} (${assessment.daysRemaining ?? '?'} day(s) left).`),
          triggerDate: todayKey,
          eventDate: doc.expiryDate,
          severity:
            assessment.expiryState === 'expired' || assessment.expiryState === 'critical' || assessment.tripConflicts.length > 0
              ? 'critical'
              : 'attention',
          tripId: doc.tripId || assessment.tripConflicts[0]?.tripId || null,
          sourceType: 'wallet_doc',
          sourceId: doc.id,
          channel: 'in_app_only',
          dismissed: dismissedSet.has(id)
        });
      }
    });
  }

  // 5. Scheduled activities from trips[].planItems
  (state.trips || []).forEach(trip => {
    if (trip.status === 'cancelled' || trip.isArchived) return;
    (trip.planItems || []).forEach(item => {
      if (item.status === 'cancelled' || !item.date || !parseDateKeySafe(item.date)) return;
      ruleFor('activity_date').forEach(rule => {
        const shifted = shiftWallDateTime(item.date!, item.time || '10:00', rule.offsetHours * 60);
        if (!shifted || !isWithinReminderHorizon(shifted.dateKey, item.date!, todayKey, lookaheadDays)) return;
        const id = `rem-${rule.id}-plan-${trip.id}-${item.id}`;
        reminders.push({
          id,
          ruleId: rule.id,
          anchor: 'activity_date',
          title: `Planned activity: ${item.name} (${trip.name})`,
          detail: `${item.date}${item.time ? ` at ${item.time} local` : ''}${item.location ? ` · ${item.location}` : ''}`,
          triggerDate: shifted.dateKey,
          triggerTime: shifted.time,
          eventDate: item.date!,
          eventTime: item.time || undefined,
          severity: 'info',
          tripId: trip.id,
          sourceType: 'plan_item',
          sourceId: item.id,
          channel: 'in_app_only',
          dismissed: dismissedSet.has(id)
        });
      });
    });
  });

  // 6. Open Travel Tasks with due dates
  (state.travelTasks || []).forEach(task => {
    if (task.completed || !task.dueDate || !parseDateKeySafe(task.dueDate)) return;
    const daysLeft = diffCalendarDays(task.dueDate, todayKey);
    if (daysLeft == null) return;
    ruleFor('task_due').forEach(rule => {
      const shifted = shiftWallDateTime(task.dueDate!, task.dueTime || '09:00', rule.offsetHours * 60);
      if (!shifted) return;
      if (daysLeft < 0 || isWithinReminderHorizon(shifted.dateKey, task.dueDate!, todayKey, lookaheadDays)) {
        const id = `rem-${rule.id}-task-${task.id}`;
        reminders.push({
          id,
          ruleId: rule.id,
          anchor: 'task_due',
          title: daysLeft < 0 ? `Overdue task: ${task.title}` : `Task due: ${task.title}`,
          detail: `Due ${task.dueDate}${task.dueTime ? ` at ${task.dueTime}` : ''} · Priority: ${task.priority}`,
          triggerDate: shifted.dateKey,
          triggerTime: shifted.time,
          eventDate: task.dueDate!,
          eventTime: task.dueTime || undefined,
          severity: daysLeft < 0 || task.priority === 'urgent' ? 'critical' : daysLeft <= 2 ? 'attention' : 'info',
          tripId: task.tripId || null,
          sourceType: 'task',
          sourceId: task.id,
          channel: 'in_app_only',
          dismissed: dismissedSet.has(id)
        });
      }
    });
  });

  const enabledCategories = Array.isArray(state.settings?.reminderCategoriesEnabled)
    ? new Set(state.settings!.reminderCategoriesEnabled)
    : null;

  const filteredReminders = enabledCategories
    ? reminders.filter(r => {
        if (r.sourceType === 'wallet_doc') return enabledCategories.has('documents');
        if (r.sourceType === 'reservation') return enabledCategories.has('reservations');
        if (r.sourceType === 'task') return enabledCategories.has('tasks');
        if (r.sourceType === 'plan_item') return enabledCategories.has('calendar');
        if (r.sourceType === 'flight' || r.sourceType === 'transport') {
          return enabledCategories.has('reservations') || enabledCategories.has('calendar');
        }
        return true;
      })
    : reminders;

  const sevRank: Record<InAppReminder['severity'], number> = { critical: 0, attention: 1, info: 2 };
  return filteredReminders.sort(
    (a, b) =>
      Number(a.dismissed) - Number(b.dismissed) ||
      sevRank[a.severity] - sevRank[b.severity] ||
      a.eventDate.localeCompare(b.eventDate)
  );
}

export function classifyTaskTiming(task: TravelTask, todayKey: string): 'completed' | 'overdue' | 'due_today' | 'upcoming' | 'unscheduled' {
  if (task.completed) return 'completed';
  if (!task.dueDate || !parseDateKeySafe(task.dueDate)) return 'unscheduled';
  const diff = diffCalendarDays(task.dueDate, todayKey);
  if (diff == null) return 'unscheduled';
  if (diff < 0) return 'overdue';
  if (diff === 0) return 'due_today';
  return 'upcoming';
}
