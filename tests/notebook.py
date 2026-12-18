"""Mobile study workflow, including a real swipe and an independent recipient."""
from io import BytesIO
import json
from pathlib import Path
import shutil
import sys
from PIL import Image
from playwright.sync_api import sync_playwright
from resume import serve, HOME

out = Path(sys.argv[1]) if len(sys.argv)>1 else None
mobile = dict(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True)


def exercise(browser):
    tab=browser.new_page(**mobile)
    tab.set_default_timeout(30000)
    tab.route("**/*",serve)
    errors=[]
    tab.on("pageerror",lambda e: (errors.append(str(e)),print(e,flush=True)))
    tab.add_init_script("""Object.defineProperty(navigator,'clipboard',{value:{writeText:v=>window.copied=v}})""")

    def shot(name):
        if out:
            out.mkdir(exist_ok=True,parents=True)
            tab.screenshot(path=out/(name+'.png'))

    def tap(label):
        tab.get_by_role('button',name=label,exact=True).tap()

    def gap(i,scope='.body',after=False):
        x,y=tab.evaluate("""([i,scope,after])=>{
          const cells=[];
          const model=studyText([],'',null);
          model.walk(document.querySelector('#page '+scope),(node,left,right)=>{
            const r=new Range();
            r.setStart(node,left);r.setEnd(node,right);
            const b=r.getBoundingClientRect();
            r.collapse(true);
            const rtl=r.getBoundingClientRect().left>b.x+b.width/2;
            cells.push([b.x+b.width*(rtl!==after ? .82 : .18),b.y+b.height/2]);
          });
          return cells.at(i);
        }""",[i,scope,after])
        tab.touchscreen.tap(x,y)

    def visit(book,p):
        tab.goto(HOME+f'read.html?book={book}&p={p}')
        tab.wait_for_selector('#pen:enabled')
        tab.wait_for_selector('#state[hidden]',state='attached')

    def confirm():
        tab.tap('#pin-confirm:enabled')

    def menu(label):
        tab.tap('#pen')
        tap(label)

    def close():
        tab.tap('#panel-close')

    visit('teves',27)
    tab.tap('#pen')
    shot('menu')
    tap('Select passage')
    gap(9)
    first=tab.locator('.pin-cursor').bounding_box()
    assert first['width']==2
    tab.tap('#pin-forward')
    second=tab.locator('.pin-cursor').bounding_box()
    assert second['x']<first['x']
    shot('pin')
    confirm()
    gap(10)
    assert tab.is_disabled('#pin-confirm')
    gap(10,after=True)
    assert tab.evaluate("Array.from(CSS.highlights.get('ink-selection'),r=>r.toString()).join('')")=='ג'
    gap(60,after=True)
    confirm()
    shot('passage')
    original=tab.inner_text('.excerpt')
    assert len(original.replace(' ','').replace('\n',''))==51,original
    tap('blue highlight')
    tap('Note')
    tab.fill('.personal','private note')
    close()
    tab.reload()
    tab.wait_for_selector('.margin-mark')
    assert tab.evaluate("CSS.highlights.has('ink-blue')")
    assert tab.locator('.note-underline').count()>=3
    shot('note-with-color')
    gap(29)
    assert tab.input_value('.personal')=='private note'
    close()
    tap('Open note')
    assert tab.input_value('.personal')=='private note'
    assert tab.inner_text('.excerpt')==original
    tap('Share')
    tab.wait_for_selector('canvas')
    shot('share')
    for kind,width,height in [('Square',1080,1080),('Story',1080,1920),('Landscape',1920,1080),('Portrait',1080,1350)]:
        tab.get_by_label('Format').select_option(kind)
        with tab.expect_download() as downloaded:
            tap('Save PNG')
        image=Image.open(BytesIO(downloaded.value.path().read_bytes()))
        assert image.size==(width,height)
        if out: image.thumbnail((360,520));image.save(out/(kind+'.png'))
    tab.get_by_label('Resolution').select_option('HD ×2')
    tab.wait_for_function("document.querySelector('canvas')?.width===2160")
    tap('Copy link')
    link=tab.evaluate("window.copied")
    assert '#quote=' in link and 'private' not in link
    receiver=browser.new_page(**mobile)
    receiver.route('**/*',serve)
    receiver.goto(link)
    receiver.wait_for_function("CSS.highlights.has('reading-passage')",timeout=30000)
    assert receiver.locator('.margin-mark').count()==0
    receiver.close()
    close()
    tab.tap('#bookmark')
    gap(15,after=True)
    bookmark_pin=tab.locator('.pin-cursor').bounding_box()
    confirm()
    tab.fill('[aria-label="Bookmark name"]','Return here')
    tap('Done')
    menu('My notebook')
    shot('notebook')
    assert tab.locator('.study-entry').count()==2
    tap('Notes')
    assert tab.locator('.study-entry').count()==1
    with tab.expect_download() as exported:
        tap('Export JSON')
    path=exported.value.path()
    data=json.loads(path.read_text())
    assert len(data['items'])==2
    tab.locator('input[type=file]').set_input_files(path)
    tab.wait_for_selector('#study-message:has-text("0 entries")')
    close()
    menu('Select passage')
    gap(-14,after=True)
    confirm()
    tab.tap('#pin-stop')
    tab.reload()
    menu('Resume selection')
    assert tab.inner_text('#pin-status')=='Select end'
    before=tab.inner_text('#pagination').split(' /')[0]
    cdp=tab.context.new_cdp_session(tab)
    for event,x in [('touchStart',90),('touchMove',180),('touchMove',280),('touchEnd',None)]:
        cdp.send('Input.dispatchTouchEvent',dict(type=event,touchPoints=[dict(x=x,y=350)] if x else []))
    tab.wait_for_function("n=>parseInt(document.querySelector('#pagination').textContent)>n",arg=int(before))
    gap(22,after=True)
    confirm()
    assert len(''.join(tab.inner_text('.excerpt').split()))==36
    close()
    tab.reload()
    menu('Resume selection')
    assert len(''.join(tab.inner_text('.excerpt').split()))==36
    tap('Note')
    tab.fill('.personal','across two pages')
    close()
    tab.wait_for_selector('.note-underline')
    assert not tab.locator('.margin-mark').count()
    shot('continued-note')
    gap(12)
    assert tab.input_value('.personal')=='across two pages'
    close()
    tab.keyboard.press('ArrowRight')
    gap(-5)
    assert tab.input_value('.personal')=='across two pages'
    close()
    tab.keyboard.press('ArrowLeft')
    menu('Select passage')
    gap(7)
    confirm()
    gap(16,after=True)
    confirm()
    tap('Highlight')
    close()
    gap(12)
    assert tab.inner_text('#panel-title')=='Choose an entry'
    assert tab.locator('.study-entry').count()==2
    tab.get_by_text('across two pages',exact=True).tap()
    tab.fill('.personal','')
    close()
    assert tab.locator('.note-underline').count()==0
    gap(12)
    assert tab.inner_text('#panel-title')=='Passage'
    assert tab.is_hidden('.personal')
    close()
    tab.on('dialog',lambda dialog: dialog.accept())
    menu('Select passage')
    # The first number of this note reads left to right.
    gap(0,'.note')
    number=tab.locator('.pin-cursor').bounding_box()
    gap(0,'.note',after=True)
    assert tab.locator('.pin-cursor').bounding_box()['x']>number['x']
    gap(8,'.note',after=True)
    confirm()
    gap(16)
    assert tab.is_disabled('#pin-confirm')
    gap(2,'.note')
    confirm()
    assert len(''.join(tab.inner_text('.excerpt').split()))==7
    tap('Share')
    tab.wait_for_selector('canvas')
    close()
    menu('Select passage')
    gap(0)
    confirm()
    gap(-1,after=True)
    confirm()
    tap('Share')
    tab.get_by_label('Format').select_option('Square')
    tab.wait_for_selector('button:has-text("Use full height")')
    assert tab.get_by_text('Save PNG').is_disabled()
    tap('Use full height')
    tab.wait_for_selector('canvas')
    measured=tab.locator('canvas').get_attribute('height')
    assert int(measured)>1080
    tab.get_by_label('Printed notes').uncheck()
    tab.wait_for_function("n=>document.querySelector('canvas')?.height<n",arg=int(measured))
    shot('extended')
    close()
    menu('Resume selection')
    tap('Edit pins')
    tap('Move end')
    gap(5,after=True)
    confirm()
    assert len(''.join(tab.inner_text('.excerpt').split()))==6
    tap('Delete')
    # A mobile click can be retargeted to a nearby printed note call.
    visit('teves',27)
    menu('Select passage')
    gap(31)
    confirm()
    gap(193)
    confirm()
    tap('Note')
    tab.fill('.personal','Beside a printed call')
    close()
    gap(120,after=True)
    tab.wait_for_selector('#notebook[open]')
    assert tab.input_value('.personal')=='Beside a printed call'
    close()
    tab.locator('#page sup a').first.tap()
    assert tab.locator('#page .note:focus').count()==1
    assert tab.is_hidden('#notebook')
    menu('My notebook')
    tab.locator('#notebook input[type=search]').fill('Return here')
    assert tab.locator('.study-entry').count()==1
    tab.locator('.study-entry button').first.tap()
    tab.wait_for_selector('.margin-mark')
    assert tab.locator('.pin-cursor').bounding_box()==bookmark_pin
    visit('bosi',1)
    menu('Share page')
    tab.wait_for_selector('canvas')
    shot('image')
    tab.get_by_label('Format').select_option('Landscape')
    tab.wait_for_function("document.querySelector('canvas')?.height===1080")
    close()
    tab.tap('#bookmark')
    tap('Done')
    menu('My notebook')
    assert tab.locator('.study-entry').count()==1
    close()
    visit('iyun',4)
    menu('Select passage')
    gap(4,'.text-sheet')
    confirm()
    gap(60,'.text-sheet',after=True)
    confirm()
    tap('Share')
    tab.wait_for_selector('canvas')
    shot('index')
    assert not errors,errors
    tab.context.close()
    print('Pins, bookmarks, highlights, note isolation, backup, reload, swipe, index, sharing and links passed.')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
        exercise(browser)
        browser.close()
