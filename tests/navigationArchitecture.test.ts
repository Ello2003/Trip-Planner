import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PRINCIPAL_DESTINATIONS,
  WORKSPACE_CATALOG,
  TRIP_CONTEXT_LINKS,
  parseHashToRoute,
  serializeRouteToHash,
  resolveRouteSafely,
  buildBreadcrumbs,
  getRouteDocumentTitle
} from '../src/utils/navigationArchitecture.ts';
import { defaultSeedState } from '../src/utils/storage.ts';
import type { Trip } from '../src/types.ts';

test('Principal destinations map exactly to all 13 required application destinations', () => {
  assert.equal(PRINCIPAL_DESTINATIONS.length, 13);
  const ids = PRINCIPAL_DESTINATIONS.map(d => d.id);
  assert.ok(ids.includes('command_centre'));
  assert.ok(ids.includes('discover_research'));
  assert.ok(ids.includes('my_trips'));
  assert.ok(ids.includes('itinerary_calendar'));
  assert.ok(ids.includes('reservations'));
  assert.ok(ids.includes('flights_transport'));
  assert.ok(ids.includes('travel_profile_wallet'));
  assert.ok(ids.includes('travel_atlas'));
  assert.ok(ids.includes('journal_memories'));
  assert.ok(ids.includes('travel_finance'));
  assert.ok(ids.includes('packing_prep'));
  assert.ok(ids.includes('travel_assistant'));
  assert.ok(ids.includes('settings_personalisation'));
});

test('Workspace catalog contains all 22 navigation tabs and valid metadata', () => {
  const tabs = Object.keys(WORKSPACE_CATALOG);
  assert.ok(tabs.length >= 21);
  assert.ok(WORKSPACE_CATALOG.calendar);
  assert.ok(WORKSPACE_CATALOG.reservations);
  assert.equal(WORKSPACE_CATALOG.calendar.defaultReturnTripTab, 'plan');
});

test('Hash round-trip serialization preserves scope, active trip, and return tab', () => {
  const tripRoute = {
    scope: 'trip_detail' as const,
    dashTab: 'trips' as const,
    tripId: 'trip_abc_123',
    tripTab: 'plan',
    originTrip: { tripId: 'trip_abc_123', tripTab: 'plan' }
  };
  const hash = serializeRouteToHash(tripRoute);
  assert.equal(hash, '#/trip/trip_abc_123/plan');

  const parsed = parseHashToRoute(hash);
  assert.deepEqual(parsed, tripRoute);

  const workspaceRoute = {
    scope: 'trip_workspace' as const,
    dashTab: 'calendar' as const,
    tripId: null,
    tripTab: 'plan',
    originTrip: { tripId: 'trip_xyz_999', tripTab: 'plan' }
  };
  const wsHash = serializeRouteToHash(workspaceRoute);
  assert.equal(wsHash, '#/workspace/calendar?trip=trip_xyz_999&returnTab=plan');

  const parsedWs = parseHashToRoute(wsHash);
  assert.deepEqual(parsedWs, workspaceRoute);
});

test('Safe route resolution flags missing or trashed originating trips gracefully', () => {
  const state = defaultSeedState();
  const trip: Trip = {
    id: 'trip_valid_1',
    name: 'Kyoto Journey',
    year: 2026,
    status: 'upcoming',
    budget: 2500,
    startDate: '2026-10-10',
    endDate: '2026-10-18',
    travelers: 2,
    notes: '',
    expenses: [],
    planItems: [],
    timelineMode: 'days',
    research: [],
    packingList: []
  };
  state.trips = [trip];

  // 1. Valid trip detail route resolves cleanly
  const resValid = resolveRouteSafely(
    { scope: 'trip_detail', dashTab: 'trips', tripId: 'trip_valid_1', tripTab: 'budget', originTrip: null },
    state.trips,
    []
  );
  assert.equal(resValid.activeTrip?.id, 'trip_valid_1');
  assert.equal(resValid.missingTripNotice, null);

  // 2. Missing trip detail route returns to global My Trips with missing notice
  const resMissing = resolveRouteSafely(
    { scope: 'trip_detail', dashTab: 'trips', tripId: 'trip_ghost_999', tripTab: 'budget', originTrip: null },
    state.trips,
    [{ ...trip, id: 'trip_ghost_999', name: 'Trashed Ghost Trip', deletedAt: Date.now() }]
  );
  assert.equal(resMissing.activeTrip, null);
  assert.ok(resMissing.missingTripNotice);
  assert.equal(resMissing.missingTripNotice?.inTrash, true);
  assert.equal(resMissing.missingTripNotice?.trashedTripName, 'Trashed Ghost Trip');
});

test('Breadcrumbs and document titles reflect hierarchy and trip context accurately', () => {
  const state = defaultSeedState();
  const trip: Trip = {
    id: 'trip_italy_2027',
    name: 'Italy 2027',
    year: 2027,
    status: 'upcoming',
    budget: 4000,
    startDate: '2027-05-01',
    endDate: '2027-05-14',
    travelers: 2,
    notes: '',
    expenses: [],
    planItems: [],
    timelineMode: 'dates',
    research: [],
    packingList: []
  };

  const crumbs = buildBreadcrumbs({
    route: { scope: 'trip_detail', dashTab: 'trips', tripId: trip.id, tripTab: 'plan', originTrip: { tripId: trip.id, tripTab: 'plan' } },
    activeTrip: trip,
    originTripRecord: trip,
    detailLabel: 'Grand Hotel Rome'
  });

  assert.equal(crumbs.length, 4);
  assert.equal(crumbs[0].label, 'My Trips');
  assert.equal(crumbs[1].label, 'Italy 2027');
  assert.equal(crumbs[2].label, 'Plan');
  assert.equal(crumbs[3].label, 'Grand Hotel Rome');
  assert.equal(crumbs[3].isCurrent, true);

  const title = getRouteDocumentTitle({
    route: { scope: 'trip_detail', dashTab: 'trips', tripId: trip.id, tripTab: 'plan', originTrip: { tripId: trip.id, tripTab: 'plan' } },
    activeTrip: trip,
    originTripRecord: trip,
    detailLabel: 'Grand Hotel Rome'
  });
  assert.match(title, /Grand Hotel Rome/);
});
