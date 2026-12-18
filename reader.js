'use strict';
const byId = id => document.getElementById(id);
const frame = byId('frame'), page = byId('page'), measure = byId('measure');
let size=1, collection;
const bookId=ReaderRoutes.book || 'example';

// A composer owns the words, footnotes and page breaks of a single chapter.
function createComposer(record) {
const {kind:layoutKind,footnotes:noteRules,headings={},pagination}=record.format.rules;
const notes = new Map();
// Internal IDs identify ranges and scan pages. They never become printed calls.
const phraseNotes = new Map();
const sectionWords = new Map();
let endsWithStars=false;
let words = [], endNotes = [], noteLabels = new Set();
const escapeText = text => text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

// Keep punctuation as printed, but never include it in the lookup key.
function callLabel(text) {
  if (/^(?:[א-ת]{1,2}|\*)$/.test(text.trim())) return text.trim();
  return text.trim().match(/^[,.;:!?״׳"“”()]*\s*(\*?\d+\*?)\s*[,.;:!?״׳"“”()]*$/u)?.[1];
}

// Starred calls may be written *12 in one direction and 12* in the other.
function noteKey(label,previous='') {
  if (!label) return null;
  if (label.includes('*') && noteLabels.has(label)) return label;
  if (label.includes('*') || /[*•]$/.test(previous)) {
    const number=label.replaceAll('*','');
    for (const key of ['*'+number,number+'*']) if (noteLabels.has(key)) return key;
  }
  return label;
}

// Some imports lost the superscript tag. Repair only a unique numeric suffix
// attached to a Hebrew word, with an existing note and no explicit call.
function restoreCalls(paragraphs) {
  const missing = new Set([...noteLabels].filter(key=>!phraseNotes.has(key)));
  for (const p of paragraphs) {
    for (const sup of p.querySelectorAll('sup')) {
      missing.delete(noteKey(callLabel(sup.textContent),sup.previousSibling?.textContent));
    }
  }
  if (!missing.size) return;
  const candidates = new Map();
  for (const p of paragraphs) {
    const walker=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()) {
      const node=walker.currentNode;
      if (node.parentElement.closest('sup')) continue;
      for (const match of node.data.matchAll(/(?:[א-ת][״׳"’”']?|(?=\*))(\*?\d+\*?)(?=$|[\s.,;:!?…)])/gu)) {
        const key=noteKey(match[1]);
        if (!missing.has(key)) continue;
        const text=match[1];
        const offset=match.index+match[0].length-text.length;
        candidates.set(key,candidates.has(key) ? null : {node,offset,text});
      }
    }
  }
  // Split each text node from the end so earlier offsets stay valid.
  for (const item of [...candidates.values()].reverse()) {
    if (!item) continue;
    const {node,offset,text}=item;
    const number=node.splitText(offset);
    number.splitText(text.length);
    const sup=node.ownerDocument.createElement('sup');
    sup.textContent=text;
    number.replaceWith(sup);
  }
}

// Keep each call with its word, including the starred call printed separately in the source.
function tokenize(paragraphs) {
  const tokens = [];
  paragraphs.forEach((p, paragraph) => {
    if (p.classList.contains('sicha-source')) {
      const lines = [...p.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE);
      tokens.push({paragraph, source:true, html:lines.map(n=>escapeText(n.textContent)).join('<br>'), refs:[]});
      return;
    }
    let last = null, space = '';
    function read(node, bold = false, light = false) {
      if (node.nodeType === Node.TEXT_NODE) {
        for (const part of node.data.replace(/\u00ad/g, '').match(/\s+|\S+/gu) || []) {
          if (/^\s/u.test(part)) { space += part; continue; }
          if (!last || space) {
            last = {paragraph, paragraphStart:!last, html:escapeText(space), refs:[]};
            tokens.push(last);
          }
          const styled = str => light ? '<span class="lightface">'+escapeText(str)+'</span>'
            : bold ? '<b>'+escapeText(str)+'</b>' : escapeText(str);
          last.html += styled(part);
          space = '';
        }
      } else if (node.nodeName === 'SUP' && !node.querySelector('sup') && node.textContent.length<16) {
        const n = node.textContent.trim();
        const label = callLabel(n);
        if (!last) {
          last = {paragraph, paragraphStart:true, html:'', refs:[]};
          tokens.push(last);
        }
        const key = noteKey(label,last.html.replace(/<[^>]+>/g,''));
        // A CSS sibling selector skips intervening text, so check the actual
        // word before reserving space for an attached superscript.
        const sup=layoutKind==='maamar' && last.paragraphStart && !space && last.html.endsWith('</b>')
          ? '<sup class="word-call">' : '<sup>';
        if (!noteLabels.has(key)) {
          last.html += escapeText(space)+sup+escapeText(n)+'</sup>';
          space = '';
          return;
        }
        last.html += escapeText(space)+sup+'<a href="#note-'+key+'" data-key="'+key+'" lang="en" aria-label="Note '+key+'">'+escapeText(noteRules.shortStars && n.startsWith('*')?'*':n)+'</a></sup>';
        space = '';
        last.refs.push(key);
      } else {
        for (const child of node.childNodes) read(child,bold || node.nodeName === 'B' || node.nodeName === 'STRONG',light || node.classList?.contains('lightface'));
      }
    }
    read(p);
    if (last) {
      const kind=['source-key','source-note','source-item','abstract-title','folio','annotation','editor-note','signature','address','dateline','translation','stars']
        .find(name=>p.classList.contains(name));
      if (kind) {
        for (let i=tokens.length-1;i>=0 && tokens[i].paragraph===paragraph;i--) tokens[i].kind=kind;
        if (kind==='folio') {
          const part=p.dataset.destination;
          if (/^\d+$/.test(part)) last.html='<a data-destination="'+part+'" href="'+ReaderRoutes.link(bookId,{p:part}).replaceAll('&','&amp;')+'">'+last.html+'</a>';
        }
      }
    }
    if(p.classList.contains("imprint") && last) { for(let i=tokens.length-1;i>=0 && tokens[i].paragraph===paragraph;i--) tokens[i].imprint=true; }
    if (last) {
      last.html += escapeText(space);
      last.paragraphEnd=true;
    }
    if (last && p.classList.contains('book-heading')) {
      const weight=p.classList.contains('unreviewed')?'unreviewed':p.querySelector('b')?'main':'secondary';
      for (let i=tokens.length-1;i>=0 && tokens[i].paragraph===paragraph;i--) tokens[i].heading=weight;
    }
  });
  return tokens;
}

function saveNote(key, paragraphs) {
  const primary = [];
  const children = new Map();
  let group = primary;
  paragraphs.forEach((p,index) => {
    const marker = p.textContent.trimStart().match(/^(\*+)\)/u);
    if (/^\*?\d+\*?\s*\)/u.test(p.textContent.trimStart())) group=primary;
    if (marker && key!=='*') {
      group = children.get(marker[1]) || [];
      children.set(marker[1],group);
    }
    for (const token of tokenize([p])) {
      token.paragraph = index;
      group.push(token);
    }
  });

  // Compose in call order, then display the two levels in separate blocks.
  const flow = [];
  for (const token of primary) {
    flow.push(token);
    token.html = token.html.replace(/\*+(?![\d*])/gu,(stars,offset,html)=>{
      // A printed reference such as *11 is a numbered note, not a local star.
      if (html[offset-1]==='*' || !children.has(stars)) return stars;
      const child = children.get(stars);
      children.delete(stars);
      const id = 'subnote-'+key+'-'+stars.length;
      for (const part of child) part.subkey=id;
      // Keep the label and the opening words on the page with their call.
      token.childOpening = (token.childOpening || []).concat(child.slice(0,3));
      flow.push(...child.slice(3));
      return '<a class="star-call" href="#'+id+'" lang="en" aria-label="Reference '+stars+'">'+stars+'</a>';
    });
  }
  for (const [stars, child] of children) {
    for (const token of child) token.subkey = 'subnote-'+key+'-'+stars.length;
    flow.push(...child);
  }
  if (flow.length) notes.set(key,flow);
}

// Locate a quotation by whole words before pagination. Keep the printed
// wording of the note independent of abbreviations in the quoted lemma.
function attachPhrases(sections) {
  if (!phraseNotes.size) return;
  const normalize = s => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu,'');
  const tokens=words.map(w=>normalize(w.html.replace(/<sup\b[^>]*>.*?<\/sup>|<[^>]+>|&\w+;/g,'')));
  for (const [key,{anchor}] of phraseNotes) {
    const {text,section,occurrence}=anchor;
    const target=typeof text==='string' ? text.split(/\s+/).map(normalize).filter(Boolean) : [];
    const scope=section==null ? 0 : sections[section-1]?.index;
    const limit=section==null ? Infinity : sections[section]?.index ?? Infinity;
    if (!target.length || scope==null || (section!=null && !Number.isInteger(section)) ||
        (occurrence!=null && (!Number.isInteger(occurrence) || occurrence<1))) {
      throw Error('Invalid phrase anchor in chapter '+record.page+' ('+key+')');
    }
    const matches=[];
    for (let i=0;i<words.length;i++) {
      if (words[i].paragraph<scope || words[i].paragraph>=limit || tokens[i]!==target[0]) continue;
      let j=1;
      for (let k=i+1;j<target.length && words[k]?.paragraph===words[i].paragraph;k++) {
        if (!tokens[k]) continue;
        if (tokens[k]!==target[j]) break;
        j++;
      }
      if (j===target.length) matches.push(i);
    }
    const index=matches[(occurrence ?? 1)-1];
    if (index==null || (occurrence==null && matches.length!==1)) {
      throw Error('Missing or ambiguous phrase in chapter '+record.page+': '+text);
    }
    words[index].refs.push(key);
  }
}

function readSource(sections, footnotes) {
  const parse = html => [...new DOMParser().parseFromString(html,'text/html').querySelectorAll('p')];
  notes.clear();
  const grouped = new Map();
  const seen = new Set();
  for (const [i,note] of footnotes.entries()) {
    const key = note.anchor ? 'phrase-'+(i+1) : note.label || 'unlabelled-'+note.ordinal;
    if (note.anchor) {
      if (note.label!=null || note.word!=null) throw Error('Conflicting anchor for '+key);
      phraseNotes.set(key,note);
    }
    // Retain distinct text even when the source repeats a note number.
    const signature = key+'|'+note.html;
    if (seen.has(signature)) continue;
    seen.add(signature);
    if (!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key).push(...parse(note.html));
  }
  noteLabels = new Set(grouped.keys());
  for (const [key, paragraphs] of grouped) saveNote(key, paragraphs);
  const paragraphs=[];
  const sectionStarts=[];
  for (const section of sections) {
    sectionStarts.push({section, index:paragraphs.length});
    paragraphs.push(...parse(section.html));
  }
  noteLabels = new Set(notes.keys());
  if (!footnotes.some(note=>Number.isInteger(note.word))) restoreCalls(paragraphs);
  words=tokenize(paragraphs);
  attachPhrases(sectionStarts);
  // Unnumbered letter glosses cite phrases without adding a printed marker.
  for (const note of footnotes) {
    if (Number.isInteger(note.word)) words[note.word].refs.push(note.label);
  }
  // A short, numbered introduction ending in a colon acts as a title.
  const introductions=new Set(sectionStarts.map(s=>s.index).filter(i=>{
    const text=paragraphs[i]?.textContent.trim();
    return text && text.length<=80 && text.endsWith(':');
  }));
  for (const word of words) word.keep=!!word.heading || word.kind==='abstract-title' || word.kind==='stars' || introductions.has(word.paragraph);
  const tail=paragraphs.at(-1)?.textContent.trim() || '';
  endsWithStars=/^(?:[*∗⁎]\s*){3,}$/.test(tail);
  let printed=0,characters=0;
  for (const word of words) {
    while (printed+1<record.offsets.length && record.offsets[printed+1][1]<=characters) printed++;
    word.printedPage=record.offsets[printed][0];
    if (word.heading!=='unreviewed') characters+=word.html.replace(/<[^>]+>|\s/g,'').length;
  }
  sectionWords.clear();
  sectionStarts.forEach(({section,index})=>{
    const start=words.findIndex(word=>word.paragraph>=index);
    if (start<0) return;
    const id='seif-'+section.ordinal;
    sectionWords.set(id,start);
    words[start].html='<span data-seif="'+id+'" tabindex="-1">'+words[start].html+'</span>';
  });
  // A scan can begin halfway through the preceding paragraph. Keep the
  // scan destination even when both halves fit on the same reader screen.
  for (const {section,index} of sectionStarts) {
    if (!section.continues) continue;
    const start=sectionWords.get('seif-'+section.ordinal);
    if (!start) throw Error('Missing preceding paragraph');
    const previous=words[start-1];
    previous.paragraphEnd=false;
    words[start].paragraphStart=false;
    words[start].html=' '+words[start].html;
    for (let i=start;words[i]?.paragraph===index;i++) words[i].paragraph=previous.paragraph;
  }
  if (!words.length || words.some(w => w.refs.some(k => !notes.has(k)))) throw new Error('Incomplete text');
  const cited = new Set();
  for (const word of words) {
    word.newNotes = [];
    for (const key of word.refs) {
      if (cited.has(key)) continue;
      word.newNotes.push(key);
      cited.add(key);
      // A lettered source can itself introduce a numbered reference.
      if (noteRules.nestedCalls) for (const token of notes.get(key)) {
        for (const child of token.refs) if (!cited.has(child)) {
          word.newNotes.push(child);
          cited.add(child);
        }
      }
    }
  }
  // Keep material without a reliable anchor in its original order, after the text.
  endNotes = [...notes.keys()].filter(key=>!cited.has(key));
}

function passage(tokens, start, end) {
  let html = '', lastParagraph = -1;
  for (let i=start;i<end;i++) {
    const token=tokens[i];
    if (token.paragraph !== lastParagraph) {
      if (i!==start) html+='</p>';
      const classes=token.imprint ? ['imprint'] : [];
      if (token.kind) classes.push(token.kind);
      if (token.heading) {
        classes.push('book-heading',token.heading);
        if (token.heading==='secondary') {
          if (headings.starDivider && token.html.trim()==='*') classes.push('divider');
          else if (headings.caption) classes.push('caption');
        }
      }
      else if (token.source) classes.push('sicha-source');
      else {
        if (token.paragraphStart) classes.push('opening-line');
        // A page boundary is not a paragraph break, including in split notes.
        if (token.paragraph===tokens[end-1].paragraph && !tokens[end-1].paragraphEnd)
          classes.push('continued');
      }
      html+=classes.length ? '<p class="'+classes.join(' ')+'">' : '<p>';
      lastParagraph = token.paragraph;
    }
    if (headings.seifLabel && token.paragraphStart && /^[א-ת]{1,2}\)$/.test(token.html) && tokens[i+1]?.html.includes('<b>')) {
      html+='<span class="seif-label">'+token.html+'</span>';
    } else html += token.html;
  }
  return html ? html+'</p>' : '';
}
function noteRange(key, start=0, end=notes.get(key).length) { return {key,start,end}; }
function layout(start,end,carry) {
  const ranges = carry.slice();
  for (let i=start;i<end;i++) for (const key of words[i].newNotes) {
    ranges.push(noteRange(key));
  }
  return {start,end,ranges};
}
function noteBlocks(ranges, measuring) {
  let primary = '', runOpen=false;
  const closeRun=()=>{if(runOpen) primary+='</p>';runOpen=false;};
  const tail=ranges.at(-1);
  const splitRun=layoutKind==='maamar' && tail && tail.end<notes.get(tail.key).length;
  const children = new Map();
  function addChild(token) {
    if (!children.has(token.subkey)) children.set(token.subkey,[]);
    children.get(token.subkey).push(token);
  }
  // The edition sets lettered references and selected starred glosses above
  // the numbered apparatus. Preserve citation order for pagination.
  const isGloss=r=>noteRules.glosses!=='none' && (/^[א-ז]$/.test(r.key) ||
    (noteRules.glosses==='letters-and-stars' && r.key.startsWith('*')));
  const blocks=noteRules.glosses!=='none' ? [...ranges].sort((a,b)=>Number(isGloss(b))-Number(isGloss(a))) : ranges;
  for (const r of blocks) {
    const main = [];
    for (const token of notes.get(r.key).slice(r.start,r.end)) {
      if (token.subkey) addChild(token);
      else {
        main.push(token);
        if (token.childOpening) token.childOpening.forEach(addChild);
      }
    }
    if (main.length) {
      const id=measuring?'':' id="note-'+r.key+'" tabindex="-1"';
      const text=passage(main,0,main.length);
      if (phraseNotes.has(r.key)) {
        closeRun();
        primary+='<div class="note phrase-note"'+id+'>'+text+'</div>';
      } else if (noteRules.layout==='inline' && r.key!=='*') {
        if (!runOpen) {
          primary+='<p class="note-run'+(r.start===0?' opening-line':'')+(splitRun?' continued':'')+'">';
          runOpen=true;
        } else primary+=' ';
        const inner=text.replace(/^<p[^>]*>/,'').replace(/<\/p>$/,'');
        const joined=inner.replace(/^(\*?\d+\*?\)) /,'$1&nbsp;');
        primary+='<span class="note"'+id+'>'+joined+'</span>';
      } else {
        closeRun();
        primary+='<div class="note'+(isGloss(r)?' gloss':r.key==='*'?' initial-star':'')+'"'+id+'>'+text+'</div>';
      }
    }
  }
  closeRun();
  if (!children.size) return primary;
  let secondary = '<section class="subnotes" aria-label="Additional notes"><hr>';
  for (const [id,tokens] of children) {
    secondary += '<div class="star-note"'+(measuring?'':' id="'+id+'" tabindex="-1"')+'>'
      +passage(tokens,0,tokens.length)+'</div>';
  }
  return primary+secondary+'</section>';
}
// Include the facsimile in layout measurements, even before its pixels load.
// Repeat it beside the key if larger type takes more than one screen.
function bodyPassage(start,end) {
  if (keyStart<0 || end<=keyStart || start===end) return passage(words,start,end);
  const {src,width,height}=record.manuscript;
  return passage(words,start,keyStart)
    +'<div class="manuscript-pair" dir="ltr">'
    +'<div dir="rtl">'+passage(words,Math.max(start,keyStart),end)+'</div>'
    +'<button type="button" class="manuscript" aria-label="Enlarge manuscript" aria-haspopup="dialog" aria-controls="original-scan">'
    +'<img src="'+escapeText(src).replaceAll('"','&quot;')+'" width="'+width+'" height="'+height+'" alt="Handwritten references"></button></div>';
}
function content(p, measuring=false) {
  // Keep the adjustment local to this page, both when measuring and displaying it.
  const scale=(size,leading)=>size ? ' style="--fit:'+size+';--leading:'+leading+'"' : '';
  const fit=scale(p.fit,p.leading);
  const noteFit=p.noteFit ? scale(p.noteFit,1) : fit;
  const body = p.excerpt ? passage(words,p.start,p.end) : bodyPassage(p.start,p.end);
  let html = body ? '<div class="body '+layoutKind+'" data-part="'+record.page+'"'+fit+' dir="rtl" lang="'+(record.lang||'he')+'">'+body+'</div>' : '';
  if (body && p.ornament) {
    html += '<img class="end-mark" src="fleuron.svg" width="76" height="10" alt="">';
  }
  if (p.ranges.length) {
    html += '<aside class="notes '+layoutKind+'" data-part="'+record.page+'"'+noteFit+' dir="rtl" lang="he" aria-label="Footnotes">';
    html += noteBlocks(p.ranges,measuring);
    html += '</aside>';
  }
  return html;
}
function fits(p) {
  measure.innerHTML = content(p,true);
  return measure.scrollHeight <= measure.clientHeight && measure.scrollWidth <= measure.clientWidth;
}
// Probe short spans first so measuring a page never starts by laying out the whole book.
function longest(start,limit,accept) {
  let lo=start, step=16;
  while (lo<limit) {
    const hi=Math.min(limit,start+step);
    if (!accept(hi)) {
      let right=hi-1;
      while (lo<right) {
        const mid=Math.ceil((lo+right)/2);
        if(accept(mid)) lo=mid; else right=mid-1;
      }
      break;
    }
    lo=hi; step*=2;
  }
  return lo;
}
function lines(element) {
  const height=[...element.getClientRects()].reduce((sum,rect)=>sum+rect.height,0);
  return Math.round(height / parseFloat(getComputedStyle(element).lineHeight));
}

// Probe in the same column as the final page. The separator is not a line.
function noteLines(r) {
  measure.innerHTML=content({start:0,end:0,ranges:[r]},true);
  const aside=measure.querySelector('.notes');
  return [...aside.querySelectorAll('p')].reduce((sum,p)=>sum+lines(p),0);
}
function opening(r,lineCount=2,scale={}) {
  const count=longest(r.start,r.end,end=>noteLines(noteRange(r.key,r.start,end),scale)<=lineCount);
  return noteRange(r.key,r.start,Math.max(r.start+1,count));
}

// Only the last visible note may be split. Later notes wait in a queue,
// independently of the body cursor (several calls may share one word).
function packNotes(p,allowSingleLine=false) {
  if (fits(p)) return p;
  const ranges=p.ranges;
  const prefix=n=>({...p,ranges:ranges.slice(0,n)});
  const count=longest(0,ranges.length,n=>fits(prefix(n)));
  const result=prefix(count);
  const r=ranges[count];
  if (!r) return result;
  const tryEnd=end=>{
    result.ranges[count]=noteRange(r.key,r.start,end);
    return fits(result);
  };
  let cut=longest(r.start,r.end,tryEnd);
  const empty=p.start===p.end && count===0;
  if (!allowSingleLine && cut>r.start && cut<r.end) {
    // Leave two lines on both pages when possible, keeping short notes whole.
    const head=opening(r).end;
    if (cut<head && !empty) cut=r.start;
    else if (noteLines(noteRange(r.key,cut,r.end))<2) {
      const room=longest(0,cut-r.start,n=>noteLines(noteRange(r.key,r.start+n,r.end))>=2);
      if (r.start+room>=head) cut=r.start+room;
      else if (!empty) cut=r.start;
    }
  }
  // Keep one token to advance the cursor. Render fits it on short screens.
  if (empty) cut=Math.max(r.start+1,cut);
  result.ranges.length=count;
  if (cut>r.start) result.ranges.push(noteRange(r.key,r.start,cut));
  result.pending=ranges.slice(count+1);
  if (cut<r.end) result.pending.unshift(noteRange(r.key,cut,r.end));
  return result;
}

function composeTo(start,limit,carry) {
  if (start===words.length) return packNotes(layout(start,start,carry));
  const end=longest(start,limit,i=>fits(layout(start,i,carry)));
  const full=layout(start,end,carry);
  if (end===limit) return full;
  const next=layout(start,end+1,carry);
  const newCall=next.ranges.length>full.ranges.length;
  // If a full note would leave one stray line, split the note instead.
  if (!newCall && end>start && full.ranges.length && !words[end].paragraphStart) {
    fits(full);
    const aside=measure.querySelector('.notes');
    if (aside.offsetHeight>measure.clientHeight*pagination.largeNoteShare &&
        (lines(measure.querySelector('.body'))<4 || betterBreak(full)<end)) {
      const key=full.ranges.at(-1).key;
      const minimum=full.ranges.slice();
      minimum[minimum.length-1]=opening(minimum.at(-1));
      let stop=end;
      while(stop<limit && !words[stop].newNotes.length && stop<end+36) stop++;
      const extra=longest(end,stop,i=>fits({start,end:i,ranges:minimum}));
      if (extra>end) {
        const candidate=packNotes(layout(start,extra,carry));
        if (candidate.ranges.at(-1)?.key===key) return candidate;
      }
    }
  }
  if (!newCall && end>start) return full;
  if (!newCall && !carry.length) return next;
  // Reserve the first lines of a long note while adding more text. Stop
  // before the next call so a later note cannot displace an earlier one.
  const minimum=next.ranges.slice();
  const index=newCall ? full.ranges.length : 0;
  if (!newCall) minimum.length=1;
  for (let i=index;i<minimum.length;i++) minimum[i]=opening(minimum[i]);
  if (!fits({...next,ranges:minimum})) {
    if (end>start) return full;
    if (carry.length) return packNotes(full);
    return packNotes(next);
  }
  let stop=end+1;
  while (stop<limit && !words[stop].newNotes.length) stop++;
  const available=longest(end,stop,i=>fits({start,end:i,ranges:minimum}));
  // A continuation should not monopolise a whole page, nor should it be
  // reduced to two lines on every page of a long passage without calls.
  let target=available;
  if (!newCall) {
    target=longest(end,available,i=>{
      fits({start,end:i,ranges:minimum});
      return measure.querySelector('.body').offsetHeight<=measure.clientHeight*pagination.carryBodyShare;
    });
  }
  const candidate=packNotes(layout(start,Math.max(end+1,target),carry));
  if (newCall && candidate.ranges.length<next.ranges.length && end>start) return full;
  return candidate;
}

function paragraphLines(start,end) {
  measure.innerHTML=content({start,end,ranges:[]},true);
  return lines(measure.querySelector('.body p:last-child'));
}

// A note on the next word can stop a page after just one or two words
// on the final line. Check their natural width before stretching that line.
function shortContinuation(paragraph,minimum=pagination.shortLine) {
  paragraph.style.textAlignLast='start';
  const range=document.createRange();
  range.selectNodeContents(paragraph);
  const fragments=[...range.getClientRects()];
  // Some fonts extend into the next line box. Group by baseline vicinity
  // instead of treating overlapping rectangles as a single line.
  const baseline=Math.max(...fragments.map(r=>r.bottom));
  const tolerance=parseFloat(getComputedStyle(paragraph).lineHeight)*.55;
  const column=[...paragraph.getClientRects()].at(-1);
  paragraph.style.removeProperty('text-align-last');
  if (!fragments.length || !column) return false;
  const line=fragments.filter(r=>baseline-r.bottom<tolerance &&
    r.left>=column.left-1 && r.left<column.right);
  return line.length>0 && Math.min(...line.map(r=>r.left))-column.left>column.width*(1-minimum);
}

// Prefer a complete paragraph when it avoids an isolated line.
// Each retry strictly shortens the page. A cramped viewport must still advance.
function betterBreak(p) {
  const {start,end}=p;
  if (end===words.length || end<=start+1) return end;
  fits(p);
  const body=measure.querySelector('.body');
  const last=body.lastElementChild;
  let first=end-1;
  while (first>start && words[first-1].paragraph===words[end-1].paragraph) first--;
  const height=lines(last);
  if (words[end].paragraphStart) return end;
  if (height<2 && first>start) return first;
  if (height>=3 && last.matches('.justified .continued') && shortContinuation(last)) {
    const cut=longest(first,end-1,i=>paragraphLines(first,i)<height);
    if (cut>first) return cut;
  }
  let tail=end;
  while(tail<words.length && words[tail].paragraph===words[end].paragraph && tail<end+48) tail++;
  const following=paragraphLines(end,tail);
  if (following>1) {
    // When two nearby calls cannot share a page, leave enough lines for
    // both fragments of the paragraph instead of stranding the last call.
    if (following>=4 || height<3) return end;
    const rest=layout(end,tail,[]);
    if (rest.ranges.length<2 || fits(rest)) return end;
  }
  if (height<=2) return first>start ? first : end;
  // Measure the suffix directly: the first-line indent and word widths
  // can make removing one full line from the prefix move too much text.
  const minimum=following>1 ? 4 : 2;
  const stop=longest(first,end-1,i=>paragraphLines(i,tail)>=minimum);
  return stop>start ? stop : end;
}

// When the next word brings in a note, try a complete first line of that
// note before backing up to an earlier break. Never displace an earlier note.
function fitNextCall(p,carry,stop) {
  const {start,end}=p;
  if (end<=start || end>=stop || !words[end].newNotes.length || words[end].paragraphStart) return null;
  fits(p);
  const last=measure.querySelector('.body p:last-child');
  if (!last?.classList.contains('continued') || !shortContinuation(last,.8)) return null;
  const next=layout(start,end+1,carry);
  const note=next.ranges.at(-1);
  let limit=end+1;
  while (limit<stop && !words[limit].newNotes.length && !words[limit].paragraphStart) limit++;
  for (let step=0;step<=pagination.shrinkSteps;step++) {
    const trial=adjusted(next,-step);
    const ranges=trial.ranges.slice();
    ranges[ranges.length-1]=opening(note,1,trial);
    if (!fits({...trial,ranges})) continue;
    const target=longest(end+1,limit,i=>fits({...trial,end:i,ranges}));
    const packed=packNotes({...trial,end:target},true);
    if (packed.ranges.at(-1)?.key===note.key && packed.ranges.at(-1).end>=ranges.at(-1).end) return packed;
  }
  return null;
}

function composeBody(start,carry,stop) {
  let p=composeTo(start,stop,carry);
  const withCall=fitNextCall(p,carry,stop);
  if (withCall) {
    // A fitted call can leave a single word of the paragraph on the next page.
    if (!pagination.avoidOrphanAfterCall || withCall.end>=stop || words[withCall.end].paragraphStart ||
        words[withCall.end+1]?.paragraph===words[withCall.end].paragraph) return withCall;
  }
  for (let retry=0;retry<4;retry++) {
    const limit=betterBreak(p);
    if (limit>=p.end || limit<=start) break;
    const shorter=composeTo(start,limit,carry);
    if (shorter.end<=start || (fullness(shorter)<.32 && fullness(p)>.65)) break;
    p=shorter;
  }
  return p;
}

function fullness(p) {
  fits(p);
  return [...measure.children].reduce((sum,block)=>sum+block.offsetHeight,0)/measure.clientHeight;
}

// Keep a title with the first line that follows it. A separator at the
// very end of a chapter has no following text and needs no special break.
function keepTitle(p,carry) {
  const {start,end}=p;
  if (end===words.length || end===start || !words[end-1].keep) return p;
  let cut=end, first=end;
  while (cut>start && words[cut-1].keep) cut--;
  // Move a stranded divider to the next page without shrinking the letter.
  if (cut>start && words[cut].kind==='stars') return composeTo(start,cut,carry);
  while (first<words.length && words[first].keep) first++;
  if (first===words.length) return p;
  let stop=first+1;
  while (stop<words.length && words[stop].paragraph===words[first].paragraph) stop++;
  // Include a full line, not just an isolated word below the title.
  for (let step=0;step<=pagination.shrinkSteps;step++) {
    const endLine=longest(first,stop,i=>{
      const sample=adjusted({start:first,end:i,ranges:[]},-step);
      measure.innerHTML=content(sample,true);
      return lines(measure.querySelector('p'))<=1;
    });
    if (endLine===first) break;
    const trial=adjusted(layout(start,endLine,carry),-step);
    if (fits(trial)) return trial;
  }
  return cut>start ? composeTo(start,cut,carry) : p;
}

// A split may leave a single word of a note or subnote on the next page.
// Try fitting that tail by changing only this page's notes, within 5%.
function finishShortNote(p) {
  const pending=p.pending?.[0], visible=p.ranges.at(-1);
  if (!pending || !visible || visible.key!==pending.key || visible.end!==pending.start) return p;
  const tokens=notes.get(pending.key);
  const from=pending.start;
  if (!from || tokens[from-1].subkey!==tokens[from].subkey) return p;
  let end=from;
  while (end<pending.end && tokens[end].subkey===tokens[from].subkey && end-from<3) end++;
  if (end-from>2) return p;
  const ranges=p.ranges.slice();
  ranges[ranges.length-1]={...visible,end};
  const rest=p.pending.slice(1);
  if (end<pending.end) rest.unshift({...pending,start:end});
  for (let step=1;step<=pagination.shrinkSteps;step++) {
    const noteFit=1-step/200;
    if (noteFit>=(p.fit || 1)) continue;
    const trial={...p,ranges,pending:rest,noteFit};
    if (fits(trial)) return trial;
  }
  // A page already tightened for this call may need the body to share
  // the adjustment. Keep both within the same absolute 5% limit.
  if (p.fit && p.fit<1) {
    for (let step=1;step<=pagination.shrinkSteps;step++) {
      const trial=adjusted({...p,ranges,pending:rest},-step);
      if (trial.fit<p.fit && fits(trial)) return trial;
    }
  }
  // Otherwise move a few words with the tail, keeping a line with the call.
  const earlier=end-3;
  if (earlier>visible.start && tokens[earlier].subkey===tokens[from].subkey &&
      earlier>=Math.min(opening(visible,1,p).end,visible.start+4)) {
    ranges[ranges.length-1]={...visible,end:earlier};
    const trial={...p,ranges,pending:[{...pending,start:earlier},...p.pending.slice(1)]};
    if (fits(trial)) return trial;
  }
  return p;
}

// Font and actual line height move together in half-percent steps. Leading
// is a multiplier of the scaled font, so it must not compound the two values.
function adjusted(p,step,heightStep=step<0 ? Math.max(-pagination.shrinkSteps,step*2) : step) {
  const fit=1+step/200;
  return {...p,fit,leading:(1+heightStep/200)/fit};
}

function grow(p,lettersOnly=false) {
  const lastLine=()=>measure.querySelector('.justified .body > p.continued:last-child');
  if (lettersOnly && (!lastLine() || !shortContinuation(lastLine(),pagination.growShortLine))) return;
  const paragraphs=()=>Array.from(measure.querySelectorAll('p'),lines);
  const original=paragraphs();
  function accepts(size,height) {
    if (!fits(adjusted(p,size,height))) return false;
    const trial=paragraphs();
    return trial.length===original.length && trial.every((count,i)=>count<=original[i]);
  }
  // On a full page, try the smallest font increase that brings another
  // word onto a very short line. Keep the line height and page breaks.
  if (lettersOnly) {
    for (let step=1;step<=pagination.growSteps;step++) {
      if (accepts(step,0) && !shortContinuation(lastLine())) {
        Object.assign(p,adjusted(p,step,0));
        break;
      }
    }
    return;
  }
  // Grow letters and leading together, then use any remaining leading allowance.
  const size=longest(0,pagination.growSteps,n=>accepts(n,n));
  const height=longest(size,pagination.leadingSteps,n=>accepts(size,n));
  if (height) Object.assign(p,adjusted(p,size,height));
}

// Compute optional adjustments on first view, without changing page breaks.
function display(p,footer) {
  if (p.displayReady) return content(p);
  measure.classList.toggle('with-notice',footer);
  if (pagination.ornament && !endsWithStars && p.end===words.length && p.start<p.end) p.ornament=fits({...p,ornament:true});
  // A note call can be packed at exactly 100% without any compression.
  if ((!p.fit || (p.fit===1 && p.leading===1)) && !p.noteFit && fits(p)) {
    const body=measure.querySelector('.body');
    const aside=measure.querySelector('.notes');
    const last=measure.lastElementChild;
    const free=body && aside
      ? parseFloat(getComputedStyle(aside).marginBlockStart)
      : measure.clientHeight-last.offsetTop-last.offsetHeight-parseFloat(getComputedStyle(last).marginBottom);
    if (free<parseFloat(getComputedStyle(body || aside).lineHeight)) grow(p,true);
    else if (!p.fit) grow(p);
  }
  p.displayReady=true;
  return content(p);
}

// Try a complete chapter ending before moving text to a nearly empty last
// page. Both size and line height obey the configured shrink limit.
function fitEnding(start,carry) {
  const full=layout(start,words.length,carry);
  if (start<words.length) {
    for (const key of endNotes) full.ranges.push(noteRange(key));
  }
  if (fits(full)) return full;
  const smallest=adjusted(full,-pagination.shrinkSteps);
  if (!fits(smallest)) return null;
  for (let step=1;step<pagination.shrinkSteps;step++) {
    const trial=adjusted(full,-step);
    if (fits(trial)) return trial;
  }
  return smallest;
}

function compose(start,carry) {
  let p=composeBody(start,carry,words.length);
  if (pagination.keepTitles) p=keepTitle(p,carry);
  // Carry the entire closing paragraph with its divider where possible.
  if (pagination.keepSignature && p.end<words.length) {
    const closing=words.findLastIndex(w=>w.heading==='secondary');
    if (closing>start && closing<p.end && fits(layout(closing,words.length,[])))
      p=composeTo(start,closing,carry);
  }
  // Keep the foreword signature, date and place together if the block fits.
  if (pagination.keepSignature && p.end<words.length && words[p.end]?.imprint) {
    let sign=p.end;
    while(sign>start && (words[sign-1].imprint || words[sign-1].heading)) sign--;
    if (sign>start && fits(layout(sign,words.length,[]))) p=composeTo(start,sign,carry);
  }
  if (p.end===words.length && start<words.length && endNotes.length) {
    const ranges=layout(start,p.end,carry).ranges;
    for (const key of endNotes) ranges.push(noteRange(key));
    p=packNotes({start,end:p.end,ranges,fit:p.fit,leading:p.leading},!!p.fit);
  }
  if (p.end===words.length && !p.pending?.length) return p;
  if (words.length-p.end<=100 && endNotes.length<=8) {
    const ending=fitEnding(start,carry);
    if (ending) return ending;
  }
  return finishShortNote(p);
}

// On a short continuation, justification would stretch a few words across
// the whole column. Recheck after growth and include split footnotes.
function render(p,footer) {
  page.style.removeProperty('--scale');
  page.innerHTML=display(p,footer);
  for (const paragraph of page.querySelectorAll('.justified p.continued')) {
    if (!shortContinuation(paragraph,pagination.justifyContinuation)) paragraph.classList.add('fill-line');
  }
  // An indivisible token can exceed a very short viewport at high zoom.
  // Limit the correction to this page, preserving the user's zoom preference.
  let factor=size;
  while (factor>.3 && (page.scrollHeight>page.clientHeight || page.scrollWidth>page.clientWidth)) {
    factor*=.95;
    page.style.setProperty('--scale',factor);
  }
}
readSource(record.sections,record.notes);
const keyStart=record.manuscript ? words.findIndex(w=>w.kind==='source-key') : -1;
const notePage=key=>phraseNotes.get(key)?.page ?? record.notes.find(n=>n.label===key)?.page;
return {words,notes,sectionWords,endNotes,compose,content,render,notePage};
}

function remember(p) {
  const r=p.ranges[0];
  return r && (r.start || p.start===p.end) ? {key:r.key,offset:r.start,word:p.start} : {word:p.start};
}
function contains(p,a) {
  if(a.key) return p.ranges.some(r=>r.key===a.key && r.start<=a.offset && a.offset<r.end);
  return p.start<=a.word && a.word<p.end;
}
function schedule() { collection?.schedule(); }
function turn(delta) { collection?.turn(delta); }
byId('next').onclick=()=>turn(1);
byId('prev').onclick=()=>turn(-1);
byId('toc-rows').addEventListener('click',event=>collection?.select(event));
const settings = byId('settings');
const counter = byId('counter');
counter.onclick=()=>{settings.open=false;byId('toc').showModal();};
document.addEventListener('click',e=>{
  if (settings.open && !settings.contains(e.target) && !counter.contains(e.target)) settings.open=false;
});
const fullscreen = byId('fullscreen');
function inFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}
function updateFullscreen() {
  const active = inFullscreen();
  fullscreen.classList.toggle('active',active);
  fullscreen.title = active ? 'Exit full screen' : 'Full screen';
  fullscreen.setAttribute('aria-label',fullscreen.title);
  // A system exit can precede or follow the browser's resize events.
  schedule();
}
function explainFullscreen() {
  const appleMobile = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  byId('help-text').textContent = appleMobile
    ? 'In Safari, tap Share, choose Add to Home Screen, then open the reader from the new icon.'
    : 'Full screen is unavailable here. Try opening the link in your browser.';
  if (!byId('screen-help').open) byId('screen-help').showModal();
}
fullscreen.onclick = async () => {
  const root = document.documentElement;
  try {
    if (inFullscreen()) {
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else if (root.requestFullscreen && document.fullscreenEnabled) {
      await root.requestFullscreen({navigationUI:'hide'});
    } else if (root.webkitRequestFullscreen && document.webkitFullscreenEnabled) {
      root.webkitRequestFullscreen();
    } else {
      explainFullscreen();
    }
  } catch {
    explainFullscreen();
  }
};
document.addEventListener('fullscreenchange',updateFullscreen);
document.addEventListener('webkitfullscreenchange',updateFullscreen);
document.addEventListener('webkitfullscreenerror',explainFullscreen);
page.addEventListener('click',e=>{
  const star=e.target.closest('a.star-call');
  if (star) {
    e.preventDefault();
    byId(star.hash.slice(1))?.focus();
    return;
  }
  const ref=e.target.closest('a[data-key]');
  if (!ref) return;
  e.preventDefault();
  const key=ref.dataset.key;
  collection.followNote(key);
});
document.addEventListener('keydown',e=>{
  if (document.querySelector('dialog[open]') || e.defaultPrevented) return;
  if (settings.open) {
    if (e.key==='Escape') {
      settings.open=false;
      settings.querySelector('summary').focus();
    }
    return;
  }
  if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key)) return;
  e.preventDefault();turn(e.key==='ArrowLeft'?1:-1);
});
let touch=null;
frame.addEventListener('touchstart',e=>{touch=e.touches.length===1 ? e.touches[0] : null;},{passive:true});
frame.addEventListener('touchcancel',()=>{touch=null;});
frame.addEventListener('touchend',e=>{
  if(!touch || e.touches.length || window.getSelection()?.toString()) return;
  const dx=e.changedTouches[0].clientX-touch.clientX, dy=e.changedTouches[0].clientY-touch.clientY;
  if(Math.abs(dx)>55 && Math.abs(dx)>2*Math.abs(dy) && !window.Study?.adjusting) turn(dx>0?1:-1);
  touch=null;
},{passive:true});
// Save on interaction. A mobile browser may discard a tab without pagehide.
const readingKey='sichos.reading.v1.'+bookId;
const alignment=byId('align');
let savedReading;
try {
  savedReading=JSON.parse(localStorage.getItem(readingKey));
} catch { /* Reading also works without persistent storage. */ }
let position=savedReading?.position;
function saveReading(next=position) {
  position=next;
  const state={percent:Math.round(size*100),align:alignment.value,position};
  try {
    localStorage.setItem(readingKey,JSON.stringify(state));
  } catch { /* Private browsing or a full storage quota. */ }
}
function applyAlignment() {
  document.documentElement.classList.toggle('justified',alignment.value==='justify');
  schedule();
}
alignment.onchange=()=>{
  applyAlignment();
  saveReading();
};
{
  const zoom=byId('zoom');
  function setZoom(percent) {
    const value=Math.max(60,Math.min(200,Math.round(percent)));
    size=value/100;
    document.documentElement.style.setProperty('--scale',size);
    zoom.textContent=value+'%';
    zoom.setAttribute('aria-label',value+'% · Reset text size');
    byId('smaller').disabled=value===60;
    byId('bigger').disabled=value===200;
    schedule();
  }
  if (savedReading?.align==='start' || savedReading?.align==='justify') alignment.value=savedReading.align;
  applyAlignment();
  setZoom(Number.isFinite(savedReading?.percent) ? savedReading.percent : 100);
  function changeZoom(percent) {
    setZoom(percent);
    saveReading();
  }
  byId('smaller').onclick=()=>changeZoom(size*100-10);
  byId('bigger').onclick=()=>changeZoom(size*100+10);
  zoom.onclick=()=>changeZoom(100);
}
new ResizeObserver(schedule).observe(frame);
document.fonts.addEventListener('loadingdone',schedule);
async function load() {
  const status=byId('state').querySelector('span');
  byId('retry').hidden=true;
  status.textContent='Preparing pages…';
  try {
    if (!/^[a-z0-9-]+$/.test(bookId)) throw Error('Invalid book ID');
    const [response,definitions]=await Promise.all([
      fetch('books/'+bookId+'.json?v=9'), fetch('presets.json?v=2')
    ]);
    // Old bookmarks for unpublished books should return to the library.
    if(response.status===404) {
      location.replace('./');
      return;
    }
    if(!response.ok || !definitions.ok) throw Error('Book or presets unavailable');
    const data=await response.json();
    await Presentation.install(data,bookId,await definitions.json());
    await Promise.all([...document.fonts].map(face=>face.load().catch(()=>null)));
    await document.fonts.ready;
    collection=createCollection(data,bookId,position,saveReading);
    collection.start();
    window.startStudyMetrics?.(bookId);
  } catch(error) {
    console.error(error);
    byId('state').hidden=false;
    status.textContent='This book could not be opened. ';
    byId('retry').hidden=false;
  }
}
byId('retry').onclick=load;

load();
