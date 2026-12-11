import type { AppSettings, HistoryItem, SavedWord } from '../types/dictionary';
import { DEFAULT_SETTINGS } from './storageService';

export interface VnDictBackupPayload {
  app: 'VnDictionary';
  schemaVersion: 1;
  exportedAt: string;
  bookmarks: SavedWord[];
  history: HistoryItem[];
  settings: AppSettings;
}

export function createBackupJson(
  bookmarks: SavedWord[],
  history: HistoryItem[],
  settings: AppSettings
): string {
  const payload: VnDictBackupPayload = {
    app: 'VnDictionary',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    bookmarks,
    history,
    settings,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawText: string): {
  bookmarks: SavedWord[];
  history: HistoryItem[];
  settings?: Partial<AppSettings>;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Tệp sao lưu không phải định dạng JSON hợp lệ.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Cấu trúc tệp sao lưu không hợp lệ.');
  }

  const obj = parsed as Record<string, unknown>;
  const rawBookmarks = Array.isArray(obj.bookmarks) ? obj.bookmarks : [];
  const rawHistory = Array.isArray(obj.history) ? obj.history : [];

  const bookmarks: SavedWord[] = [];
  for (const item of rawBookmarks) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.word !== 'string' || !rec.word.trim()) continue;
    bookmarks.push({
      word: rec.word.trim(),
      ipa: typeof rec.ipa === 'string' ? rec.ipa : undefined,
      cefr: typeof rec.cefr === 'string' ? rec.cefr : undefined,
      shortMeaning: typeof rec.shortMeaning === 'string' ? rec.shortMeaning : '',
      savedAt: typeof rec.savedAt === 'number' ? rec.savedAt : Date.now(),
      reviewCount: typeof rec.reviewCount === 'number' ? rec.reviewCount : undefined,
      mastered: typeof rec.mastered === 'boolean' ? rec.mastered : undefined,
      intervalDays: typeof rec.intervalDays === 'number' ? rec.intervalDays : undefined,
      easeFactor: typeof rec.easeFactor === 'number' ? rec.easeFactor : undefined,
      nextReviewAt: typeof rec.nextReviewAt === 'number' ? rec.nextReviewAt : undefined,
      lastReviewedAt: typeof rec.lastReviewedAt === 'number' ? rec.lastReviewedAt : undefined,
      tags: Array.isArray(rec.tags)
        ? rec.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        : undefined,
      note: typeof rec.note === 'string' ? rec.note : undefined,
    });
  }

  const history: HistoryItem[] = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.word !== 'string' || !rec.word.trim()) continue;
    history.push({
      word: rec.word.trim(),
      shortMeaning: typeof rec.shortMeaning === 'string' ? rec.shortMeaning : undefined,
      lookedUpAt: typeof rec.lookedUpAt === 'number' ? rec.lookedUpAt : Date.now(),
    });
  }

  let settings: Partial<AppSettings> | undefined;
  if (obj.settings && typeof obj.settings === 'object') {
    const rawS = obj.settings as Partial<AppSettings>;
    settings = {
      ...DEFAULT_SETTINGS,
      ...rawS,
    };
  }

  if (bookmarks.length === 0 && history.length === 0 && !settings) {
    throw new Error('Không tìm thấy dữ liệu từ vựng hay lịch sử nào trong tệp.');
  }

  return { bookmarks, history, settings };
}

function escapeTsvCell(val: string): string {
  return val.replace(/[\t\r\n]+/g, ' ').trim();
}

/**
 * Export saved vocabulary to Anki/Quizlet-compatible TSV (Tab-Separated Values):
 * Column 1: Word (+ IPA)
 * Column 2: Meaning (+ personal note)
 * Column 3: Space-separated tags (incl. CEFR)
 */
export function createAnkiTsv(bookmarks: SavedWord[]): string {
  const lines = bookmarks.map((b) => {
    const front = b.ipa ? `${b.word} ${b.ipa}` : b.word;
    const backParts = [b.shortMeaning || '(chưa có nghĩa)'];
    if (b.note?.trim()) {
      backParts.push(`Ghi chú: ${b.note.trim()}`);
    }
    const tags = new Set<string>(['VnDictionary']);
    if (b.cefr) tags.add(`CEFR_${b.cefr}`);
    for (const t of b.tags || []) {
      tags.add(t.replace(/\s+/g, '_'));
    }
    return [
      escapeTsvCell(front),
      escapeTsvCell(backParts.join(' — ')),
      escapeTsvCell(Array.from(tags).join(' ')),
    ].join('\t');
  });
  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
