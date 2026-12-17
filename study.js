'use strict';
const Study=(()=>{
  const $=id=>document.getElementById(id);
  const paths={
    search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
    share:'M12 15V2m-5 5 5-5 5 5M6 10H4v11h16V10h-2',
    offline:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    back:'M9 4 3 10l6 6M4 10h10a6 6 0 0 1 0 12h-2',
    library:'M4 3v18m5-18v18m5-17 6 16',
    close:'M6 6l12 12M6 18 18 6',
    previous:'M15 5l-7 7 7 7'
  };
  const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
  const dialog=document.createElement('dialog');
  dialog.id='study';
  dialog.dir='ltr';
  dialog.setAttribute('aria-labelledby','study-title');
  dialog.innerHTML='<header><button id="previous" aria-label="Study tools">'+icon('previous')+'</button><h2 id="study-title"></h2><button id="dismiss" aria-label="Close">'+icon('close')+'</button></header><div class="study-scroll"></div>';
  document.body.append(dialog);
  const box=dialog.querySelector('.study-scroll');
  const reader=!!$('page');
  let current, jump, book, target, savedRange, lastSearch='', scope='', exact=false;
  const stack=[];
  const params=new URLSearchParams(location.search);
  const catalog=fetch('library.json?v=4').then(r=>r.json()).catch(()=>[]);
  let books=[];
  catalog.then(items=>books=items);
  const title=id=>books.find(b=>b.id===id)?.title || id;
  function open(heading,home=false) {
    $('study-title').textContent=heading;
    $('previous').hidden=!reader || home;
    dialog.querySelector('.search-form')?.remove();
    box.removeAttribute('id');
    box.replaceChildren();
    box.scrollTop=0;
    if(!dialog.open) dialog.showModal();
    return box;
  }
  $('dismiss').onclick=()=>dialog.close();
  $('previous').onclick=tools;
  function element(tag,text,cls) {
    const node=document.createElement(tag);
    if(text!=null) node.textContent=text;
    if(cls) node.className=cls;
    return node;
  }
  function action(symbol,name,detail,run) {
    const button=element('button',null,'action');
    button.innerHTML=icon(symbol);
    const label=element('span',name);
    label.append(element('small',detail));
    button.append(label);
    button.onclick=run;
    box.append(button);
  }
  function selection() {
    const s=window.getSelection();
    if(!reader || !s?.rangeCount || s.isCollapsed || !s.toString().trim()) return null;
    const r=s.getRangeAt(0);
    return $('page').contains(r.commonAncestorContainer) ? r.cloneRange() : null;
  }
  function tools() {
    open('Study tools',true);
    if(stack.length) action('back','Return to passage','Go back to your previous place',goBack);
    action('search','Search','Find words or explore related ideas',search);
    if(current) action('share',savedRange?'Share selection':'Share page',
      savedRange?'Create a quotation with its source':'Select text on the page to share a shorter quote',()=>{
        Quote.open(open('Share'),current,savedRange,title(book),urlFor);
      });
    action('offline','Offline reading','Download a book or manage saved copies',offline);
    box.append(element('div',null,'break'));
    action('library','Library','Browse all books',()=>location.assign('./'));
  }
  function offline(){Offline.show(open('Offline reading'),catalog);}
  function destination() {
    if(!params.has('w') && !params.has('row') && !params.has('sheet')) return null;
    const anchor=params.has('row') ? {row:Number(params.get('row'))} :
      params.has('sheet') ? Number(params.get('sheet')) : {word:Number(params.get('w'))};
    if(params.get('note') && typeof anchor==='object') {
      anchor.key=params.get('note');
      anchor.offset=Number(params.get('offset'));
    }
    return {book:params.get('book'),chapter:Number(params.get('p')),anchor};
  }
  function urlFor(loc) {
    const a=loc.anchor;
    const url=new URL('read.html',location.href);
    const q=url.searchParams;
    q.set('book',loc.book);
    q.set('p',loc.chapter);
    if(typeof a==='number') q.set('sheet',a);
    else if(a.row!==undefined) q.set('row',a.row);
    else {
      q.set('w',a.word);
      if(a.key) {q.set('note',a.key);q.set('offset',a.offset);}
    }
    return url;
  }
  function rememberPlace(){
    if(!current) return;
    const {book,chapter,anchor}=current;
    stack.push({book,chapter,anchor});
    if(stack.length>20) stack.shift();
    $('return-to').hidden=false;
  }
  function go(loc,returning=false) {
    dialog.close();
    if(!returning) rememberPlace();
    if(loc.book===book && jump) {
      target=returning ? null : loc;
      if(jump(loc)) return;
    }
    const url=urlFor(loc);
    if(stack.length) {
      try {
        sessionStorage.setItem('sichos.detour',JSON.stringify(stack));
        url.hash='detour';
      } catch { /* Browser Back still works. */ }
    }
    location.assign(url);
  }
  function goBack() {
    if(!stack.length) return;
    const loc=stack.pop();
    $('return-to').hidden=!stack.length;
    go(loc,true);
  }
  function connect(id,navigate) {
    book=scope=id;
    jump=navigate;
    target=destination();
    if(location.hash==='#detour') {
      try {
        const saved=JSON.parse(sessionStorage.getItem('sichos.detour'));
        sessionStorage.removeItem('sichos.detour');
        if(Array.isArray(saved)) stack.push(...saved.slice(-20));
      } catch { /* Optional, only for cross-book jumps. */ }
    }
    $('return-to').hidden=!stack.length;
  }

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
  function shown(detail) {
    current=detail;
    savedRange=null;
    CSS.highlights?.delete('passage');
    if(!target || !CSS.highlights || target.chapter!==current.chapter) return;
    const {anchor:a}=target, p=current.screen;
    target=null;
    if(typeof a==='number' || a.row!==undefined) return;
    const r=p.ranges?.find(r=>r.key===a.key);
    const match=r ? noteRanges(detail.engine,r).filter(t=>t.offset===a.offset).map(t=>t.range) :
      wordRanges($('page').querySelector('.body')).slice(a.word-p.start,a.word-p.start+1);
    if(match.length) CSS.highlights.set('passage',new Highlight(...match));
  }

  let loadIndex;
  function search() {
    open('Search');
    const form=element('div',null,'search-form');
    box.id='results';
    form.innerHTML='<div class="search-field">'+icon('search')+'<input id="query" type="search" dir="auto" placeholder="Search words or ideas" aria-label="Search words or ideas"></div>'+
      '<div class="filters"><select id="scope" aria-label="Books"><option value="">All books</option></select><label><input id="exact" type="checkbox">Exact</label></div><p role="status">Preparing search…</p>';
    box.before(form);
    const input=$('query'), filter=$('scope'), checkbox=$('exact'), status=form.querySelector('p');
    input.value=lastSearch;
    input.focus();
    checkbox.checked=exact;
    catalog.then(items=>{
      for(const b of items) filter.add(new Option(b.title,b.id));
      filter.value=scope;
    });
    let timer;
    loadIndex??=fetch('search-index.json?v=1').then(r=>r.json()).then(Semantic.create);
    loadIndex.then(find=>{
      if(!form.isConnected) return;
      function run(){
        lastSearch=input.value;
        scope=filter.value;
        exact=checkbox.checked;
        box.replaceChildren();
        box.scrollTop=0;
        if(!lastSearch.trim()){
          status.textContent='Search the text and notes. Try a topic in Hebrew, Yiddish, French or English.';
          for(const example of ['דירה בתחתונים','אור החנוכה','les trésors du roi','prayer']) {
            const b=element('button',example);
            b.dir='auto';
            b.onclick=()=>{input.value=example;run();};
            box.append(b);
          }
          return;
        }
        const results=find(lastSearch,scope,exact);
        status.textContent=results.length ? results.length+' passages · '+(exact?'Exact wording':'Words and related ideas') :
          'No passages found. Try fewer words or another language.';
        let i=0;
        function more() {
          for(const {p,at,offset,pdf,literal,matched} of results.slice(i,i+20)) {
            const b=element('button',null,'result');
            b.append(element('span',title(p.book)));
            b.append(element('small','PDF '+pdf+(p.key?' · Footnote':'')+(literal?' · Text match':' · Related')));
            const excerpt=element('div',null,'excerpt');
            excerpt.dir='rtl';
            const begin=Math.max(0,at-8), end=Math.min(p.words.length,at+18);
            if(begin) excerpt.append('… ');
            for(let w=begin;w<end;w++) excerpt.append(w===at && matched?element('mark',p.words[w]):p.words[w],' ');
            if(end<p.words.length) excerpt.append('…');
            b.append(excerpt);
            const loc={book:p.book,chapter:p.chapter,anchor:p.key?{key:p.key,offset,word:0}:{word:offset}};
            b.onclick=()=>{
              if(!navigator.onLine && p.book!==book && !Offline.saved(p.book)) {
                status.textContent='Download this book when online to open it offline.';
                return;
              }
              go(loc);
            };
            box.append(b);
          }
          i+=20;
          if(i<results.length) {
            const next=element('button','Show more');
            next.onclick=()=>{next.remove();more();};
            box.append(next);
          }
        }
        more();
      }
      input.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>{if(form.isConnected)run();},125);};
      filter.onchange=checkbox.onchange=run;
      run();
    }).catch(()=>{loadIndex=null;status.textContent='Search is unavailable. Reconnect and try again.';});
  }
  if(reader) {
    $('tools').onpointerdown=()=>{savedRange=selection();};
    $('tools').onclick=()=>{
      savedRange=selection() || savedRange;
      tools();
    };
    $('return-to').onclick=goBack;
    dialog.addEventListener('close',()=>savedRange=null);
  } else {
    $('search-books').onclick=search;
    $('offline-books').onclick=offline;
  }
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==='k' && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      search();
    }
  });
  return {connect,shown,rememberPlace,destination,wordRanges,noteRanges};
})();
window.Study=Study;
