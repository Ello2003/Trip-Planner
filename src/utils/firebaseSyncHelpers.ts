import type { Trip } from '../types.ts';

export const FIRESTORE_SAFE_BYTES = 950_000; // 950 KB safety margin under 1 MiB limit

export function utf8ByteSize(obj: unknown): number {
  const jsonStr = JSON.stringify(obj);
  return new TextEncoder().encode(jsonStr).byteLength;
}

export function validateFirestorePayloadSize(obj: unknown): { ok: boolean; byteSize: number; error?: string } {
  const byteSize = utf8ByteSize(obj);
  if (byteSize > FIRESTORE_SAFE_BYTES) {
    return {
      ok: false,
      byteSize,
      error: `Payload size (${Math.round(byteSize / 1024)} KB) exceeds Firestore document safety limit (~950 KB). Consider removing large inline attachments.`
    };
  }
  return { ok: true, byteSize };
}

export interface TripDiffSummary {
  tripId: string;
  name: string;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
  localExpenseCount: number;
  remoteExpenseCount: number;
  localPlanCount: number;
  remotePlanCount: number;
  isConflict: boolean;
}

export function compareTripForConflict(local: Trip, remote: Trip): TripDiffSummary {
  const localUpdatedAt = Number(local.updatedAt) || 0;
  const remoteUpdatedAt = Number(remote.updatedAt) || 0;

  const contentDiffers =
    JSON.stringify(local.expenses || []) !== JSON.stringify(remote.expenses || []) ||
    JSON.stringify(local.planItems || []) !== JSON.stringify(remote.planItems || []) ||
    JSON.stringify(local.research || []) !== JSON.stringify(remote.research || []) ||
    JSON.stringify(local.packingList || []) !== JSON.stringify(remote.packingList || []) ||
    local.name !== remote.name ||
    local.status !== remote.status ||
    local.budget !== remote.budget;

  // Conflict if both modified within 5 minutes of each other and data differs
  const timeDiff = Math.abs(localUpdatedAt - remoteUpdatedAt);
  const isConflict = timeDiff < 300_000 && contentDiffers;

  return {
    tripId: local.id,
    name: local.name,
    localUpdatedAt,
    remoteUpdatedAt,
    localExpenseCount: local.expenses?.length || 0,
    remoteExpenseCount: remote.expenses?.length || 0,
    localPlanCount: local.planItems?.length || 0,
    remotePlanCount: remote.planItems?.length || 0,
    isConflict
  };
}
