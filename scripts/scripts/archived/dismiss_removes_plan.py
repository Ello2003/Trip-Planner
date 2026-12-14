from pathlib import Path

p = Path('src/App.tsx')
t = p.read_text()

old = '''        {modalType === 'editResearchItem' && currentTrip && modalPayload?.item && (
          <ResearchItemModal
            sheets={state.sheets}
            existing={modalPayload.item}
            settings={state.settings}
            onClose={() => setModalType(null)}
            onSave={itemData => {
              const updatedResearch = currentTrip.research.map(r =>
                r.id === modalPayload.item.id ? { ...r, ...itemData } : r
              );
              handleUpdateTrip(
                {
                  ...currentTrip,
                  research: updatedResearch,
                  updatedAt: Date.now()
                },
                { action: 'research-edited', detail: `Updated "${itemData.name}" in ${currentTrip.name} research` }
              );
              setModalType(null);
            }}
          />
        )}'''

new = '''        {modalType === 'editResearchItem' && currentTrip && modalPayload?.item && (
          <ResearchItemModal
            sheets={state.sheets}
            existing={modalPayload.item}
            settings={state.settings}
            onClose={() => setModalType(null)}
            onSave={itemData => {
              const prev = modalPayload.item as ResearchItem;
              const nextStatus = (itemData.status as ResearchItem['status'] | undefined) || prev.status;

              let planItems = currentTrip.planItems;
              let linkedPlanItemId = prev.linkedPlanItemId;
              let action = 'research-edited';
              let detail = `Updated "${itemData.name || prev.name}" in ${currentTrip.name} research`;

              // If a promoted research item is dismissed, remove it from Plan too
              if (nextStatus === 'dismissed') {
                const planId = prev.linkedPlanItemId;
                if (planId) {
                  planItems = planItems.filter(p => p.id !== planId);
                  linkedPlanItemId = null;
                  action = 'research-dismissed-plan-removed';
                  detail = `Dismissed "${itemData.name || prev.name}" and removed linked Plan item on ${currentTrip.name}`;
                } else if (prev.status === 'promoted') {
                  // Fallback when link id is missing: same name + sheet
                  const match = planItems.find(
                    p => p.name === prev.name && p.sheet === (itemData.sheet || prev.sheet)
                  );
                  if (match) {
                    planItems = planItems.filter(p => p.id !== match.id);
                    action = 'research-dismissed-plan-removed';
                    detail = `Dismissed "${itemData.name || prev.name}" and removed Plan item on ${currentTrip.name}`;
                  }
                  linkedPlanItemId = null;
                } else {
                  linkedPlanItemId = null;
                }
              }

              const updatedResearch = currentTrip.research.map(r =>
                r.id === prev.id
                  ? {
                      ...r,
                      ...itemData,
                      linkedPlanItemId:
                        nextStatus === 'dismissed' ? null : linkedPlanItemId ?? r.linkedPlanItemId
                    }
                  : r
              );

              handleUpdateTrip(
                {
                  ...currentTrip,
                  research: updatedResearch,
                  planItems,
                  updatedAt: Date.now()
                },
                { action, detail }
              );
              setModalType(null);
            }}
          />
        )}'''

if old not in t:
    # try looser
    if "modalType === 'editResearchItem'" in t and 'research-dismissed-plan-removed' not in t:
        import re
        pat = r"\{modalType === 'editResearchItem' && currentTrip && modalPayload\?\.item && \([\s\S]*?onSave=\{itemData => \{[\s\S]*?setModalType\(null\);\n            \}\}\n          />\n        \)\}"
        m = re.search(pat, t)
        if not m:
            raise SystemExit('edit research block not found')
        t = t[:m.start()] + new.strip() + t[m.end():]
        print('replaced re')
    elif 'research-dismissed-plan-removed' in t:
        print('already')
    else:
        raise SystemExit('block missing')
else:
    t = t.replace(old, new, 1)
    print('replaced exact')

p.write_text(t)
print('done')
