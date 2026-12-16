"""Check placement and continuity of every quotation-based reference after Aa reflow."""
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright
from responsive import RESIZE
from visual import open_book

AUDIT = """()=>{
  let count=0, screens=0, split=0;
  const errors=[];
  for(const [i,c] of test.chapters.entries()){
    if(!c.notes.some(n=>n.anchor))continue;
    test.move(i,0,null);
    const {words,notes}=c.engine, seen=new Map();
    const check=(ok,j,msg)=>{if(!ok)errors.push([c.page,j,msg])};
    for(const [j,p] of c.pages.entries()){
      test.showPage(j);
      screens++;
      check(page.scrollHeight<=page.clientHeight && page.scrollWidth<=page.clientWidth,j,'overflow');
      check(!page.querySelector('.body :is(.source-note,.annotation,.editor-note,.phrase-note)'),j,'body note');
      const aside=page.querySelector('.notes'), body=page.querySelector('.body');
      if(aside && body){
        check(body.nextElementSibling===aside && body.getBoundingClientRect().bottom<=aside.getBoundingClientRect().top+1,j,'order');
      }
      for(const r of p.ranges){
        if(!r.key.startsWith('phrase-'))continue;
        const el=aside?.querySelector('#note-'+r.key);
        check(el?.matches('.phrase-note') && el.innerText.trim(),j,'missing '+r.key);
        check((seen.get(r.key)??0)===r.start && r.end>r.start,j,'gap '+r.key);
        seen.set(r.key,r.end);
        if(!r.start){
          count++;
          const anchor=words.findIndex(w=>w.newNotes.includes(r.key));
          check(anchor>=p.start && anchor<p.end,j,'displaced '+r.key+' '+anchor+' vs '+p.start+'-'+p.end);
          const css=getComputedStyle(el.querySelector('p'));
          const continued=r.end<notes.get(r.key).length && css.textAlignLast==='justify';
          check(css.textIndent==='0px' && (continued || ['start','right'].includes(css.textAlignLast)),
                j,'indent or alignment '+css.textIndent+' '+css.textAlignLast);
        }else split++;
      }
    }
    for(const [key,tokens] of notes){
      if(key.startsWith('phrase-'))check(seen.get(key)===tokens.length,-1,'incomplete '+key);
    }
  }
  return {count,screens,split,errors};
}"""


def verify(browser, book, expected):
    tab, _ = open_book(browser, Path.cwd(), book)
    for size in (100, 60, 140, 200):
        if size != 100:
            tab.evaluate(RESIZE, size)
            tab.wait_for_function(
                "oldPages!==test.chapters.find(c=>c.engine).pages && test.chapters.every(c=>c.complete)",
                timeout=300000,
            )
        assert tab.locator("#zoom").text_content() == f"{size}%"
        result = tab.evaluate(AUDIT)
        print(book, size, result, flush=True)
        assert result["count"] == expected and not result["errors"], result
    tab.context.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        verify(browser, "iyun", 42)
        verify(browser, "bosi", 6)
        browser.close()
