import { doors, facingVector, furniture, nearPlayer, presence, rooms, size, sleepyEnergy, spots, walls } from './office.js';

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
  if(type==='desk'){
    shadow(ctx,x,y,w,h,7);
    box(ctx,x,y,w,h,'#a66c42','#d7a875','#634632');
    surface(ctx,x+2,y+2,w-4,h-4,'#e2b887','#bc8959');
    for(let plank=x+7;plank<x+w-5;plank+=7)fill(ctx,plank,y+3,1,h-6,'#66433125');
    panel(ctx,x+24,y+17,10,h-34,3,'#8e654a');
    for(let j=y+21;j<y+h-9;j+=37){
      panel(ctx,x+27,j,4,3,1,'#503f37');
    }
  }else if(type==='bench'){
    shadow(ctx,x,y,w,h);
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
  const [x,y,w,h]=doors[index];
  const horizontal=w>h, doubleDoor=index===0;
  const span=((horizontal?w:h)-4)/(doubleDoor?2:1);
  for(const opposite of doubleDoor?[false,true]:[false]){
    c.save();
    c.translate(x+(horizontal?(opposite?w-2:2):w/2),y+(horizontal?h/2:2));
    const swing=(horizontal?openness:-openness)*Math.PI*0.48;
    c.rotate((horizontal?0:Math.PI/2)+(opposite?Math.PI-swing:swing));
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
    if(type==='desk'||type==='bench'){
      const bench=type==='bench', height=bench?8:14;
      for(const lx of [-1,1]) for(const ly of [-1,1]){
        mesh.box(cx+lx*(w/2-4),cy+ly*(d/2-4),0,2.6,2.6,height,'#584437');
      }
      mesh.box(cx,cy,height,w,d,2.8,bench?'#8c664a':'#a47954');
      mesh.box(cx,cy,height+2.8,w+.4,d+.4,.9,bench?'#bd936e':'#d6ab7e');
      if(bench){
        for(const offset of [-5,0,5]) mesh.box(cx+offset,cy,height+3.7,3.8,d-1,.7,'#cda178');
      }else{
        mesh.box(cx,cy,height+3.7,9,d-28,.45,'#86634a');
        for(let row=y+20;row<y+d-18;row+=38)mesh.box(cx,row,height+4.2,4,3,.3,'#483e38');
      }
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

function makeDoors(mesh, angles, meetingLocked, bathroomLocked) {
  for(const [index,[x,y,w,d]] of doors.entries()){
    const horizontal=w>d, double=index===0;
    const locked=index===3&&meetingLocked||index===4&&bathroomLocked;
    const length=((horizontal?w:d)-4)/(double?2:1);
    const swing=(horizontal?1:-1)*(angles[index]||0)*Math.PI*.48;
    for(const opposite of double?[false,true]:[false]){
      const angle=(horizontal?0:Math.PI/2)+(opposite?Math.PI-swing:swing);
      const hingeX=x+(horizontal?(opposite?w-2:2):w/2);
      const hingeY=y+(horizontal?d/2:2);
      const along=offset=>[hingeX+offset*Math.cos(angle),hingeY+offset*Math.sin(angle)];
      mesh.box(...along(length/2),1,length,2.2,13,locked?'#884e49':'#926c50',angle);
      mesh.box(...along(length/2),5,length*.61,2.35,6,locked?'#b97e72':'#94b5a7',angle);
      mesh.box(...along(length-3),8,1.8,3.7,1.3,'#e0be77',angle);
    }
  }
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

function createProgram(gl) {
  const sources=[
    [gl.VERTEX_SHADER,`
      attribute vec3 point;
      attribute vec3 color;
      uniform vec2 viewport;
      uniform vec2 origin;
      uniform vec2 tilt;
      uniform float scale;
      varying vec3 shade;
      void main() {
        vec2 screen = origin + scale * vec2(point.x, tilt.x * point.y - tilt.y * point.z);
        float distance = -(tilt.y * point.y + tilt.x * point.z) / 2048.0;
        gl_Position = vec4(2.0 * screen.x / viewport.x - 1.0, 1.0 - 2.0 * screen.y / viewport.y, distance, 1.0);
        shade = color;
      }`],
    [gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec3 shade;
      void main() { gl_FragColor = vec4(shade, 1.0); }`],
  ];
  const program=gl.createProgram();
  for(const [type,source] of sources){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function createOfficeRenderer(overlay) {
  const canvas=document.createElement('canvas');
  canvas.className='office-3d';
  canvas.setAttribute('aria-hidden','true');
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true});
  if(!gl) return null;

  const world=new Mesh();
  makeFloor(world);
  makeWalls(world);
  makeFurniture(world);
  const glData=new Float32Array(world.vertices);
  const visible=overlay.getContext('2d');
  const defaultTilt=.68;
  let resources, lost=false, camera=defaultTilt, targetCamera=camera, lastDraw;
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');

  function initialize(){
    const program=createProgram(gl);
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(0,0,0,0);
    const floorBuffer=gl.createBuffer(), activeBuffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,floorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,glData,gl.STATIC_DRAW);
    const point=gl.getAttribLocation(program,'point'), color=gl.getAttribLocation(program,'color');
    gl.enableVertexAttribArray(point);
    gl.enableVertexAttribArray(color);
    const uniforms=Object.fromEntries(['viewport','origin','tilt','scale']
      .map(name=>[name,gl.getUniformLocation(program,name)]));
    resources={floorBuffer,activeBuffer,point,color,uniforms};
  }
  try {initialize();} catch {return null;}
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    lost=true;
    canvas.hidden=true;
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    try{
      initialize();
      lost=false;
      canvas.hidden=false;
    }catch{
      lost=true;
    }
  });
  overlay.before(canvas);

  const active=new Mesh();
  function render(players,localId,now,zoom,{meetingLocked,bathroomLocked,doorAngles}){
    if(lost) return null;
    const {clientWidth:width,clientHeight:height}=overlay;
    if(!width||!height) return null;
    const density=Math.min(2,window.devicePixelRatio||1);
    const w=Math.round(width*density), h=Math.round(height*density);
    for(const surface of [canvas,overlay]){
      if(surface.width!==w||surface.height!==h){
        surface.width=w;
        surface.height=h;
      }
    }
    const elapsed=lastDraw===undefined?0:Math.min(.1,(now-lastDraw)/1000);
    lastDraw=now;
    camera=reducedMotion.matches?targetCamera:camera+(targetCamera-camera)*Math.min(1,elapsed*9);
    const cos=Math.cos(camera), sin=Math.sin(camera);
    const top=10*cos-26*sin, bottom=698*cos;
    const scale=Math.min(width/496,height/(bottom-top))*zoom;
    const focus=players.find(player=>player.id===localId);
    const center=(point,span,lo,hi)=>{
      const half=span/scale/2;
      return zoom===1||half*2>=hi-lo?(lo+hi)/2:Math.max(lo+half,Math.min(hi-half,point));
    };
    const x=width/2-center(focus?.x??288,width,40,536)*scale;
    const y=height/2-center((focus?.y??354)*cos,height,top,bottom)*scale;
    const project=(px,py,z=0)=>[x+px*scale,y+(py*cos-z*sin)*scale];
    const avatarAnchor=(px,py,lift=0)=>{
      const [left,foot]=project(px,py,14);
      return [left,foot-lift*scale*.48];
    };

    gl.viewport(0,0,w,h);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const {floorBuffer,activeBuffer,point,color,uniforms}=resources;
    gl.uniform2f(uniforms.viewport,width,height);
    gl.uniform2f(uniforms.origin,x,y);
    gl.uniform2f(uniforms.tilt,cos,sin);
    gl.uniform1f(uniforms.scale,scale);
    function draw(buffer,count){
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.vertexAttribPointer(point,3,gl.FLOAT,false,24,0);
      gl.vertexAttribPointer(color,3,gl.FLOAT,false,24,12);
      gl.drawArrays(gl.TRIANGLES,0,count);
    }
    draw(floorBuffer,glData.length/6);

    active.vertices.length=0;
    makeDoors(active,doorAngles,meetingLocked,bathroomLocked);
    const target=focus&&nearPlayer(focus,players);
    const clock=Date.now();
    for(const p of players){
      const effect=p.effect?.until>clock?p.effect.text:null;
      makePlayer(active,p,reducedMotion.matches?0:now,p.id===localId?'#8bcda6':p.id===target?.id?'#e9c687':null,effect);
    }
    const vertices=new Float32Array(active.vertices);
    gl.bindBuffer(gl.ARRAY_BUFFER,activeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW);
    draw(activeBuffer,vertices.length/6);

    const c=visible;
    c.setTransform(density,0,0,density,0,0);
    c.clearRect(0,0,width,height);
    const place=(cx,cy)=>{
      c.save();
      c.translate(cx,cy);
      c.scale(scale,scale);
    };
    for(const room of rooms){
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
    return {width,height,scale,avatarAnchor};
  }

  return {render, setOverhead(value){targetCamera=value?0:defaultTilt;}};
}
