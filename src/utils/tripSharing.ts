import type {
  FlightSegment,
  ReservationItem,
  TransportSegment,
  TravellerProfile,
  Trip,
  TripShareConfig,
  WalletDocument
} from '../types.ts';

/**
 * Architectural boundary for a future remote read-only sharing service.
 * Current local-first build does NOT create public endpoints or unauthenticated links.
 */
export interface ShareProviderBoundary {
  readonly mode: 'local_export_only';
  readonly publicLinksSupported: boolean;
}

export const LocalShareBoundary: ShareProviderBoundary = {
  mode: 'local_export_only',
  publicLinksSupported: false
};

export interface PortableSharePackage {
  schema: 'trip-planner-share-v1';
  generatedAt: string;
  privacyNotice: string;
  trip: {
    id: string;
    name: string;
    year: number;
    country: string;
    startDate: string | null;
    endDate: string | null;
    status: string;
  };
  companions: { name: string; role: string }[];
  emergencyContacts?: { travellerName: string; contactName: string; relationship: string; phone: string }[];
  flights?: {
    airline: string;
    flightNumber: string;
    route: string;
    departureDate: string;
    departureTime: string;
    arrivalDate: string;
    arrivalTime: string;
    departureTerminal?: string;
    arrivalTerminal?: string;
    status: string;
  }[];
  accommodation?: {
    supplier: string;
    location?: string;
    address?: string;
    startDate: string | null;
    endDate: string | null;
    checkInTime?: string;
    checkOutTime?: string;
  }[];
  transport?: {
    operator: string;
    mode: string;
    route: string;
    departureDate: string;
    departureTime: string;
    arrivalDate: string;
    arrivalTime: string;
  }[];
  itinerary?: {
    name: string;
    sheet: string;
    date: string | null;
    dayNumber: number | null;
    time: string | null;
    location: string;
  }[];
  authorizedDocuments?: {
    name: string;
    category: string;
    expiryDate?: string | null;
    fileName?: string;
  }[];
}

export function defaultTripShareConfig(tripId: string): TripShareConfig {
  return {
    tripId,
    includeOverview: true,
    includeItinerary: true,
    selectedPlanItemIds: [],
    includeFlights: true,
    includeAccommodation: true,
    includeTransport: true,
    includeEmergencyContacts: false,
    includeAuthorizedDocs: false,
    authorizedDocIds: [],
    companions: [],
    updatedAt: Date.now()
  };
}

/**
 * Builds a strict privacy-filtered portable share object.
 * Guarantees exclusion of passport numbers, national IDs, payment cards/costs,
 * private booking credentials/PNRs (optional exclusion for external views), and unselected documents.
 */
export function buildPortableSharePackage(
  trip: Trip,
  rawConfig: TripShareConfig | undefined,
  context: {
    travellers: TravellerProfile[];
    flights: FlightSegment[];
    transports: TransportSegment[];
    reservations: ReservationItem[];
    walletDocuments: WalletDocument[];
  }
): PortableSharePackage {
  const cfg = rawConfig || defaultTripShareConfig(trip.id);

  const companionSummaries = (cfg.companions || []).map(c => {
    const tr = context.travellers.find(t => t.id === c.travellerId);
    return {
      name: tr ? tr.preferredName : 'Companion',
      role: c.role
    };
  });

  const pkg: PortableSharePackage = {
    schema: 'trip-planner-share-v1',
    generatedAt: new Date().toISOString(),
    privacyNotice:
      'Strict privacy redaction applied: passport/ID numbers, payment amounts, financial records, and unselected documents are excluded.',
    trip: {
      id: trip.id,
      name: trip.name,
      year: trip.year,
      country: cfg.includeOverview ? trip.country : '',
      startDate: cfg.includeOverview ? trip.startDate : null,
      endDate: cfg.includeOverview ? trip.endDate : null,
      status: trip.status
    },
    companions: companionSummaries
  };

  if (cfg.includeEmergencyContacts) {
    const involvedIds = new Set([
      ...(trip.travellerIds || []),
      ...(cfg.companions || []).map(c => c.travellerId)
    ]);
    pkg.emergencyContacts = context.travellers
      .filter(t => involvedIds.has(t.id) && t.emergencyContact?.name && t.emergencyContact?.phone)
      .map(t => ({
        travellerName: t.preferredName,
        contactName: t.emergencyContact!.name,
        relationship: t.emergencyContact!.relationship,
        phone: t.emergencyContact!.phone
      }));
  }

  if (cfg.includeFlights) {
    pkg.flights = context.flights
      .filter(f => f.tripId === trip.id && f.status !== 'cancelled')
      .map(f => ({
        airline: f.airline,
        flightNumber: f.flightNumber,
        route: `${f.departureAirportCode || f.departureAirport} → ${f.arrivalAirportCode || f.arrivalAirport}`,
        departureDate: f.departureDate,
        departureTime: f.departureTime,
        arrivalDate: f.arrivalDate,
        arrivalTime: f.arrivalTime,
        departureTerminal: f.departureTerminal,
        arrivalTerminal: f.arrivalTerminal,
        status: f.status
      }));
  }

  if (cfg.includeAccommodation) {
    pkg.accommodation = context.reservations
      .filter(r => r.tripId === trip.id && r.category === 'accommodation' && r.status !== 'cancelled')
      .map(r => ({
        supplier: r.supplier,
        location: r.location,
        address: r.address,
        startDate: r.startDate,
        endDate: r.endDate,
        checkInTime: r.accommodationDetails?.checkInTime,
        checkOutTime: r.accommodationDetails?.checkOutTime
      }));
  }

  if (cfg.includeTransport) {
    pkg.transport = context.transports
      .filter(t => t.tripId === trip.id && t.status !== 'cancelled')
      .map(t => ({
        operator: t.operator,
        mode: t.mode,
        route: `${t.departurePoint} → ${t.arrivalPoint}`,
        departureDate: t.departureDate,
        departureTime: t.departureTime,
        arrivalDate: t.arrivalDate,
        arrivalTime: t.arrivalTime
      }));
  }

  if (cfg.includeItinerary) {
    const selectedSet = new Set(cfg.selectedPlanItemIds || []);
    const activeItems = (trip.planItems || []).filter(p => p.status !== 'cancelled');
    const chosen = selectedSet.size > 0 ? activeItems.filter(p => selectedSet.has(p.id)) : activeItems;
    pkg.itinerary = chosen.map(p => ({
      name: p.name,
      sheet: p.sheet,
      date: p.date,
      dayNumber: p.dayNumber,
      time: p.time,
      location: p.location
    }));
  }

  if (cfg.includeAuthorizedDocs && (cfg.authorizedDocIds || []).length > 0) {
    const allowed = new Set(cfg.authorizedDocIds);
    // Explicitly NEVER allow passport or national_id numbers into a share package even if selected
    pkg.authorizedDocuments = context.walletDocuments
      .filter(d => allowed.has(d.id))
      .map(d => ({
        name: d.name,
        category: d.category,
        expiryDate: d.expiryDate,
        fileName: d.fileName
      }));
  }

  return pkg;
}

export function formatShareSummaryText(pkg: PortableSharePackage): string {
  const lines: string[] = [
    `TRIP SUMMARY: ${pkg.trip.name} (${pkg.trip.year})`,
    pkg.trip.country ? `Destination: ${pkg.trip.country}` : '',
    pkg.trip.startDate ? `Dates: ${pkg.trip.startDate} to ${pkg.trip.endDate || 'TBD'}` : '',
    `Notice: ${pkg.privacyNotice}`,
    ''
  ].filter(Boolean);

  if (pkg.companions.length) {
    lines.push('TRAVELLING PARTY');
    pkg.companions.forEach(c => lines.push(`- ${c.name} (${c.role})`));
    lines.push('');
  }

  if (pkg.flights && pkg.flights.length) {
    lines.push('FLIGHTS');
    pkg.flights.forEach(f =>
      lines.push(`- ${f.airline} ${f.flightNumber}: ${f.route} | ${f.departureDate} ${f.departureTime} → ${f.arrivalDate} ${f.arrivalTime} [${f.status}]`)
    );
    lines.push('');
  }

  if (pkg.accommodation && pkg.accommodation.length) {
    lines.push('ACCOMMODATION');
    pkg.accommodation.forEach(a =>
      lines.push(`- ${a.supplier}${a.location ? ` (${a.location})` : ''}: ${a.startDate || 'TBD'} → ${a.endDate || 'TBD'}`)
    );
    lines.push('');
  }

  if (pkg.transport && pkg.transport.length) {
    lines.push('GROUND & SEA TRANSPORT');
    pkg.transport.forEach(t =>
      lines.push(`- ${t.operator} (${t.mode}): ${t.route} | ${t.departureDate} ${t.departureTime}`)
    );
    lines.push('');
  }

  if (pkg.itinerary && pkg.itinerary.length) {
    lines.push('ITINERARY HIGHLIGHTS');
    pkg.itinerary.forEach(p =>
      lines.push(`- ${p.date || (p.dayNumber ? `Day ${p.dayNumber}` : 'Unscheduled')} ${p.time || ''}: ${p.name}${p.location ? ` @ ${p.location}` : ''}`)
    );
    lines.push('');
  }

  if (pkg.emergencyContacts && pkg.emergencyContacts.length) {
    lines.push('EMERGENCY CONTACTS');
    pkg.emergencyContacts.forEach(ec =>
      lines.push(`- ${ec.travellerName} → ${ec.contactName} (${ec.relationship}): ${ec.phone}`)
    );
    lines.push('');
  }

  if (pkg.authorizedDocuments && pkg.authorizedDocuments.length) {
    lines.push('SHARED DOCUMENT REFERENCES');
    pkg.authorizedDocuments.forEach(d =>
      lines.push(`- ${d.name} (${d.category})${d.fileName ? ` · ${d.fileName}` : ''}`)
    );
  }

  return lines.join('\n');
}
