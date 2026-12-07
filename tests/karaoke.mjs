import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {chromium} from 'playwright-core';
import karaoke from '../api/karaoke.js';

const title=process.env.KARAOKE_TITLE||'Never Gonna Give You Up';
const artist=process.env.KARAOKE_ARTIST||'Rick Astley';
const mime={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json'};
const server=createServer(async(req,res)=>{
 if(req.url.startsWith('/api/karaoke')){await karaoke(req,res);return}
 try{
  const path=resolve('dist','.'+(req.url==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));
  res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(await readFile(path));
 }catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  window.playback=[];
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
   const ch=this.buffer.getChannelData(0);let sum=0;for(let i=0;i<ch.length;i+=16)sum+=ch[i]*ch[i];
   window.playback.push({rms:Math.sqrt(sum/(ch.length/16)),duration:this.buffer.duration});
   return start.apply(this,args);
  };
 });
 const ready=()=>page.waitForFunction(()=>!document.querySelector('.cr-transport button').disabled||document.querySelector('.cr-stage [role=alert]'),null,{timeout:120000});
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.getByLabel('Search scores').fill(title);
 await page.locator('.cr-karaoke button').filter({hasText:artist}).click();
 await page.locator('.cr-karaoke fieldset, .cr-karaoke [role=alert]').waitFor({timeout:45000});
 assert.equal(await page.locator('.cr-karaoke [role=alert]').count(),0,await page.locator('.cr-karaoke').innerText());
 await page.getByRole('button',{name:'Add song with lyrics'}).click();await ready();
 assert.equal(await page.locator('.cr-stage [role=alert]').count(),0,await page.locator('.cr-stage').innerText());
 assert.equal(await page.locator('.cr-stagehead h2').innerText(),title);
 await page.getByRole('button',{name:'▶ Play'}).click();
 await page.waitForFunction(()=>parseFloat(document.querySelector('output').textContent)>.5);
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 for(const voice of ['male','child']){
  await page.getByLabel('Nova voice',{exact:true}).selectOption(voice);await ready();
  assert.equal(await page.locator('.cr-stage [role=alert]').count(),0,await page.locator('.cr-stage').innerText());
 }
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('chorus-room:scores:v1')).at(-1));
 assert(saved.language==='en'&&saved.parts[0].events.some(e=>e.lyric.toLowerCase()!=='la'));
 console.log('Imported real karaoke with words',{notes:saved.parts[0].events.length,seconds:saved.endTick/480*60/saved.tempoMap[0].bpm,playback:await page.evaluate(()=>window.playback)});
 await page.reload();await page.getByLabel('Search scores').fill(title);
 await page.locator('.cr-picker > .cr-catalog button').filter({hasText:title}).click();await ready();
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);console.log('Passed karaoke search, real lyric import, three voice presets, playback, persistence and mobile layout.');
}finally{await browser.close();server.close()}
