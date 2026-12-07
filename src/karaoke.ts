import {normalize,type NoteEvent,type WrittenScore} from './library';

export type KaraokeEdition={
 id:string;title:string;artist:string;path:string;source:string;rights:string;licenseUrl?:string;edition?:string;
};
export type KaraokeIndex={revision:string;entries:KaraokeEdition[]};

/** UltraStar beats are quarter subdivisions of the declared BPM. Pitch zero is MIDI 60. */
export function parseKaraoke(text:string,edition:KaraokeEdition):WrittenScore{
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);
 const headers=new Map<string,string>();
 for(const line of lines){
  const header=line.match(/^#([^:]+):(.*)$/);
  if(header)headers.set(header[1].toUpperCase(),header[2].trim());
 }
 const bpm=Number(headers.get('BPM')?.replace(',','.'));
 if(!Number.isFinite(bpm)||bpm<=0)throw Error('This karaoke edition has no usable tempo.');
 const language=headers.get('LANGUAGE')?.toLowerCase();
 if(language&&!['english','en'].includes(language))throw Error('CHIMERA’s current song importer supports English lyrics. Choose an English edition.');
 if(headers.get('RELATIVE')?.toLowerCase()==='yes')throw Error('Relative karaoke timing is unsupported.');
 if([...headers.keys()].some(key=>key==='P2'))throw Error('This edition needs a duet importer.');
 const events:NoteEvent[]=[];
 let previousText='',newLine=true;
 for(const line of lines){
  if(/^P[2-9]/.test(line))throw Error('This edition needs a duet importer.');
  if(line.startsWith('-')){newLine=true;continue}
  const note=line.match(/^([:*FRG])\s+(-?\d+)\s+(\d+)\s+(-?\d+) (.*)$/);
  if(!note)continue;
  if(/[FRG]/.test(note[1]))throw Error('This edition includes unpitched vocal notes.');
  const start=Number(note[2])*120,duration=Number(note[3])*120,pitch=Number(note[4])+60;
  if(duration<=0||pitch<1||pitch>127)throw Error('This edition has an unsupported vocal note.');
  const raw=note[5],lyric=/^[-~]+$/.test(raw.trim())?'':raw.replace(/~/g,'').trim();
  const continuation=!/[\p{L}\p{N}]/u.test(lyric);
  events.push({start,duration,pitch,lyric,continuation,
   joinPrevious:!continuation&&!newLine&&!!previousText&&!/\s$/.test(previousText)&&!/^\s/.test(raw)});
  previousText=raw;newLine=false;
 }
 if(!events.length)throw Error('No sung notes found.');
 const first=events[0].start;
 const excerpt=events.map(e=>({...e,start:e.start-first}))
  .filter(e=>(e.start+e.duration)/480*60/bpm<=40);
 if(!excerpt.length)throw Error('No complete notes fit the preview.');
 for(let i=1;i<excerpt.length;i++){
  if(excerpt[i].start<excerpt[i-1].start+excerpt[i-1].duration)throw Error('Overlapping vocal notes are unsupported.');
 }
 // End at a whole lyric word, so the pronunciation dictionary receives complete words.
 const following=events[excerpt.length];
 if(following?.joinPrevious||following?.continuation){
  while(excerpt.length&&excerpt.at(-1)!.joinPrevious)excerpt.pop();
  excerpt.pop();
 }
 if(!excerpt.length)throw Error('No complete lyric phrase fits the preview.');
 return {id:'karaoke-'+edition.id,title:edition.title,normalizedTitle:normalize(edition.title),
  aliases:[],composer:edition.artist,edition:'Karaoke · original English words',source:edition.source,
  rights:edition.rights+' Adaptation by Chorus Room. Vocal introduction trimmed to the first sung note.',
  language:'en',ppq:480,tempoMap:[{tick:0,bpm}],
  endTick:Math.max(...excerpt.map(e=>e.start+e.duration)),
  lyricsAvailability:'note-linked',parts:[{id:'lead',label:'Written vocal melody',body:'female',events:excerpt}]};
}
