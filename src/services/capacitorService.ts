import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export function getPlatformName(): string {
  const platform = Capacitor.getPlatform();
  if (platform === 'android') return 'Android (Capacitor)';
  if (platform === 'ios') return 'iOS (Capacitor)';
  return 'Web';
}

export async function triggerHapticLight(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // ignore on unsupported devices
  }
}

export async function syncStatusBarTheme(isDark: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: isDark ? '#020617' : '#ffffff' });
    }
  } catch {
    // ignore
  }
}

export async function shareWordDefinition(
  word: string,
  ipa: string | undefined,
  shortMeaning: string
): Promise<boolean> {
  const text = [
    `📖 ${word}${ipa ? ` ${ipa}` : ''}`,
    shortMeaning || 'Tra cứu bằng Từ Điển Anh - Việt (VnDictionary)',
    `Wiktionary: https://vi.wiktionary.org/wiki/${encodeURIComponent(word)}`,
  ].join('\n');

  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({
        title: `Từ điển: ${word}`,
        text,
        dialogTitle: `Chia sẻ từ "${word}"`,
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: `Từ điển: ${word}`, text });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export function registerAndroidBackHandler(onBack: () => boolean): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  const listenerPromise = CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onBack();
    if (!handled) {
      if (canGoBack) {
        window.history.back();
      } else {
        CapApp.exitApp();
      }
    }
  });

  return () => {
    listenerPromise.then((handle) => handle.remove()).catch(() => {});
  };
}
