import type {
  AppState,
  AutomationRule,
  AutomationRuleId,
  ResearchDomain,
  ResearchLibraryItem,
  TravelTaskCategory,
  TravelTaskPriority,
  TravellerPreferences,
  TravellerProfile
} from '../types.ts';
import type { DashNavTab } from './uiPrefs.ts';
import { defaultAutomationRules } from './storage.ts';
import { buildTravelAtlas } from './travelAtlas.ts';
import { buildFinanceIntelligence } from './financeIntelligence.ts';
import { evaluateDocumentExpiry } from './travelWallet.ts';
import { evaluateTripReadiness } from './tripReadinessEngine.ts';
import { diffCalendarDays, formatLocalDateKey } from './dateSafety.ts';
import { analyzeFlightConnections } from './flightTransport.ts';

export const RESEARCH_DOMAIN_LABELS: Record<ResearchDomain, string> = {
  country: 'Countries',
  city: 'Cities',
  region: 'Regions',
  accommodation: 'Accommodation',
  restaurant: 'Restaurants & Dining',
  attraction: 'Attractions & Sights',
  activity: 'Activities & Excursions',
  transport: 'Transport & Logistics',
  shopping: 'Shopping',
  cultural: 'Cultural Experiences',
  logistics: 'Travel Logistics',
  event: 'Events & Performances',
  seasonal: 'Seasonal Considerations'
};

export const RESEARCH_DOMAINS: ResearchDomain[] = [
  'country',
  'city',
  'region',
  'accommodation',
  'restaurant',
  'attraction',
  'activity',
  'transport',
  'shopping',
  'cultural',
  'logistics',
  'event',
  'seasonal'
];

export function emptyTravellerPreferences(): TravellerPreferences {
  return {
    preferredDestinations: [],
    preferredRegions: [],
    interests: [],
    accommodationTypes: [],
    accommodationStandard: '',
    preferredAirlines: [],
    cabinClass: '',
    transportMethods: [],
    diningPreferences: [],
    activityPreferences: [],
    travelPace: '',
    preferredTripDurationDays: null,
    preferredExperiences: [],
    budgetStyle: '',
    dailyBudgetComfort: null,
    accessibilityRequirements: '',
    practicalNotes: ''
  };
}

export function getPrimaryTraveller(state: AppState): TravellerProfile | null {
  const list = state.travellers || [];
  return list.find(t => t.isPrimary) || list[0] || null;
}

export interface ProfileCompleteness {
  scorePct: number;
  completedCount: number;
  totalCount: number;
  missingSections: string[];
  explicitPreferenceCount: number;
}

export function computeProfileCompleteness(profile: TravellerProfile | null): ProfileCompleteness {
  if (!profile) {
    return {
      scorePct: 0,
      completedCount: 0,
      totalCount: 10,
      missingSections: [
        'Identity & legal name',
        'Emergency contact',
        'Preferred destinations/regions',
        'Interests & experiences',
        'Accommodation preferences',
        'Airlines & transport',
        'Dining & activities',
        'Travel pace & duration',
        'Budget style',
        'Seat/meal/accessibility notes'
      ],
      explicitPreferenceCount: 0
    };
  }

  const p = profile.travelPreferences || emptyTravellerPreferences();
  const checks: { label: string; ok: boolean }[] = [
    { label: 'Identity & legal name', ok: Boolean(profile.preferredName?.trim() && profile.legalTravelName?.trim()) },
    { label: 'Emergency contact', ok: Boolean(profile.emergencyContact?.name?.trim() && profile.emergencyContact?.phone?.trim()) },
    {
      label: 'Preferred destinations/regions',
      ok: (p.preferredDestinations?.length || 0) > 0 || (p.preferredRegions?.length || 0) > 0
    },
    {
      label: 'Interests & experiences',
      ok: (p.interests?.length || 0) > 0 || (p.preferredExperiences?.length || 0) > 0
    },
    {
      label: 'Accommodation preferences',
      ok: (p.accommodationTypes?.length || 0) > 0 || Boolean(p.accommodationStandard)
    },
    {
      label: 'Airlines & transport',
      ok: (p.preferredAirlines?.length || 0) > 0 || (p.transportMethods?.length || 0) > 0 || Boolean(p.cabinClass)
    },
    {
      label: 'Dining & activities',
      ok: (p.diningPreferences?.length || 0) > 0 || (p.activityPreferences?.length || 0) > 0
    },
    {
      label: 'Travel pace & duration',
      ok: Boolean(p.travelPace) || (p.preferredTripDurationDays != null && p.preferredTripDurationDays > 0)
    },
    {
      label: 'Budget style',
      ok: Boolean(p.budgetStyle) || (p.dailyBudgetComfort != null && p.dailyBudgetComfort > 0)
    },
    {
      label: 'Seat, meal & practical notes',
      ok: Boolean(profile.seatPreference?.trim() || profile.mealPreference?.trim() || profile.accessibilityNotes?.trim() || p.accessibilityRequirements?.trim())
    }
  ];

  const completedCount = checks.filter(c => c.ok).length;
  const explicitPreferenceCount =
    (p.preferredDestinations?.length || 0) +
    (p.preferredRegions?.length || 0) +
    (p.interests?.length || 0) +
    (p.accommodationTypes?.length || 0) +
    (p.accommodationStandard ? 1 : 0) +
    (p.preferredAirlines?.length || 0) +
    (p.cabinClass ? 1 : 0) +
    (p.transportMethods?.length || 0) +
    (p.diningPreferences?.length || 0) +
    (p.activityPreferences?.length || 0) +
    (p.travelPace ? 1 : 0) +
    (p.preferredTripDurationDays ? 1 : 0) +
    (p.preferredExperiences?.length || 0) +
    (p.budgetStyle ? 1 : 0) +
    (p.dailyBudgetComfort ? 1 : 0);

  return {
    scorePct: Math.round((completedCount / checks.length) * 100),
    completedCount,
    totalCount: checks.length,
    missingSections: checks.filter(c => !c.ok).map(c => c.label),
    explicitPreferenceCount
  };
}

export type InferredPreferenceField =
  | 'preferredDestinations'
  | 'preferredAirlines'
  | 'interests'
  | 'diningPreferences'
  | 'accommodationTypes'
  | 'transportMethods'
  | 'preferredTripDurationDays'
  | 'budgetStyle';

export interface InferredPreferenceRecord {
  id: string;
  field: InferredPreferenceField;
  categoryLabel: string;
  value: string;
  numericValue?: number;
  status: 'inferred' | 'suggested';
  basis: string;
  sampleSize: number;
  confidenceNote: string;
}

/**
 * Behavioral preference inference from saved trips, flights, research, and expenditure.
 * NEVER mutates TravellerProfile.travelPreferences — strictly returns separate inferred/suggested records
 * for transparent user review, confirmation, or dismissal.
 */
export function inferTravellerPreferences(
  state: AppState,
  options?: { ignoreToggle?: boolean }
): InferredPreferenceRecord[] {
  if (!options?.ignoreToggle) {
    if (state.settings?.personalisationEnabled === false || state.settings?.showInferredPreferences === false) {
      return [];
    }
  }

  const dismissed = new Set(state.dismissedInferredPreferenceIds || []);
  const primary = getPrimaryTraveller(state);
  const explicit = primary?.travelPreferences || emptyTravellerPreferences();
  const hasExplicit = (arr: string[] | undefined, val: string) =>
    (arr || []).some(item => item.trim().toLowerCase() === val.trim().toLowerCase());

  const results: InferredPreferenceRecord[] = [];

  // 1. Frequently visited or planned destinations (countries)
  const countryCounts = new Map<string, number>();
  (state.trips || []).forEach(t => {
    if (t.status === 'cancelled') return;
    const c = (t.country || '').trim();
    if (!c) return;
    countryCounts.set(c, (countryCounts.get(c) || 0) + 1);
  });
  [...countryCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .forEach(([country, count]) => {
      const id = `inf-dest-${country.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      if (dismissed.has(id) || hasExplicit(explicit.preferredDestinations, country)) return;
      results.push({
        id,
        field: 'preferredDestinations',
        categoryLabel: 'Destination Affinity',
        value: country,
        status: count >= 2 ? 'inferred' : 'suggested',
        basis: `Appears across ${count} recorded trip${count === 1 ? '' : 's'} in your travel history.`,
        sampleSize: count,
        confidenceNote:
          count >= 3
            ? 'Observed across 3+ trips.'
            : 'Small sample size — confirm explicitly if you wish to save as a preferred destination.'
      });
    });

  // 2. Frequently flown airlines
  const airlineCounts = new Map<string, number>();
  (state.flightSegments || []).forEach(f => {
    if (f.status === 'cancelled') return;
    const airline = (f.airline || '').trim();
    if (!airline) return;
    airlineCounts.set(airline, (airlineCounts.get(airline) || 0) + 1);
  });
  [...airlineCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .forEach(([airline, count]) => {
      const id = `inf-airline-${airline.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      if (dismissed.has(id) || hasExplicit(explicit.preferredAirlines, airline)) return;
      results.push({
        id,
        field: 'preferredAirlines',
        categoryLabel: 'Airline Preference',
        value: airline,
        status: count >= 2 ? 'inferred' : 'suggested',
        basis: `Recorded on ${count} flight segment${count === 1 ? '' : 's'} in Flights & Transport.`,
        sampleSize: count,
        confidenceNote:
          count >= 3
            ? 'Repeated airline selection across multiple flights.'
            : 'Based on limited flight records; confirm before adopting.'
      });
    });

  // 3. Interests from saved Research Library + Trip Research + Plan Items
  const domainCounts = new Map<string, number>();
  (state.researchItems || []).forEach(item => {
    if (item.status === 'archived') return;
    domainCounts.set(item.domain, (domainCounts.get(item.domain) || 0) + 1);
  });
  (state.trips || []).forEach(t => {
    (t.research || []).forEach(r => {
      if (r.status === 'dismissed') return;
      const k = r.sheet.toLowerCase();
      if (k.includes('restaurant') || k.includes('eat') || k.includes('coffee') || k.includes('bar')) {
        domainCounts.set('restaurant', (domainCounts.get('restaurant') || 0) + 1);
      } else if (k.includes('sight') || k.includes('museum') || k.includes('activit')) {
        domainCounts.set('cultural', (domainCounts.get('cultural') || 0) + 1);
      } else if (k.includes('hotel')) {
        domainCounts.set('accommodation', (domainCounts.get('accommodation') || 0) + 1);
      }
    });
  });

  const diningCount = domainCounts.get('restaurant') || 0;
  if (diningCount >= 2 && !hasExplicit(explicit.diningPreferences, 'Local Gastronomy & Cafes')) {
    const id = 'inf-dining-gastronomy';
    if (!dismissed.has(id)) {
      results.push({
        id,
        field: 'diningPreferences',
        categoryLabel: 'Dining Interest',
        value: 'Local Gastronomy & Cafes',
        status: diningCount >= 3 ? 'inferred' : 'suggested',
        basis: `${diningCount} dining, restaurant, or cafe places saved across Research.`,
        sampleSize: diningCount,
        confidenceNote: diningCount >= 3 ? 'Consistent culinary focus in research.' : 'Early signal from saved research.'
      });
    }
  }

  const culturalCount = (domainCounts.get('cultural') || 0) + (domainCounts.get('attraction') || 0);
  if (culturalCount >= 2 && !hasExplicit(explicit.interests, 'Culture, Architecture & Sights')) {
    const id = 'inf-interest-culture';
    if (!dismissed.has(id)) {
      results.push({
        id,
        field: 'interests',
        categoryLabel: 'Activity Interest',
        value: 'Culture, Architecture & Sights',
        status: culturalCount >= 3 ? 'inferred' : 'suggested',
        basis: `${culturalCount} cultural and sightseeing items saved across Research.`,
        sampleSize: culturalCount,
        confidenceNote: culturalCount >= 3 ? 'Consistent cultural sightseeing pattern.' : 'Early signal from saved research.'
      });
    }
  }

  // 4. Typical trip duration from dated trips
  const durations: number[] = [];
  (state.trips || []).forEach(t => {
    if (t.status === 'cancelled' || !t.startDate || !t.endDate) return;
    const d = diffCalendarDays(t.endDate, t.startDate);
    if (d != null && d >= 0 && d <= 90) durations.push(d + 1);
  });
  if (durations.length > 0 && !explicit.preferredTripDurationDays) {
    const avgDays = Math.round(durations.reduce((s, v) => s + v, 0) / durations.length);
    const id = `inf-duration-${avgDays}`;
    if (!dismissed.has(id)) {
      results.push({
        id,
        field: 'preferredTripDurationDays',
        categoryLabel: 'Typical Trip Duration',
        value: `${avgDays} days`,
        numericValue: avgDays,
        status: durations.length >= 3 ? 'inferred' : 'suggested',
        basis: `Average recorded duration across ${durations.length} dated trip${durations.length === 1 ? '' : 's'}.`,
        sampleSize: durations.length,
        confidenceNote:
          durations.length >= 3
            ? `Derived from ${durations.length} trips.`
            : `Small sample (${durations.length} dated trip${durations.length === 1 ? '' : 's'}) — review before confirming.`
      });
    }
  }

  // 5. Spending style inference from Finance Intelligence (only when real expenses exist)
  const fin = buildFinanceIntelligence(state);
  const tripsWithDailySpend = fin.byTrip.filter(ts => ts.dailyActualAvg != null && ts.dailyActualAvg > 0);
  if (tripsWithDailySpend.length > 0 && !explicit.budgetStyle) {
    const avgDaily =
      tripsWithDailySpend.reduce((s, ts) => s + (ts.dailyActualAvg || 0), 0) / tripsWithDailySpend.length;
    const style = avgDaily < 120 ? 'value' : avgDaily < 260 ? 'balanced' : avgDaily < 480 ? 'comfort' : 'luxury';
    const id = `inf-budget-${style}`;
    if (!dismissed.has(id)) {
      results.push({
        id,
        field: 'budgetStyle',
        categoryLabel: 'Estimated Spending Tier',
        value: style,
        status: tripsWithDailySpend.length >= 3 ? 'inferred' : 'suggested',
        basis: `Observed average daily actual spend of ${fin.baseCurrency} ${Math.round(avgDaily)}/day across ${tripsWithDailySpend.length} trip${tripsWithDailySpend.length === 1 ? '' : 's'}.`,
        sampleSize: tripsWithDailySpend.length,
        confidenceNote:
          tripsWithDailySpend.length >= 3
            ? 'Based on recorded actual trip expenses.'
            : 'Small sample size — spending patterns vary by destination.'
      });
    }
  }

  return results;
}

/**
 * Explicitly promotes a user-confirmed inferred preference into TravellerProfile.travelPreferences.
 */
export function applyConfirmedPreferenceToProfile(
  profile: TravellerProfile,
  inferred: InferredPreferenceRecord
): TravellerProfile {
  const current = { ...emptyTravellerPreferences(), ...(profile.travelPreferences || {}) };
  const addUnique = (list: string[], val: string) =>
    list.some(v => v.toLowerCase() === val.toLowerCase()) ? list : [...list, val];

  switch (inferred.field) {
    case 'preferredDestinations':
      current.preferredDestinations = addUnique(current.preferredDestinations, inferred.value);
      break;
    case 'preferredAirlines':
      current.preferredAirlines = addUnique(current.preferredAirlines, inferred.value);
      break;
    case 'interests':
      current.interests = addUnique(current.interests, inferred.value);
      break;
    case 'diningPreferences':
      current.diningPreferences = addUnique(current.diningPreferences, inferred.value);
      break;
    case 'accommodationTypes':
      current.accommodationTypes = addUnique(current.accommodationTypes, inferred.value);
      break;
    case 'transportMethods':
      current.transportMethods = addUnique(current.transportMethods, inferred.value);
      break;
    case 'preferredTripDurationDays':
      if (inferred.numericValue != null) current.preferredTripDurationDays = inferred.numericValue;
      break;
    case 'budgetStyle':
      if (
        inferred.value === 'value' ||
        inferred.value === 'balanced' ||
        inferred.value === 'comfort' ||
        inferred.value === 'luxury'
      ) {
        current.budgetStyle = inferred.value;
      }
      break;
  }

  current.updatedAt = Date.now();
  return {
    ...profile,
    travelPreferences: current,
    updatedAt: Date.now()
  };
}

export interface PersonalTravelInsightsReport {
  historicalStats: {
    completedTripsCount: number;
    totalTripsCount: number;
    countriesVisited: number;
    citiesVisited: number;
    averageTripDurationDays: number | null;
    durationSampleSize: number;
    averageDailySpendBase: number | null;
    spendSampleSize: number;
    baseCurrency: string;
    topDestinations: { name: string; count: number }[];
    topResearchDomains: { domain: ResearchDomain; label: string; count: number }[];
    topExpenseCategories: { category: string; amount: number }[];
    favouriteDestinationsCount: number;
    favouriteResearchCount: number;
    journalEntriesCount: number;
  };
  inferredSignals: InferredPreferenceRecord[];
  smallSampleNotices: string[];
  hasEnoughHistoricalData: boolean;
}

/**
 * Personal Travel Insights & Analytics.
 * Strictly separates verified historical statistics from inferred preferences and surfaces small-sample notices.
 */
export function buildPersonalTravelInsights(state: AppState): PersonalTravelInsightsReport {
  const atlas = buildTravelAtlas(state);
  const fin = buildFinanceIntelligence(state);
  const nonCancelled = (state.trips || []).filter(t => t.status !== 'cancelled');

  const durations: number[] = [];
  nonCancelled.forEach(t => {
    if (!t.startDate || !t.endDate) return;
    const d = diffCalendarDays(t.endDate, t.startDate);
    if (d != null && d >= 0) durations.push(d + 1);
  });

  const avgDuration =
    durations.length > 0 ? Math.round((durations.reduce((s, d) => s + d, 0) / durations.length) * 10) / 10 : null;

  const dailySpends = fin.byTrip
    .map(ts => ts.dailyActualAvg)
    .filter((v): v is number => v != null && v > 0);
  const avgDailySpend =
    dailySpends.length > 0
      ? Math.round((dailySpends.reduce((s, v) => s + v, 0) / dailySpends.length) * 100) / 100
      : null;

  const domainMap = new Map<ResearchDomain, number>();
  (state.researchItems || []).forEach(r => {
    if (r.status === 'archived') return;
    domainMap.set(r.domain, (domainMap.get(r.domain) || 0) + 1);
  });
  const topResearchDomains = [...domainMap.entries()]
    .map(([domain, count]) => ({ domain, label: RESEARCH_DOMAIN_LABELS[domain], count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const topDestinations = atlas.stats.mostVisitedCountries.slice(0, 5).map(c => ({
    name: c.country,
    count: c.completedTrips > 0 ? c.completedTrips : c.totalTrips
  }));

  const topExpenseCategories = [...fin.byCategory]
    .filter(c => c.actual > 0)
    .sort((a, b) => b.actual - a.actual)
    .slice(0, 5)
    .map(c => ({ category: c.category, amount: c.actual }));

  const smallSampleNotices: string[] = [];
  if (atlas.stats.tripsCompleted < 3) {
    smallSampleNotices.push(
      `Only ${atlas.stats.tripsCompleted} completed trip${atlas.stats.tripsCompleted === 1 ? '' : 's'} recorded — historical travel patterns become more representative after 3+ completed trips.`
    );
  }
  if (durations.length > 0 && durations.length < 3) {
    smallSampleNotices.push(
      `Average trip duration is based on a small sample of ${durations.length} dated trip${durations.length === 1 ? '' : 's'}.`
    );
  }
  if (dailySpends.length > 0 && dailySpends.length < 3) {
    smallSampleNotices.push(
      `Average daily spend is based on ${dailySpends.length} trip${dailySpends.length === 1 ? '' : 's'} with recorded actual expenses.`
    );
  }

  return {
    historicalStats: {
      completedTripsCount: atlas.stats.tripsCompleted,
      totalTripsCount: nonCancelled.length,
      countriesVisited: atlas.stats.countriesVisited,
      citiesVisited: atlas.stats.citiesVisited,
      averageTripDurationDays: avgDuration,
      durationSampleSize: durations.length,
      averageDailySpendBase: avgDailySpend,
      spendSampleSize: dailySpends.length,
      baseCurrency: fin.baseCurrency,
      topDestinations,
      topResearchDomains,
      topExpenseCategories,
      favouriteDestinationsCount: (state.destinations || []).filter(d => d.favourite).length,
      favouriteResearchCount: (state.researchItems || []).filter(r => r.favourite).length,
      journalEntriesCount: (state.journalEntries || []).length
    },
    inferredSignals: inferTravellerPreferences(state),
    smallSampleNotices,
    hasEnoughHistoricalData: nonCancelled.length > 0 || (state.researchItems || []).length > 0
  };
}

export interface ResearchComparisonRow {
  itemId: string;
  title: string;
  domain: ResearchDomain;
  status: ResearchLibraryItem['status'];
  priceDisplay: string;
  locationDisplay: string;
  ratingDisplay: string;
  travelTimeDisplay: string;
  sourceQualitySummary: string;
  hasConflictOrVerificationNeeded: boolean;
  preferenceMatch: {
    status: 'aligned' | 'partial' | 'unassessed';
    matchedPreferences: string[];
    explanation: string;
  };
  practicalSuitability: string;
  pros: string[];
  cons: string[];
  missingFields: string[];
}

/**
 * Compares 2+ ResearchLibraryItem options side by side.
 * Explicitly flags missing attributes and NEVER fabricates scores, prices, or external ratings.
 */
export function compareResearchItems(
  items: ResearchLibraryItem[],
  primaryTraveller: TravellerProfile | null
): ResearchComparisonRow[] {
  const prefs = primaryTraveller?.travelPreferences || null;

  return items.map(item => {
    const missingFields: string[] = [];
    const priceDisplay =
      item.priceEstimate != null
        ? `${item.currency || '£'}${Number(item.priceEstimate).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
        : 'Not recorded';
    if (item.priceEstimate == null) missingFields.push('Price estimate');

    const locationDisplay = item.location?.trim() || item.destinationLabel?.trim() || 'Not recorded';
    if (!item.location?.trim() && !item.destinationLabel?.trim()) missingFields.push('Location');

    const ratingDisplay = item.rating != null ? `${item.rating} / 5 (personal/saved)` : 'Not recorded';
    if (item.rating == null) missingFields.push('Rating');

    const travelTimeDisplay =
      item.travelTimeMinutes != null ? `${item.travelTimeMinutes} min` : 'Not recorded';
    if (item.travelTimeMinutes == null) missingFields.push('Travel time');

    const sources = item.sourceRefs || [];
    const verifiedCount = sources.filter(s => s.evidenceQuality === 'verified_source').length;
    const conflictCount = sources.filter(s => s.conflictingInfo).length;
    const needsVerifyCount = sources.filter(s => s.verificationRequired).length;
    if (sources.length === 0) missingFields.push('Source reference');

    const sourceQualitySummary =
      sources.length === 0
        ? 'No sources recorded (user notes only)'
        : `${sources.length} source(s): ${verifiedCount} verified${conflictCount ? `, ${conflictCount} conflicting` : ''}${needsVerifyCount ? `, ${needsVerifyCount} needs verification` : ''}`;

    // Explicit preference alignment check (never invents unrecorded matches)
    const matchedPreferences: string[] = [];
    const haystack = `${item.title} ${item.destinationLabel || ''} ${item.notes || ''} ${(item.tags || []).join(' ')} ${item.location || ''}`.toLowerCase();

    if (prefs) {
      (prefs.preferredDestinations || []).forEach(d => {
        if (d.trim() && haystack.includes(d.trim().toLowerCase())) {
          matchedPreferences.push(`Preferred destination: ${d}`);
        }
      });
      (prefs.interests || []).forEach(int => {
        if (int.trim() && haystack.includes(int.trim().toLowerCase())) {
          matchedPreferences.push(`Interest: ${int}`);
        }
      });
      (prefs.accommodationTypes || []).forEach(acc => {
        if (acc.trim() && item.domain === 'accommodation' && haystack.includes(acc.trim().toLowerCase())) {
          matchedPreferences.push(`Accommodation type: ${acc}`);
        }
      });
      if (prefs.accommodationStandard && item.domain === 'accommodation' && haystack.includes(prefs.accommodationStandard.replace(/_/g, ' '))) {
        matchedPreferences.push(`Accommodation standard: ${prefs.accommodationStandard.replace(/_/g, ' ')}`);
      }
      (prefs.diningPreferences || []).forEach(din => {
        if (din.trim() && (item.domain === 'restaurant' || haystack.includes(din.trim().toLowerCase()))) {
          if (haystack.includes(din.trim().toLowerCase())) {
            matchedPreferences.push(`Dining preference: ${din}`);
          }
        }
      });
      (prefs.activityPreferences || []).forEach(act => {
        if (act.trim() && haystack.includes(act.trim().toLowerCase())) {
          matchedPreferences.push(`Activity preference: ${act}`);
        }
      });
      if (prefs.dailyBudgetComfort && item.priceEstimate != null && item.priceEstimate <= prefs.dailyBudgetComfort) {
        matchedPreferences.push(`Within daily budget comfort (${item.currency || '£'}${prefs.dailyBudgetComfort})`);
      }
    }

    let prefStatus: 'aligned' | 'partial' | 'unassessed' = 'unassessed';
    let prefExplanation = 'No explicit profile preferences configured yet to compare against.';
    if (prefs) {
      const hasAnyPref =
        (prefs.preferredDestinations?.length || 0) +
          (prefs.interests?.length || 0) +
          (prefs.accommodationTypes?.length || 0) +
          (prefs.diningPreferences?.length || 0) +
          (prefs.activityPreferences?.length || 0) +
          (prefs.dailyBudgetComfort ? 1 : 0) >
        0;
      if (matchedPreferences.length >= 2) {
        prefStatus = 'aligned';
        prefExplanation = `Matches ${matchedPreferences.length} explicit traveller preferences.`;
      } else if (matchedPreferences.length === 1) {
        prefStatus = 'partial';
        prefExplanation = `Matches 1 explicit traveller preference (${matchedPreferences[0]}).`;
      } else if (hasAnyPref) {
        prefStatus = 'unassessed';
        prefExplanation = 'No direct keyword or budget match found against recorded explicit preferences; review manually.';
      }
    }

    const practicalParts: string[] = [];
    if (item.pros.length > 0) practicalParts.push(`${item.pros.length} pro(s)`);
    if (item.cons.length > 0) practicalParts.push(`${item.cons.length} con(s)`);
    if (item.travelTimeMinutes != null) {
      practicalParts.push(
        item.travelTimeMinutes <= 20 ? 'Quick access' : item.travelTimeMinutes <= 60 ? 'Moderate transit' : 'Longer transfer'
      );
    }
    if (missingFields.length > 0) {
      practicalParts.push(`Missing: ${missingFields.join(', ')}`);
    }

    return {
      itemId: item.id,
      title: item.title,
      domain: item.domain,
      status: item.status,
      priceDisplay,
      locationDisplay,
      ratingDisplay,
      travelTimeDisplay,
      sourceQualitySummary,
      hasConflictOrVerificationNeeded: conflictCount > 0 || needsVerifyCount > 0,
      preferenceMatch: {
        status: prefStatus,
        matchedPreferences,
        explanation: prefExplanation
      },
      practicalSuitability: practicalParts.join(' · ') || 'Details pending',
      pros: item.pros || [],
      cons: item.cons || [],
      missingFields
    };
  });
}

export interface ContextualRecommendation {
  id: string;
  title: string;
  explanation: string;
  basis: 'explicit_preference' | 'inferred_pattern' | 'trip_context';
  preferenceMatched?: string;
  targetTab: DashNavTab;
  targetTripId?: string;
  actionLabel: string;
}

/**
 * Generates explainable, dismissible recommendations grounded in explicit preferences
 * (prioritised over inferred patterns) and active trips/research.
 */
export function rankContextualRecommendations(
  state: AppState,
  tripId?: string | null
): ContextualRecommendation[] {
  if (state.settings?.personalisationEnabled === false) return [];
  const dismissed = new Set(state.dismissedRecommendationIds || []);
  const primary = getPrimaryTraveller(state);
  const prefs = primary?.travelPreferences || emptyTravellerPreferences();
  const recs: ContextualRecommendation[] = [];

  const upcomingTrips = (state.trips || []).filter(
    t => t.status === 'upcoming' && !t.isArchived && (!tripId || tripId === 'all' || t.id === tripId)
  );

  // 1. Match saved research items against explicit traveller preferences
  const activeResearch = (state.researchItems || []).filter(
    r => r.status === 'researching' || r.status === 'shortlisted' || r.status === 'selected'
  );
  activeResearch.forEach(item => {
    const id = `rec-res-${item.id}`;
    if (dismissed.has(id)) return;
    const text = `${item.title} ${item.destinationLabel || ''} ${item.notes} ${(item.tags || []).join(' ')}`.toLowerCase();
    const matchedDest = (prefs.preferredDestinations || []).find(d => d.trim() && text.includes(d.trim().toLowerCase()));
    const matchedInterest = (prefs.interests || []).find(i => i.trim() && text.includes(i.trim().toLowerCase()));
    const matchedAcc = (prefs.accommodationTypes || []).find(
      a => a.trim() && item.domain === 'accommodation' && text.includes(a.trim().toLowerCase())
    );
    const matchedDining = (prefs.diningPreferences || []).find(
      d => d.trim() && text.includes(d.trim().toLowerCase())
    );
    const match = matchedDest || matchedAcc || matchedDining || matchedInterest;
    if (match) {
      recs.push({
        id,
        title: `Consider promoting "${item.title}"`,
        explanation: `Saved in Discover & Research (${item.status.replace(/_/g, ' ')}) and aligns with your explicitly recorded preference "${match}".`,
        basis: 'explicit_preference',
        preferenceMatched: match,
        targetTab: 'discover',
        targetTripId: item.tripId || undefined,
        actionLabel: 'Review in Discover & Research'
      });
    }
  });

  // 2. Match saved Atlas destinations against explicit preferred destinations not yet scheduled
  const plannedCountries = new Set(upcomingTrips.map(t => (t.country || '').toLowerCase()).filter(Boolean));
  (state.destinations || []).forEach(dest => {
    const id = `rec-dest-${dest.id}`;
    if (dismissed.has(id)) return;
    const match = (prefs.preferredDestinations || []).find(
      d =>
        d.trim() &&
        (dest.country.toLowerCase().includes(d.trim().toLowerCase()) ||
          dest.name.toLowerCase().includes(d.trim().toLowerCase()))
    );
    if (match && !plannedCountries.has(dest.country.toLowerCase())) {
      recs.push({
        id,
        title: `Saved destination "${dest.name}" matches your preferences`,
        explanation: `Matches your explicit destination preference "${match}" and is saved in Travel Atlas without an active upcoming trip yet.`,
        basis: 'explicit_preference',
        preferenceMatched: match,
        targetTab: 'atlas',
        actionLabel: 'Open in Travel Atlas'
      });
    }
  });

  // 3. Explicit airline/cabin preference reminder for upcoming trips lacking flights
  if ((prefs.preferredAirlines?.length || 0) > 0 || prefs.cabinClass) {
    upcomingTrips.forEach(t => {
      const hasFlights = (state.flightSegments || []).some(f => f.tripId === t.id && f.status !== 'cancelled');
      const id = `rec-airline-${t.id}`;
      if (!hasFlights && !dismissed.has(id)) {
        const prefSummary = [
          prefs.preferredAirlines?.length ? `airlines (${prefs.preferredAirlines.join(', ')})` : '',
          prefs.cabinClass ? `cabin (${prefs.cabinClass.replace(/_/g, ' ')})` : ''
        ]
          .filter(Boolean)
          .join(' and ');
        recs.push({
          id,
          title: `Flight search note for "${t.name}"`,
          explanation: `No flight segments are recorded yet. Keep your explicit profile preference in mind: ${prefSummary}.`,
          basis: 'explicit_preference',
          preferenceMatched: prefSummary,
          targetTab: 'flights_transport',
          targetTripId: t.id,
          actionLabel: 'Open Flights & Transport'
        });
      }
    });
  }

  // 4. Shortlisted research items ready for side-by-side comparison
  const shortlisted = (state.researchItems || []).filter(r => r.status === 'shortlisted');
  if (shortlisted.length >= 2 && !dismissed.has('rec-compare-shortlisted')) {
    recs.push({
      id: 'rec-compare-shortlisted',
      title: `Compare ${shortlisted.length} shortlisted research options`,
      explanation: `You have ${shortlisted.length} shortlisted items in Discover & Research ready for side-by-side comparison before selecting one for a trip.`,
      basis: 'trip_context',
      targetTab: 'discover',
      actionLabel: 'Open Comparison Workspace'
    });
  }

  return recs.slice(0, 8);
}

export interface ConsolidatedWarning {
  id: string;
  dedupKey: string;
  severity: 'critical' | 'attention' | 'info';
  workspace: string;
  title: string;
  explanation: string;
  targetTab: DashNavTab;
  targetTripId?: string;
}

/**
 * Deduplicated cross-application warning prioritisation engine.
 * Consolidates warnings across Wallet, Reservations, Flights, Readiness, Finance, Research, and Journal
 * without duplicating identical Prompt 5 readiness/document alerts.
 */
export function buildConsolidatedWarnings(
  state: AppState,
  nowDate: Date = new Date()
): ConsolidatedWarning[] {
  const byKey = new Map<string, ConsolidatedWarning>();
  const addUnique = (w: ConsolidatedWarning) => {
    const existing = byKey.get(w.dedupKey);
    const rank = { critical: 0, attention: 1, info: 2 };
    if (!existing || rank[w.severity] < rank[existing.severity]) {
      byKey.set(w.dedupKey, w);
    }
  };

  const todayKey = formatLocalDateKey(nowDate);
  const lead1 = state.settings?.documentExpiryReminderDays ?? 180;
  const lead2 = state.settings?.secondaryReminderDays ?? 30;
  const upcomingTrips = (state.trips || []).filter(t => t.status === 'upcoming' && !t.isArchived);

  // 1. Wallet document expiries & trip conflicts
  (state.walletDocuments || []).forEach(doc => {
    const ev = evaluateDocumentExpiry(doc, state.trips || [], lead1, lead2, nowDate);
    if (ev.expiryState === 'expired' || ev.expiryState === 'critical' || ev.expiryState === 'expiring_soon') {
      addUnique({
        id: `cw-doc-${doc.id}`,
        dedupKey: `doc-expiry:${doc.id}`,
        severity: ev.expiryState === 'expiring_soon' ? 'attention' : 'critical',
        workspace: 'Travel Wallet',
        title: `${doc.name} (${ev.expiryState.replace(/_/g, ' ')})`,
        explanation:
          ev.daysRemaining != null
            ? ev.daysRemaining < 0
              ? `Expired ${Math.abs(ev.daysRemaining)} day(s) ago (${doc.expiryDate}).`
              : `Expires in ${ev.daysRemaining} day(s) (${doc.expiryDate}). Verify destination validity rules.`
            : 'Check recorded expiry date.',
        targetTab: 'wallet',
        targetTripId: doc.tripId || undefined
      });
    }
    ev.tripConflicts.forEach(c => {
      addUnique({
        id: `cw-doc-trip-${doc.id}-${c.tripId}`,
        dedupKey: `doc-trip:${doc.id}:${c.tripId}`,
        severity: 'critical',
        workspace: 'Travel Wallet',
        title: `${doc.name} conflict on "${c.tripName}"`,
        explanation: c.reason,
        targetTab: 'wallet',
        targetTripId: c.tripId
      });
    });
  });

  // 2. Flight connections
  analyzeFlightConnections(state.flightSegments || []).forEach(conn => {
    if (conn.severity === 'critical' || conn.severity === 'attention') {
      addUnique({
        id: `cw-conn-${conn.id}`,
        dedupKey: `flight-conn:${conn.fromLeg.id}:${conn.toLeg.id}`,
        severity: conn.severity,
        workspace: 'Flights & Transport',
        title: `Tight/conflicting connection: ${conn.fromLeg.flightNumber} → ${conn.toLeg.flightNumber}`,
        explanation: conn.explanation,
        targetTab: 'flights_transport',
        targetTripId: conn.fromLeg.tripId
      });
    }
  });

  // 3. Finance Intelligence warnings
  buildFinanceIntelligence(state).warnings.forEach(w => {
    addUnique({
      id: `cw-fin-${w.id}`,
      dedupKey: `finance:${w.tripId || 'global'}:${w.scope}`,
      severity: w.severity,
      workspace: 'Travel Finance',
      title: w.title,
      explanation: w.detail,
      targetTab: 'charts',
      targetTripId: w.tripId
    });
  });

  // 4. Overdue tasks
  (state.travelTasks || []).forEach(task => {
    if (task.completed || !task.dueDate) return;
    const diff = diffCalendarDays(task.dueDate, todayKey);
    if (diff != null && diff < 0) {
      addUnique({
        id: `cw-task-${task.id}`,
        dedupKey: `task-overdue:${task.id}`,
        severity: 'critical',
        workspace: 'Tasks & Reminders',
        title: `Overdue task: ${task.title}`,
        explanation: `Due ${task.dueDate} (${Math.abs(diff)} day(s) overdue).`,
        targetTab: 'tasks',
        targetTripId: task.tripId || undefined
      });
    }
  });

  // 5. Readiness mandatory gaps (deduplicated against wallet/finance keys)
  upcomingTrips.forEach(trip => {
    const assessment = evaluateTripReadiness(trip, state, nowDate);
    assessment.warnings
      .filter(w => w.mandatory)
      .slice(0, 3)
      .forEach(w => {
        const dedupKey = `readiness:${trip.id}:${w.dimensionId}`;
        addUnique({
          id: `cw-ready-${trip.id}-${w.dimensionId}`,
          dedupKey,
          severity: w.severity,
          workspace: 'Trip Readiness',
          title: `${trip.name}: ${w.whatIsMissing}`,
          explanation: w.whyItMatters,
          targetTab: w.targetTab,
          targetTripId: trip.id
        });
      });

    // 6. Research missing before departure (< 30 days)
    if (trip.startDate) {
      const daysUntil = diffCalendarDays(trip.startDate, todayKey);
      const hasResearch =
        (trip.research || []).length > 0 ||
        (state.researchItems || []).some(r => r.tripId === trip.id);
      if (daysUntil != null && daysUntil >= 0 && daysUntil <= 30 && !hasResearch) {
        addUnique({
          id: `cw-res-gap-${trip.id}`,
          dedupKey: `missing-research:${trip.id}`,
          severity: 'info',
          workspace: 'Discover & Research',
          title: `No research saved yet for "${trip.name}"`,
          explanation: `Departs in ${daysUntil} day(s) (${trip.startDate}) with no linked research items.`,
          targetTab: 'discover',
          targetTripId: trip.id
        });
      }
    }
  });

  // 7. Research items with conflicting sources or verification required
  (state.researchItems || []).forEach(item => {
    if (item.status === 'archived') return;
    const hasConflict = (item.sourceRefs || []).some(s => s.conflictingInfo);
    const needsVerification = (item.sourceRefs || []).some(s => s.verificationRequired);
    if (hasConflict || needsVerification) {
      addUnique({
        id: `cw-res-ver-${item.id}`,
        dedupKey: `research-verify:${item.id}`,
        severity: hasConflict ? 'attention' : 'info',
        workspace: 'Discover & Research',
        title: `Research requires verification: ${item.title}`,
        explanation: hasConflict
          ? 'One or more saved sources contain conflicting information.'
          : 'Marked as requiring verification before adding to your trip itinerary.',
        targetTab: 'discover',
        targetTripId: item.tripId || undefined
      });
    }
  });

  const severityOrder = { critical: 0, attention: 1, info: 2 };
  return [...byKey.values()].sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

export interface AutomationProposal {
  id: string;
  ruleId: AutomationRuleId;
  ruleLabel: string;
  severity: 'critical' | 'attention' | 'info';
  title: string;
  explanation: string;
  targetTab: DashNavTab;
  targetTripId?: string;
  requiresConfirmation: true;
  taskDraft?: {
    title: string;
    description: string;
    tripId?: string | null;
    category: TravelTaskCategory;
    dueDate?: string | null;
    priority: TravelTaskPriority;
  };
}

/**
 * Transparent, user-controlled, £0 in-app rule-based automation engine.
 * Evaluates only enabled AutomationRules and returns confirmation-gated proposals —
 * never creates records silently and never claims external push/email/SMS alerts.
 */
export function evaluateAutomationRules(
  state: AppState,
  nowDate: Date = new Date()
): AutomationProposal[] {
  const rules: AutomationRule[] =
    state.settings?.automationRules && state.settings.automationRules.length > 0
      ? state.settings.automationRules
      : defaultAutomationRules();
  const isEnabled = (id: AutomationRuleId) => rules.find(r => r.id === id)?.enabled !== false;
  const getLead = (id: AutomationRuleId, fallback: number) => rules.find(r => r.id === id)?.leadDays ?? fallback;

  const todayKey = formatLocalDateKey(nowDate);
  const existingOpenTaskTitles = new Set(
    (state.travelTasks || []).filter(t => !t.completed).map(t => t.title.trim().toLowerCase())
  );
  const proposals: AutomationProposal[] = [];

  const upcomingTrips = (state.trips || []).filter(t => t.status === 'upcoming' && !t.isArchived);

  // Rule 1: Document expiry prep tasks
  if (isEnabled('document_expiry_prep')) {
    const lead = getLead('document_expiry_prep', state.settings?.documentExpiryReminderDays ?? 180);
    const secLead = state.settings?.secondaryReminderDays ?? 30;
    (state.walletDocuments || []).forEach(doc => {
      const ev = evaluateDocumentExpiry(doc, state.trips || [], lead, secLead, nowDate);
      if (ev.expiryState === 'expired' || ev.expiryState === 'critical' || ev.expiryState === 'expiring_soon' || ev.tripConflicts.length > 0) {
        const draftTitle = `Renew or verify ${doc.name}`;
        if (existingOpenTaskTitles.has(draftTitle.toLowerCase())) return;
        proposals.push({
          id: `auto-doc-${doc.id}`,
          ruleId: 'document_expiry_prep',
          ruleLabel: 'Document expiry preparation tasks',
          severity: ev.expiryState === 'expiring_soon' && ev.tripConflicts.length === 0 ? 'attention' : 'critical',
          title: `Create renewal/verification task for ${doc.name}`,
          explanation: ev.tripConflicts[0]?.reason || `Recorded expiry ${doc.expiryDate || 'missing'} falls inside your ${lead}-day lead window.`,
          targetTab: 'wallet',
          targetTripId: doc.tripId || undefined,
          requiresConfirmation: true,
          taskDraft: {
            title: draftTitle,
            description: `Generated via Document Expiry rule. Expiry: ${doc.expiryDate || 'not recorded'}. Verify official destination validity rules.`,
            tripId: doc.tripId || ev.tripConflicts[0]?.tripId || null,
            category: 'document_renewal',
            dueDate: todayKey,
            priority: ev.expiryState === 'expired' || ev.tripConflicts.length > 0 ? 'urgent' : 'high'
          }
        });
      }
    });
  }

  // Rule 2: Missing research before departure
  if (isEnabled('missing_research_before_departure')) {
    const lead = getLead('missing_research_before_departure', 30);
    upcomingTrips.forEach(trip => {
      if (!trip.startDate) return;
      const daysUntil = diffCalendarDays(trip.startDate, todayKey);
      const hasResearch =
        (trip.research || []).length > 0 || (state.researchItems || []).some(r => r.tripId === trip.id);
      if (daysUntil != null && daysUntil >= 0 && daysUntil <= lead && !hasResearch) {
        const draftTitle = `Shortlist places & logistics for ${trip.name}`;
        if (existingOpenTaskTitles.has(draftTitle.toLowerCase())) return;
        proposals.push({
          id: `auto-res-${trip.id}`,
          ruleId: 'missing_research_before_departure',
          ruleLabel: 'Missing research before departure',
          severity: 'info',
          title: `Start destination research for "${trip.name}"`,
          explanation: `Departs in ${daysUntil} day(s) with no linked research items.`,
          targetTab: 'discover',
          targetTripId: trip.id,
          requiresConfirmation: true,
          taskDraft: {
            title: draftTitle,
            description: `Add shortlisted restaurants, sights, or transport notes for ${trip.name} in Discover & Research.`,
            tripId: trip.id,
            category: 'trip_prep',
            dueDate: trip.startDate,
            priority: 'medium'
          }
        });
      }
    });
  }

  // Rule 3: Unresolved trip preparation
  if (isEnabled('unresolved_trip_prep')) {
    const lead = getLead('unresolved_trip_prep', 21);
    upcomingTrips.forEach(trip => {
      if (!trip.startDate) return;
      const daysUntil = diffCalendarDays(trip.startDate, todayKey);
      if (daysUntil == null || daysUntil < 0 || daysUntil > lead) return;
      const readiness = evaluateTripReadiness(trip, state, nowDate);
      if (readiness.score < 75 && readiness.warnings.length > 0) {
        const top = readiness.warnings[0];
        const draftTitle = `${top.actionLabel} — ${trip.name}`;
        if (existingOpenTaskTitles.has(draftTitle.toLowerCase())) return;
        proposals.push({
          id: `auto-prep-${trip.id}`,
          ruleId: 'unresolved_trip_prep',
          ruleLabel: 'Unresolved trip preparation',
          severity: 'attention',
          title: `Resolve readiness gap for "${trip.name}" (${readiness.score}%)`,
          explanation: `${top.whatIsMissing} — ${top.whyItMatters}`,
          targetTab: 'readiness',
          targetTripId: trip.id,
          requiresConfirmation: true,
          taskDraft: {
            title: draftTitle,
            description: `${top.whatIsMissing} ${top.whyItMatters}`,
            tripId: trip.id,
            category: 'trip_prep',
            dueDate: trip.startDate,
            priority: top.severity === 'critical' ? 'urgent' : 'high'
          }
        });
      }
    });
  }

  // Rule 4: Budget threshold warning
  if (isEnabled('budget_threshold_warning')) {
    buildFinanceIntelligence(state)
      .warnings.filter(w => w.scope === 'trip_budget' || w.scope === 'category_budget' || w.scope === 'daily_target')
      .forEach(w => {
        proposals.push({
          id: `auto-fin-${w.id}`,
          ruleId: 'budget_threshold_warning',
          ruleLabel: 'Budget threshold warnings',
          severity: w.severity,
          title: w.title,
          explanation: w.detail,
          targetTab: 'charts',
          targetTripId: w.tripId,
          requiresConfirmation: true
        });
      });
  }

  // Rule 5: Travel document requirements
  if (isEnabled('travel_document_requirements')) {
    const lead = getLead('travel_document_requirements', 60);
    upcomingTrips.forEach(trip => {
      if (!trip.country || !trip.startDate) return;
      const daysUntil = diffCalendarDays(trip.startDate, todayKey);
      if (daysUntil == null || daysUntil < 0 || daysUntil > lead) return;
      const hasReq = (state.travelRequirements || []).some(
        r => r.tripId === trip.id || r.country.toLowerCase() === trip.country.toLowerCase()
      );
      if (!hasReq) {
        const draftTitle = `Verify entry requirements for ${trip.country} (${trip.name})`;
        if (existingOpenTaskTitles.has(draftTitle.toLowerCase())) return;
        proposals.push({
          id: `auto-req-${trip.id}`,
          ruleId: 'travel_document_requirements',
          ruleLabel: 'Travel document requirements',
          severity: 'attention',
          title: `Log entry requirements for ${trip.country}`,
          explanation: `"${trip.name}" departs in ${daysUntil} day(s) with no entry requirement record logged.`,
          targetTab: 'requirements',
          targetTripId: trip.id,
          requiresConfirmation: true,
          taskDraft: {
            title: draftTitle,
            description: `Verify official visa, passport validity, and insurance rules for ${trip.country}.`,
            tripId: trip.id,
            category: 'document_renewal',
            dueDate: trip.startDate,
            priority: 'high'
          }
        });
      }
    });
  }

  // Rule 6: Post-trip follow-up tasks
  if (isEnabled('post_trip_followup')) {
    (state.trips || []).forEach(trip => {
      if (trip.status !== 'upcoming' || trip.isArchived || !trip.endDate) return;
      const daysPast = diffCalendarDays(todayKey, trip.endDate);
      if (daysPast != null && daysPast >= 1 && daysPast <= 45) {
        const draftTitle = `Wrap up & archive "${trip.name}"`;
        if (existingOpenTaskTitles.has(draftTitle.toLowerCase())) return;
        proposals.push({
          id: `auto-post-${trip.id}`,
          ruleId: 'post_trip_followup',
          ruleLabel: 'Post-trip follow-up tasks',
          severity: 'info',
          title: `Post-trip wrap-up for "${trip.name}"`,
          explanation: `Trip ended ${daysPast} day(s) ago (${trip.endDate}). Reconcile final expenses, record memories, or mark completed in Trip Archive.`,
          targetTab: 'archive',
          targetTripId: trip.id,
          requiresConfirmation: true,
          taskDraft: {
            title: draftTitle,
            description: `Reconcile actual expenses, add retrospective notes, and mark "${trip.name}" completed.`,
            tripId: trip.id,
            category: 'return_home',
            dueDate: todayKey,
            priority: 'low'
          }
        });
      }
    });
  }

  // Rule 7: Incomplete journal records
  if (isEnabled('incomplete_journal_records')) {
    const drafts = (state.journalEntries || []).filter(j => j.status === 'draft');
    if (drafts.length > 0) {
      proposals.push({
        id: 'auto-jrn-drafts',
        ruleId: 'incomplete_journal_records',
        ruleLabel: 'Incomplete journal records',
        severity: 'info',
        title: `${drafts.length} draft journal entry(ies) awaiting completion`,
        explanation: `Latest draft: "${drafts[0].title}" (${drafts[0].date}). Review and publish in Travel Journal.`,
        targetTab: 'journal',
        targetTripId: drafts[0].tripId || undefined,
        requiresConfirmation: true
      });
    } else {
      const completedNoJournal = (state.trips || []).find(
        t =>
          t.status === 'completed' &&
          !(state.journalEntries || []).some(j => j.tripId === t.id)
      );
      if (completedNoJournal) {
        const draftTitle = `Write travel journal summary for ${completedNoJournal.name}`;
        if (!existingOpenTaskTitles.has(draftTitle.toLowerCase())) {
          proposals.push({
            id: `auto-jrn-trip-${completedNoJournal.id}`,
            ruleId: 'incomplete_journal_records',
            ruleLabel: 'Incomplete journal records',
            severity: 'info',
            title: `Capture memories for "${completedNoJournal.name}"`,
            explanation: 'This completed trip has no Travel Journal entries recorded yet.',
            targetTab: 'journal',
            targetTripId: completedNoJournal.id,
            requiresConfirmation: true,
            taskDraft: {
              title: draftTitle,
              description: `Record highlights and lessons learned from ${completedNoJournal.name}.`,
              tripId: completedNoJournal.id,
              category: 'return_home',
              dueDate: todayKey,
              priority: 'low'
            }
          });
        }
      }
    }
  }

  return proposals;
}

/**
 * Privacy scrubber: ensures sensitive wallet document references, passport/ID numbers,
 * and loyalty membership numbers are never exposed verbatim in assistant summaries or search.
 */
export function redactSensitiveStrings(text: string, state: AppState): string {
  if (!text) return text;
  if (state.settings?.excludePrivateDataFromSearchAndAI === false) return text;
  let output = text;
  const secrets: string[] = [];
  (state.walletDocuments || []).forEach(d => {
    const ref = (d.referenceNumber || '').trim();
    if (ref.length >= 4) secrets.push(ref);
  });
  (state.loyaltyMemberships || []).forEach(l => {
    const num = (l.membershipNumber || '').trim();
    if (num.length >= 5) secrets.push(num);
  });
  secrets.forEach(secret => {
    const escaped = secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    output = output.replace(new RegExp(escaped, 'gi'), '••••[masked]');
  });
  return output;
}
