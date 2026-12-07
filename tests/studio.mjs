import score from '../api/score.js';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname,resolve} from 'node:path';
import {chromium} from 'playwright-core';
const mime={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json'};
const server=createServer(async(req,res)=>{
 if(req.url.startsWith('/api/score')){await score(req,res);return}
 try{const path=resolve('dist','.'+(req.url==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));const bytes=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(bytes)}
 catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage'],headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const ready=()=>page.waitForFunction(()=>document.querySelector('.cr-transport button')?.disabled===false||document.querySelector('.cr-stage [role=alert]'),{},{timeout:90000}).then(async()=>assert.equal(await page.locator('.cr-stage [role=alert]').count(),0,await page.locator('.cr-stage').innerText()));
 await page.addInitScript(()=>{
  const orig=AudioBufferSourceNode.prototype.start;window.played=[];
  AudioBufferSourceNode.prototype.start=function(...args){
   const ch=this.buffer.getChannelData(0);let sum=0;for(let i=0;i<ch.length;i+=16)sum+=ch[i]*ch[i];
   window.played.push(Math.sqrt(sum/(ch.length/16)));return orig.apply(this,args);
  };
 });
 await page.goto('http://127.0.0.1:'+server.address().port);await ready();
 for(let n=0;n<2;n++){await page.getByRole('button',{name:'+ Add singer'}).click();await ready()}
 await page.getByRole('button',{name:'▶ Play'}).click();await page.waitForFunction(()=>parseFloat(document.querySelector('output').textContent)>.4);
 await page.getByRole('button',{name:'Pause',exact:true}).click();
 const q=page.getByLabel('Search scores');await q.fill('x-no-such-score');assert.equal(await page.locator('.cr-discover:not(.cr-karaoke) [role=status]').innerText(),'0 matching editions');
 await q.fill('Crazy Jane');const result=page.locator('.cr-discover:not(.cr-karaoke) button').filter({hasText:'Harriett Abrams'}).first();await result.waitFor();
 // Supply the exact pinned source fixture when running offline.
 if(process.env.SCORE_FIXTURE)await page.route('**/api/score?*',route=>route.fulfill({path:process.env.SCORE_FIXTURE,headers:{'Access-Control-Allow-Origin':'*'}}));
 await result.click();await page.locator('.cr-discover:not(.cr-karaoke) fieldset, .cr-discover:not(.cr-karaoke) [role=alert]').waitFor({timeout:60000});
 assert.equal(await page.locator('.cr-discover:not(.cr-karaoke) [role=alert]').count(),0,await page.locator('.cr-discover:not(.cr-karaoke)').innerText());
 await page.getByRole('button',{name:'Add to my library'}).click();await ready();
 assert.equal(await page.locator('.cr-stagehead h2').innerText(),'Crazy Jane');
 await page.getByRole('button',{name:'▶ Play'}).click();await page.waitForFunction(()=>parseFloat(document.querySelector('output').textContent)>.4);
 await page.getByRole('slider').focus();await page.getByRole('slider').press('PageUp');await page.getByRole('button',{name:'Pause',exact:true}).click();
 const rms=await page.evaluate(()=>window.played);assert(rms.length>=2&&rms.every(x=>x>.001));
 await page.reload();await q.fill('Crazy Jane');await page.locator('.cr-picker > .cr-catalog button').filter({hasText:'Crazy Jane'}).click();await ready();
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);console.log('Passed trio, discovery, import, non-silent playback, seek, reload and mobile layout.',{rms});
}finally{await browser.close();server.close()}
