import { Capacitor } from '@capacitor/core';
import {
  DEFAULT_GITHUB_APP_REPO,
  TUDIEN_GITHUB_REPO,
} from '../config/appMeta';
import { getActiveAppVersion } from './otaUpdateService';
import type {
  FullUpdateReport,
  GitHubReleaseAsset,
  GitHubReleaseInfo,
  UpdateCheckItem,
} from '../types/dictionary';

const UPDATE_CACHE_KEY = 'vndict_github_update_report_v1';
const DISMISSED_VERSION_KEY = 'vndict_dismissed_update_v1';
const AUTO_CHECK_COOLDOWN_MS = 1000 * 60 * 60 * 6; // 6 hours

interface RawGitHubRelease {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  prerelease?: boolean;
  draft?: boolean;
  assets?: Array<{
    name?: string;
    size?: number;
    digest?: string;
    browser_download_url?: string;
  }>;
}

/**
 * Normalize a GitHub repo input like "https://github.com/owner/repo" or "owner/repo"
 */
export function normalizeGitHubRepo(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, '').replace(/\.git$/i, '');
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/github\.com\/([^/\s]+\/[^/\s]+)/i);
  if (urlMatch) return urlMatch[1];
  const slugMatch = trimmed.match(/^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)$/);
  return slugMatch ? slugMatch[1] : '';
}

/**
 * Compare version tags (supports SemVer e.g. v1.2.3, 1.2.3-beta.1 AND date tags e.g. v20260714).
 * Returns:
 *   1 if latest > current
 *   0 if equal
 *  -1 if latest < current
 */
export function compareVersions(current: string, latest: string): number {
  const clean = (v: string) => v.trim().replace(/^v/i, '');
  const cClean = clean(current);
  const lClean = clean(latest);
  if (cClean.toLowerCase() === lClean.toLowerCase()) return 0;

  const [cMain, cPre] = cClean.split('-', 2);
  const [lMain, lPre] = lClean.split('-', 2);

  const cParts = cMain.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const lParts = lMain.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const len = Math.max(cParts.length, lParts.length);

  for (let i = 0; i < len; i++) {
    const a = cParts[i] ?? 0;
    const b = lParts[i] ?? 0;
    if (b > a) return 1;
    if (b < a) return -1;
  }

  // Same main version: stable beats prerelease
  if (cPre && !lPre) return 1;
  if (!cPre && lPre) return -1;
  if (cPre && lPre) {
    return lPre.localeCompare(cPre, undefined, { numeric: true });
  }
  return 0;
}

/**
 * Parse GitHub Release asset `digest` (e.g. "sha256:4e8451...") into a clean 64-char hex SHA-256 string.
 */
export function parseSha256Digest(digest?: string): string | undefined {
  if (!digest) return undefined;
  const cleaned = digest.trim().replace(/^sha256:/i, '').toLowerCase();
  return /^[0-9a-f]{64}$/.test(cleaned) ? cleaned : undefined;
}

function mapRelease(raw: RawGitHubRelease): GitHubReleaseInfo {
  const assets: GitHubReleaseAsset[] = (raw.assets || [])
    .filter((a) => a.name && a.browser_download_url)
    .map((a) => ({
      name: a.name!,
      size: a.size || 0,
      downloadUrl: a.browser_download_url!,
      sha256: parseSha256Digest(a.digest),
    }));

  return {
    tagName: raw.tag_name || '',
    name: raw.name || raw.tag_name || 'Phiên bản mới',
    body: raw.body || '',
    htmlUrl: raw.html_url || '',
    publishedAt: raw.published_at || '',
    prerelease: Boolean(raw.prerelease),
    assets,
  };
}

function pickRecommendedAsset(
  assets: GitHubReleaseAsset[],
  kind: 'app' | 'dictionary'
): GitHubReleaseAsset | undefined {
  if (assets.length === 0) return undefined;

  if (kind === 'dictionary') {
    return (
      assets.find((a) => /stardict.*\.zip$/i.test(a.name)) ||
      assets.find((a) => /\.zip$/i.test(a.name)) ||
      assets[0]
    );
  }

  const platform = Capacitor.getPlatform();
  if (platform === 'android') {
    return (
      assets.find((a) => /\.apk$/i.test(a.name)) ||
      assets.find((a) => /\.aab$/i.test(a.name)) ||
      assets[0]
    );
  }
  if (platform === 'ios') {
    return assets.find((a) => /\.ipa$/i.test(a.name)) || assets[0];
  }
  // Web: prefer APK (for mobile users downloading from web) or zip bundle
  return (
    assets.find((a) => /\.apk$/i.test(a.name)) ||
    assets.find((a) => /web.*\.zip$/i.test(a.name)) ||
    assets.find((a) => /\.zip$/i.test(a.name)) ||
    assets[0]
  );
}

async function fetchLatestGitHubRelease(
  repo: string,
  options?: { includePrereleaseFallback?: boolean; preferStardictAsset?: boolean }
): Promise<GitHubReleaseInfo | null> {
  const headers: HeadersInit = {
    Accept: 'application/vnd.github+json',
  };

  if (options?.preferStardictAsset) {
    const listRes = await fetch(
      `https://api.github.com/repos/${repo}/releases?per_page=8`,
      { headers }
    );
    if (!listRes.ok) {
      throw new Error(`GitHub API trả về mã ${listRes.status}`);
    }
    const list = (await listRes.json()) as RawGitHubRelease[];
    const published = list.filter((r) => !r.draft);
    // Prefer latest release that contains a StarDict zip asset (usable by our offline pipeline)
    const withStardict = published.find((r) =>
      (r.assets || []).some((a) => /stardict.*\.zip$/i.test(a.name || ''))
    );
    if (withStardict) return mapRelease(withStardict);
    return published[0] ? mapRelease(published[0]) : null;
  }

  const latestRes = await fetch(
    `https://api.github.com/repos/${repo}/releases/latest`,
    { headers }
  );

  if (latestRes.ok) {
    const raw = (await latestRes.json()) as RawGitHubRelease;
    return mapRelease(raw);
  }

  if (latestRes.status === 404 && options?.includePrereleaseFallback) {
    const listRes = await fetch(
      `https://api.github.com/repos/${repo}/releases?per_page=3`,
      { headers }
    );
    if (listRes.ok) {
      const list = (await listRes.json()) as RawGitHubRelease[];
      const first = list.find((r) => !r.draft);
      if (first) return mapRelease(first);
    }
    return null;
  }

  if (latestRes.status === 403) {
    throw new Error('Đã chạm giới hạn truy vấn GitHub API (60 lượt/giờ). Vui lòng thử lại sau.');
  }
  if (latestRes.status === 404) {
    throw new Error(`Không tìm thấy kho hoặc bản phát hành tại github.com/${repo}`);
  }
  throw new Error(`Lỗi kết nối GitHub (${latestRes.status})`);
}

function pickOtaBundleAsset(
  assets: GitHubReleaseAsset[]
): GitHubReleaseAsset | undefined {
  return (
    assets.find((a) => /(?:web-)?ota.*\.zip$/i.test(a.name)) ||
    assets.find((a) => /web-bundle.*\.zip$/i.test(a.name)) ||
    assets.find((a) => /dist.*\.zip$/i.test(a.name))
  );
}

function pickOtaManifestAsset(
  assets: GitHubReleaseAsset[]
): GitHubReleaseAsset | undefined {
  return assets.find((a) => /^ota-manifest\.json$/i.test(a.name));
}

export async function checkAppReleaseUpdate(
  appRepoInput: string = DEFAULT_GITHUB_APP_REPO
): Promise<UpdateCheckItem> {
  const activeVersion = await getActiveAppVersion();
  const repo = normalizeGitHubRepo(appRepoInput || DEFAULT_GITHUB_APP_REPO);
  if (!repo) {
    return {
      repo: '',
      currentVersion: `v${activeVersion}`,
      latestRelease: null,
      status: 'unconfigured',
    };
  }

  try {
    const release = await fetchLatestGitHubRelease(repo, {
      includePrereleaseFallback: true,
    });
    if (!release || !release.tagName) {
      return {
        repo,
        currentVersion: `v${activeVersion}`,
        latestRelease: null,
        status: 'up-to-date',
      };
    }

    const cmp = compareVersions(activeVersion, release.tagName);
    return {
      repo,
      currentVersion: `v${activeVersion}`,
      latestRelease: release,
      status: cmp > 0 ? 'update-available' : 'up-to-date',
      otaBundleAsset: pickOtaBundleAsset(release.assets),
      otaManifestAsset: pickOtaManifestAsset(release.assets),
      recommendedAsset: pickRecommendedAsset(release.assets, 'app'),
    };
  } catch (err) {
    return {
      repo,
      currentVersion: `v${activeVersion}`,
      latestRelease: null,
      status: 'error',
      errorMessage:
        err instanceof Error ? err.message : 'Không thể kiểm tra cập nhật từ GitHub.',
    };
  }
}

export async function checkDictionaryReleaseUpdate(
  currentDictTag: string
): Promise<UpdateCheckItem> {
  const current = currentDictTag || 'v20260411';
  try {
    const release = await fetchLatestGitHubRelease(TUDIEN_GITHUB_REPO, {
      preferStardictAsset: true,
    });
    if (!release || !release.tagName) {
      return {
        repo: TUDIEN_GITHUB_REPO,
        currentVersion: current,
        latestRelease: null,
        status: 'up-to-date',
      };
    }

    const cmp = compareVersions(current, release.tagName);
    return {
      repo: TUDIEN_GITHUB_REPO,
      currentVersion: current,
      latestRelease: release,
      status: cmp > 0 ? 'update-available' : 'up-to-date',
      recommendedAsset: pickRecommendedAsset(release.assets, 'dictionary'),
    };
  } catch (err) {
    return {
      repo: TUDIEN_GITHUB_REPO,
      currentVersion: current,
      latestRelease: null,
      status: 'error',
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Không thể kiểm tra bản cập nhật dữ liệu redphx/tudien.',
    };
  }
}

export function loadCachedUpdateReport(): FullUpdateReport | null {
  try {
    const raw = localStorage.getItem(UPDATE_CACHE_KEY);
    return raw ? (JSON.parse(raw) as FullUpdateReport) : null;
  } catch {
    return null;
  }
}

function saveCachedUpdateReport(report: FullUpdateReport): void {
  try {
    localStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify(report));
  } catch {
    // ignore
  }
}

export async function checkAllGitHubUpdates(params: {
  currentDictTag: string;
  force?: boolean;
}): Promise<FullUpdateReport> {
  const normalizedRepo = normalizeGitHubRepo(DEFAULT_GITHUB_APP_REPO);
  if (!params.force) {
    const cached = loadCachedUpdateReport();
    if (
      cached &&
      Date.now() - cached.checkedAt < AUTO_CHECK_COOLDOWN_MS &&
      cached.app.repo === normalizedRepo &&
      cached.dictionary.currentVersion === (params.currentDictTag || 'v20260411')
    ) {
      return cached;
    }
  }

  const [app, dictionary] = await Promise.all([
    checkAppReleaseUpdate(normalizedRepo),
    checkDictionaryReleaseUpdate(params.currentDictTag),
  ]);

  const report: FullUpdateReport = {
    checkedAt: Date.now(),
    app,
    dictionary,
  };
  saveCachedUpdateReport(report);
  return report;
}

export function hasPendingUpdate(report: FullUpdateReport | null): boolean {
  if (!report) return false;
  return (
    report.app.status === 'update-available' ||
    report.dictionary.status === 'update-available'
  );
}

export function getDismissedUpdateSignature(): string {
  try {
    return localStorage.getItem(DISMISSED_VERSION_KEY) || '';
  } catch {
    return '';
  }
}

export function getUpdateSignature(report: FullUpdateReport | null): string {
  if (!report) return '';
  const appTag =
    report.app.status === 'update-available' ? report.app.latestRelease?.tagName || '' : '';
  const dictTag =
    report.dictionary.status === 'update-available'
      ? report.dictionary.latestRelease?.tagName || ''
      : '';
  return `${appTag}|${dictTag}`;
}

export function dismissUpdateBanner(report: FullUpdateReport): void {
  try {
    localStorage.setItem(DISMISSED_VERSION_KEY, getUpdateSignature(report));
  } catch {
    // ignore
  }
}

export function openExternalReleaseUrl(url: string): void {
  if (!url) return;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function refreshWebAppToLatest(): Promise<void> {
  try {
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // ignore
  }
  window.location.reload();
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
