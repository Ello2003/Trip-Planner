import type { AppState, Trip } from '../types';

export type LedgerSnapshot = Partial<
  Pick<
    AppState,
    | 'categories'
    | 'sheets'
    | 'trash'
    | 'activityLog'
    | 'reservations'
    | 'travelInbox'
    | 'flightSegments'
    | 'transportSegments'
    | 'travellers'
    | 'walletDocuments'
    | 'travelRequirements'
    | 'loyaltyMemberships'
    | 'travelTasks'
    | 'packingTemplates'
    | 'dismissedReminderIds'
    | 'destinations'
    | 'journalEntries'
    | 'mediaAssets'
    | 'researchCollections'
    | 'researchItems'
    | 'savedResearchSearches'
    | 'dismissedInferredPreferenceIds'
    | 'dismissedRecommendationIds'
    | 'assistantThreads'
  >
> & {
  trips: Trip[];
};

export interface LedgerRecordCounts {
  trips: number;
  expenses: number;
  planItems: number;
  research: number;
  packing: number;
  documents: number;
  trashedTrips: number;
  trashedExpenses: number;
  archivedTrips: number;
  danglingPlanExpenseRefs: number;
  danglingResearchPlanRefs: number;
}

const list = <T,>(value: T[] | null | undefined): T[] => Array.isArray(value) ? value : [];

export function countLedgerRecords(snapshot: Partial<LedgerSnapshot>): LedgerRecordCounts {
  const trips = list(snapshot.trips);
  let expenses = 0;
  let planItems = 0;
  let research = 0;
  let packing = 0;
  let documents = 0;
  let archivedTrips = 0;
  let danglingPlanExpenseRefs = 0;
  let danglingResearchPlanRefs = 0;

  trips.forEach(trip => {
    const tripExpenses = list(trip.expenses);
    const tripPlan = list(trip.planItems);
    const tripResearch = list(trip.research);
    expenses += tripExpenses.length;
    planItems += tripPlan.length;
    research += tripResearch.length;
    packing += list(trip.packingList).length;
    documents += list(trip.documents).length;
    if (trip.status === 'archived' || trip.isArchived) archivedTrips += 1;

    const expenseIds = new Set(tripExpenses.map(expense => expense.id).filter(Boolean));
    const planIds = new Set(tripPlan.map(item => item.id).filter(Boolean));
    tripPlan.forEach(item => {
      if (item.linkedExpenseId && !expenseIds.has(item.linkedExpenseId)) danglingPlanExpenseRefs += 1;
      if (item.actualExpenseId && !expenseIds.has(item.actualExpenseId)) danglingPlanExpenseRefs += 1;
    });
    tripResearch.forEach(item => {
      if (item.linkedPlanItemId && !planIds.has(item.linkedPlanItemId)) danglingResearchPlanRefs += 1;
    });
  });

  return {
    trips: trips.length,
    expenses,
    planItems,
    research,
    packing,
    documents,
    trashedTrips: list(snapshot.trash?.trips).length,
    trashedExpenses: list(snapshot.trash?.expenses).length,
    archivedTrips,
    danglingPlanExpenseRefs,
    danglingResearchPlanRefs
  };
}

function sameIdCollisions(current: Partial<LedgerSnapshot>, incoming: Partial<LedgerSnapshot>) {
  const currentById = new Map(list(current.trips).filter(trip => trip.id).map(trip => [trip.id, trip]));
  let tripCollisions = 0;
  let nestedCollisions = 0;
  const nestedKeys = ['expenses', 'planItems', 'research', 'packingList', 'documents'] as const;
  list(incoming.trips).forEach(incomingTrip => {
    const currentTrip = currentById.get(incomingTrip.id);
    if (!currentTrip) return;
    tripCollisions += 1;
    nestedKeys.forEach(key => {
      const currentIds = new Set(list<{ id?: string }>(currentTrip[key] as { id?: string }[]).map(item => item.id).filter(Boolean));
      nestedCollisions += list<{ id?: string }>(incomingTrip[key] as { id?: string }[])
        .filter(item => item.id && currentIds.has(item.id)).length;
    });
  });
  return { tripCollisions, nestedCollisions };
}

function countLabel(name: string, value: number): string {
  return `${value} ${name}${value === 1 ? '' : 's'}`;
}

/** A content-free dry-run summary. It never returns names, notes, IDs, or field values. */
export function buildReplacementPreview(
  current: Partial<LedgerSnapshot>,
  incoming: Partial<LedgerSnapshot>,
  source: string
): string {
  const before = countLedgerRecords(current);
  const after = countLedgerRecords(incoming);
  const collisions = sameIdCollisions(current, incoming);

  return [
    `${source} replacement preview — no data has changed.`,
    `Current active: ${countLabel('trip', before.trips)}, ${countLabel('expense', before.expenses)}, ${countLabel('plan item', before.planItems)}, ${countLabel('research item', before.research)}.`,
    `Incoming active: ${countLabel('trip', after.trips)}, ${countLabel('expense', after.expenses)}, ${countLabel('plan item', after.planItems)}, ${countLabel('research item', after.research)}.`,
    `Incoming Trash: ${countLabel('trip', after.trashedTrips)}, ${countLabel('expense', after.trashedExpenses)}.`,
    `Same-ID collisions: ${countLabel('trip collision', collisions.tripCollisions)}, ${countLabel('nested record collision', collisions.nestedCollisions)}. Existing active trips will be retained in Trash before replacement.`,
    `Incoming unresolved references: ${countLabel('plan-to-expense link', after.danglingPlanExpenseRefs)}, ${countLabel('research-to-plan link', after.danglingResearchPlanRefs)}.`
  ].join('\n');
}

/** Replace the active ledger only after the caller has shown and accepted a preview. */
export function replaceLedgerSnapshot(
  previous: AppState,
  incoming: LedgerSnapshot,
  deletedAt: number
): AppState {
  const currentTrash = previous.trash || { trips: [], expenses: [] };
  const incomingTrash = incoming.trash || { trips: [], expenses: [] };
  const logById = new Map<string, AppState['activityLog'][number]>();
  [...list(previous.activityLog), ...list(incoming.activityLog)].forEach(entry => logById.set(entry.id, entry));

  return {
    ...previous,
    trips: list(incoming.trips),
    categories: incoming.categories || previous.categories,
    sheets: incoming.sheets || previous.sheets,
    reservations: incoming.reservations !== undefined ? list(incoming.reservations) : previous.reservations,
    travelInbox: incoming.travelInbox !== undefined ? list(incoming.travelInbox) : previous.travelInbox,
    flightSegments: incoming.flightSegments !== undefined ? list(incoming.flightSegments) : previous.flightSegments,
    transportSegments: incoming.transportSegments !== undefined ? list(incoming.transportSegments) : previous.transportSegments,
    travellers: incoming.travellers !== undefined ? list(incoming.travellers) : previous.travellers,
    walletDocuments: incoming.walletDocuments !== undefined ? list(incoming.walletDocuments) : previous.walletDocuments,
    travelRequirements: incoming.travelRequirements !== undefined ? list(incoming.travelRequirements) : previous.travelRequirements,
    loyaltyMemberships: incoming.loyaltyMemberships !== undefined ? list(incoming.loyaltyMemberships) : previous.loyaltyMemberships,
    travelTasks: incoming.travelTasks !== undefined ? list(incoming.travelTasks) : previous.travelTasks,
    packingTemplates: incoming.packingTemplates !== undefined ? list(incoming.packingTemplates) : previous.packingTemplates,
    dismissedReminderIds: incoming.dismissedReminderIds !== undefined ? list(incoming.dismissedReminderIds) : previous.dismissedReminderIds,
    destinations: incoming.destinations !== undefined ? list(incoming.destinations) : previous.destinations,
    journalEntries: incoming.journalEntries !== undefined ? list(incoming.journalEntries) : previous.journalEntries,
    mediaAssets: incoming.mediaAssets !== undefined ? list(incoming.mediaAssets) : previous.mediaAssets,
    researchCollections: incoming.researchCollections !== undefined ? list(incoming.researchCollections) : previous.researchCollections,
    researchItems: incoming.researchItems !== undefined ? list(incoming.researchItems) : previous.researchItems,
    savedResearchSearches: incoming.savedResearchSearches !== undefined ? list(incoming.savedResearchSearches) : previous.savedResearchSearches,
    dismissedInferredPreferenceIds: incoming.dismissedInferredPreferenceIds !== undefined ? list(incoming.dismissedInferredPreferenceIds) : previous.dismissedInferredPreferenceIds,
    dismissedRecommendationIds: incoming.dismissedRecommendationIds !== undefined ? list(incoming.dismissedRecommendationIds) : previous.dismissedRecommendationIds,
    assistantThreads: incoming.assistantThreads !== undefined ? list(incoming.assistantThreads) : previous.assistantThreads,
    trash: {
      trips: [
        ...list(currentTrash.trips),
        ...list(incomingTrash.trips),
        ...list(previous.trips).map(trip => ({ ...trip, deletedAt }))
      ],
      expenses: [...list(currentTrash.expenses), ...list(incomingTrash.expenses)]
    },
    activityLog: [...logById.values()].sort((a, b) => b.ts - a.ts).slice(0, 200)
  };
}
