// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { extractShortMeaning, parseTudienHtml } from '../tudienParser';
import { parseWiktionaryHtml } from '../wiktionaryService';

describe('tudienParser', () => {
  it('parses UK/US IPA, CEFR, numbered senses, examples, idioms, and topic words', () => {
    const sampleHtml = `
      <div style="line-height:1.4">
        <b style="font-size:130%">com·puter</b> — <b style="font-size:80%">[UK]</b> /kəmˈpjuːtə(r)/ <b style="font-size:80%">[US]</b> /kəmˈpjuːtər/<br/>
        <div style="font-size:80%"><b>CEFR:</b> A1</div>
        <div><b style="font-size:110%">■ danh từ</b></div>
        <div style="margin-left:0">
          <div style="text-indent:12px"><b>1.&nbsp;&nbsp;</b><b>máy tính; máy điện toán</b></div>
          <div style="text-indent:24px">‣&nbsp;&nbsp;<i>a digital computer</i> ↔ máy tính số</div>
          <div style="text-indent:12px"><b>★&nbsp;&nbsp;</b><b><i>personal computer</i></b> ↔ máy tính cá nhân</div>
          <div style="text-indent:12px"><b>≈&nbsp;&nbsp;</b><b>CÙNG CHỦ ĐỀ</b></div>
          <div style="text-indent:24px">‣&nbsp;&nbsp;<i>keyboard</i> — <i>memory</i> — <i>screen</i></div>
        </div>
        <div><b style="font-size:110%">■ đồng nghĩa/liên quan</b>
          <div style="text-indent:12px"><b>•&nbsp;&nbsp;</b><i>computers</i> — <i>computing</i></div>
        </div>
      </div>
      <br /><span style="font-size:80%">sachxy.com &bull; v20260411</span>
    `;

    const parsed = parseTudienHtml('computer', 'computer', sampleHtml);
    expect(parsed.entries).toHaveLength(1);
    const sub = parsed.entries[0];
    expect(sub.headword).toBe('com·puter');
    expect(sub.cleanHeadword).toBe('computer');
    expect(sub.ipaUk).toBe('/kəmˈpjuːtə(r)/');
    expect(sub.ipaUs).toBe('/kəmˈpjuːtər/');
    expect(sub.cefr).toBe('A1');
    expect(sub.sections).toHaveLength(2);
    expect(sub.sections[0].title).toBe('danh từ');
    expect(sub.sections[0].senses[0].definition).toBe('máy tính; máy điện toán');
    expect(sub.sections[0].senses[0].examples[0]).toEqual({
      en: 'a digital computer',
      vi: 'máy tính số',
    });
    expect(sub.sections[0].idioms[0]).toEqual({
      phrase: 'personal computer',
      meaning: 'máy tính cá nhân',
    });
    expect(sub.sections[0].topicWords).toEqual(['keyboard', 'memory', 'screen']);
    expect(sub.sections[1].relatedWords).toEqual(['computers', 'computing']);
    expect(parsed.sourceAttribution).toContain('sachxy.com');
    expect(extractShortMeaning(parsed)).toBe('máy tính; máy điện toán');
  });

  it('handles multi-entry blocks like cooking + cook', () => {
    const sampleHtml = `
      <div style="line-height:1.4">
        <b style="font-size:130%">cook·ing</b> — /ˈkʊkɪŋ/<br/>
        <div><b style="font-size:110%">■ danh từ</b></div>
        <div><div style="text-indent:12px"><b>1. </b><b>sự nấu ăn</b></div></div>
      </div>
      <br/>
      <div style="line-height:1.4">
        <b style="font-size:130%">cook</b> — /kʊk/<br/>
        <div><b style="font-size:110%">■ động từ</b></div>
        <div><div style="text-indent:12px"><b>1. </b><b>nấu ăn</b></div></div>
      </div>
    `;
    const parsed = parseTudienHtml('cooking', 'cooking', sampleHtml);
    expect(parsed.entries).toHaveLength(2);
    expect(parsed.entries[0].cleanHeadword).toBe('cooking');
    expect(parsed.entries[1].cleanHeadword).toBe('cook');
  });
});

describe('wiktionaryParser', () => {
  it('extracts only Tiếng Anh section including IPA, etymology, POS, senses, and examples', () => {
    const html = `
      <div class="mw-parser-output">
        <div class="mw-heading mw-heading2"><h2 id="Tiếng_Anh"><span>Tiếng Anh</span></h2></div>
        <div class="mw-heading mw-heading3"><h3>Từ nguyên</h3></div>
        <p>Từ tiếng Anh trung đại appel.</p>
        <div class="mw-heading mw-heading3"><h3>Cách phát âm</h3></div>
        <ul><li><span class="IPA">/ˈæpəl/</span></li></ul>
        <div class="mw-heading mw-heading3"><h3>Danh từ</h3></div>
        <p><b>apple</b> (số nhiều apples)</p>
        <ol>
          <li>Quả táo, quả táo tây.
            <dl><dd>An apple a day keeps the doctor away.</dd></dl>
          </li>
          <li><span class="ib-content">cây cối</span> Cây táo.</li>
        </ol>
        <div class="mw-heading mw-heading4"><h4>Từ đồng nghĩa</h4></div>
        <ul><li><a href="/wiki/malus">malus</a></li></ul>
        <div class="mw-heading mw-heading2"><h2><span>Tiếng Pháp</span></h2></div>
        <div class="mw-heading mw-heading3"><h3>Danh từ</h3></div>
        <ol><li>Should be ignored because it is French.</li></ol>
      </div>
    `;

    const parsed = parseWiktionaryHtml('apple', 'apple', html);
    expect(parsed).not.toBeNull();
    expect(parsed!.ipa).toEqual(['/ˈæpəl/']);
    expect(parsed!.etymology).toBe('Từ tiếng Anh trung đại appel.');
    expect(parsed!.posSections).toHaveLength(1);
    expect(parsed!.posSections[0].pos).toBe('Danh từ');
    expect(parsed!.posSections[0].senses).toHaveLength(2);
    expect(parsed!.posSections[0].senses[0].definition).toBe('Quả táo, quả táo tây.');
    expect(parsed!.posSections[0].senses[0].examples).toEqual([
      'An apple a day keeps the doctor away.',
    ]);
    expect(parsed!.synonyms).toEqual(['malus']);
  });
});
