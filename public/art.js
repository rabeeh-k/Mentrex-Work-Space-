import { doors, facingVector, furniture, nearPlayer, presence, rooms, size, sleepyEnergy, spots, walls } from './office.js';

const floor=document.createElement('canvas');
floor.width=size.w;floor.height=size.h;
const ctx=floor.getContext('2d');
const fill=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
const box=(c,x,y,w,h,base,top,edge)=>{
  fill(c,x-1,y-1,w+2,h+3,'#4d3429');
  fill(c,x,y,w,h,base);
  fill(c,x,y,w,2,top);
  fill(c,x,y+h-2,w,2,edge);
};
const ellipse=(c,x,y,w,h,color)=>{
  c.fillStyle=color;c.beginPath();c.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);c.fill();
};
function parquet(r){
  const {x,y,w,h,color,id}=r;
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  fill(ctx,x,y,w,h,color);
  const tiled=['kitchen','toilet','entry'].includes(id);
  const tile=tiled?9:12;
  for(let j=y,row=0;j<y+h;j+=tile,row++){
    for(let i=x,col=0;i<x+w;i+=tile,col++){
      const n=(i*19+j*43+i*j*7)%29;
      fill(ctx,i,j,tile,tile,n>12?'#47271a19':'#fff1cc16');
      if(tiled){
        fill(ctx,i,j,tile,1,'#534c4935');fill(ctx,i,j,1,tile,'#534c4935');
      }else{
        for(let z=0;z<3;z++){
          if((row+col)%2) fill(ctx,i+z*4,j+1,1,tile-1,z===0?'#502e2236':'#fff2ce39');
          else fill(ctx,i+1,j+z*4,tile-1,1,z===0?'#502e2236':'#fff2ce39');
        }
        if(n%3===0) fill(ctx,i+4,j+5,5,1,'#643c2a4c');
      }
    }
  }
  fill(ctx,x,y,w,6,'#3b221641');
  fill(ctx,x,y,5,h,'#3b221629');
  ctx.restore();
}
function wall([x,y,w,h,style]){
  fill(ctx,x+3,y+4,w,h,'#2f201c52');
  if(style==='glass'){
    fill(ctx,x,y,w,h,'#456a66');
    fill(ctx,x+1,y+1,w-2,h-2,'#96c5ad');
    if(w>h){
      fill(ctx,x+1,y+2,w-2,2,'#e2efc6');
      for(let i=x+10;i<x+w;i+=21)fill(ctx,i,y,2,h,'#537773');
    }else{
      fill(ctx,x+2,y+1,2,h-2,'#e2efc6');
      for(let i=y+10;i<y+h;i+=21)fill(ctx,x,i,w,2,'#537773');
    }
  }else{
    fill(ctx,x,y,w,h,'#553429');
    fill(ctx,x,y,w,2,'#b97a52');
    if(w>h){
      fill(ctx,x,y+2,w,3,'#80513a');
      for(let i=x+7;i<x+w;i+=8)fill(ctx,i,y+2,1,h-2,'#442a23');
    }else{
      fill(ctx,x+1,y,2,h,'#986044');
      for(let i=y+7;i<y+h;i+=8)fill(ctx,x+3,i,w-3,1,'#754632');
    }
  }
}
function furnish({type,x,y,w,h,facing,style}){
  if(type==='desk'){
    fill(ctx,x+4,y+5,w+5,h+5,'#4a2e2555');
    box(ctx,x,y,w,h,'#c58745','#efb96a','#805333');
    fill(ctx,x+4,y+4,w-8,h-8,'#e5a658');
    fill(ctx,x+23,y+8,12,h-16,'#f6ddb2');
    for(let j=y+21;j<y+h-9;j+=37){
      fill(ctx,x+27,j,4,3,'#c99f74');
    }
  }else if(type==='bench'){
    fill(ctx,x+3,y+4,w,h,'#4d302455');
    for(const legY of [y+3,y+h-3]){
      fill(ctx,x+3,legY,13,4,'#5a392a');
    }
    box(ctx,x,y,w,h,'#b77e4b','#e4b578','#74482d');
    for(const slat of [5,10,15]){
      fill(ctx,x+slat,y+2,1,h-4,'#895532');
      fill(ctx,x+slat+1,y+3,1,h-6,'#d7a369');
    }
    fill(ctx,x,y,4,h,'#745039');
    fill(ctx,x+1,y+1,2,h-2,'#b08054');
    fill(ctx,x+7,y+8,2,1,'#eac08b');fill(ctx,x+13,y+h-10,2,1,'#eac08b');
  }else if(type==='chair'){
    const lounge=style==='lounge';
    fill(ctx,x+2,y+4,w,h,'#46302749');
    box(ctx,x+2,y+1,w-4,h-2,lounge?'#a35935':'#3a403e',lounge?'#d38855':'#606460',lounge?'#733e2a':'#242926');
    const back=lounge?'#793e2b':'#242927';
    if(facing==='right'||facing==='left'){
      fill(ctx,facing==='right'?x:x+w-3,y+3,3,h-5,back);
    }else{
      fill(ctx,x+2,facing==='down'?y:y+h-2,w-4,3,back);
    }
    fill(ctx,x+4,y+h,2,2,'#48382c');fill(ctx,x+w-6,y+h,2,2,'#48382c');
  }else if(type==='meeting'||type==='round'){
    ellipse(ctx,x+4,y+6,w,h,'#5b362d63');
    ellipse(ctx,x,y+3,w,h,type==='round'?'#8b7861':'#9b6038');
    ellipse(ctx,x,y,w,h,type==='round'?'#f5ead3':'#eab16b');
    if(type==='meeting'){
      fill(ctx,x+21,y+4,w-42,h-8,'#f9e7c6');
    }else{
      fill(ctx,x+24,y+15,10,8,'#607d69');fill(ctx,x+20,y+18,8,6,'#cd8970');
      fill(ctx,x+12,y+10,6,5,'#b6a593');
    }
  }else if(type==='board'){
    fill(ctx,x+3,y+4,w,h,'#34261f66');
    box(ctx,x,y,w,h,'#506059','#84928b','#30413b');
    fill(ctx,x+2,y+2,w-4,h-5,'#fff8e8');
    fill(ctx,x+3,y+3,w-6,1,'#fffdf7');
    const lineY=y+5;
    fill(ctx,x+7,lineY,Math.round(w*0.24),2,'#388370');
    fill(ctx,x+7,lineY+4,Math.round(w*0.30),1,'#a0a89a');
    if(h>18){
      fill(ctx,x+7,lineY+8,Math.round(w*0.18),1,'#a0a89a');
      fill(ctx,x+7,lineY+12,Math.round(w*0.27),1,'#a0a89a');
    }
    for(const [offset,color,ink] of [[26,'#e9bb72','#aa733d'],[14,'#b7cde8','#668db4']]){
      const noteX=x+w-offset, noteY=y+4+(offset===14?1:0);
      fill(ctx,noteX+1,noteY+1,9,7,'#5b443343');
      fill(ctx,noteX,noteY,9,7,color);
      fill(ctx,noteX+2,noteY+3,5,1,ink);
    }
    fill(ctx,x+w-20,y+h-2,15,2,'#384440');
    fill(ctx,x+w-19,y+h-3,5,1,'#7fc1a4');
    fill(ctx,x+w-12,y+h-3,5,1,'#dea67f');
  }else if(type==='plant'){
    fill(ctx,x+3,y+10,w-5,7,'#89604a');
    fill(ctx,x+5,y+12,w-7,3,'#b47c5c');
    for(const [a,b,c] of [[0,5,'#35594b'],[3,0,'#608b65'],[8,2,'#73a26b'],[9,6,'#42694e'],[4,6,'#4f7b55']]) fill(ctx,x+a,y+b,6,6,c);
  }else if(type==='counter'){
    box(ctx,x,y,w,h,'#806047','#b99470','#574332');
    fill(ctx,x+2,y+4,w-4,12,'#343735');
    fill(ctx,x+3,y+5,w-6,2,'#797d74');fill(ctx,x+5,y+11,7,3,'#e5d6b8');
    fill(ctx,x+3,y+24,w-6,9,'#b9bdb2');fill(ctx,x+5,y+27,w-10,4,'#8a9690');
  }else if(type==='shelf'){
    box(ctx,x,y,w,h,'#885333','#bf8254','#684733');
    for(let i=0;i<5;i++) fill(ctx,x+4+i*5,y+5,3,8,['#ecad59','#d8c6a3','#44675b','#bd7659','#d1a77a'][i]);
  }else{
    box(ctx,x,y,w,h,'#e6eee1','#f6faef','#9aa9a7');
    ellipse(ctx,x+3,y+5,w-6,h-9,'#a4b8b3');
    fill(ctx,x+6,y+2,3,3,'#6e8d89');
  }
}
function laptop(context,x,y,facing='up') {
  const angles={up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2};
  context.save();
  context.translate(x,y);
  context.rotate(angles[facing]);
  fill(context,-8,-6,16,13,'#33393e');
  fill(context,-7,-6,14,7,'#c2cbd0');
  fill(context,-6,-5,12,5,'#303e4a');
  fill(context,-5,-4,10,3,'#9ad1c5');
  fill(context,-7,1,14,6,'#d5dde1');
  fill(context,-5,2,10,3,'#69747d');
  for(let key=-4;key<=4;key+=2) fill(context,key,2,1,2,'#353f44');
  fill(context,-2,5,4,1,'#a5b1b8');
  context.restore();
}
function swingingDoor(c,index,openness,locked){
  const [x,y,w,h]=doors[index];
  const horizontal=w>h, doubleDoor=index===0;
  const span=((horizontal?w:h)-4)/(doubleDoor?2:1);
  for(const opposite of doubleDoor?[false,true]:[false]){
    c.save();
    c.translate(x+(horizontal?(opposite?w-2:2):w/2),y+(horizontal?h/2:2));
    const swing=(horizontal?openness:-openness)*Math.PI*0.48;
    c.rotate((horizontal?0:Math.PI/2)+(opposite?Math.PI-swing:swing));
    const color=locked?'#883e40':'#805b42';
    fill(c,0,-2,span,4,color);
    fill(c,1,-2,span-2,1,locked?'#edac9f':'#c49c72');
    fill(c,Math.round(span*0.33),-1,Math.round(span*0.34),2,locked?'#c9776b':'#a2b4a6');
    fill(c,span-5,-3,3,2,'#edc17d');
    c.restore();
  }
}
function build(){
  for(const room of rooms)parquet(room);
  for(const w of walls)wall(w);
  for(const [x,y,w,h] of doors){
    fill(ctx,x,y,w,h,'#8b694f');
    if(w>h){
      fill(ctx,x,y+2,w,2,'#f2cc89');
      fill(ctx,x,y,3,h,'#523b2f');fill(ctx,x+w-3,y,3,h,'#523b2f');
    }else{
      fill(ctx,x+2,y,2,h,'#f2cc89');
      fill(ctx,x,y,w,3,'#523b2f');fill(ctx,x,y+h-3,w,3,'#523b2f');
    }
  }
  for(const f of furniture)furnish(f);
  for(const {laptop:device,facing} of spots){
    if(device) laptop(ctx,device.x,device.y,facing);
  }
  for(const r of rooms){
    const [x,y]=r.label;
    const outside=r.id==='entry';
    const font=r.w<80?9:10;
    ctx.font='bold '+font+'px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    const label=r.name.toUpperCase();
    const w=Math.ceil(ctx.measureText(label).width)+10;
    if(!outside){
      fill(ctx,x-w/2,y-8,w,15,'#513e32');
      fill(ctx,x-w/2,y-8,w,1,'#ad8163');
    }
    ctx.fillStyle=outside?'#eebd82':'#ffe8be';ctx.fillText(label,x,y);
  }
}
build();
export function avatar(c,x,y,color,{dir='down',moving=false,seat=null,working=false,energy=100,drinking=false,now=0}={}){
  x=Math.round(x);y=Math.round(y);
  const [dx,dy]=facingVector[dir]||facingVector.down;
  const step=moving?Math.floor(now/120)%2:0;
  if(seat){
    y+=4;
    const kneeX=x+dx*5, kneeY=y-3+dy*4;
    ellipse(c,x-6,y-5,12,5,'#30252260');
    fill(c,kneeX-4,kneeY-2,8,5,'#283138');
    if(dx){
      fill(c,kneeX+dx*2-1,kneeY+1,4,3,'#161d24');
    }else{
      fill(c,kneeX-4,kneeY+dy*2,3,3,'#161d24');
      fill(c,kneeX+1,kneeY+dy*2,3,3,'#161d24');
    }
  }else{
    ellipse(c,x-8,y-3,16,7,'#30252260');
    fill(c,x-5,y-7-(step?2:0),4,7,'#283138');
    fill(c,x+1,y-7+(step?1:0),4,7,'#283138');
    fill(c,x-5,y-2-(step?2:0),4,2,'#161d24');fill(c,x+1,y-2+(step?1:0),4,2,'#161d24');
  }
  fill(c,x-7,y-16,14,10,'#2b3036');
  fill(c,x-6,y-15,12,8,color);
  fill(c,x-6,y-9,12,2,'#30293e35');
  if(!seat||!working){
    fill(c,x-8,y-10,2,3,'#b76f53');fill(c,x+6,y-10,2,3,'#b76f53');
  }
  fill(c,x-6,y-26,12,11,'#28262b');
  fill(c,x-5,y-25,10,3,'#4b3536');
  if(dir!=='up'){
    const side=dir==='left'?-1:dir==='right'?1:0;
    fill(c,x-4+side,y-22,8,7,'#e9a880');
    const eyeHeight=energy<=sleepyEnergy?1:2;
    fill(c,x-3+side,y-20,2,eyeHeight,'#382729');
    if(!side)fill(c,x+1,y-20,2,eyeHeight,'#382729');
  }
  if(seat&&working){
    const reach=Math.floor(now/120)%2;
    for(const side of [-1,1]){
      const extend=3+(side===1?reach:1-reach);
      fill(c,x-dy*side*4+dx*extend-1,y-11+dx*side*2+dy*extend,3,3,'#de9975');
    }
  }
  if(drinking){
    const raised=Math.floor(now/430)%2===0;
    const cupX=x+(raised?2:7), cupY=y-(raised?20:12);
    fill(c,cupX+1,cupY+1,6,5,'#c4815d');
    fill(c,cupX,cupY,5,6,'#f5e0c0');
    fill(c,cupX,cupY,5,1,'#6c3d2b');
    const steam=Math.floor(now/180)%3;
    fill(c,cupX+1+steam%2,cupY-2-steam,1,2,'#fff1d8');
  }
}
export function paint(canvas, players, localId, now, zoom=1, {meetingLocked=false,bathroomLocked=false,doorAngles=[]}={}){
  const {clientWidth:width,clientHeight:height}=canvas;
  if(!width||!height) return;
  const density=window.devicePixelRatio||1;
  const pixelWidth=Math.round(width*density), pixelHeight=Math.round(height*density);
  if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){
    canvas.width=pixelWidth;
    canvas.height=pixelHeight;
  }
  const c=canvas.getContext('2d');
  c.setTransform(density,0,0,density,0,0);
  c.clearRect(0,0,width,height);
  const local=players.find(p=>p.id===localId);
  const target=local&&nearPlayer(local,players);
  const scale=Math.min(width/478,height/674)*zoom;
  const center=(focus,viewport,start,end)=>{
    const half=viewport/(2*scale);
    return half*2>=end-start||zoom===1?(start+end)/2:Math.max(start+half,Math.min(end-half,focus));
  };
  const x=width/2-center(local?.x??288,width,50,526)*scale;
  const y=height/2-center(local?.y??350,height,16,706)*scale;
  c.save();
  c.imageSmoothingEnabled=false;
  c.translate(x,y);
  c.scale(scale,scale);
  c.drawImage(floor,0,0);
  for(const index of doors.keys()){
    swingingDoor(c,index,doorAngles[index]||0,index===3&&meetingLocked||index===4&&bathroomLocked);
  }
  if(meetingLocked){
    const [doorX,doorY]=doors[3];
    c.textAlign='center';c.textBaseline='middle';c.font='bold 9px monospace';
    fill(c,doorX-48,doorY+10,46,14,'#492826');
    c.fillStyle='#ffe5db';
    c.fillText('LOCKED',doorX-25,doorY+17);
  }
  if(bathroomLocked){
    const [doorX,doorY]=doors[4];
    c.textAlign='center';c.textBaseline='middle';c.font='bold 8px monospace';
    fill(c,doorX-9,doorY-13,49,12,'#492826');
    c.fillStyle='#ffe5db';
    c.fillText('IN USE',doorX+15,doorY-7);
  }
  for(const p of [...players].sort((a,b)=>a.y-b.y)){
    if(p.id===localId&&!p.seat){
      ellipse(c,p.x-11,p.y-6,22,12,'#253d39');
      ellipse(c,p.x-9,p.y-4,18,8,'#acf4bf');
    }
    if(p.id===target?.id) ellipse(c,p.x-9,p.y-4,18,8,'#f6db96');
    const effect=p.effect&&p.effect.until>Date.now()?p.effect.text:null;
    avatar(c,p.x,p.y,p.color,{...p,now,drinking:effect==='☕'});
    c.textAlign='center';c.textBaseline='middle';c.font='bold 9px monospace';
    const w=Math.ceil(c.measureText(p.name).width)+10;
    fill(c,Math.round(p.x-w/2),Math.round(p.y-40),w,12,p.id===localId?'#173d38':'#302c34');
    c.fillStyle=p.id===localId?'#b9f7df':'#fff0de';
    c.fillText(p.name,Math.round(p.x),Math.round(p.y-34));
    if(p.status) fill(c,Math.round(p.x+w/2-1),Math.round(p.y-39),4,4,presence[p.status]);
    if(Number.isFinite(p.energy)){
      fill(c,Math.round(p.x-10),Math.round(p.y-28),20,2,'#392b27');
      fill(c,Math.round(p.x-10),Math.round(p.y-28),Math.ceil(p.energy/5),2,p.energy<=sleepyEnergy?'#f8bf77':'#97e4ab');
    }
    if(p.working){
      const bx=Math.round(p.x+8), by=Math.round(p.y-25);
      fill(c,bx,by,20,17,'#fff2d4');
      fill(c,bx,by+11,3,5,'#fff2d4');
      laptop(c,bx+10,by+8);
      fill(c,bx+4+Math.floor(now/110)%8,by+10,2,1,'#fffabb');
    }
    if(p.energy<=sleepyEnergy&&effect!=='☕'){
      const lift=Math.floor(now/220)%4;
      c.font='bold 9px monospace';c.fillStyle='#fff2d4';
      c.fillText('z'+(lift>1?'z':''),p.x-13,p.y-22-lift);
    }
    if(effect&&effect!=='…'&&effect!=='☕'){
      fill(c,Math.round(p.x+7),Math.round(p.y-26),17,15,'#fff1d9');
      c.font='11px sans-serif';c.fillStyle='#26332f';c.fillText(effect,p.x+15,p.y-18);
    }
  }
  c.restore();
  return {width,height,scale,x,y};
}
