import React, { useEffect, useRef, useState } from 'react';
import { Globe, HardDrive, Search, X } from 'lucide-react';
import type { SearchSuggestion } from '../types/dictionary';

interface SearchBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  suggestions: SearchSuggestion[];
  isSearching: boolean;
  onSelectWord: (word: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  query,
  onQueryChange,
  suggestions,
  isSearching,
  onSelectWord,
  inputRef,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveIndex(-1);
  }, [suggestions]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target =
      activeIndex >= 0 && suggestions[activeIndex]
        ? suggestions[activeIndex].word
        : query.trim();
    if (!target) return;
    setIsOpen(false);
    onSelectWord(target);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const showDropdown = isOpen && query.trim().length > 0 && (suggestions.length > 0 || isSearching);

  return (
    <div ref={containerRef} className="relative w-full">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-500/80 dark:text-slate-400" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (query.trim().length > 0) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Tra từ tiếng Anh... (vd: apple, remembered)"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-label="Tra từ tiếng Anh"
          className="ios-glass-input w-full rounded-full py-2.5 pl-10 pr-28 text-sm text-slate-900 placeholder-slate-500/80 transition duration-200 focus:outline-none dark:text-slate-100 dark:placeholder-slate-400/80"
        />

        <div className="absolute right-1.5 flex items-center gap-1">
          {query && (
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                setIsOpen(false);
                inputRef?.current?.focus();
              }}
              aria-label="Xóa từ khóa"
              className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-900/5 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="submit"
            className="ios-tint-btn rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-95"
          >
            Tra từ
          </button>
        </div>
      </form>

      {showDropdown && (
        <div className="ios-glass-strong absolute left-0 right-0 top-full z-50 mt-2.5 max-h-80 overflow-y-auto rounded-3xl p-1.5">
          {suggestions.length === 0 && isSearching ? (
            <div className="px-3 py-3 text-center text-xs text-slate-500 dark:text-slate-400">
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
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setIsOpen(false);
                        onSelectWord(item.word);
                      }}
                      className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm transition ${
                        isActive
                          ? 'bg-blue-500/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-200'
                          : 'text-slate-800 hover:bg-white/60 dark:text-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-2 font-medium">
                        <Search className="h-3.5 w-3.5 text-slate-400" />
                        <span>{item.word}</span>
                        {item.exact && (
                          <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-400/20 dark:text-blue-300">
                            Khớp
                          </span>
                        )}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          item.source === 'tudien'
                            ? 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
                            : 'bg-indigo-500/12 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300'
                        }`}
                      >
                        {item.source === 'tudien' ? (
                          <>
                            <HardDrive className="h-2.5 w-2.5" /> Offline
                          </>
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
