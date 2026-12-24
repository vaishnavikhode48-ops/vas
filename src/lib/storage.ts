import type { Notice, OfflineCachePayload, SheetConfig } from '../types/notice';

const CACHE_KEY = 'dnb_offline_notices_v1';
const THEME_KEY = 'dnb_theme';
const TEXT_SIZE_KEY = 'dnb_text_size';
const SHEET_CONFIG_KEY = 'dnb_sheet_config_v1';
const CUSTOM_API_URL_KEY = 'dnb_apps_script_url_v1';

export type ThemeMode = 'light' | 'dark';
export type TextSizeMode = 'normal' | 'large';

export function readTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore storage access errors.
  }
  return 'light';
}

export function writeTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage access errors.
  }
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function readTextSize(): TextSizeMode {
  try {
    const saved = localStorage.getItem(TEXT_SIZE_KEY);
    if (saved === 'large' || saved === 'normal') return saved;
  } catch {
    // Ignore storage access errors.
  }
  return 'normal';
}

export function writeTextSize(size: TextSizeMode): void {
  try {
    localStorage.setItem(TEXT_SIZE_KEY, size);
  } catch {
    // Ignore storage access errors.
  }
  document.documentElement.classList.toggle('text-large', size === 'large');
}

export function saveOfflineNotices(notices: Notice[], sourceKey: string): string {
  const syncedAt = new Date().toISOString();
  const payload: OfflineCachePayload = { notices, syncedAt, sourceKey };
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors.
  }
  return syncedAt;
}

export function readOfflineNotices(expectedSourceKey?: string): OfflineCachePayload | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineCachePayload;
    if (!Array.isArray(parsed.notices) || typeof parsed.syncedAt !== 'string') {
      return null;
    }
    if (expectedSourceKey && parsed.sourceKey && parsed.sourceKey !== expectedSourceKey) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function readSheetConfig(): SheetConfig | null {
  try {
    const raw = localStorage.getItem(SHEET_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SheetConfig>;
    if (
      typeof parsed.spreadsheetId === 'string' &&
      parsed.spreadsheetId.trim() &&
      typeof parsed.sheetName === 'string' &&
      parsed.sheetName.trim()
    ) {
      return {
        spreadsheetId: parsed.spreadsheetId,
        spreadsheetTitle: parsed.spreadsheetTitle || 'Notices Spreadsheet',
        sheetName: parsed.sheetName,
        sheetId: typeof parsed.sheetId === 'number' ? parsed.sheetId : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeSheetConfig(config: SheetConfig | null): void {
  try {
    if (!config) {
      localStorage.removeItem(SHEET_CONFIG_KEY);
    } else {
      localStorage.setItem(SHEET_CONFIG_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage access errors.
  }
}

export function readCustomApiUrl(): string {
  try {
    return localStorage.getItem(CUSTOM_API_URL_KEY) || '';
  } catch {
    return '';
  }
}

export function writeCustomApiUrl(url: string): void {
  try {
    const clean = url.trim();
    if (!clean) {
      localStorage.removeItem(CUSTOM_API_URL_KEY);
    } else {
      localStorage.setItem(CUSTOM_API_URL_KEY, clean);
    }
  } catch {
    // Ignore storage access errors.
  }
}
