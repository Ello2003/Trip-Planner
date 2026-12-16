import { InlineText, InlineColor, rekey } from './InlineEdit';
import { SortableList, SortableRow, DragHandle } from './Sortable';
import React, { useState, useEffect } from 'react';
import { loadTripUi, saveTripUi } from '../utils/uiPrefs';
import { Trip, Sheet, ResearchItem, Settings, Category } from '../types';
import { fmt, extractMapEmbedUrl } from '../utils/helpers';
import { sanitizeExternalUrl } from '../utils/security';
import { ResearchMap } from './ResearchMap';
import { ChevronRight, ChevronDown, CornerUpLeft, Pencil, X } from 'lucide-react';

interface ResearchTabProps {
  onRenameSheet?: (from: string, to: string) => string | null;
  onRecolorSheet?: (key: string, color: string) => void;
  trip: Trip;
  sheets: Sheet[];
  categories?: Category[];
  settings: Settings;
  onUpdateTrip: (updated: Trip, logAction?: { action: string; detail: string }) => void;
  onOpenAddResearchModal: (defaultSheet?: string) => void;
  onOpenEditResearchModal: (item: ResearchItem) => void;
  onPromoteToPlan: (item: ResearchItem) => void;
  onQuickPromoteToPlan?: (item: ResearchItem) => void;
  onManageSheets: () => void;
  onOpenMapSettings: () => void;
  onReorderSheets?: (sheets: Sheet[]) => void;
}

const PRICE_LABELS: Record<number, string> = { 1: '£', 2: '££', 3: '£££', 4: '££££' };
const PRIORITY_LABELS: Record<number, string> = { 1: '★', 2: '★★', 3: '★★★', 4: '★★★★', 5: '★★★★★' };

export const ResearchTab: React.FC<ResearchTabProps> = ({
  onRenameSheet,
  onRecolorSheet,
  trip,
  sheets,
  categories,
  settings,
  onUpdateTrip,
  onOpenAddResearchModal,
  onOpenEditResearchModal,
  onPromoteToPlan,
  onQuickPromoteToPlan,
  onManageSheets,
  onOpenMapSettings,
  onReorderSheets
}) => {
  const _prefs = loadTripUi(trip.id);
  const [researchView, setResearchView] = useState<'both' | 'list' | 'map'>(() => _prefs.researchView || 'both');
  const [collapsedSheets, setCollapsedSheets] = useState<Record<string, boolean>>(() => _prefs.researchCollapsedSheets || {});
  const [expandedSectionMaps, setExpandedSectionMaps] = useState<Record<string, boolean>>(() => _prefs.researchExpandedMaps || {});
  const [sectionMapEditMode, setSectionMapEditMode] = useState<Record<string, boolean>>({});
  const [sectionMapInputs, setSectionMapInputs] = useState<Record<string, string>>({});

  // Restore prefs when opening this trip (and after navigation back)
  useEffect(() => {
    const p = loadTripUi(trip.id);
    setResearchView(p.researchView || 'both');
    setCollapsedSheets(p.researchCollapsedSheets || {});
    setExpandedSectionMaps(p.researchExpandedMaps || {});
  }, [trip.id]);

  const toggleSheet = (key: string) => {
    setCollapsedSheets(prev => {
      const next = { ...prev, [key]: !prev[key] };
      saveTripUi(trip.id, { researchCollapsedSheets: next });
      return next;
    });
  };

  const hideSheet = (key: string) => {
    if (trip.hiddenSheets.includes(key)) return;
    onUpdateTrip({
      ...trip,
      hiddenSheets: [...trip.hiddenSheets, key],
      updatedAt: Date.now()
    });
  };

  const showSheet = (key: string) => {
    onUpdateTrip({
      ...trip,
      hiddenSheets: trip.hiddenSheets.filter(k => k !== key),
      updatedAt: Date.now()
    });
  };

  const collapseAllSections = () => {
    const keys = sheets.filter(s => !trip.hiddenSheets.includes(s.key)).map(s => s.key);
    const next: Record<string, boolean> = { ...collapsedSheets };
    keys.forEach(k => {
      next[k] = true;
    });
    setCollapsedSheets(next);
    saveTripUi(trip.id, { researchCollapsedSheets: next });
  };

  const expandAllSections = () => {
    const keys = sheets.filter(s => !trip.hiddenSheets.includes(s.key)).map(s => s.key);
    const next: Record<string, boolean> = { ...collapsedSheets };
    keys.forEach(k => {
      next[k] = false;
    });
    setCollapsedSheets(next);
    saveTripUi(trip.id, { researchCollapsedSheets: next });
  };

  const setResearchViewPersist = (v: 'both' | 'list' | 'map') => {
    setResearchView(v);
    saveTripUi(trip.id, { researchView: v });
  };

  const handleRenameSheet = (from: string, to: string): string | null => {
    const err = onRenameSheet ? onRenameSheet(from, to) : null;
    if (!err) {
      setCollapsedSheets(prev => rekey(prev, from, to));
      setExpandedSectionMaps(prev => rekey(prev, from, to));
      setSectionMapEditMode(prev => rekey(prev, from, to));
      setSectionMapInputs(prev => rekey(prev, from, to));
    }
    return err;
  };

  const toggleSectionMap = (key: string) => {
    setExpandedSectionMaps(prev => {
      const next = { ...prev, [key]: !prev[key] };
      saveTripUi(trip.id, { researchExpandedMaps: next });
      return next;
    });
  };

  const handleSaveSectionMap = (key: string) => {
    const raw = sectionMapInputs[key] || '';
    const url = extractMapEmbedUrl(raw);
    const updatedUrls = { ...trip.sectionMapUrls, [key]: url };
    onUpdateTrip(
      { ...trip, sectionMapUrls: updatedUrls, updatedAt: Date.now() },
      { action: 'section-map-added', detail: `Added a map for ${key} on ${trip.name}` }
    );
    setSectionMapEditMode(prev => ({ ...prev, [key]: false }));
  };

  const handleRemoveSectionMap = (key: string) => {
    const updatedUrls = { ...trip.sectionMapUrls };
    delete updatedUrls[key];
    onUpdateTrip(
      { ...trip, sectionMapUrls: updatedUrls, updatedAt: Date.now() },
      { action: 'section-map-removed', detail: `Removed the ${key} map for ${trip.name}` }
    );
    setExpandedSectionMaps(prev => ({ ...prev, [key]: false }));
    setSectionMapEditMode(prev => ({ ...prev, [key]: false }));
  };

  const handleDeleteItem = (item: ResearchItem) => {
    const updated = trip.research.filter(r => r.id !== item.id);
    onUpdateTrip(
      { ...trip, research: updated, updatedAt: Date.now() },
      { action: 'research-deleted', detail: `Removed "${item.name}" from ${trip.name} research` }
    );
  };

  const handleReorderResearch = (sheetKey: string, newIds: string[]) => {
    const inSheet = trip.research.filter(r => r.sheet === sheetKey);
    const others = trip.research.filter(r => r.sheet !== sheetKey);
    const reordered = newIds
      .map(id => inSheet.find(r => r.id === id))
      .filter(Boolean) as typeof trip.research;
    onUpdateTrip({
      ...trip,
      research: [...others, ...reordered],
      updatedAt: Date.now()
    });
  };

  const visibleSheets = sheets.filter(s => !trip.hiddenSheets.includes(s.key));

  const handleReorderSections = (_from: number, _to: number, newKeys: string[]) => {
    if (!onReorderSheets) return;
    const byKey = new Map(sheets.map(s => [s.key, s]));
    const ordered = newKeys.map(k => byKey.get(k)).filter(Boolean) as Sheet[];
    const rest = sheets.filter(s => !newKeys.includes(s.key));
    onReorderSheets([...ordered, ...rest]);
  };

  return (
    <div>
      <div className="toolbar" style={{ flexWrap: 'wrap', gap: '8px' }}>
        <button className="btn-primary" onClick={() => onOpenAddResearchModal()}>
          + Add Place
        </button>
        <div className="timeline-toggle" style={{ display: 'inline-flex' }}>
          <button type="button" className={`btn-sm ${researchView === 'both' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setResearchViewPersist('both')} title="Split view">Split View</button>
          <button type="button" className={`btn-sm ${researchView === 'list' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setResearchViewPersist('list')} title="List only">List Only</button>
          <button type="button" className={`btn-sm ${researchView === 'map' ? 'btn-primary' : 'btn-ghost'}`} onClick={() => setResearchViewPersist('map')} title="Map only">Map Only</button>
        </div>
        <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn-ghost btn-sm" onClick={collapseAllSections} title="Collapse all sections">Collapse all</button>
          <button type="button" className="btn-ghost btn-sm" onClick={expandAllSections} title="Expand all sections">Expand all</button>
          <button className="btn-ghost btn-sm" onClick={onManageSheets}>Manage Categories</button>
          <button className="btn-ghost btn-sm" onClick={onOpenMapSettings}>Maps Key</button>
        </div>
      </div>

      {trip.hiddenSheets.length > 0 && (
        <div
          className="chart-card"
          style={{ marginBottom: '12px', padding: '10px 12px', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}
        >
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--ink-soft)', fontWeight: 600 }}>
            Hidden categories
          </span>
          {trip.hiddenSheets.map(key => (
            <button
              key={key}
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => showSheet(key)}
              title={`Show “${key}” again`}
            >
              Show {key}
            </button>
          ))}
        </div>
      )}

      {(researchView === 'both' || researchView === 'map') && settings.showResearchMap !== false && (
        <ResearchMap
          trip={trip}
          sheets={sheets}
          categories={categories}
          settings={settings}
          onOpenMapSettings={onOpenMapSettings}
          onUpdateTrip={onUpdateTrip}
          onOpenEditResearchModal={onOpenEditResearchModal}
          onPromoteToPlan={onPromoteToPlan}
          onDeleteItem={handleDeleteItem}
          onOpenAddResearchModal={onOpenAddResearchModal}
        />
      )}

      {researchView !== 'map' && (
        <div>
          <SortableList
            ids={visibleSheets.map(s => s.key)}
            onReorder={handleReorderSections}
            disabled={!onReorderSheets}
          >
          {visibleSheets.map(s => {
            const items = trip.research.filter(r => r.sheet === s.key);
            const isCollapsed = collapsedSheets[s.key];
            const hasMap = !!trip.sectionMapUrls[s.key];
            const mapExpanded = expandedSectionMaps[s.key];
            const mapEditing = sectionMapEditMode[s.key];
            return (
              <SortableRow
                id={s.key}
                key={s.key}
                className={`sheet-section ${items.length ? '' : 'is-empty'}`}
                disabled={!onReorderSheets}
              >
                <div className="sheet-header">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }} onClick={() => toggleSheet(s.key)}>
                    {onReorderSheets ? <DragHandle /> : null}
                    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                      {isCollapsed ? <ChevronRight size={13} strokeWidth={1.75} /> : <ChevronDown size={13} strokeWidth={1.75} />}
                    </span>
                    {onRecolorSheet ? (
                      <InlineColor color={s.color} onCommit={c => onRecolorSheet(s.key, c)} />
                    ) : (
                      <span className="sheet-dot" style={{ background: s.color }} />
                    )}
                    {onRenameSheet ? (
                      <InlineText value={s.key} onCommit={n => handleRenameSheet(s.key, n)} />
                    ) : (
                      s.key
                    )}{' '}
                    <span style={{ color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>({items.length})</span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={e => {
                        e.stopPropagation();
                        toggleSheet(s.key);
                      }}
                      title={isCollapsed ? 'Expand section' : 'Collapse section'}
                    >
                      {isCollapsed ? 'Expand' : 'Collapse'}
                    </button>
                    <button className="btn-ghost btn-sm" onClick={() => toggleSectionMap(s.key)} title={hasMap ? 'Show/hide map' : 'Add a map'} style={hasMap ? { borderColor: 'var(--brass)', color: 'var(--brass)' } : undefined}>Map</button>
                    <button className="btn-ghost btn-sm" onClick={() => onOpenAddResearchModal(s.key)}>+ Add</button>
                    <button
                      type="button"
                      className="btn-ghost btn-sm"
                      onClick={e => {
                        e.stopPropagation();
                        hideSheet(s.key);
                      }}
                      title="Hide this category from Research (quick — no menu)"
                    >
                      Hide
                    </button>
                  </div>
                </div>
                {!isCollapsed && (
                  <div>
                    {mapExpanded && (
                      <div style={{ marginBottom: '14px' }}>
                        {hasMap && !mapEditing ? (
                          <div>
                            <iframe src={trip.sectionMapUrls[s.key]} width="100%" height="320" style={{ border: 0, borderRadius: '6px', display: 'block' }} loading="lazy" title={`${s.key} Map`} />
                            <div style={{ marginTop: '6px', display: 'flex', gap: '6px' }}>
                              <button className="btn-ghost btn-sm" onClick={() => { setSectionMapInputs(prev => ({ ...prev, [s.key]: trip.sectionMapUrls[s.key] })); setSectionMapEditMode(prev => ({ ...prev, [s.key]: true })); }}>Change</button>
                              <button className="btn-ghost btn-sm" onClick={() => handleRemoveSectionMap(s.key)}>Remove</button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                            <textarea rows={1} placeholder="Paste a Google Maps/My Maps share or embed link" style={{ flex: 1 }} value={sectionMapInputs[s.key] || ''} onChange={e => setSectionMapInputs(prev => ({ ...prev, [s.key]: e.target.value }))} />
                            <button className="btn-primary btn-sm" onClick={() => handleSaveSectionMap(s.key)}>{hasMap ? 'Save' : 'Add'}</button>
                            {mapEditing && (<button className="btn-ghost btn-sm" onClick={() => setSectionMapEditMode(prev => ({ ...prev, [s.key]: false }))}>Cancel</button>)}
                          </div>
                        )}
                      </div>
                    )}
                    {items.length > 0 ? (
                      <div className="table-scroll">
                        <SortableList ids={items.map(i => i.id)} onReorder={(_f, _t, newIds) => handleReorderResearch(s.key, newIds)}>
                          <table className="exp-table research-table">
                            <thead>
                              <tr>
                                <th style={{ width: '36px' }}></th>
                                <th style={{ width: '36%' }}>Name</th>
                                <th style={{ width: '10%' }}>Price</th>
                                <th style={{ width: '12%' }}>Priority</th>
                                <th style={{ width: '12%' }} className="num">Est. Cost</th>
                                <th style={{ width: '12%' }}>Status</th>
                                <th style={{ width: '16%' }}></th>
                              </tr>
                            </thead>
                            <tbody>
                              {items.map(r => (
                                <SortableRow as="tr" key={r.id} id={r.id} className={r.status === 'dismissed' ? 'row-dismissed' : ''} >
                                  <td className="drag-cell"><DragHandle /></td>
                                  <td style={{ minWidth: '180px' }}>
                                    <strong>{r.name}</strong>
                                    {r.address && (
                                      <div style={{ color: 'var(--ink-soft)', fontSize: '11px' }}>{r.address}</div>
                                    )}
                                    {r.links && r.links.length > 0 && (
                                      <div style={{ fontSize: '11px', marginTop: '2px' }}>
                                        {r.links.map((link, idx) => {
                                          const safeHref = sanitizeExternalUrl(link.url);
                                          return (
                                            <span key={link.id || idx}>
                                              {idx > 0 && ' · '}
                                              {safeHref ? (
                                                <a href={safeHref} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--blue)' }} onClick={e => e.stopPropagation()}>
                                                  {link.label || 'link'}
                                                </a>
                                              ) : (
                                                <span style={{ color: 'var(--ink-soft)' }}>{link.label || 'link'}</span>
                                              )}
                                            </span>
                                          );
                                        })}
                                      </div>
                                    )}
                                    {r.notes && (
                                      <div style={{ color: 'var(--ink-soft)', fontSize: '11px', fontStyle: 'italic', marginTop: '2px' }}>{r.notes}</div>
                                    )}
                                  </td>
                                  <td>{r.priceLevel ? PRICE_LABELS[r.priceLevel] : '—'}</td>
                                  <td>{r.priority ? PRIORITY_LABELS[r.priority] : '—'}</td>
                                  <td className="num">{r.estCost != null ? fmt(r.estCost) : '—'}</td>
                                  <td>
                                    <span className={`status-chip status-${r.status === 'promoted' ? 'completed' : r.status === 'dismissed' ? 'cancelled' : 'upcoming'}`}>{r.status}</span>
                                  </td>
                                  <td style={{ whiteSpace: 'nowrap' }}>
                                    {r.status !== 'promoted' && (
                                      <>
                                        <button
                                          type="button"
                                          className="btn-ghost btn-sm"
                                          onClick={() => (onQuickPromoteToPlan ? onQuickPromoteToPlan(r) : onPromoteToPlan(r))}
                                          title="Quick add to Plan (no form)"
                                          style={{ marginRight: '4px', minWidth: '32px', fontWeight: 700 }}
                                        >
                                          +
                                        </button>
                                        <button
                                          type="button"
                                          className="btn-ghost btn-sm"
                                          onClick={() => onPromoteToPlan(r)}
                                          title="Promote to Plan (edit details)"
                                          style={{ marginRight: '6px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                        >
                                          <CornerUpLeft size={12} strokeWidth={1.75} />
                                          <span>Plan</span>
                                        </button>
                                      </>
                                    )}
                                    <button className="exp-del" onClick={() => onOpenEditResearchModal(r)} title="Edit" aria-label={`Edit ${r.name}`}><Pencil size={13} strokeWidth={1.75} /></button>
                                    <button className="exp-del" onClick={() => handleDeleteItem(r)} title="Delete" aria-label={`Delete ${r.name}`}><X size={13} strokeWidth={1.75} /></button>
                                  </td>
                                </SortableRow>
                              ))}
                            </tbody>
                          </table>
                        </SortableList>
                      </div>
                    ) : (
                      <div className="empty-state">Nothing here yet.</div>
                    )}
                  </div>
                )}
              </SortableRow>
            );
          })}
          </SortableList>
        </div>
      )}
    </div>
  );
};
