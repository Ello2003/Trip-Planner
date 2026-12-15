import type { AppState } from '../types.ts';
import { sanitizeSettingsForExport, containsCredentialLeak } from './security.ts';

export interface IntegrityIssue {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  area: string;
  message: string;
}

export interface DataIntegrityReport {
  checkedAt: number;
  healthy: boolean;
  counts: {
    trips: number;
    archivedTrips: number;
    trashedTrips: number;
    planItems: number;
    expenses: number;
    reservations: number;
    flightSegments: number;
    transportSegments: number;
    destinations: number;
    travellers: number;
    walletDocuments: number;
    travelRequirements: number;
    loyaltyMemberships: number;
    researchCollections: number;
    researchItems: number;
    travelTasks: number;
    packingTemplates: number;
    journalEntries: number;
    mediaAssets: number;
    assistantThreads: number;
    automationRules: number;
  };
  duplicateIdCount: number;
  danglingReferenceCount: number;
  invalidDateCount: number;
  invalidCurrencyAmountCount: number;
  credentialBoundaryClean: boolean;
  issues: IntegrityIssue[];
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(val?: string | null): boolean {
  if (!val) return true;
  if (!ISO_DATE_RE.test(val)) return false;
  const [y, m, d] = val.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function checkDuplicateIds(items: { id?: string }[], label: string, issues: IntegrityIssue[]): number {
  const seen = new Set<string>();
  let dupes = 0;
  for (const item of items) {
    if (!item || !item.id || typeof item.id !== 'string') {
      dupes++;
      issues.push({
        id: `missing-id-${label}-${dupes}`,
        severity: 'critical',
        area: label,
        message: `Found a ${label} record missing a unique identifier.`
      });
      continue;
    }
    if (seen.has(item.id)) {
      dupes++;
      issues.push({
        id: `dup-id-${label}-${item.id}`,
        severity: 'critical',
        area: label,
        message: `Duplicate ${label} ID detected (${item.id}).`
      });
    }
    seen.add(item.id);
  }
  return dupes;
}

/**
 * Comprehensive read-only Data Integrity Audit across all 17 persistent record domains.
 * Never mutates state; reports counts, duplicate IDs, dangling relationships, date/currency anomalies,
 * and credential-boundary hygiene.
 */
export function runDataIntegrityAudit(state: AppState): DataIntegrityReport {
  const issues: IntegrityIssue[] = [];
  let duplicateIdCount = 0;
  let danglingReferenceCount = 0;
  let invalidDateCount = 0;
  let invalidCurrencyAmountCount = 0;

  const trips = state.trips || [];
  const trashedTrips = state.trash?.trips || [];
  const reservations = state.reservations || [];
  const flightSegments = state.flightSegments || [];
  const transportSegments = state.transportSegments || [];
  const destinations = state.destinations || [];
  const travellers = state.travellers || [];
  const walletDocuments = state.walletDocuments || [];
  const travelRequirements = state.travelRequirements || [];
  const loyaltyMemberships = state.loyaltyMemberships || [];
  const researchCollections = state.researchCollections || [];
  const researchItems = state.researchItems || [];
  const travelTasks = state.travelTasks || [];
  const packingTemplates = state.packingTemplates || [];
  const journalEntries = state.journalEntries || [];
  const mediaAssets = state.mediaAssets || [];
  const assistantThreads = state.assistantThreads || [];
  const automationRules = state.settings?.automationRules || [];

  // 1. Unique ID checks across all top-level collections
  duplicateIdCount += checkDuplicateIds(trips, 'Trip', issues);
  duplicateIdCount += checkDuplicateIds(reservations, 'Reservation', issues);
  duplicateIdCount += checkDuplicateIds(flightSegments, 'Flight Segment', issues);
  duplicateIdCount += checkDuplicateIds(transportSegments, 'Transport Segment', issues);
  duplicateIdCount += checkDuplicateIds(destinations, 'Destination', issues);
  duplicateIdCount += checkDuplicateIds(travellers, 'Traveller Profile', issues);
  duplicateIdCount += checkDuplicateIds(walletDocuments, 'Wallet Document', issues);
  duplicateIdCount += checkDuplicateIds(travelRequirements, 'Travel Requirement', issues);
  duplicateIdCount += checkDuplicateIds(loyaltyMemberships, 'Loyalty Membership', issues);
  duplicateIdCount += checkDuplicateIds(researchCollections, 'Research Collection', issues);
  duplicateIdCount += checkDuplicateIds(researchItems, 'Research Item', issues);
  duplicateIdCount += checkDuplicateIds(travelTasks, 'Travel Task', issues);
  duplicateIdCount += checkDuplicateIds(packingTemplates, 'Packing Template', issues);
  duplicateIdCount += checkDuplicateIds(journalEntries, 'Journal Entry', issues);
  duplicateIdCount += checkDuplicateIds(mediaAssets, 'Media Asset', issues);
  duplicateIdCount += checkDuplicateIds(assistantThreads, 'Assistant Thread', issues);

  const tripIds = new Set(trips.map(t => t.id));
  const allKnownTripIds = new Set([...trips.map(t => t.id), ...trashedTrips.map(t => t.id)]);
  const travellerIds = new Set(travellers.map(t => t.id));
  const destIds = new Set(destinations.map(d => d.id));
  const collectionIds = new Set(researchCollections.map(c => c.id));

  // 2. Per-trip nested integrity (dates, currency precision, nested IDs, internal links)
  let totalPlanItems = 0;
  let totalExpenses = 0;
  for (const trip of trips) {
    if (!isValidCalendarDate(trip.startDate)) {
      invalidDateCount++;
      issues.push({
        id: `date-trip-start-${trip.id}`,
        severity: 'warning',
        area: 'Trips',
        message: `Trip "${trip.name}" has an invalid startDate ("${trip.startDate}").`
      });
    }
    if (!isValidCalendarDate(trip.endDate)) {
      invalidDateCount++;
      issues.push({
        id: `date-trip-end-${trip.id}`,
        severity: 'warning',
        area: 'Trips',
        message: `Trip "${trip.name}" has an invalid endDate ("${trip.endDate}").`
      });
    }
    if (trip.startDate && trip.endDate && trip.startDate > trip.endDate) {
      invalidDateCount++;
      issues.push({
        id: `date-trip-order-${trip.id}`,
        severity: 'warning',
        area: 'Trips',
        message: `Trip "${trip.name}" has startDate (${trip.startDate}) after endDate (${trip.endDate}).`
      });
    }
    if (trip.budget != null && !Number.isFinite(Number(trip.budget))) {
      invalidCurrencyAmountCount++;
      issues.push({
        id: `num-trip-budget-${trip.id}`,
        severity: 'critical',
        area: 'Finance',
        message: `Trip "${trip.name}" has a non-finite budget value.`
      });
    }

    const expenses = trip.expenses || [];
    const planItems = trip.planItems || [];
    const research = trip.research || [];
    totalExpenses += expenses.length;
    totalPlanItems += planItems.length;

    duplicateIdCount += checkDuplicateIds(expenses, `Expense (${trip.name})`, issues);
    duplicateIdCount += checkDuplicateIds(planItems, `Plan Item (${trip.name})`, issues);

    const expIds = new Set(expenses.map(e => e.id));
    const planIds = new Set(planItems.map(p => p.id));

    for (const exp of expenses) {
      if (!Number.isFinite(Number(exp.unitCost)) || !Number.isFinite(Number(exp.quantity))) {
        invalidCurrencyAmountCount++;
        issues.push({
          id: `num-exp-${trip.id}-${exp.id}`,
          severity: 'warning',
          area: 'Finance',
          message: `Expense "${exp.description}" in "${trip.name}" has a non-finite cost or quantity.`
        });
      }
    }

    for (const p of planItems) {
      if (p.date && !isValidCalendarDate(p.date)) {
        invalidDateCount++;
        issues.push({
          id: `date-plan-${trip.id}-${p.id}`,
          severity: 'warning',
          area: 'Itinerary',
          message: `Plan item "${p.name}" has an invalid date ("${p.date}").`
        });
      }
      if (p.linkedExpenseId && !expIds.has(p.linkedExpenseId)) {
        danglingReferenceCount++;
        issues.push({
          id: `ref-plan-exp-${trip.id}-${p.id}`,
          severity: 'info',
          area: 'Itinerary',
          message: `Plan item "${p.name}" references an absent expense (${p.linkedExpenseId}).`
        });
      }
      if (p.actualExpenseId && !expIds.has(p.actualExpenseId)) {
        danglingReferenceCount++;
        issues.push({
          id: `ref-plan-act-${trip.id}-${p.id}`,
          severity: 'info',
          area: 'Itinerary',
          message: `Plan item "${p.name}" references an absent actual expense (${p.actualExpenseId}).`
        });
      }
    }

    for (const r of research) {
      if (r.linkedPlanItemId && !planIds.has(r.linkedPlanItemId)) {
        danglingReferenceCount++;
        issues.push({
          id: `ref-res-plan-${trip.id}-${r.id}`,
          severity: 'info',
          area: 'Research',
          message: `Research item "${r.name}" references an absent plan item (${r.linkedPlanItemId}).`
        });
      }
    }
  }

  // 3. Cross-workspace referential integrity
  for (const res of reservations) {
    if (res.tripId && !allKnownTripIds.has(res.tripId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-res-trip-${res.id}`,
        severity: 'warning',
        area: 'Reservations',
        message: `Reservation "${res.supplier || res.bookingReference}" references missing trip (${res.tripId}).`
      });
    }
    if (res.cost != null && !Number.isFinite(Number(res.cost))) {
      invalidCurrencyAmountCount++;
      issues.push({
        id: `num-res-${res.id}`,
        severity: 'warning',
        area: 'Reservations',
        message: `Reservation "${res.supplier || res.bookingReference}" has a non-finite cost.`
      });
    }
  }

  for (const fl of flightSegments) {
    if (fl.tripId && !allKnownTripIds.has(fl.tripId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-flight-trip-${fl.id}`,
        severity: 'warning',
        area: 'Flights & Transport',
        message: `Flight ${fl.flightNumber} references missing trip (${fl.tripId}).`
      });
    }
  }

  for (const tr of transportSegments) {
    if (tr.tripId && !allKnownTripIds.has(tr.tripId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-transport-trip-${tr.id}`,
        severity: 'warning',
        area: 'Flights & Transport',
        message: `Transport segment "${tr.operator || tr.mode}" references missing trip (${tr.tripId}).`
      });
    }
  }

  for (const doc of walletDocuments) {
    if (doc.expiryDate && !isValidCalendarDate(doc.expiryDate)) {
      invalidDateCount++;
      issues.push({
        id: `date-wallet-${doc.id}`,
        severity: 'warning',
        area: 'Travel Wallet',
        message: `Wallet document "${doc.name}" has an invalid expiry date ("${doc.expiryDate}").`
      });
    }
    if (doc.holderTravellerId && !travellerIds.has(doc.holderTravellerId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-wallet-traveller-${doc.id}`,
        severity: 'info',
        area: 'Travel Wallet',
        message: `Wallet document "${doc.name}" references an absent traveller profile (${doc.holderTravellerId}).`
      });
    }
    if (doc.tripId && !allKnownTripIds.has(doc.tripId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-wallet-trip-${doc.id}`,
        severity: 'info',
        area: 'Travel Wallet',
        message: `Wallet document "${doc.name}" references an absent trip (${doc.tripId}).`
      });
    }
  }

  for (const task of travelTasks) {
    if (task.dueDate && !isValidCalendarDate(task.dueDate)) {
      invalidDateCount++;
      issues.push({
        id: `date-task-${task.id}`,
        severity: 'warning',
        area: 'Tasks & Reminders',
        message: `Task "${task.title}" has an invalid dueDate ("${task.dueDate}").`
      });
    }
    if (task.tripId && !allKnownTripIds.has(task.tripId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-task-trip-${task.id}`,
        severity: 'info',
        area: 'Tasks & Reminders',
        message: `Task "${task.title}" references an absent trip (${task.tripId}).`
      });
    }
  }

  for (const item of researchItems) {
    if (item.collectionId && !collectionIds.has(item.collectionId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-rlib-col-${item.id}`,
        severity: 'info',
        area: 'Discover & Research',
        message: `Research item "${item.title}" references an absent collection (${item.collectionId}).`
      });
    }
    if (item.tripId && !allKnownTripIds.has(item.tripId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-rlib-trip-${item.id}`,
        severity: 'info',
        area: 'Discover & Research',
        message: `Research item "${item.title}" references an absent trip (${item.tripId}).`
      });
    }
  }

  for (const j of journalEntries) {
    if (j.tripId && !allKnownTripIds.has(j.tripId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-journal-trip-${j.id}`,
        severity: 'info',
        area: 'Travel Journal',
        message: `Journal entry "${j.title}" references an absent trip (${j.tripId}).`
      });
    }
    if (j.destinationId && !destIds.has(j.destinationId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-journal-dest-${j.id}`,
        severity: 'info',
        area: 'Travel Journal',
        message: `Journal entry "${j.title}" references an absent destination (${j.destinationId}).`
      });
    }
  }

  for (const ma of mediaAssets) {
    if (ma.tripId && !allKnownTripIds.has(ma.tripId)) {
      danglingReferenceCount++;
      issues.push({
        id: `ref-media-trip-${ma.id}`,
        severity: 'info',
        area: 'Media & Attachments',
        message: `Media asset "${ma.fileName}" references an absent trip (${ma.tripId}).`
      });
    }
  }

  // 4. Credential-boundary verification on export representation
  const exportPreview = JSON.stringify(sanitizeSettingsForExport(state.settings));
  const credentialBoundaryClean = !containsCredentialLeak(exportPreview, state.settings);
  if (!credentialBoundaryClean) {
    issues.push({
      id: 'cred-leak-check',
      severity: 'critical',
      area: 'Security',
      message: 'Export settings sanitization check detected a potential credential leak.'
    });
  }

  const archivedTrips = trips.filter(t => t.status === 'archived' || t.isArchived || t.status === 'completed').length;
  const hasCritical = issues.some(i => i.severity === 'critical');

  return {
    checkedAt: Date.now(),
    healthy: !hasCritical && duplicateIdCount === 0 && invalidCurrencyAmountCount === 0 && credentialBoundaryClean,
    counts: {
      trips: tripIds.size,
      archivedTrips,
      trashedTrips: trashedTrips.length,
      planItems: totalPlanItems,
      expenses: totalExpenses,
      reservations: reservations.length,
      flightSegments: flightSegments.length,
      transportSegments: transportSegments.length,
      destinations: destinations.length,
      travellers: travellers.length,
      walletDocuments: walletDocuments.length,
      travelRequirements: travelRequirements.length,
      loyaltyMemberships: loyaltyMemberships.length,
      researchCollections: researchCollections.length,
      researchItems: researchItems.length,
      travelTasks: travelTasks.length,
      packingTemplates: packingTemplates.length,
      journalEntries: journalEntries.length,
      mediaAssets: mediaAssets.length,
      assistantThreads: assistantThreads.length,
      automationRules: automationRules.length
    },
    duplicateIdCount,
    danglingReferenceCount,
    invalidDateCount,
    invalidCurrencyAmountCount,
    credentialBoundaryClean,
    issues
  };
}
