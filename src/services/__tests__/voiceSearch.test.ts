// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

const { mockListen, mockPlatform } = vi.hoisted(() => ({
  mockListen: vi.fn(),
  mockPlatform: vi.fn(() => 'web'),
}));

vi.mock('@capacitor/core', async () => {
  const actual = await vi.importActual<typeof import('@capacitor/core')>('@capacitor/core');
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      getPlatform: mockPlatform,
      isNativePlatform: () => mockPlatform() !== 'web',
    },
    registerPlugin: () => ({
      isAvailable: vi.fn().mockResolvedValue({ available: true }),
      listen: mockListen,
    }),
  };
});

import { isVoiceSearchSupported, startVoiceSearch } from '../speechService';

describe('speechService voice search', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockListen.mockReset();
    mockPlatform.mockReturnValue('web');
  });

  it('uses NativeSpeech Capacitor plugin on Android and returns cleaned transcript', async () => {
    mockPlatform.mockReturnValue('android');
    mockListen.mockResolvedValue({ text: 'Serendipity.', cancelled: false });

    expect(isVoiceSearchSupported()).toBe(true);

    const resultPromise = new Promise<string>((resolve) => {
      startVoiceSearch('en-US', {
        onResult: (t) => resolve(t),
      });
    });

    const transcript = await resultPromise;
    expect(transcript).toBe('Serendipity');
    expect(mockListen).toHaveBeenCalledWith(
      expect.objectContaining({
        lang: 'en-US',
      })
    );
  });

  it('handles Android user cancellation gracefully without calling onError', async () => {
    mockPlatform.mockReturnValue('android');
    mockListen.mockResolvedValue({ text: '', cancelled: true });

    const onResult = vi.fn();
    const onError = vi.fn();
    const ended = new Promise<void>((resolve) => {
      startVoiceSearch('vi-VN', {
        onResult,
        onError,
        onEnd: () => resolve(),
      });
    });

    await ended;
    expect(onResult).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });
});
