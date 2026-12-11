import type {
  TudienEntry,
  TudienExample,
  TudienIdiom,
  TudienSection,
  TudienSense,
  TudienSubEntry,
} from '../types/dictionary';

function cleanText(text: string): string {
  return text
    .replace(/\u200d/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifySection(title: string): TudienSection['kind'] {
  const lower = title.toLowerCase();
  if (lower.includes('đồng nghĩa') || lower.includes('liên quan') || lower.includes('trái nghĩa')) {
    return 'related';
  }
  if (lower.includes('nguồn gốc')) {
    return 'etymology';
  }
  if (lower.includes('chuyên ngành') || lower.includes('kỹ thuật')) {
    return 'specialty';
  }
  if (
    lower.includes('danh từ') ||
    lower.includes('động từ') ||
    lower.includes('tính từ') ||
    lower.includes('phó từ') ||
    lower.includes('trạng từ') ||
    lower.includes('giới từ') ||
    lower.includes('liên từ') ||
    lower.includes('thán từ') ||
    lower.includes('đại từ') ||
    lower.includes('mạo từ') ||
    lower.includes('số từ') ||
    lower.includes('từ viết tắt') ||
    lower.includes('tiền tố') ||
    lower.includes('hậu tố') ||
    lower.includes('cụm từ') ||
    lower.includes('thành ngữ') ||
    lower.includes('ngoại động từ') ||
    lower.includes('nội động từ')
  ) {
    return 'pos';
  }
  return 'other';
}

function extractIpaFromHeader(headerText: string): {
  ipaUk?: string;
  ipaUs?: string;
  ipa?: string;
} {
  const cleaned = cleanText(headerText);
  const ukMatch = cleaned.match(/\[UK\]\s*(\/[^/]+\/)/i);
  const usMatch = cleaned.match(/\[US\]\s*(\/[^/]+\/)/i);

  if (ukMatch || usMatch) {
    return {
      ipaUk: ukMatch?.[1],
      ipaUs: usMatch?.[1],
    };
  }

  const singleMatch = cleaned.match(/(\/[^/]+\/)/);
  if (singleMatch) {
    return { ipa: singleMatch[1] };
  }
  return {};
}

function splitRelatedItems(el: Element): string[] {
  const italics = Array.from(el.querySelectorAll('i'))
    .map((node) => cleanText(node.textContent || ''))
    .filter((w) => w.length > 0 && w.length < 60);

  if (italics.length > 0) {
    return Array.from(new Set(italics));
  }

  const raw = cleanText(el.textContent || '')
    .replace(/^[•‣]\s*/, '')
    .trim();
  if (!raw) return [];

  return Array.from(
    new Set(
      raw
        .split(/\s*[—–;,]\s*/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s.length < 50)
    )
  );
}

function parseSubEntryElement(rootDiv: Element): TudienSubEntry | null {
  const headEl = rootDiv.querySelector('b[style*="130%"], b');
  const rawHeadword = cleanText(headEl?.textContent || '');
  if (!rawHeadword) return null;

  const cleanHeadword = rawHeadword.replace(/·/g, '').trim();

  // Extract IPA from text nodes immediately after the headword before the first <br> or <div>
  let headerLine = '';
  for (const child of Array.from(rootDiv.childNodes)) {
    if (child.nodeType === Node.ELEMENT_NODE) {
      const tag = (child as Element).tagName.toLowerCase();
      if (tag === 'br' || tag === 'div') break;
    }
    headerLine += ' ' + (child.textContent || '');
  }
  const ipaInfo = extractIpaFromHeader(headerLine);

  // Extract CEFR level if present
  let cefr: string | undefined;
  const cefrMatch = (rootDiv.textContent || '').match(/CEFR:\s*([A-C][12])/i);
  if (cefrMatch) {
    cefr = cefrMatch[1].toUpperCase();
  }

  // Walk through descendant blocks in document order
  const sections: TudienSection[] = [];
  let currentSection: TudienSection | null = null;
  let currentSense: TudienSense | null = null;
  let inTopicBlock = false;

  const ensureSection = (title = 'Định nghĩa', kind: TudienSection['kind'] = 'pos') => {
    if (!currentSection) {
      currentSection = {
        title,
        kind,
        senses: [],
        idioms: [],
        relatedWords: [],
        topicWords: [],
        notes: [],
      };
      sections.push(currentSection);
    }
    return currentSection;
  };

  // Collect leaf/meaningful divs inside rootDiv
  const allDivs = Array.from(rootDiv.querySelectorAll('div'));

  for (const div of allDivs) {
    // Skip pure container divs that wrap other divs, unless they directly introduce a ■ section header
    const childDivs = Array.from(div.children).filter(
      (c) => c.tagName.toLowerCase() === 'div'
    );

    const firstB = Array.from(div.children).find(
      (c) => c.tagName.toLowerCase() === 'b'
    );
    const firstBText = cleanText(firstB?.textContent || '');

    // Section heading: "■ danh từ", "■ động từ ...", "■ đồng nghĩa/liên quan", "■ nguồn gốc từ"
    if (firstBText.startsWith('■')) {
      const title = firstBText.replace(/^■\s*/, '').trim();
      currentSection = {
        title,
        kind: classifySection(title),
        senses: [],
        idioms: [],
        relatedWords: [],
        topicWords: [],
        notes: [],
      };
      sections.push(currentSection);
      currentSense = null;
      inTopicBlock = false;
      continue;
    }

    if (childDivs.length > 0) {
      continue;
    }

    const text = cleanText(div.textContent || '');
    if (!text || /^CEFR:/i.test(text)) continue;

    // Thematic header: "≈ CÙNG CHỦ ĐỀ"
    if (text.startsWith('≈')) {
      ensureSection();
      inTopicBlock = true;
      continue;
    }

    // Topic word list
    if (inTopicBlock && text.startsWith('‣')) {
      const sec = ensureSection();
      const words = splitRelatedItems(div);
      sec.topicWords.push(...words);
      continue;
    }

    // Example line: "‣ english ↔ vietnamese"
    if (text.startsWith('‣')) {
      const body = text.replace(/^‣\s*/, '').trim();
      const parts = body.split('↔');
      const example: TudienExample = {
        en: cleanText(parts[0] || ''),
        vi: parts[1] ? cleanText(parts.slice(1).join('↔')) : undefined,
      };
      if (example.en) {
        if (currentSense) {
          currentSense.examples.push(example);
        } else {
          const sec = ensureSection();
          sec.senses.push({ definition: '', examples: [example] });
          currentSense = sec.senses[sec.senses.length - 1];
        }
      }
      continue;
    }

    // Idiom / phrase line: "★ phrase ↔ meaning"
    if (text.startsWith('★')) {
      inTopicBlock = false;
      const body = text.replace(/^★\s*/, '').trim();
      const parts = body.split('↔');
      const idiom: TudienIdiom = {
        phrase: cleanText(parts[0] || ''),
        meaning: cleanText(parts.slice(1).join('↔') || ''),
      };
      if (idiom.phrase) {
        const sec = ensureSection();
        sec.idioms.push(idiom);
      }
      continue;
    }

    // Bullet item (related words, etymology, specialty)
    if (text.startsWith('•')) {
      inTopicBlock = false;
      const sec = ensureSection('Thông tin thêm', 'other');
      if (sec.kind === 'related') {
        sec.relatedWords.push(...splitRelatedItems(div));
      } else {
        const note = text.replace(/^•\s*/, '').trim();
        if (note) sec.notes.push(note);
      }
      continue;
    }

    // Numbered sense: "1. quả táo"
    const numMatch = text.match(/^(\d+)\.\s*(.+)$/);
    if (numMatch) {
      inTopicBlock = false;
      const sec = ensureSection();
      const sense: TudienSense = {
        number: numMatch[1],
        definition: cleanText(numMatch[2]),
        examples: [],
      };
      sec.senses.push(sense);
      currentSense = sense;
      continue;
    }

    // Fallback plain definition or note
    inTopicBlock = false;
    const sec = ensureSection();
    if (sec.kind === 'etymology' || sec.kind === 'other') {
      sec.notes.push(text);
    } else if (sec.kind === 'related') {
      sec.relatedWords.push(...splitRelatedItems(div));
    } else {
      const sense: TudienSense = {
        definition: text,
        examples: [],
      };
      sec.senses.push(sense);
      currentSense = sense;
    }
  }

  // Deduplicate related/topic words per section
  for (const sec of sections) {
    sec.relatedWords = Array.from(new Set(sec.relatedWords));
    sec.topicWords = Array.from(new Set(sec.topicWords));
  }

  return {
    headword: rawHeadword,
    cleanHeadword,
    ...ipaInfo,
    cefr,
    sections: sections.filter(
      (s) =>
        s.senses.length > 0 ||
        s.idioms.length > 0 ||
        s.relatedWords.length > 0 ||
        s.topicWords.length > 0 ||
        s.notes.length > 0
    ),
  };
}

export function parseTudienHtml(
  queryWord: string,
  matchedWord: string,
  rawHtml: string
): TudienEntry {
  const parser = new DOMParser();
  // Wrap in container so multi-root StarDict HTML parses cleanly
  const doc = parser.parseFromString(`<article id="tudien-root">${rawHtml}</article>`, 'text/html');
  const root = doc.getElementById('tudien-root')!;

  // Extract attribution span if present (e.g. "sachxy.com • v20260411")
  let sourceAttribution: string | undefined;
  const spans = Array.from(root.querySelectorAll(':scope > span'));
  for (const span of spans) {
    const txt = cleanText(span.textContent || '');
    if (txt.includes('sachxy') || txt.includes('v20')) {
      sourceAttribution = txt;
      span.remove();
    }
  }

  // Find each sub-entry block (<div style="line-height:1.4">)
  let subEntryEls = Array.from(root.querySelectorAll('div[style*="line-height"]'));

  // Handle orphaned sibling sections (e.g., "■ nguồn gốc từ" placed outside line-height div due to unclosed tag in source HTML)
  const entries: TudienSubEntry[] = [];
  if (subEntryEls.length === 0) {
    const fallback = parseSubEntryElement(root);
    if (fallback) entries.push(fallback);
  } else {
    for (const el of subEntryEls) {
      const parsed = parseSubEntryElement(el);
      if (parsed) entries.push(parsed);
    }

    // Check top-level orphan divs after the sub-entries (like "■ nguồn gốc từ")
    const topDivs = Array.from(root.children).filter(
      (c) => c.tagName.toLowerCase() === 'div' && !subEntryEls.includes(c)
    );
    if (topDivs.length > 0 && entries.length > 0) {
      const lastEntry = entries[entries.length - 1];
      for (const orphan of topDivs) {
        const fakeWrapper = doc.createElement('div');
        fakeWrapper.innerHTML = `<b style="font-size:130%">${lastEntry.headword}</b><br/>${orphan.outerHTML}`;
        const parsedOrphan = parseSubEntryElement(fakeWrapper);
        if (parsedOrphan && parsedOrphan.sections.length > 0) {
          for (const sec of parsedOrphan.sections) {
            const exists = lastEntry.sections.some(
              (s) => s.title === sec.title && s.notes.join('|') === sec.notes.join('|')
            );
            if (!exists) lastEntry.sections.push(sec);
          }
        }
      }
    }
  }

  return {
    queryWord,
    matchedWord,
    entries,
    rawHtml,
    sourceAttribution,
  };
}

export function extractShortMeaning(entry: TudienEntry | null): string {
  if (!entry || entry.entries.length === 0) return '';
  for (const sub of entry.entries) {
    for (const sec of sub.sections) {
      if (sec.kind === 'pos' || sec.kind === 'other') {
        for (const sense of sec.senses) {
          if (sense.definition) {
            return sense.definition.length > 110
              ? sense.definition.slice(0, 107) + '...'
              : sense.definition;
          }
        }
      }
    }
  }
  return '';
}
