"""Verify the current chapter keeps the typography of the other contents rows."""
import json
from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright
from resume import HOME, serve


def check_contents(tab, book):
    page = 126 if book == "teves" else 1
    tab.goto(f"{HOME}read.html?book={book}&p={page}")
    tab.wait_for_selector("#state[hidden]", state="attached")
    tab.tap("#counter")
    tab.wait_for_selector("#toc a[aria-current=page]")
    tab.evaluate("document.fonts.ready")
    result = tab.evaluate("""() => {
      const current = document.querySelector('#toc a[aria-current]');
      function style(row) {
        return Array.from(row.children, el=>{
          const s=getComputedStyle(el);
          return [s.fontFamily,s.fontWeight,s.fontSize,s.lineHeight,el.offsetHeight];
        });
      }
      const rows = [...document.querySelectorAll('#toc a.toc-row')];
      const plain = rows.map(row=>{
        row.removeAttribute('aria-current');
        return style(row);
      });
      const selected = rows.map(row=>{
        row.setAttribute('aria-current','page');
        const result=style(row);
        row.removeAttribute('aria-current');
        return result;
      });
      current.setAttribute('aria-current','page');
      return {plain,selected};
    }""")
    for i, (plain, active) in enumerate(zip(result['plain'],result['selected'])):
        assert plain==active,(book,i,plain,active)
    print(book,len(result["plain"]),"unchanged contents rows")
    if book == "teves":
        assert tab.locator("#toc a[aria-current] span").first.inner_text()=="הקדשה"
        assert tab.locator("#running strong").inner_text()=="הקדשה"
        tab.tap('#toc a[data-part="1"]')
        tab.tap('#counter')
        assert tab.locator('#toc a[aria-current]').get_attribute('data-part')=='1'
        tab.tap('#toc a[data-part="126"]')
        assert tab.locator("#running strong").inner_text()=="הקדשה"
        assert tab.locator("#page img").get_attribute("src")=="books/126.png"


if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        tab=browser.new_page(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True)
        tab.route("**/*",serve)
        for item in json.loads(Path("library.json").read_text()):
            check_contents(tab,item["id"])
        browser.close()
