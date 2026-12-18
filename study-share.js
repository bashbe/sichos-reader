'use strict';

// Recompose the selection with the book's own preset. Measure the resulting
// lines in a separate column so sharing cannot change the reader's pagination.
function quoteContent(root,model,part,notes) {
  const {c,base,list,start,end,from,to}=part;
  root.dataset.format=c.format.key;
  let excerpt,skip=from;
  const trimEnd=model.letters(list[end]).length-1-to;
  if(c.sheet) {
    excerpt=model.makeSheet({...c.sheet,rows:c.sheet.rows.slice(start,end+1)});
    root.append(excerpt);
  } else {
    const keys=new Set();
    function include(key) {
      if(keys.has(key)||!c.engine.notes.has(key)) return;
      keys.add(key);
      if(!base.k) for(const t of c.engine.notes.get(key)) t.refs.forEach(include);
    }
    if(base.k) include(base.k);
    else if(notes) {
      for(let i=start;i<=end;i++) {
        const word=list[i].token;
        if(i!==end||!trimEnd) word.refs.forEach(include);
      }
    }
    const ranges=Array.from(keys,key=>({key,start:0,end:c.engine.notes.get(key).length}));
    root.innerHTML=c.engine.content({start:base.k?0:start,end:base.k?0:end+1,excerpt:true,ranges});
    if(base.k) {
      const note=Array.from(root.querySelectorAll('[id]')).find(el=>el.id===(base.sub||'note-'+base.k));
      const aside=root.querySelector('.notes');
      aside.replaceChildren(note);
      aside.classList.add('standalone');
      excerpt=note;
      for(let i=0;i<start;i++) skip+=model.letters(list[i]).length;
    } else excerpt=root.querySelector('.body');
  }
  if(!notes||base.k) root.querySelectorAll('sup,.star-call').forEach(el=>el.remove());
  let take=-from-trimEnd;
  for(let i=start;i<=end;i++) take+=model.letters(list[i]).length;
  let n=0,first,last;
  model.walk(excerpt,(node,left,right)=>{
    if(n===skip) first=[node,left];
    if(++n===skip+take) last=[node,right];
  });
  if(!first||!last) throw Error('Invalid selection');
  if(trimEnd||base.k) {
    const after=new Range();
    after.selectNodeContents(excerpt);
    after.setStart(...last);
    after.deleteContents();
  }
  if(skip) {
    const before=new Range();
    before.selectNodeContents(excerpt);
    before.setEnd(...first);
    before.deleteContents();
  }
  root.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
  root.querySelectorAll('a').forEach(el=>el.removeAttribute('href'));
}
function paintQuote(stage,canvas,scale,height,paper,photo) {
  const bounds=stage.getBoundingClientRect();
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=paper;
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.scale(scale,scale);
  ctx.translate(-bounds.left,(height-bounds.height)/2-bounds.top);
  if(photo) {
    const r=photo.getBoundingClientRect();
    ctx.drawImage(photo,r.x,r.y,r.width,r.height);
  }
  for(const el of stage.querySelectorAll('.notes:not(.standalone),hr,.credit')) {
    const r=el.getBoundingClientRect();
    const width=el.matches('.notes')?parseFloat(getComputedStyle(el,'::before').width):r.width;
    ctx.fillStyle=el.matches('.credit')?'#b4bdb4':'#313d33';
    ctx.fillRect(r.right-width,r.top,width,.65);
  }
  for(const leader of stage.querySelectorAll('.index a i')) {
    const r=leader.getBoundingClientRect(), left=leader.closest('a').querySelector('bdi')?.getBoundingClientRect().right;
    ctx.fillStyle='#41473f';
    for(let x=r.left-4;x>left+4;x-=5) ctx.fillRect(x,r.top-1,1,1);
  }
  const walker=document.createTreeWalker(stage,NodeFilter.SHOW_TEXT);
  const range=new Range();
  let node;
  while((node=walker.nextNode())) {
    const style=getComputedStyle(node.parentElement);
    ctx.font=style.fontStyle+' '+style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
    ctx.direction=style.direction;
    ctx.textAlign='left';
    ctx.fillStyle=style.color;
    function draw(text,start) {
      range.setStart(node,start);
      range.setEnd(node,start+text.length);
      const rect=range.getBoundingClientRect();
      if(!rect.width) return;
      if(text.length>1 && range.getClientRects().length>1 && rect.height>parseFloat(style.fontSize)*1.6) {
        const half=Math.floor(text.length/2);
        draw(text.slice(0,half),start);
        draw(text.slice(half),start+half);
        return;
      }
      const m=ctx.measureText(text);
      const baseline=Number.isFinite(m.fontBoundingBoxAscent)
        ? (rect.height+m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2 : rect.height*.8;
      ctx.fillText(text,rect.left,rect.top+baseline,rect.width+.5);
    }
    for(const match of node.data.matchAll(/\S+/gu)) draw(match[0],match.index);
  }
}
function studyShare({box,span,model,book,el,button,copy,download,notify,back}) {
  const a=model.info(span.a),b=model.info(span.b);
  const chapter=a.name===b.name?a.name:a.name+' – '+b.name;
  const pages=a.printed===b.printed?String(a.printed):a.printed+'–'+b.printed;
  const parts=model.pieces(span),image=parts[0]?.list[span.a.i].image;
  const preview=el(box,'div','quote-preview');
  const message=el(box,'div','quote-message');
  message.role='status';
  const formats={Portrait:[1080,1350],Square:[1080,1080],Story:[1080,1920],Landscape:[1920,1080],'Full height':[1080,0]};
  const options=el(box,'div','quote-options');
  function select(label,values,value) {
    const field=el(options,'label','',label);
    const input=el(field,'select');
    for(const v of values) el(input,'option','',v);
    input.value=value;
    return input;
  }
  function toggle(label,checked) {
    const field=el(options,'label','toggle');
    const input=el(field,'input');
    input.type='checkbox';input.checked=checked;
    field.append(label);
    return input;
  }
  const format=select('Format',Object.keys(formats),image?'Full height':'Portrait');
  const background=select('Background',['Paper','White'],'Paper');
  const size=!image&&select('Text size',Array.from({length:15},(_,i)=>(60+i*10)+'%'),document.getElementById('zoom').textContent);
  if(size&&!size.value) size.value='100%';
  const align=!image&&select('Alignment',['Right','Justified'],document.getElementById('align').value==='start'?'Right':'Justified');
  const padding=select('Margins',['Narrow','Regular','Wide'],'Regular');
  const quality=select('Resolution',['Standard','HD ×2'],'Standard');
  const hasNotes=!image&&!span.a.k&&parts.some(({list,start,end})=>
    list.slice(start,end+1).some(w=>w.token?.refs.length || w.token?.html.includes('<sup')));
  const notes=hasNotes&&toggle('Printed notes',true);
  const title=toggle('Section title',false);
  const credit=toggle('Reference',true);
  const tools=el(box,'div','study-row');
  const extra=el(box,'div','study-row secondary');
  let file,revision=0,stage,timer,disposed=false;
  const fileButtons=[];
  const imageAction=(name,action,symbol,cls)=>fileButtons.push(button(tools,name,async()=>{
    if(!file) return;
    try {await action(file);}
    catch(e) {if(e.name!=='AbortError') notify('Use Save PNG to keep the image.');}
  },symbol,cls));
  if(navigator.share && navigator.canShare?.({files:[new File([''],'quote.png',{type:'image/png'})]})) {
    imageAction('Share',f=>navigator.share({files:[f]}),'share','primary');
  }
  imageAction('Save PNG',f=>download(f,f.name),null,fileButtons.length?'':'primary');
  if(window.ClipboardItem&&navigator.clipboard?.write) imageAction('Copy image',async f=>{
    await navigator.clipboard.write([new ClipboardItem({'image/png':f})]);
    notify('Image copied');
  },'copy');
  const official=fetch('library.json?v=5').then(r=>r.json()).then(books=>{
    const item=books.find(v=>v.id===book);
    return item?.coverTitle?Object.values(item.coverTitle).join(' ').replaceAll('\n',' '):item?.title||book;
  }).catch(()=>book);
  const source=async()=>[await official,chapter,'PDF '+pages].join(' · ');
  if(!image) button(extra,'Copy text',async()=>copy(span.text+'\n\n'+await source()),'copy');
  button(extra,'Copy link',()=>copy(model.link(span)),'link');
  if(back) button(extra,'Back',back);
  if(parts.some(p=>p.c.scans)) el(box,'p','warning','OCR transcription. Verify against the original before sharing.');
  function change() {
    clearTimeout(timer);
    stage?.remove();
    file=null;
    fileButtons.forEach(b=>b.disabled=true);
    message.textContent='Preparing image…';
    preview.replaceChildren();
    const current=++revision;
    timer=setTimeout(()=>render(current).catch(()=>{
      if(current===revision) message.textContent='Could not create this image. Try a shorter passage or lower resolution.';
    }).finally(()=>{if(current===revision) stage?.remove();}),80);
  }
  async function render(current) {
    const ref=await source();
    if(disposed||revision!==current) return;
    const [w,h]=formats[format.value],factor=quality.selectedIndex+1;
    const width=w>1080?540:360,scale=w*factor/width;
    const margin=[12,24,36][padding.selectedIndex];
    const paper=background.selectedIndex?'#ffffff':'#fffefa';
    stage=el(document.body,'div','quote-stage');
    stage.dir='rtl';stage.inert=true;
    stage.style.width=width+'px';
    stage.style.padding=margin+'px';
    stage.style.setProperty('--scale',image?1:parseInt(size.value)/100);
    stage.dataset.align=align?.value||'Right';
    if(title.checked) el(stage,'div','quote-title',chapter);
    let photo;
    if(image) {
      photo=el(stage,'img');
      photo.src=image;
      await photo.decode();
    } else {
      if(span.text.length>35000) throw Error('Too long');
      for(const part of parts) quoteContent(el(stage,'article','paper'),model,part,notes?.checked);
    }
    if(disposed||revision!==current) return;
    if(credit.checked) el(stage,'div','credit',ref);
    stage.getBoundingClientRect();
    await document.fonts.ready;
    if(photo && h && revision===current && !disposed) {
      const room=h*factor/scale-stage.getBoundingClientRect().height+photo.getBoundingClientRect().height;
      photo.style.maxHeight=Math.max(40,room-.5)+'px';
      photo.style.width='auto';
      photo.style.maxWidth='100%';
      photo.style.margin='auto';
    }
    if(disposed||revision!==current) return;
    const natural=Math.ceil(stage.getBoundingClientRect().height*scale);
    const height=Math.max(h*factor,natural);
    if(height>16384||height*w*factor>26000000) {
      preview.replaceChildren();
      message.textContent='Too large for one PNG. Lower the resolution, reduce Aa or shorten the passage.';
      return;
    }
    const canvas=document.createElement('canvas');
    canvas.width=w*factor;canvas.height=height;
    paintQuote(stage,canvas,scale,height/scale,paper,photo);
    preview.replaceChildren(canvas);
    message.textContent=canvas.width+' × '+canvas.height+' px';
    if(h && natural>h*factor) {
      message.append(' · Longer than this format');
      button(message,'Use full height',()=>{format.value='Full height';change();});
      return;
    }
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob) throw Error('PNG unavailable');
    if(disposed||revision!==current) return;
    file=new File([blob],book+'-'+a.printed+'.png',{type:'image/png'});
    fileButtons.forEach(b=>b.disabled=false);
  }
  options.onchange=change;
  change();
  return ()=>{disposed=true;clearTimeout(timer);stage?.remove();};
}
