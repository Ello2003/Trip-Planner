import React, { useMemo, useState } from 'react';
import {
  AppState,
  PACKING_CATEGORIES,
  PackingItem,
  PackingTemplate,
  PreparationStage,
  TravelTask,
  Trip
} from '../types';
import {
  applyTemplateToTrip,
  clonePackingListToTrip,
  createTemplateFromTrip,
  generatePackingSuggestions,
  PREPARATION_STAGES
} from '../utils/packingIntelligence';
import { uid } from '../utils/helpers';
import { formatLocalDateKey } from '../utils/dateSafety';
import { resolveTripSettings } from '../utils/settingsRegistry';
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  CheckSquare,
  Copy,
  Info,
  Luggage,
  Plus,
  Sparkles,
  Trash2
} from 'lucide-react';

interface PackingWorkspaceTabProps {
  state: AppState;
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onUpdateTemplates: (templates: PackingTemplate[]) => void;
  onUpdateTasks: (tasks: TravelTask[]) => void;
  onOpenTrip: (tripId: string, initialTab?: string) => void;
  onShowToast: (msg: string) => void;
}

export const PackingWorkspaceTab: React.FC<PackingWorkspaceTabProps> = ({
  state,
  onUpdateTrip,
  onUpdateTemplates,
  onUpdateTasks,
  onOpenTrip,
  onShowToast
}) => {
  const activeTrips = useMemo(
    () => state.trips.filter(t => t.status !== 'cancelled' && !t.isArchived),
    [state.trips]
  );

  const showCompletionPct = state.settings.packingShowCompletionPct !== false;
  const allPackingCategories = useMemo(() => {
    const base = PACKING_CATEGORIES.map(c => c.key);
    const custom = (state.settings.packingCustomCategories || []).filter(c => c.trim() && !base.includes(c));
    return [...base, ...custom];
  }, [state.settings.packingCustomCategories]);

  const [selectedTripId, setSelectedTripId] = useState<string>(() => activeTrips[0]?.id || '');
  const [workspaceTab, setWorkspaceTab] = useState<'checklist' | 'templates' | 'workflow'>(() =>
    state.settings.packingDefaultView === 'by_stage' ? 'workflow' : 'checklist'
  );
  const [groupByCategory, setGroupByCategory] = useState<boolean>(
    () => state.settings.packingDefaultView === 'by_category'
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const selectedTrip = activeTrips.find(t => t.id === selectedTripId) || activeTrips[0] || null;
  const effSettings = useMemo(() => resolveTripSettings(state.settings, selectedTrip), [state.settings, selectedTrip]);
  const defaultQty = Math.max(1, Number(effSettings.packingDefaultQuantity) || 1);
  const weightUnit = effSettings.packingWeightUnit || 'kg';
  const tempUnit = effSettings.packingTempUnit || 'C';

  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<string>('Clothing');
  const [newItemQty, setNewItemQty] = useState<number>(defaultQty);
  const [newItemNotes, setNewItemNotes] = useState('');
  const [copySourceTripId, setCopySourceTripId] = useState<string>('');
  const [templateName, setTemplateName] = useState('');
  const [newStageTaskTitle, setNewStageTaskTitle] = useState('');
  const [newStageId, setNewStageId] = useState<PreparationStage>('before_departure');

  const templates = state.packingTemplates || [];

  const suggestionPreview = useMemo(
    () => (selectedTrip ? generatePackingSuggestions(selectedTrip, { ...state, settings: effSettings }) : null),
    [selectedTrip, state, effSettings]
  );

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrip || !newItemName.trim()) return;
    const item: PackingItem = {
      id: uid('pack'),
      category: newItemCategory,
      name: newItemName.trim(),
      qty: Math.max(1, Number(newItemQty) || 1),
      packed: false,
      notes: newItemNotes.trim() || undefined,
      isSuggested: false,
      stage: 'before_departure'
    };
    onUpdateTrip(
      { ...selectedTrip, packingList: [...selectedTrip.packingList, item], updatedAt: Date.now() },
      { action: 'packing-item-added', detail: `Added "${item.name}" to ${selectedTrip.name} packing list` }
    );
    setNewItemName('');
    setNewItemQty(defaultQty);
    setNewItemNotes('');
    onShowToast('Item added to packing list');
  };

  const handleAddSuggestions = () => {
    if (!selectedTrip || !suggestionPreview) return;
    if (suggestionPreview.suggestions.length === 0) {
      onShowToast('All contextual suggestions are already on this list');
      return;
    }
    onUpdateTrip(
      {
        ...selectedTrip,
        packingList: [...selectedTrip.packingList, ...suggestionPreview.suggestions],
        updatedAt: Date.now()
      },
      {
        action: 'packing-suggestions-added',
        detail: `Added ${suggestionPreview.suggestions.length} suggested item(s) to ${selectedTrip.name}`
      }
    );
    onShowToast(`Added ${suggestionPreview.suggestions.length} suggested items (all unmarked)`);
  };

  const handleToggleItem = (itemId: string) => {
    if (!selectedTrip) return;
    const nextList = selectedTrip.packingList.map(i => (i.id === itemId ? { ...i, packed: !i.packed } : i));
    onUpdateTrip({ ...selectedTrip, packingList: nextList, updatedAt: Date.now() });
  };

  const handleUpdateQty = (itemId: string, qty: number) => {
    if (!selectedTrip) return;
    const nextList = selectedTrip.packingList.map(i =>
      i.id === itemId ? { ...i, qty: Math.max(1, Number(qty) || 1) } : i
    );
    onUpdateTrip({ ...selectedTrip, packingList: nextList, updatedAt: Date.now() });
  };

  const handleDeleteItem = (item: PackingItem) => {
    if (!selectedTrip) return;
    const nextList = selectedTrip.packingList.filter(i => i.id !== item.id);
    onUpdateTrip(
      { ...selectedTrip, packingList: nextList, updatedAt: Date.now() },
      { action: 'packing-item-deleted', detail: `Removed "${item.name}" from ${selectedTrip.name}` }
    );
  };

  const handleBulkPack = (packed: boolean) => {
    if (!selectedTrip) return;
    const nextList = selectedTrip.packingList.map(i =>
      selectedCategory === 'all' || i.category === selectedCategory ? { ...i, packed } : i
    );
    onUpdateTrip({ ...selectedTrip, packingList: nextList, updatedAt: Date.now() });
    onShowToast(packed ? 'Marked visible items packed' : 'Reset visible items to unpacked');
  };

  const handleCopyFromTrip = () => {
    if (!selectedTrip || !copySourceTripId) return;
    const source = state.trips.find(t => t.id === copySourceTripId);
    if (!source || source.id === selectedTrip.id) return;
    const merged = clonePackingListToTrip(source, selectedTrip);
    const addedCount = merged.length - selectedTrip.packingList.length;
    if (addedCount === 0) {
      onShowToast('No new items to copy from that trip');
      return;
    }
    onUpdateTrip(
      { ...selectedTrip, packingList: merged, updatedAt: Date.now() },
      { action: 'packing-copied', detail: `Copied ${addedCount} packing item(s) from ${source.name} into ${selectedTrip.name}` }
    );
    onShowToast(`Copied ${addedCount} item(s) without modifying ${source.name}`);
  };

  const handleSaveAsTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrip || selectedTrip.packingList.length === 0) {
      onShowToast('Add at least one item before saving a template');
      return;
    }
    const tpl = createTemplateFromTrip(selectedTrip, templateName || `${selectedTrip.name} Template`);
    onUpdateTemplates([tpl, ...templates]);
    setTemplateName('');
    onShowToast(`Saved reusable template "${tpl.name}"`);
  };

  const handleApplyTemplate = (tpl: PackingTemplate) => {
    if (!selectedTrip) return;
    const merged = applyTemplateToTrip(tpl, selectedTrip);
    const added = merged.length - selectedTrip.packingList.length;
    if (added === 0) {
      onShowToast('All items from this template are already in the trip list');
      return;
    }
    onUpdateTrip(
      { ...selectedTrip, packingList: merged, updatedAt: Date.now() },
      { action: 'packing-template-applied', detail: `Applied template "${tpl.name}" (${added} items) to ${selectedTrip.name}` }
    );
    onShowToast(`Applied "${tpl.name}" (+${added} items, all unpacked)`);
  };

  const handleDeleteTemplate = (tpl: PackingTemplate) => {
    if (!window.confirm(`Delete reusable packing template "${tpl.name}"?`)) return;
    onUpdateTemplates(templates.filter(t => t.id !== tpl.id));
    onShowToast('Template deleted');
  };

  const handleAddStageTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTrip || !newStageTaskTitle.trim()) return;
    const now = Date.now();
    const task: TravelTask = {
      id: uid('task'),
      title: newStageTaskTitle.trim(),
      tripId: selectedTrip.id,
      category: newStageId === 'after_return' ? 'return_home' : newStageId === 'departure_day' ? 'departure' : 'trip_prep',
      stage: newStageId,
      dueDate: selectedTrip.startDate || formatLocalDateKey(new Date()),
      priority: state.settings.defaultTaskPriority || 'medium',
      completed: false,
      createdAt: now,
      updatedAt: now
    };
    onUpdateTasks([task, ...(state.travelTasks || [])]);
    setNewStageTaskTitle('');
    onShowToast('Preparation stage task added');
  };

  const handleToggleStageTask = (taskId: string) => {
    const now = Date.now();
    onUpdateTasks(
      (state.travelTasks || []).map(t =>
        t.id === taskId ? { ...t, completed: !t.completed, completedAt: !t.completed ? now : null, updatedAt: now } : t
      )
    );
  };

  const totalItems = selectedTrip?.packingList.length || 0;
  const packedItems = (selectedTrip?.packingList || []).filter(i => i.packed).length;
  const pct = totalItems > 0 ? Math.round((packedItems / totalItems) * 100) : 0;

  return (
    <div className="trip-workspace">
      <div className="detail-header" style={{ marginBottom: '18px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div className="workspace-kicker">Checklists, Suggestions, Templates & 6-Stage Preparation</div>
            <h1 className="detail-title">Packing & Preparation Workspace</h1>
            <p className="detail-sub">
              Build trip-specific packing lists, generate contextual suggestions, save reusable templates, copy previous trip lists safely, and track stage-by-stage preparation.
            </p>
          </div>
          {activeTrips.length > 0 && (
            <select
              aria-label="Select trip for packing workspace"
              value={selectedTrip?.id || ''}
              onChange={e => setSelectedTripId(e.target.value)}
              style={{ padding: '8px 12px', fontSize: '12.5px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.28)', background: 'rgba(255,255,255,0.12)', color: '#fff' }}
            >
              {activeTrips.map(t => (
                <option key={t.id} value={t.id} style={{ color: '#111' }}>
                  {t.name} ({(t.packingList || []).filter(p => p.packed).length}/{(t.packingList || []).length})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {!selectedTrip ? (
        <div className="empty-state" style={{ padding: '36px' }}>
          Create a trip to start building packing checklists and preparation workflows.
        </div>
      ) : (
        <>
          {/* Progress & Sub-navigation */}
          <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '10px', padding: '16px 18px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '8px' }}>
              <div>
                <strong style={{ fontSize: '16px', fontFamily: 'var(--font-display)', display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                  <Luggage size={16} /> {selectedTrip.name}
                </strong>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px', color: 'var(--ink-soft)', marginLeft: '10px' }}>
                  {packedItems}/{totalItems} packed{showCompletionPct ? ` (${pct}%)` : ''} · {weightUnit.toUpperCase()} · °{tempUnit}
                </span>
              </div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => onOpenTrip(selectedTrip.id, 'packing')}>
                Open Inside Trip View <ArrowRight size={12} />
              </button>
            </div>
            <div className="readiness-track">
              <span style={{ width: `${pct}%`, display: 'block', height: '100%' }} />
            </div>
          </div>

          <div className="tab-bar" role="tablist" style={{ marginBottom: '16px' }}>
            <button type="button" role="tab" aria-selected={workspaceTab === 'checklist'} className={`tab-btn ${workspaceTab === 'checklist' ? 'active' : ''}`} onClick={() => setWorkspaceTab('checklist')}>
              Packing Checklist ({totalItems})
            </button>
            <button type="button" role="tab" aria-selected={workspaceTab === 'templates'} className={`tab-btn ${workspaceTab === 'templates' ? 'active' : ''}`} onClick={() => setWorkspaceTab('templates')}>
              Templates & Copy ({templates.length})
            </button>
            <button type="button" role="tab" aria-selected={workspaceTab === 'workflow'} className={`tab-btn ${workspaceTab === 'workflow' ? 'active' : ''}`} onClick={() => setWorkspaceTab('workflow')}>
              Preparation Workflow (6 Stages)
            </button>
          </div>

          {workspaceTab === 'checklist' && (
            <>
              {/* Intelligent Suggestion Bar */}
              {suggestionPreview && (
                <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '14px 16px', marginBottom: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Sparkles size={15} style={{ color: 'var(--brass-dark)' }} />
                      <strong style={{ fontSize: '13.5px' }}>
                        Contextual Packing Suggestions ({suggestionPreview.suggestions.length} available)
                      </strong>
                    </div>
                    <button
                      type="button"
                      className="btn-primary btn-sm"
                      onClick={handleAddSuggestions}
                      disabled={suggestionPreview.suggestions.length === 0}
                    >
                      <Plus size={13} /> Add {suggestionPreview.suggestions.length} Suggested Item(s)
                    </button>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginBottom: '4px' }}>
                    Basis: {suggestionPreview.basisSummary.join(' · ')}. Suggested items are explicitly tagged and always start unpacked.
                  </div>
                  {state.settings.packingIncludeWeatherGuidance !== false && (
                    <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Info size={12} /> {suggestionPreview.weatherNotice}
                    </div>
                  )}
                </div>
              )}

              {/* Add Custom Item Form */}
              <form
                onSubmit={handleAddItem}
                style={{
                  background: 'var(--paper-raised)',
                  border: '1px solid var(--paper-edge)',
                  borderRadius: '8px',
                  padding: '12px 14px',
                  marginBottom: '14px',
                  display: 'flex',
                  gap: '8px',
                  flexWrap: 'wrap',
                  alignItems: 'center'
                }}
              >
                <input
                  type="text"
                  placeholder="Add custom packing item…"
                  value={newItemName}
                  onChange={e => setNewItemName(e.target.value)}
                  style={{ flex: '2 1 180px', padding: '7px 10px', fontSize: '13px' }}
                />
                <select value={newItemCategory} onChange={e => setNewItemCategory(e.target.value)} style={{ padding: '7px 10px', fontSize: '12.5px' }} aria-label="Item category">
                  {allPackingCategories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={newItemQty}
                  onChange={e => setNewItemQty(Math.max(1, Number(e.target.value) || 1))}
                  style={{ width: '68px', padding: '7px 8px', fontSize: '12.5px', fontFamily: 'var(--font-mono)' }}
                  aria-label="Quantity"
                />
                <input
                  type="text"
                  placeholder="Notes (optional)"
                  value={newItemNotes}
                  onChange={e => setNewItemNotes(e.target.value)}
                  style={{ flex: '1 1 130px', padding: '7px 10px', fontSize: '12.5px' }}
                />
                <button type="submit" className="btn-primary btn-sm" disabled={!newItemName.trim()}>
                  <Plus size={13} /> Add Item
                </button>
              </form>

              {/* Category Filter & Bulk Actions */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn-sm ${selectedCategory === 'all' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setSelectedCategory('all')}
                  >
                    All ({totalItems})
                  </button>
                  {allPackingCategories.map(cat => {
                    const cCount = selectedTrip.packingList.filter(i => i.category === cat).length;
                    if (cCount === 0 && selectedCategory !== cat) return null;
                    return (
                      <button
                        key={cat}
                        type="button"
                        className={`btn-sm ${selectedCategory === cat ? 'btn-primary' : 'btn-ghost'}`}
                        onClick={() => setSelectedCategory(cat)}
                      >
                        {cat} ({cCount})
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setGroupByCategory(v => !v)}>
                    {groupByCategory ? 'Flat Checklist' : 'Group by Category'}
                  </button>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => handleBulkPack(true)} disabled={totalItems === 0}>
                    <CheckSquare size={12} /> Mark All Packed
                  </button>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => handleBulkPack(false)} disabled={totalItems === 0}>
                    Reset Unpacked
                  </button>
                </div>
              </div>

              {/* Packing Items List */}
              {totalItems === 0 ? (
                <div className="empty-state" style={{ padding: '28px' }}>
                  No items on {selectedTrip.name}’s packing list yet. Add custom items, generate contextual suggestions above, or apply a saved template.
                </div>
              ) : groupByCategory && selectedCategory === 'all' ? (
                <div style={{ display: 'grid', gap: '14px' }}>
                  {Array.from(
                    new Set([
                      ...allPackingCategories,
                      ...selectedTrip.packingList.map(i => i.category)
                    ])
                  )
                    .map(cat => ({
                      cat,
                      items: selectedTrip.packingList.filter(i => i.category === cat)
                    }))
                    .filter(g => g.items.length > 0)
                    .map(group => {
                      const groupPacked = group.items.filter(i => i.packed).length;
                      return (
                        <div
                          key={group.cat}
                          style={{
                            border: '1px solid var(--paper-edge)',
                            borderRadius: '10px',
                            padding: '12px 14px',
                            background: 'var(--paper)'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                            <strong style={{ fontSize: '13.5px', fontFamily: 'var(--font-display)' }}>{group.cat}</strong>
                            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                              {groupPacked}/{group.items.length} packed
                            </span>
                          </div>
                          <div style={{ display: 'grid', gap: '8px' }}>
                            {group.items.map(item => (
                              <div
                                key={item.id}
                                style={{
                                  background: 'var(--paper-raised)',
                                  border: '1px solid var(--paper-edge)',
                                  borderRadius: '8px',
                                  padding: '10px 14px',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: '10px',
                                  flexWrap: 'wrap'
                                }}
                              >
                                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 260px', cursor: 'pointer', margin: 0 }}>
                                  <input
                                    type="checkbox"
                                    checked={item.packed}
                                    onChange={() => handleToggleItem(item.id)}
                                    style={{ width: 'auto' }}
                                  />
                                  <div>
                                    <span style={{ fontSize: '13.5px', fontWeight: 600, textDecoration: item.packed ? 'line-through' : 'none', color: item.packed ? 'var(--ink-soft)' : 'var(--ink)' }}>
                                      {item.name}
                                    </span>
                                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                                      {item.category}
                                      {item.isSuggested ? ` · Suggested (${item.suggestionReason || 'contextual'})` : ''}
                                      {item.notes || item.brandOrNote ? ` · ${item.notes || item.brandOrNote}` : ''}
                                    </div>
                                  </div>
                                </label>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <input
                                    type="number"
                                    min={1}
                                    value={item.qty}
                                    onChange={e => handleUpdateQty(item.id, Number(e.target.value))}
                                    style={{ width: '60px', padding: '4px 6px', fontSize: '12px', fontFamily: 'var(--font-mono)', textAlign: 'right' }}
                                    aria-label={`Quantity for ${item.name}`}
                                  />
                                  <button type="button" className="btn-ghost btn-sm" onClick={() => handleDeleteItem(item)} aria-label={`Remove ${item.name}`}>
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '8px' }}>
                  {selectedTrip.packingList
                    .filter(i => selectedCategory === 'all' || i.category === selectedCategory)
                    .map(item => (
                      <div
                        key={item.id}
                        style={{
                          background: 'var(--paper-raised)',
                          border: '1px solid var(--paper-edge)',
                          borderRadius: '8px',
                          padding: '10px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '10px',
                          flexWrap: 'wrap'
                        }}
                      >
                        <label style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: '1 1 260px', cursor: 'pointer', margin: 0 }}>
                          <input
                            type="checkbox"
                            checked={item.packed}
                            onChange={() => handleToggleItem(item.id)}
                            style={{ width: 'auto' }}
                          />
                          <div>
                            <span style={{ fontSize: '13.5px', fontWeight: 600, textDecoration: item.packed ? 'line-through' : 'none', color: item.packed ? 'var(--ink-soft)' : 'var(--ink)' }}>
                              {item.name}
                            </span>
                            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                              {item.category}
                              {item.isSuggested ? ` · Suggested (${item.suggestionReason || 'contextual'})` : ''}
                              {item.notes || item.brandOrNote ? ` · ${item.notes || item.brandOrNote}` : ''}
                            </div>
                          </div>
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <input
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={e => handleUpdateQty(item.id, Number(e.target.value))}
                            style={{ width: '60px', padding: '4px 6px', fontSize: '12px', fontFamily: 'var(--font-mono)', textAlign: 'right' }}
                            aria-label={`Quantity for ${item.name}`}
                          />
                          <button type="button" className="btn-ghost btn-sm" onClick={() => handleDeleteItem(item)} aria-label={`Remove ${item.name}`}>
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </>
          )}

          {workspaceTab === 'templates' && (
            <div style={{ display: 'grid', gap: '16px' }}>
              {/* Save Current Trip List as Reusable Template */}
              <form
                onSubmit={handleSaveAsTemplate}
                style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '16px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' }}
              >
                <div className="field" style={{ flex: '1 1 240px', margin: 0 }}>
                  <label>Save “{selectedTrip.name}” ({totalItems} items) as Reusable Template</label>
                  <input
                    type="text"
                    placeholder="e.g., European City Break Essentials"
                    value={templateName}
                    onChange={e => setTemplateName(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn-primary btn-sm" disabled={totalItems === 0}>
                  <BookmarkPlus size={14} /> Save Template
                </button>
              </form>

              {/* Copy From Previous Trip (Non-Mutating) */}
              <div style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '16px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <div className="field" style={{ flex: '1 1 240px', margin: 0 }}>
                  <label>Copy Packing List From Another Trip (leaves original trip unchanged)</label>
                  <select value={copySourceTripId} onChange={e => setCopySourceTripId(e.target.value)}>
                    <option value="">Choose source trip…</option>
                    {state.trips
                      .filter(t => t.id !== selectedTrip.id && (t.packingList?.length || 0) > 0)
                      .map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.year}) — {t.packingList.length} item(s)
                        </option>
                      ))}
                  </select>
                </div>
                <button type="button" className="btn-ghost btn-sm" onClick={handleCopyFromTrip} disabled={!copySourceTripId}>
                  <Copy size={14} /> Copy into {selectedTrip.name}
                </button>
              </div>

              {/* Saved Templates List */}
              <div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--ink-soft)', marginBottom: '10px' }}>
                  Saved Reusable Templates ({templates.length})
                </div>
                {templates.length === 0 ? (
                  <div className="empty-state">No reusable packing templates saved yet. Save any trip’s packing list above to reuse across future journeys.</div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
                    {templates.map(tpl => (
                      <div key={tpl.id} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '14px 16px' }}>
                        <strong style={{ fontSize: '14.5px', display: 'block' }}>{tpl.name}</strong>
                        <div style={{ fontSize: '12px', color: 'var(--ink-soft)', margin: '4px 0 10px' }}>
                          {tpl.items.length} item(s){tpl.description ? ` · ${tpl.description}` : ''}
                        </div>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button type="button" className="btn-primary btn-sm" onClick={() => handleApplyTemplate(tpl)}>
                            Apply to {selectedTrip.name}
                          </button>
                          <button type="button" className="btn-ghost btn-sm" onClick={() => handleDeleteTemplate(tpl)} aria-label="Delete template">
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {workspaceTab === 'workflow' && (
            <div style={{ display: 'grid', gap: '14px' }}>
              <form
                onSubmit={handleAddStageTask}
                style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '14px 16px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}
              >
                <select value={newStageId} onChange={e => setNewStageId(e.target.value as PreparationStage)} style={{ padding: '7px 10px', fontSize: '12.5px' }} aria-label="Preparation stage">
                  {PREPARATION_STAGES.map(s => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Add stage preparation task (links to Tasks & Calendar)…"
                  value={newStageTaskTitle}
                  onChange={e => setNewStageTaskTitle(e.target.value)}
                  style={{ flex: '1 1 240px', padding: '7px 10px', fontSize: '13px' }}
                />
                <button type="submit" className="btn-primary btn-sm" disabled={!newStageTaskTitle.trim()}>
                  <Plus size={13} /> Add Stage Task
                </button>
              </form>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '12px' }}>
                {PREPARATION_STAGES.map(stage => {
                  const stageTasks = (state.travelTasks || []).filter(
                    t => t.tripId === selectedTrip.id && (t.stage || 'before_departure') === stage.id
                  );
                  const doneCount = stageTasks.filter(t => t.completed).length;
                  return (
                    <div key={stage.id} style={{ background: 'var(--paper-raised)', border: '1px solid var(--paper-edge)', borderRadius: '8px', padding: '14px 16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <strong style={{ fontSize: '14px' }}>{stage.label}</strong>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--ink-soft)' }}>
                          {doneCount}/{stageTasks.length}
                        </span>
                      </div>
                      <p style={{ margin: '0 0 10px', fontSize: '12px', color: 'var(--ink-soft)' }}>{stage.description}</p>
                      {stageTasks.length === 0 ? (
                        <div style={{ fontSize: '12px', color: 'var(--ink-soft)', fontStyle: 'italic' }}>No tasks assigned to this stage yet.</div>
                      ) : (
                        <div style={{ display: 'grid', gap: '6px' }}>
                          {stageTasks.map(t => (
                            <label key={t.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', cursor: 'pointer', margin: 0 }}>
                              <input
                                type="checkbox"
                                checked={t.completed}
                                onChange={() => handleToggleStageTask(t.id)}
                                style={{ width: 'auto' }}
                              />
                              <span style={{ textDecoration: t.completed ? 'line-through' : 'none', color: t.completed ? 'var(--ink-soft)' : 'var(--ink)' }}>
                                {t.title}
                              </span>
                              {t.completed && <CheckCircle2 size={12} style={{ color: 'var(--green)' }} />}
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
