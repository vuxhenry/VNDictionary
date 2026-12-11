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

const TARGET_BLOCK_BYTES = 256 * 1024; // ~256 KB uncompressed -> ~35 KB gzipped
const FORCE_LATEST = process.argv.includes('--latest') || process.argv.includes('--update');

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

  const buckets = new Map(); // bucket -> array of { w, b, o, l }

  for (const e of entries) {
    const spanKey = `${e.offset}:${e.size}`;
    let loc = spanMap.get(spanKey);
    if (!loc) {
      if (currentBlockSize > 0 && currentBlockSize + e.size > TARGET_BLOCK_BYTES) {
        flushBlock();
      }
      const slice = dictBuf.subarray(e.offset, e.offset + e.size);
      loc = [blockId, currentBlockSize, e.size];
      spanMap.set(spanKey, loc);
      currentBlockChunks.push(slice);
      currentBlockSize += e.size;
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

  const featuredCandidates = [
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
  ].filter((w) => existingWordsSet.has(w));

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
  console.log(
    `  - Total offline size: ${((totalBlocksGzBytes + totalIdxGzBytes) / 1048576).toFixed(2)} MB`
  );
}

main().catch((err) => {
  console.error('[prepare-dict] Error:', err);
  process.exit(1);
});
