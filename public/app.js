import { colors, doors, move, nearbyPlayers, nearPlayer, nearSpot, roomName, spawn, speed } from './office.js';
import { createOfficeRenderer, paint } from './art.js';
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
let chosen=colors.includes(savedColor)?savedColor:colors[0], player=null, players=[], token, events, online=false, seq=0, activeBoard, toastTimer;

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


function direction(){
  return {
    dx:Number(held.has('d'))-Number(held.has('a')),
    dy:Number(held.has('s'))-Number(held.has('w')),
  };
}
function sendDirection(){
  if(!online)return;
  const {dx,dy}=direction();
  action('move',{dx,dy,seq:++seq}).catch(()=>{});
}
function release(){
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
const preview={...spawn,id:'preview',color:colors[0],name:'Start here'};
let lastFrame=0;
function frame(now){
  const elapsed=Math.min(0.04,(now-lastFrame)/1000);
  lastFrame=now;
  const drawn=player?players.map(p=>{
    const previous=sprites.get(p.id)||p;
    const next={...p,x:previous.x+(p.x-previous.x)*0.28,y:previous.y+(p.y-previous.y)*0.28};
    if(p.id===player.id){
      const {dx,dy}=direction();
      const magnitude=Math.hypot(dx,dy);
      if(magnitude&&online){
        next.seat=null;
        next.working=false;
        const stride=speed*elapsed/magnitude;
        Object.assign(next,move(next,dx*stride,dy*stride,Boolean(meetingRoom.lockOwner),bathroomLocked));
        next.moving=next.x!==previous.x||next.y!==previous.y;
        next.dir=dx?(dx<0?'left':'right'):(dy<0?'up':'down');
      }
    }
    if(next.seat){next.x=p.x;next.y=p.y;}
    if(p.id===player.id&&next.moving&&now-lastFootstep>285){
      lastFootstep=now;
      sound('step');
    }
    sprites.set(p.id,next);return next;
  }):[{...preview,color:chosen}];
  for(const index of doors.keys()){
    const delta=doorTargets[index]-doorMotion[index];
    const opening=Math.abs(doorTargets[index])>Math.abs(doorMotion[index]);
    doorMotion[index]+=Math.sign(delta)*Math.min(Math.abs(delta),elapsed*(opening?5.4:3.7));
    const fraction=Math.abs(doorMotion[index]);
    doorAngles[index]=Math.sign(doorMotion[index])*fraction*fraction*(3-2*fraction);
  }
  const localId=player?.id||preview.id;
  const scene={meetingLocked:Boolean(meetingRoom.lockOwner),bathroomLocked,doorAngles};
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
  stream.addEventListener('board',event=>{
    const revision=JSON.parse(event.data);
    if(board.open&&activeBoard?.id===revision.board&&revision.text!==activeBoard.previous){
      $('board-error').textContent='The board changed. Reopen it to see the latest notes.';
    }
  });
  stream.addEventListener('error',()=>{
    release();
    setOnline(false,'Reconnecting');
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
    connect(await post('/join',{name,color:chosen}));
    savePreference('name',name);
    savePreference('color',chosen);
    join.hidden=true;
    hud.hidden=false;
    document.activeElement.blur();
  }catch(error){$('join-error').textContent=error.message;}
  finally{button.disabled=false;}
});
function resetOffice(message='') {
  events?.close();
  events=null;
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
  $(id).addEventListener('click',()=>{zoom=Math.max(1,Math.min(2.2,zoom+delta));});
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
      activeBoard={id:info.board,previous:info.text};
      $('board-text').value=info.text;
      updateBoardCount();
      $('board-room').textContent=roomName(player.room);
      $('board-error').textContent='';
      board.showModal();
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
$('board-text').addEventListener('input',updateBoardCount);
$('board-close').addEventListener('click',()=>board.close());
$('board-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const save=event.currentTarget.querySelector('[type=submit]');
  save.disabled=true;
  try{
    await action('board',{board:activeBoard.id,text:$('board-text').value,previous:activeBoard.previous});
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
  if(keyMap[key]){
    event.preventDefault();
    if(!held.has(keyMap[key])){held.add(keyMap[key]);sendDirection();}
  }else if(event.target.matches('button,summary'))return;
  else if(!event.repeat&&key==='e')interactWithOffice();
  else if(!event.repeat&&key==='f'&&!wave.disabled)wave.click();
  else if(key==='enter'){event.preventDefault();showChat(true);}
});
window.addEventListener('keyup',event=>{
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
