'use strict';

window.BookSearch=(()=>{
  const $=id=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const book=$('page') ? ReaderRoutes.book || 'example' : '';
  const destination=params.has('w') ? {
    chapter:Number(params.get('p')),
    spans:params.has('hits') ? params.get('hits').split(',').filter(Boolean)
      .map(pair=>pair.split('-').map(Number)) : null,
    anchor:params.has('note') ? {word:0,key:params.get('note'),offset:Number(params.get('w'))}
      : {word:Number(params.get('w'))}
  } : null;
  let target=destination, navigate, sectionTitle;

  // Text ranges avoid inserting spans into the measured paragraphs.
  function wordRanges(root) {
    if(!root) return [];
    const ranges=[];
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let node, last;
    while((node=walker.nextNode())) {
      if(node.parentElement.closest('sup,.star-call,button')) continue;
      const paragraph=node.parentElement.closest('p');
      if(paragraph?.classList.contains('sicha-source')) {
        if(last?.paragraph!==paragraph) {
          const source=new Range();
          source.selectNodeContents(paragraph);
          ranges.push(source);
        }
        last={paragraph};
        continue;
      }
      for(const match of node.data.matchAll(/\S+/gu)) {
        const start=match.index, end=start+match[0].length;
        if(!last || start || paragraph!==last.paragraph || last.space) {
          const range=new Range();
          range.setStart(node,start);
          ranges.push(range);
        }
        ranges.at(-1).setEnd(node,end);
        last={paragraph,space:end<node.length};
      }
      if(!node.data.trim()) last=null;
    }
    return ranges;
  }
  // Pagination stores a starred subnote in the parent flow, but displays
  // it separately. The opening words travel with the parent's star.
  function noteRanges(engine,r) {
    const groups=new Map(), locations=[];
    function append(token,offset) {
      const id=token.subkey || 'note-'+r.key;
      if(!groups.has(id)) groups.set(id,wordRanges($(id)).values());
      const range=groups.get(id).next().value;
      if(range) locations.push({range,offset});
    }
    const tokens=engine.notes.get(r.key);
    for(let i=r.start;i<r.end;i++) {
      append(tokens[i],i);
      tokens[i].childOpening?.forEach(token=>append(token,i));
    }
    return locations;
  }

  function showMatch(chapter,page) {
    CSS.highlights?.delete('passage');
    if(!target || !CSS.highlights || target.chapter!==chapter.page) return;
    const a=target.anchor;
    const offset=a.offset ?? a.word;
    const spans=target.spans ?? [[offset,offset+1]];
    const note=page.ranges?.find(r=>r.key===a.key);
    if(a.key && !note) return;
    const visible=note ? noteRanges(chapter.engine,note) :
      wordRanges($('page').querySelector('.body')).map((range,i)=>({range,offset:page.start+i}));
    const match=[];
    for(const [start,end] of spans) {
      const words=visible.filter(w=>w.offset>=start && w.offset<end);
      if(!words.length) continue;
      const first=words[0].range, last=words.at(-1).range;
      // Child notes can share an offset with the parent while being rendered
      // in a separate block. Never paint across intervening notes.
      const block=r=>r.startContainer.parentElement.closest('p,.note,.star-note');
      if(words.every(w=>block(w.range)===block(first))) {
        const range=first.cloneRange();
        range.setEnd(last.endContainer,last.endOffset);
        match.push(range);
      } else match.push(...words.map(w=>w.range));
    }
    if(match.length) CSS.highlights.set('passage',new Highlight(...match));
  }

  const dialog=document.createElement('dialog');
  dialog.id='search-dialog';
  dialog.setAttribute('aria-label','Search');
  dialog.innerHTML=`
    <div class="search-bar">
      <input id="query" type="search" dir="auto" inputmode="search" autofocus
             aria-label="Search words or ideas" placeholder="Search words or ideas">
      <button id="dismiss-search" aria-label="Close search">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
      </button>
    </div>
    <div class="filters">
      <p id="search-status" role="status"></p>
      <label><input id="exact" type="checkbox">Exact</label>
    </div>
    <div id="results"></div>`;
  document.body.append(dialog);
  const input=$('query'), exact=$('exact'), status=$('search-status'), box=$('results');
  let catalog, index, timer;
  const titles=new Map();
  async function json(path) {
    const response=await fetch(path);
    if(!response.ok) throw Error('Search data unavailable');
    return response.json();
  }
  function open() {
    if($('settings')) $('settings').open=false;
    dialog.showModal();
    input.focus();
    input.select();
    catalog??=json('library.json?v=5').then(items=>{
      for(const b of items) titles.set(b.id,b.title);
    }).catch(()=>{catalog=null; throw Error('No catalog');});
    run();
  }
  function resultLink(hit) {
    const {p,at,offset,pdf,spans}=hit;
    const link=document.createElement('a');
    const q=new URLSearchParams({book:p.book,p:p.chapter,w:offset});
    const position=i=>p.offsets?.[i] ?? p.start+i;
    const hits=spans.map(({start,end})=>[position(start),position(end-1)+1]);
    // Carry only positions when opening a result in another book or tab.
    q.set('hits',hits.map(pair=>pair.join('-')).join(','));
    if(p.key) q.set('note',p.key);
    link.href=ReaderRoutes.link(p.book,q);
    const heading=document.createElement('strong');
    link.append(heading);
    if(book) {
      heading.dir='rtl';
      heading.lang='he';
      heading.textContent=sectionTitle(hit);
    } else {
      heading.textContent=titles.get(p.book);
      const source=document.createElement('small');
      source.textContent='PDF '+pdf+(p.key?' · Footnote':'');
      link.append(source);
    }
    const excerpt=document.createElement('div');
    excerpt.dir='rtl';
    link.append(excerpt);
    const begin=Math.max(0,at-8);
    let end=Math.min(p.words.length,at+18);
    if(begin) excerpt.append('… ');
    let cursor=begin;
    for(const span of spans) {
      if(span.end<=begin || span.start>=end) continue;
      const start=Math.max(span.start,begin);
      if(start>cursor) excerpt.append(p.words.slice(cursor,start).join(' '),' ');
      const mark=document.createElement('mark');
      mark.textContent=p.words.slice(start,span.end).join(' ');
      excerpt.append(mark,' ');
      cursor=span.end;
      end=Math.max(end,cursor);
    }
    if(cursor<end) excerpt.append(p.words.slice(cursor,end).join(' '),' ');
    if(end<p.words.length) excerpt.append('…');
    if(p.book===book) link.onclick=event=>{
      if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !navigate) return;
      target={chapter:p.chapter,spans:hits,anchor:p.key?{key:p.key,offset,word:0}:{word:offset}};
      if(navigate(target)) {
        event.preventDefault();
        dialog.close();
      }
    };
    return link;
  }
  let revision=0;
  async function run() {
    const id=++revision;
    const query=input.value.trim();
    box.replaceChildren();
    box.scrollTop=0;
    status.textContent=query?'Searching…':'';
    try {
      await catalog;
      if(!dialog.open || id!==revision) return;
      if(!query) {
        status.textContent=book ? titles.get(book) || 'This book' : 'All books';
        return;
      }
      if(book && !sectionTitle) return;
      index??=json('search-index.json?v=3').then(Semantic.create).catch(error=>{index=null;throw error;});
      const find=await index;
      if(!dialog.open || id!==revision) return;
      const results=find(query,book,exact.checked);
      status.textContent=results.length ? results.length+(results.length===1?' passage':' passages')
        : 'No results. Try fewer words or another language.';
      let count=0;
      function more() {
        for(const hit of results.slice(count,count+20)) box.append(resultLink(hit));
        count+=20;
        if(count<results.length) {
          const next=document.createElement('button');
          next.textContent='Show more';
          next.onclick=()=>{next.remove();more();};
          box.append(next);
        }
      }
      more();
    } catch {
      if(id===revision) status.textContent='Search could not load. Reopen search to retry.';
    }
  }
  $('search-open').onclick=open;
  $('dismiss-search').onclick=()=>dialog.close();
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) dialog.close();
  });
  dialog.addEventListener('close',()=>{
    clearTimeout(timer);
    revision++;
  });
  input.oninput=()=>{
    clearTimeout(timer);
    revision++;
    timer=setTimeout(run,120);
  };
  exact.onchange=()=>{
    clearTimeout(timer);
    run();
  };
  function connect(fn,heading) {
    navigate=fn;
    sectionTitle=heading;
    if(dialog.open) run();
  }
  return {destination,showMatch,connect};
})();
