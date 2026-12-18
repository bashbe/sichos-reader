'use strict';

window.Study=(()=>{
  const $=id=>document.getElementById(id);
  const paths={
    pen:'M3 21l8-8M6 18l1-6L17 2a3.54 3.54 0 0 1 5 5l-4 4h-4l2 2-4 4-6 1Z',
    bookmark:'M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z',
    pin:'M9 3h6m-5 0L9 10l-3 3v2h12v-2l-3-3-1-7m-2 12v7',
    book:'M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 0v18m3-13h5m-5 4h4',
    close:'M6 6l12 12M6 18L18 6',check:'M4 13l5 5L20 6',
    left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
    share:'M12 16V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2',
    highlight:'M4 16l5 5 3-3h2l8-8-7-7-8 8v2ZM7 13l5 5M3 21h4',
    copy:'M9 9h12v12H9zM5 15H3V3h12v2',
    edit:'M4 16L17 3l4 4L8 20l-5 1ZM14 6l4 4',
    trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15m-9 5v6m4-6v6',
    link:'M10 14l4-4M7 12l-2 2a4 4 0 0 0 6 6l3-3M10 7l3-3a4 4 0 0 1 6 6l-2 2',
    resume:'M5 8v-5M5 8h5M5 8a8 8 0 1 1-1 7M12 8v5l3 2'
  };
  function icon(name) {
    return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>';
  }
  function el(parent,tag,cls='',text='') {
    const node=document.createElement(tag);
    node.className=cls;
    node.textContent=text;
    parent.append(node);
    return node;
  }
  function button(parent,label,fn,symbol,cls='') {
    const b=el(parent,'button',cls);
    b.type='button';
    if(symbol) b.innerHTML=icon(symbol);
    b.append(label);
    b.onclick=fn;
    return b;
  }
  const uuid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16)).join('-');
  let toastTimer,adjusting=false;
  function notify(message) {
    clearTimeout(toastTimer);
    const box=$('study-message');
    ($('notebook').open?$('notebook'):document.body).append(box);
    box.hidden=false;
    box.textContent=message;
    toastTimer=setTimeout(()=>box.hidden=true,3200);
  }
  async function copy(value) {
    try {await navigator.clipboard.writeText(value);notify('Copied');}
    catch {
      const field=el($('panel-body'),'textarea');
      field.value=value;
      field.readOnly=true;
      field.focus();
      field.select();
    }
  }
  function download(blob,name) {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function init(chapters,book,makeSheet,navigate) {
    const model=studyText(chapters,book,makeSheet);
    const db=studyStore(book,model,notify);
    const page=$('page'),frame=$('frame'),menu=$('pen-menu'),marks=$('marks');
    const panel=$('notebook'),box=$('panel-body'),lens=$('pin-lens');
    const draft=()=>db.items.get('draft');
    const shared=model.incoming();
    let focus=shared,view,cells,mode='',start,pin,editing,cleanup,loaded=false;
    let color='yellow',gesture,tap;
    try {color=localStorage.getItem('kovets.color')||color;}catch {}
    if(!db.colors.includes(color)) color='yellow';
    const swatches=new Set();
    const passages=[];
    function hideMenu() {
      menu.hidden=true;
      $('pen').setAttribute('aria-expanded','false');
    }
    function clearPanel() {
      cleanup?.();
      cleanup=null;
      $('study-message').hidden=true;
    }
    function close() {
      clearPanel();
      panel.close();
    }
    function open(title,kind='') {
      clearPanel();
      hideMenu();
      $('settings').open=false;
      $('panel-title').textContent=title;
      box.replaceChildren();
      panel.className=kind;
      if(!panel.open) panel.showModal();
      box.scrollTop=0;
      $('panel-close').focus({preventScroll:true});
      return box;
    }
    panel.oncancel=e=>{e.preventDefault();close();};
    panel.onclick=e=>{
      if(e.target!==panel) return;
      const r=panel.getBoundingClientRect();
      if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right) close();
    };
    $('panel-close').onclick=close;
    for(const [id,name] of Object.entries({pen:'pen',bookmark:'bookmark','panel-close':'close',
      'pin-stop':'close','pin-back':'right','pin-forward':'left','pin-confirm':'check'})) $(id).innerHTML=icon(name);

    function currentCells() {
      return cells??=model.visible(view.c,view.page,page);
    }
    function markRange(name,span,item=null) {
      if(!span || !visible(span)) return;
      const parts=model.ranges(currentCells(),span);
      if(!parts.length) return;
      if(item) {
        // Use the rendered lines for both the dots and the tap targets.
        // Leave the text nodes untouched so the reader can still paginate,
        // select text and follow printed footnote calls.
        const boxes=parts.flatMap(part=>Array.from(part.getClientRects())).filter(r=>r.width&&r.height);
        if(boxes.length) passages.push({item,boxes});
      }
      if(!name) return;
      if(CSS.highlights) {
        let group=CSS.highlights.get(name);
        if(!group) CSS.highlights.set(name,group=new Highlight());
        swatches.add(name);
        parts.forEach(r=>group.add(r));
      } else {
        const rect=frame.getBoundingClientRect();
        for(const part of parts) for(const r of part.getClientRects()) {
          const patch=el(marks,'i','paint '+name);
          Object.assign(patch.style,{left:r.left-rect.left+'px',top:r.top-rect.top+'px',
            width:r.width+'px',height:r.height+'px'});
        }
      }
    }
    function visible(span) {
      return span.a.c<=view.c.page && view.c.page<=span.b.c;
    }
    function findCell(p) {
      return currentCells().find(x=>model.compatible(x.p,p)&&!model.compare(x.p,p));
    }
    function locate(p) {
      if(!p||p.c!==view.c.page) return null;
      if(view.c.src) return p.i===view.n?page.getBoundingClientRect():null;
      return findCell(p)?.range.getBoundingClientRect();
    }
    // Resolve the direction of this glyph, including numbers in RTL text.
    // A collapsed range at the end can jump across a bidi run, so use the
    // starting edge and derive the other edge from the glyph box.
    function startsOnRight(cell,r) {
      if(cell.rtl!==undefined) return cell.rtl;
      const caret=cell.range.cloneRange();
      caret.collapse(true);
      const x=caret.getClientRects()[0]?.left;
      cell.rtl=x!=null && x>=r.left-1 && x<=r.right+1
        ? x>r.left+r.width/2 : getComputedStyle(cell.range.startContainer.parentElement).direction==='rtl';
      return cell.rtl;
    }
    function drawPin(p,rect) {
      if(!p||p.c!==view.c.page||view.c.src) return;
      const cell=findCell(p);
      if(!cell) return;
      const r=cell.range.getBoundingClientRect();
      const x=startsOnRight(cell,r)!==!!p.after?r.right:r.left;
      const cursor=el(marks,'i','pin-cursor');
      Object.assign(cursor.style,{top:r.top-rect.top+'px',left:x-rect.left+'px',height:r.height+'px'});
    }
    function paint() {
      $('pen').classList.toggle('has-draft',!!draft());
      if(!view) return;
      marks.replaceChildren();
      passages.length=0;
      tap=null;
      page.classList.remove('over-passage');
      for(const name of swatches) CSS.highlights?.delete(name);
      const positions=[];
      const rect=frame.getBoundingClientRect();
      for(const item of db.list()) {
        if(item.detached || !visible(item.span)) continue;
        if(item.note||item.color) markRange(item.color&&'ink-'+item.color,item.span,item);
        if(!item.note && item.kind!=='bookmark') continue;
        const r=locate(item.span.a);
        if(r) positions.push({item,y:Math.max(0,Math.min(rect.height-28,r.top-rect.top+r.height/2-14))});
      }
      for(const {item,boxes} of passages) {
        if(!item.note) continue;
        for(const r of boxes) {
          const line=el(marks,'i','note-underline');
          Object.assign(line.style,{left:r.left-rect.left+'px',top:r.bottom-rect.top-2+'px',width:r.width+'px'});
        }
      }
      if(focus?.bookmark) drawPin(focus.a,rect);
      else markRange('reading-passage',focus);
      $('bookmark').classList.toggle('marked',positions.some(v=>v.item.kind==='bookmark'));
      if(mode) {
        $('pin-status').textContent=mode==='bookmark'?'Place bookmark':mode==='start'?'Select start':mode==='left-pin'?'Move start':'Select end';
        $('pin-status').title='Tap between letters, then confirm';
        const chosen=locate(pin);
        const bounds=start&&pin?model.between(start,pin):null;
        $('pin-confirm').disabled=!chosen||!!(start&&!bounds);
        for(const id of ['pin-back','pin-forward']) $(id).disabled=!chosen||!!view.c.src;
        if(bounds) markRange('ink-selection',bounds);
        drawPin(start,rect);
        drawPin(pin,rect);
      }
      const groups=[];
      for(const pos of positions.sort((a,b)=>a.y-b.y)) {
        const last=groups.at(-1);
        if(last && pos.y-last.y<30) last.items.push(pos.item);
        else groups.push({y:pos.y,items:[pos.item]});
      }
      for(const {items,y} of groups) {
        const b=el(marks,'button','margin-mark icon');
        b.style.top=y+'px';
        b.setAttribute('aria-label',items.length>1?items.length+' annotations':items[0].kind==='bookmark'?'Open bookmark':'Open note');
        if(items.length>1) b.textContent=items.length;
        else b.innerHTML=icon(items[0].kind==='bookmark'?'bookmark':'pen');
        b.disabled=!!mode;
        b.onclick=()=>choose(items);
      }
    }
    function jump(p) {
      const pos=model.destination(p);
      if(pos) navigate(pos);
    }
    function render(c,p,n) {
      view={c,page:p,n};
      cells=null;
      if(mode==='bookmark' && c.src) pin=imageSpan().a;
      else if(pin && !locate(pin)) pin=null;
      if(loaded) $('bookmark').disabled=$('pen').disabled=!!mode;
      hideMenu();
      paint();
    }
    function status() {
      $('pin-bar').hidden=!mode;
      $('running').classList.toggle('pinning',!!mode);
      frame.classList.toggle('pinning',!!mode);
      $('pen').disabled=$('bookmark').disabled=!!mode;
      paint();
    }
    function stop() {
      mode='';start=pin=editing=gesture=null;adjusting=false;
      lens.hidden=true;
      status();
    }
    function begin(task,first=null,current=null,item=null) {
      close();hideMenu();
      $('settings').open=false;
      focus=null;
      mode=task;start=first;pin=current;editing=item;
      window.getSelection()?.removeAllRanges();
      if(current||first) jump(current||first);
      status();
      if(!current) notify('Tap between letters, then confirm');
    }
    function confirmPin() {
      if(!pin) return;
      if(mode==='bookmark') {
        const span=model.selection(pin,pin), old=editing;
        stop();
        bookmark(span,old);
      } else if(mode==='start') {
        start=model.capture(pin);
        db.put({id:'draft',start,editId:editing?.id});
        mode='end';pin=null;
        status();
        notify('Place the other pin, here or on another page');
      } else {
        const bounds=model.between(start,pin);
        if(!bounds) return;
        const span=model.selection(bounds.a,bounds.b), old=editing;
        if(!span) return;
        stop();
        if(old) {
          old.span=span;
          old.detached=false;
          db.put(old);
          db.remove('draft');
          paint();
        } else db.put({id:'draft',span});
        actions(span,old);
      }
    }
    $('pin-stop').onclick=()=>{stop();if(draft()) notify('Draft kept in Study tools');};
    $('pin-confirm').onclick=confirmPin;
    for(const [id,delta] of [['pin-back',-1],['pin-forward',1]]) $(id).onclick=()=>{
      if(!pin) return;
      const next=model.moveGap(pin,delta);
      if(!locate(next)) jump(next);
      pin=next;
      paint();
    };
    function nearest(x,y) {
      let best=Infinity,cell;
      for(const candidate of currentCells()) {
        const r=candidate.rect??=candidate.range.getBoundingClientRect();
        if(!r.height||!r.width) continue;
        const dx=Math.max(0,x-r.right,r.left-x),dy=Math.max(0,y-r.bottom,r.top-y);
        const score=dy*dy*4+dx*dx;
        if(score<best){best=score;cell=candidate;}
      }
      return best<=625?cell:null;
    }
    function aim(x,y,drag) {
      const cell=nearest(x,y);
      if(!cell) {
        if(mode==='bookmark'&&view.c.src) {pin=imageSpan().a;paint();return;}
        if(!drag&&view.c.src) notify('Image page. Turn to a text page to place a pin.');
        return;
      }
      if(start&&!model.compatible(start,cell.p)) {
        if(!drag) notify(start.k?'End inside the same footnote':'End in the main text');
        return;
      }
      $('study-message').hidden=true;
      const rtl=startsOnRight(cell,cell.rect);
      const right=x>=cell.rect.left+cell.rect.width/2;
      pin={...cell.p,after:rtl!==right};
      paint();
      if(!drag) return;
      const r=cell.rect, f=frame.getBoundingClientRect();
      lens.replaceChildren();
      const list=currentCells(),i=list.indexOf(cell);
      for(const v of list.slice(Math.max(0,i-5),i+6)) {
        if(!model.compatible(pin,v.p)) continue;
        if(v.p.g===0) lens.append(' ');
        const text=el(lens,'span','',v.ch);
        if(v===cell) text.className=right?'caret-right':'caret-left';
      }
      lens.hidden=false;
      lens.style.left=Math.max(0,Math.min(f.width-172,r.left-f.left-86))+'px';
      lens.style.top=(y-f.top<90?r.bottom-f.top+30:r.top-f.top-78)+'px';
    }
    page.addEventListener('pointerdown',e=>{
      tap=null;
      if(!mode || !e.isPrimary || e.button!==0 || e.target.closest('.manuscript')) {gesture=null;return;}
      gesture={x:e.clientX,y:e.clientY,id:e.pointerId};
      adjusting=false;
      page.setPointerCapture(e.pointerId);
      const g=gesture;
      g.timer=setTimeout(()=>{
        if(gesture===g && !g.moved) {adjusting=true;aim(g.x,g.y,true);}
      },230);
    });
    page.addEventListener('pointermove',e=>{
      if(!gesture || gesture.id!==e.pointerId) return;
      if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>9) gesture.moved=true;
      if(adjusting) aim(e.clientX,e.clientY,true);
    });
    function release(e) {
      // Mobile browsers can redirect a click to a nearby superscript. Use
      // the actual touch point for notes, while leaving direct link taps alone.
      if(!mode && passages.length && e.type==='pointerup' && e.isPrimary && e.pointerType==='touch') {
        const {clientX,clientY}=e;
        tap={clientX,clientY,target:document.elementFromPoint(clientX,clientY)||e.target};
      }
      if(!gesture) return;
      clearTimeout(gesture.timer);
      if(e.type==='pointerup' && (!gesture.moved||adjusting)) aim(e.clientX,e.clientY,false);
      gesture=null;
      lens.hidden=true;
      setTimeout(()=>{if(!gesture) adjusting=false;},50);
    }
    page.addEventListener('pointerup',release);
    page.addEventListener('pointercancel',release);
    page.addEventListener('contextmenu',e=>{if(mode)e.preventDefault();});
    function hitsAt(e) {
      if(e.target.closest('a:not([data-destination]),button')) return [];
      const {clientX:x,clientY:y}=e;
      return passages.filter(({boxes})=>boxes.some(r=>
        x>=r.left && x<=r.right && y>=r.top && y<=r.bottom)).map(({item})=>item);
    }
    page.addEventListener('pointermove',e=>{
      if(!mode && e.pointerType==='mouse' && passages.length)
        page.classList.toggle('over-passage',hitsAt(e).length>0);
    });
    page.addEventListener('click',e=>{
      if(mode&&!e.target.closest('.manuscript')){e.preventDefault();e.stopImmediatePropagation();return;}
      const point=e.detail&&tap?tap:e;
      tap=null;
      if(focus) {focus=null;paint();}
      if(window.getSelection()?.toString()) return;
      const hits=hitsAt(point);
      if(hits.length) {e.preventDefault();e.stopImmediatePropagation();choose(hits);}
    },true);

    function imageSpan() {
      const p=model.point({c:view.c.page},view.n,0);
      return model.selection(p,p);
    }
    function resume() {
      const d=draft();
      if(d.span) actions(d.span);
      else begin(d.movingStart?'left-pin':'end',d.start,null,db.items.get(d.editId));
    }
    function fresh(item=null) {
      if(draft()&&!confirm('Replace the unfinished selection in this book?')) return;
      db.remove('draft');
      begin('start',null,null,item);
    }
    $('bookmark').onclick=()=>view.c.src?bookmark(imageSpan()):begin('bookmark');
    $('pen').onclick=()=>{
      if(!menu.hidden) return hideMenu();
      $('settings').open=false;
      menu.replaceChildren();
      if(draft()) button(menu,'Resume selection',resume,'resume');
      if(view.c.src) button(menu,'Share page',()=>share(imageSpan()),'share');
      else button(menu,'Select passage',()=>fresh(),'pin');
      button(menu,'My notebook',notebook,'book');
      menu.hidden=false;
      $('pen').setAttribute('aria-expanded','true');
    };
    document.addEventListener('pointerdown',e=>{
      if(!e.target.closest('#pen,#pen-menu')) hideMenu();
    });
    document.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||document.querySelector('dialog[open]')) return;
      if(!menu.hidden) {hideMenu();$('pen').focus();}
      else if(mode&&!$('settings').open) $('pin-stop').click();
      else if(focus) {focus=null;paint();}
    });
    function share(span,back) {
      cleanup=studyShare({box:open('Share','share-panel'),span,model,book,el,button,copy,download,notify,back});
    }
    function preview(span,detached=false) {
      if(detached) el(box,'p','warning','The source changed. Reposition this entry to see it in the text.');
      else {
        const a=model.info(span.a);
        el(box,'div','source-name',a.name).dir='auto';
        if(model.pieces(span).some(part=>part.c.scans)) el(box,'p','warning','OCR transcription. Check the original scan before quoting.');
      }
      el(box,'blockquote','excerpt',span.text).dir='rtl';
    }
    function remove(item,span) {
      if(!confirm(item?'Delete this notebook entry?':'Discard this selection?')) return;
      if(item || draft()?.span===span) db.remove(item?.id||'draft');
      if(item && draft()?.editId===item.id) db.remove('draft');
      close();paint();
    }
    function entry(kind,span) {
      return {id:uuid(),kind,span,name:'',note:'',color:null,detached:false};
    }
    function bookmarkContext(span) {
      const p=span.a, list=model.stream(p);
      if(list[p.i].image) return span.text;
      const snippet=list.slice(Math.max(0,p.i-3),p.i+7).map(w=>w.text).join(' ');
      return (p.i>3?'… ':'')+snippet+(p.i+7<list.length?' …':'');
    }
    function bookmark(span,old) {
      const item=old||entry('bookmark',span);
      if(!old||span!==old.span) {
        Object.assign(item,{span,detached:false});
        db.put(item);
        paint();
      }
      open('Bookmark');
      preview(item.detached?span:{...span,text:bookmarkContext(span)},item.detached);
      const input=el(box,'input');
      input.placeholder='Name (optional)';
      input.setAttribute('aria-label','Bookmark name');
      input.dir='auto';input.value=item.name;
      input.oninput=()=>{item.name=input.value;db.put(item);};
      const row=el(box,'div','study-row');
      button(row,'Done',close,'check','primary');
      button(row,'Move',()=>begin('bookmark',null,item.detached?null:span.a,item),'pin');
      button(row,'Delete',()=>remove(item,span),'trash','danger');
    }
    function actions(span,item=null) {
      open('Passage');
      const detached=item?.detached||(!item && draft()?.detached);
      preview(span,detached);
      const palette=el(box,'div','palette');
      const note=el(box,'textarea','personal');
      note.placeholder='Private note · saved automatically';
      note.setAttribute('aria-label','Private note');
      note.dir='auto';
      note.value=item?.note||'';
      note.hidden=!note.value;
      const row=el(box,'div','study-row'),more=el(box,'div','study-row secondary');
      const hint=el(box,'small','save-state');
      hint.role='status';
      function update() {
        for(const b of palette.children) b.setAttribute('aria-pressed',String(!!item?.color&&b.dataset.color===item.color));
        hint.textContent=db.temporary?'Only in this tab. Export a backup.':item?'Saved to My notebook':draft()?.span===span?'Selection saved as a draft':'No highlight or note saved';
        paint();
      }
      function save(nextColor) {
        if(note.value.trim()||nextColor) {
          if(!item) {
            item=entry('passage',span);
            item.detached=!!detached;
            db.remove('draft');
          }
          item.note=note.value;
          item.color=nextColor;
          db.put(item);
        } else if(item) {
          db.remove(item.id);
          item=null;
          if(!draft()) db.put({id:'draft',span,detached:!!detached});
        }
        update();
      }
      if(!detached) {
        button(palette,'Highlight',()=>save(item?.color?null:color),'highlight');
        for(const shade of db.colors) {
          const b=button(palette,'',()=>{
            color=shade;
            try {localStorage.setItem('kovets.color',color);}catch {}
            save(item?.color===shade?null:shade);
          },null,'shade ink-'+shade);
          b.dataset.color=shade;
          b.setAttribute('aria-label',shade+' highlight');
        }
      } else palette.hidden=true;
      note.oninput=()=>save(item?.color||null);
      button(row,'Note',()=>{note.hidden=false;note.focus();note.scrollIntoView({block:'nearest'});},'edit');
      if(!detached) button(row,'Share',()=>share(span,()=>actions(span,item)),'share','primary');
      button(row,'Copy',()=>copy(span.text),'copy');
      button(more,detached?'Reposition':'Edit pins',()=>{
        if(detached) {
          if(item) fresh(item);
          else fresh();
          return;
        }
        open('Edit pins');
        preview(span);
        const tools=el(box,'div','study-row');
        function change(first,current,movingStart=false) {
          if(item && draft()&&!confirm('Replace the unfinished selection?')) return;
          db.put({id:'draft',start:first,editId:item?.id,movingStart});
          begin(movingStart?'left-pin':'end',first,current,item);
        }
        button(tools,'Move start',()=>change({...span.b,after:true},span.a,true),'pin');
        button(tools,'Move end',()=>change(span.a,{...span.b,after:true}),'pin');
      },'pin');
      button(more,'Delete',()=>remove(item,span),'trash','danger');
      update();
    }
    function inspect(item) {
      if(item.kind==='bookmark') bookmark(item.span,item);
      else actions(item.span,item);
    }
    function card(parent,item,edit) {
      const line=el(parent,'div','study-entry');
      const span=item.span;
      const b=button(line,'',()=>{
        if(item.detached||edit) return inspect(item);
        close();focus=item.kind==='bookmark'?{a:span.a,bookmark:true}:span;jump(span.a);paint();
      });
      const heading=item.detached?'Source changed':model.info(span.a).name;
      el(b,'small','',heading).dir='auto';
      const label=item.kind==='bookmark'&&!item.detached?bookmarkContext(span):span.text;
      const text=el(b,'span',item.color?'ink-'+item.color:'',item.name||label);
      text.dir='auto';
      if(item.note) el(b,'small','',item.note).dir='auto';
      if(!edit) button(line,'',()=>inspect(item),item.kind==='bookmark'?'bookmark':'edit').setAttribute('aria-label','Edit entry');
    }
    function choose(items) {
      if(items.length===1) return inspect(items[0]);
      open('Choose an entry');
      items.forEach(item=>card(box,item,true));
    }
    function notebook() {
      open('My notebook');
      const search=el(box,'input');
      search.type='search';search.placeholder='Search this notebook';search.dir='auto';
      search.setAttribute('aria-label','Search this notebook');
      const filters=el(box,'div','filters'),list=el(box,'div','entries');
      const kinds={All:()=>true,Bookmarks:v=>v.kind==='bookmark',Highlights:v=>v.color,Notes:v=>v.note};
      let filter='All';
      function refresh() {
        list.replaceChildren();
        const q=search.value.toLowerCase().trim();
        for(const b of filters.children) b.setAttribute('aria-pressed',String(b.textContent===filter));
        const values=db.list().filter(v=>kinds[filter](v)&&(!q||
          [v.name,v.note,v.kind==='bookmark'&&!v.detached?bookmarkContext(v.span):v.span.text].join(' ').toLowerCase().includes(q)));
        function order(v) {
          const p=v.span.a;
          return v.detached?Infinity:p.c*1e8+model.info(p).order*1000+(p.k?500:0)+p.g;
        }
        values.sort((a,b)=>order(a)-order(b)).forEach(v=>card(list,v));
        if(!values.length) el(list,'p','empty',db.list().length?'No matching entries':'Your bookmarks, highlights and notes will appear here.');
      }
      for(const name in kinds) button(filters,name,()=>{filter=name;refresh();});
      search.oninput=refresh;
      refresh();
      el(box,'small','save-state',db.temporary?'Only in this tab. Export before leaving.':'This book · saved on this browser only');
      const row=el(box,'div','study-row secondary');
      button(row,'Export JSON',()=>download(new Blob([db.backup()],{type:'application/json'}),book+'-notebook.json'));
      const upload=el(box,'input');
      upload.hidden=true;upload.type='file';upload.accept='.json,application/json';
      upload.onchange=async()=>{
        if(!upload.files.length) return;
        try {
          const count=db.merge(await upload.files[0].text());
          paint();refresh();notify(count+' entries added or updated');
        } catch {notify('Choose a valid backup for this book.');}
        upload.value='';
      };
      button(row,'Import JSON',()=>upload.click());
    }
    db.ready.then(()=>{
      loaded=true;
      if(view) $('bookmark').disabled=$('pen').disabled=false;
      paint();
    });
    return {destination:shared?model.destination(shared.a):null,render};
  }
  return {init,get adjusting(){return adjusting;}};
})();
