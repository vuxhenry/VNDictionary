#!/usr/bin/env node
/**
 * Build offline dictionary shards from redphx/tudien StarDict release.
 *
 * Output structure in public/dict/:
 *   meta.json           - metadata, word counts, bucket info, featured words
 *   idx/<bucket>.vdb    - gzipped compact parallel-array index per first letter (a-z, _)
 *   blocks/b<n>.vdb     - ~256KB uncompressed (~35KB gzipped) HTML definition chunks
 *
 * NOTE: We intentionally use the neutral `.vdb` extension instead of `.gz` because
 * Android AAPT2 automatically strips `.gz` extensions and decompresses `.gz` files
 * inside APK assets, which would cause 404 errors in Capacitor Android WebView.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DEFAULT_RELEASE_TAG = 'v20260411';
const DEFAULT_ZIP_URL = `https://github.com/redphx/tudien/releases/download/${DEFAULT_RELEASE_TAG}/tudien-stardict-en-vi-20260411.zip`;
const RAW_DIR = path.join(ROOT, 'data', 'raw');
const STARDICT_DIR = path.join(RAW_DIR, 'stardict');
const OUT_DIR = path.join(ROOT, 'public', 'dict');
const IDX_OUT_DIR = path.join(OUT_DIR, 'idx');
const BLOCKS_OUT_DIR = path.join(OUT_DIR, 'blocks');
const CEFR_OUT_DIR = path.join(OUT_DIR, 'cefr');
const VI_OUT_DIR = path.join(OUT_DIR, 'vi');

const TARGET_BLOCK_BYTES = 256 * 1024; // ~256 KB uncompressed -> ~35 KB gzipped
const FORCE_LATEST = process.argv.includes('--latest') || process.argv.includes('--update');

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const CEFR_RANK = { A1: 6, A2: 5, B1: 4, B2: 3, C1: 2, C2: 1 };

function stripHtml(html) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&bull;/g, '•')
    .replace(/\u200d/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeVi(str) {
  return str
    .toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractEntrySummary(html) {
  // Extract headword, CEFR, IPA, and first few Vietnamese definitions cleanly via regex
  const headMatch = html.match(/<b[^>]*font-size:\s*130%[^>]*>([\s\S]*?)<\/b>/i);
  const cleanHead = headMatch ? stripHtml(headMatch[1]).replace(/·/g, '').trim() : '';

  const cefrMatch = html.match(/<b>CEFR:<\/b>\s*([A-C][12])/i);
  const cefr = cefrMatch ? cefrMatch[1].toUpperCase() : '';

  const headerChunk = html.split(/<br\s*\/?>/i)[0] || '';
  const usMatch = headerChunk.match(/\[US\]<\/b>\s*(\/[^/]+\/)/i);
  const ukMatch = headerChunk.match(/\[UK\]<\/b>\s*(\/[^/]+\/)/i);
  const singleIpa = headerChunk.match(/(\/[^/]+\/)/);
  const ipa = (usMatch?.[1] || ukMatch?.[1] || singleIpa?.[1] || '').replace(/\u200d/g, '');

  const defs = [];
  const senseRe = /<div[^>]*text-indent:\s*12px[^>]*><b>(\d+)\.(?:&nbsp;|\s)*<\/b>([\s\S]*?)<\/div>/gi;
  let m;
  while ((m = senseRe.exec(html)) !== null && defs.length < 5) {
    const num = Number(m[1]) || defs.length + 1;
    const defText = stripHtml(m[2]);
    if (defText) {
      defs.push({ num, text: defText });
    }
  }

  let shortMeaning = defs[0]?.text || '';
  if (shortMeaning.length > 96) {
    shortMeaning = shortMeaning.slice(0, 93) + '...';
  }

  return { cleanHead, cefr, ipa, shortMeaning, defs };
}

async function resolveLatestRelease() {
  try {
    const res = await fetch('https://api.github.com/repos/redphx/tudien/releases?per_page=8', {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) return { tag: DEFAULT_RELEASE_TAG, url: DEFAULT_ZIP_URL };
    const releases = await res.json();
    for (const rel of releases) {
      if (rel.draft) continue;
      const asset = (rel.assets || []).find((a) => /stardict.*\.zip$/i.test(a.name || ''));
      if (asset?.browser_download_url) {
        return { tag: rel.tag_name || DEFAULT_RELEASE_TAG, url: asset.browser_download_url };
      }
    }
  } catch {
    // Fall back to default release
  }
  return { tag: DEFAULT_RELEASE_TAG, url: DEFAULT_ZIP_URL };
}

async function ensureStarDictFiles() {
  fs.mkdirSync(STARDICT_DIR, { recursive: true });
  const existing = fs.readdirSync(STARDICT_DIR);
  const hasIdx = existing.some((f) => f.endsWith('.idx'));
  const hasDict = existing.some((f) => f.endsWith('.dict.dz') || f.endsWith('.dict'));

  if (hasIdx && hasDict && !FORCE_LATEST) {
    console.log('[prepare-dict] Found existing StarDict files in data/raw/stardict');
    return DEFAULT_RELEASE_TAG;
  }

  const release = FORCE_LATEST
    ? await resolveLatestRelease()
    : { tag: DEFAULT_RELEASE_TAG, url: DEFAULT_ZIP_URL };

  const zipPath = path.join(RAW_DIR, 'tudien-stardict.zip');
  if (!fs.existsSync(zipPath) || FORCE_LATEST) {
    console.log(`[prepare-dict] Downloading ${release.tag} from ${release.url}...`);
    const res = await fetch(release.url);
    if (!res.ok) {
      throw new Error(`Failed to download ${release.url}: ${res.status} ${res.statusText}`);
    }
    const arrayBuf = await res.arrayBuffer();
    fs.writeFileSync(zipPath, Buffer.from(arrayBuf));
    console.log(`[prepare-dict] Downloaded ${(arrayBuf.byteLength / 1048576).toFixed(2)} MB`);
  }

  // Clear old extracted files when updating
  if (FORCE_LATEST) {
    fs.rmSync(STARDICT_DIR, { recursive: true, force: true });
    fs.mkdirSync(STARDICT_DIR, { recursive: true });
  }

  console.log('[prepare-dict] Extracting zip archive...');
  if (process.platform === 'win32') {
    execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        `Expand-Archive -Path "${zipPath}" -DestinationPath "${STARDICT_DIR}" -Force`,
      ],
      { stdio: 'inherit' }
    );
  } else {
    execFileSync('unzip', ['-o', zipPath, '-d', STARDICT_DIR], { stdio: 'inherit' });
  }
  return release.tag;
}

function parseIfo(ifoPath) {
  const meta = {};
  if (!ifoPath || !fs.existsSync(ifoPath)) return meta;
  const lines = fs.readFileSync(ifoPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const eq = line.indexOf('=');
    if (eq > 0) {
      meta[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }
  return meta;
}

function getBucket(word) {
  const ch = (word[0] || '_').toLowerCase();
  return ch >= 'a' && ch <= 'z' ? ch : '_';
}

async function main() {
  const startTime = Date.now();
  const activeReleaseTag = await ensureStarDictFiles();

  const files = fs.readdirSync(STARDICT_DIR);
  const ifoFile = files.find((f) => f.endsWith('.ifo'));
  const idxFile = files.find((f) => f.endsWith('.idx'));
  const dictFile = files.find((f) => f.endsWith('.dict.dz')) || files.find((f) => f.endsWith('.dict'));

  if (!idxFile || !dictFile) {
    throw new Error(`Could not find .idx and .dict(.dz) files in ${STARDICT_DIR}`);
  }

  const ifo = parseIfo(ifoFile ? path.join(STARDICT_DIR, ifoFile) : null);
  console.log(`[prepare-dict] Reading ${idxFile} and ${dictFile}...`);

  const idxBuf = fs.readFileSync(path.join(STARDICT_DIR, idxFile));
  const rawDictBuf = fs.readFileSync(path.join(STARDICT_DIR, dictFile));
  const dictBuf = dictFile.endsWith('.dz') ? zlib.gunzipSync(rawDictBuf) : rawDictBuf;

  console.log(
    `[prepare-dict] Uncompressed dict: ${(dictBuf.length / 1048576).toFixed(2)} MB`
  );

  // Clean output directories
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(IDX_OUT_DIR, { recursive: true });
  fs.mkdirSync(BLOCKS_OUT_DIR, { recursive: true });
  fs.mkdirSync(CEFR_OUT_DIR, { recursive: true });
  fs.mkdirSync(VI_OUT_DIR, { recursive: true });

  // Step 1: Parse .idx entries
  const rawEntries = [];
  let pos = 0;
  while (pos < idxBuf.length) {
    const nul = idxBuf.indexOf(0, pos);
    if (nul === -1 || nul + 9 > idxBuf.length) break;
    const word = idxBuf.subarray(pos, nul).toString('utf8').trim();
    const offset = idxBuf.readUInt32BE(nul + 1);
    const size = idxBuf.readUInt32BE(nul + 5);
    pos = nul + 9;
    if (!word || size === 0 || offset + size > dictBuf.length) continue;
    rawEntries.push({ word, lower: word.toLowerCase(), offset, size });
  }

  // Sort entries by lowercase word, then original word for deterministic prefix search
  rawEntries.sort((a, b) => {
    if (a.lower < b.lower) return -1;
    if (a.lower > b.lower) return 1;
    if (a.word < b.word) return -1;
    if (a.word > b.word) return 1;
    return 0;
  });

  // Deduplicate exact same (word, offset, size)
  const entries = [];
  for (const e of rawEntries) {
    const prev = entries[entries.length - 1];
    if (prev && prev.word === e.word && prev.offset === e.offset && prev.size === e.size) {
      continue;
    }
    entries.push(e);
  }

  console.log(`[prepare-dict] Parsed ${entries.length.toLocaleString()} entries`);

  // Step 2: Pack deduplicated definitions into sequential ~256KB gzipped blocks
  // Because entries are sorted alphabetically, nearby words land in the same block -> better cache locality!
  const spanMap = new Map(); // "offset:size" -> [blockId, blockOffset, length]
  let currentBlockChunks = [];
  let currentBlockSize = 0;
  let blockId = 0;
  let totalBlocksGzBytes = 0;

  function flushBlock() {
    if (currentBlockChunks.length === 0) return;
    const blockBuf = Buffer.concat(currentBlockChunks);
    const gz = zlib.gzipSync(blockBuf, { level: 9 });
    fs.writeFileSync(path.join(BLOCKS_OUT_DIR, `b${blockId}.vdb`), gz);
    totalBlocksGzBytes += gz.length;
    blockId++;
    currentBlockChunks = [];
    currentBlockSize = 0;
  }

  const buckets = new Map(); // bucket -> array of [w, b, o, l]
  const cefrBuckets = new Map(CEFR_LEVELS.map((lvl) => [lvl, []]));
  const cefrSeen = new Set();
  // Reverse Vi -> En index: viNorm -> { display: string, candidates: Map<enWord, score> }
  const viReverseMap = new Map();

  for (const e of entries) {
    const spanKey = `${e.offset}:${e.size}`;
    let loc = spanMap.get(spanKey);
    let isNewSpan = false;
    if (!loc) {
      isNewSpan = true;
      if (currentBlockSize > 0 && currentBlockSize + e.size > TARGET_BLOCK_BYTES) {
        flushBlock();
      }
      const slice = dictBuf.subarray(e.offset, e.offset + e.size);
      loc = [blockId, currentBlockSize, e.size];
      spanMap.set(spanKey, loc);
      currentBlockChunks.push(slice);
      currentBlockSize += e.size;
    }

    // Extract CEFR list + Vietnamese reverse index once per unique definition span
    if (isNewSpan) {
      const html = dictBuf.subarray(e.offset, e.offset + e.size).toString('utf8');
      const summary = extractEntrySummary(html);
      const canonicalWord =
        summary.cleanHead && summary.cleanHead.length <= 45 ? summary.cleanHead : e.word;
      const canonicalLower = canonicalWord.toLowerCase();

      if (summary.cefr && CEFR_RANK[summary.cefr] && !cefrSeen.has(canonicalLower)) {
        cefrSeen.add(canonicalLower);
        cefrBuckets.get(summary.cefr).push({
          w: canonicalWord,
          i: summary.ipa,
          m: summary.shortMeaning,
        });
      }

      // Build reverse Vietnamese -> English index (skip very long technical phrases to keep index compact & accurate)
      if (canonicalWord.length >= 2 && canonicalWord.length <= 32 && summary.defs.length > 0) {
        const cefrScore = CEFR_RANK[summary.cefr] || 0;
        const singleWordBonus = canonicalWord.includes(' ') ? 0 : 3;
        for (const d of summary.defs) {
          // Remove parenthetical domain labels like "(kỹ thuật)", "(nghĩa bóng)"
          const cleanedDef = d.text.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
          const rawPhrases = cleanedDef.split(/[;,]/);
          for (const rawPhrase of rawPhrases) {
            const display = rawPhrase.replace(/\s+/g, ' ').trim();
            if (display.length < 2 || display.length > 42) continue;
            const wordsInPhrase = display.split(/\s+/);
            if (wordsInPhrase.length > 5) continue;

            const norm = normalizeVi(display);
            if (norm.length < 2) continue;

            const score =
              cefrScore * 12 +
              singleWordBonus * 4 +
              Math.max(0, 6 - d.num) * 3 -
              Math.min(12, Math.floor(canonicalWord.length / 3));

            let rec = viReverseMap.get(norm);
            if (!rec) {
              rec = { display, candidates: new Map() };
              viReverseMap.set(norm, rec);
            } else if (display.length < rec.display.length && display.length >= 2) {
              rec.display = display;
            }
            const prevScore = rec.candidates.get(canonicalWord) ?? -999;
            if (score > prevScore) {
              rec.candidates.set(canonicalWord, score);
            }
          }
        }
      }
    }

    const bucket = getBucket(e.word);
    let arr = buckets.get(bucket);
    if (!arr) {
      arr = [];
      buckets.set(bucket, arr);
    }
    arr.push([e.word, loc[0], loc[1], loc[2]]);
  }
  flushBlock();

  // Step 3: Write compact parallel-array gzipped index shards
  let totalIdxGzBytes = 0;
  const bucketCounts = {};
  const existingWordsSet = new Set(entries.map((e) => e.lower));

  for (const [bucket, items] of buckets.entries()) {
    const w = new Array(items.length);
    const b = new Array(items.length);
    const o = new Array(items.length);
    const l = new Array(items.length);
    for (let i = 0; i < items.length; i++) {
      w[i] = items[i][0];
      b[i] = items[i][1];
      o[i] = items[i][2];
      l[i] = items[i][3];
    }
    const payload = JSON.stringify({ w, b, o, l });
    const gz = zlib.gzipSync(Buffer.from(payload, 'utf8'), { level: 9 });
    fs.writeFileSync(path.join(IDX_OUT_DIR, `${bucket}.vdb`), gz);
    totalIdxGzBytes += gz.length;
    bucketCounts[bucket] = items.length;
  }

  // Step 4: Write CEFR vocabulary shards (public/dict/cefr/<level>.vdb)
  let totalCefrGzBytes = 0;
  const cefrCounts = {};
  for (const lvl of CEFR_LEVELS) {
    const list = cefrBuckets.get(lvl) || [];
    list.sort((a, b) => a.w.toLowerCase().localeCompare(b.w.toLowerCase()));
    const w = list.map((x) => x.w);
    const i = list.map((x) => x.i);
    const m = list.map((x) => x.m);
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify({ w, i, m }), 'utf8'), { level: 9 });
    fs.writeFileSync(path.join(CEFR_OUT_DIR, `${lvl.toLowerCase()}.vdb`), gz);
    totalCefrGzBytes += gz.length;
    cefrCounts[lvl] = list.length;
  }

  // Step 5: Write Vietnamese -> English reverse index shards (public/dict/vi/<bucket>.vdb)
  const viBuckets = new Map();
  for (const [norm, rec] of viReverseMap.entries()) {
    const ranked = Array.from(rec.candidates.entries())
      .sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)
      .slice(0, 6)
      .map(([word]) => word);
    if (ranked.length === 0) continue;
    const ch = norm[0] || '_';
    const bucket = ch >= 'a' && ch <= 'z' ? ch : '_';
    let arr = viBuckets.get(bucket);
    if (!arr) {
      arr = [];
      viBuckets.set(bucket, arr);
    }
    arr.push([norm, rec.display, ranked]);
  }

  let totalViGzBytes = 0;
  let totalViPhrases = 0;
  for (const [bucket, items] of viBuckets.entries()) {
    items.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const k = items.map((x) => x[0]);
    const v = items.map((x) => x[1]);
    const e = items.map((x) => x[2]);
    const gz = zlib.gzipSync(Buffer.from(JSON.stringify({ k, v, e }), 'utf8'), { level: 9 });
    fs.writeFileSync(path.join(VI_OUT_DIR, `${bucket}.vdb`), gz);
    totalViGzBytes += gz.length;
    totalViPhrases += items.length;
  }

  const baseFeatured = [
    'serendipity',
    'resilience',
    'ubiquitous',
    'ephemeral',
    'eloquent',
    'pragmatic',
    'meticulous',
    'ambiguous',
    'catalyst',
    'paradigm',
    'empathy',
    'algorithm',
    'sustainable',
    'innovation',
    'perspective',
    'procrastinate',
    'accomplish',
    'versatile',
    'authentic',
    'momentum',
    'breakthrough',
    'collaborate',
    'comprehensive',
    'curiosity',
    'integrity',
    'milestone',
    'nuance',
    'optimize',
    'phenomenon',
    'synthesize',
  ];

  // Expand featuredWords with curated B2/C1 vocabulary up to 240 words for rich Word-of-the-Day & Random exploration
  const featuredSet = new Set(baseFeatured.filter((w) => existingWordsSet.has(w)));
  for (const lvl of ['B2', 'C1', 'B1']) {
    const list = cefrBuckets.get(lvl) || [];
    const step = Math.max(1, Math.floor(list.length / 80));
    for (let idx = 0; idx < list.length && featuredSet.size < 240; idx += step) {
      const candidate = list[idx].w.toLowerCase();
      if (
        /^[a-z]{5,14}$/.test(candidate) &&
        list[idx].m.length >= 4 &&
        existingWordsSet.has(candidate)
      ) {
        featuredSet.add(candidate);
      }
    }
  }
  const featuredCandidates = Array.from(featuredSet);

  const meta = {
    bookname: ifo.bookname || 'Từ điển Anh-Việt tổng hợp (redphx/tudien)',
    description: ifo.description || `Phiên bản: ${activeReleaseTag}`,
    releaseTag: activeReleaseTag,
    sourceUrl: 'https://github.com/redphx/tudien',
    wiktionaryUrl: 'https://vi.wiktionary.org/wiki/Wiktionary',
    wordCount: entries.length,
    uniqueDefinitions: spanMap.size,
    blockCount: blockId,
    buckets: bucketCounts,
    cefrCounts,
    viPhraseCount: totalViPhrases,
    featuredWords: featuredCandidates,
    generatedAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), JSON.stringify(meta, null, 2));

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`[prepare-dict] Done in ${elapsed}s!`);
  console.log(`  - Entries:            ${entries.length.toLocaleString()}`);
  console.log(`  - Unique definitions: ${spanMap.size.toLocaleString()}`);
  console.log(`  - Definition blocks:  ${blockId} (${(totalBlocksGzBytes / 1048576).toFixed(2)} MB gzipped)`);
  console.log(`  - Index shards:       ${buckets.size} (${(totalIdxGzBytes / 1048576).toFixed(2)} MB gzipped)`);
  console.log(`  - CEFR shards:        ${Object.values(cefrCounts).reduce((a, b) => a + b, 0).toLocaleString()} words (${(totalCefrGzBytes / 1048576).toFixed(2)} MB gzipped)`);
  console.log(`  - Vi->En index:       ${totalViPhrases.toLocaleString()} phrases (${(totalViGzBytes / 1048576).toFixed(2)} MB gzipped)`);
  console.log(
    `  - Total offline size: ${((totalBlocksGzBytes + totalIdxGzBytes + totalCefrGzBytes + totalViGzBytes) / 1048576).toFixed(2)} MB`
  );
}

main().catch((err) => {
  console.error('[prepare-dict] Error:', err);
  process.exit(1);
});
