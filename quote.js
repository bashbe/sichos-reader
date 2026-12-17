'use strict';
// Paint the reader's measured glyph runs at print resolution. Reusing the
// live positions preserves RTL justification, raised calls and opening words.
const Quote=(()=>{
  function extract(root, selection) {
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    const runs=[];
    let node;
    while((node=walker.nextNode())) {
      if(!node.data.trim() || node.parentElement.closest('button')) continue;
      if(selection && !selection.intersectsNode(node)) continue;
      const from=selection?.startContainer===node?selection.startOffset:0;
      const to=selection?.endContainer===node?selection.endOffset:node.length;
      const style=getComputedStyle(node.parentElement);
      for(const token of node.data.slice(from,to).matchAll(/\S+/gu)) {
        const r=new Range();
        r.setStart(node,from+token.index);
        r.setEnd(node,r.startOffset+token[0].length);
        const rect=r.getBoundingClientRect();
        if(rect.width) runs.push({text:token[0],rect,style,node});
      }
    }
    return runs;
  }
  // Reflow a partial selection at the reader's column width so the first
  // word starts at the right margin even if selected halfway along a line.
  function excerpt(root,range,book,chapter,ref) {
    const sheet=root.cloneNode(false);
    sheet.removeAttribute('id');
    sheet.style.cssText='visibility:hidden;pointer-events:none;bottom:auto;height:auto';
    let content=range.cloneContents();
    let node=range.commonAncestorContainer;
    if(node.nodeType===Node.TEXT_NODE) node=node.parentElement;
    while(node && node!==root) {
      const parent=node.cloneNode(false);
      parent.append(content);
      content=parent;
      node=node.parentElement;
    }
    sheet.append(content);
    sheet.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
    sheet.querySelectorAll('.continued,.fill-line').forEach(el=>el.classList.remove('continued','fill-line'));
    root.after(sheet);
    try {
      return draw(sheet,extract(sheet),null,book,chapter,ref);
    } finally {sheet.remove();}
  }
  function draw(root,runs,image,book,chapter,ref) {
    const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d');
    const page=root.getBoundingClientRect();
    const left=image?page.left:Math.min(...runs.map(r=>r.rect.left));
    const top=image?page.top:Math.min(...runs.map(r=>r.rect.top));
    const width=image?page.width:Math.max(...runs.map(r=>r.rect.right))-left;
    const height=image?width*image.naturalHeight/image.naturalWidth:Math.max(...runs.map(r=>r.rect.bottom))-top;
    const scale=Math.min(1060/Math.max(width,page.width*.55),3200/height);
    const tx=(1200-width*scale)/2;
    const base=90+height*scale;
    canvas.width=1200;
    canvas.height=Math.ceil(base+245);
    ctx.fillStyle='#fffdf7';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='#20281f';
    if(image) {
      const f=Math.min(1060/image.naturalWidth,height*scale/image.naturalHeight);
      ctx.drawImage(image,(1200-f*image.naturalWidth)/2,80,f*image.naturalWidth,f*image.naturalHeight);
    } else {
      ctx.save();
      ctx.translate(tx,80);
      ctx.scale(scale,scale);
      const note=runs.find(run=>run.node.parentElement.closest('.notes'));
      if(note && runs[0]!==note) {
        const rule=note.node.parentElement.closest('.notes');
        const rect=rule.getBoundingClientRect();
        const width=parseFloat(getComputedStyle(rule,'::before').width);
        ctx.fillRect(rect.right-left-width,rect.top-top,width,1);
      }
      for(const {text,rect,style} of runs) {
        ctx.font=style.fontStyle+' '+style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
        ctx.direction=style.direction;
        ctx.textAlign='left';
        const m=ctx.measureText(text);
        const baseline=Number.isFinite(m.fontBoundingBoxAscent)
          ? (rect.height+m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2 : rect.height*.8;
        ctx.fillText(text,rect.left-left,rect.top-top+baseline,rect.width+.5);
      }
      ctx.restore();
    }
    ctx.fillStyle='#bb9e68';
    ctx.fillRect(70,base+37,1060,2);
    ctx.fillStyle='#204d40';
    ctx.textAlign='center';
    ctx.direction='ltr';
    ctx.font='bold 39px Georgia, serif';
    ctx.fillText(book,600,base+105,1050);
    ctx.direction=/[א-ת]/.test(chapter)?'rtl':'ltr';
    ctx.font='35px "VTHadassah",serif';
    ctx.fillText(chapter,600,base+157,1050);
    ctx.direction='ltr';
    ctx.font='26px system-ui';
    ctx.fillText('Sichos Reader   ·   '+ref,600,base+207,1060);
    return canvas;
  }
  async function open(box,current,range,book,urlFor) {
    const root=document.getElementById('page');
    const {screen:p,engine}=current;
    const image=root.querySelector('img.sheet');
    const runs=extract(root,range);
    if(!runs.length && !image) {box.textContent='Select a passage and try again.';return;}
    const where={...current};
    let first=current.pdf, last=first;
    if(engine) {
      const body=Study.wordRanges(root.querySelector('.body'));
      const indices=[];
      for(const [i,r] of body.entries()) {
        if(!range || (range.compareBoundaryPoints(Range.END_TO_START,r)<0 &&
            range.compareBoundaryPoints(Range.START_TO_END,r)>0)) indices.push(p.start+i);
      }
      if(indices.length) {
        where.anchor={word:indices[0]};
        first=engine.words[indices[0]]?.printedPage ?? first;
        last=engine.words[indices.at(-1)]?.printedPage ?? first;
      } else {
        for(const r of p.ranges) {
          const selected=Study.noteRanges(engine,r).find(({range:word})=>!range ||
            (range.compareBoundaryPoints(Range.END_TO_START,word)<0 &&
             range.compareBoundaryPoints(Range.START_TO_END,word)>0));
          if(!selected) continue;
          where.anchor={word:p.start,key:r.key,offset:selected.offset};
          last=first=engine.notePage(r.key) ?? first;
          break;
        }
      }
    }
    const ref='PDF '+(last===first?'p. '+first:'pp. '+first+'–'+last);
    const url=urlFor(where).href;
    const text=range?range.toString().trim():root.innerText.trim();
    const caption=[text,book,current.title,ref].filter(Boolean).join('\n');
    box.innerHTML='<img id="quote-preview" alt="Quotation preview"><p class="credit"></p>'+
      '<div class="actions"><button class="primary" id="share-image">Share image</button><a id="save-image">Save PNG</a></div>'+
      '<div class="actions"><button id="copy-quote">Copy text</button><button id="copy-link">Copy link</button></div><p role="status" class="feedback"></p>';
    const get=id=>box.querySelector('#'+id);
    const preview=get('quote-preview'), share=get('share-image'), save=get('save-image');
    const status=box.querySelector('[role=status]');
    box.querySelector('.credit').textContent=book+' · '+ref;
    if(!document.getElementById('ocr-warning').hidden) status.textContent='Check the scan before quoting transcribed text.';
    async function copy(value) {
      try { await navigator.clipboard.writeText(value);status.textContent='Copied.'; }
      catch {
        const area=document.createElement('textarea');
        area.value=value;
        area.dir='auto';
        status.replaceChildren(area);
        area.select();
      }
    }
    get('copy-quote').hidden=!text;
    get('copy-quote').onclick=()=>copy(caption);
    get('copy-link').onclick=()=>copy(url);
    share.disabled=true;
    try {
      if(image) await image.decode();
      const canvas=range ? excerpt(root,range,book,String(current.title),ref)
        : draw(root,runs,image,book,String(current.title),ref);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(!blob || !preview.isConnected) return;
      const src=URL.createObjectURL(blob);
      document.getElementById('study').addEventListener('close',()=>URL.revokeObjectURL(src),{once:true});
      save.href=preview.src=src;
      save.download=current.book+'-'+first+'.png';
      const file=new File([blob],save.download,{type:blob.type});
      const files=[file];
      const native=navigator.canShare?.({files});
      if(!native) {
        share.textContent='Copy image';
        share.hidden=!navigator.clipboard?.write || !window.ClipboardItem;
      }
      share.disabled=false;
      share.onclick=async()=>{
        try {
          if(native) await navigator.share({files,title:book});
          else {
            await navigator.clipboard.write([new ClipboardItem({'image/png':blob})]);
            status.textContent='Image copied.';
          }
        } catch(e) {if(e.name!=='AbortError') status.textContent='Use Save PNG to share the image.';}
      };
    } catch {
      status.textContent='Could not create this image. You can still copy the link.';
      save.hidden=preview.hidden=share.hidden=true;
    }
  }
  return {open};
})();
