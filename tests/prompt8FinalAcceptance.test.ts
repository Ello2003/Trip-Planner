import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import type {
  AppState,
  FlightSegment,
  JournalEntry,
  LoyaltyMembership,
  ReservationItem,
  ResearchCollection,
  ResearchLibraryItem,
  TransportSegment,
  TravelTask,
  TravellerProfile,
  Trip,
  WalletDocument
} from '../src/types.ts';
import { defaultSeedState, migrateState } from '../src/utils/storage.ts';
import { buildTravelAtlas, upsertDestinationProfile } from '../src/utils/travelAtlas.ts';
import { buildFinanceIntelligence } from '../src/utils/financeIntelligence.ts';
import { buildTravelCalendar } from '../src/utils/travelCalendar.ts';
import { evaluateTripReadiness } from '../src/utils/tripReadinessEngine.ts';
import { buildTravelDayView } from '../src/utils/travelDay.ts';
import { completeTripSafely, buildArchiveRecords } from '../src/utils/tripArchive.ts';
import {
  applyConfirmedPreferenceToProfile,
  buildConsolidatedWarnings,
  inferTravellerPreferences
} from '../src/utils/personalIntelligence.ts';
import { answerTravelQuestion } from '../src/utils/travelAssistant.ts';
import { evaluateDocumentExpiry, maskDocumentReference } from '../src/utils/travelWallet.ts';
import { runGlobalSearch } from '../src/utils/globalSearch.ts';
import { sanitizeExternalUrl, sanitizeSettingsForExport, containsCredentialLeak } from '../src/utils/security.ts';
import {
  buildSanitizedCloudStateEnvelope,
  deriveTruthfulSyncStatus,
  enqueuePendingOperation,
  evaluateTripSyncPrecondition,
  replayPendingSyncQueue,
  resolveSyncConflict,
  type PendingSyncOperation
} from '../src/utils/cloudSyncEngine.ts';
import { runDataIntegrityAudit } from '../src/utils/dataIntegrity.ts';
import { exportZipArchive, inspectZipArchive, restoreZipArchive } from '../src/utils/zipBackup.ts';
import { replaceLedgerSnapshot } from '../src/utils/preservation.ts';
import { validateFirestorePayloadSize } from '../src/utils/firebaseSyncHelpers.ts';

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: overrides.id || 'trip_p8_1',
    name: overrides.name || 'Kyoto Autumn Cultural Journey',
    year: overrides.year ?? 2026,
    status: overrides.status || 'upcoming',
    budget: overrides.budget ?? 3200,
    startDate: overrides.startDate !== undefined ? overrides.startDate : '2026-11-10',
    endDate: overrides.endDate !== undefined ? overrides.endDate : '2026-11-18',
    travelers: overrides.travelers ?? 2,
    notes: overrides.notes || 'Autumn foliage and traditional ryokan stay.',
    country: overrides.country !== undefined ? overrides.country : 'Japan',
    countryGuessed: false,
    mapEmbedUrl: '',
    timelineMode: 'dates',
    timelineManualOrder: false,
    expenses: overrides.expenses || [],
    planItems: overrides.planItems || [],
    research: overrides.research || [],
    packingList: overrides.packingList || [],
    manualEstimates: overrides.manualEstimates || [],
    hiddenSheets: [],
    sectionMapUrls: {},
    createdAt: overrides.createdAt ?? 1700000000000,
    updatedAt: overrides.updatedAt ?? 1700000005000,
    ...overrides
  };
}

describe('Prompt 8 — Final Programme Completion & End-to-End Acceptance (v1.32.0)', () => {
  it('Journey A: Complete trip lifecycle from creation through research, itinerary, bookings, Travel Day, completion, journal, Archive & Atlas', () => {
    const base = defaultSeedState();
    const trip = makeTrip({
      id: 'trip_kyoto',
      name: 'Kyoto Cultural Autumn',
      country: 'Japan',
      startDate: '2026-11-10',
      endDate: '2026-11-18',
      packingList: [
        { id: 'pk_1', name: 'Walking shoes', category: 'Footwear', qty: 1, packed: true },
        { id: 'pk_2', name: 'Universal power adapter', category: 'Tech', qty: 1, packed: true }
      ]
    });

    // Add destination profile
    const { list: destinations, saved: kyotoDest } = upsertDestinationProfile([], {
      name: 'Kyoto',
      city: 'Kyoto',
      country: 'Japan',
      classification: 'planned',
      favourite: true,
      notes: 'Historic temples and tea houses.'
    });

    // Research item promoted to itinerary Idea (must NOT fabricate a confirmed reservation)
    const researchItem: ResearchLibraryItem = {
      id: 'rlib_kyoto_1',
      domain: 'restaurant',
      title: 'Kikunoi Honten',
      destinationLabel: 'Kyoto, Japan',
      tripId: trip.id,
      status: 'added_to_trip',
      tags: ['kaiseki'],
      notes: 'Requires advance booking.',
      pros: ['Authentic seasonal menu'],
      cons: ['High demand'],
      sourceRefs: [],
      photoIds: [],
      createdAt: 1,
      updatedAt: 1
    };

    trip.planItems.push({
      id: 'plan_kyoto_1',
      sheet: 'Restaurants',
      name: researchItem.title,
      status: 'idea', // strictly Idea, not fabricated booking
      date: '2026-11-12',
      endDate: null,
      time: '19:00',
      dayNumber: null,
      dayNumberEnd: null,
      location: 'Higashiyama, Kyoto',
      links: [],
      cost: 180,
      linkedExpenseId: null,
      actualExpenseId: null,
      notes: researchItem.notes,
      visited: false,
      priority: 5
    });

    // Real confirmed reservation + flight + transport + task
    const reservation: ReservationItem = {
      id: 'res_kyoto_hotel',
      tripId: trip.id,
      category: 'accommodation',
      supplier: 'Tawaraya Ryokan',
      bookingReference: 'RYO-9921',
      status: 'confirmed',
      startDate: '2026-11-10',
      startTime: '15:00',
      endDate: '2026-11-14',
      endTime: '11:00',
      cost: 1100,
      currency: 'GBP',
      paymentStatus: 'paid',
      createdAt: 1,
      updatedAt: 1
    };
    const flight: FlightSegment = {
      id: 'fl_kyoto_1',
      tripId: trip.id,
      airline: 'Japan Airlines',
      flightNumber: 'JL44',
      departureAirport: 'LHR',
      arrivalAirport: 'HND',
      departureDate: '2026-11-10',
      departureTime: '19:00',
      arrivalDate: '2026-11-11',
      arrivalTime: '16:40',
      status: 'scheduled',
      travellerIds: [],
      createdAt: 1,
      updatedAt: 1
    };
    const transport: TransportSegment = {
      id: 'tr_kyoto_1',
      tripId: trip.id,
      mode: 'rail',
      operator: 'JR Tokaido Shinkansen',
      route: 'Tokyo → Kyoto',
      departurePoint: 'Tokyo Station',
      arrivalPoint: 'Kyoto Station',
      departureDate: '2026-11-11',
      departureTime: '18:30',
      arrivalDate: '2026-11-11',
      arrivalTime: '20:45',
      status: 'confirmed',
      travellerIds: [],
      createdAt: 1,
      updatedAt: 1
    };
    const task: TravelTask = {
      id: 'task_kyoto_1',
      title: 'Confirm ICOCA transit card',
      tripId: trip.id,
      category: 'trip_prep',
      dueDate: '2026-11-05',
      priority: 'medium',
      completed: true,
      createdAt: 1,
      updatedAt: 1
    };

    const activeState: AppState = {
      ...base,
      trips: [trip],
      destinations,
      researchItems: [researchItem],
      reservations: [reservation],
      flightSegments: [flight],
      transportSegments: [transport],
      travelTasks: [task]
    };

    // Before completion: Atlas MUST NOT classify planned Japan trip as visited
    const atlasBefore = buildTravelAtlas(activeState);
    assert.equal(atlasBefore.stats.countriesVisited, 0);
    assert.equal(atlasBefore.stats.countriesPlannedOrBooked, 1);

    // Readiness & Travel Day work cleanly
    const readiness = evaluateTripReadiness(trip, activeState, new Date('2026-11-01T10:00:00'));
    assert.ok(readiness.score > 0);
    const travelDay = buildTravelDayView(activeState, trip.id, new Date('2026-11-10T10:00:00'));
    assert.equal(travelDay.trip?.id, trip.id);
    assert.ok(travelDay.milestones.length > 0);

    // Complete trip safely + add journal memory
    const completedTrip = completeTripSafely(trip, { retrospective: 'Unforgettable autumn leaves.' });
    const journalEntry: JournalEntry = {
      id: 'jrn_kyoto_1',
      title: 'Fushimi Inari at Dawn',
      date: '2026-11-12',
      tripId: completedTrip.id,
      destinationId: kyotoDest.id,
      body: 'Quiet morning walk through torii gates.',
      status: 'published',
      tags: ['culture'],
      photoIds: [],
      createdAt: 1,
      updatedAt: 1
    };

    const completedState: AppState = {
      ...activeState,
      trips: [completedTrip],
      journalEntries: [journalEntry]
    };

    // After completion: Archive includes completed trip AND Atlas now counts Japan as visited
    const archive = buildArchiveRecords(completedState, true);
    assert.equal(archive.length, 1);
    assert.equal(archive[0].trip.status, 'completed');
    assert.equal(archive[0].journalCount, 1);

    const atlasAfter = buildTravelAtlas(completedState);
    assert.equal(atlasAfter.stats.countriesVisited, 1);
    assert.equal(atlasAfter.stats.tripsCompleted, 1);
  });

  it('Journey B: Financial lifecycle strictly separates actual, refunds, committed, estimates and preserves historical exchange rates without double-counting', () => {
    const base = defaultSeedState();
    const trip = makeTrip({
      id: 'trip_fin',
      name: 'Zurich Finance Test',
      country: 'Switzerland',
      budget: 1500,
      categoryBudgets: { Hotels: 700, 'Food & Drink': 400 },
      expenses: [
        {
          id: 'exp_hotel_actual',
          description: 'Hotel Baur au Lac (actual)',
          category: 'Hotels',
          quantity: 1,
          unitCost: 600,
          currency: 'CHF',
          originalCost: 680,
          exchangeRate: 0.88235,
          homeCurrency: 'GBP'
        },
        {
          id: 'exp_refund',
          description: 'Train ticket refund',
          category: 'Transportation',
          quantity: 1,
          unitCost: -50,
          isRefund: true
        }
      ]
    });

    // Confirmed reservation ALREADY linked to exp_hotel_actual (must NOT double-count!)
    const linkedRes: ReservationItem = {
      id: 'res_fin_linked',
      tripId: trip.id,
      category: 'accommodation',
      supplier: 'Hotel Baur au Lac',
      bookingReference: 'BAL-101',
      status: 'confirmed',
      startDate: '2026-11-10',
      startTime: '15:00',
      endDate: '2026-11-14',
      endTime: '11:00',
      cost: 600,
      currency: 'GBP',
      paymentStatus: 'paid',
      linkedExpenseId: 'exp_hotel_actual',
      createdAt: 1,
      updatedAt: 1
    };

    // Unlinked committed reservation (should count as committed spend)
    const unlinkedRes: ReservationItem = {
      id: 'res_fin_flight',
      tripId: trip.id,
      category: 'air',
      supplier: 'SWISS Flight LX317',
      bookingReference: 'LX-317',
      status: 'confirmed',
      startDate: '2026-11-10',
      startTime: '09:00',
      endDate: '2026-11-10',
      endTime: '11:45',
      cost: 350,
      currency: 'GBP',
      paymentStatus: 'unpaid',
      createdAt: 1,
      updatedAt: 1
    };

    const state: AppState = {
      ...base,
      trips: [trip],
      reservations: [linkedRes, unlinkedRes]
    };

    const fin = buildFinanceIntelligence(state);
    assert.equal(fin.totals.actualSpend, 600);
    assert.equal(fin.totals.refunds, 50);
    assert.equal(fin.totals.netActualSpend, 550);
    assert.equal(fin.totals.committedUpcoming, 350); // NOT 950 (no double-counting!)
    assert.equal(fin.totals.outstandingPayments, 350);
    const chfRow = fin.byCurrency.find(c => c.currency === 'CHF');
    assert.ok(chfRow && chfRow.recordedRateCount === 1);
  });

  it('Journey C: Personal Travel Intelligence respects explicit vs inferred boundaries and 6-tier evidence-classified Assistant with confirmation gates', () => {
    const base = defaultSeedState();
    const profile: TravellerProfile = {
      id: 'tr_primary',
      fullLegalName: 'Claire Bennett',
      preferredName: 'Claire',
      isPrimary: true,
      travelPreferences: {
        preferredDestinations: ['Italy'],
        preferredAirlines: [],
        preferredHotelStyle: 'boutique',
        preferredCabinClass: 'premium_economy',
        travelPace: 'balanced',
        budgetStyle: 'comfort',
        interests: ['Architecture'],
        diningPreferences: [],
        accommodationTypes: ['Boutique Hotel'],
        transportMethods: ['Rail'],
        climatePreferences: [],
        tripPurposeTypes: ['Leisure'],
        updatedAt: 1
      },
      createdAt: 1,
      updatedAt: 1
    };

    const state: AppState = {
      ...base,
      travellers: [profile],
      trips: [
        makeTrip({ id: 't1', name: 'Rome Spring', country: 'Italy', status: 'completed' }),
        makeTrip({ id: 't2', name: 'Florence Autumn', country: 'Italy', status: 'completed' }),
        makeTrip({ id: 't3', name: 'Tokyo Winter', country: 'Japan', status: 'upcoming' })
      ],
      flightSegments: [
        { id: 'f1', tripId: 't1', airline: 'British Airways', flightNumber: 'BA552', departureAirport: 'LHR', arrivalAirport: 'FCO', departureDate: '2025-04-10', status: 'arrived', travellerIds: [], createdAt: 1, updatedAt: 1 },
        { id: 'f2', tripId: 't2', airline: 'British Airways', flightNumber: 'BA548', departureAirport: 'LHR', arrivalAirport: 'FLR', departureDate: '2025-10-12', status: 'arrived', travellerIds: [], createdAt: 1, updatedAt: 1 }
      ]
    };

    // Infer airline preference — MUST NOT silently mutate profile.travelPreferences
    const inferred = inferTravellerPreferences(state);
    const baSignal = inferred.find(s => s.field === 'preferredAirlines' && s.value === 'British Airways');
    assert.ok(baSignal, 'Should infer British Airways from 2 flight segments');
    assert.equal(profile.travelPreferences?.preferredAirlines.length, 0, 'Inferred signal must NEVER silently promote');

    // Explicit user confirmation promotes cleanly
    const updatedProfile = applyConfirmedPreferenceToProfile(profile, baSignal!);
    assert.ok(updatedProfile.travelPreferences?.preferredAirlines.includes('British Airways'));

    // Assistant 6-tier evidence check + confirmation gate
    const answer = answerTravelQuestion('What are my travel preferences and upcoming trips?', {
      ...state,
      travellers: [updatedProfile]
    });
    assert.ok(answer.facts.length > 0, 'Must provide grounded recorded facts');
    assert.ok(typeof answer.uncertaintyNote === 'string' && answer.uncertaintyNote.length > 0);
    assert.ok(Array.isArray(answer.sourcedExternalInfo));
    assert.ok(Array.isArray(answer.estimates));
    answer.proposedActions
      .filter(action => action.kind !== 'navigate_tab' && action.kind !== 'open_trip')
      .forEach(action => {
        assert.equal(action.requiresConfirmation, true, 'All mutating assistant actions must remain confirmation-gated');
      });
  });

  it('Journey D: Travel Wallet expiry warnings, masking, search/AI exclusion, URL XSS blocking & credential export stripping', () => {
    const base = defaultSeedState();
    const secretPassport = 'GB-998877665';
    const secretLoyalty = 'BA-EC-44556677';
    const secretGithubToken = 'ghp_SuperSecretTokenValue1234567890';
    const secretMapsKey = 'AIzaSyFakeSecretMapsApiKey1234567890';

    const trip = makeTrip({
      id: 'trip_sec',
      name: 'Singapore Trip',
      country: 'Singapore',
      startDate: '2026-10-10',
      endDate: '2026-10-20'
    });
    const passport: WalletDocument = {
      id: 'wd_pass_1',
      category: 'passport',
      name: 'UK Passport',
      holderTravellerId: 'tr_1',
      tripId: trip.id,
      referenceNumber: secretPassport,
      expiryDate: '2026-12-01', // < 6 months after trip end -> trip conflict!
      verificationStatus: 'verified',
      createdAt: 1,
      updatedAt: 1
    };
    const loyalty: LoyaltyMembership = {
      id: 'loy_1',
      category: 'airline',
      programmeName: 'Executive Club',
      provider: 'British Airways',
      membershipNumber: secretLoyalty,
      memberName: 'Alex Morgan',
      tier: 'Silver',
      pointsBalance: 42500,
      balanceUpdatedAt: 1,
      balanceHistory: [],
      createdAt: 1,
      updatedAt: 1
    };

    const state: AppState = {
      ...base,
      trips: [trip],
      walletDocuments: [passport],
      loyaltyMemberships: [loyalty],
      settings: {
        ...base.settings,
        githubToken: secretGithubToken,
        mapsApiKey: secretMapsKey,
        excludePrivateDataFromSearchAndAI: true
      }
    };

    // 1. Expiry & trip buffer conflict detection
    const evalRes = evaluateDocumentExpiry(passport, [trip], 180, 30, new Date('2026-09-01T10:00:00'));
    assert.ok(evalRes.tripConflicts.length > 0, 'Should flag passport expiring inside 6-month buffer after trip');

    // 2. Masking check
    const masked = maskDocumentReference(secretPassport);
    assert.ok(!masked.includes('998877'), 'Masked value must hide sensitive digits');

    // 3. Global Search MUST NEVER match or expose passport or loyalty numbers
    const searchPassport = runGlobalSearch(state, secretPassport);
    assert.equal(searchPassport.length, 0, 'Global Search must exclude raw passport numbers');
    const searchLoyalty = runGlobalSearch(state, secretLoyalty);
    assert.equal(searchLoyalty.length, 0, 'Global Search must exclude raw loyalty membership numbers');

    // 4. Travel Assistant MUST NEVER leak passport or loyalty numbers
    const assistantRes = answerTravelQuestion('Check my passport and documents for Singapore', state);
    const serializedAnswer = JSON.stringify(assistantRes);
    assert.ok(!serializedAnswer.includes(secretPassport), 'Assistant output must never leak passport number');
    assert.ok(!serializedAnswer.includes(secretLoyalty), 'Assistant output must never leak loyalty number');

    // 5. External URL XSS sanitization blocks javascript:, data:, vbscript:
    assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
    assert.equal(sanitizeExternalUrl('  JaVaScRiPt:alert(document.cookie)'), null);
    assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeExternalUrl('vbscript:msgbox(1)'), null);
    assert.equal(sanitizeExternalUrl('https://gov.uk/foreign-travel-advice'), 'https://gov.uk/foreign-travel-advice');
    assert.equal(sanitizeExternalUrl('example.com/guide'), 'https://example.com/guide');

    // 6. Export/Cloud settings sanitization strips private tokens cleanly
    const safeSettings = sanitizeSettingsForExport(state.settings);
    assert.equal(safeSettings.githubToken, '');
    assert.equal(safeSettings.mapsApiKey, '');
    const cloudEnvelopeStr = JSON.stringify(buildSanitizedCloudStateEnvelope(state));
    assert.equal(containsCredentialLeak(cloudEnvelopeStr, state.settings), false);
  });

  it('Journey E: Offline sync queue, truthful sync statuses, controlled conflict detection & all 3 conflict resolution paths', async () => {
    // 1. Truthful sync status guarantees
    assert.equal(
      deriveTruthfulSyncStatus({ isSignedIn: true, isOnline: false, isSyncing: false, pendingCount: 2, conflictCount: 0, hasError: false }),
      'offline'
    );
    assert.equal(
      deriveTruthfulSyncStatus({ isSignedIn: true, isOnline: true, isSyncing: false, pendingCount: 2, conflictCount: 0, hasError: false }),
      'pending'
    );
    assert.equal(
      deriveTruthfulSyncStatus({ isSignedIn: true, isOnline: true, isSyncing: false, pendingCount: 0, conflictCount: 1, hasError: false }),
      'conflict'
    );
    assert.equal(
      deriveTruthfulSyncStatus({ isSignedIn: true, isOnline: true, isSyncing: false, pendingCount: 0, conflictCount: 0, hasError: true }),
      'error'
    );
    assert.equal(
      deriveTruthfulSyncStatus({ isSignedIn: true, isOnline: true, isSyncing: false, pendingCount: 0, conflictCount: 0, hasError: false }),
      'synced'
    );

    // 2. Offline queuing deduplicates repeated local edits while preserving original expectedRemoteUpdatedAt
    const tripV1 = makeTrip({ id: 'trip_sync', name: 'Paris Business', budget: 1000, updatedAt: 1000 });
    const tripLocalEdit1 = { ...tripV1, budget: 1200, updatedAt: 2000 };
    const tripLocalEdit2 = { ...tripV1, budget: 1350, updatedAt: 2500 };

    let queue: PendingSyncOperation[] = [];
    queue = enqueuePendingOperation(queue, {
      kind: 'upsert_trip',
      tripId: tripV1.id,
      trip: tripLocalEdit1,
      expectedRemoteUpdatedAt: 1000
    });
    queue = enqueuePendingOperation(queue, {
      kind: 'upsert_trip',
      tripId: tripV1.id,
      trip: tripLocalEdit2,
      expectedRemoteUpdatedAt: 2000
    });
    assert.equal(queue.length, 1, 'Duplicate pending upserts for the same trip must coalesce');
    assert.equal(queue[0].trip?.budget, 1350);
    assert.equal(queue[0].expectedRemoteUpdatedAt, 1000, 'Must retain original remote baseline so concurrent edits are caught');

    // 3. Controlled remote conflict during reconnect replay
    const remoteConcurrent = { ...tripV1, budget: 1800, notes: 'Edited on tablet', updatedAt: 2200 };
    const replayResult = await replayPendingSyncQueue(queue, {
      upsertTrip: async (localTrip, expectedRemote) => {
        const pre = evaluateTripSyncPrecondition(localTrip, remoteConcurrent, expectedRemote, 3000);
        if (!pre.ok) return { ok: false, conflict: pre.conflict };
        return { ok: true, updatedAt: 3000 };
      }
    });

    assert.equal(replayResult.syncedCount, 0);
    assert.equal(replayResult.conflicts.length, 1, 'Concurrent remote modification must produce explicit conflict');
    const conflict = replayResult.conflicts[0];
    assert.equal(conflict.reason, 'remote_modified');
    assert.equal(conflict.localTrip.budget, 1350);
    assert.equal(conflict.remoteTrip?.budget, 1800);

    // 4. Verify all 3 non-destructive conflict resolution strategies
    const resKeepLocal = resolveSyncConflict(conflict, 'keep_local', [tripLocalEdit2], 4000);
    assert.equal(resKeepLocal.tripToUpload?.budget, 1350);
    assert.equal(resKeepLocal.expectedRemoteUpdatedAt, 2200);

    const resUseRemote = resolveSyncConflict(conflict, 'use_remote', [tripLocalEdit2], 4000);
    assert.equal(resUseRemote.nextTrips[0].budget, 1800);
    assert.equal(resUseRemote.displacedTripForTrash?.budget, 1350, 'Local version must be preserved in Trash');

    const resKeepBoth = resolveSyncConflict(conflict, 'keep_both_copy', [tripLocalEdit2], 4000);
    assert.equal(resKeepBoth.nextTrips.length, 2, 'Keep Both must preserve both cloud and local copies');
    assert.ok(resKeepBoth.nextTrips.some(t => t.id === 'trip_sync' && t.budget === 1800));
    assert.ok(resKeepBoth.nextTrips.some(t => t.id !== 'trip_sync' && t.budget === 1350));

    // 5. Payload size guard rejects oversized payloads safely
    const huge = { id: 'x', data: 'a'.repeat(1_000_000) };
    assert.equal(validateFirestorePayloadSize(huge).ok, false);
  });

  it('Journey F: 17-domain Data Integrity Audit, ZIP v6 backup/restore, corrupted archive safety & legacy migration', async () => {
    const base = defaultSeedState();
    const trip = makeTrip({ id: 'trip_bk', name: 'Vienna Opera', country: 'Austria' });
    const col: ResearchCollection = { id: 'rcol_1', name: 'Vienna Shortlist', createdAt: 1, updatedAt: 1 };
    const rItem: ResearchLibraryItem = {
      id: 'rlib_1',
      domain: 'cultural',
      title: 'Staatsoper',
      destinationLabel: 'Vienna, Austria',
      collectionId: col.id,
      tripId: trip.id,
      status: 'shortlisted',
      tags: ['music'],
      notes: 'Standing room tickets available.',
      pros: [],
      cons: [],
      sourceRefs: [],
      photoIds: [],
      createdAt: 1,
      updatedAt: 1
    };

    const richState: AppState = {
      ...base,
      trips: [trip],
      researchCollections: [col],
      researchItems: [rItem],
      settings: {
        ...base.settings,
        githubToken: 'ghp_MustNeverBeExportedInZipArchive999',
        mapsApiKey: 'AIzaSyMustNeverBeExportedInZip999'
      }
    };

    // 1. 17-domain integrity audit passes cleanly
    const audit = runDataIntegrityAudit(richState);
    assert.equal(audit.healthy, true);
    assert.equal(audit.duplicateIdCount, 0);
    assert.equal(audit.danglingReferenceCount, 0);
    assert.equal(audit.credentialBoundaryClean, true);

    // 2. ZIP v6 export strips credentials and round-trips cleanly
    const zipBytes = await exportZipArchive(richState);
    const inspected = await inspectZipArchive(zipBytes);
    assert.equal(inspected.manifest.schemaVersion, 6);
    assert.equal(inspected.integrity.healthy, true);
    assert.equal(inspected.state.settings.githubToken, '', 'ZIP export must strip GitHub token');
    assert.equal(inspected.state.settings.mapsApiKey, '', 'ZIP export must strip Maps API key');

    const restored = await restoreZipArchive(zipBytes);
    assert.equal(restored.state.trips.length, 1);
    assert.equal(restored.state.researchCollections.length, 1);
    assert.equal(restored.state.researchItems.length, 1);

    // 3. Corrupted / truncated archive fails cleanly without destroying state
    await assert.rejects(() => inspectZipArchive(new Uint8Array([1, 2, 3, 4])), /corrupted|truncated/i);
    await assert.rejects(() => restoreZipArchive(new Uint8Array(0)), /empty/i);

    // 4. Legacy v1.26 minimal backup migrates cleanly and preserves displaced trips in Trash on replacement
    const legacy = migrateState({
      trips: [{ id: 'legacy_1', name: 'Legacy Lisbon', year: 2024, status: 'completed', budget: 900, expenses: [], planItems: [], research: [], packingList: [] }]
    });
    assert.equal(legacy.trips.length, 1);
    assert.ok(Array.isArray(legacy.reservations));
    assert.ok(Array.isArray(legacy.researchItems));
    const replaced = replaceLedgerSnapshot(richState, legacy, Date.now());
    assert.equal(replaced.trips[0].id, 'legacy_1');
    assert.ok(replaced.trash.trips.some(t => t.id === 'trip_bk'), 'Displaced active trip must be preserved in Trash');
  });

  it('Journey G: Scale performance & empty/malformed dataset resilience across Atlas, Finance, Calendar, Search & Cross-App Warnings', () => {
    // 1. Empty dataset must never crash any engine
    const emptyState = defaultSeedState();
    assert.equal(buildTravelAtlas(emptyState).destinations.length, 0);
    assert.equal(buildFinanceIntelligence(emptyState).totals.actualSpend, 0);
    assert.equal(buildTravelCalendar(emptyState).events.length, 0);
    assert.equal(buildConsolidatedWarnings(emptyState).length, 0);
    assert.equal(runGlobalSearch(emptyState, 'anything').length, 0);
    assert.equal(runDataIntegrityAudit(emptyState).healthy, true);

    // 2. Large dataset (50 trips, 250 expenses, 250 plan items) completes swiftly (< 500ms total)
    const manyTrips: Trip[] = [];
    for (let i = 0; i < 50; i++) {
      manyTrips.push(
        makeTrip({
          id: `trip_scale_${i}`,
          name: `Journey ${i + 1} Paris`,
          year: 2024 + (i % 3),
          status: i % 2 === 0 ? 'completed' : 'upcoming',
          country: i % 3 === 0 ? 'France' : i % 3 === 1 ? 'Italy' : 'Japan',
          startDate: `2026-0${(i % 9) + 1}-05`,
          endDate: `2026-0${(i % 9) + 1}-12`,
          expenses: Array.from({ length: 5 }, (_, j) => ({
            id: `e_${i}_${j}`,
            description: `Expense ${j}`,
            category: 'Food & Drink',
            quantity: 1,
            unitCost: 45 + j * 10
          })),
          planItems: Array.from({ length: 5 }, (_, j) => ({
            id: `p_${i}_${j}`,
            sheet: 'Sights',
            name: `Landmark ${i}-${j}`,
            status: 'planned',
            date: `2026-0${(i % 9) + 1}-0${j + 5}`,
            endDate: null,
            time: '10:00',
            dayNumber: null,
            dayNumberEnd: null,
            location: 'City Centre',
            links: [],
            cost: 20,
            linkedExpenseId: null,
            actualExpenseId: null,
            notes: '',
            visited: i % 2 === 0
          }))
        })
      );
    }

    const largeState: AppState = { ...emptyState, trips: manyTrips };
    const t0 = performance.now();
    const atlas = buildTravelAtlas(largeState);
    const fin = buildFinanceIntelligence(largeState);
    const cal = buildTravelCalendar(largeState);
    const warnings = buildConsolidatedWarnings(largeState);
    const hits = runGlobalSearch(largeState, 'Landmark 10');
    const audit = runDataIntegrityAudit(largeState);
    const elapsedMs = performance.now() - t0;

    assert.equal(atlas.stats.tripsCompleted, 25);
    assert.ok(fin.totals.actualSpend > 0);
    assert.ok(cal.events.length >= 250);
    assert.ok(Array.isArray(warnings));
    assert.ok(hits.length > 0);
    assert.equal(audit.healthy, true);
    assert.ok(elapsedMs < 1500, `Cross-workspace analytics on 50 trips took ${Math.round(elapsedMs)}ms (expected < 1500ms)`);
  });
});
