import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Banknote,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  Cloud,
  Compass,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  FolderGit2,
  Home,
  Inbox,
  Keyboard,
  Layers,
  Luggage,
  MapPin,
  Palette,
  Pin,
  PinOff,
  Plane,
  Plus,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import type { Settings, Trip, TripOverridableSettingKey, TripSettingsOverride } from '../types.ts';
import type { CloudSyncStatus } from '../context/FirebaseContext.tsx';
import {
  DEFAULT_DASHBOARD_SECTION_ORDER,
  DEFAULT_DASH_NAV_ORDER,
  SETTINGS_CATEGORIES,
  SETTINGS_REGISTRY,
  TRIP_OVERRIDABLE_KEYS,
  getSettingDefinition,
  resetCategoryToDefaults,
  resetSingleSetting,
  resolveTripSettings,
  restoreDefaultConfiguration,
  validateSettings
} from '../utils/settingsRegistry.ts';
import type { SettingDefinition, SettingsCategoryCode } from '../utils/settingsRegistry.ts';
import {
  BUILTIN_PROFILES,
  applyProfile,
  computeProfileDiff,
  createProfile,
  deleteProfile,
  duplicateProfile,
  getActiveProfileId,
  loadSavedProfiles,
  setActiveProfileId,
  updateProfile
} from '../utils/settingsProfiles.ts';
import type { CustomisationProfile } from '../utils/settingsProfiles.ts';
import { interpretSettingsQuery } from '../utils/settingsSearch.ts';
import { EXCHANGE_RATE_SOURCE_DISCLOSURE, formatCurrencyAmount } from '../utils/currency.ts';
import { formatUserDate, formatUserTime } from '../utils/helpers.ts';
import { NOTIFICATION_CAPABILITIES } from '../utils/tasksReminders.ts';

export type SettingsWorkspaceView = SettingsCategoryCode | 'profiles' | 'trip_overrides';

export interface SettingsWorkspaceProps {
  settings: Settings;
  trips?: Trip[];
  user?: User | null;
  cloudSyncStatus?: CloudSyncStatus;
  previousTabLabel?: string;
  onDraftChange?: (draft: Settings | null) => void;
  onBack?: () => void;
  onSaveSettings: (settings: Settings) => void;
  onUpdateTrip?: (updatedTrip: Trip, log?: { action: string; detail: string }) => void;
  onOpenReorderTabs?: () => void;
  onOpenGithubSync?: () => void;
  onOpenBackupManager?: () => void;
  onOpenMapSettings?: () => void;
  onExportBackup?: () => void;
  onImportBackup?: (file: File) => void;
  onExportZipArchive?: () => void;
  onRestoreZipArchive?: (file: File) => void;
  onOpenTrash?: () => void;
  onOpenActivityLog?: () => void;
  onManageCategories?: () => void;
  githubConfigured?: boolean;
  onGithubPush?: () => void;
  onGithubPull?: () => void;
  onShowToast: (msg: string) => void;
  variant?: 'workspace' | 'modal';
  initialCategory?: SettingsWorkspaceView;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  palette: <Palette size={15} />,
  home: <Home size={15} />,
  compass: <Compass size={15} />,
  plane: <Plane size={15} />,
  inbox: <Inbox size={15} />,
  banknote: <Banknote size={15} />,
  book: <BookOpen size={15} />,
  luggage: <Luggage size={15} />,
  sparkles: <Sparkles size={15} />,
  bell: <Bell size={15} />,
  shield: <Shield size={15} />
};

const DASHBOARD_SECTION_LABELS: Record<string, string> = {
  hero: 'Hero & Upcoming Spotlight',
  kpi: 'Portfolio KPI Metrics Strip',
  signals: 'Planning Signals & Readiness Bar',
  intelligence: 'Personal Intelligence Recommendations',
  readiness: 'Readiness & Active Reminders Strip',
  trips_grid: 'My Trips Portfolio Grid'
};

const ELIGIBLE_NAV_LABELS: { id: string; label: string; protected?: boolean }[] = [
  { id: 'trips', label: 'Command Centre & Trips', protected: true },
  { id: 'travel_day', label: 'Travel Day' },
  { id: 'calendar', label: 'Travel Calendar' },
  { id: 'discover', label: 'Discover & Research' },
  { id: 'master_itinerary', label: 'Master Itinerary' },
  { id: 'inbox', label: 'Travel Inbox' },
  { id: 'reservations', label: 'Reservations' },
  { id: 'flights_transport', label: 'Flights & Transport' },
  { id: 'travellers', label: 'Traveller Profiles' },
  { id: 'wallet', label: 'Document Wallet' },
  { id: 'requirements', label: 'Travel Requirements' },
  { id: 'loyalty', label: 'Loyalty & Clubs' },
  { id: 'sharing', label: 'Sharing & Companions' },
  { id: 'atlas', label: 'Travel Atlas' },
  { id: 'journal', label: 'Journal & Memories' },
  { id: 'archive', label: 'Trip Archive' },
  { id: 'readiness', label: 'Trip Readiness' },
  { id: 'tasks', label: 'Tasks & Reminders' },
  { id: 'packing', label: 'Packing & Prep' },
  { id: 'charts', label: 'Travel Finance' },
  { id: 'assistant', label: 'Travel Assistant' }
];

const REMINDER_CATEGORY_OPTIONS: { id: string; label: string }[] = [
  { id: 'documents', label: 'Document Expiries' },
  { id: 'reservations', label: 'Reservations & Check-ins' },
  { id: 'tasks', label: 'Travel Tasks' },
  { id: 'calendar', label: 'Scheduled Activities' },
  { id: 'readiness', label: 'Readiness Checks' }
];

function formatValueForDiff(val: unknown): string {
  if (val === undefined) return 'Default';
  if (typeof val === 'boolean') return val ? 'Enabled' : 'Disabled';
  if (Array.isArray(val)) return `${val.length} item(s)`;
  return String(val);
}

function measureLocalStorageFootprint(): { totalBytes: number; keys: { key: string; bytes: number }[] } {
  if (typeof localStorage === 'undefined') return { totalBytes: 0, keys: [] };
  const rows: { key: string; bytes: number }[] = [];
  let totalBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const v = localStorage.getItem(k) || '';
      const bytes = (k.length + v.length) * 2;
      totalBytes += bytes;
      rows.push({ key: k, bytes });
    }
  } catch {
    // ignore
  }
  rows.sort((a, b) => b.bytes - a.bytes);
  return { totalBytes, keys: rows.slice(0, 6) };
}

export const SettingsWorkspace: React.FC<SettingsWorkspaceProps> = ({
  settings,
  trips = [],
  user,
  cloudSyncStatus = 'local',
  previousTabLabel = 'Command Centre',
  onDraftChange,
  onBack,
  onSaveSettings,
  onUpdateTrip,
  onOpenReorderTabs,
  onOpenGithubSync,
  onOpenBackupManager,
  onOpenMapSettings,
  onExportBackup,
  onImportBackup,
  onExportZipArchive,
  onRestoreZipArchive,
  onOpenTrash,
  onOpenActivityLog,
  onManageCategories,
  githubConfigured,
  onGithubPush,
  onGithubPull,
  onShowToast,
  variant = 'workspace',
  initialCategory = 'appearance'
}) => {
  const [draft, setDraft] = useState<Settings>(() => ({ ...settings }));
  const [activeView, setActiveView] = useState<SettingsWorkspaceView>(initialCategory);
  const [showAdvanced, setShowAdvanced] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedSettingId, setHighlightedSettingId] = useState<string | null>(null);
  const [confirmRestoreAll, setConfirmRestoreAll] = useState(false);
  const [confirmResetCategory, setConfirmResetCategory] = useState<SettingsCategoryCode | null>(null);

  // Profiles state
  const [profiles, setProfiles] = useState<CustomisationProfile[]>(() => loadSavedProfiles());
  const [activeProfileId, setLocalActiveProfileId] = useState<string>(() => settings.activeProfileId || getActiveProfileId());
  const [previewProfileId, setPreviewProfileId] = useState<string | null>(null);
  const [showCreateProfileForm, setShowCreateProfileForm] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileDesc, setNewProfileDesc] = useState('');
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editProfileName, setEditProfileName] = useState('');
  const [editProfileDesc, setEditProfileDesc] = useState('');
  const [confirmDeleteProfileId, setConfirmDeleteProfileId] = useState<string | null>(null);

  // String-list chip input helper state
  const [chipDraftBySetting, setChipDraftBySetting] = useState<Record<string, string>>({});

  // Trip-specific overrides state
  const [selectedOverrideTripId, setSelectedOverrideTripId] = useState<string>(() => trips[0]?.id || '');

  const jsonFileInputRef = useRef<HTMLInputElement>(null);
  const zipFileInputRef = useRef<HTMLInputElement>(null);

  // Sync external settings prop when user has no dirty edits
  const lastSyncedSettingsJsonRef = useRef<string>(JSON.stringify(settings));
  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(settings),
    [draft, settings]
  );

  useEffect(() => {
    const nextJson = JSON.stringify(settings);
    if (nextJson !== lastSyncedSettingsJsonRef.current) {
      const draftHasLocalEdits = JSON.stringify(draft) !== lastSyncedSettingsJsonRef.current;
      lastSyncedSettingsJsonRef.current = nextJson;
      if (!draftHasLocalEdits) {
        setDraft({ ...settings });
        setLocalActiveProfileId(settings.activeProfileId || getActiveProfileId());
      }
    }
  }, [settings, draft]);

  useEffect(() => {
    onDraftChange?.(isDirty ? draft : null);
    return () => {
      onDraftChange?.(null);
    };
  }, [draft, isDirty, onDraftChange]);

  useEffect(() => {
    if (!selectedOverrideTripId && trips.length > 0) {
      setSelectedOverrideTripId(trips[0].id);
    }
  }, [trips, selectedOverrideTripId]);

  const interpretedSearch = useMemo(() => interpretSettingsQuery(searchQuery), [searchQuery]);
  const storageStats = useMemo(() => measureLocalStorageFootprint(), [draft, settings]);

  const updateDraftField = (id: keyof Settings, value: unknown) => {
    setDraft(prev => ({
      ...prev,
      [id]: value
    }));
  };

  const handleApplyChanges = () => {
    const { sanitized, errors } = validateSettings(draft);
    const merged: Settings = { ...draft, ...sanitized };
    setDraft(merged);
    onSaveSettings(merged);
    onDraftChange?.(null);
    if (errors.length > 0) {
      onShowToast(`Settings applied (${errors.length} out-of-range value restored to safe default)`);
    } else {
      onShowToast('Personalisation settings saved');
    }
  };

  const handleRevertDraft = () => {
    setDraft({ ...settings });
    onDraftChange?.(null);
    onShowToast('Reverted unsaved changes');
  };

  const handleCancel = () => {
    setDraft({ ...settings });
    onDraftChange?.(null);
    onBack?.();
  };

  const handleResetSingle = (id: keyof Settings) => {
    const next = resetSingleSetting(draft, id);
    setDraft(next);
    onShowToast('Setting restored to default in draft');
  };

  const handleResetCategory = (category: SettingsCategoryCode) => {
    const next = resetCategoryToDefaults(draft, category);
    setDraft(next);
    setConfirmResetCategory(null);
    onShowToast('Category reset to defaults (Apply Changes to commit)');
  };

  const handleRestoreAllDefaults = () => {
    const next = restoreDefaultConfiguration(draft);
    setDraft(next);
    setLocalActiveProfileId('balanced');
    setActiveProfileId('balanced');
    onSaveSettings(next);
    onDraftChange?.(null);
    setConfirmRestoreAll(false);
    onShowToast('All settings restored to factory Editorial defaults');
  };

  const handleJumpToSetting = (def: SettingDefinition) => {
    setActiveView(def.category);
    if (def.group === 'advanced') setShowAdvanced(true);
    setHighlightedSettingId(String(def.id));
    setTimeout(() => {
      const el = document.getElementById(`setting-row-${String(def.id)}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  // Profile Actions
  const previewProfileObj = profiles.find(p => p.id === previewProfileId) || null;
  const previewDiff = useMemo(
    () => (previewProfileObj ? computeProfileDiff(draft, previewProfileObj) : []),
    [draft, previewProfileObj]
  );

  const handleApplyPreset = (profile: CustomisationProfile, saveImmediately: boolean) => {
    const next = applyProfile(draft, profile);
    setDraft(next);
    setLocalActiveProfileId(profile.id);
    setPreviewProfileId(null);
    if (saveImmediately) {
      onSaveSettings(next);
      onDraftChange?.(null);
      onShowToast(`Applied & saved preset "${profile.name}"`);
    } else {
      onShowToast(`Loaded "${profile.name}" into draft preview`);
    }
  };

  const handleCreateCustomProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    const { profiles: updated, created } = createProfile(profiles, newProfileName, newProfileDesc, draft);
    setProfiles(updated);
    setLocalActiveProfileId(created.id);
    setActiveProfileId(created.id);
    setNewProfileName('');
    setNewProfileDesc('');
    setShowCreateProfileForm(false);
    onShowToast(`Created custom profile "${created.name}"`);
  };

  const handleSaveEditedProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProfileId || !editProfileName.trim()) return;
    const next = updateProfile(profiles, editingProfileId, {
      name: editProfileName,
      description: editProfileDesc
    });
    setProfiles(next);
    setEditingProfileId(null);
    onShowToast('Profile updated');
  };

  const activeCategoryMeta = SETTINGS_CATEGORIES.find(c => c.code === activeView);
  const activeSectionTitle =
    activeView === 'profiles'
      ? 'Personalisation Profiles & Presets'
      : activeView === 'trip_overrides'
      ? 'Trip-Specific Preference Overrides'
      : activeCategoryMeta?.title || 'Settings';

  // Dashboard section ordering helpers
  const sectionOrder = draft.dashboardSectionOrder?.length
    ? draft.dashboardSectionOrder
    : DEFAULT_DASHBOARD_SECTION_ORDER;
  const hiddenSections = new Set(draft.dashboardHiddenSections || []);

  const moveDashboardSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sectionOrder.length) return;
    const copy = [...sectionOrder];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    updateDraftField('dashboardSectionOrder', copy);
  };

  const toggleDashboardSectionVisibility = (secId: string) => {
    if (secId === 'trips_grid') return; // Never hide core Trips grid completely
    const next = new Set(hiddenSections);
    if (next.has(secId)) next.delete(secId);
    else next.add(secId);
    updateDraftField('dashboardHiddenSections', Array.from(next));
  };

  // Navigation ordering & visibility helpers
  const navOrder = useMemo(() => {
    const base = draft.dashNavOrder?.length ? draft.dashNavOrder : DEFAULT_DASH_NAV_ORDER;
    const missing = ELIGIBLE_NAV_LABELS.map(x => x.id).filter(id => !base.includes(id));
    return [...base, ...missing].filter(id => ELIGIBLE_NAV_LABELS.some(e => e.id === id));
  }, [draft.dashNavOrder]);
  const hiddenNavSet = new Set(draft.hiddenDashTabs || []);
  const pinnedNavSet = new Set(draft.pinnedDashTabs || []);

  const moveNavItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= navOrder.length) return;
    const copy = [...navOrder];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    updateDraftField('dashNavOrder', copy);
  };

  const toggleHiddenNav = (id: string) => {
    if (id === 'trips' || id === 'settings') return;
    const next = new Set(hiddenNavSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    updateDraftField('hiddenDashTabs', Array.from(next));
  };

  const togglePinnedNav = (id: string) => {
    const next = new Set(pinnedNavSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    updateDraftField('pinnedDashTabs', Array.from(next));
  };

  // Trip override target
  const overrideTrip = trips.find(t => t.id === selectedOverrideTripId) || null;
  const resolvedTripSettings = useMemo(
    () => (overrideTrip ? resolveTripSettings(draft, overrideTrip) : draft),
    [draft, overrideTrip]
  );

  const updateTripOverrideField = (key: TripOverridableSettingKey, val: unknown) => {
    if (!overrideTrip || !onUpdateTrip) return;
    const nextOverride: TripSettingsOverride = { ...(overrideTrip.settingsOverride || {}) };
    if (val === '__inherit__') {
      delete nextOverride[key];
    } else {
      (nextOverride as Record<string, unknown>)[key] = val;
    }
    const cleanOverride = Object.keys(nextOverride).length > 0 ? nextOverride : undefined;
    onUpdateTrip(
      { ...overrideTrip, settingsOverride: cleanOverride, updatedAt: Date.now() },
      { action: 'trip-preferences-updated', detail: `Updated per-trip preference overrides for ${overrideTrip.name}` }
    );
    onShowToast(`Saved preference override for ${overrideTrip.name}`);
  };

  const resetAllTripOverrides = () => {
    if (!overrideTrip || !onUpdateTrip) return;
    onUpdateTrip(
      { ...overrideTrip, settingsOverride: undefined, updatedAt: Date.now() },
      { action: 'trip-preferences-reset', detail: `Cleared per-trip preference overrides for ${overrideTrip.name}` }
    );
    onShowToast(`"${overrideTrip.name}" now inherits all global preferences`);
  };

  const renderSettingRow = (def: SettingDefinition) => {
    const val = (draft as unknown as Record<string, unknown>)[def.id] ?? def.defaultValue;
    const isDefault = JSON.stringify(val) === JSON.stringify(def.defaultValue);
    const isHighlighted = highlightedSettingId === String(def.id);

    // Custom string_list controls (excluding ones with richer dedicated panels below)
    const isManagedInlineList =
      def.id === 'dashboardSectionOrder' ||
      def.id === 'dashboardHiddenSections' ||
      def.id === 'hiddenDashTabs' ||
      def.id === 'pinnedDashTabs' ||
      def.id === 'dashNavOrder' ||
      def.id === 'tripTabOrder';
    if (isManagedInlineList) return null;

    return (
      <div
        key={String(def.id)}
        id={`setting-row-${String(def.id)}`}
        className={`settings-row ${isHighlighted ? 'is-highlighted' : ''}`}
      >
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <strong style={{ fontSize: '13.5px', color: 'var(--ink)' }}>{def.label}</strong>
          </div>
          <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)', marginTop: '3px', lineHeight: 1.45 }}>
            {def.description}
          </div>
          {def.unavailableNote && (
            <div style={{ fontSize: '11.5px', color: 'var(--brass)', marginTop: '4px' }}>
              Note: {def.unavailableNote}
            </div>
          )}
          <div className="settings-row-meta">
            Scope: {def.scope === 'trip' ? 'Global (trip-overridable)' : def.scope === 'system' ? 'Local system' : 'Global'} · Used by {def.consumerModule}
          </div>
        </div>

        <div className="settings-row-control">
          {def.type === 'boolean' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={Boolean(val)}
                onChange={e => updateDraftField(def.id, e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--brass)' }}
              />
              <span>{val ? 'Enabled' : 'Disabled'}</span>
            </label>
          )}

          {def.type === 'select' && def.options && (
            <select
              aria-label={def.label}
              value={String(val)}
              onChange={e => {
                const sample = def.options?.[0]?.value;
                const parsed = typeof sample === 'number' ? Number(e.target.value) : e.target.value;
                updateDraftField(def.id, parsed);
              }}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '7px',
                border: '1px solid var(--paper-edge)',
                background: 'var(--paper-raised)',
                color: 'var(--ink)',
                fontSize: '13px'
              }}
            >
              {def.options.map(opt => (
                <option key={String(opt.value)} value={String(opt.value)}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          {def.type === 'number' && (
            <input
              aria-label={def.label}
              type="number"
              className="settings-tabular"
              min={def.min}
              max={def.max}
              step={def.step || 1}
              value={Number(val)}
              onChange={e => {
                const num = Number(e.target.value);
                if (Number.isFinite(num)) updateDraftField(def.id, num);
              }}
              style={{
                width: '110px',
                padding: '7px 10px',
                borderRadius: '7px',
                border: '1px solid var(--paper-edge)',
                background: 'var(--paper-raised)',
                color: 'var(--ink)',
                fontSize: '13px'
              }}
            />
          )}

          {def.type === 'string' && (
            <input
              aria-label={def.label}
              type="text"
              value={String(val || '')}
              onChange={e => updateDraftField(def.id, e.target.value)}
              style={{
                width: '100%',
                padding: '7px 10px',
                borderRadius: '7px',
                border: '1px solid var(--paper-edge)',
                background: 'var(--paper-raised)',
                color: 'var(--ink)',
                fontSize: '13px'
              }}
            />
          )}

          {def.type === 'string_list' && def.id !== 'reminderCategoriesEnabled' && (
            <div style={{ display: 'grid', gap: '6px', width: '100%' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {(Array.isArray(val) ? (val as string[]) : []).map(entry => (
                  <button
                    key={entry}
                    type="button"
                    className="btn-outline"
                    style={{ fontSize: '11px', padding: '2px 7px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    onClick={() =>
                      updateDraftField(
                        def.id,
                        (val as string[]).filter(x => x !== entry)
                      )
                    }
                    title={`Remove ${entry}`}
                  >
                    <span>{entry}</span>
                    <X size={11} />
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '4px' }}>
                <input
                  type="text"
                  placeholder="Add entry..."
                  value={chipDraftBySetting[String(def.id)] || ''}
                  onChange={e =>
                    setChipDraftBySetting(prev => ({ ...prev, [String(def.id)]: e.target.value }))
                  }
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const raw = (chipDraftBySetting[String(def.id)] || '').trim();
                      const arr = Array.isArray(val) ? (val as string[]) : [];
                      if (raw && !arr.includes(raw)) {
                        updateDraftField(def.id, [...arr, raw]);
                      }
                      setChipDraftBySetting(prev => ({ ...prev, [String(def.id)]: '' }));
                    }
                  }}
                  style={{
                    flex: 1,
                    padding: '5px 8px',
                    borderRadius: '6px',
                    border: '1px solid var(--paper-edge)',
                    fontSize: '12px'
                  }}
                />
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '4px 8px' }}
                  onClick={() => {
                    const raw = (chipDraftBySetting[String(def.id)] || '').trim();
                    const arr = Array.isArray(val) ? (val as string[]) : [];
                    if (raw && !arr.includes(raw)) {
                      updateDraftField(def.id, [...arr, raw]);
                    }
                    setChipDraftBySetting(prev => ({ ...prev, [String(def.id)]: '' }));
                  }}
                  aria-label={`Add to ${def.label}`}
                >
                  <Plus size={13} />
                </button>
              </div>
            </div>
          )}

          {def.id === 'reminderCategoriesEnabled' && (
            <div style={{ display: 'grid', gap: '4px', width: '100%' }}>
              {REMINDER_CATEGORY_OPTIONS.map(cat => {
                const list = Array.isArray(val) ? (val as string[]) : [];
                const checked = list.includes(cat.id);
                return (
                  <label key={cat.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e => {
                        const next = e.target.checked
                          ? Array.from(new Set([...list, cat.id]))
                          : list.filter(x => x !== cat.id);
                        updateDraftField('reminderCategoriesEnabled', next);
                      }}
                    />
                    <span>{cat.label}</span>
                  </label>
                );
              })}
            </div>
          )}

          {!isDefault && (
            <button
              type="button"
              className="btn-outline"
              onClick={() => handleResetSingle(def.id)}
              title="Reset this setting to factory default"
              aria-label={`Reset ${def.label}`}
              style={{ padding: '6px 8px', flexShrink: 0 }}
            >
              <RotateCcw size={13} />
            </button>
          )}
        </div>
      </div>
    );
  };

  const categoryDefs = useMemo(() => {
    if (activeView === 'profiles' || activeView === 'trip_overrides') return [];
    return SETTINGS_REGISTRY.filter(s => s.category === activeView);
  }, [activeView]);

  const basicDefs = categoryDefs.filter(d => d.group === 'basic');
  const advancedDefs = categoryDefs.filter(d => d.group === 'advanced');

  return (
    <section
      className={`settings-workspace ${variant === 'modal' ? 'settings-modal-wrap' : ''}`}
      aria-label="Personalisation and Control Centre"
    >
      {/* Breadcrumb & Global Action Header */}
      <div className="settings-topbar">
        <div>
          <div className="settings-breadcrumbs">
            {onBack && (
              <button
                type="button"
                className="btn-outline"
                onClick={onBack}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', fontSize: '12px' }}
              >
                <ArrowLeft size={13} /> Back to {previousTabLabel}
              </button>
            )}
            <span>Command Centre</span>
            <ChevronRight size={12} />
            <span>Personalisation & Control Centre</span>
            <ChevronRight size={12} />
            <strong>{activeSectionTitle}</strong>
          </div>
          <h2 style={{ margin: '6px 0 0', fontFamily: 'var(--font-display)', fontSize: '24px' }}>
            Personalisation & Control Centre
          </h2>
        </div>

        <div className="settings-status-actions">
          <span className={`settings-status-indicator ${isDirty ? 'is-dirty' : ''}`}>
            {isDirty ? 'Unsaved draft (live preview active)' : 'All changes saved'}
          </span>
          {isDirty && (
            <button type="button" className="btn-outline" onClick={handleRevertDraft}>
              Revert
            </button>
          )}
          {onBack && (
            <button type="button" className="btn-outline" onClick={handleCancel}>
              Cancel
            </button>
          )}
          <button
            type="button"
            className="btn-primary"
            onClick={handleApplyChanges}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Check size={14} /> Apply Changes
          </button>
          <button
            type="button"
            className="btn-outline"
            onClick={() => setConfirmRestoreAll(true)}
            style={{ color: 'var(--red)', borderColor: 'var(--paper-edge)' }}
          >
            Restore Defaults
          </button>
        </div>
      </div>

      {/* Restore All Defaults Confirmation Panel (No window.confirm) */}
      {confirmRestoreAll && (
        <div className="settings-disambiguation" role="alertdialog" aria-label="Confirm restore default settings">
          <div style={{ flex: 1 }}>
            <strong>Restore all global preferences to Editorial factory defaults?</strong>
            <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '2px' }}>
              Your trips, bookings, documents, wallet, and API credentials will remain untouched.
            </div>
          </div>
          <button type="button" className="btn-outline" onClick={() => setConfirmRestoreAll(false)}>
            Keep Current
          </button>
          <button
            type="button"
            className="btn-primary"
            style={{ background: 'var(--red)', borderColor: 'var(--red)' }}
            onClick={handleRestoreAllDefaults}
          >
            Confirm Restore Defaults
          </button>
        </div>
      )}

      {/* Intelligent Settings Search + Natural Language Disambiguation */}
      <div className="settings-search-panel">
        <div className="settings-search-input-wrap">
          <Search size={16} />
          <input
            type="text"
            aria-label="Search settings by name, description, or natural language"
            placeholder='Search settings (e.g. "dark theme", "passport days", "make text smaller", "hide finances", "kg")...'
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '3px 8px', fontSize: '11.5px' }}
              onClick={() => setSearchQuery('')}
            >
              Clear
            </button>
          )}
        </div>

        {searchQuery.trim() && (
          <div style={{ display: 'grid', gap: '8px' }}>
            {interpretedSearch.isAmbiguous && interpretedSearch.ambiguousOptions.length > 0 && (
              <div className="settings-disambiguation">
                <span style={{ fontWeight: 600 }}>{interpretedSearch.ambiguousPrompt}</span>
                {interpretedSearch.ambiguousOptions.map(opt => (
                  <button
                    key={opt.categoryCode}
                    type="button"
                    className="btn-outline"
                    style={{ fontSize: '12px', padding: '4px 10px' }}
                    onClick={() => {
                      setActiveView(opt.categoryCode);
                      setSearchQuery(opt.filterQuery);
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {interpretedSearch.results.length === 0 ? (
              <div className="settings-notice">
                No configurable setting matched &ldquo;{searchQuery}&rdquo;. Try keywords like theme, currency, passport, sidebar, packing, or backup.
              </div>
            ) : (
              <div style={{ display: 'grid', gap: '6px', maxHeight: '220px', overflowY: 'auto' }}>
                {interpretedSearch.results.slice(0, 8).map(hit => (
                  <button
                    key={String(hit.setting.id)}
                    type="button"
                    className="settings-row"
                    style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }}
                    onClick={() => handleJumpToSetting(hit.setting)}
                  >
                    <div>
                      <strong style={{ fontSize: '13px' }}>{hit.setting.label}</strong>
                      <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>
                        {hit.categoryTitle} · {hit.setting.description}
                      </div>
                    </div>
                    <div className="settings-row-control" style={{ fontSize: '12px', color: 'var(--brass)', fontFamily: 'var(--font-mono)' }}>
                      Jump to setting <ChevronRight size={14} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Responsive Mobile / Tablet Category Selector */}
      <div className="settings-mobile-nav">
        <label style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', textTransform: 'uppercase' }}>
          Section
        </label>
        <select
          aria-label="Select settings section"
          value={activeView}
          onChange={e => setActiveView(e.target.value as SettingsWorkspaceView)}
          style={{ flex: 1, minWidth: '200px', padding: '9px 10px', borderRadius: '8px', border: '1px solid var(--paper-edge)' }}
        >
          <option value="profiles">Personalisation Profiles & Presets</option>
          {SETTINGS_CATEGORIES.map(c => (
            <option key={c.code} value={c.code}>
              {c.title}
            </option>
          ))}
          <option value="trip_overrides">Trip-Specific Preference Overrides</option>
        </select>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="settings-shell">
        <aside className="settings-rail" aria-label="Settings categories">
          <button
            type="button"
            className={`settings-rail-btn ${activeView === 'profiles' ? 'active' : ''}`}
            onClick={() => setActiveView('profiles')}
          >
            <Layers size={15} />
            <span>Profiles & Presets</span>
          </button>
          <div className="settings-rail-sep" />
          {SETTINGS_CATEGORIES.map(cat => (
            <button
              key={cat.code}
              type="button"
              className={`settings-rail-btn ${activeView === cat.code ? 'active' : ''}`}
              onClick={() => setActiveView(cat.code)}
            >
              {CATEGORY_ICONS[cat.iconKey]}
              <span>{cat.title}</span>
            </button>
          ))}
          <div className="settings-rail-sep" />
          <button
            type="button"
            className={`settings-rail-btn ${activeView === 'trip_overrides' ? 'active' : ''}`}
            onClick={() => setActiveView('trip_overrides')}
          >
            <Plane size={15} />
            <span>Trip Overrides</span>
          </button>
        </aside>

        <div className="settings-main">
          {/* ================= PROFILES & PRESETS ================= */}
          {activeView === 'profiles' && (
            <div className="settings-card">
              <div className="settings-card-head">
                <div>
                  <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '19px' }}>
                    Personalisation Profiles & Presets
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--ink-soft)' }}>
                    Preview differences before applying presets, or save your own multi-category profile cleanly in-app.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  onClick={() => setShowCreateProfileForm(v => !v)}
                >
                  <Plus size={14} /> New Custom Profile
                </button>
              </div>

              {showCreateProfileForm && (
                <form
                  onSubmit={handleCreateCustomProfile}
                  className="settings-diff-list"
                  style={{ padding: '14px', gap: '10px' }}
                >
                  <strong>Save Current Preferences as Custom Profile</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px' }}>
                    <input
                      type="text"
                      required
                      placeholder="Profile name (e.g. Autumn Work Trips)"
                      value={newProfileName}
                      onChange={e => setNewProfileName(e.target.value)}
                      style={{ padding: '8px 10px', borderRadius: '7px', border: '1px solid var(--paper-edge)' }}
                    />
                    <input
                      type="text"
                      placeholder="Short description (optional)"
                      value={newProfileDesc}
                      onChange={e => setNewProfileDesc(e.target.value)}
                      style={{ padding: '8px 10px', borderRadius: '7px', border: '1px solid var(--paper-edge)' }}
                    />
                  </div>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                    <button type="button" className="btn-outline" onClick={() => setShowCreateProfileForm(false)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn-primary">
                      Save Profile Snapshot
                    </button>
                  </div>
                </form>
              )}

              {/* Diff Preview Drawer */}
              {previewProfileObj && (
                <div className="settings-diff-list" aria-live="polite">
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong>
                      Change Preview for &ldquo;{previewProfileObj.name}&rdquo; ({previewDiff.length} preference{previewDiff.length === 1 ? '' : 's'} changed)
                    </strong>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button type="button" className="btn-outline" onClick={() => setPreviewProfileId(null)}>
                        Dismiss Preview
                      </button>
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => handleApplyPreset(previewProfileObj, false)}
                      >
                        Load to Live Draft
                      </button>
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => handleApplyPreset(previewProfileObj, true)}
                      >
                        Apply & Save Now
                      </button>
                    </div>
                  </div>
                  {previewDiff.length === 0 ? (
                    <div style={{ color: 'var(--ink-soft)' }}>Your current draft already matches all keys in this preset.</div>
                  ) : (
                    <div style={{ display: 'grid', gap: '4px', maxHeight: '180px', overflowY: 'auto' }}>
                      {previewDiff.map(d => (
                        <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', fontSize: '12px' }}>
                          <span>{d.label}</span>
                          <span className="settings-tabular" style={{ color: 'var(--ink-soft)' }}>
                            {formatValueForDiff(d.before)} → <strong style={{ color: 'var(--ink)' }}>{formatValueForDiff(d.after)}</strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="settings-preview-grid">
                {profiles.map(profile => {
                  const isActive = activeProfileId === profile.id;
                  const isBuiltin = Boolean(profile.isBuiltin || BUILTIN_PROFILES.some(b => b.id === profile.id));
                  return (
                    <div key={profile.id} className={`settings-profile-card ${isActive ? 'is-active' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div>
                          <strong style={{ fontSize: '14px' }}>{profile.name}</strong>
                          <div className="settings-row-meta">
                            {isBuiltin ? 'Built-in Preset' : 'Custom Profile'} · {isActive ? 'Active' : 'Saved'}
                          </div>
                        </div>
                      </div>
                      <p style={{ margin: 0, fontSize: '12.5px', color: 'var(--ink-soft)', lineHeight: 1.45 }}>
                        {profile.description}
                      </p>

                      {editingProfileId === profile.id ? (
                        <form onSubmit={handleSaveEditedProfile} style={{ display: 'grid', gap: '6px', marginTop: '4px' }}>
                          <input
                            type="text"
                            required
                            value={editProfileName}
                            onChange={e => setEditProfileName(e.target.value)}
                            style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--paper-edge)', fontSize: '12.5px' }}
                          />
                          <input
                            type="text"
                            value={editProfileDesc}
                            onChange={e => setEditProfileDesc(e.target.value)}
                            style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--paper-edge)', fontSize: '12.5px' }}
                          />
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button type="submit" className="btn-primary" style={{ fontSize: '11.5px', padding: '4px 10px' }}>
                              Save
                            </button>
                            <button type="button" className="btn-outline" style={{ fontSize: '11.5px', padding: '4px 10px' }} onClick={() => setEditingProfileId(null)}>
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                          <button
                            type="button"
                            className={isActive ? 'btn-outline' : 'btn-primary'}
                            style={{ fontSize: '12px', padding: '5px 10px' }}
                            onClick={() => setPreviewProfileId(profile.id)}
                          >
                            Preview & Apply
                          </button>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ fontSize: '12px', padding: '5px 9px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            onClick={() => {
                              const { profiles: next, duplicated } = duplicateProfile(profiles, profile.id);
                              setProfiles(next);
                              if (duplicated) onShowToast(`Duplicated as "${duplicated.name}"`);
                            }}
                          >
                            <Copy size={12} /> Duplicate
                          </button>
                          {!isBuiltin && (
                            <>
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ fontSize: '12px', padding: '5px 9px' }}
                                onClick={() => {
                                  setEditingProfileId(profile.id);
                                  setEditProfileName(profile.name);
                                  setEditProfileDesc(profile.description);
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ fontSize: '12px', padding: '5px 9px' }}
                                onClick={() => {
                                  const updated = updateProfile(profiles, profile.id, { settings: { ...draft } });
                                  setProfiles(updated);
                                  onShowToast(`Updated "${profile.name}" from current settings`);
                                }}
                              >
                                Update Snapshot
                              </button>
                              {confirmDeleteProfileId === profile.id ? (
                                <button
                                  type="button"
                                  className="btn-primary"
                                  style={{ fontSize: '12px', padding: '5px 9px', background: 'var(--red)', borderColor: 'var(--red)' }}
                                  onClick={() => {
                                    const next = deleteProfile(profiles, profile.id);
                                    setProfiles(next);
                                    setConfirmDeleteProfileId(null);
                                    if (activeProfileId === profile.id) setLocalActiveProfileId('balanced');
                                    onShowToast(`Deleted profile "${profile.name}"`);
                                  }}
                                >
                                  Confirm Delete
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn-outline"
                                  style={{ fontSize: '12px', padding: '5px 9px', color: 'var(--red)' }}
                                  onClick={() => setConfirmDeleteProfileId(profile.id)}
                                  aria-label={`Delete ${profile.name}`}
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= TRIP-SPECIFIC OVERRIDES ================= */}
          {activeView === 'trip_overrides' && (
            <div className="settings-card">
              <div className="settings-card-head">
                <div>
                  <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '19px' }}>
                    Trip-Specific Preference Overrides
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--ink-soft)' }}>
                    Every trip inherits global preferences automatically unless an explicit trip-level override is saved here.
                  </p>
                </div>
                {overrideTrip && (
                  <button type="button" className="btn-outline" onClick={resetAllTripOverrides}>
                    Reset Trip to Global Inheritance
                  </button>
                )}
              </div>

              {trips.length === 0 ? (
                <div className="settings-notice">Create a trip first to configure trip-specific preference overrides.</div>
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                    <label htmlFor="override-trip-select" style={{ fontSize: '13px', fontWeight: 600 }}>
                      Target Trip:
                    </label>
                    <select
                      id="override-trip-select"
                      value={selectedOverrideTripId}
                      onChange={e => setSelectedOverrideTripId(e.target.value)}
                      style={{ flex: 1, maxWidth: '380px', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--paper-edge)' }}
                    >
                      {trips.map(tr => (
                        <option key={tr.id} value={tr.id}>
                          {tr.name} ({tr.status}) {tr.settingsOverride ? '· Custom overrides active' : '· Inheriting global'}
                        </option>
                      ))}
                    </select>
                  </div>

                  {overrideTrip && (
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {TRIP_OVERRIDABLE_KEYS.map(key => {
                        const def = getSettingDefinition(key);
                        if (!def) return null;
                        const hasOverride =
                          overrideTrip.settingsOverride &&
                          overrideTrip.settingsOverride[key] !== undefined;
                        const globalVal = (draft as unknown as Record<string, unknown>)[key] ?? def.defaultValue;
                        const effectiveVal = (resolvedTripSettings as unknown as Record<string, unknown>)[key];

                        return (
                          <div key={key} className="settings-row">
                            <div>
                              <strong style={{ fontSize: '13.5px' }}>{def.label}</strong>
                              <div className="settings-row-meta">
                                {hasOverride
                                  ? `Overridden on trip (${String(effectiveVal)}) · Global is ${String(globalVal)}`
                                  : `Inherited from global (${String(globalVal)})`}
                              </div>
                            </div>
                            <div className="settings-row-control">
                              {def.type === 'select' && def.options && (
                                <select
                                  aria-label={`Override ${def.label}`}
                                  value={hasOverride ? String(overrideTrip.settingsOverride?.[key]) : '__inherit__'}
                                  onChange={e => {
                                    if (e.target.value === '__inherit__') {
                                      updateTripOverrideField(key, '__inherit__');
                                    } else {
                                      const sample = def.options?.[0]?.value;
                                      const parsed = typeof sample === 'number' ? Number(e.target.value) : e.target.value;
                                      updateTripOverrideField(key, parsed);
                                    }
                                  }}
                                  style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid var(--paper-edge)' }}
                                >
                                  <option value="__inherit__">Inherit Global ({String(globalVal)})</option>
                                  {def.options.map(opt => (
                                    <option key={String(opt.value)} value={String(opt.value)}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              )}
                              {def.type === 'boolean' && (
                                <select
                                  aria-label={`Override ${def.label}`}
                                  value={hasOverride ? String(Boolean(overrideTrip.settingsOverride?.[key])) : '__inherit__'}
                                  onChange={e => {
                                    if (e.target.value === '__inherit__') updateTripOverrideField(key, '__inherit__');
                                    else updateTripOverrideField(key, e.target.value === 'true');
                                  }}
                                  style={{ width: '100%', padding: '7px 10px', borderRadius: '7px', border: '1px solid var(--paper-edge)' }}
                                >
                                  <option value="__inherit__">Inherit Global ({globalVal ? 'Enabled' : 'Disabled'})</option>
                                  <option value="true">Enabled</option>
                                  <option value="false">Disabled</option>
                                </select>
                              )}
                              {def.type === 'number' && (
                                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                  <input
                                    aria-label={`Override ${def.label}`}
                                    type="number"
                                    className="settings-tabular"
                                    min={def.min}
                                    max={def.max}
                                    step={def.step || 1}
                                    value={Number(effectiveVal)}
                                    onChange={e => {
                                      const num = Number(e.target.value);
                                      if (Number.isFinite(num)) updateTripOverrideField(key, num);
                                    }}
                                    style={{ width: '100px', padding: '7px 9px', borderRadius: '7px', border: '1px solid var(--paper-edge)' }}
                                  />
                                  {hasOverride && (
                                    <button
                                      type="button"
                                      className="btn-outline"
                                      onClick={() => updateTripOverrideField(key, '__inherit__')}
                                      title="Revert to global inheritance"
                                    >
                                      Inherit
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ================= STANDARD CATEGORIES (A–K) ================= */}
          {activeView !== 'profiles' && activeView !== 'trip_overrides' && activeCategoryMeta && (
            <>
              <div className="settings-card">
                <div className="settings-card-head">
                  <div>
                    <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '19px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {CATEGORY_ICONS[activeCategoryMeta.iconKey]}
                      <span>{activeCategoryMeta.title}</span>
                    </h3>
                    <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--ink-soft)' }}>
                      {activeCategoryMeta.description}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => setShowAdvanced(v => !v)}
                    >
                      {showAdvanced ? 'Hide Advanced' : `Show Advanced (${advancedDefs.length})`}
                    </button>
                    {confirmResetCategory === activeCategoryMeta.code ? (
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ background: 'var(--red)', borderColor: 'var(--red)' }}
                        onClick={() => handleResetCategory(activeCategoryMeta.code)}
                      >
                        Confirm Reset Section
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => setConfirmResetCategory(activeCategoryMeta.code)}
                      >
                        Reset Section
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Previews per Area */}
                {activeView === 'appearance' && (
                  <div className="settings-notice" style={{ display: 'grid', gap: '8px' }}>
                    <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      Live Visual Preview ({draft.themeMode} · {draft.accentPalette} · {draft.uiDensity})
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', padding: '12px', borderRadius: '9px', border: '1px solid var(--paper-edge)', background: 'var(--paper-raised)' }}>
                      <div>
                        <strong style={{ fontFamily: 'var(--font-display)', fontSize: '16px', color: 'var(--ink)' }}>
                          Kyoto &amp; Naoshima Autumn Ledger
                        </strong>
                        <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                          Passport Ref: {draft.maskSensitiveWalletInUI !== false ? '•••• 4829 (Masked)' : 'UK-548294829'}
                        </div>
                      </div>
                      <button type="button" className="btn-primary" style={{ pointerEvents: 'none' }}>
                        Accent Primary Action
                      </button>
                    </div>
                  </div>
                )}

                {activeView === 'trips' && (
                  <div className="settings-notice" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '10px' }}>
                    <span>
                      <strong>Live Format Preview:</strong>{' '}
                      <span className="settings-tabular">
                        {formatUserDate('2026-09-18', draft)} · {formatUserTime('14:45', draft)} ({draft.preferredTimezone || 'Europe/London'})
                      </span>
                    </span>
                    <span className="settings-tabular">
                      Connection Buffer Warning: &lt; {draft.connectionBufferWarningMins ?? 90}m
                    </span>
                  </div>
                )}

                {activeView === 'finance' && (
                  <div className="settings-notice" style={{ display: 'grid', gap: '6px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '10px' }}>
                      <span>
                        <strong>Live Money Format:</strong>{' '}
                        <span className="settings-tabular">
                          {formatCurrencyAmount(1245.678, draft.homeCurrency || 'GBP', draft)}
                        </span>
                      </span>
                      <span className="settings-tabular">
                        Budget Warning Alert: {draft.financeWarningThresholdPct ?? 85}%
                      </span>
                    </div>
                    {draft.financeShowExchangeRateSource !== false && (
                      <div style={{ fontSize: '11.5px', color: 'var(--ink-soft)' }}>
                        Exchange Rate Attribution: {EXCHANGE_RATE_SOURCE_DISCLOSURE}
                      </div>
                    )}
                  </div>
                )}

                {activeView === 'inbox' && (
                  <div className="settings-notice">
                    <strong>Manual Approval Guarantee:</strong> Parsed emails and files with confidence below{' '}
                    <span className="settings-tabular">{Math.round((draft.inboxExtractionConfidenceThreshold ?? 0.75) * 100)}%</span>{' '}
                    are always held for manual review. Uncertain imports never auto-approve into Reservation Centre.
                  </div>
                )}

                {activeView === 'notifications' && (
                  <div className="settings-notice">
                    <strong>Local-First Notification Scope:</strong> {NOTIFICATION_CAPABILITIES.summary}
                  </div>
                )}

                {/* Basic Settings */}
                <div style={{ display: 'grid', gap: '10px' }}>
                  <div className="settings-row-meta" style={{ fontWeight: 700, textTransform: 'uppercase' }}>
                    Standard Controls
                  </div>
                  {basicDefs.map(def => renderSettingRow(def))}
                </div>

                {/* Advanced Settings */}
                {showAdvanced && advancedDefs.length > 0 && (
                  <div style={{ display: 'grid', gap: '10px', marginTop: '6px' }}>
                    <div className="settings-row-meta" style={{ fontWeight: 700, textTransform: 'uppercase' }}>
                      Advanced Configuration
                    </div>
                    {advancedDefs.map(def => renderSettingRow(def))}
                  </div>
                )}
              </div>

              {/* Area B Dedicated Dashboard Layout & Section Ordering Panel */}
              {activeView === 'dashboard' && (
                <div className="settings-card">
                  <div className="settings-card-head">
                    <div>
                      <h4 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '17px' }}>
                        Command Centre Sections &amp; Live Trip Card Preview
                      </h4>
                      <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                        Reorder sections cleanly or toggle optional widgets without losing saved travel data.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => {
                        updateDraftField('dashboardSectionOrder', [...DEFAULT_DASHBOARD_SECTION_ORDER]);
                        updateDraftField('dashboardHiddenSections', []);
                        onShowToast('Restored default dashboard layout');
                      }}
                    >
                      Restore Default Layout
                    </button>
                  </div>

                  <div style={{ display: 'grid', gap: '8px' }}>
                    {sectionOrder.map((secId, idx) => {
                      const isHidden = hiddenSections.has(secId);
                      const isProtected = secId === 'trips_grid';
                      return (
                        <div key={secId} className="settings-row">
                          <div>
                            <strong style={{ fontSize: '13px' }}>{DASHBOARD_SECTION_LABELS[secId] || secId}</strong>
                            <div className="settings-row-meta">
                              {isProtected ? 'Protected primary portfolio section' : isHidden ? 'Hidden on Dashboard' : 'Visible on Dashboard'}
                            </div>
                          </div>
                          <div className="settings-row-control">
                            <button
                              type="button"
                              className="btn-outline"
                              disabled={idx === 0}
                              onClick={() => moveDashboardSection(idx, -1)}
                              aria-label={`Move ${secId} up`}
                              style={{ padding: '5px 8px' }}
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn-outline"
                              disabled={idx === sectionOrder.length - 1}
                              onClick={() => moveDashboardSection(idx, 1)}
                              aria-label={`Move ${secId} down`}
                              style={{ padding: '5px 8px' }}
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn-outline"
                              disabled={isProtected}
                              onClick={() => toggleDashboardSectionVisibility(secId)}
                              style={{ padding: '5px 9px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                            >
                              {isHidden ? <EyeOff size={13} /> : <Eye size={13} />}
                              <span>{isProtected ? 'Always Visible' : isHidden ? 'Hidden' : 'Visible'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="settings-notice" style={{ display: 'grid', gap: '8px' }}>
                    <div className="settings-row-meta" style={{ marginTop: 0 }}>LIVE TRIP CARD PREVIEW</div>
                    <div style={{ padding: '12px', border: '1px solid var(--paper-edge)', borderRadius: '9px', background: 'var(--paper-raised)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <strong>Lisbon Coastal Sprint</strong>
                        {draft.tripCardShowStatusChip !== false && (
                          <span className="settings-row-meta" style={{ marginTop: 0 }}>UPCOMING {draft.showCountdownBadge !== false ? '· In 18 days' : ''}</span>
                        )}
                      </div>
                      {(draft.tripCardShowCountry !== false || draft.tripCardShowDates !== false) && (
                        <div style={{ fontSize: '12px', color: 'var(--ink-soft)', marginTop: '4px' }}>
                          {draft.tripCardShowCountry !== false ? 'Portugal' : ''}
                          {draft.tripCardShowCountry !== false && draft.tripCardShowDates !== false ? ' · ' : ''}
                          {draft.tripCardShowDates !== false ? formatUserDate('2026-07-12', draft) : ''}
                        </div>
                      )}
                      {draft.tripCardShowBudgetBar !== false && (
                        <div className="settings-tabular" style={{ marginTop: '8px', fontSize: '12.5px' }}>
                          Spent {formatCurrencyAmount(980, draft.homeCurrency, draft)} of {formatCurrencyAmount(1500, draft.homeCurrency, draft)}
                          {draft.tripCardShowPerPerson !== false && ` (${formatCurrencyAmount(490, draft.homeCurrency, draft)} pp)`}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Area C Dedicated Navigation Manager + Shortcuts Reference */}
              {activeView === 'navigation' && (
                <div className="settings-card">
                  <div className="settings-card-head">
                    <div>
                      <h4 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '17px' }}>
                        Workspace Destinations, Pinned Shortcuts &amp; Trip Tabs
                      </h4>
                      <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                        Pin top workspaces or hide unused menu items safely — hiding a menu link never removes your underlying data.
                      </p>
                    </div>
                    {onOpenReorderTabs && (
                      <button type="button" className="btn-outline" onClick={onOpenReorderTabs}>
                        Configure Inside-Trip Tabs
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'grid', gap: '6px' }}>
                    {navOrder.map((navId, idx) => {
                      const meta = ELIGIBLE_NAV_LABELS.find(e => e.id === navId);
                      if (!meta) return null;
                      const isHidden = hiddenNavSet.has(navId);
                      const isPinned = pinnedNavSet.has(navId);
                      return (
                        <div key={navId} className="settings-row">
                          <div>
                            <strong style={{ fontSize: '13px' }}>{meta.label}</strong>
                            <div className="settings-row-meta">
                              {meta.protected ? 'Protected core workspace (always accessible)' : isHidden ? 'Hidden from sidebar menu' : 'Shown in sidebar menu'}
                            </div>
                          </div>
                          <div className="settings-row-control">
                            <button
                              type="button"
                              className="btn-outline"
                              disabled={idx === 0}
                              onClick={() => moveNavItem(idx, -1)}
                              aria-label={`Move ${meta.label} up`}
                              style={{ padding: '5px 8px' }}
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              className="btn-outline"
                              disabled={idx === navOrder.length - 1}
                              onClick={() => moveNavItem(idx, 1)}
                              aria-label={`Move ${meta.label} down`}
                              style={{ padding: '5px 8px' }}
                            >
                              <ArrowDown size={13} />
                            </button>
                            <button
                              type="button"
                              className={isPinned ? 'btn-primary' : 'btn-outline'}
                              onClick={() => togglePinnedNav(navId)}
                              title={isPinned ? 'Unpin from top rail' : 'Pin to top rail'}
                              style={{ padding: '5px 8px' }}
                            >
                              {isPinned ? <Pin size={13} /> : <PinOff size={13} />}
                            </button>
                            <button
                              type="button"
                              className="btn-outline"
                              disabled={Boolean(meta.protected)}
                              onClick={() => toggleHiddenNav(navId)}
                              style={{ padding: '5px 9px', fontSize: '12px' }}
                            >
                              {meta.protected ? 'Protected' : isHidden ? 'Hidden' : 'Visible'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="settings-notice" style={{ display: 'grid', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                      <Keyboard size={14} /> Keyboard Shortcuts Reference ({draft.enableKeyboardShortcuts !== false ? 'Active' : 'Disabled'})
                    </div>
                    <div className="settings-tabular" style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                      Cmd/Ctrl + K: Global Quick Search · Ctrl/Cmd + Z: Undo · Ctrl/Cmd + Shift + Z: Redo · Esc: Close Active Dialog
                    </div>
                  </div>
                </div>
              )}

              {/* Area K Dedicated Data, Privacy, Backups & Integrations Control Panel */}
              {activeView === 'data' && (
                <div className="settings-card">
                  <div className="settings-card-head">
                    <div>
                      <h4 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '17px' }}>
                        Local Storage, Backups, Recovery &amp; Connected Integrations
                      </h4>
                      <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                        All personal records remain local-first in your browser with optional encrypted cloud or private GitHub sync.
                      </p>
                    </div>
                  </div>

                  {/* Storage Footprint */}
                  <div className="settings-notice" style={{ display: 'grid', gap: '6px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                        <Database size={14} /> Browser LocalStorage Usage
                      </span>
                      <span className="settings-tabular" style={{ fontWeight: 700 }}>
                        {(storageStats.totalBytes / 1024).toFixed(1)} KB used
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--ink-soft)' }}>
                      Uploaded PDFs and ticket attachments are stored separately in IndexedDB to keep state saves fast and reliable.
                    </div>
                  </div>

                  {/* Backup & Ledger Tools */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {onExportBackup && (
                      <button type="button" className="btn-primary" onClick={onExportBackup} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Download size={14} /> Export JSON Backup
                      </button>
                    )}
                    {onImportBackup && (
                      <>
                        <input
                          ref={jsonFileInputRef}
                          type="file"
                          accept=".json,application/json"
                          style={{ display: 'none' }}
                          onChange={e => {
                            const f = e.target.files?.[0];
                            if (f) onImportBackup(f);
                            e.target.value = '';
                          }}
                        />
                        <button type="button" className="btn-outline" onClick={() => jsonFileInputRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <Upload size={14} /> Import JSON Backup
                        </button>
                      </>
                    )}
                    {onExportZipArchive && (
                      <button type="button" className="btn-outline" onClick={onExportZipArchive} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Download size={14} /> Export ZIP + Attachments
                      </button>
                    )}
                    {onRestoreZipArchive && (
                      <>
                        <input
                          ref={zipFileInputRef}
                          type="file"
                          accept=".zip,application/zip"
                          style={{ display: 'none' }}
                          onChange={e => {
                            const f = e.target.files?.[0];
                            if (f) onRestoreZipArchive(f);
                            e.target.value = '';
                          }}
                        />
                        <button type="button" className="btn-outline" onClick={() => zipFileInputRef.current?.click()} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <Upload size={14} /> Restore ZIP Archive
                        </button>
                      </>
                    )}
                    {onOpenBackupManager && (
                      <button type="button" className="btn-outline" onClick={onOpenBackupManager}>
                        Backup Snapshots Vault
                      </button>
                    )}
                    {onOpenTrash && (
                      <button type="button" className="btn-outline" onClick={onOpenTrash}>
                        Open Trash Recovery
                      </button>
                    )}
                    {onOpenActivityLog && (
                      <button type="button" className="btn-outline" onClick={onOpenActivityLog}>
                        Activity Audit Log
                      </button>
                    )}
                    {onManageCategories && (
                      <button type="button" className="btn-outline" onClick={onManageCategories} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Tag size={14} /> Expense Categories
                      </button>
                    )}
                  </div>

                  {/* Cloud, GitHub & Maps Status (Credentials strictly masked / withheld) */}
                  <div className="settings-preview-grid">
                    <div className="settings-profile-card">
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px' }}>
                        <Cloud size={14} /> Firebase Cloud Synchronisation
                      </strong>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                        Account: {user?.email || 'Not signed in (Local-first storage)'}
                      </div>
                      <div className="settings-row-meta">Status: {cloudSyncStatus}</div>
                    </div>

                    <div className="settings-profile-card">
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px' }}>
                        <FolderGit2 size={14} /> GitHub Ledger Sync
                      </strong>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                        {githubConfigured
                          ? `${draft.githubOwner}/${draft.githubRepo} (${draft.githubBranch})`
                          : 'Not configured'}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                        {onOpenGithubSync && (
                          <button type="button" className="btn-outline" style={{ fontSize: '12px', padding: '4px 10px' }} onClick={onOpenGithubSync}>
                            Configure Sync
                          </button>
                        )}
                        {githubConfigured && onGithubPush && (
                          <button type="button" className="btn-outline" style={{ fontSize: '12px', padding: '4px 10px' }} onClick={onGithubPush}>
                            Push Now
                          </button>
                        )}
                        {githubConfigured && onGithubPull && (
                          <button type="button" className="btn-outline" style={{ fontSize: '12px', padding: '4px 10px' }} onClick={onGithubPull}>
                            Pull Now
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="settings-profile-card">
                      <strong style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13.5px' }}>
                        <MapPin size={14} /> Interactive Maps Provider
                      </strong>
                      <div style={{ fontSize: '12.5px', color: 'var(--ink-soft)' }}>
                        Key: {draft.mapsApiKey ? `Configured (••••${draft.mapsApiKey.slice(-4)})` : 'Free Leaflet fallback active'}
                      </div>
                      {onOpenMapSettings && (
                        <div>
                          <button type="button" className="btn-outline" style={{ fontSize: '12px', padding: '4px 10px' }} onClick={onOpenMapSettings}>
                            Manage Maps Key
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
};
