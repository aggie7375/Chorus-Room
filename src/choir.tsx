import React,{useEffect,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {gunzipSync} from 'fflate';
import {initChimera} from './wasm/chimera';
import {Transport} from './show/transport';
import {TeleTrack} from './show/tele';
import {readAsset,secondsAt,type Song,type Part} from './library';
import './ui/styles.css';
import './choir.css';

type Stem={part:Part;track:TeleTrack;audio:AudioBuffer};
const names=['Nova','Milo','Pip'];
const voices={female:'Alto',male:'Baritone',child:'Treble'};
function clock(seconds:number){
 const value=Math.floor(seconds);
 return Math.floor(value/60)+':'+String(value%60).padStart(2,'0');
}
function mix(transport:Transport,stems:Stem[]):AudioBuffer{
 const length=Math.max(...stems.map(stem=>stem.audio.length));
 const buffer=transport.ctx.createBuffer(2,length,stems[0].audio.sampleRate);
 const left=buffer.getChannelData(0),right=buffer.getChannelData(1);
 stems.forEach((stem,index)=>{
  const audio=stem.audio.getChannelData(0);
  const pan=stems.length===1?0:(index/(stems.length-1)*2-1)*.4;
  const gain={lead:1,harmony:.65,response:.8}[stem.part.id]??1;
  const leftGain=gain*Math.sqrt((1-pan)/2)/Math.sqrt(stems.length);
  const rightGain=gain*Math.sqrt((1+pan)/2)/Math.sqrt(stems.length);
  for(let i=0;i<audio.length;i++){left[i]+=audio[i]*leftGain;right[i]+=audio[i]*rightGain}
 });
 let peak=0;
 for(let i=0;i<length;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));
 const gain=peak?Math.min(2,.92/peak):1;
 for(let i=0;i<length;i++){left[i]*=gain;right[i]*=gain}
 return buffer;
}
const boot=await Promise.all([
 initChimera(),
 readAsset('auld-lang-syne/score.json').then(response=>response.json() as Promise<Song>),
]).then(async([,song])=>({song,Head:(await import('./ui/components/DuetPage')).Head}))
 .catch(error=>({error:String(error)} as const));

function Studio({song,Head}:Exclude<typeof boot,{error:string}>){
 useEffect(()=>{
  try{localStorage.removeItem('chorus-room:scores:v1')}catch{}
 },[]);
 const [transport]=useState(()=>new Transport());
 const [stems,setStems]=useState<Stem[]>([]);
 const [seats,setSeats]=useState(()=>song.parts.map(part=>part.id));
 const [solo,setSolo]=useState<string|null>(null);
 const [error,setError]=useState('');
 const [,redraw]=useState(0);
 useEffect(()=>{
  const off=transport.subscribe(()=>redraw(value=>value+1));
  const timer=setInterval(()=>{if(transport.isPlaying)redraw(value=>value+1)},100);
  return()=>{clearInterval(timer);off();transport.dispose()};
 },[transport]);
 useEffect(()=>{
  let live=true;
  Promise.all(song.parts.map(async part=>{
   const [audioBytes,teleBytes]=await Promise.all([
    readAsset(song.id+'/'+part.id+'.mp3').then(response=>response.arrayBuffer()),
    readAsset(song.id+'/'+part.id+'.tele.gz').then(response=>response.arrayBuffer()),
   ]);
   const bytes=new Uint8Array(teleBytes);
   const decoded=bytes[0]===67?bytes:gunzipSync(bytes);
   const recording=decoded.buffer.slice(decoded.byteOffset,decoded.byteOffset+decoded.byteLength) as ArrayBuffer;
   return {part,track:new TeleTrack(recording),audio:await transport.ctx.decodeAudioData(audioBytes)};
  })).then(loaded=>{if(live)setStems(loaded)}).catch(e=>{if(live)setError(String(e))});
  return()=>{live=false};
 },[song,transport]);
 const selected=useMemo(()=>seats.map(id=>stems.find(stem=>stem.part.id===id)).filter((stem):stem is Stem=>!!stem),[seats,stems]);
 const audible=useMemo(()=>selected.filter(stem=>!solo||stem.part.id===solo),[selected,solo]);
 useEffect(()=>{
  if(audible.length&&selected.length===seats.length)transport.loadBuffer(mix(transport,audible));
 },[audible,selected,seats,transport]);
 const state=transport.state;
 const ready=selected.length===seats.length&&state.duration>0;
 const tick=Math.max(0,(state.time-.3)*song.ppq*song.tempoMap[0].bpm/60);
 const section=song.sections.find(item=>tick>=item.start&&tick<item.end)??song.sections.at(-1)!;
 const show={title:song.title,bpm:song.tempoMap[0].bpm,downbeat:.3,audio:'',voices:[]};
 function assign(index:number,id:string){
  transport.pause();setSolo(null);
  setSeats(previous=>{
   const next=[...previous],other=next.indexOf(id);
   if(other!==-1&&other!==index)next[other]=next[index];
   next[index]=id;return next;
  });
 }
 function addSinger(){
  transport.pause();setSolo(null);
  const part=song.parts.find(part=>!seats.includes(part.id));
  if(part)setSeats(previous=>[...previous,part.id]);
 }
 function removeSinger(index:number){
  transport.pause();setSolo(null);setSeats(previous=>previous.filter((_,i)=>i!==index));
 }
 function audition(id:string){
  transport.pause();setSolo(previous=>previous===id?null:id);
 }
 return <main className="cr-shell">
  <header className="cr-head"><div className="cr-mark" aria-hidden="true">♬</div><h1>Chorus Room</h1><span className="cr-badge">Singing studio</span></header>
  <section className="cr-song" aria-label="Song">
   <h2>{song.title}</h2>
   <p>Five verses · Chorus after every verse · {clock(secondsAt(song,song.endTick))}</p>
   <p>Cast the melody, lower harmony and answering phrases. Use Solo to hear what each part sings.</p>
  </section>
  <section className="cr-stage" aria-label="Cast">
   <div className="cr-stagehead"><h3>Your singers</h3><button className="cr-outline" disabled={seats.length>=3} onClick={addSinger}>+ Add singer</button></div>
   {error&&<p className="cr-error" role="alert">{error}</p>}
   <div className="cr-cast">{seats.map((id,index)=>{
    const part=song.parts.find(part=>part.id===id)!;
    const stem=selected[index];
    const note=part.events.find(event=>tick>=event.start&&tick<event.start+event.duration);
    const muted=!!solo&&solo!==id;
    return <article className={'cr-singer cr-s'+index} key={index}>
     <div className="cr-singerhead"><span>{names[index]}</span>{seats.length>1&&<button aria-label={'Remove '+names[index]} onClick={()=>removeSinger(index)}>×</button>}</div>
     <div className="cr-view">{stem?<Head key={id} name={names[index]} track={stem.track} words={null} show={show} transport={transport} facing={index%2===0?1:-1} muted={muted}/>:<p role="status">Loading performance…</p>}</div>
     <label className="cr-role">Part<select aria-label={names[index]+' part'} value={id} onChange={event=>assign(index,event.target.value)}>{song.parts.map(part=><option key={part.id} value={part.id}>{part.label}</option>)}</select></label>
     <p className="cr-part-description">{voices[part.body]} · {part.description}</p>
     <div className="cr-audition"><button className="cr-outline" aria-label={'Solo '+names[index]} aria-pressed={solo===id} disabled={!ready} onClick={()=>audition(id)}>Solo</button><span className="cr-syllable" data-part={id}>{muted?'Muted':note?(note.continuation?'—':note.lyric):'Rest'}</span></div>
    </article>;
   })}</div>
  </section>
  <section className="cr-transport" aria-label="Playback">
   <button className="cr-fill" disabled={!ready} onClick={()=>state.playing?transport.pause():transport.play()}>{state.playing?'Pause':'▶ Play'}</button>
   <button className="cr-outline" disabled={!ready} aria-label="Restart song" onClick={()=>transport.seek(0)}>↺</button>
   <input aria-label="Song position" type="range" min={0} max={state.duration||1} step=".01" value={state.time} disabled={!ready} onChange={event=>transport.seek(Number(event.target.value))}/>
   <output>{clock(state.time)} / {clock(state.duration)}</output>
  </section>
  <section className="cr-lyrics" aria-label="Lyrics">
   <div className="cr-section-select"><label>Jump to<select aria-label="Song section" value={section.label} disabled={!ready} onChange={event=>{
    const target=song.sections.find(item=>item.label===event.target.value)!;transport.seek(.3+secondsAt(song,target.start));
   }}>{song.sections.map(item=><option key={item.label}>{item.label}</option>)}</select></label>
   {solo&&<button className="cr-outline" onClick={()=>{transport.pause();setSolo(null)}}>Hear all parts</button>}</div>
   <h3>{section.label}</h3>{section.lyrics.map((line,index)=><p key={index}>{line}</p>)}
  </section>
  <footer className="cr-foot"><span>{song.composer}</span><a href="https://github.com/jamesondh/chimera-vocal-synth">Powered by CHIMERA ↗</a></footer>
  <details className="cr-credit"><summary>Arrangement and credits</summary><p>{song.rights}</p>{song.sources.map(source=><p key={source.url}><a href={source.url}>{source.title}</a></p>)}</details>
 </main>;
}
createRoot(document.getElementById('root')!).render('error' in boot?<p role="alert" className="cr-error">{boot.error}</p>:<Studio {...boot}/>);
