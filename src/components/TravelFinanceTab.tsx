import React, { useMemo, useState } from 'react';
import {
  Wallet,
  AlertTriangle,
  Plus,
  Pencil,
  Trash2,
  Coins,
  BarChart3,
  ArrowUpRight,
  Sliders,
  Info,
  Check,
  Receipt
} from 'lucide-react';
import type { AppState, Expense, Trip } from '../types';
import { SUPPORTED_CURRENCIES } from '../types';
import { buildFinanceIntelligence, type TripFinanceSummary } from '../utils/financeIntelligence';
import { convertCurrency, formatCurrencyAmount } from '../utils/currency';
import { uid, formatUserDate } from '../utils/helpers';
import { formatBudgetInputValue, getTripBudget, parseBudgetInput, resolveTripCurrency } from '../utils/budget';
import { DashboardCharts } from './DashboardCharts';

interface TravelFinanceTabProps {
  state: AppState;
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onManageCategories: () => void;
  onOpenCurrencyConverter: () => void;
  onShowToast: (msg: string) => void;
}

type FinanceSubTab = 'overview' | 'expenses' | 'currencies' | 'reports';

export const TravelFinanceTab: React.FC<TravelFinanceTabProps> = ({
  state,
  onUpdateTrip,
  onOpenTrip,
  onManageCategories,
  onOpenCurrencyConverter,
  onShowToast
}) => {
  const report = useMemo(() => buildFinanceIntelligence(state), [state]);
  const [subTab, setSubTab] = useState<FinanceSubTab>('overview');

  // Budget & target editor drawer
  const [editingBudgetTripId, setEditingBudgetTripId] = useState<string | null>(null);
  const [budgetAmountInput, setBudgetAmountInput] = useState<string>('');
  const [dailyTargetInput, setDailyTargetInput] = useState<string>('');
  const [budgetReasonInput, setBudgetReasonInput] = useState<string>('');
  const [catBudgetDraft, setCatBudgetDraft] = useState<Record<string, string>>({});

  // Manual expense entry/edit state
  const activeTrips = useMemo(
    () => (state.trips || []).filter(t => t.status !== 'cancelled'),
    [state.trips]
  );
  const [selectedTripId, setSelectedTripId] = useState<string>(() => activeTrips[0]?.id || 'all');
  const [editingExpense, setEditingExpense] = useState<{ tripId: string; expenseId: string } | null>(null);
  const [expTripId, setExpTripId] = useState<string>(() => activeTrips[0]?.id || '');
  const [expDescription, setExpDescription] = useState('');
  const [expCategory, setExpCategory] = useState(() => state.categories[0]?.name || 'Other');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expQty, setExpQty] = useState('1');
  const [expCurrency, setExpCurrency] = useState(report.baseCurrency);
  const [expOriginalCost, setExpOriginalCost] = useState('');
  const [expExchangeRate, setExpExchangeRate] = useState('');
  const [expIsRefund, setExpIsRefund] = useState(false);
  const [expReservationId, setExpReservationId] = useState('');

  const fmtBase = (n: number) => formatCurrencyAmount(n, report.baseCurrency, state.settings);
  const showEstimates = state.settings.financeShowEstimatesInSummary !== false;
  const showConverterBtn = state.settings.enableCurrencyConverter !== false;
  const showRateSource = state.settings.financeShowExchangeRateSource !== false;
  const showCategoryBreakdown = state.settings.financeShowCostBreakdownByCategory !== false;

  const [budgetEditError, setBudgetEditError] = useState<string | null>(null);

  const openBudgetEditor = (summary: TripFinanceSummary) => {
    const trip = state.trips.find(t => t.id === summary.tripId);
    if (!trip) return;
    setEditingBudgetTripId(trip.id);
    setBudgetAmountInput(formatBudgetInputValue(trip));
    setDailyTargetInput(trip.dailySpendTarget != null ? String(trip.dailySpendTarget) : '');
    setBudgetReasonInput('');
    setBudgetEditError(null);
    const draft: Record<string, string> = {};
    (state.categories || []).forEach(c => {
      const val = trip.categoryBudgets?.[c.name];
      draft[c.name] = val != null && val > 0 ? String(val) : '';
    });
    setCatBudgetDraft(draft);
  };

  const handleSaveTripBudgets = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBudgetTripId) return;
    const trip = state.trips.find(t => t.id === editingBudgetTripId);
    if (!trip) return;

    const parsed = parseBudgetInput(budgetAmountInput, { allowEmpty: false });
    if (!parsed.valid || parsed.value == null) {
      setBudgetEditError(parsed.error || 'Enter a valid budget amount.');
      return;
    }

    const tripHome = resolveTripCurrency(trip, state.settings);
    const nextBudget = parsed.value;
    const nextDaily = dailyTargetInput.trim() ? Math.max(0, Number(dailyTargetInput) || 0) : null;
    const nextCatBudgets: Record<string, number> = {};
    Object.entries(catBudgetDraft).forEach(([cat, raw]) => {
      const num = Number(raw);
      if (raw.trim() && Number.isFinite(num) && num > 0) {
        nextCatBudgets[cat] = num;
      }
    });

    const prevBudget = getTripBudget(trip) ?? 0;
    const nextHistory = [...(trip.budgetHistory || [])];
    if (nextBudget !== prevBudget || budgetReasonInput.trim()) {
      nextHistory.unshift({
        id: uid('bhist'),
        ts: Date.now(),
        previousBudget: prevBudget,
        newBudget: nextBudget,
        note: budgetReasonInput.trim() || 'Updated budget / category targets'
      });
    }

    onUpdateTrip(
      {
        ...trip,
        budget: nextBudget,
        dailySpendTarget: nextDaily,
        categoryBudgets: nextCatBudgets,
        budgetHistory: nextHistory.slice(0, 40),
        updatedAt: Date.now()
      },
      {
        action: 'trip-budget-updated',
        detail: `Updated budget & targets for "${trip.name}" (${formatCurrencyAmount(nextBudget, tripHome, state.settings)})`
      }
    );
    setEditingBudgetTripId(null);
    setBudgetEditError(null);
    onShowToast(`Saved budget targets for ${trip.name}`);
  };

  const resetExpenseForm = () => {
    setEditingExpense(null);
    setExpDescription('');
    setExpCategory(state.categories[0]?.name || 'Other');
    setExpDate(new Date().toISOString().slice(0, 10));
    setExpQty('1');
    setExpCurrency(report.baseCurrency);
    setExpOriginalCost('');
    setExpExchangeRate('');
    setExpIsRefund(false);
    setExpReservationId('');
  };

  const startEditExpense = (trip: Trip, exp: Expense) => {
    setEditingExpense({ tripId: trip.id, expenseId: exp.id });
    setExpTripId(trip.id);
    setExpDescription(exp.description);
    setExpCategory(exp.category);
    setExpDate(exp.date || trip.startDate || new Date().toISOString().slice(0, 10));
    setExpQty(String(exp.quantity || 1));
    setExpCurrency((exp.currency || exp.homeCurrency || report.baseCurrency).toUpperCase());
    const orig = exp.originalCost != null ? exp.originalCost : (exp.quantity || 1) * (exp.unitCost || 0);
    setExpOriginalCost(String(Math.abs(orig)));
    setExpExchangeRate(exp.exchangeRate != null ? String(exp.exchangeRate) : '');
    setExpIsRefund(Boolean(exp.isRefund) || (exp.unitCost != null && exp.unitCost < 0));
    setExpReservationId(exp.reservationId || '');
    setSubTab('expenses');
  };

  const handleSaveExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const targetTripId = editingExpense?.tripId || expTripId;
    const trip = state.trips.find(t => t.id === targetTripId);
    if (!trip || !expDescription.trim()) return;

    const qty = Math.max(1, Number(expQty) || 1);
    const rawOriginal = Math.abs(Number(expOriginalCost) || 0);
    const currencyCode = expCurrency.toUpperCase();
    const tripHome = (trip.homeCurrency || report.baseCurrency).toUpperCase();
    const parsedRate = expExchangeRate.trim() ? Number(expExchangeRate) : undefined;

    let baseTotal = rawOriginal;
    let storedRate: number | undefined = parsedRate && parsedRate > 0 ? parsedRate : undefined;
    if (currencyCode !== tripHome) {
      const conv = convertCurrency(rawOriginal, currencyCode, tripHome, storedRate);
      baseTotal = conv.converted;
      storedRate = conv.rate;
    } else {
      storedRate = 1;
    }

    const signedUnitCost = (expIsRefund ? -1 : 1) * (baseTotal / qty);
    const signedOriginal = (expIsRefund ? -1 : 1) * rawOriginal;

    const nextExp: Expense = {
      id: editingExpense?.expenseId || uid('exp'),
      description: expDescription.trim(),
      category: expCategory || 'Other',
      quantity: qty,
      unitCost: Math.round(signedUnitCost * 100) / 100,
      currency: currencyCode,
      originalCost: Math.round(signedOriginal * 100) / 100,
      exchangeRate: storedRate,
      homeCurrency: tripHome,
      date: expDate || null,
      isRefund: expIsRefund,
      reservationId: expReservationId || null
    };

    const nextExpenses = editingExpense
      ? (trip.expenses || []).map(ex => (ex.id === editingExpense.expenseId ? { ...ex, ...nextExp } : ex))
      : [...(trip.expenses || []), nextExp];

    onUpdateTrip(
      { ...trip, expenses: nextExpenses, updatedAt: Date.now() },
      {
        action: editingExpense ? 'expense-updated' : 'expense-added',
        detail: `${editingExpense ? 'Updated' : 'Recorded'} "${nextExp.description}" (${formatCurrencyAmount(rawOriginal, currencyCode)}) on ${trip.name}`
      }
    );
    resetExpenseForm();
    onShowToast(editingExpense ? 'Expense updated' : expIsRefund ? 'Refund recorded' : 'Expense recorded');
  };

  const handleDeleteExpense = (trip: Trip, exp: Expense) => {
    if (!window.confirm(`Delete "${exp.description}" from ${trip.name}?`)) return;
    onUpdateTrip(
      {
        ...trip,
        expenses: (trip.expenses || []).filter(ex => ex.id !== exp.id),
        updatedAt: Date.now()
      },
      { action: 'expense-deleted', detail: `Deleted "${exp.description}" from ${trip.name}` }
    );
    onShowToast('Expense removed');
  };

  const expenseRows = useMemo(() => {
    const rows: { trip: Trip; exp: Expense }[] = [];
    (state.trips || []).forEach(trip => {
      if (selectedTripId !== 'all' && trip.id !== selectedTripId) return;
      (trip.expenses || []).forEach(exp => {
        if (exp.unitCost != null) rows.push({ trip, exp });
      });
    });
    return rows.sort((a, b) => (b.exp.date || `${b.trip.year}-01-01`).localeCompare(a.exp.date || `${a.trip.year}-01-01`));
  }, [state.trips, selectedTripId]);

  const reservationsForFormTrip = useMemo(() => {
    const tid = editingExpense?.tripId || expTripId;
    return (state.reservations || []).filter(r => r.tripId === tid && r.status !== 'cancelled');
  }, [state.reservations, editingExpense?.tripId, expTripId]);

  return (
    <main style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header */}
      <section
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: '16px',
          paddingBottom: '16px',
          borderBottom: '1px solid var(--line)'
        }}
      >
        <div>
          <p className="section-eyebrow" style={{ marginBottom: '4px' }}>
            UNIFIED FINANCIAL INTELLIGENCE · BASE {report.baseCurrency} · THRESHOLD {report.warningThresholdPct}%
          </p>
          <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '28px', color: 'var(--ink)' }}>
            Travel Finance
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: 'var(--ink-soft)', maxWidth: '680px' }}>
            Actual spend, committed bookings, estimated future costs, refunds, and outstanding balances are tracked separately so estimates are never confused with confirmed expenditure.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {showConverterBtn && (
            <button type="button" className="btn-ghost btn-sm" onClick={onOpenCurrencyConverter}>
              <Coins size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
              Currency Converter
            </button>
          )}
          <button type="button" className="btn-ghost btn-sm" onClick={onManageCategories}>
            <Sliders size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
            Categories
          </button>
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => {
              resetExpenseForm();
              setSubTab('expenses');
            }}
          >
            <Plus size={14} style={{ marginRight: '5px', verticalAlign: '-2px' }} />
            Record Expense
          </button>
        </div>
      </section>

      {/* Strict Financial Separation KPI Strip */}
      <section
        aria-label="Financial summary"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: '12px'
        }}
      >
        <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '14px 16px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)' }}>NET ACTUAL SPEND</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '23px', fontWeight: 600, color: 'var(--navy)', margin: '4px 0 2px' }}>
            {fmtBase(report.totals.netActualSpend)}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>
            Gross {fmtBase(report.totals.actualSpend)} · Refunds {fmtBase(report.totals.refunds)}
          </div>
        </div>

        <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '14px 16px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)' }}>COMMITTED UPCOMING</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '23px', fontWeight: 600, color: '#8A6320', margin: '4px 0 2px' }}>
            {fmtBase(report.totals.committedUpcoming)}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>
            Unlinked reservations (no double-count)
          </div>
        </div>

        {showEstimates && (
          <div style={{ background: 'var(--paper)', border: '1px dashed var(--paper-edge)', borderRadius: '8px', padding: '14px 16px' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)' }}>ESTIMATED FUTURE</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '23px', fontWeight: 600, color: 'var(--ink-soft)', margin: '4px 0 2px' }}>
              {fmtBase(report.totals.estimatedFuture)}
            </div>
            <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>
              Estimate only — not confirmed spend
            </div>
          </div>
        )}

        <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '14px 16px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)' }}>TOTAL BUDGETED</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '23px', fontWeight: 600, color: 'var(--ink)', margin: '4px 0 2px' }}>
            {fmtBase(report.totals.budgeted)}
          </div>
          <div style={{ fontSize: '11.5px', color: report.totals.remainingBudget < 0 ? '#9E3427' : '#256B54' }}>
            Remaining: {fmtBase(report.totals.remainingBudget)}
          </div>
        </div>

        <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '14px 16px' }}>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-soft)' }}>OUTSTANDING PAYMENTS</div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '23px', fontWeight: 600, color: report.totals.outstandingPayments > 0 ? '#9E3427' : 'var(--ink)', margin: '4px 0 2px' }}>
            {fmtBase(report.totals.outstandingPayments)}
          </div>
          <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>
            {report.outstandingItems.length} unpaid / part-paid booking{report.outstandingItems.length === 1 ? '' : 's'}
          </div>
        </div>
      </section>

      {/* Rate Disclosure */}
      {showRateSource && (
        <div
          style={{
            background: 'var(--paper-warm)',
            border: '1px solid var(--paper-edge)',
            borderRadius: '8px',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '12px',
            color: 'var(--ink-soft)'
          }}
        >
          <Info size={14} style={{ flexShrink: 0, color: 'var(--brass-dark)' }} />
          <span>{report.rateDisclosure}</span>
        </div>
      )}

      {/* Finance Threshold Warnings */}
      {report.warnings.length > 0 && (
        <section
          aria-label="Budget and finance alerts"
          style={{
            background: '#FCF6F4',
            border: '1px solid #E5C2BC',
            borderRadius: '10px',
            padding: '14px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontFamily: 'var(--font-mono)', color: '#8A2B1F', fontWeight: 600 }}>
            <AlertTriangle size={14} /> FINANCIAL THRESHOLD ALERTS ({report.warnings.length})
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '8px' }}>
            {report.warnings.slice(0, 6).map(w => (
              <div
                key={w.id}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #EBD5D1',
                  borderRadius: '6px',
                  padding: '10px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '8px'
                }}
              >
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--ink)' }}>{w.title}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)', marginTop: '2px' }}>{w.detail}</div>
                </div>
                <button
                  type="button"
                  className="btn-ghost btn-sm"
                  onClick={() => onOpenTrip(w.tripId, 'budget')}
                  title={`Open ${w.tripName} budget`}
                >
                  <ArrowUpRight size={13} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sub-Tabs */}
      <div className="tab-bar" role="tablist" aria-label="Travel Finance views">
        {[
          { id: 'overview', label: `Overview & Trip Budgets (${report.byTrip.length})` },
          { id: 'expenses', label: 'Record & Manage Expenses' },
          { id: 'currencies', label: `Currencies & Outstanding (${report.byCurrency.length})` },
          { id: 'reports', label: 'Reports & Charts' }
        ].map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={subTab === t.id}
            className={`tab-btn ${subTab === t.id ? 'active' : ''}`}
            onClick={() => setSubTab(t.id as FinanceSubTab)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Overview & Trip Budgets */}
      {subTab === 'overview' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {report.byTrip.length === 0 ? (
            <div style={{ padding: '28px', textAlign: 'center', background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '8px', color: 'var(--ink-soft)' }}>
              No active trips found. Create a trip to track budgets, expenses, and forecasts.
            </div>
          ) : (
            report.byTrip.map(summary => {
              const isEditing = editingBudgetTripId === summary.tripId;
              const pct = Math.min(100, Math.max(0, summary.budgetUsedPct));
              const isOver = summary.budget > 0 && summary.netActualSpend + summary.committedSpend > summary.budget;
              const isWarn = !isOver && summary.budgetUsedPct >= report.warningThresholdPct;
              const tripObj = state.trips.find(t => t.id === summary.tripId);

              return (
                <article
                  key={summary.tripId}
                  style={{
                    background: 'var(--paper)',
                    border: '1px solid var(--paper-edge)',
                    borderRadius: '10px',
                    padding: '16px'
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '15px', color: 'var(--ink)' }}>{summary.tripName}</strong>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                          {summary.year} · {summary.country || 'No country'} · {summary.status}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
                        <span>Actual: <strong>{fmtBase(summary.netActualSpend)}</strong></span>
                        <span>Committed: <strong>{fmtBase(summary.committedSpend)}</strong></span>
                        <span>Est. Future: <strong>{fmtBase(summary.estimatedFutureSpend)}</strong></span>
                        <span>Budget: <strong>{fmtBase(summary.budget)}</strong></span>
                        {summary.dailyActualAvg != null && (
                          <span>
                            Daily Avg: <strong>{fmtBase(summary.dailyActualAvg)}/day</strong>
                            {summary.dailySpendTarget != null ? ` (Target ${fmtBase(summary.dailySpendTarget)})` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => (isEditing ? setEditingBudgetTripId(null) : openBudgetEditor(summary))}>
                        <Wallet size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                        {isEditing ? 'Close Targets' : 'Set Budgets & Targets'}
                      </button>
                      <button type="button" className="btn-ghost btn-sm" onClick={() => onOpenTrip(summary.tripId, 'budget')}>
                        Open Trip Ledger →
                      </button>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  {summary.budget > 0 && (
                    <div style={{ marginTop: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '4px' }}>
                        <span>Actual + Committed vs Budget ({summary.budgetUsedPct.toFixed(1)}%)</span>
                        <span style={{ color: summary.remainingBudget < 0 ? '#9E3427' : '#256B54' }}>
                          {summary.remainingBudget < 0 ? `Over by ${fmtBase(Math.abs(summary.remainingBudget))}` : `${fmtBase(summary.remainingBudget)} remaining`}
                        </span>
                      </div>
                      <div style={{ height: '7px', background: 'var(--paper-warm)', borderRadius: '4px', overflow: 'hidden', border: '1px solid var(--paper-edge)' }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            background: isOver ? '#9E3427' : isWarn ? '#B8874F' : '#13293D'
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Category Overruns */}
                  {summary.categoryOverruns.length > 0 && (
                    <div style={{ marginTop: '10px', fontSize: '12px', color: '#8A2B1F' }}>
                      Category alerts:{' '}
                      {summary.categoryOverruns.map(co => `${co.category} (${fmtBase(co.actual)} / ${fmtBase(co.budget)})`).join(' · ')}
                    </div>
                  )}

                  {/* Inline Budget, Category Targets & History Editor */}
                  {isEditing && tripObj && (() => {
                    const tripHome = resolveTripCurrency(tripObj, state.settings);
                    const parsedEditBudget = parseBudgetInput(budgetAmountInput, { allowEmpty: true });
                    const baseConvertedPreview =
                      tripHome !== report.baseCurrency && parsedEditBudget.valid && parsedEditBudget.value != null
                        ? convertCurrency(parsedEditBudget.value, tripHome, report.baseCurrency).converted
                        : null;
                    return (
                    <form
                      onSubmit={handleSaveTripBudgets}
                      style={{
                        marginTop: '14px',
                        paddingTop: '14px',
                        borderTop: '1px solid var(--line)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px'
                      }}
                    >
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                        <div className="field" style={{ margin: 0 }}>
                          <label>Overall Trip Budget ({tripHome})</label>
                          <input
                            type="number"
                            step="any"
                            min={0}
                            placeholder="0.00"
                            value={budgetAmountInput}
                            onChange={e => {
                              setBudgetAmountInput(e.target.value);
                              if (budgetEditError) setBudgetEditError(null);
                            }}
                          />
                          {baseConvertedPreview != null && (
                            <div style={{ fontSize: '11px', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)', marginTop: '3px' }}>
                              ≈ {fmtBase(baseConvertedPreview)} in {report.baseCurrency}
                            </div>
                          )}
                        </div>
                        <div className="field" style={{ margin: 0 }}>
                          <label>Daily Spend Target ({tripHome}/day)</label>
                          <input
                            type="number"
                            step="any"
                            min={0}
                            value={dailyTargetInput}
                            onChange={e => setDailyTargetInput(e.target.value)}
                            placeholder="Optional"
                          />
                        </div>
                        <div className="field" style={{ margin: 0 }}>
                          <label>Budget Revision Note</label>
                          <input
                            type="text"
                            value={budgetReasonInput}
                            onChange={e => setBudgetReasonInput(e.target.value)}
                            placeholder="e.g. Increased hotel allowance"
                          />
                        </div>
                      </div>

                      {budgetEditError && (
                        <div style={{ fontSize: '12px', color: 'var(--red)', fontWeight: 600 }}>
                          {budgetEditError}
                        </div>
                      )}

                      <div>
                        <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '6px' }}>
                          CATEGORY BUDGET TARGETS ({tripHome} · OPTIONAL)
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(155px, 1fr))', gap: '8px' }}>
                          {(state.categories || []).map(cat => (
                            <div key={cat.name} className="field" style={{ margin: 0 }}>
                              <label style={{ fontSize: '11.5px' }}>{cat.name}</label>
                              <input
                                type="number"
                                step="any"
                                min={0}
                                value={catBudgetDraft[cat.name] || ''}
                                onChange={e => setCatBudgetDraft(prev => ({ ...prev, [cat.name]: e.target.value }))}
                                placeholder="No cap"
                              />
                            </div>
                          ))}
                        </div>
                      </div>

                      {(tripObj.budgetHistory?.length || 0) > 0 && (
                        <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)', background: 'var(--paper-warm)', padding: '8px 10px', borderRadius: '6px' }}>
                          <strong>Recent budget history:</strong>{' '}
                          {tripObj.budgetHistory!.slice(0, 3).map(h => (
                            <span key={h.id} style={{ display: 'inline-block', marginRight: '12px' }}>
                              {new Date(h.ts).toISOString().slice(0, 10)}: {formatCurrencyAmount(h.previousBudget, tripHome, state.settings)} → {formatCurrencyAmount(h.newBudget, tripHome, state.settings)}{h.note ? ` (${h.note})` : ''}
                            </span>
                          ))}
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => setEditingBudgetTripId(null)}>Cancel</button>
                        <button type="submit" className="btn-primary btn-sm">
                          <Check size={13} style={{ marginRight: '4px', verticalAlign: '-2px' }} />
                          Save Budget Targets
                        </button>
                      </div>
                    </form>
                    );
                  })()}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* TAB 2: Record & Manage Expenses */}
      {subTab === 'expenses' && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', alignItems: 'start' }}>
          <form
            onSubmit={handleSaveExpense}
            style={{
              background: 'var(--paper)',
              border: '1px solid var(--paper-edge)',
              borderRadius: '10px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: '15px', color: 'var(--ink)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Receipt size={15} /> {editingExpense ? 'Edit Recorded Expense' : 'Record Expense or Refund'}
              </strong>
              {editingExpense && (
                <button type="button" className="btn-ghost btn-sm" onClick={resetExpenseForm}>Cancel Edit</button>
              )}
            </div>

            <div className="field" style={{ margin: 0 }}>
              <label>Trip *</label>
              <select
                required
                disabled={Boolean(editingExpense)}
                value={expTripId}
                onChange={e => setExpTripId(e.target.value)}
              >
                <option value="">Select trip…</option>
                {activeTrips.map(t => (
                  <option key={t.id} value={t.id}>{t.name} ({t.year})</option>
                ))}
              </select>
            </div>

            <div className="field" style={{ margin: 0 }}>
              <label>Description *</label>
              <input
                type="text"
                required
                value={expDescription}
                onChange={e => setExpDescription(e.target.value)}
                placeholder="e.g. Boutique hotel balance, Shinkansen ticket, dinner…"
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div className="field" style={{ margin: 0 }}>
                <label>Category</label>
                <select value={expCategory} onChange={e => setExpCategory(e.target.value)}>
                  {(state.categories || []).map(c => (
                    <option key={c.name} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label>Transaction Date</label>
                <input type="date" value={expDate} onChange={e => setExpDate(e.target.value)} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 80px', gap: '10px' }}>
              <div className="field" style={{ margin: 0 }}>
                <label>Amount (Original) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={expOriginalCost}
                  onChange={e => setExpOriginalCost(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label>Currency</label>
                <select value={expCurrency} onChange={e => setExpCurrency(e.target.value)}>
                  {SUPPORTED_CURRENCIES.map(c => (
                    <option key={c.code} value={c.code}>{c.code} ({c.symbol})</option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label>Qty</label>
                <input type="number" min={1} value={expQty} onChange={e => setExpQty(e.target.value)} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div className="field" style={{ margin: 0 }}>
                <label>Historical Exchange Rate (optional)</label>
                <input
                  type="number"
                  step="0.0001"
                  min="0"
                  value={expExchangeRate}
                  onChange={e => setExpExchangeRate(e.target.value)}
                  placeholder="Auto reference if blank"
                />
              </div>
              <div className="field" style={{ margin: 0 }}>
                <label>Link Reservation (prevents double-count)</label>
                <select value={expReservationId} onChange={e => setExpReservationId(e.target.value)}>
                  <option value="">None (standalone expense)</option>
                  {reservationsForFormTrip.map(r => (
                    <option key={r.id} value={r.id}>
                      {r.supplier} ({r.bookingReference})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', cursor: 'pointer' }}>
              <input type="checkbox" checked={expIsRefund} onChange={e => setExpIsRefund(e.target.checked)} />
              Record as Refund / Credit (deducted from Gross Actual to compute Net Actual Spend)
            </label>

            <button type="submit" className="btn-primary">
              {editingExpense ? 'Update Expense' : expIsRefund ? 'Record Refund' : 'Add Expense to Trip'}
            </button>
          </form>

          {/* Expense Ledger Table */}
          <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '13px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)' }}>
                RECORDED TRANSACTIONS ({expenseRows.length})
              </strong>
              <select value={selectedTripId} onChange={e => setSelectedTripId(e.target.value)} aria-label="Filter expenses by trip">
                <option value="all">All trips</option>
                {activeTrips.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            {expenseRows.length === 0 ? (
              <div style={{ padding: '28px 16px', textAlign: 'center', fontSize: '13px', color: 'var(--ink-soft)' }}>
                No recorded expenses for this filter yet.
              </div>
            ) : (
              <div style={{ maxHeight: '520px', overflowY: 'auto' }}>
                {expenseRows.map(({ trip, exp }) => {
                  const totalBase = (exp.quantity || 1) * (exp.unitCost || 0);
                  const isRef = Boolean(exp.isRefund) || totalBase < 0;
                  return (
                    <div
                      key={`${trip.id}-${exp.id}`}
                      style={{
                        padding: '11px 16px',
                        borderBottom: '1px solid var(--line)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px'
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--ink)' }}>
                          {exp.description}
                          {isRef && (
                            <span style={{ marginLeft: '6px', fontSize: '10px', fontFamily: 'var(--font-mono)', color: '#256B54' }}>
                              [REFUND]
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)', marginTop: '2px' }}>
                          {trip.name} · {exp.category}
                          {exp.date ? ` · ${formatUserDate(exp.date, state.settings)}` : ''}
                          {exp.currency && exp.originalCost != null && exp.currency !== report.baseCurrency
                            ? ` · Original: ${formatCurrencyAmount(exp.originalCost, exp.currency, state.settings)}${exp.exchangeRate ? ` @ ${exp.exchangeRate}` : ''}`
                            : ''}
                          {exp.reservationId ? ' · Linked booking' : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 600, color: isRef ? '#256B54' : 'var(--ink)' }}>
                          {fmtBase(totalBase)}
                        </span>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => startEditExpense(trip, exp)} aria-label={`Edit ${exp.description}`}>
                          <Pencil size={13} />
                        </button>
                        <button type="button" className="btn-ghost btn-sm" onClick={() => handleDeleteExpense(trip, exp)} aria-label={`Delete ${exp.description}`}>
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: Currencies & Outstanding Payments */}
      {subTab === 'currencies' && (
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
          <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
            <div style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '12px' }}>
              MULTI-CURRENCY EXPOSURE (ORIGINAL AMOUNTS PRESERVED)
            </div>
            {report.byCurrency.length === 0 ? (
              <div style={{ fontSize: '13px', color: 'var(--ink-soft)' }}>No multi-currency transactions recorded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {report.byCurrency.map(row => (
                  <div key={row.currency} style={{ padding: '10px 12px', background: 'var(--paper-warm)', borderRadius: '6px', border: '1px solid var(--paper-edge)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '14px', color: 'var(--ink)' }}>{row.currency}</strong>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 600 }}>
                        {formatCurrencyAmount(row.originalTotal, row.currency, state.settings)} → {fmtBase(row.baseEquivalent)}
                      </span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)', marginTop: '3px' }}>
                      {row.transactionCount} transaction{row.transactionCount === 1 ? '' : 's'} · {row.recordedRateCount} with stored historical rate · {row.fallbackRateCount} using reference fallback
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
            <div style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '12px' }}>
              OUTSTANDING RESERVATION BALANCES ({report.outstandingItems.length})
            </div>
            {report.outstandingItems.length === 0 ? (
              <div style={{ fontSize: '13px', color: 'var(--ink-soft)' }}>No unpaid or part-paid reservations currently open.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {report.outstandingItems.map(item => (
                  <div key={item.id} style={{ padding: '10px 12px', background: 'var(--paper-warm)', borderRadius: '6px', border: '1px solid var(--paper-edge)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div>
                      <strong style={{ fontSize: '13px', color: 'var(--ink)' }}>{item.supplier}</strong>
                      <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>
                        {item.tripName} · Ref {item.reference} · {item.paymentStatus.replace(/_/g, ' ')}
                        {item.deadlineDate ? ` · Due ${item.deadlineDate}` : ''}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '12.5px', fontWeight: 600 }}>
                      <div>{fmtBase(item.amountBase)}</div>
                      {item.currency !== report.baseCurrency && (
                        <div style={{ fontSize: '11px', color: 'var(--ink-soft)' }}>{formatCurrencyAmount(item.originalAmount, item.currency, state.settings)}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 4: Multi-Dimensional Reports & Preserved Charts */}
      {subTab === 'reports' && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
            {/* By Year */}
            <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
              <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <BarChart3 size={13} /> BY YEAR
              </div>
              {report.byYear.map(row => (
                <div key={row.year} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                  <span><strong>{row.year}</strong> ({row.tripCount} trips)</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{fmtBase(row.actual)} / {fmtBase(row.budgeted)}</span>
                </div>
              ))}
            </div>

            {/* By Country */}
            <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
              <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '10px' }}>
                BY COUNTRY
              </div>
              {report.byCountry.slice(0, 8).map(row => (
                <div key={row.country} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                  <span><strong>{row.country}</strong> ({row.tripCount})</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{fmtBase(row.actual)}</span>
                </div>
              ))}
            </div>

            {/* By Category */}
            {showCategoryBreakdown && (
              <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
                <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '10px' }}>
                  BY CATEGORY (ACTUAL + COMMITTED)
                </div>
                {report.byCategory.slice(0, 8).map(row => (
                  <div key={row.category} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: row.color }} />
                      {row.category}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{fmtBase(row.actual + row.committed)}</span>
                  </div>
                ))}
              </div>
            )}

            {/* By Period */}
            <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
              <div style={{ fontSize: '11.5px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '10px' }}>
                BY TRAVEL PERIOD (YYYY-MM)
              </div>
              {report.byPeriod.length === 0 ? (
                <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>Add dates to expenses or trips for monthly reporting.</div>
              ) : (
                report.byPeriod.slice(0, 8).map(row => (
                  <div key={row.period} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{row.period}</span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{fmtBase(row.actual + row.committed)}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Preserved DashboardCharts */}
          <div style={{ background: 'var(--paper)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px' }}>
            <div style={{ fontSize: '12px', fontFamily: 'var(--font-mono)', color: 'var(--ink-soft)', marginBottom: '12px' }}>
              INTERACTIVE BUDGET &amp; SPEND VISUALISATIONS
            </div>
            <DashboardCharts trips={state.trips} categories={state.categories} settings={state.settings} />
          </div>
        </section>
      )}
    </main>
  );
};
