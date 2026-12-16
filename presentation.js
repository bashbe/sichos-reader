'use strict';

// Only the renderer owns selectors. Books address these roles by name.
const Presentation = (() => {
  const targets = {
    "yiddishText": "& .body.yiddish,& .notes.yiddish",
    "yiddishOpening": "& .body.yiddish .opening-line,& .notes.yiddish .opening-line",
    "yiddishEmphasis": "&.paper .yiddish .lightface,& .yiddish .sicha-source",
    "source": "& .yiddish .sicha-source",
    "yiddishTitle": "& .body.yiddish .book-heading.main",
    "yiddishCall": "& .yiddish sup",
    "title": "& .body .book-heading.main",
    "subtitle": "& .body .book-heading.secondary",
    "caption": "& .body .book-heading.caption",
    "consecutiveTitles": "& .body p.book-heading+.book-heading",
    "unreviewed": "& .body p.book-heading.unreviewed",
    "divider": "& .body p.book-heading.divider",
    "sichaParagraph": "& .body.sicha p+p",
    "forewordOpening": "& .body.foreword p.opening-line:first-child",
    "forewordImprint": "& .body.foreword .imprint",
    "heiligCall": "& .body.heilig sup",
    "heiligTitle": "& .body.heilig .book-heading.main",
    "afterHeiligHeading": "& .body.heilig .book-heading+p:not(.book-heading)",
    "narrowTitle": "& .body.narrow .book-heading.main",
    "maamarParagraph": "& .body.maamar p+p",
    "paragraphEnd": ".justified & .body.maamar p:not(.book-heading,.continued)",
    "maamarUnreviewed": "& .body.maamar p.book-heading.unreviewed",
    "afterUnreviewed": "& .body.maamar .unreviewed+p",
    "emphasis": "&.paper :is(.body,.notes) .lightface",
    "glossRule": "& .notes .gloss+.note:not(.gloss)::before",
    "glossaryOpening": "& .notes .gloss .opening-line",
    "noteCall": "& .notes sup",
    "noteLink": "& .notes sup a",
    "faces": "&.paper",
    "running": "& #running .sicha-title",
    "centeredStars": "&.paper .stars",
    "maamarHeading": "& .body.maamar .book-heading",
    "maamarSubtitle": "& .body.maamar .secondary",
    "afterMaamarHeading": "& .body.maamar .book-heading+p:not(.book-heading)",
    "seifLabel": "& .body.maamar .seif-label, & .body.maamar .opening-line [data-seif]:has(+b)",
    "maamarCall": "& .body.maamar sup",
    "centeredEnd": ".justified & .body.maamar p:not(.continued)",
    "headingCall": "& .body.maamar .book-heading sup",
    "prefaceParagraph": "& .body.foreword p+p",
    "prefaceTitle": "& .body.foreword .book-heading.main",
    "prefaceSubtitle": "& .body.foreword p.book-heading.secondary",
    "prefaceEmphasis": "& .body.foreword p:not(.imprint) .lightface",
    "prefaceImprint": "& .body.foreword p.imprint",
    "synopsis": "& .body.synopsis",
    "synopsisTitle": "& .synopsis .book-heading.main",
    "synopsisParagraph": "& .synopsis p",
    "synopsisOpening": "& .synopsis .opening-line",
    "abstractTitle": "& .synopsis .abstract-title",
    "abstractBold": "& .synopsis .abstract-title b",
    "folio": "& .synopsis .folio",
    "summaryHeader": "& #running .summary-heading",
    "letterParagraph": "& :is(.letter,.telegram,.talk) p+p",
    "letterBlocks": "& :is(.letter,.telegram,.talk) :is(.address,.signature,.stars,.dateline)",
    "address": "& .address",
    "signature": "& .signature",
    "stars": "& .stars",
    "annotation": "&.paper .body :is(.annotation,.editor-note)",
    "annotationContinuation": "&.paper .body :is(.annotation,.editor-note):not(.opening-line)",
    "annotationRule": "&.paper .body :is(.editor-note,.annotation):first-child::before, &.paper .body p:not(.annotation)+.annotation::before, &.paper .body p+.editor-note::before",
    "afterAnnotation": "&.paper .body .annotation+p:not(.annotation,.editor-note)",
    "letterHeading": "& .body.letter p.book-heading",
    "translation": "& .letter p.translation",
    "letterGloss": "& .notes.letter .gloss",
    "letterGlossOpening": "& .notes.letter .gloss .opening-line",
    "letterText": "&.paper .letter",
    "letterEmphasis": "&.paper .letter .lightface",
    "translationFace": "&.paper .letter .translation",
    "signatureBold": "& .letter .signature b",
    "firstLetterTitle": "& .body.letter .book-heading:first-child",
    "laterLetterTitle": "& .body.letter .book-heading+.book-heading",
    "telegramAnnotation": "& .telegram .annotation",
    "telegramEditor": "& .telegram .editor-note b",
    "talkText": "& .talk",
    "talkEmphasis": "&.paper .talk .lightface",
    "talkOpening": "& .talk .opening-line",
    "sheet": "& .text-sheet",
    "index": "& .text-sheet.index",
    "indexEntry": "& .text-sheet.index .entry span",
    "indexYear": "& .text-sheet.index .year",
    "indexFolio": "& .text-sheet.index bdi:dir(ltr)",
    "seal": "& .text-sheet.index .seal",
    "dividerTitle": "& .text-sheet.divider .title",
    "vilnaText": "&.paper :is(.foreword,.transcript)",
    "openingParagraph": "& .body.foreword p+p",
    "date": "& .body.foreword .dateline",
    "openingTitle": "& .body.foreword .book-heading.main",
    "openingSignature": "& .body.foreword .signature",
    "imprint": "& .body.foreword p.imprint",
    "transcriptParagraph": "& .body.transcript p.opening-line",
    "transcriptOpening": "& .body.transcript p.opening-line>b:first-child",
    "transcriptCall": "&.paper .transcript sup",
    "transcriptTitle": "& .body.transcript .book-heading",
    "transcriptSubtitle": "& .body.transcript .book-heading.secondary",
    "tanya": "& .body.tanya",
    "tanyaHeading": "& .body.tanya .book-heading",
    "tanyaSubtitle": "& .body.tanya .book-heading.secondary",
    "tanyaOpening": "& .body.tanya .opening-line",
    "tanyaBold": "& .body.tanya b",
    "tanyaTitleBold": "& .body.tanya .book-heading b",
    "studyText": "&.paper :is(.commentary,.study)",
    "studyHeading": "& .body:is(.commentary,.study) .book-heading",
    "studyParagraph": "& .body:is(.study,.commentary) p+p",
    "studyOpening": "& .body:is(.study,.commentary) .opening-line",
    "studyCall": "&.paper :is(.commentary,.study) sup",
    "studySubtitle": "& .body.study .book-heading.secondary",
    "studyStars": "& .body.study .stars",
    "quotation": "&.paper .body.commentary .lightface",
    "commentaryTitle": "& .body.commentary .book-heading.main",
    "archiveText": "&.paper .archive",
    "archiveCall": "&.paper .archive sup",
    "archiveOpening": "& .body.archive .opening-line",
    "archiveTitle": "& .body.archive .book-heading",
    "archiveSubtitle": "& .body.archive .book-heading.secondary",
    "archiveNote": "& .body.archive p.source-note",
    "archiveRule": "& .body.archive p:not(.source-note)+.source-note",
    "manuscriptPair": "& .manuscript-pair",
    "manuscript": "& .manuscript",
    "handwriting": "& .manuscript img",
    "manuscriptItem": "& .body.archive .manuscript-pair p",
    "manuscriptKey": "& .manuscript-pair .source-key",
    "paragraph": "& .body p+p",
    "bold": "& .body b",
    "bodyCall": "& .body sup",
    "noteSeparator": "& .notes::before",
    "noteParagraph": "& .notes p+p",
    "ornament": "& .end-mark",
    "indexHeading": "& .text-sheet.index .title",
    "leader": "& .text-sheet.index i::before",
    "folioNumber": "& .text-sheet.index bdi"
  };

  const kinds = 'sicha maamar heilig yiddish foreword narrow synopsis telegram letter talk transcript commentary study tanya archive index divider image'.split(' ');
  const fontFiles = {standard:null, lahak:'bosi.css', study:'iyun.css'};
  const object = properties => ({type:'object',properties,additionalProperties:false});
  const bool = {type:'boolean'};
  const choice = (...values) => ({enum:values});
  const number = (minimum,maximum) => ({type:'number',minimum,maximum});
  const fraction = number(0,1);
  const steps = {type:'integer',minimum:0,maximum:30};
  const typography = {
    font:{type:'string',pattern:'^[a-zA-Z0-9][a-zA-Z0-9 -]*$'},
    lineHeight:number(.5,4), indent:number(0,10),
    alignment:choice('justify','right','left','center'),
    lastLine:choice('justify','right','left','center','start')
  };
  const properties = `
    --fronk --hadassah --narksim --study --vilna
    align-items aspect-ratio border-block-start border-top color content cursor direction
    display float font font-family font-size font-style font-weight gap grid-template-columns
    height letter-spacing line-height margin margin-block margin-block-start margin-bottom
    margin-inline margin-inline-end margin-inline-start margin-right margin-top min-width
    mix-blend-mode overflow-wrap padding padding-block padding-block-start padding-inline
    padding-inline-start padding-top position text-align text-align-last text-decoration
    text-indent text-underline-offset text-wrap top vertical-align width word-spacing
  `.trim().split(/\s+/);
  const declarations = {
    type:'object',propertyNames:choice(...properties),
    additionalProperties:{type:'string',pattern:'^[^{};@!\\\\]+$'}
  };
  const schema = {
    ...object({
      kind:choice(...kinds),fontSet:choice(...Object.keys(fontFiles)),
      body:object({...typography,scale:number(.1,4)}),
      footnotes:object({...typography,layout:choice('inline','block'),ratio:number(.1,2),
        glosses:choice('none','letters','letters-and-stars'),nestedCalls:bool,shortStars:bool}),
      headings:object({starDivider:bool,caption:bool,seifLabel:bool}),
      openingWord:object({scale:number(.5,4),verticalOffset:number(-2,2),gap:number(0,4),
        lineHeight:number(.5,4),containFloat:bool}),
      header:object({hideOnOpening:bool}),
      image:object({crop:bool,center:bool}),
      pagination:object({ornament:bool,avoidOrphanAfterCall:bool,keepSignature:bool,keepTitles:bool,
        carryBodyShare:fraction,largeNoteShare:fraction,shortLine:fraction,
        growShortLine:fraction,justifyContinuation:fraction,
        shrinkSteps:steps,growSteps:steps,leadingSteps:steps}),
      styles:{type:'object',propertyNames:choice(...Object.keys(targets)),additionalProperties:declarations}
    }),
    required:['kind']
  };

  // The runtime uses only this small subset of JSON Schema. The same schema is
  // exported for editors and offline checks, without a browser dependency.
  function check(value, rule, path) {
    function invalid(reason) { throw Error(path+': '+reason); }
    if (rule.enum) {
      if (!rule.enum.includes(value)) invalid('unsupported value '+value);
    } else if (rule.type==='object') {
      if (!value || Array.isArray(value) || typeof value!=='object') invalid('expected object');
      for (const key of rule.required || []) if (!Object.hasOwn(value,key)) invalid('missing '+key);
      for (const [key,v] of Object.entries(value)) {
        if (rule.propertyNames) check(key,rule.propertyNames,path);
        const child=rule.properties && Object.hasOwn(rule.properties,key) ? rule.properties[key] : rule.additionalProperties;
        if (!child) invalid('unknown field '+key);
        check(v,child,path+'.'+key);
      }
    } else {
      if (rule.type==='integer' ? !Number.isInteger(value) : typeof value!==rule.type)
        invalid('expected '+rule.type);
      if (value<rule.minimum || value>rule.maximum) invalid('out of range');
      if (rule.pattern && !new RegExp(rule.pattern).test(value)) invalid('invalid value');
    }
  }

  function merge(a,b) {
    const result={...a};
    for (const [key,value] of Object.entries(b)) {
      if (['__proto__','constructor','prototype'].includes(key)) throw Error('Invalid field '+key);
      result[key]=value && typeof value==='object' && !Array.isArray(value)
        ? merge(a[key] || {},value) : value;
    }
    return result;
  }

  function registry(catalog) {
    if (catalog.version!==1) throw Error('Unsupported preset catalog');
    const resolved=new Map(), pending=new Set();
    function get(name) {
      if (typeof name!=='string' || !Object.hasOwn(catalog.presets,name)) throw Error('Unknown preset '+name);
      if (resolved.has(name)) return resolved.get(name);
      if (pending.has(name)) throw Error('Circular preset '+name);
      pending.add(name);
      const {extends:parent,...fields}=catalog.presets[name];
      const rules=merge(parent===undefined ? {} : get(parent),fields);
      check(rules,schema,name);
      resolved.set(name,rules);
      pending.delete(name);
      return rules;
    }
    Object.keys(catalog.presets).forEach(get);
    const base=get('standard');
    for (const group of ['body','footnotes','pagination','header']) {
      if (!base[group]) throw Error('Missing standard group '+group);
    }
    return get;
  }

  // Isolate the original edition/page table here. Modern records never use it.
  function legacy(c,id,catalog,get) {
    const kind=c.src?'image':c.sheet?.layout || c.style || 'sicha';
    const table=catalog.legacy || {styles:{},pages:{}};
    const name=table.pages[id]?.[c.page] ?? table.styles[id]?.[kind];
    const base=name ? get(name) : {...get('standard'),kind:kinds.includes(kind)?kind:'sicha'};
    const overrides={footnotes:{layout:c.inline?'inline':'block'}};
    if (c.src) overrides.image={crop:!!c.cover};
    return merge(base,overrides);
  }

  function prepare(data,id,catalog) {
    if (!data.chapters?.length) throw Error('Empty book');
    if (data.presentationVersion!==undefined && data.presentationVersion!==1)
      throw Error('Unsupported presentation version');
    const get=registry(catalog);
    const formats=new Map();
    for (const c of data.chapters) {
      const preset=Object.hasOwn(c,'preset'), local=Object.hasOwn(c,'presentation');
      if ((preset && local) || (data.presentationVersion===1 && !preset && !local)) throw Error('Choose either preset or presentation');
      if ((preset || local) && ['style','inline','cover'].some(key=>Object.hasOwn(c,key)))
        throw Error('Mixed presentation formats at '+c.page);
      const input=preset ? get(c.preset) : local ? c.presentation : legacy(c,id,catalog,get);
      if (local) check(input,schema,'Chapter '+c.page);
      const rules=merge(get('standard'),input);
      check(rules,schema,'Resolved chapter '+c.page);
      const fixed=c.src?'image':c.sheet?.layout;
      if (fixed ? rules.kind!==fixed : ['image','index','divider'].includes(rules.kind))
        throw Error('Incompatible chapter content at '+c.page);
      if (rules.openingWord && rules.kind!=='maamar') throw Error('Opening word requires a maamar');
      if (rules.image && rules.kind!=='image') throw Error('Image rules require a facsimile');
      if (rules.pagination.leadingSteps<rules.pagination.growSteps)
        throw Error('Leading limit below growth limit at '+c.page);
      const signature=JSON.stringify(rules);
      if (!formats.has(signature)) formats.set(signature,{key:'p'+formats.size,rules});
      c.format=formats.get(signature);
    }
    return [...formats.values()];
  }

  function stylesheet({key,rules:r}) {
    const paper='[data-format="'+key+'"]';
    const header='[data-header="'+key+'"]';
    const css=[];
    const add=(selector,values)=>{
      const fields=[];
      for (const [name,value] of Object.entries(values)) {
        if (/url\s*\(|\/\*/i.test(value) || (typeof CSS!=='undefined' && !CSS.supports(name,value)))
          throw Error('Unsupported declaration '+name+': '+value);
        fields.push(name+':'+value);
      }
      css.push(selector+'{'+fields.join(';')+'}');
    };
    add(paper+'.paper',{'--section-scale':r.body.scale,'--note-ratio':r.footnotes.ratio});
    for (const [role,properties] of Object.entries(r.styles || {})) {
      const scope=targets[role].includes('#running') ? header : paper;
      add(targets[role].replaceAll('&',scope),properties);
    }
    for (const [cls,block] of [['body',r.body],['notes',r.footnotes]]) {
      const selector=paper+' .'+cls;
      const values={'line-height':'calc('+block.lineHeight+' * var(--leading,1))'};
      if (block.font) values['font-family']='"'+block.font+'",serif';
      if (block.alignment) values['text-align']=block.alignment;
      if (block.lastLine) values['text-align-last']=block.lastLine;
      add(selector,values);
      if (block.indent!==undefined) add('.paper'+selector+' .opening-line',{'text-indent':block.indent+'em'});
    }
    if (r.openingWord) {
      const w=r.openingWord;
      const line=paper+' .body.maamar .opening-line';
      const word={};
      if (w.scale!==undefined) word['--opening-size']=w.scale+'em';
      if (w.lineHeight!==undefined) word['--opening-height']=w.lineHeight;
      if (w.containFloat) word.display='flow-root';
      add(line,word);
      const spacing={};
      if (w.verticalOffset!==undefined) spacing.top=w.verticalOffset+'em';
      if (w.gap!==undefined) spacing['margin-inline-end']=w.gap+'em';
      add(line+' :is(b:first-child,.seif-label+b,[data-seif]+b)',spacing);
    }
    return css.join('\n');
  }

  async function install(data, id, catalog) {
    const formats=prepare(data,id,catalog);
    const sheet=formats.map(stylesheet).join('\n');
    const files=new Set(formats.map(({rules})=>fontFiles[rules.fontSet]).filter(Boolean));
    await Promise.all([...files].map(file=>new Promise((resolve,reject)=>{
      const link=document.createElement('link');
      link.rel='stylesheet';
      link.href=file+'?v=4';
      link.onload=resolve;
      link.onerror=()=>{link.remove();reject(Error('Font stylesheet unavailable: '+file));};
      document.head.append(link);
    })));
    const style=document.createElement('style');
    style.textContent=sheet;
    document.head.append(style);
    // Layout counts are only hints. Invalidate them on any resolved rule change.
    let hash=0;
    for (const c of JSON.stringify([formats,data.chapters.map(c=>c.format.key)]))
      hash=(Math.imul(hash,31)+c.charCodeAt(0))|0;
    data.formatKey=hash.toString(36);
  }

  return {schema,registry,prepare,stylesheet,install};
})();
if (typeof module!=='undefined') module.exports=Presentation;
