import { Capacitor } from '@capacitor/core';

const PWA_CACHE_PREFIX = 'vndictionary-pwa-';

export function isWebPwaSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    !Capacitor.isNativePlatform() &&
    'serviceWorker' in navigator &&
    'caches' in window
  );
}

/**
 * Register the offline Service Worker on Web platforms only.
 * Native Capacitor (Android/iOS) already bundles all assets locally and uses OTA updater,
 * so skipping SW on native avoids interfering with @capgo/capacitor-updater.
 */
export function registerWebServiceWorker(): void {
  if (!isWebPwaSupported()) return;
  if (import.meta.env.DEV) return; // Avoid stale SW caching during Vite HMR dev server

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore registration failure on unsupported/restricted origins
    });
  });
}

export async function getPwaCachedFileCount(): Promise<number> {
  if (!isWebPwaSupported()) return 0;
  try {
    const names = await caches.keys();
    let total = 0;
    for (const name of names) {
      if (!name.startsWith(PWA_CACHE_PREFIX)) continue;
      const cache = await caches.open(name);
      const keys = await cache.keys();
      total += keys.length;
    }
    return total;
  } catch {
    return 0;
  }
}

export async function clearPwaOfflineCache(): Promise<number> {
  if (!isWebPwaSupported()) return 0;
  try {
    const names = await caches.keys();
    let deleted = 0;
    for (const name of names) {
      if (!name.startsWith(PWA_CACHE_PREFIX)) continue;
      const cache = await caches.open(name);
      const keys = await cache.keys();
      deleted += keys.length;
      await caches.delete(name);
    }
    return deleted;
  } catch {
    return 0;
  }
}

/**
 * Pre-cache all index shards (a-z, _), CEFR levels (a1-c2), and meta.json into browser Cache Storage
 * so Web users can search suggestions & browse CEFR lists 100% offline.
 */
export async function precacheCoreDictionary(
  onProgress?: (done: number, total: number) => void
): Promise<number> {
  if (!isWebPwaSupported()) return 0;
  const buckets = [...'abcdefghijklmnopqrstuvwxyz'.split(''), '_'];
  const urls = [
    './dict/meta.json',
    ...buckets.map((b) => `./dict/idx/${b}.vdb`),
    ...['a1', 'a2', 'b1', 'b2', 'c1', 'c2'].map((lvl) => `./dict/cefr/${lvl}.vdb`),
  ];

  const cache = await caches.open('vndictionary-pwa-v1.3.0');
  let done = 0;
  for (const url of urls) {
    try {
      const existing = await cache.match(url);
      if (!existing) {
        const res = await fetch(url);
        if (res.ok) {
          await cache.put(url, res);
        }
      }
    } catch {
      // continue on individual shard failure
    }
    done++;
    onProgress?.(done, urls.length);
  }
  return done;
}
