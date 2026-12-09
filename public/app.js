import { colors, move, nearbyPlayers, nearPlayer, nearSpot, presence, roomName, rooms, spawn, speed } from './office.js';
import { paint } from './art.js';

const $=id=>document.getElementById(id);
const join=$('join'), map=$('map'), connection=$('connection'), chatText=$('chat-text');
const interact=$('interact'), wave=$('wave'), status=$('status'), board=$('board'), scope=$('scope');
const chatBody=$('chat-body'), chatToggle=$('chat-toggle'), leave=$('leave');
function readPreference(key) {
  try { return localStorage.getItem('mentrex.'+key); } catch { return null; }
}
function savePreference(key,value) {
  try { localStorage.setItem('mentrex.'+key,value); } catch {}
}
$('name').value=readPreference('name')||'';
const audiences={
  nearby:['Message nearby teammates…','Walk up to a teammate to start a conversation.'],
  direct:['Send a direct message…','Only you and the selected teammate can see this conversation.'],
  room:['Message this room…','Say hello to people in this room.'],
  office:['Message the office…','Messages sent to the entire office appear here.'],
};
const keyMap={arrowup:'w',arrowleft:'a',arrowdown:'s',arrowright:'d',w:'w',a:'a',s:'s',d:'d'};
const held=new Set(), sprites=new Map(), messages=[];
const savedColor=readPreference('color');
let zoom=1, directTarget=null, nearbyKey='';
const directOption=scope.querySelector('option[value=direct]');
let chosen=colors.includes(savedColor)?savedColor:colors[0], player=null, players=[], token, events, online=false, seq=0, activeBoard, toastTimer, uiKey='';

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
  connection.classList.toggle('live',value);
  connection.replaceChildren(elem('i'),document.createTextNode(label));
  status.disabled=!value;
  chatText.disabled=!value;
  $('chat-form').querySelector('button').disabled=!value;
  uiKey='';
}
function renderMessages(){
  const log=$('messages');
  const relevant=messages.filter(m=>{
    if(m.scope!==scope.value) return false;
    if(m.scope==='room') return m.room===player?.room;
    if(m.scope==='direct') return m.sender===directTarget?.id||m.recipient===directTarget?.id;
    return true;
  });
  if(!relevant.length) log.replaceChildren(elem('p',audiences[scope.value][1]));
  else log.replaceChildren(...relevant.map(m=>{
    const row=elem('p'), name=elem('b',m.name);
    name.style.color=m.color;
    row.append(name,document.createTextNode(' '+m.text));
    return row;
  }));
  log.scrollTop=log.scrollHeight;
}
function openDirect(target,focus=true){
  directTarget=target;
  directOption.disabled=false;
  directOption.hidden=false;
  directOption.textContent='To '+target.name;
  scope.value='direct';
  updateAudience();
  showChat(true);
  if(focus) chatText.focus();
}
function renderNearby(){
  const list=$('nearby');
  const people=online&&player?nearbyPlayers(player,players):[];
  const key=JSON.stringify(people.map(person=>[person.id,person.name]));
  if(key===nearbyKey) return;
  nearbyKey=key;
  list.hidden=!people.length;
  list.replaceChildren(...people.map(person=>{
    const row=elem('li'), button=elem('button',person.name);
    button.type='button';
    button.append(elem('span','Message'));
    button.setAttribute('aria-label','Message '+person.name);
    button.addEventListener('click',()=>openDirect(person));
    row.append(button);
    return row;
  }));
}
function renderPeople(){
  $('count').textContent=players.length+' online';
  const nodes=players.map(p=>{
    const li=elem('li'), dot=elem('span','','person-dot');
    dot.style.setProperty('--dot',presence[p.status]);
    li.append(dot,elem('span',p.name+(p.id===player?.id?' (you)':''),'person-name'),
      elem('span',roomName(p.room)+' · '+p.status,'person-detail'));
    return li;
  });
  $('roster').replaceChildren(...(nodes.length?nodes:[elem('li','Join to see who’s in the office.','empty')]));
}
const directory=new Map(rooms.filter(r=>r.type).map(r=>{
  const li=elem('li'), dot=elem('span','','room-dot');
  dot.style.setProperty('--dot',r.color);
  li.append(dot,elem('span',r.name),elem('span',r.type,'room-detail'));
  $('directory').append(li);
  return [r.id,li];
}));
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
        Object.assign(next,move(next,dx*stride,dy*stride));
        next.moving=next.x!==previous.x||next.y!==previous.y;
        next.dir=dx?(dx<0?'left':'right'):(dy<0?'up':'down');
      }else if(p.seat){
        next.x=p.x;next.y=p.y;
      }
    }
    sprites.set(p.id,next);return next;
  }):[{...preview,color:chosen}];
  paint(map,drawn,player?.id||preview.id,now,zoom);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
renderMessages();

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
    if(roomChanged){
      renderMessages();
      if(board.open)board.close();
    }
    const activeIds=new Set(players.map(p=>p.id));
    for(const id of sprites.keys()) if(!activeIds.has(id))sprites.delete(id);
    const nextKey=JSON.stringify(players.map(p=>[p.id,p.room,p.status]));
    if(nextKey!==uiKey){
      uiKey=nextKey;
      renderPeople();
      $('location').textContent='⌖ '+roomName(player.room);
      status.value=player.status;
      for(const [id,li] of directory) li.setAttribute('aria-current',String(id===player.room));
    }
    renderNearby();
    const spot=nearSpot(player,players), target=nearPlayer(player,players);
    interact.disabled=!online||(!spot&&!player.seat);
    interact.lastElementChild.textContent=player.seat?'Stand up':spot?.label||'Interact';
    wave.disabled=!online||!target;
    wave.lastElementChild.textContent=target?'Wave to '+target.name:'Wave';
  });
  stream.addEventListener('chat',event=>{
    const message=JSON.parse(event.data);
    messages.push(message);
    if(messages.length>100)messages.shift();
    if(message.scope==='office'&&scope.value!=='office') toast(message.name+' · '+message.text);
    if(message.scope==='direct'&&message.sender!==player?.id){
      if(!directTarget||!chatText.value.trim()) openDirect({id:message.sender,name:message.name},false);
      else toast('Direct message from '+message.name);
    }
    renderMessages();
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
    interact.disabled=wave.disabled=true;
    players=[];
    renderPeople();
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
    leave.hidden=false;
    document.activeElement.blur();
  }catch(error){$('join-error').textContent=error.message;}
  finally{button.disabled=false;}
});
function resetOffice(message='') {
  events?.close();
  events=null;
  held.clear();
  sprites.clear();
  messages.length=0;
  players=[];
  player=null;
  token=null;
  zoom=1;
  directTarget=null;
  directOption.hidden=directOption.disabled=true;
  scope.value='nearby';
  join.hidden=false;
  leave.hidden=true;
  interact.disabled=wave.disabled=true;
  $('location').textContent='⌖ Entrance';
  $('join-error').textContent=message;
  for(const li of directory.values()) li.removeAttribute('aria-current');
  setOnline(false,'Offline');
  renderPeople();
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
  chatBody.hidden=!visible;
  chatToggle.textContent=visible?'Hide':'Show';
  chatToggle.setAttribute('aria-expanded',String(visible));
}
chatToggle.addEventListener('click',()=>showChat(chatBody.hidden));
async function interactWithOffice(){
  if(interact.disabled)return;
  try{
    const info=await action('interact');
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
  chatText.placeholder=scope.value==='direct'&&directTarget?'Message '+directTarget.name+'…':audiences[scope.value][0];
  renderMessages();
}
scope.addEventListener('change',updateAudience);
$('chat-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const text=chatText.value;
  if(!text.trim())return;
  try{
    await action('chat',{text,scope:scope.value,target:directTarget?.id});
    if(chatText.value===text)chatText.value='';
  }catch(error){toast(error.message);}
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
  if(event.key==='Escape'&&!chatBody.hidden&&!document.querySelector('dialog[open]')){
    showChat(false);chatText.blur();return;
  }
  if(!online||event.metaKey||event.ctrlKey||event.altKey||document.querySelector('dialog[open]')||event.target.matches('input,textarea,select,button'))return;
  const key=event.key.toLowerCase();
  if(keyMap[key]){
    event.preventDefault();
    if(!held.has(keyMap[key])){held.add(keyMap[key]);sendDirection();}
  }else if(!event.repeat&&key==='e')interactWithOffice();
  else if(!event.repeat&&key==='f'&&!wave.disabled)wave.click();
  else if(key==='enter'){event.preventDefault();showChat(true);chatText.focus();}
});
window.addEventListener('keyup',event=>{
  const key=keyMap[event.key.toLowerCase()];
  if(key&&held.delete(key))sendDirection();
});
window.addEventListener('blur',release);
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
