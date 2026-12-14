import { appearanceOptions, defaultLook, isTint, colors, complexions, fabrics, doors, approachesDoor, move, nearbyPlayers, nearPlayer, nearSpot, roomName, speed, walkSpeed } from './office.js';
import { createOfficeRenderer, paint, portraitRenderer } from './art.js';
import { setupMeeting } from './meeting.js';

const $=id=>document.getElementById(id);
const join=$('join'), map=$('map'), connection=$('connection'), chatText=$('chat-text');
const officeRenderer=createOfficeRenderer(map);
const cameraToggle=$('camera-view');
if(officeRenderer){
  cameraToggle.hidden=false;
  cameraToggle.addEventListener('click',()=>{
    const overhead=cameraToggle.getAttribute('aria-pressed')==='false';
    officeRenderer.setOverhead(overhead);
    cameraToggle.setAttribute('aria-pressed',String(overhead));
  });
}
const interact=$('interact'), wave=$('wave'), status=$('status'), board=$('board'), scope=$('scope');
const composer=$('chat-form'), chatToggle=$('chat-toggle'), leave=$('leave');
const hud=$('hud'), menu=$('menu'), bubbleLayer=$('bubbles');
const bubbles=new Map();
let boardView=null;
function displayBoard(view){
  boardView=view;
  const draft=view?.draft;
  for(const target of [$('board-preview'),$('board-peer')]){
    const inEditor=target.id==='board-peer';
    target.hidden=!draft||draft.sender===player?.id||view.room!==player?.room||
      (inEditor?(!board.open||activeBoard?.id!==view.board):board.open);
    if(target.hidden){target.replaceChildren();continue;}
    const message=elem('p',draft.text||'Clearing the board…');
    message.dir='auto';
    target.replaceChildren(elem('strong',draft.name+' is writing on the whiteboard'),message);
    message.scrollTop=message.scrollHeight;
  }
}
function readPreference(key) {
  try { return localStorage.getItem('mentrex.'+key); } catch { return null; }
}
function savePreference(key,value) {
  try { localStorage.setItem('mentrex.'+key,value); } catch {}
}
$('name').value=readPreference('name')||'';
const audiences={
  nearby:'Message nearby teammates…',
  room:'Message this room…',
  office:'Message the office…',
};
const keyMap={arrowup:'w',arrowleft:'a',arrowdown:'s',arrowright:'d',w:'w',a:'a',s:'s',d:'d'};
const held=new Set(), sprites=new Map();
const savedColor=readPreference('color');
let zoom=1, nearbyKey='', frameView;
let meetingRoom={lockOwner:null,occupants:0,members:[]}, huddle=null, invitation=null, invitationTimer, avatarTarget=null;
let bathroomLocked=false;
const defaultDoorDirections=[-1,1,1,1,1];
const doorTargets=doors.map(()=>0), doorMotion=doors.map(()=>0), doorAngles=doors.map(()=>0);
const quality=$('quality');
const requestedQuality=new URLSearchParams(location.search).get('quality');
const savedQuality=readPreference('quality');
const qualities=['balanced','high','ultra','cycles'];
if(qualities.includes(requestedQuality))quality.value=requestedQuality;
else if(qualities.includes(savedQuality))quality.value=savedQuality;
const exposure=$('exposure'),samples=$('samples'),textures=$('source-size');
const renderingControls=[exposure,samples,$('resolution'),$('bounces'),$('aperture'),$('focus-distance'),textures];
let paused=false;
function restoreSetting(input){
  const value=readPreference(input.id);
  if(value===null)return;
  if(input.options?[...input.options].some(o=>o.value===value):Number.isFinite(+value))input.value=value;
}
renderingControls.forEach(restoreSetting);
function updateRendering(){
  const cycles=quality.value==='cycles';
  $('sampling').hidden=quality.value!=='ultra'&&!cycles;
  $('lens').hidden=!cycles;
  $('ev').textContent=exposure.value+' EV';
  $('cycles-toggle').textContent=paused?'Resume Cycles':'Pause Cycles';
  officeRenderer?.setLighting(+exposure.value,+samples.value,{
    bounces:+$('bounces').value,resolution:+$('resolution').value,textures:textures.value,
    aperture:+$('aperture').value,focus:Math.max(.2,Math.min(30,+$('focus-distance').value||3)),paused,
  });
}
for(const input of renderingControls)input.addEventListener(input===exposure?'input':'change',()=>{
  savePreference(input.id,input.value);
  updateRendering();
});
$('cycles-toggle').onclick=()=>{paused=!paused;updateRendering();};
map.addEventListener('sampling',event=>{$('progress').textContent=event.detail;});
map.addEventListener('graphics-info',event=>{$('gpu-info').textContent=event.detail;});
map.addEventListener('texture-state',event=>{$('texture-state').textContent=event.detail;});
async function updateGPU(){
  if(!menu.open||document.hidden)return;
  const info=await fetch('/gpu-memory',{cache:'no-store'}).then(r=>r.json()).catch(()=>null);
  $('gpu-usage').textContent=info?'System GPU · '+(info.total-info.free)+' / '+info.total+' MiB used':'';
}
menu.addEventListener('toggle',updateGPU);
setInterval(updateGPU,6000);
quality.onchange=()=>{
  paused=false;
  updateRendering();
  officeRenderer?.setQuality(quality.value);
  savePreference('quality',quality.value);
};
function configureSources(caps){
  quality.querySelector('[value=cycles]').disabled=!caps.cycles;
  if(quality.value==='cycles'&&!caps.cycles){
    quality.value='ultra';
    $('texture-state').textContent='Cycles is unavailable on this server.';
  }
  for(const size of caps.textures)textures.add(new Option(size.toUpperCase()+' · Original scans',size));
  restoreSetting(textures);
  updateRendering();
  officeRenderer?.setQuality(quality.value);
}
fetch('/render-capabilities').then(r=>r.json()).catch(()=>({cycles:false,textures:[]})).then(configureSources);
updateRendering();
officeRenderer?.setQuality(quality.value);
let chosen=isTint(savedColor)?savedColor:colors[0], player=null, players=[], token, events, online=false, seq=0, activeBoard, toastTimer;

const elem=(tag,text,style)=>{
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  if(style)el.className=style;
  return el;
};
function toast(message){
  clearTimeout(toastTimer);
  $('toast').textContent=message;
  toastTimer=setTimeout(()=>$('toast').textContent='',3200);
}
async function post(path,data){
  const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const body=await res.json();
  if(!res.ok) throw new Error(body.error||'The office is unavailable.');
  return body;
}
const action=(type,data={})=>post('/action',{type,token,...data});
const soundToggle=$('sound-effects');
soundToggle.checked=readPreference('sound')!=='off';
let audioContext, lastFootstep=0;
const tones={
  step:[140,95,0.07,0.055],
  message:[690,985,0.14,0.085],
  join:[440,650,0.18,0.10],
  lock:[260,130,0.17,0.10],
  interact:[390,520,0.12,0.085],
  coffee:[560,320,0.22,0.09],
  'door-open':[175,330,0.16,0.065],
  'door-close':[125,58,0.105,0.11],
};
function unlockAudio(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio||!soundToggle.checked) return;
  audioContext??=new Audio();
  if(audioContext.state==='suspended') audioContext.resume().catch(()=>{});
}
function sound(kind){
  if(!soundToggle.checked||audioContext?.state!=='running') return;
  if(kind==='flush'){
    const length=Math.round(audioContext.sampleRate*0.8);
    const buffer=audioContext.createBuffer(1,length,audioContext.sampleRate);
    const samples=buffer.getChannelData(0);
    let previous=0;
    for(let i=0;i<length;i++){
      previous=(previous+(Math.random()*2-1)*0.13)/1.13;
      samples[i]=previous*0.7*Math.sin(Math.PI*i/length)**1.4;
    }
    const source=audioContext.createBufferSource();
    source.buffer=buffer;
    source.connect(audioContext.destination);
    source.start();
    return;
  }
  const [start,end,length,volume]=tones[kind];
  const oscillator=audioContext.createOscillator(), gain=audioContext.createGain();
  const now=audioContext.currentTime;
  oscillator.type=kind==='step'||kind.startsWith('door-')?'triangle':'sine';
  oscillator.frequency.setValueAtTime(start,now);
  oscillator.frequency.exponentialRampToValueAtTime(end,now+length);
  gain.gain.setValueAtTime(volume,now);
  gain.gain.exponentialRampToValueAtTime(0.001,now+length);
  oscillator.connect(gain).connect(audioContext.destination);
  oscillator.start(now);
  oscillator.stop(now+length);
}
document.addEventListener('pointerdown',unlockAudio);
document.addEventListener('keydown',unlockAudio);
soundToggle.addEventListener('change',()=>{
  savePreference('sound',soundToggle.checked?'on':'off');
  if(soundToggle.checked) unlockAudio();
});
const meeting=setupMeeting(action,sound);
function syncMeeting(){
  meeting.enter(online&&(player?.room==='meeting'||huddle)?player?.id:null,huddle);
  meeting.update(huddle||meetingRoom);
}
function showInvitation(next){
  clearTimeout(invitationTimer);
  invitation=next;
  $('huddle-invite').hidden=!next;
  if(next){
    $('huddle-invite-name').textContent=next.name+' invited you to a call.';
    invitationTimer=setTimeout(()=>showInvitation(null),Math.max(0,next.until-Date.now()));
    sound('message');
  }
}
function positionAvatarMenu(){
  if(!avatarTarget) return;
  const target=players.find(p=>p.id===avatarTarget.id);
  const sprite=sprites.get(avatarTarget.id);
  if(!target||!sprite||!player||!nearbyPlayers(player,[target]).length){
    closeAvatarMenu();
    return;
  }
  const {width,height,avatarAnchor}=frameView;
  const [anchorX,anchorY]=avatarAnchor(sprite.x,sprite.y,46);
  const panel=$('avatar-actions');
  const left=Math.max(8,Math.min(width-panel.offsetWidth-8,anchorX-panel.offsetWidth/2));
  const top=Math.max(8,Math.min(height-panel.offsetHeight-8,anchorY-panel.offsetHeight));
  panel.style.transform='translate('+Math.round(left)+'px, '+Math.round(top)+'px)';
}
function closeAvatarMenu(){
  avatarTarget=null;
  $('avatar-actions').hidden=true;
}


const walkToggle=$('walk-view'), perspective=$('perspective');
let follow=readPreference('perspective')!=='first';
function updatePerspective(){
  perspective.textContent=follow?'First person':'Follow';
  perspective.hidden=!walking;
  officeRenderer?.setFollow(follow);
}
perspective.onclick=()=>{
  follow=!follow;
  savePreference('perspective',follow?'follow':'first');
  updatePerspective();
  perspective.blur();
};
let running=false, walking=false, drag=null, dragged=false, sentAt=0, sentDirection;
function switchView(value){
  if(!officeRenderer)return;
  release();
  walking=value;
  drag=null;
  dragged=false;
  officeRenderer.setWalking(walking);
  updatePerspective();
  map.classList.toggle('walking',walking);
  walkToggle.textContent=walking?'Floor plan':'Walk inside';
  walkToggle.setAttribute('aria-pressed',String(walking));
  cameraToggle.hidden=walking;
  document.querySelector('.zoom').hidden=walking;
  menu.open=false;
  walkToggle.blur();
  if(walking)toast('Drag to look around · Move with WASD or the arrows');
}
map.addEventListener('office-ready',()=>{
  walkToggle.hidden=false;
  walkToggle.textContent='Walk inside';
  if(player&&!walking)switchView(true);
});
map.addEventListener('office-lost',()=>{
  if(walking)switchView(false);
  walkToggle.hidden=true;
});
walkToggle.addEventListener('click',()=>switchView(!walking));
map.addEventListener('pointerdown',event=>{
  dragged=false;
  if(!walking||event.button!==0)return;
  drag={id:event.pointerId,x:event.clientX,y:event.clientY};
  map.setPointerCapture(event.pointerId);
});
map.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
  if(!dragged&&Math.hypot(dx,dy)<3)return;
  dragged=true;
  officeRenderer.look(dx,dy);
  drag.x=event.clientX;
  drag.y=event.clientY;
});
map.addEventListener('lostpointercapture',()=>{drag=null;});
function direction(){
  const dx=Number(held.has('d'))-Number(held.has('a'));
  const dy=Number(held.has('s'))-Number(held.has('w'));
  return walking?officeRenderer.direction(dx,dy):{dx,dy};
}
function sendDirection(){
  if(!online)return;
  const {dx,dy}=direction();
  sentAt=performance.now();
  sentDirection={dx,dy};
  action('move',{dx,dy,walking:!running,seq:++seq}).catch(()=>{});
}
function release(){
  running=false;
  if(!held.size)return;
  held.clear();sendDirection();
}
setInterval(()=>{if(held.size)sendDirection();},250);
function setOnline(value, label){
  online=value;
  connection.textContent=label;
  status.disabled=!value;
  chatToggle.disabled=!value;
  chatText.disabled=!value;
  composer.querySelector('button[type=submit]').disabled=!value;
}
function rememberBubble(message) {
  bubbles.get(message.sender)?.element.remove();
  const element=elem('div',null,'bubble');
  const sender=message.scope==='direct'?message.name+' · Direct':message.name;
  element.append(elem('strong',sender),elem('span',message.text));
  element.style.visibility='hidden';
  bubbleLayer.append(element);
  bubbles.set(message.sender,{element,expires:performance.now()+Math.min(11_000,4_500+message.text.length*36)});
  $('chat-announcement').textContent=sender+': '+message.text;
}
function placeBubbles(now,cameraTops) {
  const placed=[];
  for(const [id,{element,expires}] of [...bubbles].reverse()){
    const sprite=sprites.get(id);
    if(now>=expires||!sprite){
      element.remove();
      bubbles.delete(id);
      continue;
    }
    const {width,height,avatarAnchor}=frameView;
    const [anchorX,nameTop]=avatarAnchor(sprite.x,sprite.y,41);
    const anchorY=cameraTops.get(id)??nameTop;
    const w=element.offsetWidth, h=element.offsetHeight;
    const left=Math.round(Math.max(8,Math.min(width-w-8,anchorX-w/2)));
    let top=Math.min(height-h-12,anchorY-h-8);
    for(const other of placed){
      if(left<other.right&&left+w>other.left&&top<other.bottom&&top+h>other.top){
        top=other.top-h-6;
      }
    }
    top=Math.round(Math.max(8,top));
    placed.push({left,right:left+w,top,bottom:top+h});
    element.style.left=left+'px';
    element.style.top=top+'px';
    element.style.setProperty('--tail',Math.round(anchorX-left)+'px');
    element.style.visibility='visible';
  }
}
function renderNearby(){
  const people=online&&player?nearbyPlayers(player,players):[];
  const key=JSON.stringify(people.map(person=>[person.id,person.name]));
  if(key===nearbyKey) return;
  nearbyKey=key;
  const selected=scope.selectedOptions[0];
  const options=people.map(person=>new Option('To '+person.name,'direct:'+person.id));
  if(selected?.value.startsWith('direct:')&&!options.some(option=>option.value===selected.value)){
    options.push(new Option(selected.text,selected.value));
  }
  $('direct-options').replaceChildren(...options);
  scope.value=selected?.value||'nearby';
}
for(const [index,color] of colors.entries()){
  const names=['Mint','Amber','Lavender','Blue','Rose','Lime'];
  const button=elem('button');
  button.type='button';
  button.title=names[index];
  button.setAttribute('aria-label',names[index]+' avatar');
  button.style.setProperty('--swatch',color);
  button.setAttribute('aria-pressed',String(color===chosen));
  $('swatches').append(button);
  button.addEventListener('click',()=>{
    chosen=color;
    for(const swatch of $('swatches').children) swatch.setAttribute('aria-pressed',String(swatch===button));
  });
}
const wardrobe=$('wardrobe');
const savedTone=Number(readPreference('complexion'));
let complexion=complexions.includes(savedTone)?savedTone:1;
let denim=isTint(readPreference('denim'))?readPreference('denim'):fabrics[0];
const look={...defaultLook};
for(const [key,values] of Object.entries(appearanceOptions)){
  if(values.includes(readPreference(key)))look[key]=readPreference(key);
}
function currentOutfit(){return {color:chosen,denim,complexion,...look};}
let draft, portrait, faceView=false, renderVersion=0;
const palettes=[
  ['shirts','color',colors],['trousers','denim',fabrics],
  ['tones','complexion',complexions,['#f5c6a2','#e9aa80','#c58a65','#a16a4d','#804b33','#603b2a']],
  ['footwear','shoes',appearanceOptions.shoes],['hair','hair',appearanceOptions.hair],
  ['characters','character',appearanceOptions.character,['Noah','Mira','Eli','Zara']],
  ['patterns','pattern',appearanceOptions.pattern],['eyewear','eyewear',appearanceOptions.eyewear],
  ['build','fit',appearanceOptions.fit],
];
async function showOutfit(){
  const revision=++renderVersion;
  const fixedFrames=draft.character==='tweed';
  $('eyewear').previousElementSibling.textContent=fixedFrames?'Glasses included with Eli':'Glasses';
  for(const button of $('eyewear').children)button.disabled=fixedFrames;
  for(const button of wardrobe.querySelectorAll('button[data-key]')){
    button.setAttribute('aria-pressed',String(String(draft[button.dataset.key])===button.dataset.value));
  }
  for(const custom of wardrobe.querySelectorAll('input[type=color]'))custom.value=draft[custom.dataset.key];
  if(!portrait)return;
  const pending=setTimeout(()=>{$('outfit-message').textContent='Loading character…';},200);
  try{
    await portrait(draft,Number($('turn-avatar').value)*Math.PI/180,faceView);
    if(revision===renderVersion)$('outfit-message').textContent='';
  }catch{
    if(revision===renderVersion)$('outfit-message').textContent='Preview unavailable. Select another character to retry.';
  }finally{clearTimeout(pending);}
}
for(const [id,key,options,labels=options] of palettes){
  const group=$(id);
  const caption=group.previousElementSibling.textContent;
  options.forEach((value,i)=>{
    const button=elem('button');
    button.type='button';
    button.dataset.key=key;
    button.dataset.value=value;
    const label=String(labels[i]);
    if(group.classList.contains('swatches')){
      if(value==='natural'){
        button.textContent='↺';
        button.title='Original color';
      }else button.style.setProperty('--swatch',label);
      button.setAttribute('aria-label',caption+' '+(value==='natural'?'original':i+1));
    }else button.textContent=label[0].toUpperCase()+label.slice(1);
    button.onclick=()=>{draft[key]=value;showOutfit();};
    group.append(button);
  });
  if(key==='color'||key==='denim'){
    const custom=elem('input');
    custom.type='color';
    custom.dataset.key=key;
    custom.setAttribute('aria-label','Custom '+caption.toLowerCase()+' color');
    custom.oninput=()=>{draft[key]=custom.value;showOutfit();};
    group.append(custom);
  }
}
$('shuffle-outfit').onclick=()=>{
  for(const [,key,options] of palettes)draft[key]=options[Math.floor(Math.random()*options.length)];
  showOutfit();
};
function tab(details){
  $('clothing-tab').setAttribute('aria-pressed',String(!details));
  $('details-tab').setAttribute('aria-pressed',String(details));
  $('clothing-panel').hidden=details;
  $('details-panel').hidden=!details;
}
$('clothing-tab').onclick=()=>tab(false);
$('details-tab').onclick=()=>tab(true);
function setZoom(face){
  faceView=face;
  $('portrait-zoom').setAttribute('aria-pressed',String(face));
  $('portrait-zoom').textContent=face?'Full body':'Face';
  showOutfit();
}
$('portrait-zoom').onclick=()=>setZoom(!faceView);
const spin=$('turn-avatar'), portraitCanvas=$('portrait');
spin.oninput=showOutfit;
let startDrag;
portraitCanvas.onpointerdown=event=>{
  startDrag=event.clientX-Number(spin.value);
  portraitCanvas.setPointerCapture(event.pointerId);
};
portraitCanvas.onpointermove=event=>{
  if(!portraitCanvas.hasPointerCapture(event.pointerId))return;
  spin.value=((event.clientX-startDrag+540)%360)-180;
  showOutfit();
};
$('customize-live').onclick=$('customize-join').onclick=async()=>{
  release();
  menu.open=false;
  draft=currentOutfit();
  $('outfit-message').textContent='';
  spin.value=15;
  tab(false);
  wardrobe.showModal();
  setZoom(false);
  if(!portrait){
    $('outfit-message').textContent='Loading preview…';
    try{
      portrait=await portraitRenderer(portraitCanvas);
      await showOutfit();
    }catch{
      $('outfit-message').textContent='3D preview unavailable. You can still save your choices.';
    }
  }
};
$('cancel-outfit').onclick=()=>wardrobe.close();
$('save-outfit').onclick=async()=>{
  const outfit={...draft};
  try{
    if(player)await action('appearance',outfit);
    chosen=outfit.color;
    denim=outfit.denim;
    complexion=outfit.complexion;
    for(const key of Object.keys(look))look[key]=outfit[key];
    for(const [key,value] of Object.entries(outfit))savePreference(key,String(value));
    Array.from($('swatches').children).forEach((button,i)=>button.setAttribute('aria-pressed',String(colors[i]===chosen)));
    wardrobe.close();
  }catch(error){$('outfit-message').textContent=error.message;}
};
const preview={x:255,y:306,dir:'down',id:'preview',name:'Start here'};
let lastFrame=0;
function frame(now){
  const elapsed=Math.min(0.04,(now-lastFrame)/1000);
  lastFrame=now;
  const previousLocal=sprites.get(player?.id);
  const drawn=player?players.map(p=>{
    const previous=sprites.get(p.id)||p;
    const predictive=p.id===player.id&&held.size&&!p.seat;
    const settle=1-Math.exp(-elapsed*(predictive?4:p.moving?13:18));
    const next={...p,x:previous.x+(p.x-previous.x)*settle,y:previous.y+(p.y-previous.y)*settle};
    if(p.id===player.id){
      const {dx,dy}=direction();
      const magnitude=Math.hypot(dx,dy);
      if(magnitude&&online){
        next.seat=null;
        next.working=false;
        next.walking=!running;
        const stride=(running?speed:walkSpeed)*elapsed/magnitude;
        Object.assign(next,move(next,dx*stride,dy*stride,Boolean(meetingRoom.lockOwner),bathroomLocked));
        next.moving=next.x!==previous.x||next.y!==previous.y;
        next.dir=Math.abs(dx)>=Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');
        if(walking&&now-sentAt>70&&sentDirection&&Math.hypot(dx-sentDirection.dx,dy-sentDirection.dy)>.025)sendDirection();
      }
    }
    if((next.seat||!next.moving)&&Math.hypot(p.x-next.x,p.y-next.y)<.02){next.x=p.x;next.y=p.y;}
    if(p.id===player.id&&next.moving&&now-lastFootstep>(running?305:485)){
      lastFootstep=now;
      sound('step');
    }
    sprites.set(p.id,next);return next;
  }):[{...preview,...currentOutfit()}];
  const local=drawn.find(p=>p.id===player?.id);
  for(const [index,door] of doors.entries()){
    let target=doorTargets[index];
    const axis=door[2]>door[3]?'y':'x';
    const locked=index===3&&meetingRoom.lockOwner&&local?.room!=='meeting'||
      index===4&&bathroomLocked&&local?.room!=='toilet';
    // Start moving on local input while the shared door event is in flight.
    if(!target&&!locked&&previousLocal&&local?.moving&&held.size&&approachesDoor(door,previousLocal,local)){
      target=Math.sign(local[axis]-previousLocal[axis]);
    }
    const delta=target-doorMotion[index];
    const opening=Math.abs(target)>Math.abs(doorMotion[index]);
    doorMotion[index]+=Math.sign(delta)*Math.min(Math.abs(delta),elapsed*(opening?4.1:2.4));
    if(target&&local&&!locked){
      const [x,y,w,h]=door, horizontal=w>h;
      const along=horizontal?local.x-x:local.y-y;
      const distance=Math.abs(local[axis]-(horizontal?y+h/2:x+w/2));
      if(along>=0&&along<=Math.max(w,h)&&distance<23&&target*doorMotion[index]>=0){
        // Keep a sprint ahead of the near plane even on a delayed frame.
        doorMotion[index]=target*Math.max(Math.abs(doorMotion[index]),Math.min(1,(23-distance)/18));
      }
    }
    const fraction=Math.abs(doorMotion[index]);
    doorAngles[index]=Math.sign(doorMotion[index])*fraction*fraction*(3-2*fraction);
  }
  const localId=player?.id||preview.id;
  const notes=boardView?.room===player?.room?boardView:null;
  const boardText=board.open&&activeBoard?.id===notes?.board?$('board-text').value:notes?.draft?.text??notes?.saved;
  const scene={meetingLocked:Boolean(meetingRoom.lockOwner),bathroomLocked,doorAngles,boardText};
  frameView=officeRenderer?.render(drawn,localId,now,zoom,scene)??paint(map,drawn,localId,now,zoom,scene);
  if(frameView){
    const cameraTops=meeting.placeCameras(frameView,sprites);
    if(bubbles.size) placeBubbles(now,cameraTops);
    positionAvatarMenu();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function connect(session){
  token=session.token;
  player=session.player;
  events?.close();
  const stream=new EventSource('/events?token='+encodeURIComponent(token));
  events=stream;
  setOnline(false,'Connecting');
  stream.addEventListener('open',()=>{setOnline(true,'Live');sendDirection();});
  stream.addEventListener('state',event=>{
    players=JSON.parse(event.data);
    const current=players.find(p=>p.id===player?.id);
    if(!current)return;
    const roomChanged=player.room!==current.room;
    player=current;
    bathroomLocked=players.some(person=>person.room==='toilet');
    if(roomChanged&&board.open) board.close();
    if(roomChanged)displayBoard(boardView?.room===player.room?boardView:null);
    if(roomChanged) syncMeeting();
    if($('energy').value!==player.energy){
      $('energy').value=player.energy;
      $('energy-value').textContent=player.energy+'%';
    }
    if(roomChanged&&player.room==='meeting') sound('join');
    const activeIds=new Set(players.map(p=>p.id));
    for(const id of sprites.keys()) if(!activeIds.has(id))sprites.delete(id);
    if(status.value!==player.status) status.value=player.status;
    renderNearby();
    const spot=nearSpot(player,players), target=nearPlayer(player,players);
    interact.hidden=interact.disabled=!online||(!spot&&!player.seat);
    interact.lastElementChild.textContent=player.working?'Stop work':player.seat?'Stand up':spot?.label||'Interact';
    wave.hidden=wave.disabled=!online||!target;
    wave.lastElementChild.textContent=target?'Wave to '+target.name:'Wave';
  });
  stream.addEventListener('doors',event=>{
    const {index,open,direction,initial,directions}=JSON.parse(event.data);
    if(initial){
      for(const key of doors.keys()){
        doorTargets[key]=doorMotion[key]=initial[key]?(directions?.[key]||defaultDoorDirections[key]):0;
      }
      return;
    }
    if(!doors[index]||!player) return;
    doorTargets[index]=open?(direction||defaultDoorDirections[index]):0;
    const [x,y,w,h]=doors[index];
    if(Math.hypot(player.x-(x+w/2),player.y-(y+h/2))<115) sound(open?'door-open':'door-close');
  });
  stream.addEventListener('meeting',event=>{meetingRoom=JSON.parse(event.data);syncMeeting();});
  stream.addEventListener('near-call',event=>{
    huddle=JSON.parse(event.data);
    showInvitation(null);
    syncMeeting();
  });
  stream.addEventListener('near-call-invite',event=>showInvitation(JSON.parse(event.data)));
  stream.addEventListener('office-sound',event=>{
    if(JSON.parse(event.data).kind==='flush') sound('flush');
  });
  stream.addEventListener('meeting-signal',event=>meeting.signal(JSON.parse(event.data)));
  stream.addEventListener('meeting-relay',event=>meeting.receivedRelay(JSON.parse(event.data)));
  stream.addEventListener('chat',event=>{
    const message=JSON.parse(event.data);
    rememberBubble(message);
    if(message.sender!==player?.id) sound('message');
  });
  stream.addEventListener('notice',event=>toast(JSON.parse(event.data).text));
  stream.addEventListener('board-view',event=>displayBoard(JSON.parse(event.data)));
  stream.addEventListener('board',event=>{
    const revision=JSON.parse(event.data);
    if(board.open&&revision.sender!==player?.id&&activeBoard?.id===revision.board&&revision.text!==activeBoard.previous){
      $('board-error').textContent='The board changed. Reopen it to see the latest notes.';
    }
  });
  stream.addEventListener('error',()=>{
    release();
    setOnline(false,'Reconnecting');
    displayBoard(null);
    if(board.open)$('board-error').textContent='Live preview paused. Reopen the board after reconnecting to share drafts.';
    huddle=null;
    showInvitation(null);
    closeAvatarMenu();
    meeting.enter(null);
    interact.hidden=interact.disabled=wave.hidden=wave.disabled=true;
    players=[];
    renderNearby();
    if(stream.readyState===EventSource.CLOSED){
      resetOffice('Connection expired. Enter again to rejoin.');
    }
  });
}
join.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=join.querySelector('[type=submit]');
  button.disabled=true;$('join-error').textContent='';
  try{
    const name=$('name').value.trim();
    connect(await post('/join',{name,...currentOutfit()}));
    savePreference('name',name);
    savePreference('color',chosen);
    join.hidden=true;
    hud.hidden=false;
    if(!walkToggle.hidden)switchView(true);
    document.activeElement.blur();
  }catch(error){$('join-error').textContent=error.message;}
  finally{button.disabled=false;}
});
function resetOffice(message='') {
  if(walking)switchView(false);
  events?.close();
  events=null;
  if(board.open)board.close();
  displayBoard(null);
  held.clear();
  sprites.clear();
  bubbles.clear();
  bubbleLayer.replaceChildren();
  $('chat-announcement').textContent='';
  players=[];
  player=null;
  token=null;
  huddle=null;
  bathroomLocked=false;
  doorTargets.fill(0);doorMotion.fill(0);doorAngles.fill(0);
  meetingRoom={lockOwner:null,occupants:0,members:[]};
  showInvitation(null);
  closeAvatarMenu();
  meeting.enter(null);
  zoom=1;
  scope.value='nearby';
  showChat(false);
  chatText.value='';
  hud.hidden=true;
  menu.open=false;
  join.hidden=false;
  interact.hidden=interact.disabled=wave.hidden=wave.disabled=true;
  $('join-error').textContent=message;
  setOnline(false,'Offline');
  renderNearby();
  updateAudience();
}
leave.addEventListener('click',async()=>{
  try {
    release();
    if(online) await action('leave');
  } catch(error) {
    toast(error.message);
  } finally {
    resetOffice();
  }
});
for(const [id,delta] of [['zoom-out',-0.3],['zoom-in',0.3]]){
  $(id).addEventListener('click',()=>{zoom=Math.max(1,Math.min(4,zoom+delta));});
}
function showChat(visible) {
  composer.hidden=!visible;
  chatToggle.setAttribute('aria-expanded',String(visible));
  if(visible){
    menu.open=false;
    chatText.focus();
  }else{
    document.activeElement?.blur();
  }
}
chatToggle.addEventListener('click',()=>showChat(composer.hidden));
$('chat-close').addEventListener('click',()=>showChat(false));
map.addEventListener('click',event=>{
  if(dragged)return;
  if(!online||!player||!frameView) return;
  const {scale,avatarAnchor}=frameView;
  const target=nearbyPlayers(player,players).find(person=>{
    const sprite=sprites.get(person.id);
    if(!sprite) return false;
    const [left,top]=avatarAnchor(sprite.x,sprite.y,16);
    return Math.abs(event.offsetX-left)<15*scale
      && Math.abs(event.offsetY-top)<24*scale;
  });
  if(!target){closeAvatarMenu();return;}
  avatarTarget=target;
  $('avatar-action-name').textContent=target.name;
  $('avatar-actions').hidden=false;
  positionAvatarMenu();
});
$('avatar-message').addEventListener('click',()=>{
  if(!avatarTarget) return;
  scope.value='direct:'+avatarTarget.id;
  closeAvatarMenu();
  updateAudience();
  showChat(true);
});
$('avatar-call').addEventListener('click',async()=>{
  if(!avatarTarget) return;
  const target=avatarTarget;
  closeAvatarMenu();
  try{
    await action('near-call-invite',{target:target.id});
    toast('Call invitation sent to '+target.name);
  }catch(error){toast(error.message);}
});
for(const [id,accept] of [['huddle-accept',true],['huddle-decline',false]]){
  $(id).addEventListener('click',async()=>{
    if(!invitation) return;
    const {from}=invitation;
    showInvitation(null);
    document.activeElement?.blur();
    try{await action('near-call-reply',{from,accept});}
    catch(error){toast(error.message);}
  });
}
async function interactWithOffice(){
  if(interact.disabled)return;
  try{
    const info=await action('interact');
    sound(info.notice?.startsWith('Coffee')?'coffee':'interact');
    if(info.notice)toast(info.notice);
    if(info.board){
      release();
      activeBoard={id:info.board,edit:info.edit,previous:info.text,seq:0};
      $('board-text').value=info.text;
      updateBoardCount();
      $('board-room').textContent=roomName(player.room);
      $('board-error').textContent='';
      board.showModal();
      displayBoard(boardView);
    }
  }catch(error){toast(error.message);}
}
interact.addEventListener('click',()=>{interact.blur();interactWithOffice();});
wave.addEventListener('click',()=>action('wave').catch(error=>toast(error.message)));
status.addEventListener('change',()=>action('status',{status:status.value}).catch(error=>{
  status.value=player.status;toast(error.message);
}));
function updateAudience(){
  chatText.placeholder=audiences[scope.value]||'Direct message…';
}
scope.addEventListener('change',updateAudience);
$('chat-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const text=chatText.value;
  if(!text.trim())return;
  const [audience,target]=scope.value.split(':');
  const button=composer.querySelector('button[type=submit]');
  button.disabled=true;
  try{
    await action('chat',{text,scope:target?'direct':audience,target});
    if(chatText.value===text){
      chatText.value='';
      showChat(false);
    }
  }catch(error){toast(error.message);}
  finally{button.disabled=!online;}
});
function updateBoardCount(){
  const notes=$('board-text');
  $('board-count').textContent=notes.value.length+' / '+notes.maxLength;
}
$('board-text').addEventListener('input',()=>{
  updateBoardCount();
  const editor=activeBoard;
  if(!editor||editor.pending)return;
  // Send the latest value at most ten times a second, even while typing continuously.
  editor.pending=setTimeout(async()=>{
    editor.pending=null;
    if(!board.open||activeBoard!==editor||!online)return;
    try{
      await action('board-preview',{board:editor.id,edit:editor.edit,seq:++editor.seq,text:$('board-text').value});
    }catch(error){
      if(board.open&&activeBoard===editor)$('board-error').textContent=error.message;
    }
  },100);
});
board.addEventListener('close',()=>{
  const editor=activeBoard;
  activeBoard=null;
  clearTimeout(editor?.pending);
  if(editor&&online&&!editor.saved)action('board-preview',{board:editor.id,edit:editor.edit,close:true}).catch(()=>{});
  displayBoard(boardView);
});
$('board-close').addEventListener('click',()=>board.close());
$('board-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const save=event.currentTarget.querySelector('[type=submit]');
  save.disabled=true;
  const editor=activeBoard;
  clearTimeout(editor.pending);
  editor.pending=null;
  try{
    await action('board',{board:editor.id,text:$('board-text').value,previous:editor.previous});
    if(activeBoard!==editor)return;
    editor.saved=true;
    board.close();toast('Whiteboard saved');
  }catch(error){$('board-error').textContent=error.message;}
  finally{save.disabled=false;}
});
$('invite').addEventListener('click',async()=>{
  const link=new URL('/',location.href).href;
  const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  if(!local){
    try{await navigator.clipboard.writeText(link);toast('Invite link copied');return;}catch{}
  }
  release();
  $('invite-link').value=link;
  $('invite-dialog').querySelector('p').textContent=local
    ? 'For another tab on this device, use this link. For a teammate, replace localhost with the host computer’s LAN address, or use a hosted URL.'
    : 'Share this link with a teammate to enter the same office.';
  $('invite-dialog').showModal();
  $('invite-link').select();
});
$('invite-close').addEventListener('click',()=>$('invite-dialog').close());
window.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!document.querySelector('dialog[open]')){
    if(avatarTarget) closeAvatarMenu();
    else if(!composer.hidden) showChat(false);
    else if(menu.open){menu.open=false;document.activeElement?.blur();}
    return;
  }
  if(!online||event.metaKey||event.ctrlKey||event.altKey||document.querySelector('dialog[open]')||event.target.matches('input,textarea,select'))return;
  const key=event.key.toLowerCase();
  if(key==='shift'&&!running){running=true;sendDirection();}
  if(keyMap[key]){
    event.preventDefault();
    if(!held.has(keyMap[key])){held.add(keyMap[key]);sendDirection();}
  }else if(!event.repeat&&key==='v'&&!walkToggle.hidden)switchView(!walking);
  else if(!event.repeat&&key==='c'&&walking)perspective.click();
  else if(event.target.matches('button,summary'))return;
  else if(!event.repeat&&key==='e')interactWithOffice();
  else if(!event.repeat&&key==='f'&&!wave.disabled)wave.click();
  else if(key==='enter'){event.preventDefault();showChat(true);}
});
window.addEventListener('keyup',event=>{
  if(event.key==='Shift'){running=false;sendDirection();}
  const key=keyMap[event.key.toLowerCase()];
  if(key&&held.delete(key))sendDirection();
});
window.addEventListener('blur',release);
window.addEventListener('pagehide',()=>meeting.enter(null));
document.addEventListener('focusin',event=>{if(event.target.matches('input,textarea,select'))release();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
for(const button of document.querySelectorAll('.touch button')){
  const key=button.dataset.key;
  button.addEventListener('pointerdown',event=>{
    if(!online)return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    held.add(key);sendDirection();
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    button.addEventListener(type,()=>{if(held.delete(key))sendDirection();});
  }
}
