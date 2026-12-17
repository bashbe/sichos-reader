'use strict';
// Only public static files explicitly selected in Offline reading are served.
// Keep the network authoritative whenever available, including after updates.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
const base=new URL(self.registration.scope);
async function offlineResponse(request,path) {
  if(!path || path==='index') path='index.html';
  if(path==='read') path='read.html';
  const key=new URL(path,base);
  const names=(await caches.keys()).filter(n=>n.startsWith('sichos.offline.')).reverse();
  for(const name of names) {
    const cache=await caches.open(name);
    if(!await cache.match(new URL('offline-ready',base))) continue;
    const response=await cache.match(key);
    if(!response) continue;
    const range=request.headers.get('range')?.match(/^bytes=(\d+)-(\d*)$/);
    if(!range) return response;
    const blob=await response.blob();
    const start=Number(range[1]),end=Math.min(range[2]?Number(range[2]):blob.size-1,blob.size-1);
    const headers=new Headers(response.headers);
    if(start>end) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
    headers.set('Content-Range','bytes '+start+'-'+end+'/'+blob.size);
    headers.set('Content-Length',String(end-start+1));
    return new Response(blob.slice(start,end+1),{status:206,headers});
  }
  return Response.error();
}
self.addEventListener('fetch',event=>{
  const request=event.request, url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==base.origin||!url.pathname.startsWith(base.pathname)) return;
  const path=url.pathname.slice(base.pathname.length);
  if(!/^(?:$|index(?:\.html)?|read(?:\.html)?|[\w-]+\.(?:css|js|json|svg)|(?:fonts|books)\/)/.test(path)) return;
  if(request.cache==='reload' && request.mode!=='navigate') return;
  event.respondWith(fetch(request).catch(()=>offlineResponse(request,path)));
});
