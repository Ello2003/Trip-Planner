import type { AppState, Expense, ReservationItem, Trip } from '../types.ts';
import { convertCurrency } from './currency.ts';
import { tripDuration } from './helpers.ts';
import { getTripBudget, resolveTripCurrency } from './budget.ts';

export interface FinanceWarning {
  id: string;
  severity: 'critical' | 'attention';
  tripId: string;
  tripName: string;
  scope: 'trip_budget' | 'category_budget' | 'daily_target' | 'outstanding_payment';
  title: string;
  detail: string;
}

export interface TripFinanceSummary {
  tripId: string;
  tripName: string;
  year: number;
  country: string;
  status: Trip['status'];
  budget: number;
  actualSpend: number;
  refunds: number;
  netActualSpend: number;
  committedSpend: number;
  estimatedFutureSpend: number;
  forecastTotal: number;
  remainingBudget: number;
  budgetUsedPct: number;
  outstandingPayments: number;
  days: number | null;
  dailyActualAvg: number | null;
  dailySpendTarget: number | null;
  categoryActuals: Record<string, number>;
  categoryBudgets: Record<string, number>;
  categoryOverruns: { category: string; actual: number; budget: number; pct: number }[];
}

export interface CurrencySummaryRow {
  currency: string;
  originalTotal: number;
  baseEquivalent: number;
  transactionCount: number;
  recordedRateCount: number;
  fallbackRateCount: number;
}

export interface FinanceIntelligenceReport {
  baseCurrency: string;
  warningThresholdPct: number;
  totals: {
    budgeted: number;
    actualSpend: number;
    refunds: number;
    netActualSpend: number;
    committedUpcoming: number;
    estimatedFuture: number;
    forecastTotal: number;
    remainingBudget: number;
    outstandingPayments: number;
  };
  byTrip: TripFinanceSummary[];
  byCategory: { category: string; actual: number; estimated: number; committed: number; color: string }[];
  byYear: { year: number; budgeted: number; actual: number; committed: number; estimated: number; tripCount: number }[];
  byCountry: { country: string; actual: number; budgeted: number; tripCount: number }[];
  byCurrency: CurrencySummaryRow[];
  byPeriod: { period: string; actual: number; committed: number }[];
  outstandingItems: {
    id: string;
    tripId: string;
    tripName: string;
    supplier: string;
    reference: string;
    amountBase: number;
    originalAmount: number;
    currency: string;
    paymentStatus: string;
    deadlineDate?: string | null;
  }[];
  warnings: FinanceWarning[];
  usesFallbackRates: boolean;
  rateDisclosure: string;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function expenseBaseAmount(
  exp: Expense,
  tripHomeCurrency: string,
  baseCurrency: string
): { amountBase: number; origCurrency: string; origAmount: number; usedFallback: boolean } {
  const qty = Math.max(0, Number(exp.quantity) || 0);
  const unit = Number(exp.unitCost || 0);
  const storedHomeAmount = qty * unit;
  const origCurrency = (exp.currency || exp.homeCurrency || tripHomeCurrency || baseCurrency).toUpperCase();
  const origAmount = exp.originalCost != null && Number.isFinite(exp.originalCost) ? Number(exp.originalCost) : storedHomeAmount;

  // Preserve historical exchangeRate if stored and currencies match
  if (origCurrency === baseCurrency.toUpperCase()) {
    return { amountBase: round2(storedHomeAmount), origCurrency, origAmount: round2(origAmount), usedFallback: false };
  }
  if (
    exp.exchangeRate != null &&
    exp.exchangeRate > 0 &&
    (exp.homeCurrency || tripHomeCurrency || 'GBP').toUpperCase() === baseCurrency.toUpperCase()
  ) {
    return {
      amountBase: round2(storedHomeAmount),
      origCurrency,
      origAmount: round2(origAmount),
      usedFallback: false
    };
  }
  const conv = convertCurrency(origAmount, origCurrency, baseCurrency, exp.exchangeRate || undefined);
  return {
    amountBase: round2(conv.converted),
    origCurrency,
    origAmount: round2(origAmount),
    usedFallback: !(exp.exchangeRate && exp.exchangeRate > 0)
  };
}

function reservationCategoryToExpenseCategory(res: ReservationItem): string {
  switch (res.category) {
    case 'air':
      return 'Flights';
    case 'accommodation':
      return 'Hotels';
    case 'transport':
      return 'Transportation';
    case 'activity':
      return 'Excursions';
    default:
      return res.customCategoryLabel || 'Other';
  }
}

/**
 * Computes unified Travel Finance Intelligence across all trips, expenses, estimates,
 * and reservations while strictly separating Actual, Committed, Estimated, Budgeted,
 * Outstanding, and Refunded amounts without double-counting linked reservations.
 */
export function buildFinanceIntelligence(state: AppState): FinanceIntelligenceReport {
  const baseCurrency = (state.settings?.homeCurrency || 'GBP').toUpperCase();
  const warningThresholdPct = Math.max(10, Math.min(100, Number(state.settings?.financeWarningThresholdPct ?? 85)));

  const categoryColorMap = new Map((state.categories || []).map(c => [c.name, c.color]));
  const catAgg = new Map<string, { actual: number; estimated: number; committed: number }>();
  const yearAgg = new Map<number, { budgeted: number; actual: number; committed: number; estimated: number; tripCount: number }>();
  const countryAgg = new Map<string, { actual: number; budgeted: number; tripCount: number }>();
  const currencyAgg = new Map<string, CurrencySummaryRow>();
  const periodAgg = new Map<string, { actual: number; committed: number }>();
  const warnings: FinanceWarning[] = [];
  const outstandingItems: FinanceIntelligenceReport['outstandingItems'] = [];
  const byTrip: TripFinanceSummary[] = [];

  let usesFallbackRates = false;

  const touchCategory = (name: string) => {
    const key = name || 'Other';
    let row = catAgg.get(key);
    if (!row) {
      row = { actual: 0, estimated: 0, committed: 0 };
      catAgg.set(key, row);
    }
    return row;
  };

  const recordCurrency = (currency: string, origAmt: number, baseAmt: number, usedFallback: boolean) => {
    const code = (currency || baseCurrency).toUpperCase();
    let row = currencyAgg.get(code);
    if (!row) {
      row = {
        currency: code,
        originalTotal: 0,
        baseEquivalent: 0,
        transactionCount: 0,
        recordedRateCount: 0,
        fallbackRateCount: 0
      };
      currencyAgg.set(code, row);
    }
    row.originalTotal = round2(row.originalTotal + origAmt);
    row.baseEquivalent = round2(row.baseEquivalent + baseAmt);
    row.transactionCount += 1;
    if (usedFallback) {
      row.fallbackRateCount += 1;
      usesFallbackRates = true;
    } else {
      row.recordedRateCount += 1;
    }
  };

  const touchPeriod = (dateStr?: string | null, fallbackYear?: number) => {
    const period = dateStr && /^\d{4}-\d{2}/.test(dateStr) ? dateStr.slice(0, 7) : fallbackYear ? `${fallbackYear}-00` : 'Undated';
    let row = periodAgg.get(period);
    if (!row) {
      row = { actual: 0, committed: 0 };
      periodAgg.set(period, row);
    }
    return row;
  };

  let totalBudgeted = 0;
  let totalActual = 0;
  let totalRefunds = 0;
  let totalCommittedUpcoming = 0;
  let totalEstimatedFuture = 0;
  let totalOutstanding = 0;

  (state.trips || []).forEach(trip => {
    if (trip.status === 'cancelled') return;

    const tripHome = resolveTripCurrency(trip, state.settings);
    const tripBudgetRaw = getTripBudget(trip) ?? 0;
    const budgetConv =
      tripHome === baseCurrency ? { converted: tripBudgetRaw } : convertCurrency(tripBudgetRaw, tripHome, baseCurrency);
    const tripBudget = round2(budgetConv.converted);

    const linkedReservationIds = new Set<string>();
    const recordedExpenseIds = new Set<string>();
    const categoryActuals: Record<string, number> = {};
    let tripActual = 0;
    let tripRefunds = 0;

    // 1. Actual recorded expenses (distinct from estimates)
    (trip.expenses || []).forEach(exp => {
      if (exp.unitCost == null) return; // Blank mirror rows are NOT actual spend
      recordedExpenseIds.add(exp.id);
      if (exp.reservationId) linkedReservationIds.add(exp.reservationId);

      const { amountBase, origCurrency, origAmount, usedFallback } = expenseBaseAmount(exp, tripHome, baseCurrency);
      const isRefund = Boolean(exp.isRefund) || amountBase < 0;

      if (isRefund) {
        const absRefund = Math.abs(amountBase);
        tripRefunds = round2(tripRefunds + absRefund);
        return;
      }

      tripActual = round2(tripActual + amountBase);
      const cat = exp.category || 'Other';
      categoryActuals[cat] = round2((categoryActuals[cat] || 0) + amountBase);
      touchCategory(cat).actual = round2(touchCategory(cat).actual + amountBase);
      recordCurrency(origCurrency, origAmount, amountBase, usedFallback);
      const p = touchPeriod(exp.date || trip.startDate, trip.year);
      p.actual = round2(p.actual + amountBase);
    });

    // 2. Reservations: Committed expenditure (without duplicating linked expenses), Refunds & Outstanding Payments
    let tripCommitted = 0;
    let tripOutstanding = 0;
    const tripReservations = (state.reservations || []).filter(r => r.tripId === trip.id);

    tripReservations.forEach(res => {
      if (res.cost == null || res.cost <= 0) return;
      const resCurrency = (res.currency || baseCurrency).toUpperCase();
      const conv =
        resCurrency === baseCurrency
          ? { converted: res.cost, rate: 1 }
          : convertCurrency(res.cost, resCurrency, baseCurrency);
      const amountBase = round2(conv.converted);
      const usedFallback = resCurrency !== baseCurrency;

      if (res.status === 'refund_received' || res.paymentStatus === 'refunded') {
        tripRefunds = round2(tripRefunds + amountBase);
        return;
      }
      if (res.status === 'cancelled') return;

      const alreadyRecordedAsExpense =
        linkedReservationIds.has(res.id) ||
        Boolean(res.linkedExpenseId && recordedExpenseIds.has(res.linkedExpenseId));
      if (!alreadyRecordedAsExpense) {
        tripCommitted = round2(tripCommitted + amountBase);
        const cat = reservationCategoryToExpenseCategory(res);
        touchCategory(cat).committed = round2(touchCategory(cat).committed + amountBase);
        recordCurrency(resCurrency, res.cost, amountBase, usedFallback);
        const p = touchPeriod(res.startDate || trip.startDate, trip.year);
        p.committed = round2(p.committed + amountBase);
      }

      if (res.paymentStatus === 'unpaid' || res.paymentStatus === 'part_paid' || res.status === 'awaiting_payment') {
        tripOutstanding = round2(tripOutstanding + amountBase);
        outstandingItems.push({
          id: res.id,
          tripId: trip.id,
          tripName: trip.name,
          supplier: res.supplier,
          reference: res.bookingReference,
          amountBase,
          originalAmount: res.cost,
          currency: resCurrency,
          paymentStatus: res.paymentStatus,
          deadlineDate: res.cancellationDeadline || null
        });
      }
    });

    // 3. Estimated future expenditure (explicitly NEVER counted as confirmed actual spend)
    let tripEstimated = 0;
    const populatedActualIds = new Set(
      (trip.expenses || []).filter(e => e.unitCost != null).map(e => e.id)
    );

    (trip.manualEstimates || []).forEach(est => {
      if (est.actualExpenseId && populatedActualIds.has(est.actualExpenseId)) return;
      const amt = round2(Math.max(0, Number(est.quantity || 1) * Number(est.unitCost || 0)));
      if (amt <= 0) return;
      tripEstimated = round2(tripEstimated + amt);
      touchCategory(est.category || 'Other').estimated = round2(touchCategory(est.category || 'Other').estimated + amt);
    });

    (trip.planItems || []).forEach(item => {
      if (item.status === 'cancelled' || item.cost == null || item.cost <= 0) return;
      if (item.actualExpenseId && populatedActualIds.has(item.actualExpenseId)) return;
      const qty = Math.max(0, Number(item.estimateQuantity == null ? 1 : item.estimateQuantity));
      const amt = round2(qty * Number(item.cost));
      if (amt <= 0) return;
      tripEstimated = round2(tripEstimated + amt);
      const cat = item.estimateCategory || 'Other';
      touchCategory(cat).estimated = round2(touchCategory(cat).estimated + amt);
    });

    const netActual = round2(Math.max(0, tripActual - tripRefunds));
    const committedAndActual = round2(netActual + tripCommitted);
    const forecastTotal = round2(netActual + tripCommitted + tripEstimated);
    const remainingBudget = round2(tripBudget - committedAndActual);
    const budgetUsedPct = tripBudget > 0 ? Math.round((committedAndActual / tripBudget) * 100) : 0;
    const days = tripDuration(trip);
    const dailyActualAvg = days && days > 0 ? round2(netActual / days) : null;
    const dailyTargetRaw = trip.dailySpendTarget != null && trip.dailySpendTarget > 0 ? trip.dailySpendTarget : null;
    const dailySpendTarget =
      dailyTargetRaw != null
        ? round2(
            tripHome === baseCurrency
              ? dailyTargetRaw
              : convertCurrency(dailyTargetRaw, tripHome, baseCurrency).converted
          )
        : null;

    // Category budget checks (converted from trip home currency to portfolio base currency)
    const rawCatBudgets = trip.categoryBudgets || {};
    const categoryBudgets: Record<string, number> = {};
    const categoryOverruns: TripFinanceSummary['categoryOverruns'] = [];
    Object.entries(rawCatBudgets).forEach(([cat, rawTarget]) => {
      if (!rawTarget || rawTarget <= 0) return;
      const target =
        tripHome === baseCurrency
          ? round2(rawTarget)
          : round2(convertCurrency(rawTarget, tripHome, baseCurrency).converted);
      categoryBudgets[cat] = target;
      const actual = categoryActuals[cat] || 0;
      const pct = Math.round((actual / target) * 100);
      if (pct >= warningThresholdPct) {
        categoryOverruns.push({ category: cat, actual, budget: target, pct });
        warnings.push({
          id: `warn-cat-${trip.id}-${cat}`,
          severity: pct >= 100 ? 'critical' : 'attention',
          tripId: trip.id,
          tripName: trip.name,
          scope: 'category_budget',
          title: `${trip.name}: ${cat} at ${pct}% of category budget`,
          detail: `Actual ${cat} spend (${actual.toFixed(2)} ${baseCurrency}) vs category target (${target.toFixed(2)} ${baseCurrency}).`
        });
      }
    });

    // Overall budget warning
    if (tripBudget > 0 && budgetUsedPct >= warningThresholdPct) {
      warnings.push({
        id: `warn-trip-${trip.id}`,
        severity: budgetUsedPct >= 100 ? 'critical' : 'attention',
        tripId: trip.id,
        tripName: trip.name,
        scope: 'trip_budget',
        title:
          budgetUsedPct >= 100
            ? `${trip.name} exceeds budget (${budgetUsedPct}%)`
            : `${trip.name} reached ${budgetUsedPct}% of budget (threshold ${warningThresholdPct}%)`,
        detail: `Net actual spend ${netActual.toFixed(2)} ${baseCurrency} against ${tripBudget.toFixed(2)} ${baseCurrency} budget (forecast incl. committed/estimates: ${forecastTotal.toFixed(2)} ${baseCurrency}).`
      });
    }

    // Daily spend target warning
    if (dailySpendTarget && dailyActualAvg != null && dailyActualAvg > dailySpendTarget) {
      warnings.push({
        id: `warn-daily-${trip.id}`,
        severity: 'attention',
        tripId: trip.id,
        tripName: trip.name,
        scope: 'daily_target',
        title: `${trip.name} daily average exceeds target`,
        detail: `Recorded average ${dailyActualAvg.toFixed(2)}/day vs target ${dailySpendTarget.toFixed(2)}/day over ${days} day(s).`
      });
    }

    byTrip.push({
      tripId: trip.id,
      tripName: trip.name,
      year: trip.year,
      country: trip.country || 'Unspecified',
      status: trip.status,
      budget: tripBudget,
      actualSpend: tripActual,
      refunds: tripRefunds,
      netActualSpend: netActual,
      committedSpend: tripCommitted,
      estimatedFutureSpend: tripEstimated,
      forecastTotal,
      remainingBudget,
      budgetUsedPct,
      outstandingPayments: tripOutstanding,
      days,
      dailyActualAvg,
      dailySpendTarget,
      categoryActuals,
      categoryBudgets,
      categoryOverruns
    });

    totalBudgeted = round2(totalBudgeted + tripBudget);
    totalActual = round2(totalActual + tripActual);
    totalRefunds = round2(totalRefunds + tripRefunds);
    if (trip.status === 'upcoming' && !trip.isArchived) {
      totalCommittedUpcoming = round2(totalCommittedUpcoming + tripCommitted);
      totalEstimatedFuture = round2(totalEstimatedFuture + tripEstimated);
    }
    totalOutstanding = round2(totalOutstanding + tripOutstanding);

    // Year aggregate
    const yRow = yearAgg.get(trip.year) || { budgeted: 0, actual: 0, committed: 0, estimated: 0, tripCount: 0 };
    yRow.budgeted = round2(yRow.budgeted + tripBudget);
    yRow.actual = round2(yRow.actual + netActual);
    yRow.committed = round2(yRow.committed + tripCommitted);
    yRow.estimated = round2(yRow.estimated + tripEstimated);
    yRow.tripCount += 1;
    yearAgg.set(trip.year, yRow);

    // Country aggregate
    const countryKey = trip.country?.trim() || 'Unspecified';
    const cRow = countryAgg.get(countryKey) || { actual: 0, budgeted: 0, tripCount: 0 };
    cRow.actual = round2(cRow.actual + netActual);
    cRow.budgeted = round2(cRow.budgeted + tripBudget);
    cRow.tripCount += 1;
    countryAgg.set(countryKey, cRow);
  });

  if (outstandingItems.length > 0) {
    warnings.push({
      id: 'warn-outstanding-payments',
      severity: 'attention',
      tripId: outstandingItems[0].tripId,
      tripName: outstandingItems[0].tripName,
      scope: 'outstanding_payment',
      title: `${outstandingItems.length} reservation(s) have unpaid or part-paid balances`,
      detail: `Total outstanding reservation balance: ${totalOutstanding.toFixed(2)} ${baseCurrency}.`
    });
  }

  const netActualSpend = round2(Math.max(0, totalActual - totalRefunds));

  return {
    baseCurrency,
    warningThresholdPct,
    totals: {
      budgeted: totalBudgeted,
      actualSpend: totalActual,
      refunds: totalRefunds,
      netActualSpend,
      committedUpcoming: totalCommittedUpcoming,
      estimatedFuture: totalEstimatedFuture,
      forecastTotal: round2(netActualSpend + totalCommittedUpcoming + totalEstimatedFuture),
      remainingBudget: round2(totalBudgeted - (netActualSpend + totalCommittedUpcoming)),
      outstandingPayments: totalOutstanding
    },
    byTrip: byTrip.sort((a, b) => b.year - a.year || b.netActualSpend - a.netActualSpend),
    byCategory: [...catAgg.entries()]
      .map(([category, vals]) => ({
        category,
        ...vals,
        color: categoryColorMap.get(category) || '#5b6672'
      }))
      .sort((a, b) => b.actual + b.committed - (a.actual + a.committed)),
    byYear: [...yearAgg.entries()]
      .map(([year, vals]) => ({ year, ...vals }))
      .sort((a, b) => b.year - a.year),
    byCountry: [...countryAgg.entries()]
      .map(([country, vals]) => ({ country, ...vals }))
      .sort((a, b) => b.actual - a.actual),
    byCurrency: [...currencyAgg.values()].sort((a, b) => b.baseEquivalent - a.baseEquivalent),
    byPeriod: [...periodAgg.entries()]
      .map(([period, vals]) => ({ period, ...vals }))
      .sort((a, b) => b.period.localeCompare(a.period)),
    outstandingItems,
    warnings,
    usesFallbackRates,
    rateDisclosure: usesFallbackRates
      ? 'Transactions with recorded historical exchange rates retain their exact stored rates. Foreign amounts without a recorded rate are converted using built-in reference rates; enter manual rates on any expense for exact bank/card reconciliation.'
      : 'All foreign-currency transactions use recorded historical exchange rates or match your base currency.'
  };
}
