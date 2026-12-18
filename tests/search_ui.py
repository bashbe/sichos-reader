"""Check the dedicated search button and the original scan action on mobile."""
from pathlib import Path
import shutil
import sys

from playwright.sync_api import sync_playwright
from resume import serve, HOME

out = Path(sys.argv[1]) if len(sys.argv)>1 else None


def shot(tab,name):
    if out:
        out.mkdir(exist_ok=True,parents=True)
        tab.screenshot(path=out/(name+'.png'))


def exercise(browser):
    tab=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True)
    tab.route("**/*",serve)
    errors=[]
    tab.on("pageerror",lambda e: errors.append(str(e)))
    tab.goto(HOME)
    tab.wait_for_selector('#shelf a')
    def search():
        button=tab.locator('header #search-open')
        box=button.bounding_box()
        assert box['x']>tab.viewport_size['width']*.75 and box['y']<28
        button.tap()
        assert tab.evaluate("document.activeElement.id")== 'query'
        assert tab.locator('#search-dialog select').count()==0
    def books():
        return set(tab.locator('#results a').evaluate_all("links=>links.map(a=>new URL(a.href).searchParams.get('book'))"))
    def highlighted():
        return tab.evaluate("Array.from(CSS.highlights.get('passage') || [],r=>r.toString())")
    shot(tab,'library')
    search()
    tab.wait_for_selector('#search-status:has-text("All books")')
    tab.fill('#query','les trésors du roi')
    tab.wait_for_selector('#results a')
    assert 'במלך' in tab.locator('#results a').first.inner_text()
    assert len(books())>1
    assert 'LeIyuna' in tab.locator('#results strong').first.inner_text()
    assert not tab.locator('#results a').filter(has_text='Text match').count()
    assert not tab.locator('#results a').filter(has_text='Related').count()
    shot(tab,'results')
    tab.locator('#results a').first.tap()
    tab.wait_for_selector('#page .body[data-part="46"]')
    assert tab.locator('header #compare, #tools, #return-to, #offline-books').count()==0
    assert tab.evaluate("CSS.highlights.has('passage')")
    tab.goto(HOME+'read.html?book=iyun&p=87')
    tab.wait_for_selector('#page .body[data-part="87"]')
    assert not tab.locator('#compare').is_visible()
    shot(tab,'reader')
    html=tab.locator('#page').inner_html()
    search()
    tab.wait_for_selector('#search-status:has-text("LeIyuna")')
    shot(tab,'open')
    tab.keyboard.press('ArrowLeft')
    tab.tap('#dismiss-search')
    assert html==tab.locator('#page').inner_html()
    tab.tap('#settings summary')
    shot(tab,'aa')
    tab.tap('#settings #compare')
    assert tab.locator('#original-scan a').get_attribute('href').endswith('#page=87')
    tab.keyboard.press('Escape')
    assert not tab.locator('#compare').is_visible()
    search()
    tab.fill('#query','יראת שמים')
    tab.wait_for_selector('#results mark')
    assert books()=={'iyun'}
    link=tab.locator('#results a').first
    assert link.locator('strong').inner_text()=='באתי לגני • יו״ד שבט תשכ״ז · ח',link.inner_text()
    assert tab.locator('#results small').count()==0
    assert all(row==['STRONG','DIV'] for row in tab.locator('#results a').evaluate_all(
        'links=>links.map(a=>Array.from(a.children,e=>e.tagName))'))
    assert 'LeIyuna' not in tab.locator('#results').inner_text()
    assert link.locator('mark').all_text_contents()==['יראת שמים,','מיראת שמים']
    shot(tab,'phrase')
    link.tap()
    tab.wait_for_function("CSS.highlights.has('passage')")
    assert highlighted()==['יראת שמים,','מיראת שמים'],highlighted()
    shot(tab,'passage')
    search()
    tab.check('#exact')
    tab.fill('#query','להבין ענין התפלה')
    tab.wait_for_selector('#results mark:has-text("להבין ענין התפלה")')
    assert books()=={'iyun'}
    note=tab.locator('#results a[href*="note="]').first
    assert 'נפתלי אילה' in note.locator('strong').inner_text()
    assert 'Footnote' not in note.inner_text()
    note.tap()
    tab.wait_for_function("CSS.highlights.has('passage')")
    assert 'להבין ענין התפלה' in highlighted()[0],highlighted()
    assert tab.evaluate("[...CSS.highlights.get('passage')][0].startContainer.parentElement.closest('.notes')!==null")
    tab.set_viewport_size(dict(width=320,height=568))
    search()
    assert tab.evaluate("document.querySelector('#search-dialog').scrollWidth<=document.querySelector('#search-dialog').clientWidth")
    tab.keyboard.press('Escape')
    tab.goto(HOME)
    search()
    assert tab.evaluate('document.documentElement.scrollWidth<=innerWidth')
    tab.fill('#query','יראת שמים')
    tab.wait_for_selector('#results mark')
    assert {'iyun','bosi'} <= books()
    tab.locator('#results a[href*="book=iyun"]').filter(has_text='PDF 26').first.tap()
    tab.wait_for_function("CSS.highlights.has('passage')")
    assert 'יראת שמים' in highlighted()[0],highlighted()
    assert not errors,errors
    print('Library and reader search, word and footnote navigation, closing, Aa scan and narrow layout passed.')
    tab.context.close()


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        exercise(browser)
        browser.close()
