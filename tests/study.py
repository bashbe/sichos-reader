"""Use a secure intercepted origin for sharing, return, search and real SW tests."""
from pathlib import Path
import shutil
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

BASE = "https://reader.test/"
ROOT = Path.cwd()
OUT = Path(sys.argv[1]) if len(sys.argv)>1 else None
if OUT:
    OUT.mkdir(exist_ok=True, parents=True)


def shot(tab,name):
    if OUT:
        tab.screenshot(path=OUT/(name+'.png'))


def run(browser):
    context=browser.new_context(viewport=dict(width=390,height=844),is_mobile=True,
                                has_touch=True,permissions=['clipboard-read','clipboard-write'])
    errors=[]
    def serve(route):
        path=urlparse(route.request.url).path.strip('/') or 'index.html'
        file=(ROOT/path).resolve()
        if ROOT not in file.parents or not file.is_file():
            return route.fulfill(status=404)
        return route.fulfill(path=file)

    context.route("**/*",serve)
    tab=context.new_page()
    tab.set_default_timeout(25000)
    tab.on('pageerror',lambda e: errors.append(str(e)))
    tab.on('console',lambda e:print(e.text[:140],flush=True) if e.type=='error' else None)
    tab.goto(BASE)
    tab.wait_for_selector('#shelf a')
    shot(tab,'library')
    tab.click('#search-books')
    tab.fill('#query','les trésors du roi')
    tab.wait_for_selector('.result')
    shot(tab,'search')
    assert 'מלך' in tab.locator('.result').first.inner_text()
    tab.click('#dismiss')
    tab.click('#offline-books')
    tab.wait_for_selector('.download-row')
    shot(tab,'offline')
    tab.locator('.download-row button').first.click()
    tab.wait_for_selector('button[aria-label="Remove Chanukah"]')
    tab.click('#dismiss')
    tab.click('a.entry[href$=chanukah]')
    tab.wait_for_selector('#counter[data-ready=true]')
    tab.click('#next')
    before=tab.locator('#page').inner_html()
    shot(tab,'reader')
    tab.click('#tools')
    shot(tab,'menu')
    tab.locator('#study .action').filter(has_text='Search').click()
    tab.fill('#query','חנוכה')
    tab.check('#exact')
    tab.locator('.result').last.click()
    tab.wait_for_selector('#return-to')
    shot(tab,'match')
    assert 'חנוכה' in tab.evaluate("[...CSS.highlights.get('passage')].map(r=>r.toString()).join(' ')")
    tab.click('#return-to')
    assert tab.locator('#page').inner_html()==before
    print('Local search, exact search and return passed.',flush=True)
    tab.evaluate("""()=>{
      const words=Study.wordRanges(document.querySelector('#page .body'));
      const r=words[5].cloneRange();
      r.setEnd(words[30].endContainer,words[30].endOffset);
      const s=getSelection();s.removeAllRanges();s.addRange(r);
    }""")
    tab.click('#tools')
    tab.get_by_text('Share selection',exact=False).last.click()
    tab.wait_for_selector('#save-image[href]')
    shot(tab,'quote')
    with tab.expect_download() as downloaded:
        tab.click('#save-image')
    if OUT:
        downloaded.value.save_as(OUT/'export.png')
    tab.click('#copy-link')
    link=tab.evaluate('navigator.clipboard.readText()')
    print('Citation',link,flush=True)
    assert 'w=' in link
    tab.click('#dismiss')
    tab.goto(link)
    tab.wait_for_selector('#page .body')
    assert tab.locator('#page').inner_html()==before
    tab.click('#tools')
    tab.locator('#study .action').filter(has_text='Search').click()
    tab.select_option('#scope',value='')
    tab.fill('#query','les trésors du roi')
    tab.locator('.result').first.click()
    tab.wait_for_url('**/*book=iyun*')
    tab.wait_for_selector('#page .body')
    tab.click('#return-to')
    tab.wait_for_url('**/*book=chanukah*')
    tab.wait_for_selector('#page .body')
    assert tab.locator('#page').inner_html()==before
    print('Sharing and cross-book return passed.',flush=True)
    tab.close()
    context.unroute("**/*",serve)
    context.set_offline(True)
    tab=context.new_page()
    tab.set_default_timeout(12000)
    tab.on('pageerror',lambda e:errors.append(str(e)))
    tab.goto(BASE)
    tab.click('a.entry[href$=chanukah]')
    tab.wait_for_selector('#counter[data-ready=true]')
    assert tab.locator('#page').inner_html()==before
    tab.click('#tools')
    tab.locator('#study .action').filter(has_text='Search').click()
    tab.fill('#query','חנוכה')
    tab.wait_for_selector('.result')
    assert tab.evaluate("fetch('books/chanukah.pdf',{headers:{Range:'bytes=0-8'}}).then(r=>r.status)") == 206
    tab.click('#dismiss')
    tab.click('#tools')
    tab.locator('#study .action').filter(has_text='Offline').click()
    tab.click('button[aria-label="Remove Chanukah"]')
    tab.wait_for_selector('button[aria-label="Download Chanukah"]')
    assert not errors,errors
    print('Offline navigation, search, PDF ranges and removal passed.',flush=True)
    context.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        run(browser)
        browser.close()
