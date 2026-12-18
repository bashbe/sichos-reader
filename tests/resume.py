"""Close Chromium and reopen the same mobile profile without session storage."""
import shutil
import tempfile
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path.cwd()
HOME = "http://reader.test/"


def serve(route):
    path = urlparse(route.request.url).path.strip("/") or "index.html"
    file = (ROOT / path).resolve()
    if ROOT not in file.parents or not file.is_file():
        return route.fulfill(status=404)
    route.fulfill(path=file)


def start(pw, profile, height=844):
    ctx = pw.chromium.launch_persistent_context(
        profile, executable_path=shutil.which("chromium"), is_mobile=True,
        has_touch=True, viewport=dict(width=390, height=height),
    )
    ctx.route("**/*", serve)
    tab = ctx.pages[0]
    tab.set_default_timeout(90000)
    tab.on("pageerror", lambda e: print(e, flush=True))
    return tab


def ready(tab):
    tab.wait_for_selector('#state[hidden]', state='attached')
    tab.wait_for_selector('#counter[data-ready="true"]', state='attached')


def library(tab, book):
    tab.goto(HOME)
    tab.locator('a.entry[href$="book=' + book + '"]').click()
    ready(tab)


def page(tab):
    return tab.evaluate("""()=>[
      document.querySelector('#pagination').innerText,
      document.querySelector('#zoom').textContent,
      document.querySelector('#align').value,
      document.querySelector('#page').innerHTML
    ]""")


def exercise(pw, profile):
    tab = start(pw, profile)
    library(tab, "chanukah")
    tab.locator('#settings summary').click()
    tab.locator('#bigger').click()
    tab.locator('#bigger').click()
    tab.select_option('#align', 'start')
    tab.locator('#settings summary').click()
    tab.wait_for_function("document.querySelector('#pagination').textContent.split(' / ')[1]>20")
    for _ in range(7):
        tab.keyboard.press('ArrowLeft')
    text = page(tab)
    assert text[1:3] == ["120%", "start"] and text[0].startswith("8 /")
    tab.context.close()

    tab = start(pw, profile, height=728)
    library(tab, "chanukah")
    tab.set_viewport_size(dict(width=390, height=844))
    tab.wait_for_function(
        "label=>document.querySelector('#pagination').textContent===label", arg=text[0]
    )
    assert page(tab) == text
    print("Browser restart restored the exact page, notes, size and alignment.", flush=True)

    tab.goto(HOME + "read.html?book=iyun&p=4")
    ready(tab)
    assert page(tab)[1:3] == ["100%", "justify"]
    tab.keyboard.press('ArrowLeft')
    index = page(tab)
    assert tab.locator('#page .text-sheet').count()
    tab.reload()
    ready(tab)
    assert page(tab) == index
    tab.context.close()

    tab = start(pw, profile)
    library(tab, "iyun")
    assert page(tab) == index
    library(tab, "chanukah")
    assert page(tab) == text
    print("Independent books, index position and reload passed.", flush=True)

    # A fresh explicit link wins. A size change is durable before layout finishes.
    tab.goto(HOME + "read.html?book=chanukah&p=3")
    ready(tab)
    assert page(tab)[0].startswith("1 /") and page(tab)[1] == "120%"
    tab.evaluate("document.querySelector('#bigger').click()")
    tab.close()
    tab = tab.context.new_page()
    library(tab, "chanukah")
    assert page(tab)[1] == "130%"
    tab.evaluate("localStorage.setItem('sichos.reading.v1.chanukah', 'invalid')")
    library(tab, "chanukah")
    assert page(tab)[1] == "100%"
    tab.evaluate("""localStorage.setItem('sichos.reading.v1.chanukah', JSON.stringify({
        percent:110,position:{chapter:3,anchor:{word:99999999}}
    }))""")
    library(tab, "chanukah")
    assert page(tab)[0].startswith("1 /") and page(tab)[1] == "110%"
    tab.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('disabled')}})")
    library(tab, "chanukah")
    tab.keyboard.press('ArrowLeft')
    assert page(tab)[0].startswith("2 /")
    tab.context.close()
    print("Explicit links, immediate close and unavailable storage passed.", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as profile:
        exercise(pw, profile)
