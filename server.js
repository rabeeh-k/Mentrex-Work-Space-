import { cyclesService, capabilities, textureFile, local, gpuMemory } from './cycles.js';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { appearanceOptions, characters, defaultLook, isTint, approachesDoor, colors, complexions, fabrics, doors, inDoorway, move, nearbyPlayers, nearPlayer, nearSpot, presence, roomAt, spawn, speed, walkSpeed } from './public/office.js';

const materials=['oak_veneer_01','wood_table_001','brown_leather','rectangular_parquet'];
const files = {
  '/': ['index.html','text/html'], '/style.css':['style.css','text/css'],
  '/app.js':['app.js','text/javascript'], '/art.js':['art.js','text/javascript'],
  '/office.js':['office.js','text/javascript'],
  '/office.mesh':['office.mesh.gz','application/octet-stream'],
  '/three.js':['three.js.gz','text/javascript'],
  '/cycles-view.js':['cycles-view.js','text/javascript'],
  '/path-trace.js':['path-trace.js','text/javascript'],
  '/three-office.js':['three-office.js','text/javascript'],
  '/studio.json':['studio.json','application/json'],
  ...Object.fromEntries(['surfaces','rays','principled','lightmap','procedural','radiance','view',
    ...['book_encyclopedia_set_01_cover','coffee-machine_body','coffee-machine_portafilter',
      'toilet_body','toilet_lid','toilet_seat'].map(name=>'pbr/'+name+'-metal')]
    .map(name=>['/'+name+'.bin',[name+'.bin.gz','application/octet-stream']])),
  ...Object.fromEntries([...materials,
    'potted_plant_02_leaves','potted_plant_02_pot','book_encyclopedia_set_01_cover',
    'book_encyclopedia_set_01_paper','coffee-machine_portafilter','coffee-machine_body',
    'toilet_lid','toilet_body','toilet_seat'].flatMap(name=>['','-finish'].map(suffix=>{
      const file='pbr/'+name+suffix+'.jpg';
      return ['/'+file,[file,'image/jpeg']];
    }))),
  '/doors.mesh':['doors.mesh.gz','application/octet-stream'],
  '/environment.jpg':['environment.jpg','image/jpeg'],
  '/avatars/jersey.mesh':['avatars/jersey.mesh.gz','application/octet-stream'],
  '/avatars/jersey-rough.bin':['avatars/jersey-rough.bin.gz','application/octet-stream'],
  '/worker.mesh':['worker.mesh.gz','application/octet-stream'],
  '/motion.js':['motion.js','text/javascript'],
  '/lighting.bin':['lighting.bin.gz','application/octet-stream'],
  ...Object.fromEntries(characters.flatMap(id=>{
    const path='avatars/'+id;
    const normal=[`/${path}-normal.jpg`,[`${path}-normal.jpg`,'image/jpeg']];
    return id==='jersey'?[normal]:[normal,[`/${path}.jpg`,[`${path}.jpg`,'image/jpeg']],
      [`/${path}.mesh`,[`${path}.mesh.gz`,'application/octet-stream']]];
  })),
  ...Object.fromEntries(materials.map(name=>['/detail/'+name+'.jpg',['detail/'+name+'.jpg','image/jpeg']])),
  ...Object.fromEntries([...materials,'jersey']
    .map(name=>['/materials/'+name+'.jpg',['materials/'+name+'.jpg','image/jpeg']])),
  '/meeting.js':['meeting.js','text/javascript'],
  '/meeting-relay.js':['meeting-relay.js','text/javascript'],
  '/meeting-audio-worklet.js':['meeting-audio-worklet.js','text/javascript'],
};
const clean = (value, limit) => typeof value==='string' ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,'').trim().slice(0,limit) : '';
const writeEvent = (res,name,data) => res.write('event: '+name+'\ndata: '+JSON.stringify(data)+'\n\n');
function json(res,status,value) {
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(value));
}
async function readBody(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new Error('Expected JSON.');
  const chunks=[];
  let size=0;
  for await (const chunk of req) {
    size+=chunk.length;
    if(size>32768) throw new Error('Payload too large.');
    chunks.push(chunk);
  }
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!body||typeof body!=='object'||Array.isArray(body)) throw new Error('Expected an object.');
  return body;
}

function iceServers() {
  try {
    const configured=JSON.parse(process.env.MEETING_ICE_SERVERS||'null');
    if(Array.isArray(configured)&&configured.length) return configured;
  }catch{}
  return [{urls:'stun:stun.l.google.com:19302'}];
}
function validSignal(signal) {
  if(!signal||typeof signal!=='object') return false;
  if(signal.type==='relay') return true;
  if(signal.type==='offer'||signal.type==='answer'){
    return typeof signal.sdp==='string'&&signal.sdp.length<=24_000;
  }
  return signal.type==='ice'&&typeof signal.candidate?.candidate==='string'
    &&signal.candidate.candidate.length<=2048;
}

export function officeServer() {
  const players=new Map(), boards=new Map(), invites=new Map();
  const meetingIce=iceServers();
  const cycles=cyclesService();
  let lockOwner=null;
  const doorTimers=doors.map(()=>0);
  const openDoors=doors.map(()=>false);
  const doorDirections=doors.map(()=>0);
  function updateDoors(now,connected,movements,bathroomOwner) {
    for(const [index,door] of doors.entries()){
      const lockRoom=index===3&&lockOwner?'meeting':index===4&&bathroomOwner?'toilet':null;
      const eligible=player=>!lockRoom||player.room===lockRoom;
      const approach=movements.find(({before,player})=>(eligible(before)||eligible(player))&&approachesDoor(door,before,player));
      if(approach||openDoors[index]&&connected.some(({player})=>eligible(player)&&inDoorway(door,player))){
        doorTimers[index]=now+620;
      }
      const open=doorTimers[index]>now;
      if(open===openDoors[index]) continue;
      openDoors[index]=open;
      if(open&&approach){
        const axis=door[2]>door[3]?'y':'x';
        doorDirections[index]=Math.sign(approach.player[axis]-approach.before[axis]);
      }
      publish('doors',{index,open,direction:doorDirections[index]});
    }
  }
  const visible=()=>Array.from(players.values()).filter(session=>session.stream);
  const snapshot=()=>visible().map(({player})=>player);
  const entrancePositions=[0,-15,15,-28,28].map(offset=>({...spawn,x:spawn.x+offset}));
  function entrancePosition(){
    const occupied=Array.from(players.values(),({player})=>player).filter(p=>p.room==='entry');
    return entrancePositions.find(position=>occupied.every(p=>Math.hypot(position.x-p.x,position.y-p.y)>=12))||spawn;
  }
  const publish=(name,data,filter=()=>true)=>{
    for (const {stream,player} of visible()) if(filter(player)&&!stream.writableNeedDrain) writeEvent(stream,name,data);
  };
  // Only the current room sees its board. A draft belongs to one editor
  // session and never replaces saved notes until the regular save succeeds.
  const dirtyBoards=new Set();
  let draftOrder=0;
  function boardView(room){
    const board=room+'-board';
    let latest;
    for(const {edit} of visible()){
      if(edit?.board===board&&edit.draft&&(!latest||edit.draft.order>latest.order))latest=edit.draft;
    }
    return {room,board,saved:boards.get(board)||'',draft:latest||null};
  }
  function closeEditor(session){
    if(session.edit?.draft)dirtyBoards.add(session.player.room);
    session.edit=null;
  }
  function sendBoard(session){
    if(['one','two','meeting'].includes(session.player.room)){
      sendTo(session,'board-view',boardView(session.player.room));
    }
  }
  const callMember=({player,call})=>({id:player.id,name:player.name,...call});
  const findPlayer=id=>visible().find(session=>session.player.id===id);
  const nearby=(a,b)=>Boolean(b)&&a.player.room!=='toilet'&&nearbyPlayers(a.player,[b.player]).length>0;
  function sendTo(session,event,data) {
    if(session.stream&&!session.stream.writableNeedDrain) writeEvent(session.stream,event,data);
  }
  function callTarget(session,targetId,targetCall) {
    const target=findPlayer(targetId);
    if(!target?.call||target===session||target.call.callId!==targetCall) return null;
    const sameCall=session.pair?target===session.pair:
      session.player.room==='meeting'&&target.player.room==='meeting'&&!target.pair;
    return sameCall?target:null;
  }
  function publishHuddle(a) {
    const b=a.pair;
    if(!b) return;
    const members=[a,b].filter(session=>session.call).map(callMember);
    for(const [session,peer] of [[a,b],[b,a]]){
      sendTo(session,'near-call',{peerName:peer.player.name,peerId:peer.player.id,members,occupants:2});
    }
  }
  function endHuddle(a) {
    const b=a.pair;
    if(!b) return;
    for(const session of [a,b]){
      session.pair=null;
      session.call=null;
      sendTo(session,'near-call',null);
    }
    publishMeeting();
  }
  function changeCall(session) {
    if(session.pair) publishHuddle(session);
    else publishMeeting();
  }
  function meetingState() {
    const room=visible().filter(({player})=>player.room==='meeting');
    return {
      lockOwner,
      occupants:room.length,
      members:room.filter(({call,pair})=>call&&!pair).map(callMember),
    };
  }
  function publishMeeting() {
    const state=meetingState();
    publish('meeting',state,player=>player.room==='meeting');
    publish('meeting',{...state,members:[]},player=>player.room!=='meeting');
  }
  function exitMeeting(session) {
    if(!session.pair) session.call=null;
    if(lockOwner===session.player.id) lockOwner=null;
  }
  function removeFromActivities(session) {
    closeEditor(session);
    endHuddle(session);
    exitMeeting(session);
    invites.delete(session.player.id);
    session.player.seat=null;
    session.player.working=false;
    if(session.player.room==='toilet'){
      Object.assign(session.player,{x:469,y:538,room:'kitchen'});
    }
  }
  function updateRoom(session) {
    const previous=session.player.room;
    const room=roomAt(session.player.x,session.player.y);
    if(room===previous) return;
    closeEditor(session);
    session.player.room=room;
    sendBoard(session);
    if(previous==='meeting') exitMeeting(session);
    if(room==='meeting'||previous==='meeting') publishMeeting();
    if(room==='toilet') endHuddle(session);
    if(previous==='toilet'){
      publish('office-sound',{kind:'flush'},p=>p.room==='kitchen'||p.id===session.player.id);
    }
  }
  const server=createServer(async (req,res)=>{
    const url=new URL(req.url,'http://localhost');
    const path=url.pathname;
    if(path==='/gpu-memory'&&req.method==='GET')return json(res,200,local(req)?await gpuMemory():null);
    if(path==='/render-capabilities'&&req.method==='GET')return json(res,200,capabilities(req));
    if(path==='/cycles'&&req.method==='POST'){
      try{
        return await cycles(req,res,await readBody(req),(status,error)=>json(res,status,{error}));
      }catch{return json(res,400,{error:'Could not start Cycles.'});}
    }
    const source=textureFile(path);
    if(req.method==='GET'&&(source||Object.hasOwn(files,path))){
      const [file,type]=source?[source,'image/jpeg']:files[path];
      try{
        const path=source||new URL('public/'+file,import.meta.url);
        const {size,mtimeMs}=await stat(path);
        const etag='W/"'+size+'-'+mtimeMs+'"';
        if(req.headers?.['if-none-match']===etag){
          res.writeHead(304,{ETag:etag,'Cache-Control':'no-cache'});
          res.end();
          return;
        }
        const contents=await readFile(path);
        res.writeHead(200,{
          'Content-Type':type.startsWith('text/')?type+'; charset=utf-8':type,'Cache-Control':'no-cache',ETag:etag,
          ...(file.endsWith('.gz')&&{'Content-Encoding':'gzip'}),
          'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
          'Permissions-Policy':'microphone=(self), camera=(self)',
          'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
        });
        res.end(contents);
      }catch{json(res,404,{error:'File unavailable.'});}
      return;
    }
    if(path==='/health'&&req.method==='GET') return json(res,200,{ok:true});
    if(path==='/events'&&req.method==='GET'){
      const session=players.get(url.searchParams.get('token'));
      if(!session) return json(res,401,{error:'Join the office first.'});
      session.stream?.end();
      session.stream=res;
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'});
      writeEvent(res,'state',snapshot());
      sendBoard(session);
      writeEvent(res,'doors',{initial:openDoors,directions:doorDirections});
      const meeting=meetingState();
      writeEvent(res,'meeting',session.player.room==='meeting'?meeting:{...meeting,members:[]});
      res.on('close',()=>{
        if(session.stream!==res) return;
        session.stream=null;
        session.disconnected=Date.now();
        session.dx=session.dy=0;
        removeFromActivities(session);
        if(session.player.room==='meeting') publishMeeting();
      });
      return;
    }
    if(req.method!=='POST'||!['/join','/action'].includes(path)) return json(res,404,{error:'Page unavailable.'});
    try{
      const data=await readBody(req);
      if(path==='/join'){
        const name=clean(data.name,18).replace(/\s+/g,' ');
        if(!name) return json(res,400,{error:'Enter a display name.'});
        if(players.size>=60) return json(res,503,{error:'The office is full.'});
        const token=randomUUID();
        const color=isTint(data.color)?data.color:colors[players.size%colors.length];
        const denim=isTint(data.denim)?data.denim:fabrics[0];
        const style={...defaultLook};
        for(const [key,values] of Object.entries(appearanceOptions)){
          if(values.includes(data[key]))style[key]=data[key];
        }
        const complexion=complexions.includes(data.complexion)?data.complexion:1;
        const player={id:randomUUID(),name,color,denim,complexion,...style,...entrancePosition(),room:'entry',dir:'up',moving:false,seat:null,status:'Available',effect:null,energy:100,working:false};
        players.set(token,{player,seq:-1,dx:0,dy:0,lastInput:0,lastAction:0,disconnected:Date.now(),stream:null,call:null,pair:null,coffeeAt:0,signalWindow:0,signalCount:0,relayWindow:0,relayCount:0});
        return json(res,200,{token,player});
      }
      const session=players.get(data.token);
      if(!session?.stream) return json(res,401,{error:'Reconnect to the office.'});
      const {player}=session;
      if(data.type==='leave'){
        players.delete(data.token);
        removeFromActivities(session);
        if(player.room==='meeting') publishMeeting();
        session.stream.end();
        return json(res,200,{ok:true});
      }
      if(data.type==='move'){
        if(![data.dx,data.dy].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)||!Number.isSafeInteger(data.seq)){
          return json(res,400,{error:'Invalid movement.'});
        }
        if(Number.isSafeInteger(data.seq)&&data.seq>session.seq){
          session.seq=data.seq;
          player.walking=data.walking===true;
          session.dx=Math.abs(data.dx)<.0001?0:data.dx;
          session.dy=Math.abs(data.dy)<.0001?0:data.dy;
          session.lastInput=Date.now();
        }
        return json(res,200,{ok:true});
      }
      if(data.type==='meeting-signal'){
        if(!session.call) return json(res,403,{error:'Join the call first.'});
        const target=callTarget(session,data.target,data.targetCall);
        if(!target) return json(res,409,{error:'That participant left the call.'});
        if(!validSignal(data.signal)) return json(res,400,{error:'Invalid call signal.'});
        const now=Date.now();
        if(now-session.signalWindow>10_000){session.signalWindow=now;session.signalCount=0;}
        if(++session.signalCount>120) return json(res,429,{error:'Too many call signals.'});
        writeEvent(target.stream,'meeting-signal',{
          sender:player.id,senderCall:session.call.callId,targetCall:target.call.callId,signal:data.signal,
        });
        return json(res,200,{ok:true});
      }
      if(data.type==='meeting-relay'){
        if(!session.call||data.callId!==session.call.callId) return json(res,403,{error:'Join the call first.'});
        const {kind,body,targets}=data;
        const audio=kind==='audio';
        if((!audio&&kind!=='video')||!Array.isArray(targets)||targets.length<1||targets.length>5
          ||typeof body!=='string'||(audio?body.length!==4268:!session.call.video||body.length>18_000||!body.startsWith('/9j/'))
          ||!/^[A-Za-z0-9+/]+={0,2}$/.test(body)){
          return json(res,400,{error:'Invalid call media.'});
        }
        const now=Date.now();
        if(now-session.relayWindow>=1000){session.relayWindow=now;session.relayCount=0;}
        if(++session.relayCount>22) return json(res,429,{error:'Too many call packets.'});
        const seen=new Set();
        for(const destination of targets){
          const target=callTarget(session,destination?.id,destination?.callId);
          if(!target||seen.has(target)) continue;
          seen.add(target);
          sendTo(target,'meeting-relay',{sender:player.id,senderCall:session.call.callId,targetCall:target.call.callId,kind,body});
        }
        return json(res,200,{ok:true});
      }
      if(data.type==='meeting-media'){
        if(!['join','leave','camera','end'].includes(data.mode)) return json(res,400,{error:'Invalid media action.'});
        if(data.mode==='end'||data.mode==='leave'){
          if(session.pair) endHuddle(session);
          else{
            session.call=null;
            publishMeeting();
          }
          return json(res,200,{ok:true});
        }
        if(!session.pair&&player.room!=='meeting') return json(res,403,{error:'Enter the meeting room or accept a nearby call first.'});
        if(data.mode==='join'){
          const members=meetingState().members;
          if(!session.pair&&!session.call&&members.length>=6) return json(res,409,{error:'The call already has six participants.'});
          session.call??={callId:randomUUID(),video:false};
        }else{
          if(!session.call||data.callId!==session.call.callId||typeof data.enabled!=='boolean') return json(res,400,{error:'Join voice before changing the camera.'});
          session.call.video=data.enabled;
        }
        changeCall(session);
        return json(res,200,{callId:session.call.callId,iceServers:meetingIce});
      }
      const now=Date.now();
      if(data.type==='appearance'){
        const options=Object.entries(appearanceOptions);
        if(!isTint(data.color)||!isTint(data.denim)||!complexions.includes(data.complexion)||
           options.some(([key,values])=>key in data&&!values.includes(data[key]))){
          return json(res,400,{error:'Select an available appearance.'});
        }
        Object.assign(player,{color:data.color,denim:data.denim,complexion:data.complexion});
        for(const [key] of options)if(key in data)player[key]=data[key];
        return json(res,200,{ok:true});
      }
      if(data.type==='board-preview'){
        const edit=session.edit;
        if(!edit||edit.id!==data.edit||edit.board!==data.board){
          return json(res,409,{error:'Reopen the whiteboard to share a preview.'});
        }
        if(data.close){
          closeEditor(session);
          return json(res,200,{ok:true});
        }
        if(!Number.isSafeInteger(data.seq)||data.seq<=edit.seq)return json(res,200,{ok:true});
        if(nearSpot(player,snapshot())?.id!==edit.board||edit.previous!==(boards.get(edit.board)||'')){
          closeEditor(session);
          return json(res,409,{error:'Reopen the whiteboard to share a preview.'});
        }
        if(typeof data.text!=='string'||data.text.length>600)return json(res,400,{error:'Invalid notes.'});
        edit.seq=data.seq;
        const text=clean(data.text,600);
        edit.draft=text===edit.previous?null:{name:player.name,sender:player.id,text,order:++draftOrder};
        dirtyBoards.add(player.room);
        return json(res,200,{ok:true});
      }
      if(now-session.lastAction<250) return json(res,429,{error:'Try again in a moment.'});
      session.lastAction=now;
      const all=snapshot();
      if(data.type==='near-call-invite'){
        const target=findPlayer(data.target);
        if(!nearby(session,target)||target===session) return json(res,409,{error:'Walk closer to that teammate.'});
        if(session.pair||target.pair||session.call||target.call) return json(res,409,{error:'Someone is already in a call.'});
        if(invites.get(target.player.id)?.until>now) return json(res,409,{error:'That teammate already has a pending invite.'});
        const invitation={from:player.id,name:player.name,until:now+20_000};
        invites.set(target.player.id,invitation);
        sendTo(target,'near-call-invite',invitation);
        return json(res,200,{ok:true});
      }else if(data.type==='near-call-reply'){
        const invitation=invites.get(player.id);
        if(!invitation||invitation.from!==data.from||invitation.until<=now){
          return json(res,409,{error:'That call invitation expired.'});
        }
        invites.delete(player.id);
        const caller=findPlayer(invitation.from);
        if(data.accept!==true){
          if(caller) sendTo(caller,'notice',{text:player.name+' declined the call.'});
          return json(res,200,{ok:true});
        }
        if(!nearby(session,caller)||session.call||caller.call||session.pair||caller.pair){
          return json(res,409,{error:'This teammate is no longer available nearby.'});
        }
        session.pair=caller;
        caller.pair=session;
        publishHuddle(session);
      }else if(data.type==='meeting-lock'){
        if(player.room!=='meeting') return json(res,403,{error:'Enter the meeting room to change its lock.'});
        if(typeof data.locked!=='boolean') return json(res,400,{error:'Invalid lock action.'});
        if(lockOwner&&lockOwner!==player.id) return json(res,409,{error:'The person who locked the room can unlock it.'});
        lockOwner=data.locked?player.id:null;
        publishMeeting();
      }else if(data.type==='chat'){
        const message=clean(data.text,240);
        if(!message) return json(res,400,{error:'Enter a message.'});
        const scope=data.scope??'nearby';
        if(!['nearby','direct','room','office'].includes(scope)) return json(res,400,{error:'Invalid chat audience.'});
        const room=scope==='office'?'office':player.room;
        const nearby=scope==='nearby'||scope==='direct'?nearbyPlayers(player,all):[];
        const target=scope==='direct'?nearby.find(p=>p.id===data.target):null;
        if(scope==='direct'&&!target) return json(res,409,{error:'Walk closer to that teammate to send a direct message.'});
        if(scope==='nearby'&&!nearby.length) return json(res,409,{error:'Walk closer to a teammate to send a nearby message.'});
        publish('chat',{
          id:randomUUID(),sender:player.id,name:player.name,color:player.color,text:message,scope,room,at:now,
          ...(target&&{recipient:target.id,recipientName:target.name}),
        },p=>{
          if(scope==='office'||p.id===player.id) return true;
          if(scope==='room') return p.room===room;
          if(scope==='direct') return p.id===target.id;
          return nearby.some(other=>other.id===p.id);
        });
        player.effect={text:'…',until:now+2000};
      }else if(data.type==='wave'){
        const target=nearPlayer(player,all);
        if(!target) return json(res,409,{error:'Walk closer to a teammate to wave.'});
        player.effect={text:'👋',until:now+2800};
        publish('notice',{text:player.name+' waved to '+target.name},p=>p.id===target.id||p.id===player.id);
      }else if(data.type==='status'&&Object.hasOwn(presence,data.status)){
        player.status=data.status;
      }else if(data.type==='interact'){
        if(player.seat){player.seat=null;player.working=false;return json(res,200,{ok:true});}
        const spot=nearSpot(player,all);
        if(!spot) return json(res,409,{error:'Move closer to an available spot.'});
        if(lockOwner&&player.room!=='meeting'&&roomAt(spot.x,spot.y)==='meeting'){
          return json(res,409,{error:'The meeting room is locked.'});
        }
        if(spot.kind==='seat'){
          player.x=spot.x;player.y=spot.y;player.seat=spot.id;player.moving=false;
          player.working=spot.work;
          player.dir=spot.facing;
          updateRoom(session);
        }else if(spot.kind==='coffee'){
          if(session.coffeeAt&&now-session.coffeeAt<12_000) return json(res,409,{error:'Finish your coffee first.'});
          session.coffeeAt=now;
          player.energy=Math.min(100,player.energy+35);
          player.dir='right';
          player.effect={text:'☕',until:now+5200};
          return json(res,200,{notice:'Coffee · +35 energy'});
        }else{
          if(spot.id!==player.room+'-board')return json(res,409,{error:'Enter the room to use its whiteboard.'});
          closeEditor(session);
          const text=boards.get(spot.id)||'';
          session.edit={id:randomUUID(),board:spot.id,previous:text,seq:0};
          return json(res,200,{board:spot.id,text,edit:session.edit.id});
        }
      }else if(data.type==='board'){
        const spot=nearSpot(player,all);
        if(spot?.kind!=='board'||spot.id!==data.board||spot.id!==player.room+'-board') return json(res,409,{error:'Stand by the whiteboard to edit it.'});
        const value=clean(data.text,600);
        if((boards.get(spot.id)||'')!==data.previous) return json(res,409,{error:'The board changed. Reopen it to see the latest notes.'});
        boards.set(spot.id,value);
        for(const editor of visible()){
          if(editor.edit?.board===spot.id&&(editor===session||editor.edit.previous!==value))closeEditor(editor);
        }
        dirtyBoards.delete(player.room);
        publish('board',{board:spot.id,text:value,sender:player.id},p=>p.room===player.room);
        publish('board-view',boardView(player.room),p=>p.room===player.room);
      }else{
        return json(res,400,{error:'Unknown action.'});
      }
      return json(res,200,{ok:true});
    }catch{ if(!res.headersSent) json(res,400,{error:'Invalid request.'}); }
  });
  let ticks=0;
  const timer=setInterval(()=>{
    const now=Date.now();
    ticks++;
    if(ticks%30===0){
      for(const [id,invite] of invites) if(invite.until<=now) invites.delete(id);
    }
    const connected=visible();
    const movements=[];
    let bathroomOwner=connected.find(({player})=>player.room==='toilet')?.player.id;
    for(const [token,session] of players){
      if(!session.stream){
        if(now-session.disconnected>45_000) players.delete(token);
        continue;
      }
      const {player}=session;
      if(player.effect?.until<now) player.effect=null;
      if(ticks%30===0){
        const recovery=player.seat?.startsWith('hangout-')?4:0;
        player.energy=Math.max(0,Math.min(100,player.energy+(player.working?-2:recovery)));
      }
      const dx=now-session.lastInput<=900?session.dx:0;
      const dy=now-session.lastInput<=900?session.dy:0;
      player.moving=false;
      if(dx||dy){
        player.seat=null;
        player.working=false;
        const scale=(player.walking?walkSpeed:speed)/30/Math.hypot(dx,dy);
        const before={x:player.x,y:player.y,room:player.room};
        const next=move(player,dx*scale,dy*scale,Boolean(lockOwner),Boolean(bathroomOwner));
        player.moving=player.x!==next.x||player.y!==next.y;
        player.x=next.x;player.y=next.y;
        player.dir=Math.abs(dx)>=Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');
        updateRoom(session);
        if(player.moving){
          if(session.edit)closeEditor(session);
          if(player.effect?.text==='☕') player.effect=null;
          movements.push({before,player});
        }
        if(player.room==='toilet') bathroomOwner=player.id;
        else if(bathroomOwner===player.id) bathroomOwner=null;
      }
    }
    updateDoors(now,connected,movements,bathroomOwner);
    if(ticks%3===0){
      for(const room of dirtyBoards)publish('board-view',boardView(room),p=>p.room===room);
      dirtyBoards.clear();
    }
    if(ticks%2===0) publish('state',snapshot());
  }, 1000/30);
  timer.unref();
  server.on('close',()=>clearInterval(timer));
  return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const port=Number(process.env.PORT||3000);
  const server=officeServer();
  server.on('error',error=>{
    console.error('Could not start Mentrex Workspace on port '+port+' ('+error.code+').');
    process.exitCode=1;
  });
  server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('Mentrex Workspace running at http://localhost:'+port));
}
