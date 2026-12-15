import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSeedState, migrateState } from '../src/utils/storage.ts';
import {
  applyConfirmedPreferenceToProfile,
  buildConsolidatedWarnings,
  buildPersonalTravelInsights,
  compareResearchItems,
  computeProfileCompleteness,
  emptyTravellerPreferences,
  evaluateAutomationRules,
  inferTravellerPreferences,
  rankContextualRecommendations,
  redactSensitiveStrings
} from '../src/utils/personalIntelligence.ts';
import { answerTravelQuestion } from '../src/utils/travelAssistant.ts';
import { evaluateDocumentExpiry } from '../src/utils/travelWallet.ts';
import { runGlobalSearch } from '../src/utils/globalSearch.ts';
import { exportZipArchive, restoreZipArchive } from '../src/utils/zipBackup.ts';
import { replaceLedgerSnapshot } from '../src/utils/preservation.ts';
import type {
  AppState,
  ResearchCollection,
  ResearchLibraryItem,
  TravellerProfile,
  Trip,
  WalletDocument
} from '../src/types.ts';

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-1',
    name: 'Kyoto Autumn',
    year: 2026,
    country: 'Japan',
    countryGuessed: false,
    budget: 3500,
    travelers: 2,
    status: 'upcoming',
    startDate: '2026-10-10',
    endDate: '2026-10-18',
    notes: '',
    expenses: [],
    planItems: [],
    research: [],
    packingList: [],
    documents: [],
    manualEstimates: [],
    hiddenSheets: [],
    sectionMapUrls: {},
    timelineMode: 'dates',
    timelineManualOrder: true,
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides
  };
}

function makePrimaryTraveller(overrides: Partial<TravellerProfile> = {}): TravellerProfile {
  return {
    id: 'trv-primary',
    isPrimary: true,
    preferredName: 'Alex',
    legalTravelName: 'ALEXANDER MORGAN',
    nationalities: ['United Kingdom'],
    countryOfResidence: 'United Kingdom',
    emergencyContact: { name: 'Sam Morgan', relationship: 'Partner', phone: '+44 7700 900123' },
    seatPreference: 'Window',
    mealPreference: 'Standard',
    travelPreferences: {
      ...emptyTravellerPreferences(),
      preferredDestinations: ['Kyoto', 'Lisbon'],
      interests: ['Architecture', 'Gardens'],
      accommodationTypes: ['Boutique hotel', 'Ryokan'],
      accommodationStandard: 'boutique',
      preferredAirlines: ['ANA'],
      cabinClass: 'premium_economy',
      diningPreferences: ['Local bistros', 'Specialty coffee'],
      travelPace: 'balanced',
      preferredTripDurationDays: 8,
      budgetStyle: 'comfort',
      dailyBudgetComfort: 250
    },
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    ...overrides
  };
}

describe('Prompt 7 — Personal Travel Intelligence, Discover & Research, Profile & Wallet, Cross-App Intelligence', () => {
  it('Journey A: Explicit preference persistence, tailored recommendations, and strict non-promotion of inferred preferences', () => {
    const state: AppState = {
      ...defaultSeedState(),
      travellers: [makePrimaryTraveller()],
      trips: [
        makeTrip({ id: 't-jp-1', name: 'Tokyo Spring', country: 'Japan', status: 'completed', startDate: '2025-04-01', endDate: '2025-04-07' }),
        makeTrip({ id: 't-jp-2', name: 'Kyoto Autumn', country: 'Japan', status: 'upcoming', startDate: '2026-10-10', endDate: '2026-10-18' })
      ],
      flightSegments: [
        {
          id: 'flt-1',
          tripId: 't-jp-1',
          airline: 'British Airways',
          flightNumber: 'BA007',
          bookingReference: 'XYZ123',
          departureAirportCode: 'LHR',
          departureAirport: 'Heathrow',
          arrivalAirportCode: 'HND',
          arrivalAirport: 'Haneda',
          departureDate: '2025-04-01',
          departureTime: '10:00',
          arrivalDate: '2025-04-02',
          arrivalTime: '07:00',
          status: 'arrived',
          checkInStatus: 'completed',
          createdAt: 1,
          updatedAt: 1
        },
        {
          id: 'flt-2',
          tripId: 't-jp-1',
          airline: 'British Airways',
          flightNumber: 'BA008',
          bookingReference: 'XYZ123',
          departureAirportCode: 'HND',
          departureAirport: 'Haneda',
          arrivalAirportCode: 'LHR',
          arrivalAirport: 'Heathrow',
          departureDate: '2025-04-07',
          departureTime: '11:00',
          arrivalDate: '2025-04-07',
          arrivalTime: '17:00',
          status: 'arrived',
          checkInStatus: 'completed',
          createdAt: 1,
          updatedAt: 1
        }
      ],
      researchItems: [
        {
          id: 'rlib-kyoto-stay',
          domain: 'accommodation',
          title: 'Hoshinoya Kyoto Ryokan',
          destinationLabel: 'Kyoto, Japan',
          status: 'shortlisted',
          tags: ['ryokan', 'boutique', 'gardens'],
          notes: 'Riverside boutique ryokan in Arashiyama.',
          priceEstimate: 220,
          currency: 'GBP',
          pros: ['Quiet gardens'],
          cons: ['Boat access required'],
          sourceRefs: [],
          photoIds: [],
          createdAt: 1,
          updatedAt: 1
        }
      ]
    };

    const completeness = computeProfileCompleteness(state.travellers[0]);
    assert.ok(completeness.scorePct >= 90, 'Explicitly filled traveller profile should score high completeness');

    // Recommendations must reflect explicit preferences
    const recs = rankContextualRecommendations(state);
    assert.ok(recs.some(r => r.id === 'rec-res-rlib-kyoto-stay' && r.basis === 'explicit_preference'));

    // Dismissing recommendation removes it
    const afterDismiss: AppState = { ...state, dismissedRecommendationIds: ['rec-res-rlib-kyoto-stay'] };
    assert.ok(!rankContextualRecommendations(afterDismiss).some(r => r.id === 'rec-res-rlib-kyoto-stay'));

    // Behavioral inference detects British Airways & Japan WITHOUT mutating explicit preferences
    const inferred = inferTravellerPreferences(state);
    const baSignal = inferred.find(s => s.field === 'preferredAirlines' && s.value === 'British Airways');
    assert.ok(baSignal, 'Should infer British Airways from 2 flown segments');
    assert.equal(baSignal.status, 'inferred');
    assert.ok(
      !state.travellers[0].travelPreferences?.preferredAirlines.includes('British Airways'),
      'Inferred airline MUST NOT be silently promoted into explicit TravellerPreferences'
    );

    // Explicit user confirmation promotes it cleanly
    const confirmedProfile = applyConfirmedPreferenceToProfile(state.travellers[0], baSignal);
    assert.ok(confirmedProfile.travelPreferences?.preferredAirlines.includes('British Airways'));

    // Personal Travel Insights separates historical stats from inferred signals with small-sample disclosure
    const insights = buildPersonalTravelInsights(state);
    assert.equal(insights.historicalStats.completedTripsCount, 1);
    assert.ok(insights.smallSampleNotices.length > 0, 'Must disclose small sample when < 3 completed trips');
  });

  it('Journey B: Travel Wallet expiry & trip conflict detection + strict privacy masking in search and AI output', () => {
    const secretPassportRef = 'GB994827165';
    const secretLoyaltyNum = 'BAEC88119922';
    const doc: WalletDocument = {
      id: 'wdoc-pass-1',
      category: 'passport',
      name: 'UK Passport (Alex)',
      issuingCountry: 'United Kingdom',
      holderTravellerId: 'trv-primary',
      issueDate: '2016-11-01',
      expiryDate: '2026-11-15',
      referenceNumber: secretPassportRef,
      verificationStatus: 'verified',
      createdAt: 1,
      updatedAt: 1
    };

    const state: AppState = {
      ...defaultSeedState(),
      travellers: [makePrimaryTraveller()],
      trips: [makeTrip({ id: 't-kyoto', name: 'Kyoto Autumn', startDate: '2026-10-10', endDate: '2026-10-18', travellerIds: ['trv-primary'] })],
      walletDocuments: [doc],
      loyaltyMemberships: [
        {
          id: 'loy-1',
          programmeName: 'British Airways Club',
          provider: 'British Airways',
          category: 'airline',
          membershipNumber: secretLoyaltyNum,
          tier: 'Silver',
          pointsBalance: 85000,
          travellerId: 'trv-primary',
          createdAt: 1,
          updatedAt: 1
        }
      ]
    };

    // Expiry evaluation flags conflict (< 180d buffer remaining after return)
    const ev = evaluateDocumentExpiry(doc, state.trips, 180, 30, new Date('2026-08-01T12:00:00Z'));
    assert.equal(ev.expiryState, 'expiring_soon');
    assert.equal(ev.tripConflicts.length, 1);

    // Global Search MUST NOT match or reveal passport number or loyalty number
    const byPassportRef = runGlobalSearch(state, secretPassportRef);
    assert.equal(byPassportRef.length, 0, 'Global search must never match raw passport reference number');
    const byLoyaltyNum = runGlobalSearch(state, secretLoyaltyNum);
    assert.equal(byLoyaltyNum.length, 0, 'Global search must never match raw loyalty membership number');

    const byName = runGlobalSearch(state, 'UK Passport');
    assert.equal(byName.length, 1);
    assert.ok(!byName[0].subtitle.includes(secretPassportRef), 'Subtitle must mask reference number');
    assert.ok(byName[0].subtitle.includes('••••'), 'Subtitle must include mask characters');

    // Travel Assistant & redactor MUST NEVER expose sensitive passport/loyalty strings
    const ans = answerTravelQuestion('What documents are approaching expiry?', state, 't-kyoto', new Date('2026-08-01T12:00:00Z'));
    const serialized = JSON.stringify(ans);
    assert.ok(!serialized.includes(secretPassportRef), 'Assistant output must never expose raw passport ref');
    assert.ok(!redactSensitiveStrings(`Ref is ${secretPassportRef} and ${secretLoyaltyNum}`, state).includes(secretPassportRef));
  });

  it('Journey C: Discover & Research collections, side-by-side comparison with honest missing data, and research-to-trip promotion without fabricating reservations', () => {
    const col: ResearchCollection = {
      id: 'rcol-1',
      name: 'Kyoto Hotels',
      folder: 'Japan 2026',
      tags: ['accommodation', 'boutique'],
      createdAt: 1,
      updatedAt: 1
    };
    const stayA: ResearchLibraryItem = {
      id: 'rlib-a',
      collectionId: col.id,
      domain: 'accommodation',
      title: 'The Mitsui Kyoto',
      destinationLabel: 'Kyoto, Japan',
      location: 'Nakagyo Ward',
      status: 'shortlisted',
      rating: 4.8,
      tags: ['boutique', 'gardens'],
      notes: 'Thermal spring courtyard.',
      priceEstimate: 240,
      currency: 'GBP',
      travelTimeMinutes: 15,
      pros: ['Walkable to Nijo Castle'],
      cons: ['Busy weekends'],
      sourceRefs: [
        {
          id: 'src-1',
          sourceTitle: 'Official Hotel Website',
          sourceUrl: 'https://example.com/mitsui',
          retrievedDate: '2026-06-01',
          evidenceQuality: 'verified_source'
        }
      ],
      photoIds: [],
      createdAt: 1,
      updatedAt: 1
    };
    const stayB: ResearchLibraryItem = {
      id: 'rlib-b',
      collectionId: col.id,
      domain: 'accommodation',
      title: 'Gion Machiya Townhouse',
      destinationLabel: 'Kyoto, Japan',
      status: 'shortlisted',
      tags: ['historic'],
      notes: 'Traditional wooden townhouse — price not confirmed yet.',
      priceEstimate: null,
      travelTimeMinutes: null,
      rating: null,
      pros: ['Historic street'],
      cons: [],
      sourceRefs: [],
      photoIds: [],
      createdAt: 1,
      updatedAt: 1
    };

    const comparison = compareResearchItems([stayA, stayB], makePrimaryTraveller());
    assert.equal(comparison.length, 2);
    assert.equal(comparison[0].preferenceMatch.status, 'aligned');
    assert.equal(comparison[0].missingFields.length, 0);
    assert.equal(comparison[1].priceDisplay, 'Not recorded', 'Missing price must never be fabricated');
    assert.equal(comparison[1].ratingDisplay, 'Not recorded', 'Missing rating must never be fabricated');
    assert.ok(comparison[1].missingFields.includes('Price estimate'));
    assert.ok(comparison[1].missingFields.includes('Source reference'));

    // Promoting shortlisted research item creates an itinerary Idea — NEVER a confirmed reservation
    const state: AppState = {
      ...defaultSeedState(),
      trips: [makeTrip({ id: 't-kyoto' })],
      researchCollections: [col],
      researchItems: [stayA, stayB],
      reservations: []
    };
    const assistantRes = answerTravelQuestion('What research items do I have saved?', state, 't-kyoto');
    assert.equal(assistantRes.sourcedExternalInfo.length, 1);
    assert.equal(assistantRes.sourcedExternalInfo[0].sourceTitle, 'Official Hotel Website');
    const itinAction = assistantRes.proposedActions.find(a => a.kind === 'add_itinerary_suggestion');
    assert.ok(itinAction && itinAction.requiresConfirmation === true, 'Promoting research via assistant must require confirmation');
    assert.equal(state.reservations.length, 0, 'Research promotion must never fabricate a confirmed reservation');
  });

  it('Journey D: Travel Assistant 6-tier evidence classification, grounded facts, and confirmation-gated task proposal', () => {
    const state: AppState = {
      ...defaultSeedState(),
      travellers: [makePrimaryTraveller()],
      trips: [makeTrip({ id: 't-kyoto', name: 'Kyoto Autumn', startDate: '2026-10-10', endDate: '2026-10-18' })],
      walletDocuments: []
    };

    const ans = answerTravelQuestion('What do I need to do before my next trip?', state, 't-kyoto', new Date('2026-09-20T10:00:00Z'));
    assert.ok(ans.facts.length > 0, 'Tier 1 Recorded Facts populated');
    assert.ok(Array.isArray(ans.sourcedExternalInfo), 'Tier 2 Sourced External Info tier present');
    assert.ok(ans.inferences.length > 0, 'Tier 3 Inferred Guidance populated');
    assert.ok(Array.isArray(ans.estimates), 'Tier 4 Estimates tier present');
    assert.ok(ans.missingInformation.length > 0, 'Tier 5 Missing Information populated');
    assert.ok(ans.uncertaintyNote.length > 10, 'Tier 6 Uncertainty Requiring Confirmation populated');

    const taskProposal = ans.proposedActions.find(a => a.kind === 'create_task');
    assert.ok(taskProposal, 'Should propose an actionable task');
    assert.equal(taskProposal.requiresConfirmation, true, 'Mutating task creation must require explicit user confirmation');
    assert.ok(taskProposal.taskDraft && taskProposal.taskDraft.tripId === 't-kyoto');
  });

  it('Journey E: Cross-Application Intelligence deduplicated warnings and user-controlled Automation Rules', () => {
    const state: AppState = {
      ...defaultSeedState(),
      travellers: [makePrimaryTraveller()],
      trips: [
        makeTrip({
          id: 't-soon',
          name: 'Lisbon Weekend',
          country: 'Portugal',
          startDate: '2026-08-18',
          endDate: '2026-08-22',
          budget: 800,
          expenses: [{ id: 'e1', description: 'Hotel', category: 'Hotels', quantity: 1, unitCost: 750 }]
        })
      ],
      walletDocuments: [
        {
          id: 'wdoc-1',
          category: 'passport',
          name: 'Passport',
          expiryDate: '2026-09-01',
          verificationStatus: 'verified',
          createdAt: 1,
          updatedAt: 1
        }
      ],
      journalEntries: [
        {
          id: 'j-draft',
          title: 'Lisbon Packing Draft',
          date: '2026-08-01',
          body: 'Draft notes',
          status: 'draft',
          tags: [],
          photoIds: [],
          createdAt: 1,
          updatedAt: 1
        }
      ]
    };

    const now = new Date('2026-08-01T12:00:00Z');
    const warnings = buildConsolidatedWarnings(state, now);
    const dedupKeys = warnings.map(w => w.dedupKey);
    assert.equal(new Set(dedupKeys).size, dedupKeys.length, 'Consolidated warnings must be strictly deduplicated');
    assert.ok(warnings.some(w => w.workspace === 'Travel Wallet'));
    assert.ok(warnings.some(w => w.workspace === 'Travel Finance'));
    assert.ok(warnings.some(w => w.workspace === 'Discover & Research'));

    // Automation rules generate confirmation-gated proposals when enabled
    const proposals = evaluateAutomationRules(state, now);
    assert.ok(proposals.some(p => p.ruleId === 'document_expiry_prep' && p.requiresConfirmation));
    assert.ok(proposals.some(p => p.ruleId === 'missing_research_before_departure'));
    assert.ok(proposals.some(p => p.ruleId === 'incomplete_journal_records'));

    // Disabling a rule suppresses its proposals cleanly
    const disabledState: AppState = {
      ...state,
      settings: {
        ...state.settings,
        automationRules: (state.settings.automationRules || []).map(r =>
          r.id === 'document_expiry_prep' ? { ...r, enabled: false } : r
        )
      }
    };
    const afterDisable = evaluateAutomationRules(disabledState, now);
    assert.ok(!afterDisable.some(p => p.ruleId === 'document_expiry_prep'));
  });

  it('Journey F: Global Search spans trips, archived trips, destinations, journals, research, expenses, packing with category filtering', () => {
    const state: AppState = {
      ...defaultSeedState(),
      trips: [
        makeTrip({
          id: 't-arch',
          name: 'Rome Vintage Tour',
          country: 'Italy',
          status: 'archived',
          isArchived: true,
          expenses: [{ id: 'e-pasta', description: 'Trattoria Carbonara Dinner', category: 'Food & Drink', quantity: 1, unitCost: 65 }],
          packingList: [{ id: 'p-1', name: 'Linen Travel Blazer', category: 'Clothing', qty: 1, packed: true }]
        })
      ],
      researchCollections: [{ id: 'rc-1', name: 'Amalfi Coastal Stays', tags: ['coast'], createdAt: 1, updatedAt: 1 }],
      researchItems: [
        {
          id: 'ri-1',
          collectionId: 'rc-1',
          domain: 'restaurant',
          title: 'Da Adolfo Positano',
          destinationLabel: 'Amalfi Coast',
          status: 'shortlisted',
          tags: ['seafood'],
          notes: 'Boat shuttle lunch spot.',
          pros: [],
          cons: [],
          sourceRefs: [],
          photoIds: [],
          createdAt: 1,
          updatedAt: 1
        }
      ],
      destinations: [{ id: 'd-1', name: 'Positano', country: 'Italy', city: 'Positano', notes: '', savedPlaces: [], tags: [], createdAt: 1, updatedAt: 1 }],
      journalEntries: [{ id: 'j-1', title: 'Sunset over Trastevere', date: '2025-05-05', body: 'Warm Roman evening', status: 'published', tags: ['rome'], photoIds: [], createdAt: 1, updatedAt: 1 }]
    };

    assert.ok(runGlobalSearch(state, 'Rome Vintage').some(r => r.kind === 'trip' && r.subtitle.includes('Archived Trip')));
    assert.ok(runGlobalSearch(state, 'Carbonara', { kinds: ['expense'] }).some(r => r.kind === 'expense'));
    assert.ok(runGlobalSearch(state, 'Linen Travel Blazer', { kinds: ['packing_item'] }).some(r => r.kind === 'packing_item'));
    assert.ok(runGlobalSearch(state, 'Da Adolfo', { kinds: ['research_item'] }).some(r => r.kind === 'research_item'));
    assert.ok(runGlobalSearch(state, 'Amalfi Coastal', { kinds: ['research_collection'] }).some(r => r.kind === 'research_collection'));
    assert.ok(runGlobalSearch(state, 'Trastevere', { kinds: ['journal'] }).some(r => r.kind === 'journal'));
    assert.ok(runGlobalSearch(state, 'Positano', { kinds: ['destination'] }).some(r => r.kind === 'destination'));
    // Category filter isolates results
    assert.equal(runGlobalSearch(state, 'Carbonara', { kinds: ['research_item'] }).length, 0);
  });

  it('Journey G: Backup & Recovery (ZIP v6 + JSON migration + legacy v1.29/v1.30 backward compatibility)', async () => {
    const state: AppState = {
      ...defaultSeedState(),
      travellers: [makePrimaryTraveller()],
      trips: [makeTrip({ id: 't-kyoto' })],
      researchCollections: [{ id: 'rc-kyoto', name: 'Kyoto Autumn', folder: 'Japan', tags: ['autumn'], createdAt: 1, updatedAt: 1 }],
      researchItems: [
        {
          id: 'ri-kyoto',
          collectionId: 'rc-kyoto',
          domain: 'cultural',
          title: 'Fushimi Inari Dawn Walk',
          destinationLabel: 'Kyoto, Japan',
          status: 'selected',
          tags: ['morning'],
          notes: 'Arrive before 06:30.',
          pros: ['No crowds'],
          cons: [],
          sourceRefs: [{ id: 's1', sourceTitle: 'Japan Guide', evidenceQuality: 'secondary_source' }],
          photoIds: [],
          createdAt: 1,
          updatedAt: 1
        }
      ],
      savedResearchSearches: [{ id: 'ss-1', name: 'Kyoto Cultural', query: 'Kyoto', domain: 'cultural', createdAt: 1 }],
      dismissedInferredPreferenceIds: ['inf-dest-italy'],
      dismissedRecommendationIds: ['rec-old-1'],
      assistantThreads: [
        {
          id: 'thr-1',
          title: 'Kyoto Prep Thread',
          scopeTripId: 't-kyoto',
          messages: [{ id: 'm1', role: 'user', text: 'What should I pack?', timestamp: 1 }],
          createdAt: 1,
          updatedAt: 1
        }
      ]
    };

    const zipBytes = await exportZipArchive(state);
    const restored = await restoreZipArchive(zipBytes.buffer as ArrayBuffer);

    assert.equal(restored.manifest.schemaVersion, 6);
    assert.equal(restored.manifest.researchCollectionCount, 1);
    assert.equal(restored.manifest.researchItemCount, 1);
    assert.equal(restored.manifest.assistantThreadCount, 1);
    assert.deepEqual(
      restored.state.travellers[0].travelPreferences?.preferredDestinations,
      ['Kyoto', 'Lisbon']
    );
    assert.equal(restored.state.researchItems[0].title, 'Fushimi Inari Dawn Walk');
    assert.equal(restored.state.savedResearchSearches[0].name, 'Kyoto Cultural');
    assert.deepEqual(restored.state.dismissedInferredPreferenceIds, ['inf-dest-italy']);
    assert.deepEqual(restored.state.dismissedRecommendationIds, ['rec-old-1']);
    assert.equal(restored.state.assistantThreads[0].title, 'Kyoto Prep Thread');
    assert.ok((restored.state.settings.automationRules || []).length === 7);

    // Non-destructive replacement snapshot preserves all Prompt 7 collections
    const replaced = replaceLedgerSnapshot(defaultSeedState(), restored.state, Date.now());
    assert.equal(replaced.researchItems.length, 1);
    assert.equal(replaced.assistantThreads.length, 1);

    // Backward compatibility: legacy v1.29/v1.30 snapshot without Prompt 7 keys migrates cleanly
    const legacyRaw = {
      categories: defaultSeedState().categories,
      sheets: defaultSeedState().sheets,
      trips: [makeTrip({ id: 't-legacy', name: 'Legacy Trip' })],
      trash: { trips: [], expenses: [] },
      activityLog: [],
      settings: { mapsApiKey: '' }
    };
    const migrated = migrateState(legacyRaw);
    assert.deepEqual(migrated.researchCollections, []);
    assert.deepEqual(migrated.researchItems, []);
    assert.deepEqual(migrated.savedResearchSearches, []);
    assert.deepEqual(migrated.assistantThreads, []);
    assert.equal(migrated.settings.automationRules?.length, 7);
    assert.equal(migrated.settings.maskSensitiveWalletInUI, true);
  });
});
