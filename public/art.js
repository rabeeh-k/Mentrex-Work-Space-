import { doors, doorLeaves, nearLeaf, facingVector, furniture, nearPlayer, presence, rooms, size, sleepyEnergy, spots, walls } from './office.js';
import { cyclesView } from './cycles-view.js';

import { loadActors } from './motion.js';

const floor=document.createElement('canvas');
floor.width=size.w;floor.height=size.h;
const ctx=floor.getContext('2d');
const fill=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
function surface(c,x,y,w,h,light,dark){
  const tone=c.createLinearGradient(x,y,x+w*0.3,y+h);
  tone.addColorStop(0,light);tone.addColorStop(1,dark);
  fill(c,x,y,w,h,tone);
}
function panel(c,x,y,w,h,r,color){
  c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
}
const box=(c,x,y,w,h,base,top,edge)=>{
  panel(c,x-1,y,w+2,h+4,2,edge);
  surface(c,x,y,w,h,top,base);
  fill(c,x+1,y+h,w-2,2,edge);
};
const ellipse=(c,x,y,w,h,color)=>{
  c.fillStyle=color;c.beginPath();c.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);c.fill();
};
function shadow(c,x,y,w,h,blur=5){
  c.save();
  c.shadowColor='#231b17a8';
  c.shadowBlur=blur;
  c.shadowOffsetX=3;c.shadowOffsetY=5;
  panel(c,x,y,w,h,2,'#32262170');
  c.restore();
}
function floorboards(r){
  const {x,y,w,h,id}=r;
  const colors={one:'#bb9168',two:'#bf9b75',hall:'#a38263',hangout:'#b78b69',meeting:'#b99773',
    kitchen:'#a49f8f',toilet:'#939f99',entry:'#7b7770'};
  const tiled=['kitchen','toilet','entry'].includes(id);
  ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  fill(ctx,x,y,w,h,colors[id]);
  const depth=tiled?14:8;
  const length=tiled?14:46;
  for(let j=y,row=0;j<y+h;j+=depth,row++){
    const offset=tiled?0:(row*17)%length;
    for(let i=x-offset,col=0;i<x+w;i+=length,col++){
      const n=(row*19+col*43+row*col*7)%29;
      fill(ctx,i,j,length,depth,n>12?'#44251913':'#fff2d015');
      fill(ctx,i,j,length,1,tiled?'#444b4536':'#553e2e30');
      fill(ctx,i,j,1,depth,'#49362337');
      if(!tiled){
        fill(ctx,i+1,j+1,length-1,1,'#ffe6c528');
        fill(ctx,i+5+n%7,j+3+n%3,12+n%16,1,n%2?'#63473517':'#fff2d723');
      }
    }
  }
  const light=ctx.createRadialGradient(x+w*0.43,y+h*0.33,8,x+w*0.43,y+h*0.33,Math.max(w,h)*0.74);
  light.addColorStop(0,'#fff2cc53');
  light.addColorStop(0.55,'#fff2cc09');
  light.addColorStop(1,'#281f2358');
  fill(ctx,x,y,w,h,light);
  ctx.restore();
}
function rug(x,y,w,h,body,trim){
  shadow(ctx,x,y,w,h,4);
  panel(ctx,x,y,w,h,7,trim);
  panel(ctx,x+2,y+2,w-4,h-4,6,body);
  for(let row=y+5;row<y+h-4;row+=3)fill(ctx,x+5,row,w-10,1,'#fff4d511');
}
function wall([x,y,w,h,style]){
  const horizontal=w>h;
  const glass=style==='glass';
  const cap=glass?4:5;
  shadow(ctx,x,y,w,h,glass?5:8);
  if(horizontal){
    surface(ctx,x,y-cap,w,h+cap,glass?'#799c91':'#a88769',glass?'#426861':'#644d3e');
    fill(ctx,x+1,y-cap,w-2,1,glass?'#c8e7d5':'#dfbe99');
    fill(ctx,x,y+h-1,w,2,glass?'#37544e':'#493830');
    if(glass) for(let i=x+10;i<x+w;i+=22)fill(ctx,i,y-cap,2,h+cap,'#35564f');
  }else{
    surface(ctx,x,y-cap,w,h+cap,glass?'#8cb6a6':'#947559',glass?'#557f74':'#715644');
    fill(ctx,x,y-cap,1,h+cap,glass?'#c9e7d6':'#c5a484');
    fill(ctx,x+w-2,y-cap,2,h+cap,glass?'#395953':'#584336');
    if(glass) for(let i=y+10;i<y+h;i+=22)fill(ctx,x,i,w,2,'#446861');
  }
}
function furnish({type,x,y,w,h,facing,style}){
  if(type==='column'){
    box(ctx,x,y,w,h,'#945525','#bf8146','#603618');
  }else if(type==='desk'){
    shadow(ctx,x,y,w,h,7);
    box(ctx,x,y,w,h,'#a66c42','#d7a875','#634632');
    surface(ctx,x+2,y+2,w-4,h-4,'#e2b887','#bc8959');
    for(let plank=x+7;plank<x+w-5;plank+=7)fill(ctx,plank,y+3,1,h-6,'#66433125');
    panel(ctx,x+24,y+17,10,h-34,3,'#8e654a');
    for(let j=y+21;j<y+h-9;j+=37){
      panel(ctx,x+27,j,4,3,1,'#503f37');
    }
  }else if(type==='chair'){
    const lounge=style==='lounge';
    shadow(ctx,x+2,y+1,w-4,h-2,3);
    box(ctx,x+2,y+1,w-4,h-2,lounge?'#996855':'#364543',lounge?'#c69172':'#697974',lounge?'#68453c':'#222d2b');
    const back=lounge?'#793e2b':'#242927';
    if(facing==='right'||facing==='left'){
      fill(ctx,facing==='right'?x:x+w-3,y+3,3,h-5,back);
    }else{
      fill(ctx,x+2,facing==='down'?y:y+h-2,w-4,3,back);
    }
    fill(ctx,x+4,y+h,2,2,'#48382c');fill(ctx,x+w-6,y+h,2,2,'#48382c');
  }else if(type==='meeting'||type==='round'){
    ctx.save();
    ctx.shadowColor='#2d211bd0';ctx.shadowBlur=7;ctx.shadowOffsetX=3;ctx.shadowOffsetY=5;
    ellipse(ctx,x,y+4,w,h,type==='round'?'#756953':'#805639');
    ctx.restore();
    const tone=ctx.createLinearGradient(x,y,x+w*0.33,y+h);
    tone.addColorStop(0,type==='round'?'#faf1de':'#e1bb90');
    tone.addColorStop(1,type==='round'?'#bbae94':'#b48054');
    ellipse(ctx,x,y,w,h,tone);
    if(type==='meeting'){
      panel(ctx,x+21,y+8,w-42,h-16,5,'#e8ca9c');
    }else{
      fill(ctx,x+24,y+15,10,8,'#607d69');fill(ctx,x+20,y+18,8,6,'#cd8970');
      fill(ctx,x+12,y+10,6,5,'#b6a593');
    }
  }else if(type==='board'){
    shadow(ctx,x,y,w,h,4);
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
    ellipse(ctx,x+3,y+11,w-1,9,'#44332966');
    panel(ctx,x+3,y+8,w-5,9,3,'#a77d62');
    ellipse(ctx,x+3,y+6,w-5,6,'#5f5140');
    for(const [a,b,c] of [[0,5,'#36594b'],[7,0,'#7b996d'],[9,4,'#56805b'],[4,3,'#709565'],[5,7,'#426f56']]){
      ellipse(ctx,x+a,y+b,7,6,c);
    }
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
  panel(context,-8,-5,17,14,2,'#46352858');
  panel(context,-8,-6,16,13,2,'#33393e');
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
  for(const {hx,hy,angle,span} of doorLeaves(index,openness)){
    c.save();
    c.translate(hx,hy);
    c.rotate(angle);
    const color=locked?'#883e40':'#805b42';
    fill(c,1,-1,span,6,'#34262052');
    fill(c,0,-2,span,5,color);
    fill(c,0,2,span,1,locked?'#633238':'#514033');
    fill(c,1,-2,span-2,1,locked?'#edac9f':'#c49c72');
    fill(c,Math.round(span*0.33),-1,Math.round(span*0.34),2,locked?'#c9776b':'#a2b4a6');
    fill(c,span-5,-3,3,2,'#edc17d');
    c.restore();
  }
}
function build(){
  shadow(ctx,64,34,448,612,23);
  shadow(ctx,137,632,70,44,12);
  surface(ctx,64,622,448,24,'#776052','#423730');
  surface(ctx,137,649,70,26,'#706858','#403b36');
  for(const room of rooms)floorboards(room);
  rug(110,146,128,217,'#777a69','#aaa38b');
  rug(332,164,126,217,'#706f67','#a49a87');
  rug(104,524,94,75,'#9c735d','#c49978');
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
}
function roomSign(c,room){
  const outside=room.id==='entry';
  const font=room.w<80?9:10;
  c.font='600 '+font+'px system-ui, sans-serif';c.textAlign='center';c.textBaseline='middle';
  const w=Math.ceil(c.measureText(room.name).width)+14;
  if(!outside){
    panel(c,1-w/2,-6,w,15,4,'#32231b60');
    panel(c,-w/2,-8,w,15,4,'#3c3830');
  }
  c.fillStyle=outside?'#e2c4a5':'#f7eee0';c.fillText(room.name,0,0);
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
  fill(c,x-6,y-15,10,2,'#ffecd042');
  fill(c,x-6,y-9,12,2,'#30293e55');
  fill(c,x+4,y-14,2,5,'#30293e33');
  if(!seat||!working){
    fill(c,x-8,y-10,2,3,'#b76f53');fill(c,x+6,y-10,2,3,'#b76f53');
  }
  fill(c,x-6,y-26,12,11,'#28262b');
  fill(c,x-5,y-25,10,3,'#4b3536');
  if(dir!=='up'){
    const side=dir==='left'?-1:dir==='right'?1:0;
    fill(c,x-4+side,y-22,8,7,'#e9a880');
    fill(c,x-4+side,y-17,8,2,'#b9785d');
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
  const leftBound=40, rightBound=536, topBound=14, bottomBound=698;
  const scale=Math.min(width/(rightBound-leftBound),height/(bottomBound-topBound))*zoom;
  const center=(focus,viewport,start,end)=>{
    const half=viewport/(2*scale);
    return half*2>=end-start||zoom===1?(start+end)/2:Math.max(start+half,Math.min(end-half,focus));
  };
  const x=width/2-center(local?.x??288,width,leftBound,rightBound)*scale;
  const y=height/2-center(local?.y??356,height,topBound,bottomBound)*scale;
  const avatarAnchor=(worldX,worldY,lift=0)=>[x+worldX*scale,y+(worldY-lift)*scale];

  c.save();
  c.transform(scale,0,0,scale,x,y);
  c.drawImage(floor,0,0);
  for(const index of doors.keys()){
    swingingDoor(c,index,doorAngles[index]||0,index===3&&meetingLocked||index===4&&bathroomLocked);
  }

  const atWorld=(worldX,worldY)=>{
    c.save();
    c.translate(worldX,worldY);
  };
  for(const room of rooms){
    atWorld(...room.label);
    roomSign(c,room);
    c.restore();
  }
  for(const [locked,index,label] of [[meetingLocked,3,'LOCKED'],[bathroomLocked,4,'IN USE']]){
    if(!locked) continue;
    const [doorX,doorY,w,h]=doors[index];
    atWorld(doorX+w/2,doorY+h/2);
    c.textAlign='center';c.textBaseline='middle';c.font='bold 9px monospace';
    panel(c,-25,6,50,14,4,'#492826');
    c.fillStyle='#ffe5db';c.fillText(label,0,13);
    c.restore();
  }
  for(const p of [...players].sort((a,b)=>a.y-b.y)){
    atWorld(p.x,p.y);
    if(p.id===localId&&!p.seat){
      ellipse(c,-11,-6,22,12,'#253d39');
      ellipse(c,-9,-4,18,8,'#acf4bf');
    }
    if(p.id===target?.id) ellipse(c,-9,-4,18,8,'#f6db96');
    const effect=p.effect&&p.effect.until>Date.now()?p.effect.text:null;
    avatar(c,0,0,p.color,{...p,now,drinking:effect==='☕'});
    c.textAlign='center';c.textBaseline='middle';c.font='600 10px system-ui, sans-serif';
    const w=Math.ceil(c.measureText(p.name).width)+12;
    panel(c,-w/2,-41,w,13,4,p.id===localId?'#23453d':'#323936');
    c.fillStyle=p.id===localId?'#c4f3df':'#fff0de';
    c.fillText(p.name,0,-34);
    if(p.status) fill(c,Math.round(w/2-1),-39,4,4,presence[p.status]);
    if(Number.isFinite(p.energy)){
      fill(c,-10,-28,20,2,'#392b27');
      fill(c,-10,-28,Math.ceil(p.energy/5),2,p.energy<=sleepyEnergy?'#f8bf77':'#97e4ab');
    }
    if(p.working){
      const bx=8, by=-25;
      fill(c,bx,by,20,17,'#fff2d4');
      fill(c,bx,by+11,3,5,'#fff2d4');
      laptop(c,bx+10,by+8);
      fill(c,bx+4+Math.floor(now/110)%8,by+10,2,1,'#fffabb');
    }
    if(p.energy<=sleepyEnergy&&effect!=='☕'){
      const lift=Math.floor(now/220)%4;
      c.font='bold 9px monospace';c.fillStyle='#fff2d4';
      c.fillText('z'+(lift>1?'z':''),-13,-22-lift);
    }
    if(effect&&effect!=='…'&&effect!=='☕'){
      fill(c,7,-26,17,15,'#fff1d9');
      c.font='11px sans-serif';c.fillStyle='#26332f';c.fillText(effect,15,-18);
    }
    c.restore();
  }
  c.restore();
  return {width,height,scale,avatarAnchor};
}

// World coordinates use x and y for the floor plan and z for height above it.
const rgbCache = new Map();
function rgb(hex) {
  if (!rgbCache.has(hex)) {
    const value = Number.parseInt(hex.slice(1), 16);
    rgbCache.set(hex, [(value >> 16) / 255, (value >> 8 & 255) / 255, (value & 255) / 255]);
  }
  return rgbCache.get(hex);
}

class Mesh {
  vertices = [];

  triangle(a, b, c, color) {
    const u = b.map((value, i) => value - a[i]);
    const v = c.map((value, i) => value - a[i]);
    const nx = u[1]*v[2]-u[2]*v[1], ny = u[2]*v[0]-u[0]*v[2], nz = u[0]*v[1]-u[1]*v[0];
    const length = Math.hypot(nx, ny, nz) || 1;
    const light = 0.67 + 0.33*Math.max(0, (-0.38*nx-0.42*ny+0.82*nz)/length);
    const shade = rgb(color).map(value => value*light);
    for (const point of [a, b, c]) this.vertices.push(...point, ...shade);
  }

  box(x, y, z, w, d, h, color, angle = 0) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const point = (u, v, top) => [x+u*w*cos-v*d*sin, y+u*w*sin+v*d*cos, z+top*h];
    const corners = [point(-.5,-.5,0),point(.5,-.5,0),point(.5,.5,0),point(-.5,.5,0),
      point(-.5,-.5,1),point(.5,-.5,1),point(.5,.5,1),point(-.5,.5,1)];
    for (const [a,b,c,e] of [[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[3,2,1,0]]) {
      this.triangle(corners[a],corners[b],corners[c],color);
      this.triangle(corners[a],corners[c],corners[e],color);
    }
  }

  round(x,y,z,rx,ry,h,color,profile=[[0,1],[1,1]],sides=12) {
    const point=(ring,step)=>{
      const angle=step*2*Math.PI/sides;
      const [height,radius]=ring;
      return [x+Math.cos(angle)*radius*rx,y+Math.sin(angle)*radius*ry,z+height*h];
    };
    for(let step=0;step<sides;step++){
      for(let row=1;row<profile.length;row++){
        const a=point(profile[row-1],step), b=point(profile[row-1],step+1);
        const c=point(profile[row],step+1), d=point(profile[row],step);
        this.triangle(a,b,c,color);
        this.triangle(a,c,d,color);
      }
      const top=profile.at(-1);
      this.triangle([x,y,z+h*top[0]],point(top,step),point(top,step+1),color);
    }
  }
}

const rounded = [[0,.3],[.18,.82],[.49,1],[.82,.81],[1,.25]];
const bevel = [[0,.82],[.22,1],[.8,1],[1,.86]];
const floorColors = {
  one:['#bd936b','#c8a27a','#bb936e','#c29a71'],
  two:['#b59777','#bfa080','#bea383','#ad8f71'],
  hall:['#ae9176','#b49a81','#a88b6f','#b1987c'],
  hangout:['#b48f73','#bd9b7e','#bc926f','#c49c80'],
  meeting:['#b99a7a','#b89a81','#be9f80','#c4a387'],
  kitchen:['#9f9c8d','#b6afa2','#a9a697','#b2ada0'],
  toilet:['#9daba4','#a9b6af','#9daca7','#b1bbb3'],
  entry:['#8e8a83','#a29a8e','#949189','#a39d90'],
};
const circle = [0, Math.PI/2, Math.PI, Math.PI*1.5];

function makeFloor(mesh) {
  mesh.box(288,337,-15,448,606,14,'#605044');
  const orderedRooms=[rooms.at(-1),...rooms.slice(0,-1)];
  for(const room of orderedRooms){
    const {x,y,w,h,id}=room;
    const tiled=['kitchen','toilet','entry'].includes(id);
    const seams=tiled?'#726e63':'#8a6b53';
    const rowDepth=tiled?13:9, plankWidth=tiled?13:43;
    mesh.box(x+w/2,y+h/2,-12,w,h,12,seams);
    for(let row=0;row*rowDepth<h;row++){
      const py=row*rowDepth, depth=Math.min(rowDepth,h-py);
      for(let col=0,px=tiled?0:-(row*17)%plankWidth;px<w;col++,px+=plankWidth){
        const start=Math.max(0,px), end=Math.min(w,px+plankWidth);
        const palette=floorColors[id];
        const color=palette[(row*7+col*13+(row*col)%7)%palette.length];
        mesh.box(x+(start+end)/2,y+py+depth/2,0,(end-start)*.99,depth*.95,.25,color);
      }
    }
  }

  for(const [x,y,w,h,color,edge] of [
    [174,255,124,216,'#777d72','#a29d84'],
    [395,273,124,220,'#737971','#aaa089'],
    [151,562,94,75,'#9c7564','#c49d81'],
  ]){
    mesh.box(x,y,.3,w,h,1.5,edge);
    mesh.box(x,y,1.5,w-4,h-4,.6,color);
    for(let offset=0;offset<h-7;offset+=5){
      mesh.box(x,y-h/2+4+offset,2.1,w-7,.45,.1,edge);
    }
  }
}

function makeWalls(mesh) {
  for(const [x,y,w,d,style] of walls){
    const cx=x+w/2, cy=y+d/2;
    if(style==='wood'){
      const height=y<46?25:12;
      mesh.box(cx,cy,0,w,d,height,'#715647');
      mesh.box(cx,cy,height,w,d,2.6,'#b59475');
      mesh.box(cx,cy,0,w+.75,d+.75,1.5,'#4a3c31');
      continue;
    }
    const horizontal=w>d;
    mesh.box(cx,cy,0,w,d,2.4,'#4e6962');
    mesh.box(cx,cy,2.4,horizontal?w:1.6,horizontal?1.6:d,10,'#8ab3a7');
    mesh.box(cx,cy,12.4,w*.93,d*.9,1.9,'#c9e1d2');
    const span=horizontal?w:d;
    for(let offset=2;offset<span;offset+=21){
      mesh.box(horizontal?x+offset:cx,horizontal?cy:y+offset,0,2.4,2.4,14.5,'#57766b');
    }
  }
  for(const [x,y,w,d] of doors){
    const horizontal=w>d;
    const cx=x+w/2, cy=y+d/2;
    mesh.box(cx,cy,0,w,d,1.1,'#b4926b');
    mesh.box(cx,cy,1,horizontal?w:1.5,horizontal?1.5:d,.3,'#e0bd8f');
    for(const side of [-1,1]){
      mesh.box(cx+(horizontal?side*(w/2-1):0),cy+(horizontal?0:side*(d/2-1)),0,
        horizontal?2:d,horizontal?d:2,14,'#6d5341');
    }
  }
}

const facingAngle = {up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2};
function makeFurniture(mesh) {
  for(const item of furniture){
    const {type,x,y,w,h:d,facing,style}=item;
    const cx=x+w/2, cy=y+d/2;
    if(type==='column'){
      mesh.box(cx,cy,0,w,d,32,'#ab652e');
    }else if(type==='desk'){
      const height=14;
      for(const lx of [-1,1]) for(const ly of [-1,1]){
        mesh.box(cx+lx*(w/2-4),cy+ly*(d/2-4),0,2.6,2.6,height,'#584437');
      }
      mesh.box(cx,cy,height,w,d,2.8,'#a47954');
      mesh.box(cx,cy,height+2.8,w+.4,d+.4,.9,'#d6ab7e');
      mesh.box(cx,cy,height+3.7,9,d-28,.45,'#86634a');
      for(let row=y+20;row<y+d-18;row+=38)mesh.box(cx,row,height+4.2,4,3,.3,'#483e38');
    }else if(type==='chair'){
      const angle=facingAngle[facing], [dx,dy]=facingVector[facing];
      const lounge=style==='lounge', fabric=lounge?'#ac7a63':'#53645e';
      for(const a of circle)mesh.box(cx+4*Math.cos(a),cy+4*Math.sin(a),.5,2,2,5,'#343a36',a);
      mesh.box(cx,cy,5,w-4,d-3,3,fabric,angle);
      mesh.box(cx-dx*5.7,cy-dy*5.7,6,12,2.6,7,lounge?'#94634f':'#43534e',angle);
    }else if(type==='round'||type==='meeting'){
      const round=type==='round', height=round?11:14;
      mesh.round(cx,cy,0,round?5:12,4,height,'#665345');
      mesh.round(cx,cy,height,w/2,d/2,3.4,round?'#e6d4b9':'#c79970',bevel,24);
      if(round){
        mesh.round(cx+5,cy-1,height+3.4,2.7,2.7,3,'#73948b',bevel);
        mesh.box(cx-7,cy+1,height+3.4,5,7,.5,'#bd896c',.18);
      }
    }else if(type==='plant'){
      mesh.round(cx,cy,0,5.6,5.6,8,'#ab826b',[[0,.72],[1,1]]);
      mesh.round(cx,cy,7.9,4.5,4.5,.6,'#584c3b');
      for(let i=0;i<5;i++){
        const angle=i*2.4;
        mesh.round(cx+Math.cos(angle)*3.5,cy+Math.sin(angle)*3.5,8+i*.9,4.1,3.7,6,
          i%2?'#648e70':'#7a9f75',rounded,7);
      }
    }else if(type==='board'){
      mesh.box(cx,cy,4,w,2.8,22,'#52665d');
      mesh.box(cx,cy+1.4,6,w-3,1,18,'#e8e6d6');
      mesh.box(cx,cy+2.1,5,w-4,2.8,1.5,'#87968a');
      for(let i=0;i<3;i++)mesh.box(x+11+i,cy+2,18-i*3,12-i*3,.3,.6,'#749a8c');
      mesh.box(x+w-9,cy+2,14,5,.4,5,'#d5aa6e');
    }else if(type==='counter'||type==='shelf'){
      mesh.box(cx,cy,0,w,d,14,'#97735a');
      mesh.box(cx,cy,14,w+1,d+1,2,'#c8b7a1');
      if(type==='counter'){
        mesh.box(cx,cy-7,16,10,12,8,'#505954');
        mesh.box(cx,cy-2,20,6,3,2,'#c2c9bc');
        mesh.round(cx+1,cy+6,16,2.3,2.3,3,'#e8d9c0');
      }else{
        for(let i=0;i<4;i++)mesh.box(x+6+i*5,cy,16,3,8,4+i%2,i%2?'#cfaa78':'#778a79');
      }
    }else{
      mesh.round(cx,cy,0,w*.37,d*.38,type==='sink'?12:9,'#e4e9df',bevel);
      mesh.round(cx,cy, type==='sink'?12:9,w*.27,d*.27,.7,'#a5b8b0');
      mesh.box(cx,y+3,type==='sink'?11:5,w-3,5,6,'#d4e0d9');
    }
  }
  for(const spot of spots){
    if(!spot.laptop) continue;
    const {x,y}=spot.laptop;
    const [dx,dy]=facingVector[spot.facing];
    const angle=facingAngle[spot.facing], z=spot.id.startsWith('meeting')?17.4:17.8;
    mesh.box(x,y,z,10,7.5,1,'#cdd9d8',angle);
    mesh.box(x,y,z+1,7,4,.25,'#596b72',angle);
    mesh.box(x+dx*3.1,y+dy*3.1,z+.8,10,1,5.4,'#aebdbd',angle);
    mesh.box(x+dx*2.5,y+dy*2.5,z+1.6,8,.48,3.8,'#618f9a',angle);
  }
}

function simpleDoors(mesh,leaves,meetingLocked,bathroomLocked,walk) {
  for(const {index,angle,span,hx,hy} of leaves){
    const along=offset=>[hx+offset*Math.cos(angle),hy+offset*Math.sin(angle)];
    const locked=index===3&&meetingLocked||index===4&&bathroomLocked;
    if(walk){
      for(const offset of [0,span-.6])mesh.box(...along(offset),0,1.2,1.6,70,'#242323',angle);
      for(const z of [1,68])mesh.box(...along(span/2),z,span,1.6,1.5,'#242323',angle);
      if(index===4)mesh.box(...along(span/2),1,span,1.5,68,'#b37644',angle);
      mesh.box(...along(span-3),24,1.1,4,15,'#c2a06c',angle);
      continue;
    }
    mesh.box(...along(span/2),1,span,2.2,13,locked?'#884e49':'#926c50',angle);
    mesh.box(...along(span/2),5,span*.61,2.35,6,locked?'#b97e72':'#94b5a7',angle);
    mesh.box(...along(span-3),8,1.8,3.7,1.3,'#e0be77',angle);
  }
}

// MXD2 uses the same vertex layout as the office. Each leaf has two ranges,
// the solid frame and hardware followed by a double-sided sheet of glass.
function uploadDoors(gl,data){
  const view=new DataView(data);
  if(data.byteLength<52||view.getUint32(0)!==0x4d584432)throw Error('Invalid door mesh');
  let start=0;
  const parts=Array.from({length:12},(_,i)=>{
    const count=view.getUint32(4+i*4,true);
    const part={start,count};
    if(count%3)throw Error('Invalid triangle count');
    start+=count;
    return part;
  });
  const partitions=(data.byteLength-52)/10-start;
  if(partitions!==30)throw Error('Incomplete glass partitions');
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(data,52),gl.STATIC_DRAW);
  return {buffer,parts,partitions,partitionStart:start};
}

function makePlayer(mesh, p, now, highlight, effect) {
  const angle=facingAngle[p.dir]??Math.PI;
  const sin=Math.sin(angle), cos=Math.cos(angle);
  const local=(x,y)=>[p.x+x*cos-y*sin,p.y+x*sin+y*cos];
  const arm=(x,y,z,color)=>mesh.round(...local(x,y),z,1.8,1.8,6,color,rounded,7);
  const legColor='#46525a', skin='#d5a17f';
  const seated=Boolean(p.seat);
  const walk=p.moving&&!seated?Math.sin(now/82):0;
  const lift=seated?5:0;
  const torso=lift+(seated?4:8)+Math.abs(walk)*1.3;
  if(highlight&&!seated)mesh.round(p.x,p.y,.31,11,8,.35,highlight,undefined,18);
  for(const side of [-1,1]){
    const stride=side*walk*2.6;
    mesh.box(...local(side*2.35,seated?-3.8:stride),lift+(seated?0:Math.max(0,stride)*.6),
      3.1,seated?5.8:3.3,seated?3:8,legColor,angle);
    mesh.box(...local(side*2.35,(seated?-6.1:stride)-.5),lift+(seated?-1:Math.max(0,stride)*.6),
      3.25,4.6,2,'#27332f',angle);
  }
  mesh.round(p.x,p.y,torso,5.7,4.1,8.3,p.color,bevel,10);
  const head=torso+7.6;
  mesh.round(...local(0,.15),head,4.8,4.25,8.4,skin,rounded,10);
  mesh.round(...local(0,.65),head+4.8,4.85,4.45,4,'#41332f',[[0,.97],[.48,1],[.9,.7],[1,.34]],10);
  for(const side of [-1,1]){
    mesh.round(...local(side*3.2,-3.25),head+3.8,.5,.5,1,'#46322d',rounded,5);
    const typing=p.working?Math.sin(now/61+side)*.8:0;
    arm(side*5.25,seated?-1.7+typing:-side*walk*2.4,torso+1.2,p.color);
    if(p.working)mesh.round(...local(side*4.6,-4.5+typing),torso+2.5,1.45,1.4,2.1,skin,rounded,7);
  }
  if(effect==='☕'){
    const sip=(Math.sin(now/225)+1)/2;
    mesh.round(...local(4.4,-4.2),torso+3+sip*8,2.15,2.15,3.8,'#f1dcc1',bevel);
  }
  if(effect==='👋'){
    const wave=Math.sin(now/70)*2.6;
    arm(6+wave,-.2,torso+7.2,skin);
  }
}

// Render once, then filter the screen through mipmaps as desks recede.
function laptopDisplay(){
  const canvas=document.createElement('canvas');
  canvas.width=1024;
  canvas.height=512;
  const c=canvas.getContext('2d');
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const label=(text,x,y,color)=>{c.fillStyle=color;c.fillText(text,x,y);};
  rect(0,0,1024,512,'#182433');
  rect(0,0,204,512,'#101b28');
  rect(0,0,1024,40,'#0d1622');
  rect(204,0,198,40,'#203041');
  rect(204,0,198,3,'#57c3b0');
  rect(0,484,1024,28,'#176d7c');
  c.font='16px monospace';
  label('MENTREX',23,26,'#bed3ed');
  label('workspace.js',230,26,'#a7e4c8');
  label('layout.css',428,26,'#8c9bae');
  label('main',21,504,'white');
  label('JavaScript    UTF-8',812,504,'white');
  const files=['⌄  workspace','  ⌄  public','     index.html','     layout.css','     workspace.js','     camera.js','     render.js','  ›  assets','  ›  scripts','     README.md'];
  rect(0,154,204,27,'#26405b');
  files.forEach((file,i)=>label(file,14,69+i*26,i===4?'#abedcc':'#9db7c7'));
  const lines=[
    "import { camera, scene } from './render.js'","",
    'const viewport = document.querySelector("canvas")','const width = viewport.clientWidth',
    'const height = viewport.clientHeight','',
    'function resize() {','  camera.aspect = width / height','  camera.updateProjectionMatrix()','}',
    '','function draw(time) {','  scene.update(time)','  scene.render(camera)','  requestAnimationFrame(draw)','}',
    '','window.addEventListener("resize", resize)','requestAnimationFrame(draw)'
  ];
  c.font='17px monospace';
  lines.forEach((line,i)=>{
    const y=66+i*22;
    label(String(i+1),226,y,'#708392');
    let x=273;
    for(const word of line.split(/(import|from|const|function|"[^"]*"|'[^']*'|[a-zA-Z]+(?=\())/)){
      const color=/^(import|from|const|function)$/.test(word)?'#cf9ffc':/^["']/.test(word)?'#ebbc87':
        /^[a-zA-Z]+$/.test(word)?'#65dccc':'#bfd1ea';
      label(word,x,y,color);
      x+=c.measureText(word).width;
    }
  });
  return canvas;
}

function addLaptop(mesh,p){
  // The furnished stations already have Blender laptops.
  if(/^one-(l[0-3]|r[0-4])$/.test(p.seat)||p.seat==='meeting-c')return;
  const angle=facingAngle[p.dir], [dx,dy]=facingVector[p.dir];
  const panel=(across,forward,z,w,d,h,tone)=>{
    mesh.box(p.x+forward*dx-across*dy,p.y+forward*dy+across*dx,z,w,d,h,tone,angle);
  };
  panel(0,24,22.98,11.5,7.6,.5,'#a4a6aa');
  panel(0,24.8,23.48,10,3.6,.12,'#25262a');
  for(let row=0;row<4;row++)for(let key=0;key<15;key++){
    panel((key-7)*.64,23.6+row*.8,23.60,.56,.66,.085,'#45454b');
  }
  panel(0,21.8,23.48,3.5,1.8,.06,'#737478');
  panel(0,27.6,23.32,11.5,.39,7.2,'#38393c');
  for(const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
    const side=(u-.5)*10.9;
    mesh.vertices.push(p.x+dx*27.35-dy*side,p.y+dy*27.35+dx*side,30.1-v*6.3,u,v,-1);
  }
}

// Front faces of the three Blender whiteboards in map coordinates.
const writingSurfaces={
  one:[194.406,50.30,101],two:[375,50.30,101],meeting:[359,618.70,-51],
};
function updateInk(gl,state,room,text){
  const [center,y,width]=writingSurfaces[room];
  const ink=state.ink??={canvas:document.createElement('canvas'),texture:gl.createTexture()};
  gl.bindTexture(gl.TEXTURE_2D,ink.texture);
  if(ink.text===text&&ink.room===room)return;
  ink.text=text;
  ink.room=room;
  const paper=ink.canvas;
  paper.width=room==='meeting'?1024:2048;
  paper.height=1024;
  const pen=paper.getContext('2d');
  // Lay out in physical proportions before scaling to mip-friendly dimensions.
  const w=Math.abs(width)*18,h=34*18;
  pen.scale(paper.width/w,paper.height/h);
  pen.fillStyle='#173749';
  pen.textBaseline='top';
  pen.textAlign='left';
  let lines,size=Math.min(112,w/9);
  do{
    pen.font='600 '+size+'px "Segoe Print", "Segoe UI", sans-serif';
    lines=[];
    for(const paragraph of text.split('\n')){
      let line='';
      for(const word of paragraph.split(/(\s+)/u)){
        if(line&&pen.measureText(line+word).width>w){
          lines.push(line);
          line='';
        }
        if(pen.measureText(word).width>w){
          for(const letter of word){
            if(pen.measureText(line+letter).width>w){lines.push(line);line='';}
            line+=letter;
          }
        }else line+=word;
      }
      lines.push(line);
    }
    if(lines.length*size*1.38<=h||size<=18)break;
    size=Math.max(18,Math.floor(size*.87));
  }while(true);
  const rows=Math.max(1,Math.floor(h/(size*1.38)));
  lines.slice(-rows).forEach((line,i)=>pen.fillText(line,0,i*size*1.38,w));
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,paper);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const vertices=[];
  for(const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
    vertices.push(center+(u-.5)*width,y,61.6-v*34,u,v,-2);
  }
  ink.buffer??=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,ink.buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);
}

function officeShaders(gl,detail) {
  const sources=[
    [gl.VERTEX_SHADER,`
      uniform float rotor;
      uniform bool walk;
      uniform vec3 eye;
      uniform vec2 right;
      uniform float pitch;
      attribute vec3 position;
      attribute vec4 color;
      #ifdef ROOM
      uniform mat4 viewMatrix,projectionMatrix;
      attribute vec3 surfaceUV;
      attribute vec2 bakedUV,boxUV;
      attribute float shaderId;
      uniform highp sampler2D palette;
      varying vec2 chart,projectedUV;
      flat varying vec4 pigment,properties,pattern;
      varying vec3 mapped;
      #endif
      uniform bool model;
      uniform vec4 hinge;
      uniform bool shadowPass;
      varying vec3 world;
      varying vec2 lightUV;
      uniform vec2 viewport;
      uniform vec2 origin;
      uniform vec2 tilt;
      uniform float scale;
      varying vec4 shade;
      varying vec2 uv;
      void main() {
        #ifdef ROOM
        vec3 point=position*vec3(1.,-1.,1.);
        mapped=surfaceUV;
        chart=bakedUV;
        projectedUV=boxUV;
        pigment=texelFetch(palette,ivec2(0,int(shaderId)),0);
        properties=texelFetch(palette,ivec2(1,int(shaderId)),0);
        pattern=texelFetch(palette,ivec2(2,int(shaderId)),0);
        #else
        vec3 point = model ? position / 32.0 : position;
        #endif
        float flags = model ? floor(color.a * 255. + .5) : 0.;
        float cut = mod(floor(flags/8.),4.);
        float axis = floor(flags/32.);
        if (walk && mod(flags,8.)==5.) {
          bool left=point.x<288.;
          vec3 hub=vec3(left?87.42:445.32,point.y>235.?290.:(left?175.48:154.),67.41);
          vec3 shaft=normalize(vec3(left?1.:-1.,0.,-.286));
          vec3 v=point-hub;
          point=hub+v*cos(rotor)+cross(shaft,v)*sin(rotor)+shaft*dot(shaft,v)*(1.-cos(rotor));
        }
        uv = axis==0. ? point.yz : axis==1. ? point.xz : axis==2. ? point.xy : point.yx;
        if (hinge.x>0.) {
          vec2 relative=point.xy-hinge.xy;
          point.xy=hinge.xy+mat2(hinge.z,hinge.w,-hinge.w,hinge.z)*relative;
        }
        if (!walk || shadowPass) {
          if (cut == 3.) {
            gl_Position = vec4(2.,2.,2.,1.);
            return;
          }
          if (cut == 1.) point.z *= .34;
          if (cut == 2.) point.z *= .57;
        }
        world = point;
        // Both the packed Blender model and the live laptop carry screen UVs.
        bool display=flags>=128.||(!model&&color.b<0.);
        shade = vec4(color.rgb,!model&&color.b< -1.5?9.:display?8.:mod(flags,8.));
        lightUV = (point.xy + point.z * vec2(.33, -.25) + vec2(0., 40.)) / 768.;
        if (shadowPass) {
          gl_Position = vec4(lightUV * 2.0 - 1.0, -point.z / 128., 1.);
          return;
        }
        #ifdef ROOM
        gl_Position=projectionMatrix*viewMatrix*vec4(point.x,-point.y,point.z,1.);
        return;
        #endif
        if (walk) {
          vec3 delta = point - eye;
          float ahead = dot(delta.xy,vec2(right.y,-right.x));
          float depth = ahead*cos(pitch) + delta.z*sin(pitch);
          float vertical = delta.z*cos(pitch) - ahead*sin(pitch);
          vec2 plane = vec2(dot(delta.xy,right),vertical)*scale;
          gl_Position = vec4(2.*plane/viewport,depth*1.002-1.6,depth);
          return;
        }
        vec2 screen = origin + scale * vec2(point.x, tilt.x * point.y - tilt.y * point.z);
        float distance = -(tilt.y * point.y + tilt.x * point.z) / 2048.0;
        gl_Position = vec4(2.0 * screen.x / viewport.x - 1.0, 1.0 - 2.0 * screen.y / viewport.y, distance, 1.0);
      }`],
    [gl.FRAGMENT_SHADER,`
      ${gl.getExtension('OES_standard_derivatives')?'#extension GL_OES_standard_derivatives : enable':''}
      precision highp float;
      uniform vec3 eye;
      uniform vec2 feet[4];
      uniform bool reflection;
      uniform sampler2D mirror;
      uniform vec2 pixels;
      uniform sampler2D ambient;
      uniform sampler2D environment;
      uniform bool glazing;
      uniform vec4 hinge;
      uniform bool probesReady;
      uniform float fidelity,ev;
      uniform bool shadowPass;
      uniform bool model;
      uniform sampler2D shadows;
      #ifdef ROOM
      varying vec3 mapped;
      varying vec2 chart,projectedUV;
      flat varying vec4 pigment,properties,pattern;
      uniform sampler2D baseMap,finishMap,metalMap,irradiance,procedural,radiance,viewLut;
      uniform bool hasMetal,sourceMaps;
      uniform sampler2D sourceRoughness;
      // Blender's OCIO AgX look sampled at 48^3 log-spaced scene values.
      vec3 displayLight(vec3 linearRGB){
        vec3 p=clamp((log2(max(linearRGB,vec3(.00012207)))+ev+13.)/19.,0.,1.)*47.;
        vec2 st=vec2(p.x+.5,p.y+.5+48.*floor(p.z))/vec2(48.,2304.);
        return mix(texture2D(viewLut,st).rgb,texture2D(viewLut,st+vec2(0.,1./48.)).rgb,fract(p.z));
      }
      uniform vec4 surface;
      uniform vec3 average;
      #endif
      uniform sampler2D oak;
      uniform sampler2D walnut;
      uniform sampler2D leather;
      uniform sampler2D parquet;
      ${detail?'#define SURFACE_DETAIL\n':''}
      #ifdef SURFACE_DETAIL
      uniform sampler2D oakDetail,walnutDetail,leatherDetail,parquetDetail,desktop;
      #endif
      varying vec2 uv;
      uniform bool walk;
      varying vec4 shade;
      varying vec3 world;
      varying vec2 lightUV;

      vec2 lampOffset(vec2 p){
        float column=p.x<150.?117.:p.x<215.5?183.:p.x<292.?248.:p.x<368.?336.:p.x<433.5?400.:467.;
        float row=p.y<131.?92.:p.y<209.?170.:p.y<287.?248.:p.y<368.?326.:p.y<467.?410.:p.y<562.5?524.:601.;
        return (p-vec2(column,row))/vec2(65.7,78.);
      }
      // Equirectangular Cycles captures. Project the reflection onto the room
      // walls before sampling so nearby details shift with the viewer.
      vec3 probe(vec3 dir,float blur) {
        float row=0.;
        vec2 center=vec2(236.,252.),lo=vec2(72.,46.),hi=vec2(504.,486.);
        if(world.y>=485.){
          if(world.x<278.){
            row=1.;center=vec2(181.,578.);lo=vec2(72.,486.);hi=vec2(278.,636.);
          }else if(world.x<438.){
            row=2.;center=vec2(352.,579.);lo=vec2(278.,486.);hi=vec2(438.,636.);
          }else{
            row=3.;center=vec2(473.,517.);lo=vec2(438.,486.);hi=vec2(504.,562.);
          }
        }
        vec3 bounds=mix(vec3(lo,0.),vec3(hi,89.),step(vec3(0.),dir));
        vec3 distanceToWall=(bounds-world)/(dir+vec3(.00001));
        float travel=min(min(distanceToWall.x,distanceToWall.y),distanceToWall.z);
        vec3 ray=normalize(world+max(0.,travel)*dir-vec3(center,43.5));
        vec2 coord=vec2(.5+atan(ray.x,-ray.y)*.15915494,.5-asin(clamp(ray.z,-1.,1.))*.31830989);
        coord.y=(row+clamp(coord.y,.018,.982))*.25;
        #ifdef ROOM
        return (exp2(textureLod(radiance,coord,min(6.,blur)).rgb*12.)-1.)/16.;
        #else
        return texture2D(environment,coord,blur).rgb;
        #endif
      }
      void main() {
        if (shadowPass) {
          gl_FragColor = vec4((world.z + 16.) / 128., 0., 0., 1.);
          return;
        }
        if(reflection && world.x<443.45)discard;
        vec3 rgb = shade.rgb;
        if(shade.a>8.5){
          gl_FragColor=texture2D(environment,shade.rg);
          return;
        }
        if(shade.a>7.5){
          #ifdef SURFACE_DETAIL
          rgb=texture2D(desktop,shade.rg).rgb;
          rgb+=vec3(.035,.045,.055)*(1.-shade.g);
          #else
          rgb=vec3(.08,.15,.19);
          #endif
          gl_FragColor=vec4(rgb*exp2(.45*ev),1.);
          return;
        }
        if(glazing){
          vec3 tint=vec3(.52,.69,.72);
          float alpha=.205;
          float band=abs(world.z-30.72);
          float etch=shade.r*(1.-smoothstep(9.65,9.98,band)+
            1.-smoothstep(.62,.92,abs(band-12.54)));
          #ifdef GL_OES_standard_derivatives
          vec3 n=normalize(cross(dFdx(world),dFdy(world)));
          vec3 v=normalize(eye-world);
          float fresnel=pow(1.-min(1.,abs(dot(n,v))),5.);
          if(probesReady){
            vec3 bounced=probe(reflect(-v,n),.65);
            tint=mix(tint,bounced,.84);
          }
          alpha+=.63*fresnel;
          #endif
          tint=mix(tint,vec3(.763,.71,.636),etch*.78);
          gl_FragColor=vec4(tint*exp2(.45*ev),mix(alpha,.9,etch));
          return;
        }
        if (model) {
          float cover = 0.;
          #ifdef ROOM
          vec2 offset=vec2(.00047,.00047);
          vec4 heights=vec4(textureLod(shadows,lightUV+offset,0.).r,textureLod(shadows,lightUV-offset,0.).r,
            textureLod(shadows,lightUV+vec2(offset.x,-offset.y),0.).r,
            textureLod(shadows,lightUV+vec2(-offset.x,offset.y),0.).r);
          cover=2.25*dot(smoothstep(vec4(.9),vec4(2.4),heights*128.-16.-world.z),vec4(1.));
          #else
          for (int x=-1; x<=1; x++) for (int y=-1; y<=1; y++) {
            float z = texture2D(shadows,lightUV+vec2(float(x),float(y))*.00065).r*128.-16.;
            cover += smoothstep(.9, 2.4, z-world.z);
          }
          #endif
          vec4 contact=texture2D(ambient,(world.xy-vec2(32.))/vec2(512.,640.));
          float ao=world.z<1.95?contact.r:contact.a*(1.-smoothstep(.23,.75,abs(world.z-23.)));
          rgb*=1.-ao*vec3(.62,.65,.69);
          // The overhead shadow map has cutaway walls. Limit its contribution on
          // upright surfaces so furniture cannot cast phantom bars on wall tiles.
          float projected=1.;
          #ifdef GL_OES_standard_derivatives
          if(walk)projected=.16+.84*abs(normalize(cross(dFdx(world),dFdy(world))).z);
          #endif
          rgb*=1.-cover*projected*vec3(.017,.018,.019);
          // Preserve the tint from Blender and sample scanned grain in metres.
          float textureLight=1.;
          vec3 finish=vec3(.5,.5,.48);
          vec2 grainUV=uv;
          bool textured=shade.a>.5&&shade.a<4.5;
          float reliefScale=shade.a>2.5&&shade.a<3.5?.78:1.65;
          #ifdef ROOM
          textured=surface.x!=0.;
          if(textured){
            // Three.js decodes the colour texture to linear light. The remaining
            // maps are data, and the original Blender light bake is display-referred.
            bool scanned=surface.x<0.;
            grainUV=scanned?mapped.xy:projectedUV*(30./surface.x);
            vec3 albedo=texture2D(baseMap,grainUV).rgb;
            albedo=mix(12.92*albedo,1.055*pow(albedo,vec3(1./2.4))-.055,step(vec3(.0031308),albedo));
            if(scanned){
              rgb=albedo*mapped.z*1.3107*(1.-.52*ao)*(1.-cover*.014*projected);
            }else{
              vec3 ratio=albedo/average;
              float grain=dot(albedo,vec3(.28,.57,.15))/dot(average,vec3(.28,.57,.15));
              rgb*=mix(vec3(1.),clamp(mix(vec3(grain),ratio,surface.w),.4,1.72),surface.y);
            }
            finish=texture2D(finishMap,grainUV).rgb;
            if(sourceMaps)finish=vec3(finish.rg*2.-.5,texture2D(sourceRoughness,grainUV).r);
            reliefScale=surface.z;
          }
          #else
          if(textured){
            vec2 tile=uv/(shade.a<1.5?46.2:shade.a<2.5?49.5:shade.a<3.5?14.1:115.2);
            if(shade.a<1.5)textureLight=texture2D(oak,tile).g/.59;
            else if(shade.a<2.5)textureLight=texture2D(walnut,tile).r/.29;
            else if(shade.a<3.5)textureLight=texture2D(leather,tile).r/.35;
            else textureLight=texture2D(parquet,tile).g/.39;
            #ifdef SURFACE_DETAIL
            if(walk&&fidelity>.5){
              if(shade.a<1.5)finish=texture2D(oakDetail,tile).rgb;
              else if(shade.a<2.5)finish=texture2D(walnutDetail,tile).rgb;
              else if(shade.a<3.5)finish=texture2D(leatherDetail,tile).rgb;
              else finish=texture2D(parquetDetail,tile).rgb;
            }
            #endif
            rgb*=mix(1.,clamp(textureLight,.48,1.58),.76);
          }
          #endif
          if(walk){
            // Align the pools of light with the rows of downlights in Blender.
            vec2 ceilingLight=lampOffset(world.xy);
            float pool=exp(-6.*dot(ceilingLight,ceilingLight));
            float daylight=exp(-abs(world.y-64.)/122.)+.62*exp(-abs(world.x-73.)/66.);
            float cove=exp(-abs(world.z-79.)/13.);
            rgb*=vec3(.974,.925,.879)+pool*vec3(.188,.158,.129)+daylight*vec3(.085,.127,.184)+cove*.056;
            // Warm light washes from the ceiling cans and the café wall lights.
            float down=clamp((world.z-35.)/50.,0.,1.);
            float wash=exp(-pow(abs(world.z-66.)/17.,2.));
            float strip=exp(-abs(world.y-631.)*.38);
            float cones=pow(.5+.5*cos((world.x-117.)*.0952),4.);
            float studio=1.-smoothstep(445.,498.,world.y);
            float washroom=step(439.,world.x)*step(562.,world.y);
            float kitchen=step(439.,world.x)*step(486.,world.y)*(1.-washroom);
            float ceiling=smoothstep(86.,89.,world.z);
            float parquet=step(3.5,shade.a)*(1.-step(4.5,shade.a));
            float panel=step(1.5,shade.a)*(1.-step(2.5,shade.a));
            float leatherSeat=step(2.5,shade.a)*(1.-step(3.5,shade.a));
            rgb*=1.-.07*down+.13*down*pool;
            // Lower ceilings and dark walnut reflect warmer light in the café.
            rgb*=mix(vec3(.98,.901,.843),vec3(1.035,.996,.993),studio);
            rgb*=mix(vec3(1.),mix(vec3(.87,.746,.656),vec3(1.05,.94,.81),studio),ceiling);
            // Bounce from pale tile and the vanity strip light.
            float vanity=exp(-abs(world.x-444.)/38.-abs(world.y-614.)/35.);
            rgb+=vec3(.98,.963,.94)*washroom*(.04+.102*down+.2*vanity)*smoothstep(0.,.42,shade.r);
            float bar=exp(-abs(world.x-496.)/10.-abs(world.y-535.)/19.-abs(world.z-47.)/6.);
            rgb+=vec3(.34,.237,.149)*kitchen*bar;
            rgb*=1.+parquet*(.068+.164*studio);
            rgb*=1.-panel*(.165+.07*(1.-studio));
            rgb+=leatherSeat*vec3(.095,.084,.073)*studio;
            float halo=exp(-dot(ceilingLight,ceilingLight)*110.)*ceiling;
            rgb+=vec3(.08,.065,.05)*halo;
            if(ceiling>.0&&shade.r>.98&&shade.g>.96)rgb+=vec3(.41,.38,.32);
            rgb+=vec3(1.,.82,.63)*(.19*strip*wash*cones+.038*cove*pool);
            if(world.y>726.)rgb+=vec3(1.,.79,.53)*.11*exp(-abs(abs(world.z-45.)-12.)*.29);
            rgb*=1.-.12*exp(-abs(world.z-3.)*.31)*step(1.95,world.z);
            if(shade.a>5.5 && shade.a<6.5 && !reflection){
              vec2 at=gl_FragCoord.xy/pixels;
              rgb=texture2D(mirror,vec2(1.-at.x,at.y)).rgb*.91+vec3(.038,.048,.055);
            }
            #ifdef GL_OES_standard_derivatives
            vec3 dx=dFdx(world),dy=dFdy(world);
            vec3 normal=normalize(cross(dx,dy));
            vec3 ray=normalize(eye-world);
            #ifdef SURFACE_DETAIL
            // Derive tangent directions after hinge rotation, with the original
            // wood grain orientation on every side of a desk or door.
            vec2 du=dFdx(grainUV),dv=dFdy(grainUV);
            if(fidelity>.5&&textured){
              vec3 s=cross(dy,normal),t=cross(normal,dx);
              vec3 tangent=s*du.x+t*dv.x,bitangent=s*du.y+t*dv.y;
              float inv=inversesqrt(max(1.e-14,max(dot(tangent,tangent),dot(bitangent,bitangent))));
              vec2 relief=(finish.rg-.5)*reliefScale;
              #ifdef ROOM
              // Three uploads the Blender OpenGL maps with Y flipped.
              relief.y=-relief.y;
              #endif
              vec3 fine=normalize(normal+inv*(tangent*relief.x-bitangent*relief.y));
              rgb*=1.+.62*dot(fine-normal,vec3(-.44,.38,.8));
              normal=fine;
            }
            #endif
            #ifdef ROOM
            if(dot(normal,ray)<0.)normal=-normal;
            vec3 base=pigment.rgb;
            float rough=pigment.a;
            if(textured){
              vec3 tex=texture2D(baseMap,grainUV).rgb;
              if(surface.x<0.){
                base=tex;
                rough=finish.b;
              }else{
                float value=dot(tex,vec3(.2126,.7152,.0722))*pattern.y;
                base*=mix(1.,value,pattern.x);
                rough=finish.b*pattern.z+pattern.w;
              }
            }
            float metallic=hasMetal?texture2D(metalMap,grainUV).r:properties.x;
            // The diffuse atlas already contains direct light, shadows and GI.
            // Fittings without charts retain their vertex bake and contact map.
            bool baked=chart.x>0.;
            if(baked&&properties.w>.5){
              vec3 color=texture2D(procedural,chart).rgb;
              base=color*color;
            }
            vec3 incoming=texture2D(irradiance,chart).rgb;
            incoming=8.*incoming*incoming;
            vec3 diffuse=base*(incoming+properties.z);
            vec3 direction=reflect(-ray,normal);
            float fresnel=pow(1.-clamp(dot(normal,ray),0.,1.),5.);
            vec3 f0=mix(vec3(.04+.04*properties.y),base,metallic);
            vec3 specular=mix(f0,vec3(1.-rough*.63),fresnel);
            vec3 incomingGloss=probe(direction,1.25+rough*7.);
            // The irradiance bake excludes direct specular. Evaluate the
            // nearest reflected disk in the downlight grid with a GGX lobe.
            if(direction.z>.075&&world.z<85.){
              float height=88.8-world.z;
              vec2 target=world.xy+direction.xy*height/direction.z;
              vec3 toLight=vec3(target-lampOffset(target)*vec2(65.7,78.)-world.xy,height);
              vec3 l=normalize(toLight);
              vec3 h=normalize(l+ray);
              float nh=max(0.,dot(normal,h));
              float nl=max(0.,dot(normal,l));
              float nv=max(.01,dot(normal,ray));
              float d2=dot(toLight,toLight);
              float a2=max(.0006,rough*rough*rough*rough+8.5/d2);
              float denom=nh*nh*(a2-1.)+1.;
              float distribution=a2/(3.14159*denom*denom);
              float k=.5*sqrt(a2);
              float visibility=.25/((nl*(1.-k)+k)*(nv*(1.-k)+k));
              float disk=distribution*visibility*nl*l.z*12605./d2;
              incomingGloss+=vec3(1.,.91,.81)*min(3.5,disk)*(1.-ao);
            }
            if(baked||properties.z>0.){
              diffuse*=1.-.26*ao;
              vec3 outgoing=diffuse*(1.-metallic)*(1.-specular)+specular*incomingGloss;
              rgb=displayLight(outgoing);
              // Preserve colour in dark grain while compensating for the
              // broad, cool window reflections lost in the local probes.
              if(pattern.x>0.){
                float windowLight=studio*(.45+.55*daylight)+(1.-studio)*(1.-kitchen)*.45;
                float luminance=dot(rgb,vec3(.213,.715,.072));
                rgb=mix(rgb,vec3(luminance),.14*windowLight);
                rgb+=vec3(.034,.056,.073)*windowLight*(1.-ao);
              }
            }else if(shade.a!=6.){
              float weight=clamp(dot(specular,vec3(.333)),0.,1.);
              rgb=mix(rgb,displayLight(incomingGloss),weight);
            }
            #else
            float edge=pow(clamp(1.-abs(dot(normal,ray)),0.,1.),4.);
            vec3 reflected=reflect(-ray,normal);
            float gloss=pow(max(0.,dot(reflected,normalize(vec3(-.32,.26,.89)))),mix(55.,9.,finish.b));
            float spec=shade.a>6.5?.44:shade.a>3.5&&shade.a<4.5?.093:.043;
            rgb+=vec3(1.,.935,.86)*spec*(.48*edge+gloss);
            if(fidelity>.5&&abs(normal.z)<.3){
              float lobe=pow(max(0.,reflected.z),8.);
              rgb+=vec3(.17,.135,.11)*lobe*(.25+.75*pool)*smoothstep(30.,80.,world.z);
            }
            if(probesReady&&fidelity>.5&&(shade.a>6.5||textured||world.z<1.95)){
              bool metal=shade.a>6.5;
              bool floorFinish=world.z<1.95;
              float roughness=metal?.88:1.22+finish.b*3.9;
              vec3 indirect=probe(reflected,roughness);
              float weight=metal?.56+.38*edge:floorFinish?.12+.34*edge:.045+.16*edge;
              if(!metal)weight*=1.36-.94*finish.b;
              if(metal){
                indirect*=mix(vec3(1.),rgb,.31);
                if(hinge.x>0.){
                  // The door pulls have a brighter, brushed finish than the frames.
                  weight=.69;
                  indirect=clamp((indirect-.46)*1.52+.5,0.,1.)*vec3(1.,.96,.87);
                }
              }
              rgb=mix(rgb,indirect,weight*(1.-ao));
            }
            // Intersect the reflected ray with the actual ceiling light grid.
            // Spread the highlights along the grain on grazing surfaces.
            if(fidelity>.5&&reflected.z>.04&&world.z<84.){
              float travel=(88.8-world.z)/reflected.z;
              vec2 fixtures=lampOffset(world.xy+reflected.xy*travel);
              vec2 along=reflected.xy/(length(reflected.xy)+.0001);
              float stretch=dot(fixtures,along);
              vec2 delta=fixtures-along*stretch*(1.-reflected.z);
              float spread=1.+clamp(travel/250.,0.,1.)*finish.b;
              float lobe=exp(-76.*dot(delta,delta)/spread);
              float polished=panel*.028+parquet*.225+leatherSeat*.065;
              if(shade.a>.5&&shade.a<1.5)polished=abs(normal.z)>.8?.3:.14;
              rgb+=vec3(1.,.94,.87)*polished*(.055+lobe)*(1.-ao)*(1.-smoothstep(440.,670.,travel));
            }
            if(fidelity>.5&&shade.a>.5&&shade.a<2.5&&abs(normal.z)>.83){
              // Warm diffuse bounce on horizontal desk tops.
              rgb=mix(rgb,vec3(1.,.803,.735),.32*(1.-ao)*studio);
            }
            if(fidelity>.5&&panel>.5&&abs(normal.z)<.3){
              float swatch=exp(-pow(abs(world.z-68.)/12.,2.));
              float horizon=exp(-pow(abs(reflected.z-.22)/.19,2.));
              float interval=abs(normal.x)>.65?world.y:world.x;
              float nearest=abs(interval-170.)<abs(interval-326.)?170.:326.;
              if(world.y>490.)nearest=abs(interval-524.)<abs(interval-601.)?524.:601.;
              float falloff=exp(-pow(abs(interval-nearest)/19.,2.));
              rgb+=vec3(.32,.313,.298)*swatch*horizon*(.075+.925*falloff);
              rgb+=vec3(.133,.12,.106)*smoothstep(30.,82.,world.z)*falloff;
              if(studio>.5&&world.x<83.){
                vec2 window=(world.yz-vec2(253.,51.))/vec2(14.,13.);
                rgb+=vec3(.21,.214,.249)*exp(-dot(window,window));
              }
            }
            #endif
            float distanceFade=smoothstep(65.,500.,length(world-eye));
            rgb=mix(rgb,vec3(.72,.70,.67),.086*distanceFade);
            #endif
          }
          if(world.z<2.){
            for(int i=0;i<4;i++){
              vec2 delta=(world.xy-feet[i])/vec2(10.,7.);
              rgb*=1.-.34*(1.-smoothstep(.0,1.8,dot(delta,delta)));
            }
          }
        }
        #ifdef ROOM
        if(chart.x==0.&&properties.z==0.&&shade.a!=6.)rgb*=exp2(.45*ev);
        #else
        rgb*=exp2(.45*ev);
        if(walk&&!reflection){
          vec2 lens=gl_FragCoord.xy/pixels-.5;
          rgb=max(vec3(0.),(rgb-.44)*1.052+.44);
          rgb*=1.024-.27*dot(lens,lens);
          rgb=rgb/(1.+max(rgb-.84,vec3(0.))*.66);
        }
        #endif
        gl_FragColor = vec4(rgb, 1.);
      }`],
  ];
  return sources;
}

// The material and skinning shaders are shared with the WebGL 1 fallback.
function modernShader(source,fragment){
  const prefix=fragment?'precision highp float;\nout vec4 result;\n':'precision highp float;\n';
  return prefix+source.replace(/#extension GL_[^\n]+/g,'')
    .replaceAll('#ifdef GL_OES_standard_derivatives','#if 1')
    .replaceAll('attribute ','in ').replaceAll('varying ',fragment?'in ':'out ')
    .replaceAll('texture2D(','texture(').replaceAll('gl_FragColor','result')
    .replaceAll('gl_FragDepthEXT','gl_FragDepth');
}
function compile(gl,sources){
  const program=gl.createProgram();
  for(const [type,source] of sources){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,gl.createVertexArray?'#version 300 es\n'+modernShader(source,type===gl.FRAGMENT_SHADER):source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export async function portraitRenderer(canvas){
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true});
  if(!gl)throw Error('Preview needs WebGL');
  gl.enable(gl.DEPTH_TEST);
  const actors=await loadActors(gl,compile,rgb);
  let revision=0;
  return async (style,angle,face=false)=>{
    const current=++revision;
    await actors.prepare(style.character);
    if(current!==revision)return;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const distance=face?32:79;
    const camera={walk:true,preview:true,viewport:[canvas.width,canvas.height],origin:[0,0],tilt:[1,0],
      eye:[Math.sin(angle)*distance,Math.cos(angle)*distance,face?48:32],right:[Math.cos(angle),-Math.sin(angle)],
      pitch:face?-.064:-.057,scale:canvas.height*(face?1.56:1.28)};
    actors([{...style,id:'portrait',x:0,y:0,dir:'down'}],camera,0,0,true);
  };
}

// The exporter groups geometry spatially. Compute conservative bounds once,
// then coalesce touching ranges to avoid a draw call for every object.
function officeBlocks(data){
  const packed=new Int16Array(data.buffer,data.byteOffset,data.byteLength/2);
  const blocks=[];
  for(let start=0;start<packed.length;start+=15*384){
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity,hidden=true;
    const end=Math.min(packed.length,start+15*384);
    for(let i=start;i<end;i+=5){
      left=Math.min(left,packed[i]);
      top=Math.min(top,packed[i+1]);
      right=Math.max(right,packed[i]);
      bottom=Math.max(bottom,packed[i+1]);
      if((data[2*i+9]&24)!==24)hidden=false;
    }
    blocks.push({start:start/5,x:(left+right)/64,y:(top+bottom)/64,
      radius:Math.hypot(right-left,bottom-top)/64+7,hidden});
  }
  return blocks;
}

// Keep colour and depth together. This lets an animated player pass behind
// furniture without submitting the entire building for every animation frame.
function fixedViewCache(gl){
  if(!gl.createVertexArray&&(!gl.getExtension('WEBGL_depth_texture')||!gl.getExtension('EXT_frag_depth')))return;
  const program=compile(gl,[
    [gl.VERTEX_SHADER,`
      attribute vec2 corner;
      varying vec2 at;
      void main(){ at=corner*.5+.5; gl_Position=vec4(corner,0.,1.); }`],
    [gl.FRAGMENT_SHADER,`#extension GL_EXT_frag_depth : require
      precision highp float;
      varying vec2 at;
      uniform sampler2D background, distanceMap,lighting,viewLut;
      uniform float progress,exposure;
      uniform vec2 rayStep;
      uniform bool enhance;
      uniform vec2 texel;
      uniform vec2 feet[4], span, origin, tilt, right;
      uniform float scale, pitch;
      uniform bool walk;
      uniform vec3 eye;

      // Accumulate horizon angles in opposite directions. A plane's two
      // slopes cancel, including when a wall is viewed almost edge-on.
      float horizon(vec2 offset,float forward,float radius){
        float sampled=texture2D(distanceMap,at+offset).r;
        float delta=forward-.8/max(.001,1.001-sampled);
        float angle=delta*inversesqrt(delta*delta+radius*radius);
        return angle*(1.-smoothstep(3.,13.,abs(delta)));
      }
      float cavity(vec2 axis,float forward,float radius){
        vec2 offset=axis*radius*scale/(span*forward);
        float pair=horizon(offset,forward,radius)+horizon(-offset,forward,radius);
        return max(0.,pair-.085);
      }
      vec3 finishSurface(vec3 color,float forward){
        float stepSize=clamp(1.55*forward/scale,.4,1.5);
        // Interleave the directions over the supersampled pixels. Keep the
        // pattern stable while idle and avoid repeated silhouettes at corners.
        float sampleId=mod(gl_FragCoord.x-.5,2.)+2.*mod(gl_FragCoord.y-.5,2.);
        float theta=.392699*sampleId;
        vec2 axis=vec2(cos(theta),sin(theta));
        float contact=0.;
        float r=stepSize*(.74+.138*sampleId);
        for(int i=0;i<3;i++){
          contact+=cavity(axis,forward,r)+cavity(vec2(-axis.y,axis.x),forward,r);
          axis=mat2(.7934,.6088,-.6088,.7934)*axis;
          r*=2.;
        }
        vec3 local=.25*(texture2D(background,at+texel.xy).rgb+texture2D(background,at-texel.xy).rgb+
          texture2D(background,at+vec2(texel.x,-texel.y)).rgb+texture2D(background,at-vec2(texel.x,-texel.y)).rgb);
        color+=clamp((color-local)*.23,vec3(-.034),vec3(.034));
        vec3 glow=.25*(texture2D(background,at+texel*5.).rgb+texture2D(background,at-texel*5.).rgb+
          texture2D(background,at+vec2(texel.x,-texel.y)*5.).rgb+texture2D(background,at-vec2(texel.x,-texel.y)*5.).rgb);
        color+=max(glow-.82,vec3(0.))*.085;
        return color*(1.-vec3(.046,.053,.06)*min(5.,contact));
      }
      // March a reflected floor ray against camera depth. Misses retain
      // the HDR room reflection, including anything outside the frame.
      vec3 floorReflection(vec3 color,vec2 plane,float forward,float z){
        float t=sin(pitch),c=cos(pitch);
        float vertical=eye.z-z;
        float ahead=forward*c-plane.y*t;
        float travel=.025;
        for(int i=0;i<9;i++){
          float f=forward+travel*(ahead*c+vertical*t);
          vec2 st=.5+vec2(plane.x*(1.+travel),plane.y+travel*(vertical*c-ahead*t))*scale/(span*f);
          if(any(lessThan(st,vec2(0.)))||any(greaterThan(st,vec2(1.))))break;
          float delta=f-.8/max(.001,1.001-texture2D(distanceMap,st).r);
          if(delta>0.&&delta<travel*forward*.38){
            float weight=.14*(1.-smoothstep(.32,.5,abs(st.y-.5)))*(1.-smoothstep(.24,1.,vertical/forward));
            return mix(color,texture2D(background,st).rgb,weight);
          }
          travel*=1.56;
        }
        return color;
      }
      void main(){
        float depth=texture2D(distanceMap,at).r;
        vec4 rgb=texture2D(background,at);
        vec2 point=(vec2(at.x,1.-at.y)*span-origin)/scale;
        float distance=(.5-depth)*4096.;
        float z=distance*tilt.x-point.y*tilt.y;
        point.y=point.y*tilt.x+distance*tilt.y;
        if(walk){
          float forward=1.6/max(.002,2.002-2.*depth);
          if(enhance&&depth<1.)rgb.rgb=finishSurface(rgb.rgb,forward);
          vec2 plane=(at-.5)*span*forward/scale;
          z=eye.z+plane.y*cos(pitch)+forward*sin(pitch);
          if(enhance&&z<1.95&&z>-.5)rgb.rgb=floorReflection(rgb.rgb,plane,forward,z);
          if(progress>0.){
            vec4 indirect=texture2D(lighting,at);
            // Keep depth discontinuities and fine details in the primary image.
            float agree=1.-smoothstep(.01,.065,abs(indirect.a-forward)/forward);
            vec3 sum=indirect.rgb*2.;
            float weight=2.;
            for(int i=0;i<4;i++){
              vec2 delta=i==0?vec2(1,0):i==1?vec2(-1,0):i==2?vec2(0,1):vec2(0,-1);
              vec4 tap=texture2D(lighting,at+delta*rayStep);
              float similarity=1.-smoothstep(.015,.08,abs(tap.a-forward)/forward);
              sum+=tap.rgb*similarity;
              weight+=similarity;
            }
            vec3 light=sum*exp2(exposure)/weight;
            vec3 p=clamp((log2(max(light,vec3(.00012207)))+13.)/19.,0.,1.)*47.;
            vec2 st=vec2(p.x+.5,p.y+.5+48.*floor(p.z))/vec2(48.,2304.);
            vec3 resolved=mix(texture2D(viewLut,st).rgb,texture2D(viewLut,st+vec2(0.,1./48.)).rgb,fract(p.z));
            // Reject secondary rays whose simplified surface colour disagrees
            // strongly with the full-resolution material at the primary hit.
            vec3 change=resolved-rgb.rgb;
            float confidence=1.-smoothstep(.15,.52,length(change));
            rgb.rgb+=clamp(change,vec3(-.12),vec3(.17))*agree*progress*confidence;
          }
          point=eye.xy+right*plane.x+vec2(right.y,-right.x)*(forward*cos(pitch)-plane.y*sin(pitch));
        }
        if(z<2.){
          for(int i=0;i<4;i++){
            vec2 delta=(point-feet[i])/vec2(10.,7.);
            rgb.rgb*=1.-.34*(1.-smoothstep(0.,1.8,dot(delta,delta)));
          }
        }
        gl_FragColor=rgb;
        gl_FragDepthEXT=depth;
      }`]
  ]);
  const loc=name=>gl.getUniformLocation(program,name);
  const frame=gl.createFramebuffer(), buffer=gl.createBuffer();
  const color=gl.createTexture(),depth=gl.createTexture();
  const attr=gl.getAttribLocation(program,'corner');
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  let last,w=0,h=0;
  return function backdrop(state,view,draw){
    const {width,height,scale,x,y,cos,sin,feet}=view;
    const key=[view.w,view.h,width,height,scale,x,y,cos,sin,state.version,view.walk,...view.eye,view.pitch,...view.right].join('/');
    if(last!==key||view.live){
      gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
      if(w!==view.w||h!==view.h){
        w=view.w;h=view.h;
        const ratio=Math.min(view.enhance?1:1.35,Math.sqrt(view.budget/(w*h)),gl.getParameter(gl.MAX_TEXTURE_SIZE)/Math.max(w,h));
        const a=Math.round(w*ratio),b=Math.round(h*ratio);
        gl.activeTexture(gl.TEXTURE7);
        for(const [tex,mode,format,type,attachment] of [
          [color,gl.LINEAR,gl.RGBA,gl.UNSIGNED_BYTE,gl.COLOR_ATTACHMENT0],
          [depth,gl.NEAREST,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,gl.DEPTH_ATTACHMENT]
        ]){
          gl.bindTexture(gl.TEXTURE_2D,tex);
          const internal=gl.createVertexArray&&format===gl.DEPTH_COMPONENT?gl.DEPTH_COMPONENT24:format;
          gl.texImage2D(gl.TEXTURE_2D,0,internal,a,b,0,format,type,null);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mode);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,mode);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
          gl.framebufferTexture2D(gl.FRAMEBUFFER,attachment,gl.TEXTURE_2D,tex,0);
        }
        gl.bindTexture(gl.TEXTURE_2D,state.ambient);
        gl.activeTexture(gl.TEXTURE0);
        if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);
          state.backdrop=null;
          return draw();
        }
        state.cacheSize=[a,b];
      }
      gl.viewport(0,0,...state.cacheSize);
      gl.uniform2fv(state.uniforms.pixels,state.cacheSize);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2fv(state.uniforms['feet[0]'],new Float32Array(8).fill(-100));
      draw(frame,...state.cacheSize);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.viewport(0,0,w,h);
      gl.uniform2f(state.uniforms.pixels,w,h);
      last=key;
    }
    if(view.refine){
      try{
        const complete=state.tracer(view,state.samples);
        if(complete){state.radiance=complete;state.samples++;}
      }catch(error){
        state.unavailable=true;
        console.warn('Path tracing paused.',error);
      }
      gl.viewport(0,0,w,h);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D,state.textures[4]);
    }
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE3);
    if(state.samples&&!state.lut){
      state.lut=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,state.lut);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,48,2304,0,gl.RGBA,gl.UNSIGNED_BYTE,state.viewTransform);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D,state.lut||color);
    gl.uniform1i(loc('viewLut'),3);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,state.samples?state.radiance:color);
    gl.uniform1i(loc('lighting'),5);
    gl.uniform1f(loc('progress'),Math.min(.26,(state.samples||0)*.012));
    gl.uniform1f(loc('exposure'),state.exposure);
    if(state.samples)gl.uniform2fv(loc('rayStep'),state.tracer.step);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D,state.plate||color);
    gl.uniform1i(loc('background'),7);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,depth);
    gl.uniform1i(loc('distanceMap'),6);
    gl.uniform1i(loc('enhance'),view.enhance&&!state.plate);
    gl.uniform2f(loc('texel'),1/state.cacheSize[0],1/state.cacheSize[1]);
    gl.uniform2fv(loc('feet[0]'),feet);
    gl.uniform2f(loc('span'),width,height);
    gl.uniform2f(loc('origin'),x,y);
    gl.uniform2f(loc('tilt'),cos,sin);
    gl.uniform1f(loc('scale'),scale);
    gl.uniform1i(loc('walk'),view.walk);
    gl.uniform3fv(loc('eye'),view.eye);
    gl.uniform2fv(loc('right'),view.right);
    gl.uniform1f(loc('pitch'),view.pitch);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr,2,gl.FLOAT,false,8,0);
    gl.depthFunc(gl.LEQUAL);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.depthFunc(gl.LESS);
    gl.disableVertexAttribArray(attr);
    gl.bindTexture(gl.TEXTURE_2D,state.reflection?.mirror??null);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,state.textures[3]);
    gl.activeTexture(gl.TEXTURE0);
    gl.useProgram(state.program);
    gl.enableVertexAttribArray(state.point);
    gl.enableVertexAttribArray(state.color);
  };
}

export function createOfficeRenderer(overlay) {
  const canvas=document.createElement('canvas');
  canvas.className='office-3d';
  canvas.setAttribute('aria-hidden','true');
  const contextOptions={alpha:true,antialias:true,depth:true};
  const gl=canvas.getContext('webgl2',contextOptions)||canvas.getContext('webgl',contextOptions);
  if(!gl) return null;

  const world=new Mesh();
  makeFloor(world);
  makeWalls(world);
  makeFurniture(world);
  const glData=new Float32Array(world.vertices);
  const visible=overlay.getContext('2d');
  const defaultTilt=.68;
  let fidelity='high', follow=false, armLength=53;
  let exposure=0,sampleLimit=128,lastStatus;
  let settings={bounces:12,resolution:0,textures:'original',aperture:0,focus:3,paused:false};
  const notify=(name,detail)=>overlay.dispatchEvent(new CustomEvent(name,{detail}));
  function report(message){
    if(message===lastStatus)return;
    lastStatus=message;
    overlay.dispatchEvent(new CustomEvent('sampling',{detail:message}));
  }
  let walking=false, yaw=0, pitch=-.13, targetYaw=0, targetPitch=-.13;
  let stridePhase=0, priorPosition, sway=0;
  let resources, lost=false, camera=defaultTilt, targetCamera=camera, lastDraw, modelData;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');

  function initialize(){
    const detail=gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)>=13&&!!(gl.createVertexArray||gl.getExtension('OES_standard_derivatives'));
    const shaders=officeShaders(gl,detail);
    const program=compile(gl,shaders);
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0,0,0,0);
    const floorBuffer=gl.createBuffer(), activeBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,floorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,glData,gl.STATIC_DRAW);
    const point=gl.getAttribLocation(program,'position'), color=gl.getAttribLocation(program,'color');
    gl.enableVertexAttribArray(point);
    gl.enableVertexAttribArray(color);
    const uniforms=Object.fromEntries(['viewport','origin','tilt','scale','model','shadowPass','walk','eye','right','pitch','rotor','feet[0]','reflection','mirror','pixels','ambient','fidelity','ev','hinge','glazing','probesReady','environment']
      .map(name=>[name,gl.getUniformLocation(program,name)]));
    resources={program,floorBuffer,activeBuffer,point,color,uniforms,version:0,shaders,textures:[],exposure,samples:0};
    try{resources.backdrop=fixedViewCache(gl);}catch(error){console.warn('Rendering without cached depth.',error);}
    const current=resources;
    current.settings=settings;
    current.textureStatus=text=>notify('texture-state',text);
    current.cycles=cyclesView(gl,report,()=>{current.previousPose=null;});
    current.maxSide=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
    const mirror=gl.createTexture(), frame=gl.createFramebuffer(), depth=gl.createRenderbuffer();
    const mirrorSize=Math.min(1024,current.maxSide);
    gl.uniform1i(uniforms.mirror,6);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,mirror);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,mirrorSize,mirrorSize,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,mirrorSize,mirrorSize);
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,mirror,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE)current.reflection={frame,mirror,size:mirrorSize};
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.activeTexture(gl.TEXTURE0);
    fetch('/doors.mesh').then(response=>response.arrayBuffer()).then(data=>{
      if(lost||current!==resources)return;
      current.doors=uploadDoors(gl,data);
      current.previousPose=null;
      canvas.dataset.doors='blender';
    }).catch(error=>console.warn('Using simple doors.',error));
    current.environment=gl.createTexture();
    gl.uniform1i(uniforms.environment,5);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,current.environment);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    const atlas=new Image();
    atlas.onload=()=>{
      if(lost||current!==resources)return;
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D,current.environment);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE0);
      current.probesReady=true;
      canvas.dataset.probes='ready';
      current.previousPose=null;
      current.version++;
    };
    atlas.src='/environment.jpg';
    current.ambient=gl.createTexture();
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D,current.ambient);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE_ALPHA,1,1,0,gl.LUMINANCE_ALPHA,gl.UNSIGNED_BYTE,new Uint8Array(2));
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.uniform1i(uniforms.ambient,7);
    gl.activeTexture(gl.TEXTURE0);
    fetch('/lighting.bin').then(r=>r.arrayBuffer()).then(data=>{
      if(lost||resources!==current||data.byteLength!==1024*1280*2)return;
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D,current.ambient);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE_ALPHA,1024,1280,0,gl.LUMINANCE_ALPHA,gl.UNSIGNED_BYTE,new Uint8Array(data));
      gl.activeTexture(gl.TEXTURE0);
      current.version++;
      current.previousPose=null;
    }).catch(()=>{});
    loadActors(gl,compile,rgb,()=>{current.previousPose=null;}).then(actors=>{
      if(lost||resources!==current)return;
      current.actors=actors;
      current.previousPose=null;
      canvas.dataset.actors='ready';
    }).catch(error=>{if(!gl.isContextLost())console.warn('Using simple avatars.',error);});
    const surfaces=[
      ['oak','oak_veneer_01',150], ['walnut','wood_table_001',74],
      ['leather','brown_leather',89], ['parquet','rectangular_parquet',99],
    ];
    if(detail){
      gl.uniform1i(gl.getUniformLocation(program,'desktop'),12);
      gl.activeTexture(gl.TEXTURE12);
      current.textures[12]=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,current.textures[12]);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,laptopDisplay());
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }
    let remaining=surfaces.length;
    function loadSurface(name,path,unit,initial,packed){
      const texture=gl.createTexture();
      current.textures[unit]=texture;
      gl.uniform1i(gl.getUniformLocation(program,name),unit);
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      const neutral=new Uint8Array([...initial,255]);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,neutral);
      const image=new Image();
      image.onload=()=>{
        if(lost||current!==resources)return;
        gl.activeTexture(gl.TEXTURE0+unit);
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
        if(packed&&--remaining===0)canvas.dataset.detail='ready';
        const ext=gl.getExtension('EXT_texture_filter_anisotropic');
        if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        gl.activeTexture(gl.TEXTURE0);
        current.previousPose=null;
        current.version++;
      };
      image.src=path;
    }
    surfaces.forEach(([name,file,level],index)=>{
      loadSurface(name,'/materials/'+file+'.jpg',index+1,[level,level,level],false);
      if(detail)loadSurface(name+'Detail','/detail/'+file+'.jpg',8+index,[128,128,122],true);
    });
    gl.activeTexture(gl.TEXTURE0);
    if(modelData) uploadOffice();
  }

  // The Blender export is static. Compute its shadow map just once per upload.
  function uploadOffice(){
    const {floorBuffer,uniforms}=resources;
    const side=Math.min(2048,gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    const texture=gl.createTexture(), depth=gl.createRenderbuffer(), target=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,side,side,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,side,side);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE){
      gl.bindBuffer(gl.ARRAY_BUFFER,floorBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,modelData,gl.STATIC_DRAW);
      gl.bindTexture(gl.TEXTURE_2D,null);
      gl.viewport(0,0,side,side);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform1i(uniforms.shadowPass,1);
      resources.count=modelData.byteLength/10;
      resources.blocks=officeBlocks(modelData);
      draw(floorBuffer,resources.count,true);
      gl.uniform1i(uniforms.shadowPass,0);
      canvas.dataset.scene='blender';
      overlay.dispatchEvent(new Event('office-ready'));
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.deleteFramebuffer(target);
    gl.deleteRenderbuffer(depth);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    resources.textures[0]=texture;
    prepareRoom();
  }

  function prepareRoom(){
    const state=resources;
    if(fidelity==='ultra'&&state.count&&!state.requested){
      state.requested=true;
      if(!state.backdrop||!gl.createVertexArray){
        report('Real-time fallback');
      }else{
        const valid=()=>state===resources&&!lost;
        import('./path-trace.js').then(({createTracer})=>createTracer(gl,compile,state.count/3,valid))
          .then(trace=>{
            if(valid()){state.tracer=trace;state.previousPose=null;}
          }).catch(error=>{
            console.warn('Using real-time lighting.',error);
            if(valid())state.unavailable=true;
          }).finally(()=>{if(valid())restoreScene();});
      }
    }
    if(fidelity!=='balanced'&&gl.createVertexArray&&state.count&&!state.started){
      state.started=true;
      const refresh=()=>{
        if(lost||state!==resources)return false;
        state.previousPose=null;
        state.version++;
        return true;
      };
      const shaders=state.shaders.map(([type,source])=>modernShader(source,type===gl.FRAGMENT_SHADER));
      import('./three-office.js').then(({createRoom})=>createRoom(gl,state,modelData,shaders,refresh))
        .then(room=>{
          if(!room||!refresh())return;
          state.room=room;
          canvas.dataset.renderer='three';
        }).catch(error=>console.warn('Using the compact office.',error))
        .finally(()=>{if(state===resources&&!lost)restoreScene();});
    }
  }

  // Restore the shared context after Three.js before submitting the moving
  // geometry, glass, floor plan and multiplayer characters.
  function restoreScene(reflection=false){
    const state=resources;
    gl.bindVertexArray(null);
    gl.useProgram(state.program);
    gl.enable(gl.DEPTH_TEST);
    gl.enableVertexAttribArray(state.point);
    gl.enableVertexAttribArray(state.color);
    state.textures.forEach((texture,index)=>{
      gl.activeTexture(gl.TEXTURE0+index);
      gl.bindTexture(gl.TEXTURE_2D,texture);
    });
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,reflection?null:state.reflection?.mirror??null);
    gl.activeTexture(gl.TEXTURE0);
  }

  function draw(buffer,count,model=false,visibleBlock,start=0){
    const {point,color,uniforms}=resources;
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.uniform1i(uniforms.model,model?1:0);
    gl.vertexAttribPointer(point,3,model?gl.SHORT:gl.FLOAT,false,model?10:24,0);
    gl.vertexAttribPointer(color,model?4:3,model?gl.UNSIGNED_BYTE:gl.FLOAT,model,model?10:24,model?6:12);
    if(!visibleBlock){
      gl.drawArrays(gl.TRIANGLES,start,count);
      return;
    }
    let first=-1;
    for(const block of resources.blocks){
      if(visibleBlock(block)){
        if(first<0)first=block.start;
      }else if(first>=0){
        gl.drawArrays(gl.TRIANGLES,first,block.start-first);
        first=-1;
      }
    }
    if(first>=0)gl.drawArrays(gl.TRIANGLES,first,count-first);
  }
  try {initialize();} catch(error){console.warn('Cannot initialize WebGL.',error);return null;}
  fetch('/office.mesh').then(async response=>{
    if(!response.ok) throw new Error('Office model unavailable');
    const data=await response.arrayBuffer();
    if(data.byteLength<34||(data.byteLength-4)%30||new DataView(data).getUint32(0)!==0x4d583033){
      throw new Error('Invalid office model');
    }
    modelData=new Uint8Array(data,4);
    if(!lost) uploadOffice();
  }).catch(error=>console.warn('Using the built-in office.',error));
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    lost=true;
    resources.cycles.clear();
    canvas.hidden=true;
    overlay.dispatchEvent(new Event('office-lost'));
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    try{
      initialize();
      lost=false;
      canvas.hidden=false;
    }catch(error){
      console.warn('Could not restore graphics.',error);
      lost=true;
    }
  });
  overlay.before(canvas);

  const active=new Mesh();
  function render(players,localId,now,zoom,{meetingLocked,bathroomLocked,doorAngles,boardText}){
    if(lost) return null;
    const {clientWidth:width,clientHeight:height}=overlay;
    if(!width||!height) return null;
    const ultra=fidelity==='ultra',cycles=fidelity==='cycles';
    const focus=players.find(player=>player.id===localId);
    // Keep original textures and at least native Full HD while moving. A short
    // hold prevents reallocating the buffers between consecutive key presses.
    if(walking&&(focus?.moving||yaw!==targetYaw||pitch!==targetPitch))resources.travellingUntil=now+280;
    const travelling=walking&&now<resources.travellingUntil;
    const smallDevice=navigator.deviceMemory<=4||resources.maxSide<=4096;
    const budget=ultra||cycles?(travelling?4350000:8294400):fidelity==='balanced'?1150000:4608000;
    const limit=smallDevice?Math.min(budget,travelling?1800000:3000000):budget;
    const manual=(ultra||cycles)&&!travelling&&settings.resolution;
    const longSide=Math.max(width,height);
    const maxScale=Math.min(Math.min(resources.maxSide,3840)/longSide,Math.sqrt(8294400/(width*height)));
    const density=manual?Math.min(manual/longSide,maxScale):
      Math.min(ultra||cycles?2:fidelity==='high'?Math.max(1.25,window.devicePixelRatio):1,
        2,Math.sqrt(limit/(width*height)),maxScale);
    const w=Math.round(width*density), h=Math.min(Math.round(height*density),Math.floor(8294400/w));
    for(const surface of [canvas,overlay]){
      if(surface.width!==w||surface.height!==h){
        surface.width=w;
        surface.height=h;
      }
    }
    const elapsed=lastDraw===undefined?0:Math.max(0,Math.min(.1,(now-lastDraw)/1000));
    lastDraw=now;
    const smooth=reducedMotion.matches||!elapsed?1:1-Math.exp(-elapsed*28);
    yaw+=smooth*(targetYaw-yaw);
    pitch+=smooth*(targetPitch-pitch);
    if(Math.abs(targetYaw-yaw)<.0001)yaw=targetYaw;
    if(Math.abs(targetPitch-pitch)<.0001)pitch=targetPitch;
    camera=reducedMotion.matches||Math.abs(targetCamera-camera)<.0001
      ?targetCamera:camera+(targetCamera-camera)*Math.min(1,elapsed*9);
    const cos=Math.cos(camera), sin=Math.sin(camera);
    const top=10*cos-(resources.count?94:26)*sin, bottom=698*cos;
    const scale=Math.min(width/496,height/(bottom-top))*zoom;
    const center=(point,span,lo,hi)=>{
      const half=span/scale/2;
      return zoom===1||half*2>=hi-lo?(lo+hi)/2:Math.max(lo+half,Math.min(hi-half,point));
    };
    const x=width/2-center(focus?.x??288,width,40,536)*scale;
    const y=height/2-center((focus?.y??354)*cos,height,top,bottom)*scale;
    const entry=localId==='preview'&&Boolean(resources.count);
    const walk=(walking||entry)&&Boolean(resources.count)&&Boolean(focus);
    const clock=Date.now();
    const detailed=resources.actors&&resources.count;
    const coffee=focus?.effect?.text==='☕'&&focus.effect.until>clock&&!focus.moving;
    const close=walk&&detailed&&(coffee||focus.seat);
    let ex=focus?.x??0, ey=focus?.y??0, eye=47, angle=yaw, viewPitch=pitch;
    let focal=Math.max(width*.47,height*.67);
    if(close){
      const turn=coffee?Math.PI/2:facingAngle[focus.dir];
      const cosA=Math.cos(turn), sinA=Math.sin(turn);
      // Frame the opposite side of the cup, leaving the rim visible.
      const offset=coffee?-31:33, ahead=coffee?10:27;
      ex=(coffee?473.79:ex)+cosA*offset+sinA*ahead;
      ey=(coffee?524.71:ey)+sinA*offset-cosA*ahead;
      eye=coffee?43:39;
      angle=turn-Math.PI/2-Math.atan2(ahead-(coffee?6:11),offset);
      viewPitch=coffee?-.12:-.22;
      focal=Math.max(width*(coffee?.55:.76),height*.66);
    }
    if(entry){
      const narrow=width<=720&&height>=690;
      ex=narrow?255:232;ey=377;eye=narrow?40:37;angle=0;viewPitch=narrow?-.39:-.098;
      focal=narrow?height*.675:Math.min(width*1.13,height*1.09);
    }
    const leaves=doors.flatMap((_,i)=>doorLeaves(i,doorAngles[i]));
    const rx=Math.cos(angle), ry=Math.sin(angle);
    let showSelf=close||entry;
    if(walk&&!entry&&follow&&!close&&detailed){
      // Pull the camera in before it crosses a solid partition.
      const board=writingSurfaces[focus.room];
      let room=56;
      for(let d=2;d<=56;d+=2){
        const a=ex-d*ry,b=ey+d*rx;
        if(b>724||walls.some(([x,y,w,h])=>a>x-3&&a<x+w+3&&b>y-3&&b<y+h+3)||
          (board&&Math.abs(board[0]-a)<Math.abs(board[2])*.5+4&&Math.abs(board[1]-b)<4)||
          leaves.some(leaf=>nearLeaf(leaf,a,b,3))){
          room=d-2;
          break;
        }
      }
      armLength=Math.min(room,armLength+(room-armLength)*(reducedMotion.matches?1:1-Math.exp(-elapsed*7)));
      if(Math.abs(room-armLength)<.005)armLength=room;
      if(armLength>17){
        showSelf=true;
        ex-=ry*armLength;
        ey+=rx*armLength;
        eye=53+armLength*.1;
        viewPitch=Math.max(-1.22,Math.min(.42,pitch-.23));
        focal=Math.max(width*.45,height*.75);
      }
    }
    if(walk&&!showSelf&&!reducedMotion.matches){
      const step=priorPosition?Math.hypot(ex-priorPosition[0],ey-priorPosition[1]):0;
      priorPosition=[ex,ey];
      stridePhase+=Math.min(step,9)*2*Math.PI/(focus.walking?43:79);
      sway+=((focus.moving?1:0)-sway)*(1-Math.exp(-elapsed*11));
      if(sway<.001)sway=0;
      ex+=.22*rx*sway*Math.sin(stridePhase);
      ey+=.22*ry*sway*Math.sin(stridePhase);
      eye+=.36*sway*Math.cos(stridePhase*2);
    }
    function project(px,py,z=0){
      if(!walk)return [x+px*scale,y+(py*cos-z*sin)*scale];
      const dx=px-ex, dy=py-ey, dz=z-eye;
      const ahead=dx*ry-dy*rx;
      const depth=ahead*Math.cos(viewPitch)+dz*Math.sin(viewPitch);
      if(depth<=1)return [-10000,-10000];
      return [width/2+focal*(dx*rx+dy*ry)/depth,
        height/2-focal*(dz*Math.cos(viewPitch)-ahead*Math.sin(viewPitch))/depth];
    }
    const avatarAnchor=(px,py,lift=0)=>{
      if(walk){
        if(px===focus.x&&py===focus.y)return [width*.5,height*.8-lift];
        const remote=players.find(p=>p.x===px&&p.y===py);
        const [left,head]=project(px,py,detailed?(remote?.seat?47:57):(remote?.seat?44:39));
        return [left,head+16-lift];
      }
      const [left,foot]=project(px,py,detailed?39:resources.count?27:14);
      return [left,foot-lift*scale*.48];
    };

    // Keep the composited WebGL frame while everyone is still. The overlay continues
    // to update independently for chat, calls, availability and energy.
    const pose=[fidelity,follow,ex,ey,w,h,width,height,x,y,scale,camera,walk,angle,viewPitch,eye,resources.count,localId,
      meetingLocked,bathroomLocked,...doorAngles,boardText];
    let animate=false;
    for(const p of players){
      const effect=p.effect?.until>clock?p.effect.text:null;
      pose.push(p.id,p.x.toFixed(2),p.y.toFixed(2),p.dir,p.color,p.denim,p.complexion,p.character,p.hair,p.shoes,p.pattern,p.fit,p.eyewear,p.room,p.moving,p.seat,p.working,effect);
      if(p.moving||p.working||effect)animate=true;
    }
    const supported=resources.backdrop&&resources.count;
    const wantsPlate=cycles&&walk&&supported&&!settings.paused&&!travelling;
    if(wantsPlate){
      resources.plate=resources.cycles.update({
        eye:[ex,ey,eye],yaw:Math.atan2(ry,rx),pitch:viewPitch,focal:focal/width,
        width:w,height:h,angles:doorAngles,ev:exposure,samples:sampleLimit,bounces:settings.bounces,
        aperture:settings.aperture,focus:settings.focus,textures:settings.textures,
      },now);
    }else{
      if(resources.renderingPlate){resources.cycles.clear();resources.previousPose=null;}
      resources.plate=null;
      if(cycles)report(settings.paused?'Cycles paused':!walk?'Enter the office to render':
        !supported?'Depth rendering unavailable':'Moving · Real-time');
    }
    resources.renderingPlate=wantsPlate;
    const memoryKey=[fidelity,w,h,settings.textures,resources.version].join('/');
    if(resources.memoryKey!==memoryKey){
      resources.memoryKey=memoryKey;
      const mip=4/3,base=9*2048**2+4*1024**2;
      const scans=({original:0,'4k':4096,'8k':8192})[settings.textures];
      const maps=fidelity==='balanced'?0:(8*base+48*scans**2)*mip+52*1024**2;
      const targets=w*h*(cycles?20:16)+(ultra?(manual?w*h:128000)*(sampleLimit>512?32:16):0);
      notify('graphics-info',w+' × '+h+(manual&&Math.max(w,h)<manual?' · device or aspect cap':'')+
        ' · ~'+Math.ceil((maps+targets)/1048576)+' MiB maps and targets');
    }
    const traceKey=ultra&&walk?[resources.version,...pose,focal].join('|'):'';
    if(resources.traceKey!==traceKey){
      resources.traceKey=traceKey;
      resources.tracer?.reset();
      resources.samples=0;
      canvas.dataset.samples='0';
      resources.refineAfter=now+420;
    }
    const refine=ultra&&walk&&!travelling&&resources.tracer&&resources.room&&!resources.unavailable&&
      now>=resources.refineAfter&&resources.samples<sampleLimit;
    if(detailed&&!reducedMotion.matches&&walk&&(players.some(p=>p.id!==localId&&p.room===focus.room)||close))pose.push(Math.floor(now/65));
    if(walk&&!reducedMotion.matches&&['one','two'].includes(focus.room))pose.push(Math.floor(now/41));
    const key=pose.join('|');
    if(resources.actors&&animate)resources.settleUntil=now+650;
    if(refine||animate||key!==resources.previousPose||now<resources.settleUntil){
      drawScene();
      resources.previousPose=key;
      if(ultra){
        canvas.dataset.samples=String(resources.samples);
        report(resources.unavailable||!gl.createVertexArray||!resources.backdrop?'Real-time fallback':
          !walk?'Enter the office to refine':!resources.tracer||!resources.room?'Loading lighting…':
          resources.samples>=sampleLimit?sampleLimit+' / '+sampleLimit+' samples':
          refine?resources.samples+' / '+sampleLimit+' samples · '+Math.floor((resources.tracer.fraction||0)*100)+'% of pass':
          'Stand still to refine');
      }
    }
    function drawScene(){
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const {floorBuffer,activeBuffer,uniforms}=resources;
      gl.uniform2f(uniforms.viewport,width,height);
      gl.uniform2f(uniforms.origin,x,y);
      gl.uniform2f(uniforms.tilt,cos,sin);
      gl.uniform1i(uniforms.walk,walk?1:0);
      gl.uniform3f(uniforms.eye,ex,ey,eye);
      gl.uniform2f(uniforms.right,rx,ry);
      gl.uniform1f(uniforms.pitch,viewPitch);
      gl.uniform1f(uniforms.scale,walk?focal:scale);
      const rotor=reducedMotion.matches?0:(now%500)*.01256637;
      gl.uniform1f(uniforms.rotor,rotor);
      gl.uniform2f(uniforms.pixels,w,h);
      gl.uniform1f(uniforms.ev,exposure);
      gl.uniform1f(uniforms.fidelity,ultra?2:fidelity==='balanced'?0:1);
      gl.uniform1i(uniforms.probesReady,resources.probesReady?1:0);
      function ambient(){
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D,resources.environment);
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_2D,resources.ambient);
        gl.activeTexture(gl.TEXTURE0);
      }
      ambient();
      const feet=new Float32Array(8).fill(-100);
      players.slice(0,4).forEach((p,i)=>feet.set([p.x,p.y],i*2));
      gl.uniform2fv(uniforms['feet[0]'],feet);
      function doorPass(glass){
        const {buffer,parts,partitions,partitionStart}=resources.doors;
        gl.uniform1i(uniforms.glazing,glass?1:0);
        if(glass)draw(buffer,partitions,true,null,partitionStart);
        for(const [i,{hx,hy,rotation}] of leaves.entries()){
          const part=parts[2*i+Number(glass)];
          if(!part.count)continue;
          gl.uniform4f(uniforms.hinge,hx,hy,Math.cos(rotation),Math.sin(rotation));
          draw(buffer,part.count,true,null,part.start);
        }
        gl.uniform4f(uniforms.hinge,0,0,1,0);
        gl.uniform1i(uniforms.glazing,0);
      }
      function drawRoom(frame,a,b,reflection=false){
        if(!walk||fidelity==='balanced'||!resources.room)return false;
        try{
          resources.room({width,height,eye:reflection?[886.62-ex,ey,eye]:[ex,ey,eye],
            right:[rx,reflection?-ry:ry],pitch:viewPitch,focal,reflection,
            feet:frame&&!reflection?new Float32Array(8).fill(-100):feet,rotor,quality:ultra?2:1},frame,a,b);
        }catch(error){
          resources.room=null;
          canvas.dataset.renderer='compact';
          console.warn('Falling back to compact geometry.',error);
        }finally{
          restoreScene(reflection);
          gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
          gl.viewport(0,0,a,b);
          ambient();
        }
        return !!resources.room;
      }
      const mirror=resources.reflection;
      if(mirror&&walk&&focus.room==='toilet'&&ry<.2){
        gl.activeTexture(gl.TEXTURE6);
        gl.bindTexture(gl.TEXTURE_2D,null);
        gl.bindFramebuffer(gl.FRAMEBUFFER,mirror.frame);
        gl.viewport(0,0,mirror.size,mirror.size);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform1i(uniforms.reflection,1);
        gl.uniform3f(uniforms.eye,886.62-ex,ey,eye);
        gl.uniform2f(uniforms.right,rx,-ry);
        if(!drawRoom(mirror.frame,mirror.size,mirror.size,true))draw(floorBuffer,resources.count,true);
        if(resources.doors)doorPass(false);
        if(detailed){
          resources.actors(players,{walk,exposure,compact:fidelity==='balanced',viewport:[width,height],origin:[x,y],tilt:[cos,sin],
            right:[rx,-ry],eye:[886.62-ex,ey,eye],pitch:viewPitch,scale:focal},now,clock,reducedMotion.matches);
          gl.useProgram(resources.program);
          gl.enableVertexAttribArray(resources.point);
          gl.enableVertexAttribArray(resources.color);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.activeTexture(gl.TEXTURE6);
        gl.bindTexture(gl.TEXTURE_2D,mirror.mirror);
        gl.activeTexture(gl.TEXTURE0);
        gl.viewport(0,0,w,h);
        gl.uniform1i(uniforms.reflection,0);
        ambient();
        gl.uniform3f(uniforms.eye,ex,ey,eye);
        gl.uniform2f(uniforms.right,rx,ry);
      }
      const halfWidth=width/(2*focal);
      const clipBlock=block=>{
        if(!walk)return !block.hidden;
        const dx=block.x-ex, dy=block.y-ey;
        const depth=dx*ry-dy*rx, side=Math.abs(dx*rx+dy*ry);
        const front=(depth+block.radius)*Math.cos(viewPitch)+60*Math.abs(Math.sin(viewPitch));
        return front>0&&side<=front*halfWidth+block.radius;
      };
      const building=(frame=null,a=w,b=h)=>{
        if(drawRoom(frame,a,b))return;
        draw(floorBuffer,resources.count||glData.length/6,Boolean(resources.count),resources.count&&clipBlock);
      };
      const fixed=walk?(close||entry||(!focus.moving&&!sway&&yaw===targetYaw&&pitch===targetPitch&&
        !['toilet','one','two'].includes(focus.room))):camera===targetCamera&&zoom===1;
      const enhance=walk&&fidelity!=='balanced';
      if((fixed||enhance)&&resources.count&&resources.backdrop){
        resources.backdrop(resources,{w,h,width,height,scale:walk?focal:scale,x,y,cos,sin,feet,enhance,live:!fixed,budget:limit,refine,leaves,settings,
          walk,eye:[ex,ey,eye],right:[rx,ry],pitch:viewPitch},building);
      }else building();

      ambient();
      active.vertices.length=0;
      if(walk&&boardText&&writingSurfaces[focus.room]){
        // Reuse the environment sampler only for this depth-tested ink pass.
        gl.activeTexture(gl.TEXTURE5);
        updateInk(gl,resources,focus.room,boardText);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        draw(resources.ink.buffer,6);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        ambient();
      }
      if(walk&&resources.doors){
        if(resources.plate)gl.colorMask(false,false,false,false);
        doorPass(false);
        if(resources.plate)gl.colorMask(true,true,true,true);
      }
      else simpleDoors(active,leaves,meetingLocked,bathroomLocked,walk);
      if(detailed&&players.some(p=>p.effect?.text==='☕'&&p.effect.until-clock>4460&&p.effect.until-clock<5130)){
        active.round(486.93,529.51,32.77,.082,.082,1.91,'#82421c',bevel,8);
      }
      const target=focus&&nearPlayer(focus,players);
      for(const p of players){
        const effect=p.effect?.until>clock?p.effect.text:null;
        if(detailed){
          if(p.working)addLaptop(active,p);
          continue;
        }
        if(walk&&p.id===localId)continue;
        const start=active.vertices.length;
        makePlayer(active,p,reducedMotion.matches?0:now,p.id===localId?'#8bcda6':p.id===target?.id?'#e9c687':null,effect);
        // Match the Blender seat height while keeping the server's ground coordinates.
        if(resources.count){
          for(let i=start+2;i<active.vertices.length;i+=6){
            active.vertices[i]=active.vertices[i]*1.52+(p.seat?4:0);
          }
        }
      }
      const vertices=new Float32Array(active.vertices);
      gl.bindBuffer(gl.ARRAY_BUFFER,activeBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW);
      draw(activeBuffer,vertices.length/6);
      if(detailed){
        resources.actors(players,{walk,exposure,compact:fidelity==='balanced',viewport:[width,height],origin:[x,y],tilt:[cos,sin],
          right:[rx,ry],eye:[ex,ey,eye],pitch:viewPitch,scale:walk?focal:scale},
          now,clock,reducedMotion.matches,walk&&!showSelf?localId:null);
        gl.useProgram(resources.program);
        gl.enableVertexAttribArray(resources.point);
        gl.enableVertexAttribArray(resources.color);
      }
      if(walk&&resources.doors&&!resources.plate){
        // The pane must blend over the avatar behind it, without covering
        // hardware or people in front of it.
        ambient();
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        doorPass(true);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
    }

    const c=visible;
    c.setTransform(density,0,0,density,0,0);
    c.clearRect(0,0,width,height);
    const labelScale=walk?1.25:Math.min(scale,2);
    const place=(cx,cy)=>{
      c.save();
      c.translate(cx,cy);
      c.scale(labelScale,labelScale);
    };
    for(const room of walk?[]:rooms){
      place(...project(...room.label));
      roomSign(c,room);
      c.restore();
    }
    for(const [locked,index,label] of [[meetingLocked,3,'LOCKED'],[bathroomLocked,4,'IN USE']]){
      if(!locked) continue;
      const [dx,dy,dw,dh]=doors[index];
      place(...project(dx+dw/2,dy+dh/2,17));
      c.font='bold 8px system-ui';c.textAlign='center';c.textBaseline='middle';
      panel(c,-24,-6,48,12,4,'#59403b');
      c.fillStyle='#ffe5db';c.fillText(label,0,0);
      c.restore();
    }
    for(const p of [...players].sort((a,b)=>a.y-b.y)){
      if(walk&&(p.id===localId||p.room!==focus.room||Math.hypot(p.x-ex,p.y-ey)<9))continue;
      place(...avatarAnchor(p.x,p.y,34));
      c.font='600 10px system-ui';c.textAlign='center';c.textBaseline='middle';
      const tagWidth=c.measureText(p.name).width+12;
      panel(c,-tagWidth/2,-6,tagWidth,12,4,p.id===localId?'#23453d':'#323936');
      c.fillStyle=p.id===localId?'#c4f3df':'#fff0de';c.fillText(p.name,0,0);
      if(p.status)ellipse(c,tagWidth/2-3,-5,4,4,presence[p.status]);
      if(Number.isFinite(p.energy)){
        fill(c,-10,6,20,2,'#372c28');
        fill(c,-10,6,p.energy/5,2,p.energy<=sleepyEnergy?'#f1bd7e':'#97e4ab');
      }
      const effect=p.effect?.until>clock?p.effect.text:null;
      const status=p.working?'⌨':effect!=='☕'&&p.energy<=sleepyEnergy?'zZ':effect;
      if(status&&status!=='…'&&status!=='☕'){
        panel(c,8,10,17,13,4,'#fff0da');
        c.font='10px system-ui';c.fillStyle='#22372c';c.fillText(status,16.5,16.5);
      }
      c.restore();
    }
    return {width,height,scale:walk?2:scale,avatarAnchor};
  }

  return {
    render,
    setFollow(value){follow=value;armLength=56;resources.previousPose=null;},
    setLighting(ev,samples,options={}){
      settings={...settings,...options};
      resources.settings=settings;
      resources.room?.setTextures(settings.textures);
      exposure=Math.max(-2,Math.min(2,ev));
      sampleLimit=Math.min(2048,Math.max(1,Math.floor(samples)));
      settings.samples=sampleLimit;
      if(resources.tracer&&resources.unavailable){
        resources.tracer.release();
        resources.unavailable=false;
      }
      resources.exposure=exposure;
      resources.version++;
      resources.previousPose=null;
    },
    setQuality(value){
      if(value!=='ultra')resources.tracer?.release();
      fidelity=value;
      resources.version++;
      resources.previousPose=null;
      prepareRoom();
    },
    setOverhead(value){targetCamera=value?0:defaultTilt;},
    setWalking(value){walking=value; targetYaw=yaw=0; targetPitch=pitch=-.13; priorPosition=null;},
    look(dx,dy){
      targetYaw+=dx*.005;
      targetPitch=Math.max(-1.1,Math.min(.85,targetPitch-dy*.005));
    },
    direction(dx,dy){
      if(!walking||(!dx&&!dy))return {dx,dy};
      const angle=yaw+Math.atan2(dy,dx);
      return {dx:Math.round(Math.cos(angle)*10000)/10000,dy:Math.round(Math.sin(angle)*10000)/10000};
    },
  };
}
