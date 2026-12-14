import { CITY_TO_COUNTRY } from '../types.ts';
import type {
  AppState,
  DestinationClassification,
  DestinationProfile,
  JournalEntry,
  MediaAsset,
  Trip
} from '../types.ts';
import { tripDuration, uid } from './helpers.ts';

export interface GeoCoord {
  lat: number;
  lng: number;
  region: string;
}

/**
 * Offline built-in coordinate & region gazetteer so Travel Atlas maps and geographic
 * statistics remain 100% functional at £0 cost even when Google Maps is unavailable.
 */
export const WORLD_COORDS: Record<string, GeoCoord> = {
  // Cities
  london: { lat: 51.5074, lng: -0.1278, region: 'Europe' },
  edinburgh: { lat: 55.9533, lng: -3.1883, region: 'Europe' },
  manchester: { lat: 53.4808, lng: -2.2426, region: 'Europe' },
  paris: { lat: 48.8566, lng: 2.3522, region: 'Europe' },
  nice: { lat: 43.7102, lng: 7.262, region: 'Europe' },
  lyon: { lat: 45.764, lng: 4.8357, region: 'Europe' },
  bordeaux: { lat: 44.8378, lng: -0.5792, region: 'Europe' },
  bruges: { lat: 51.2093, lng: 3.2247, region: 'Europe' },
  brussels: { lat: 50.8503, lng: 4.3517, region: 'Europe' },
  amsterdam: { lat: 52.3676, lng: 4.9041, region: 'Europe' },
  rome: { lat: 41.9028, lng: 12.4964, region: 'Europe' },
  venice: { lat: 45.4408, lng: 12.3155, region: 'Europe' },
  florence: { lat: 43.7696, lng: 11.2558, region: 'Europe' },
  milan: { lat: 45.4642, lng: 9.19, region: 'Europe' },
  naples: { lat: 40.8518, lng: 14.2681, region: 'Europe' },
  barcelona: { lat: 41.3879, lng: 2.1699, region: 'Europe' },
  madrid: { lat: 40.4168, lng: -3.7038, region: 'Europe' },
  seville: { lat: 37.3891, lng: -5.9845, region: 'Europe' },
  lisbon: { lat: 38.7223, lng: -9.1393, region: 'Europe' },
  porto: { lat: 41.1579, lng: -8.6291, region: 'Europe' },
  berlin: { lat: 52.52, lng: 13.405, region: 'Europe' },
  munich: { lat: 48.1351, lng: 11.582, region: 'Europe' },
  vienna: { lat: 48.2082, lng: 16.3738, region: 'Europe' },
  zurich: { lat: 47.3769, lng: 8.5417, region: 'Europe' },
  geneva: { lat: 46.2044, lng: 6.1432, region: 'Europe' },
  prague: { lat: 50.0755, lng: 14.4378, region: 'Europe' },
  budapest: { lat: 47.4979, lng: 19.0402, region: 'Europe' },
  dublin: { lat: 53.3498, lng: -6.2603, region: 'Europe' },
  reykjavik: { lat: 64.1466, lng: -21.9426, region: 'Europe' },
  copenhagen: { lat: 55.6761, lng: 12.5683, region: 'Europe' },
  stockholm: { lat: 59.3293, lng: 18.0686, region: 'Europe' },
  oslo: { lat: 59.9139, lng: 10.7522, region: 'Europe' },
  athens: { lat: 37.9838, lng: 23.7275, region: 'Europe' },
  santorini: { lat: 36.3932, lng: 25.4615, region: 'Europe' },
  dubrovnik: { lat: 42.6507, lng: 18.0944, region: 'Europe' },
  istanbul: { lat: 41.0082, lng: 28.9784, region: 'Europe' },
  tokyo: { lat: 35.6762, lng: 139.6503, region: 'Asia' },
  kyoto: { lat: 35.0116, lng: 135.7681, region: 'Asia' },
  osaka: { lat: 34.6937, lng: 135.5023, region: 'Asia' },
  seoul: { lat: 37.5665, lng: 126.978, region: 'Asia' },
  singapore: { lat: 1.3521, lng: 103.8198, region: 'Asia' },
  'hong kong': { lat: 22.3193, lng: 114.1694, region: 'Asia' },
  bangkok: { lat: 13.7563, lng: 100.5018, region: 'Asia' },
  bali: { lat: -8.3405, lng: 115.092, region: 'Asia' },
  hanoi: { lat: 21.0278, lng: 105.8342, region: 'Asia' },
  dubai: { lat: 25.2048, lng: 55.2708, region: 'Middle East' },
  doha: { lat: 25.2854, lng: 51.531, region: 'Middle East' },
  'new york': { lat: 40.7128, lng: -74.006, region: 'North America' },
  chicago: { lat: 41.8781, lng: -87.6298, region: 'North America' },
  'los angeles': { lat: 34.0522, lng: -118.2437, region: 'North America' },
  'san francisco': { lat: 37.7749, lng: -122.4194, region: 'North America' },
  miami: { lat: 25.7617, lng: -80.1918, region: 'North America' },
  boston: { lat: 42.3601, lng: -71.0589, region: 'North America' },
  toronto: { lat: 43.6532, lng: -79.3832, region: 'North America' },
  vancouver: { lat: 49.2827, lng: -123.1207, region: 'North America' },
  'mexico city': { lat: 19.4326, lng: -99.1332, region: 'North America' },
  'rio de janeiro': { lat: -22.9068, lng: -43.1729, region: 'South America' },
  'buenos aires': { lat: -34.6037, lng: -58.3816, region: 'South America' },
  lima: { lat: -12.0464, lng: -77.0428, region: 'South America' },
  'cape town': { lat: -33.9249, lng: 18.4241, region: 'Africa' },
  marrakech: { lat: 31.6295, lng: -7.9811, region: 'Africa' },
  cairo: { lat: 30.0444, lng: 31.2357, region: 'Africa' },
  sydney: { lat: -33.8688, lng: 151.2093, region: 'Oceania' },
  melbourne: { lat: -37.8136, lng: 144.9631, region: 'Oceania' },
  auckland: { lat: -36.8485, lng: 174.7633, region: 'Oceania' },

  // Countries (centroids)
  'united kingdom': { lat: 54.0, lng: -2.5, region: 'Europe' },
  france: { lat: 46.6, lng: 2.2, region: 'Europe' },
  italy: { lat: 42.8, lng: 12.6, region: 'Europe' },
  spain: { lat: 40.4, lng: -3.7, region: 'Europe' },
  portugal: { lat: 39.4, lng: -8.2, region: 'Europe' },
  belgium: { lat: 50.85, lng: 4.35, region: 'Europe' },
  netherlands: { lat: 52.1, lng: 5.3, region: 'Europe' },
  germany: { lat: 51.1, lng: 10.4, region: 'Europe' },
  switzerland: { lat: 46.8, lng: 8.2, region: 'Europe' },
  austria: { lat: 47.5, lng: 14.5, region: 'Europe' },
  greece: { lat: 39.0, lng: 22.0, region: 'Europe' },
  ireland: { lat: 53.4, lng: -8.2, region: 'Europe' },
  iceland: { lat: 64.9, lng: -19.0, region: 'Europe' },
  norway: { lat: 60.5, lng: 8.5, region: 'Europe' },
  sweden: { lat: 60.1, lng: 18.6, region: 'Europe' },
  denmark: { lat: 56.2, lng: 9.5, region: 'Europe' },
  finland: { lat: 61.9, lng: 25.7, region: 'Europe' },
  croatia: { lat: 45.1, lng: 15.2, region: 'Europe' },
  czechia: { lat: 49.8, lng: 15.5, region: 'Europe' },
  hungary: { lat: 47.1, lng: 19.5, region: 'Europe' },
  poland: { lat: 51.9, lng: 19.1, region: 'Europe' },
  turkey: { lat: 39.0, lng: 35.2, region: 'Europe' },
  japan: { lat: 36.2, lng: 138.2, region: 'Asia' },
  'south korea': { lat: 35.9, lng: 127.7, region: 'Asia' },
  thailand: { lat: 15.8, lng: 100.9, region: 'Asia' },
  vietnam: { lat: 14.0, lng: 108.2, region: 'Asia' },
  indonesia: { lat: -2.5, lng: 118.0, region: 'Asia' },
  india: { lat: 20.6, lng: 78.9, region: 'Asia' },
  china: { lat: 35.8, lng: 104.2, region: 'Asia' },
  malaysia: { lat: 4.2, lng: 101.9, region: 'Asia' },
  'united arab emirates': { lat: 23.4, lng: 53.8, region: 'Middle East' },
  jordan: { lat: 30.6, lng: 36.2, region: 'Middle East' },
  'united states': { lat: 39.8, lng: -98.6, region: 'North America' },
  canada: { lat: 56.1, lng: -106.3, region: 'North America' },
  mexico: { lat: 23.6, lng: -102.5, region: 'North America' },
  brazil: { lat: -14.2, lng: -51.9, region: 'South America' },
  argentina: { lat: -38.4, lng: -63.6, region: 'South America' },
  peru: { lat: -9.2, lng: -75.0, region: 'South America' },
  chile: { lat: -35.6, lng: -71.5, region: 'South America' },
  'south africa': { lat: -30.5, lng: 22.9, region: 'Africa' },
  morocco: { lat: 31.8, lng: -7.1, region: 'Africa' },
  egypt: { lat: 26.8, lng: 30.8, region: 'Africa' },
  kenya: { lat: -0.02, lng: 37.9, region: 'Africa' },
  australia: { lat: -25.3, lng: 133.8, region: 'Oceania' },
  'new zealand': { lat: -40.9, lng: 174.9, region: 'Oceania' }
};

export function normalizeDestinationKey(country: string, city?: string): string {
  const c = (country || '').trim().toLowerCase();
  const ci = (city || '').trim().toLowerCase();
  return ci ? `${c}::${ci}` : `${c}::`;
}

export function inferCityFromTripName(tripName: string): string | undefined {
  const lower = (tripName || '').toLowerCase();
  const sortedCities = Object.keys(CITY_TO_COUNTRY).sort((a, b) => b.length - a.length);
  for (const city of sortedCities) {
    if (lower.includes(city)) {
      return city
        .split(' ')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
    }
  }
  return undefined;
}

export function resolveDestinationCoords(
  country: string,
  city?: string,
  savedLat?: number | null,
  savedLng?: number | null,
  tripPlanCoords?: { lat: number; lng: number } | null
): { lat: number | null; lng: number | null; region: string } {
  const cityKey = (city || '').trim().toLowerCase();
  const countryKey = (country || '').trim().toLowerCase();
  const region =
    WORLD_COORDS[cityKey]?.region ||
    WORLD_COORDS[countryKey]?.region ||
    'Unspecified';

  if (savedLat != null && savedLng != null && Number.isFinite(savedLat) && Number.isFinite(savedLng)) {
    return { lat: savedLat, lng: savedLng, region };
  }
  if (tripPlanCoords && Number.isFinite(tripPlanCoords.lat) && Number.isFinite(tripPlanCoords.lng)) {
    return { lat: tripPlanCoords.lat, lng: tripPlanCoords.lng, region };
  }
  if (cityKey && WORLD_COORDS[cityKey]) {
    return { lat: WORLD_COORDS[cityKey].lat, lng: WORLD_COORDS[cityKey].lng, region };
  }
  if (countryKey && WORLD_COORDS[countryKey]) {
    return { lat: WORLD_COORDS[countryKey].lat, lng: WORLD_COORDS[countryKey].lng, region };
  }
  return { lat: null, lng: null, region };
}

export interface AtlasDestinationNode {
  key: string;
  profileId: string | null;
  profile: DestinationProfile | null;
  name: string;
  city?: string;
  country: string;
  region: string;
  lat: number | null;
  lng: number | null;
  /** Strictly derived: planned trips are NEVER classified as 'visited' */
  classification: DestinationClassification;
  favourite: boolean;
  rating: number | null;
  notes: string;
  observations: string;
  savedPlacesCount: number;
  trips: Trip[];
  completedTrips: Trip[];
  upcomingTrips: Trip[];
  journalEntries: JournalEntry[];
  photos: MediaAsset[];
  visitCount: number;
  lastVisitedYear: number | null;
  nextPlannedDate: string | null;
}

export interface TravelAtlasStatistics {
  countriesVisited: number;
  citiesVisited: number;
  countriesPlannedOrBooked: number;
  destinationsResearched: number;
  tripsCompleted: number;
  tripsUpcoming: number;
  totalRecordedTravelDays: number;
  repeatDestinationsCount: number;
  favouriteDestinationsCount: number;
  mostVisitedCountries: { country: string; completedTrips: number; totalTrips: number }[];
  regionDistribution: { region: string; visitedCount: number; plannedCount: number }[];
  completedTripsMissingDates: number;
  tripsMissingCountry: number;
  incompleteDataNotices: string[];
}

export interface TravelAtlasResult {
  destinations: AtlasDestinationNode[];
  stats: TravelAtlasStatistics;
}

function isTripCompletedForVisit(trip: Trip): boolean {
  if (trip.status === 'completed') return true;
  if (trip.status === 'cancelled' || trip.status === 'upcoming') return false;
  // Archived trips count as visited only if explicitly completed or containing visited plan items
  if (trip.status === 'archived' || trip.isArchived) {
    return Boolean(trip.completedAt) || (trip.planItems || []).some(p => p.visited);
  }
  return false;
}

function tripHasConfirmedBooking(trip: Trip, state: AppState): boolean {
  const hasReservation = (state.reservations || []).some(
    r => r.tripId === trip.id && r.status !== 'cancelled' && (r.status === 'confirmed' || r.status === 'paid')
  );
  const hasFlight = (state.flightSegments || []).some(
    f => f.tripId === trip.id && f.status !== 'cancelled'
  );
  const hasBookedPlan = (trip.planItems || []).some(p => p.status === 'booked');
  return hasReservation || hasFlight || hasBookedPlan;
}

/**
 * Projects all saved DestinationProfiles, Trips, PlanItems, ResearchItems, JournalEntries,
 * and MediaAssets into a unified Travel Atlas without duplicate records.
 * Never represents a planned/upcoming destination as a completed visit.
 */
export function buildTravelAtlas(state: AppState): TravelAtlasResult {
  const nodesByKey = new Map<string, AtlasDestinationNode>();

  const ensureNode = (
    country: string,
    city?: string,
    profile?: DestinationProfile | null,
    fallbackCoords?: { lat: number; lng: number } | null
  ): AtlasDestinationNode => {
    const cleanCountry = (country || '').trim() || 'Unspecified';
    const cleanCity = (city || '').trim() || undefined;
    const key = normalizeDestinationKey(cleanCountry, cleanCity);
    let node = nodesByKey.get(key);
    if (!node) {
      const geo = resolveDestinationCoords(
        cleanCountry,
        cleanCity,
        profile?.lat,
        profile?.lng,
        fallbackCoords
      );
      node = {
        key,
        profileId: profile?.id || null,
        profile: profile || null,
        name: profile?.name || (cleanCity ? `${cleanCity}, ${cleanCountry}` : cleanCountry),
        city: cleanCity,
        country: cleanCountry,
        region: profile?.region || geo.region,
        lat: geo.lat,
        lng: geo.lng,
        classification: profile?.classification === 'visited' ? 'visited' : 'researched',
        favourite: Boolean(profile?.favourite),
        rating: profile?.rating ?? null,
        notes: profile?.notes || '',
        observations: profile?.observations || '',
        savedPlacesCount: profile?.savedPlaces?.length || 0,
        trips: [],
        completedTrips: [],
        upcomingTrips: [],
        journalEntries: [],
        photos: [],
        visitCount: 0,
        lastVisitedYear: null,
        nextPlannedDate: null
      };
      nodesByKey.set(key, node);
    } else if (profile && !node.profile) {
      node.profileId = profile.id;
      node.profile = profile;
      node.name = profile.name || node.name;
      node.favourite = Boolean(profile.favourite);
      node.rating = profile.rating ?? node.rating;
      node.notes = profile.notes || node.notes;
      node.observations = profile.observations || node.observations;
      node.savedPlacesCount = profile.savedPlaces?.length || node.savedPlacesCount;
      if (profile.lat != null && profile.lng != null) {
        node.lat = profile.lat;
        node.lng = profile.lng;
      }
    }
    return node;
  };

  // 1. Seed from persisted DestinationProfiles
  (state.destinations || []).forEach(profile => {
    ensureNode(profile.country, profile.city, profile);
  });

  const tripToNodeKey = new Map<string, string>();
  const tripsMissingCountryList: Trip[] = [];

  // 2. Attach Trips
  (state.trips || []).forEach(trip => {
    if (trip.status === 'cancelled') return;
    const country = (trip.country || '').trim();
    if (!country) {
      tripsMissingCountryList.push(trip);
      return;
    }
    const city = inferCityFromTripName(trip.name);
    const firstCoordItem =
      (trip.planItems || []).find(p => p.lat != null && p.lng != null) ||
      (trip.research || []).find(r => r.lat != null && r.lng != null);
    const fallbackCoords =
      firstCoordItem && firstCoordItem.lat != null && firstCoordItem.lng != null
        ? { lat: Number(firstCoordItem.lat), lng: Number(firstCoordItem.lng) }
        : null;

    // Reuse existing profile if one matches country+city or country-only
    const exactProfile = (state.destinations || []).find(
      d => normalizeDestinationKey(d.country, d.city) === normalizeDestinationKey(country, city)
    );
    const node = ensureNode(country, city, exactProfile || null, fallbackCoords);
    if (!node.trips.some(t => t.id === trip.id)) {
      node.trips.push(trip);
    }
    tripToNodeKey.set(trip.id, node.key);

    if (isTripCompletedForVisit(trip)) {
      node.completedTrips.push(trip);
    } else if (trip.status === 'upcoming' && !trip.isArchived) {
      node.upcomingTrips.push(trip);
    }
  });

  // 3. Attach Journal Entries & Media Assets
  (state.journalEntries || []).forEach(entry => {
    let targetNode: AtlasDestinationNode | undefined;
    if (entry.destinationId) {
      targetNode = [...nodesByKey.values()].find(n => n.profileId === entry.destinationId);
    }
    if (!targetNode && entry.tripId) {
      const k = tripToNodeKey.get(entry.tripId);
      if (k) targetNode = nodesByKey.get(k);
    }
    if (targetNode && !targetNode.journalEntries.some(j => j.id === entry.id)) {
      targetNode.journalEntries.push(entry);
    }
  });

  (state.mediaAssets || []).forEach(media => {
    let targetNode: AtlasDestinationNode | undefined;
    if (media.destinationId) {
      targetNode = [...nodesByKey.values()].find(n => n.profileId === media.destinationId);
    }
    if (!targetNode && media.tripId) {
      const k = tripToNodeKey.get(media.tripId);
      if (k) targetNode = nodesByKey.get(k);
    }
    if (targetNode && !targetNode.photos.some(p => p.id === media.id)) {
      targetNode.photos.push(media);
    }
  });

  // 4. Finalise strict classifications (NEVER mark planned-only trips as visited)
  const nodes = [...nodesByKey.values()].map(node => {
    const hasCompletedTrip = node.completedTrips.length > 0;
    const hasExplicitVisitedPlace = node.trips.some(
      t => t.status !== 'cancelled' && t.status !== 'upcoming' && (t.planItems || []).some(p => p.visited)
    );
    const hasUpcomingBooked = node.upcomingTrips.some(t => tripHasConfirmedBooking(t, state));
    const hasUpcomingPlanned = node.upcomingTrips.length > 0;

    let classification: DestinationClassification;
    if (hasCompletedTrip || hasExplicitVisitedPlace) {
      classification = 'visited';
    } else if (hasUpcomingBooked) {
      classification = 'booked';
    } else if (hasUpcomingPlanned) {
      classification = 'planned';
    } else if (node.profile?.classification === 'visited' && node.trips.length === 0) {
      // Explicit standalone historical visit logged by user directly in Destination Profile
      classification = 'visited';
    } else {
      classification = 'researched';
    }

    const completedYears = node.completedTrips.map(t => t.year).filter(Boolean);
    const upcomingDates = node.upcomingTrips
      .map(t => t.startDate)
      .filter((d): d is string => Boolean(d))
      .sort();

    // Also include profile-attached saved photos
    const profilePhotos = (state.mediaAssets || []).filter(
      m => node.profile?.photoIds?.includes(m.id) && !node.photos.some(p => p.id === m.id)
    );

    const savedPlacesFromTrips = node.trips.reduce(
      (sum, t) => sum + (t.research || []).filter(r => r.status === 'shortlisted').length,
      0
    );

    return {
      ...node,
      classification,
      photos: [...node.photos, ...profilePhotos],
      visitCount: node.completedTrips.length,
      lastVisitedYear: completedYears.length ? Math.max(...completedYears) : null,
      nextPlannedDate: upcomingDates[0] || null,
      savedPlacesCount: (node.profile?.savedPlaces?.length || 0) + savedPlacesFromTrips
    };
  });

  // Sort: Visited first by visitCount, then booked, planned, researched
  const rank: Record<DestinationClassification, number> = {
    visited: 0,
    booked: 1,
    planned: 2,
    researched: 3
  };
  nodes.sort(
    (a, b) =>
      rank[a.classification] - rank[b.classification] ||
      Number(b.favourite) - Number(a.favourite) ||
      b.visitCount - a.visitCount ||
      b.trips.length - a.trips.length ||
      a.name.localeCompare(b.name)
  );

  // 5. Compute honest statistics from recorded trips
  const completedTripsAll = (state.trips || []).filter(isTripCompletedForVisit);
  const upcomingTripsAll = (state.trips || []).filter(t => t.status === 'upcoming' && !t.isArchived);

  const visitedCountrySet = new Set<string>();
  const visitedCitySet = new Set<string>();
  const plannedCountrySet = new Set<string>();

  nodes.forEach(n => {
    if (n.classification === 'visited') {
      if (n.country && n.country !== 'Unspecified') visitedCountrySet.add(n.country);
      if (n.city) visitedCitySet.add(`${n.city}, ${n.country}`);
    } else if (n.classification === 'booked' || n.classification === 'planned') {
      if (n.country && n.country !== 'Unspecified') plannedCountrySet.add(n.country);
    }
  });

  let totalRecordedTravelDays = 0;
  let completedTripsMissingDates = 0;
  completedTripsAll.forEach(t => {
    const dur = tripDuration(t);
    if (dur && dur > 0) {
      totalRecordedTravelDays += dur;
    } else {
      completedTripsMissingDates += 1;
    }
  });

  const countryFreq = new Map<string, { completedTrips: number; totalTrips: number }>();
  (state.trips || [])
    .filter(t => t.status !== 'cancelled' && t.country?.trim())
    .forEach(t => {
      const c = t.country.trim();
      const row = countryFreq.get(c) || { completedTrips: 0, totalTrips: 0 };
      row.totalTrips += 1;
      if (isTripCompletedForVisit(t)) row.completedTrips += 1;
      countryFreq.set(c, row);
    });

  const mostVisitedCountries = [...countryFreq.entries()]
    .map(([country, counts]) => ({ country, ...counts }))
    .sort((a, b) => b.completedTrips - a.completedTrips || b.totalTrips - a.totalTrips || a.country.localeCompare(b.country))
    .slice(0, 8);

  const regionMap = new Map<string, { visitedCount: number; plannedCount: number }>();
  nodes.forEach(n => {
    const r = n.region || 'Unspecified';
    const row = regionMap.get(r) || { visitedCount: 0, plannedCount: 0 };
    if (n.classification === 'visited') row.visitedCount += 1;
    else if (n.classification === 'booked' || n.classification === 'planned') row.plannedCount += 1;
    regionMap.set(r, row);
  });

  const regionDistribution = [...regionMap.entries()]
    .map(([region, counts]) => ({ region, ...counts }))
    .sort((a, b) => b.visitedCount - a.visitedCount || b.plannedCount - a.plannedCount);

  const incompleteDataNotices: string[] = [];
  if (tripsMissingCountryList.length > 0) {
    incompleteDataNotices.push(
      `${tripsMissingCountryList.length} trip(s) have no country recorded and are excluded from country counts.`
    );
  }
  if (completedTripsMissingDates > 0) {
    incompleteDataNotices.push(
      `${completedTripsMissingDates} completed trip(s) have no recorded start/end dates or day counts, so total travel days reflects only dated trips.`
    );
  }
  const missingCoordCount = nodes.filter(n => n.lat == null || n.lng == null).length;
  if (missingCoordCount > 0) {
    incompleteDataNotices.push(
      `${missingCoordCount} destination(s) have no map coordinates yet; edit a destination profile to set coordinates.`
    );
  }

  return {
    destinations: nodes,
    stats: {
      countriesVisited: visitedCountrySet.size,
      citiesVisited: visitedCitySet.size,
      countriesPlannedOrBooked: plannedCountrySet.size,
      destinationsResearched: nodes.filter(n => n.classification === 'researched').length,
      tripsCompleted: completedTripsAll.length,
      tripsUpcoming: upcomingTripsAll.length,
      totalRecordedTravelDays,
      repeatDestinationsCount: nodes.filter(n => n.trips.length >= 2).length,
      favouriteDestinationsCount: nodes.filter(n => n.favourite).length,
      mostVisitedCountries,
      regionDistribution,
      completedTripsMissingDates,
      tripsMissingCountry: tripsMissingCountryList.length,
      incompleteDataNotices
    }
  };
}

/**
 * Creates or updates a DestinationProfile keyed by normalized country+city so destinations
 * are reused cleanly across multiple trips without duplicates.
 */
export function upsertDestinationProfile(
  existing: DestinationProfile[],
  input: Omit<DestinationProfile, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): { list: DestinationProfile[]; saved: DestinationProfile } {
  const now = Date.now();
  const targetKey = normalizeDestinationKey(input.country, input.city);
  const foundIdx = existing.findIndex(
    d => (input.id && d.id === input.id) || normalizeDestinationKey(d.country, d.city) === targetKey
  );

  if (foundIdx >= 0) {
    const prev = existing[foundIdx];
    const updated: DestinationProfile = {
      ...prev,
      ...input,
      id: prev.id,
      createdAt: prev.createdAt,
      updatedAt: now
    };
    const next = existing.slice();
    next[foundIdx] = updated;
    return { list: next, saved: updated };
  }

  const geo = resolveDestinationCoords(input.country, input.city, input.lat, input.lng);
  const created: DestinationProfile = {
    ...input,
    id: input.id || uid('dest'),
    region: input.region || geo.region,
    lat: input.lat ?? geo.lat,
    lng: input.lng ?? geo.lng,
    savedPlaces: input.savedPlaces || [],
    photoIds: input.photoIds || [],
    createdAt: now,
    updatedAt: now
  };
  return { list: [created, ...existing], saved: created };
}
