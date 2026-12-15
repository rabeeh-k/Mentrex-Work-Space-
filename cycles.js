// Local-only, bounded Cycles render worker. No input paths or executable
// arguments come from the browser. No scene data is sent to an outside service.
import {spawn,execFile} from 'node:child_process';
import {createInterface} from 'node:readline';
import {tmpdir,availableParallelism} from 'node:os';
import {mkdtemp,writeFile,readFile,rm,stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {doorLeaves,doors} from './public/office.js';

const base=fileURLToPath(new URL('.',import.meta.url));
const folder=resolve(process.env.MENTREX_SCENE_DIR||join(base,existsSync(join(base,'blender','Mentrex.blend'))?'blender':'../blender'));
const blend=join(folder,'Mentrex.blend'), script=join(folder,'render_web.py');
const blender=process.env.MENTREX_BLENDER||(process.platform==='win32'
  ?'C:/Program Files/Blender Foundation/Blender 5.1/blender.exe':'blender');
const maps=['oak_veneer_01','wood_table_001','brown_leather','rectangular_parquet'];
export function local(req){
  return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket?.remoteAddress)&&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host||'')&&
    !req.headers['x-forwarded-for']&&!req.headers.forwarded&&
    (!req.headers.origin||req.headers.origin==='http://'+req.headers.host||req.headers.origin==='https://'+req.headers.host);
}
export function textureFile(path){
  const match=/^\/source\/(4k|8k)\/([a-z0-9_]+)-(Diffuse|nor_gl|Rough)\.jpg$/.exec(path);
  if(match&&maps.includes(match[2]))return join(folder,'textures',match[1],path.split('/').pop());
}
export function capabilities(req){
  const textures=['4k','8k'].filter(size=>maps.every(name=>['Diffuse','nor_gl','Rough'].every(role=>
    existsSync(textureFile('/source/'+size+'/'+name+'-'+role+'.jpg')))));
  return {textures,cycles:local(req)&&existsSync(blend)&&existsSync(script)&&
    (blender==='blender'||existsSync(blender))&&process.env.MENTREX_CYCLES!=='off'};
}
export function cameraJob(data){
  const {eye,yaw,pitch,focal,width,height,samples,bounces,ev,aperture,focus,angles,textures}=data;
  const within=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
  if(!Array.isArray(eye)||eye.length!==3||!eye.every(v=>within(v,-100,900))||
    !within(yaw,-Math.PI,Math.PI)||!within(pitch,-1.5,1.5)||!within(focal,.1,8)||
    !Number.isInteger(width)||!Number.isInteger(height)||Math.min(width,height)<64||
    Math.max(width,height)>3840||width*height>8294400||
    ![8,32,128,256,512,1024,2048].includes(samples)||!Number.isInteger(bounces)||!within(bounces,8,16)||
    !within(ev,-2,2)||![0,1.8,2.8,4,5.6,8].includes(aperture)||!within(focus,.2,30)||
    !['original','4k','8k'].includes(textures)||!Array.isArray(angles)||angles.length!==doors.length||
    !angles.every(v=>within(v,-1,1)))return null;
  const leaves=angles.flatMap((v,i)=>doorLeaves(i,v).map(l=>[l.hx,l.hy,l.rotation]));
  return {eye,yaw,pitch,focal,width,height,samples,bounces,ev,aperture,focus,leaves,textures};
}

let memoryCheck,checkedAt=0;
export function gpuMemory(){
  if(!memoryCheck||Date.now()-checkedAt>5000){
    checkedAt=Date.now();
    memoryCheck=promisify(execFile)('nvidia-smi',['--query-gpu=memory.free,memory.total','--format=csv,noheader,nounits'],
      {windowsHide:true,timeout:3000}).then(({stdout})=>{
      const [free,total]=stdout.trim().split(/\r?\n/)[0].split(',').map(Number);
      return free>=0&&total>0&&free<=total?{free,total}:null;
    }).catch(()=>null);
  }
  return memoryCheck;
}

async function useGPU(job){
  if(process.env.MENTREX_CYCLES==='cpu')return false;
  if(process.env.MENTREX_CYCLES==='gpu')return true;
  const memory=await gpuMemory();
  const required=1450+job.width*job.height/7000+({original:0,'4k':900,'8k':3700})[job.textures];
  return !memory||memory.free>required;
}

async function run(dir,job,signal,send){
  await writeFile(join(dir,'view.json'),JSON.stringify(job));
  const child=spawn(blender,['--background','--factory-startup','--disable-autoexec',blend,
    '--python-exit-code','1','-t',String(Math.max(1,availableParallelism()-2)),'--python',script,'--',dir],
    {windowsHide:true,signal,stdio:['ignore','pipe','pipe']});
  const finished=new Promise((resolve,reject)=>{
    child.once('error',reject);
    child.once('close',code=>code===0?resolve():reject(Error('Blender exit '+code)));
  });
  child.stderr.resume();
  let device='CPU';
  const lines=createInterface({input:child.stdout});
  lines.on('line',line=>{
    if(line.startsWith('MX DEVICE ')){device=line.slice(10);send({stage:'preview',device});}
    if(line==='MX preview')readFile(join(dir,'preview.png')).then(bytes=>
      send({stage:'render',device,image:bytes.toString('base64')})).catch(()=>{});
    const progress=/Sample (\d+)\s*\/\s*(\d+)/i.exec(line);
    if(progress&&Number(progress[2])===job.samples)send({stage:'render',device,current:Number(progress[1])});
  });
  await finished;
  return {bytes:await readFile(join(dir,'final.png')),device};
}

export function cyclesService(){
  const cache=new Map();
  let active,used=0;
  return async function render(req,res,data,fail){
    const caps=capabilities(req);
    if(!caps.cycles)return fail(403,'Cycles needs a local Blender installation.');
    const job=cameraJob(data);
    if(!job||job.textures!=='original'&&!caps.textures.includes(job.textures))return fail(400,'Invalid Cycles settings.');
    const key=JSON.stringify([job,(await stat(blend)).mtimeMs,(await stat(script)).mtimeMs]);
    let result=cache.get(key);
    if(!result&&active)return fail(429,'Cycles is busy. Try again shortly.');
    res.writeHead(200,{'Content-Type':'application/x-ndjson','Cache-Control':'no-store'});
    const send=msg=>{if(!res.destroyed&&!res.writableEnded)res.write(JSON.stringify(msg)+'\n');};
    const done=(r,cached)=>send({stage:'done',device:r.device,cached,image:r.bytes.toString('base64')});
    if(result){done(result,true);res.end();return;}
    const controller=new AbortController();
    active=controller;
    res.once('close',()=>controller.abort());
    const timer=setTimeout(()=>controller.abort(),4*60*60*1000);
    const heartbeat=setInterval(()=>send({stage:'working'}),10000);
    let dir;
    try{
      send({stage:'starting'});
      dir=await mkdtemp(join(tmpdir(),'mentrex-cycles-'));
      job.gpu=await useGPU(job);
      try{result=await run(dir,job,controller.signal,send);}
      catch(error){
        if(!job.gpu||controller.signal.aborted)throw error;
        send({stage:'retry'});
        result=await run(dir,{...job,gpu:false},controller.signal,send);
      }
      cache.set(key,result);
      used+=result.bytes.length;
      while(used>96*1024*1024){
        const first=cache.keys().next().value;
        used-=cache.get(first).bytes.length;
        cache.delete(first);
      }
      done(result,false);
    }catch(error){
      if(!res.destroyed)send({stage:'error',error:'Cycles stopped. Check Blender and available memory.'});
      if(!controller.signal.aborted)console.warn('Cycles failed',error.message);
    }finally{
      clearTimeout(timer);
      clearInterval(heartbeat);
      active=null;
      res.end();
      if(dir)await rm(dir,{recursive:true,force:true,maxRetries:4}).catch(()=>{});
    }
  };
}
