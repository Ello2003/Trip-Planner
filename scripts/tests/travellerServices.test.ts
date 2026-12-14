import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  AppState,
  FlightSegment,
  LoyaltyMembership,
  ReservationItem,
  TransportSegment,
  TravellerProfile,
  TravelRequirementRecord,
  Trip,
  WalletDocument
} from '../src/types.ts';
import {
  analyzeFlightConnections,
  buildMultimodalMovements,
  formatLayoverDuration,
  ManualFlightStatusBoundary
} from '../src/utils/flightTransport.ts';
import {
  evaluateDocumentExpiry,
  maskDocumentReference
} from '../src/utils/travelWallet.ts';
import {
  buildPortableSharePackage,
  defaultTripShareConfig,
  formatShareSummaryText,
  LocalShareBoundary
} from '../src/utils/tripSharing.ts';
import { generateTravelInsights } from '../src/utils/travelAssistant.ts';
import { runGlobalSearch } from '../src/utils/globalSearch.ts';
import { buildMasterItineraryTimeline } from '../src/utils/masterItinerary.ts';
import { defaultSeedState, migrateState } from '../src/utils/storage.ts';

function buildFixtureState(): AppState {
  const base = defaultSeedState();
  const now = new Date('2030-05-01T10:00:00Z').getTime();

  const traveller1: TravellerProfile = {
    id: 'trv-1',
    isPrimary: true,
    preferredName: 'A. Mercer',
    legalTravelName: 'ALEXANDER MERCER',
    countryOfResidence: 'United Kingdom',
    email: 'a.mercer@example.com',
    phone: '+44 7700 900123',
    emergencyContact: {
      name: 'C. Mercer',
      relationship: 'Spouse',
      phone: '+44 7700 900456'
    },
    seatPreference: 'Aisle',
    createdAt: now,
    updatedAt: now
  };

  const traveller2: TravellerProfile = {
    id: 'trv-2',
    isPrimary: false,
    preferredName: 'J. Doe',
    legalTravelName: 'JORDAN DOE',
    createdAt: now,
    updatedAt: now
  };

  const trip: Trip = {
    id: 'trip-tyo',
    name: 'Tokyo Autumn Tour',
    year: 2030,
    status: 'upcoming',
    budget: 3000,
    startDate: '2030-10-10',
    endDate: '2030-10-22',
    country: 'Japan',
    travelers: 2,
    travellerIds: ['trv-1', 'trv-2'],
    notes: 'Autumn leaves trip',
    expenses: [
      { id: 'exp-1', description: 'Flights Paid', category: 'Flights', quantity: 1, unitCost: 3400 }
    ],
    planItems: [
      {
        id: 'plan-1',
        sheet: 'Restaurants',
        name: 'Ginza Sushi Dinner',
        status: 'booked',
        date: '2030-10-12',
        endDate: '2030-10-12',
        time: '19:30',
        dayNumber: 3,
        dayNumberEnd: 3,
        location: 'Ginza, Tokyo',
        links: [],
        cost: 220,
        linkedExpenseId: null,
        actualExpenseId: null,
        notes: 'Dress code smart',
        visited: false
      }
    ],
    timelineMode: 'days',
    research: [
      {
        id: 'res-item-1',
        sheet: 'Sights',
        name: 'Nezu Museum',
        address: 'Minato City, Tokyo',
        lat: 35.662,
        lng: 139.717,
        priceLevel: 2,
        priority: 5,
        estCost: 20,
        notes: 'Garden walk',
        links: [],
        status: 'shortlisted',
        linkedPlanItemId: null,
        createdAt: now
      }
    ],
    packingList: []
  };

  const airRes: ReservationItem = {
    id: 'res-air-1',
    tripId: 'trip-tyo',
    category: 'air',
    supplier: 'Japan Airlines',
    bookingReference: 'JL8899',
    status: 'confirmed',
    paymentStatus: 'paid',
    startDate: '2030-10-10',
    startTime: '11:00',
    endDate: '2030-10-11',
    endTime: '14:30',
    cost: 1850,
    currency: 'GBP',
    travellerIds: ['trv-1'],
    createdAt: now,
    updatedAt: now
  };

  const hotelRes: ReservationItem = {
    id: 'res-hotel-1',
    tripId: 'trip-tyo',
    category: 'accommodation',
    supplier: 'Park Hotel Tokyo',
    bookingReference: 'PHT-4401',
    status: 'confirmed',
    paymentStatus: 'part_paid',
    startDate: '2030-10-11',
    startTime: '15:00',
    endDate: '2030-10-16',
    endTime: '11:00',
    location: 'Shiodome, Tokyo',
    address: '1-7-1 Higashi-Shimbashi',
    cost: 1200,
    currency: 'GBP',
    cancellationDeadline: '2030-05-10',
    travellerIds: ['trv-1', 'trv-2'],
    accommodationDetails: { roomType: 'Corner King', checkInTime: '15:00', checkOutTime: '11:00' },
    createdAt: now,
    updatedAt: now
  };

  const flights: FlightSegment[] = [
    {
      id: 'flt-1',
      journeyId: 'jrn-out',
      legOrder: 1,
      tripId: 'trip-tyo',
      reservationId: 'res-air-1',
      airline: 'British Airways',
      flightNumber: 'BA007',
      bookingReference: 'JL8899',
      departureAirport: 'London Heathrow',
      departureAirportCode: 'LHR',
      arrivalAirport: 'Tokyo Haneda',
      arrivalAirportCode: 'HND',
      departureTerminal: '5',
      arrivalTerminal: '3',
      departureDate: '2030-10-10',
      departureTime: '11:00',
      arrivalDate: '2030-10-11',
      arrivalTime: '08:45',
      travellerIds: ['trv-1'],
      checkInStatus: 'not_open',
      status: 'scheduled',
      statusSource: 'manual',
      statusUpdatedAt: now,
      statusHistory: [
        { id: 'st-1', ts: now, status: 'scheduled', source: 'manual', note: 'Initial booking entry' }
      ],
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'flt-2',
      journeyId: 'jrn-out',
      legOrder: 2,
      tripId: 'trip-tyo',
      reservationId: 'res-air-1',
      airline: 'Japan Airlines',
      flightNumber: 'JL115',
      bookingReference: 'JL8899',
      departureAirport: 'Tokyo Haneda',
      departureAirportCode: 'HND',
      arrivalAirport: 'Osaka Itami',
      arrivalAirportCode: 'ITM',
      departureTerminal: '1',
      arrivalTerminal: 'North',
      departureDate: '2030-10-11',
      departureTime: '10:00',
      arrivalDate: '2030-10-11',
      arrivalTime: '11:10',
      travellerIds: ['trv-1'],
      checkInStatus: 'open',
      status: 'scheduled',
      statusSource: 'manual',
      statusUpdatedAt: now,
      createdAt: now,
      updatedAt: now
    }
  ];

  const transports: TransportSegment[] = [
    {
      id: 'trn-1',
      tripId: 'trip-tyo',
      mode: 'high_speed_rail',
      operator: 'JR Central Shinkansen',
      route: 'Shin-Osaka → Tokyo Station',
      departurePoint: 'Shin-Osaka',
      arrivalPoint: 'Tokyo Station',
      departureDate: '2030-10-13',
      departureTime: '10:15',
      arrivalDate: '2030-10-13',
      arrivalTime: '12:45',
      seatOrCarriage: 'Car 7 · Seat 12A',
      ticketReference: 'SHINK-774',
      cost: 145,
      currency: 'GBP',
      travellerIds: ['trv-1', 'trv-2'],
      status: 'confirmed',
      createdAt: now,
      updatedAt: now
    }
  ];

  const walletDocs: WalletDocument[] = [
    {
      id: 'doc-pass-1',
      category: 'passport',
      name: 'UK Passport — A. Mercer',
      issuingCountry: 'United Kingdom',
      holderTravellerId: 'trv-1',
      expiryDate: '2030-12-01', // valid on 2030-10-22, but <180 days buffer after trip!
      referenceNumber: '551298741',
      verificationStatus: 'verified',
      createdAt: now,
      updatedAt: now
    },
    {
      id: 'doc-ins-1',
      category: 'travel_insurance',
      name: 'Annual Worldwide Insurance Policy',
      holderTravellerId: 'trv-1',
      expiryDate: '2031-04-01',
      referenceNumber: 'INS-991022',
      verificationStatus: 'verified',
      createdAt: now,
      updatedAt: now
    }
  ];

  const requirements: TravelRequirementRecord[] = [
    {
      id: 'req-jp',
      country: 'Japan',
      destination: 'Tokyo & Osaka',
      tripId: 'trip-tyo',
      visaRequirements: 'Visa-exempt short stay check required by nationality',
      passportValidityRequirements: 'Must remain valid for intended period of stay',
      entryDocumentation: 'Visit Japan Web QR recommended prior to arrival',
      transitRequirements: 'Terminal transfer shuttle required HND T3 -> T1',
      drivingRequirements: '1949 Geneva IDP required for car hire',
      insuranceConsiderations: 'Medical cover strongly advised',
      localEmergencyInfo: '110 Police / 119 Ambulance',
      generalGuidance: 'Verify prior to departure',
      sourceUrl: 'https://www.gov.uk/foreign-travel-advice/japan',
      dateChecked: '2030-04-15',
      verificationStatus: 'verified_official',
      createdAt: now,
      updatedAt: now
    }
  ];

  const loyalty: LoyaltyMembership[] = [
    {
      id: 'loy-1',
      category: 'airline',
      programmeName: 'Executive Club',
      provider: 'British Airways',
      membershipNumber: 'BA-88291033',
      memberName: 'A. Mercer',
      travellerId: 'trv-1',
      tier: 'Silver',
      pointsBalance: 48500,
      balanceUpdatedAt: now,
      expiryDate: '2030-06-15',
      balanceHistory: [
        { id: 'lh-1', ts: now, previousBalance: 45000, newBalance: 48500, delta: 3500, note: 'Manual balance adjustment' }
      ],
      createdAt: now,
      updatedAt: now
    }
  ];

  return {
    ...base,
    trips: [trip],
    reservations: [airRes, hotelRes],
    flightSegments: flights,
    transportSegments: transports,
    travellers: [traveller1, traveller2],
    walletDocuments: walletDocs,
    travelRequirements: requirements,
    loyaltyMemberships: loyalty
  };
}

test('Journey A/I: migrateState preserves v1.26/v1.27 legacy data while safely initialising Prompt 4 structures', () => {
  const legacyRaw = {
    trips: [
      {
        id: 'legacy-1',
        name: 'Rome Classic',
        year: 2027,
        budget: 1200,
        expenses: [{ id: 'e-old', description: 'Gelato', category: 'Food & Drink', quantity: 2, unitCost: 5 }],
        planItems: [{ id: 'p-old', sheet: 'Sights', name: 'Colosseum', status: 'booked', visited: false, links: [], cost: 25 }],
        research: [{ id: 'r-old', sheet: 'Bars', name: 'Jerry Thomas', notes: 'Speakeasy', status: 'shortlisted' }],
        customUnknownField: 'keep-me'
      }
    ],
    reservations: [
      {
        id: 'res-legacy',
        tripId: 'legacy-1',
        category: 'accommodation',
        supplier: 'Hotel Artemide',
        bookingReference: 'ART12',
        status: 'confirmed',
        paymentStatus: 'paid',
        startDate: '2027-05-01',
        startTime: '14:00',
        endDate: '2027-05-04',
        endTime: '11:00',
        cost: 600,
        currency: 'GBP',
        createdAt: 1000,
        updatedAt: 1000
      }
    ],
    settings: { mapsApiKey: 'legacy-key' }
  };

  const migrated = migrateState(legacyRaw);
  assert.equal(migrated.trips.length, 1);
  assert.equal((migrated.trips[0] as any).customUnknownField, 'keep-me');
  assert.equal(migrated.trips[0].expenses[0].id, 'e-old');
  assert.equal(migrated.reservations?.length, 1);
  assert.equal(migrated.settings.mapsApiKey, 'legacy-key');
  assert.equal(migrated.settings.documentExpiryReminderDays, 180);
  assert.equal(migrated.settings.secondaryReminderDays, 30);
  assert.deepEqual(migrated.flightSegments, []);
  assert.deepEqual(migrated.transportSegments, []);
  assert.deepEqual(migrated.travellers, []);
  assert.deepEqual(migrated.walletDocuments, []);
  assert.deepEqual(migrated.travelRequirements, []);
  assert.deepEqual(migrated.loyaltyMemberships, []);
  assert.deepEqual(migrated.trips[0].travellerIds, []);
});

test('Journey B: Flight connection analyzer explains terminal/airport/overlap hazards and boundary reports manual mode', () => {
  assert.equal(ManualFlightStatusBoundary.isLiveEnabled, false);
  assert.equal(formatLayoverDuration(75), '1h 15m');

  const state = buildFixtureState();
  const connections = analyzeFlightConnections(state.flightSegments || []);
  assert.equal(connections.length, 1);
  assert.equal(connections[0].kind, 'terminal_change');
  assert.equal(connections[0].layoverMinutes, 75);
  assert.equal(connections[0].severity, 'critical'); // <90 mins terminal change
  assert.match(connections[0].explanation, /T3.*T1/);

  // Airport change + overlap checks
  const extraFlights: FlightSegment[] = [
    {
      ...state.flightSegments![0],
      id: 'f-a',
      journeyId: 'j-swap',
      legOrder: 1,
      arrivalAirportCode: 'LGW',
      arrivalDate: '2030-11-01',
      arrivalTime: '10:00'
    },
    {
      ...state.flightSegments![1],
      id: 'f-b',
      journeyId: 'j-swap',
      legOrder: 2,
      departureAirportCode: 'LHR',
      departureDate: '2030-11-01',
      departureTime: '09:30'
    }
  ];
  const overlap = analyzeFlightConnections(extraFlights);
  assert.equal(overlap[0].kind, 'overlap_conflict');
  assert.equal(overlap[0].severity, 'critical');
});

test('Journey C & Master Itinerary: Multimodal movements and unified Master Timeline deduplicate air reservation and preserve travellers', () => {
  const state = buildFixtureState();
  const movements = buildMultimodalMovements(
    state.flightSegments || [],
    state.transportSegments || [],
    state.trips
  );
  assert.equal(movements.length, 3);
  assert.equal(movements[0].kind, 'flight');
  assert.equal(movements[2].kind, 'transport');
  assert.equal(movements[2].modeLabel, 'high speed rail');

  // res-air-1 is linked to flt-1 & flt-2 so Master Timeline shows 2 flight segments (not a duplicate reservation row) + hotel + transport + plan item = 5
  const timeline = buildMasterItineraryTimeline(
    state.trips,
    state.reservations || [],
    state.flightSegments || [],
    state.transportSegments || [],
    state.travellers || []
  );
  assert.equal(timeline.length, 5);
  assert.equal(timeline.filter(i => i.sourceType === 'flight').length, 2);
  assert.equal(timeline.filter(i => i.sourceType === 'reservation').length, 1);
  assert.equal(timeline[0].travellerNames[0], 'A. Mercer');
  assert.equal(timeline[0].sectionGroup, 'flight');
});

test('Journey D: Wallet masking and expiry alerts honour configurable lead times and detect trip buffer conflicts', () => {
  assert.equal(maskDocumentReference('551298741'), '•••••8741');
  assert.equal(maskDocumentReference('1234'), '••••');
  assert.equal(maskDocumentReference(''), '—');

  const state = buildFixtureState();
  const passport = state.walletDocuments![0];
  const now = new Date('2030-05-01T10:00:00Z');
  // 2030-05-01 -> 2030-12-01 is 214 days, outside 180-day reminder window, BUT trip ends 2030-10-22 (40 days remaining after return -> trip conflict!)
  const assessment = evaluateDocumentExpiry(passport, state.trips, 180, 30, now);
  assert.equal(assessment.expiryState, 'valid');
  assert.equal(assessment.tripConflicts.length, 1);
  assert.match(assessment.tripConflicts[0].reason, /40 day\(s\) validity remaining/);
  assert.match(assessment.verificationNote, /vary by destination/);

  // Within 220-day override triggers expiring_soon
  const overrideAssessment = evaluateDocumentExpiry(
    { ...passport, reminderDaysOverride: 220 },
    state.trips,
    180,
    30,
    now
  );
  assert.equal(overrideAssessment.expiryState, 'expiring_soon');
});

test('Journey E: Travel Requirements retain verification statuses cleanly', () => {
  const state = buildFixtureState();
  const req = state.travelRequirements![0];
  assert.equal(req.verificationStatus, 'verified_official');
  assert.ok(req.sourceUrl?.startsWith('https://'));
});

test('Journey F: Controlled Trip Sharing strictly excludes passport numbers, financials, and unselected docs', () => {
  assert.equal(LocalShareBoundary.publicLinksSupported, false);
  const state = buildFixtureState();
  const trip = state.trips[0];
  const cfg = defaultTripShareConfig(trip.id);
  cfg.includeEmergencyContacts = true;
  cfg.includeAuthorizedDocs = true;
  cfg.authorizedDocIds = ['doc-ins-1']; // only insurance selected, not passport!
  cfg.companions = [{ id: 'c1', travellerId: 'trv-2', role: 'companion' }];

  const pkg = buildPortableSharePackage(trip, cfg, {
    travellers: state.travellers || [],
    flights: state.flightSegments || [],
    transports: state.transportSegments || [],
    reservations: state.reservations || [],
    walletDocuments: state.walletDocuments || []
  });

  const json = JSON.stringify(pkg);
  const summaryText = formatShareSummaryText(pkg);

  // Sensitive secrets & financials must NEVER appear
  assert.doesNotMatch(json, /551298741/);
  assert.doesNotMatch(json, /INS-991022/);
  assert.doesNotMatch(json, /1850|1200|3400/);
  assert.doesNotMatch(json, /UK Passport/);
  assert.match(json, /Annual Worldwide Insurance Policy/);
  assert.equal(pkg.emergencyContacts?.length, 1);
  assert.equal(pkg.companions[0].name, 'J. Doe');
  assert.match(summaryText, /Park Hotel Tokyo/);
  assert.match(summaryText, /British Airways BA007/);
});

test('Journey G & H: Deterministic Travel Assistant and Global Search work across all Traveller Services records with masked wallet refs', () => {
  const state = buildFixtureState();
  const insights = generateTravelInsights(state, new Date('2030-05-01T10:00:00Z'));

  assert.ok(insights.some(i => i.category === 'documents' && i.severity === 'critical'));
  assert.ok(insights.some(i => i.category === 'connections' && i.severity === 'critical'));
  assert.ok(insights.some(i => i.category === 'reservations' && i.title.includes('Cancellation deadline')));
  assert.ok(insights.some(i => i.category === 'loyalty'));
  assert.ok(insights.some(i => i.category === 'budget')); // expense 3400 > budget 3000

  const searchPassport = runGlobalSearch(state, 'passport');
  assert.equal(searchPassport.length, 1);
  assert.equal(searchPassport[0].kind, 'wallet_doc');
  assert.match(searchPassport[0].subtitle, /•••••8741/);
  assert.doesNotMatch(searchPassport[0].subtitle, /551298741/);

  const searchShinkansen = runGlobalSearch(state, 'Shinkansen');
  assert.ok(searchShinkansen.some(r => r.kind === 'transport'));

  const searchBa = runGlobalSearch(state, 'Executive Club');
  assert.ok(searchBa.some(r => r.kind === 'loyalty'));
});
