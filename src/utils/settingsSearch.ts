import { SETTINGS_CATEGORIES, SETTINGS_REGISTRY } from './settingsRegistry.ts';
import type { SettingDefinition, SettingsCategoryCode } from './settingsRegistry.ts';

export interface SettingSearchResult {
  setting: SettingDefinition;
  categoryTitle: string;
  categoryCode: SettingsCategoryCode;
  relevanceScore: number;
  matchedField: 'label' | 'description' | 'keywords' | 'category';
}

export interface SearchInterpretationOption {
  label: string;
  categoryCode: SettingsCategoryCode;
  filterQuery: string;
}

export interface InterpretedSettingsSearch {
  query: string;
  results: SettingSearchResult[];
  isAmbiguous: boolean;
  ambiguousPrompt?: string;
  ambiguousOptions: SearchInterpretationOption[];
}

const NL_SYNONYMS: { trigger: RegExp; expansion: string }[] = [
  { trigger: /\b(dark|night|evening|light|theme|colours|colors|contrast)\b/i, expansion: 'themeMode highContrastMode accentPalette editorial_dark' },
  { trigger: /\b(smaller|tiny|compact|density|tighter|bigger|larger|font|text|zoom)\b/i, expansion: 'typographyScale uiDensity compact cardStyle' },
  { trigger: /\b(currency|money|gbp|usd|eur|pound|dollar|rounding|decimals|fx)\b/i, expansion: 'homeCurrency currencySymbolPosition financeDecimals financeRoundingMode enableCurrencyConverter' },
  { trigger: /\b(hide finances|hide budget|private budget|budget bar)\b/i, expansion: 'tripCardShowBudgetBar tripCardShowPerPerson financeShowEstimatesInSummary' },
  { trigger: /\b(passport|visa|expiry|insurance|days|lead)\b/i, expansion: 'documentExpiryReminderDays secondaryReminderDays reminderCategoriesEnabled' },
  { trigger: /\b(hide|pin|sidebar|menu|navigation|landing|shortcut)\b/i, expansion: 'hiddenDashTabs pinnedDashTabs dashNavOrder sidebarBehavior defaultLandingTab enableKeyboardShortcuts' },
  { trigger: /\b(assistant|ai|evidence|warning|warnings|proactive)\b/i, expansion: 'assistantSuggestionMode assistantWarningSensitivity assistantConfirmActions assistantShowEvidenceDetails' },
  { trigger: /\b(passport mask|privacy|redact|hide numbers|wallet)\b/i, expansion: 'maskSensitiveWalletInUI excludePrivateDataFromSearchAndAI journalPrivacyDefault' },
  { trigger: /\b(packing|kg|lb|pounds|celsius|fahrenheit|weather|luggage)\b/i, expansion: 'packingWeightUnit packingTempUnit packingDefaultView packingDefaultQuantity packingIncludeWeatherGuidance' },
  { trigger: /\b(inbox|duplicate|confidence|naming|reservation|sort)\b/i, expansion: 'inboxExtractionConfidenceThreshold inboxDuplicateSensitivity inboxAutoNamingFormat reservationsDefaultSort' },
  { trigger: /\b(map|satellite|km|miles|cluster|atlas)\b/i, expansion: 'mapDistanceUnit mapDefaultLayer mapMarkerClustering showItineraryMap showResearchMap atlasShowResearchedDestinations' },
  { trigger: /\b(connection|layover|buffer|transfer|timezone|date format|12h|24h)\b/i, expansion: 'connectionBufferWarningMins dateFormat timeFormat preferredTimezone' },
  { trigger: /\b(backup|export|zip|json|storage|github|firebase)\b/i, expansion: 'autoBackupReminderDays githubEnabled' },
  { trigger: /\b(travel day|quick mode|minimal)\b/i, expansion: 'uiDensity typographyScale showCountdownBadge assistantWarningSensitivity maskSensitiveWalletInUI' }
];

const AMBIGUOUS_PATTERNS: {
  pattern: RegExp;
  prompt: string;
  options: SearchInterpretationOption[];
}[] = [
  {
    pattern: /^\s*(units?|format)\s*$/i,
    prompt: 'Your query matches formatting preferences across multiple workspaces. Which area did you mean?',
    options: [
      { label: 'Date & Time Formats (Trips & Planning)', categoryCode: 'trips', filterQuery: 'date time format' },
      { label: 'Currency Format & Decimals (Travel Finance)', categoryCode: 'finance', filterQuery: 'currency decimals symbol' },
      { label: 'Weight & Climate Units (Packing)', categoryCode: 'packing', filterQuery: 'weight temperature kg lb' },
      { label: 'Map Distance Units (Intelligence & Maps)', categoryCode: 'intelligence', filterQuery: 'map distance km miles' }
    ]
  },
  {
    pattern: /^\s*(warnings?|alerts?|reminders?)\s*$/i,
    prompt: 'Warnings and reminders appear in Finances, Flight Connections, Assistant, and Document Expiry. Focus on:',
    options: [
      { label: 'Document Expiry & In-App Reminders', categoryCode: 'notifications', filterQuery: 'expiry reminder days' },
      { label: 'Assistant Warning Sensitivity', categoryCode: 'intelligence', filterQuery: 'warning sensitivity' },
      { label: 'Budget Threshold Alerts', categoryCode: 'finance', filterQuery: 'budget warning threshold' },
      { label: 'Flight Connection Buffer Warnings', categoryCode: 'trips', filterQuery: 'connection buffer' }
    ]
  },
  {
    pattern: /^\s*(categories|hide|defaults?)\s*$/i,
    prompt: 'Multiple workspaces support custom categories or visibility controls:',
    options: [
      { label: 'Hide Sidebar Workspaces (Navigation)', categoryCode: 'navigation', filterQuery: 'hidden pinned sidebar' },
      { label: 'Hide Dashboard Cards or Fields', categoryCode: 'dashboard', filterQuery: 'trip cards hidden sections' },
      { label: 'Privacy Masking & Exclusions', categoryCode: 'appearance', filterQuery: 'mask privacy' }
    ]
  }
];

export function searchSettings(query: string): SettingSearchResult[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];

  let expanded = q;
  NL_SYNONYMS.forEach(rule => {
    if (rule.trigger.test(q)) {
      expanded += ' ' + rule.expansion.toLowerCase();
    }
  });

  const terms = Array.from(new Set(expanded.split(/\s+/).filter(Boolean)));
  const results: SettingSearchResult[] = [];

  SETTINGS_REGISTRY.forEach(setting => {
    const cat = SETTINGS_CATEGORIES.find(c => c.code === setting.category);
    const catTitle = cat ? cat.title.toLowerCase() : '';
    const label = setting.label.toLowerCase();
    const desc = setting.description.toLowerCase();
    const idLower = String(setting.id).toLowerCase();
    const kwText = (setting.keywords || []).join(' ').toLowerCase();

    let score = 0;
    let matchedField: SettingSearchResult['matchedField'] = 'label';

    // Exact phrase boost
    if (label.includes(q)) score += 25;
    if (kwText.includes(q)) score += 18;
    if (idLower === q) score += 30;

    terms.forEach(term => {
      if (idLower.includes(term)) {
        score += 14;
        matchedField = 'label';
      }
      if (label.includes(term)) {
        score += 10;
        matchedField = 'label';
      }
      if (kwText.includes(term)) {
        score += 8;
        if (score <= 8) matchedField = 'keywords';
      }
      if (desc.includes(term)) {
        score += 4;
        if (score <= 4) matchedField = 'description';
      }
      if (catTitle.includes(term)) {
        score += 3;
      }
    });

    if (score > 0) {
      results.push({
        setting,
        categoryTitle: cat ? cat.title : setting.category,
        categoryCode: setting.category,
        relevanceScore: score,
        matchedField
      });
    }
  });

  results.sort((a, b) => b.relevanceScore - a.relevanceScore);
  return results;
}

export function interpretSettingsQuery(query: string): InterpretedSettingsSearch {
  const results = searchSettings(query);
  const trimmed = (query || '').trim();
  const explicitMatch = AMBIGUOUS_PATTERNS.find(p => p.pattern.test(trimmed));

  if (explicitMatch) {
    return {
      query: trimmed,
      results,
      isAmbiguous: true,
      ambiguousPrompt: explicitMatch.prompt,
      ambiguousOptions: explicitMatch.options
    };
  }

  // Also detect structural ambiguity when top 6 hits span 3+ unrelated categories with close scores
  if (trimmed.length >= 3 && results.length >= 4) {
    const topCats = Array.from(new Set(results.slice(0, 6).map(r => r.categoryCode)));
    if (topCats.length >= 3 && results[0].relevanceScore < 28) {
      const options: SearchInterpretationOption[] = topCats.slice(0, 4).map(code => {
        const cat = SETTINGS_CATEGORIES.find(c => c.code === code);
        return {
          label: cat ? cat.title : code,
          categoryCode: code,
          filterQuery: trimmed
        };
      });
      return {
        query: trimmed,
        results,
        isAmbiguous: true,
        ambiguousPrompt: `"${trimmed}" applies across ${topCats.length} settings categories. Jump directly to one or choose below:`,
        ambiguousOptions: options
      };
    }
  }

  return {
    query: trimmed,
    results,
    isAmbiguous: false,
    ambiguousOptions: []
  };
}
