import type {Body,WrittenScore,WrittenPart} from './library';
export type Render={pcm:ArrayBuffer;tele:ArrayBuffer;rate:number};
const cache=new Map<string,Promise<Render>>();
export function renderPart(sheet:WrittenScore,part:WrittenPart,body:Body){
 const key=JSON.stringify([sheet.id,sheet.language,part,body,sheet.tempoMap,sheet.endTick]);
 const previous=cache.get(key);if(previous)return previous;
 const work=new Promise<Render>((resolve,reject)=>{
  const worker=new Worker(new URL('./render.worker.ts',import.meta.url),{type:'module'});
  worker.onmessage=({data})=>{worker.terminate();if(data.error)reject(Error(data.error));else resolve(data)};
  worker.onerror=e=>{worker.terminate();reject(Error(e.message||'The CHIMERA renderer stopped.'))};
  worker.postMessage({sheet,part,body});
 }).catch(e=>{cache.delete(key);throw e});
 cache.set(key,work);if(cache.size>6)cache.delete(cache.keys().next().value!);
 return work;
}
