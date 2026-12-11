/**
 * Pronunciation & Text-to-Speech service supporting:
 * 1. Direct Wikimedia Commons audio URLs from Wiktionary (when available & playable)
 * 2. Web Speech API (en-US / en-GB) across Web, Android WebView, and iOS WKWebView
 */

let currentAudio: HTMLAudioElement | null = null;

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

export function speakWord(word: string, lang: 'en-US' | 'en-GB' = 'en-US'): boolean {
  stopSpeaking();
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = lang;
  utterance.rate = 0.94;
  utterance.pitch = 1.0;

  const voices = synth.getVoices();
  if (voices.length > 0) {
    const exactVoice =
      voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
    if (exactVoice) {
      utterance.voice = exactVoice;
    }
  }

  synth.speak(utterance);
  return true;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}
