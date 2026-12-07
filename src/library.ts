export type Body = 'female' | 'male' | 'child';
export type Part = {id:string;label:string;body:Body};
export type Song = {id:string;title:string;normalizedTitle:string;aliases:string[];composer:string;edition:string;source:string;rights:string;language:string;endTick:number;ppq:number;tempoMap:{tick:number;bpm:number}[];parts:Part[]};
export const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
export interface ScoreProvider {
 search(query:string): Song[];
 load(song:Song):Promise<Song>;
}
export const asset=(s:string)=>import.meta.env.BASE_URL+'choir/'+s;
export async function readAsset(path:string){
 const response=await fetch(asset(path));
 if(!response.ok)throw Error('Could not load '+path);
 return response;
}
export function bundledProvider(index:Song[]):ScoreProvider{
 return {
  search(query){
   const q=normalize(query);
   return index.filter(s=>[s.normalizedTitle,s.title,s.composer,...s.aliases].some(value=>normalize(value).includes(q)));
  },
  async load(song){return (await readAsset(song.id+'/score.json')).json();}
 };
}

export type NoteEvent={start:number;duration:number;pitch:number;lyric:string;joinPrevious?:boolean;continuation?:boolean;renderAs?:string};
export type WrittenPart=Part & {events:NoteEvent[]};
export type WrittenScore=Omit<Song,'parts'> & {parts:WrittenPart[];lyricsAvailability?:string};
export function secondsAt(song:Song,tick:number){
 let seconds=0;
 for(let i=0;i<song.tempoMap.length;i++){
  const tempo=song.tempoMap[i],end=Math.min(tick,song.tempoMap[i+1]?.tick??tick);
  if(end<=tempo.tick)break;
  seconds+=(end-tempo.tick)*60/(tempo.bpm*song.ppq);
 }
 return seconds;
}
