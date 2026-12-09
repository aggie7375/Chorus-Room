import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {chromium} from 'playwright-core';

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.wasm':'application/wasm'};
const server=createServer(async(req,res)=>{
 try{
  const path=resolve('dist','.'+(req.url==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));
  const bytes=await readFile(path);
  res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:1050}});
 const errors=[],requests=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('request',request=>requests.push(request.url()));
 await page.addInitScript(()=>{
  localStorage.setItem('chorus-room:scores:v1',JSON.stringify([{id:'old-song',title:'Retired song',parts:[]}]));
  window.played=[];
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
   window.played.push(this.buffer);
   return start.apply(this,args);
  };
 });
 // Record the real frame chosen by each upstream head in a test-only response.
 await page.route('**/DuetPage*.js',async route=>{
  const response=await route.fetch();
  let source=await response.text();
  const marker='i=t.message(n,s(e));';
  assert(source.includes(marker),'Update test probe when the upstream head bundle changes');
  source=source.replace(marker,marker+`window.headFrames??={};window.headFrameIds??=new WeakMap();if(!window.headFrameIds.has(t))window.headFrameIds.set(t,String(window.headFrameId=(window.headFrameId||0)+1));window.headFrames[window.headFrameIds.get(t)]={time:e,frame:n,rate:t.sampleRate,hop:t.hop,rms:i.t.outRms,f0:i.t.f0};`);
  await route.fulfill({response,body:source});
 });
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.waitForFunction(()=>{const button=document.querySelector('.cr-transport button');return button&&!button.disabled},null,{timeout:60000});
 assert.equal(await page.getByRole('heading',{name:'Auld Lang Syne',exact:true}).count(),1);
 assert.equal(await page.getByRole('textbox').count(),0);
 assert.equal(await page.getByRole('option').filter({hasText:'Verse'}).count(),5);
 assert.equal(await page.locator('.cr-singer canvas').count(),3);
 assert.equal(await page.evaluate(()=>localStorage.getItem('chorus-room:scores:v1')),null);
 const defaults=await page.locator('.cr-role select').evaluateAll(selects=>selects.map(s=>s.value));
 assert.deepEqual(defaults,['alto','middle','low']);
 // Audit the actual audible solo mixes against independently decoded source stems.
 for(const name of ['Nova','Milo','Pip']){
  await page.getByRole('button',{name:'Solo '+name,exact:true}).click();
  await page.waitForTimeout(50);
  await page.getByRole('button',{name:'▶ Play',exact:true}).click();
  await page.waitForTimeout(100);
  await page.getByRole('button',{name:'Pause',exact:true}).click();
  await page.getByRole('button',{name:'Solo '+name,exact:true}).click();
  await page.waitForTimeout(50);
 }
 const correlations=await page.evaluate(async()=>{
  const context=new AudioContext();
  const ids=['alto','middle','low'];
  const references=await Promise.all(ids.map(async id=>context.decodeAudioData(await (await fetch('/choir/auld-lang-syne/'+id+'.mp3')).arrayBuffer())));
  const correlation=(a,b)=>{
   let dot=0,aa=0,bb=0;
   for(let i=0;i<Math.min(a.length,b.length);i+=96){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i]}
   return dot/Math.sqrt(aa*bb);
  };
  const matrix=window.played.slice(0,3).map(buffer=>references.map(reference=>correlation(buffer.getChannelData(0),reference.getChannelData(0))));
  await context.close();return matrix;
 });
 for(let i=0;i<3;i++){
  assert(correlations[i][i]>.999);
  for(let j=0;j<3;j++)if(i!==j)assert(Math.abs(correlations[i][j])<.98);
 }
 // Change each assignment and check the one-to-one mapping remains intact.
 await page.getByLabel('Nova part',{exact:true}).selectOption('low');
 await page.getByLabel('Milo part',{exact:true}).selectOption('alto');
 await page.getByLabel('Pip part',{exact:true}).selectOption('middle');
 assert.deepEqual(await page.locator('.cr-role select').evaluateAll(selects=>selects.map(s=>s.value)),['low','alto','middle']);
 for(const [name,id] of [['Nova','alto'],['Milo','middle'],['Pip','low']])await page.getByLabel(name+' part',{exact:true}).selectOption(id);
 await page.waitForTimeout(100);
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await page.waitForFunction(()=>parseFloat(document.querySelector('input[type=range]').value)>2);
 await page.waitForFunction(()=>Object.keys(window.headFrames||{}).length===3&&Object.values(window.headFrames).every(frame=>frame.rms>.01));
 const opening=await page.evaluate(()=>window.headFrames);
 assert.equal(Object.keys(opening).length,3);
 assert(Object.values(opening).every(frame=>frame.rms>.01));
 // A complete uninterrupted performance reaches the final chorus and stops.
 await page.waitForFunction(()=>document.querySelector('.cr-transport button').textContent==='▶ Play'&&Number(document.querySelector('input[type=range]').value)>218,null,{timeout:240000});
 await page.getByRole('combobox',{name:'Song section'}).selectOption('Verse 5');
 await page.waitForFunction(()=>Object.values(window.headFrames).length===3&&Object.values(window.headFrames).every(value=>value.time>174));
 const atVerse5=await page.evaluate(()=>window.headFrames);
 assert(Object.values(atVerse5).every(v=>v.time>174));
 for(const value of Object.values(atVerse5))assert.equal(value.frame,Math.floor(value.time*value.rate/value.hop+1e-6));
 await page.getByRole('button',{name:'▶ Play',exact:true}).click();
 await page.waitForTimeout(400);
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 await page.getByRole('button',{name:'Restart song',exact:true}).click();
 await page.waitForTimeout(100);
 assert.equal(await page.getByRole('slider').inputValue(),'0');
 await page.screenshot({path:'docs/studio.png'});
 await page.setViewportSize({width:390,height:844});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.screenshot({path:'/tmp/chorus-narrow.png'});
 assert(requests.filter(url=>url.includes('/choir/')).every(url=>url.includes('/auld-lang-syne/')));
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({result:'Passed full uninterrupted playback, distinct solo sources, every assignment, seek, restart, old-song removal and narrow layout',correlations,openingFrames:opening},null,2));
}finally{await browser.close();server.close()}
