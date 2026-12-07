import type {NoteEvent} from './library';
import type {Syllable} from './wasm/types';

/** Resolve one word at a time so a pronunciation mismatch cannot shift later words onto other notes. */
export function karaokeSyllables(events:NoteEvent[],pronounce:(word:string)=>Syllable[]):Syllable[]{
 const groups:NoteEvent[][]=[];
 for(const event of events){
  if(groups.length&&(event.joinPrevious||event.continuation))groups.at(-1)!.push(event);
  else groups.push([event]);
 }
 const result:Syllable[]=[];
 const letters=(text:string)=>text.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
 for(const group of groups){
  const text=group.map(event=>event.lyric).join('');
  const syllables=pronounce(text);
  if(syllables.length!==group.filter(event=>!event.continuation).length&&
    syllables.map(s=>letters(s.text)).join('')===letters(text)){
   const ends:number[]=[];let length=0;
   for(const syllable of syllables){length+=letters(syllable.text).length;ends.push(length)}
   let offset=0,previous=-1;
   for(const event of group){
    const at=ends.findIndex(end=>offset<end);
    const index=event.continuation?previous:at;
    if(index<0||index<previous||index>previous+1)throw Error('The written syllables cannot be aligned in this edition.');
    if(index===previous){
     const last=result.at(-1)!;result.push({...last,text:'~',onset:[],coda:[],melisma:true,phraseEnd:false});
    }else result.push(syllables[index]);
    previous=index;offset+=letters(event.lyric).length;
   }
   continue;
  }
  if(syllables.length!==group.filter(event=>!event.continuation).length){
   throw Error('A word in this karaoke edition does not fit its written syllables. Try another edition of the song.');
  }
  let next=0;
  for(const event of group){
   if(event.continuation){
    const previous=result.at(-1);
    if(!previous)throw Error('A vowel continuation appears before the first lyric.');
    result.push({...previous,text:'~',onset:[],coda:[],melisma:true,phraseEnd:false});
   }else result.push(syllables[next++]);
  }
 }
 return result;
}
