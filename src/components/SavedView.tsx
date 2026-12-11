import React, { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  GraduationCap,
  RotateCcw,
  Search,
  Trash2,
  Volume2,
} from 'lucide-react';
import type { SavedWord } from '../types/dictionary';
import { speakWord } from '../services/speechService';
import {
  triggerHapticLight,
  triggerHapticSuccess,
} from '../services/capacitorService';
import { SwipeableRow } from './SwipeableRow';

interface SavedViewProps {
  bookmarks: SavedWord[];
  onSelectWord: (word: string) => void;
  onRemoveBookmark: (word: string) => void;
  onToggleMastered: (word: string) => void;
}

const SWIPE_THRESHOLD = 78;

export const SavedView: React.FC<SavedViewProps> = ({
  bookmarks,
  onSelectWord,
  onRemoveBookmark,
  onToggleMastered,
}) => {
  const [filter, setFilter] = useState('');
  const [studyMode, setStudyMode] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Touch swipe state for Flashcard
  const [dragX, setDragX] = useState(0);
  const [isDraggingCard, setIsDraggingCard] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter(
      (b) =>
        b.word.toLowerCase().includes(q) ||
        b.shortMeaning.toLowerCase().includes(q)
    );
  }, [bookmarks, filter]);

  const goNextCard = () => {
    setFlipped(false);
    setCardIndex((prev) => (prev + 1) % bookmarks.length);
    void triggerHapticLight();
  };

  const goPrevCard = () => {
    setFlipped(false);
    setCardIndex((prev) => (prev - 1 + bookmarks.length) % bookmarks.length);
    void triggerHapticLight();
  };

  if (bookmarks.length === 0) {
    return (
      <div className="ios-glass flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/15 text-blue-600 dark:text-blue-400">
          <Bookmark className="h-6 w-6" />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Chưa có từ vựng nào được lưu
        </h2>
        <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
          Khi tra cứu một từ, nhấn biểu tượng dấu trang để lưu lại và ôn tập bằng thẻ Flashcard.
        </p>
      </div>
    );
  }

  if (studyMode) {
    const safeIdx = cardIndex % bookmarks.length;
    const card = bookmarks[safeIdx];
    const tiltDeg = Math.max(-10, Math.min(10, dragX * 0.06));

    const handleCardTouchStart = (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      swipeStartRef.current = { x: t.clientX, y: t.clientY };
      didSwipeRef.current = false;
      setIsDraggingCard(true);
    };

    const handleCardTouchMove = (e: React.TouchEvent) => {
      const t = e.touches[0];
      const start = swipeStartRef.current;
      if (!t || !start) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        didSwipeRef.current = true;
        setDragX(dx);
      }
    };

    const handleCardTouchEnd = () => {
      setIsDraggingCard(false);
      if (dragX <= -SWIPE_THRESHOLD) {
        setDragX(0);
        goNextCard();
      } else if (dragX >= SWIPE_THRESHOLD) {
        setDragX(0);
        goPrevCard();
      } else {
        setDragX(0);
      }
      swipeStartRef.current = null;
    };

    return (
      <div className="space-y-4 select-none">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Ôn tập Flashcard
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Thẻ {safeIdx + 1} / {bookmarks.length} • Chạm để lật • Vuốt trái/phải đổi thẻ
            </p>
          </div>
          <button
            type="button"
            onClick={() => setStudyMode(false)}
            className="ios-glass-pill min-h-10 rounded-full px-4 py-1.5 text-xs font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
          >
            Thoát ôn tập
          </button>
        </div>

        <div className="relative overflow-hidden py-1">
          {/* Directional swipe hint overlays */}
          {dragX < -28 && (
            <div className="pointer-events-none absolute right-4 top-1/2 z-20 -translate-y-1/2 rounded-full bg-blue-600/90 px-3 py-1 text-xs font-bold text-white shadow">
              Thẻ tiếp →
            </div>
          )}
          {dragX > 28 && (
            <div className="pointer-events-none absolute left-4 top-1/2 z-20 -translate-y-1/2 rounded-full bg-indigo-600/90 px-3 py-1 text-xs font-bold text-white shadow">
              ← Thẻ trước
            </div>
          )}

          <div
            role="button"
            tabIndex={0}
            onTouchStart={handleCardTouchStart}
            onTouchMove={handleCardTouchMove}
            onTouchEnd={handleCardTouchEnd}
            onTouchCancel={handleCardTouchEnd}
            onClick={() => {
              if (didSwipeRef.current) {
                didSwipeRef.current = false;
                return;
              }
              setFlipped((v) => !v);
              void triggerHapticLight();
            }}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') setFlipped((v) => !v);
              if (e.key === 'ArrowRight') goNextCard();
              if (e.key === 'ArrowLeft') goPrevCard();
            }}
            style={{
              transform: `translate3d(${dragX}px, 0, 0) rotate(${tiltDeg}deg)`,
              transition: isDraggingCard
                ? 'none'
                : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="ios-glass-strong flex min-h-[280px] cursor-pointer flex-col items-center justify-center rounded-[32px] p-6 text-center active:scale-[0.985]"
          >
            {!flipped ? (
              <div className="space-y-3">
                {card.cefr && (
                  <span className="inline-block rounded-full bg-blue-500/15 px-3 py-0.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                    CEFR {card.cefr}
                  </span>
                )}
                <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {card.word}
                </div>
                {card.ipa && (
                  <div className="font-mono text-sm text-slate-500 dark:text-slate-400">
                    {card.ipa}
                  </div>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    speakWord(card.word, 'en-US');
                  }}
                  className="ios-glass-pill mx-auto inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-blue-700 transition active:scale-95 dark:text-blue-300"
                >
                  <Volume2 className="h-4 w-4" /> Nghe phát âm
                </button>
                <p className="pt-3 text-xs text-slate-400">
                  Chạm để xem nghĩa • Vuốt để chuyển thẻ
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  {card.word}
                </div>
                <p className="max-w-md text-lg font-semibold leading-relaxed text-slate-900 dark:text-white">
                  {card.shortMeaning || 'Nhấn "Xem đầy đủ" để xem chi tiết định nghĩa.'}
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setStudyMode(false);
                    onSelectWord(card.word);
                  }}
                  className="inline-flex min-h-10 items-center text-xs font-semibold text-blue-600 underline dark:text-blue-400"
                >
                  Xem đầy đủ mục từ
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={goPrevCard}
            className="ios-glass-pill min-h-12 flex-1 rounded-full py-2.5 text-sm font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
          >
            Thẻ trước
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleMastered(card.word);
              void triggerHapticSuccess();
              goNextCard();
            }}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-600 py-2.5 text-sm font-semibold text-white shadow-md transition active:scale-95"
          >
            <CheckCircle2 className="h-4 w-4" />
            {card.mastered ? 'Ôn lại' : 'Đã thuộc'}
          </button>
          <button
            type="button"
            onClick={goNextCard}
            className="ios-tint-btn min-h-12 flex-1 rounded-full py-2.5 text-sm font-semibold text-white transition active:scale-95"
          >
            Thẻ tiếp
          </button>
        </div>
      </div>
    );
  }

  const masteredCount = bookmarks.filter((b) => b.mastered).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Sổ tay từ vựng ({bookmarks.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Đã thuộc {masteredCount}/{bookmarks.length} từ • Vuốt trái để xóa nhanh
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCardIndex(0);
            setFlipped(false);
            setStudyMode(true);
          }}
          className="ios-tint-btn inline-flex min-h-11 select-none items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-white transition active:scale-95"
        >
          <GraduationCap className="h-4 w-4" />
          Ôn tập Flashcard
        </button>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          enterKeyHint="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Lọc trong danh sách đã lưu..."
          className="ios-glass-input w-full rounded-full py-2.5 pl-10 pr-4 text-base text-slate-900 placeholder-slate-400 focus:outline-none sm:text-sm dark:text-slate-100"
        />
      </div>

      <div className="ios-glass divide-y divide-slate-900/6 overflow-hidden rounded-3xl dark:divide-white/8">
        {filtered.map((item) => (
          <SwipeableRow
            key={item.word}
            onDelete={() => onRemoveBookmark(item.word)}
          >
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition hover:bg-white/40 dark:hover:bg-white/5">
              <button
                type="button"
                onClick={() => onSelectWord(item.word)}
                className="min-h-11 min-w-0 flex-1 py-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-white">
                    {item.word}
                  </span>
                  {item.ipa && (
                    <span className="font-mono text-xs text-slate-400">{item.ipa}</span>
                  )}
                  {item.mastered && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                      Đã thuộc
                    </span>
                  )}
                </div>
                {item.shortMeaning && (
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                    {item.shortMeaning}
                  </p>
                )}
              </button>

              <div className="flex shrink-0 items-center gap-1 select-none">
                <button
                  type="button"
                  onClick={() => speakWord(item.word, 'en-US')}
                  aria-label={`Phát âm ${item.word}`}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-slate-500 transition hover:bg-blue-500/12 hover:text-blue-600 active:scale-90 dark:text-slate-400 dark:hover:text-blue-400"
                >
                  <Volume2 className="h-4.5 w-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onToggleMastered(item.word);
                    void triggerHapticSuccess();
                  }}
                  title={item.mastered ? 'Đánh dấu chưa thuộc' : 'Đánh dấu đã thuộc'}
                  className={`flex h-11 w-11 items-center justify-center rounded-full transition active:scale-90 ${
                    item.mastered
                      ? 'text-emerald-600 hover:bg-emerald-500/12 dark:text-emerald-400'
                      : 'text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10'
                  }`}
                >
                  {item.mastered ? (
                    <RotateCcw className="h-4.5 w-4.5" />
                  ) : (
                    <CheckCircle2 className="h-4.5 w-4.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveBookmark(item.word)}
                  aria-label={`Xóa ${item.word}`}
                  className="hidden h-11 w-11 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-500/12 hover:text-rose-600 active:scale-90 sm:flex dark:hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </SwipeableRow>
        ))}
      </div>
    </div>
  );
};
