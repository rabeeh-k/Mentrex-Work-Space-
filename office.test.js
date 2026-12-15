import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import test from 'node:test';
import { doors, doorLeaves, nearLeaf, move, facingVector, furniture, roomAt, rooms, spawn, speed, spots, walkable } from './public/office.js';
import { officeServer } from './server.js';
import { cameraJob, textureFile, local } from './cycles.js';
import { gunzipSync } from 'node:zlib';

test('the browser receives the Blender environment, skinned motion library and textures',async t=>{
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const get=async path=>{
    const res=request(server,'GET',path);
    await new Promise(resolve=>res.once('finish',resolve));
    assert.equal(res.statusCode,200,path);
    return res;
  };
  const mesh=await get('/office.mesh');
  assert.equal(mesh.headers['Content-Encoding'],'gzip');
  const data=gunzipSync(Buffer.concat(mesh.chunks));
  assert.equal(data.toString('ascii',0,4),'MX03');
  assert.ok(data.length>34);
  assert.equal((data.length-4)%30,0);
  const surfaces=new Set(),screenUV=new Set();
  for(let i=13;i<data.length;i+=10){
    surfaces.add(data[i]&7);
    // Bevels stop the rounded display corners just short of the UV extremes.
    if(data[i]&128){
      const u=data[i-3],v=data[i-2];
      if(Math.min(u,255-u)<=2&&Math.min(v,255-v)<=2)screenUV.add(Math.round(u/255)+2*Math.round(v/255));
    }
  }
  assert.equal(screenUV.size,4,'laptop display UVs span all four corners');
  assert.deepEqual([...surfaces].sort(),[0,1,2,3,4,5,6,7]);
  const panels=gunzipSync(Buffer.concat((await get('/doors.mesh')).chunks));
  assert.equal(panels.toString('ascii',0,4),'MXD2');
  let offset=52;
  for(let leaf=0;leaf<6;leaf++){
    const frame=panels.readUInt32LE(4+8*leaf),glass=panels.readUInt32LE(8+8*leaf);
    assert.ok(frame>0&&frame%3===0);
    assert.equal(glass,leaf===5?0:6);
    const materials=new Set();
    for(let j=0;j<frame;j++)materials.add(panels[offset+j*10+9]&7);
    assert.ok(materials.has(7),'metal hardware');
    assert.equal(materials.has(1),leaf===5,'solid oak only on bathroom door');
    offset+=(frame+glass)*10;
  }
  assert.equal(panels.length,offset+5*6*10,'five fixed glass partitions');
  assert.equal((await get('/environment.jpg')).chunks[0].readUInt16BE(),0xffd8);
  const actor=await get('/worker.mesh');
  const raw=gunzipSync(Buffer.concat(actor.chunks));
  assert.equal(raw.toString('ascii',0,4),'MXH1');
  const start=8+raw.readUInt32LE(4);
  const {vertices,count,cup,bones,clips}=JSON.parse(raw.toString('utf8',8,start));
  assert.equal(bones,33);
  assert.ok(vertices<65536&&count>0&&cup>0);
  let samples=0;
  for(const name of ['walk','run','idle','typing','rest','sit','tired','wave','coffee']){
    const [offset,steps,seconds]=clips[name];
    assert.equal(offset,samples);
    assert.equal(steps,Math.round(seconds*24));
    samples+=steps+1;
  }
  assert.equal(raw.length,start+vertices*64+samples*bones*32+(count+cup)*2);
  for(let i=start+vertices*64;i<raw.length-2*(count+cup);i+=32){
    const norm=Math.hypot(...[0,4,8,12].map(k=>raw.readFloatLE(i+k)));
    assert.ok(Math.abs(norm-1)<.001,'Every joint rotation is a unit quaternion');
  }
  await get('/motion.js');
  for(const name of ['oak_veneer_01','wood_table_001','brown_leather','rectangular_parquet','jersey']){
    const image=await get('/materials/'+name+'.jpg');
    assert.equal(image.headers['Content-Type'],'image/jpeg');
    assert.equal(image.chunks[0].readUInt16BE(),0xffd8);
    if(name!=='jersey'){
      const detail=await get('/detail/'+name+'.jpg');
      assert.equal(detail.headers['Content-Type'],'image/jpeg');
      assert.equal(detail.chunks[0].readUInt16BE(),0xffd8);
    }
  }
});

test('Three.js receives the UVs and texture pairs for the full office',async t=>{
  const server=officeServer();
  t.after(()=>server.emit('close'));
  async function asset(path){
    const res=request(server,'GET',path);
    await new Promise(resolve=>res.once('finish',resolve));
    assert.equal(res.statusCode,200,path);
    const bytes=Buffer.concat(res.chunks);
    return res.headers['Content-Encoding']==='gzip'?gunzipSync(bytes):bytes;
  }
  assert.match((await asset('/three.js')).toString('utf8',0,512),/Three\.js r187/);
  await asset('/three-office.js');
  await asset('/path-trace.js');
  const mesh=await asset('/office.mesh'),stream=await asset('/surfaces.bin');
  assert.equal(stream.toString('ascii',0,4),'MXP1');
  let offset=8+stream.readUInt32LE(4);
  const ranges=JSON.parse(stream.toString('utf8',8,offset));
  let vertices=0,scans=0;
  for(const {name,start,count,native} of ranges){
    assert.equal(start,vertices);
    assert.ok(count>0&&count%3===0);
    vertices+=count;
    if(native){
      scans++;
      assert.ok(stream.subarray(offset,offset+count*6).some(byte=>byte!==0));
      offset+=count*6;
      if(/^(book_.*_cover|coffee-machine_|toilet_)/.test(name)){
        const resolution=name.startsWith('book_')?1024:2048;
        assert.equal((await asset('/pbr/'+name+'-metal.bin')).length,resolution**2);
      }
    }
    if(!name)continue;
    for(const suffix of ['','-finish']){
      const image=await asset('/pbr/'+name+suffix+'.jpg');
      assert.equal(image.readUInt16BE(),0xffd8);
      let i=2;
      while(i<image.length&&![0xffc0,0xffc1,0xffc2].includes(image.readUInt16BE(i))){
        i+=image.readUInt16BE(i+2)+2;
      }
      const resolution=/^(potted_plant|book_)/.test(name)?1024:2048;
      assert.equal(image.readUInt16BE(i+5),resolution,name);
      assert.equal(image.readUInt16BE(i+7),resolution,name);
    }
  }
  assert.equal(ranges.length,14);
  assert.equal(scans,9);
  assert.equal(offset,stream.length);
  assert.equal(vertices*10+4,mesh.length);
  const triangles=vertices/3;
  const material=await asset('/principled.bin');
  assert.equal(material.length,256*48+triangles*13);
  const gi=await asset('/lightmap.bin');
  assert.equal(gi.toString('ascii',0,4),'MXGI');
  const size=gi.readUInt32LE(4);
  assert.equal(size,2048);
  assert.equal(gi.readUInt32LE(8),triangles);
  assert.equal(gi.length,12+triangles*12+size*size*3);
  let charts=0;
  for(let offset=12;offset<12+triangles*12;offset+=12){
    const [x,y,s,t,u,v]=Array.from({length:6},(_,i)=>gi.readUInt16LE(offset+i*2));
    if(!(x||y||s||t||u||v))continue;
    assert.notEqual((s-x)*(v-y)-(t-y)*(u-x),0);
    charts++;
  }
  assert.ok(charts>6000);
  assert.equal((await asset('/procedural.bin')).length,size*size*3);
  assert.equal((await asset('/view.bin')).length,48**3*4);
  assert.equal((await asset('/radiance.bin')).length,1024*2048*3);
  const studio=JSON.parse(await asset('/studio.json'));
  assert.equal(studio.transform,'AgX');
  assert.equal(studio.lights.filter(l=>l.type==='AREA').length,51);
  assert.equal(studio.cameras.length,5);
  const tree=await asset('/rays.bin');
  assert.equal(tree.toString('ascii',0,4),'MXRT');
  assert.equal(tree.readUInt32LE(12),triangles);
  const nodes=tree.readUInt32LE(4),faces=tree.readUInt32LE(8);
  assert.equal(tree.length,16+32*nodes+48*faces);
  let covered=0;
  for(let i=0;i<nodes;i++){
    const skip=tree.readFloatLE(16+32*i+12),leaf=tree.readFloatLE(16+32*i+28);
    assert.ok(skip>i&&skip<=nodes);
    if(leaf<0)continue;
    assert.equal(leaf>>3,covered);
    covered+=leaf&7;
  }
  assert.equal(covered,faces);
});

test('lighting and additional character data match the renderer',async t=>{
  const server=officeServer();
  t.after(()=>server.emit('close'));
  async function download(url){
    const res=request(server,'GET',url);
    await new Promise(resolve=>res.once('finish',resolve));
    assert.equal(res.statusCode,200,url);
    const bytes=Buffer.concat(res.chunks);
    return res.headers['Content-Encoding']==='gzip'?gunzipSync(bytes):bytes;
  }
  const light=await download('/lighting.bin');
  assert.equal(light.length,1024*1280*2);
  assert.ok(light.some(v=>v>150));
  for(const id of ['jersey','knit','suit','tweed']){
    const base='/avatars/'+id;
    assert.equal((await download(base+'-normal.jpg')).readUInt16BE(),0xffd8);
    if(id==='jersey')continue;
    assert.equal((await download(base+'.jpg')).readUInt16BE(),0xffd8);
    const raw=await download(base+'.mesh');
    assert.equal(raw.toString('ascii',0,4),'MXC1');
    const n=raw.readUInt32LE(4),count=raw.readUInt32LE(8);
    assert.ok(n<65536&&n>0&&count%3===0);
    assert.equal(raw.length,12+n*64+count*2);
    for(let i=12;i<12+n*64;i+=64){
      let weights=0;
      for(let j=0;j<4;j++){
        const bone=raw.readFloatLE(i+32+4*j);
        assert.ok(Number.isInteger(bone)&&bone>=0&&bone<32);
        weights+=raw.readFloatLE(i+48+4*j);
      }
      assert.ok(Math.abs(weights-1)<.001);
    }
    for(let i=12+n*64;i<raw.length;i+=2)assert.ok(raw.readUInt16LE(i)<n);
  }
});

test('all rooms and interactions are reachable using the drawn doors', () => {
  assert.equal(spots.some(spot=>spot.id.includes('bench')),false);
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

test('appearance changes reach the other player and invalid choices are rejected',async t=>{
  const server=officeServer();
  t.after(()=>server.emit('close'));
  const a=await send(server,'/join',{name:'Amal',denim:'#292627',complexion:.88,character:'knit'});
  assert.equal(a.player.character,'knit');
  const b=await send(server,'/join',{name:'Ben'});
  assert.equal(a.player.complexion,.88);
  const stream=request(server,'GET','/events?token='+a.token);
  const viewer=request(server,'GET','/events?token='+b.token);
  t.after(()=>{stream.emit('close');viewer.emit('close');});
  const outfit={token:a.token,type:'appearance',color:'#6252eb',denim:'#334249',complexion:.61,
    character:'suit',fit:'broad',eyewear:'graphite',hair:'#291f1c',pattern:'stripe',shoes:'#402a22'};
  await send(server,'/action',outfit);
  await send(server,'/action',{...outfit,complexion:-2},400);
  for(const fields of [{color:'no'},{character:'unknown'},{fit:3},{pattern:'unknown'},{shoes:'bad'}]){
    await send(server,'/action',{...outfit,...fields},400);
  }
  const {token,type,...style}=outfit;
  await eventually(()=>viewer.events('state').at(-1).some(p=>p.id===a.player.id&&
    Object.keys(style).every(k=>p[k]===style[k])),'Outfit reaches Ben');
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
    await step(session,0,-1,Math.round((spawn.y-601)/(speed/30)));
    const ticksToBoard=Math.round((359-session.player.x)/(speed/30));
    const firstLeg=Math.floor(ticksToBoard/2);
    await step(session,1,0,firstLeg);
    await step(session,1,0,ticksToBoard-firstLeg);
    await step(session,0,0,2);
    assert.equal(session.stream.events('state').at(-1).find(p=>p.id===session.player.id).room,'meeting');
  }
  const [a,b]=sessions;
  const open=async session=>send(server,'/action',{token:session.token,type:'interact'});
  const editor=await open(a);
  assert.equal(editor.board,'meeting-board');
  assert.equal((await open(b)).text,'');
  const spectator=await send(server,'/join',{name:'Taylor'});
  const outside=request(server,'GET','/events?token='+spectator.token);
  const preview={type:'board-preview',token:a.token,board:editor.board,edit:editor.edit,seq:2,text:'Live notes\nSecond line'};
  await send(server,'/action',{...preview,token:spectator.token},409);
  await send(server,'/action',preview);
  await send(server,'/action',{...preview,seq:1,text:'Out of order'});
  t.mock.timers.tick(275);
  const view=()=>b.stream.events('board-view').at(-1);
  assert.equal(view().draft.text,preview.text);
  assert.equal(view().draft.name,'Alex');
  assert.equal(view().saved,'');
  assert.equal(outside.events('board-view').length,0);
  await send(server,'/action',{...preview,close:true});
  t.mock.timers.tick(120);
  assert.equal(view().draft,null);
  await send(server,'/action',{...preview,seq:3},409);
  const next=await open(a);
  await send(server,'/action',{...preview,edit:next.edit});
  t.mock.timers.tick(275);
  await send(server,'/action',{token:a.token,type:'board',board:'meeting-board',text:'Review the demo',previous:''});
  assert.equal(b.stream.events('board').at(-1).text,'Review the demo');
  assert.equal(view().saved,'Review the demo');
  assert.equal(view().draft,null);
  await send(server,'/action',{...preview,edit:next.edit,seq:4},409);
  await send(server,'/action',{token:b.token,type:'board',board:'meeting-board',text:'Old draft',previous:''},409);
  t.mock.timers.tick(275);
  assert.equal((await open(b)).text,'Review the demo');
});

test('Cycles validates render bounds and accepts only the known texture library',()=>{
  const view={eye:[194,80,47],yaw:0,pitch:-.1,focal:.47,width:3840,height:2160,samples:2048,
    bounces:16,angles:[1,0,0,0,0],aperture:2.8,focus:3,ev:0,textures:'original'};
  const job=cameraJob(view);
  assert.equal(job.leaves.length,6);
  assert.equal(job.leaves[0][2],-job.leaves[1][2]);
  for(const bad of [{width:9999},{samples:1e6},{bounces:26},{yaw:NaN},{angles:[]},
    {focus:-1},{textures:'../../'},{eye:[Infinity,0,0]}])assert.equal(cameraJob({...view,...bad}),null);
  assert.ok(textureFile('/source/4k/brown_leather-Diffuse.jpg'));
  assert.equal(textureFile('/source/4k/../Mentrex.blend'),undefined);
  const socket={remoteAddress:'127.0.0.1'};
  assert.equal(local({socket,headers:{host:'127.0.0.1:3002',origin:'http://127.0.0.1:3002'}}),true);
  assert.equal(local({socket,headers:{host:'other.test'}}),false);
  assert.equal(local({socket,headers:{host:'localhost',forwarded:'for=external'}}),false);
  assert.equal(local({socket:{remoteAddress:'10.1.1.1'},headers:{host:'localhost'}}),false);
  assert.equal(local({socket:{remoteAddress:'127.0.0.1'},headers:{origin:'https://other',host:'localhost'}}),false);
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
  await step(host,0,-1,Math.round((spawn.y-601)/(speed/30)));
  await step(host,1,0,17);
  await step(host,1,0,17);
  await step(host,0,0,2);
  assert.equal(state(host).occupants,1);
  await act(host,{type:'meeting-lock',locked:true});
  assert.equal(state(outside).lockOwner,host.player.id);
  await step(guest,0,-1,Math.round((spawn.y-601)/(speed/30)));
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

test('door pivots match the Blender stiles and swing away in both directions',()=>{
  const pivots=[[140.4,636],[203.6,636],[259.735,486],[487.735,486],[278,586.265],[481.735,562]];
  const closed=doors.flatMap((_,i)=>doorLeaves(i));
  assert.deepEqual(closed.map(({hx,hy})=>[hx,hy]),pivots);
  for(const [i,[x,y,w,h]] of doors.entries()){
    for(const direction of [-1,1]){
      for(const leaf of doorLeaves(i,direction)){
        const {hx,hy,angle,span}=leaf;
        const dx=span*Math.cos(angle),dy=span*Math.sin(angle);
        assert.ok(Math.abs(w>h?dx:dy)<.001);
        assert.equal(Math.sign(w>h?dy:dx),direction);
        assert.ok(nearLeaf(leaf,hx+dx/2,hy+dy/2,1));
        assert.ok(!nearLeaf(leaf,x+w/2,y+h/2,6),'walkway clear');
      }
    }
  }
});

test('a closed room keeps the camera clear of the door and allows an exit',()=>{
  assert.equal(move({x:270,y:600},4,0,true).x,270);
  assert.equal(move({x:469,y:554},0,4,false,true).y,554);
  assert.equal(move({x:280,y:600},-4,0,true).x,276);
  assert.equal(move({x:469,y:564},0,-4,false,true).y,560);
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
  t.mock.timers.tick(Math.round((spawn.y-636)/(speed/30))*1000/30+1);
  assert.deepEqual(changes(stream),[[true,-1]]);
  await act(0,2);
  t.mock.timers.tick(1250);
  assert.deepEqual(changes(stream),[[true,-1]]);
  await act(-1,3);
  t.mock.timers.tick(630);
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
