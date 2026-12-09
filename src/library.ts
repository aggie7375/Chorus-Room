export type Body='female'|'male'|'child';
export type NoteEvent={
 start:number;
 duration:number;
 pitch:number;
 lyric:string;
 joinPrevious?:boolean;
 continuation?:boolean;
 pronunciation?:string;
};
export type Part={
 id:string;
 label:string;
 body:Body;
 description:string;
 voice:string;
 vibrato:number;
 events:NoteEvent[];
};
export type Section={label:string;start:number;end:number;lyrics:string[]};
export type Song={
 version:1;
 id:string;
 title:string;
 composer:string;
 edition:string;
 language:string;
 source:string;
 sources:{title:string;url:string}[];
 rights:string;
 ppq:number;
 tempoMap:{tick:number;bpm:number}[];
 endTick:number;
 parts:Part[];
 sections:Section[];
};
export function secondsAt(song:Song,tick:number):number{
 let seconds=0;
 for(let i=0;i<song.tempoMap.length;i++){
  const tempo=song.tempoMap[i];
  const end=Math.min(tick,song.tempoMap[i+1]?.tick??tick);
  if(end<=tempo.tick)break;
  seconds+=(end-tempo.tick)*60/(tempo.bpm*song.ppq);
 }
 return seconds;
}
export async function readAsset(path:string):Promise<Response>{
 const response=await fetch(import.meta.env.BASE_URL+'choir/'+path);
 if(!response.ok)throw Error('Could not load '+path+'. Reload to retry.');
 return response;
}
