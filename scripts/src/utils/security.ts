import type { Settings } from '../types.ts';

/**
 * Validates and normalizes user-supplied external URLs before rendering in <a href>.
 * Strictly permits only http: and https: protocols, blocking javascript:, data:, vbscript:,
 * and malformed URLs to prevent XSS via imported backups or untrusted links.
 */
export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  // Strip ASCII control characters and surrounding whitespace
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return null;

  // Reject any explicit scheme other than http/https before attempting parse
  const schemeMatch = cleaned.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  let candidate = cleaned;
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return null;
    }
  } else if (cleaned.startsWith('//')) {
    candidate = `https:${cleaned}`;
  } else if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?|#)/.test(cleaned)) {
    candidate = `https://${cleaned}`;
  } else {
    return null;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Strips private credentials (GitHub PAT, personal Google Maps API key) from Settings
 * before writing to JSON exports, ZIP archives, Firestore cloud backups, or Firestore meta sync.
 * Local credentials remain untouched in browser storage.
 */
export function sanitizeSettingsForExport(settings: Settings): Settings {
  return {
    ...settings,
    githubToken: '',
    mapsApiKey: ''
  };
}

/**
 * Checks whether a serialized export or diagnostic payload accidentally contains
 * non-empty sensitive credentials from Settings.
 */
export function containsCredentialLeak(serialized: string, settings?: Partial<Settings> | null): boolean {
  if (!serialized || !settings) return false;
  const secrets = [settings.githubToken, settings.mapsApiKey]
    .map(v => (typeof v === 'string' ? v.trim() : ''))
    .filter(v => v.length >= 8);
  return secrets.some(secret => serialized.includes(secret));
}
