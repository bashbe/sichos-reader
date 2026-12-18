'use strict';

function startStudyMetrics(book) {
  if(location.origin!=='https://kovets-reader.pages.dev'||navigator.globalPrivacyControl||
     navigator.doNotTrack==='1'||navigator.webdriver) return;
  function count(event) {
    fetch('/study-event',{
      method:'POST',headers:{'X-Book':book,'X-Event':event},
      credentials:'omit',referrerPolicy:'no-referrer',keepalive:true
    }).catch(()=>{});
  }
  let opened=false,minutes=0,elapsed=0,previous=performance.now(),active=previous;
  function tick() {
    const now=performance.now(),delta=now-previous;
    previous=now;
    if(document.visibilityState!=='visible'||document.getElementById('state').hidden===false) return;
    if(!opened) {opened=true;count('open');}
    // Avoid counting suspended tabs, covers, open menus and long idle periods.
    if(delta>15000||now-active>300000||document.body.classList.contains('facsimile')||
      document.querySelector('dialog[open],#settings[open]')) return;
    elapsed+=delta;
    if(elapsed>=60000) {
      elapsed-=60000;
      count(++minutes===1?'study':'minute');
    }
  }
  function resume() {previous=active=performance.now();}
  document.addEventListener('visibilitychange',resume);
  for(const name of ['pointerdown','keydown']) {
    document.addEventListener(name,()=>{active=performance.now();},{passive:true});
  }
  tick();
  setInterval(tick,5000);
}
