import { InlineText, InlineColor } from './InlineEdit';
import React from 'react';
import { Trip, Sheet, Category, PlanItem, Expense } from '../types';
import {
  fmt,
  numVal,
  parseQty,
  parseMoney,
  lineTotal,
  singleLine,
  uid
} from '../utils/helpers';
import { resolveExpenseCategory } from '../utils/storage';
import { SHEET_TO_CAT } from '../types';
import { Check, X } from 'lucide-react';

interface VisitedTabProps {
  onRenameSheet?: (from: string, to: string) => string | null;
  onRecolorSheet?: (key: string, color: string) => void;
  trip: Trip;
  sheets: Sheet[];
  categories: Category[];
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
}

function defaultCategory(item: PlanItem, categories: Category[]): string {
  return (
    item.estimateCategory ||
    resolveExpenseCategory(SHEET_TO_CAT[item.sheet] || item.sheet || 'Other', categories)
  );
}

/** Ensure a Budget actual expense exists for this visited plan item (always, even if planned cost is empty). */
function ensureVisitedExpense(
  planItem: PlanItem,
  expenses: Expense[],
  categories: Category[]
): Expense {
  let expense = planItem.actualExpenseId
    ? expenses.find(e => e.id === planItem.actualExpenseId) || null
    : null;
  if (expense) return expense;

  expense = {
    id: uid('exp'),
    description: planItem.name,
    category: defaultCategory(planItem, categories),
    quantity: Math.max(0, Number(planItem.estimateQuantity == null ? 1 : planItem.estimateQuantity) || 1),
    unitCost: planItem.cost != null ? Math.max(0, Number(planItem.cost) || 0) : null,
    mirror: false
  };
  expenses.push(expense);
  planItem.actualExpenseId = expense.id;
  return expense;
}

export const VisitedTab: React.FC<VisitedTabProps> = ({
  onRenameSheet,
  onRecolorSheet,
  trip,
  sheets,
  categories,
  onUpdateTrip
}) => {
  const visited = trip.planItems.filter(i => i.visited);

  const commit = (
    planItems: PlanItem[],
    expenses: Expense[],
    detail: string
  ) => {
    onUpdateTrip(
      {
        ...trip,
        planItems,
        expenses,
        updatedAt: Date.now()
      },
      { action: 'visited-actual-updated', detail }
    );
  };

  const handleFieldChange = (
    item: PlanItem,
    field: 'name' | 'location' | 'category' | 'qty' | 'unit' | 'actual',
    value: string
  ) => {
    // Immutable copies so React / storage always see a new expenses array
    const planItems = trip.planItems.map(p => ({ ...p }));
    const expenses = trip.expenses.map(e => ({ ...e }));
    const planItem = planItems.find(p => p.id === item.id);
    if (!planItem) return;

    const expense = ensureVisitedExpense(planItem, expenses, categories);

    if (field === 'name') {
      const name = singleLine(value) || planItem.name;
      planItem.name = name;
      expense.description = name;
    } else if (field === 'location') {
      planItem.location = singleLine(value);
    } else if (field === 'category') {
      planItem.estimateCategory = value;
      expense.category = value;
    } else if (field === 'qty') {
      expense.quantity = parseQty(value);
    } else if (field === 'unit') {
      expense.unitCost = parseMoney(value, true);
    } else if (field === 'actual') {
      // Same behaviour as Budget: typing a total recalculates unit cost from qty
      const q = Math.max(0, Number(expense.quantity) || 0);
      const actualVal = parseMoney(value);
      if (actualVal == null) {
        expense.unitCost = null;
      } else if (q > 0) {
        expense.unitCost = actualVal / q;
      } else {
        expense.quantity = 1;
        expense.unitCost = actualVal;
      }
    }

    expense.mirror = false;

    commit(
      planItems,
      expenses,
      `Updated actual spend for "${planItem.name}" on ${trip.name}`
    );
  };

  const handleUnmarkVisited = (item: PlanItem) => {
    const planItems = trip.planItems.map(p =>
      p.id === item.id ? { ...p, visited: false } : p
    );
    // Keep the actual expense in Budget (user may still want the spend recorded)
    onUpdateTrip(
      {
        ...trip,
        planItems,
        updatedAt: Date.now()
      },
      { action: 'plan-unmarked-visited', detail: `Removed "${item.name}" from Visited on ${trip.name}` }
    );
  };

  return (
    <div>
      <div className="toolbar">
        <p style={{ fontSize: '12px', color: 'var(--ink-soft)', margin: 0 }}>
          Mark items visited on Plan, then enter <strong>actual</strong> qty, unit cost, or total here.
          Those values write the same Actual Expenses rows shown on the Budget tab.
        </p>
      </div>

      {visited.length === 0 ? (
        <div className="empty-state">
          Nothing marked as visited yet. In the Plan tab, click the{' '}
          <Check size={12} strokeWidth={2} style={{ display: 'inline', verticalAlign: '-2px' }} aria-label="visited checkmark" />{' '}
          button on an item to add it here.
        </div>
      ) : (
        sheets.map(s => {
          const items = visited.filter(i => i.sheet === s.key);
          if (!items.length) return null;

          return (
            <div className="sheet-section" key={s.key}>
              <div className="sheet-header">
                <div>
                  {onRecolorSheet ? (
                    <InlineColor color={s.color} onCommit={c => onRecolorSheet(s.key, c)} />
                  ) : (
                    <span className="sheet-dot" style={{ background: s.color }} />
                  )}
                  {onRenameSheet ? (
                    <InlineText value={s.key} onCommit={n => onRenameSheet!(s.key, n)} />
                  ) : (
                    s.key
                  )}{' '}
                  <span style={{ color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                    ({items.length})
                  </span>
                </div>
              </div>

              <div className="table-scroll">
                <table className="exp-table plan-table visited-table">
                  <thead>
                    <tr>
                      <th style={{ width: '28%' }}>Description</th>
                      <th style={{ width: '16%' }}>Category</th>
                      <th style={{ width: '8%' }}>Qty</th>
                      <th style={{ width: '12%' }}>Unit Cost</th>
                      <th style={{ width: '12%' }} className="num">
                        Planned
                      </th>
                      <th style={{ width: '14%' }} className="num">
                        Actual
                      </th>
                      <th style={{ width: '6%' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(i => {
                      const expense = i.actualExpenseId
                        ? trip.expenses.find(e => e.id === i.actualExpenseId)
                        : null;
                      const planned =
                        i.cost != null
                          ? (Number(i.estimateQuantity == null ? 1 : i.estimateQuantity) || 0) *
                            (Number(i.cost) || 0)
                          : null;
                      const actualQty = expense
                        ? expense.quantity
                        : i.estimateQuantity == null
                          ? 1
                          : i.estimateQuantity;
                      const actualUnit = expense
                        ? expense.unitCost == null
                          ? ''
                          : expense.unitCost
                        : i.cost == null
                          ? ''
                          : i.cost;
                      const actualCat = expense
                        ? expense.category
                        : defaultCategory(i, categories);
                      const actualTotal =
                        expense && expense.unitCost != null
                          ? (Number(expense.quantity) || 0) * (Number(expense.unitCost) || 0)
                          : actualUnit !== ''
                            ? lineTotal(actualQty, actualUnit)
                            : null;
                      const overPlan =
                        planned != null && actualTotal != null && actualTotal > planned;

                      return (
                        <tr key={i.id}>
                          <td>
                            <input
                              type="text"
                              value={i.name}
                              onChange={e => handleFieldChange(i, 'name', e.target.value)}
                            />
                            <input
                              type="text"
                              placeholder="Location"
                              value={i.location || ''}
                              style={{
                                marginTop: '3px',
                                width: '100%',
                                fontSize: '11px',
                                color: 'var(--ink-soft)'
                              }}
                              onChange={e => handleFieldChange(i, 'location', e.target.value)}
                            />
                          </td>
                          <td>
                            <select
                              value={actualCat}
                              onChange={e => handleFieldChange(i, 'category', e.target.value)}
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
                              value={numVal(actualQty)}
                              min="0"
                              step="any"
                              style={{ textAlign: 'right' }}
                              onChange={e => handleFieldChange(i, 'qty', e.target.value)}
                              title="Actual quantity"
                            />
                          </td>
                          <td className="num">
                            <input
                              type="number"
                              value={numVal(actualUnit)}
                              placeholder="0"
                              min="0"
                              step="any"
                              style={{ textAlign: 'right' }}
                              onChange={e => handleFieldChange(i, 'unit', e.target.value)}
                              title="Actual unit cost — updates Budget"
                            />
                          </td>
                          <td className="num" style={{ color: 'var(--ink-soft)' }}>
                            {planned != null ? fmt(planned) : '—'}
                          </td>
                          <td className="num">
                            <input
                              type="number"
                              value={actualTotal != null ? numVal(actualTotal) : ''}
                              placeholder="0"
                              min="0"
                              step="any"
                              style={{
                                textAlign: 'right',
                                fontWeight: overPlan ? 700 : undefined,
                                color: overPlan ? 'var(--red)' : undefined
                              }}
                              onChange={e => handleFieldChange(i, 'actual', e.target.value)}
                              title="Actual total — writes to Budget Actual Expenses"
                            />
                          </td>
                          <td>
                            <button
                              className="exp-del"
                              onClick={() => handleUnmarkVisited(i)}
                              title="Remove from Visited"
                              aria-label="Remove from Visited"
                            >
                              <X size={13} strokeWidth={1.75} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};
