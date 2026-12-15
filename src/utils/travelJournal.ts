import type { AppState, JournalEntry, MediaAsset, Trip } from '../types.ts';
import type { DashNavTab } from './uiPrefs.ts';
import { budgetCountedTotal, fmt, tripDuration } from './helpers.ts';

export type MemoryItemKind =
  | 'journal_entry'
  | 'completed_trip'
  | 'photo'
  | 'visited_place'
  | 'destination_milestone';

export interface MemoryTimelineItem {
  id: string;
  kind: MemoryItemKind;
  date: string;
  title: string;
  subtitle: string;
  excerpt?: string;
  tripId?: string | null;
  tripName?: string;
  destinationId?: string | null;
  destinationLabel?: string;
  photoIds: string[];
  favourite?: boolean;
  rating?: number | null;
  targetDashTab?: DashNavTab;
  targetTripTab?: string;
  sourceId: string;
}

/**
 * Unified chronological Memory Timeline connecting completed trips, journal entries,
 * standalone photographs, visited places, and saved destination milestones.
 */
export function buildMemoryTimeline(state: AppState): MemoryTimelineItem[] {
  const items: MemoryTimelineItem[] = [];
  const tripMap = new Map((state.trips || []).map(t => [t.id, t]));
  const destMap = new Map((state.destinations || []).map(d => [d.id, d]));
  const linkedPhotoIds = new Set<string>();

  // 1. Journal Entries
  (state.journalEntries || []).forEach(entry => {
    const trip = entry.tripId ? tripMap.get(entry.tripId) : undefined;
    const dest = entry.destinationId ? destMap.get(entry.destinationId) : undefined;
    (entry.photoIds || []).forEach(pid => linkedPhotoIds.add(pid));
    items.push({
      id: `mem-jrn-${entry.id}`,
      kind: 'journal_entry',
      date: entry.date || new Date(entry.createdAt).toISOString().slice(0, 10),
      title: entry.title,
      subtitle: [
        entry.status === 'draft' ? 'Draft Entry' : 'Journal Entry',
        trip?.name || '',
        dest?.name || entry.destinationLabel || ''
      ]
        .filter(Boolean)
        .join(' · '),
      excerpt: entry.body.slice(0, 220),
      tripId: entry.tripId || null,
      tripName: trip?.name,
      destinationId: entry.destinationId || null,
      destinationLabel: dest?.name || entry.destinationLabel,
      photoIds: entry.photoIds || [],
      favourite: entry.favourite,
      rating: entry.rating ?? null,
      targetDashTab: 'journal',
      sourceId: entry.id
    });
  });

  // 2. Completed Trips & Visited Places
  (state.trips || []).forEach(trip => {
    if (trip.status === 'completed' || (trip.isArchived && trip.completedAt)) {
      const tripPhotos = (state.mediaAssets || []).filter(m => m.tripId === trip.id).map(m => m.id);
      const visitedCount = (trip.planItems || []).filter(p => p.visited).length;
      const dur = tripDuration(trip);
      items.push({
        id: `mem-trip-${trip.id}`,
        kind: 'completed_trip',
        date: trip.startDate || `${trip.year}-01-01`,
        title: trip.name,
        subtitle: [
          'Completed Journey',
          trip.country || '',
          dur ? `${dur} day${dur === 1 ? '' : 's'}` : '',
          visitedCount > 0 ? `${visitedCount} visited place${visitedCount === 1 ? '' : 's'}` : ''
        ]
          .filter(Boolean)
          .join(' · '),
        excerpt: trip.archiveRetrospective || trip.tripNotes?.entries?.[0]?.text || undefined,
        tripId: trip.id,
        tripName: trip.name,
        destinationLabel: trip.country || undefined,
        photoIds: tripPhotos.slice(0, 4),
        targetTripTab: 'posttrip',
        sourceId: trip.id
      });
    }

    (trip.planItems || [])
      .filter(p => p.visited)
      .forEach(p => {
        items.push({
          id: `mem-vis-${trip.id}-${p.id}`,
          kind: 'visited_place',
          date: p.date || trip.startDate || `${trip.year}-01-01`,
          title: p.name,
          subtitle: `Visited (${p.sheet}) · ${trip.name}${p.location ? ` · ${p.location}` : ''}`,
          excerpt: p.actualNotes || p.notes || undefined,
          tripId: trip.id,
          tripName: trip.name,
          destinationLabel: trip.country || undefined,
          photoIds: [],
          rating: p.actualRating ?? p.priority ?? null,
          targetTripTab: 'posttrip',
          sourceId: p.id
        });
      });
  });

  // 3. Standalone Media Assets not already attached to a journal entry
  (state.mediaAssets || []).forEach(media => {
    if (linkedPhotoIds.has(media.id)) return;
    const trip = media.tripId ? tripMap.get(media.tripId) : undefined;
    const dest = media.destinationId ? destMap.get(media.destinationId) : undefined;
    items.push({
      id: `mem-photo-${media.id}`,
      kind: 'photo',
      date: media.takenDate || trip?.startDate || new Date(media.createdAt).toISOString().slice(0, 10),
      title: media.caption || media.fileName,
      subtitle: ['Photograph', trip?.name || '', dest?.name || ''].filter(Boolean).join(' · '),
      tripId: media.tripId || null,
      tripName: trip?.name,
      destinationId: media.destinationId || null,
      destinationLabel: dest?.name,
      photoIds: [media.id],
      targetDashTab: 'journal',
      sourceId: media.id
    });
  });

  return items.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}

export interface GroundedRetrospective {
  tripId: string;
  tripName: string;
  factualRecord: {
    datesLabel: string;
    durationDays: number | null;
    destination: string;
    visitedPlaces: string[];
    confirmedBookings: string[];
    actualSpendFormatted: string;
    budgetFormatted: string;
    journalTitles: string[];
    photoCount: number;
    photoIds: string[];
  };
  synthesisedNarrative: string;
  groundingDisclosure: string;
  missingDataNotes: string[];
}

/**
 * Generates a strictly grounded Trip Retrospective using ONLY recorded trip facts.
 * Clearly separates factual booking/trip records from synthesised narrative text and
 * never invents experiences, dates, destinations, or events.
 */
export function generateGroundedTripRetrospective(trip: Trip, state: AppState): GroundedRetrospective {
  const durationDays = tripDuration(trip);
  const datesLabel =
    trip.startDate && trip.endDate
      ? `${trip.startDate} to ${trip.endDate}`
      : trip.startDate
      ? `Starting ${trip.startDate}`
      : `Year ${trip.year} (exact dates not recorded)`;
  const destination = trip.country?.trim() || 'Destination country not recorded';

  const visitedPlaces = (trip.planItems || [])
    .filter(p => p.visited)
    .map(p => (p.location ? `${p.name} (${p.location})` : p.name));

  const confirmedBookings = [
    ...(state.flightSegments || [])
      .filter(f => f.tripId === trip.id && f.status !== 'cancelled')
      .map(f => `${f.airline} ${f.flightNumber} (${f.departureAirportCode} → ${f.arrivalAirportCode})`),
    ...(state.reservations || [])
      .filter(r => r.tripId === trip.id && r.status !== 'cancelled')
      .map(r => `${r.supplier}${r.startDate ? ` (${r.startDate})` : ''}`)
  ];

  const actualSpend = budgetCountedTotal(trip);
  const actualSpendFormatted = fmt(actualSpend);
  const budgetFormatted = fmt(Number(trip.budget || 0));

  const tripJournals: JournalEntry[] = (state.journalEntries || []).filter(j => j.tripId === trip.id);
  const tripPhotos: MediaAsset[] = (state.mediaAssets || []).filter(m => m.tripId === trip.id);
  const tripNoteSnippets = (trip.tripNotes?.entries || []).map(e => e.text.trim()).filter(Boolean);

  const missingDataNotes: string[] = [];
  if (!trip.startDate || !trip.endDate) missingDataNotes.push('Exact start/end dates are not recorded.');
  if (visitedPlaces.length === 0) missingDataNotes.push('No plan items are marked as visited.');
  if (confirmedBookings.length === 0) missingDataNotes.push('No confirmed bookings or flight segments are linked to this trip yet.');
  if (tripJournals.length === 0 && tripNoteSnippets.length === 0) missingDataNotes.push('No journal entries or trip notes were recorded yet.');
  if (tripPhotos.length === 0) missingDataNotes.push('No photographs are linked to this trip yet.');

  const paragraphs: string[] = [];
  paragraphs.push(
    `${trip.name} (${datesLabel}${durationDays ? `, ${durationDays} day${durationDays === 1 ? '' : 's'}` : ''}) focused on ${destination}.`
  );

  if (visitedPlaces.length > 0) {
    paragraphs.push(
      `Recorded visited highlights included ${visitedPlaces.slice(0, 6).join(', ')}${visitedPlaces.length > 6 ? `, plus ${visitedPlaces.length - 6} additional place(s)` : ''}.`
    );
  }

  if (confirmedBookings.length > 0) {
    paragraphs.push(
      `Key recorded travel arrangements covered ${confirmedBookings.slice(0, 4).join('; ')}.`
    );
  }

  if (actualSpend > 0 || Number(trip.budget || 0) > 0) {
    paragraphs.push(
      `Recorded expenditure totalled ${actualSpendFormatted} against a trip budget of ${budgetFormatted}.`
    );
  }

  if (tripJournals.length > 0) {
    paragraphs.push(
      `Personal reflections were captured across ${tripJournals.length} journal entr${tripJournals.length === 1 ? 'y' : 'ies'}: ${tripJournals.map(j => `"${j.title}"`).join(', ')}.`
    );
  } else if (tripNoteSnippets.length > 0) {
    paragraphs.push(`Field note recorded: "${tripNoteSnippets[0].slice(0, 180)}".`);
  }

  return {
    tripId: trip.id,
    tripName: trip.name,
    factualRecord: {
      datesLabel,
      durationDays,
      destination,
      visitedPlaces,
      confirmedBookings,
      actualSpendFormatted,
      budgetFormatted,
      journalTitles: tripJournals.map(j => j.title),
      photoCount: tripPhotos.length,
      photoIds: tripPhotos.map(p => p.id)
    },
    synthesisedNarrative: paragraphs.join('\n\n'),
    groundingDisclosure:
      'Generated locally from your saved trip records at £0 cost. This draft is clearly separated from factual booking records and never invents unrecorded dates, venues, or events.',
    missingDataNotes
  };
}
