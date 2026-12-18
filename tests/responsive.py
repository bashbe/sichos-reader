"""Exercise Aa and orientation changes, then compare page boundaries at other sizes."""
import argparse
import json
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright
from visual import open_book

# Use the live controls. Changing the zoom always causes a new layout, even
# when the new viewport has the same column width as the previous one.
RESIZE = """percent=>{
  window.oldPages=test.chapters.find(c=>c.engine).pages;
  const n=percent-parseInt(document.querySelector('#zoom').textContent);
  for(let i=0;i<Math.abs(n);i+=10)
    document.querySelector(n>0?'#bigger':'#smaller').click();
}"""
INVENTORY = """()=>{
  const results=[];
  for(const [i,c] of test.chapters.entries()){
    test.move(i,0,null);
    for(const [j,p] of c.pages.entries()){
      test.showPage(j);
      results.push([c.page,j,p.start,p.end,p.ranges,page.scrollWidth-page.clientWidth,
                    page.scrollHeight-page.clientHeight,page.innerText.length]);
    }
  }
  return results;
}"""


def exercise(browser, root, book):
    tab, _ = open_book(browser,root,book)
    results = {}
    if book == "iyun":
        tab.evaluate("test.move(test.chapters.findIndex(c=>c.page===35))")
        if not tab.locator("#page .manuscript").count():
            tab.keyboard.press('ArrowLeft')
        tab.locator("#page .manuscript").click()
        assert tab.locator("#original-scan img").get_attribute("src").endswith("manuscript.png")
        tab.keyboard.press("Escape")
        tab.locator("#settings summary").click()
        tab.locator("#compare").click()
        assert tab.locator("#original-scan a").get_attribute("href").endswith("#page=35")
        tab.keyboard.press("Escape")
    if book == "teves":
        tab.evaluate("test.move(test.chapters.findIndex(c=>c.page===27))")
        tab.keyboard.press('ArrowLeft')
        assert tab.locator("#page .body").get_attribute("data-part") == "27"
        tab.keyboard.press('ArrowRight')
        tab.locator("#page sup a").first.click()
        assert tab.locator("#page .note:focus").count()
        tab.locator("#counter").click()
        tab.locator('#toc a[data-part="83"]').click()
        assert tab.locator("#page .body").get_attribute("data-part") == "83"
    for width,height,percent in [(320,568,60),(844,390,140),(768,1024,200)]:
        anchor = tab.evaluate("""()=>{
          const i=test.chapters.findIndex(c=>c.engine && c.pages.length>1);
          test.move(i,1,null);
          const c=test.chapters[i];
          return [c.page,remember(c.pages[1])];
        }""")
        tab.set_viewport_size(dict(width=width,height=height))
        tab.evaluate(RESIZE,percent)
        tab.wait_for_function("oldPages!==test.chapters.find(c=>c.engine).pages && test.chapters.every(c=>c.complete)",timeout=360000)
        assert tab.locator('#zoom').text_content() == f'{percent}%', (book, percent, tab.locator('#zoom').text_content())
        assert tab.evaluate("""([part,word])=>{
          const c=test.chapters.find(c=>c.page===part);
          const n=parseInt(document.querySelector('#pagination').textContent)-c.first;
          const p=c.pages[n];
          return p && contains(p,word);
        }""",anchor), (book,width,percent,anchor)
        pages=tab.evaluate(INVENTORY)
        results[str(width)]=pages
        print(root,book,width,height,percent,len(pages),'pages',sum(any(row[5:7]) for row in pages),'overflows',flush=True)
    tab.context.close()
    return results


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out",type=Path)
    parser.add_argument("--root",type=Path,default=Path.cwd())
    parser.add_argument("--before",type=Path)
    parser.add_argument("--books",nargs="+")
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        for book in args.books or [v["id"] for v in json.loads((args.root/'library.json').read_text())]:
            results=exercise(browser,args.root,book)
            name=book+'.json'
            (args.out/name).write_text(json.dumps(results))
            if args.before:
                assert results==json.loads((args.before/name).read_text()), book
        browser.close()
