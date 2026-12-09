import {createServer} from 'vite';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';

const server=await createServer({root:resolve('.engine'),server:{middlewareMode:true}});
try{
 const {initChimera}=await server.ssrLoadModule('/src/wasm/chimera.ts');
 await initChimera(readFileSync('vendor/chimera.wasm'));
 const {EnglishG2P,lyricsToSyllables}=await server.ssrLoadModule('/src/wasm/engine.ts');
 new EnglishG2P().setDictionaryText(gunzipSync(readFileSync('.engine/public/data/cmudict.txt.gz')).toString());
 const {scoreSyllables}=await server.ssrLoadModule('/src/score-syllables.ts');
 const score=JSON.parse(readFileSync('public/choir/auld-lang-syne/score.json'));
 mkdirSync('.render-input',{recursive:true});
 for(const part of score.parts){
  const syllables=scoreSyllables(part.events,lyricsToSyllables);
  const notes=[];let tick=0;
  for(const event of part.events){
   if(event.start>tick)notes.push([0,(event.start-tick)/score.ppq]);
   notes.push([event.pitch,event.duration/score.ppq]);tick=event.start+event.duration;
  }
  if(tick<score.endTick)notes.push([0,(score.endTick-tick)/score.ppq]);
  writeFileSync('.render-input/'+part.id+'.json',JSON.stringify({bpm:score.tempoMap[0].bpm,t0:.3,vibrato:part.vibrato??35,notes,syllables}));
  console.log(part.id,notes.length,'events',syllables.length,'syllables');
 }
}finally{await server.close()}
