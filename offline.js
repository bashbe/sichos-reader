'use strict';
const Offline=(()=>{
  const prefix='sichos.offline.';
  const saved=id=>{try{return !!localStorage.getItem(prefix+id);}catch{return false;}};
  const supports=window.isSecureContext && 'serviceWorker' in navigator && 'caches' in window;
  let registration;
  function enable(){
    if(!supports) return Promise.reject(Error('Offline storage is unavailable in this browser.'));
    registration??=navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>Promise.race([
      navigator.serviceWorker.ready,
      new Promise((_,reject)=>setTimeout(()=>reject(Error('Could not activate offline reading.')),15000))
    ])).catch(error=>{registration=null;throw error;});
    return registration;
  }
  async function download(id,files,report) {
    await enable();
    const name=prefix+id;
    const cache=await caches.open(name);
    let count=0;
    try {
      // Keep incomplete downloads out of the service worker's lookup list.
      const queue=files.slice();
      let failure;
      async function fetchNext() {
        while(queue.length && !failure) {
          const path=queue.shift();
          try {
            const response=await fetch(path,{cache:'reload'});
            if(!response.ok || (!path.endsWith('.html') && response.headers.get('Content-Type')?.includes('text/html')))
              throw Error('Could not download '+path);
            // Static hosts may redirect read.html to /read. Do not replay a
            // redirected response when handling an offline navigation.
            const headers=new Headers(response.headers);
            headers.delete('content-encoding');
            headers.delete('content-length');
            headers.delete('vary');
            await cache.put(path,new Response(await response.blob(),{headers}));
            report(++count,files.length);
          } catch(e) {failure=e;}
        }
      }
      await Promise.all(Array.from({length:4},fetchNext));
      if(failure) throw failure;
      await cache.put('./offline-ready',new Response('ready'));
      localStorage.setItem(name,'ready');
    } catch (e) {
      await caches.delete(name);
      throw e;
    }
  }
  async function show(box,catalog) {
    const info=document.createElement('p');
    box.append(info);
    info.textContent='Each download includes the reader, search, fonts, scans and original PDF. Open this site in the same browser to read offline.';
    if(!supports) {
      info.textContent='Open this site in a browser with offline storage enabled.';
      return;
    }
    try {
      const [books,manifest,names]=await Promise.all([catalog,fetch('offline-assets.json').then(r=>r.json()),caches.keys()]);
      if(!info.isConnected) return;
      for(const b of books) {
        const name=prefix+b.id, entry=manifest.books[b.id];
        const row=document.createElement('div');
        row.className='download-row';
        row.innerHTML='<div><strong></strong><small role="status"></small><progress hidden></progress></div><button></button>';
        row.querySelector('strong').textContent=b.title;
        const status=row.querySelector('small'), button=row.querySelector('button'), progress=row.querySelector('progress');
        const size=(entry.bytes/1e6).toFixed(1)+' MB';
        function state(ready) {
          button.className=ready?'':'primary';
          button.textContent=ready?'Remove':'Download';
          button.setAttribute('aria-label',button.textContent+' '+b.title);
          status.textContent=(ready?'Available offline · ':'')+size;
          progress.hidden=true;
          button.disabled=false;
        }
        let ready=names.includes(name) && !!(await caches.match('./offline-ready',{cacheName:name}));
        if(!ready && saved(b.id)) localStorage.removeItem(name);
        state(ready);
        button.onclick=async()=>{
          button.disabled=true;
          try {
            if(ready) {
              await caches.delete(name);
              localStorage.removeItem(name);
            } else {
              progress.hidden=false;
              button.textContent='Saving…';
              await download(b.id,[...manifest.shared,...entry.files],(n,total)=>{
                progress.max=total;progress.value=n;
                status.textContent='Saving '+Math.round(n/total*100)+'%';
              });
            }
            ready=!ready;
            window.dispatchEvent(new Event('offline-books-changed'));
            state(ready);
          } catch(e) {
            state(ready);
            status.textContent=e.name==='QuotaExceededError'?'Not enough storage. Free some space and retry.':
              'Could not save changes. Check your connection and storage settings.';
          }
        };
        box.append(row);
      }
    } catch { info.textContent='Reconnect to manage offline books.'; }
  }
  if(supports && navigator.onLine) enable().catch(()=>{});
  return {saved,show};
})();
