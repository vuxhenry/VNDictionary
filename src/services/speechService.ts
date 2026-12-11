/**
 * Pronunciation & Text-to-Speech service supporting:
 * 1. Direct Wikimedia Commons audio URLs from Wiktionary (when available & playable)
 * 2. Web Speech API (en-US / en-GB) with voiceschanged preloading for Chrome Android & Safari iOS
 */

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

export async function playAudioUrl(url: string): Promise<boolean> {
  stopSpeaking();
  return new Promise((resolve) => {
    try {
      const audio = new Audio(url);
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

function pickVoice(voices: SpeechSynthesisVoice[], lang: 'en-US' | 'en-GB'): SpeechSynthesisVoice | undefined {
  const target = lang.toLowerCase();
  const targetDash = target.replace('_', '-');

  return (
    voices.find((v) => v.lang.toLowerCase().replace('_', '-') === targetDash && v.localService) ||
    voices.find((v) => v.lang.toLowerCase().replace('_', '-') === targetDash) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(target.slice(0, 2)))
  );
}

export function speakWord(word: string, lang: 'en-US' | 'en-GB' = 'en-US'): boolean {
  stopSpeaking();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  ensureVoicesPreloaded();
  const synth = window.speechSynthesis;
  const voices = refreshVoices();

  const startSpeak = (voiceList: SpeechSynthesisVoice[]) => {
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = lang;
    utterance.rate = 0.94;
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

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}
