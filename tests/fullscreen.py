"""Reproduce an OS fullscreen exit and mobile viewport changes in Chromium."""
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright
from visual import open_book

# Headless Chromium grants real fullscreen requests but does not hide mobile
# browser chrome. Change the viewport explicitly, including intermediate sizes.
FULL = 844
NORMAL = 728


def snapshot(tab):
    return tab.evaluate("""() => {
      const c=test.chapters.find(c=>c.page===Number(new URL(location.href).searchParams.get('p')))
        ?? test.chapters[0];
      const label=document.querySelector('#pagination').textContent;
      const p=c.pages[parseInt(label)-c.first];
      return {label, start:p.start,end:p.end,ranges:p.ranges,html:page.innerHTML};
    }""")


def change(tab, height=None, control=None):
    tab.evaluate("window.beforePages=test.chapters.find(c=>c.engine).pages")
    if control:
        tab.locator(control).evaluate("el=>el.click()")
    if height:
        tab.set_viewport_size(dict(width=390, height=height))
    tab.wait_for_function(
        "beforePages!==test.chapters.find(c=>c.engine).pages && test.chapters.every(c=>c.complete)",
        timeout=120000,
    )


def enter(tab):
    tab.locator("#fullscreen").click()
    tab.wait_for_function("document.fullscreenElement && document.querySelector('#fullscreen.active')")


def interrupt(tab):
    # Exit without invoking the reader's fullscreen button.
    tab.evaluate("document.exitFullscreen()")
    tab.wait_for_function("!document.fullscreenElement && !document.querySelector('#fullscreen.active')")
    change(tab, NORMAL)


def exercise(browser):
    tab, _ = open_book(browser, Path.cwd(), "chanukah")
    enter(tab)
    tab.evaluate("test.showPage(7)")
    full = snapshot(tab)
    assert full['label'].startswith('8 /')
    for _ in range(2):
        interrupt(tab)
        small = snapshot(tab)
        assert small['start'] < full['start'] < small['end']
        change(tab, 749)
        enter(tab)
        change(tab, 809)
        change(tab, FULL)
        assert snapshot(tab) == full
    print('Repeated interruptions restored the exact page, including notes.', flush=True)

    # Move to a page beginning with a continuation of a footnote.
    tab.evaluate("test.showPage(test.chapters[0].pages.findIndex(p=>p.ranges[0]?.start && p.end>p.start))")
    split = snapshot(tab)
    assert split['ranges'][0]['start']
    interrupt(tab)
    small = snapshot(tab)
    assert small['start'] <= split['start'] < small['end']
    enter(tab)
    change(tab, FULL)
    assert snapshot(tab) == split

    # A page turn in normal mode cancels restoration, even if the user
    # turns straight back to the same short page.
    tab.evaluate('test.showPage(7)')
    interrupt(tab)
    tab.keyboard.press('ArrowLeft')
    tab.keyboard.press('ArrowRight')
    new_start = snapshot(tab)['start']
    enter(tab)
    change(tab, FULL)
    returned = snapshot(tab)
    assert returned['start'] <= new_start < returned['end']
    assert returned['start'] != full['start']

    tab.evaluate('test.showPage(7)')
    interrupt(tab)
    change(tab, control='#bigger')
    assert tab.locator('#zoom').text_content() == '110%'
    zoomed = snapshot(tab)
    enter(tab)
    change(tab, FULL)
    returned = snapshot(tab)
    assert returned['start'] <= zoomed['start'] < returned['end']
    assert tab.locator('#zoom').text_content() == '110%'
    print('Split notes, deliberate page turns and Aa changes passed.', flush=True)
    tab.context.close()


def exercise_index(browser):
    tab, _ = open_book(browser, Path.cwd(), "iyun")
    enter(tab)
    tab.evaluate("test.move(test.chapters.findIndex(c=>c.page===4),1)")
    full = snapshot(tab)
    assert full['start'] > 0
    interrupt(tab)
    enter(tab)
    change(tab, FULL)
    assert snapshot(tab) == full
    interrupt(tab)
    tab.locator('#counter').click()
    tab.locator('#toc a[data-part="87"]').click()
    enter(tab)
    change(tab, FULL)
    assert tab.locator('#page .body').get_attribute('data-part') == '87'
    assert snapshot(tab)['start'] == 0
    print('Index row restoration and explicit chapter navigation passed.', flush=True)
    tab.context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        exercise(browser)
        exercise_index(browser)
        browser.close()
