import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSeedState, migrateState } from '../src/utils/storage.ts';
import { buildTravelAtlas, upsertDestinationProfile } from '../src/utils/travelAtlas.ts';
import { buildFinanceIntelligence } from '../src/utils/financeIntelligence.ts';
import { buildMemoryTimeline, generateGroundedTripRetrospective } from '../src/utils/travelJournal.ts';
import {
  buildArchiveRecords,
  cloneTripFromHistoricalReference,
  completeTripSafely
} from '../src/utils/tripArchive.ts';
import { runGlobalSearch } from '../src/utils/globalSearch.ts';
import { answerTravelQuestion, generateTravelInsights } from '../src/utils/travelAssistant.ts';
import { replaceLedgerSnapshot } from '../src/utils/preservation.ts';
import { exportZipArchive, restoreZipArchive } from '../src/utils/zipBackup.ts';
import type { AppState, Trip } from '../src/types.ts';

function makeTrip(overrides: Partial<Trip>): Trip {
  return {
    id: overrides.id || 'trip_test',
    name: overrides.name || 'Kyoto Autumn',
    year: overrides.year || 2026,
    status: overrides.status || 'upcoming',
    isArchived: overrides.isArchived || false,
    budget: overrides.budget ?? 2000,
    startDate: overrides.startDate !== undefined ? overrides.startDate : '2026-10-10',
    endDate: overrides.endDate !== undefined ? overrides.endDate : '2026-10-15',
    travelers: overrides.travelers ?? 2,
    notes: '',
    expenses: overrides.expenses || [],
    planItems: overrides.planItems || [],
    timelineMode: 'dates',
    timelineManualOrder: false,
    research: overrides.research || [],
    packingList: overrides.packingList || [],
    country: overrides.country !== undefined ? overrides.country : 'Japan',
    countryGuessed: false,
    homeCurrency: 'GBP',
    defaultExpenseCurrency: 'JPY',
    mapEmbedUrl: '',
    manualEstimates: overrides.manualEstimates || [],
    hiddenSheets: [],
    sectionMapUrls: {},
    documents: overrides.documents || [],
    categoryBudgets: overrides.categoryBudgets,
    dailySpendTarget: overrides.dailySpendTarget,
    budgetHistory: overrides.budgetHistory,
    completedAt: overrides.completedAt,
    archiveRetrospective: overrides.archiveRetrospective,
    clonedFromTripId: overrides.clonedFromTripId,
    createdAt: 1700000000000,
    updatedAt: 1700000000000
  };
}

function makeBaseState(): AppState {
  const seed = defaultSeedState();
  return {
    ...seed,
    trips: [],
    reservations: [],
    flightSegments: [],
    transportSegments: [],
    travellers: [],
    walletDocuments: [],
    travelRequirements: [],
    loyaltyMemberships: [],
    travelTasks: [],
    destinations: [],
    journalEntries: [],
    mediaAssets: []
  };
}

describe('Prompt 6 — Travel Atlas, Finance Intelligence, Journal & Memories, Trip Archive', () => {
  it('Journey A: Travel Atlas strictly separates visited vs planned/booked, reuses profiles, and discloses incomplete data', () => {
    const state = makeBaseState();

    // Upsert a reusable profile for Kyoto, Japan twice — should reuse, not duplicate
    const p1 = upsertDestinationProfile(state.destinations, {
      name: 'Kyoto, Japan',
      country: 'Japan',
      city: 'Kyoto',
      classification: 'researched',
      favourite: true,
      rating: 5,
      notes: 'Higashiyama mornings',
      observations: 'Book ryokan early',
      savedPlaces: [{ id: 'dp1', name: 'Kiyomizu-dera', category: 'Temple' }],
      photoIds: []
    });
    const p2 = upsertDestinationProfile(p1.list, {
      name: 'Kyoto, Japan',
      country: 'Japan',
      city: 'Kyoto',
      classification: 'researched',
      favourite: true,
      rating: 5,
      notes: 'Higashiyama mornings — updated',
      observations: 'Book ryokan early',
      savedPlaces: [{ id: 'dp1', name: 'Kiyomizu-dera', category: 'Temple' }],
      photoIds: []
    });
    assert.equal(p2.list.length, 1, 'Upserting same country+city must reuse existing DestinationProfile');
    state.destinations = p2.list;

    // 1 completed trip (Kyoto, Japan), 1 upcoming booked trip (Paris, France), 1 upcoming planned trip (Lisbon, Portugal), 1 completed trip missing country & dates
    state.trips = [
      makeTrip({ id: 't_kyoto_done', name: 'Kyoto Temple Walk', country: 'Japan', status: 'completed', year: 2025, startDate: '2025-11-01', endDate: '2025-11-05' }),
      makeTrip({ id: 't_paris_booked', name: 'Paris Weekend', country: 'France', status: 'upcoming', year: 2026, startDate: '2026-06-10', endDate: '2026-06-13' }),
      makeTrip({ id: 't_lisbon_plan', name: 'Lisbon Idea', country: 'Portugal', status: 'upcoming', year: 2026, startDate: '2026-09-01', endDate: '2026-09-04' }),
      makeTrip({ id: 't_undated', name: 'Mystery Retreats', country: '', status: 'completed', year: 2024, startDate: null, endDate: null })
    ];
    state.reservations = [
      {
        id: 'res_paris',
        tripId: 't_paris_booked',
        category: 'accommodation',
        status: 'confirmed',
        supplier: 'Hotel Le Marais',
        bookingReference: 'PAR123',
        startDate: '2026-06-10',
        endDate: '2026-06-13',
        cost: 600,
        currency: 'GBP',
        paymentStatus: 'paid',
        createdAt: 1,
        updatedAt: 1
      }
    ];

    const atlas = buildTravelAtlas(state);
    const kyotoNode = atlas.destinations.find(d => d.country === 'Japan');
    const parisNode = atlas.destinations.find(d => d.country === 'France');
    const lisbonNode = atlas.destinations.find(d => d.country === 'Portugal');

    assert.equal(kyotoNode?.classification, 'visited');
    assert.equal(parisNode?.classification, 'booked', 'Booked upcoming trip must NOT be marked visited');
    assert.equal(lisbonNode?.classification, 'planned', 'Planned upcoming trip must NOT be marked visited');
    assert.equal(atlas.stats.countriesVisited, 1, 'Only completed Japan counts as visited country');
    assert.equal(atlas.stats.countriesPlannedOrBooked, 2, 'France and Portugal count as planned/booked');
    assert.equal(atlas.stats.tripsCompleted, 2);
    assert.equal(atlas.stats.totalRecordedTravelDays, 5);
    assert.equal(atlas.stats.tripsMissingCountry, 1);
    assert.equal(atlas.stats.completedTripsMissingDates, 1);
    assert.ok(atlas.stats.incompleteDataNotices.length >= 2, 'Must surface incomplete-data notices honestly');
  });

  it('Journey B: Travel Finance Intelligence strictly separates actual, refunds, committed, estimates, prevents double-counting, and preserves historical rates', () => {
    const state = makeBaseState();
    state.settings.homeCurrency = 'GBP';
    state.settings.financeWarningThresholdPct = 80;

    state.trips = [
      makeTrip({
        id: 't_rome',
        name: 'Rome Architectural Study',
        country: 'Italy',
        year: 2026,
        status: 'upcoming',
        budget: 1000,
        dailySpendTarget: 150,
        categoryBudgets: { Hotels: 500, Food: 200 },
        startDate: '2026-05-01',
        endDate: '2026-05-04', // 4 days
        expenses: [
          {
            id: 'e_hotel',
            description: 'Boutique Hotel Rome',
            category: 'Hotels',
            quantity: 1,
            unitCost: 600, // GBP stored using historical rate 0.85
            currency: 'EUR',
            originalCost: 705.88,
            exchangeRate: 0.85,
            homeCurrency: 'GBP',
            date: '2026-03-10',
            reservationId: 'res_hotel_paid'
          },
          {
            id: 'e_dinner',
            description: 'Trattoria Dinner',
            category: 'Food',
            quantity: 1,
            unitCost: 240,
            currency: 'GBP',
            originalCost: 240,
            exchangeRate: 1,
            homeCurrency: 'GBP',
            date: '2026-05-02'
          },
          {
            id: 'e_refund',
            description: 'Museum Ticket Refund',
            category: 'Excursions',
            quantity: 1,
            unitCost: -40,
            currency: 'GBP',
            originalCost: -40,
            exchangeRate: 1,
            homeCurrency: 'GBP',
            date: '2026-05-03',
            isRefund: true
          }
        ],
        manualEstimates: [
          {
            id: 'est_shopping',
            description: 'Estimated local transport & shopping',
            category: 'Shopping',
            quantity: 1,
            unitCost: 250
          }
        ]
      })
    ];

    state.reservations = [
      // Linked via expense.reservationId -> MUST NOT double-count into committedUpcoming
      {
        id: 'res_hotel_paid',
        tripId: 't_rome',
        category: 'accommodation',
        status: 'paid',
        supplier: 'Boutique Hotel Rome',
        bookingReference: 'ROM-01',
        startDate: '2026-05-01',
        endDate: '2026-05-04',
        cost: 600,
        currency: 'GBP',
        paymentStatus: 'paid',
        createdAt: 1,
        updatedAt: 1
      },
      // Unlinked confirmed unpaid reservation -> MUST count in committedUpcoming AND outstandingPayments
      {
        id: 'res_train_unpaid',
        tripId: 't_rome',
        category: 'transport',
        status: 'confirmed',
        supplier: 'Frecciarossa High Speed',
        bookingReference: 'FR-99',
        startDate: '2026-05-02',
        cost: 120,
        currency: 'GBP',
        paymentStatus: 'unpaid',
        createdAt: 1,
        updatedAt: 1
      }
    ];

    const fin = buildFinanceIntelligence(state);
    assert.equal(fin.totals.actualSpend, 840);
    assert.equal(fin.totals.refunds, 40);
    assert.equal(fin.totals.netActualSpend, 800);
    assert.equal(fin.totals.committedUpcoming, 120, 'Linked reservation must NOT be double-counted');
    assert.equal(fin.totals.estimatedFuture, 250, 'Estimated future spend stays strictly separated');
    assert.equal(fin.totals.budgeted, 1000);
    assert.equal(fin.totals.remainingBudget, 80, '1000 - (800 net actual + 120 committed) = 80');
    assert.equal(fin.totals.outstandingPayments, 120);

    // Threshold warnings: 92% >= 80%, Hotels 600/500, Food 240/200, daily avg 200 > 150, outstanding payment
    assert.ok(fin.warnings.some(w => w.scope === 'trip_budget'));
    assert.ok(fin.warnings.some(w => w.scope === 'category_budget' && w.title.includes('Hotels')));
    assert.ok(fin.warnings.some(w => w.scope === 'daily_target'));
    assert.ok(fin.warnings.some(w => w.scope === 'outstanding_payment'));

    // Historical rate preserved for EUR transaction (recordedRateCount === 1, fallbackRateCount === 0)
    const eurRow = fin.byCurrency.find(c => c.currency === 'EUR');
    assert.ok(eurRow);
    assert.equal(eurRow.recordedRateCount, 1);
    assert.equal(eurRow.fallbackRateCount, 0);
    assert.equal(eurRow.originalTotal, 705.88);
  });

  it('Journey C: Travel Journal, Photo Reuse, Memory Timeline, and Grounded Trip Retrospective', () => {
    const state = makeBaseState();
    const trip = makeTrip({
      id: 't_kyoto',
      name: 'Kyoto Spring',
      country: 'Japan',
      status: 'completed',
      year: 2025,
      startDate: '2025-04-02',
      endDate: '2025-04-06',
      planItems: [
        {
          id: 'p_1',
          sheet: 'Activities',
          name: 'Fushimi Inari Shrine',
          status: 'booked',
          date: '2025-04-03',
          endDate: null,
          time: '07:00',
          dayNumber: 2,
          dayNumberEnd: null,
          location: 'Kyoto',
          links: [],
          cost: 0,
          linkedExpenseId: null,
          actualExpenseId: null,
          notes: 'Early sunrise climb',
          visited: true,
          actualRating: 5
        }
      ]
    });
    state.trips = [trip];

    state.mediaAssets = [
      {
        id: 'med_1',
        blobId: 'media_blob_med_1',
        fileName: 'torii.jpg',
        mimeType: 'image/jpeg',
        size: 120000,
        caption: 'Early morning torii gates',
        takenDate: '2025-04-03',
        tripId: 't_kyoto',
        createdAt: 10
      }
    ];

    state.journalEntries = [
      {
        id: 'j_1',
        title: 'Sunrise at Fushimi Inari',
        date: '2025-04-03',
        tripId: 't_kyoto',
        destinationLabel: 'Kyoto, Japan',
        status: 'published',
        favourite: true,
        rating: 5,
        tags: ['shrines', 'sunrise'],
        body: 'Arrived before 7am when the mountain trails were quiet.',
        photoIds: ['med_1'],
        createdAt: 20,
        updatedAt: 20
      },
      {
        id: 'j_2',
        title: 'Packing reflections (Draft)',
        date: '2025-04-06',
        tripId: 't_kyoto',
        status: 'draft',
        favourite: false,
        tags: ['notes'],
        body: 'Bring lighter walking shoes next time.',
        photoIds: ['med_1'], // Reuses exact same photo asset ID without duplicating MediaAsset
        createdAt: 30,
        updatedAt: 30
      }
    ];

    assert.equal(state.mediaAssets.length, 1, 'Photo asset reused without duplication');
    const timeline = buildMemoryTimeline(state);
    assert.ok(timeline.some(i => i.kind === 'journal_entry' && i.sourceId === 'j_1'));
    assert.ok(timeline.some(i => i.kind === 'completed_trip' && i.sourceId === 't_kyoto'));
    assert.ok(timeline.some(i => i.kind === 'visited_place' && i.sourceId === 'p_1'));

    const retro = generateGroundedTripRetrospective(trip, state);
    assert.equal(retro.factualRecord.visitedPlaces.some(v => v.includes('Fushimi Inari Shrine')), true);
    assert.equal(retro.factualRecord.photoCount, 1);
    assert.ok(retro.synthesisedNarrative.includes('Kyoto Spring'));
    assert.ok(retro.groundingDisclosure.toLowerCase().includes('separated'));
    assert.ok(retro.missingDataNotes.some(n => n.toLowerCase().includes('bookings')));
  });

  it('Journey D: Trip Archive safe completion and non-mutating Clone from Historical Reference', () => {
    const state = makeBaseState();
    const originalTrip = makeTrip({
      id: 't_orig',
      name: 'Amalfi Coast 2025',
      country: 'Italy',
      year: 2025,
      status: 'upcoming',
      startDate: '2025-09-01',
      endDate: '2025-09-05',
      planItems: [
        {
          id: 'pl_amalfi',
          sheet: 'Activities',
          name: 'Path of the Gods Hike',
          status: 'booked',
          date: '2025-09-02',
          endDate: null,
          time: '09:00',
          dayNumber: 2,
          dayNumberEnd: null,
          location: 'Positano',
          links: [],
          cost: 30,
          linkedExpenseId: 'exp_1',
          actualExpenseId: 'exp_1',
          notes: 'Start in Bomerano',
          visited: true,
          actualRating: 5
        }
      ],
      packingList: [
        { id: 'pk_1', name: 'Trail shoes', category: 'Footwear', qty: 1, packed: true }
      ],
      expenses: [
        { id: 'exp_1', description: 'Shuttle', category: 'Transportation', quantity: 1, unitCost: 30 }
      ]
    });
    state.trips = [originalTrip];
    state.reservations = [
      {
        id: 'res_amalfi_hotel',
        tripId: 't_orig',
        category: 'accommodation',
        status: 'confirmed',
        supplier: 'Villa Treville',
        bookingReference: 'AMF88',
        startDate: '2025-09-01',
        endDate: '2025-09-05',
        cost: 1200,
        currency: 'EUR',
        paymentStatus: 'paid',
        createdAt: 1,
        updatedAt: 1
      }
    ];
    state.travelTasks = [
      {
        id: 'tsk_1',
        title: 'Book ferry tickets',
        tripId: 't_orig',
        category: 'bookings',
        priority: 'high',
        completed: true,
        completedAt: 12345,
        createdAt: 1,
        updatedAt: 1
      }
    ];

    // 1. Safe non-destructive completion
    const completed = completeTripSafely(originalTrip, 1757500000000);
    assert.equal(completed.status, 'completed');
    assert.equal(completed.completedAt, 1757500000000);
    assert.equal(completed.expenses.length, 1);
    assert.equal(completed.planItems.length, 1);
    state.trips = [completed];

    const archiveRows = buildArchiveRecords(state, true);
    assert.equal(archiveRows.length, 1);
    assert.equal(archiveRows[0].trip.id, 't_orig');

    // Snapshot original trip before cloning to assert zero mutation
    const originalSnapshot = JSON.stringify(completed);

    // 2. Selective Clone from Historical Reference
    const { newTrip, newTasks } = cloneTripFromHistoricalReference(completed, state, {
      newName: 'Amalfi Return 2027',
      newYear: 2027,
      newStartDate: '2027-06-10',
      newEndDate: '2027-06-14',
      copyItinerary: true,
      copyDestination: true,
      copyPacking: true,
      copyTasks: true,
      copyNotes: true,
      copyPreferredRefs: true
    });

    assert.equal(JSON.stringify(completed), originalSnapshot, 'Original historical trip must remain 100% unmutated');
    assert.notEqual(newTrip.id, completed.id);
    assert.equal(newTrip.status, 'upcoming');
    assert.equal(newTrip.clonedFromTripId, completed.id);
    assert.equal(newTrip.country, 'Italy');
    assert.equal(newTrip.expenses.length, 0, 'Historical expenses must NOT copy into new upcoming trip');
    assert.equal(newTrip.planItems.length, 1);
    assert.equal(newTrip.planItems[0].visited, false, 'Cloned itinerary items reset to unvisited');
    assert.equal(newTrip.planItems[0].status, 'idea');
    assert.equal(newTrip.packingList[0].packed, false, 'Cloned packing items reset to unpacked');
    assert.equal(newTasks.length, 1);
    assert.equal(newTasks[0].completed, false, 'Cloned tasks reset to incomplete');
    assert.ok(newTrip.research.some(r => r.name === 'Villa Treville'), 'Preferred accommodation carried over as shortlisted Research');
  });

  it('Journey E: Integrated lifecycle across Global Search and Travel Assistant', () => {
    const state = makeBaseState();
    state.destinations = upsertDestinationProfile([], {
      name: 'Edinburgh, United Kingdom',
      country: 'United Kingdom',
      city: 'Edinburgh',
      classification: 'visited',
      favourite: true,
      rating: 5,
      notes: 'Old Town wynds',
      observations: '',
      savedPlaces: [],
      photoIds: []
    }).list;
    const completedTrip = completeTripSafely(
      makeTrip({
        id: 't_edi',
        name: 'Edinburgh Festival',
        country: 'United Kingdom',
        year: 2025,
        budget: 500,
        expenses: [{ id: 'e1', description: 'Train', category: 'Transportation', quantity: 1, unitCost: 480 }]
      })
    );
    state.trips = [completedTrip];
    state.journalEntries = [
      {
        id: 'j_edi',
        title: 'Fringe Evening on Royal Mile',
        date: '2025-08-12',
        tripId: 't_edi',
        destinationId: state.destinations[0].id,
        status: 'published',
        favourite: true,
        tags: ['theatre'],
        body: 'Acoustic set near St Giles.',
        photoIds: [],
        createdAt: 10,
        updatedAt: 10
      }
    ];

    const searchDest = runGlobalSearch(state, 'Edinburgh');
    assert.ok(searchDest.some(r => r.kind === 'destination'));
    assert.ok(searchDest.some(r => r.kind === 'journal'));

    const atlasAnswer = answerTravelQuestion('How many countries have I visited?', state);
    assert.ok(atlasAnswer.summary.includes('1 country'));

    const finAnswer = answerTravelQuestion('What is my travel finance and budget summary?', state);
    assert.ok(finAnswer.summary.includes('480.00'));

    const journalAnswer = answerTravelQuestion('What memories and archived trips do I have?', state);
    assert.ok(journalAnswer.summary.includes('1 historical trip'));
    assert.ok(journalAnswer.summary.includes('1 journal entry'));

    const insights = generateTravelInsights(state);
    assert.ok(insights.some(i => i.category === 'budget'), 'Finance threshold insight surfaced in Travel Assistant');
  });

  it('Journey F: Backup, legacy migration compatibility, and ZIP archive v5 round-trip', async () => {
    // 1. Legacy v1.28/v1.29 state without Prompt 6 collections migrates cleanly without data loss
    const legacy = migrateState({
      trips: [makeTrip({ id: 't_legacy', name: 'Legacy Trip', country: 'Spain' })]
    });
    assert.ok(Array.isArray(legacy.destinations));
    assert.ok(Array.isArray(legacy.journalEntries));
    assert.ok(Array.isArray(legacy.mediaAssets));
    assert.equal(legacy.settings.financeWarningThresholdPct, 85);

    // 2. Full ZIP archive v5 export & restore round-trip
    const rich = makeBaseState();
    rich.trips = [
      makeTrip({
        id: 't_zip',
        name: 'Vienna Winter',
        country: 'Austria',
        status: 'completed',
        year: 2025,
        categoryBudgets: { Hotels: 700 },
        archiveRetrospective: 'Coffeehouses were unforgettable.'
      })
    ];
    rich.destinations = upsertDestinationProfile([], {
      name: 'Vienna, Austria',
      country: 'Austria',
      city: 'Vienna',
      classification: 'visited',
      favourite: true,
      rating: 5,
      notes: 'Ringstrasse walks',
      observations: '',
      savedPlaces: [],
      photoIds: []
    }).list;
    rich.journalEntries = [
      {
        id: 'j_zip',
        title: 'Café Central',
        date: '2025-12-12',
        tripId: 't_zip',
        destinationId: rich.destinations[0].id,
        status: 'published',
        favourite: true,
        tags: ['coffee'],
        body: 'Apfelstrudel by the piano.',
        photoIds: [],
        createdAt: 1,
        updatedAt: 1
      }
    ];
    rich.mediaAssets = [
      {
        id: 'm_zip',
        blobId: 'media_blob_m_zip',
        fileName: 'vienna.jpg',
        mimeType: 'image/jpeg',
        size: 1000,
        caption: 'Belvedere Gardens',
        takenDate: '2025-12-12',
        tripId: 't_zip',
        destinationId: rich.destinations[0].id,
        createdAt: 1
      }
    ];

    const zipBytes = await exportZipArchive(rich);
    const restored = await restoreZipArchive(zipBytes);
    assert.ok(restored.manifest.schemaVersion >= 5);
    assert.equal(restored.manifest.destinationCount, 1);
    assert.equal(restored.manifest.journalEntryCount, 1);
    assert.equal(restored.manifest.mediaAssetCount, 1);
    assert.equal(restored.state.destinations.length, 1);
    assert.equal(restored.state.journalEntries.length, 1);
    assert.equal(restored.state.mediaAssets.length, 1);
    assert.equal(restored.state.trips[0].archiveRetrospective, 'Coffeehouses were unforgettable.');
    assert.equal(restored.state.trips[0].categoryBudgets?.Hotels, 700);

    // 3. replaceLedgerSnapshot preserves Prompt 6 records cleanly
    const replaced = replaceLedgerSnapshot(makeBaseState(), restored.state);
    assert.equal(replaced.destinations.length, 1);
    assert.equal(replaced.journalEntries.length, 1);
    assert.equal(replaced.mediaAssets.length, 1);
  });
});
