'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const {prepare,registry,schema,stylesheet}=require('../presentation');
const catalog=require('../presets.json');
const get=registry(catalog);
const books=require('../library.json').map(({id})=>id);
const chapter=(entry,version=1)=>prepare({presentationVersion:version,chapters:[entry]},'new-book',catalog)[0];

assert.deepEqual(schema,require('../presentation.schema.json'));
for (const name of Object.keys(catalog.presets)) {
  const rules=get(name);
  const extra=rules.kind==='image'?{src:'art.png'}:
    ['divider','index'].includes(rules.kind)?{sheet:{layout:rules.kind}}:{};
  const named=chapter({...extra,preset:name});
  const local=chapter({...extra,presentation:structuredClone(rules)});
  assert.deepEqual(named,local);
  assert.equal(stylesheet(named),stylesheet(local));
}

const maamar=get('maamar-teves');
assert.equal(maamar.footnotes.layout,'inline');
assert.equal(get('maamar-lahak').footnotes.layout,'block');
assert.equal(get('maamar-lahak').footnotes.glosses,'letters');
assert.equal(get('maamar-lahak-glosses').footnotes.glosses,'letters-and-stars');
assert.equal(get('letter-general').body.scale,.8);
assert.equal(get('index-seder-dach').body.scale,1.4);
assert.equal(get('standard').body.scale,1);
assert.deepEqual(chapter({preset:'maamar-teves',page:52}),chapter({preset:'maamar-teves',page:7}));
const custom=chapter({presentation:{kind:'maamar',body:{font:'VTFronk',lineHeight:1.145},
  openingWord:{scale:1.5,verticalOffset:-.14,gap:.48},footnotes:{layout:'inline',lastLine:'right',indent:0}}});
assert.match(stylesheet(custom), /font-family:"VTFronk"/);
assert.match(stylesheet(custom), /margin-inline-end:0.48em/);
assert.match(stylesheet(custom), /text-align-last:right/);
assert.equal(custom.rules.pagination.growSteps,10);

for (const entry of [
  {}, {preset:'missing'}, {preset:'standard',presentation:{}}, {presentation:null},
  {preset:'standard',inline:false}, {preset:'index-lahak'}, {preset:'standard',src:'a.png'},
  {presentation:{kind:'unknown'}}, {presentation:{kind:'maamar',openingWord:{gap:-1}}},
  {presentation:{kind:'sicha',styles:{unknown:{color:'red'}}}},
  {presentation:{kind:'sicha',styles:{title:{color:'red;display:none'}}}},
  {presentation:{kind:'sicha',styles:{title:{color:'url(a)'}}}},
  {presentation:{kind:'sicha',footnotes:{layout:'columns'}}},
  {presentation:{kind:'sicha',pagination:{leadingSteps:1,growSteps:2}}}
]) assert.throws(()=>stylesheet(chapter(entry)),Error);
assert.throws(()=>registry({version:1,presets:{a:{extends:'b'},b:{extends:'a'}}}),/Circular/);
assert.throws(()=>registry({version:1,presets:{a:{extends:'absent'}}}),/Unknown preset/);
assert.throws(()=>chapter({preset:'standard'},2),/version/);

let chapters=0,sections=0;
for (const id of books) {
  const read=root=>JSON.parse(fs.readFileSync(root+'/books/'+id+'.json'));
  const current=read('.');
  const before=process.argv[2] && read(process.argv[2]);
  assert.equal(current.presentationVersion,1);
  if (before) {
    // Removing only the migrated fields must recover the complete source data.
    function content(book) {
      const copy=structuredClone(book);
      delete copy.presentationVersion;
      for (const c of copy.chapters)
        for (const key of ['preset','presentation','style','inline','cover']) delete c[key];
      return copy;
    }
    assert.deepEqual(content(current),content(before));
    prepare(before,id,catalog);
  }
  prepare(current,id,catalog);
  for (const [i,c] of current.chapters.entries()) {
    if (before) {
      const legacy=before.chapters[i].format.rules;
      if (legacy.image?.crop===false) delete legacy.image.crop;
      if (legacy.image && !Object.keys(legacy.image).length) delete legacy.image;
      assert.deepEqual(c.format.rules,legacy,id+' page '+c.page);
    }
    chapters++;
    sections+=c.sections?.length||0;
  }
}
console.log(Object.keys(catalog.presets).length,'definitions,',chapters,'chapters,',sections,'sections checked');
