// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { gunzipSync } from 'fflate';
import { parseTudienHtml, extractShortMeaning } from '../tudienParser';
import type { DictMeta } from '../../types/dictionary';

const DICT_DIR = path.resolve(process.cwd(), 'public', 'dict');

function lookupRealOfflineWord(word: string) {
  const lower = word.toLowerCase();
  const bucket = lower[0] >= 'a' && lower[0] <= 'z' ? lower[0] : '_';
  const idxGz = fs.readFileSync(path.join(DICT_DIR, 'idx', `${bucket}.json.gz`));
  const idx = JSON.parse(new TextDecoder().decode(gunzipSync(new Uint8Array(idxGz)))) as {
    w: string[];
    b: number[];
    o: number[];
    l: number[];
  };
  const i = idx.w.findIndex((item) => item.toLowerCase() === lower);
  if (i === -1) return null;
  const blkGz = fs.readFileSync(path.join(DICT_DIR, 'blocks', `b${idx.b[i]}.gz`));
  const blk = gunzipSync(new Uint8Array(blkGz));
  const html = new TextDecoder().decode(blk.subarray(idx.o[i], idx.o[i] + idx.l[i]));
  return parseTudienHtml(word, idx.w[i], html);
}

describe('Real built redphx/tudien offline shards integration', () => {
  it('verifies meta.json contains full offline dictionary metadata', () => {
    const meta = JSON.parse(
      fs.readFileSync(path.join(DICT_DIR, 'meta.json'), 'utf8')
    ) as DictMeta;
    expect(meta.wordCount).toBeGreaterThan(200000);
    expect(meta.blockCount).toBeGreaterThan(300);
    expect(meta.featuredWords.length).toBeGreaterThan(10);
  });

  it('decodes and parses real offline entries including inflections and multi-entries', () => {
    const apple = lookupRealOfflineWord('apple');
    expect(apple).not.toBeNull();
    expect(apple!.entries[0].cefr).toBe('A1');
    expect(extractShortMeaning(apple)).toContain('quả táo');

    const remembered = lookupRealOfflineWord('remembered');
    expect(remembered).not.toBeNull();
    expect(remembered!.entries[0].cleanHeadword).toBe('remember');
    expect(remembered!.entries[0].ipaUk).toBeTruthy();
    expect(remembered!.entries[0].ipaUs).toBeTruthy();

    const cooking = lookupRealOfflineWord('cooking');
    expect(cooking).not.toBeNull();
    expect(cooking!.entries.length).toBeGreaterThanOrEqual(2);
    expect(cooking!.entries[0].cleanHeadword).toBe('cooking');
    expect(cooking!.entries[1].cleanHeadword).toBe('cook');

    const serendipity = lookupRealOfflineWord('serendipity');
    expect(serendipity).not.toBeNull();
    expect(serendipity!.entries[0].sections.some((s) => s.kind === 'etymology')).toBe(true);
  });
});
