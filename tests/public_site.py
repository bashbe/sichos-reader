"""Check the published library, search data and behavior of old bookmarks."""
import json
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright
from resume import HOME, serve

root = Path.cwd()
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

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
    tab = browser.new_page(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True)
    tab.route("**/*", serve)
    errors = []
    tab.on("pageerror", lambda e: errors.append(str(e)))
    tab.goto(HOME)
    tab.wait_for_selector("#shelf a")
    assert set(tab.locator("#shelf a").evaluate_all(
        "links=>links.map(a=>new URL(a.href).searchParams.get('book'))")) == books
    for item in hidden:
        tab.goto(HOME + "read.html?book=" + item["id"] + "&p=3&w=10")
        tab.wait_for_url(HOME)
        tab.wait_for_selector("#shelf a")
    for book in books:
        tab.goto(HOME + "read.html?book=" + book)
        tab.wait_for_selector("#page > *")
    assert not errors, errors
    print(len(books), "published books,", len(index["passages"]), "passages,",
          len(hidden), "unpublished books and redirects verified.")
    browser.close()
