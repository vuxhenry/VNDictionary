import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Globe, HardDrive, Mic, MicOff, Search, X } from 'lucide-react';
import type { SearchDirection, SearchSuggestion, ViEnResult } from '../types/dictionary';
import { hideKeyboard } from '../services/capacitorService';
import { isVoiceSearchSupported, startVoiceSearch } from '../services/speechService';

interface SearchBarProps {
  query: string;
  direction: SearchDirection;
  onDirectionChange: (dir: SearchDirection) => void;
  onQueryChange: (value: string) => void;
  suggestions: SearchSuggestion[];
  viEnResults: ViEnResult[];
  isSearching: boolean;
  preferredAccent: 'en-US' | 'en-GB';
  onSelectWord: (word: string) => void;
  onNotify?: (msg: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  query,
  direction,
  onDirectionChange,
  onQueryChange,
  suggestions,
  viEnResults,
  isSearching,
  preferredAccent,
  onSelectWord,
  onNotify,
  inputRef,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isListening, setIsListening] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const stopVoiceRef = useRef<(() => void) | null>(null);
  const voiceSupported = isVoiceSearchSupported();

  useEffect(() => {
    setActiveIndex(-1);
  }, [suggestions, viEnResults, direction]);

  useEffect(() => {
    return () => {
      stopVoiceRef.current?.();
    };
  }, []);

  // Use pointerdown so tapping empty space on iOS Safari reliably dismisses the dropdown
  useEffect(() => {
    const handlePointerOutside = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerOutside, { passive: true });
    return () => document.removeEventListener('pointerdown', handlePointerOutside);
  }, []);

  const commitWord = (word: string) => {
    const cleaned = word.trim();
    if (!cleaned) return;
    setIsOpen(false);
    inputRef?.current?.blur();
    void hideKeyboard();
    onSelectWord(cleaned);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (direction === 'vi-en') {
      if (activeIndex >= 0 && viEnResults[activeIndex]?.englishWords[0]) {
        commitWord(viEnResults[activeIndex].englishWords[0]);
      } else if (viEnResults[0]?.englishWords[0]) {
        commitWord(viEnResults[0].englishWords[0]);
      } else {
        setIsOpen(true);
      }
      return;
    }

    const target =
      activeIndex >= 0 && suggestions[activeIndex]
        ? suggestions[activeIndex].word
        : query.trim();
    commitWord(target);
  };

  const listLength = direction === 'vi-en' ? viEnResults.length : suggestions.length;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || listLength === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % listLength);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? listLength - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const toggleVoiceSearch = () => {
    if (isListening) {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
      setIsListening(false);
      return;
    }

    // Dismiss soft keyboard first so Android voice dialog opens cleanly
    inputRef?.current?.blur();
    void hideKeyboard();

    const lang = direction === 'vi-en' ? 'vi-VN' : preferredAccent;
    setIsListening(true);
    const stop = startVoiceSearch(lang, {
      onStart: () => {
        setIsListening(true);
      },
      onInterim: (interim) => {
        onQueryChange(interim);
      },
      onResult: (transcript) => {
        onQueryChange(transcript);
        setIsOpen(true);
        if (direction === 'en-vi') {
          commitWord(transcript);
        }
      },
      onError: (msg) => {
        setIsListening(false);
        onNotify?.(msg);
      },
      onEnd: () => {
        setIsListening(false);
        stopVoiceRef.current = null;
      },
    });
    if (!stop) {
      setIsListening(false);
    } else {
      stopVoiceRef.current = stop;
    }
  };

  const hasDropdownItems =
    direction === 'vi-en' ? viEnResults.length > 0 : suggestions.length > 0;
  const showDropdown =
    isOpen && query.trim().length > 0 && (hasDropdownItems || isSearching || direction === 'vi-en');

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} className="relative flex items-center gap-1.5">
        {/* Direction Switcher Pill: Anh-Việt ⇄ Việt-Anh */}
        <button
          type="button"
          onClick={() => {
            const next: SearchDirection = direction === 'en-vi' ? 'vi-en' : 'en-vi';
            onDirectionChange(next);
            if (query.trim()) setIsOpen(true);
            inputRef?.current?.focus();
          }}
          title={
            direction === 'en-vi'
              ? 'Đang tra Anh → Việt (nhấn để chuyển Việt → Anh)'
              : 'Đang tra Việt → Anh (nhấn để chuyển Anh → Việt)'
          }
          className={`ios-glass-pill flex h-10 shrink-0 select-none items-center gap-1 rounded-full px-2.5 text-[11px] font-bold transition active:scale-95 ${
            direction === 'vi-en'
              ? 'border-violet-400/50 bg-violet-500/15 text-violet-700 dark:text-violet-300'
              : 'text-blue-700 dark:text-blue-300'
          }`}
        >
          <span>{direction === 'en-vi' ? 'A→V' : 'V→A'}</span>
          <ArrowLeftRight className="h-3 w-3 opacity-75" />
        </button>

        <div className="relative flex flex-1 items-center">
          <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-500/80 dark:text-slate-400" />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => {
              onQueryChange(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => {
              if (query.trim().length > 0) setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              isListening
                ? direction === 'vi-en'
                  ? 'Đang nghe... hãy nói tiếng Việt'
                  : 'Đang nghe... hãy nói từ tiếng Anh'
                : direction === 'vi-en'
                ? 'Tra Việt → Anh... (vd: quả táo, kiên cường)'
                : 'Tra từ tiếng Anh... (vd: apple)'
            }
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label={direction === 'vi-en' ? 'Tra từ tiếng Việt sang Anh' : 'Tra từ tiếng Anh'}
            className={`ios-glass-input w-full rounded-full py-2.5 pl-10 text-base text-slate-900 placeholder-slate-500/80 transition duration-200 focus:outline-none sm:text-sm dark:text-slate-100 dark:placeholder-slate-400/80 ${
              voiceSupported ? 'pr-36' : 'pr-28'
            } ${isListening ? 'ring-2 ring-rose-500/60' : ''}`}
          />

          <div className="absolute right-1.5 z-10 flex items-center gap-0.5 select-none">
            {query && (
              <button
                type="button"
                onClick={() => {
                  onQueryChange('');
                  setIsOpen(false);
                  inputRef?.current?.focus();
                }}
                aria-label="Xóa từ khóa"
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-900/5 hover:text-slate-700 active:scale-90 dark:hover:bg-white/10 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
            {voiceSupported && (
              <button
                type="button"
                onClick={toggleVoiceSearch}
                aria-label={isListening ? 'Dừng nghe giọng nói' : 'Tra từ bằng giọng nói'}
                title={isListening ? 'Đang nghe... nhấn để dừng' : 'Tìm bằng giọng nói'}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition active:scale-90 ${
                  isListening
                    ? 'animate-pulse bg-rose-500 text-white shadow-sm'
                    : 'text-slate-500 hover:bg-slate-900/5 hover:text-blue-600 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-blue-300'
                }`}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            )}
            <button
              type="submit"
              className="ios-tint-btn min-h-9 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-95"
            >
              Tra từ
            </button>
          </div>
        </div>
      </form>

      {showDropdown && (
        <div className="ios-glass-strong absolute left-0 right-0 top-full z-50 mt-2.5 max-h-[58dvh] overflow-y-auto overscroll-contain rounded-3xl p-1.5">
          {direction === 'vi-en' ? (
            isSearching && viEnResults.length === 0 ? (
              <div className="px-3 py-3.5 text-center text-xs text-slate-500 dark:text-slate-400">
                Đang tìm nghĩa tiếng Anh...
              </div>
            ) : viEnResults.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Không tìm thấy cụm từ tiếng Việt khớp với <strong>"{query.trim()}"</strong>. Hãy thử
                từ khóa ngắn gọn hơn (vd: "quả táo", "máy tính", "hạnh phúc").
              </div>
            ) : (
              <ul role="listbox" className="divide-y divide-slate-900/5 dark:divide-white/8">
                {viEnResults.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <li
                      key={`${item.viPhrase}-${idx}`}
                      className={`rounded-2xl px-3 py-2.5 transition ${
                        isActive ? 'bg-violet-500/12' : 'hover:bg-white/50 dark:hover:bg-white/6'
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          {item.viPhrase}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-violet-500/12 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                          Việt → Anh
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {item.englishWords.map((enWord) => (
                          <button
                            key={enWord}
                            type="button"
                            onClick={() => commitWord(enWord)}
                            className="ios-glass-pill min-h-8 rounded-full px-3 py-1 text-xs font-bold text-blue-700 transition hover:text-blue-600 active:scale-95 dark:text-blue-300"
                          >
                            {enWord}
                          </button>
                        ))}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : suggestions.length === 0 && isSearching ? (
            <div className="px-3 py-3.5 text-center text-xs text-slate-500 dark:text-slate-400">
              Đang tìm kiếm...
            </div>
          ) : (
            <ul role="listbox" className="divide-y divide-slate-900/5 dark:divide-white/8">
              {suggestions.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li key={`${item.source}-${item.word}`}>
                    <button
                      type="button"
                      onClick={() => commitWord(item.word)}
                      className={`flex min-h-11 w-full select-none items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-left text-sm transition active:scale-[0.99] ${
                        isActive
                          ? 'bg-blue-500/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-200'
                          : 'text-slate-800 hover:bg-white/60 active:bg-blue-500/10 dark:text-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5 font-medium">
                        <Search className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="truncate">{item.word}</span>
                        {item.subtitle && (
                          <span className="truncate text-xs text-slate-400">
                            — {item.subtitle}
                          </span>
                        )}
                        {item.exact && (
                          <span className="shrink-0 rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-400/20 dark:text-blue-300">
                            Khớp
                          </span>
                        )}
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          item.source === 'tudien'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
                            : item.source === 'vi-en'
                            ? 'bg-violet-500/12 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300'
                            : 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300'
                        }`}
                      >
                        {item.source === 'tudien' ? (
                          <>
                            <HardDrive className="h-2.5 w-2.5" /> Offline
                          </>
                        ) : item.source === 'vi-en' ? (
                          <>Việt→Anh</>
                        ) : (
                          <>
                            <Globe className="h-2.5 w-2.5" /> Wiktionary
                          </>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
