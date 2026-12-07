import {readFileSync} from 'node:fs';

const index=JSON.parse(readFileSync(new URL('../public/openscore.json',import.meta.url),'utf8'));
const paths=new Set(index.entries.map(entry=>entry.path));

export default async function score(request,response){
 if(request.method!=='GET'){response.statusCode=405;response.end('Use GET');return}
 const path=new URL(request.url,'https://chorus-room.local').searchParams.get('path');
 if(!paths.has(path)){response.statusCode=404;response.end('Score not in catalog');return}
 try{
  const url='https://raw.githubusercontent.com/OpenScore/Lieder/'+index.revision+'/'+path.split('/').map(encodeURIComponent).join('/');
  const result=await fetch(url,{signal:AbortSignal.timeout(15000)});
  if(!result.ok)throw Error('Source unavailable');
  const bytes=Buffer.from(await result.arrayBuffer());
  if(bytes.length>2_000_000)throw Error('Score exceeds size limit');
  response.setHeader('Content-Type','application/vnd.recordare.musicxml');
  response.setHeader('Cache-Control','public, max-age=86400, s-maxage=604800');
  response.end(bytes);
 }catch{
  response.statusCode=502;response.end('The score source is unavailable. Please try again.');
 }
}
