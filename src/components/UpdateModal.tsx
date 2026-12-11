import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpCircle,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Github,
  RefreshCw,
  RotateCw,
  Sparkles,
  X,
} from 'lucide-react';
import type { FullUpdateReport, UpdateCheckItem } from '../types/dictionary';
import {
  formatBytes,
  openExternalReleaseUrl,
  refreshWebAppToLatest,
} from '../services/githubUpdateService';
import {
  applyCapacitorOtaUpdate,
  isNativeOtaSupported,
  type OtaProgress,
} from '../services/otaUpdateService';
import { triggerHapticSuccess } from '../services/capacitorService';

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  report: FullUpdateReport | null;
  checking: boolean;
  onCheckNow: () => void;
}

function formatDate(iso?: string): string {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

const ReleaseBlock: React.FC<{
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  item: UpdateCheckItem | undefined;
  isApp?: boolean;
}> = ({ title, subtitle, icon, item, isApp }) => {
  const [otaProgress, setOtaProgress] = useState<OtaProgress | null>(null);
  const [otaRunning, setOtaRunning] = useState(false);

  if (!item) return null;

  const isNative = isNativeOtaSupported();
  const canRunNativeOta =
    Boolean(isApp) &&
    isNative &&
    item.status === 'update-available' &&
    Boolean(item.otaBundleAsset?.downloadUrl);

  const handleInstallOta = async () => {
    if (!item.otaBundleAsset || !item.latestRelease) return;
    setOtaRunning(true);
    try {
      await applyCapacitorOtaUpdate({
        url: item.otaBundleAsset.downloadUrl,
        version: item.latestRelease.tagName,
        checksum: item.otaBundleAsset.sha256,
        manifestUrl: item.otaManifestAsset?.downloadUrl,
        onProgress: setOtaProgress,
      });
      void triggerHapticSuccess();
    } catch {
      // captured inside otaProgress
    } finally {
      setOtaRunning(false);
    }
  };

  return (
    <div className="ios-glass-subtle space-y-3 rounded-2xl p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-blue-500/12 text-blue-600 dark:text-blue-400">
            {icon}
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">{title}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</div>
          </div>
        </div>

        {item.status === 'update-available' && (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:text-blue-300">
            <ArrowUpCircle className="h-3 w-3" /> Có bản mới
          </span>
        )}
        {item.status === 'up-to-date' && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" /> Mới nhất
          </span>
        )}
        {item.status === 'error' && (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
            <AlertCircle className="h-3 w-3" /> Lỗi
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
        <span>
          Hiện tại: <strong className="font-mono">{item.currentVersion}</strong>
        </span>
        {item.latestRelease?.tagName && (
          <span>
            Mới nhất:{' '}
            <strong className="font-mono text-blue-600 dark:text-blue-400">
              {item.latestRelease.tagName}
            </strong>
            {item.latestRelease.publishedAt && (
              <span className="ml-1 text-slate-400">
                ({formatDate(item.latestRelease.publishedAt)})
              </span>
            )}
          </span>
        )}
      </div>

      {item.status === 'error' && item.errorMessage && (
        <p className="text-xs text-rose-600 dark:text-rose-400">{item.errorMessage}</p>
      )}

      {item.latestRelease?.body && item.status === 'update-available' && (
        <div className="max-h-28 overflow-y-auto overscroll-contain rounded-xl bg-slate-900/5 p-2.5 text-xs leading-relaxed whitespace-pre-wrap text-slate-700 dark:bg-white/5 dark:text-slate-300">
          {item.latestRelease.body.slice(0, 600)}
          {item.latestRelease.body.length > 600 ? '...' : ''}
        </div>
      )}

      {otaProgress && (
        <div className="space-y-1.5 rounded-xl bg-slate-900/5 p-3 dark:bg-white/6">
          <div className="flex items-center justify-between text-xs font-medium">
            <span
              className={
                otaProgress.phase === 'error'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-700 dark:text-slate-200'
              }
            >
              {otaProgress.message}
            </span>
            {otaProgress.phase !== 'error' && (
              <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                {otaProgress.percent}%
              </span>
            )}
          </div>
          {otaProgress.phase !== 'error' && (
            <div className="h-2 overflow-hidden rounded-full bg-slate-900/10 dark:bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-200"
                style={{ width: `${otaProgress.percent}%` }}
              />
            </div>
          )}
        </div>
      )}

      {item.latestRelease && (
        <div className="flex flex-wrap items-center gap-2 pt-0.5 select-none">
          {canRunNativeOta && (
            <button
              type="button"
              disabled={otaRunning}
              onClick={() => void handleInstallOta()}
              className="ios-tint-btn inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white transition active:scale-95 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {otaRunning
                ? 'Đang cập nhật OTA...'
                : `Cập nhật OTA ngay (${formatBytes(item.otaBundleAsset?.size || 0) || 'zip'})`}
            </button>
          )}

          {item.status === 'update-available' &&
            item.recommendedAsset &&
            item.recommendedAsset.downloadUrl !== item.otaBundleAsset?.downloadUrl && (
              <button
                type="button"
                onClick={() => openExternalReleaseUrl(item.recommendedAsset!.downloadUrl)}
                className={`${
                  canRunNativeOta ? 'ios-glass-pill text-slate-700 dark:text-slate-200' : 'ios-tint-btn text-white'
                } inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition active:scale-95`}
              >
                <Download className="h-3.5 w-3.5" />
                Tải {item.recommendedAsset.name}
                {item.recommendedAsset.size > 0 && (
                  <span className="opacity-80">
                    ({formatBytes(item.recommendedAsset.size)})
                  </span>
                )}
              </button>
            )}

          {isApp && item.status === 'update-available' && !isNative && (
            <button
              type="button"
              onClick={() => void refreshWebAppToLatest()}
              className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-emerald-700 transition active:scale-95 dark:text-emerald-300"
            >
              <RotateCw className="h-3.5 w-3.5" /> Tải lại bản Web mới
            </button>
          )}

          {item.latestRelease.htmlUrl && (
            <button
              type="button"
              onClick={() => openExternalReleaseUrl(item.latestRelease!.htmlUrl)}
              className="ios-glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Chi tiết phát hành
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  onClose,
  report,
  checking,
  onCheckNow,
}) => {
  const [dragY, setDragY] = useState(0);
  const [draggingSheet, setDraggingSheet] = useState(false);
  const dragStartYRef = useRef<number | null>(null);

  // Lock background scroll on iOS/Android while bottom sheet is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      setDragY(0);
      setDraggingSheet(false);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSheetTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    dragStartYRef.current = t.clientY;
    setDraggingSheet(true);
  };

  const handleSheetTouchMove = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t || dragStartYRef.current === null) return;
    const dy = Math.max(0, t.clientY - dragStartYRef.current);
    setDragY(dy);
  };

  const handleSheetTouchEnd = () => {
    setDraggingSheet(false);
    if (dragY > 85) {
      setDragY(0);
      onClose();
    } else {
      setDragY(0);
    }
    dragStartYRef.current = null;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/35 p-3 backdrop-blur-md sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Kiểm tra cập nhật ứng dụng"
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: `translate3d(0, ${dragY}px, 0)`,
          transition: draggingSheet
            ? 'none'
            : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="ios-glass-strong safe-bottom w-full max-w-lg overflow-hidden rounded-[30px]"
      >
        {/* Draggable iOS Sheet Grabber + Header */}
        <div
          onTouchStart={handleSheetTouchStart}
          onTouchMove={handleSheetTouchMove}
          onTouchEnd={handleSheetTouchEnd}
          onTouchCancel={handleSheetTouchEnd}
          className="select-none border-b border-slate-900/8 px-5 pb-3.5 pt-2.5 dark:border-white/10"
        >
          <div className="mx-auto mb-2.5 h-1.5 w-11 rounded-full bg-slate-400/45 sm:hidden" />
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-800 to-slate-950 text-white shadow-sm dark:from-white/18 dark:to-white/8">
                <Github className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Cập nhật ứng dụng
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {report
                    ? `Kiểm tra lúc ${new Intl.DateTimeFormat('vi-VN', {
                        hour: '2-digit',
                        minute: '2-digit',
                        day: '2-digit',
                        month: '2-digit',
                      }).format(new Date(report.checkedAt))}`
                    : 'Chưa kiểm tra phiên bản'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="ios-glass-pill flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition hover:text-slate-900 active:scale-90 dark:text-slate-300 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="max-h-[65dvh] space-y-3.5 overflow-y-auto overscroll-contain p-5">
          {checking && !report ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-sm text-slate-500 dark:text-slate-400">
              <RefreshCw className="h-6 w-6 animate-spin text-blue-500" />
              <span>Đang kiểm tra bản phát hành mới nhất...</span>
            </div>
          ) : (
            <>
              <ReleaseBlock
                title="Ứng dụng VnDictionary (OTA)"
                subtitle="Tự động kiểm tra & cập nhật phiên bản mới"
                icon={<Github className="h-4 w-4" />}
                item={report?.app}
                isApp
              />

              <ReleaseBlock
                title="Dữ liệu từ điển redphx/tudien"
                subtitle="Gói từ điển offline tổng hợp"
                icon={<Database className="h-4 w-4" />}
                item={report?.dictionary}
              />
            </>
          )}
        </div>

        <div className="flex select-none items-center justify-between gap-2 border-t border-slate-900/8 px-5 py-3.5 dark:border-white/10">
          <button
            type="button"
            onClick={onCheckNow}
            disabled={checking}
            className="ios-tint-btn inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white transition active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Đang kiểm tra...' : 'Kiểm tra lại ngay'}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="ios-glass-pill min-h-11 rounded-full px-5 py-2 text-xs font-semibold text-slate-700 transition active:scale-95 dark:text-slate-200"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
