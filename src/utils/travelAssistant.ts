import type {
  AppState,
  ResearchDomain,
  TravelTaskCategory,
  TravelTaskPriority,
  Trip
} from '../types.ts';
import type { DashNavTab } from './uiPrefs.ts';
import { analyzeFlightConnections } from './flightTransport.ts';
import { evaluateDocumentExpiry } from './travelWallet.ts';
import { buildTravelCalendar } from './travelCalendar.ts';
import { evaluateTripReadiness } from './tripReadinessEngine.ts';
import { generatePackingSuggestions } from './packingIntelligence.ts';
import { diffCalendarDays, formatLocalDateKey, shiftWallDateTime } from './dateSafety.ts';
import { buildTravelAtlas } from './travelAtlas.ts';
import { buildFinanceIntelligence } from './financeIntelligence.ts';
import { buildArchiveRecords } from './tripArchive.ts';
import {
  buildPersonalTravelInsights,
  getPrimaryTraveller,
  inferTravellerPreferences,
  rankContextualRecommendations,
  redactSensitiveStrings
} from './personalIntelligence.ts';

export interface TravelInsight {
  id: string;
  category:
    | 'documents'
    | 'connections'
    | 'reservations'
    | 'inbox'
    | 'requirements'
    | 'budget'
    | 'profiles'
    | 'loyalty'
    | 'tasks'
    | 'calendar';
  severity: 'critical' | 'attention' | 'info';
  title: string;
  explanation: string;
  targetTab: DashNavTab;
  targetTripId?: string;
}

export interface AssistantFact {
  label: string;
  detail: string;
  sourceType: string;
  sourceRef?: string;
}

export interface AssistantSourcedInfo {
  label: string;
  detail: string;
  sourceTitle: string;
  sourceUrl?: string;
  retrievedDate?: string;
  evidenceQuality: string;
  verificationRequired?: boolean;
}

export interface AssistantInference {
  label: string;
  detail: string;
  basis: string;
}

export interface AssistantEstimate {
  label: string;
  detail: string;
  basis: string;
}

export interface AssistantActionProposal {
  id: string;
  kind:
    | 'create_task'
    | 'add_research_item'
    | 'add_itinerary_suggestion'
    | 'add_packing_item'
    | 'create_budget_entry'
    | 'create_journal_draft'
    | 'save_destination'
    | 'navigate_tab'
    | 'open_trip';
  label: string;
  requiresConfirmation: boolean;
  targetTab?: DashNavTab;
  targetTripId?: string;
  targetTripTab?: string;
  taskDraft?: {
    title: string;
    description: string;
    tripId?: string | null;
    category: TravelTaskCategory;
    dueDate?: string | null;
    priority: TravelTaskPriority;
  };
  researchDraft?: {
    title: string;
    domain: ResearchDomain;
    destinationLabel?: string;
    tripId?: string | null;
    notes: string;
  };
  itineraryDraft?: {
    tripId: string;
    name: string;
    sheet: string;
    location?: string;
    notes?: string;
  };
  packingDraft?: {
    tripId: string;
    name: string;
    category: string;
    qty: number;
  };
  budgetDraft?: {
    tripId: string;
    description: string;
    category: string;
    unitCost: number;
    quantity: number;
  };
  journalDraft?: {
    tripId?: string | null;
    title: string;
    date: string;
    body: string;
  };
  destinationDraft?: {
    name: string;
    country: string;
    city?: string;
    notes?: string;
  };
}

export interface AssistantAnswer {
  question: string;
  summary: string;
  facts: AssistantFact[];
  sourcedExternalInfo: AssistantSourcedInfo[];
  inferences: AssistantInference[];
  estimates: AssistantEstimate[];
  missingInformation: string[];
  uncertaintyNote: string;
  proposedActions: AssistantActionProposal[];
}

export const ASSISTANT_SAMPLE_QUESTIONS: string[] = [
  'What do I need to do before my next trip?',
  'What recommendations fit my travel preferences?',
  'What research items and comparisons do I have saved?',
  'What documents are approaching expiry?',
  'Which reservations are still missing?',
  'What time do I need to leave?',
  'Do I have any overlapping bookings?',
  'What remains to be paid?',
  'What should I pack?',
  'How many countries have I visited?',
  'What is my travel finance and budget summary?',
  'What are my personal travel insights and habits?',
  'What memories and archived trips do I have?'
];

/**
 * Deterministic Travel Assistant engine.
 * Reads directly from user's saved AppState records without inventing external entry rules
 * or performing silent edits.
 */
export function generateTravelInsights(state: AppState, nowDate: Date = new Date()): TravelInsight[] {
  const insights: TravelInsight[] = [];
  const lead1 = state.settings?.documentExpiryReminderDays ?? 180;
  const lead2 = state.settings?.secondaryReminderDays ?? 30;
  const todayKey = formatLocalDateKey(nowDate);
  const upcomingTrips = (state.trips || []).filter(
    t => t.status === 'upcoming' && !t.isArchived
  );

  // 1. Document expiry & trip validity conflicts
  (state.walletDocuments || []).forEach(doc => {
    const assessment = evaluateDocumentExpiry(doc, state.trips || [], lead1, lead2, nowDate);
    if (assessment.expiryState === 'expired' || assessment.expiryState === 'critical') {
      insights.push({
        id: `ins-doc-exp-${doc.id}`,
        category: 'documents',
        severity: 'critical',
        title: `${doc.name} is ${assessment.expiryState === 'expired' ? 'expired' : 'expiring very soon'}`,
        explanation:
          assessment.daysRemaining != null
            ? assessment.daysRemaining < 0
              ? `Expired ${Math.abs(assessment.daysRemaining)} day(s) ago (${doc.expiryDate}). Renew before departure and verify destination entry rules.`
              : `Expires in ${assessment.daysRemaining} day(s) (${doc.expiryDate}). Confirm renewal timeline.`
            : 'Check expiry date.',
        targetTab: 'wallet'
      });
    } else if (assessment.expiryState === 'expiring_soon') {
      insights.push({
        id: `ins-doc-soon-${doc.id}`,
        category: 'documents',
        severity: 'attention',
        title: `${doc.name} expires within ${lead1} days`,
        explanation: `Expiry date ${doc.expiryDate} is inside your ${lead1}-day reminder window. Many destinations enforce 3–6 month passport validity buffers.`,
        targetTab: 'wallet'
      });
    }

    assessment.tripConflicts.forEach(c => {
      insights.push({
        id: `ins-doc-trip-${doc.id}-${c.tripId}`,
        category: 'documents',
        severity: 'critical',
        title: `${doc.name} conflict on "${c.tripName}"`,
        explanation: c.reason,
        targetTab: 'wallet',
        targetTripId: c.tripId
      });
    });
  });

  // 2. Upcoming international/named trips missing wallet documents or requirement records
  upcomingTrips.forEach(trip => {
    const hasLinkedDoc = (state.walletDocuments || []).some(
      d => d.tripId === trip.id || d.category === 'passport'
    );
    if (!hasLinkedDoc) {
      insights.push({
        id: `ins-missing-doc-${trip.id}`,
        category: 'documents',
        severity: 'attention',
        title: `No travel document recorded for "${trip.name}"`,
        explanation: 'Add passport or booking reference metadata to Document Wallet so expiry and entry checks can track this trip.',
        targetTab: 'wallet'
      });
    }

    if (trip.country) {
      const hasReq = (state.travelRequirements || []).some(
        r => r.tripId === trip.id || r.country.toLowerCase() === trip.country.toLowerCase()
      );
      if (!hasReq) {
        insights.push({
          id: `ins-missing-req-${trip.id}`,
          category: 'requirements',
          severity: 'info',
          title: `Destination requirements not logged for ${trip.country}`,
          explanation: `Record visa, passport validity, insurance, or local emergency references for "${trip.name}" and mark verification status.`,
          targetTab: 'requirements'
        });
      }
    }
  });

  // 3. Flight connection / layover warnings
  const bufferMins = state.settings?.connectionBufferWarningMins ?? 90;
  const connections = analyzeFlightConnections(state.flightSegments || [], bufferMins);
  connections.forEach(conn => {
    if (conn.severity === 'critical' || conn.severity === 'attention') {
      insights.push({
        id: `ins-conn-${conn.id}`,
        category: 'connections',
        severity: conn.severity,
        title: `Connection review: ${conn.fromLeg.flightNumber} → ${conn.toLeg.flightNumber}`,
        explanation: conn.explanation,
        targetTab: 'flights_transport'
      });
    }
  });

  // 4. Flights scheduled without check-in completion within next 3 days
  (state.flightSegments || []).forEach(flt => {
    if (flt.status === 'cancelled' || flt.status === 'arrived' || flt.status === 'landed') return;
    if (flt.departureDate >= todayKey && flt.checkInStatus !== 'completed') {
      const diff = diffCalendarDays(flt.departureDate, todayKey);
      if (diff != null && diff >= -1 && diff <= 3) {
        insights.push({
          id: `ins-flt-checkin-${flt.id}`,
          category: 'connections',
          severity: 'attention',
          title: `Check-in status open/pending for ${flt.airline} ${flt.flightNumber}`,
          explanation: `Departs ${flt.departureDate} at ${flt.departureTime || 'TBD'} (${flt.departureAirportCode}). Update status once check-in completes.`,
          targetTab: 'flights_transport'
        });
      }
    }
  });

  // 5. Reservations with pending payments, attention flags, or cancellation deadlines
  (state.reservations || []).forEach(res => {
    if (res.status === 'needs_attention' || res.status === 'changed') {
      insights.push({
        id: `ins-res-att-${res.id}`,
        category: 'reservations',
        severity: 'critical',
        title: `Reservation needs attention: ${res.supplier}`,
        explanation: `Booking ${res.bookingReference} is marked "${res.status.replace(/_/g, ' ')}". Review itinerary impact and document links.`,
        targetTab: 'reservations'
      });
    } else if (res.paymentStatus === 'unpaid' || res.paymentStatus === 'part_paid') {
      insights.push({
        id: `ins-res-pay-${res.id}`,
        category: 'reservations',
        severity: 'attention',
        title: `Balance outstanding on ${res.supplier}`,
        explanation: `Payment status is ${res.paymentStatus.replace(/_/g, ' ')} (${res.bookingReference}).`,
        targetTab: 'reservations'
      });
    }

    if (res.cancellationDeadline && res.status !== 'cancelled') {
      const daysToDl = diffCalendarDays(res.cancellationDeadline, todayKey);
      if (daysToDl != null && daysToDl >= 0 && daysToDl <= 14) {
        insights.push({
          id: `ins-res-cancel-${res.id}`,
          category: 'reservations',
          severity: 'attention',
          title: `Cancellation deadline approaching: ${res.supplier}`,
          explanation: `Free cancellation or change deadline is ${res.cancellationDeadline} (${daysToDl} day(s) left).`,
          targetTab: 'reservations'
        });
      }
    }
  });

  // 6. Travel Inbox items awaiting review or flagged as suspected duplicate
  const pendingInbox = (state.travelInbox || []).filter(
    i => i.lifecycle === 'review_required' || i.lifecycle === 'duplicate_suspected' || i.lifecycle === 'needs_attention'
  );
  if (pendingInbox.length > 0) {
    insights.push({
      id: 'ins-inbox-pending',
      category: 'inbox',
      severity: pendingInbox.some(i => i.lifecycle === 'duplicate_suspected') ? 'critical' : 'attention',
      title: `${pendingInbox.length} confirmation${pendingInbox.length === 1 ? '' : 's'} awaiting Travel Inbox review`,
      explanation: 'Verify extracted dates, references, and duplicates before committing to the Reservation Centre.',
      targetTab: 'inbox'
    });
  }

  // 7. Incomplete traveller profiles or trips without assigned travellers
  if ((state.travellers || []).length === 0) {
    insights.push({
      id: 'ins-no-travellers',
      category: 'profiles',
      severity: 'info',
      title: 'No Traveller Profile configured yet',
      explanation: 'Create a primary traveller profile to connect bookings, passport expiry tracking, and loyalty programmes.',
      targetTab: 'travellers'
    });
  } else {
    (state.travellers || []).forEach(tr => {
      if (!tr.legalTravelName || !tr.emergencyContact?.phone) {
        insights.push({
          id: `ins-profile-gap-${tr.id}`,
          category: 'profiles',
          severity: 'info',
          title: `Incomplete travel readiness fields for ${tr.preferredName}`,
          explanation: 'Missing legal travel name or emergency contact telephone number.',
          targetTab: 'travellers'
        });
      }
    });
  }

  // 8. Loyalty programmes with expiring points
  (state.loyaltyMemberships || []).forEach(l => {
    if (l.expiryDate) {
      const daysLeft = diffCalendarDays(l.expiryDate, todayKey);
      if (daysLeft != null && daysLeft <= 60) {
        insights.push({
          id: `ins-loy-exp-${l.id}`,
          category: 'loyalty',
          severity: daysLeft < 0 ? 'critical' : 'attention',
          title: `${l.programmeName} points/tier expiry (${l.expiryDate})`,
          explanation: `${l.provider} balance (${l.pointsBalance.toLocaleString()}) has an expiry date ${daysLeft < 0 ? 'in the past' : `in ${daysLeft} day(s)`}.`,
          targetTab: 'loyalty'
        });
      }
    }
  });

  // 9. Budget & finance threshold warnings (Prompt 6 Finance Intelligence)
  const financeReport = buildFinanceIntelligence(state);
  financeReport.warnings.forEach(w => {
    insights.push({
      id: `ins-fin-${w.id}`,
      category: 'budget',
      severity: w.severity,
      title: w.title,
      explanation: w.detail,
      targetTab: 'charts',
      targetTripId: w.tripId
    });
  });

  // 10. Overdue travel tasks (Prompt 5)
  (state.travelTasks || []).forEach(task => {
    if (task.completed || !task.dueDate) return;
    const diff = diffCalendarDays(task.dueDate, todayKey);
    if (diff != null && diff < 0) {
      insights.push({
        id: `ins-task-overdue-${task.id}`,
        category: 'tasks',
        severity: 'critical',
        title: `Overdue travel task: ${task.title}`,
        explanation: `Due ${task.dueDate} (${Math.abs(diff)} day(s) overdue) · Priority: ${task.priority}.`,
        targetTab: 'tasks',
        targetTripId: task.tripId || undefined
      });
    }
  });

  const sensitivity = state.settings?.assistantWarningSensitivity || 'all';
  const filtered = insights.filter(ins => {
    if (sensitivity === 'critical_only') return ins.severity === 'critical';
    if (sensitivity === 'important_only') return ins.severity !== 'info';
    return true;
  });

  const order: Record<TravelInsight['severity'], number> = {
    critical: 0,
    attention: 1,
    info: 2
  };
  return filtered.sort((a, b) => order[a.severity] - order[b.severity]);
}

function pickTargetTrip(state: AppState, queryLower: string, contextTripId?: string | null, nowDate: Date = new Date()): Trip | null {
  const active = (state.trips || []).filter(t => t.status !== 'cancelled' && !t.isArchived);
  if (!active.length) return null;

  // Explicit trip name or destination mentioned in question
  const named = active.find(
    t =>
      (t.name && queryLower.includes(t.name.toLowerCase())) ||
      (t.country && t.country.length > 2 && queryLower.includes(t.country.toLowerCase()))
  );
  if (named) return named;

  if (contextTripId && contextTripId !== 'all') {
    const ctx = active.find(t => t.id === contextTripId);
    if (ctx) return ctx;
  }

  const todayKey = formatLocalDateKey(nowDate);
  const upcoming = active
    .filter(t => t.status === 'upcoming')
    .sort((a, b) => {
      if (a.startDate && b.startDate) return a.startDate.localeCompare(b.startDate);
      if (a.startDate) return -1;
      if (b.startDate) return 1;
      return 0;
    });
  return upcoming.find(t => !t.startDate || t.startDate >= todayKey) || upcoming[0] || active[0];
}

/**
 * Wraps every AssistantAnswer to guarantee all 6 evidence tiers are populated
 * and sensitive wallet/loyalty strings are redacted before returning.
 */
function finalizeAnswer(
  state: AppState,
  raw: Omit<AssistantAnswer, 'sourcedExternalInfo' | 'estimates'> & {
    sourcedExternalInfo?: AssistantSourcedInfo[];
    estimates?: AssistantEstimate[];
  }
): AssistantAnswer {
  const scrub = (s: string) => redactSensitiveStrings(s, state);
  return {
    question: raw.question,
    summary: scrub(raw.summary),
    facts: raw.facts.map(f => ({ ...f, label: scrub(f.label), detail: scrub(f.detail) })),
    sourcedExternalInfo: (raw.sourcedExternalInfo || []).map(s => ({
      ...s,
      label: scrub(s.label),
      detail: scrub(s.detail),
      sourceTitle: scrub(s.sourceTitle)
    })),
    inferences: raw.inferences.map(i => ({ ...i, label: scrub(i.label), detail: scrub(i.detail), basis: scrub(i.basis) })),
    estimates: (raw.estimates || []).map(e => ({ ...e, label: scrub(e.label), detail: scrub(e.detail), basis: scrub(e.basis) })),
    missingInformation: raw.missingInformation.map(scrub),
    uncertaintyNote: scrub(raw.uncertaintyNote),
    proposedActions: raw.proposedActions
  };
}

/**
 * Interactive, zero-cost, evidence-based Travel Assistant query resolver.
 * Strictly classifies information into 6 tiers:
 *   1. Recorded Facts, 2. Sourced External Info, 3. Inferred Guidance,
 *   4. Estimates, 5. Missing Information, 6. Uncertainty Requiring Confirmation.
 * Never fabricates external sources or bookings, redacts sensitive wallet/ID numbers,
 * and requires explicit user confirmation for all mutating actions.
 */
export function answerTravelQuestion(
  question: string,
  state: AppState,
  contextTripId?: string | null,
  nowDate: Date = new Date()
): AssistantAnswer {
  return finalizeAnswer(state, resolveTravelQuestionInternal(question, state, contextTripId, nowDate));
}

function resolveTravelQuestionInternal(
  question: string,
  state: AppState,
  contextTripId?: string | null,
  nowDate: Date = new Date()
): Omit<AssistantAnswer, 'sourcedExternalInfo' | 'estimates'> & {
  sourcedExternalInfo?: AssistantSourcedInfo[];
  estimates?: AssistantEstimate[];
} {
  const q = question.trim();
  const lower = q.toLowerCase();
  const todayKey = formatLocalDateKey(nowDate);
  const targetTrip = pickTargetTrip(state, lower, contextTripId, nowDate);
  const facts: AssistantFact[] = [];
  const sourcedExternalInfo: AssistantSourcedInfo[] = [];
  const inferences: AssistantInference[] = [];
  const estimates: AssistantEstimate[] = [];
  const missingInformation: string[] = [];
  const proposedActions: AssistantActionProposal[] = [];

  // 0a. Personal Preferences & Contextual Recommendations (Prompt 7)
  if (/(prefer|recommend|suggest|my style|personalis|profile)/.test(lower) && !/(pack|luggage)/.test(lower)) {
    const primary = getPrimaryTraveller(state);
    const prefs = primary?.travelPreferences;
    const inferred = inferTravellerPreferences(state);
    const recs = rankContextualRecommendations(state, targetTrip?.id);

    if (primary && prefs) {
      if (prefs.preferredDestinations.length > 0) {
        facts.push({
          label: 'Explicitly recorded preferred destinations',
          detail: prefs.preferredDestinations.join(', '),
          sourceType: 'Personal Travel Profile',
          sourceRef: primary.id
        });
      }
      if (prefs.interests.length > 0 || prefs.diningPreferences.length > 0) {
        facts.push({
          label: 'Explicit interests & dining preferences',
          detail: [...prefs.interests, ...prefs.diningPreferences].join(', '),
          sourceType: 'Personal Travel Profile',
          sourceRef: primary.id
        });
      }
      if (prefs.accommodationTypes.length > 0 || prefs.accommodationStandard || prefs.preferredAirlines.length > 0) {
        facts.push({
          label: 'Explicit accommodation & carrier preferences',
          detail: [
            prefs.accommodationStandard ? `Standard: ${prefs.accommodationStandard.replace(/_/g, ' ')}` : '',
            prefs.accommodationTypes.length ? `Types: ${prefs.accommodationTypes.join(', ')}` : '',
            prefs.preferredAirlines.length ? `Airlines: ${prefs.preferredAirlines.join(', ')}` : '',
            prefs.cabinClass ? `Cabin: ${prefs.cabinClass.replace(/_/g, ' ')}` : ''
          ]
            .filter(Boolean)
            .join(' · '),
          sourceType: 'Personal Travel Profile',
          sourceRef: primary.id
        });
      }
    } else {
      missingInformation.push('No explicit travel preferences are saved on your Primary Traveller Profile yet.');
    }

    recs.slice(0, 5).forEach(r => {
      inferences.push({
        label: r.title,
        detail: r.explanation,
        basis: r.basis === 'explicit_preference' ? `Explicit profile match (${r.preferenceMatched})` : 'Cross-application travel context'
      });
    });

    inferred.slice(0, 3).forEach(inf => {
      inferences.push({
        label: `[Inferred — Unconfirmed] ${inf.categoryLabel}: ${inf.value}`,
        detail: `${inf.basis} ${inf.confidenceNote}`,
        basis: `Observed pattern (n=${inf.sampleSize}) — not saved as confirmed preference`
      });
    });

    proposedActions.push({
      id: 'act-open-profile',
      kind: 'navigate_tab',
      label: 'Review Travel Profile & Preferences',
      requiresConfirmation: false,
      targetTab: 'travellers'
    });
    if (targetTrip) {
      proposedActions.push({
        id: `act-add-res-${targetTrip.id}`,
        kind: 'add_research_item',
        label: `Save new research idea for ${targetTrip.name}`,
        requiresConfirmation: true,
        researchDraft: {
          title: `${targetTrip.country || targetTrip.name} — Shortlist Option`,
          domain: 'attraction',
          destinationLabel: targetTrip.country || targetTrip.name,
          tripId: targetTrip.id,
          notes: 'Created from Travel Assistant recommendation review.'
        }
      });
    }

    return {
      question: q,
      summary:
        recs.length > 0
          ? `Found ${recs.length} personalised recommendation(s) grounded in your explicit preferences and saved research, plus ${inferred.length} unconfirmed inferred signal(s).`
          : facts.length > 0
          ? 'Your explicit travel preferences are recorded; save destinations or research options to receive matched recommendations.'
          : 'Configure explicit travel preferences in Travel Profile to enable tailored cross-application recommendations.',
      facts,
      sourcedExternalInfo,
      inferences,
      estimates,
      missingInformation,
      uncertaintyNote: 'Inferred signals are never silently promoted to confirmed preferences; dismissed recommendations are automatically excluded.',
      proposedActions
    };
  }

  // 0b. Discover & Research / Comparisons (Prompt 7)
  if (/(research|shortlist|compare|collection|saved place|discover)/.test(lower)) {
    const items = state.researchItems || [];
    const collections = state.researchCollections || [];
    const shortlisted = items.filter(i => i.status === 'shortlisted' || i.status === 'selected');

    facts.push({
      label: 'Discover & Research Library',
      detail: `${items.length} saved research item(s) across ${collections.length} collection(s); ${shortlisted.length} shortlisted/selected.`,
      sourceType: 'Discover & Research'
    });

    items.slice(0, 6).forEach(item => {
      facts.push({
        label: `${item.title} (${item.domain})`,
        detail: `Status: ${item.status.replace(/_/g, ' ')}${item.destinationLabel ? ` · ${item.destinationLabel}` : ''}${item.priceEstimate != null ? ` · Est. ${item.currency || '£'}${item.priceEstimate}` : ''}`,
        sourceType: 'Research Library',
        sourceRef: item.id
      });
      (item.sourceRefs || []).slice(0, 2).forEach(src => {
        sourcedExternalInfo.push({
          label: item.title,
          detail: src.notes || `${src.sourceTitle}${src.conflictingInfo ? ' (Conflicting info noted)' : ''}`,
          sourceTitle: src.sourceTitle,
          sourceUrl: src.sourceUrl,
          retrievedDate: src.retrievedDate,
          evidenceQuality: src.evidenceQuality,
          verificationRequired: src.verificationRequired || src.conflictingInfo
        });
      });
    });

    if (items.length === 0) {
      missingInformation.push('No items are saved in the Discover & Research library yet.');
    }
    const unverifiedCount = items.filter(i => (i.sourceRefs || []).length === 0 || i.sourceRefs.some(s => s.verificationRequired)).length;
    if (unverifiedCount > 0) {
      missingInformation.push(`${unverifiedCount} research item(s) lack verified external sources or are flagged for verification.`);
    }

    if (shortlisted[0] && targetTrip) {
      proposedActions.push({
        id: `act-itin-from-res-${shortlisted[0].id}`,
        kind: 'add_itinerary_suggestion',
        label: `Add "${shortlisted[0].title}" to ${targetTrip.name} itinerary (as Idea)`,
        requiresConfirmation: true,
        itineraryDraft: {
          tripId: targetTrip.id,
          name: shortlisted[0].title,
          sheet: shortlisted[0].domain === 'accommodation' ? 'Hotels' : shortlisted[0].domain === 'restaurant' ? 'Restaurants' : 'Things To Do',
          location: shortlisted[0].location || shortlisted[0].destinationLabel || '',
          notes: shortlisted[0].notes
        }
      });
    }
    proposedActions.push({
      id: 'act-open-discover',
      kind: 'navigate_tab',
      label: 'Open Discover & Research Workspace',
      requiresConfirmation: false,
      targetTab: 'discover'
    });

    return {
      question: q,
      summary: `Your Discover & Research workspace holds ${items.length} item(s) across ${collections.length} collection(s), with ${sourcedExternalInfo.length} saved source reference(s).`,
      facts,
      sourcedExternalInfo,
      inferences,
      estimates,
      missingInformation,
      uncertaintyNote: 'Live external web search is not active in zero-cost offline mode; all sourced references reflect links and dates you recorded. Promoting research creates an itinerary Idea, never a confirmed reservation.',
      proposedActions
    };
  }

  // 0c. Personal Travel Insights & Habits (Prompt 7)
  if (/(insight|habit|pattern|average trip|travel style)/.test(lower)) {
    const report = buildPersonalTravelInsights(state);
    const hs = report.historicalStats;
    facts.push(
      {
        label: 'Verified Travel History',
        detail: `${hs.completedTripsCount} completed trip(s) across ${hs.countriesVisited} country(ies) and ${hs.citiesVisited} city(ies) (${hs.totalTripsCount} total non-cancelled trips).`,
        sourceType: 'Personal Travel Insights'
      },
      {
        label: 'Average Trip Duration & Daily Spend',
        detail: `Duration: ${hs.averageTripDurationDays != null ? `${hs.averageTripDurationDays} days (n=${hs.durationSampleSize})` : 'Not enough dated trips'} · Daily actual spend: ${hs.averageDailySpendBase != null ? `${hs.baseCurrency} ${hs.averageDailySpendBase.toFixed(2)}/day (n=${hs.spendSampleSize})` : 'No recorded expenses'}`,
        sourceType: 'Personal Travel Insights'
      }
    );
    report.inferredSignals.slice(0, 4).forEach(sig => {
      inferences.push({
        label: `[Inferred] ${sig.categoryLabel}: ${sig.value}`,
        detail: sig.basis,
        basis: sig.confidenceNote
      });
    });
    report.smallSampleNotices.forEach(n => missingInformation.push(n));
    proposedActions.push({
      id: 'act-open-insights',
      kind: 'navigate_tab',
      label: 'Open Personal Travel Insights',
      requiresConfirmation: false,
      targetTab: 'travellers'
    });

    return {
      question: q,
      summary: `Historical analytics cover ${hs.completedTripsCount} completed trip(s) and ${report.inferredSignals.length} unconfirmed behavioural signal(s).`,
      facts,
      sourcedExternalInfo,
      inferences,
      estimates,
      missingInformation,
      uncertaintyNote: 'Historical statistics are strictly separated from inferred preferences and include small-sample disclosures whenever fewer than 3 trips exist.',
      proposedActions
    };
  }

  // 1. Documents approaching expiry
  if (/(document|passport|visa|expir|wallet|insurance)/.test(lower)) {
    const lead1 = state.settings?.documentExpiryReminderDays ?? 180;
    const lead2 = state.settings?.secondaryReminderDays ?? 30;
    const docs = state.walletDocuments || [];
    if (docs.length === 0) {
      missingInformation.push('No documents are currently recorded in the Travel Document Wallet.');
      proposedActions.push({
        id: 'act-open-wallet',
        kind: 'navigate_tab',
        label: 'Open Document Wallet',
        requiresConfirmation: false,
        targetTab: 'wallet'
      });
      return {
        question: q,
        summary: 'No travel documents are saved in Document Wallet yet, so expiry dates cannot be checked.',
        facts,
        inferences,
        missingInformation,
        uncertaintyNote: 'Always verify passport validity and entry visa requirements directly with official government or airline sources.',
        proposedActions
      };
    }

    let flaggedCount = 0;
    docs.forEach(doc => {
      const ev = evaluateDocumentExpiry(doc, state.trips || [], lead1, lead2, nowDate);
      if (ev.expiryState === 'expired' || ev.expiryState === 'critical' || ev.expiryState === 'expiring_soon' || ev.tripConflicts.length > 0) {
        flaggedCount++;
        facts.push({
          label: doc.name,
          detail: `${doc.category.replace(/_/g, ' ')} · Expiry: ${doc.expiryDate || 'Not recorded'} (${ev.expiryState.replace(/_/g, ' ')})${ev.tripConflicts[0] ? ` — ${ev.tripConflicts[0].reason}` : ''}`,
          sourceType: 'Document Wallet',
          sourceRef: doc.id
        });
        proposedActions.push({
          id: `act-task-renew-${doc.id}`,
          kind: 'create_task',
          label: `Create renewal task for ${doc.name}`,
          requiresConfirmation: true,
          taskDraft: {
            title: `Renew or verify ${doc.name}`,
            description: `Document expiry recorded as ${doc.expiryDate || 'missing'}. Verify renewal lead times and destination 3–6 month rules.`,
            tripId: doc.tripId || targetTrip?.id || null,
            category: 'document_renewal',
            dueDate: todayKey,
            priority: 'high'
          }
        });
      }
    });

    if (flaggedCount === 0) {
      facts.push({
        label: `${docs.length} document(s) checked`,
        detail: `None fall inside your configured ${lead1}-day warning window or conflict with saved trip dates.`,
        sourceType: 'Document Wallet'
      });
    }
    proposedActions.push({
      id: 'act-nav-wallet',
      kind: 'navigate_tab',
      label: 'Open Document Wallet',
      requiresConfirmation: false,
      targetTab: 'wallet'
    });

    return {
      question: q,
      summary:
        flaggedCount > 0
          ? `${flaggedCount} of ${docs.length} saved wallet document(s) require expiry or trip-validity review.`
          : `All ${docs.length} saved wallet document(s) are outside your ${lead1}-day warning window.`,
      facts,
      inferences: [
        {
          label: 'Buffer guidance',
          detail: `Evaluated using your configured ${lead1}-day primary and ${lead2}-day urgent reminder thresholds.`,
          basis: 'Settings preferences'
        }
      ],
      missingInformation,
      uncertaintyNote: 'Destination 3-to-6-month passport validity rules vary by nationality and country; confirm via official government/carrier portals.',
      proposedActions
    };
  }

  // 2. Overlapping bookings / conflicts / itinerary gaps
  if (/(overlap|conflict|gap|missing segment|missing reservation|still missing)/.test(lower)) {
    const cal = buildTravelCalendar(state, contextTripId && contextTripId !== 'all' ? contextTripId : null, nowDate);
    const overlaps = cal.conflicts.filter(c => c.kind === 'overlapping_events' || c.kind === 'checkin_checkout_conflict');
    const gaps = cal.conflicts.filter(c => c.kind === 'missing_segment' || c.kind === 'insufficient_transfer');

    const focusMissing = /(missing|gap)/.test(lower) && !/overlap/.test(lower);
    const chosen = focusMissing ? gaps : [...overlaps, ...gaps];

    chosen.forEach(c => {
      facts.push({
        label: c.title,
        detail: `${c.date} — ${c.explanation}`,
        sourceType: 'Travel Calendar & Reservations'
      });
    });

    if (targetTrip) {
      const readiness = evaluateTripReadiness(targetTrip, state, nowDate);
      readiness.dimensions
        .filter(d => (d.id === 'flights_transport' || d.id === 'accommodation' || d.id === 'transfers') && d.state === 'not_started')
        .forEach(d => {
          missingInformation.push(`${targetTrip.name}: ${d.label} has no recorded bookings yet.`);
          proposedActions.push({
            id: `act-task-book-${d.id}`,
            kind: 'create_task',
            label: `Create task: Book ${d.label} for ${targetTrip.name}`,
            requiresConfirmation: true,
            taskDraft: {
              title: `Confirm ${d.label} for ${targetTrip.name}`,
              description: `Flagged as missing during assistant review of ${targetTrip.name}.`,
              tripId: targetTrip.id,
              category: 'booking_deadline',
              dueDate: targetTrip.startDate || todayKey,
              priority: 'high'
            }
          });
        });
    }

    proposedActions.push({
      id: 'act-open-cal',
      kind: 'navigate_tab',
      label: 'Inspect Travel Calendar',
      requiresConfirmation: false,
      targetTab: 'calendar'
    });

    return {
      question: q,
      summary:
        chosen.length > 0
          ? `Found ${overlaps.length} overlap/check-in conflict(s) and ${gaps.length} missing segment or tight transfer alert(s) across saved bookings.`
          : 'No overlapping bookings, hotel check-in conflicts, or missing trip segments were detected from your recorded data.',
      facts,
      inferences: [
        {
          label: 'Comparison basis',
          detail: 'Same-day timed overlaps are compared using local wall-clock times; transfer buffers under 45 minutes are flagged for review.',
          basis: 'Travel Calendar intelligence rules'
        }
      ],
      missingInformation,
      uncertaintyNote: 'Bookings that are still sitting unreviewed in Travel Inbox or lack start/end times cannot be checked for timing overlaps.',
      proposedActions
    };
  }

  // 3. What remains to be paid
  if (/(remains to be paid|unpaid|payment|balance|owe|outstanding|\bpay\b|\bpaid\b)/.test(lower) && !/(finance|budget summary|category spend)/.test(lower)) {
    const unpaid = (state.reservations || []).filter(
      r => r.status !== 'cancelled' && (r.paymentStatus === 'unpaid' || r.paymentStatus === 'part_paid')
    );
    unpaid.forEach(r => {
      const remaining = r.cost != null ? Math.max(0, r.cost - (r.amountPaid || 0)) : null;
      facts.push({
        label: `${r.supplier} (${r.bookingReference})`,
        detail: `Status: ${r.paymentStatus.replace(/_/g, ' ')}${remaining != null ? ` · Estimated remaining: ${r.currency} ${remaining.toFixed(2)}` : ' · Cost amount not recorded'}${r.cancellationDeadline ? ` · Deadline: ${r.cancellationDeadline}` : ''}`,
        sourceType: 'Reservation Centre',
        sourceRef: r.id
      });
      proposedActions.push({
        id: `act-pay-task-${r.id}`,
        kind: 'create_task',
        label: `Create payment reminder for ${r.supplier}`,
        requiresConfirmation: true,
        taskDraft: {
          title: `Settle balance for ${r.supplier} (${r.bookingReference})`,
          description: `Payment status recorded as ${r.paymentStatus.replace(/_/g, ' ')}.`,
          tripId: r.tripId,
          category: 'payment_deadline',
          dueDate: r.cancellationDeadline || r.startDate || todayKey,
          priority: 'high'
        }
      });
    });

    if (unpaid.length === 0) {
      facts.push({
        label: 'No unpaid reservations',
        detail: 'All active reservations in Reservation Centre are marked paid or refunded.',
        sourceType: 'Reservation Centre'
      });
    }
    proposedActions.push({
      id: 'act-nav-res',
      kind: 'navigate_tab',
      label: 'Open Reservation Centre',
      requiresConfirmation: false,
      targetTab: 'reservations'
    });

    return {
      question: q,
      summary:
        unpaid.length > 0
          ? `${unpaid.length} reservation(s) are currently marked unpaid or part-paid.`
          : 'No reservations are marked unpaid or part-paid.',
      facts,
      inferences,
      missingInformation: unpaid.some(u => u.cost == null)
        ? ['One or more unpaid reservations do not have a total cost recorded.']
        : [],
      uncertaintyNote: 'Payment status reflects manual entries in Reservation Centre and Trip Budget; bank or card feeds are not connected.',
      proposedActions
    };
  }

  // 4. What time do I need to leave / next travel arrangements
  if (/(what time|leave|next travel|next arrangement|departure|flight)/.test(lower)) {
    const cal = buildTravelCalendar(state, targetTrip ? targetTrip.id : null, nowDate);
    const upcomingEvents = cal.events.filter(
      e =>
        e.date >= todayKey &&
        e.status !== 'cancelled' &&
        !e.completed &&
        (e.category === 'flight' || e.category === 'transport' || e.category === 'transfer' || e.category === 'accommodation')
    );

    if (upcomingEvents.length === 0) {
      missingInformation.push(
        targetTrip
          ? `No upcoming dated flight, transport, or accommodation bookings are recorded for "${targetTrip.name}".`
          : 'No upcoming dated travel arrangements were found.'
      );
      proposedActions.push({
        id: 'act-nav-flts',
        kind: 'navigate_tab',
        label: 'Open Flights & Transport',
        requiresConfirmation: false,
        targetTab: 'flights_transport'
      });
      return {
        question: q,
        summary: 'No upcoming timed departure or transport booking is recorded yet, so a departure time cannot be determined.',
        facts,
        inferences,
        missingInformation,
        uncertaintyNote: 'Add flight or transport departure times to receive departure window estimates.',
        proposedActions
      };
    }

    const first = upcomingEvents[0];
    upcomingEvents.slice(0, 4).forEach(ev => {
      facts.push({
        label: ev.title,
        detail: `${ev.date}${ev.startTime ? ` at ${ev.startTime} local` : ' (time not recorded)'}${ev.reference ? ` · Ref ${ev.reference}` : ''}`,
        sourceType: ev.sourceType === 'flight' ? 'Flights & Transport' : 'Reservations',
        sourceRef: ev.sourceId
      });
    });

    if (first.category === 'flight' && first.startTime) {
      const airport2h = shiftWallDateTime(first.date, first.startTime, -120);
      const airport3h = shiftWallDateTime(first.date, first.startTime, -180);
      estimates.push({
        label: 'Estimated airport arrival window',
        detail: `Plan to reach the airport between ${airport3h?.time || 'TBD'} (3h international buffer) and ${airport2h?.time || 'TBD'} (2h short-haul buffer) local time on ${first.date}, plus travel time from your departure address.`,
        basis: 'Standard 2–3 hour pre-departure estimate minus recorded flight time (live traffic/security queues are not fetched).'
      });
      inferences.push({
        label: 'Airport arrival buffer guidance',
        detail: `Using ${airport3h?.time || 'TBD'}–${airport2h?.time || 'TBD'} as a baseline window ahead of ${first.startTime} departure.`,
        basis: 'Recorded flight departure time minus standard short-haul/international buffers'
      });
    } else if (!first.startTime) {
      missingInformation.push(`"${first.title}" on ${first.date} does not have a departure time recorded.`);
    }

    proposedActions.push({
      id: 'act-open-td',
      kind: 'navigate_tab',
      label: 'Open Travel Day Command Centre',
      requiresConfirmation: false,
      targetTab: 'travel_day'
    });

    return {
      question: q,
      summary: `Your next recorded arrangement is ${first.title} on ${first.date}${first.startTime ? ` at ${first.startTime} local` : ''}.`,
      facts,
      sourcedExternalInfo,
      inferences,
      estimates,
      missingInformation,
      uncertaintyNote: 'Leave-home times are advisory estimates only because live road traffic, transit delays, and airline bag-drop cutoffs are not fetched.',
      proposedActions
    };
  }

  // 5. Next three travel deadlines
  if (/(deadline|next three|next 3|due soon|upcoming deadline)/.test(lower)) {
    const deadlines: { date: string; title: string; source: string; tab: DashNavTab }[] = [];
    (state.travelTasks || []).forEach(t => {
      if (!t.completed && t.dueDate) {
        deadlines.push({ date: t.dueDate, title: t.title, source: `Task (${t.priority})`, tab: 'tasks' });
      }
    });
    (state.reservations || []).forEach(r => {
      if (r.status !== 'cancelled' && r.cancellationDeadline) {
        deadlines.push({
          date: r.cancellationDeadline,
          title: `Cancellation / payment deadline: ${r.supplier}`,
          source: 'Reservation Centre',
          tab: 'reservations'
        });
      }
    });
    (state.walletDocuments || []).forEach(d => {
      if (d.expiryDate) {
        deadlines.push({ date: d.expiryDate, title: `Document expiry: ${d.name}`, source: 'Document Wallet', tab: 'wallet' });
      }
    });

    deadlines.sort((a, b) => a.date.localeCompare(b.date));
    const top3 = deadlines.slice(0, 3);
    top3.forEach(d => {
      const diff = diffCalendarDays(d.date, todayKey);
      facts.push({
        label: d.title,
        detail: `${d.date} (${diff == null ? '' : diff < 0 ? `${Math.abs(diff)}d overdue` : `in ${diff}d`})`,
        sourceType: d.source
      });
    });

    if (top3.length === 0) {
      missingInformation.push('No dated tasks, reservation cancellation deadlines, or document expiries are recorded.');
    }
    proposedActions.push({
      id: 'act-nav-tasks',
      kind: 'navigate_tab',
      label: 'Open Tasks & Reminders',
      requiresConfirmation: false,
      targetTab: 'tasks'
    });

    return {
      question: q,
      summary:
        top3.length > 0
          ? `Found ${deadlines.length} total tracked deadline(s). Showing the next ${top3.length} chronological item(s).`
          : 'No dated deadlines are currently saved across tasks, reservations, or documents.',
      facts,
      inferences,
      missingInformation,
      uncertaintyNote: 'Supplier payment or visa application deadlines not recorded in Reservations or Tasks will not appear here.',
      proposedActions
    };
  }

  // 6. What should I pack
  if (/(pack|luggage|packing)/.test(lower)) {
    if (!targetTrip) {
      missingInformation.push('No active trip exists to build a packing checklist for.');
      return {
        question: q,
        summary: 'Create or select a trip to generate contextual packing recommendations.',
        facts,
        inferences,
        missingInformation,
        uncertaintyNote: 'Packing suggestions require trip dates, destination, or planned activities.',
        proposedActions: []
      };
    }

    const total = targetTrip.packingList?.length || 0;
    const packed = (targetTrip.packingList || []).filter(p => p.packed).length;
    const suggestionRes = generatePackingSuggestions(targetTrip, state);

    facts.push({
      label: `${targetTrip.name} packing status`,
      detail: `${packed} of ${total} saved item(s) marked packed.`,
      sourceType: 'Trip Packing List',
      sourceRef: targetTrip.id
    });

    suggestionRes.suggestions.slice(0, 6).forEach(s => {
      inferences.push({
        label: `${s.name} (×${s.qty}) — ${s.category}`,
        detail: s.suggestionReason || 'Suggested travel item',
        basis: suggestionRes.basisSummary.join(' · ')
      });
    });

    proposedActions.push({
      id: 'act-open-pack',
      kind: 'navigate_tab',
      label: 'Open Packing & Preparation Workspace',
      requiresConfirmation: false,
      targetTab: 'packing'
    });
    proposedActions.push({
      id: `act-pack-task-${targetTrip.id}`,
      kind: 'create_task',
      label: `Create packing task for ${targetTrip.name}`,
      requiresConfirmation: true,
      taskDraft: {
        title: `Complete packing list for ${targetTrip.name}`,
        description: `${total - packed} remaining saved item(s) plus ${suggestionRes.suggestions.length} suggested addition(s).`,
        tripId: targetTrip.id,
        category: 'packing',
        dueDate: targetTrip.startDate || todayKey,
        priority: 'medium'
      }
    });

    if (suggestionRes.suggestions[0]) {
      proposedActions.push({
        id: `act-add-pack-${targetTrip.id}`,
        kind: 'add_packing_item',
        label: `Add "${suggestionRes.suggestions[0].name}" to ${targetTrip.name} packing list`,
        requiresConfirmation: true,
        packingDraft: {
          tripId: targetTrip.id,
          name: suggestionRes.suggestions[0].name,
          category: suggestionRes.suggestions[0].category,
          qty: suggestionRes.suggestions[0].qty
        }
      });
    }

    return {
      question: q,
      summary: `For "${targetTrip.name}", ${packed}/${total} items are packed and ${suggestionRes.suggestions.length} additional contextual item(s) are suggested.`,
      facts,
      sourcedExternalInfo,
      inferences,
      estimates,
      missingInformation: !targetTrip.startDate || !targetTrip.endDate ? ['Trip dates are incomplete, so clothing quantities use a 5-day fallback.'] : [],
      uncertaintyNote: suggestionRes.weatherNotice,
      proposedActions
    };
  }

  // 6b. Travel Atlas: visited countries, cities, repeat destinations (strictly separates visited vs planned)
  if (/(countries|cities|visited|atlas|where have i been|repeat destination)/.test(lower)) {
    const atlas = buildTravelAtlas(state);
    const { stats } = atlas;
    facts.push(
      {
        label: 'Completed travel footprint',
        detail: `${stats.countriesVisited} country(ies) visited, ${stats.citiesVisited} city(ies) visited across ${stats.tripsCompleted} completed trip(s) (${stats.totalRecordedTravelDays} recorded travel days).`,
        sourceType: 'Travel Atlas'
      },
      {
        label: 'Planned & upcoming footprint (not counted as visited)',
        detail: `${stats.countriesPlannedOrBooked} country(ies) planned or booked across ${stats.tripsUpcoming} upcoming trip(s); ${stats.destinationsResearched} researched destination(s).`,
        sourceType: 'Travel Atlas'
      }
    );
    if (stats.mostVisitedCountries.length > 0) {
      facts.push({
        label: 'Most visited countries',
        detail: stats.mostVisitedCountries
          .slice(0, 4)
          .map(c => `${c.country} (${c.completedTrips} completed / ${c.totalTrips} total)`)
          .join(', '),
        sourceType: 'Travel Atlas'
      });
    }
    stats.incompleteDataNotices.forEach(n => missingInformation.push(n));
    proposedActions.push({
      id: 'act-open-atlas',
      kind: 'navigate_tab',
      label: 'Open Travel Atlas',
      requiresConfirmation: false,
      targetTab: 'atlas'
    });
    return {
      question: q,
      summary: `You have visited ${stats.countriesVisited} country(ies) and ${stats.citiesVisited} city(ies) across ${stats.tripsCompleted} completed trip(s), with ${stats.countriesPlannedOrBooked} planned/booked country(ies) kept strictly separate.`,
      facts,
      inferences: [
        {
          label: 'Classification discipline',
          detail: 'Only completed trips (or explicitly logged historical destination profiles) count toward visited totals; upcoming planned/booked trips are never counted as completed visits.',
          basis: 'Travel Atlas Engine'
        }
      ],
      missingInformation,
      uncertaintyNote: 'Statistics are derived solely from your recorded trips and destination profiles.',
      proposedActions
    };
  }

  // 6c. Travel Finance Intelligence summary (strictly separates actual, committed, estimated, refunds, outstanding)
  if (/(finance|spend|spending|budget summary|category spend|currency|refund|committed)/.test(lower)) {
    const fin = buildFinanceIntelligence(state);
    const cur = fin.baseCurrency;
    facts.push(
      {
        label: `Net Actual Spend (${cur})`,
        detail: `${cur} ${fin.totals.netActualSpend.toFixed(2)} (Gross actual ${fin.totals.actualSpend.toFixed(2)}, Refunds ${fin.totals.refunds.toFixed(2)})`,
        sourceType: 'Travel Finance Intelligence'
      },
      {
        label: `Committed Upcoming vs Estimated Future (${cur})`,
        detail: `Committed (unlinked reservations): ${cur} ${fin.totals.committedUpcoming.toFixed(2)} · Estimated future (unconfirmed): ${cur} ${fin.totals.estimatedFuture.toFixed(2)}`,
        sourceType: 'Travel Finance Intelligence'
      },
      {
        label: `Budgets & Outstanding (${cur})`,
        detail: `Total budgeted: ${cur} ${fin.totals.budgeted.toFixed(2)} · Remaining: ${cur} ${fin.totals.remainingBudget.toFixed(2)} · Outstanding payments: ${cur} ${fin.totals.outstandingPayments.toFixed(2)}`,
        sourceType: 'Travel Finance Intelligence'
      }
    );
    fin.warnings.slice(0, 4).forEach(w => {
      facts.push({
        label: `[${w.severity.toUpperCase()}] ${w.title}`,
        detail: w.detail,
        sourceType: 'Finance Warning',
        sourceRef: w.tripId
      });
    });
    if (fin.usesFallbackRates) {
      missingInformation.push(fin.rateDisclosure);
    }
    proposedActions.push({
      id: 'act-open-finance',
      kind: 'navigate_tab',
      label: 'Open Travel Finance Workspace',
      requiresConfirmation: false,
      targetTab: 'charts'
    });
    return {
      question: q,
      summary: `Net actual spend is ${cur} ${fin.totals.netActualSpend.toFixed(2)} against ${cur} ${fin.totals.budgeted.toFixed(2)} budgeted, plus ${cur} ${fin.totals.committedUpcoming.toFixed(2)} committed and ${cur} ${fin.totals.estimatedFuture.toFixed(2)} estimated future spend (${fin.warnings.length} warning(s)).`,
      facts,
      inferences: [
        {
          label: 'No double-counting guarantee',
          detail: 'Reservations linked to recorded expenses via reservationId are excluded from committed totals so costs are never double-counted.',
          basis: 'Finance Intelligence Engine'
        }
      ],
      missingInformation,
      uncertaintyNote: fin.rateDisclosure,
      proposedActions
    };
  }

  // 6d. Journal, Memories & Trip Archive
  if (/(journal|memor|retrospective|archive|past trip|history|photo)/.test(lower)) {
    const entries = state.journalEntries || [];
    const photos = state.mediaAssets || [];
    const archived = buildArchiveRecords(state, true);
    facts.push(
      {
        label: 'Travel Journal & Media',
        detail: `${entries.length} journal entry(ies) (${entries.filter(e => e.status === 'published').length} published, ${entries.filter(e => e.status === 'draft').length} draft) and ${photos.length} stored photo asset(s).`,
        sourceType: 'Travel Journal'
      },
      {
        label: 'Trip Archive',
        detail: `${archived.length} historical trip(s) preserved across completed, archived, and cancelled journeys.`,
        sourceType: 'Trip Archive'
      }
    );
    entries.slice(0, 3).forEach(e => {
      facts.push({
        label: `Journal: ${e.title}`,
        detail: `${e.date} · ${e.status}${e.favourite ? ' · Favourite' : ''}`,
        sourceType: 'Journal Entry',
        sourceRef: e.id
      });
    });
    if (entries.length === 0) {
      missingInformation.push('No journal entries have been recorded yet.');
    }
    if (targetTrip) {
      proposedActions.push({
        id: `act-jrn-draft-${targetTrip.id}`,
        kind: 'create_journal_draft',
        label: `Create draft journal entry for ${targetTrip.name}`,
        requiresConfirmation: true,
        journalDraft: {
          tripId: targetTrip.id,
          title: `${targetTrip.name} — Travel Reflections`,
          date: todayKey,
          body: ''
        }
      });
    }
    proposedActions.push(
      {
        id: 'act-open-journal',
        kind: 'navigate_tab',
        label: 'Open Travel Journal & Memories',
        requiresConfirmation: false,
        targetTab: 'journal'
      },
      {
        id: 'act-open-archive',
        kind: 'navigate_tab',
        label: 'Open Trip Archive',
        requiresConfirmation: false,
        targetTab: 'archive'
      }
    );
    return {
      question: q,
      summary: `Your ledger preserves ${archived.length} historical trip(s), ${entries.length} journal entry(ies), and ${photos.length} photo asset(s).`,
      facts,
      sourcedExternalInfo,
      inferences: [],
      estimates,
      missingInformation,
      uncertaintyNote: 'Retrospectives and memories strictly reflect your saved records without inventing events.',
      proposedActions
    };
  }

  // 7. Which trips are not ready / What do I need to do before my next trip? (Default comprehensive readiness brief)
  const upcomingTrips = (state.trips || []).filter(t => t.status === 'upcoming' && !t.isArchived);
  if (/which trips are not ready|trips.*ready/.test(lower)) {
    const assessments = upcomingTrips.map(t => evaluateTripReadiness(t, state, nowDate));
    const notReady = assessments.filter(a => a.overallState !== 'ready' && a.overallState !== 'completed');

    assessments.forEach(a => {
      facts.push({
        label: `${a.tripName} — ${a.score}% (${a.overallState.replace(/_/g, ' ')})`,
        detail: `${a.mandatoryReadyCount}/${a.mandatoryTotalCount} mandatory dimensions ready · ${a.warnings.length} warning(s)`,
        sourceType: 'Trip Readiness Centre',
        sourceRef: a.tripId
      });
    });

    proposedActions.push({
      id: 'act-nav-readiness',
      kind: 'navigate_tab',
      label: 'Open Trip Readiness Centre',
      requiresConfirmation: false,
      targetTab: 'readiness'
    });

    return {
      question: q,
      summary:
        upcomingTrips.length === 0
          ? 'You have no active upcoming trips.'
          : notReady.length > 0
          ? `${notReady.length} of ${upcomingTrips.length} upcoming trip(s) still require preparation before being marked ready.`
          : `All ${upcomingTrips.length} upcoming trip(s) meet mandatory readiness criteria.`,
      facts,
      inferences: [
        {
          label: 'Scoring basis',
          detail: 'Evaluated dynamically across all 12 readiness dimensions (mandatory 10 pts each, optional 5 pts each).',
          basis: 'Trip Readiness Engine'
        }
      ],
      missingInformation,
      uncertaintyNote: 'Readiness evaluates saved application data only; verify official government entry rules directly.',
      proposedActions
    };
  }

  // Default: "What do I need to do before my next trip?" (or general trip brief)
  if (!targetTrip) {
    missingInformation.push('No active or upcoming trips exist in your ledger yet.');
    return {
      question: q,
      summary: 'No upcoming trip was found. Create a trip to receive tailored preparation guidance.',
      facts,
      inferences,
      missingInformation,
      uncertaintyNote: 'Assistant responses are strictly grounded in your saved Trip Planner data.',
      proposedActions: []
    };
  }

  const assessment = evaluateTripReadiness(targetTrip, state, nowDate);
  facts.push({
    label: `${targetTrip.name} readiness: ${assessment.score}% (${assessment.overallState.replace(/_/g, ' ')})`,
    detail: `Dates: ${targetTrip.startDate || 'TBD'} → ${targetTrip.endDate || 'TBD'} · Mandatory dimensions ready: ${assessment.mandatoryReadyCount}/${assessment.mandatoryTotalCount}`,
    sourceType: 'Trip Readiness Centre',
    sourceRef: targetTrip.id
  });

  assessment.warnings.slice(0, 6).forEach(w => {
    facts.push({
      label: `${w.mandatory ? '[Mandatory]' : '[Optional]'} ${w.whatIsMissing}`,
      detail: `${w.whyItMatters} (Related: ${w.relatedRecordLabel})`,
      sourceType: w.dimensionId.replace(/_/g, ' '),
      sourceRef: w.relatedRecordId
    });
  });

  const openTasks = (state.travelTasks || []).filter(t => !t.completed && t.tripId === targetTrip.id);
  openTasks.slice(0, 3).forEach(t => {
    facts.push({
      label: `Open task: ${t.title}`,
      detail: `Due ${t.dueDate || 'unscheduled'} · Priority ${t.priority}`,
      sourceType: 'Travel Tasks',
      sourceRef: t.id
    });
  });

  if (assessment.warnings.length > 0) {
    const topWarn = assessment.warnings[0];
    missingInformation.push(...assessment.warnings.slice(0, 4).map(w => w.whatIsMissing));
    proposedActions.push({
      id: `act-create-prep-${targetTrip.id}`,
      kind: 'create_task',
      label: `Create task: ${topWarn.actionLabel} (${targetTrip.name})`,
      requiresConfirmation: true,
      taskDraft: {
        title: `${topWarn.actionLabel} — ${targetTrip.name}`,
        description: `${topWarn.whatIsMissing} ${topWarn.whyItMatters}`,
        tripId: targetTrip.id,
        category: 'trip_prep',
        dueDate: targetTrip.startDate || todayKey,
        priority: topWarn.severity === 'critical' ? 'urgent' : 'high'
      }
    });
  }

  proposedActions.push(
    {
      id: 'act-open-readiness',
      kind: 'navigate_tab',
      label: 'Open Trip Readiness Centre',
      requiresConfirmation: false,
      targetTab: 'readiness'
    },
    {
      id: 'act-open-trip-plan',
      kind: 'open_trip',
      label: `Open ${targetTrip.name}`,
      requiresConfirmation: false,
      targetTripId: targetTrip.id,
      targetTripTab: 'plan'
    }
  );

  return {
    question: q,
    summary:
      assessment.warnings.length > 0
        ? `"${targetTrip.name}" is ${assessment.score}% ready with ${assessment.warnings.length} outstanding action(s) and ${openTasks.length} open task(s).`
        : `"${targetTrip.name}" currently satisfies all evaluated readiness checks (${assessment.score}%).`,
    facts,
    inferences: [
      {
        label: 'Prioritisation basis',
        detail: 'Mandatory items (documents, visa/entry verification, insurance, flights, accommodation, payments, deadlines) are prioritised ahead of optional recommendations.',
        basis: 'Weighted 12-dimension readiness methodology'
      }
    ],
    missingInformation,
    uncertaintyNote: assessment.legalDisclaimer,
    proposedActions
  };
}
