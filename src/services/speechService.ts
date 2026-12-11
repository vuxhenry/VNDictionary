import { Capacitor, registerPlugin } from '@capacitor/core';
import type { SpeechRateOption, WiktionaryAudio } from '../types/dictionary';

/**
 * Pronunciation, Text-to-Speech & Voice Search service supporting:
 * 1. Direct Wikimedia Commons audio URLs from Wiktionary (prioritized when matching preferred accent)
 * 2. Web Speech API (en-US / en-GB) with adjustable speed (normal / slow) & voiceschanged preloading
 * 3. Native Android RecognizerIntent plugin (NativeSpeech) + Web Speech Recognition API for voice search
 */

interface NativeSpeechPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  listen(options: { lang?: string; prompt?: string }): Promise<{
    text?: string;
    matches?: string[];
    cancelled?: boolean;
  }>;
}

const NativeSpeech = registerPlugin<NativeSpeechPlugin>('NativeSpeech');

let currentAudio: HTMLAudioElement | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let voicesBound = false;

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const list = window.speechSynthesis.getVoices();
  if (list.length > 0) {
    cachedVoices = list;
  }
  return cachedVoices;
}

function ensureVoicesPreloaded(): void {
  if (voicesBound || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  voicesBound = true;
  refreshVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    refreshVoices();
  });
}

// Kick off voice preload early so first tap picks the right US/UK voice immediately
ensureVoicesPreloaded();

export function stopSpeaking(): void {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export async function playAudioUrl(url: string, playbackRate = 1.0): Promise<boolean> {
  stopSpeaking();
  return new Promise((resolve) => {
    try {
      const audio = new Audio(url);
      audio.playbackRate = playbackRate;
      currentAudio = audio;
      audio.onended = () => {
        if (currentAudio === audio) currentAudio = null;
        resolve(true);
      };
      audio.onerror = () => {
        if (currentAudio === audio) currentAudio = null;
        resolve(false);
      };
      audio.play().catch(() => {
        if (currentAudio === audio) currentAudio = null;
        resolve(false);
      });
    } catch {
      resolve(false);
    }
  });
}

function pickVoice(
  voices: SpeechSynthesisVoice[],
  lang: 'en-US' | 'en-GB'
): SpeechSynthesisVoice | undefined {
  const target = lang.toLowerCase();
  const targetDash = target.replace('_', '-');

  return (
    voices.find((v) => v.lang.toLowerCase().replace('_', '-') === targetDash && v.localService) ||
    voices.find((v) => v.lang.toLowerCase().replace('_', '-') === targetDash) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(target.slice(0, 2)))
  );
}

export function resolveSpeechRate(rate: SpeechRateOption | number = 'normal'): number {
  if (typeof rate === 'number') return Math.max(0.5, Math.min(1.5, rate));
  return rate === 'slow' ? 0.68 : 0.94;
}

export function speakWord(
  word: string,
  lang: 'en-US' | 'en-GB' = 'en-US',
  rate: SpeechRateOption | number = 'normal'
): boolean {
  stopSpeaking();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  ensureVoicesPreloaded();
  const synth = window.speechSynthesis;
  const voices = refreshVoices();
  const numericRate = resolveSpeechRate(rate);

  const startSpeak = (voiceList: SpeechSynthesisVoice[]) => {
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = lang;
    utterance.rate = numericRate;
    utterance.pitch = 1.0;

    const match = pickVoice(voiceList, lang);
    if (match) {
      utterance.voice = match;
    }

    synth.speak(utterance);
  };

  // On Chrome Android / Safari iOS, voices may still be loading on very first call
  if (voices.length === 0 && typeof synth.addEventListener === 'function') {
    let spoken = false;
    const onVoices = () => {
      if (spoken) return;
      spoken = true;
      synth.removeEventListener('voiceschanged', onVoices);
      startSpeak(refreshVoices());
    };
    synth.addEventListener('voiceschanged', onVoices);
    window.setTimeout(() => {
      if (spoken) return;
      spoken = true;
      synth.removeEventListener('voiceschanged', onVoices);
      startSpeak(refreshVoices());
    }, 220);
    return true;
  }

  startSpeak(voices);
  return true;
}

/**
 * Pick matching Wikimedia Commons real human audio when available,
 * falling back seamlessly to Web Speech API TTS.
 */
export async function speakWordSmart(
  word: string,
  lang: 'en-US' | 'en-GB' = 'en-US',
  wiktionaryAudio?: WiktionaryAudio[],
  rate: SpeechRateOption | number = 'normal'
): Promise<boolean> {
  if (wiktionaryAudio && wiktionaryAudio.length > 0) {
    const wantUk = lang === 'en-GB';
    const matchesAccent = (a: WiktionaryAudio) => {
      const text = `${a.label} ${a.fileName}`.toLowerCase();
      if (wantUk) return /\b(uk|gb|rp|london|british|en-uk|en-gb)\b/.test(text);
      return /\b(us|usa|am|american|california|en-us)\b/.test(text);
    };

    const preferred =
      wiktionaryAudio.find((a) => a.url && matchesAccent(a)) ||
      wiktionaryAudio.find((a) => a.url);

    if (preferred?.url) {
      const playbackRate = rate === 'slow' ? 0.72 : typeof rate === 'number' ? rate : 1.0;
      const ok = await playAudioUrl(preferred.url, playbackRate);
      if (ok) return true;
    }
  }

  return speakWord(word, lang, rate);
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: { transcript?: string };
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous?: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart?: (() => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function cleanTranscript(raw: string): string {
  return raw.replace(/[.?!,;]+$/g, '').trim();
}

export function isVoiceSearchSupported(): boolean {
  if (Capacitor.getPlatform() === 'android') {
    return true;
  }
  return getSpeechRecognitionCtor() !== null;
}

export function startVoiceSearch(
  lang: 'en-US' | 'en-GB' | 'vi-VN',
  callbacks: {
    onStart?: () => void;
    onInterim?: (transcript: string) => void;
    onResult: (transcript: string) => void;
    onError?: (message: string) => void;
    onEnd?: () => void;
  }
): (() => void) | null {
  stopSpeaking();

  // 1. Native Android: use NativeSpeech Capacitor plugin (Android RecognizerIntent)
  if (Capacitor.getPlatform() === 'android') {
    let cancelled = false;
    const prompt =
      lang === 'vi-VN' ? 'Nói từ tiếng Việt cần tra...' : 'Nói từ tiếng Anh cần tra...';

    callbacks.onStart?.();
    NativeSpeech.listen({ lang, prompt })
      .then((res) => {
        if (cancelled) return;
        if (!res.cancelled && res.text?.trim()) {
          callbacks.onResult(cleanTranscript(res.text));
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const rawMsg = err instanceof Error ? err.message : String(err || '');
        if (/not implemented|UNIMPLEMENTED/i.test(rawMsg)) {
          // Older APK before v1.3.2 without NativeSpeechPlugin compiled in:
          callbacks.onError?.(
            'Cần cài bản APK v1.3.2 mới để kích hoạt nhận diện giọng nói trên Android.'
          );
        } else {
          callbacks.onError?.(
            rawMsg || 'Không thể khởi động nhận diện giọng nói trên thiết bị Android này.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          callbacks.onEnd?.();
        }
      });

    return () => {
      cancelled = true;
      callbacks.onEnd?.();
    };
  }

  // 2. Web / Desktop / Safari: use Web Speech Recognition API
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    callbacks.onError?.('Trình duyệt yêu cầu mở qua HTTPS hoặc localhost để dùng micro.');
    return null;
  }

  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    callbacks.onError?.('Trình duyệt này chưa hỗ trợ tìm kiếm bằng giọng nói (hãy dùng Chrome/Edge).');
    return null;
  }

  try {
    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    let finalEmitted = false;
    let latestTranscript = '';

    recognition.onstart = () => {
      callbacks.onStart?.();
    };

    recognition.onresult = (event) => {
      let combined = '';
      let hasFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        const res = event.results[i];
        const piece = res?.[0]?.transcript || '';
        combined += piece;
        if (res?.isFinal) hasFinal = true;
      }

      const cleaned = cleanTranscript(combined);
      if (!cleaned) return;
      latestTranscript = cleaned;

      if (hasFinal) {
        finalEmitted = true;
        callbacks.onResult(cleaned);
      } else {
        callbacks.onInterim?.(cleaned);
      }
    };

    recognition.onerror = (event) => {
      const err = event.error || 'unknown';
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        callbacks.onError?.('Vui lòng cấp quyền micro cho trình duyệt để tìm kiếm bằng giọng nói.');
      } else if (err === 'no-speech') {
        callbacks.onError?.('Không nghe thấy giọng nói, hãy nói gần micro và thử lại.');
      } else if (err === 'audio-capture') {
        callbacks.onError?.('Không tìm thấy micro trên thiết bị này.');
      } else if (err === 'network') {
        callbacks.onError?.(
          'Nhận diện giọng nói trên trình duyệt cần kết nối mạng (hoặc dùng Chrome/Edge).'
        );
      } else if (err !== 'aborted') {
        callbacks.onError?.(`Không thể nhận diện giọng nói (${err}).`);
      }
    };

    recognition.onend = () => {
      if (!finalEmitted && latestTranscript) {
        finalEmitted = true;
        callbacks.onResult(latestTranscript);
      }
      callbacks.onEnd?.();
    };

    recognition.start();
    return () => {
      try {
        recognition.stop();
      } catch {
        try {
          recognition.abort?.();
        } catch {
          // ignore
        }
      }
    };
  } catch {
    callbacks.onError?.('Không thể khởi động nhận diện giọng nói trên trình duyệt này.');
    return null;
  }
}
