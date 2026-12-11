// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  compareVersions,
  formatBytes,
  normalizeGitHubRepo,
} from '../githubUpdateService';

describe('githubUpdateService helpers', () => {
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
});
