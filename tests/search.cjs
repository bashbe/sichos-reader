'use strict';
const assert=require('node:assert/strict');
const {create}=require('../semantic');
const index=require('../search-index.json');
const find=create(index);
const all=require('../library.json');
const books=new Set(index.passages.map(p=>p[0]));
assert.deepEqual(books,new Set(all.map(b=>b.id)));
assert(find('בָּאתִי לְגַנִּי','bosi',true).some(h=>h.p.chapter===27));
assert(find('להבין ענין התפלה','iyun',true).some(h=>h.pdf===87 && !h.p.key));
assert(find('חנוכה','chanukah',true).some(h=>h.p.key==='11*'));
assert.equal(find('les trésors du roi','',true).length,0);
const gold=find('les trésors du roi');
assert.equal(gold[0].pdf,46);
assert.equal(gold[0].p.book,'iyun');
assert(gold[0].p.words.join(' ').includes('אוצרות'));
assert.equal(find('victoire des livres')[0].p.book,'teves');
assert(find('prayer').slice(0,5).every(h=>h.p.words.join(' ').includes('תפל')));
assert(find('ביטול').some(hit=>!hit.spans.length),'No latent-only results');
for(const exact of [false,true]) {
  const hits=find('יראת שמים','iyun',exact);
  assert(hits.every(hit=>hit.p.book==='iyun'));
  // The overlapping index windows can rank differently in exact mode.
  const {p,spans,pdf}=hits.find(hit=>hit.offset===2363 && hit.p.chapter===17);
  assert.equal(pdf,26);
  assert.deepEqual(spans.map(({start,end})=>p.words.slice(start,end).join(' ')),['יראת שמים,','יראת שמים']);
}
const sample=create({terms:[],dim:0,passages:[
  ['example',1,null,0,1,'יִרְאַת־שָׁמַיִם — יראת שמים',null,[],'']
]});
assert.deepEqual(sample('יראת שמים','example',true)[0].spans,[{start:0,end:1},{start:2,end:4}]);
assert.equal(find('zzunknownzz').length,0);
assert.deepEqual(find('...'),[]);
for(const [id,chapter,key,start,pdf,text,offsets,leaves,encoded] of index.passages){
  assert.equal(Buffer.from(encoded,'base64').length,index.dim);
  assert(!offsets || offsets.length===text.split(' ').length);
  assert(pdf>=1 && chapter>=1 && start>=0 && Array.isArray(leaves));
}
console.log(index.passages.length,'indexed passages, lexical and latent matches checked.');
