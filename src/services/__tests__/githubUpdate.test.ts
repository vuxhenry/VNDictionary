// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  checkAppReleaseUpdate,
  compareVersions,
  formatBytes,
  normalizeGitHubRepo,
  parseSha256Digest,
} from '../githubUpdateService';

describe('githubUpdateService helpers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('normalizes GitHub repo slugs and URLs accurately', () => {
    expect(normalizeGitHubRepo('redphx/tudien')).toBe('redphx/tudien');
    expect(normalizeGitHubRepo('https://github.com/redphx/tudien')).toBe('redphx/tudien');
    expect(normalizeGitHubRepo('https://github.com/user/my-app.git/')).toBe('user/my-app');
    expect(normalizeGitHubRepo('invalid repo name')).toBe('');
    expect(normalizeGitHubRepo('')).toBe('');
  });

  it('compares SemVer and date-based release tags properly', () => {
    expect(compareVersions('1.1.0', 'v1.2.0')).toBe(1);
    expect(compareVersions('v1.1.0', 'v1.1.0')).toBe(0);
    expect(compareVersions('1.2.0', 'v1.1.9')).toBe(-1);
    expect(compareVersions('1.1.0-beta.1', 'v1.1.0')).toBe(1);
    expect(compareVersions('v20260411', 'v20260714')).toBe(1);
    expect(compareVersions('v20260411', 'v20260411')).toBe(0);
  });

  it('formats asset byte sizes clearly', () => {
    expect(formatBytes(512 * 1024)).toBe('512 KB');
    expect(formatBytes(16 * 1024 * 1024)).toBe('16.0 MB');
  });

  it('parses SHA-256 digest from GitHub release assets cleanly', () => {
    const validHash = '4e84510992b1cf3a00cecbdd776b6761730e083f6fc402d378b35b2e4123222f';
    expect(parseSha256Digest(`sha256:${validHash}`)).toBe(validHash);
    expect(parseSha256Digest(`SHA256:${validHash.toUpperCase()}`)).toBe(validHash);
    expect(parseSha256Digest(validHash)).toBe(validHash);
    expect(parseSha256Digest('sha256:short')).toBeUndefined();
    expect(parseSha256Digest(undefined)).toBeUndefined();
  });

  it('extracts otaBundleAsset sha256 checksum and otaManifestAsset from GitHub release', async () => {
    const validHash = '4e84510992b1cf3a00cecbdd776b6761730e083f6fc402d378b35b2e4123222f';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          tag_name: 'v9.9.9',
          name: 'Release v9.9.9',
          html_url: 'https://github.com/vuxhenry/VNDictionary/releases/tag/v9.9.9',
          assets: [
            {
              name: 'vndictionary-web-ota-v9.9.9.zip',
              size: 18_000_000,
              digest: `sha256:${validHash}`,
              browser_download_url:
                'https://github.com/vuxhenry/VNDictionary/releases/download/v9.9.9/vndictionary-web-ota-v9.9.9.zip',
            },
            {
              name: 'ota-manifest.json',
              size: 380,
              browser_download_url:
                'https://github.com/vuxhenry/VNDictionary/releases/download/v9.9.9/ota-manifest.json',
            },
          ],
        }),
        { status: 200 }
      )
    );

    const res = await checkAppReleaseUpdate('vuxhenry/VNDictionary');
    expect(res.status).toBe('update-available');
    expect(res.otaBundleAsset?.sha256).toBe(validHash);
    expect(res.otaManifestAsset?.name).toBe('ota-manifest.json');
  });
});
