import React from 'react';
import {
  ArrowRight,
  Clock,
  Globe,
  GraduationCap,
  HardDrive,
  Shuffle,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { DictMeta, HistoryItem, SpeechRateOption, TudienEntry } from '../types/dictionary';
import { extractShortMeaning } from '../services/tudienParser';
import { speakWord } from '../services/speechService';

interface HomeWelcomeProps {
  meta: DictMeta | null;
  wotdWord: string;
  wotdEntry: TudienEntry | null;
  history: HistoryItem[];
  dueReviewCount: number;
  preferredAccent: 'en-US' | 'en-GB';
  speechRate: SpeechRateOption;
  onSelectWord: (word: string) => void;
  onRandomWord: () => void;
  onOpenCefr: () => void;
  onOpenSaved: () => void;
}

const QUICK_PICKS = [
  'apple',
  'computer',
  'remembered',
  'cooking',
  'serendipity',
  'resilience',
  'algorithm',
  'breakthrough',
  'sustainable',
  'pragmatic',
];

export const HomeWelcome: React.FC<HomeWelcomeProps> = ({
  meta,
  wotdWord,
  wotdEntry,
  history,
  dueReviewCount,
  preferredAccent,
  speechRate,
  onSelectWord,
  onRandomWord,
  onOpenCefr,
  onOpenSaved,
}) => {
  const wotdSub = wotdEntry?.entries[0];
  const wotdMeaning = extractShortMeaning(wotdEntry);
  const cefrTotal = meta?.cefrCounts
    ? Object.values(meta.cefrCounts).reduce((sum, n) => sum + (n || 0), 0)
    : 0;

  return (
    <div className="space-y-5">
      {/* Translucent Liquid Glass Hero */}
      <div className="relative overflow-hidden rounded-[30px] border border-white/40 bg-gradient-to-br from-blue-600/88 via-indigo-600/86 to-violet-600/86 p-5 text-white shadow-[0_20px_45px_-16px_rgba(37,99,235,0.45)] backdrop-blur-2xl sm:p-7 dark:border-white/18">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/75 to-transparent" />
        <div className="relative z-10 max-w-xl space-y-3">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/18 px-3 py-1 text-xs font-semibold backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-amber-200" />
            Web • Android • iOS • Anh⇄Việt
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Từ Điển Anh - Việt
          </h1>
          <p className="text-sm leading-relaxed text-blue-50/95">
            Tra cứu tức thì offline với hơn{' '}
            <strong>
              {meta ? meta.wordCount.toLocaleString('vi-VN') : '235.000'} mục từ
            </strong>{' '}
            từ <strong>redphx/tudien</strong> (hỗ trợ sửa chính tả, Việt → Anh, CEFR A1–C2) kết
            hợp dữ liệu mở từ <strong>Wiktionary tiếng Việt</strong>.
          </p>

          <div className="flex flex-wrap gap-2 pt-1 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 font-medium backdrop-blur-md">
              <HardDrive className="h-3.5 w-3.5 text-emerald-200" />
              Tra cứu 100% Offline
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3 py-1.5 font-medium backdrop-blur-md">
              <Globe className="h-3.5 w-3.5 text-sky-200" />
              Wiktionary VI + Audio chuẩn
            </span>
          </div>
        </div>
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-white/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 right-8 h-48 w-48 rounded-full bg-sky-300/25 blur-3xl" />
      </div>

      {/* SRS Due Review Banner if user has words waiting */}
      {dueReviewCount > 0 && (
        <button
          type="button"
          onClick={onOpenSaved}
          className="ios-glass flex w-full items-center justify-between gap-3 rounded-3xl border-emerald-400/40 bg-emerald-500/10 px-5 py-3.5 text-left transition hover:bg-emerald-500/15 active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Có {dueReviewCount} từ đến hạn ôn tập hôm nay
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Mở Flashcard SRS hoặc Mini Quiz để ghi nhớ lâu hơn
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        </button>
      )}

      {/* Word of the Day Frosted Card */}
      <div className="ios-glass rounded-3xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-800 dark:text-amber-300">
              <Sparkles className="h-3.5 w-3.5" /> Từ vựng hôm nay
            </span>
            {wotdSub?.cefr && (
              <span className="rounded-full bg-blue-500/15 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                CEFR {wotdSub.cefr}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onRandomWord}
            className="ios-glass-pill inline-flex min-h-9 select-none items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-slate-700 transition hover:text-blue-600 active:scale-95 dark:text-slate-200 dark:hover:text-blue-300"
          >
            <Shuffle className="h-3.5 w-3.5" />
            Đổi từ ngẫu nhiên
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onSelectWord(wotdWord)}
                className="text-2xl font-extrabold tracking-tight text-slate-900 transition hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
              >
                {wotdSub?.headword || wotdWord}
              </button>
              <button
                type="button"
                onClick={() => speakWord(wotdWord, preferredAccent, speechRate)}
                aria-label="Phát âm từ vựng hôm nay"
                className="ios-glass-pill rounded-full p-2 text-blue-600 transition hover:scale-105 active:scale-95 dark:text-blue-400"
              >
                <Volume2 className="h-4 w-4" />
              </button>
            </div>
            {(wotdSub?.ipaUs || wotdSub?.ipaUk || wotdSub?.ipa) && (
              <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                {wotdSub.ipaUs || wotdSub.ipaUk || wotdSub.ipa}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onSelectWord(wotdWord)}
            className="ios-tint-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition active:scale-95"
          >
            Xem chi tiết <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {wotdMeaning && (
          <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {wotdMeaning}
          </p>
        )}
      </div>

      {/* CEFR A1-C2 Quick Entry Card */}
      {cefrTotal > 0 && (
        <button
          type="button"
          onClick={onOpenCefr}
          className="ios-glass flex w-full items-center justify-between gap-3 rounded-3xl p-5 text-left transition hover:bg-white/60 active:scale-[0.99] dark:hover:bg-white/8"
        >
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
              <GraduationCap className="h-3.5 w-3.5" /> Bộ từ chuẩn CEFR A1–C2
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white">
              Khám phá {cefrTotal.toLocaleString('vi-VN')} từ vựng phân cấp độ
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Lọc theo cấp độ A1 → C2, nghe phát âm và lưu nhanh vào sổ tay ôn tập
            </p>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
        </button>
      )}

      {/* Quick Picks */}
      <div className="ios-glass rounded-3xl p-5">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Gợi ý tra cứu nhanh
        </h2>
        <div className="flex flex-wrap gap-2">
          {QUICK_PICKS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onSelectWord(w)}
              className="ios-glass-pill rounded-full px-3.5 py-1.5 text-sm font-medium text-slate-800 transition hover:scale-[1.03] hover:text-blue-600 active:scale-95 dark:text-slate-100 dark:hover:text-blue-300"
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      {/* Recent History Preview */}
      {history.length > 0 && (
        <div className="ios-glass rounded-3xl p-5">
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5" /> Tra cứu gần đây
          </div>
          <div className="divide-y divide-slate-900/6 dark:divide-white/8">
            {history.slice(0, 6).map((item) => (
              <button
                key={item.word}
                type="button"
                onClick={() => onSelectWord(item.word)}
                className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition hover:text-blue-600 dark:hover:text-blue-400"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {item.word}
                  </div>
                  {item.shortMeaning && (
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.shortMeaning}
                    </div>
                  )}
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
