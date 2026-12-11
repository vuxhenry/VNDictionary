import React, { useState } from 'react';
import {
  ArrowUpCircle,
  CheckCircle2,
  Database,
  ExternalLink,
  Github,
  Monitor,
  Moon,
  RefreshCw,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  AppSettings,
  DictMeta,
  DictionarySourceFilter,
  FontSizeOption,
  FullUpdateReport,
  ThemeMode,
} from '../types/dictionary';
import {
  clearWiktionaryCache,
  getWiktionaryCacheCount,
} from '../services/wiktionaryService';
import { getPlatformName } from '../services/capacitorService';
import { APP_VERSION } from '../config/appMeta';
import {
  hasPendingUpdate,
  normalizeGitHubRepo,
} from '../services/githubUpdateService';

interface SettingsViewProps {
  settings: AppSettings;
  meta: DictMeta | null;
  updateReport: FullUpdateReport | null;
  checkingUpdates: boolean;
  onChange: (next: AppSettings) => void;
  onCheckUpdates: () => void;
  onOpenUpdateModal: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  meta,
  updateReport,
  checkingUpdates,
  onChange,
  onCheckUpdates,
  onOpenUpdateModal,
  onNotify,
}) => {
  const [cacheCount, setCacheCount] = useState(() => getWiktionaryCacheCount());
  const [repoDraft, setRepoDraft] = useState(settings.githubAppRepo);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const handleSaveRepo = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = repoDraft.trim();
    if (!trimmed) {
      update('githubAppRepo', '');
      notifySaved('Đã xóa kho GitHub ứng dụng');
      return;
    }
    const normalized = normalizeGitHubRepo(trimmed);
    if (!normalized) {
      onNotify('Định dạng không hợp lệ. Vui lòng nhập dạng owner/repo');
      return;
    }
    setRepoDraft(normalized);
    update('githubAppRepo', normalized);
    notifySaved(`Đã lưu kho GitHub: ${normalized}`);
  };

  const notifySaved = (msg: string) => {
    onNotify(msg);
  };

  const updateAvailable = hasPendingUpdate(updateReport);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Cài đặt</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Giao diện kính mờ iOS, nguồn từ điển và cập nhật qua GitHub
        </p>
      </div>

      {/* GitHub Update Card */}
      <div className="ios-glass space-y-4 rounded-3xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-sm dark:from-white/20 dark:to-white/8">
              <Github className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">
                Cập nhật qua GitHub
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
                  ? 'Phát hiện phiên bản mới trên GitHub — nhấn để cập nhật'
                  : 'Ứng dụng & dữ liệu redphx/tudien đang ở bản mới nhất'}
              </span>
            </div>
            <span className="shrink-0 font-semibold text-blue-600 dark:text-blue-400">
              Chi tiết
            </span>
          </button>
        )}

        {/* Configurable GitHub Repository for App Releases */}
        <form onSubmit={handleSaveRepo} className="space-y-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Kho GitHub phát hành ứng dụng (owner/repo)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={repoDraft}
              onChange={(e) => setRepoDraft(e.target.value)}
              placeholder="vd: username/vn-dictionary"
              className="ios-glass-input flex-1 rounded-full px-3.5 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none dark:text-slate-100"
            />
            <button
              type="submit"
              className="ios-glass-pill rounded-full px-4 py-2 text-xs font-semibold text-blue-700 transition hover:scale-[1.02] active:scale-95 dark:text-blue-300"
            >
              Lưu
            </button>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Ngoài kho <code className="font-mono">redphx/tudien</code> (kiểm tra tự động), bạn có thể gắn kho GitHub của ứng dụng để nhận thông báo & tải file cài đặt (.apk / .ipa / Web) mới nhất.
          </p>
        </form>

        <label className="flex cursor-pointer items-center justify-between gap-4 pt-1">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Tự động kiểm tra cập nhật khi mở ứng dụng
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Kiểm tra định kỳ mỗi 6 giờ qua GitHub Releases API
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

      {/* Dictionary preferences */}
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
              Tiếng Anh - Mỹ (US)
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
              Tiếng Anh - Anh (UK)
            </button>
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

      {/* Data & Attribution */}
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

          <div className="flex items-center justify-between">
            <span>Cache Wiktionary trên máy</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {cacheCount} mục từ
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-900/6 pt-3 dark:border-white/10">
          <div className="flex flex-wrap gap-3 text-xs">
            <a
              href="https://github.com/redphx/tudien"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
            >
              redphx/tudien <ExternalLink className="h-3 w-3" />
            </a>
            <a
              href="https://vi.wiktionary.org/wiki/Wiktionary"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              Wiktionary tiếng Việt <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {cacheCount > 0 && (
            <button
              type="button"
              onClick={() => {
                const cleared = clearWiktionaryCache();
                setCacheCount(0);
                onNotify(`Đã xóa ${cleared} mục từ cache Wiktionary`);
              }}
              className="ios-glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <Trash2 className="h-3 w-3" /> Xóa cache Wiktionary
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
