"""Check the published library, search data and behavior of old bookmarks."""
import json
from pathlib import Path
from urllib.parse import urlparse
import shutil
from playwright.sync_api import sync_playwright
from resume import HOME, serve

root = Path.cwd()
# Pages otherwise serves the library HTML with HTTP 200 for missing book JSON.
assert (root / "404.html").is_file()
catalog = json.loads((root / "library.json").read_text())
books = {item["id"] for item in catalog}
source = Path(__file__).resolve().parents[1]
all_books = json.loads((source / "library.json").read_text())
assert books == {b["id"] for b in all_books if b.get("published", True)}
index = json.loads((root / "search-index.json").read_text())
assert {row[0] for row in index["passages"]} == books
hidden = [b for b in all_books if b["id"] not in books]
for item in hidden:
    path = f'books/{item["id"]}.json'
    book = json.loads((source / path).read_text())
    for file in (path, item.get("cover"), book.get("pdf")):
        if file:
            assert not (root / file).exists(), file

paths = {b["id"]: b.get("slug", b["id"]) for b in catalog}
assert len(set(paths.values())) == len(books)
for slug in paths.values():
    assert (root / (slug + '.html')).is_file()
assert json.loads((root / '_routes.json').read_text())['include']==['/study-event']

def pages(route):
    # Pages serves extensionless HTML routes directly.
    path=urlparse(route.request.url).path.strip('/')
    if path in paths.values() or path=='read':
        return route.fulfill(path=root/(path+'.html'))
    serve(route)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    tab = browser.new_page(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True)
    tab.route("**/*", pages)
    errors = []
    tab.on("pageerror", lambda e: errors.append(str(e)))
    tab.goto(HOME)
    tab.wait_for_selector("#shelf a")
    assert tab.locator(".brand").inner_text() == "Kovets Reader"
    assert "Kovets Reader" in tab.title()
    assert set(tab.locator("#shelf a").evaluate_all(
        "links=>links.map(a=>new URL(a.href).pathname.slice(1))")) == set(paths.values())
    tab.evaluate("document.fonts.ready")
    cdp = tab.context.new_cdp_session(tab)
    cdp.send("DOM.enable")
    cdp.send("CSS.enable")
    root_id = cdp.send("DOM.getDocument")["root"]["nodeId"]
    for item in catalog:
        entry = tab.locator(f'#shelf a[href="{paths[item["id"]]}"]')
        title = item.get("coverTitle", {"main": item["title"]})
        expected = " ".join(title.get(k, "") for k in ("above", "main", "below"))
        assert entry.inner_text().split() == expected.split()
        if item.get("coverFont"):
            lines = cdp.send("DOM.querySelectorAll", dict(
                nodeId=root_id, selector=f'#shelf a[href="{paths[item["id"]]}"] h2 > *'))["nodeIds"]
            assert lines
            for line in lines:
                fonts = cdp.send("CSS.getPlatformFontsForNode", dict(nodeId=line))["fonts"]
                assert fonts and all(f["isCustomFont"] and f["familyName"] == item["coverFont"]
                                     for f in fonts), fonts
        if item.get("cover"):
            assert entry.locator("img").get_attribute("src") == item["cover"]
            assert entry.locator(".cover").evaluate("""el=>{
                const style=getComputedStyle(el,'::after');
                return parseFloat(style.borderRightWidth)>0 &&
                       getComputedStyle(el).transform.startsWith('matrix3d(');
            }""")
    for width,height in [(320,568),(390,844),(1280,800)]:
        tab.set_viewport_size(dict(width=width,height=height))
        tab.evaluate("document.fonts.ready")
        assert tab.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert tab.evaluate("Array.from(document.querySelectorAll('.entry h2')).every(h=>h.scrollWidth<=h.clientWidth)")
    tab.set_viewport_size(dict(width=390,height=844))
    tab.tap('#guide')
    assert tab.locator('#help').is_visible()
    tab.keyboard.press('Escape')
    for item in hidden:
        tab.goto(HOME + "read.html?book=" + item["id"] + "&p=3&w=10")
        tab.wait_for_url(HOME)
        tab.wait_for_selector("#shelf a")
    for book in books:
        tab.goto(HOME + "read.html?book=" + book)
        tab.wait_for_selector("#page > *")
        assert tab.url==HOME+paths[book]
        tab.reload()
        tab.wait_for_selector("#page > *")
        assert tab.evaluate("ReaderRoutes.book")==book
    tab.goto(HOME+"read?book=teves&p=27#fin")
    tab.wait_for_selector('#page .body[data-part="27"]')
    assert tab.url==HOME+paths['teves']+'?p=27#fin'
    tab.goto(HOME)
    tab.tap('#search-open')
    tab.fill('#query','יראת שמים')
    tab.locator('#results a[href^="bosi-legani-leiyuna?"]').first.tap()
    tab.wait_for_function("CSS.highlights.has('passage')")
    assert tab.evaluate("ReaderRoutes.book")=='iyun'
    assert urlparse(tab.url).path=='/'+paths['iyun']
    assert not errors, errors
    print(len(books), "published books,", len(index["passages"]), "passages,",
          len(hidden), "unpublished books and redirects verified.")
    browser.close()
