import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  CheckCircle2,
  Download,
  Ear,
  GraduationCap,
  NotebookPen,
  Plus,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Tag,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  HistoryItem,
  SavedWord,
  SpeechRateOption,
  SrsRating,
} from '../types/dictionary';
import { speakWord } from '../services/speechService';
import {
  triggerHapticLight,
  triggerHapticSuccess,
} from '../services/capacitorService';
import {
  countDueWords,
  formatDueBadge,
  isWordDue,
  previewNextIntervalLabel,
} from '../services/srsService';
import { createAnkiTsv, downloadTextFile } from '../services/backupService';
import { SwipeableRow } from './SwipeableRow';
import { StudyQuiz } from './StudyQuiz';

interface SavedViewProps {
  bookmarks: SavedWord[];
  history: HistoryItem[];
  preferredAccent: 'en-US' | 'en-GB';
  speechRate: SpeechRateOption;
  onSelectWord: (word: string) => void;
  onRemoveBookmark: (word: string) => void;
  onToggleMastered: (word: string) => void;
  onReviewWord: (word: string, rating: SrsRating) => void;
  onUpdateWordMeta: (word: string, patch: { tags?: string[]; note?: string }) => void;
  onNotify: (msg: string) => void;
}

type SavedMode = 'list' | 'flashcard' | 'quiz' | 'dictation';
type StatusFilter = 'all' | 'due' | 'learning' | 'mastered';
type DeckScope = 'due' | 'learning' | 'all';

const PRESET_TAGS = ['IELTS', 'Công việc', 'IT', 'Giao tiếp', 'Học thuật'];
const SWIPE_THRESHOLD = 78;

function shuffleList<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const SavedView: React.FC<SavedViewProps> = ({
  bookmarks,
  history,
  preferredAccent,
  speechRate,
  onSelectWord,
  onRemoveBookmark,
  onToggleMastered,
  onReviewWord,
  onUpdateWordMeta,
  onNotify,
}) => {
  const [mode, setMode] = useState<SavedMode>('list');
  const [filter, setFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  // Flashcard SRS state
  const [deckScope, setDeckScope] = useState<DeckScope>('due');
  const [shuffled, setShuffled] = useState(false);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [reverseCard, setReverseCard] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Touch swipe state for Flashcard
  const [dragX, setDragX] = useState(0);
  const [isDraggingCard, setIsDraggingCard] = useState(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const didSwipeRef = useRef(false);

  // Note & Tag editor modal state
  const [editingWord, setEditingWord] = useState<SavedWord | null>(null);
  const [draftNote, setDraftNote] = useState('');
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState('');

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const b of bookmarks) {
      for (const t of b.tags || []) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [bookmarks]);

  const dueCount = useMemo(() => countDueWords(bookmarks), [bookmarks]);
  const masteredCount = useMemo(() => bookmarks.filter((b) => b.mastered).length, [bookmarks]);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return bookmarks.filter((b) => {
      if (statusFilter === 'due' && !isWordDue(b)) return false;
      if (statusFilter === 'learning' && b.mastered) return false;
      if (statusFilter === 'mastered' && !b.mastered) return false;
      if (selectedTag && !(b.tags || []).includes(selectedTag)) return false;
      if (!q) return true;
      return (
        b.word.toLowerCase().includes(q) ||
        b.shortMeaning.toLowerCase().includes(q) ||
        (b.note || '').toLowerCase().includes(q) ||
        (b.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [bookmarks, filter, statusFilter, selectedTag]);

  const flashcardDeck = useMemo(() => {
    void shuffleSeed;
    let base = selectedTag
      ? bookmarks.filter((b) => (b.tags || []).includes(selectedTag))
      : bookmarks;

    if (deckScope === 'due') {
      const due = base.filter((b) => isWordDue(b));
      if (due.length > 0) base = due;
    } else if (deckScope === 'learning') {
      const learning = base.filter((b) => !b.mastered);
      if (learning.length > 0) base = learning;
    }

    return shuffled ? shuffleList(base) : base;
  }, [bookmarks, selectedTag, deckScope, shuffled, shuffleSeed]);

  const openEditor = (item: SavedWord) => {
    setEditingWord(item);
    setDraftNote(item.note || '');
    setDraftTags(item.tags || []);
    setNewTagInput('');
  };

  const addDraftTag = (tag: string) => {
    const clean = tag.trim();
    if (!clean) return;
    setDraftTags((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setNewTagInput('');
  };

  const saveEditor = () => {
    if (!editingWord) return;
    onUpdateWordMeta(editingWord.word, {
      tags: draftTags,
      note: draftNote.trim(),
    });
    setEditingWord(null);
    onNotify(`Đã cập nhật ghi chú & thẻ cho "${editingWord.word}"`);
  };

  const handleExportAnki = () => {
    const list = filtered.length > 0 ? filtered : bookmarks;
    const tsv = createAnkiTsv(list);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `vndictionary-anki-${stamp}.tsv`,
      tsv,
      'text/tab-separated-values;charset=utf-8'
    );
    onNotify(`Đã xuất ${list.length} từ định dạng Anki (.tsv)`);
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
          Khi tra cứu một từ (hoặc khám phá bộ CEFR), nhấn biểu tượng dấu trang để lưu vào sổ tay
          và ôn tập với Flashcard SRS, Trắc nghiệm & Nghe-chép.
        </p>
      </div>
    );
  }

  if (mode === 'quiz' || mode === 'dictation') {
    const studyPool = selectedTag ? filtered : bookmarks;
    return (
      <StudyQuiz
        mode={mode}
        bookmarks={studyPool.length > 0 ? studyPool : bookmarks}
        history={history}
        preferredAccent={preferredAccent}
        speechRate={speechRate}
        onExit={() => setMode('list')}
        onSelectWord={onSelectWord}
      />
    );
  }

  if (mode === 'flashcard') {
    const deck = flashcardDeck.length > 0 ? flashcardDeck : bookmarks;
    const safeIdx = cardIndex % deck.length;
    const card = deck[safeIdx];
    const tiltDeg = Math.max(-10, Math.min(10, dragX * 0.06));

    const goNextCard = () => {
      setFlipped(false);
      setCardIndex((prev) => (prev + 1) % deck.length);
      void triggerHapticLight();
    };

    const goPrevCard = () => {
      setFlipped(false);
      setCardIndex((prev) => (prev - 1 + deck.length) % deck.length);
      void triggerHapticLight();
    };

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

    const handleRate = (rating: SrsRating) => {
      onReviewWord(card.word, rating);
      if (rating === 'good' || rating === 'easy') {
        void triggerHapticSuccess();
      } else {
        void triggerHapticLight();
      }
      setFlipped(false);
      setCardIndex((prev) => (prev + 1) % Math.max(1, deck.length));
    };

    const showingEnglish = reverseCard ? flipped : !flipped;

    return (
      <div className="space-y-4 select-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Flashcard SRS (Lặp lại ngắt quãng)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Thẻ {safeIdx + 1} / {deck.length} • Lần ôn: {card.reviewCount || 0} • Chạm để lật
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMode('list')}
            className="ios-glass-pill min-h-10 rounded-full px-4 py-1.5 text-xs font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
          >
            Thoát ôn tập
          </button>
        </div>

        {/* Deck controls: Scope + Shuffle + Reverse */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="ios-segmented inline-flex gap-1 rounded-2xl p-1 text-xs">
            {(
              [
                { id: 'due', label: `Đến hạn (${dueCount})` },
                { id: 'learning', label: 'Chưa thuộc' },
                { id: 'all', label: 'Tất cả' },
              ] as Array<{ id: DeckScope; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setDeckScope(opt.id);
                  setCardIndex(0);
                  setFlipped(false);
                }}
                className={`rounded-xl px-3 py-1.5 font-semibold transition ${
                  deckScope === opt.id
                    ? 'ios-segmented-active text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShuffled((v) => !v);
                setShuffleSeed((s) => s + 1);
                setCardIndex(0);
                setFlipped(false);
              }}
              className={`ios-glass-pill inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95 ${
                shuffled
                  ? 'border-blue-400/50 bg-blue-500/15 text-blue-700 dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
              Xáo trộn
            </button>
            <button
              type="button"
              onClick={() => {
                setReverseCard((v) => !v);
                setFlipped(false);
              }}
              className={`ios-glass-pill inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95 ${
                reverseCard
                  ? 'border-violet-400/50 bg-violet-500/15 text-violet-700 dark:text-violet-300'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              {reverseCard ? 'Việt → Anh' : 'Anh → Việt'}
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden py-1">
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
            className="ios-glass-strong flex min-h-[290px] cursor-pointer flex-col items-center justify-center rounded-[32px] p-6 text-center active:scale-[0.985]"
          >
            {showingEnglish ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {card.cefr && (
                    <span className="inline-block rounded-full bg-blue-500/15 px-3 py-0.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                      CEFR {card.cefr}
                    </span>
                  )}
                  {(card.tags || []).map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-indigo-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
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
                    speakWord(card.word, preferredAccent, speechRate);
                  }}
                  className="ios-glass-pill mx-auto inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-blue-700 transition active:scale-95 dark:text-blue-300"
                >
                  <Volume2 className="h-4 w-4" /> Nghe phát âm
                </button>
                {flipped && card.note && (
                  <p className="mx-auto max-w-md rounded-2xl bg-amber-500/10 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
                    Ghi chú: {card.note}
                  </p>
                )}
                {!flipped ? (
                  <p className="pt-2 text-xs text-slate-400">
                    Chạm để lật xem nghĩa • Vuốt để chuyển thẻ
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMode('list');
                      onSelectWord(card.word);
                    }}
                    className="inline-flex min-h-9 items-center text-xs font-semibold text-blue-600 underline dark:text-blue-400"
                  >
                    Xem đầy đủ mục từ
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {flipped && (
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    {card.word} {card.ipa ? `• ${card.ipa}` : ''}
                  </div>
                )}
                <p className="max-w-md text-lg font-semibold leading-relaxed text-slate-900 dark:text-white">
                  {card.shortMeaning || 'Nhấn "Xem đầy đủ" để xem chi tiết định nghĩa.'}
                </p>
                {card.note && (
                  <p className="mx-auto max-w-md rounded-2xl bg-amber-500/10 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
                    Ghi chú: {card.note}
                  </p>
                )}
                {!flipped ? (
                  <p className="pt-2 text-xs text-slate-400">
                    Chạm để lật xem từ tiếng Anh
                  </p>
                ) : (
                  <div className="flex items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakWord(card.word, preferredAccent, speechRate);
                      }}
                      className="ios-glass-pill inline-flex min-h-9 items-center gap-1 rounded-full px-3.5 py-1 text-xs font-semibold text-blue-700 dark:text-blue-300"
                    >
                      <Volume2 className="h-3.5 w-3.5" /> Nghe
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setMode('list');
                        onSelectWord(card.word);
                      }}
                      className="inline-flex min-h-9 items-center text-xs font-semibold text-blue-600 underline dark:text-blue-400"
                    >
                      Xem đầy đủ
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* SRS 4-level rating buttons when flipped; navigation buttons when unflipped */}
        {flipped ? (
          <div className="space-y-2">
            <div className="text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Đánh giá mức độ ghi nhớ (SM-2)
            </div>
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  {
                    rating: 'again' as SrsRating,
                    label: 'Quên',
                    cls: 'bg-rose-500/15 border-rose-400/40 text-rose-700 dark:text-rose-300',
                  },
                  {
                    rating: 'hard' as SrsRating,
                    label: 'Khó',
                    cls: 'bg-amber-500/15 border-amber-400/40 text-amber-800 dark:text-amber-300',
                  },
                  {
                    rating: 'good' as SrsRating,
                    label: 'Nhớ',
                    cls: 'bg-blue-500/15 border-blue-400/40 text-blue-700 dark:text-blue-300',
                  },
                  {
                    rating: 'easy' as SrsRating,
                    label: 'Rất dễ',
                    cls: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-700 dark:text-emerald-300',
                  },
                ] as const
              ).map(({ rating, label, cls }) => (
                <button
                  key={rating}
                  type="button"
                  onClick={() => handleRate(rating)}
                  className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border px-2 py-2 transition active:scale-95 ${cls}`}
                >
                  <span className="text-xs font-extrabold">{label}</span>
                  <span className="mt-0.5 text-[10px] opacity-80">
                    {previewNextIntervalLabel(card, rating)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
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
              onClick={() => setFlipped(true)}
              className="ios-tint-btn min-h-12 flex-1 rounded-full py-2.5 text-sm font-semibold text-white transition active:scale-95"
            >
              Lật xem đáp án
            </button>
            <button
              type="button"
              onClick={goNextCard}
              className="ios-glass-pill min-h-12 flex-1 rounded-full py-2.5 text-sm font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
            >
              Thẻ tiếp
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Sổ tay từ vựng ({bookmarks.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Đến hạn ôn: <strong>{dueCount}</strong> • Đã thuộc {masteredCount}/{bookmarks.length} •
            Vuốt trái để xóa
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 select-none">
          <button
            type="button"
            onClick={() => {
              setCardIndex(0);
              setFlipped(false);
              setMode('flashcard');
            }}
            className="ios-tint-btn inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-95"
          >
            <GraduationCap className="h-4 w-4" />
            Flashcard SRS
          </button>
          <button
            type="button"
            onClick={() => setMode('quiz')}
            className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-blue-700 transition active:scale-95 dark:text-blue-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Trắc nghiệm
          </button>
          <button
            type="button"
            onClick={() => setMode('dictation')}
            className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-indigo-700 transition active:scale-95 dark:text-indigo-300"
          >
            <Ear className="h-3.5 w-3.5" />
            Nghe - Chép
          </button>
          <button
            type="button"
            onClick={handleExportAnki}
            title="Xuất danh sách từ vựng sang định dạng Anki / Quizlet (.tsv)"
            className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            Anki
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            enterKeyHint="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Lọc theo từ, nghĩa, ghi chú hoặc thẻ..."
            className="ios-glass-input w-full rounded-full py-2.5 pl-10 pr-4 text-base text-slate-900 placeholder-slate-400 focus:outline-none sm:text-sm dark:text-slate-100"
          />
        </div>

        {/* Status pills + Tag chips */}
        <div className="flex flex-wrap items-center gap-1.5 select-none">
          {(
            [
              { id: 'all', label: `Tất cả (${bookmarks.length})` },
              { id: 'due', label: `Đến hạn (${dueCount})` },
              { id: 'learning', label: 'Chưa thuộc' },
              { id: 'mastered', label: `Đã thuộc (${masteredCount})` },
            ] as Array<{ id: StatusFilter; label: string }>
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95 ${
                statusFilter === st.id
                  ? 'ios-tint-btn text-white'
                  : 'ios-glass-pill text-slate-600 dark:text-slate-300'
              }`}
            >
              {st.label}
            </button>
          ))}

          {allTags.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setSelectedTag((prev) => (prev === tag ? null : tag))}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition active:scale-95 ${
                selectedTag === tag
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'ios-glass-pill text-indigo-700 dark:text-indigo-300'
              }`}
            >
              <Tag className="h-3 w-3" />
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Saved Word List */}
      {filtered.length === 0 ? (
        <div className="ios-glass rounded-3xl px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          Không có từ nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="ios-glass divide-y divide-slate-900/6 overflow-hidden rounded-3xl dark:divide-white/8">
          {filtered.map((item) => {
            const dueBadge = formatDueBadge(item);
            return (
              <SwipeableRow key={item.word} onDelete={() => onRemoveBookmark(item.word)}>
                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition hover:bg-white/40 dark:hover:bg-white/5">
                  <button
                    type="button"
                    onClick={() => onSelectWord(item.word)}
                    className="min-h-11 min-w-0 flex-1 py-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-slate-900 dark:text-white">{item.word}</span>
                      {item.ipa && (
                        <span className="font-mono text-xs text-slate-400">{item.ipa}</span>
                      )}
                      {item.cefr && (
                        <span className="rounded-full bg-blue-500/12 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                          {item.cefr}
                        </span>
                      )}
                      {item.mastered && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Đã thuộc
                        </span>
                      )}
                      {dueBadge && !item.mastered && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            dueBadge === 'Đến hạn ôn'
                              ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                              : 'bg-slate-900/6 text-slate-500 dark:bg-white/10 dark:text-slate-300'
                          }`}
                        >
                          {dueBadge}
                        </span>
                      )}
                    </div>
                    {item.shortMeaning && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                        {item.shortMeaning}
                      </p>
                    )}
                    {(item.note || (item.tags && item.tags.length > 0)) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {(item.tags || []).map((t) => (
                          <span
                            key={t}
                            className="rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300"
                          >
                            #{t}
                          </span>
                        ))}
                        {item.note && (
                          <span className="line-clamp-1 text-[11px] italic text-amber-700 dark:text-amber-300">
                            📝 {item.note}
                          </span>
                        )}
                      </div>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-0.5 select-none">
                    <button
                      type="button"
                      onClick={() => speakWord(item.word, preferredAccent, speechRate)}
                      aria-label={`Phát âm ${item.word}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition hover:bg-blue-500/12 hover:text-blue-600 active:scale-90 dark:text-slate-400 dark:hover:text-blue-400"
                    >
                      <Volume2 className="h-4.5 w-4.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditor(item)}
                      title="Ghi chú & gắn thẻ"
                      aria-label={`Ghi chú & thẻ cho ${item.word}`}
                      className={`flex h-10 w-10 items-center justify-center rounded-full transition active:scale-90 ${
                        item.note || (item.tags && item.tags.length > 0)
                          ? 'text-indigo-600 hover:bg-indigo-500/12 dark:text-indigo-400'
                          : 'text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10'
                      }`}
                    >
                      <NotebookPen className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onToggleMastered(item.word);
                        void triggerHapticSuccess();
                      }}
                      title={item.mastered ? 'Đánh dấu chưa thuộc' : 'Đánh dấu đã thuộc'}
                      className={`flex h-10 w-10 items-center justify-center rounded-full transition active:scale-90 ${
                        item.mastered
                          ? 'text-emerald-600 hover:bg-emerald-500/12 dark:text-emerald-400'
                          : 'text-slate-400 hover:bg-slate-900/5 dark:hover:bg-white/10'
                      }`}
                    >
                      {item.mastered ? (
                        <RotateCcw className="h-4 w-4" />
                      ) : (
                        <CheckCircle2 className="h-4.5 w-4.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveBookmark(item.word)}
                      aria-label={`Xóa ${item.word}`}
                      className="hidden h-10 w-10 items-center justify-center rounded-full text-slate-400 transition hover:bg-rose-500/12 hover:text-rose-600 active:scale-90 sm:flex dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </SwipeableRow>
            );
          })}
        </div>
      )}

      {/* Note & Tag Editor Modal */}
      {editingWord && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-3 backdrop-blur-sm sm:items-center"
          onClick={() => setEditingWord(null)}
        >
          <div
            className="ios-glass-strong w-full max-w-md space-y-4 rounded-3xl p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Ghi chú & Thẻ — {editingWord.word}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Phân loại từ vựng và thêm ví dụ tự đặt
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingWord(null)}
                aria-label="Đóng"
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-900/8 dark:text-slate-300 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tags section */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Thẻ phân loại (Tags)
              </label>

              {draftTags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {draftTags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
                    >
                      #{t}
                      <button
                        type="button"
                        onClick={() => setDraftTags((prev) => prev.filter((x) => x !== t))}
                        className="ml-0.5 rounded-full hover:text-rose-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addDraftTag(newTagInput);
                    }
                  }}
                  placeholder="Thêm thẻ mới (vd: IELTS, Giao tiếp)..."
                  className="ios-glass-input flex-1 rounded-full px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => addDraftTag(newTagInput)}
                  className="ios-glass-pill inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300"
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {PRESET_TAGS.filter((t) => !draftTags.includes(t)).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => addDraftTag(preset)}
                    className="ios-glass-pill rounded-full px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Personal note */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Ghi chú cá nhân
              </label>
              <textarea
                rows={3}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="Ví dụ tự đặt, mẹo nhớ từ, ngữ cảnh sử dụng..."
                className="ios-glass-input w-full resize-none rounded-2xl p-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditingWord(null)}
                className="ios-glass-pill min-h-10 rounded-full px-4 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={saveEditor}
                className="ios-tint-btn min-h-10 rounded-full px-5 py-1.5 text-xs font-semibold text-white transition active:scale-95"
              >
                Lưu thay đổi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
