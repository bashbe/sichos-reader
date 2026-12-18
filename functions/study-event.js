import books from '../library.json';

const published=new Set(books.filter(b=>b.published!==false).map(b=>b.id));
const origin='https://kovets-reader.pages.dev';
const events=new Set(['open','study','minute','probe']);

// This endpoint only accepts fixed counters. No reader identifier, page,
// search, annotation, IP address or request body is written to the dataset.
export function onRequest({request,env}) {
  const reply=status=>new Response(null,{status,headers:{'Cache-Control':'no-store'}});
  if(request.method!=='POST') return reply(405);
  const h=request.headers;
  if(new URL(request.url).origin!==origin || h.get('Origin')!==origin) return reply(403);
  const book=h.get('X-Book'), event=h.get('X-Event');
  if(!published.has(book)||!events.has(event)||Number(h.get('Content-Length'))>0) return reply(400);
  if(!env.STUDY) return reply(503);
  env.STUDY.writeDataPoint({indexes:[book],blobs:[book,event]});
  return reply(204);
}
