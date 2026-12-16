import React, { useEffect, useState } from 'react';
import { Coins, Pencil, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { Trip, Category, Expense, PlanItem, ManualEstimate, Settings } from '../types';
import {
  numVal,
  parseQty,
  parseMoney,
  lineTotal,
  singleLine,
  extractMapEmbedUrl,
  uid
} from '../utils/helpers';
import { removeBlankActual, resolveExpenseCategory } from '../utils/storage';
import { formatCurrencyAmount, getCurrencyInfo } from '../utils/currency';
import {
  formatBudgetInputValue,
  getTripBudgetBreakdown,
  parseBudgetInput
} from '../utils/budget';
import { TripDocumentsPanel } from './TripDocumentsPanel';

interface BudgetTabProps {
  trip: Trip;
  categories: Category[];
  settings?: Settings;
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onOpenAddExpenseModal: () => void;
  onOpenAddEstimateModal: () => void;
  onOpenCurrencyConverter?: () => void;
  onEditTrip?: () => void;
}

export const BudgetTab: React.FC<BudgetTabProps> = ({
  trip,
  categories,
  settings,
  onUpdateTrip,
  onOpenAddExpenseModal,
  onOpenAddEstimateModal,
  onOpenCurrencyConverter,
  onEditTrip
}) => {
  const [mapEditMode, setMapEditMode] = useState(false);
  const [mapInputUrl, setMapInputUrl] = useState(trip.mapEmbedUrl || '');
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(() => formatBudgetInputValue(trip));
  const [budgetNoteDraft, setBudgetNoteDraft] = useState('');
  const [budgetError, setBudgetError] = useState<string | null>(null);

  useEffect(() => {
    setBudgetDraft(formatBudgetInputValue(trip));
    setBudgetError(null);
  }, [trip.id, trip.budget]);

  const breakdown = getTripBudgetBreakdown(trip, settings);
  const spent = breakdown.actualSpend;
  const totalEstimated = breakdown.estimatedTotal;
  const tripCurrency = breakdown.currency;
  const currencySymbol = getCurrencyInfo(tripCurrency).symbol;
  const fmtTrip = (n: number | null | undefined) =>
    n == null ? 'Not set' : formatCurrencyAmount(n, tripCurrency, breakdown.effectiveSettings);

  // Filter planned items with estimated cost
  const estimatedItems = trip.planItems
    .filter(i => i.cost != null)
    .sort((a, b) => a.sheet.localeCompare(b.sheet));

  const handleSaveInlineBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseBudgetInput(budgetDraft, { allowEmpty: false });
    if (!parsed.valid || parsed.value == null) {
      setBudgetError(parsed.error || 'Enter a valid budget amount.');
      return;
    }

    const prevBudget = breakdown.budget ?? 0;
    const nextBudget = parsed.value;
    const nextHistory = [...(trip.budgetHistory || [])];
    if (nextBudget !== prevBudget || budgetNoteDraft.trim() || !breakdown.hasExplicitBudget) {
      nextHistory.unshift({
        id: uid('bhist'),
        ts: Date.now(),
        previousBudget: prevBudget,
        newBudget: nextBudget,
        note: budgetNoteDraft.trim() || 'Updated in Trip Budget'
      });
    }

    onUpdateTrip(
      {
        ...trip,
        budget: nextBudget,
        budgetHistory: nextHistory.slice(0, 40),
        updatedAt: Date.now()
      },
      {
        action: 'trip-budget-updated',
        detail: `Updated budget for "${trip.name}" to ${fmtTrip(nextBudget)}`
      }
    );
    setEditingBudget(false);
    setBudgetNoteDraft('');
    setBudgetError(null);
  };

  // Handlers for Estimated Costs
  const handlePlannedEstimateChange = (
    item: PlanItem,
    field: 'name' | 'category' | 'qty' | 'unit',
    value: any
  ) => {
    const updatedPlan = trip.planItems.map(p => {
      if (p.id !== item.id) return p;
      const copy = { ...p };
      if (field === 'name') copy.name = singleLine(value) || copy.name;
      if (field === 'category') {
        copy.estimateCategory = value;
        // update linked actual expense category if exists
        if (copy.actualExpenseId) {
          const exp = trip.expenses.find(e => e.id === copy.actualExpenseId);
          if (exp) exp.category = value;
        }
      }
      if (field === 'qty') copy.estimateQuantity = parseQty(value);
      if (field === 'unit') copy.cost = parseMoney(value);
      return copy;
    });

    onUpdateTrip({
      ...trip,
      planItems: updatedPlan,
      updatedAt: Date.now()
    });
  };

  const handleResetPlannedEstimate = (item: PlanItem) => {
    const original = item.estimateOriginal || {
      name: item.name,
      sheet: item.sheet,
      category: resolveExpenseCategory(item.sheet, categories),
      quantity: 1,
      cost: item.cost
    };

    const updatedPlan = trip.planItems.map(p => {
      if (p.id !== item.id) return p;
      return {
        ...p,
        name: original.name,
        sheet: original.sheet,
        estimateCategory: original.category,
        estimateQuantity: original.quantity == null ? 1 : original.quantity,
        cost: original.cost
      };
    });

    onUpdateTrip(
      {
        ...trip,
        planItems: updatedPlan,
        updatedAt: Date.now()
      },
      { action: 'estimate-reset', detail: `Reset estimated cost "${item.name}" on ${trip.name}` }
    );
  };

  const handleManualEstimateChange = (
    m: ManualEstimate,
    field: 'desc' | 'category' | 'qty' | 'unit',
    value: any
  ) => {
    const updatedManual = trip.manualEstimates.map(item => {
      if (item.id !== m.id) return item;
      const copy = { ...item };
      if (field === 'desc') copy.description = singleLine(value) || copy.description;
      if (field === 'category') copy.category = value;
      if (field === 'qty') copy.quantity = parseQty(value);
      if (field === 'unit') copy.unitCost = parseMoney(value) || 0;
      return copy;
    });

    onUpdateTrip({
      ...trip,
      manualEstimates: updatedManual,
      updatedAt: Date.now()
    });
  };

  const handleDeleteManualEstimate = (m: ManualEstimate) => {
    removeBlankActual(trip, m);
    const updated = trip.manualEstimates.filter(x => x.id !== m.id);
    onUpdateTrip(
      {
        ...trip,
        manualEstimates: updated,
        updatedAt: Date.now()
      },
      { action: 'estimate-deleted', detail: `Removed estimate "${m.description}" from ${trip.name}` }
    );
  };

  // Handlers for Actual Expenses
  const handleExpenseChange = (
    e: Expense,
    field: 'desc' | 'category' | 'qty' | 'cost' | 'actual',
    value: any
  ) => {
    const updatedExpenses = trip.expenses.map(exp => {
      if (exp.id !== e.id) return exp;
      const copy = { ...exp, mirror: false };
      if (field === 'desc') copy.description = singleLine(value) || copy.description;
      if (field === 'category') copy.category = value;
      if (field === 'qty') copy.quantity = parseQty(value);
      if (field === 'cost') copy.unitCost = parseMoney(value, true);
      if (field === 'actual') {
        if (value === '') {
          copy.unitCost = null;
        } else {
          const actualVal = parseMoney(value) || 0;
          const q = parseQty(copy.quantity);
          if (q > 0) copy.unitCost = actualVal / q;
          else {
            copy.quantity = 1;
            copy.unitCost = actualVal;
          }
        }
      }
      return copy;
    });

    onUpdateTrip({
      ...trip,
      expenses: updatedExpenses,
      updatedAt: Date.now()
    });
  };

  const handleDeleteExpense = (expId: string) => {
    const exp = trip.expenses.find(x => x.id === expId);
    if (!exp) return;
    const updatedExpenses = trip.expenses.filter(x => x.id !== expId);
    onUpdateTrip(
      {
        ...trip,
        expenses: updatedExpenses,
        updatedAt: Date.now()
      },
      {
        action: 'expense-deleted',
        detail: `Removed "${exp.description}" (${fmtTrip(exp.quantity * (exp.unitCost || 0))}) from ${trip.name}`
      }
    );
  };

  const handleSaveMap = () => {
    const url = extractMapEmbedUrl(mapInputUrl);
    onUpdateTrip(
      {
        ...trip,
        mapEmbedUrl: url,
        updatedAt: Date.now()
      },
      { action: 'map-updated', detail: `Updated My Maps embed for ${trip.name}` }
    );
    setMapEditMode(false);
  };

  const handleRemoveMap = () => {
    onUpdateTrip(
      {
        ...trip,
        mapEmbedUrl: '',
        updatedAt: Date.now()
      },
      { action: 'map-removed', detail: `Removed My Maps embed for ${trip.name}` }
    );
    setMapInputUrl('');
    setMapEditMode(false);
  };

  const draftParsed = parseBudgetInput(budgetDraft, { allowEmpty: true });
  const draftPerPerson =
    breakdown.travelers > 1 && draftParsed.valid && draftParsed.value != null
      ? draftParsed.value / breakdown.travelers
      : null;

  return (
    <div>
      {/* Authoritative Trip Budget & Allocation Card */}
      <div className="chart-card" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ margin: 0 }}>Trip Budget &amp; Allocation ({tripCurrency})</h3>
            <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--ink-soft)' }}>
              Total allowance for {breakdown.travelers} {breakdown.travelers === 1 ? 'traveller' : 'travellers'} — confirmed spend is tracked separately from estimates.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={editingBudget ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'}
              onClick={() => {
                setBudgetDraft(formatBudgetInputValue(trip));
                setBudgetError(null);
                setEditingBudget(prev => !prev);
              }}
            >
              <Pencil size={13} strokeWidth={1.75} />
              <span>{editingBudget ? 'Close Editor' : breakdown.hasExplicitBudget ? 'Edit Budget' : 'Set Budget'}</span>
            </button>
            {onEditTrip && (
              <button type="button" className="btn-ghost btn-sm" onClick={onEditTrip}>
                <SlidersHorizontal size={13} strokeWidth={1.75} />
                <span>Trip Details</span>
              </button>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '12px',
            marginTop: '14px'
          }}
        >
          <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--paper)', border: '1px solid var(--paper-edge)' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)' }}>
              Total Budget
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '18px', fontWeight: 700, color: 'var(--ink)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
              {breakdown.hasExplicitBudget ? fmtTrip(breakdown.budget) : 'Not set'}
            </div>
            {breakdown.budgetPerPerson != null && (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {fmtTrip(breakdown.budgetPerPerson)} / person
              </div>
            )}
          </div>

          <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--paper)', border: '1px solid var(--paper-edge)' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)' }}>
              Confirmed Spend
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '18px', fontWeight: 700, color: 'var(--ink)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
              {fmtTrip(spent)}
            </div>
            {breakdown.spentPerPerson != null && (
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {fmtTrip(breakdown.spentPerPerson)} / person
              </div>
            )}
          </div>

          <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--paper)', border: '1px solid var(--paper-edge)' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)' }}>
              Planned Estimates
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '18px', fontWeight: 700, color: 'var(--blue)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
              {fmtTrip(totalEstimated)}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)', marginTop: '2px' }}>
              Excludes actual spend
            </div>
          </div>

          <div style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--paper)', border: '1px solid var(--paper-edge)' }}>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)' }}>
              {breakdown.isOverBudget ? 'Over Budget' : 'Remaining'}
            </div>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '18px',
                fontWeight: 700,
                color: breakdown.remaining == null ? 'var(--ink-soft)' : breakdown.remaining < 0 ? 'var(--red)' : 'var(--green)',
                marginTop: '4px',
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              {breakdown.remaining == null
                ? '—'
                : breakdown.remaining < 0
                ? fmtTrip(Math.abs(breakdown.remaining))
                : fmtTrip(breakdown.remaining)}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)', marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
              {breakdown.usedPct != null
                ? `${breakdown.usedPct}% of budget used`
                : breakdown.hasExplicitBudget
                ? 'Zero-budget trip'
                : 'Set a budget to track'}
            </div>
          </div>
        </div>

        {breakdown.hasExplicitBudget && breakdown.budgetAmount > 0 && (
          <div style={{ marginTop: '12px' }}>
            <div className="pass-track" style={{ height: '7px' }}>
              <div
                className="pass-fill"
                style={{
                  width: `${Math.min(100, (spent / breakdown.budgetAmount) * 100)}%`,
                  background: breakdown.isOverBudget ? 'var(--red)' : 'var(--green)'
                }}
              />
            </div>
          </div>
        )}

        {editingBudget && (
          <form
            onSubmit={handleSaveInlineBudget}
            style={{
              marginTop: '14px',
              paddingTop: '14px',
              borderTop: '1px solid var(--paper-edge)',
              display: 'grid',
              gap: '10px'
            }}
          >
            <div className="field-row">
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor={`inline-budget-${trip.id}`}>
                  Total Trip Budget ({tripCurrency} {currencySymbol})
                </label>
                <input
                  id={`inline-budget-${trip.id}`}
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Enter amount (0 for zero budget)"
                  value={budgetDraft}
                  onChange={e => {
                    setBudgetDraft(e.target.value);
                    if (budgetError) setBudgetError(null);
                  }}
                />
                {draftPerPerson != null && (
                  <div style={{ fontSize: '11px', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)', marginTop: '4px' }}>
                    Per person ({breakdown.travelers}): {fmtTrip(draftPerPerson)}
                  </div>
                )}
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label htmlFor={`inline-budget-note-${trip.id}`}>Revision Note (optional)</label>
                <input
                  id={`inline-budget-note-${trip.id}`}
                  type="text"
                  placeholder="e.g. Adjusted accommodation budget"
                  value={budgetNoteDraft}
                  onChange={e => setBudgetNoteDraft(e.target.value)}
                />
              </div>
            </div>
            {budgetError && (
              <div style={{ fontSize: '12px', color: 'var(--red)', fontWeight: 600 }}>
                {budgetError}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => {
                  setEditingBudget(false);
                  setBudgetDraft(formatBudgetInputValue(trip));
                  setBudgetError(null);
                }}
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary btn-sm">
                Save Budget
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="budget-layout">
        {/* Estimated Costs Card */}
        <div className="chart-card budget-fixed-card">
          <h3>Estimated Costs</h3>
          <div className="table-scroll budget-fixed-scroll">
            <table className="exp-table estimate-table">
              <thead>
                <tr>
                  <th style={{ width: '30%' }}>Description</th>
                  <th style={{ width: '22%' }}>Category</th>
                  <th style={{ width: '10%' }}>Qty</th>
                  <th style={{ width: '14%' }}>Unit Cost</th>
                  <th style={{ width: '16%' }} className="num">Estimated</th>
                  <th style={{ width: '8%' }}></th>
                </tr>
              </thead>
              <tbody>
                {estimatedItems.length > 0 || trip.manualEstimates.length > 0 ? (
                  <>
                    {estimatedItems.map(i => {
                      const qty = i.estimateQuantity == null ? 1 : i.estimateQuantity;
                      const unit = Number(i.cost) || 0;
                      const currentCat = i.estimateCategory || resolveExpenseCategory(i.sheet, categories);

                      return (
                        <tr key={i.id} className="planned-estimate-row">
                          <td>
                            <input
                              type="text"
                              value={i.name}
                              onChange={e => handlePlannedEstimateChange(i, 'name', e.target.value)}
                            />
                            <span className="estimate-source">from Plan · {i.sheet}</span>
                          </td>
                          <td>
                            <select
                              value={currentCat}
                              onChange={e => handlePlannedEstimateChange(i, 'category', e.target.value)}
                            >
                              {categories.map(c => (
                                <option key={c.name} value={c.name}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="num">
                            <input
                              type="number"
                              value={numVal(qty)}
                              min="0"
                              step="any"
                              style={{ textAlign: 'right' }}
                              onChange={e => handlePlannedEstimateChange(i, 'qty', e.target.value)}
                            />
                          </td>
                          <td className="num">
                            <input
                              type="number"
                              value={numVal(unit)}
                              min="0"
                              step="any"
                              style={{ textAlign: 'right' }}
                              onChange={e => handlePlannedEstimateChange(i, 'unit', e.target.value)}
                            />
                            {i.currency && i.currency !== tripCurrency && i.originalCost != null && (
                              <div style={{ fontSize: '10px', color: 'var(--brass)', fontFamily: 'var(--font-mono)', textAlign: 'right', lineHeight: 1.1, marginTop: '2px' }} title={`Converted from ${i.currency} @ ${i.exchangeRate || '—'}`}>
                                {formatCurrencyAmount(i.originalCost, i.currency)} (@{i.exchangeRate})
                              </div>
                            )}
                          </td>
                          <td className="num">{fmtTrip(lineTotal(qty, unit))}</td>
                          <td>
                            <button
                              className="btn-ghost estimate-reset"
                              onClick={() => handleResetPlannedEstimate(i)}
                              title="Reset this row to its Plan values"
                              aria-label="Reset this row to its Plan values"
                            >
                              <RotateCcw size={13} strokeWidth={1.75} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}

                    {trip.manualEstimates.map(m => (
                      <tr key={m.id}>
                        <td>
                          <input
                            type="text"
                            value={m.description}
                            onChange={e => handleManualEstimateChange(m, 'desc', e.target.value)}
                          />
                        </td>
                        <td>
                          <select
                            value={m.category}
                            onChange={e => handleManualEstimateChange(m, 'category', e.target.value)}
                          >
                            {categories.map(c => (
                              <option key={c.name} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="num">
                          <input
                            type="number"
                            value={numVal(m.quantity)}
                            min="0"
                            step="any"
                            style={{ textAlign: 'right' }}
                            onChange={e => handleManualEstimateChange(m, 'qty', e.target.value)}
                          />
                        </td>
                        <td className="num">
                          <input
                            type="number"
                            value={numVal(m.unitCost)}
                            min="0"
                            step="any"
                            style={{ textAlign: 'right' }}
                            onChange={e => handleManualEstimateChange(m, 'unit', e.target.value)}
                          />
                          {m.currency && m.currency !== tripCurrency && m.originalCost != null && (
                            <div style={{ fontSize: '10px', color: 'var(--brass)', fontFamily: 'var(--font-mono)', textAlign: 'right', lineHeight: 1.1, marginTop: '2px' }} title={`Converted from ${m.currency} @ ${m.exchangeRate || '—'}`}>
                              {formatCurrencyAmount(m.originalCost, m.currency)} (@{m.exchangeRate})
                            </div>
                          )}
                        </td>
                        <td className="num">{fmtTrip(lineTotal(m.quantity, m.unitCost))}</td>
                        <td>
                          <button
                            className="exp-del"
                            onClick={() => handleDeleteManualEstimate(m)}
                            aria-label="Delete estimate"
                            title="Delete"
                          >
                            <X size={14} strokeWidth={1.75} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </>
                ) : (
                  <tr>
                    <td colSpan={6} className="empty-state">
                      No estimated costs yet.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="exp-foot">
                  <td colSpan={4}>Total Estimated</td>
                  <td className="num">{fmtTrip(totalEstimated)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <p style={{ fontSize: '11.5px', color: 'var(--ink-soft)', margin: '10px 0 0' }}>
            Confirmed actual spend so far:{' '}
            <strong style={{ color: 'var(--ink)' }}>{fmtTrip(spent)}</strong> —{' '}
            {spent > totalEstimated ? (
              <span style={{ color: 'var(--red)' }}>
                {fmtTrip(spent - totalEstimated)} over estimate
              </span>
            ) : (
              <span style={{ color: 'var(--green)' }}>
                {fmtTrip(totalEstimated - spent)} under estimate
              </span>
            )}
          </p>

          <div className="toolbar" style={{ marginTop: '10px', marginBottom: 0, display: 'flex', gap: '8px' }}>
            <button className="btn-primary" onClick={onOpenAddEstimateModal}>
              + Add Estimate
            </button>
            {onOpenCurrencyConverter && (
              <button
                type="button"
                className="btn-ghost"
                onClick={onOpenCurrencyConverter}
                title="Open Currency Converter"
              >
                <Coins size={14} strokeWidth={1.75} />
                <span>Currency Converter</span>
              </button>
            )}
          </div>
        </div>

        {/* Actual Expenses Card */}
        <div className="chart-card budget-fixed-card">
          <h3>Confirmed Expenses</h3>
          <div className="table-scroll budget-fixed-scroll">
            <table className="exp-table budget-exp-table">
              <thead>
                <tr>
                  <th style={{ width: '24%' }}>Description</th>
                  <th style={{ width: '20%' }}>Category</th>
                  <th style={{ width: '8%' }}>Qty</th>
                  <th style={{ width: '13%' }}>Unit Cost</th>
                  <th style={{ width: '13%' }} className="num">Planned</th>
                  <th style={{ width: '14%' }} className="num">Actual</th>
                  <th style={{ width: '8%' }}></th>
                </tr>
              </thead>
              <tbody>
                {trip.expenses.length > 0 ? (
                  trip.expenses.map(e => {
                    const actual = (Number(e.quantity) || 0) * (Number(e.unitCost) || 0);
                    const linkedPlan = trip.planItems.find(
                      p => p.linkedExpenseId === e.id || p.actualExpenseId === e.id
                    );
                    const linkedManual = !linkedPlan
                      ? (trip.manualEstimates || []).find(m => m.actualExpenseId === e.id)
                      : null;
                    const planned =
                      linkedPlan && linkedPlan.cost != null
                        ? (Number(linkedPlan.estimateQuantity == null ? 1 : linkedPlan.estimateQuantity) || 0) *
                          (Number(linkedPlan.cost) || 0)
                        : linkedManual
                        ? (Number(linkedManual.quantity) || 0) * (Number(linkedManual.unitCost) || 0)
                        : null;
                    const overPlan = planned != null && e.unitCost != null && actual > planned;

                    return (
                      <tr key={e.id}>
                        <td>
                          <input
                            type="text"
                            value={e.description}
                            onChange={ev => handleExpenseChange(e, 'desc', ev.target.value)}
                          />
                        </td>
                        <td>
                          <select
                            value={e.category}
                            onChange={ev => handleExpenseChange(e, 'category', ev.target.value)}
                          >
                            {categories.map(c => (
                              <option key={c.name} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="num">
                          <input
                            type="number"
                            value={numVal(e.quantity)}
                            min="0"
                            step="any"
                            style={{ textAlign: 'right' }}
                            onChange={ev => handleExpenseChange(e, 'qty', ev.target.value)}
                          />
                        </td>
                        <td className="num">
                          <input
                            type="number"
                            value={numVal(e.unitCost)}
                            placeholder="—"
                            min="0"
                            step="any"
                            style={{ textAlign: 'right' }}
                            onChange={ev => handleExpenseChange(e, 'cost', ev.target.value)}
                          />
                          {e.currency && e.currency !== tripCurrency && e.originalCost != null && (
                            <div
                              style={{
                                fontSize: '10px',
                                color: 'var(--rust)',
                                fontFamily: 'var(--font-mono)',
                                marginTop: '2px',
                                textAlign: 'right',
                                whiteSpace: 'nowrap'
                              }}
                              title={`Converted from ${formatCurrencyAmount(e.originalCost, e.currency)} at rate 1 ${e.currency} = ${e.exchangeRate || '?'} ${tripCurrency}`}
                            >
                              {formatCurrencyAmount(e.originalCost, e.currency)} {e.exchangeRate ? `(@${e.exchangeRate})` : ''}
                            </div>
                          )}
                        </td>
                        <td className="num" style={{ color: 'var(--ink-soft)' }}>
                          {planned != null ? fmtTrip(planned) : '—'}
                        </td>
                        <td className="num">
                          <input
                            type="number"
                            value={e.unitCost == null ? '' : lineTotal(e.quantity, e.unitCost).toFixed(2)}
                            placeholder="—"
                            min="0"
                            step="any"
                            style={{
                              textAlign: 'right',
                              color: overPlan ? 'var(--red)' : undefined,
                              fontWeight: overPlan ? 700 : undefined
                            }}
                            onChange={ev => handleExpenseChange(e, 'actual', ev.target.value)}
                          />
                        </td>
                        <td>
                          <button
                            className="exp-del"
                            onClick={() => handleDeleteExpense(e.id)}
                            aria-label="Delete expense row"
                            title="Delete row"
                          >
                            <X size={14} strokeWidth={1.75} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="empty-state">
                      No expenses yet.
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="exp-foot">
                  <td colSpan={5}>Total Confirmed Spend</td>
                  <td className="num">{fmtTrip(spent)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="toolbar" style={{ marginTop: '10px', marginBottom: 0, display: 'flex', gap: '8px' }}>
            <button className="btn-primary" onClick={onOpenAddExpenseModal}>
              + Add Expense
            </button>
            {onOpenCurrencyConverter && (
              <button
                type="button"
                className="btn-ghost"
                onClick={onOpenCurrencyConverter}
                title="Open Currency Converter"
              >
                <Coins size={14} strokeWidth={1.75} />
                <span>Currency Converter</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* My Maps Embed Card */}
      <div className="chart-card" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>My Maps</h3>
          {trip.mapEmbedUrl && !mapEditMode && (
            <button className="btn-ghost btn-sm" onClick={() => setMapEditMode(true)}>
              Change
            </button>
          )}
        </div>

        {trip.mapEmbedUrl && !mapEditMode ? (
          <div style={{ marginTop: '12px' }}>
            <iframe
              src={trip.mapEmbedUrl}
              width="100%"
              height="480"
              style={{ border: 0, borderRadius: '6px', display: 'block' }}
              loading="lazy"
              title="Trip Map"
            />
          </div>
        ) : (
          <div style={{ marginTop: '10px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
              <textarea
                rows={1}
                placeholder="Paste a Google My Maps share/embed link (or the full embed code)"
                style={{ flex: 1 }}
                value={mapInputUrl}
                onChange={e => setMapInputUrl(e.target.value)}
              />
              <button className="btn-primary btn-sm" onClick={handleSaveMap}>
                {trip.mapEmbedUrl ? 'Save' : 'Add Map'}
              </button>
              {mapEditMode && (
                <>
                  <button className="btn-ghost btn-sm" onClick={() => setMapEditMode(false)}>
                    Cancel
                  </button>
                  <button className="btn-ghost btn-sm" onClick={handleRemoveMap}>
                    Remove
                  </button>
                </>
              )}
            </div>
            <p style={{ fontSize: '11px', color: 'var(--ink-soft)', margin: '6px 0 0' }}>
              In Google My Maps: Share → Embed on my site, then paste the link or code here.
            </p>
          </div>
        )}
      </div>

      {/* Notes Card */}
      <div className="chart-card">
        <h3>Notes</h3>
        <textarea
          className="notes-box"
          placeholder="Itinerary notes, daily spending caps, reminders…"
          value={trip.notes || ''}
          onChange={e =>
            onUpdateTrip({
              ...trip,
              notes: e.target.value,
              updatedAt: Date.now()
            })
          }
        />
      </div>

      <TripDocumentsPanel
        trip={trip}
        section="budget"
        onUpdateTrip={onUpdateTrip}
        title="Budget documents"
      />
    </div>
  );
};
