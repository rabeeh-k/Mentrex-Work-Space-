import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import test from 'node:test';
import { doors, facingVector, furniture, roomAt, rooms, spawn, speed, spots, walkable } from './public/office.js';
import { officeServer } from './server.js';

test('all rooms and interactions are reachable using the drawn doors', () => {
  const desk=furniture.find(item=>item.type==='desk');
  assert.equal(walkable(desk.x+desk.w/2,desk.y+desk.h/2),false);
  assert.equal(walkable(294,220),false);
  assert.ok(doors.every(([x,y,w,h])=>walkable(x+w/2,y+h/2)));
  const queue=[[spawn.x,spawn.y]], seen=new Set([queue[0].join(',')]);
  const transitions=new Set();
  for(const [x,y] of queue){
    for(const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]]){
      const a=x+dx,b=y+dy,key=[a,b].join(',');
      if(!walkable(a,b))continue;
      const before=roomAt(x,y),after=roomAt(a,b);
      if(before!==after)transitions.add([before,after].sort().join('/'));
      if(!seen.has(key)){seen.add(key);queue.push([a,b]);}
    }
  }
  for(const room of rooms){
    assert.ok(queue.some(([x,y])=>roomAt(x,y)===room.id),room.name);
  }
  for(const spot of spots){
    assert.ok(queue.some(([x,y])=>Math.hypot(x-spot.x,y-spot.y)<22),spot.id);
  }
  assert.deepEqual([...transitions].sort(),[
    'entry/hangout','hall/hangout','hall/kitchen','hall/one','hall/two','hangout/meeting','kitchen/toilet',
  ]);
});
class Response extends EventEmitter {
  headersSent=false;
  chunks=[];
  writeHead(code,headers){this.statusCode=code;this.headers=headers;this.headersSent=true;}
  write(data){this.chunks.push(data);return true;}
  end(data){if(data)this.write(data);this.emit('finish');}
  events(event){
    return this.chunks.map(String).filter(chunk=>chunk.startsWith('event: '+event+'\n'))
      .map(chunk=>JSON.parse(chunk.split('\n')[1].slice(6)));
  }
}
function request(server, method, url, body){
  const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]);
  Object.assign(req,{method,url,headers:body?{'content-type':'application/json'}:{}});
  const res=new Response();
  server.emit('request',req,res);
  return res;
}
async function send(server,url,body,expected=200){
  const res=request(server,'POST',url,body);
  await new Promise(resolve=>res.once('finish',resolve));
  assert.equal(res.statusCode,expected);
  return JSON.parse(res.chunks.join(''));
}
async function eventually(predicate,description){
  const end=Date.now()+1600;
  do {
    const result=predicate();
    if(result)return result;
    await sleep(25);
  }while(Date.now()<end);
  assert.fail(description);
}
test('two sessions see presence, movement, nearby waves, and the correct chat audience',async t=>{
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const alice=await send(server,'/join',{name:'Alice'});
  const bob=await send(server,'/join',{name:'Bob'});
  const streamA=request(server,'GET','/events?token='+alice.token);
  const streamB=request(server,'GET','/events?token='+bob.token);
  t.after(()=>{streamA.emit('close');streamB.emit('close');});
  assert.equal(streamA.headers['Content-Type'],'text/event-stream');
  const findAlice=()=>streamB.events('state').at(-1)?.find(p=>p.name==='Alice');
  assert.equal(streamB.events('state')[0].length,2);
  assert.notEqual(alice.player.x,bob.player.x);
  await send(server,'/action',{token:alice.token,type:'wave'});
  assert.equal(streamB.events('notice')[0].text,'Alice waved to Bob');
  await send(server,'/action',{token:bob.token,type:'chat',scope:'room',text:'Hi from the entrance'});
  assert.equal(streamA.events('chat')[0].room,'entry');

  await send(server,'/action',{token:alice.token,type:'move',seq:0,dx:0,dy:55},400);
  await send(server,'/action',{token:alice.token,type:'move',seq:1,dx:0,dy:-1});
  await eventually(()=>findAlice()?.room==='hangout','Alice reaches the hangout');
  await send(server,'/action',{token:alice.token,type:'move',seq:2,dx:0,dy:0});
  await send(server,'/action',{token:alice.token,type:'move',seq:1,dx:0,dy:1});
  await sleep(280);
  assert.equal(findAlice().room,'hangout');
  assert.equal(findAlice().moving,false);

  await send(server,'/action',{token:alice.token,type:'chat',scope:'room',text:'Private to this room'});
  assert.equal(streamB.events('chat').length,1);
  await sleep(275);
  await send(server,'/action',{token:alice.token,type:'chat',scope:'office',text:'Hello office'});
  assert.equal(streamB.events('chat').at(-1).text,'Hello office');
  streamA.emit('close');
  await eventually(()=>streamB.events('state').at(-1)?.length===1,'Disconnected avatar disappears');
  const restored=request(server,'GET','/events?token='+alice.token);
  t.after(()=>restored.emit('close'));
  const restoredAlice=restored.events('state')[0].find(p=>p.id===alice.player.id);
  assert.equal(restoredAlice.room,'hangout');
  assert.equal(restored.events('state')[0].length,2);
});

test('nearby chat scopes delivery to distance within a shared room',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const alice=await send(server,'/join',{name:'Alice'});
  const bob=await send(server,'/join',{name:'Bob'});
  const streamA=request(server,'GET','/events?token='+alice.token);
  const streamB=request(server,'GET','/events?token='+bob.token);
  const act=(session,data,expected)=>send(server,'/action',{token:session.token,...data},expected);
  await act(alice,{type:'chat',scope:'nearby',text:'Nearby greeting'});
  assert.equal(streamB.events('chat').at(-1).text,'Nearby greeting');
  for(const session of [alice,bob]){
    await act(session,{type:'move',seq:1,dx:0,dy:-1});
  }
  t.mock.timers.tick(400);
  await act(alice,{type:'move',seq:2,dx:0,dy:0});
  await act(bob,{type:'move',seq:2,dx:1,dy:0});
  t.mock.timers.tick(600);
  await act(bob,{type:'move',seq:3,dx:0,dy:0});
  assert.ok(streamA.events('state').at(-1).every(p=>p.room==='hangout'));
  await act(alice,{type:'chat',scope:'nearby',text:'Out of range'},409);
  assert.equal(streamB.events('chat').length,1);
  assert.equal(streamA.events('chat').length,1);
  await act(bob,{type:'chat',scope:'room',text:'Same room'});
  assert.equal(streamA.events('chat').at(-1).text,'Same room');
  await act(bob,{type:'leave'});
  t.mock.timers.tick(100);
  assert.equal(streamA.events('state').at(-1).length,1);
});

test('direct chat goes to the selected player and expires with proximity',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const clients=[];
  for(const name of ['Alice','Bob','Cara']){
    const session=await send(server,'/join',{name});
    clients.push({...session,stream:request(server,'GET','/events?token='+session.token)});
  }
  const [alice,bob,cara]=clients;
  const act=(session,data,expected)=>send(server,'/action',{token:session.token,...data},expected);
  const direct={type:'chat',scope:'direct',target:bob.player.id,text:'Just for Bob'};
  await act(alice,direct);
  for(const client of [alice,bob]){
    const [message]=client.stream.events('chat');
    assert.equal(message.text,'Just for Bob');
    assert.equal(message.sender,alice.player.id);
    assert.equal(message.recipient,bob.player.id);
  }
  assert.equal(cara.stream.events('chat').length,0);
  await act(bob,{type:'move',seq:1,dx:0,dy:-1});
  t.mock.timers.tick(500);
  await act(alice,direct,409);
  assert.equal(bob.stream.events('chat').length,1);
  await act(cara,{type:'status',status:'Do Not Disturb'});
  t.mock.timers.tick(100);
  const avatar=alice.stream.events('state').at(-1).find(p=>p.id===cara.player.id);
  assert.equal(avatar.status,'Do Not Disturb');
});

test('meeting notes are shared and concurrent edits cannot overwrite newer notes',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const sessions=[];
  for(const name of ['Alex','Sam']){
    const {token,player}=await send(server,'/join',{name});
    const stream=request(server,'GET','/events?token='+token);
    sessions.push({token,player,stream,seq:0});
  }
  async function step(session,dx,dy,ticks){
    await send(server,'/action',{token:session.token,type:'move',seq:++session.seq,dx,dy});
    t.mock.timers.tick(1000/30*ticks+1);
  }
  for(const session of sessions){
    await step(session,0,-1,10);
    const ticksToBoard=Math.round((359-session.player.x)/(speed/30));
    const firstLeg=Math.floor(ticksToBoard/2);
    await step(session,1,0,firstLeg);
    await step(session,1,0,ticksToBoard-firstLeg);
    await step(session,0,0,2);
    assert.equal(session.stream.events('state').at(-1).find(p=>p.id===session.player.id).room,'meeting');
  }
  const [a,b]=sessions;
  const open=async session=>send(server,'/action',{token:session.token,type:'interact'});
  assert.equal((await open(a)).board,'meeting-board');
  assert.equal((await open(b)).text,'');
  t.mock.timers.tick(275);
  await send(server,'/action',{token:a.token,type:'board',board:'meeting-board',text:'Review the demo',previous:''});
  assert.equal(b.stream.events('board').at(-1).text,'Review the demo');
  await send(server,'/action',{token:b.token,type:'board',board:'meeting-board',text:'Old draft',previous:''},409);
  t.mock.timers.tick(275);
  assert.equal((await open(b)).text,'Review the demo');
});

test('meeting lock blocks entry and call signals stay between current participants',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const clients=[];
  for(const name of ['Host','Guest','Outside']){
    const session=await send(server,'/join',{name});
    clients.push({...session,seq:0,stream:request(server,'GET','/events?token='+session.token)});
  }
  const [host,guest,outside]=clients;
  const act=(client,body,status)=>send(server,'/action',{token:client.token,...body},status);
  const state=client=>client.stream.events('meeting').at(-1);
  async function step(client,dx,dy,ticks){
    await act(client,{type:'move',seq:++client.seq,dx,dy});
    t.mock.timers.tick(ticks*1000/30+1);
  }
  await step(host,0,-1,10);
  await step(host,1,0,17);
  await step(host,1,0,17);
  await step(host,0,0,2);
  assert.equal(state(host).occupants,1);
  await act(host,{type:'meeting-lock',locked:true});
  assert.equal(state(outside).lockOwner,host.player.id);
  await step(guest,0,-1,10);
  await step(guest,1,0,20);
  await step(guest,1,0,20);
  await step(guest,0,0,2);
  assert.equal(state(guest).occupants,1);
  assert.equal(guest.stream.events('state').at(-1).find(p=>p.id===guest.player.id).room,'hangout');
  await act(guest,{type:'meeting-media',mode:'join'},403);
  await act(host,{type:'meeting-lock',locked:false});
  await step(guest,1,0,8);
  await step(guest,0,0,2);
  assert.equal(state(host).occupants,2);

  const {callId:hostCall}=await act(host,{type:'meeting-media',mode:'join'});
  const {callId:guestCall}=await act(guest,{type:'meeting-media',mode:'join'});
  assert.equal(state(host).members.length,2);
  assert.deepEqual(state(outside).members,[]);
  const offer={type:'offer',sdp:'v=0\r\n'};
  await act(host,{type:'meeting-signal',target:guest.player.id,targetCall:guestCall,signal:offer});
  assert.deepEqual(guest.stream.events('meeting-signal').at(-1),{
    sender:host.player.id,senderCall:hostCall,targetCall:guestCall,signal:offer,
  });
  assert.deepEqual(outside.stream.events('meeting-signal'),[]);
  await act(outside,{type:'meeting-signal',target:guest.player.id,targetCall:guestCall,signal:offer},403);
  await act(guest,{type:'meeting-media',mode:'camera',enabled:true,callId:guestCall});
  assert.equal(state(host).members.find(member=>member.id===guest.player.id).video,true);
  await act(host,{type:'meeting-lock',locked:true});
  host.stream.emit('close');
  assert.equal(state(guest).lockOwner,null);
  assert.deepEqual(state(guest).members.map(member=>member.id),[guest.player.id]);
  await act(guest,{type:'meeting-signal',target:host.player.id,targetCall:hostCall,signal:offer},409);
});

test('nearby huddles require acceptance and route signals only to the accepted teammate',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const clients=[];
  for(const name of ['Caller','Guest','Bystander']){
    const session=await send(server,'/join',{name});
    clients.push({...session,stream:request(server,'GET','/events?token='+session.token)});
  }
  const [caller,guest,bystander]=clients;
  const act=(client,body,status)=>send(server,'/action',{token:client.token,...body},status);
  await act(caller,{type:'near-call-invite',target:guest.player.id});
  assert.equal(guest.stream.events('near-call-invite').at(-1).from,caller.player.id);
  assert.equal(bystander.stream.events('near-call-invite').length,0);
  await act(caller,{type:'meeting-media',mode:'join'},403);
  await act(guest,{type:'near-call-reply',from:caller.player.id,accept:true});
  assert.equal(caller.stream.events('near-call').at(-1).peerId,guest.player.id);
  assert.equal(guest.stream.events('near-call').at(-1).peerId,caller.player.id);
  assert.equal(bystander.stream.events('near-call').length,0);
  const {callId}=await act(guest,{type:'meeting-media',mode:'join'});
  const {callId:callerCall}=await act(caller,{type:'meeting-media',mode:'join'});
  const offer={type:'offer',sdp:'v=0\r\n'};
  await act(caller,{type:'meeting-signal',target:guest.player.id,targetCall:callId,signal:offer});
  assert.equal(guest.stream.events('meeting-signal').at(-1).sender,caller.player.id);
  assert.equal(bystander.stream.events('meeting-signal').length,0);

  await act(caller,{type:'meeting-signal',target:guest.player.id,targetCall:callId,signal:{type:'relay'}});
  assert.equal(guest.stream.events('meeting-signal').at(-1).signal.type,'relay');
  const body=Buffer.alloc(3200).toString('base64');
  const frame={
    type:'meeting-relay',kind:'audio',body,callId:callerCall,
    targets:[{id:guest.player.id,callId},{id:bystander.player.id,callId}],
  };
  await act(caller,frame);
  assert.deepEqual(guest.stream.events('meeting-relay').at(-1),{
    sender:caller.player.id,senderCall:callerCall,targetCall:callId,kind:'audio',body,
  });
  assert.deepEqual(bystander.stream.events('meeting-relay'),[]);
  await act(caller,{...frame,kind:'video',body:'/9j/AAAA'},400);
  await act(caller,{type:'meeting-media',mode:'camera',enabled:true,callId:callerCall});
  await act(caller,{...frame,kind:'video',body:'/9j/AAAA'});
  assert.equal(guest.stream.events('meeting-relay').at(-1).kind,'video');
  await act(caller,{type:'meeting-media',mode:'leave'});
  await act(caller,frame,403);
  assert.equal(guest.stream.events('near-call').at(-1),null);
  await act(guest,{type:'meeting-media',mode:'join'},403);
});

test('laptop work drains energy, coffee restores it, and bathroom occupancy blocks entry',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const users=[];
  for(const name of ['Worker','Guest']){
    const session=await send(server,'/join',{name});
    users.push({...session,seq:0,stream:request(server,'GET','/events?token='+session.token)});
  }
  const [worker,guest]=users;
  const act=(client,body,status)=>send(server,'/action',{token:client.token,...body},status);
  const current=client=>client.stream.events('state').at(-1).find(p=>p.id===client.player.id);
  async function walk(client,axis,goal){
    const count=Math.round(Math.abs(goal-current(client)[axis])/(speed/30));
    const direction=Math.sign(goal-current(client)[axis]);
    for(let left=count;left>0;left-=20){
      await act(client,{type:'move',dx:axis==='x'?direction:0,dy:axis==='y'?direction:0,seq:++client.seq});
      t.mock.timers.tick(Math.min(left,20)*1000/30);
    }
    await act(client,{type:'move',dx:0,dy:0,seq:++client.seq});
    t.mock.timers.tick(70);
  }
  await walk(worker,'y',602);
  await walk(worker,'x',238);
  await walk(worker,'y',210);
  await act(worker,{type:'interact'});
  t.mock.timers.tick(38_000);
  const seated=current(worker);
  const chair=spots.find(spot=>spot.id===seated.seat);
  assert.equal(seated.working,true);
  assert.deepEqual([seated.x,seated.y,seated.dir],[chair.x,chair.y,chair.facing]);
  assert.ok(seated.energy<=28);

  await walk(worker,'x',238);
  assert.equal(current(worker).working,false);
  await walk(worker,'y',446);
  await walk(worker,'x',469);
  await walk(worker,'y',537);
  assert.equal(current(worker).room,'kitchen');
  const energy=current(worker).energy;
  await act(worker,{type:'interact'});
  t.mock.timers.tick(80);
  assert.equal(current(worker).energy,energy+35);
  assert.equal(current(worker).effect.text,'☕');

  await walk(worker,'y',590);
  assert.equal(current(worker).room,'toilet');
  await walk(guest,'y',603);
  await walk(guest,'x',238);
  await walk(guest,'y',446);
  await walk(guest,'x',469);
  await walk(guest,'y',590);
  assert.equal(current(guest).room,'kitchen');
  await walk(worker,'y',536);
  assert.equal(current(worker).room,'kitchen');
  assert.equal(guest.stream.events('office-sound').at(-1).kind,'flush');
  await walk(guest,'y',590);
  assert.equal(current(guest).room,'toilet');
});

test('entrance swings away from players approaching from either side and closes once clear',async t=>{
  t.mock.timers.enable({apis:['Date','setInterval'],now:1000});
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const visitor=await send(server,'/join',{name:'Visitor'});
  const observer=await send(server,'/join',{name:'Observer'});
  const stream=request(server,'GET','/events?token='+visitor.token);
  const observerStream=request(server,'GET','/events?token='+observer.token);
  const act=(dy,seq)=>send(server,'/action',{token:visitor.token,type:'move',dx:0,dy,seq});
  const changes=target=>target.events('doors').filter(event=>event.index===0).map(event=>[event.open,event.direction]);
  assert.deepEqual(stream.events('doors')[0].initial,doors.map(()=>false));
  await act(-1,1);
  t.mock.timers.tick(35);
  assert.deepEqual(changes(stream),[[true,-1]]);
  await act(0,2);
  t.mock.timers.tick(1250);
  assert.deepEqual(changes(stream),[[true,-1]]);
  await act(-1,3);
  t.mock.timers.tick(500);
  await act(0,4);
  t.mock.timers.tick(750);
  assert.deepEqual(changes(stream),[[true,-1],[false,-1]]);
  await act(1,5);
  t.mock.timers.tick(500);
  await act(0,6);
  t.mock.timers.tick(750);
  assert.deepEqual(changes(stream),[[true,-1],[false,-1],[true,1],[false,1]]);
  assert.deepEqual(changes(observerStream),changes(stream));
});

test('every work chair faces its laptop and both workspace tables have seats at each end',()=>{
  const tables=furniture.filter(item=>item.type==='desk'||item.type==='meeting');
  for(const id of ['one','two']){
    assert.equal(spots.find(spot=>spot.id===id+'-north').facing,'down');
    assert.equal(spots.find(spot=>spot.id===id+'-south').facing,'up');
  }
  for(const {x,y,facing,laptop} of spots.filter(spot=>spot.work)){
    const [dx,dy]=facingVector[facing];
    assert.ok((laptop.x-x)*dx+(laptop.y-y)*dy>0);
    assert.equal((laptop.x-x)*dy-(laptop.y-y)*dx,0);
    assert.ok(tables.some(table=>laptop.x>table.x&&laptop.x<table.x+table.w&&laptop.y>table.y&&laptop.y<table.y+table.h));
  }
});

test('relay audio worklet packages 100 ms of 48 kHz input as 16 kHz mono PCM',async()=>{
  let Worklet;
  const packets=[];
  const globals={
    sampleRate:48_000,
    AudioWorkletProcessor:class {port={postMessage:packet=>packets.push(new Int16Array(packet))};},
    registerProcessor(name,processor){Worklet=processor;},
  };
  const source=await readFile(new URL('./public/meeting-audio-worklet.js',import.meta.url),'utf8');
  runInNewContext(source,globals);
  const worklet=new Worklet();
  for(let i=0;i<10;i++) worklet.process([[new Float32Array(480).fill(.5)]]);
  assert.equal(packets.length,1);
  assert.equal(packets[0].length,1600);
  assert.ok(packets[0].every(sample=>sample===16384));
});
