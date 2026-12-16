"""Reproducible, offline comparison of every reader screen in two checkouts."""
import argparse
from copy import deepcopy
import hashlib
import json
import shutil
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

SHOW = """async ([i,j])=>{
  const c=test.chapters[i];
  if (!j) test.move(i,0,null);
  else test.showPage(j);
  await Promise.all([...page.querySelectorAll('img')].map(img=>img.decode()));
  await document.fonts.ready;
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const p=c.pages[j];
  const blocks=[...document.querySelectorAll('#running strong,#page,#page *')];
  return {text:page.innerText, page:c.page, source:document.querySelector('a.source')?.href,
    label:document.querySelector('#pagination').textContent,
    start:p.start,end:p.end,ranges:p.ranges,
    calls:[...page.querySelectorAll('a')].map(a=>[a.textContent,a.getAttribute('href')]),
    overflow:[page.scrollWidth-page.clientWidth,page.scrollHeight-page.clientHeight],
    layout:blocks.map(el=>{
      const s=getComputedStyle(el);
      return [el.tagName,s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight,
        ...[...el.getClientRects()].map(r=>[r.x,r.y,r.width,r.height])];
    })};
}"""


def open_book(browser, root, book, width=390, height=844, legacy=None, local=False):
    tab = browser.new_page(viewport=dict(width=width, height=height), is_mobile=True,
                           device_scale_factor=1, has_touch=True, locale="en-US")
    hook = "return {start,schedule,turn,select,followNote};"

    def serve(route):
        path = urlparse(route.request.url).path.lstrip("/")
        source = root
        if legacy and path == f"books/{book}.json":
            source = legacy
        file = source / path
        if path == "collection.js":
            js = file.read_text()
            assert js.count(hook) == 1
            return route.fulfill(content_type="application/javascript", body=js.replace(
                hook, "window.test={chapters,move,showPage,indexPages};" + hook))
        if local and path == f"books/{book}.json":
            data = json.loads(file.read_text())
            presets = json.loads((root / "presets.json").read_text())["presets"]
            def expand(name):
                item = deepcopy(presets[name])
                parent = item.pop('extends', None)
                return merge(expand(parent),item) if parent else item

            def merge(base, child):
                for key, value in child.items():
                    base[key] = merge(base.get(key,{}),value) if isinstance(value,dict) else value
                return base

            for c in data["chapters"]:
                if 'preset' in c:
                    c["presentation"] = expand(c.pop("preset"))
            return route.fulfill(json=data)
        if not file.is_file() or source.resolve() not in file.resolve().parents:
            return route.fulfill(status=404)
        return route.fulfill(path=file)

    tab.route("**/*", serve)
    tab.on("pageerror", lambda e: print(book, e, flush=True))
    tab.on("console", lambda m: print(book, m.location,m.text, flush=True) if m.type == 'error' else None)
    cdp = tab.context.new_cdp_session(tab)
    cdp.send('DOM.enable')
    cdp.send('CSS.enable')
    tab.goto("http://reader.test/read.html?book=" + book)
    tab.wait_for_function("window.test && test.chapters.every(c=>c.complete)", timeout=240000)
    return tab,cdp


def capture(browser, args, book):
    tab,cdp = open_book(browser, args.root, book, legacy=args.legacy, local=args.local)
    sizes = tab.evaluate("test.chapters.map(c=>c.pages.length)")
    print(book, sum(sizes), "screens", flush=True)
    records = {}
    for i, count in enumerate(sizes):
        for j in range(count):
            key = f"{book}-{i+1:02}-{j+1:03}"
            record = tab.evaluate(SHOW, [i,j])
            root = cdp.send('DOM.getDocument')['root']['nodeId']
            nodes = cdp.send('DOM.querySelectorAll', dict(nodeId=root, selector='#page p, #page .text-sheet > *'))['nodeIds']
            fonts = [f for node in nodes for f in cdp.send('CSS.getPlatformFontsForNode', dict(nodeId=node))['fonts']]
            record["fonts"] = sorted((f["postScriptName"], f["glyphCount"]) for f in fonts)
            record["layout"] = hashlib.sha256(json.dumps(record["layout"]).encode()).hexdigest()
            pic = tab.screenshot(path=args.out/(key+'.png'), animations='disabled')
            record["png"] = hashlib.sha256(pic).hexdigest()
            records[key] = record
    tab.context.close()
    (args.out/(book+'.json')).write_text(json.dumps(records, ensure_ascii=False, indent=1))
    return records


def compare(before, after, book):
    def load(folder):
        return json.loads((folder/(book+'.json')).read_text())
    a, b = load(before), load(after)
    failures = {}
    for key in sorted(a.keys() | b.keys()):
        if key not in a or key not in b:
            failures[key] = ['missing screen']
            continue
        fields = [k for k in a[key] if a[key][k] != b[key][k]]
        if "png" in fields:
            old, new = (Image.open(d/(key+'.png')).convert('RGB') for d in [before,after])
            diff = ImageChops.difference(old,new)
            if diff.getbbox():
                dest = after/'differences'/key
                dest.mkdir(parents=True,exist_ok=True)
                for name, img in zip(['before','after','diff'],[old,new,diff]):
                    img.save(dest/(name+'.png'))
            else:
                fields.remove("png")
        if fields:
            failures[key] = fields
    print(book, len(b), "screens,", len(failures), "differences", list(failures.items())[:3], flush=True)
    return failures


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('--root',type=Path,default=Path.cwd())
    parser.add_argument('--before',type=Path)
    parser.add_argument('--legacy',type=Path)
    parser.add_argument('--local',action='store_true')
    parser.add_argument('--books',nargs='+')
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True,parents=True)
    assert not list(args.out.glob('*.png')), 'Use an empty output directory'
    failures = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        print("Chromium",browser.version,flush=True)
        for book in args.books or [v["id"] for v in json.loads((args.root/'library.json').read_text())]:
            records = capture(browser,args,book)
            if args.before:
                failures.update(compare(args.before,args.out,book))
            for key, record in records.items():
                if any(record['overflow']):
                    failures.setdefault(key,[]).append('overflow')
        browser.close()
    (args.out/'failures.json').write_text(json.dumps(failures,indent=2))
    raise SystemExit(bool(failures))
