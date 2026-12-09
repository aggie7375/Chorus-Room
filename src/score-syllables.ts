import type {NoteEvent} from './library';
import type {Syllable} from './wasm/types';

/** Pronounce whole words, then bind each written syllable or vowel hold to its note. */
export function scoreSyllables(events:NoteEvent[],pronounce:(text:string)=>Syllable[]):Syllable[]{
 const groups:NoteEvent[][]=[];
 for(const event of events){
  if(groups.length&&(event.joinPrevious||event.continuation))groups.at(-1)!.push(event);
  else groups.push([event]);
 }
 const result:Syllable[]=[];
 for(const group of groups){
  const text=group[0].pronunciation||group.map(event=>event.lyric).join('');
  const syllables=pronounce(text);
  const expected=group.filter(event=>!event.continuation).length;
  if(syllables.length!==expected)throw Error('Pronunciation mismatch for '+JSON.stringify(text)+': '+syllables.length+' syllables for '+expected+' notes');
  let next=0;
  for(const event of group){
   if(event.continuation){
    const previous=result.at(-1);
    if(!previous)throw Error('Vowel continuation before first word');
    result.push({...previous,text:'~',onset:[],coda:[],melisma:true,phraseEnd:false});
   }else result.push(syllables[next++]);
  }
 }
 return result;
}
