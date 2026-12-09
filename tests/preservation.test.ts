import assert from 'node:assert/strict';
import test from 'node:test';
import type { AppState, Trip } from '../src/types.ts';
import {
  buildReplacementPreview,
  countLedgerRecords,
  replaceLedgerSnapshot
} from '../src/utils/preservation.ts';

function makeTrip(id: string, extras: Partial<Trip> = {}): Trip {
  return {
    id,
    name: `Synthetic ${id}`,
    year: 2030,
    status: 'upcoming',
    budget: 100,
    startDate: null,
    endDate: null,
    travelers: 1,
    notes: '',
    expenses: [],
    planItems: [],
    timelineMode: 'days',
    research: [],
    packingList: [],
    ...extras
  } as Trip;
}

function makeState(trips: Trip[], overrides: Partial<AppState> = {}): AppState {
  return {
    categories: [],
    sheets: [],
    trips,
    trash: { trips: [], expenses: [] },
    activityLog: [],
    settings: {} as AppState['settings'],
    ...overrides
  };
}

test('counts records and reports unresolved links without changing the snapshot', () => {
  const trip = makeTrip('local-1', {
    expenses: [{ id: 'expense-1' } as any],
    planItems: [
      { id: 'plan-1', linkedExpenseId: 'expense-1', actualExpenseId: 'missing-expense' } as any
    ],
    research: [{ id: 'research-1', linkedPlanItemId: 'missing-plan' } as any],
    packingList: [{ id: 'pack-1' } as any],
    documents: [{ id: 'doc-1' } as any]
  });
  const snapshot = {
    trips: [trip],
    trash: { trips: [makeTrip('trashed-1')], expenses: [{ id: 'trashed-expense' }] }
  };
  const before = JSON.stringify(snapshot);

  assert.deepEqual(countLedgerRecords(snapshot), {
    trips: 1,
    expenses: 1,
    planItems: 1,
    research: 1,
    packing: 1,
    documents: 1,
    trashedTrips: 1,
    trashedExpenses: 1,
    archivedTrips: 0,
    danglingPlanExpenseRefs: 1,
    danglingResearchPlanRefs: 1
  });
  assert.equal(JSON.stringify(snapshot), before);
});

test('preview reports record counts and collisions without exposing record contents', () => {
  const local = makeTrip('same-trip', {
    name: 'PRIVATE LOCAL LABEL',
    expenses: [{ id: 'same-expense' } as any]
  });
  const incoming = makeTrip('same-trip', {
    name: 'PRIVATE REMOTE LABEL',
    expenses: [{ id: 'same-expense' } as any, { id: 'new-expense' } as any]
  });
  const preview = buildReplacementPreview({ trips: [local] }, { trips: [incoming] }, 'Test backup');

  assert.match(preview, /no data has changed/i);
  assert.match(preview, /1 trip collision/);
  assert.match(preview, /1 nested record collision/);
  assert.doesNotMatch(preview, /PRIVATE LOCAL LABEL|PRIVATE REMOTE LABEL|same-trip|same-expense/);
});

test('replacement keeps displaced active trips and both Trash sets, while retaining local settings', () => {
  const oldTrip = makeTrip('same-trip');
  const incomingTrip = makeTrip('same-trip', { name: 'Incoming synthetic trip' });
  const localTrashTrip = makeTrip('local-trash') as Trip & { deletedAt: number };
  localTrashTrip.deletedAt = 10;
  const remoteTrashTrip = makeTrip('remote-trash') as Trip & { deletedAt: number };
  remoteTrashTrip.deletedAt = 20;
  const previous = makeState([oldTrip], {
    settings: { githubToken: 'local-only' } as AppState['settings'],
    trash: { trips: [localTrashTrip], expenses: [{ id: 'local-trash-expense' } as any] }
  });
  const incoming = {
    trips: [incomingTrip],
    trash: { trips: [remoteTrashTrip], expenses: [{ id: 'remote-trash-expense' } as any] }
  };

  const result = replaceLedgerSnapshot(previous, incoming, 99);

  assert.deepEqual(result.trips, [incomingTrip]);
  assert.deepEqual(result.trash.trips.map(trip => trip.id), ['local-trash', 'remote-trash', 'same-trip']);
  assert.equal(result.trash.trips[2].deletedAt, 99);
  assert.deepEqual(result.trash.expenses.map(expense => expense.id), ['local-trash-expense', 'remote-trash-expense']);
  assert.equal(result.settings.githubToken, 'local-only');
  assert.deepEqual(previous.trips, [oldTrip]);
});

test('preserves tripNotes pins and practical information without loss', () => {
  const tripWithNotes = makeTrip('notes-trip', {
    tripNotes: {
      pins: [{ id: 'pin-1', name: 'Grand Cafe', lat: 48.8, lng: 2.3 }],
      practical: { currency: 'EUR', safety: 'Exercise normal caution', emergency: '112', apps: ['Citymapper'] },
      transport: '',
      accommodation: '',
      food: '',
      culture: ''
    }
  });

  const snapshot = { trips: [tripWithNotes], trash: { trips: [], expenses: [] } };
  const counts = countLedgerRecords(snapshot);
  assert.equal(counts.trips, 1);
  assert.deepEqual(tripWithNotes.tripNotes?.pins, [{ id: 'pin-1', name: 'Grand Cafe', lat: 48.8, lng: 2.3 }]);
  assert.equal(tripWithNotes.tripNotes?.practical?.emergency, '112');
});


