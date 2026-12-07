import {unzipSync,strFromU8} from 'fflate';
import {normalize,secondsAt,type NoteEvent,type WrittenPart,type WrittenScore} from './library';

export type Edition={title:string;composer:string;collection:string;path:string};
export type Index={revision:string;entries:Edition[]};
const MAX_SECONDS=40;
const PPQ=480;
const childText=(e:Element,s:string)=>e.querySelector(s)?.textContent?.trim()??'';
const voiceName=/voice|vocal|sopran|mezzo|contralt|alto|tenor|bariton|basso|gesang|stimme|chant|voix|bass\b/i;
const instrument=/piano|klavier|organ|guitar|violin|cello|clarinet|flute|horn|basso continuo|bassoon|double bass/i;

export async function importEdition(index:Index,edition:Edition,signal:AbortSignal):Promise<WrittenScore>{
 const source='https://raw.githubusercontent.com/OpenScore/Lieder/'+index.revision+'/'+edition.path.split('/').map(encodeURIComponent).join('/');
 const response=await fetch('/api/score?path='+encodeURIComponent(edition.path),{signal});
 if(!response.ok)throw Error('This edition could not be downloaded. Try again.');
 const files=unzipSync(new Uint8Array(await response.arrayBuffer()),{filter:f=>f.originalSize<20_000_000 && /\.xml$|\.musicxml$/i.test(f.name)});
 const xml=(file:string)=>{
  if(!files[file])throw Error('The score archive is incomplete.');
  const doc=new DOMParser().parseFromString(strFromU8(files[file]),'application/xml');
  if(doc.querySelector('parsererror'))throw Error('The edition contains invalid XML.');
  return doc;
 };
 const file=xml('META-INF/container.xml').getElementsByTagNameNS('*','rootfile')[0]?.getAttribute('full-path');
 if(!file)throw Error('Missing MusicXML score.');
 const doc=xml(file);
 if(!Array.from(doc.querySelectorAll('identification rights')).some(e=>/CC\s*0|creative commons zero/i.test(e.textContent??'')))throw Error('This edition does not identify its transcription as CC0.');
 const tempos=new Map<number,number>();
 const parts:WrittenPart[]=[];
 for(const part of doc.querySelectorAll('score-partwise > part')){
  const id=part.getAttribute('id');
  const label=Array.from(doc.querySelectorAll('score-part')).find(e=>e.getAttribute('id')===id)?.querySelector('part-name')?.textContent??'Voice';
  if(instrument.test(label)||(!voiceName.test(label)&&!part.querySelector('lyric text')))continue;
  const lines=new Map<string,NoteEvent[]>(), ties=new Map<string,NoteEvent>();
  let divisions=1,measureStart=0;
  for(const measure of part.children){
   if(measure.localName!=='measure')continue;
   let tick=measureStart,end=tick,lastOnset=tick;
   for(const item of measure.children){
    if(item.localName==='attributes'){
     const d=Number(childText(item,'divisions'));if(d>0)divisions=d;
     if(item.querySelector('transpose'))throw Error('Transposing vocal parts are currently unsupported.');
    }
    const duration=Math.round(Number(childText(item,'duration'))*PPQ/divisions);
    if(item.localName==='direction'){
     const bpm=Number(item.querySelector('sound')?.getAttribute('tempo'));
     if(bpm>0)tempos.set(tick,bpm);
    }
    if(item.localName==='backup'){tick-=duration;continue}
    if(item.localName==='forward'){tick+=duration;end=Math.max(end,tick);continue}
    if(item.localName!=='note'||item.querySelector('grace, cue'))continue;
    const chord=!!item.querySelector('chord'),onset=chord?lastOnset:tick;
    if(!chord){lastOnset=tick;tick+=duration;end=Math.max(end,tick)}
    if(!item.querySelector('pitch')||duration<=0)continue;
    if(chord)throw Error('This edition contains chordal vocal writing. Choose a monophonic edition.');
    const lane=childText(item,'voice')||'1',line=lines.get(lane)??[];
    lines.set(lane,line);
    const step=childText(item,'pitch > step'),pitch=(Number(childText(item,'pitch > octave'))+1)*12+({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[step]??NaN)+Number(childText(item,'pitch > alter'));
    if(!Number.isInteger(pitch)||pitch<1||pitch>127)throw Error('Unsupported written pitch.');
    const key=lane+'/'+pitch,previous=ties.get(key);
    if(item.querySelector('tie[type="stop"]')&&previous&&previous.start+previous.duration===onset){
     previous.duration+=duration;if(!item.querySelector('tie[type="start"]'))ties.delete(key);continue;
    }
    const lyric=childText(item,'lyric text');
    const note={start:onset,duration,pitch,lyric,joinPrevious:/middle|end/.test(childText(item,'lyric syllabic')),continuation:!lyric};
    line.push(note);if(item.querySelector('tie[type="start"]'))ties.set(key,note);
   }
   measureStart=end;
  }
  for(const [lane,events] of lines)if(events.length)parts.push({id:'line-'+parts.length,label:label+(lines.size>1?' '+lane:''),body:'female',events});
 }
 if(!parts.length)throw Error('This score has no identifiable vocal line.');
 const first=Math.min(...parts.map(p=>p.events[0].start));
 const map=[...tempos].sort((a,b)=>a[0]-b[0]);
 const initial=map.filter(([t])=>t<=first).at(-1)?.[1]??96;
 const tempoMap=[{tick:0,bpm:initial},...map.filter(([t])=>t>first).map(([t,bpm])=>({tick:t-first,bpm}))];
 const song:WrittenScore={id:'openscore-'+edition.path.split('/').pop()!.replace('.mxl',''),normalizedTitle:normalize(edition.title),title:edition.title,composer:edition.composer,aliases:[],edition:'Written vocal excerpt',source,rights:'OpenScore (CC0) · '+edition.collection,language:'und',ppq:PPQ,tempoMap,endTick:0,parts:[]};
 for(const p of parts){
  const events=p.events.map(n=>({...n,start:n.start-first})).filter(n=>secondsAt(song,n.start+n.duration)<=MAX_SECONDS);
  if(!events.length)continue;
  if(events.some((n,i)=>i>0&&n.start<events[i-1].start+events[i-1].duration))throw Error('Overlapping notes in one vocal line are unsupported.');
  song.parts.push({...p,events});song.endTick=Math.max(song.endTick,...events.map(n=>n.start+n.duration));
 }
 if(!song.parts.length)throw Error('No complete notes fit the excerpt.');
 return song;
}
