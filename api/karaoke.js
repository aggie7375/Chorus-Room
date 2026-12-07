import {readFileSync} from 'node:fs';

const index=JSON.parse(readFileSync(new URL('../public/karaoke/index.json',import.meta.url),'utf8'));
const editions=new Map(index.entries.map(entry=>[entry.id,entry]));

export default async function score(request,response){
 if(request.method!=='GET'){response.statusCode=405;response.end('Use GET');return}
 const id=new URL(request.url,'https://chorus-room.local').searchParams.get('id');
 if(!editions.has(id)){response.statusCode=404;response.end('Score not in catalog');return}
 try{
  const url=editions.get(id).source;
  const result=await fetch(url,{signal:AbortSignal.timeout(15000)});
  if(!result.ok)throw Error('Source unavailable');
  const bytes=Buffer.from(await result.arrayBuffer());
  if(bytes.length>2_000_000)throw Error('Score exceeds size limit');
  response.setHeader('Content-Type','text/plain; charset=utf-8');
  response.setHeader('Cache-Control','private, max-age=3600');
  response.end(bytes);
 }catch{
  response.statusCode=502;response.end('The score source is unavailable. Please try again.');
 }
}
