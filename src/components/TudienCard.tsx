import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  HardDrive,
  Sparkles,
  Volume2,
  Wand2,
} from 'lucide-react';
import type {
  SpeechRateOption,
  TudienEntry,
  TudienSection,
  TudienSubEntry,
} from '../types/dictionary';
import { speakWord } from '../services/speechService';
import { ClickableEnglishText } from './ClickableEnglishText';

interface TudienCardProps {
  entry: TudienEntry | null;
  loading: boolean;
  queryWord: string;
  preferredAccent?: 'en-US' | 'en-GB';
  speechRate?: SpeechRateOption;
  spellingSuggestions?: string[];
  onWordClick: (word: string) => void;
}

const CEFR_COLORS: Record<string, string> = {
  A1: 'bg-emerald-500/15 text-emerald-800 border-emerald-500/30 dark:text-emerald-300',
  A2: 'bg-teal-500/15 text-teal-800 border-teal-500/30 dark:text-teal-300',
  B1: 'bg-sky-500/15 text-sky-800 border-sky-500/30 dark:text-sky-300',
  B2: 'bg-blue-500/15 text-blue-800 border-blue-500/30 dark:text-blue-300',
  C1: 'bg-violet-500/15 text-violet-800 border-violet-500/30 dark:text-violet-300',
  C2: 'bg-fuchsia-500/15 text-fuchsia-800 border-fuchsia-500/30 dark:text-fuchsia-300',
};

const INITIAL_VISIBLE_SENSES = 6;

const SectionBlock: React.FC<{
  section: TudienSection;
  sectionAnchorId: string;
  preferredAccent: 'en-US' | 'en-GB';
  speechRate: SpeechRateOption;
  onWordClick: (word: string) => void;
}> = ({ section, sectionAnchorId, preferredAccent, speechRate, onWordClick }) => {
  const [collapsed, setCollapsed] = useState(false);
  const [showAllSenses, setShowAllSenses] = useState(false);
  const [showAllIdioms, setShowAllIdioms] = useState(false);

  const visibleSenses = showAllSenses
    ? section.senses
    : section.senses.slice(0, INITIAL_VISIBLE_SENSES);
  const visibleIdioms = showAllIdioms ? section.idioms : section.idioms.slice(0, 6);

  if (section.kind === 'etymology') {
    return (
      <div
        id={sectionAnchorId}
        className="ios-glass-subtle scroll-mt-24 rounded-2xl border-amber-400/35 bg-amber-400/10 p-4 dark:border-amber-400/20 dark:bg-amber-400/8"
      >
        <div className="mb-1.5 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
          {section.title}
        </div>
        <div className="space-y-1.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
          {section.notes.map((n, i) => (
            <p key={i}>{n}</p>
          ))}
        </div>
      </div>
    );
  }

  if (section.kind === 'related') {
    return (
      <div id={sectionAnchorId} className="ios-glass-subtle scroll-mt-24 rounded-2xl p-4">
        <div className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {section.title}
        </div>
        <div className="flex flex-wrap gap-2">
          {section.relatedWords.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => onWordClick(w)}
              className="ios-glass-pill min-h-9 select-none rounded-full px-3.5 py-1.5 text-xs font-medium text-blue-700 transition hover:text-blue-600 active:scale-95 dark:text-blue-300"
            >
              {w}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div id={sectionAnchorId} className="scroll-mt-24 space-y-3">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="flex min-h-10 w-full select-none items-center gap-2.5 text-left"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/12 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-blue-700 dark:bg-blue-400/15 dark:text-blue-300">
          {section.title}
          {section.senses.length > 0 && (
            <span className="rounded-full bg-blue-500/15 px-1.5 text-[10px]">
              {section.senses.length}
            </span>
          )}
        </span>
        <div className="h-px flex-1 bg-slate-900/8 dark:bg-white/10" />
        <span className="flex h-7 w-7 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-900/5 dark:hover:bg-white/10">
          {collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
        </span>
      </button>

      {!collapsed && (
        <>
          {section.senses.length > 0 && (
            <div className="space-y-3">
              <ol className="space-y-3">
                {visibleSenses.map((sense, idx) => (
                  <li key={idx} className="space-y-1.5">
                    {sense.definition && (
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-500/12 text-[11px] font-bold text-blue-700 dark:bg-blue-400/18 dark:text-blue-300">
                          {sense.number || idx + 1}
                        </span>
                        <p className="font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                          {sense.definition}
                        </p>
                      </div>
                    )}

                    {sense.examples.length > 0 && (
                      <ul className="ml-7 space-y-2 border-l-2 border-blue-400/40 pl-3 dark:border-blue-400/30">
                        {sense.examples.map((ex, eIdx) => (
                          <li
                            key={eIdx}
                            className="group flex items-start gap-1.5 text-sm leading-relaxed"
                          >
                            <button
                              type="button"
                              onClick={() => speakWord(ex.en, preferredAccent, speechRate)}
                              title="Nghe câu ví dụ"
                              aria-label="Nghe câu ví dụ"
                              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-blue-500/15 hover:text-blue-600 active:scale-90 dark:hover:text-blue-300"
                            >
                              <Volume2 className="h-3.5 w-3.5" />
                            </button>
                            <div className="min-w-0 flex-1">
                              <ClickableEnglishText text={ex.en} onWordClick={onWordClick} />
                              {ex.vi && (
                                <span className="text-slate-500 dark:text-slate-400">
                                  {' '}
                                  — {ex.vi}
                                </span>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>

              {section.senses.length > INITIAL_VISIBLE_SENSES && (
                <button
                  type="button"
                  onClick={() => setShowAllSenses((v) => !v)}
                  className="ios-glass-pill inline-flex min-h-10 select-none items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-blue-700 transition active:scale-95 dark:text-blue-300"
                >
                  {showAllSenses ? (
                    <>
                      Thu gọn nghĩa <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      Xem thêm {section.senses.length - INITIAL_VISIBLE_SENSES} nghĩa khác{' '}
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {section.idioms.length > 0 && (
            <div className="ios-glass-subtle rounded-2xl border-indigo-400/25 bg-indigo-500/6 p-3.5 dark:bg-indigo-400/8">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                Thành ngữ & Cụm từ ({section.idioms.length})
              </div>
              <ul className="space-y-2">
                {visibleIdioms.map((idiom, idx) => (
                  <li key={idx} className="flex items-start gap-1.5 text-sm leading-relaxed">
                    <button
                      type="button"
                      onClick={() =>
                        speakWord(idiom.phrase.split(';')[0].trim(), preferredAccent, speechRate)
                      }
                      title="Nghe cụm từ"
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-indigo-400 transition hover:bg-indigo-500/15 hover:text-indigo-600 active:scale-90 dark:hover:text-indigo-300"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onWordClick(idiom.phrase.split(';')[0].trim())}
                        className="text-left font-semibold italic text-indigo-700 hover:underline active:opacity-75 dark:text-indigo-300"
                      >
                        {idiom.phrase}
                      </button>
                      {idiom.meaning && (
                        <span className="text-slate-700 dark:text-slate-300">
                          {' '}
                          — {idiom.meaning}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {section.idioms.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllIdioms((v) => !v)}
                  className="mt-2.5 inline-flex min-h-9 select-none items-center gap-1 rounded-full bg-indigo-500/12 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 transition active:scale-95 dark:text-indigo-300"
                >
                  {showAllIdioms ? (
                    <>
                      Thu gọn <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      Xem thêm {section.idioms.length - 6} cụm từ{' '}
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>
          )}

          {section.topicWords.length > 0 && (
            <div className="pt-1">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Cùng chủ đề
              </div>
              <div className="flex flex-wrap gap-2">
                {section.topicWords.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onWordClick(w)}
                    className="ios-glass-pill min-h-9 select-none rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:text-blue-600 active:scale-95 dark:text-slate-200 dark:hover:text-blue-300"
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          )}

          {section.notes.length > 0 && (
            <ul className="space-y-1 text-sm text-slate-600 dark:text-slate-300">
              {section.notes.map((n, idx) => (
                <li key={idx}>• {n}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
};

const SubEntryBlock: React.FC<{
  sub: TudienSubEntry;
  index: number;
  preferredAccent: 'en-US' | 'en-GB';
  speechRate: SpeechRateOption;
  onWordClick: (word: string) => void;
}> = ({ sub, index, preferredAccent, speechRate, onWordClick }) => {
  const jumpToSection = (anchorId: string) => {
    const el = document.getElementById(anchorId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div
      className={
        index > 0
          ? 'mt-6 border-t border-dashed border-slate-900/12 pt-5 dark:border-white/12'
          : ''
      }
    >
      <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
        <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {sub.headword}
        </h3>
        {sub.cefr && (
          <span
            className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
              CEFR_COLORS[sub.cefr] ||
              'border-slate-300/60 bg-slate-500/10 text-slate-700 dark:text-slate-300'
            }`}
          >
            CEFR {sub.cefr}
          </span>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 select-none">
        {sub.ipaUk && (
          <button
            type="button"
            onClick={() => speakWord(sub.cleanHeadword, 'en-GB', speechRate)}
            className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-800 transition active:scale-95 dark:text-slate-100"
          >
            <Volume2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span className="font-bold text-slate-500 dark:text-slate-400">UK</span>
            <span className="font-mono">{sub.ipaUk}</span>
          </button>
        )}
        {sub.ipaUs && (
          <button
            type="button"
            onClick={() => speakWord(sub.cleanHeadword, 'en-US', speechRate)}
            className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-800 transition active:scale-95 dark:text-slate-100"
          >
            <Volume2 className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" />
            <span className="font-bold text-slate-500 dark:text-slate-400">US</span>
            <span className="font-mono">{sub.ipaUs}</span>
          </button>
        )}
        {!sub.ipaUk && !sub.ipaUs && sub.ipa && (
          <button
            type="button"
            onClick={() => speakWord(sub.cleanHeadword, preferredAccent, speechRate)}
            className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-800 transition active:scale-95 dark:text-slate-100"
          >
            <Volume2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span className="font-mono">{sub.ipa}</span>
          </button>
        )}
      </div>

      {/* POS Quick Jump Pills for multi-section words */}
      {sub.sections.length > 1 && (
        <div className="mb-4 flex select-none flex-wrap gap-1.5">
          {sub.sections.map((section, sIdx) => {
            const anchorId = `td-sec-${index}-${sIdx}`;
            return (
              <button
                key={anchorId}
                type="button"
                onClick={() => jumpToSection(anchorId)}
                className="ios-glass-pill rounded-full px-3 py-1 text-[11px] font-semibold text-slate-600 transition hover:text-blue-600 active:scale-95 dark:text-slate-300 dark:hover:text-blue-300"
              >
                {section.title}
                {section.senses.length > 0 ? ` (${section.senses.length})` : ''}
              </button>
            );
          })}
        </div>
      )}

      <div className="space-y-5">
        {sub.sections.map((section, sIdx) => (
          <SectionBlock
            key={`${section.title}-${sIdx}`}
            section={section}
            sectionAnchorId={`td-sec-${index}-${sIdx}`}
            preferredAccent={preferredAccent}
            speechRate={speechRate}
            onWordClick={onWordClick}
          />
        ))}
      </div>
    </div>
  );
};

export const TudienCard: React.FC<TudienCardProps> = ({
  entry,
  loading,
  queryWord,
  preferredAccent = 'en-US',
  speechRate = 'normal',
  spellingSuggestions = [],
  onWordClick,
}) => {
  return (
    <section className="ios-glass overflow-hidden rounded-3xl">
      <div className="flex select-none items-center justify-between border-b border-slate-900/6 bg-gradient-to-r from-emerald-500/10 via-white/30 to-transparent px-4 py-3.5 dark:border-white/10 dark:from-emerald-500/12 dark:via-white/3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm">
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Từ điển tổng hợp (redphx/tudien)
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Chạm từ để tra nối tiếp • Chạm loa để nghe câu ví dụ
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
          <HardDrive className="h-3 w-3" /> Offline
        </span>
      </div>

      <div className="p-4 sm:p-5">
        {loading ? (
          <div className="animate-pulse space-y-3">
            <div className="h-6 w-40 rounded-xl bg-slate-900/10 dark:bg-white/10" />
            <div className="h-4 w-64 rounded-lg bg-slate-900/8 dark:bg-white/8" />
            <div className="h-4 w-full rounded-lg bg-slate-900/6 dark:bg-white/6" />
            <div className="h-4 w-5/6 rounded-lg bg-slate-900/6 dark:bg-white/6" />
          </div>
        ) : !entry || entry.entries.length === 0 ? (
          <div className="space-y-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            <p>
              Không tìm thấy mục từ{' '}
              <strong className="text-slate-700 dark:text-slate-200">"{queryWord}"</strong> trong bộ
              dữ liệu offline <code className="text-xs">redphx/tudien</code>.
            </p>
            {spellingSuggestions.length > 0 && (
              <div className="ios-glass-subtle mx-auto max-w-md rounded-2xl p-3.5 text-left">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-300">
                  <Wand2 className="h-3.5 w-3.5" />
                  Có phải bạn muốn tìm:
                </div>
                <div className="flex flex-wrap gap-2">
                  {spellingSuggestions.map((word) => (
                    <button
                      key={word}
                      type="button"
                      onClick={() => onWordClick(word)}
                      className="ios-glass-pill min-h-9 rounded-full px-3.5 py-1.5 text-xs font-semibold text-blue-700 transition hover:text-blue-600 active:scale-95 dark:text-blue-300"
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {entry.matchedViaStem && (
              <div className="ios-glass-subtle mb-4 flex items-center gap-2 rounded-2xl border-blue-400/35 bg-blue-500/8 px-3.5 py-2 text-xs text-blue-800 dark:text-blue-200">
                <Wand2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Không có mục riêng cho <strong>"{entry.queryWord}"</strong> — đang hiển thị từ
                  gốc <strong>"{entry.matchedViaStem}"</strong>.
                </span>
              </div>
            )}

            {entry.entries.map((sub, idx) => (
              <SubEntryBlock
                key={`${sub.cleanHeadword}-${idx}`}
                sub={sub}
                index={idx}
                preferredAccent={preferredAccent}
                speechRate={speechRate}
                onWordClick={onWordClick}
              />
            ))}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/6 pt-3 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
              <span>Nguồn: github.com/redphx/tudien</span>
            </div>
          </>
        )}
      </div>
    </section>
  );
};
