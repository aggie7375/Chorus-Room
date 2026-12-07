import {initChimera,chimeraModule} from './wasm/chimera';
import {karaokeSyllables} from './karaoke-syllables';
import {writeGestures} from './wasm/wire';
import {telemetryLength} from './worklet/telemetry';
import {secondsAt,type Body,type WrittenPart,type WrittenScore} from './library';
import type {Gesture,SungNote} from './wasm/types';

type Exports={memory:WebAssembly.Memory}&Record<string,(...args:number[])=>number>;
const rate=48000,hop=768;

async function render(sheet:WrittenScore,part:WrittenPart,preset:Body){
 await initChimera();
 const {EnglishG2P,lyricsToSyllables,planSong}=await import('./wasm/engine');
 await new EnglishG2P().load(new URL('/data/cmudict.txt.gz',self.location.origin).href);
 const body={female:Number(preset==='female'),child:Number(preset==='child')};
 const words:string[]=[];
 for(const note of part.events){
  if(note.renderAs)words.push(note.renderAs);
  else if(note.continuation)words.push('-');
  else if(note.joinPrevious&&words.length)words[words.length-1]+=note.lyric;
  else words.push(note.lyric);
 }
 const syllables=sheet.id.startsWith('karaoke-')?karaokeSyllables(part.events,lyricsToSyllables):lyricsToSyllables(words.join(' '));
 if(syllables.length!==part.events.length)throw Error('English pronunciation does not fit the written syllables. Import this edition using “Sing on la”.');
 const gestures:Gesture[]=[];
 let phrase:SungNote[]=[],onset=0,previousEnd=-1,release=0;
 const bpm=sheet.tempoMap[0].bpm;
 function flush(){
  if(!phrase.length)return;
  const plan=planSong(phrase,{body,bpm,t0:.3+secondsAt(sheet,onset),vibrato:35});
  gestures.push(...plan.gestures);release=Math.max(release,plan.end);phrase=[];
 }
 part.events.forEach((n,i)=>{
  if(previousEnd!==n.start){flush();onset=n.start}
  const seconds=secondsAt(sheet,n.start+n.duration)-secondsAt(sheet,n.start);
  phrase.push({midi:n.pitch,beats:seconds*bpm/60,syl:syllables[i]});previousEnd=n.start+n.duration;
 });
 flush();
 const x=new WebAssembly.Instance(chimeraModule(),{}).exports as unknown as Exports;
 const h=x.engine_new(rate);x.engine_set_body(h,body.female,body.child);
 const vals=new Float64Array(x.memory.buffer,x.engine_values(h),32).fill(NaN);
 vals[0]=440*2**((part.events[0].pitch-69)/12);vals[2]=9;vals[4]=.55;vals[10]=1;x.engine_set_source(h);
 for(let i=0;i<gestures.length;i+=4000){
  const chunk=gestures.slice(i,i+4000);
  const count=writeGestures(x.memory.buffer,x.engine_records(h),chunk,4000);
  x.engine_schedule(h,count,0,0);
 }
 const pcm=new Float32Array(Math.ceil((Math.max(.3+secondsAt(sheet,sheet.endTick),release)+.4)*rate));
 const ptr=x.engine_telemetry(h);
 const header=new Float64Array(x.memory.buffer,ptr,16);
 const frameLen=telemetryLength(header)-5,frames=Math.ceil(pcm.length/hop);
 const tele=new ArrayBuffer(48+frames*frameLen*4);
 new Uint8Array(tele,0,4).set([67,72,84,76]);
 new Uint32Array(tele,4,9).set([1,rate,hop,frames,frameLen,...header.slice(11,15)]);
 new Float32Array(tele,40,2).set([body.female,body.child]);
 const data=new Float32Array(tele,48);
 for(let frame=0;frame<frames;frame++){
  const p=x.engine_telemetry(h),block=new Float64Array(x.memory.buffer,p,frameLen+5),offset=frame*frameLen;
  data.set(block.subarray(0,11),offset);data.set(block.subarray(16),offset+11);
  const end=Math.min(pcm.length,(frame+1)*hop);
  for(let i=frame*hop;i<end;i+=128){
   const n=Math.min(128,end-i),out=x.engine_render(h,n);
   pcm.set(new Float32Array(x.memory.buffer,out,n),i);
  }
 }
 return {pcm:pcm.buffer,tele,rate};
}
self.onmessage=async ({data})=>{
 try{const result=await render(data.sheet,data.part,data.body);self.postMessage(result,{transfer:[result.pcm,result.tele]})}
 catch(e){self.postMessage({error:e instanceof Error?e.message:String(e)})}
};
