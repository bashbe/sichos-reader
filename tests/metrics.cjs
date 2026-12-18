'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('study-metrics.js','utf8');
const origin='https://kovets-reader.pages.dev';
function run({site=origin,privacy=false}={}) {
  const events=[],listeners={};
  let timer,time=0;
  const state={hidden:true};
  const document={
    visibilityState:'visible',body:{classList:new Set(['facsimile'])},
    querySelector:()=>null,getElementById:()=>state,
    addEventListener:(name,fn)=>listeners[name]=fn
  };
  document.body.classList.contains=Set.prototype.has;
  const ctx={
    document,location:{origin:site},navigator:{globalPrivacyControl:privacy},
    performance:{now:()=>time},setInterval:fn=>timer=fn,
    fetch:(path,opts)=>{
      assert.equal(path,'/study-event');
      assert.equal(opts.referrerPolicy,'no-referrer');
      assert.equal(opts.credentials,'omit');
      assert.equal(opts.body,undefined);
      assert.deepEqual(Object.keys(opts.headers).sort(),['X-Book','X-Event']);
      events.push(opts.headers['X-Event']);
      return Promise.reject(Error('offline'));
    }
  };
  vm.runInNewContext(source+";startStudyMetrics('iyun')",ctx);
  return {events,document,state,listeners,advance(seconds){
    for(let i=0;i<seconds;i+=5){time+=5000;timer?.();}
  }};
}
assert.deepEqual(run({site:'http://localhost'}).events,[]);
assert.deepEqual(run({privacy:true}).events,[]);
const t=run();
t.advance(90);
assert.deepEqual(t.events,['open']);
t.document.body.classList.clear();
t.advance(30);
t.document.visibilityState='hidden';
t.listeners.visibilitychange();
t.advance(600);
t.document.visibilityState='visible';
t.listeners.visibilitychange();
t.advance(25);
assert.deepEqual(t.events,['open']);
t.advance(5);
assert.deepEqual(t.events,['open','study']);
t.advance(600);
assert.equal(t.events.length,6);
t.listeners.pointerdown();
t.advance(60);
assert.equal(t.events.at(-1),'minute');
assert.equal(t.events.length,7);
assert.equal(t.events.filter(e=>e==='study').length,1);

const endpoint=fs.readFileSync('functions/study-event.js','utf8')
  .replace("import books from '../library.json';",'').replace('export function','function');
const handler=vm.runInNewContext(endpoint+';onRequest',{books:require('../library.json'),URL,Response});
const writes=[];
function post(book,event,site=origin,method='POST',enabled=true) {
  const request=new Request(origin+'/study-event',{method,headers:{Origin:site,'X-Book':book,'X-Event':event}});
  const env=enabled?{STUDY:{writeDataPoint:data=>writes.push(data)}}:{};
  return handler({request,env}).status;
}
assert.equal(post('chanukah','open'),400);
assert.equal(post('teves','private text'),400);
assert.equal(post('teves','open','https://other.invalid'),403);
assert.equal(post('teves','open',origin,'GET'),405);
assert.equal(post('teves','open',origin,'POST',false),503);
assert.equal(post('teves','study'),204);
assert.deepEqual(JSON.parse(JSON.stringify(writes)),[{indexes:['teves'],blobs:['teves','study']}]);
console.log('Study minutes, visibility, inactivity, privacy and allowed counters passed.');
