import test from 'node:test';
import assert from 'node:assert';
import { evaluateTripSyncPrecondition, enqueuePendingOperation, type PendingSyncOperation } from '../src/utils/cloudSyncEngine.ts';
import { runDataIntegrityAudit } from '../src/utils/dataIntegrity.ts';
import type { Trip, AppState } from '../src/types.ts';

const makeTestTrip = (id: string, name: string, updatedAt: number): Trip => ({
  id,
  name,
  year: 2026,
  status: 'planning',
  startDate: '2026-06-01',
  endDate: '2026-06-10',
  budget: 2500,
  currency: 'USD',
  categories: [],
  sheets: [],
  documents: [],
  expenses: [],
  itinerary: [],
  packingItems: [],
  notes: '',
  updatedAt,
  createdAt: updatedAt - 10000
});

test('Data Resilience & Cloud Synchronisation Engine Tests', async (t) => {
  await t.test('1. evaluateTripSyncPrecondition detects identical idempotent content without conflict', () => {
    const tripA = makeTestTrip('t_1', 'Tokyo 2026', 100000);
    const tripB = makeTestTrip('t_1', 'Tokyo 2026', 105000); // newer timestamp but same content excluding updatedAt
    const res = evaluateTripSyncPrecondition(tripA, tripB, 90000, 110000);
    assert.strictEqual(res.ok, true);
    if (res.ok) {
      assert.strictEqual(res.noOp, true);
    }
  });

  await t.test('2. evaluateTripSyncPrecondition detects concurrent remote modification conflict', () => {
    const localTrip = makeTestTrip('t_1', 'Tokyo Local Edit', 105000);
    const remoteTrip = makeTestTrip('t_1', 'Tokyo Remote Edit', 102000); // different content & updatedAt
    const res = evaluateTripSyncPrecondition(localTrip, remoteTrip, 100000, 110000);
    assert.strictEqual(res.ok, false);
    if (!res.ok) {
      assert.strictEqual(res.conflict.reason, 'remote_modified');
      assert.strictEqual(res.conflict.tripId, 't_1');
    }
  });

  await t.test('3. evaluateTripSyncPrecondition detects remote deletion conflict', () => {
    const localTrip = makeTestTrip('t_2', 'Kyoto Trip', 105000);
    const res = evaluateTripSyncPrecondition(localTrip, null, 100000, 110000);
    assert.strictEqual(res.ok, false);
    if (!res.ok) {
      assert.strictEqual(res.conflict.reason, 'remote_deleted');
    }
  });

  await t.test('4. enqueuePendingOperation deduplicates upserts and preserves earliest expected timestamp', () => {
    const queue: PendingSyncOperation[] = [];
    const q1 = enqueuePendingOperation(queue, {
      kind: 'upsert_trip',
      tripId: 't_1',
      trip: makeTestTrip('t_1', 'Trip A', 100),
      expectedRemoteUpdatedAt: 50
    });
    const q2 = enqueuePendingOperation(q1, {
      kind: 'upsert_trip',
      tripId: 't_1',
      trip: makeTestTrip('t_1', 'Trip A Edited', 200),
      expectedRemoteUpdatedAt: 50 // preserves expected base
    });

    assert.strictEqual(q2.length, 1);
    assert.strictEqual(q2[0].tripId, 't_1');
    assert.strictEqual(q2[0].expectedRemoteUpdatedAt, 50);
  });

  await t.test('5. runDataIntegrityAudit checks records and relationships', () => {
    const state: Partial<AppState> = {
      trips: [makeTestTrip('t_1', 'Test Trip', Date.now())],
      archive: [],
      trash: [],
      categories: [],
      sheets: []
    };
    const report = runDataIntegrityAudit(state as AppState);
    assert.ok(report);
    assert.strictEqual(typeof report.counts.trips, 'number');
    assert.strictEqual(report.counts.trips, 1);
  });
});
