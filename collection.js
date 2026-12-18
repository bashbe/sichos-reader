'use strict';

// Compose the open passage first. The remaining chapters are measured in
// reading order, in small batches, using exactly the same fonts and margins.
function sectionNumber(n) {
  if (n>99) return String(n);
  if (n===15 || n===16) return n===15?'טו':'טז';
  return ' יכלמנסעפצ'[Math.floor(n/10)].trim()+' אבגדהוזחט'[n%10].trim();
}

function createCollection(data, bookId, savedPosition, savePosition=()=>{}) {
  const chapters=data.chapters;
  if (!chapters?.length) throw Error('No chapters in this book');
  const records={}, links=[], toc=byId('toc-rows');
  toc.replaceChildren();
  byId('toc-title').textContent=data.tocTitle || 'תוכן העניינים';
  for (const a of document.querySelectorAll('a.source')) a.hidden=!data.pdf;
  for(const [i,c] of chapters.entries()) {
    c.page??=i+1;
    if(!Number.isInteger(c.page)||c.page<1||records[c.page]) throw Error('Invalid or duplicate chapter page');
    c.fixed=Boolean(c.src || c.sheet);
    c.lang=c.lang==='yi'?'yi':'he';
    c.offsets??=[[c.page,0]];
    c.notes??=[];
    c.title??=data.title;
    c.url=ReaderRoutes.link(bookId,{p:c.page});
    if(!c.fixed) {
      if(!c.sections?.length) throw Error('Empty chapter '+c.page);
      c.sections.forEach((s,j)=>{s.ordinal=j+1;s.label??=sectionNumber(j+1);});
      for (const note of c.notes) {
        if (note.anchor) continue;
        note.label=String(note.label);
        if (!/^(?:[א-ת]{1,2}|\*|\*?\d+\*?)$/.test(note.label)) throw Error('Invalid note label');
      }
    }
    records[c.page]=c;
    const link=document.createElement('a');
    link.className='toc-row';
    link.dataset.part=c.page;
    link.href=c.url;
    link.innerHTML='<span></span><span class="leader"></span><bdi>…</bdi>';
    link.firstChild.textContent=c.tocTitle || c.title;
    toc.append(link);
    links.push(link);
  }
  const hasFooter=(c,n)=>Boolean(c.unreviewed && (n>0 || c.continued));
  const currentPart=()=>Number(new URLSearchParams(location.search).get('p'))||chapters[0].page;
  function requestedChapter() {
    const target=currentPart();
    return chapters.findIndex(c=>c.page===target || c.scans?.some(s=>s.page===target));
  }
  function requestedPosition(c) {
    if (location.hash==='#fin') return 'last';
    const target=currentPart();
    const i=c.scans?.findIndex(s=>s.page===target);
    if (!i || i<0) return 0;
    c.engine ??= createComposer(c);
    return {word:c.engine.sectionWords.get('seif-'+(i+1))};
  }
  // A fresh chapter link wins over the library bookmark. Reloading a
  // chapter URL can still recover the exact position in this history entry.
  function resumePosition(saved) {
    const c=records[saved?.chapter];
    if (!c || c.page!==saved.chapter) return null;
    const a=saved.anchor;
    const valid=n=>Number.isSafeInteger(n) && n>=0;
    if (c.sheet?.layout==='index') {
      if (!valid(a?.row) || a.row>=c.sheet.rows.length) return null;
    } else if (c.fixed) {
      if (!valid(a) || a>=(c.sheets?.length ?? 1)) return null;
    } else {
      if (!valid(a?.word)) return null;
      c.engine ??= createComposer(c);
      if (a.key!==undefined) {
        const note=c.engine.notes.get(a.key);
        if (!note || !valid(a.offset) || a.offset>=note.length) return null;
      } else if (a.word>=c.engine.words.length) return null;
    }
    return {index:chapters.indexOf(c),anchor:a};
  }
  function historyPosition() {
    const entry=window.history?.state?.reading;
    return entry?.book===bookId ? resumePosition(entry) : null;
  }
  const directed=new URLSearchParams(location.search).has('p') || location.hash==='#fin';
  const study=window.Study?.init(chapters,bookId,makeSheet,position=>{
    const dest=resumePosition(position);
    if(!ready || !dest) return false;
    move(dest.index,dest.anchor,'pushState');
    return true;
  });
  const result=resumePosition(study?.destination ?? window.BookSearch?.destination);
  const restored=historyPosition() ?? result ?? (directed ? null : resumePosition(savedPosition));
  let index=restored?.index ?? Math.max(0,requestedChapter());
  let local=0, pending=restored?.anchor ?? requestedPosition(chapters[index]);
  let ready=false, revision=0, timeout, previousLayout;
  // Automatic reflows share one reading position. A shorter viewport can
  // put earlier words at the top, but those words are not a page turn.
  let resizeAnchor=restored?.anchor ?? null, preferences;
  const active=()=>chapters[index];
  let cacheKey, cached;
  // Compare without moving the reading position. Several printed pages
  // can fit on a single screen, and a long note can continue on its own.
  const scanDialog=byId('original-scan');
  let scanIndex=0;
  function showScan(index, manuscript=false) {
    const c=active(), scan=c.scans?.[index];
    if (!scan) return;
    scanIndex=index;
    byId('earlier-scan').disabled=index===0;
    byId('later-scan').disabled=index===c.scans.length-1;
    byId('scan-title').textContent=(manuscript?'Manuscript · PDF page ':'PDF page ')+scan.page;
    const image=scanDialog.querySelector('img');
    image.alt=c.title+' · '+scan.page;
    image.src=manuscript ? c.manuscript.src : scan.src;
    scanDialog.querySelector('a').href=data.pdf+'#page='+scan.page;
  }
  byId('compare').onclick=()=>{
    const c=active(), p=c.pages[local];
    if (pending!==null || !p || !c.scans) return;
    const source=sourcePage(c,p);
    byId('settings').open=false;
    showScan(Math.max(0,c.scans.findIndex(s=>s.page===source)));
    scanDialog.showModal();
  };
  byId('earlier-scan').onclick=()=>showScan(scanIndex-1);
  byId('later-scan').onclick=()=>showScan(scanIndex+1);

  function sourcePage(c,p) {
    if (c.scans && p && p.start===p.end && p.ranges.length)
      return c.engine.notePage(p.ranges[0].key) || c.page;
    return c.sheets?.[local]?.page || c.engine?.words[p?.start]?.printedPage || c.page;
  }
  function refreshNumbers() {
    if (!cached || chapters.some(c=>!c.complete)) return;
    try {
      localStorage.setItem(cacheKey,JSON.stringify(chapters.map(c=>c.pages.length)));
    } catch { /* Optional, used to avoid waiting on a second visit. */ }
  }

  function updateCounter() {
    let offset=0;
    for (const [i,c] of chapters.entries()) {
      c.first=offset===null ? null : offset+1;
      const label=links[i].querySelector('bdi');
      const value=String(c.first ?? '…');
      if (label.textContent!==value) label.textContent=value;
      const count=c.complete ? c.pages.length : cached[i];
      offset=offset!==null && count ? offset+count : null;
    }
    const c=active();
    const number=c.first===null || pending!==null ? null : c.first+local;
    const digital=number!==null && offset!==null;
    const source=pending===null ? sourcePage(c,c.pages[local]) : c.page;
    const value=digital ? number+' / '+offset : '…';
    byId('print-label').hidden=true;
    counter.dataset.ready=String(digital);
    counter.setAttribute('aria-busy',String(!digital));
    if (data.pdf) for (const a of document.querySelectorAll('a.source')) a.href=data.pdf+'#page='+source;
    if (byId('pagination').textContent!==value) {
      byId('pagination').textContent=value;
      const status=digital ? 'Page '+number+' of '+offset : 'Preparing pages';
      byId('page-status').textContent=status;
      counter.setAttribute('aria-label',status+' · תוכן העניינים');
    }
    if (!c.engine) return;
    for (const button of byId('toc-rows').querySelectorAll('button[data-section]')) {
      const n=c.pages.findIndex(p=>contains(p,{word:c.engine.sectionWords.get(button.dataset.section)}));
      button.querySelector('bdi').textContent=n<0 || c.first===null ? '…' : c.first+n;
    }
  }

  function buttons() {
    const c=active();
    byId('prev').disabled=pending!==null || (index===0 && local===0);
    byId('next').disabled=pending!==null || (local===c.pages.length-1 && (!c.complete || index===chapters.length-1));
  }

  function selectChapter() {
    const c=active();
    const {key,rules}=c.format;
    const kind=rules.kind;
    document.body.dataset.header=key;
    page.dataset.format=key;
    document.body.classList.toggle('hide-opening',!!rules.header.hideOnOpening);
    document.body.classList.toggle('center-sheet',!!rules.image?.center);
    document.body.classList.toggle('facsimile',Boolean(c.src));
    document.body.classList.toggle('typeset',Boolean(c.sheet));
    document.body.classList.toggle('in-index',c.sheet?.layout==='index');
    byId('compare').hidden=byId('ocr-warning').hidden=!c.scans;
    const head=document.querySelector('.sicha-title');
    const running=c.running || c.tocTitle || c.title;
    const split=Array.isArray(running);
    head.classList.toggle('triptych',split);
    head.classList.toggle('summary-heading',kind==='synopsis');
    if (split) {
      head.replaceChildren(...running.map((text,i)=>{
        const part=document.createElement(i===1?'b':'span');
        part.textContent=text;
        return part;
      }));
    } else head.textContent=running;
    document.title=c.title+' · Kovets Reader';
    if (data.pdf) for (const a of document.querySelectorAll('a.source')) a.href=data.pdf+'#page='+c.page;
    for (const a of links) a.removeAttribute('aria-current');
    links[index].setAttribute('aria-current','page');
    byId('toc-rows').querySelector('.sections')?.remove();
    const sections=records[c.page]?.sections;
    if (!sections || sections.length<2) return;
    const details=document.createElement('details');
    details.className='sections';
    details.innerHTML='<summary>'+(c.scans?'עמודי הדפוס':kind==='study'?'עיונים':kind==='tanya'?'פרקים':kind==='maamar'?'סעיפי המאמר':'סעיפי השיחה')+'</summary>';
    for (const section of sections) {
      if (!section.label) continue;
      const button=document.createElement('button');
      button.dataset.section='seif-'+section.ordinal;
      button.className='toc-row';
      button.innerHTML='<span></span><span class="leader"></span><bdi></bdi>';
      button.firstChild.textContent=section.label;
      details.append(button);
    }
    details.open=chapters.length===1;
    links[index].after(details);
  }

  function makeSheet({layout,rows}) {
    const sheet=document.createElement('section');
    sheet.className='text-sheet '+layout;
    sheet.lang='he';
    for (const {kind,text,part,folio} of rows) {
      const row=document.createElement(part?'a':kind==='title'?'h2':'div');
      row.className=kind;
      const label=document.createElement('span');
      label.textContent=text;
      row.append(label);
      if (part) {
        row.href=records[part].url;
        row.dataset.destination=part;
        const number=document.createElement('bdi');
        number.textContent=folio;
        if (/^\d+$/.test(folio)) number.dir='ltr';
        label.append(document.createElement('i'));
        row.append(number);
      }
      sheet.append(row);
    }
    return sheet;
  }

  // Measure whole entries at the current Aa size. A heading should travel
  // with the following entry, and the final ornament with the last one.
  function indexPages(c) {
    measure.dataset.format=c.format.key;
    const {rows}=c.sheet;
    const sheet=makeSheet(c.sheet);
    measure.classList.add('index-measure');
    measure.replaceChildren(sheet);
    const pages=[];
    const heights=Array.from(sheet.children,row=>row.getBoundingClientRect().height);
    const available=measure.clientHeight;
    for (let start=0;start<rows.length;) {
      let end=start, height=0;
      while (end<rows.length && height+heights[end]<=available) height+=heights[end++];
      end=Math.max(start+1,end);
      if (end<rows.length) {
        const limit=end;
        if (['mark','seal'].includes(rows[end].kind)) end--;
        while (end>start && !rows[end-1].part) end--;
        if (end===start) end=limit;
      }
      pages.push({page:c.page,start,end});
      start=end;
    }
    measure.replaceChildren();
    measure.classList.remove('index-measure');
    return pages;
  }

  function pageAnchor() {
    const c=active(), p=c.pages[local];
    if (c.sheet?.layout==='index') return {row:p.start};
    if (c.fixed) return local;
    // Prefer the first body word. Note-only pages retain the split offset.
    return p.start<p.end ? {word:p.start} : remember(p);
  }

  function showPage(n, restoring=false) {
    if (!restoring) resizeAnchor=null;
    const c=active();
    pending=null;
    local=n;
    byId('running').classList.toggle('opening-page',n===0 && Boolean(c.engine?.words[0]?.heading || c.format.rules.kind==='foreword'));
    const footer=hasFooter(c,n);
    byId('notice').hidden=!footer;
    page.classList.toggle('with-notice',footer);
    if (c.sheet) {
      const {start,end}=c.pages[n];
      const sheet=makeSheet({...c.sheet,rows:c.sheet.rows.slice(start,end)});
      page.replaceChildren(sheet);
      if (c.sheet.layout==='index') {
        const free=Math.max(0,page.clientHeight-sheet.offsetHeight);
        sheet.style.marginTop=Math.min(free/2,page.clientWidth*.16)+'px';
      }
    } else if (c.src) {
      const img=new Image();
      img.src=c.sheets?.[n]?.src || c.src;
      img.alt=c.title+(c.sheets?.length>1 ? ' · '+(n+1)+' / '+c.sheets.length : '');
      img.className='sheet';
      if(c.format.rules.image?.crop) {
        const windowEl=document.createElement('div');
        windowEl.className='cover-window';
        windowEl.append(img);
        page.replaceChildren(windowEl);
      } else page.replaceChildren(img);
    } else {
      measure.dataset.format=c.format.key;
      c.engine.render(c.pages[n],footer);
    }
    page.scrollTop=0;
    const position={chapter:c.page,anchor:resizeAnchor ?? pageAnchor()};
    savePosition(position);
    window.BookSearch?.showMatch(c,c.pages[n]);
    study?.render(c,c.pages[n],n);
    try {
      const h=window.history;
      h?.replaceState({...h.state,reading:{book:bookId,...position}},'');
    } catch { /* The browser may limit history updates during rapid turns. */ }
    byId('state').hidden=true;
    buttons();
    updateCounter();
  }

  function reveal() {
    if (pending===null) return;
    const c=active();
    let target=pending;
    if (target==='last') target=c.complete ? c.pages.length-1 : -1;
    else if (target.row!==undefined) target=c.pages.findIndex(p=>p.start<=pending.row && pending.row<p.end);
    else if (typeof target==='object') target=c.pages.findIndex(p=>contains(p,pending));
    if (target>=0 && target<c.pages.length) showPage(target,true);
    else if (c.complete) showPage(c.pages.length-1,true);
  }

  function move(i,target=0,historyMode='replaceState') {
    if (!ready || !chapters[i]) return;
    resizeAnchor=null;
    index=i;
    local=0;
    pending=target;
    if (historyMode) history[historyMode](null,'',active().url);
    selectChapter();
    byId('state').hidden=false;
    buttons();
    reveal();
    if (pending!==null) updateCounter();
  }

  function turn(delta) {
    if (!ready || pending!==null) return;
    const c=active();
    if (local+delta<0) move(index-1,'last');
    else if (local+delta<c.pages.length) showPage(local+delta);
    else if (c.complete) move(index+1);
  }

  function select(event) {
    const link=event.target.closest('a[data-part]');
    if (link && (event.ctrlKey || event.metaKey || event.shiftKey || !ready)) return;
    const button=event.target.closest('button[data-section]');
    if (!link && !button) return;
    event.preventDefault();
    byId('toc').close();
    if (link) move(links.indexOf(link),0,'pushState');
    else {
      active().engine ??= createComposer(records[active().page]);
      move(index,{word:active().engine.sectionWords.get(button.dataset.section)});
    }
  }

  function followNote(key) {
    const n=active().pages.findIndex(p=>p.ranges.some(r=>r.key===key && r.start===0));
    if (n<0) return;
    if (n!==local) showPage(n);
    byId('note-'+key)?.focus();
  }

  function buildOne(c) {
    measure.dataset.format=c.format.key;
    if (!c.engine) c.engine=createComposer(records[c.page]);
    measure.classList.toggle('with-notice',hasFooter(c,c.pages.length));
    const p=c.engine.compose(c.pages.at(-1)?.end || 0,c.carry);
    c.carry=p.pending || [];
    delete p.pending;
    c.pages.push(p);
    c.complete=p.end===c.engine.words.length && !c.carry.length;
  }

  function batch(version) {
    if (version!==revision) return;
    try {
      const start=performance.now();
      do {
        const c=active().complete ? chapters.find(item=>!item.complete) : active();
        if (!c) {
          measure.replaceChildren();
          refreshNumbers();
          updateCounter();
          return;
        }
        buildOne(c);
        if (c===active()) {
          reveal();
          buttons();
        }
        if (c.complete) updateCounter();
      } while (performance.now()-start<20);
      setTimeout(()=>batch(version),0);
    } catch (error) {
      console.error(error);
      ready=false;
      previousLayout=null;
      byId('state').hidden=false;
      byId('state').querySelector('span').textContent='Could not prepare pages. ';
      byId('retry').hidden=false;
    }
  }

  function layout() {
    if (!ready || !frame.clientWidth || !frame.clientHeight) return;
    const settings=[document.documentElement.className,getComputedStyle(document.documentElement).fontSize,size].join('|');
    const key=[frame.clientWidth,frame.clientHeight,settings].join('|');
    if (key===previousLayout) return;
    previousLayout=key;
    cacheKey='sichos.v19.'+bookId+'.'+data.formatKey+'.'+key;
    cached=[];
    try {
      const counts=JSON.parse(localStorage.getItem(cacheKey));
      if (Array.isArray(counts) && counts.length===chapters.length && counts.every(n=>Number.isInteger(n) && n>0)) cached=counts;
    } catch { /* The printed counter remains available without storage. */ }
    const changed=preferences!==undefined && settings!==preferences;
    preferences=settings;
    if (changed) resizeAnchor=null;
    if (pending===null) {
      const c=active();
      pending=changed && !c.fixed ? remember(c.pages[local]) : resizeAnchor ?? pageAnchor();
      // A deliberate Aa change starts a new position on the resulting page.
      if (!changed) resizeAnchor=pending;
    }
    for (const c of chapters) {
      c.pages=c.sheet?.layout==='index' ? indexPages(c)
        : c.fixed ? (c.sheets || [{page:c.page}]) : [];
      c.complete=c.fixed;
      c.carry=[];
    }
    local=0;
    buttons();
    reveal();
    updateCounter();
    batch(++revision);
  }

  function schedule() {
    if (!ready) return;
    clearTimeout(timeout);
    timeout=setTimeout(layout,80);
  }

  function start() {
    ready=true;
    if(!active().fixed) byId('state').hidden=false;
    selectChapter();
    layout();
  }

  page.addEventListener('click',event=>{
    if (event.target.closest('.manuscript') && active().manuscript) {
      showScan(0,true);
      scanDialog.showModal();
      return;
    }
    if (event.target.matches('.sheet')) turn(1);
    const link=event.target.closest('a[data-destination]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!window.getSelection()?.toString()) move(chapters.indexOf(records[link.dataset.destination]),0,'pushState');
  });
  window.addEventListener('popstate',()=>{
    const entry=historyPosition();
    const dest=entry?.index ?? requestedChapter();
    if (dest>=0) move(dest,entry?.anchor ?? requestedPosition(chapters[dest]),null);
  });
  function searchHeading({p,offset}) {
    const c=records[p.chapter];
    const title=c.tocTitle || c.title;
    // In a transcription each section is a scanned leaf, not a named heading.
    if(c.scans || c.sections.length<2) return title;
    c.engine ??= createComposer(c);
    // A note offset counts words within the note. Locate its call in the text.
    const word=p.key ? c.engine.words.findIndex(w=>w.newNotes.includes(p.key)) : offset;
    const section=c.sections.findLast(s=>c.engine.sectionWords.get('seif-'+s.ordinal)<=word);
    const label=section?.label;
    if(!label) return title;
    if(!/^[א-ת]{1,2}$/.test(label)) return label;
    if(chapters.length===1) return 'סעיף '+label;
    return title+' · '+label;
  }
  window.BookSearch?.connect(position=>{
    const target=resumePosition(position);
    if (!ready || !target) return false;
    move(target.index,target.anchor,'pushState');
    return true;
  },searchHeading);
  return {start,schedule,turn,select,followNote};
}
