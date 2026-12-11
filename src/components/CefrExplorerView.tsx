import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  GraduationCap,
  Search,
  Volume2,
} from 'lucide-react';
import type {
  CefrLevel,
  CefrWordItem,
  DictMeta,
  SavedWord,
  SpeechRateOption,
} from '../types/dictionary';
import { tudienEngine } from '../services/tudienEngine';
import { speakWord } from '../services/speechService';
import { triggerHapticLight } from '../services/capacitorService';

interface CefrExplorerViewProps {
  meta: DictMeta | null;
  bookmarks: SavedWord[];
  preferredAccent: 'en-US' | 'en-GB';
  speechRate: SpeechRateOption;
  onSelectWord: (word: string) => void;
  onToggleSaveWord: (item: {
    word: string;
    ipa?: string;
    cefr?: string;
    shortMeaning: string;
  }) => void;
}

const LEVELS: Array<{ id: CefrLevel; desc: string; badgeCls: string }> = [
  {
    id: 'A1',
    desc: 'Căn bản',
    badgeCls: 'bg-emerald-500/15 text-emerald-800 border-emerald-500/35 dark:text-emerald-300',
  },
  {
    id: 'A2',
    desc: 'Sơ cấp',
    badgeCls: 'bg-teal-500/15 text-teal-800 border-teal-500/35 dark:text-teal-300',
  },
  {
    id: 'B1',
    desc: 'Trung cấp',
    badgeCls: 'bg-sky-500/15 text-sky-800 border-sky-500/35 dark:text-sky-300',
  },
  {
    id: 'B2',
    desc: 'Trung cao',
    badgeCls: 'bg-blue-500/15 text-blue-800 border-blue-500/35 dark:text-blue-300',
  },
  {
    id: 'C1',
    desc: 'Cao cấp',
    badgeCls: 'bg-violet-500/15 text-violet-800 border-violet-500/35 dark:text-violet-300',
  },
  {
    id: 'C2',
    desc: 'Thành thạo',
    badgeCls: 'bg-fuchsia-500/15 text-fuchsia-800 border-fuchsia-500/35 dark:text-fuchsia-300',
  },
];

const PAGE_SIZE = 60;

export const CefrExplorerView: React.FC<CefrExplorerViewProps> = ({
  meta,
  bookmarks,
  preferredAccent,
  speechRate,
  onSelectWord,
  onToggleSaveWord,
}) => {
  const [level, setLevel] = useState<CefrLevel>('A1');
  const [items, setItems] = useState<CefrWordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [onlyUnsaved, setOnlyUnsaved] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setVisibleCount(PAGE_SIZE);
    tudienEngine
      .getCefrList(level)
      .then((list) => {
        if (!cancelled) {
          setItems(list);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [level]);

  const savedSet = useMemo(
    () => new Set(bookmarks.map((b) => b.word.toLowerCase())),
    [bookmarks]
  );

  const savedInLevel = useMemo(
    () => items.filter((item) => savedSet.has(item.word.toLowerCase())).length,
    [items, savedSet]
  );

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return items.filter((item) => {
      if (onlyUnsaved && savedSet.has(item.word.toLowerCase())) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) || item.shortMeaning.toLowerCase().includes(q)
      );
    });
  }, [items, filter, onlyUnsaved, savedSet]);

  const visibleItems = filtered.slice(0, visibleCount);
  const activeLevelMeta = LEVELS.find((l) => l.id === level) || LEVELS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <GraduationCap className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            Từ vựng theo chuẩn CEFR
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Cấp độ <strong>{level}</strong> ({activeLevelMeta.desc}) • Đã lưu{' '}
            <strong>{savedInLevel}</strong> / {items.length.toLocaleString('vi-VN')} từ
          </p>
        </div>
      </div>

      {/* Level selector grid */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 select-none">
        {LEVELS.map((lvl) => {
          const active = level === lvl.id;
          const count = meta?.cefrCounts?.[lvl.id];
          return (
            <button
              key={lvl.id}
              type="button"
              onClick={() => {
                setLevel(lvl.id);
                setFilter('');
                void triggerHapticLight();
              }}
              className={`flex flex-col items-center justify-center rounded-2xl border px-2 py-2.5 text-center transition active:scale-95 ${
                active
                  ? 'ios-tint-btn border-transparent text-white shadow-md'
                  : 'ios-glass text-slate-700 hover:bg-white/60 dark:text-slate-200 dark:hover:bg-white/10'
              }`}
            >
              <span className="text-sm font-extrabold">{lvl.id}</span>
              <span className={`text-[10px] ${active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                {count ? `${count.toLocaleString('vi-VN')} từ` : lvl.desc}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & filter row */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            enterKeyHint="search"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            placeholder={`Tìm trong danh sách CEFR ${level}...`}
            className="ios-glass-input w-full rounded-full py-2.5 pl-10 pr-4 text-base text-slate-900 placeholder-slate-400 focus:outline-none sm:text-sm dark:text-slate-100"
          />
        </div>

        <button
          type="button"
          onClick={() => setOnlyUnsaved((v) => !v)}
          className={`min-h-10 select-none rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
            onlyUnsaved
              ? 'ios-tint-btn text-white'
              : 'ios-glass-pill text-slate-700 dark:text-slate-200'
          }`}
        >
          {onlyUnsaved ? 'Đang ẩn từ đã lưu' : 'Chỉ xem từ chưa lưu'}
        </button>
      </div>

      {/* Word List */}
      {loading ? (
        <div className="ios-glass space-y-3 rounded-3xl p-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-2xl bg-slate-900/6 dark:bg-white/8"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="ios-glass rounded-3xl px-5 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
          Không tìm thấy từ vựng phù hợp trong cấp độ CEFR {level}.
        </div>
      ) : (
        <>
          <div className="ios-glass divide-y divide-slate-900/6 overflow-hidden rounded-3xl dark:divide-white/8">
            {visibleItems.map((item) => {
              const saved = savedSet.has(item.word.toLowerCase());
              return (
                <div
                  key={item.word}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 transition hover:bg-white/40 dark:hover:bg-white/5"
                >
                  <button
                    type="button"
                    onClick={() => onSelectWord(item.word)}
                    className="min-h-11 min-w-0 flex-1 py-0.5 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{item.word}</span>
                      {item.ipa && (
                        <span className="font-mono text-xs text-slate-400">{item.ipa}</span>
                      )}
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${activeLevelMeta.badgeCls}`}
                      >
                        {item.level}
                      </span>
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
                      onClick={() => speakWord(item.word, preferredAccent, speechRate)}
                      aria-label={`Phát âm ${item.word}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition hover:bg-blue-500/12 hover:text-blue-600 active:scale-90 dark:text-slate-400 dark:hover:text-blue-400"
                    >
                      <Volume2 className="h-4.5 w-4.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleSaveWord({
                          word: item.word,
                          ipa: item.ipa || undefined,
                          cefr: item.level,
                          shortMeaning: item.shortMeaning,
                        })
                      }
                      aria-label={saved ? `Bỏ lưu ${item.word}` : `Lưu ${item.word}`}
                      title={saved ? 'Bỏ lưu khỏi sổ tay' : 'Lưu vào sổ tay'}
                      className={`flex h-10 w-10 items-center justify-center rounded-full transition active:scale-90 ${
                        saved
                          ? 'bg-amber-400/20 text-amber-600 dark:text-amber-300'
                          : 'text-slate-400 hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200'
                      }`}
                    >
                      {saved ? (
                        <BookmarkCheck className="h-4.5 w-4.5" />
                      ) : (
                        <Bookmark className="h-4.5 w-4.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {visibleCount < filtered.length && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="ios-glass-pill inline-flex min-h-11 select-none items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold text-blue-700 transition active:scale-95 dark:text-blue-300"
              >
                Xem thêm ({filtered.length - visibleCount} từ còn lại)
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
