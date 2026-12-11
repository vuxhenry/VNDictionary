import { describe, expect, it } from 'vitest';
import {
  damerauLevenshtein,
  generateStemCandidates,
  hasVietnameseDiacritics,
  normalizeVietnamese,
} from '../tudienEngine';
import {
  applySrsReview,
  countDueWords,
  isWordDue,
  previewNextIntervalLabel,
} from '../srsService';
import { createAnkiTsv, createBackupJson, parseBackupJson } from '../backupService';
import { DEFAULT_SETTINGS } from '../storageService';
import type { SavedWord } from '../../types/dictionary';

describe('Wave 1-3: Spellcheck, Lemmatization & Vi-En normalization', () => {
  it('computes Damerau-Levenshtein distance with transpositions', () => {
    expect(damerauLevenshtein('recieve', 'receive', 2)).toBe(1);
    expect(damerauLevenshtein('definately', 'definitely', 2)).toBe(1);
    expect(damerauLevenshtein('accomodate', 'accommodate', 2)).toBe(1);
    expect(damerauLevenshtein('apple', 'orange', 2)).toBeGreaterThan(2);
  });

  it('generates accurate stem candidates for inflected words', () => {
    expect(generateStemCandidates('running')).toContain('run');
    expect(generateStemCandidates('studies')).toContain('study');
    expect(generateStemCandidates('stopped')).toContain('stop');
    expect(generateStemCandidates('happily')).toContain('happy');
    expect(generateStemCandidates('re-evaluate')).toContain('re evaluate');
  });

  it('normalizes Vietnamese phrases and detects diacritics', () => {
    expect(normalizeVietnamese('Quả táo đỏ!')).toBe('qua tao do');
    expect(normalizeVietnamese('Động từ (nghĩa bóng)')).toBe('dong tu nghia bong');
    expect(hasVietnameseDiacritics('quả táo')).toBe(true);
    expect(hasVietnameseDiacritics('apple')).toBe(false);
  });
});

describe('Wave 2: SRS SM-2 scheduling & Backup/Anki export', () => {
  const sampleWord: SavedWord = {
    word: 'resilience',
    ipa: '/rɪˈzɪliəns/',
    cefr: 'C1',
    shortMeaning: 'tính kiên cường, khả năng phục hồi nhanh',
    savedAt: 1_700_000_000_000,
    tags: ['IELTS', 'Học thuật'],
    note: 'Build resilience over time',
  };

  it('schedules intervals cleanly across all 4 SM-2 ratings', () => {
    const now = 1_700_000_000_000;
    const again = applySrsReview(sampleWord, 'again', now);
    expect(again.intervalDays).toBe(0);
    expect(again.mastered).toBe(false);
    expect(again.reviewCount).toBe(1);

    const good1 = applySrsReview(sampleWord, 'good', now);
    expect(good1.intervalDays).toBe(1);

    const good2 = applySrsReview(good1, 'good', now + 86_400_000);
    expect(good2.intervalDays).toBe(3);

    const good3 = applySrsReview(good2, 'good', now + 4 * 86_400_000);
    expect(good3.intervalDays).toBeGreaterThanOrEqual(6);
    expect(good3.mastered).toBe(true);

    expect(previewNextIntervalLabel(sampleWord, 'again')).toBe('10 phút');
    expect(previewNextIntervalLabel(sampleWord, 'good')).toBe('1 ngày');
    expect(previewNextIntervalLabel(sampleWord, 'easy')).toBe('4 ngày');
  });

  it('counts due words accurately', () => {
    const now = 1_700_000_000_000;
    const dueItem: SavedWord = { ...sampleWord, nextReviewAt: now - 1000 };
    const futureItem: SavedWord = { ...sampleWord, word: 'apple', nextReviewAt: now + 86_400_000 };
    expect(isWordDue(dueItem, now)).toBe(true);
    expect(isWordDue(futureItem, now)).toBe(false);
    expect(countDueWords([dueItem, futureItem], now)).toBe(1);
  });

  it('round-trips JSON backup and formats Anki TSV cleanly', () => {
    const json = createBackupJson(
      [sampleWord],
      [{ word: 'apple', shortMeaning: 'quả táo', lookedUpAt: 1_700_000_000_000 }],
      DEFAULT_SETTINGS
    );
    const restored = parseBackupJson(json);
    expect(restored.bookmarks).toHaveLength(1);
    expect(restored.bookmarks[0].word).toBe('resilience');
    expect(restored.bookmarks[0].tags).toEqual(['IELTS', 'Học thuật']);
    expect(restored.bookmarks[0].note).toBe('Build resilience over time');
    expect(restored.history).toHaveLength(1);

    const tsv = createAnkiTsv([sampleWord]);
    expect(tsv).toContain('resilience /rɪˈzɪliəns/\t');
    expect(tsv).toContain('Ghi chú: Build resilience over time');
    expect(tsv).toContain('CEFR_C1');
    expect(tsv).toContain('IELTS');
  });
});
