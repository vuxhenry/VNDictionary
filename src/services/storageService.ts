import type { AppSettings, HistoryItem, SavedWord } from '../types/dictionary';
import { DEFAULT_GITHUB_APP_REPO } from '../config/appMeta';

const BOOKMARKS_KEY = 'vndict_bookmarks_v1';
const HISTORY_KEY = 'vndict_history_v1';
const SETTINGS_KEY = 'vndict_settings_v1';

const MAX_HISTORY = 100;

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  fontSize: 'md',
  defaultSource: 'both',
  autoFetchWiktionary: true,
  preferredAccent: 'en-US',
  githubAppRepo: DEFAULT_GITHUB_APP_REPO,
  autoCheckUpdates: true,
};

export function loadBookmarks(): SavedWord[] {
  try {
    const raw = localStorage.getItem(BOOKMARKS_KEY);
    return raw ? (JSON.parse(raw) as SavedWord[]) : [];
  } catch {
    return [];
  }
}

export function saveBookmarks(items: SavedWord[]): void {
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as HistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // ignore
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      githubAppRepo: parsed.githubAppRepo?.trim() || DEFAULT_SETTINGS.githubAppRepo,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}
