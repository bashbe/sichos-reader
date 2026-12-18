// Use the same word and footnote indices as the reader, independent of Aa.
const fs=require('node:fs'),vm=require('node:vm');
const {Node,DOMParser,parseHTML}=require('linkedom');
const code=fs.readFileSync('reader.js','utf8');
const composer=code.slice(code.indexOf('function createComposer('),code.indexOf('function remember('));
const passages=[];
for (const {id:bookId} of require('../library.json')) {
  const data=require('../books/'+bookId+'.json');
  require('../presentation').prepare(data,bookId,require('../presets.json'));
  for (const c of data.chapters.filter(c=>c.sections)) {
    c.offsets??=[[c.page,0]];
    c.notes??=[];
    c.sections.forEach((s,i)=>s.ordinal=i+1);
    const {document}=parseHTML('<html><body></body></html>');
    const engine=vm.runInNewContext(composer+';createComposer(c)',{
      c,bookId,document,Node,DOMParser,NodeFilter:{SHOW_TEXT:4},
      ReaderRoutes:{link:(book,{p})=>'read.html?book='+book+'&p='+p}
    });
    function add(words,key,offsets) {
      const plain=words.map(w=>w.html.replace(/<sup\b[^>]*>.*?<\/sup>/g,'').replace(/<[^>]+>/g,'')
        .replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim().replace(/\s+/g,'\u00a0'));
      for(let i=0;i<words.length;) {
        let end=Math.min(i+65,words.length);
        for(let j=i+26;j<end;j++) if(words[j].paragraphEnd){end=j+1;break;}
        const text=plain.slice(i,end).join(' ');
        const page=words[i].printedPage || engine.notePage(key) || c.page;
        const leafBreaks=[];
        for(let j=i+1;j<end;j++) if(words[j].printedPage!==words[j-1].printedPage) {
          leafBreaks.push([j-i,words[j].printedPage]);
        }
        if (/[א-ת]/.test(text)) passages.push([bookId,c.page,key,i,page,text,
          offsets?.slice(i,end) ?? null,leafBreaks]);
        i=end<words.length && !words[end-1].paragraphEnd ? end-10 : end;
      }
    }
    add(engine.words,null);
    for(const [key,tokens] of engine.notes) {
      // Read the main note and each nested note in their printed order.
      // Several opening words of a child can share the same page anchor.
      const groups=new Map();
      function collect(token,i) {
        const name=token.subkey || key;
        if(!groups.has(name)) groups.set(name,{words:[],offsets:[]});
        groups.get(name).words.push(token);
        groups.get(name).offsets.push(i);
      }
      tokens.forEach((token,i)=>{
        collect(token,i);
        token.childOpening?.forEach(child=>collect(child,i));
      });
      for(const {words,offsets} of groups.values()) add(words,key,groups.size>1?offsets:null);
    }
  }
}
const {features,norm}=require('../semantic');
const rows=passages.map(p=>p[5].split(' ').flatMap(t=>features(norm(t))));
process.stdout.write(JSON.stringify({passages,rows}));
