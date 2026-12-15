import type { AppState, ResearchItem, TravelTask, Trip } from '../types.ts';
import { budgetCountedTotal, tripDuration, uid } from './helpers.ts';

export interface ArchiveTripRecord {
  trip: Trip;
  durationDays: number | null;
  totalSpent: number;
  reservationCount: number;
  flightCount: number;
  expenseCount: number;
  journalCount: number;
  photoCount: number;
  documentCount: number;
  visitedPlacesCount: number;
}

export interface CloneFromArchiveOptions {
  newName: string;
  newYear: number;
  newStartDate?: string | null;
  newEndDate?: string | null;
  copyItinerary: boolean;
  copyDestination: boolean;
  copyPacking: boolean;
  copyTasks: boolean;
  copyNotes: boolean;
  copyPreferredRefs: boolean;
}

/**
 * Safely transitions an active trip to 'completed' status without deleting or overwriting
 * its itinerary, reservations, financial records, attachments, or timestamps.
 */
export function completeTripSafely(trip: Trip, nowTs: number = Date.now()): Trip {
  return {
    ...trip,
    status: 'completed',
    isArchived: false,
    completedAt: trip.completedAt || nowTs,
    updatedAt: nowTs
  };
}

/**
 * Builds historical trip archive records across completed, archived, and (optionally) cancelled trips.
 */
export function buildArchiveRecords(
  state: AppState,
  includeCancelled: boolean = true
): ArchiveTripRecord[] {
  const archivedTrips = (state.trips || []).filter(t => {
    if (t.status === 'completed' || t.status === 'archived' || t.isArchived) return true;
    if (includeCancelled && t.status === 'cancelled') return true;
    return false;
  });

  return archivedTrips
    .map(trip => {
      const reservationCount = (state.reservations || []).filter(r => r.tripId === trip.id).length;
      const flightCount = (state.flightSegments || []).filter(f => f.tripId === trip.id).length;
      const expenseCount = (trip.expenses || []).filter(e => e.unitCost != null).length;
      const journalCount = (state.journalEntries || []).filter(j => j.tripId === trip.id).length;
      const photoCount = (state.mediaAssets || []).filter(m => m.tripId === trip.id).length;
      const documentCount =
        (trip.documents || []).length +
        (state.walletDocuments || []).filter(d => d.tripId === trip.id).length;
      const visitedPlacesCount = (trip.planItems || []).filter(p => p.visited).length;

      return {
        trip,
        durationDays: tripDuration(trip),
        totalSpent: budgetCountedTotal(trip),
        reservationCount,
        flightCount,
        expenseCount,
        journalCount,
        photoCount,
        documentCount,
        visitedPlacesCount
      };
    })
    .sort((a, b) => b.trip.year - a.trip.year || (b.trip.completedAt || b.trip.updatedAt) - (a.trip.completedAt || a.trip.updatedAt));
}

/**
 * Creates a brand-new independent upcoming trip using a historical trip as a reference.
 * Strictly NEVER mutates sourceTrip or existing tasks/records.
 */
export function cloneTripFromHistoricalReference(
  sourceTrip: Trip,
  state: AppState,
  options: CloneFromArchiveOptions,
  nowTs: number = Date.now()
): { newTrip: Trip; newTasks: TravelTask[] } {
  const newTripId = uid('trip');

  const clonedPlanItems = options.copyItinerary
    ? (sourceTrip.planItems || [])
        .filter(item => item.status !== 'cancelled')
        .map(item => ({
          ...JSON.parse(JSON.stringify(item)),
          id: uid('plan'),
          status: 'idea' as const,
          date: null,
          endDate: null,
          visited: false,
          linkedExpenseId: null,
          actualExpenseId: null,
          actualNotes: '',
          actualRating: null
        }))
    : [];

  const clonedPacking = options.copyPacking
    ? (sourceTrip.packingList || []).map(item => ({
        ...JSON.parse(JSON.stringify(item)),
        id: uid('pack'),
        packed: false
      }))
    : [];

  const clonedNotes = options.copyNotes && sourceTrip.tripNotes
    ? {
        entries: (sourceTrip.tripNotes.entries || []).map(e => ({ ...e, id: uid('note') })),
        clips: (sourceTrip.tripNotes.clips || []).map(c => ({ ...c, id: uid('clip') })),
        pins: (sourceTrip.tripNotes.pins || []).map(p => ({ ...p, id: uid('pin') })),
        practical: JSON.parse(JSON.stringify(sourceTrip.tripNotes.practical)),
        legacyMigrated: true
      }
    : undefined;

  const preferredResearch: ResearchItem[] = [];
  if (options.copyPreferredRefs) {
    // Carry over highly rated / visited spots and confirmed hotel/activity suppliers as shortlisted research references
    const seenNames = new Set<string>();
    (state.reservations || [])
      .filter(
        r =>
          r.tripId === sourceTrip.id &&
          r.status !== 'cancelled' &&
          (r.category === 'accommodation' || r.category === 'activity')
      )
      .forEach(r => {
        const key = r.supplier.trim().toLowerCase();
        if (!key || seenNames.has(key)) return;
        seenNames.add(key);
        preferredResearch.push({
          id: uid('res'),
          sheet: r.category === 'accommodation' ? 'Hotels' : 'Activities',
          name: r.supplier,
          address: r.location || r.address || '',
          lat: null,
          lng: null,
          priceLevel: null,
          priority: 4,
          estCost: r.cost,
          notes: `Referenced from ${sourceTrip.name} (${sourceTrip.year})`,
          links: [],
          status: 'shortlisted',
          linkedPlanItemId: null,
          createdAt: nowTs
        });
      });

    (sourceTrip.planItems || [])
      .filter(p => p.visited && (p.actualRating == null || p.actualRating >= 4))
      .forEach(p => {
        const key = p.name.trim().toLowerCase();
        if (!key || seenNames.has(key)) return;
        seenNames.add(key);
        preferredResearch.push({
          id: uid('res'),
          sheet: p.sheet || 'Activities',
          name: p.name,
          address: p.location || '',
          lat: p.lat ?? null,
          lng: p.lng ?? null,
          priceLevel: null,
          priority: p.actualRating ?? p.priority ?? 4,
          estCost: p.cost,
          notes: `Recommended from ${sourceTrip.name}${p.actualNotes ? `: ${p.actualNotes}` : ''}`,
          links: (p.links || []).map(l => ({ ...l, id: uid('link') })),
          status: 'shortlisted',
          linkedPlanItemId: null,
          createdAt: nowTs
        });
      });
  }

  const newTrip: Trip = {
    id: newTripId,
    name: options.newName.trim() || `${sourceTrip.name} (Next Visit)`,
    year: options.newYear || new Date().getFullYear(),
    status: 'upcoming',
    isArchived: false,
    budget: sourceTrip.budget,
    categoryBudgets: sourceTrip.categoryBudgets ? { ...sourceTrip.categoryBudgets } : undefined,
    dailySpendTarget: sourceTrip.dailySpendTarget ?? null,
    budgetHistory: [],
    startDate: options.newStartDate || null,
    endDate: options.newEndDate || null,
    travelers: sourceTrip.travelers,
    notes: options.copyNotes ? sourceTrip.notes : '',
    tripNotes: clonedNotes,
    documents: [],
    expenses: [],
    planItems: clonedPlanItems,
    timelineMode: options.newStartDate ? 'dates' : sourceTrip.timelineMode || 'days',
    timelineManualOrder: sourceTrip.timelineManualOrder ?? true,
    research: preferredResearch,
    packingList: clonedPacking,
    luggageBags: [],
    outfits: [],
    hauls: [],
    loungeVisits: [],
    country: options.copyDestination ? sourceTrip.country : '',
    countryGuessed: options.copyDestination ? sourceTrip.countryGuessed : false,
    homeCurrency: sourceTrip.homeCurrency,
    defaultExpenseCurrency: sourceTrip.defaultExpenseCurrency,
    mapEmbedUrl: '',
    manualEstimates: [],
    hiddenSheets: [],
    sectionMapUrls: {},
    travellerIds: [...(sourceTrip.travellerIds || [])],
    completedAt: null,
    archiveRetrospective: '',
    clonedFromTripId: sourceTrip.id,
    createdAt: nowTs,
    updatedAt: nowTs
  };

  const newTasks: TravelTask[] = options.copyTasks
    ? (state.travelTasks || [])
        .filter(t => t.tripId === sourceTrip.id)
        .map(t => ({
          ...t,
          id: uid('task'),
          tripId: newTripId,
          dueDate: null,
          completed: false,
          completedAt: null,
          relatedReservationId: null,
          createdAt: nowTs,
          updatedAt: nowTs
        }))
    : [];

  return { newTrip, newTasks };
}
