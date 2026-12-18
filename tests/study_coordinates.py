"""Verify every visible letter against its durable address, including split notes."""
import json
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
from visual import open_book

CHECK = """() => {
 const errors=[];
 let total=0,quotes=0;
 const model=studyText(test.chapters,'',null);
 for(const [i,c] of test.chapters.entries()) {
   if(c.src) continue;
   test.move(i,0,null);
   for(const [j,p] of c.pages.entries()) {
     test.showPage(j);
     const cells=model.visible(c,p,page);
     let count=0;
     model.walk(page,()=>count++);
     total+=count;
     if(cells.length!==count) errors.push([c.page,j,'count',cells.length,count]);
     const bad=cells.find(({p,ch})=>model.letters(model.word(p))[p.g]!==ch);
     if(bad) errors.push([c.page,j,bad.p,bad.ch,model.word(bad.p).text]);
     for(const {p} of cells) {
       const after=model.moveGap(p,1);
       const single=model.between(after,p);
       if(!single || model.compare(single.a,p) || model.compare(single.b,p)
         || model.between(after,after) || model.between(p,model.moveGap(after,-1))) {
         errors.push([c.page,j,p,'caret mismatch']);
         break;
       }
     }
     if(c.sheet) continue;
     const streams=new Map();
     for(const cell of cells) {
       const key=cell.p.k+'|'+cell.p.sub;
       if(!streams.has(key)) streams.set(key,[]);
       streams.get(key).push(cell);
     }
     for(const group of streams.values()) {
       const a=group[0].p,b=group.at(-1).p;
       const end=model.moveGap(b,1);
       const bounds=model.between(end,a);
       const span=model.selection(bounds.a,bounds.b);
       if(group.length>1) {
         const inner=model.between(model.moveGap(a,1),b);
         if(group.length===2 ? inner : !inner||model.compare(inner.a,group[1].p)||model.compare(inner.b,group.at(-2).p))
           errors.push([c.page,j,a,'wrong inner edges']);
       }
       const expected=group.map(x=>x.ch).join('');
       if(span.text.replaceAll(/\\s/gu,'')!==expected) errors.push([c.page,j,a,'text']);
       const root=document.createElement('article');
       const part=model.pieces(span)[0];
       quoteContent(root,model,part,true);
       let text='';
       model.walk(root.querySelector(a.k?'.notes':'.body'),(node,l,r,ch)=>text+=ch);
       if(text!==expected) errors.push([c.page,j,a,'wrong quote']);
       if(!a.k) {
         const linked=new Set(part.list.slice(a.i,b.i+1).flatMap(w=>w.token.refs));
         if(root.querySelectorAll('.note').length<linked.size) errors.push([c.page,j,a,'missing note']);
         quoteContent(root,model,part,false);
         if(root.querySelector('sup,.notes')) errors.push([c.page,j,a,'unwanted note']);
       }
       quotes++;
     }
   }
 }
 return {total,quotes,errors};
}"""
if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        errors = []
        for book in json.loads(Path("library.json").read_text()):
            tab, _ = open_book(browser, Path.cwd(), book['id'])
            result = tab.evaluate(CHECK)
            tab.context.close()
            print(book['id'],result['total'],result['quotes'],len(result['errors']),result['errors'][:5], flush=True)
            errors.extend(result['errors'])
        assert not errors
