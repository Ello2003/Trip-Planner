import type { Settings } from '../types.ts';
import type { SettingDiffEntry } from './settingsRegistry.ts';
import { diffSettings, restoreDefaultConfiguration } from './settingsRegistry.ts';

export interface CustomisationProfile {
  id: string;
  name: string;
  description: string;
  settings: Partial<Settings>;
  isDefault?: boolean;
  isBuiltin?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export const BUILTIN_PROFILES: CustomisationProfile[] = [
  {
    id: 'balanced',
    name: 'Balanced Editorial',
    description: 'Curated ivory editorial workspace with balanced indicators, 2-decimal currency and standard expiry buffers.',
    isDefault: true,
    isBuiltin: true,
    settings: {
      themeMode: 'editorial_light',
      accentPalette: 'brass',
      typographyScale: 'standard',
      uiDensity: 'comfortable',
      cardStyle: 'elevated',
      dashboardLayoutPreset: 'standard',
      showLuggageBadges: false,
      showAttireBadges: false,
      showHaulBadges: false,
      showCountdownBadge: true,
      showUpNextStrip: true,
      showCommandCentreRecommendations: true,
      tripCardShowBudgetBar: true,
      financeWarningThresholdPct: 85,
      documentExpiryReminderDays: 180,
      secondaryReminderDays: 30,
      assistantSuggestionMode: 'proactive',
      assistantWarningSensitivity: 'all',
      assistantConfirmActions: true,
      maskSensitiveWalletInUI: true
    }
  },
  {
    id: 'compact',
    name: 'Compact Streamlined',
    description: 'Higher information density, clean slate-blue accents, compact type scale and hidden clutter badges.',
    isBuiltin: true,
    settings: {
      themeMode: 'editorial_light',
      accentPalette: 'slate_blue',
      typographyScale: 'compact',
      uiDensity: 'compact',
      cardStyle: 'bordered',
      dashboardLayoutPreset: 'compact',
      showLuggageBadges: false,
      showHaulBadges: false,
      showAttireBadges: false,
      showCountdownBadge: false,
      showUpNextStrip: false,
      tripCardShowPerPerson: false,
      financeWarningThresholdPct: 90,
      journalDefaultLayout: 'compact_list',
      maskSensitiveWalletInUI: true
    }
  },
  {
    id: 'detailed_planning',
    name: 'Detailed Planning',
    description: 'Maximum readiness coverage, early document alerts (240 days), spacious readability and full assistant evidence.',
    isBuiltin: true,
    settings: {
      themeMode: 'editorial_light',
      accentPalette: 'forest',
      typographyScale: 'standard',
      uiDensity: 'spacious',
      cardStyle: 'elevated',
      dashboardLayoutPreset: 'planner',
      showLuggageBadges: true,
      showHaulBadges: true,
      showAttireBadges: true,
      showCountdownBadge: true,
      showUpNextStrip: true,
      showCommandCentreRecommendations: true,
      tripCardShowBudgetBar: true,
      tripCardShowPerPerson: true,
      financeWarningThresholdPct: 75,
      documentExpiryReminderDays: 240,
      secondaryReminderDays: 45,
      readinessShowOptionalDimensions: true,
      assistantSuggestionMode: 'proactive',
      assistantWarningSensitivity: 'all',
      assistantShowEvidenceDetails: true,
      maskSensitiveWalletInUI: true
    }
  },
  {
    id: 'travel_mode',
    name: 'Travel Mode',
    description: 'Evening-friendly dark ink or high-visibility field focus, unmasked quick reference, and critical alerts only.',
    isBuiltin: true,
    settings: {
      themeMode: 'editorial_dark',
      accentPalette: 'brass',
      typographyScale: 'comfortable',
      uiDensity: 'comfortable',
      dashboardLayoutPreset: 'compact',
      showLuggageBadges: true,
      showCountdownBadge: true,
      showUpNextStrip: true,
      financeWarningThresholdPct: 95,
      documentExpiryReminderDays: 90,
      secondaryReminderDays: 14,
      assistantWarningSensitivity: 'important_only',
      assistantConfirmActions: true,
      maskSensitiveWalletInUI: false
    }
  }
];

export const PROFILES_STORAGE_KEY = 'trip-planner-custom-profiles-v1';
export const ACTIVE_PROFILE_STORAGE_KEY = 'trip-planner-active-profile-v1';

function hasStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

export function loadSavedProfiles(): CustomisationProfile[] {
  if (!hasStorage()) return BUILTIN_PROFILES.map(p => ({ ...p, settings: { ...p.settings } }));
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const byId = new Map<string, CustomisationProfile>();
        BUILTIN_PROFILES.forEach(p => byId.set(p.id, { ...p, settings: { ...p.settings } }));
        parsed.forEach((item: CustomisationProfile) => {
          if (item && item.id && item.name) {
            const builtinMatch = BUILTIN_PROFILES.find(b => b.id === item.id);
            byId.set(item.id, {
              ...item,
              isBuiltin: item.isBuiltin ?? Boolean(builtinMatch)
            });
          }
        });
        return Array.from(byId.values());
      }
    }
  } catch (e) {
    console.warn('Could not load custom profiles', e);
  }
  return BUILTIN_PROFILES.map(p => ({ ...p, settings: { ...p.settings } }));
}

export function saveProfiles(profiles: CustomisationProfile[]): void {
  if (!hasStorage()) return;
  try {
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
  } catch (e) {
    console.error('Could not save custom profiles', e);
  }
}

export function getActiveProfileId(): string {
  if (!hasStorage()) return 'balanced';
  try {
    return localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY) || 'balanced';
  } catch {
    return 'balanced';
  }
}

export function setActiveProfileId(profileId: string): void {
  if (!hasStorage()) return;
  try {
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, profileId);
  } catch {
    // ignore storage errors
  }
}

export function createProfile(
  profiles: CustomisationProfile[],
  name: string,
  description: string,
  settingsSnapshot: Partial<Settings>
): { profiles: CustomisationProfile[]; created: CustomisationProfile } {
  const cleanName = name.trim() || 'Custom Profile';
  const id = `profile_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const created: CustomisationProfile = {
    id,
    name: cleanName,
    description: description.trim() || 'Custom personalisation snapshot',
    settings: { ...settingsSnapshot },
    isBuiltin: false,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
  const next = [...profiles, created];
  saveProfiles(next);
  return { profiles: next, created };
}

export function updateProfile(
  profiles: CustomisationProfile[],
  profileId: string,
  patch: Partial<Pick<CustomisationProfile, 'name' | 'description' | 'settings'>>
): CustomisationProfile[] {
  const next = profiles.map(p => {
    if (p.id !== profileId) return p;
    return {
      ...p,
      ...(patch.name !== undefined ? { name: patch.name.trim() || p.name } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(patch.settings !== undefined ? { settings: { ...patch.settings } } : {}),
      updatedAt: Date.now()
    };
  });
  saveProfiles(next);
  return next;
}

export function duplicateProfile(
  profiles: CustomisationProfile[],
  sourceId: string,
  customName?: string
): { profiles: CustomisationProfile[]; duplicated: CustomisationProfile | null } {
  const source = profiles.find(p => p.id === sourceId);
  if (!source) return { profiles, duplicated: null };
  const name = customName?.trim() || `${source.name} Copy`;
  const result = createProfile(profiles, name, source.description, source.settings);
  return { profiles: result.profiles, duplicated: result.created };
}

export function deleteProfile(
  profiles: CustomisationProfile[],
  profileId: string
): CustomisationProfile[] {
  const target = profiles.find(p => p.id === profileId);
  if (target?.isBuiltin) return profiles;
  const next = profiles.filter(p => p.id !== profileId);
  saveProfiles(next);
  if (getActiveProfileId() === profileId) {
    setActiveProfileId('balanced');
  }
  return next;
}

export function computeProfileDiff(
  currentSettings: Settings,
  targetProfile: CustomisationProfile
): SettingDiffEntry[] {
  const baseDefaults = restoreDefaultConfiguration(currentSettings);
  const proposed: Settings = {
    ...baseDefaults,
    ...currentSettings,
    ...targetProfile.settings
  };
  return diffSettings(currentSettings, proposed);
}

export function applyProfile(
  currentSettings: Settings,
  profile: CustomisationProfile
): Settings {
  setActiveProfileId(profile.id);
  return {
    ...currentSettings,
    ...profile.settings,
    activeProfileId: profile.id
  };
}
