'use strict';

function studyStore(book,model,warning) {
  const items=new Map();
  let db,failed=false;
  const colors=['yellow','green','blue','pink','orange'];
  function unavailable() {
    failed=true;
    warning('Only available in this tab. Export a backup before leaving.');
  }
  function reconcile(item) {
    if(item.id==='draft' && !item.span) {
      item.start=model.relocate(item.start);
      return item.start?item:null;
    }
    const current=model.restore(item.span);
    item.detached=!current;
    if(current) item.span=current;
    return item;
  }
  const ready=new Promise(resolve=>{
    const open=indexedDB.open('kovets-notebook',1);
    open.onupgradeneeded=()=>{
      const store=open.result.createObjectStore('entries',{keyPath:['book','id']});
      store.createIndex('book','book');
    };
    open.onblocked=open.onerror=()=>{unavailable();resolve();};
    open.onsuccess=()=>{
      db=open.result;
      db.onversionchange=()=>{db.close();unavailable();};
      const read=db.transaction('entries').objectStore('entries').index('book').getAll(book);
      read.onerror=()=>{unavailable();resolve();};
      read.onsuccess=()=>{
        for(const entry of read.result) {
          try {
            if(reconcile(entry)) items.set(entry.id,entry);
          } catch {unavailable();}
        }
        resolve();
      };
    };
  }).catch(unavailable);
  function write(changes) {
    if(!db) return;
    try {
      const tx=db.transaction('entries','readwrite');
      tx.onabort=unavailable;
      const store=tx.objectStore('entries');
      for(const [id,item] of changes) item?store.put(item):store.delete([book,id]);
    } catch {unavailable();}
  }
  function put(item) {
    item.book=book;
    item.updated=Date.now();
    items.set(item.id,item);
    write([[item.id,item]]);
    return item;
  }
  function remove(id) {
    items.delete(id);
    write([[id,null]]);
  }
  const list=()=>Array.from(items.values()).filter(item=>item.id!=='draft');
  function backup() {
    return JSON.stringify({version:1,book,items:list()},null,2);
  }
  function merge(json) {
    const data=JSON.parse(json);
    if(data?.version!==1||data.book!==book||!Array.isArray(data.items)) throw Error('Wrong notebook');
    const changes=new Map();
    for(const row of data.items) {
      if(!row || typeof row.id!=='string' || !/^[a-zA-Z0-9-]{8,80}$/.test(row.id) ||
        !Number.isSafeInteger(row.updated) || !['bookmark','passage'].includes(row.kind) ||
        typeof row.note!=='string'||typeof row.name!=='string'||typeof row.span?.text!=='string' ||
        !row.span.a || !row.span.b || typeof row.span.hash!=='string' ||
        (row.color!==null && !colors.includes(row.color))) throw Error('Invalid entry');
      if((changes.get(row.id)||items.get(row.id))?.updated>=row.updated) continue;
      const {id,kind,updated,span,color,name,note}=row;
      changes.set(id,reconcile({id,book,kind,updated,span,color,name,note}));
    }
    for(const [id,item] of changes) items.set(id,item);
    if(changes.size) write(changes);
    return changes.size;
  }
  return {ready,items,colors,put,remove,list,backup,merge,get temporary(){return failed;}};
}
