import type { SavedWord, SrsRating } from '../types/dictionary';

const DAY_MS = 86_400_000;
const TEN_MIN_MS = 10 * 60_000;

/**
 * Compute next SRS state using a practical SM-2 variant suitable for vocabulary flashcards.
 */
export function computeSrsUpdate(
  word: SavedWord,
  rating: SrsRating,
  now = Date.now()
): {
  intervalDays: number;
  easeFactor: number;
  nextReviewAt: number;
  reviewCount: number;
  mastered: boolean;
} {
  const prevEase = word.easeFactor ?? 2.5;
  const prevInterval = word.intervalDays ?? 0;
  const prevReps = word.reviewCount ?? 0;

  let easeFactor = prevEase;
  let intervalDays = prevInterval;
  let nextReviewAt = now + DAY_MS;

  if (rating === 'again') {
    easeFactor = Math.max(1.3, Number((prevEase - 0.2).toFixed(2)));
    intervalDays = 0;
    nextReviewAt = now + TEN_MIN_MS;
  } else if (rating === 'hard') {
    easeFactor = Math.max(1.3, Number((prevEase - 0.15).toFixed(2)));
    intervalDays = prevInterval < 1 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
    nextReviewAt = now + intervalDays * DAY_MS;
  } else if (rating === 'good') {
    if (prevInterval < 1) {
      intervalDays = 1;
    } else if (prevInterval === 1) {
      intervalDays = 3;
    } else {
      intervalDays = Math.round(prevInterval * prevEase);
    }
    nextReviewAt = now + intervalDays * DAY_MS;
  } else {
    // easy
    easeFactor = Math.min(3.0, Number((prevEase + 0.15).toFixed(2)));
    if (prevInterval < 1) {
      intervalDays = 4;
    } else {
      intervalDays = Math.max(4, Math.round(prevInterval * easeFactor * 1.3));
    }
    nextReviewAt = now + intervalDays * DAY_MS;
  }

  const reviewCount = prevReps + 1;
  const mastered = rating === 'easy' || intervalDays >= 6;

  return {
    intervalDays,
    easeFactor,
    nextReviewAt,
    reviewCount,
    mastered,
  };
}

export function applySrsReview(word: SavedWord, rating: SrsRating, now = Date.now()): SavedWord {
  const next = computeSrsUpdate(word, rating, now);
  return {
    ...word,
    ...next,
    lastReviewedAt: now,
  };
}

export function previewNextIntervalLabel(word: SavedWord, rating: SrsRating): string {
  const next = computeSrsUpdate(word, rating, 0);
  if (next.intervalDays === 0) return '10 phút';
  if (next.intervalDays === 1) return '1 ngày';
  if (next.intervalDays < 30) return `${next.intervalDays} ngày`;
  const months = Math.round(next.intervalDays / 30);
  return `${months} tháng`;
}

export function isWordDue(word: SavedWord, now = Date.now()): boolean {
  if (word.nextReviewAt !== undefined) {
    return word.nextReviewAt <= now;
  }
  // Legacy bookmarks without nextReviewAt: unmastered words are due immediately
  return !word.mastered;
}

export function countDueWords(bookmarks: SavedWord[], now = Date.now()): number {
  let count = 0;
  for (const b of bookmarks) {
    if (isWordDue(b, now)) count++;
  }
  return count;
}

export function formatDueBadge(word: SavedWord, now = Date.now()): string | null {
  if (word.nextReviewAt === undefined) return null;
  const diff = word.nextReviewAt - now;
  if (diff <= 0) return 'Đến hạn ôn';
  const hours = Math.ceil(diff / 3_600_000);
  if (hours < 24) return `Ôn sau ${hours}g`;
  const days = Math.ceil(diff / DAY_MS);
  return `Ôn sau ${days}n`;
}
