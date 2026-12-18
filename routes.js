'use strict';

// Public builds give each book a stable path. Local checkouts can still
// serve the reader from an ordinary static server without URL rewrites.
window.ReaderRoutes=(()=>{
  const paths=JSON.parse(document.currentScript.dataset.paths);
  const old=new URL(location.href);
  const slug=old.pathname.split('/').pop().replace(/\.html$/,'');
  const current=Object.keys(paths).find(id=>paths[id]===slug);
  const book=current||old.searchParams.get('book');
  function link(id,params={}) {
    const query=new URLSearchParams(params);
    const path=Object.hasOwn(paths,id)?paths[id]:'read.html';
    if(path==='read.html') query.set('book',id);
    else query.delete('book');
    return path+(query.toString()?'?'+query:'');
  }
  // Normalize old links before analytics initializes, preserving search
  // offsets, chapter links, quotation fragments and saved history state.
  if((slug==='read'||current) && book && Object.hasOwn(paths,book)) {
    const url=new URL(link(book,old.searchParams),old);
    url.hash=old.hash;
    if(url.href!==old.href) history.replaceState(history.state,'',url);
  }
  return {book,link};
})();
