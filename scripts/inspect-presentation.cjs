// Print the effective rules for a chapter, or the inventory for the whole library.
'use strict';
const {prepare,stylesheet}=require('../presentation');
const catalog=require('../presets.json');
const library=require('../library.json');
const [book,page]=process.argv.slice(2);
if (book && !library.some(x=>x.id===book)) throw Error('Unknown book '+book);
const inventory=[];
for (const {id} of library) {
  if (book && id!==book) continue;
  const data=require('../books/'+id+'.json');
  prepare(data,id,catalog);
  for (const c of data.chapters) {
    if (page && c.page!==Number(page)) continue;
    const lineage=[];
    for (let name=c.preset;name;name=catalog.presets[name].extends) lineage.unshift(name);
    const {rules}=c.format;
    inventory.push({book:id,page:c.page,origin:c.preset || 'local',lineage,
      sections:c.sections?.length,notes:c.notes?.length,rules,css:stylesheet(c.format)});
  }
}
if (!inventory.length) throw Error('Use a chapter start page');
console.log(JSON.stringify(page?inventory[0]:inventory,null,2));
