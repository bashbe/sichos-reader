const {readFileSync:read,writeFileSync:write}=require("fs");
const {Node,DOMParser,parseHTML}=require('linkedom'),vm=require('vm'),assert=require('node:assert/strict');
const src=read('reader.js','utf8');
const code=src.slice(src.indexOf('function createComposer('),src.indexOf('function remember('));
const outputs={};
const expected = new Map([[3,0],[7,36],[17,144],[63,94],[75,0],[95,11],[111,1],[123,10],[127,7]]);
let totalCalls=0;
function inventory({chapters,pdf}){
  assert.equal(chapters.length,41);
  assert.equal(new Set(chapters.map(c=>c.page)).size,41);
  assert(read(pdf).length);
  let entries=0, images=0, scans=0;
  const pages=[];
  for(const c of chapters){
    if(c.scans){
      assert(!c.src && !c.sheets);
      assert.equal(c.format.rules.kind,'archive');
      assert.deepEqual(c.scans.map(s=>s.page),c.offsets.map(([page])=>page));
      assert.deepEqual(c.sections.map(s=>Number(s.label)+2),c.scans.map(s=>s.page));
      for(const s of c.scans){
        assert(read(s.src).length);
        scans++;
      }
      expected.set(c.page,c.page===57?42:c.page===80?12:0);
    }
    if(c.sheets){
      for(const s of c.sheets){
        assert(read(s.src).length);
        pages.push(s.page);
        images++;
      }
    } else {
      pages.push(...(c.offsets??[[c.page,0]]).map(([p])=>p));
    }
    for(const row of c.sheet?.rows??[]){
      if(row.kind!=='entry')continue;
      assert(chapters.some(t=>t.page===row.part));
      assert.equal(Number(row.folio),row.part-2);
      entries++;
    }
  }
  assert.equal(images,3);
  assert.equal(scans,41);
  assert.equal(entries,56);
  assert.deepEqual(chapters.filter(c=>c.sheet?.layout==='index').map(c=>c.page),[2,4,34,74,94,122]);
  const blanks=[6,14,16,62,92,110,137,138];
  assert.deepEqual(pages,Array.from({length:140},(_,i)=>i+1).filter(n=>!blanks.includes(n)));
}
for(const bookId of ['iyun','bosi','teves']){
 const data=JSON.parse(read('books/'+bookId+'.json'));
 require('../presentation').prepare(data,bookId,require('../presets.json'));
 if(bookId==='iyun')inventory(data);
 for (const c of data.chapters.filter(c=>c.sections)){
   c.offsets??=[[c.page,0]];c.notes??=[];c.sections.forEach((s,i)=>s.ordinal=i+1);
   const {document}=parseHTML("<html><body></body></html>");
   const engine=vm.runInNewContext(code+';createComposer(c)',{document,Node,NodeFilter:{SHOW_TEXT:4},DOMParser,bookId,c});
   const ranges=Array.from(engine.notes,([key,t])=>({key,start:0,end:t.length}));
   const html=engine.content({start:0,end:engine.words.length,ranges});
   if(bookId!=='iyun')continue;
   const tree=new DOMParser().parseFromString('<html><body>'+html+'</body></html>','text/html');
   assert.equal(tree.querySelector('.context,.source-context,.source-muted-note,.source-muted-title'),null);
   assert.equal(tree.querySelectorAll('.manuscript-pair').length,c.page===35?1:0);
   if(c.page===35){
     const img=tree.querySelector('.manuscript-pair button.manuscript img');
     assert.equal(img.getAttribute('src'),c.manuscript.src);
     assert(read(c.manuscript.src).length);
     assert.equal(tree.querySelectorAll('.manuscript-pair .source-item').length,8);
     const start=engine.words.findIndex(w=>w.kind==='source-key');
     assert(start>0);
     assert(!engine.content({start:0,end:start,ranges:[]}).includes('<img'));
     assert(engine.content({start:engine.words.length-2,end:engine.words.length,ranges:[]}).includes('<img'));
   }
   assert.equal(engine.notes.size,expected.get(c.page));
   expected.delete(c.page);
   totalCalls+=tree.querySelectorAll('a[data-key]').length;
   const unlinked=Array.from(tree.querySelectorAll('sup:not(:has(a))'),s=>s.textContent);
   assert.deepEqual(unlinked,c.page===7?['139','58','127']:c.page===80?['199','200']:[]);
   assert.equal(engine.endNotes.length,0);
   for(const a of tree.querySelectorAll('a[data-key]'))assert(tree.getElementById(a.getAttribute('href').slice(1)));
   const samples={};
   for (const [page] of c.offsets){
     const first=engine.words.findIndex(w=>w.printedPage===page);
     const last=engine.words.findLastIndex(w=>w.printedPage===page);
     assert(first>=0);
     if(c.scans){
       const section=engine.sectionWords.get('seif-'+(page-c.page+1));
       assert.equal(first,section);
       assert(last>first);
     }
     const calls=engine.words.slice(first,last+1).flatMap(w=>w.newNotes)
     const firstNote=calls.length ? [{key:calls[0],start:0,end:Math.min(25,engine.notes.get(calls[0]).length)}] : [];
     samples[page]=engine.content({start:first,end:Math.min(last+1,first+(calls.length?108:146)),ranges:firstNote});
   }
   outputs[c.page]={html,samples,words:engine.words.map(t=>[t.printedPage,t.html,t.refs])};
 }
}
assert.equal(expected.size,0);
assert.equal(totalCalls,372);
if(process.argv[2]) write(process.argv[2],JSON.stringify(outputs));
console.log('140 pages accounted for, 56 index entries, 357 notes and 372 linked calls.');
