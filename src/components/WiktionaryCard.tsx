import React, { useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Globe,
  HardDrive,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import type {
  SpeechRateOption,
  WiktionaryEntry,
  WiktionaryPosSection,
} from '../types/dictionary';
import { playAudioUrl, speakWord } from '../services/speechService';
import { ClickableEnglishText } from './ClickableEnglishText';

interface WiktionaryCardProps {
  entry: WiktionaryEntry | null;
  loading: boolean;
  error: string | null;
  queryWord: string;
  notLoadedYet?: boolean;
  preferredAccent?: 'en-US' | 'en-GB';
  speechRate?: SpeechRateOption;
  onFetch: (forceRefresh?: boolean) => void;
  onWordClick: (word: string) => void;
}

const WiktionaryPosBlock: React.FC<{
  pos: WiktionaryPosSection;
  preferredAccent: 'en-US' | 'en-GB';
  speechRate: SpeechRateOption;
  onWordClick: (word: string) => void;
}> = ({ pos, preferredAccent, speechRate, onWordClick }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? pos.senses : pos.senses.slice(0, 6);

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex min-h-10 w-full select-none items-center gap-2.5 text-left"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/12 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300">
          {pos.pos}
          <span className="rounded-full bg-indigo-500/15 px-1.5 text-[10px]">
            {pos.senses.length}
          </span>
        </span>
        <div className="h-px flex-1 bg-slate-900/8 dark:bg-white/10" />
        <span className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400">
          {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </span>
      </button>

      {!collapsed && (
        <>
          {pos.headLine && (
            <p className="text-xs italic text-slate-500 dark:text-slate-400">{pos.headLine}</p>
          )}

          <ol className="space-y-3">
            {visible.map((sense, sIdx) => (
              <li key={sIdx} className="space-y-1.5">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/12 text-[11px] font-bold text-indigo-700 dark:bg-indigo-400/18 dark:text-indigo-300">
                    {sIdx + 1}
                  </span>
                  <div className="flex-1 leading-relaxed text-slate-800 dark:text-slate-100">
                    {sense.definition}
                  </div>
                </div>

                {sense.subSenses.length > 0 && (
                  <ul className="ml-8 list-disc space-y-1 text-sm text-slate-600 dark:text-slate-300">
                    {sense.subSenses.map((sub, subIdx) => (
                      <li key={subIdx}>{sub}</li>
                    ))}
                  </ul>
                )}

                {sense.examples.length > 0 && (
                  <ul className="ml-7 space-y-1.5 border-l-2 border-indigo-400/40 pl-3 text-sm dark:border-indigo-400/30">
                    {sense.examples.map((ex, eIdx) => {
                      const enPart = ex.split('—')[0].trim();
                      return (
                        <li key={eIdx} className="flex items-start gap-1.5 leading-relaxed">
                          <button
                            type="button"
                            onClick={() => speakWord(enPart, preferredAccent, speechRate)}
                            title="Nghe câu ví dụ"
                            aria-label="Nghe câu ví dụ"
                            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-indigo-500/15 hover:text-indigo-600 active:scale-90 dark:hover:text-indigo-300"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                          <div className="min-w-0 flex-1">
                            <ClickableEnglishText text={ex} onWordClick={onWordClick} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            ))}
          </ol>

          {pos.senses.length > 6 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="ios-glass-pill inline-flex min-h-10 select-none items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-indigo-700 transition active:scale-95 dark:text-indigo-300"
            >
              {showAll ? (
                <>
                  Thu gọn <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Xem thêm {pos.senses.length - 6} nghĩa <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
        </>
      )}
    </div>
  );
};

export const WiktionaryCard: React.FC<WiktionaryCardProps> = ({
  entry,
  loading,
  error,
  queryWord,
  notLoadedYet,
  preferredAccent = 'en-US',
  speechRate = 'normal',
  onFetch,
  onWordClick,
}) => {
  const audioRate = speechRate === 'slow' ? 0.72 : 1.0;

  return (
    <section className="ios-glass overflow-hidden rounded-3xl">
      <div className="flex select-none flex-wrap items-center justify-between gap-2 border-b border-slate-900/6 bg-gradient-to-r from-indigo-500/10 via-white/30 to-transparent px-4 py-3.5 dark:border-white/10 dark:from-indigo-500/14 dark:via-white/3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
            <Globe className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Wiktionary tiếng Việt
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              vi.wiktionary.org • Từ nguyên, IPA, phát âm chuẩn
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {entry?.fromCache ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              <HardDrive className="h-3 w-3" /> Đã cache
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/15 px-2.5 py-1 text-[11px] font-semibold text-indigo-800 dark:text-indigo-300">
              <Globe className="h-3 w-3" /> Trực tuyến
            </span>
          )}

          {entry && (
            <button
              type="button"
              onClick={() => onFetch(true)}
              disabled={loading}
              title="Tải lại từ Wiktionary"
              className="ios-glass-pill flex h-9 w-9 items-center justify-center rounded-full text-slate-500 transition hover:text-slate-800 active:scale-95 disabled:opacity-40 dark:text-slate-300 dark:hover:text-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {loading ? (
          <div className="animate-pulse space-y-3">
            <div className="h-5 w-48 rounded-xl bg-slate-900/10 dark:bg-white/10" />
            <div className="h-4 w-full rounded-lg bg-slate-900/6 dark:bg-white/6" />
            <div className="h-4 w-4/5 rounded-lg bg-slate-900/6 dark:bg-white/6" />
          </div>
        ) : notLoadedYet ? (
          <div className="flex flex-col items-center justify-center gap-3 py-6 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Chế độ tự động tải Wiktionary đang tắt để tiết kiệm dữ liệu.
            </p>
            <button
              type="button"
              onClick={() => onFetch(false)}
              className="ios-tint-btn inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white transition active:scale-95"
            >
              <Globe className="h-3.5 w-3.5" />
              Tra cứu "{queryWord}" trên Wiktionary tiếng Việt
            </button>
          </div>
        ) : error ? (
          <div className="ios-glass-subtle flex flex-col items-start gap-3 rounded-2xl border-rose-400/40 bg-rose-500/8 p-4 text-sm text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-2 font-medium">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => onFetch(true)}
              className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-rose-700 active:scale-95 dark:text-rose-300"
            >
              <RefreshCw className="h-3 w-3" /> Thử lại
            </button>
          </div>
        ) : !entry ? (
          <div className="py-5 text-center text-sm text-slate-500 dark:text-slate-400">
            Chưa có mục từ tiếng Anh cho{' '}
            <strong className="text-slate-700 dark:text-slate-200">"{queryWord}"</strong> trên{' '}
            <a
              href={`https://vi.wiktionary.org/wiki/${encodeURIComponent(queryWord)}`}
              target="_blank"
              rel="noreferrer"
              className="text-indigo-600 underline dark:text-indigo-400"
            >
              vi.wiktionary.org
            </a>
            .
          </div>
        ) : (
          <div className="space-y-5">
            {(entry.ipa.length > 0 || entry.audio.length > 0) && (
              <div className="flex flex-wrap items-center gap-2 select-none">
                {entry.ipa.map((phonetic) => (
                  <span
                    key={phonetic}
                    className="ios-glass-pill rounded-full px-3.5 py-1.5 font-mono text-xs text-slate-700 dark:text-slate-200"
                  >
                    {phonetic}
                  </span>
                ))}
                {entry.audio.map((a) => (
                  <button
                    key={a.fileName}
                    type="button"
                    onClick={async () => {
                      if (a.url) {
                        const ok = await playAudioUrl(a.url, audioRate);
                        if (!ok) speakWord(entry.word, preferredAccent, speechRate);
                      } else {
                        speakWord(entry.word, preferredAccent, speechRate);
                      }
                    }}
                    className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full border-indigo-400/40 bg-indigo-500/12 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 transition active:scale-95 dark:text-indigo-300"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    {a.label}
                  </button>
                ))}
              </div>
            )}

            {entry.etymology && (
              <div className="ios-glass-subtle rounded-2xl border-amber-400/35 bg-amber-400/10 p-4 dark:border-amber-400/20 dark:bg-amber-400/8">
                <div className="mb-1 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Từ nguyên
                </div>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {entry.etymology}
                </p>
              </div>
            )}

            {entry.posSections.map((pos, pIdx) => (
              <WiktionaryPosBlock
                key={`${pos.pos}-${pIdx}`}
                pos={pos}
                preferredAccent={preferredAccent}
                speechRate={speechRate}
                onWordClick={onWordClick}
              />
            ))}

            {(entry.synonyms.length > 0 ||
              entry.antonyms.length > 0 ||
              entry.derivedTerms.length > 0) && (
              <div className="ios-glass-subtle space-y-3.5 rounded-2xl p-4">
                {entry.synonyms.length > 0 && (
                  <div>
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      Từ đồng nghĩa
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {entry.synonyms.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => onWordClick(w)}
                          className="ios-glass-pill min-h-9 select-none rounded-full px-3.5 py-1.5 text-xs font-medium text-emerald-700 transition active:scale-95 dark:text-emerald-300"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {entry.antonyms.length > 0 && (
                  <div>
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                      Từ trái nghĩa
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {entry.antonyms.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => onWordClick(w)}
                          className="ios-glass-pill min-h-9 select-none rounded-full px-3.5 py-1.5 text-xs font-medium text-rose-700 transition active:scale-95 dark:text-rose-300"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {entry.derivedTerms.length > 0 && (
                  <div>
                    <div className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Từ dẫn xuất
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {entry.derivedTerms.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => onWordClick(w)}
                          className="ios-glass-pill min-h-9 select-none rounded-full px-3.5 py-1.5 text-xs font-medium text-indigo-700 transition active:scale-95 dark:text-indigo-300"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/6 pt-3 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
              <span>Giấy phép CC BY-SA 4.0 • Wiktionary tiếng Việt</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
