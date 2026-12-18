'use strict';
// Stable coordinates use chapter, note stream (if any), word and grapheme.
// Printed calls are not editable characters. A subnote has its own stream
// even when its opening words share a pagination offset with the parent.
function studyText(chapters,book,makeSheet) {
  const cache=new Map(), byPage=new Map(chapters.map(c=>[c.page,c]));
  const segmenter=typeof Intl.Segmenter==='function' && new Intl.Segmenter('he',{granularity:'grapheme'});
  function glyphs(text) {
    if(segmenter && /\p{M}|\u200d/u.test(text)) return Array.from(segmenter.segment(text),x=>x.segment);
    return text.match(/\P{M}\p{M}*|\p{M}+/gu)||[];
  }
  const compact=s=>s.replace(/\s+/gu,'');
  const clean=html=>html.replace(/<sup\b[^>]*>.*?<\/sup>|<a class="star-call".*?<\/a>/gs,'')
    .replace(/<br\s*\/?>/gi,' ').replace(/<[^>]+>/g,'').replaceAll('&lt;','<')
    .replaceAll('&gt;','>').replaceAll('&amp;','&').trim();
  function engine(c) {return c.engine??=createComposer(c);}
  const id=p=>JSON.stringify([p.c,p.k||'',p.sub||'']);
  function stream(p) {
    const key=id(p);
    if(cache.has(key)) return cache.get(key);
    const c=byPage.get(p.c), list=[];
    if(!c) return list;
    function append(t,pos) {
      if((t.subkey||'')!==(p.sub||'')) return;
      const text=clean(t.html);
      list.push({pos,text,token:t});
    }
    if(c.src) {
      if(!p.k) (c.sheets||[c]).forEach((item,pos)=>list.push({pos,text:item.alt||c.tocTitle||c.title,image:item.src}));
    } else if(c.sheet) {
      if(!p.k) c.sheet.rows.forEach((row,pos)=>list.push({pos,text:[row.text,row.part&&row.folio].filter(Boolean).join(' ')}));
    } else if(!p.k) engine(c).words.forEach(append);
    else {
      const tokens=engine(c).notes.get(p.k);
      if(!tokens) return list;
      tokens.forEach((t,pos)=>{
        append(t,pos);
        for(const child of t.childOpening||[]) append(child,pos);
      });
    }
    cache.set(key,list);
    return list;
  }
  function letters(w) {return w.chars??=glyphs(w.text).filter(s=>s.trim());}
  const chapter=p=>byPage.get(p.c);
  const word=p=>stream(p)[p.i];
  const point=(p,i,g)=>({c:p.c,k:p.k||'',sub:p.sub||'',i,g});
  function valid(p) {
    return p && Number.isSafeInteger(p.c) && Number.isSafeInteger(p.i) && Number.isSafeInteger(p.g)
      && p.i>=0 && p.g>=0 && typeof p.k==='string' && typeof p.sub==='string'
      && (!p.sub || p.k) && !!word(p) && (word(p).image?p.g===0:p.g<letters(word(p)).length);
  }
  function compatible(a,b) {return (!a.k&&!b.k&&!chapter(a).src&&!chapter(b).src) || id(a)===id(b);}
  const compare=(a,b)=>a.c-b.c || a.i-b.i || a.g-b.g;
  const includes=(span,p)=>compatible(span.a,p) && compare(p,span.a)>=0 && compare(p,span.b)<=0;
  function step(p,delta) {
    let i=p.i,g=p.g+delta, items=stream(p);
    while(items[i]) {
      if(g>=0 && g<letters(items[i]).length) return point(p,i,g);
      i+=delta;
      if(items[i]) g=delta===1?0:letters(items[i]).length-1;
    }
    if(p.k) return p;
    for(let n=chapters.indexOf(chapter(p))+delta;chapters[n];n+=delta) {
      const c=chapters[n];
      if(c.src) continue;
      const next={c:c.page}, flow=stream(next);
      for(let j=delta===1?0:flow.length-1;flow[j];j+=delta) {
        const len=letters(flow[j]).length;
        if(len) return point(next,j,delta===1?0:len-1);
      }
    }
    return p;
  }
  // A pin belongs to one edge of a grapheme. Retaining the side keeps a
  // line-ending caret on that line across a page turn or draft restore.
  function moveGap(p,delta) {
    const forward=delta>0;
    if(!!p.after!==forward) return {...p,after:forward};
    const next=step(p,delta);
    if(next===p) return p;
    // Leave room to stop on either side of the space between words.
    const sameWord=p.c===next.c && p.i===next.i;
    return {...next,after:sameWord?forward:!forward};
  }
  // Existing highlights, exports and share links store inclusive graphemes.
  // Convert the two boundaries only after ordering them in reading order.
  function between(first,last) {
    if(!compatible(first,last)) return null;
    const order=compare(first,last);
    if(!order && !!first.after===!!last.after) return null;
    if(order>0 || (!order && first.after)) [first,last]=[last,first];
    const a=first.after?step(first,1):first;
    const b=last.after?last:step(last,-1);
    if((first.after && a===first)||(!last.after && b===last)||compare(a,b)>0) return null;
    return {a:point(a,a.i,a.g),b:point(b,b.i,b.g)};
  }
  function destination(p) {
    if(!valid(p)) return null;
    const c=chapter(p),pos=word(p).pos;
    const anchor=p.k ? {word:0,key:p.k,offset:pos} : c.src ? pos :
      c.sheet ? (c.sheet.layout==='index'?{row:pos}:0) : {word:pos};
    return {chapter:p.c,anchor};
  }
  function pieces({a,b}) {
    const parts=[];
    for(const c of chapters) {
      if(c.page<a.c || c.page>b.c || (c.src && a.c!==b.c)) continue;
      const base=point({...a,c:c.page},0,0), list=stream(base);
      let start=a.c===c.page?a.i:0,end=b.c===c.page?b.i:list.length-1;
      while(start<=end && !list[start].text) start++;
      while(end>=start && !list[end].text) end--;
      if(start>end) continue;
      const from=a.c===c.page?a.g:0,to=b.c===c.page?b.g:letters(list[end]).length-1;
      parts.push({c,base,list,start,end,from,to});
    }
    return parts;
  }
  function text(span) {
    return pieces(span).map(({list,start,end,from,to})=>{
      let value='';
      for(let i=start;i<=end;i++){
        const w=list[i];
        if(!w.text) continue;
        let str=w.text;
        if(!w.image && (i===start || i===end)) {
          let n=-1;
          str=glyphs(str).filter(s=>{
            if(s.trim()) n++;
            return (i!==start||n>=from)&&(i!==end||n<=to);
          }).join('').trim();
        }
        if(value) value+=!w.token || list[i-1].token?.paragraph!==w.token.paragraph?'\n':' ';
        value+=str;
      }
      return value;
    }).join('\n\n');
  }
  function context(p) {
    const flow=stream(p), w=word(p);
    const left=flow.slice(Math.max(0,p.i-18),p.i).map(v=>compact(v.text)).join('')+letters(w).slice(0,p.g).join('');
    const right=letters(w).slice(p.g).join('')+flow.slice(p.i+1,p.i+19).map(v=>compact(v.text)).join('');
    return [left.slice(-16),right.slice(0,16)];
  }
  function capture(p) {
    return {...point(p,p.i,p.g),after:!!p.after,block:word(p).token?.paragraph??p.i,context:context(p)};
  }
  function relocate(p) {
    if(!Array.isArray(p?.context) || p.context.length!==2 || !p.context.every(s=>typeof s==='string'&&s.length<=16)) return null;
    const original=JSON.stringify(p.context);
    if(valid(p) && JSON.stringify(context(p))===original) return capture(p);
    if(!chapter(p) || chapter(p).src || typeof p.k!=='string' || typeof p.sub!=='string') return null;
    const list=stream(p), line=list.map(w=>compact(w.text)).join(''), key=p.context.join('');
    const hit=line.indexOf(key);
    if(!key || hit<0 || hit!==line.lastIndexOf(key)) return null;
    let offset=hit+p.context[0].length;
    for(let i=0;i<list.length;i++) {
      const n=compact(list[i].text).length;
      if(offset<n) {
        for(const [g,ch] of letters(list[i]).entries()) {
          if(offset===0) return capture({...point(p,i,g),after:p.after});
          offset-=ch.length;
        }
        return null;
      }
      offset-=n;
    }
    return null;
  }
  function fingerprint(s) {
    let h=2166136261;
    for(let i=0;i<s.length;i++) h=Math.imul(h^s.charCodeAt(i),16777619);
    return (h>>>0).toString(36);
  }
  function selection(a,b) {
    if(!valid(a)||!valid(b)||!compatible(a,b)) return null;
    if(compare(a,b)>0) [a,b]=[b,a];
    const span={a:capture(a),b:capture(b)};
    span.text=text(span);
    span.hash=fingerprint(span.text);
    return span;
  }
  function restore(span) {
    const a=relocate(span.a), b=relocate(span.b);
    if(!a || !b) return null;
    const result=selection(a,b);
    return result?.hash===span.hash && result.text===span.text?result:null;
  }
  function link(span) {
    const url=new URL('read.html',location.href);
    url.search=new URLSearchParams({book,p:span.a.c});
    url.hash='quote='+encodeURIComponent(JSON.stringify([point(span.a,span.a.i,span.a.g),point(span.b,span.b.i,span.b.g),span.hash]));
    return url.href;
  }
  function incoming() {
    if(!location.hash.startsWith('#quote=') || location.hash.length>1800) return null;
    try {
      const [a,b,hash]=JSON.parse(decodeURIComponent(location.hash.slice(7)));
      const span=selection(a,b);
      return span && span.hash===hash?span:null;
    } catch {return null;}
  }
  function info(p) {
    const c=chapter(p), w=word(p);
    const title=c.tocTitle||c.title;
    let label='',printed=c.page;
    let order=p.i;
    if(c.engine) {
      if(p.k) {
        order=c.engine.words.findIndex(t=>t.newNotes.includes(p.k));
        if(order<0) order=c.engine.words.length;
      }
      printed=(p.k && c.engine.notePage(p.k))||c.engine.words[order]?.printedPage||c.page;
      if(c.scans) printed=c.scans[c.sections.findLastIndex(s=>c.engine.sectionWords.get('seif-'+s.ordinal)<=order)]?.page||printed;
      else if(c.sections.length>1) label=c.sections.findLast(s=>c.engine.sectionWords.get('seif-'+s.ordinal)<=order)?.label||'';
    } else if(c.src) printed+=p.i;
    return {name:title+(label?' · '+label:''),printed,order};
  }

  // Map the composer's words back to the existing text nodes. No inline
  // wrappers are inserted into the measured reading column.
  function walk(root,visit) {
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let node;
    while((node=walker.nextNode())) {
      if(node.parentElement.closest('sup,.star-call,button')) continue;
      let start=0;
      for(const ch of glyphs(node.data)) {
        const end=start+ch.length;
        if(ch.trim()) visit(node,start,end,ch);
        start=end;
      }
    }
  }
  function visible(c,page,root) {
    const cells=[];
    function map(element,base,start,end) {
      if(!element) return;
      const list=stream(base);
      let i=list.findIndex(w=>w.pos>=start), g=0;
      if(i<0) return;
      walk(element,(node,from,to,ch)=>{
        while(list[i] && g===letters(list[i]).length) {i++;g=0;}
        if(!list[i] || list[i].pos>=end) return;
        const range=new Range();
        range.setStart(node,from);
        range.setEnd(node,to);
        cells.push({p:point(base,i,g++),range,ch});
      });
    }
    if(c.sheet) map(root.querySelector('.text-sheet'),{c:c.page},page.start||0,page.end??Infinity);
    else map(root.querySelector('.body'),{c:c.page},page.start,page.end);
    for(const r of page.ranges||[]) {
      const group={c:c.page,k:r.key};
      map(document.getElementById('note-'+r.key),group,r.start,r.end);
      const subs=new Set();
      for(const t of c.engine.notes.get(r.key).slice(r.start,r.end)) {
        if(t.subkey) subs.add(t.subkey);
        for(const child of t.childOpening||[]) subs.add(child.subkey);
      }
      for(const sub of subs) map(document.getElementById(sub),{...group,sub},r.start,r.end);
    }
    return cells;
  }
  function ranges(cells,span) {
    const result=[];
    let last;
    for(const cell of cells) {
      if(!includes(span,cell.p)) {last=null;continue;}
      // Separate text nodes can surround a superscript or a linked star.
      // Keep those calls out of the annotated passage's client rectangles.
      const r=cell.range, node=r.startContainer;
      if(node!==last) result.push(r.cloneRange());
      else result.at(-1).setEnd(r.endContainer,r.endOffset);
      last=node;
    }
    return result;
  }
  return {chapter,stream,word,letters,moveGap,between,point,compatible,compare,includes,valid,destination,pieces,
    selection,capture,relocate,restore,link,incoming,info,walk,visible,ranges,makeSheet};
}
