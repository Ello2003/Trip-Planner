import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateTripReadiness, getOutstandingTasks } from '../src/utils/readiness.ts';
import { utf8ByteSize, validateFirestorePayloadSize, compareTripForConflict } from '../src/utils/firebaseSyncHelpers.ts';
import type { Trip } from '../src/types';

test('calculateTripReadiness evaluates criteria and excluded checks correctly', () => {
  const trip = {
    id: 't1',
    name: 'Test Trip',
    budget: 1000,
    startDate: '2030-06-01',
    endDate: '2030-06-10',
    planItems: [{ id: 'p1' } as any],
    packingList: [{ id: 'pk1' } as any],
    luggageBags: [{ id: 'bg1' } as any],
    outfits: [{ id: 'of1' } as any],
    country: 'Japan',
    notes: 'Some notes',
    readinessExcludedChecks: []
  } as Trip;

  const { score, factors } = calculateTripReadiness(trip);
  assert.equal(score, 100); // 5 active factors all ready
  const packingFactor = factors.find(f => f.id === 'packing');
  assert.equal(packingFactor?.ready, true);
});

test('getOutstandingTasks generates missing task prompts', () => {
  const trip = {
    id: 't2',
    name: 'Empty Trip',
    budget: 0,
    startDate: null,
    planItems: [],
    packingList: [],
    luggageBags: [],
    outfits: [],
    research: []
  } as Trip;

  const tasks = getOutstandingTasks(trip);
  assert.ok(tasks.length >= 5);
  assert.ok(tasks.some(t => t.includes('budget')));
});

test('validateFirestorePayloadSize enforces 950KB safety limit', () => {
  const smallObj = { name: 'small' };
  assert.equal(validateFirestorePayloadSize(smallObj).ok, true);

  const hugeString = 'a'.repeat(960_000);
  const hugeObj = { data: hugeString };
  const res = validateFirestorePayloadSize(hugeObj);
  assert.equal(res.ok, false);
  assert.ok(res.error?.includes('exceeds Firestore'));
});

test('compareTripForConflict detects update discrepancies', () => {
  const local = { id: 't1', name: 'Trip', updatedAt: 1000, expenses: [{ id: 'e1' }] } as Trip;
  const remote = { id: 't1', name: 'Trip', updatedAt: 1200, expenses: [{ id: 'e1' }, { id: 'e2' }] } as Trip;

  const diff = compareTripForConflict(local, remote);
  assert.equal(diff.isConflict, true);
});
