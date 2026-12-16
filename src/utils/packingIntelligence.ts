import type {
  AppState,
  PackingItem,
  PackingTemplate,
  PreparationStage,
  Trip
} from '../types.ts';
import { diffCalendarDays } from './dateSafety.ts';
import { uid } from './helpers.ts';

export const PREPARATION_STAGES: {
  id: PreparationStage;
  label: string;
  description: string;
}[] = [
  {
    id: 'before_departure',
    label: 'Before Departure',
    description: 'Passports, visas, insurance, bookings, currency, and packing list'
  },
  {
    id: 'departure_day',
    label: 'Departure Day',
    description: 'Check-in, bag checks, boarding passes, home security, and airport/station transit'
  },
  {
    id: 'during_travel',
    label: 'During Travel',
    description: 'Connections, in-transit documents, local SIM/roaming, and transfers'
  },
  {
    id: 'arrival',
    label: 'Arrival',
    description: 'Immigration forms, baggage reclaim, transfer pickup, and accommodation check-in'
  },
  {
    id: 'return_journey',
    label: 'Return Journey',
    description: 'Hotel check-out, return check-in, tax refund/customs declarations, and transit'
  },
  {
    id: 'after_return',
    label: 'After Returning Home',
    description: 'Expense reconciliation, travel notes/memories, laundry, and loyalty credit checks'
  }
];

export interface PackingSuggestionResult {
  suggestions: PackingItem[];
  basisSummary: string[];
  weatherNotice: string;
}

/**
 * Generates contextual packing suggestions from saved trip duration, destination,
 * planned activities, reservations, and traveller profiles.
 * - Every suggestion is tagged `isSuggested: true` and `packed: false`.
 * - Never duplicates items already present in trip.packingList.
 * - Honest about weather: local-first £0 build does not call live weather APIs.
 */
export function generatePackingSuggestions(
  trip: Trip,
  state: AppState
): PackingSuggestionResult {
  const existingNames = new Set((trip.packingList || []).map(i => i.name.trim().toLowerCase()));
  const basisSummary: string[] = [];
  const candidates: { category: string; name: string; qty: number; reason: string; stage?: PreparationStage }[] = [];

  const daysDiff = trip.startDate && trip.endDate ? diffCalendarDays(trip.endDate, trip.startDate) : null;
  const durationDays = daysDiff != null && daysDiff >= 0 ? Math.min(30, Math.max(1, daysDiff + 1)) : 5;
  basisSummary.push(
    daysDiff != null ? `Trip duration: ${durationDays} day(s)` : 'Duration not set (defaulting baseline to 5 days)'
  );

  // Core clothing & footwear scaled by duration
  candidates.push(
    { category: 'Clothing', name: 'Underwear', qty: Math.min(14, durationDays + 1), reason: `Scaled for ${durationDays}-day trip`, stage: 'before_departure' },
    { category: 'Clothing', name: 'Socks', qty: Math.min(14, durationDays + 1), reason: `Scaled for ${durationDays}-day trip`, stage: 'before_departure' },
    { category: 'Clothing', name: 'Daytime tops / shirts', qty: Math.min(10, Math.ceil(durationDays * 0.85)), reason: `Scaled for ${durationDays}-day trip`, stage: 'before_departure' },
    { category: 'Clothing', name: 'Trousers / bottoms', qty: Math.min(5, Math.max(2, Math.ceil(durationDays / 3))), reason: `Scaled for ${durationDays}-day trip`, stage: 'before_departure' },
    { category: 'Clothing', name: 'Sleepwear', qty: 1, reason: 'Overnight stay essential', stage: 'before_departure' },
    { category: 'Footwear', name: 'Comfortable walking shoes', qty: 1, reason: 'General travel footwear', stage: 'before_departure' },
    { category: 'Toiletries', name: 'Toothbrush & toothpaste', qty: 1, reason: 'Daily essentials', stage: 'before_departure' },
    { category: 'Toiletries', name: 'Deodorant & skincare basics', qty: 1, reason: 'Daily essentials', stage: 'before_departure' },
    { category: 'Electronics', name: 'Smartphone & headphones', qty: 1, reason: 'Navigation, tickets & transit', stage: 'departure_day' },
    { category: 'Chargers & Adapters', name: 'Phone charger & cable', qty: 1, reason: 'Core electronics power', stage: 'departure_day' },
    { category: 'Chargers & Adapters', name: 'Portable power bank', qty: 1, reason: 'Useful for long travel days', stage: 'departure_day' },
    { category: 'Health', name: 'Personal medication & basic painkillers', qty: 1, reason: 'Health preparedness', stage: 'before_departure' }
  );

  // International destination / flights detection
  const tripFlights = (state.flightSegments || []).filter(f => f.tripId === trip.id && f.status !== 'cancelled');
  const tripReservations = (state.reservations || []).filter(r => r.tripId === trip.id && r.status !== 'cancelled');
  const isInternational = Boolean(trip.country && trip.country.toLowerCase() !== 'united kingdom');

  if (isInternational || tripFlights.length > 0) {
    basisSummary.push(
      isInternational ? `Destination: ${trip.country}` : `${tripFlights.length} flight leg(s) recorded`
    );
    candidates.push(
      { category: 'Documents', name: 'Passport', qty: 1, reason: isInternational ? `International travel to ${trip.country}` : 'Flight travel', stage: 'departure_day' },
      { category: 'Documents', name: 'Travel insurance confirmation & emergency number', qty: 1, reason: 'International travel protection', stage: 'before_departure' },
      { category: 'Chargers & Adapters', name: `Travel plug adapter${trip.country ? ` (${trip.country})` : ''}`, qty: 1, reason: isInternational ? `Outlet compatibility for ${trip.country}` : 'Multi-region charging', stage: 'before_departure' },
      { category: 'Accessories', name: 'Passport wallet / document sleeve', qty: 1, reason: 'Quick access at check-in and immigration', stage: 'departure_day' }
    );
  }

  // Activity keyword heuristics from saved planItems & research
  const planText = (trip.planItems || [])
    .filter(p => p.status !== 'cancelled')
    .map(p => `${p.sheet} ${p.name} ${p.notes || ''}`.toLowerCase())
    .join(' ');

  if (/(restaurant|fine dining|sushi|michelin|opera|theatre|cocktail|bar|gala)/.test(planText)) {
    basisSummary.push('Planned evening dining / cultural venues');
    candidates.push(
      { category: 'Clothing', name: 'Smart evening attire', qty: 1, reason: 'Matched planned dining/evening activities', stage: 'before_departure' },
      { category: 'Footwear', name: 'Smart dress shoes', qty: 1, reason: 'Matched planned dining/evening activities', stage: 'before_departure' }
    );
  }

  if (/(beach|swim|pool|spa|island|coast|snorkel|maldives|santorini|ibiza|amalfi|bali|hawaii)/.test(`${planText} ${(trip.name || '').toLowerCase()} ${(trip.country || '').toLowerCase()}`)) {
    basisSummary.push('Coastal / water / spa itinerary hints');
    candidates.push(
      { category: 'Clothing', name: 'Swimwear', qty: 2, reason: 'Matched coastal/spa activity or destination', stage: 'before_departure' },
      { category: 'Accessories', name: 'Sunglasses', qty: 1, reason: 'Outdoor sun protection', stage: 'before_departure' },
      { category: 'Toiletries', name: 'Sunscreen (SPF 30+)', qty: 1, reason: 'Outdoor sun protection', stage: 'before_departure' }
    );
  }

  if (/(hike|trek|mountain|trail|alps|ski|snow|iceland|norway|switzerland|banff|chamonix)/.test(`${planText} ${(trip.name || '').toLowerCase()} ${(trip.country || '').toLowerCase()}`)) {
    basisSummary.push('Outdoor / mountain itinerary hints');
    candidates.push(
      { category: 'Activity Equipment', name: 'Daypack & refillable water bottle', qty: 1, reason: 'Matched outdoor/hiking itinerary cues', stage: 'before_departure' },
      { category: 'Clothing', name: 'Weatherproof outer shell / warm layer', qty: 1, reason: 'Matched mountain/outdoor cues', stage: 'before_departure' }
    );
  }

  // Car hire / driving detection
  const hasCarHire = (state.transportSegments || []).some(t => t.tripId === trip.id && t.mode === 'car_hire');
  if (hasCarHire) {
    basisSummary.push('Car hire transport recorded');
    candidates.push(
      { category: 'Documents', name: 'Driving licence & International Driving Permit (if required)', qty: 1, reason: 'Car hire booking recorded', stage: 'before_departure' },
      { category: 'Chargers & Adapters', name: 'Car phone mount & USB charger', qty: 1, reason: 'Car hire navigation', stage: 'before_departure' }
    );
  }

  // Accommodation check
  const hasHotel = tripReservations.some(r => r.category === 'accommodation');
  if (hasHotel) {
    basisSummary.push('Hotel/lodging reservation recorded');
    candidates.push({
      category: 'Documents',
      name: 'Accommodation confirmation & address copy',
      qty: 1,
      reason: 'Recorded lodging reservation',
      stage: 'arrival'
    });
  }

  // Traveller profile accessibility / notes awareness
  const assignedTravellers = (state.travellers || []).filter(t => (trip.travellerIds || []).includes(t.id));
  if (assignedTravellers.some(t => t.accessibilityNotes?.trim() || t.mealPreference?.trim())) {
    basisSummary.push('Traveller profile accessibility/dietary preferences noted');
    candidates.push({
      category: 'Health',
      name: 'Accessibility / dietary support items & documentation',
      qty: 1,
      reason: 'Traveller profile notes accessibility or dietary preferences',
      stage: 'before_departure'
    });
  }

  const defaultQty = Math.max(1, Number(state.settings?.packingDefaultQuantity || 1));
  // Filter out duplicates against existing list and within candidates
  const seen = new Set(existingNames);
  const suggestions: PackingItem[] = [];
  for (const c of candidates) {
    const key = c.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push({
      id: uid('pack'),
      category: c.category,
      name: c.name,
      qty: Math.max(c.qty, defaultQty),
      packed: false, // NEVER auto-assume packed
      isSuggested: true,
      suggestionReason: c.reason,
      stage: c.stage || 'before_departure'
    });
  }

  const tempUnit = state.settings?.packingTempUnit === 'F' ? '°F' : '°C';
  const showWeather = state.settings?.packingIncludeWeatherGuidance !== false;

  return {
    suggestions,
    basisSummary,
    weatherNotice: showWeather
      ? `Live weather forecasts are not fetched in local-first £0 mode. Check destination forecast (${tempUnit}) 5–7 days prior to departure before finalising seasonal layers.`
      : ''
  };
}

/**
 * Copies packing items from sourceTrip into targetTrip without mutating sourceTrip.
 * Resets packed status to false and assigns fresh IDs.
 */
export function clonePackingListToTrip(sourceTrip: Trip, targetTrip: Trip): PackingItem[] {
  const existing = new Set((targetTrip.packingList || []).map(i => i.name.trim().toLowerCase()));
  const clones: PackingItem[] = (sourceTrip.packingList || [])
    .filter(item => !existing.has(item.name.trim().toLowerCase()))
    .map(item => ({
      id: uid('pack'),
      category: item.category,
      name: item.name,
      qty: item.qty,
      packed: false,
      notes: item.notes,
      brandOrNote: item.brandOrNote,
      stage: item.stage || 'before_departure',
      isSuggested: false
    }));
  return [...(targetTrip.packingList || []), ...clones];
}

/**
 * Applies a saved PackingTemplate into targetTrip without mutating the template
 * and without duplicating already-present item names.
 */
export function applyTemplateToTrip(template: PackingTemplate, targetTrip: Trip): PackingItem[] {
  const existing = new Set((targetTrip.packingList || []).map(i => i.name.trim().toLowerCase()));
  const additions: PackingItem[] = (template.items || [])
    .filter(item => !existing.has(item.name.trim().toLowerCase()))
    .map(item => ({
      id: uid('pack'),
      category: item.category,
      name: item.name,
      qty: Math.max(1, Number(item.qty) || 1),
      packed: false,
      notes: item.notes,
      isSuggested: false,
      stage: 'before_departure'
    }));
  return [...(targetTrip.packingList || []), ...additions];
}

export function createTemplateFromTrip(trip: Trip, name: string, description?: string): PackingTemplate {
  const now = Date.now();
  return {
    id: uid('ptpl'),
    name: name.trim() || `${trip.name} Template`,
    description: description?.trim() || `Saved from ${trip.name} (${trip.packingList.length} items)`,
    items: (trip.packingList || []).map(item => ({
      category: item.category,
      name: item.name,
      qty: item.qty,
      notes: item.notes || item.brandOrNote
    })),
    createdAt: now,
    updatedAt: now
  };
}
