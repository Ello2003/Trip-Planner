from pathlib import Path
import re

# 1) ensureActualExpense: allow creating when cost missing if allowZeroCost
sp = Path('src/utils/storage.ts')
s = sp.read_text()
old = '''export function ensureActualExpense(t: Trip, item: PlanItem, categories: Category[], allowZeroCost = false): Expense | null {
  if (!item) return null;
  if (!allowZeroCost && (item.cost == null || Number(item.cost) <= 0)) return null;
  const category = item.estimateCategory || resolveExpenseCategory(SHEET_TO_CAT[item.sheet] || 'Other', categories);
  const quantity = Math.max(0, Number(item.estimateQuantity == null ? 1 : item.estimateQuantity) || 0);
  let expense = item.actualExpenseId ? t.expenses.find(e => e.id === item.actualExpenseId) : null;
  if (!expense) {
    expense = {
      id: uid('exp'),
      description: item.name,
      category,
      quantity,
      unitCost: Math.max(0, Number(item.cost) || 0)
    };
    t.expenses.push(expense);
    item.actualExpenseId = expense.id;
  } else if (expense.unitCost == null && item.cost != null) {
    expense.category = category;
    expense.quantity = quantity;
    expense.unitCost = Math.max(0, Number(item.cost) || 0);
  }
  return expense;
}'''
new = '''export function ensureActualExpense(t: Trip, item: PlanItem, categories: Category[], allowZeroCost = false): Expense | null {
  if (!item) return null;
  if (!allowZeroCost && (item.cost == null || Number(item.cost) <= 0)) return null;
  const category = item.estimateCategory || resolveExpenseCategory(SHEET_TO_CAT[item.sheet] || 'Other', categories);
  const quantity = Math.max(0, Number(item.estimateQuantity == null ? 1 : item.estimateQuantity) || 0);
  // Clone expenses if caller passed a frozen/shared array reference expectation — push still mutates t.expenses
  let expense = item.actualExpenseId ? t.expenses.find(e => e.id === item.actualExpenseId) : null;
  if (!expense) {
    expense = {
      id: uid('exp'),
      description: item.name,
      category,
      quantity: quantity > 0 ? quantity : 1,
      // null unit cost when unknown so Visited/Budget can fill the real spend
      unitCost: item.cost != null ? Math.max(0, Number(item.cost) || 0) : (allowZeroCost ? null : 0),
      mirror: false
    };
    t.expenses = [...t.expenses, expense];
    item.actualExpenseId = expense.id;
  } else if (expense.unitCost == null && item.cost != null) {
    expense.category = category;
    expense.quantity = quantity > 0 ? quantity : expense.quantity;
    expense.unitCost = Math.max(0, Number(item.cost) || 0);
  }
  return expense;
}'''
if old in s:
    s = s.replace(old, new, 1)
    sp.write_text(s)
    print('storage')
else:
    print('storage skip or already')

# 2) PlanTab + TripDetailView: mark visited always creates expense
for path in ['src/components/PlanTab.tsx', 'src/components/TripDetailView.tsx']:
    p = Path(path)
    t = p.read_text()
    t2 = t.replace(
        'ensureActualExpense(copyTrip, updated, categories);',
        'ensureActualExpense(copyTrip, updated, categories, true);'
    )
    if t2 != t:
        p.write_text(t2)
        print('allowZero', path)
    else:
        print('no toggle change', path)

print('done')
