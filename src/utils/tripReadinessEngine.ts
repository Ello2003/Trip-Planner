import type { AppState, Trip } from '../types.ts';
import type { DashNavTab } from './uiPrefs.ts';
import { diffCalendarDays, formatLocalDateKey, parseDateKeySafe } from './dateSafety.ts';
import { analyzeFlightConnections } from './flightTransport.ts';
import { evaluateDocumentExpiry } from './travelWallet.ts';
import { budgetCountedTotal } from './helpers.ts';

export type ReadinessState =
  | 'not_started'
  | 'in_progress'
  | 'attention_required'
  | 'ready'
  | 'completed';

export type ReadinessDimensionId =
  | 'traveller_info'
  | 'travel_documents'
  | 'visa_entry'
  | 'travel_insurance'
  | 'flights_transport'
  | 'accommodation'
  | 'transfers'
  | 'activities_reservations'
  | 'payments_costs'
  | 'packing_prep'
  | 'important_deadlines'
  | 'missing_info';

export interface ReadinessWarning {
  id: string;
  dimensionId: ReadinessDimensionId;
  severity: 'critical' | 'attention' | 'info';
  mandatory: boolean;
  whatIsMissing: string;
  whyItMatters: string;
  relatedRecordLabel: string;
  relatedRecordId?: string;
  actionLabel: string;
  targetTab: DashNavTab;
  targetTripTab?: string;
}

export interface ReadinessDimensionResult {
  id: ReadinessDimensionId;
  label: string;
  mandatory: boolean;
  weight: number;
  earnedWeight: number;
  state: ReadinessState;
  summary: string;
  evidence: string[];
  warnings: ReadinessWarning[];
  targetTab: DashNavTab;
  targetTripTab?: string;
}

export interface TripReadinessAssessment {
  tripId: string;
  tripName: string;
  assessedAtIso: string;
  overallState: ReadinessState;
  score: number;
  mandatoryReadyCount: number;
  mandatoryTotalCount: number;
  optionalReadyCount: number;
  optionalTotalCount: number;
  dimensions: ReadinessDimensionResult[];
  warnings: ReadinessWarning[];
  upcomingDeadlines: { label: string; date: string; source: string; targetTab: DashNavTab }[];
  completedTaskCount: number;
  openTaskCount: number;
  methodologyNote: string;
  legalDisclaimer: string;
}

/**
 * Transparent, deterministic readiness scoring methodology:
 * - Mandatory dimensions carry weight 10; optional dimensions carry weight 5.
 * - State credits: ready / completed = 100% weight; in_progress = 50% weight;
 *   not_started / attention_required = 0% weight.
 * - Overall score = round((sum(earnedWeight) / sum(activeWeight)) * 100).
 * - Overall state becomes 'attention_required' if any mandatory dimension is in 'attention_required'.
 */
export const READINESS_SCORING_METHODOLOGY =
  'Weighted 12-dimension evaluation: mandatory dimensions carry 10 points each and optional dimensions carry 5 points each. Ready/Completed awards 100% of dimension weight, In Progress awards 50%, and Not Started or Attention Required awards 0%. Overall status reflects mandatory readiness and critical warnings—never an unverified legal clearance.';

export const READINESS_LEGAL_DISCLAIMER =
  'Visa, passport validity, and entry requirement assessments reflect only your locally saved records and are not definitive legal or immigration advice. Always verify official government and airline entry rules prior to departure.';

function creditForState(weight: number, state: ReadinessState): number {
  if (state === 'ready' || state === 'completed') return weight;
  if (state === 'in_progress') return Math.round(weight * 0.5);
  return 0;
}

export function evaluateTripReadiness(
  trip: Trip,
  state: AppState,
  nowDate: Date = new Date()
): TripReadinessAssessment {
  const todayKey = formatLocalDateKey(nowDate);
  const lead1 = state.settings?.documentExpiryReminderDays ?? 180;
  const lead2 = state.settings?.secondaryReminderDays ?? 30;
  const isCompletedTrip = trip.status === 'completed';

  const tripTravellers = (state.travellers || []).filter(
    t => (trip.travellerIds || []).includes(t.id) || (trip.travellerIds?.length === 0 && t.isPrimary)
  );
  const tripReservations = (state.reservations || []).filter(r => r.tripId === trip.id && r.status !== 'cancelled');
  const tripFlights = (state.flightSegments || []).filter(f => f.tripId === trip.id && f.status !== 'cancelled');
  const tripTransports = (state.transportSegments || []).filter(t => t.tripId === trip.id && t.status !== 'cancelled');
  const tripTasks = (state.travelTasks || []).filter(t => t.tripId === trip.id);
  const tripDocs = (state.walletDocuments || []).filter(
    d =>
      d.tripId === trip.id ||
      (d.holderTravellerId && tripTravellers.some(tr => tr.id === d.holderTravellerId)) ||
      (!d.tripId && (d.category === 'passport' || d.category === 'visa' || d.category === 'travel_insurance'))
  );
  const tripReqs = (state.travelRequirements || []).filter(
    r =>
      r.tripId === trip.id ||
      (trip.country && r.country.toLowerCase() === trip.country.toLowerCase())
  );
  const tripInboxPending = (state.travelInbox || []).filter(
    i =>
      (i.tripId === trip.id || !i.tripId) &&
      (i.lifecycle === 'review_required' || i.lifecycle === 'duplicate_suspected' || i.lifecycle === 'needs_attention')
  );

  const dimensions: ReadinessDimensionResult[] = [];
  const allWarnings: ReadinessWarning[] = [];

  const pushDim = (
    dim: Omit<ReadinessDimensionResult, 'earnedWeight'>
  ) => {
    const earnedWeight = creditForState(dim.weight, dim.state);
    dimensions.push({ ...dim, earnedWeight });
    allWarnings.push(...dim.warnings);
  };

  // 1. Traveller information (Mandatory, weight 10)
  {
    const warnings: ReadinessWarning[] = [];
    let dState: ReadinessState = 'ready';
    const evidence: string[] = [];

    if (tripTravellers.length === 0) {
      dState = 'not_started';
      warnings.push({
        id: `rw-trv-none-${trip.id}`,
        dimensionId: 'traveller_info',
        severity: 'attention',
        mandatory: true,
        whatIsMissing: 'No traveller profile assigned to this trip.',
        whyItMatters: 'Passport validity checks, emergency contacts, and booking links require at least one traveller profile.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Assign Traveller Profile',
        targetTab: 'travellers'
      });
    } else {
      evidence.push(`${tripTravellers.length} traveller profile(s) linked`);
      const incomplete = tripTravellers.filter(t => !t.legalTravelName?.trim() || !t.emergencyContact?.phone?.trim());
      if (incomplete.length > 0) {
        dState = 'in_progress';
        incomplete.forEach(tr => {
          warnings.push({
            id: `rw-trv-gap-${trip.id}-${tr.id}`,
            dimensionId: 'traveller_info',
            severity: 'attention',
            mandatory: true,
            whatIsMissing: `Missing legal travel name or emergency contact phone for ${tr.preferredName}.`,
            whyItMatters: 'Airlines require exact legal travel names and emergency contacts are essential during disruption.',
            relatedRecordLabel: tr.preferredName,
            relatedRecordId: tr.id,
            actionLabel: 'Complete Traveller Profile',
            targetTab: 'travellers'
          });
        });
      }
    }

    pushDim({
      id: 'traveller_info',
      label: 'Traveller Information',
      mandatory: true,
      weight: 10,
      state: isCompletedTrip && dState === 'ready' ? 'completed' : dState,
      summary: tripTravellers.length ? `${tripTravellers.length} profile(s) linked` : 'No traveller profile linked',
      evidence,
      warnings,
      targetTab: 'travellers'
    });
  }

  // 2. Travel documents (Mandatory, weight 10)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    const idDocs = tripDocs.filter(d => d.category === 'passport' || d.category === 'national_id' || d.category === 'visa');
    let dState: ReadinessState = 'ready';

    if (idDocs.length === 0) {
      dState = 'not_started';
      warnings.push({
        id: `rw-doc-none-${trip.id}`,
        dimensionId: 'travel_documents',
        severity: 'critical',
        mandatory: true,
        whatIsMissing: 'No passport, visa, or travel ID recorded in Document Wallet.',
        whyItMatters: 'Without passport expiry dates recorded, Trip Planner cannot verify travel window validity.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Add Document to Wallet',
        targetTab: 'wallet'
      });
    } else {
      evidence.push(`${idDocs.length} identity/entry document(s) tracked`);
      let hasCritical = false;
      idDocs.forEach(doc => {
        const evalRes = evaluateDocumentExpiry(doc, [trip], lead1, lead2, nowDate);
        if (evalRes.expiryState === 'expired' || evalRes.expiryState === 'critical' || evalRes.tripConflicts.length > 0) {
          hasCritical = true;
          warnings.push({
            id: `rw-doc-exp-${trip.id}-${doc.id}`,
            dimensionId: 'travel_documents',
            severity: 'critical',
            mandatory: true,
            whatIsMissing:
              evalRes.tripConflicts[0]?.reason ||
              `${doc.name} is ${evalRes.expiryState === 'expired' ? 'expired' : 'expiring soon'} (${doc.expiryDate || 'no date'}).`,
            whyItMatters: 'Expired or short-validity travel documents can result in denied boarding at check-in.',
            relatedRecordLabel: doc.name,
            relatedRecordId: doc.id,
            actionLabel: 'Inspect Document Wallet',
            targetTab: 'wallet'
          });
        }
      });
      if (hasCritical) dState = 'attention_required';
    }

    pushDim({
      id: 'travel_documents',
      label: 'Travel Documents',
      mandatory: true,
      weight: 10,
      state: isCompletedTrip && dState === 'ready' ? 'completed' : dState,
      summary: idDocs.length ? `${idDocs.length} ID/entry doc(s) checked` : 'No passport/ID tracked',
      evidence,
      warnings,
      targetTab: 'wallet'
    });
  }

  // 3. Visa and entry requirements (Mandatory, weight 10)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    let dState: ReadinessState = 'ready';

    if (tripReqs.length === 0) {
      dState = 'not_started';
      warnings.push({
        id: `rw-req-none-${trip.id}`,
        dimensionId: 'visa_entry',
        severity: 'attention',
        mandatory: true,
        whatIsMissing: `No entry/visa requirements logged${trip.country ? ` for ${trip.country}` : ''}.`,
        whyItMatters: 'Entry permits, transit visas, and passport buffer rules vary by nationality and destination.',
        relatedRecordLabel: trip.country || trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Log Travel Requirements',
        targetTab: 'requirements'
      });
    } else {
      const verified = tripReqs.filter(r => r.verificationStatus === 'verified_official');
      const needsReview = tripReqs.filter(r => r.verificationStatus === 'needs_review' || r.verificationStatus === 'unverified_reference');
      evidence.push(`${tripReqs.length} requirement record(s) (${verified.length} officially verified)`);
      if (needsReview.length > 0) {
        dState = 'attention_required';
        warnings.push({
          id: `rw-req-unverified-${trip.id}`,
          dimensionId: 'visa_entry',
          severity: 'attention',
          mandatory: true,
          whatIsMissing: `${needsReview.length} requirement record(s) marked unverified or needing review.`,
          whyItMatters: 'Unverified notes should be cross-checked with official government/embassy guidance before travel.',
          relatedRecordLabel: needsReview[0].country,
          relatedRecordId: needsReview[0].id,
          actionLabel: 'Verify Requirements',
          targetTab: 'requirements'
        });
      } else if (verified.length === 0) {
        dState = 'in_progress';
      }
    }

    pushDim({
      id: 'visa_entry',
      label: 'Visa & Entry Requirements',
      mandatory: true,
      weight: 10,
      state: isCompletedTrip && dState === 'ready' ? 'completed' : dState,
      summary: tripReqs.length ? `${tripReqs.length} record(s) logged (confirm officially)` : 'Not yet recorded',
      evidence,
      warnings,
      targetTab: 'requirements'
    });
  }

  // 4. Travel insurance (Mandatory, weight 10)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    const insuranceDocs = tripDocs.filter(d => d.category === 'travel_insurance');
    let dState: ReadinessState = 'ready';

    if (insuranceDocs.length === 0) {
      dState = 'not_started';
      warnings.push({
        id: `rw-ins-none-${trip.id}`,
        dimensionId: 'travel_insurance',
        severity: 'attention',
        mandatory: true,
        whatIsMissing: 'No travel insurance policy document recorded.',
        whyItMatters: 'Policy number and emergency medical assistance contact details should be accessible offline during travel.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Add Insurance to Wallet',
        targetTab: 'wallet'
      });
    } else {
      evidence.push(`${insuranceDocs.length} insurance document(s) in Wallet`);
      const expired = insuranceDocs.find(d => evaluateDocumentExpiry(d, [trip], lead1, lead2, nowDate).expiryState === 'expired');
      if (expired) {
        dState = 'attention_required';
        warnings.push({
          id: `rw-ins-exp-${trip.id}-${expired.id}`,
          dimensionId: 'travel_insurance',
          severity: 'critical',
          mandatory: true,
          whatIsMissing: `Insurance policy "${expired.name}" is expired (${expired.expiryDate}).`,
          whyItMatters: 'Expired cover leaves medical and cancellation risks unprotected.',
          relatedRecordLabel: expired.name,
          relatedRecordId: expired.id,
          actionLabel: 'Renew Insurance Record',
          targetTab: 'wallet'
        });
      }
    }

    pushDim({
      id: 'travel_insurance',
      label: 'Travel Insurance',
      mandatory: true,
      weight: 10,
      state: isCompletedTrip && dState === 'ready' ? 'completed' : dState,
      summary: insuranceDocs.length ? `${insuranceDocs.length} policy tracked` : 'No insurance recorded',
      evidence,
      warnings,
      targetTab: 'wallet'
    });
  }

  // 5. Flights and transport (Mandatory, weight 10)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    const airRes = tripReservations.filter(r => r.category === 'air' || r.category === 'transport');
    const totalCount = tripFlights.length + tripTransports.length + airRes.length;
    let dState: ReadinessState = 'ready';

    if (totalCount === 0) {
      dState = 'not_started';
      warnings.push({
        id: `rw-flt-none-${trip.id}`,
        dimensionId: 'flights_transport',
        severity: 'attention',
        mandatory: true,
        whatIsMissing: 'No flights or primary transport bookings recorded.',
        whyItMatters: 'Journey timings, connection analysis, and Travel Day countdown depend on recorded transport segments.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Add Flight / Transport',
        targetTab: 'flights_transport'
      });
    } else {
      evidence.push(`${tripFlights.length} flight leg(s), ${tripTransports.length} transport segment(s)`);
      const connAlerts = analyzeFlightConnections(tripFlights).filter(c => c.severity === 'critical');
      if (connAlerts.length > 0) {
        dState = 'attention_required';
        connAlerts.forEach(c => {
          warnings.push({
            id: `rw-flt-conn-${c.id}`,
            dimensionId: 'flights_transport',
            severity: 'critical',
            mandatory: true,
            whatIsMissing: `Tight/conflicting connection: ${c.fromLeg.flightNumber} → ${c.toLeg.flightNumber} (${c.layoverLabel}).`,
            whyItMatters: c.explanation,
            relatedRecordLabel: `${c.fromLeg.flightNumber} → ${c.toLeg.flightNumber}`,
            relatedRecordId: c.fromLeg.id,
            actionLabel: 'Review Connections',
            targetTab: 'flights_transport'
          });
        });
      }
    }

    pushDim({
      id: 'flights_transport',
      label: 'Flights & Transport',
      mandatory: true,
      weight: 10,
      state: isCompletedTrip && dState === 'ready' ? 'completed' : dState,
      summary: totalCount ? `${tripFlights.length} flight(s) · ${tripTransports.length} transport(s)` : 'No transport booked',
      evidence,
      warnings,
      targetTab: 'flights_transport'
    });
  }

  // 6. Accommodation (Mandatory, weight 10)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    const accRes = tripReservations.filter(r => r.category === 'accommodation');
    const accPlan = (trip.planItems || []).filter(p => p.sheet.toLowerCase().includes('hotel') && p.status !== 'cancelled');
    const totalAcc = accRes.length + accPlan.length;
    const tripNights = trip.startDate && trip.endDate ? diffCalendarDays(trip.endDate, trip.startDate) : null;
    let dState: ReadinessState = 'ready';

    if (totalAcc === 0 && (tripNights == null || tripNights > 0)) {
      dState = 'not_started';
      warnings.push({
        id: `rw-acc-none-${trip.id}`,
        dimensionId: 'accommodation',
        severity: 'attention',
        mandatory: true,
        whatIsMissing: 'No accommodation reservation recorded.',
        whyItMatters: 'Overnight trips require lodging details for check-in times, addresses, and local transfer planning.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Add Accommodation',
        targetTab: 'reservations'
      });
    } else {
      evidence.push(`${accRes.length} accommodation reservation(s), ${accPlan.length} lodging plan item(s)`);
      const unconfirmed = accRes.filter(r => r.status === 'pending' || r.status === 'needs_attention');
      if (unconfirmed.length > 0) {
        dState = 'in_progress';
        warnings.push({
          id: `rw-acc-pend-${trip.id}`,
          dimensionId: 'accommodation',
          severity: 'attention',
          mandatory: true,
          whatIsMissing: `${unconfirmed.length} accommodation booking(s) pending or needing attention.`,
          whyItMatters: 'Unconfirmed stays should be verified before departure.',
          relatedRecordLabel: unconfirmed[0].supplier,
          relatedRecordId: unconfirmed[0].id,
          actionLabel: 'Review Reservations',
          targetTab: 'reservations'
        });
      }
    }

    pushDim({
      id: 'accommodation',
      label: 'Accommodation',
      mandatory: true,
      weight: 10,
      state: isCompletedTrip && dState === 'ready' ? 'completed' : dState,
      summary: totalAcc ? `${totalAcc} lodging record(s)` : 'No accommodation recorded',
      evidence,
      warnings,
      targetTab: 'reservations'
    });
  }

  // 7. Transfers (Optional, weight 5)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    const transferSegs = tripTransports.filter(
      t => t.mode === 'taxi' || t.mode === 'private_transfer' || t.mode === 'rail' || t.mode === 'high_speed_rail' || t.mode === 'bus' || t.mode === 'car_hire'
    );
    const transferPlan = (trip.planItems || []).filter(
      p => p.sheet.toLowerCase().includes('transfer') || p.sheet.toLowerCase().includes('transport')
    );
    const total = transferSegs.length + transferPlan.length;
    const dState: ReadinessState = total > 0 ? (isCompletedTrip ? 'completed' : 'ready') : 'not_started';

    if (total === 0 && tripFlights.length > 0) {
      warnings.push({
        id: `rw-xfer-none-${trip.id}`,
        dimensionId: 'transfers',
        severity: 'info',
        mandatory: false,
        whatIsMissing: 'No airport or station transfers recorded yet.',
        whyItMatters: 'Planning arrival transfers ahead of time prevents arrival-day delays.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Add Transfer',
        targetTab: 'flights_transport'
      });
    } else if (total > 0) {
      evidence.push(`${total} transfer / local transport arrangement(s)`);
    }

    pushDim({
      id: 'transfers',
      label: 'Transfers & Local Transit',
      mandatory: false,
      weight: 5,
      state: dState,
      summary: total > 0 ? `${total} transfer(s) planned` : 'Optional — none recorded',
      evidence,
      warnings,
      targetTab: 'flights_transport'
    });
  }

  // 8. Activities and reservations (Optional, weight 5)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    const activePlan = (trip.planItems || []).filter(p => p.status !== 'cancelled');
    const actRes = tripReservations.filter(r => r.category === 'activity' || r.category === 'other');
    const total = activePlan.length + actRes.length;
    const bookedCount = activePlan.filter(p => p.status === 'booked').length + actRes.filter(r => r.status === 'confirmed' || r.status === 'paid').length;
    let dState: ReadinessState = 'not_started';
    if (total > 0) {
      dState = bookedCount > 0 ? (isCompletedTrip ? 'completed' : 'ready') : 'in_progress';
      evidence.push(`${activePlan.length} itinerary item(s), ${actRes.length} activity reservation(s)`);
    } else {
      warnings.push({
        id: `rw-act-none-${trip.id}`,
        dimensionId: 'activities_reservations',
        severity: 'info',
        mandatory: false,
        whatIsMissing: 'No itinerary activities or dining reservations saved.',
        whyItMatters: 'Popular sights and restaurants often require advance reservations.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Open Trip Plan',
        targetTab: 'trips',
        targetTripTab: 'plan'
      });
    }

    pushDim({
      id: 'activities_reservations',
      label: 'Activities & Reservations',
      mandatory: false,
      weight: 5,
      state: dState,
      summary: total > 0 ? `${total} planned (${bookedCount} booked/confirmed)` : 'No activities added',
      evidence,
      warnings,
      targetTab: 'trips',
      targetTripTab: 'plan'
    });
  }

  // 9. Payments and outstanding costs (Mandatory, weight 10)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    const unpaidRes = tripReservations.filter(r => r.paymentStatus === 'unpaid' || r.paymentStatus === 'part_paid');
    const budget = Number(trip.budget || 0);
    const spent = budgetCountedTotal(trip);
    let dState: ReadinessState = 'ready';

    if (budget <= 0 && tripReservations.length === 0) {
      dState = 'not_started';
      warnings.push({
        id: `rw-pay-budget-${trip.id}`,
        dimensionId: 'payments_costs',
        severity: 'attention',
        mandatory: true,
        whatIsMissing: 'No trip budget configured.',
        whyItMatters: 'Setting a target budget tracks planned vs actual travel spend.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Open Budget',
        targetTab: 'trips',
        targetTripTab: 'budget'
      });
    } else {
      evidence.push(`Budget: ${budget > 0 ? budget.toFixed(0) : 'Not set'} · Recorded spend: ${spent.toFixed(2)}`);
      if (unpaidRes.length > 0) {
        dState = 'attention_required';
        unpaidRes.forEach(r => {
          warnings.push({
            id: `rw-pay-unpaid-${r.id}`,
            dimensionId: 'payments_costs',
            severity: 'attention',
            mandatory: true,
            whatIsMissing: `Reservation "${r.supplier}" is ${r.paymentStatus.replace(/_/g, ' ')}.`,
            whyItMatters: 'Unsettled balances risk automatic cancellation by the supplier.',
            relatedRecordLabel: `${r.supplier} (${r.bookingReference})`,
            relatedRecordId: r.id,
            actionLabel: 'Settle / Update Payment',
            targetTab: 'reservations'
          });
        });
      }
      if (budget > 0 && spent > budget) {
        dState = 'attention_required';
        warnings.push({
          id: `rw-pay-over-${trip.id}`,
          dimensionId: 'payments_costs',
          severity: 'critical',
          mandatory: true,
          whatIsMissing: `Recorded expenses exceed trip budget by ${(spent - budget).toFixed(2)}.`,
          whyItMatters: 'Review actual costs or adjust your trip budget target.',
          relatedRecordLabel: trip.name,
          relatedRecordId: trip.id,
          actionLabel: 'Review Trip Budget',
          targetTab: 'trips',
          targetTripTab: 'budget'
        });
      }
    }

    pushDim({
      id: 'payments_costs',
      label: 'Payments & Outstanding Costs',
      mandatory: true,
      weight: 10,
      state: isCompletedTrip && dState === 'ready' ? 'completed' : dState,
      summary: unpaidRes.length ? `${unpaidRes.length} unpaid/part-paid booking(s)` : budget > 0 ? 'Budget set & bookings settled' : 'Budget not set',
      evidence,
      warnings,
      targetTab: 'trips',
      targetTripTab: 'budget'
    });
  }

  // 10. Packing and preparation (Mandatory, weight 10)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    const packTotal = trip.packingList?.length || 0;
    const packDone = (trip.packingList || []).filter(p => p.packed).length;
    const openTasks = tripTasks.filter(t => !t.completed);
    const doneTasks = tripTasks.filter(t => t.completed);

    let dState: ReadinessState = 'not_started';
    if (packTotal > 0 || tripTasks.length > 0) {
      evidence.push(`Packing: ${packDone}/${packTotal} packed · Tasks: ${doneTasks.length}/${tripTasks.length} done`);
      if (packTotal > 0 && packDone === packTotal && openTasks.length === 0) {
        dState = isCompletedTrip ? 'completed' : 'ready';
      } else {
        dState = 'in_progress';
        if (packTotal === 0) {
          warnings.push({
            id: `rw-pack-empty-${trip.id}`,
            dimensionId: 'packing_prep',
            severity: 'info',
            mandatory: true,
            whatIsMissing: 'Packing checklist has no items yet.',
            whyItMatters: 'Generating or copying a packing list helps avoid missing essentials.',
            relatedRecordLabel: trip.name,
            relatedRecordId: trip.id,
            actionLabel: 'Open Packing Workspace',
            targetTab: 'packing'
          });
        } else if (packDone < packTotal) {
          warnings.push({
            id: `rw-pack-rem-${trip.id}`,
            dimensionId: 'packing_prep',
            severity: 'info',
            mandatory: true,
            whatIsMissing: `${packTotal - packDone} packing item(s) still unpacked.`,
            whyItMatters: 'Complete remaining packing items before departure day.',
            relatedRecordLabel: trip.name,
            relatedRecordId: trip.id,
            actionLabel: 'Continue Packing',
            targetTab: 'packing'
          });
        }
      }
    } else {
      warnings.push({
        id: `rw-prep-none-${trip.id}`,
        dimensionId: 'packing_prep',
        severity: 'attention',
        mandatory: true,
        whatIsMissing: 'No packing items or preparation tasks created.',
        whyItMatters: 'Tracking packing and pre-departure tasks keeps trip preparation structured.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Start Packing & Prep',
        targetTab: 'packing'
      });
    }

    pushDim({
      id: 'packing_prep',
      label: 'Packing & Preparation',
      mandatory: true,
      weight: 10,
      state: dState,
      summary: packTotal ? `${packDone}/${packTotal} packed · ${doneTasks.length}/${tripTasks.length} tasks` : 'Not started',
      evidence,
      warnings,
      targetTab: 'packing'
    });
  }

  // 11. Important deadlines (Mandatory, weight 10)
  const upcomingDeadlines: TripReadinessAssessment['upcomingDeadlines'] = [];
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    let dState: ReadinessState = 'ready';

    tripTasks.forEach(task => {
      if (task.completed || !task.dueDate || !parseDateKeySafe(task.dueDate)) return;
      const diff = diffCalendarDays(task.dueDate, todayKey);
      upcomingDeadlines.push({ label: task.title, date: task.dueDate, source: 'Task', targetTab: 'tasks' });
      if (diff != null && diff < 0) {
        dState = 'attention_required';
        warnings.push({
          id: `rw-dl-task-${task.id}`,
          dimensionId: 'important_deadlines',
          severity: 'critical',
          mandatory: true,
          whatIsMissing: `Task "${task.title}" is overdue (due ${task.dueDate}).`,
          whyItMatters: 'Missed preparation deadlines can affect bookings or departure readiness.',
          relatedRecordLabel: task.title,
          relatedRecordId: task.id,
          actionLabel: 'Resolve Overdue Task',
          targetTab: 'tasks'
        });
      }
    });

    tripReservations.forEach(res => {
      if (!res.cancellationDeadline || !parseDateKeySafe(res.cancellationDeadline)) return;
      const diff = diffCalendarDays(res.cancellationDeadline, todayKey);
      upcomingDeadlines.push({
        label: `Cancellation deadline: ${res.supplier}`,
        date: res.cancellationDeadline,
        source: 'Reservation',
        targetTab: 'reservations'
      });
      if (diff != null && diff >= 0 && diff <= 7) {
        if (dState === 'ready') dState = 'in_progress';
        warnings.push({
          id: `rw-dl-res-${res.id}`,
          dimensionId: 'important_deadlines',
          severity: 'attention',
          mandatory: true,
          whatIsMissing: `Cancellation/change deadline for ${res.supplier} is in ${diff} day(s) (${res.cancellationDeadline}).`,
          whyItMatters: 'Confirm plans before free cancellation expires.',
          relatedRecordLabel: res.supplier,
          relatedRecordId: res.id,
          actionLabel: 'Inspect Reservation',
          targetTab: 'reservations'
        });
      }
    });

    evidence.push(`${upcomingDeadlines.length} tracked deadline(s)`);
    pushDim({
      id: 'important_deadlines',
      label: 'Important Deadlines',
      mandatory: true,
      weight: 10,
      state: isCompletedTrip && dState === 'ready' ? 'completed' : dState,
      summary: warnings.some(w => w.severity === 'critical') ? 'Overdue deadline(s) require action' : `${upcomingDeadlines.length} deadline(s) tracked`,
      evidence,
      warnings,
      targetTab: 'tasks'
    });
  }

  // 12. Missing information (Optional, weight 5)
  {
    const warnings: ReadinessWarning[] = [];
    const evidence: string[] = [];
    let dState: ReadinessState = 'ready';

    if (!trip.startDate || !trip.endDate) {
      dState = 'attention_required';
      warnings.push({
        id: `rw-miss-dates-${trip.id}`,
        dimensionId: 'missing_info',
        severity: 'critical',
        mandatory: false,
        whatIsMissing: 'Trip start and/or end dates are not set.',
        whyItMatters: 'Calendar alignment, countdowns, passport validity checks, and packing duration estimates require trip dates.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Set Trip Dates',
        targetTab: 'trips',
        targetTripTab: 'plan'
      });
    }
    if (!trip.country) {
      if (dState === 'ready') dState = 'in_progress';
      warnings.push({
        id: `rw-miss-country-${trip.id}`,
        dimensionId: 'missing_info',
        severity: 'info',
        mandatory: false,
        whatIsMissing: 'Destination country is blank.',
        whyItMatters: 'Linking a destination country connects Travel Requirements, Atlas, and packing suggestions.',
        relatedRecordLabel: trip.name,
        relatedRecordId: trip.id,
        actionLabel: 'Edit Trip Details',
        targetTab: 'trips',
        targetTripTab: 'budget'
      });
    }
    const missingRefs = tripReservations.filter(r => !r.bookingReference?.trim());
    if (missingRefs.length > 0) {
      if (dState === 'ready') dState = 'in_progress';
      warnings.push({
        id: `rw-miss-ref-${trip.id}`,
        dimensionId: 'missing_info',
        severity: 'attention',
        mandatory: false,
        whatIsMissing: `${missingRefs.length} reservation(s) missing a booking reference.`,
        whyItMatters: 'Supplier reference numbers are needed for check-in and Travel Day lookup.',
        relatedRecordLabel: missingRefs[0].supplier,
        relatedRecordId: missingRefs[0].id,
        actionLabel: 'Add Booking Reference',
        targetTab: 'reservations'
      });
    }
    if (tripInboxPending.length > 0) {
      if (dState === 'ready') dState = 'in_progress';
      warnings.push({
        id: `rw-miss-inbox-${trip.id}`,
        dimensionId: 'missing_info',
        severity: 'attention',
        mandatory: false,
        whatIsMissing: `${tripInboxPending.length} Travel Inbox item(s) awaiting review.`,
        whyItMatters: 'Unreviewed confirmations are not yet reflected in Reservations or Calendar.',
        relatedRecordLabel: 'Travel Inbox',
        actionLabel: 'Review Travel Inbox',
        targetTab: 'inbox'
      });
    }

    if (warnings.length === 0) evidence.push('Core trip metadata, references, and inbox clear');

    pushDim({
      id: 'missing_info',
      label: 'Missing Information',
      mandatory: false,
      weight: 5,
      state: isCompletedTrip && dState === 'ready' ? 'completed' : dState,
      summary: warnings.length ? `${warnings.length} data gap(s) detected` : 'Core trip fields complete',
      evidence,
      warnings,
      targetTab: 'trips',
      targetTripTab: 'plan'
    });
  }

  const totalWeight = dimensions.reduce((sum, d) => sum + d.weight, 0);
  const earnedWeight = dimensions.reduce((sum, d) => sum + d.earnedWeight, 0);
  const score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  const mandatoryDims = dimensions.filter(d => d.mandatory);
  const optionalDims = dimensions.filter(d => !d.mandatory);
  const mandatoryReadyCount = mandatoryDims.filter(d => d.state === 'ready' || d.state === 'completed').length;
  const optionalReadyCount = optionalDims.filter(d => d.state === 'ready' || d.state === 'completed').length;

  let overallState: ReadinessState = 'in_progress';
  if (isCompletedTrip) {
    overallState = 'completed';
  } else if (mandatoryDims.some(d => d.state === 'attention_required')) {
    overallState = 'attention_required';
  } else if (mandatoryReadyCount === mandatoryDims.length) {
    overallState = 'ready';
  } else if (earnedWeight === 0) {
    overallState = 'not_started';
  }

  upcomingDeadlines.sort((a, b) => a.date.localeCompare(b.date));
  const sevRank = { critical: 0, attention: 1, info: 2 };
  allWarnings.sort((a, b) => Number(b.mandatory) - Number(a.mandatory) || sevRank[a.severity] - sevRank[b.severity]);

  return {
    tripId: trip.id,
    tripName: trip.name,
    assessedAtIso: nowDate.toISOString(),
    overallState,
    score,
    mandatoryReadyCount,
    mandatoryTotalCount: mandatoryDims.length,
    optionalReadyCount,
    optionalTotalCount: optionalDims.length,
    dimensions,
    warnings: allWarnings,
    upcomingDeadlines,
    completedTaskCount: tripTasks.filter(t => t.completed).length,
    openTaskCount: tripTasks.filter(t => !t.completed).length,
    methodologyNote: READINESS_SCORING_METHODOLOGY,
    legalDisclaimer: READINESS_LEGAL_DISCLAIMER
  };
}
