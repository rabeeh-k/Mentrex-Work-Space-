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
  const slant=-0.09, depth=0.9;
  // Rotate the oblique floor projection clockwise by a quarter turn.
  const scale=Math.min(width/624,height/544)*zoom;
  const center=(focus,viewport,start,end)=>{
    const half=viewport/(2*scale);
    return half*2>=end-start||zoom===1?(start+end)/2:Math.max(start+half,Math.min(end-half,focus));
  };
  const x=width/2-center(-(local?.y??350)*depth,width,-632,-8)*scale;
  const y=height/2-center((local?.x??288)+(local?.y??350)*slant,height,-20,524)*scale;
  const project=(worldX,worldY)=>[x-worldY*depth*scale,y+(worldX+worldY*slant)*scale];
  const avatarAnchor=(worldX,worldY,lift=0)=>{
    const [left,top]=project(worldX,worldY);
    return [left,top-lift*scale];
  };
  c.save();
  c.transform(0,scale,-depth*scale,slant*scale,x,y);
  c.drawImage(floor,0,0);
  for(const index of doors.keys()){
    swingingDoor(c,index,doorAngles[index]||0,index===3&&meetingLocked||index===4&&bathroomLocked);
  }
  c.restore();

  const atWorld=(worldX,worldY)=>{
    c.save();
    c.translate(...project(worldX,worldY));
    c.scale(scale,scale);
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
  const screenFacing={up:'right',right:'down',down:'left',left:'up'};
  for(const p of [...players].sort((a,b)=>(a.x-b.x)+(a.y-b.y)*slant)){
    atWorld(p.x,p.y);
    if(p.id===localId&&!p.seat){
      ellipse(c,-11,-6,22,12,'#253d39');
      ellipse(c,-9,-4,18,8,'#acf4bf');
    }
    if(p.id===target?.id) ellipse(c,-9,-4,18,8,'#f6db96');
    const effect=p.effect&&p.effect.until>Date.now()?p.effect.text:null;
    avatar(c,0,0,p.color,{...p,dir:screenFacing[p.dir]??'left',now,drinking:effect==='☕'});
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
  return {width,height,scale,avatarAnchor};
}
