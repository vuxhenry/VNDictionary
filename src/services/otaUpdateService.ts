import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { APP_VERSION } from '../config/appMeta';

export interface OtaProgress {
  phase: 'downloading' | 'installing' | 'done' | 'error';
  percent: number;
  message: string;
}

/**
 * Notify @capgo/capacitor-updater that the current bundle booted cleanly.
 * Required on native startup to prevent automatic rollback of OTA bundles.
 */
export async function notifyOtaAppReady(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorUpdater.notifyAppReady();
  } catch {
    // ignore on unsupported environments
  }
}

/**
 * Return the active app version (live OTA bundle version if installed, otherwise bundled APP_VERSION).
 */
export async function getActiveAppVersion(): Promise<string> {
  if (!Capacitor.isNativePlatform()) {
    return APP_VERSION;
  }
  try {
    const info = await CapacitorUpdater.current();
    const bundleVer = info?.bundle?.version?.trim();
    if (bundleVer && bundleVer !== 'builtin') {
      return bundleVer.replace(/^v/i, '');
    }
  } catch {
    // fallback to compile-time APP_VERSION
  }
  return APP_VERSION;
}

export function isNativeOtaSupported(): boolean {
  return Capacitor.isNativePlatform();
}

function normalizeSha256(value?: string): string | undefined {
  if (!value) return undefined;
  const clean = value.trim().replace(/^sha256:/i, '').toLowerCase();
  return /^[0-9a-f]{64}$/.test(clean) ? clean : undefined;
}

async function fetchChecksumFromManifest(manifestUrl: string): Promise<string | undefined> {
  try {
    const res = await fetch(manifestUrl);
    if (!res.ok) return undefined;
    const data = (await res.json()) as { checksum?: string; sha256?: string };
    return normalizeSha256(data.checksum || data.sha256);
  } catch {
    return undefined;
  }
}

/**
 * Download a GitHub Release web-ota zip bundle with required SHA-256 checksum verification
 * and immediately hot-swap the Capacitor WebView.
 */
export async function applyCapacitorOtaUpdate(params: {
  url: string;
  version: string;
  checksum?: string;
  manifestUrl?: string;
  onProgress?: (progress: OtaProgress) => void;
}): Promise<void> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Cập nhật OTA trực tiếp chỉ hỗ trợ trên ứng dụng Android / iOS.');
  }

  const cleanVersion = params.version.trim().replace(/^v/i, '');
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  try {
    params.onProgress?.({
      phase: 'downloading',
      percent: 3,
      message: `Đang xác minh mã kiểm tra SHA-256 cho v${cleanVersion}...`,
    });

    let checksum = normalizeSha256(params.checksum);
    if (!checksum && params.manifestUrl) {
      checksum = await fetchChecksumFromManifest(params.manifestUrl);
    }

    if (!checksum) {
      throw new Error(
        'Bản phát hành thiếu mã kiểm tra SHA-256 (checksum) nên không thể cài OTA tự động. Vui lòng tải trực tiếp tệp APK bên dưới.'
      );
    }

    params.onProgress?.({
      phase: 'downloading',
      percent: 5,
      message: `Đang tải gói cập nhật OTA v${cleanVersion} từ GitHub...`,
    });

    listenerHandle = await CapacitorUpdater.addListener('download', (ev) => {
      const pct = Math.max(0, Math.min(100, Math.round(ev.percent || 0)));
      params.onProgress?.({
        phase: 'downloading',
        percent: pct,
        message: `Đang tải gói OTA v${cleanVersion}: ${pct}%`,
      });
    });

    const bundle = await CapacitorUpdater.download({
      url: params.url,
      version: cleanVersion,
      checksum,
    });

    params.onProgress?.({
      phase: 'installing',
      percent: 100,
      message: 'Đang áp dụng phiên bản mới và khởi động lại ứng dụng...',
    });

    await CapacitorUpdater.set(bundle);

    params.onProgress?.({
      phase: 'done',
      percent: 100,
      message: `Đã cập nhật thành công lên v${cleanVersion}!`,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Không thể tải hoặc cài đặt bản cập nhật OTA.';
    params.onProgress?.({
      phase: 'error',
      percent: 0,
      message,
    });
    throw new Error(message);
  } finally {
    if (listenerHandle) {
      await listenerHandle.remove().catch(() => {});
    }
  }
}
