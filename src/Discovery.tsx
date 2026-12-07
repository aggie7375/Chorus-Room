import React,{useEffect,useRef,useState} from 'react';
import {importEdition,type Edition,type Index} from './score-import';
import {normalize,secondsAt,type WrittenScore} from './library';

export function Discovery({query,onSave}:{query:string;onSave:(s:WrittenScore)=>void}){
 const [index,setIndex]=useState<Index|null>(null),[sheet,setSheet]=useState<WrittenScore|null>(null);
 const [selected,setSelected]=useState<string[]>([]),[mode,setMode]=useState('la');
 const [error,setError]=useState(''),[loading,setLoading]=useState(''),[limit,setLimit]=useState(8);
 const request=useRef<AbortController|null>(null);
 useEffect(()=>{const controller=new AbortController();fetch(import.meta.env.BASE_URL+'openscore.json',{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(setIndex).catch(()=>{if(!controller.signal.aborted)setError('Could not load the OpenScore index. Reload to retry.')});return()=>controller.abort()},[]);
 useEffect(()=>{request.current?.abort();setSheet(null);setLoading('');setError('');setLimit(8);return()=>request.current?.abort()},[query]);
 const needle=normalize(query);
 const hits=index&&needle?index.entries.filter(e=>normalize(e.title+' '+e.composer+' '+e.collection).includes(needle)):[];
 async function preview(e:Edition){
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setLoading(e.title);setError('');setSheet(null);
  try{
   const score=await importEdition(index!,e,controller.signal);
   if(controller.signal.aborted)return;
   setSelected(score.parts.slice(0,3).map(p=>p.id));setMode('la');setSheet(score);
  }catch(err){if(!controller.signal.aborted)setError(err instanceof Error?err.message:String(err))}
  finally{if(!controller.signal.aborted)setLoading('')}
 }
 function save(){
  if(!sheet)return;
  const parts=sheet.parts.filter(p=>selected.includes(p.id)).map(p=>({...p,events:mode==='la'?p.events.map(e=>({...e,lyric:'la',joinPrevious:false,continuation:false})):p.events}));
  try{onSave({...sheet,id:sheet.id+'-'+selected.join('_')+'-'+mode,language:mode==='la'?'zxx':'en',edition:'OpenScore · '+(mode==='la'?'sung on la':'English lyrics'),parts});setSheet(null);setError('')}
  catch(e){setError(e instanceof Error?e.message:String(e))}
 }
 return <section className="cr-discover" aria-label="Discover scores"><h3>Discover in OpenScore</h3>
 {!needle?<p>Search above to find a vocal score{index?' among '+index.entries.length.toLocaleString()+' editions':''} and add it to your library.</p>:<>
 <p role="status">{index?hits.length+' matching editions':'Loading index…'}</p>
 <div className="cr-catalog">{hits.slice(0,limit).map(e=><button key={e.path} onClick={()=>preview(e)}><strong>{e.title}</strong><small>{e.composer} · {e.collection||'Individual song'}</small></button>)}</div>
 {hits.length>limit&&<button className="cr-outline" onClick={()=>setLimit(n=>n+8)}>More results</button>}</>}
 {loading&&<p role="status">Reading vocal parts for {loading}…</p>}
 {error&&<p className="cr-error" role="alert">{error}</p>}
 {sheet&&<fieldset><legend>{sheet.title} · Import score</legend><p>Opening {Math.round(secondsAt(sheet,sheet.endTick))} seconds from the first vocal entrance, in written order. Choose up to three lines.</p>
 {sheet.parts.map(p=><label key={p.id}><input type="checkbox" checked={selected.includes(p.id)} disabled={!selected.includes(p.id)&&selected.length>=3} onChange={e=>setSelected(a=>e.target.checked?[...a,p.id]:a.filter(id=>id!==p.id))}/>{p.label}</label>)}
 <label>Pronunciation <select value={mode} onChange={e=>setMode(e.target.value)}><option value="la">Sing on la</option><option value="en" disabled={sheet.parts.filter(p=>selected.includes(p.id)).some(p=>!p.events.some(n=>n.lyric))}>Sing written lyrics as English</option></select></label>
 <button className="cr-fill" disabled={!selected.length} onClick={save}>Add to my library</button></fieldset>}</section>
}
