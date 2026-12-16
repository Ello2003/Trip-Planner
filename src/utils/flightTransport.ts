import type { FlightSegment, FlightStatus, TransportSegment, Trip } from '../types.ts';

/**
 * Clean future integration boundary for a real-time flight status feed.
 * In local-first £0 operation, statuses remain manual / last-known.
 */
export interface FlightStatusProvider {
  readonly id: string;
  readonly label: string;
  readonly isLiveEnabled: boolean;
  fetchLatestStatus(segment: FlightSegment): Promise<{ status: FlightStatus; note?: string } | null>;
}

export const ManualFlightStatusBoundary: FlightStatusProvider = {
  id: 'manual_local',
  label: 'Manual & Last-Known Tracking (Live feed not configured)',
  isLiveEnabled: false,
  async fetchLatestStatus() {
    return null;
  }
};

export type ConnectionAssessmentKind =
  | 'same_airport'
  | 'terminal_change'
  | 'airport_change'
  | 'overnight'
  | 'overlap_conflict'
  | 'insufficient_info';

export interface FlightConnectionAnalysis {
  id: string;
  journeyId: string;
  tripId: string;
  fromLeg: FlightSegment;
  toLeg: FlightSegment;
  layoverMinutes: number | null;
  layoverLabel: string;
  kind: ConnectionAssessmentKind;
  severity: 'info' | 'attention' | 'critical';
  explanation: string;
}

function parseTimestamp(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr || !timeStr) return null;
  const iso = `${dateStr}T${timeStr.length === 5 ? timeStr : '00:00'}:00`;
  const ts = new Date(iso).getTime();
  return Number.isNaN(ts) ? null : ts;
}

export function formatLayoverDuration(mins: number | null): string {
  if (mins == null) return 'Timing incomplete';
  if (mins < 0) return `Overlap (${Math.abs(mins)}m)`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

/**
 * Explainable connection/layover analyzer.
 * Explicitly evaluates terminal changes, airport switches, overnight gaps, timezone uncertainty,
 * and incomplete timing rather than assuming any fixed minute rule guarantees a safe connection.
 */
export function analyzeFlightConnections(
  segments: FlightSegment[],
  connectionBufferWarningMins = 90
): FlightConnectionAnalysis[] {
  const safeBufferMins = Number.isFinite(connectionBufferWarningMins)
    ? Math.max(15, Math.min(480, connectionBufferWarningMins))
    : 90;
  const byJourney = new Map<string, FlightSegment[]>();
  segments.forEach(seg => {
    if (seg.status === 'cancelled') return;
    const key = seg.journeyId || seg.id;
    const list = byJourney.get(key) || [];
    list.push(seg);
    byJourney.set(key, list);
  });

  const results: FlightConnectionAnalysis[] = [];

  byJourney.forEach((legs, journeyId) => {
    if (legs.length < 2) return;
    const sorted = [...legs].sort(
      (a, b) =>
        a.legOrder - b.legOrder ||
        `${a.departureDate} ${a.departureTime}`.localeCompare(`${b.departureDate} ${b.departureTime}`)
    );

    for (let i = 0; i < sorted.length - 1; i++) {
      const fromLeg = sorted[i];
      const toLeg = sorted[i + 1];

      const arrTs = parseTimestamp(fromLeg.arrivalDate || fromLeg.departureDate, fromLeg.arrivalTime);
      const depTs = parseTimestamp(toLeg.departureDate, toLeg.departureTime);

      const arrCode = (fromLeg.arrivalAirportCode || fromLeg.arrivalAirport || '').trim().toUpperCase();
      const depCode = (toLeg.departureAirportCode || toLeg.departureAirport || '').trim().toUpperCase();
      const airportMatches = Boolean(arrCode && depCode && arrCode === depCode);
      const airportDiffers = Boolean(arrCode && depCode && arrCode !== depCode);

      const arrTerm = (fromLeg.arrivalTerminal || '').trim();
      const depTerm = (toLeg.departureTerminal || '').trim();
      const terminalDiffers = Boolean(airportMatches && arrTerm && depTerm && arrTerm !== depTerm);

      const tzDiffers =
        fromLeg.arrivalTimezone &&
        toLeg.departureTimezone &&
        fromLeg.arrivalTimezone !== toLeg.departureTimezone;

      if (arrTs == null || depTs == null || !arrCode || !depCode) {
        results.push({
          id: `conn-${fromLeg.id}-${toLeg.id}`,
          journeyId,
          tripId: fromLeg.tripId,
          fromLeg,
          toLeg,
          layoverMinutes: null,
          layoverLabel: 'Incomplete timing',
          kind: 'insufficient_info',
          severity: 'attention',
          explanation:
            'Missing arrival/departure time or airport code prevents reliable transfer calculation. Verify airline MCT (Minimum Connection Time) directly.'
        });
        continue;
      }

      const layoverMinutes = Math.round((depTs - arrTs) / 60000);
      const overnight = (fromLeg.arrivalDate || fromLeg.departureDate) !== toLeg.departureDate;

      if (layoverMinutes < 0) {
        results.push({
          id: `conn-${fromLeg.id}-${toLeg.id}`,
          journeyId,
          tripId: fromLeg.tripId,
          fromLeg,
          toLeg,
          layoverMinutes,
          layoverLabel: formatLayoverDuration(layoverMinutes),
          kind: 'overlap_conflict',
          severity: 'critical',
          explanation: `Scheduled departure (${toLeg.departureTime}) precedes arrival (${fromLeg.arrivalTime}). Check dates or local timezones.`
        });
        continue;
      }

      if (airportDiffers) {
        results.push({
          id: `conn-${fromLeg.id}-${toLeg.id}`,
          journeyId,
          tripId: fromLeg.tripId,
          fromLeg,
          toLeg,
          layoverMinutes,
          layoverLabel: formatLayoverDuration(layoverMinutes),
          kind: 'airport_change',
          severity: layoverMinutes < 240 ? 'critical' : 'attention',
          explanation: `Inter-airport transfer required (${arrCode} → ${depCode}) with ${formatLayoverDuration(layoverMinutes)} gap. Account for customs, baggage reclaim, and city transfer.`
        });
        continue;
      }

      if (terminalDiffers) {
        results.push({
          id: `conn-${fromLeg.id}-${toLeg.id}`,
          journeyId,
          tripId: fromLeg.tripId,
          fromLeg,
          toLeg,
          layoverMinutes,
          layoverLabel: formatLayoverDuration(layoverMinutes),
          kind: 'terminal_change',
          severity: layoverMinutes < safeBufferMins ? 'critical' : 'attention',
          explanation: `Terminal transfer at ${arrCode} (T${arrTerm} → T${depTerm}) with ${formatLayoverDuration(layoverMinutes)} scheduled (configured threshold ${safeBufferMins}m). Transfer security and immigration rules vary by ticket.`
        });
        continue;
      }

      if (overnight) {
        results.push({
          id: `conn-${fromLeg.id}-${toLeg.id}`,
          journeyId,
          tripId: fromLeg.tripId,
          fromLeg,
          toLeg,
          layoverMinutes,
          layoverLabel: formatLayoverDuration(layoverMinutes),
          kind: 'overnight',
          severity: 'info',
          explanation: `Overnight layover at ${arrCode} (${formatLayoverDuration(layoverMinutes)}). Confirm luggage through-check and airport transit hotel/visa rules.`
        });
        continue;
      }

      const tzNote = tzDiffers ? ' Note: recorded arrival/departure timezones differ.' : '';
      const shortWarning =
        layoverMinutes < safeBufferMins
          ? `Below ${safeBufferMins}m connection buffer — check whether baggage is checked through and airline minimum connection time applies.`
          : 'Same airport transfer; confirm gate/security requirements with operating carrier.';

      results.push({
        id: `conn-${fromLeg.id}-${toLeg.id}`,
        journeyId,
        tripId: fromLeg.tripId,
        fromLeg,
        toLeg,
        layoverMinutes,
        layoverLabel: formatLayoverDuration(layoverMinutes),
        kind: 'same_airport',
        severity: layoverMinutes < safeBufferMins ? 'attention' : 'info',
        explanation: `${formatLayoverDuration(layoverMinutes)} at ${arrCode}. ${shortWarning}${tzNote}`
      });
    }
  });

  return results;
}

export interface MultimodalMovementItem {
  id: string;
  kind: 'flight' | 'transport';
  tripId: string;
  tripName: string;
  operator: string;
  title: string;
  origin: string;
  destination: string;
  departureDate: string;
  departureTime: string;
  arrivalDate: string;
  arrivalTime: string;
  reference: string;
  status: string;
  travellerIds: string[];
  modeLabel: string;
}

export function buildMultimodalMovements(
  flights: FlightSegment[],
  transports: TransportSegment[],
  trips: Trip[]
): MultimodalMovementItem[] {
  const tripNames = new Map(trips.map(t => [t.id, t.name]));
  const combined: MultimodalMovementItem[] = [
    ...flights.map(f => ({
      id: f.id,
      kind: 'flight' as const,
      tripId: f.tripId,
      tripName: tripNames.get(f.tripId) || 'Unassigned Trip',
      operator: f.airline,
      title: `${f.airline} ${f.flightNumber}`,
      origin: `${f.departureAirportCode || f.departureAirport}${f.departureTerminal ? ` T${f.departureTerminal}` : ''}`,
      destination: `${f.arrivalAirportCode || f.arrivalAirport}${f.arrivalTerminal ? ` T${f.arrivalTerminal}` : ''}`,
      departureDate: f.departureDate,
      departureTime: f.departureTime || '00:00',
      arrivalDate: f.arrivalDate || f.departureDate,
      arrivalTime: f.arrivalTime || '00:00',
      reference: f.bookingReference,
      status: f.status,
      travellerIds: f.travellerIds || [],
      modeLabel: 'Flight'
    })),
    ...transports.map(t => ({
      id: t.id,
      kind: 'transport' as const,
      tripId: t.tripId,
      tripName: tripNames.get(t.tripId) || 'Unassigned Trip',
      operator: t.operator,
      title: `${t.operator}${t.route ? ` · ${t.route}` : ''}`,
      origin: t.departurePoint,
      destination: t.arrivalPoint,
      departureDate: t.departureDate,
      departureTime: t.departureTime || '00:00',
      arrivalDate: t.arrivalDate || t.departureDate,
      arrivalTime: t.arrivalTime || '00:00',
      reference: t.ticketReference || '—',
      status: t.status,
      travellerIds: t.travellerIds || [],
      modeLabel: t.mode.replace(/_/g, ' ')
    }))
  ];

  return combined.sort((a, b) =>
    `${a.departureDate} ${a.departureTime}`.localeCompare(`${b.departureDate} ${b.departureTime}`)
  );
}
