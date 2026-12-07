import React, {useEffect, useMemo, useState} from "react";
import {createRoot} from "react-dom/client";
import {initChimera} from "./wasm/chimera";
import {Transport} from "./show/transport";
import {TeleTrack} from "./show/tele";
import "./ui/styles.css";
import "./choir.css";

import {bundledProvider,readAsset,secondsAt,type WrittenScore,type Song,type Part,type Body} from "./library";
import {KaraokeDiscovery} from "./KaraokeDiscovery";
import {Discovery} from "./Discovery";
import {renderPart} from "./renderer";
const savedKey="chorus-room:scores:v1";
function savedScores():WrittenScore[]{
 try{const entries=JSON.parse(localStorage.getItem(savedKey)||"[]");return Array.isArray(entries)?entries.filter(s=>typeof s?.id==="string"&&Array.isArray(s.parts)&&s.parts.length):[]}catch{return []}
}
type Seat={part:string;body:Body};
type Stem={part:Part,track:TeleTrack,audio:AudioBuffer};
const labels=["Nova","Milo","Pip"];
function mix(transport:Transport,stems:Stem[]):AudioBuffer{
 const rate=stems[0].audio.sampleRate,len=Math.max(...stems.map(s=>s.audio.length));
 const b=transport.ctx.createBuffer(2,len,rate);
 const l=b.getChannelData(0),r=b.getChannelData(1);
 stems.forEach((s,i)=>{
   const ch=s.audio.getChannelData(0),pan=stems.length===1?0:(i/(stems.length-1)*2-1)*.44;
   const scale=(s.part.id==="lead"?1:s.part.id==="harmony"?.65:.53)/Math.sqrt(stems.length);
   const lg=scale*Math.sqrt((1-pan)/2),rg=scale*Math.sqrt((1+pan)/2);
   for(let j=0;j<ch.length;j++){l[j]+=ch[j]*lg;r[j]+=ch[j]*rg}
 });
 let peak=0;
 for(let j=0;j<len;j++) peak=Math.max(peak,Math.abs(l[j]),Math.abs(r[j]));
 const gain=peak?Math.min(4,.92/peak):1;
 for(let j=0;j<len;j++){l[j]*=gain;r[j]*=gain}
 return b;
}
const mod=await Promise.all([initChimera(),readAsset("catalog.json").then(r=>r.json() as Promise<Song[]>)])
 .then(async ([,songs])=>({songs,Head:(await import("./ui/components/DuetPage")).Head})).catch(err=>({error:String(err)} as const));

function Studio({songs,Head}:Exclude<typeof mod,{error:string}>){
 const [transport]=useState(()=>new Transport());
 const [q,setQ]=useState("");
 const [active,setActive]=useState(songs[0]);
 const [saved,setSaved]=useState(savedScores);
 const provider=useMemo(()=>bundledProvider([...songs,...saved]),[songs,saved]);
 const results=provider.search(q);
 const [seats,setSeats]=useState<Seat[]>([{part:"lead",body:"female"}]);
 const [score,setScore]=useState<Song|null>(null);
 const [stems,setStems]=useState<Stem[]>([]);
 const [err,setErr]=useState("");
 const [findErr,setFindErr]=useState("");
 const [,tick]=useState(0);
 useEffect(()=>{const off=transport.subscribe(()=>tick(x=>x+1));const id=setInterval(()=>{if(transport.isPlaying)tick(x=>x+1)},100);return()=>{clearInterval(id);off();transport.dispose()}},[transport]);
 useEffect(()=>{
   let live=true; transport.pause(); setStems([]);setErr("");
   setScore(null);
   Promise.resolve(saved.find(s=>s.id===active.id)??provider.load(active)).then(async raw=>{
     const sheet=raw as WrittenScore;
     const loaded=await Promise.all(seats.map(async seat=>{
       const part=sheet.parts.find(p=>p.id===seat.part)!;
       const render=await renderPart(sheet,part,seat.body);
       const pcm=new Float32Array(render.pcm);
       const audio=transport.ctx.createBuffer(1,pcm.length,render.rate);audio.copyToChannel(pcm,0);
       return {part,audio,track:new TeleTrack(render.tele)};
     }));
     if(live){transport.loadBuffer(mix(transport,loaded));setStems(loaded);setScore(sheet)}
   }).catch(e=>{if(live)setErr(String(e))});
   return()=>{live=false};
 },[active,seats,transport,provider,saved]);
 const ready=!!score && stems.length===seats.length;
 const st=transport.state;
 const stop=()=>{transport.pause();setStems([]);setScore(null)};
 const selectSong=(s:Song)=>{if(s.id!==active.id){stop();setActive(s);setSeats(s.parts.slice(0,seats.length).map(p=>({part:p.id,body:p.body})))}setFindErr("")};
 function saveSong(song:WrittenScore){
   const next=[...savedScores().filter(s=>s.id!==song.id),song];
   try{localStorage.setItem(savedKey,JSON.stringify(next))}catch{throw Error("Your browser could not save this score. Check available site storage.")}
   stop();setSaved(next);setActive(song);setSeats(song.parts.slice(0,3).map((p,i)=>({part:p.id,body:(["female","male","child"] as Body[])[i]})));setFindErr("");
 }
 const submit=(e:React.FormEvent)=>{e.preventDefault();if(results.length===1)selectSong(results[0]);else setFindErr(results.length?"Choose an arrangement below.":"Not in the library")};
 const show={title:active.title,bpm:active.tempoMap[0].bpm,downbeat:.3,audio:"",voices:[]};
 function assign(i:number,change:Partial<Seat>){
   stop();setSeats(old=>old.map((seat,j)=>j===i?{...seat,...change}:seat));
 }
 return <main className="cr-shell">
   <header className="cr-head"><div className="cr-mark" aria-hidden="true">♬</div><div><h1>Chorus Room</h1></div><span className="cr-badge">Local vocal studio</span></header>
   <section className="cr-picker" aria-label="Song library">
     <form onSubmit={submit}><label htmlFor="trackSearch">Search scores</label><div className="cr-search"><input id="trackSearch" value={q} onChange={e=>{setQ(e.target.value);setFindErr("")}} placeholder="Search by title or composer"/><button type="submit" className="cr-fill">Search</button></div></form>
     <h3>Your library</h3><div className="cr-catalog">{results.map(s=><button type="button" key={s.id} onClick={()=>selectSong(s)} aria-pressed={s.id===active.id}><strong>{s.title}</strong><small>{s.composer} · {s.edition}</small></button>)}</div>
     {(!results.length||findErr)&&<p className="cr-error" role="status">{findErr||"Not in the library"}</p>}
     <KaraokeDiscovery query={q} onSave={saveSong}/>
     <Discovery query={q} onSave={saveSong}/>
   </section>
   <section className="cr-stage" aria-label="Cast">
     <div className="cr-stagehead"><div><p className="cr-eyebrow">ON STAGE</p><h2>{active.title}</h2></div><button className="cr-outline" disabled={seats.length>=3} onClick={()=>{stop();const p=active.parts.find(p=>!seats.some(s=>s.part===p.id))??active.parts[0];setSeats(s=>[...s,{part:p.id,body:(["female","male","child"] as Body[])[s.length]}])}}>+ Add singer</button></div>
     {err&&<p className="cr-error" role="alert">{err}</p>}
     <div className="cr-cast">
       {seats.map((seat,i)=>{
         const partId=seat.part;
         const stem=stems[i];
         return <article key={i} className={"cr-singer cr-s"+i}>
          <div className="cr-singerhead"><span><small>{String(i+1).padStart(2,"0")}</small> {labels[i]}</span>{seats.length>1&&<button aria-label={"Remove "+labels[i]} onClick={()=>{stop();setSeats(s=>s.filter((_,j)=>i!==j))}}>×</button>}</div>
          <div className="cr-view">{stem?<Head key={active.id+partId+seat.body} name={labels[i]} track={stem.track} words={null} show={show} transport={transport} facing={i%2===0?1:-1}/>:<p role="status">Rendering voice…</p>}</div>
          <label className="cr-role">Part<select aria-label={labels[i]+" part"} value={partId} onChange={e=>assign(i,{part:e.target.value})}>{active.parts.map(p=><option value={p.id} key={p.id}>{p.label}</option>)}</select></label>
          <label className="cr-role">Voice<select aria-label={labels[i]+" voice"} value={seat.body} onChange={e=>assign(i,{body:e.target.value as Body})}><option value="female">Alto</option><option value="male">Baritone</option><option value="child">Treble</option></select></label>
         </article>
       })}
     </div>
   </section>
   <section className="cr-transport" aria-label="Playback">
    <button className="cr-fill" disabled={!ready||!st.duration} onClick={()=>st.playing?transport.pause():transport.play()}>{st.playing?"Pause":"▶ Play"}</button>
    <button className="cr-outline" disabled={!ready||!st.duration} aria-label="Restart song" onClick={()=>transport.seek(0)}>↺</button>
    <input aria-label="Song position" type="range" min="0" max={ready?st.duration||1:1} step=".01" value={ready?st.time:0} disabled={!ready||!st.duration} onChange={e=>transport.seek(+e.target.value)}/>
    <output>{st.time.toFixed(1)} / {ready?st.duration.toFixed(1):"0.0"} s</output>
   </section>
   <footer className="cr-foot"><span>{active.composer} · {active.edition} · {active.language==="zxx"?"La":"English"} · {Math.round(secondsAt(active,active.endTick))} s of score</span><a href="https://github.com/jamesondh/chimera-vocal-synth">Powered by CHIMERA ↗</a></footer>
   <details className="cr-credit"><summary>Score and credits</summary><p>{active.rights}</p><p>{active.source.startsWith("https:")?<a href={active.source}>OpenScore MusicXML edition</a>:active.source}</p><p>{active.parts.map(p=>p.label).join(" · ")}. {active.id==="ode"||active.language==="zxx"?"Sung on la.":"Note-linked English lyrics."}</p></details>
 </main>
}

createRoot(document.getElementById("root")!).render("error" in mod?<p className="cr-error" role="alert">{mod.error}</p>:<Studio {...mod}/>);
