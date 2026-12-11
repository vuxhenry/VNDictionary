import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Clock,
  Copy,
  Search,
  Settings,
  Share2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  DictMeta,
  DictionarySourceFilter,
  FullUpdateReport,
  HistoryItem,
  SavedWord,
  SearchSuggestion,
  TudienEntry,
  WiktionaryEntry,
} from './types/dictionary';
import { tudienEngine } from './services/tudienEngine';
import { extractShortMeaning } from './services/tudienParser';
import {
  lookupWiktionary,
  searchWiktionarySuggestions,
} from './services/wiktionaryService';
import { speakWord, stopSpeaking } from './services/speechService';
import {
  loadBookmarks,
  loadHistory,
  loadSettings,
  saveBookmarks,
  saveHistory,
  saveSettings,
} from './services/storageService';
import {
  registerAndroidBackHandler,
  shareWordDefinition,
  syncStatusBarTheme,
  triggerHapticLight,
} from './services/capacitorService';
import {
  checkAllGitHubUpdates,
  dismissUpdateBanner,
  getDismissedUpdateSignature,
  getUpdateSignature,
  hasPendingUpdate,
  loadCachedUpdateReport,
} from './services/githubUpdateService';
import { notifyOtaAppReady } from './services/otaUpdateService';
import { SearchBar } from './components/SearchBar';
import { TudienCard } from './components/TudienCard';
import { WiktionaryCard } from './components/WiktionaryCard';
import { HomeWelcome } from './components/HomeWelcome';
import { SavedView } from './components/SavedView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { UpdateModal } from './components/UpdateModal';

type AppTab = 'search' | 'saved' | 'history' | 'settings';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('search');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [bookmarks, setBookmarks] = useState<SavedWord[]>(() => loadBookmarks());
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());

  const [meta, setMeta] = useState<DictMeta | null>(null);
  const [wotdWord, setWotdWord] = useState<string>('serendipity');
  const [wotdEntry, setWotdEntry] = useState<TudienEntry | null>(null);

  // GitHub Update state
  const [updateReport, setUpdateReport] = useState<FullUpdateReport | null>(() =>
    loadCachedUpdateReport()
  );
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [bannerDismissedSig, setBannerDismissedSig] = useState(() =>
    getDismissedUpdateSignature()
  );

  // Search state
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Active word detail state
  const [wordStack, setWordStack] = useState<string[]>([]);
  const currentWord = wordStack[wordStack.length - 1] || null;
  const [sourceFilter, setSourceFilter] = useState<DictionarySourceFilter>(
    () => loadSettings().defaultSource
  );

  const [tudienEntry, setTudienEntry] = useState<TudienEntry | null>(null);
  const [tudienLoading, setTudienLoading] = useState(false);

  const [wiktEntry, setWiktEntry] = useState<WiktionaryEntry | null>(null);
  const [wiktLoading, setWiktLoading] = useState(false);
  const [wiktError, setWiktError] = useState<string | null>(null);
  const [wiktRequested, setWiktRequested] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const wiktAbortRef = useRef<AbortController | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Confirm OTA bundle booted cleanly on native Android/iOS
  useEffect(() => {
    void notifyOtaAppReady();
  }, []);

  // Apply Dark / Light / System theme + Capacitor StatusBar sync
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark =
        settings.theme === 'dark' || (settings.theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', isDark);
      void syncStatusBarTheme(isDark);
    };
    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveBookmarks(bookmarks);
  }, [bookmarks]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  // Load offline dictionary metadata & Word of the Day on startup
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const m = await tudienEngine.getMeta();
        if (!cancelled) setMeta(m);
        const w = await tudienEngine.getWordOfTheDay();
        if (!cancelled) setWotdWord(w);
        const entry = await tudienEngine.lookup(w);
        if (!cancelled) setWotdEntry(entry);
      } catch {
        // ignore if meta is unavailable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const runGitHubUpdateCheck = useCallback(
    async (options?: { force?: boolean; openModal?: boolean; showToast?: boolean }) => {
      setCheckingUpdates(true);
      try {
        const report = await checkAllGitHubUpdates({
          appRepo: settings.githubAppRepo,
          currentDictTag: meta?.releaseTag || 'v20260411',
          force: options?.force,
        });
        setUpdateReport(report);
        if (options?.openModal) {
          setUpdateModalOpen(true);
        }
        if (options?.showToast) {
          if (hasPendingUpdate(report)) {
            notify('Phát hiện bản cập nhật mới trên GitHub!');
          } else if (report.app.status === 'error' || report.dictionary.status === 'error') {
            notify('Không thể kết nối GitHub để kiểm tra cập nhật');
          } else {
            notify('Bạn đang sử dụng phiên bản mới nhất');
          }
        }
      } finally {
        setCheckingUpdates(false);
      }
    },
    [settings.githubAppRepo, meta?.releaseTag, notify]
  );

  // Auto-check GitHub releases on startup (respects 6h cooldown)
  useEffect(() => {
    if (!settings.autoCheckUpdates || !meta) return;
    void runGitHubUpdateCheck({ force: false, openModal: false, showToast: false });
  }, [settings.autoCheckUpdates, meta, runGitHubUpdateCheck]);

  // Keyboard shortcut Ctrl+K or / to focus search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveTab('search');
        searchInputRef.current?.focus();
      } else if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setActiveTab('search');
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Android hardware back button handling
  useEffect(() => {
    return registerAndroidBackHandler(() => {
      if (updateModalOpen) {
        setUpdateModalOpen(false);
        return true;
      }
      if (activeTab !== 'search') {
        setActiveTab('search');
        return true;
      }
      if (wordStack.length > 0) {
        setWordStack((prev) => prev.slice(0, -1));
        return true;
      }
      return false;
    });
  }, [updateModalOpen, activeTab, wordStack.length]);

  // Live suggestions (instant offline Tudien + debounced online Wiktionary)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    let cancelled = false;
    const abort = new AbortController();
    setIsSearching(true);

    tudienEngine
      .search(trimmed, 14)
      .then((offlineResults) => {
        if (!cancelled) {
          setSuggestions(offlineResults);
          setIsSearching(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsSearching(false);
      });

    const timer = window.setTimeout(() => {
      if (trimmed.length < 2) return;
      searchWiktionarySuggestions(trimmed, 5, abort.signal).then((onlineResults) => {
        if (cancelled || onlineResults.length === 0) return;
        setSuggestions((prev) => {
          const existing = new Set(prev.map((p) => p.word.toLowerCase()));
          const merged = [...prev];
          for (const item of onlineResults) {
            if (!existing.has(item.word.toLowerCase())) {
              existing.add(item.word.toLowerCase());
              merged.push(item);
            }
          }
          return merged.slice(0, 18);
        });
      });
    }, 260);

    return () => {
      cancelled = true;
      abort.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  const fetchWiktionaryForWord = useCallback(
    async (word: string, forceRefresh = false) => {
      wiktAbortRef.current?.abort();
      const controller = new AbortController();
      wiktAbortRef.current = controller;

      setWiktRequested(true);
      setWiktLoading(true);
      setWiktError(null);

      try {
        const result = await lookupWiktionary(word, {
          forceRefresh,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setWiktEntry(result);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          const msg =
            err instanceof Error
              ? err.message
              : 'Không thể kết nối Wiktionary tiếng Việt. Kiểm tra kết nối mạng.';
          setWiktError(msg);
        }
      } finally {
        if (!controller.signal.aborted) {
          setWiktLoading(false);
        }
      }
    },
    []
  );

  // Fetch dictionary entries whenever currentWord changes
  useEffect(() => {
    stopSpeaking();
    if (!currentWord) {
      setTudienEntry(null);
      setWiktEntry(null);
      setWiktError(null);
      setWiktRequested(false);
      return;
    }

    let cancelled = false;
    setTudienLoading(true);
    setWiktEntry(null);
    setWiktError(null);
    setWiktRequested(false);

    tudienEngine
      .lookup(currentWord)
      .then((entry) => {
        if (cancelled) return;
        setTudienEntry(entry);
        setTudienLoading(false);

        const shortMeaning = extractShortMeaning(entry);
        setHistory((prev) => [
          {
            word: entry?.matchedWord || currentWord,
            shortMeaning,
            lookedUpAt: Date.now(),
          },
          ...prev.filter(
            (h) => h.word.toLowerCase() !== (entry?.matchedWord || currentWord).toLowerCase()
          ),
        ]);
      })
      .catch(() => {
        if (!cancelled) {
          setTudienEntry(null);
          setTudienLoading(false);
        }
      });

    if (settings.autoFetchWiktionary || sourceFilter === 'wiktionary') {
      void fetchWiktionaryForWord(currentWord, false);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });

    return () => {
      cancelled = true;
      wiktAbortRef.current?.abort();
    };
  }, [currentWord, settings.autoFetchWiktionary, sourceFilter, fetchWiktionaryForWord]);

  const handleSelectWord = useCallback((word: string) => {
    const cleaned = word.trim();
    if (!cleaned) return;
    setActiveTab('search');
    setQuery(cleaned);
    setWordStack((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.toLowerCase() === cleaned.toLowerCase()) return prev;
      return [...prev.slice(-19), cleaned];
    });
    void triggerHapticLight();
  }, []);

  const handleGoBack = useCallback(() => {
    setWordStack((prev) => {
      const next = prev.slice(0, -1);
      setQuery(next[next.length - 1] || '');
      return next;
    });
  }, []);

  const isBookmarked = useMemo(() => {
    if (!currentWord) return false;
    return bookmarks.some((b) => b.word.toLowerCase() === currentWord.toLowerCase());
  }, [bookmarks, currentWord]);

  const primaryIpa = useMemo(() => {
    const sub = tudienEntry?.entries[0];
    return sub?.ipaUs || sub?.ipaUk || sub?.ipa || wiktEntry?.ipa[0];
  }, [tudienEntry, wiktEntry]);

  const primaryShortMeaning = useMemo(() => {
    const td = extractShortMeaning(tudienEntry);
    if (td) return td;
    const wk = wiktEntry?.posSections[0]?.senses[0]?.definition || '';
    return wk.length > 110 ? wk.slice(0, 107) + '...' : wk;
  }, [tudienEntry, wiktEntry]);

  const handleToggleBookmark = useCallback(() => {
    if (!currentWord) return;
    void triggerHapticLight();
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.word.toLowerCase() === currentWord.toLowerCase());
      if (exists) {
        notify(`Đã bỏ lưu "${currentWord}"`);
        return prev.filter((b) => b.word.toLowerCase() !== currentWord.toLowerCase());
      }
      const nextItem: SavedWord = {
        word: tudienEntry?.matchedWord || currentWord,
        ipa: primaryIpa,
        cefr: tudienEntry?.entries[0]?.cefr,
        shortMeaning: primaryShortMeaning,
        savedAt: Date.now(),
      };
      notify(`Đã lưu "${nextItem.word}" vào sổ tay`);
      return [nextItem, ...prev];
    });
  }, [currentWord, tudienEntry, primaryIpa, primaryShortMeaning, notify]);

  const handleCopyWord = useCallback(async () => {
    if (!currentWord) return;
    const text = `${currentWord}${primaryIpa ? ` ${primaryIpa}` : ''}${
      primaryShortMeaning ? ` — ${primaryShortMeaning}` : ''
    }`;
    try {
      await navigator.clipboard.writeText(text);
      notify('Đã sao chép nghĩa từ');
    } catch {
      notify('Không thể sao chép trên trình duyệt này');
    }
  }, [currentWord, primaryIpa, primaryShortMeaning, notify]);

  const handleShare = useCallback(async () => {
    if (!currentWord) return;
    const ok = await shareWordDefinition(currentWord, primaryIpa, primaryShortMeaning);
    if (ok) {
      notify('Đã chia sẻ / sao chép từ vựng');
    }
  }, [currentWord, primaryIpa, primaryShortMeaning, notify]);

  const fontClass =
    settings.fontSize === 'sm'
      ? 'font-scale-sm'
      : settings.fontSize === 'lg'
      ? 'font-scale-lg'
      : 'font-scale-md';

  const updateAvailable = hasPendingUpdate(updateReport);
  const currentUpdateSig = getUpdateSignature(updateReport);
  const showUpdateBanner =
    updateAvailable && currentUpdateSig !== '' && bannerDismissedSig !== currentUpdateSig;

  const navItems: Array<{
    id: AppTab;
    label: string;
    Icon: React.ElementType;
    badge?: number;
    dot?: boolean;
  }> = [
    { id: 'search', label: 'Tra từ', Icon: Search },
    { id: 'saved', label: 'Đã lưu', Icon: Bookmark, badge: bookmarks.length || undefined },
    { id: 'history', label: 'Lịch sử', Icon: Clock },
    { id: 'settings', label: 'Cài đặt', Icon: Settings, dot: updateAvailable },
  ];

  return (
    <div className="relative min-h-dvh text-slate-900 dark:text-slate-100">
      {/* iOS Ambient Mesh Gradient Backdrop */}
      <div className="ios-ambient-bg" aria-hidden="true" />

      {/* Top Sticky Frosted Glass Header */}
      <header className="safe-top sticky top-0 z-40 px-3 pt-2.5 sm:px-6 sm:pt-3">
        <div className="ios-glass-strong mx-auto flex max-w-6xl items-center gap-2.5 rounded-[26px] px-3 py-2 sm:gap-3 sm:px-4">
          <button
            type="button"
            onClick={() => {
              setActiveTab('search');
              setWordStack([]);
              setQuery('');
            }}
            className="flex shrink-0 items-center gap-2 rounded-2xl transition hover:opacity-85 active:scale-95"
            title="Trang chủ Từ Điển Anh - Việt"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500 via-blue-600 to-indigo-600 text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.5)]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="hidden text-left sm:block">
              <div className="text-sm font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white">
                VnDictionary
              </div>
              <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                Anh - Việt • Liquid Glass
              </div>
            </div>
          </button>

          <div className="flex-1">
            <SearchBar
              query={query}
              onQueryChange={setQuery}
              suggestions={suggestions}
              isSearching={isSearching}
              onSelectWord={handleSelectWord}
              inputRef={searchInputRef}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setUpdateModalOpen(true);
              if (!updateReport) {
                void runGitHubUpdateCheck({ force: true, openModal: true });
              }
            }}
            title="Kiểm tra cập nhật qua GitHub"
            className="ios-glass-pill relative hidden h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:scale-105 hover:text-blue-600 active:scale-95 sm:inline-flex dark:text-slate-300 dark:hover:text-blue-400"
          >
            <ArrowUpCircle className="h-4.5 w-4.5" />
            {updateAvailable && (
              <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-blue-500 ring-2 ring-white dark:ring-slate-900" />
            )}
          </button>
        </div>
      </header>

      {/* Main Content Layout */}
      <div className="mx-auto flex max-w-6xl gap-6 px-3 pb-28 pt-4 sm:px-6 lg:pb-12 lg:pt-6">
        {/* Desktop Floating Frosted Sidebar */}
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-22 space-y-4">
            <nav className="ios-glass space-y-1 rounded-3xl p-2">
              {navItems.map(({ id, label, Icon, badge, dot }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
                      active
                        ? 'ios-tint-btn text-white'
                        : 'text-slate-700 hover:bg-white/55 dark:text-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {label}
                    </span>
                    {badge !== undefined ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          active
                            ? 'bg-white/25 text-white'
                            : 'bg-slate-900/8 text-slate-600 dark:bg-white/12 dark:text-slate-300'
                        }`}
                      >
                        {badge}
                      </span>
                    ) : dot ? (
                      <span className="h-2.5 w-2.5 rounded-full bg-blue-500 ring-2 ring-white/80 dark:ring-slate-900" />
                    ) : null}
                  </button>
                );
              })}
            </nav>

            {history.length > 0 && (
              <div className="ios-glass rounded-3xl p-4">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Vừa tra cứu
                </div>
                <div className="space-y-1">
                  {history.slice(0, 7).map((item) => (
                    <button
                      key={item.word}
                      type="button"
                      onClick={() => handleSelectWord(item.word)}
                      className={`block w-full truncate rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition ${
                        currentWord?.toLowerCase() === item.word.toLowerCase() &&
                        activeTab === 'search'
                          ? 'bg-blue-500/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-200'
                          : 'text-slate-700 hover:bg-white/55 dark:text-slate-300 dark:hover:bg-white/10'
                      }`}
                    >
                      {item.word}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main Column */}
        <main className={`min-w-0 flex-1 ${fontClass}`}>
          {/* Dismissible iOS Frosted Update Banner */}
          {showUpdateBanner && updateReport && (
            <div className="ios-glass mb-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl border-blue-400/45 bg-blue-500/10 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-2xl bg-blue-500/20 text-blue-700 dark:text-blue-300">
                  <ArrowUpCircle className="h-4.5 w-4.5" />
                </div>
                <div className="text-xs">
                  <div className="font-bold text-slate-900 dark:text-white">
                    Có bản cập nhật mới trên GitHub
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    {updateReport.app.status === 'update-available'
                      ? `Ứng dụng ${updateReport.app.latestRelease?.tagName}`
                      : `Dữ liệu từ điển ${updateReport.dictionary.latestRelease?.tagName}`}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setUpdateModalOpen(true)}
                  className="ios-tint-btn rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-95"
                >
                  Cập nhật
                </button>
                <button
                  type="button"
                  onClick={() => {
                    dismissUpdateBanner(updateReport);
                    setBannerDismissedSig(currentUpdateSig);
                  }}
                  aria-label="Ẩn thông báo"
                  className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-900/8 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {activeTab === 'search' && !currentWord && (
            <HomeWelcome
              meta={meta}
              wotdWord={wotdWord}
              wotdEntry={wotdEntry}
              history={history}
              onSelectWord={handleSelectWord}
            />
          )}

          {activeTab === 'search' && currentWord && (
            <div className="space-y-4">
              {/* Word Action Header (Frosted Glass) */}
              <div className="ios-glass rounded-3xl p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={handleGoBack}
                      aria-label="Quay lại"
                      className="ios-glass-pill mt-1 rounded-full p-2 text-slate-700 transition hover:scale-105 active:scale-95 dark:text-slate-200"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <div>
                      <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                        {tudienEntry?.matchedWord || currentWord}
                      </h1>
                      {primaryIpa && (
                        <p className="mt-0.5 font-mono text-sm text-slate-500 dark:text-slate-400">
                          {primaryIpa}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => speakWord(currentWord, settings.preferredAccent)}
                      title="Phát âm"
                      className="ios-tint-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white transition active:scale-95"
                    >
                      <Volume2 className="h-4 w-4" />
                      {settings.preferredAccent === 'en-GB' ? 'UK' : 'US'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        speakWord(
                          currentWord,
                          settings.preferredAccent === 'en-GB' ? 'en-US' : 'en-GB'
                        )
                      }
                      title="Phát âm giọng còn lại"
                      className="ios-glass-pill rounded-full px-3 py-2 text-xs font-semibold text-slate-700 transition hover:scale-105 active:scale-95 dark:text-slate-200"
                    >
                      {settings.preferredAccent === 'en-GB' ? 'US' : 'UK'}
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleBookmark}
                      title={isBookmarked ? 'Bỏ lưu' : 'Lưu vào sổ tay'}
                      className={`ios-glass-pill rounded-full p-2 transition hover:scale-105 active:scale-95 ${
                        isBookmarked
                          ? 'border-amber-400/50 bg-amber-400/20 text-amber-600 dark:text-amber-300'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {isBookmarked ? (
                        <BookmarkCheck className="h-4 w-4" />
                      ) : (
                        <Bookmark className="h-4 w-4" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyWord}
                      title="Sao chép"
                      className="ios-glass-pill rounded-full p-2 text-slate-700 transition hover:scale-105 active:scale-95 dark:text-slate-200"
                    >
                      <Copy className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleShare}
                      title="Chia sẻ"
                      className="ios-glass-pill rounded-full p-2 text-slate-700 transition hover:scale-105 active:scale-95 dark:text-slate-200"
                    >
                      <Share2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* iOS Segmented Source Switcher */}
                <div className="ios-segmented mt-4 flex flex-wrap gap-1 rounded-2xl p-1">
                  {(
                    [
                      { id: 'both', label: 'Cả hai nguồn' },
                      { id: 'tudien', label: 'Tudien (Offline)' },
                      { id: 'wiktionary', label: 'Wiktionary VI' },
                    ] as Array<{ id: DictionarySourceFilter; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setSourceFilter(tab.id);
                        if (
                          (tab.id === 'wiktionary' || tab.id === 'both') &&
                          !wiktRequested &&
                          currentWord
                        ) {
                          void fetchWiktionaryForWord(currentWord, false);
                        }
                      }}
                      className={`flex-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                        sourceFilter === tab.id
                          ? 'ios-segmented-active text-blue-700 dark:text-blue-300'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Dual-source Glass Cards */}
              {(sourceFilter === 'both' || sourceFilter === 'tudien') && (
                <TudienCard
                  entry={tudienEntry}
                  loading={tudienLoading}
                  queryWord={currentWord}
                  onWordClick={handleSelectWord}
                />
              )}

              {(sourceFilter === 'both' || sourceFilter === 'wiktionary') && (
                <WiktionaryCard
                  entry={wiktEntry}
                  loading={wiktLoading}
                  error={wiktError}
                  queryWord={currentWord}
                  notLoadedYet={!wiktRequested}
                  onFetch={(force) => void fetchWiktionaryForWord(currentWord, force)}
                  onWordClick={handleSelectWord}
                />
              )}
            </div>
          )}

          {activeTab === 'saved' && (
            <SavedView
              bookmarks={bookmarks}
              onSelectWord={handleSelectWord}
              onRemoveBookmark={(w) => {
                setBookmarks((prev) =>
                  prev.filter((b) => b.word.toLowerCase() !== w.toLowerCase())
                );
                notify(`Đã xóa "${w}" khỏi sổ tay`);
              }}
              onToggleMastered={(w) => {
                setBookmarks((prev) =>
                  prev.map((b) =>
                    b.word.toLowerCase() === w.toLowerCase()
                      ? { ...b, mastered: !b.mastered }
                      : b
                  )
                );
              }}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              history={history}
              onSelectWord={handleSelectWord}
              onRemoveItem={(w) =>
                setHistory((prev) =>
                  prev.filter((h) => h.word.toLowerCase() !== w.toLowerCase())
                )
              }
              onClearAll={() => {
                setHistory([]);
                notify('Đã xóa toàn bộ lịch sử tra cứu');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              meta={meta}
              updateReport={updateReport}
              checkingUpdates={checkingUpdates}
              onChange={(next) => {
                setSettings(next);
                setSourceFilter(next.defaultSource);
              }}
              onCheckUpdates={() =>
                void runGitHubUpdateCheck({ force: true, openModal: true, showToast: true })
              }
              onOpenUpdateModal={() => setUpdateModalOpen(true)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Modern iOS Floating Liquid Glass Bottom Dock (Mobile) */}
      <nav className="safe-bottom pointer-events-none fixed bottom-0 left-0 right-0 z-40 px-3 pb-3 lg:hidden">
        <div className="ios-glass-strong pointer-events-auto mx-auto grid max-w-md grid-cols-4 gap-1 rounded-[28px] p-1.5">
          {navItems.map(({ id, label, Icon, badge, dot }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id);
                  void triggerHapticLight();
                }}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-[22px] py-2 text-[11px] font-semibold transition duration-200 active:scale-95 ${
                  active
                    ? 'ios-segmented-active text-blue-600 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {badge !== undefined && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[9px] font-bold text-white shadow-sm">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                  {badge === undefined && dot && (
                    <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-blue-500 ring-2 ring-white dark:ring-slate-900" />
                  )}
                </div>
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* GitHub Update Sheet / Modal */}
      <UpdateModal
        isOpen={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        report={updateReport}
        checking={checkingUpdates}
        onCheckNow={() =>
          void runGitHubUpdateCheck({ force: true, openModal: true, showToast: true })
        }
        onOpenSettings={() => setActiveTab('settings')}
      />

      {/* Floating Frosted Toast */}
      {toast && (
        <div className="ios-glass-strong pointer-events-none fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white lg:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
