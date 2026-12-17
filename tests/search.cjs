'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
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
assert(find('ביטול').some(hit=>!hit.matched),'No latent-only results');
assert.equal(find('zzunknownzz').length,0);
assert.deepEqual(find('...'),[]);
for(const [id,chapter,key,start,pdf,text,offsets,leaves,encoded] of index.passages){
  assert.equal(Buffer.from(encoded,'base64').length,index.dim);
  assert(!offsets || offsets.length===text.split(' ').length);
  assert(pdf>=1 && chapter>=1 && start>=0 && Array.isArray(leaves));
}
const files=require('../offline-assets.json');
for(const {id} of all){
  const paths=files.shared.concat(files.books[id].files);
  assert(paths.includes(require('../books/'+id+'.json').pdf));
  for (const path of paths) assert(fs.statSync(path).isFile());
}
console.log(index.passages.length,'indexed passages, lexical and latent matches, all offline assets checked.');
