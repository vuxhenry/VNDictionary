import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Keyboard } from '@capacitor/keyboard';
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

export async function triggerHapticMedium(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Medium });
  } catch {
    // ignore
  }
}

export async function triggerHapticSuccess(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {
    // ignore
  }
}

export async function hideKeyboard(): Promise<void> {
  if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Keyboard.hide();
  } catch {
    // ignore if keyboard is already hidden
  }
}

/**
 * Subscribe to soft keyboard visibility changes on native Android/iOS (Capacitor Keyboard)
 * and mobile Web browsers (visualViewport shrink heuristic).
 */
export function subscribeKeyboardVisibility(onChange: (open: boolean) => void): () => void {
  if (Capacitor.isNativePlatform()) {
    const showPromise = Keyboard.addListener('keyboardWillShow', () => onChange(true));
    const hidePromise = Keyboard.addListener('keyboardWillHide', () => onChange(false));
    const didShowPromise = Keyboard.addListener('keyboardDidShow', () => onChange(true));
    const didHidePromise = Keyboard.addListener('keyboardDidHide', () => onChange(false));

    return () => {
      showPromise.then((h) => h.remove()).catch(() => {});
      hidePromise.then((h) => h.remove()).catch(() => {});
      didShowPromise.then((h) => h.remove()).catch(() => {});
      didHidePromise.then((h) => h.remove()).catch(() => {});
    };
  }

  if (typeof window === 'undefined' || !window.visualViewport) {
    return () => {};
  }

  const vv = window.visualViewport;
  let baselineHeight = Math.max(window.innerHeight, vv.height);

  const handleResize = () => {
    if (window.innerHeight > baselineHeight) {
      baselineHeight = window.innerHeight;
    }
    const heightDiff = baselineHeight - vv.height;
    const isInputFocused =
      document.activeElement?.tagName === 'INPUT' ||
      document.activeElement?.tagName === 'TEXTAREA';
    onChange(isInputFocused && heightDiff > 140);
  };

  vv.addEventListener('resize', handleResize);
  return () => vv.removeEventListener('resize', handleResize);
}

export async function syncStatusBarTheme(isDark: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: isDark ? '#050914' : '#eef3fb' });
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

/**
 * Subscribe to external text-selection lookup intents (Android ACTION_PROCESS_TEXT / ACTION_SEND).
 */
export function subscribeExternalWordLookup(onWord: (word: string) => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const win = window as unknown as { __VNDICT_PENDING_WORD__?: string };
  if (typeof win.__VNDICT_PENDING_WORD__ === 'string' && win.__VNDICT_PENDING_WORD__.trim()) {
    const pending = win.__VNDICT_PENDING_WORD__.trim();
    delete win.__VNDICT_PENDING_WORD__;
    window.setTimeout(() => onWord(pending), 0);
  }

  const handler = (event: Event) => {
    const detail = (event as CustomEvent<string>).detail;
    if (typeof detail === 'string' && detail.trim()) {
      delete win.__VNDICT_PENDING_WORD__;
      onWord(detail.trim());
    }
  };

  window.addEventListener('vndict:lookup', handler);
  return () => window.removeEventListener('vndict:lookup', handler);
}
