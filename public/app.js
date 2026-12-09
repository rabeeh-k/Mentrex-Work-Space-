import { colors, move, nearbyPlayers, nearPlayer, nearSpot, roomName, spawn, speed } from './office.js';
import { paint } from './art.js';
import { setupMeeting } from './meeting.js';

const $=id=>document.getElementById(id);
const join=$('join'), map=$('map'), connection=$('connection'), chatText=$('chat-text');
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
};
function unlockAudio(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio||!soundToggle.checked) return;
  audioContext??=new Audio();
  if(audioContext.state==='suspended') audioContext.resume().catch(()=>{});
}
function sound(kind){
  if(!soundToggle.checked||audioContext?.state!=='running') return;
  const [start,end,length,volume]=tones[kind];
  const oscillator=audioContext.createOscillator(), gain=audioContext.createGain();
  const now=audioContext.currentTime;
  oscillator.type=kind==='step'?'triangle':'sine';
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
    const {width,height,scale,x,y}=frameView;
    const anchorX=x+sprite.x*scale;
    const anchorY=cameraTops.get(id)??y+(sprite.y-41)*scale;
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
        const stride=speed*elapsed/magnitude;
        Object.assign(next,move(next,dx*stride,dy*stride,meeting.locked));
        next.moving=next.x!==previous.x||next.y!==previous.y;
        next.dir=dx?(dx<0?'left':'right'):(dy<0?'up':'down');
      }else if(p.seat){
        next.x=p.x;next.y=p.y;
      }
    }
    if(p.id===player.id&&next.moving&&now-lastFootstep>285){
      lastFootstep=now;
      sound('step');
    }
    sprites.set(p.id,next);return next;
  }):[{...preview,color:chosen}];
  frameView=paint(map,drawn,player?.id||preview.id,now,zoom,meeting.locked);
  if(frameView){
    const cameraTops=meeting.placeCameras(frameView,sprites);
    if(bubbles.size) placeBubbles(now,cameraTops);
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
    if(roomChanged&&board.open) board.close();
    meeting.enter(online&&player.room==='meeting'?player.id:null);
    if(roomChanged&&player.room==='meeting') sound('join');
    const activeIds=new Set(players.map(p=>p.id));
    for(const id of sprites.keys()) if(!activeIds.has(id))sprites.delete(id);
    if(status.value!==player.status) status.value=player.status;
    renderNearby();
    const spot=nearSpot(player,players), target=nearPlayer(player,players);
    interact.hidden=interact.disabled=!online||(!spot&&!player.seat);
    interact.lastElementChild.textContent=player.seat?'Stand up':spot?.label||'Interact';
    wave.hidden=wave.disabled=!online||!target;
    wave.lastElementChild.textContent=target?'Wave to '+target.name:'Wave';
  });
  stream.addEventListener('meeting',event=>meeting.update(JSON.parse(event.data)));
  stream.addEventListener('meeting-signal',event=>meeting.signal(JSON.parse(event.data)));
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
  const {scale,x,y}=frameView;
  const target=nearbyPlayers(player,players).find(person=>{
    const sprite=sprites.get(person.id);
    return sprite&&Math.abs(event.offsetX-x-sprite.x*scale)<15*scale
      && Math.abs(event.offsetY-y-(sprite.y-16)*scale)<24*scale;
  });
  if(target){
    scope.value='direct:'+target.id;
    updateAudience();
    showChat(true);
  }
});
async function interactWithOffice(){
  if(interact.disabled)return;
  try{
    const info=await action('interact');
    sound('interact');
    if(info.notice)toast(info.notice);
    if(info.board){
      release();
      activeBoard={id:info.board,previous:info.text};
      $('board-text').value=info.text;
      $('board-room').textContent=roomName(player.room);
      $('board-error').textContent='';
      board.showModal();
    }
  }catch(error){toast(error.message);}
}
interact.addEventListener('click',interactWithOffice);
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
    if(!composer.hidden) showChat(false);
    else if(menu.open){menu.open=false;document.activeElement?.blur();}
    return;
  }
  if(!online||event.metaKey||event.ctrlKey||event.altKey||document.querySelector('dialog[open]')||event.target.matches('input,textarea,select,button,summary'))return;
  const key=event.key.toLowerCase();
  if(keyMap[key]){
    event.preventDefault();
    if(!held.has(keyMap[key])){held.add(keyMap[key]);sendDirection();}
  }else if(!event.repeat&&key==='e')interactWithOffice();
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
