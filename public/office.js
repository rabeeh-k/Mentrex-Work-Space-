export const size = { w: 576, h: 696 };
export const radius = 6;
export const speed = 128;
export const walkSpeed = 45;
export const sleepyEnergy = 28;
export const colors = ['#73dec1', '#f7bc75', '#c5a7ff', '#8bbdff', '#f08da7', '#d4ed83'];
export const fabrics = ['#313e54','#292627','#71604f','#455745','#71737c','#51547c'];
export const complexions = [1.13,1,.88,.74,.61,.49];
export const characters=['jersey','knit','tweed','suit'];
export const appearanceOptions={
  character:characters, pattern:['plain','stripe','check'], eyewear:['none','graphite','gold'],
  fit:['regular','slim','broad'], hair:['natural','#291f1c','#84492d','#c29865','#b9b3a7'],
  shoes:['natural','#e9e7dc','#402a22','#191c22','#35485f'],
};
export const isTint=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
export const defaultLook=Object.fromEntries(Object.entries(appearanceOptions).map(([key,values])=>[key,values[0]]));
export const presence = {
  Available: '#83e3b0', Busy: '#ffd082', 'Do Not Disturb': '#ff8c99', Away: '#a5a9b1',
};
export const proximityRadius = 54;
export const spawn = { x: 172, y: 660 };
export const rooms = [
  { id:'one', name:'Workspace 1', type:'Team desks', x:72,y:46,w:220,h:362, color:'#d7a465', label:[178,112], entry:[244,445] },
  { id:'two', name:'Workspace 2', type:'Team desks', x:298,y:46,w:206,h:362, color:'#d2a779', label:[400,112], entry:[401,445] },
  { id:'hall', name:'Passage', x:72,y:408,w:432,h:78, color:'#c8a27e', label:[380,458], entry:[330,450] },
  { id:'hangout', name:'Hangout', type:'Coffee & conversation', x:72,y:486,w:206,h:150, color:'#cd9063', label:[171,512], entry:[171,611] },
  { id:'meeting', name:'Meeting room', type:'Shared whiteboard', x:278,y:486,w:160,h:150, color:'#d3a26b', label:[358,512], entry:[300,605] },
  { id:'kitchen', name:'Kitchen', type:'Coffee counter', x:438,y:486,w:66,h:76, color:'#b9b6a1', label:[471,506], entry:[472,527] },
  { id:'toilet', name:'Bathroom', type:'Amenities', x:438,y:562,w:66,h:74, color:'#a8bab4', label:[468,584], entry:[466,595] },
  { id:'entry', name:'Entrance', x:137,y:629,w:70,h:41, color:'#a5866b', label:[172,682], entry:[spawn.x,spawn.y] },
];
export const walls = [
  [64,34,448,12,'wood'], [64,46,8,590,'wood'], [504,46,8,590,'wood'],
  [64,632,74,8,'wood'], [206,632,306,8,'wood'],
  [290,46,8,362,'glass'],
  [72,482,144,8,'wood'], [262,482,194,8,'glass'], [490,482,14,8,'wood'],
  [274,490,8,94,'glass'], [274,618,8,14,'wood'],
  [434,490,8,142,'wood'],
  [442,558,12,8,'wood'], [484,558,20,8,'wood'],
];
export const doors = [
  [138,632,68,8], [216,482,46,8], [456,482,34,8], [274,584,8,34], [454,558,30,8],
];
export const facingVector = {up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
// Pivot through the center of the hinge stile, opposite the Blender brass pull.
// The door mesh stores the closed positions in map coordinates.
export function doorLeaves(index,openness=0){
  const [x,y,w,h]=doors[index], horizontal=w>h;
  const length=(horizontal?w:h)/(index===0?2:1);
  const inset=index===0?2.4:2.265;
  return (index===0?[false,true]:[horizontal]).map(far=>{
    const hx=horizontal?x+(far?w-inset:inset):x+w/2;
    const hy=horizontal?y+h/2:y+inset;
    const rotation=openness*Math.PI/2*(horizontal&&!far?1:-1);
    const angle=(horizontal?(far?Math.PI:0):Math.PI/2)+rotation;
    const span=length-inset-(index===0 ? .1 : 1.575);
    return {index,hx,hy,rotation,angle,span};
  });
}
export function nearLeaf({hx,hy,angle,span},x,y,padding){
  const dx=x-hx,dy=y-hy,c=Math.cos(angle),s=Math.sin(angle);
  const t=Math.min(span,Math.max(0,dx*c+dy*s));
  return (dx-t*c)**2+(dy-t*s)**2<padding**2;
}
export function approachesDoor([x,y,w,h],previous,next) {
  const horizontal=w>h;
  const across=horizontal?'y':'x', along=horizontal?'x':'y';
  const center=horizontal?y+h/2:x+w/2;
  const start=horizontal?x:y, length=horizontal?w:h;
  const before=previous[across]-center, after=next[across]-center;
  return next[along]>=start&&next[along]<=start+length&&Math.abs(after)<=(next.walking?21:36)
    && before!==after&&(before*after<=0||Math.abs(after)<Math.abs(before));
}
export function inDoorway([x,y,w,h],position) {
  const dx=Math.abs(position.x-x-w/2),dy=Math.abs(position.y-y-h/2);
  return w>h?dx<=w/2&&dy<=radius+1:dy<=h/2&&dx<=radius+1;
}
export const furniture = [];
export const spots = [];
function add(type,x,y,w,h,extra={}) { furniture.push({type,x,y,w,h,...extra}); }
function seat(id,x,y,facing,style='desk',laptopDistance=24) {
  add('chair',x-8,y-7,16,14,{facing,style,solid:false});
  const [dx,dy]=facingVector[facing];
  const work=style==='desk';
  const laptop=work?{x:x+dx*laptopDistance,y:y+dy*laptopDistance}:null;
  spots.push({id,x,y,kind:'seat',work,facing,laptop,label:work?'Start work':'Take a seat'});
}
for (const [id,cx,top] of [['one',174,152],['two',395,170]]) {
  add('desk',cx-29,top,58,196,{room:id});
  for(let i=0;i<5;i++){
    const y=top+20+i*37;
    seat(id+'-l'+i,cx-43,y,'right');
    seat(id+'-r'+i,cx+43,y,'left');
  }
  seat(id+'-north',cx,top-15,'down');
  seat(id+'-south',cx,top+211,'up');
  const boardX=id==='one'?194:375;
  add('board',boardX-53,49,106,12);
  spots.push({id:id+'-board',kind:'board',x:boardX,y:67,label:'Open whiteboard'});
  if(id==='two')add('plant',cx-81,61,16,16);
  add('plant',cx+76,365,16,16);
}
add('shelf',79,51,14,36);
for(const [x,y] of [[73,175],[73,290],[460,154],[460,290]]){
  add('column',x-6,y-7,12,14);
}
add('round',114,539,53,39);
seat('hangout-n',141,530,'down','lounge');
seat('hangout-s',140,589,'up','lounge');
seat('hangout-r',181,558,'left','lounge');
add('plant',81,498,15,15);
add('shelf',84,606,30,19);
add('meeting',312,549,98,38);
seat('meeting-a',335,539,'down','desk',18);
seat('meeting-b',382,539,'down','desk',18);
seat('meeting-c',335,598,'up','desk',18);
seat('meeting-d',382,598,'up','desk',18);
seat('meeting-east',422,568,'left','lounge');
add('board',333,610,54,15);
spots.push({id:'meeting-board',kind:'board',x:359,y:604,label:'Open whiteboard'});
add('plant',412,611,15,15);
add('counter',484,517,17,36);
spots.push({id:'coffee',kind:'coffee',x:476,y:536,label:'Pour a coffee'});
add('toilet',483,600,16,23);
add('sink',445,605,14,15);

export const roomAt = (x,y) => rooms.find(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h)?.id || 'entry';
export const roomName = id => rooms.find(r=>r.id===id)?.name || 'Entrance';
const obstacles = [...walls, ...furniture.filter(f=>f.solid!==false).map(f=>[f.x,f.y,f.w,f.h])];
export function walkable(x,y) {
  return rooms.some(r=>x>=r.x&&x<=r.x+r.w&&y>=r.y&&y<=r.y+r.h)
    && !obstacles.some(([a,b,w,h])=>x+radius>a&&x-radius<a+w&&y+radius>b&&y-radius<b+h);
}
export function move(position,dx,dy,meetingLocked=false,bathroomLocked=false) {
  let {x,y}=position;
  const start=roomAt(x,y);
  const canMove=(a,b)=>{
    if(!walkable(a,b)) return false;
    // Keep an approaching camera outside a locked leaf. Allow occupants to leave
    // and anyone already inside the clearance zone to back out.
    if(meetingLocked&&start!=='meeting'&&a>x&&inDoorway(doors[3],{x:a,y:b}))return false;
    if(bathroomLocked&&start!=='toilet'&&b>y&&inDoorway(doors[4],{x:a,y:b}))return false;
    const room=roomAt(a,b);
    return room===start||!(room==='meeting'&&meetingLocked||room==='toilet'&&bathroomLocked);
  };
  if(canMove(x+dx,y)) x+=dx;
  if(canMove(x,y+dy)) y+=dy;
  return {x,y};
}
export function nearSpot(player, players) {
  return spots.filter(s=>Math.hypot(s.x-player.x,s.y-player.y)<=23
      && (s.kind!=='seat'|| !players.some(p=>p.id!==player.id&&p.seat===s.id)))
    .sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y))[0];
}
export function nearbyPlayers(player, players) {
  const distance = other => Math.hypot(other.x-player.x, other.y-player.y);
  return players.filter(p => p.id !== player.id && p.room === player.room && distance(p) <= proximityRadius)
    .sort((a,b) => distance(a) - distance(b));
}
export function nearPlayer(player, players) {
  return nearbyPlayers(player, players)[0];
}
