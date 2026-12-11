import type {
  SearchSuggestion,
  WiktionaryAudio,
  WiktionaryEntry,
  WiktionaryPosSection,
  WiktionarySense,
} from '../types/dictionary';

const WIKTIONARY_API = 'https://vi.wiktionary.org/w/api.php';
const WIKTIONARY_CACHE_PREFIX = 'vndict_wikt_v1_';
const WIKTIONARY_CACHE_INDEX_KEY = 'vndict_wikt_index_v1';
const MAX_CACHE_ITEMS = 120;
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

const POS_HEADINGS = [
  'danh từ',
  'động từ',
  'ngoại động từ',
  'nội động từ',
  'tính từ',
  'phó từ',
  'trạng từ',
  'giới từ',
  'liên từ',
  'thán từ',
  'đại từ',
  'mạo từ',
  'số từ',
  'từ hạn định',
  'cụm từ',
  'thành ngữ',
  'tục ngữ',
  'tiền tố',
  'hậu tố',
  'chữ viết tắt',
  'từ viết tắt',
  'ký hiệu',
  'tên riêng',
  'địa danh',
];

function cleanText(text: string): string {
  return text
    .replace(/\[\s*sửa\s*\]/gi, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCacheKey(word: string): string {
  return WIKTIONARY_CACHE_PREFIX + word.trim().toLowerCase();
}

function readCachedEntry(word: string): WiktionaryEntry | null {
  try {
    const raw = localStorage.getItem(getCacheKey(word));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WiktionaryEntry;
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) {
      localStorage.removeItem(getCacheKey(word));
      return null;
    }
    return { ...parsed, fromCache: true };
  } catch {
    return null;
  }
}

function writeCachedEntry(word: string, entry: WiktionaryEntry): void {
  try {
    const key = getCacheKey(word);
    localStorage.setItem(key, JSON.stringify({ ...entry, fromCache: false }));

    const rawIndex = localStorage.getItem(WIKTIONARY_CACHE_INDEX_KEY);
    const list: string[] = rawIndex ? (JSON.parse(rawIndex) as string[]) : [];
    const filtered = [key, ...list.filter((k) => k !== key)];
    while (filtered.length > MAX_CACHE_ITEMS) {
      const evicted = filtered.pop();
      if (evicted) localStorage.removeItem(evicted);
    }
    localStorage.setItem(WIKTIONARY_CACHE_INDEX_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearWiktionaryCache(): number {
  let count = 0;
  try {
    const rawIndex = localStorage.getItem(WIKTIONARY_CACHE_INDEX_KEY);
    const list: string[] = rawIndex ? (JSON.parse(rawIndex) as string[]) : [];
    for (const k of list) {
      localStorage.removeItem(k);
      count++;
    }
    localStorage.removeItem(WIKTIONARY_CACHE_INDEX_KEY);
  } catch {
    // ignore
  }
  return count;
}

export function getWiktionaryCacheCount(): number {
  try {
    const rawIndex = localStorage.getItem(WIKTIONARY_CACHE_INDEX_KEY);
    const list: string[] = rawIndex ? (JSON.parse(rawIndex) as string[]) : [];
    return list.length;
  } catch {
    return 0;
  }
}

function getHeadingInfo(el: Element): { level: number; text: string } | null {
  if (/^H[2-5]$/i.test(el.tagName)) {
    return {
      level: Number(el.tagName.slice(1)),
      text: cleanText(el.textContent || ''),
    };
  }
  if (el.classList.contains('mw-heading')) {
    const h = el.querySelector('h2, h3, h4, h5');
    if (h) {
      return {
        level: Number(h.tagName.slice(1)),
        text: cleanText(h.textContent || ''),
      };
    }
  }
  return null;
}

function extractEnglishSectionNodes(html: string): Element[] | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const root = doc.querySelector('.mw-parser-output') || doc.body;
  const children = Array.from(root.children);

  let inEnglish = false;
  const englishNodes: Element[] = [];

  for (const child of children) {
    const heading = getHeadingInfo(child);
    if (heading && heading.level === 2) {
      if (heading.text.toLowerCase().includes('tiếng anh')) {
        inEnglish = true;
        continue;
      } else if (inEnglish) {
        break;
      }
    }
    if (inEnglish) {
      englishNodes.push(child);
    }
  }

  return englishNodes.length > 0 ? englishNodes : null;
}

function extractTermsFromNode(node: Element, limit = 24): string[] {
  const terms: string[] = [];
  const links = Array.from(node.querySelectorAll('a'));
  for (const a of links) {
    const href = a.getAttribute('href') || '';
    if (href.includes('Thể_loại:') || href.includes('Tập_tin:') || href.includes('Wikipedia')) {
      continue;
    }
    const text = cleanText(a.textContent || '');
    if (text && text.length >= 2 && text.length <= 45 && /[a-zA-Z]/.test(text)) {
      terms.push(text);
      if (terms.length >= limit) break;
    }
  }
  return Array.from(new Set(terms));
}

function parseOrderedListSenses(ol: Element): WiktionarySense[] {
  const senses: WiktionarySense[] = [];
  const items = Array.from(ol.children).filter((c) => c.tagName === 'LI');

  for (const li of items) {
    const clone = li.cloneNode(true) as Element;

    // Extract examples from <dl>, <ul class="...ux...">, or <span class="h-usage-example">
    const examples: string[] = [];
    const subSenses: string[] = [];

    for (const subOl of Array.from(clone.querySelectorAll(':scope > ol'))) {
      for (const subLi of Array.from(subOl.children)) {
        const subClone = subLi.cloneNode(true) as Element;
        subClone.querySelectorAll('dl, ul, ol').forEach((n) => n.remove());
        const t = cleanText(subClone.textContent || '');
        if (t) subSenses.push(t);
      }
      subOl.remove();
    }

    for (const dl of Array.from(clone.querySelectorAll(':scope > dl, :scope > ul'))) {
      const ddItems = Array.from(dl.querySelectorAll('dd, li'));
      if (ddItems.length > 0) {
        for (const dd of ddItems) {
          const ex = cleanText(dd.textContent || '');
          if (ex && !ex.toLowerCase().startsWith('từ đồng nghĩa:')) {
            examples.push(ex);
          }
        }
      } else {
        const ex = cleanText(dl.textContent || '');
        if (ex) examples.push(ex);
      }
      dl.remove();
    }

    // Extract context labels like (bóng chày, lóng)
    const labels: string[] = [];
    for (const labelEl of Array.from(
      clone.querySelectorAll('.ib-content, .usage-label-sense')
    )) {
      const lb = cleanText(labelEl.textContent || '').replace(/^\(|\)$/g, '');
      if (lb) labels.push(lb);
    }

    // Remove reference footnotes [1]
    clone.querySelectorAll('sup.reference, style, .noprint').forEach((n) => n.remove());

    const definition = cleanText(clone.textContent || '');
    if (definition || subSenses.length > 0) {
      senses.push({
        definition,
        labels: Array.from(new Set(labels)),
        examples: examples.slice(0, 4),
        subSenses: subSenses.slice(0, 6),
      });
    }
  }

  return senses;
}

export function parseWiktionaryHtml(
  word: string,
  pageTitle: string,
  html: string
): WiktionaryEntry | null {
  const nodes = extractEnglishSectionNodes(html);
  if (!nodes) return null;

  const ipa: string[] = [];
  const audio: WiktionaryAudio[] = [];
  let etymology: string | undefined;
  const posSections: WiktionaryPosSection[] = [];
  const synonyms: string[] = [];
  const antonyms: string[] = [];
  const derivedTerms: string[] = [];
  const relatedTerms: string[] = [];

  let currentSection = '';
  let activePos: WiktionaryPosSection | null = null;

  for (const node of nodes) {
    if (
      node.classList.contains('interproject-box') ||
      node.classList.contains('noprint') ||
      node.tagName === 'STYLE' ||
      node.tagName === 'FIGURE'
    ) {
      continue;
    }

    const heading = getHeadingInfo(node);
    if (heading) {
      currentSection = heading.text.toLowerCase();
      activePos = null;

      const isPos = POS_HEADINGS.some((pos) => currentSection.startsWith(pos));
      if (isPos) {
        activePos = {
          pos: heading.text,
          senses: [],
        };
        posSections.push(activePos);
      }
      continue;
    }

    // Pronunciation section
    if (currentSection.includes('cách phát âm') || currentSection.includes('phát âm')) {
      for (const ipaEl of Array.from(node.querySelectorAll('.IPA'))) {
        const val = cleanText(ipaEl.textContent || '');
        if (val && !ipa.includes(val)) ipa.push(val);
      }

      // Extract audio tags or links to .ogg/.mp3
      for (const audioEl of Array.from(node.querySelectorAll('audio'))) {
        const srcEl = audioEl.querySelector('source');
        const src = srcEl?.getAttribute('src') || audioEl.getAttribute('src') || '';
        if (src) {
          const fullUrl = src.startsWith('//') ? 'https:' + src : src;
          const fileName = fullUrl.split('/').pop() || 'audio';
          const isUs = /us|mỹ/i.test(fileName + ' ' + (node.textContent || ''));
          const isUk = /uk|gb|anh/i.test(fileName);
          audio.push({
            label: isUs ? 'Mỹ (Wiktionary)' : isUk ? 'Anh (Wiktionary)' : 'Wiktionary',
            fileName,
            url: fullUrl,
          });
        }
      }

      for (const link of Array.from(node.querySelectorAll('a[href*=".ogg"], a[href*=".mp3"]'))) {
        const href = link.getAttribute('href') || '';
        const match = href.match(/([^/:]+\.(?:ogg|mp3))/i);
        if (match && !audio.some((a) => a.fileName === match[1])) {
          const fileName = decodeURIComponent(match[1]);
          const isUs = /us|mỹ/i.test(fileName);
          const isUk = /uk|gb|anh/i.test(fileName);
          audio.push({
            label: isUs ? 'Mỹ (Wiktionary)' : isUk ? 'Anh (Wiktionary)' : 'Wiktionary',
            fileName,
          });
        }
      }
      continue;
    }

    // Etymology section
    if (currentSection.includes('từ nguyên')) {
      if (node.tagName === 'P') {
        const clone = node.cloneNode(true) as Element;
        clone.querySelectorAll('sup.reference, style').forEach((n) => n.remove());
        const txt = cleanText(clone.textContent || '');
        if (txt) {
          etymology = etymology ? `${etymology} ${txt}` : txt;
        }
      }
      continue;
    }

    // Synonyms / Antonyms / Derived / Related
    if (currentSection.includes('đồng nghĩa')) {
      synonyms.push(...extractTermsFromNode(node, 20));
      continue;
    }
    if (currentSection.includes('trái nghĩa')) {
      antonyms.push(...extractTermsFromNode(node, 20));
      continue;
    }
    if (currentSection.includes('dẫn xuất')) {
      derivedTerms.push(...extractTermsFromNode(node, 24));
      continue;
    }
    if (
      currentSection.includes('liên quan') ||
      currentSection.includes('thượng danh') ||
      currentSection.includes('hạ danh')
    ) {
      relatedTerms.push(...extractTermsFromNode(node, 16));
      continue;
    }

    // Inside a Part of Speech section
    if (activePos) {
      if (node.tagName === 'P' && !activePos.headLine) {
        const clone = node.cloneNode(true) as Element;
        clone.querySelectorAll('sup.reference, style').forEach((n) => n.remove());
        const hl = cleanText(clone.textContent || '');
        if (hl) activePos.headLine = hl;
      } else if (node.tagName === 'OL') {
        activePos.senses.push(...parseOrderedListSenses(node));
      }
    }
  }

  const validPos = posSections.filter((s) => s.senses.length > 0);
  if (validPos.length === 0 && !etymology && ipa.length === 0) {
    return null;
  }

  return {
    word,
    pageTitle,
    pageUrl: `https://vi.wiktionary.org/wiki/${encodeURIComponent(pageTitle)}#Tiếng_Anh`,
    ipa: ipa.slice(0, 4),
    audio: audio.slice(0, 3),
    etymology,
    posSections: validPos,
    synonyms: Array.from(new Set(synonyms)).slice(0, 20),
    antonyms: Array.from(new Set(antonyms)).slice(0, 20),
    derivedTerms: Array.from(new Set(derivedTerms)).slice(0, 24),
    relatedTerms: Array.from(new Set(relatedTerms)).slice(0, 16),
    fetchedAt: Date.now(),
  };
}

async function resolveAudioUrl(fileName: string): Promise<string | undefined> {
  try {
    const params = new URLSearchParams({
      action: 'query',
      titles: `File:${fileName}`,
      prop: 'imageinfo',
      iiprop: 'url',
      format: 'json',
      origin: '*',
    });
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`);
    if (!res.ok) return undefined;
    const data = (await res.json()) as {
      query?: { pages?: Record<string, { imageinfo?: Array<{ url?: string }> }> };
    };
    const pages = data.query?.pages;
    if (!pages) return undefined;
    const firstPage = Object.values(pages)[0];
    return firstPage?.imageinfo?.[0]?.url;
  } catch {
    return undefined;
  }
}

export async function lookupWiktionary(
  word: string,
  options?: { forceRefresh?: boolean; signal?: AbortSignal }
): Promise<WiktionaryEntry | null> {
  const trimmed = word.trim();
  if (!trimmed) return null;

  if (!options?.forceRefresh) {
    const cached = readCachedEntry(trimmed);
    if (cached) return cached;
  }

  // Try exact title first, then lowercase
  const candidates =
    trimmed === trimmed.toLowerCase() ? [trimmed] : [trimmed, trimmed.toLowerCase()];

  for (const candidate of candidates) {
    const params = new URLSearchParams({
      action: 'parse',
      page: candidate,
      prop: 'text|displaytitle',
      disableeditsection: '1',
      redirects: '1',
      format: 'json',
      origin: '*',
    });

    const res = await fetch(`${WIKTIONARY_API}?${params}`, {
      signal: options?.signal,
    });
    if (!res.ok) {
      throw new Error(`Lỗi kết nối Wiktionary (${res.status})`);
    }

    const data = (await res.json()) as {
      error?: { code?: string; info?: string };
      parse?: { title: string; text?: { '*'?: string } };
    };

    if (data.error || !data.parse?.text?.['*']) {
      continue;
    }

    const parsed = parseWiktionaryHtml(trimmed, data.parse.title, data.parse.text['*']);
    if (parsed) {
      // Resolve missing direct URLs for Wikimedia audio files (non-blocking fallback)
      for (const a of parsed.audio) {
        if (!a.url && a.fileName) {
          a.url = await resolveAudioUrl(a.fileName);
        }
      }
      parsed.audio = parsed.audio.filter((a) => Boolean(a.url));
      writeCachedEntry(trimmed, parsed);
      return parsed;
    }
  }

  return null;
}

export async function searchWiktionarySuggestions(
  query: string,
  limit = 6,
  signal?: AbortSignal
): Promise<SearchSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  try {
    const params = new URLSearchParams({
      action: 'opensearch',
      search: trimmed,
      limit: String(limit),
      namespace: '0',
      format: 'json',
      origin: '*',
    });
    const res = await fetch(`${WIKTIONARY_API}?${params}`, { signal });
    if (!res.ok) return [];
    const data = (await res.json()) as [string, string[]];
    const titles = Array.isArray(data?.[1]) ? data[1] : [];
    return titles
      .filter((t) => /^[a-zA-Z0-9\s\-'.]+$/.test(t))
      .map((word) => ({
        word,
        source: 'wiktionary' as const,
        exact: word.toLowerCase() === trimmed.toLowerCase(),
      }));
  } catch {
    return [];
  }
}
