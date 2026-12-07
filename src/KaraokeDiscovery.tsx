import React,{useEffect,useRef,useState} from 'react';
import {normalize,secondsAt,type WrittenScore} from './library';
import {parseKaraoke,type KaraokeIndex,type KaraokeEdition} from './karaoke';

export function KaraokeDiscovery({query,onSave}:{query:string;onSave:(song:WrittenScore)=>void}){
 const [index,setIndex]=useState<KaraokeIndex|null>(null);
 const [preview,setPreview]=useState<WrittenScore|null>(null);
 const [limit,setLimit]=useState(12);
 const [error,setError]=useState(''),[loading,setLoading]=useState(false);
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  fetch(import.meta.env.BASE_URL+'karaoke/index.json',{signal:controller.signal})
   .then(r=>{if(!r.ok)throw Error('Could not load the karaoke catalog. Reload to retry.');return r.json()})
   .then(setIndex).catch(e=>{if(!controller.signal.aborted)setError(String(e.message))});
  return()=>{controller.abort();request.current?.abort()};
 },[]);
 useEffect(()=>{request.current?.abort();setPreview(null);setLoading(false);setError('');setLimit(12)},[query]);
 const needle=normalize(query);
 const results=index?.entries.filter(e=>!needle||normalize(e.title+' '+e.artist).includes(needle))??[];
 async function open(edition:KaraokeEdition){
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setError('');setPreview(null);setLoading(true);
  try{
   const response=await fetch('/api/karaoke?id='+encodeURIComponent(edition.id),{signal:controller.signal});
   if(!response.ok)throw Error('Could not retrieve this karaoke edition. Please try again.');
   const score=parseKaraoke(await response.text(),edition);
   if(!controller.signal.aborted)setPreview(score);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:String(e))}
  finally{if(!controller.signal.aborted)setLoading(false)}
 }
 function add(){
  try{onSave(preview!);setPreview(null)}catch(e){setError(e instanceof Error?e.message:String(e))}
 }
 return <section className="cr-discover cr-karaoke" aria-label="Songs with lyrics">
  <h3>Popular songs with lyrics</h3>
  <p>Search community karaoke arrangements by song or artist. Select an edition to load its melody and timed words.</p>
  <div className="cr-catalog">{results.slice(0,limit).map(e=><button type="button" key={e.id} onClick={()=>open(e)}><strong>{e.title}</strong><small>{e.artist} · {e.edition||"Karaoke"}</small></button>)}</div>
  {results.length>limit&&<button type="button" className="cr-outline" onClick={()=>setLimit(n=>n+12)}>More songs</button>}
  {!!needle&&index&&!results.length&&<p role="status">No matching lyric-ready song in this catalog.</p>}
  {loading&&<p role="status">Reading the melody and lyric syllables…</p>}
  {error&&<p role="alert" className="cr-error">{error}</p>}
  {preview&&<fieldset><legend>{preview.title}</legend>
   <p>{Math.round(secondsAt(preview,preview.endTick))}-second vocal excerpt. Each lyric syllable follows its written note.</p>
   <p>{preview.rights}</p>
   <button type="button" className="cr-fill" onClick={add}>Add song with lyrics</button>
  </fieldset>}
 </section>;
}
