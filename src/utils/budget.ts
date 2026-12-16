import type { Settings, Trip } from '../types.ts';
import { convertCurrency } from './currency.ts';
import { resolveTripSettings } from './settingsRegistry.ts';
import { tripTotal } from './helpers.ts';

export interface ParsedBudgetInput {
  valid: boolean;
  value: number | null;
  error?: string;
}

export interface TripBudgetBreakdown {
  /** Authoritative trip budget in the trip's home currency; null only when unset/invalid at runtime */
  budget: number | null;
  hasExplicitBudget: boolean;
  /** Numeric budget for arithmetic (0 when unset or 0) */
  budgetAmount: number;
  /** Confirmed actual spend (from populated expenses) in the trip's home currency */
  actualSpend: number;
  /** Planned + manual estimated costs (strictly distinct from actualSpend) */
  estimatedTotal: number;
  /** Remaining budget (budget - actualSpend), null if budget is unset */
  remaining: number | null;
  /** Positive overrun amount when actualSpend > budget (or 0) */
  overBudgetBy: number;
  /** True when an explicit budget exists and actualSpend strictly exceeds it */
  isOverBudget: boolean;
  /** Used percentage (0..100+); null when budget is <= 0 or unset */
  usedPct: number | null;
  travelers: number;
  budgetPerPerson: number | null;
  spentPerPerson: number | null;
  currency: string;
  effectiveSettings?: Settings;
}

export interface PortfolioBudgetTotals {
  currency: string;
  totalBudget: number;
  totalSpent: number;
  variance: number;
  liveCount: number;
  upcomingCount: number;
  hasMultiCurrencyTrips: boolean;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * Resolves the authoritative currency code for a trip, honouring per-trip settings overrides,
 * explicit trip.homeCurrency, and global settings.homeCurrency.
 */
export function resolveTripCurrency(trip?: Trip | null, settings?: Settings | null): string {
  const tripOverrideCurrency = trip?.settingsOverride?.homeCurrency;
  if (tripOverrideCurrency) return String(tripOverrideCurrency).toUpperCase();
  if (trip?.homeCurrency) return String(trip.homeCurrency).toUpperCase();
  if (settings?.homeCurrency) return String(settings.homeCurrency).toUpperCase();
  return 'GBP';
}

/**
 * Returns the authoritative numeric budget for a trip, preserving legitimate `0`
 * while distinguishing genuinely unset (`null`/`undefined`) or non-finite values.
 */
export function getTripBudget(trip?: Pick<Trip, 'budget'> | null): number | null {
  const raw: unknown = trip?.budget;
  if (raw == null) return null;
  if (typeof raw === 'string' && raw.trim() === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return round2(Math.max(0, n));
}

/**
 * Formats an existing trip budget into a form input string without substituting
 * `'0'` when unset or dropping legitimate `'0'` when explicitly set to 0.
 */
export function formatBudgetInputValue(trip?: Pick<Trip, 'budget'> | null): string {
  const b = getTripBudget(trip);
  return b == null ? '' : String(b);
}

/**
 * Parses and validates user-entered budget text.
 * - Rejects negative numbers and non-numeric strings instead of silently turning them into 0.
 * - Preserves legitimate `0` (`"0"`, `"0.00"`).
 * - Treats blank input according to `allowEmpty`.
 */
export function parseBudgetInput(
  raw: string | number | null | undefined,
  options: { allowEmpty?: boolean } = {}
): ParsedBudgetInput {
  if (raw == null || (typeof raw === 'string' && raw.trim() === '')) {
    if (options.allowEmpty) return { valid: true, value: null };
    return {
      valid: false,
      value: null,
      error: 'Enter a trip budget amount (enter 0 for a zero-budget trip).'
    };
  }
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(n)) {
    return {
      valid: false,
      value: null,
      error: 'Budget must be a valid number.'
    };
  }
  if (n < 0) {
    return {
      valid: false,
      value: null,
      error: 'Budget cannot be negative.'
    };
  }
  return { valid: true, value: round2(n) };
}

/**
 * Computes planned + manual estimated costs for a trip, keeping them strictly distinct
 * from confirmed actual expenses.
 */
export function computeTripEstimatedTotal(trip: Trip): number {
  const planSum = (trip.planItems || [])
    .filter(i => i.cost != null)
    .reduce(
      (sum, item) =>
        sum +
        Math.max(0, Number(item.estimateQuantity == null ? 1 : item.estimateQuantity) || 0) *
          Math.max(0, Number(item.cost) || 0),
      0
    );
  const manualSum = (trip.manualEstimates || []).reduce(
    (sum, est) => sum + Math.max(0, Number(est.quantity) || 0) * Math.max(0, Number(est.unitCost) || 0),
    0
  );
  return round2(planSum + manualSum);
}

/**
 * Single authoritative breakdown of a trip's budget, confirmed actual spend,
 * planned estimates, remaining allowance, and per-person figures.
 */
export function getTripBudgetBreakdown(trip: Trip, settings?: Settings | null): TripBudgetBreakdown {
  const effectiveSettings = settings ? resolveTripSettings(settings, trip) : undefined;
  const currency = resolveTripCurrency(trip, settings);
  const budget = getTripBudget(trip);
  const hasExplicitBudget = budget != null;
  const budgetAmount = budget ?? 0;
  const actualSpend = round2(tripTotal(trip));
  const estimatedTotal = computeTripEstimatedTotal(trip);
  const remaining = hasExplicitBudget ? round2(budgetAmount - actualSpend) : null;
  const isOverBudget = hasExplicitBudget && actualSpend > budgetAmount && (budgetAmount > 0 || actualSpend > 0);
  const overBudgetBy = isOverBudget ? round2(actualSpend - budgetAmount) : 0;
  const usedPct = hasExplicitBudget && budgetAmount > 0 ? Math.round((actualSpend / budgetAmount) * 100) : null;
  const travelers = Math.max(1, Number(trip.travelers) || 1);
  const budgetPerPerson = hasExplicitBudget && travelers > 1 ? round2(budgetAmount / travelers) : null;
  const spentPerPerson = travelers > 1 ? round2(actualSpend / travelers) : null;

  return {
    budget,
    hasExplicitBudget,
    budgetAmount,
    actualSpend,
    estimatedTotal,
    remaining,
    overBudgetBy,
    isOverBudget,
    usedPct,
    travelers,
    budgetPerPerson,
    spentPerPerson,
    currency,
    effectiveSettings
  };
}

/**
 * Converts a monetary amount stored in a trip's home currency into a target portfolio currency.
 */
export function convertTripAmount(
  amount: number,
  trip: Trip,
  targetCurrency: string,
  settings?: Settings | null
): number {
  const tripCur = resolveTripCurrency(trip, settings);
  const target = (targetCurrency || 'GBP').toUpperCase();
  if (!amount || tripCur === target) return round2(amount);
  return round2(convertCurrency(amount, tripCur, target).converted);
}

/**
 * Aggregates portfolio-level Budgeted, Spent, Variance, and Trip counts across active trips,
 * converting multi-currency trips cleanly into the global home currency.
 */
export function getPortfolioBudgetTotals(
  trips: Trip[],
  settings?: Settings | null
): PortfolioBudgetTotals {
  const currency = (settings?.homeCurrency || 'GBP').toUpperCase();
  const live = (trips || []).filter(t => t.status !== 'cancelled');
  const seenCurrencies = new Set<string>();
  let totalBudget = 0;
  let totalSpent = 0;

  live.forEach(t => {
    const tripCur = resolveTripCurrency(t, settings);
    seenCurrencies.add(tripCur);
    const budgetVal = getTripBudget(t) ?? 0;
    const spentVal = tripTotal(t);
    totalBudget += convertTripAmount(budgetVal, t, currency, settings);
    totalSpent += convertTripAmount(spentVal, t, currency, settings);
  });

  totalBudget = round2(totalBudget);
  totalSpent = round2(totalSpent);

  return {
    currency,
    totalBudget,
    totalSpent,
    variance: round2(totalBudget - totalSpent),
    liveCount: live.length,
    upcomingCount: (trips || []).filter(t => t.status === 'upcoming' && !t.isArchived).length,
    hasMultiCurrencyTrips: seenCurrencies.size > 1 || (seenCurrencies.size === 1 && !seenCurrencies.has(currency))
  };
}
