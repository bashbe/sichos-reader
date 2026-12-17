'use strict';
const shelf=document.querySelector('#shelf');
const guide=document.querySelector('#help');
document.querySelector('#guide').onclick=()=>guide.showModal();
async function showLibrary(){
  const response=await fetch('library.json?v=4');
  if(!response.ok) throw Error('Library unavailable');
  for(const item of await response.json()){
    const entry=document.querySelector('#entry').content.firstElementChild.cloneNode(true);
    entry.href='read.html?book='+encodeURIComponent(item.id);
    entry.querySelector('h2').textContent=item.title;
    entry.querySelector('.edition').textContent=item.edition||'';
    entry.querySelector('.meta').textContent=item.info||'';
    const status=document.createElement('span');
    status.className='availability';
    function availability(){
      const ready=Offline.saved(item.id);
      status.hidden=!ready && navigator.onLine;
      status.textContent=ready?'Available offline':'Download required';
      entry.classList.toggle('unavailable',!ready && !navigator.onLine);
    }
    entry.querySelector('.caption').append(status);
    availability();
    for(const ev of ['online','offline','offline-books-changed','pageshow']) window.addEventListener(ev,availability);
    entry.onclick=event=>{
      if(!entry.classList.contains('unavailable')) return;
      event.preventDefault();
      document.querySelector('#offline-books').click();
    };
    if(item.cover) entry.querySelector('img').src=item.cover;
    else entry.querySelector('.binding').textContent=item.title;
    shelf.append(entry);
  }
}
showLibrary().catch(()=>{shelf.textContent='The library could not be loaded. Please reload this page.';});
