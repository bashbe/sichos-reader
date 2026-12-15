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
    Object.assign(span.style, {display:'block',direction:'rtl',fontSize:'32px',fontFamily,fontWeight});
    span.textContent = [...letters].sort().join('');
    document.body.append(span);
    samples.push([key, span.textContent]);
  }
  return {samples, problems, screens};
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    tab = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True)
    source = Path('collection.js').read_text()
    hook = 'return {start,schedule,turn,select,followNote};'
    assert source.count(hook) == 1
    code = source.replace(hook, 'window.test={chapters,move,showPage};' + hook)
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
        if len(fonts) != 1 or not fonts[0]['isCustomFont']:
            report['problems'].append([key, letters, fonts])
    assert report['screens'] and report['samples']
    print(report['screens'], 'screens,', len(report['samples']), 'Hebrew font styles')
    assert not report['problems'], report['problems']
    browser.close()
