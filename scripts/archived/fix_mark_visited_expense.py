from pathlib import Path

# storage: allow null unitCost when allowZeroCost
sp = Path('src/utils/storage.ts')
s = sp.read_text()
s2 = s.replace(
    '''  if (!expense) {
    expense = {
      id: uid('exp'),
      description: item.name,
      category,
      quantity,
      unitCost: Math.max(0, Number(item.cost) || 0)
    };
    t.expenses.push(expense);
    item.actualExpenseId = expense.id;
  }''',
    '''  if (!expense) {
    expense = {
      id: uid('exp'),
      description: item.name,
      category,
      quantity: quantity > 0 ? quantity : 1,
      unitCost: item.cost != null ? Math.max(0, Number(item.cost) || 0) : (allowZeroCost ? null : 0),
      mirror: false
    };
    t.expenses = [...t.expenses, expense];
    item.actualExpenseId = expense.id;
  }''',
    1,
)
if s2 == s:
    print('storage block WARN')
else:
    s = s2
    print('storage ok')
sp.write_text(s)

for path in ['src/components/PlanTab.tsx', 'src/components/TripDetailView.tsx']:
    p = Path(path)
    t = p.read_text()
    t2 = t.replace(
        'ensureActualExpense(copyTrip, updated, categories);',
        'ensureActualExpense(copyTrip, updated, categories, true);',
    )
    if t2 == t:
        print('no change', path)
    else:
        p.write_text(t2)
        print('patched', path)

print('done')
