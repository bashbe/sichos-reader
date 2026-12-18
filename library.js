'use strict';
const shelf=document.querySelector('#shelf');
const guide=document.querySelector('#help');
document.querySelector('#guide').onclick=()=>guide.showModal();
async function showLibrary(){
  const response=await fetch('library.json?v=7');
  if(!response.ok) throw Error('Library unavailable');
  for(const item of await response.json()){
    const entry=document.querySelector('#entry').content.firstElementChild.cloneNode(true);
    entry.href='read.html?book='+encodeURIComponent(item.id);
    const heading=entry.querySelector('h2');
    const title=item.coverTitle || {main:item.title};
    if(item.coverTitle) heading.lang='he';
    if(item.coverFont) heading.style.setProperty('--cover-font',item.coverFont);
    for(const part of ['above','main','below']){
      if(!title[part]) continue;
      const line=document.createElement(part==='main'?'strong':'span');
      line.textContent=title[part];
      heading.append(line);
    }
    if(item.binding) entry.style.setProperty('--binding',item.binding);
    if(item.cover) entry.querySelector('img').src=item.cover;
    else entry.querySelector('.cover').remove();
    shelf.append(entry);
  }
}
showLibrary().catch(()=>{shelf.textContent='The library could not be loaded. Please reload this page.';});
