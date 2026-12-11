import { gunzipSync } from 'fflate';
import type {
  CefrLevel,
  CefrWordItem,
  DictMeta,
  SearchSuggestion,
  TudienEntry,
  ViEnResult,
} from '../types/dictionary';
import { parseTudienHtml } from './tudienParser';

interface IndexShard {
  w: string[]; // original words
  b: number[]; // block id
  o: number[]; // byte offset inside block
  l: number[]; // byte length inside block
  lower: string[]; // precomputed lowercase words
}

interface CefrShardRaw {
  w: string[];
  i: string[];
  m: string[];
}

interface ViShardRaw {
  k: string[]; // normalized ascii vietnamese phrases (sorted)
  v: string[]; // display vietnamese phrases
  e: string[][]; // ranked english words
}

const textDecoder = new TextDecoder('utf-8');

const PHONETIC_NEIGHBORS: Record<string, string[]> = {
  c: ['k', 's'],
  k: ['c', 'q'],
  s: ['c', 'z'],
  z: ['s'],
  f: ['p'],
  p: ['f'],
  g: ['j'],
  j: ['g'],
  i: ['e', 'y'],
  e: ['i', 'a'],
  a: ['e', 'o'],
  o: ['u', 'a'],
  u: ['o'],
  w: ['r', 'v'],
  r: ['w'],
  n: ['k'],
};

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

export function normalizeVietnamese(text: string): string {
  return text
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hasVietnameseDiacritics(text: string): boolean {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(
    text
  );
}

/**
 * Generate candidate root stems for inflected English words when exact match fails.
 */
export function generateStemCandidates(word: string): string[] {
  const lower = word.toLowerCase().trim();
  if (lower.length < 4 || !/^[a-z'-]+$/.test(lower)) return [];

  const out: string[] = [];
  const push = (c: string) => {
    if (c.length >= 2 && c !== lower && !out.includes(c)) out.push(c);
  };

  if (lower.endsWith('ies') && lower.length > 4) push(lower.slice(0, -3) + 'y');
  if (lower.endsWith('ves') && lower.length > 4) {
    push(lower.slice(0, -3) + 'f');
    push(lower.slice(0, -3) + 'fe');
  }
  if (lower.endsWith('es') && lower.length > 3) push(lower.slice(0, -2));
  if (lower.endsWith('s') && !lower.endsWith('ss') && lower.length > 3) push(lower.slice(0, -1));

  if (lower.endsWith('ied') && lower.length > 4) push(lower.slice(0, -3) + 'y');
  if (lower.endsWith('ed') && lower.length > 4) {
    const stem = lower.slice(0, -2);
    push(stem);
    push(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1));
    }
  }

  if (lower.endsWith('ing') && lower.length > 5) {
    const stem = lower.slice(0, -3);
    push(stem);
    push(stem + 'e');
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      push(stem.slice(0, -1));
    }
    if (stem.endsWith('y')) push(stem.slice(0, -1) + 'ie');
  }

  if (lower.endsWith('ier') && lower.length > 4) push(lower.slice(0, -3) + 'y');
  if (lower.endsWith('iest') && lower.length > 5) push(lower.slice(0, -4) + 'y');
  if (lower.endsWith('er') && lower.length > 4) {
    push(lower.slice(0, -2));
    push(lower.slice(0, -1));
  }
  if (lower.endsWith('est') && lower.length > 5) {
    push(lower.slice(0, -3));
    push(lower.slice(0, -2));
  }
  if (lower.endsWith('ily') && lower.length > 5) push(lower.slice(0, -3) + 'y');
  if (lower.endsWith('ly') && lower.length > 4) {
    push(lower.slice(0, -2));
    push(lower.slice(0, -2) + 'e');
  }
  if (lower.includes('-')) {
    push(lower.replace(/-/g, ' '));
    push(lower.replace(/-/g, ''));
  }

  return out;
}

/**
 * Fast bounded Damerau-Levenshtein distance (returns maxDist + 1 if exceeded).
 */
export function damerauLevenshtein(a: string, b: string, maxDist = 2): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  if (m === 0) return n;
  if (n === 0) return m;

  // Compact 2D DP for short dictionary words
  const prev2 = new Int32Array(n + 1);
  const prev1 = new Int32Array(n + 1);
  const curr = new Int32Array(n + 1);

  for (let j = 0; j <= n; j++) prev1[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = i;
    const ai = a.charCodeAt(i - 1);

    for (let j = 1; j <= n; j++) {
      const cost = ai === b.charCodeAt(j - 1) ? 0 : 1;
      let val = prev1[j] + 1; // deletion
      const ins = curr[j - 1] + 1; // insertion
      if (ins < val) val = ins;
      const sub = prev1[j - 1] + cost; // substitution
      if (sub < val) val = sub;

      if (
        i > 1 &&
        j > 1 &&
        ai === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === b.charCodeAt(j - 1)
      ) {
        const trans = prev2[j - 2] + 1;
        if (trans < val) val = trans;
      }

      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (rowMin > maxDist) return maxDist + 1;
    prev2.set(prev1);
    prev1.set(curr);
  }

  return prev1[n];
}

class TudienEngine {
  private metaPromise: Promise<DictMeta> | null = null;
  private shardCache = new Map<string, Promise<IndexShard>>();
  private cefrCache = new Map<CefrLevel, Promise<CefrWordItem[]>>();
  private viShardCache = new Map<string, Promise<ViShardRaw>>();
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
        const res = await fetch(`./dict/idx/${bucket}.vdb`);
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

  private async loadViShard(bucket: string): Promise<ViShardRaw> {
    let pending = this.viShardCache.get(bucket);
    if (!pending) {
      pending = (async () => {
        const res = await fetch(`./dict/vi/${bucket}.vdb`);
        if (!res.ok) {
          return { k: [], v: [], e: [] };
        }
        const raw = new Uint8Array(await res.arrayBuffer());
        const jsonBytes = maybeGunzip(raw);
        return JSON.parse(textDecoder.decode(jsonBytes)) as ViShardRaw;
      })();
      this.viShardCache.set(bucket, pending);
    }
    return pending;
  }

  async getCefrList(level: CefrLevel): Promise<CefrWordItem[]> {
    let pending = this.cefrCache.get(level);
    if (!pending) {
      pending = (async () => {
        const res = await fetch(`./dict/cefr/${level.toLowerCase()}.vdb`);
        if (!res.ok) return [];
        const raw = new Uint8Array(await res.arrayBuffer());
        const jsonBytes = maybeGunzip(raw);
        const parsed = JSON.parse(textDecoder.decode(jsonBytes)) as CefrShardRaw;
        return parsed.w.map((word, idx) => ({
          word,
          ipa: parsed.i[idx] || '',
          shortMeaning: parsed.m[idx] || '',
          level,
        }));
      })();
      this.cefrCache.set(level, pending);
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
        const res = await fetch(`./dict/blocks/b${blockId}.vdb`);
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
   * Binary search for first index where arr[i] >= target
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

  /**
   * Search Vietnamese -> English reverse offline index (accent-insensitive).
   */
  async searchViToEn(query: string, limit = 16): Promise<ViEnResult[]> {
    const norm = normalizeVietnamese(query);
    if (norm.length < 2) return [];

    const bucket = getBucket(norm);
    const shard = await this.loadViShard(bucket);
    if (shard.k.length === 0) return [];

    const results: ViEnResult[] = [];
    const seen = new Set<string>();

    // 1. Prefix matches via binary search
    const startIdx = this.lowerBound(shard.k, norm);
    for (let i = startIdx; i < shard.k.length && results.length < limit * 2; i++) {
      const key = shard.k[i];
      if (!key.startsWith(norm)) break;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        viPhrase: shard.v[i],
        englishWords: shard.e[i],
        exact: key === norm,
      });
    }

    // 2. Substring fallback inside the bucket if few prefix results
    if (results.length < Math.min(limit, 8) && norm.length >= 3) {
      for (let i = 0; i < shard.k.length && results.length < limit * 2; i++) {
        const key = shard.k[i];
        if (seen.has(key)) continue;
        if (key.includes(norm)) {
          seen.add(key);
          results.push({
            viPhrase: shard.v[i],
            englishWords: shard.e[i],
          });
        }
      }
    }

    // Prefer exact matches and phrases matching diacritics closely when user typed accents
    const lowerRaw = query.trim().toLowerCase();
    const userHasAccents = hasVietnameseDiacritics(lowerRaw);

    results.sort((a, b) => {
      if (a.exact && !b.exact) return -1;
      if (!a.exact && b.exact) return 1;
      if (userHasAccents) {
        const aAcc = a.viPhrase.toLowerCase().startsWith(lowerRaw) ? 0 : 1;
        const bAcc = b.viPhrase.toLowerCase().startsWith(lowerRaw) ? 0 : 1;
        if (aAcc !== bAcc) return aAcc - bAcc;
      }
      return a.viPhrase.length - b.viPhrase.length;
    });

    return results.slice(0, limit);
  }

  /**
   * Fuzzy spell-check ("Did you mean...?") using bounded Damerau-Levenshtein distance.
   */
  async suggestSpelling(word: string, limit = 6): Promise<string[]> {
    const cleaned = word.trim().toLowerCase();
    if (cleaned.length < 2 || cleaned.length > 32) return [];

    const maxDist = cleaned.length <= 4 ? 1 : 2;
    const primaryBucket = getBucket(cleaned);
    const bucketsToScan = new Set<string>([primaryBucket]);

    // Check swapped first-two letters and phonetic neighbors (e.g. phychology -> psychology, recieve -> receive)
    if (cleaned.length >= 2) {
      const secondBucket = getBucket(cleaned[1]);
      if (secondBucket !== '_') bucketsToScan.add(secondBucket);
    }
    for (const neighbor of PHONETIC_NEIGHBORS[primaryBucket] || []) {
      bucketsToScan.add(neighbor);
    }

    const candidates: Array<{ word: string; dist: number; diffLen: number }> = [];
    const seen = new Set<string>();

    for (const b of bucketsToScan) {
      const shard = await this.loadShard(b);
      for (let i = 0; i < shard.lower.length; i++) {
        const lw = shard.lower[i];
        if (lw === cleaned || seen.has(lw)) continue;
        // Skip multi-word phrases for single-word spellcheck
        if (!cleaned.includes(' ') && lw.includes(' ')) continue;
        if (Math.abs(lw.length - cleaned.length) > maxDist) continue;

        const dist = damerauLevenshtein(cleaned, lw, maxDist);
        if (dist <= maxDist) {
          seen.add(lw);
          candidates.push({
            word: shard.w[i],
            dist,
            diffLen: Math.abs(lw.length - cleaned.length),
          });
        }
      }
    }

    candidates.sort((a, b) => {
      if (a.dist !== b.dist) return a.dist - b.dist;
      const aSameStart = a.word.toLowerCase()[0] === cleaned[0] ? 0 : 1;
      const bSameStart = b.word.toLowerCase()[0] === cleaned[0] ? 0 : 1;
      if (aSameStart !== bSameStart) return aSameStart - bSameStart;
      if (a.diffLen !== b.diffLen) return a.diffLen - b.diffLen;
      return a.word.length - b.word.length;
    });

    return candidates.slice(0, limit).map((c) => c.word);
  }

  private async lookupExact(trimmed: string): Promise<TudienEntry | null> {
    const lowerTarget = trimmed.toLowerCase();
    const bucket = getBucket(lowerTarget);
    const shard = await this.loadShard(bucket);
    if (shard.w.length === 0) return null;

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

    if (matchedIdx === -1) return null;

    const blockId = shard.b[matchedIdx];
    const offset = shard.o[matchedIdx];
    const length = shard.l[matchedIdx];
    const matchedWord = shard.w[matchedIdx];

    const blockBytes = await this.loadBlock(blockId);
    const html = textDecoder.decode(blockBytes.subarray(offset, offset + length));
    return parseTudienHtml(trimmed, matchedWord, html);
  }

  async lookup(word: string): Promise<TudienEntry | null> {
    const trimmed = word.trim();
    if (!trimmed) return null;

    const exact = await this.lookupExact(trimmed);
    if (exact) return exact;

    // Try stripping common outer punctuation
    const normalized = trimmed.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, '');
    if (normalized && normalized.toLowerCase() !== trimmed.toLowerCase()) {
      const strippedMatch = await this.lookupExact(normalized);
      if (strippedMatch) return strippedMatch;
    }

    // Fallback: try English lemmatization stems (e.g. "unbelievably" -> "unbelievable", "re-evaluating" -> "reevaluating")
    const stems = generateStemCandidates(normalized || trimmed);
    for (const stem of stems) {
      const stemMatch = await this.lookupExact(stem);
      if (stemMatch) {
        return {
          ...stemMatch,
          queryWord: trimmed,
          matchedViaStem: stemMatch.matchedWord,
        };
      }
    }

    return null;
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

  /**
   * Pick a random featured word (excluding the current word if possible)
   */
  async getRandomWord(exclude?: string): Promise<string> {
    try {
      const meta = await this.getMeta();
      const list = meta.featuredWords;
      if (list && list.length > 1) {
        const ex = exclude?.toLowerCase();
        const pool = ex ? list.filter((w) => w.toLowerCase() !== ex) : list;
        return pool[Math.floor(Math.random() * pool.length)] || list[0];
      }
    } catch {
      // Fallback below
    }
    return 'resilience';
  }
}

export const tudienEngine = new TudienEngine();
