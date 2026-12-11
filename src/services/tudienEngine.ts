import { gunzipSync } from 'fflate';
import type { DictMeta, SearchSuggestion, TudienEntry } from '../types/dictionary';
import { parseTudienHtml } from './tudienParser';

interface IndexShard {
  w: string[]; // original words
  b: number[]; // block id
  o: number[]; // byte offset inside block
  l: number[]; // byte length inside block
  lower: string[]; // precomputed lowercase words
}

const textDecoder = new TextDecoder('utf-8');

function getBucket(word: string): string {
  const ch = (word[0] || '_').toLowerCase();
  return ch >= 'a' && ch <= 'z' ? ch : '_';
}

function maybeGunzip(bytes: Uint8Array): Uint8Array {
  // Check gzip magic bytes 0x1f 0x8b (in case a dev server or CDN auto-decompressed it)
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return gunzipSync(bytes);
  }
  return bytes;
}

class TudienEngine {
  private metaPromise: Promise<DictMeta> | null = null;
  private shardCache = new Map<string, Promise<IndexShard>>();
  private blockCache = new Map<number, Uint8Array>();
  private blockInFlight = new Map<number, Promise<Uint8Array>>();
  private readonly MAX_CACHED_BLOCKS = 24;

  async getMeta(): Promise<DictMeta> {
    if (!this.metaPromise) {
      this.metaPromise = fetch('./dict/meta.json').then((res) => {
        if (!res.ok) {
          throw new Error(`Không thể tải dữ liệu từ điển offline (${res.status})`);
        }
        return res.json() as Promise<DictMeta>;
      });
    }
    return this.metaPromise;
  }

  private async loadShard(bucket: string): Promise<IndexShard> {
    let pending = this.shardCache.get(bucket);
    if (!pending) {
      pending = (async () => {
        const res = await fetch(`./dict/idx/${bucket}.json.gz`);
        if (!res.ok) {
          return { w: [], b: [], o: [], l: [], lower: [] };
        }
        const raw = new Uint8Array(await res.arrayBuffer());
        const jsonBytes = maybeGunzip(raw);
        const parsed = JSON.parse(textDecoder.decode(jsonBytes)) as Omit<IndexShard, 'lower'>;
        const lower = parsed.w.map((w) => w.toLowerCase());
        return { ...parsed, lower };
      })();
      this.shardCache.set(bucket, pending);
    }
    return pending;
  }

  private async loadBlock(blockId: number): Promise<Uint8Array> {
    const cached = this.blockCache.get(blockId);
    if (cached) {
      // Refresh LRU order
      this.blockCache.delete(blockId);
      this.blockCache.set(blockId, cached);
      return cached;
    }

    let inFlight = this.blockInFlight.get(blockId);
    if (!inFlight) {
      inFlight = (async () => {
        const res = await fetch(`./dict/blocks/b${blockId}.gz`);
        if (!res.ok) {
          throw new Error(`Không thể đọc block từ điển b${blockId}`);
        }
        const raw = new Uint8Array(await res.arrayBuffer());
        const decompressed = maybeGunzip(raw);
        this.blockCache.set(blockId, decompressed);
        if (this.blockCache.size > this.MAX_CACHED_BLOCKS) {
          const oldestKey = this.blockCache.keys().next().value;
          if (oldestKey !== undefined) this.blockCache.delete(oldestKey);
        }
        return decompressed;
      })().finally(() => {
        this.blockInFlight.delete(blockId);
      });
      this.blockInFlight.set(blockId, inFlight);
    }

    return inFlight;
  }

  /**
   * Binary search for first index where lower[i] >= prefix
   */
  private lowerBound(arr: string[], target: string): number {
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (arr[mid] < target) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return lo;
  }

  async search(query: string, limit = 18): Promise<SearchSuggestion[]> {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const lowerQuery = trimmed.toLowerCase();
    const bucket = getBucket(lowerQuery);
    const shard = await this.loadShard(bucket);
    if (shard.w.length === 0) return [];

    const results: SearchSuggestion[] = [];
    const seen = new Set<string>();

    // 1. Fast O(log N) prefix matches
    const startIdx = this.lowerBound(shard.lower, lowerQuery);
    for (let i = startIdx; i < shard.lower.length && results.length < limit; i++) {
      const lw = shard.lower[i];
      if (!lw.startsWith(lowerQuery)) break;
      if (seen.has(lw)) continue;
      seen.add(lw);
      results.push({
        word: shard.w[i],
        source: 'tudien',
        exact: lw === lowerQuery,
      });
    }

    // 2. If few prefix matches, scan shard for substring / phrase matches containing the query
    if (results.length < Math.min(limit, 8) && lowerQuery.length >= 2) {
      for (let i = 0; i < shard.lower.length && results.length < limit; i++) {
        const lw = shard.lower[i];
        if (seen.has(lw)) continue;
        if (lw.includes(lowerQuery)) {
          seen.add(lw);
          results.push({
            word: shard.w[i],
            source: 'tudien',
          });
        }
      }
    }

    // Sort exact match first, then shorter prefix matches
    results.sort((a, b) => {
      if (a.exact && !b.exact) return -1;
      if (!a.exact && b.exact) return 1;
      const aStarts = a.word.toLowerCase().startsWith(lowerQuery) ? 0 : 1;
      const bStarts = b.word.toLowerCase().startsWith(lowerQuery) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.word.length - b.word.length;
    });

    return results.slice(0, limit);
  }

  async lookup(word: string): Promise<TudienEntry | null> {
    const trimmed = word.trim();
    if (!trimmed) return null;

    const lowerTarget = trimmed.toLowerCase();
    const bucket = getBucket(lowerTarget);
    const shard = await this.loadShard(bucket);
    if (shard.w.length === 0) return null;

    // Find exact match (prefer exact case, fall back to case-insensitive)
    let matchedIdx = -1;
    const startIdx = this.lowerBound(shard.lower, lowerTarget);
    for (let i = startIdx; i < shard.lower.length && shard.lower[i] === lowerTarget; i++) {
      if (shard.w[i] === trimmed) {
        matchedIdx = i;
        break;
      }
      if (matchedIdx === -1) {
        matchedIdx = i;
      }
    }

    // Try stripping common punctuation / trailing 's' / hyphen variation if not found
    if (matchedIdx === -1) {
      const normalized = lowerTarget.replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
      if (normalized && normalized !== lowerTarget) {
        return this.lookup(normalized);
      }
      return null;
    }

    const blockId = shard.b[matchedIdx];
    const offset = shard.o[matchedIdx];
    const length = shard.l[matchedIdx];
    const matchedWord = shard.w[matchedIdx];

    const blockBytes = await this.loadBlock(blockId);
    const html = textDecoder.decode(blockBytes.subarray(offset, offset + length));
    return parseTudienHtml(trimmed, matchedWord, html);
  }

  /**
   * Pick deterministic Word of the Day from featuredWords
   */
  async getWordOfTheDay(): Promise<string> {
    try {
      const meta = await this.getMeta();
      const list = meta.featuredWords;
      if (list && list.length > 0) {
        const dayIndex = Math.floor(Date.now() / 86_400_000) % list.length;
        return list[dayIndex];
      }
    } catch {
      // Fallback below
    }
    return 'serendipity';
  }
}

export const tudienEngine = new TudienEngine();
