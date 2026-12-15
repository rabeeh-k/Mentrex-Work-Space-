// Usage: node scripts/compare-office.mjs <Playwright installation directory>
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { mkdir,readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { officeServer } from '../server.js';

const tools=createRequire(resolve(process.argv[2],'package.json'));
const {chromium}=tools('playwright-core');
const {PNG}=tools('pngjs');
const out=resolve('blender/comparison');
await mkdir(out,{recursive:true});
const server=officeServer();
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try {
  browser=await chromium.launch({args:['--enable-gpu'],channel:'chromium'});
  const page=await browser.newPage({viewport:{width:896,height:560}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  // Keep this capture separate from the multiplayer client and its HUD.
  await page.route('**/capture',route=>route.fulfill({contentType:'text/html',
    body:'<!doctype html><style>canvas{position:absolute;inset:0;width:100vw;height:100vh}</style><canvas></canvas>'}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/capture');
  await page.evaluate(async()=>{
    const {createOfficeRenderer}=await import('/art.js');
    window.office=createOfficeRenderer(document.querySelector('canvas'));
    window.tick=performance.now();
  });
  await page.waitForSelector('[data-doors=blender][data-actors=ready][data-surfaces=ready][data-probes=ready]');
  const views=[['desk',246,346,-90,0,'one'],['lounge',199,618,-102,0,'hangout'],
    ['brewer',462,528,314,50,'kitchen'],['wash',473,569,616,36,'toilet']];
  for(const mode of ['high','ultra']){
    for(const [name,x,y,dx,dy,room] of views){
      const result=await page.evaluate(async({x,y,dx,dy,room,mode})=>{
        const canvas=document.querySelector('.office-3d');
        const gl=canvas.getContext('webgl2');
        const player={id:'test',x,y,dir:'up',room,name:'Walker',color:'#73dec1'};
        office.setQuality(mode);
        office.setWalking(true);
        office.setFollow(false);
        office.look(dx,dy);
        for(let i=0;i<900;i++){
          await new Promise(requestAnimationFrame);
          office.render([player],player.id,window.tick+=100,1,{doorAngles:[0,0,0,0,0]});
          if(i===0&&Number(canvas.dataset.samples)!==0)throw Error('Stale trace history');
          if(i>=9&&(mode==='high'||canvas.dataset.samples==='128'))break;
        }
        return [Number(canvas.dataset.samples),gl.getError()];
      },{x,y,dx,dy,room,mode});
      assert.deepEqual(result,[mode==='ultra'?128:0,0]);
      const actual=PNG.sync.read(await page.screenshot({path:resolve(out,mode+'-'+name+'.png')}));
      const reference=PNG.sync.read(await readFile(resolve(out,'cycles-'+name+'.png')));
      assert.equal(actual.width,reference.width);
      assert.equal(actual.height,reference.height);
      let sum=0;
      for(let i=0;i<actual.data.length;i++)if(i%4!==3)sum+=Math.abs(actual.data[i]-reference.data[i]);
      console.log(mode,name,(sum/(3*actual.width*actual.height)).toFixed(2));
    }
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  server.closeAllConnections();
  server.close();
}
