"""Run from the repo root with Playwright and a local HTTP server on port 8765."""
import shutil
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/read.html'
# The computed family alone cannot detect glyph fallback. Collect every actual
# Hebrew cluster per family and weight, then ask Chromium which fonts drew it.
collect = r"""() => {
  const runs = new Map(), problems = [];
  let screens = 0;
  test.chapters.forEach((chapter, i) => {
    test.move(i, 0, null);
    chapter.pages.forEach((_, j) => {
      test.showPage(j);
      screens++;
      if (page.scrollWidth > page.clientWidth || page.scrollHeight > page.clientHeight)
        problems.push([chapter.page, j, 'overflow']);
      const blocks = document.querySelectorAll('#page p, #page .text-sheet > *, .sicha-title');
      for (const block of blocks) {
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        let node, last;
        while ((node = walker.nextNode())) {
          const css = getComputedStyle(node.parentElement);
          const key = [css.fontFamily, css.fontWeight].join('|');
          const style = key + '|' + css.fontSize;
          const text = node.textContent;
          // A superscript is an independent note call, even when it is a letter.
          const call = node.parentElement.closest('sup');
          if (!call && last && last.style !== style && /^[א-ת]/.test(text))
            problems.push([chapter.page, j, 'mixed word', last.text, text]);
          last = !call && /[א-ת][\u05b0-\u05bd]*$/.test(text) ? {style,text} : null;
          for (const match of text.matchAll(/[א-ת][\u05b0-\u05bd]*/gu)) {
            if (!runs.has(key)) runs.set(key, new Set());
            runs.get(key).add(match[0]);
          }
        }
      }
    });
  });
  const samples = [];
  for (const [key, letters] of runs) {
    const [fontFamily, fontWeight] = key.split('|');
    const span = document.createElement('span');
    span.id = 'probe' + samples.length;
    Object.assign(span.style, {position:'fixed',display:'block',direction:'rtl',fontSize:'32px',fontFamily,fontWeight});
    span.textContent = [...letters].sort().join('');
    document.body.append(span);
    samples.push([key, span.textContent]);
  }
  return {samples, problems, screens};
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    if url == '--offline':
        from visual import open_book
        tab, session = open_book(browser, Path.cwd(), 'bosi')
    else:
        tab = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True)
        source = Path('collection.js').read_text()
        hook = 'return {start,schedule,turn,select,followNote};'
        assert source.count(hook) == 1
        code = source.replace(hook, 'window.test={chapters,move,showPage,indexPages};' + hook)
        tab.route('**/collection.js*', lambda route: route.fulfill(
            content_type='application/javascript', body=code))
        tab.goto(url + '?book=bosi&p=5')
        tab.wait_for_function('window.test && test.chapters.every(c=>c.complete)', timeout=120000)
        session = tab.context.new_cdp_session(tab)
        session.send('DOM.enable')
        session.send('CSS.enable')
    report = tab.evaluate(collect)
    tab.evaluate('document.fonts.ready')
    root = session.send('DOM.getDocument')['root']['nodeId']
    for i, (key, letters) in enumerate(report['samples']):
        node = session.send('DOM.querySelector', {'nodeId': root, 'selector': '#probe' + str(i)})
        fonts = session.send('CSS.getPlatformFontsForNode', {'nodeId': node['nodeId']})['fonts']
        if len(fonts) != 1 or not fonts[0]['postScriptName'].startswith('Bosi-'):
            report['problems'].append([key, letters, fonts])
    assert report['screens'] and report['samples']
    print(report['screens'], 'screens,', len(report['samples']), 'Hebrew font styles')
    assert not report['problems'], report['problems']
    tab.evaluate("document.querySelectorAll('span[id^=probe]').forEach(node=>node.remove())")
    # Compare each default with its original size at the requested Aa zoom.
    ratios = tab.evaluate("""() => {
      const result = {};
      for (const [i,c] of test.chapters.entries()) {
        test.move(i,0,null);
        const sizes = [];
        for (const el of page.querySelectorAll('.index,.body,.notes')) {
          const px = () => parseFloat(getComputedStyle(el).fontSize);
          const actual = px();
          el.style.setProperty('--section-scale',1);
          sizes.push(actual / px());
          el.style.removeProperty('--section-scale');
        }
        if (sizes.length) result[c.page] = sizes;
      }
      return result;
    }""")
    expected = {'4': 1.4, '39': .8, '47': .8, '48': .8, '50': .8, '52': .8}
    assert expected.keys() <= ratios.keys(), ratios
    for part, sizes in ratios.items():
        assert all(abs(n - expected.get(part, 1)) < .001 for n in sizes), (part,sizes)

    # Printed pp. 52–54 have two levels of footnotes. The references to
    # notes 2–4 live in unnumbered glosses, not in the main letter.
    letter = tab.evaluate("""() => {
      const i = test.chapters.findIndex(c=>c.page===52);
      const chapter = test.chapters[i], {words,endNotes} = chapter.engine;
      test.move(i,0,null);
      const calls = [], starts = [], displaced = [], anchors = [];
      const plain = word => word.html.replace(/<[^>]+>/g,'').trim();
      for (const word of words) {
        if (word.refs.some(k=>/^[א-ה]$/.test(k))) anchors.push(plain(word));
      }
      for (const [j,p] of chapter.pages.entries()) {
        test.showPage(j);
        if (page.querySelector('.body :is(.annotation,.editor-note),.notes .note:not(.gloss)~.gloss'))
          displaced.push(j);
        for (const link of page.querySelectorAll('sup a[data-key]')) {
          calls.push([link.dataset.key, !!link.closest('.gloss')]);
          if (!page.querySelector(link.hash)) displaced.push(link.hash);
        }
        for (const r of p.ranges) if (!r.start) starts.push(r.key);
      }
      return {endNotes,anchors,starts,displaced,calls,
        first:[53,54].map(n=>plain(words.find(w=>w.printedPage===n)))};
    }""")
    assert not letter['endNotes'] and not letter['displaced'], letter
    assert letter['anchors'] == ['בזה', 'להוסיף', 'שעוה.', '(יסיים)', 'בתניא,']
    assert letter['first'] == ['בשעת', 'במשך']
    assert [k for k in letter['starts'] if k.isdigit()] == list('123456789')
    assert [k for k in letter['starts'] if not k.isdigit()] == list('אבגדה')
    assert sorted(letter['calls']) == [[str(n), 2 <= n <= 4] for n in range(1,10)]

    # The four requested facsimiles must load as single full-page images.
    images = tab.evaluate("""async () => {
      const printed = [];
      for (const [i,c] of test.chapters.entries()) {
        if (!c.src) continue;
        test.move(i,0,null);
        const image = page.querySelector('img.sheet');
        await image.decode();
        printed.push(c.page);
      }
      return printed;
    }""")
    assert images == [1, 2, 55, 56], images

    # Exercise the actual Aa control, then measure every index entry at
    # every zoom step, including the last screen of a multi-screen index.
    tab.evaluate('test.move(3,0,null)')
    tab.click('#settings summary')
    tab.click('#bigger')
    tab.click('#settings summary')
    tab.wait_for_function("getComputedStyle(document.documentElement).getPropertyValue('--scale') == 1.1")
    for width, height in [(390,844), (320,568), (568,320), (600,400), (844,390), (1280,920)]:
        tab.set_viewport_size(dict(width=width, height=height))
        tab.wait_for_timeout(150)
        errors = tab.evaluate("""() => {
          const index = test.chapters[3], failures = [];
          const expected = index.sheet.rows.filter(row=>row.part).map(row=>row.part);
          for (let percent=60; percent<=200; percent+=10) {
            document.documentElement.style.setProperty('--scale', percent/100);
            index.pages = test.indexPages(index);
            const seen = [];
            for (let j=0; j<index.pages.length; j++) {
              test.showPage(j);
              if (page.scrollHeight>page.clientHeight || page.scrollWidth>page.clientWidth)
                failures.push([percent,j,'overflow']);
              for (const a of page.querySelectorAll('.index a')) {
                const span = a.querySelector('span'), range = new Range();
                range.selectNodeContents(span.firstChild);
                const last = Array.from(range.getClientRects()).at(-1);
                const dots = a.querySelector('i').getBoundingClientRect();
                const number = a.querySelector('bdi').getBoundingClientRect();
                const em = parseFloat(getComputedStyle(span).fontSize);
                seen.push(+a.dataset.destination);
                if (Math.abs(dots.left-last.left)>1 || dots.left-span.getBoundingClientRect().left<1.8*em ||
                    dots.top<last.top || dots.top>last.bottom ||
                    Math.abs((last.top+last.bottom-number.top-number.bottom)/2)>em*.25 ||
                    Array.from(range.getClientRects()).some(r=>r.left<span.getBoundingClientRect().left-1))
                  failures.push([percent,j,a.innerText,'leader or folio']);
              }
            }
            if (seen.join()!==expected.join()) failures.push([percent,'missing entries',seen]);
          }
          document.documentElement.style.setProperty('--scale',1.1);
          return failures;
        }""")
        assert not errors, (width, height, errors[:4])
    print('Four facsimiles and 11 index links at all 15 zoom levels in six viewports')
    browser.close()
