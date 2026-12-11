import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  Database,
  Download,
  Github,
  HardDriveDownload,
  Monitor,
  Moon,
  RefreshCw,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AppSettings,
  DictMeta,
  DictionarySourceFilter,
  FontSizeOption,
  FullUpdateReport,
  HistoryItem,
  SavedWord,
  SpeechRateOption,
  ThemeMode,
} from '../types/dictionary';
import {
  clearWiktionaryCache,
  getWiktionaryCacheCount,
} from '../services/wiktionaryService';
import { getPlatformName } from '../services/capacitorService';
import { APP_VERSION } from '../config/appMeta';
import { hasPendingUpdate } from '../services/githubUpdateService';
import {
  createAnkiTsv,
  createBackupJson,
  downloadTextFile,
  parseBackupJson,
} from '../services/backupService';
import {
  clearPwaOfflineCache,
  getPwaCachedFileCount,
  isWebPwaSupported,
  precacheCoreDictionary,
} from '../services/pwaService';

interface SettingsViewProps {
  settings: AppSettings;
  meta: DictMeta | null;
  bookmarks: SavedWord[];
  history: HistoryItem[];
  updateReport: FullUpdateReport | null;
  checkingUpdates: boolean;
  onChange: (next: AppSettings) => void;
  onImportBackup: (data: {
    bookmarks: SavedWord[];
    history: HistoryItem[];
    settings?: Partial<AppSettings>;
  }) => void;
  onCheckUpdates: () => void;
  onOpenUpdateModal: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  meta,
  bookmarks,
  history,
  updateReport,
  checkingUpdates,
  onChange,
  onImportBackup,
  onCheckUpdates,
  onOpenUpdateModal,
  onNotify,
}) => {
  const [cacheCount, setCacheCount] = useState(0);
  const [pwaCacheCount, setPwaCacheCount] = useState(0);
  const [precaching, setPrecaching] = useState(false);
  const [precacheProgress, setPrecacheProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pwaSupported = isWebPwaSupported();

  useEffect(() => {
    let active = true;
    void getWiktionaryCacheCount().then((c) => {
      if (active) setCacheCount(c);
    });
    if (pwaSupported) {
      void getPwaCachedFileCount().then((c) => {
        if (active) setPwaCacheCount(c);
      });
    }
    return () => {
      active = false;
    };
  }, [pwaSupported]);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const updateAvailable = hasPendingUpdate(updateReport);
  const cefrTotal = meta?.cefrCounts
    ? Object.values(meta.cefrCounts).reduce((sum, n) => sum + (n || 0), 0)
    : 0;

  const handleExportBackup = () => {
    const json = createBackupJson(bookmarks, history, settings);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`vndictionary-backup-${stamp}.json`, json, 'application/json;charset=utf-8');
    onNotify(`Đã xuất sao lưu (${bookmarks.length} từ đã lưu, ${history.length} lịch sử)`);
  };

  const handleExportAnki = () => {
    if (bookmarks.length === 0) {
      onNotify('Chưa có từ vựng nào trong sổ tay để xuất Anki');
      return;
    }
    const tsv = createAnkiTsv(bookmarks);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `vndictionary-anki-${stamp}.tsv`,
      tsv,
      'text/tab-separated-values;charset=utf-8'
    );
    onNotify(`Đã xuất ${bookmarks.length} từ định dạng Anki (.tsv)`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      onImportBackup(parsed);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Không thể đọc tệp sao lưu');
    }
  };

  const handlePrecachePwa = async () => {
    setPrecaching(true);
    setPrecacheProgress({ done: 0, total: 34 });
    try {
      await precacheCoreDictionary((done, total) => {
        setPrecacheProgress({ done, total });
      });
      const count = await getPwaCachedFileCount();
      setPwaCacheCount(count);
      onNotify('Đã tải sẵn chỉ mục từ điển & CEFR offline trên trình duyệt!');
    } finally {
      setPrecaching(false);
      setPrecacheProgress(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Cài đặt</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Giao diện kính mờ iOS, phát âm, sao lưu dữ liệu và cập nhật tự động
        </p>
      </div>

      {/* Automatic App Update Card */}
      <div className="ios-glass space-y-4 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-sm dark:from-white/20 dark:to-white/8">
              <Github className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Cập nhật ứng dụng
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Phiên bản ứng dụng: <strong className="font-mono">v{APP_VERSION}</strong>
              </div>
            </div>
          </div>

          {updateAvailable ? (
            <button
              type="button"
              onClick={onOpenUpdateModal}
              className="ios-tint-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-95"
            >
              <ArrowUpCircle className="h-3.5 w-3.5" /> Xem bản mới
            </button>
          ) : (
            <button
              type="button"
              onClick={onCheckUpdates}
              disabled={checkingUpdates}
              className="ios-tint-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-95 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdates ? 'animate-spin' : ''}`} />
              {checkingUpdates ? 'Đang kiểm tra...' : 'Kiểm tra ngay'}
            </button>
          )}
        </div>

        {/* Status Summary Pill */}
        {updateReport && (
          <button
            type="button"
            onClick={onOpenUpdateModal}
            className="ios-glass-subtle flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left text-xs transition hover:bg-white/60 dark:hover:bg-white/10"
          >
            <div className="flex items-center gap-2">
              {updateAvailable ? (
                <ArrowUpCircle className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              )}
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {updateAvailable
                  ? 'Phát hiện phiên bản mới — nhấn để cập nhật'
                  : 'Ứng dụng & dữ liệu từ điển đang ở bản mới nhất'}
              </span>
            </div>
            <span className="shrink-0 font-semibold text-blue-600 dark:text-blue-400">
              Chi tiết
            </span>
          </button>
        )}

        <label className="flex cursor-pointer items-center justify-between gap-4 pt-1">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Tự động kiểm tra cập nhật khi mở ứng dụng
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Hệ thống tự động kiểm tra bản phát hành OTA & dữ liệu mới định kỳ
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoCheckUpdates}
            onChange={(e) => update('autoCheckUpdates', e.target.checked)}
            className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
        </label>
      </div>

      {/* Appearance */}
      <div className="ios-glass space-y-4 rounded-3xl p-4 sm:p-5">
        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Giao diện
          </label>
          <div className="ios-segmented grid grid-cols-3 gap-1 rounded-2xl p-1">
            {(
              [
                { id: 'system', label: 'Hệ thống', Icon: Monitor },
                { id: 'light', label: 'Sáng', Icon: Sun },
                { id: 'dark', label: 'Tối', Icon: Moon },
              ] as Array<{ id: ThemeMode; label: string; Icon: React.ElementType }>
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => update('theme', id)}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
                  settings.theme === id
                    ? 'ios-segmented-active text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Cỡ chữ định nghĩa
          </label>
          <div className="ios-segmented grid grid-cols-3 gap-1 rounded-2xl p-1">
            {(
              [
                { id: 'sm', label: 'Nhỏ' },
                { id: 'md', label: 'Vừa' },
                { id: 'lg', label: 'Lớn' },
              ] as Array<{ id: FontSizeOption; label: string }>
            ).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => update('fontSize', id)}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  settings.fontSize === id
                    ? 'ios-segmented-active text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Dictionary & Pronunciation Preferences */}
      <div className="ios-glass space-y-4 rounded-3xl p-4 sm:p-5">
        <div>
          <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Nguồn hiển thị mặc định
          </label>
          <div className="ios-segmented grid grid-cols-3 gap-1 rounded-2xl p-1">
            {(
              [
                { id: 'both', label: 'Song nguồn' },
                { id: 'tudien', label: 'Tudien Offline' },
                { id: 'wiktionary', label: 'Wiktionary VI' },
              ] as Array<{ id: DictionarySourceFilter; label: string }>
            ).map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => update('defaultSource', id)}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  settings.defaultSource === id
                    ? 'ios-segmented-active text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Giọng phát âm mặc định
            </label>
            <div className="ios-segmented grid grid-cols-2 gap-1 rounded-2xl p-1">
              <button
                type="button"
                onClick={() => update('preferredAccent', 'en-US')}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  settings.preferredAccent === 'en-US'
                    ? 'ios-segmented-active text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Anh - Mỹ (US)
              </button>
              <button
                type="button"
                onClick={() => update('preferredAccent', 'en-GB')}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  settings.preferredAccent === 'en-GB'
                    ? 'ios-segmented-active text-blue-700 dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Anh - Anh (UK)
              </button>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tốc độ phát âm
            </label>
            <div className="ios-segmented grid grid-cols-2 gap-1 rounded-2xl p-1">
              {(
                [
                  { id: 'normal', label: 'Chuẩn (1.0x)' },
                  { id: 'slow', label: 'Chậm (0.7x)' },
                ] as Array<{ id: SpeechRateOption; label: string }>
              ).map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => update('speechRate', id)}
                  className={`rounded-xl py-2 text-xs font-semibold transition ${
                    settings.speechRate === id
                      ? 'ios-segmented-active text-blue-700 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-4 pt-1">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Tự động tra cứu Wiktionary tiếng Việt
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Tải song song nội dung từ vi.wiktionary.org khi có mạng (và tự động cache offline)
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.autoFetchWiktionary}
            onChange={(e) => update('autoFetchWiktionary', e.target.checked)}
            className="h-5 w-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
        </label>
      </div>

      {/* Backup, Restore & Anki Export */}
      <div className="ios-glass space-y-3 rounded-3xl p-4 sm:p-5">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Sao lưu & Xuất dữ liệu
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Lưu trữ an toàn sổ tay ({bookmarks.length} từ), ghi chú, tiến trình SRS và lịch sử để
            khôi phục hoặc nhập vào Anki / Quizlet.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 select-none">
          <button
            type="button"
            onClick={handleExportBackup}
            className="ios-tint-btn inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            Sao lưu JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" />
            Khôi phục JSON
          </button>

          <button
            type="button"
            onClick={handleExportAnki}
            className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-indigo-700 transition active:scale-95 dark:text-indigo-300"
          >
            <Download className="h-3.5 w-3.5" />
            Xuất Anki (.tsv)
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>
      </div>

      {/* Data, PWA Offline & Platform */}
      <div className="ios-glass space-y-3 rounded-3xl p-4 text-sm sm:p-5">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <Database className="h-3.5 w-3.5" /> Dữ liệu & Nền tảng
        </div>

        <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center justify-between">
            <span>Nền tảng hiện tại</span>
            <span className="inline-flex items-center gap-1 font-semibold text-slate-900 dark:text-white">
              <Smartphone className="h-3.5 w-3.5 text-blue-500" />
              {getPlatformName()}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span>Dữ liệu offline (redphx/tudien)</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {meta
                ? `${meta.wordCount.toLocaleString('vi-VN')} mục từ (${meta.releaseTag})`
                : 'Đang tải...'}
            </span>
          </div>

          {cefrTotal > 0 && (
            <div className="flex items-center justify-between">
              <span>Bộ từ chuẩn CEFR (A1–C2)</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {cefrTotal.toLocaleString('vi-VN')} từ
              </span>
            </div>
          )}

          {meta?.viPhraseCount ? (
            <div className="flex items-center justify-between">
              <span>Chỉ mục tra ngược Việt → Anh</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {meta.viPhraseCount.toLocaleString('vi-VN')} cụm từ
              </span>
            </div>
          ) : null}

          <div className="flex items-center justify-between">
            <span>Cache Wiktionary trên máy</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {cacheCount} mục từ
            </span>
          </div>

          {pwaSupported && (
            <div className="flex items-center justify-between">
              <span>Cache PWA Offline (Web)</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {pwaCacheCount} tệp đã lưu
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-900/6 pt-3 dark:border-white/10">
          {pwaSupported && (
            <button
              type="button"
              disabled={precaching}
              onClick={handlePrecachePwa}
              className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-blue-700 active:scale-95 disabled:opacity-60 dark:text-blue-300"
            >
              <HardDriveDownload className="h-3.5 w-3.5" />
              {precaching && precacheProgress
                ? `Đang tải offline (${precacheProgress.done}/${precacheProgress.total})...`
                : 'Tải sẵn chỉ mục offline (Web)'}
            </button>
          )}

          {pwaSupported && pwaCacheCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                const cleared = await clearPwaOfflineCache();
                setPwaCacheCount(0);
                onNotify(`Đã xóa ${cleared} tệp cache PWA`);
              }}
              className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-700 active:scale-95 dark:text-slate-200"
            >
              <Trash2 className="h-3.5 w-3.5" /> Xóa cache PWA
            </button>
          )}

          {cacheCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                const cleared = await clearWiktionaryCache();
                setCacheCount(0);
                onNotify(`Đã xóa ${cleared} mục từ cache Wiktionary`);
              }}
              className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-700 active:scale-95 dark:text-slate-200"
            >
              <Trash2 className="h-3.5 w-3.5" /> Xóa cache Wiktionary
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
