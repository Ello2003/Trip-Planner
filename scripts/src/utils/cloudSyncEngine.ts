import type { AppState, TrashTrip, Trip } from '../types.ts';
import { uid } from './helpers.ts';
import { sanitizeSettingsForExport } from './security.ts';
import { validateFirestorePayloadSize } from './firebaseSyncHelpers.ts';

export type CloudSyncStatus =
  | 'synced'
  | 'syncing'
  | 'pending'
  | 'offline'
  | 'conflict'
  | 'error'
  | 'local_only';

export const SYNC_QUEUE_STORAGE_KEY = 'trip-planner-pending-sync-v1';

export interface PendingSyncOperation {
  id: string;
  kind: 'upsert_trip' | 'delete_trip' | 'upsert_workspace';
  tripId?: string;
  trip?: Trip;
  expectedRemoteUpdatedAt?: number | null;
  queuedAt: number;
  retryCount: number;
  lastError?: string;
}

export interface SyncConflictRecord {
  tripId: string;
  tripName: string;
  reason: 'remote_modified' | 'remote_deleted' | 'duplicate_id';
  detectedAt: number;
  localTrip: Trip;
  remoteTrip: Trip | null;
  localUpdatedAt: number;
  remoteUpdatedAt: number | null;
  summary: string;
}

export type ConflictResolutionStrategy = 'keep_local' | 'use_remote' | 'keep_both_copy';

export interface CloudSyncAdapter {
  upsertTrip: (
    trip: Trip,
    expectedRemoteUpdatedAt: number | null
  ) => Promise<
    | { ok: true; updatedAt: number }
    | { ok: false; conflict: SyncConflictRecord }
    | { ok: false; error: string; retryable: boolean }
  >;
  deleteTrip?: (tripId: string) => Promise<{ ok: true } | { ok: false; error: string; retryable: boolean }>;
  upsertWorkspace?: (payload: Record<string, unknown>) => Promise<{ ok: true } | { ok: false; error: string; retryable: boolean }>;
}

/**
 * Computes a stable content fingerprint for a trip excluding transient sync timestamps
 * so identical local/remote copies are not falsely flagged as conflicts.
 */
export function canonicalTripFingerprint(trip: Trip): string {
  const { updatedAt: _u, createdAt: _c, ownerId: _o, ...rest } = trip as Trip & { ownerId?: string };
  return JSON.stringify(rest);
}

/**
 * Evaluates optimistic concurrency precondition between local and remote trip versions.
 * Preserves BOTH versions inside SyncConflictRecord whenever silent overwrite would be unsafe.
 */
export function evaluateTripSyncPrecondition(
  localTrip: Trip,
  remoteTrip: Trip | null,
  expectedRemoteUpdatedAt: number | null | undefined,
  nowTs: number = Date.now()
): { ok: true; noOp?: boolean } | { ok: false; conflict: SyncConflictRecord } {
  const localUpdatedAt = Number(localTrip.updatedAt) || nowTs;
  const remoteUpdatedAt = remoteTrip ? Number(remoteTrip.updatedAt) || null : null;

  if (remoteTrip) {
    // Identical content is safe (idempotent retry / duplicate submission)
    if (canonicalTripFingerprint(localTrip) === canonicalTripFingerprint(remoteTrip)) {
      return { ok: true, noOp: true };
    }
    if (expectedRemoteUpdatedAt == null) {
      return {
        ok: false,
        conflict: {
          tripId: localTrip.id,
          tripName: localTrip.name || remoteTrip.name || 'Untitled Trip',
          reason: 'duplicate_id',
          detectedAt: nowTs,
          localTrip,
          remoteTrip,
          localUpdatedAt,
          remoteUpdatedAt,
          summary: `A different cloud copy of "${localTrip.name}" already exists (cloud updated ${remoteUpdatedAt ? new Date(remoteUpdatedAt).toLocaleString('en-GB') : 'earlier'}).`
        }
      };
    }
    if (remoteUpdatedAt !== expectedRemoteUpdatedAt) {
      return {
        ok: false,
        conflict: {
          tripId: localTrip.id,
          tripName: localTrip.name || remoteTrip.name || 'Untitled Trip',
          reason: 'remote_modified',
          detectedAt: nowTs,
          localTrip,
          remoteTrip,
          localUpdatedAt,
          remoteUpdatedAt,
          summary: `"${localTrip.name}" was modified elsewhere before your local edits could sync. Choose which copy to keep or preserve both.`
        }
      };
    }
    return { ok: true };
  }

  // Remote document does not exist
  if (expectedRemoteUpdatedAt != null) {
    return {
      ok: false,
      conflict: {
        tripId: localTrip.id,
        tripName: localTrip.name || 'Untitled Trip',
        reason: 'remote_deleted',
        detectedAt: nowTs,
        localTrip,
        remoteTrip: null,
        localUpdatedAt,
        remoteUpdatedAt: null,
        summary: `"${localTrip.name}" was removed from cloud storage on another device while you had local edits. Choose whether to re-upload your local copy or keep it local-only.`
      }
    };
  }

  return { ok: true };
}

/**
 * Enqueues a pending sync operation while deduplicating repeated edits to the same trip
 * and preserving the earliest expectedRemoteUpdatedAt so concurrent conflicts are never hidden.
 */
export function enqueuePendingOperation(
  queue: PendingSyncOperation[],
  op: Omit<PendingSyncOperation, 'id' | 'queuedAt' | 'retryCount'>
): PendingSyncOperation[] {
  const now = Date.now();
  if (op.kind === 'upsert_trip' && op.tripId) {
    const existingIdx = queue.findIndex(q => q.kind === 'upsert_trip' && q.tripId === op.tripId);
    if (existingIdx >= 0) {
      const existing = queue[existingIdx];
      const next = queue.slice();
      next[existingIdx] = {
        ...existing,
        trip: op.trip,
        // Preserve the baseline expectedRemoteUpdatedAt from the first unsynced edit
        expectedRemoteUpdatedAt:
          existing.expectedRemoteUpdatedAt !== undefined
            ? existing.expectedRemoteUpdatedAt
            : op.expectedRemoteUpdatedAt,
        queuedAt: now,
        lastError: op.lastError
      };
      return next;
    }
  }
  if (op.kind === 'upsert_workspace') {
    const filtered = queue.filter(q => q.kind !== 'upsert_workspace');
    return [
      ...filtered,
      {
        ...op,
        id: uid('syncop'),
        queuedAt: now,
        retryCount: 0
      }
    ];
  }
  return [
    ...queue,
    {
      ...op,
      id: uid('syncop'),
      queuedAt: now,
      retryCount: 0
    }
  ];
}

export function loadPendingSyncQueue(): PendingSyncOperation[] {
  try {
    const raw = localStorage.getItem(SYNC_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingSyncQueue(queue: PendingSyncOperation[]): void {
  try {
    if (queue.length === 0) {
      localStorage.removeItem(SYNC_QUEUE_STORAGE_KEY);
    } else {
      localStorage.setItem(SYNC_QUEUE_STORAGE_KEY, JSON.stringify(queue));
    }
  } catch {
    // Storage quota full — in-memory queue still tracks pending changes
  }
}

/**
 * Truthful sync status calculator: NEVER reports 'synced' when pending local changes,
 * unresolved conflicts, offline state, or sync errors exist.
 */
export function deriveTruthfulSyncStatus(params: {
  isSignedIn: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  conflictCount: number;
  hasError: boolean;
}): CloudSyncStatus {
  if (!params.isSignedIn) return 'local_only';
  if (params.conflictCount > 0) return 'conflict';
  if (params.isSyncing) return 'syncing';
  if (!params.isOnline) return 'offline';
  if (params.hasError) return 'error';
  if (params.pendingCount > 0) return 'pending';
  return 'synced';
}

/**
 * Resolves a SyncConflictRecord without losing either version unexpectedly.
 */
export function resolveSyncConflict(
  conflict: SyncConflictRecord,
  strategy: ConflictResolutionStrategy,
  existingTrips: Trip[],
  nowTs: number = Date.now()
): {
  nextTrips: Trip[];
  displacedTripForTrash: TrashTrip | null;
  tripToUpload: Trip | null;
  expectedRemoteUpdatedAt: number | null;
  actionNote: string;
} {
  if (strategy === 'keep_local') {
    const updatedLocal: Trip = {
      ...conflict.localTrip,
      updatedAt: Math.max(nowTs, (conflict.remoteUpdatedAt || 0) + 1)
    };
    const nextTrips = existingTrips.some(t => t.id === updatedLocal.id)
      ? existingTrips.map(t => (t.id === updatedLocal.id ? updatedLocal : t))
      : [...existingTrips, updatedLocal];
    return {
      nextTrips,
      displacedTripForTrash: null,
      tripToUpload: updatedLocal,
      expectedRemoteUpdatedAt: conflict.remoteUpdatedAt,
      actionNote: `Resolved conflict on "${conflict.tripName}" by keeping local version and syncing to cloud.`
    };
  }

  if (strategy === 'use_remote') {
    if (conflict.remoteTrip) {
      const nextTrips = existingTrips.some(t => t.id === conflict.tripId)
        ? existingTrips.map(t => (t.id === conflict.tripId ? conflict.remoteTrip! : t))
        : [...existingTrips, conflict.remoteTrip];
      return {
        nextTrips,
        displacedTripForTrash: { ...conflict.localTrip, deletedAt: nowTs },
        tripToUpload: null,
        expectedRemoteUpdatedAt: conflict.remoteUpdatedAt,
        actionNote: `Resolved conflict on "${conflict.tripName}" by adopting cloud version (previous local copy preserved in Trash).`
      };
    }
    // Remote was deleted; move local copy to Trash safely
    return {
      nextTrips: existingTrips.filter(t => t.id !== conflict.tripId),
      displacedTripForTrash: { ...conflict.localTrip, deletedAt: nowTs },
      tripToUpload: null,
      expectedRemoteUpdatedAt: null,
      actionNote: `Adopted cloud deletion of "${conflict.tripName}" (local copy preserved in Trash).`
    };
  }

  // keep_both_copy: adopt cloud copy under original ID and keep local edits as a fresh copy
  const localCopy: Trip = {
    ...JSON.parse(JSON.stringify(conflict.localTrip)),
    id: uid('trip'),
    name: `${conflict.localTrip.name} (Local Copy)`,
    createdAt: nowTs,
    updatedAt: nowTs
  };
  let nextTrips = existingTrips.slice();
  if (conflict.remoteTrip) {
    nextTrips = nextTrips.some(t => t.id === conflict.tripId)
      ? nextTrips.map(t => (t.id === conflict.tripId ? conflict.remoteTrip! : t))
      : [...nextTrips, conflict.remoteTrip];
  }
  nextTrips.push(localCopy);
  return {
    nextTrips,
    displacedTripForTrash: null,
    tripToUpload: localCopy,
    expectedRemoteUpdatedAt: null,
    actionNote: `Kept both versions of "${conflict.tripName}" — cloud copy retained and local edits saved as "${localCopy.name}".`
  };
}

/**
 * Replays pending sync queue sequentially through the given adapter.
 * Keeps retryable failures queued, extracts conflicts safely, and removes succeeded ops.
 */
export async function replayPendingSyncQueue(
  queue: PendingSyncOperation[],
  adapter: CloudSyncAdapter,
  workspacePayload?: Record<string, unknown>
): Promise<{
  remainingQueue: PendingSyncOperation[];
  conflicts: SyncConflictRecord[];
  syncedCount: number;
  failedErrors: string[];
}> {
  const remainingQueue: PendingSyncOperation[] = [];
  const conflicts: SyncConflictRecord[] = [];
  const failedErrors: string[] = [];
  let syncedCount = 0;

  for (const op of queue) {
    if (op.kind === 'upsert_trip' && op.trip) {
      const sizeCheck = validateFirestorePayloadSize(op.trip);
      if (!sizeCheck.ok) {
        failedErrors.push(sizeCheck.error || `Trip "${op.trip.name}" exceeds cloud size limit.`);
        remainingQueue.push({
          ...op,
          retryCount: op.retryCount + 1,
          lastError: sizeCheck.error
        });
        continue;
      }

      const res = await adapter.upsertTrip(op.trip, op.expectedRemoteUpdatedAt ?? null);
      if (res.ok) {
        syncedCount++;
      } else if ('conflict' in res) {
        conflicts.push(res.conflict);
      } else if ('error' in res) {
        failedErrors.push(res.error);
        if (res.retryable) {
          remainingQueue.push({
            ...op,
            retryCount: op.retryCount + 1,
            lastError: res.error
          });
        }
      }
    } else if (op.kind === 'delete_trip' && op.tripId && adapter.deleteTrip) {
      const res = await adapter.deleteTrip(op.tripId);
      if (res.ok) {
        syncedCount++;
      } else if ('error' in res) {
        failedErrors.push(res.error);
        if (res.retryable) {
          remainingQueue.push({
            ...op,
            retryCount: op.retryCount + 1,
            lastError: res.error
          });
        }
      }
    } else if (op.kind === 'upsert_workspace' && adapter.upsertWorkspace && workspacePayload) {
      const res = await adapter.upsertWorkspace(workspacePayload);
      if (res.ok) {
        syncedCount++;
      } else if ('error' in res) {
        failedErrors.push(res.error);
        if (res.retryable) {
          remainingQueue.push({
            ...op,
            retryCount: op.retryCount + 1,
            lastError: res.error
          });
        }
      }
    }
  }

  return { remainingQueue, conflicts, syncedCount, failedErrors };
}

/**
 * Builds a credential-safe cloud backup / workspace state envelope containing all Prompt 1-7 collections.
 */
export function buildSanitizedCloudStateEnvelope(state: AppState): Record<string, unknown> {
  return {
    categories: state.categories,
    sheets: state.sheets,
    trips: state.trips,
    trash: state.trash,
    activityLog: (state.activityLog || []).slice(0, 200),
    settings: sanitizeSettingsForExport(state.settings),
    reservations: state.reservations || [],
    travelInbox: state.travelInbox || [],
    flightSegments: state.flightSegments || [],
    transportSegments: state.transportSegments || [],
    travellers: state.travellers || [],
    walletDocuments: state.walletDocuments || [],
    travelRequirements: state.travelRequirements || [],
    loyaltyMemberships: state.loyaltyMemberships || [],
    travelTasks: state.travelTasks || [],
    packingTemplates: state.packingTemplates || [],
    dismissedReminderIds: state.dismissedReminderIds || [],
    destinations: state.destinations || [],
    journalEntries: state.journalEntries || [],
    mediaAssets: state.mediaAssets || [],
    researchCollections: state.researchCollections || [],
    researchItems: state.researchItems || [],
    savedResearchSearches: state.savedResearchSearches || [],
    dismissedInferredPreferenceIds: state.dismissedInferredPreferenceIds || [],
    dismissedRecommendationIds: state.dismissedRecommendationIds || [],
    assistantThreads: state.assistantThreads || []
  };
}
