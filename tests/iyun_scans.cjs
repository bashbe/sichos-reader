// Exercise the scan controls and printed page links independently of layout.
// Use one synthetic screen per printed page. The real composer is tested
// separately in iyun.cjs.
const { readFileSync: read } = require('node:fs');
const { parseHTML } = require('linkedom');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const book = JSON.parse(read('books/iyun.json'));
require('../presentation').prepare(book,'iyun',require('../presets.json'));
const chapters = book.chapters.filter(c => c.scans);
const { document, window } = parseHTML(read('read.html', 'utf8'));
const byId = id => document.getElementById(id);
const location = {search: '?book=iyun&p=35', hash: ''};
const context = {
  ReaderRoutes:{link:(book,{p})=>'read.html?book='+book+'&p='+p},
  window, document, byId, location, URLSearchParams, console,
  getComputedStyle: () => ({fontSize:'16px'}), size:1,
  frame: {clientWidth:360, clientHeight:730}, page:byId('page'),
  counter:byId('counter'), measure:byId('measure'), performance:{now:()=>1},
  contains: (p, target) => p.start===target.word,
  createComposer(c) {
    return {
      sectionWords:new Map(c.sections.map((s,i)=>['seif-'+s.ordinal,i])),
      words:c.scans.map(s=>({printedPage:s.page})),
      compose:start=>({start,end:start+1,ranges:[]}),
      render:()=>{}
    };
  }
};
const make = vm.runInNewContext(read('collection.js','utf8')+';createCollection',context);
const reader = make({chapters,pdf:book.pdf},'iyun');
reader.start();
const dialog = byId('original-scan');
let opened=0;
dialog.showModal=()=>opened++;
byId('page').innerHTML='<button class="manuscript"><img></button>';
byId('page').querySelector('img').dispatchEvent(new window.Event('click',{bubbles:true}));
assert.equal(opened,1);
assert.equal(dialog.querySelector('img').src,chapters[0].manuscript.src);
assert.equal(dialog.querySelector('a').href,book.pdf+'#page=35');
for(const c of chapters) {
  for(const [i,s] of c.scans.entries()) {
    location.search='?book=iyun&p='+s.page;
    window.dispatchEvent(new window.Event('popstate'));
    assert.equal(byId('compare').hidden,false);
    byId('compare').onclick();
    assert.equal(dialog.querySelector('img').src,s.src);
    assert.equal(dialog.querySelector('a').href,book.pdf+'#page='+s.page);
    assert.equal(byId('earlier-scan').disabled,i===0);
    assert.equal(byId('later-scan').disabled,i===c.scans.length-1);
    if(i>0) {
      byId('earlier-scan').onclick();
      assert.equal(dialog.querySelector('img').src,c.scans[i-1].src);
      byId('later-scan').onclick();
      assert.equal(dialog.querySelector('img').src,s.src);
    }
  }
}
assert.equal(opened,42);
console.log('Manuscript zoom, all 41 printed-page links, scan controls and original PDF destinations passed.');
