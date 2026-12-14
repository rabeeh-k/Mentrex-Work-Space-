import {characters,sleepyEnergy} from './office.js';

// Blender's preserve-volume skinning uses a unit quaternion and its dual per joint.
// Keep each weighted pair on the same hemisphere, including across the clip seam.
const vertex=`
  attribute vec3 position, normal;
  attribute vec2 texcoord;
  attribute vec4 ids, weights;
  uniform vec4 joints[66];
  uniform vec4 placement;
  uniform float build;
  varying vec3 rest;
  uniform vec2 viewport, origin, tilt, right;
  uniform float scale, pitch;
  uniform vec3 eye;
  uniform bool walk;
  varying vec2 uv;
  varying vec3 n, view;
  varying float height;
  vec4 multiply(vec4 a,vec4 b) {
    return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));
  }
  vec3 rotate(vec4 q,vec3 v) {
    return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
  }
  void addBone(float index,float weight,vec4 reference,inout vec4 realQ,inout vec4 dualQ){
    int j=2*int(index);
    vec4 q=joints[j];
    float k=dot(reference,q)<0.?-weight:weight;
    realQ+=q*k;
    dualQ+=joints[j+1]*k;
  }
  void main(){
    vec4 q=vec4(0.), d=vec4(0.);
    vec4 ref=joints[2*int(ids.x)];
    addBone(ids.x,weights.x,ref,q,d);
    addBone(ids.y,weights.y,ref,q,d);
    addBone(ids.z,weights.z,ref,q,d);
    addBone(ids.w,weights.w,ref,q,d);
    float norm=max(length(q),.0001);
    q/=norm;
    rest=position;
    vec3 shape=position;
    float body=smoothstep(72.,94.,position.z)*(1.-smoothstep(129.,145.,position.z));
    if(texcoord.x>=0.)shape.xy*=1.+body*(1.-smoothstep(16.,29.,abs(shape.x)))*build;
    vec3 point=rotate(q,shape)+2.*multiply(d/norm,vec4(-q.xyz,q.w)).xyz;
    mat2 facing=mat2(-placement.z,-placement.w,-placement.w,placement.z);
    point.xy=facing*point.xy;
    point=point*.3+vec3(placement.xy,.32);
    n=rotate(q,normal);
    n.xy=facing*n.xy;
    view=walk ? eye-point : vec3(0.,tilt.y,tilt.x);
    height=position.z;
    uv=vec2(texcoord.x,1.-texcoord.y);
    if(walk){
      vec3 delta=point-eye;
      float ahead=dot(delta.xy,vec2(right.y,-right.x));
      float depth=ahead*cos(pitch)+delta.z*sin(pitch);
      float vertical=delta.z*cos(pitch)-ahead*sin(pitch);
      vec2 plane=vec2(dot(delta.xy,right),vertical)*scale;
      gl_Position=vec4(2.*plane/viewport,depth*1.002-1.6,depth);
    }else{
      vec2 screen=origin+scale*vec2(point.x,tilt.x*point.y-tilt.y*point.z);
      gl_Position=vec4(2.*screen.x/viewport.x-1.,1.-2.*screen.y/viewport.y,
        -dot(tilt.yx,point.yz)/2048.,1.);
    }
  }`;
const fragment=`
  precision highp float;
  uniform sampler2D albedo, detail, roughMap;
  uniform bool fullDetail;
  uniform float ev;
  uniform vec3 shirt, denim, hair, shoes, frameColor;
  uniform float complexion, model, pattern;
  varying vec2 uv;
  varying vec3 n, view, rest;
  varying float height;
  void main(){
    vec3 base=texture2D(albedo,uv).rgb;
    float warm=base.r-base.b;
    float value=dot(base,vec3(.26,.58,.16));
    float red=smoothstep(.055,.17,base.r-base.g);
    float skin=red*smoothstep(.11,.29,value);
    float torso=smoothstep(83.,93.,height)*(1.-smoothstep(139.,148.,height));
    float cloth=torso*(1.-smoothstep(.04,.14,abs(warm)));
    float pants=smoothstep(.015,.08,-warm)*(1.-smoothstep(92.,98.,height));
    float brightness=2.68;
    if(model==1.){
      cloth=smoothstep(.17,.42,base.g-base.b)*smoothstep(72.,82.,height);
      pants=smoothstep(.07,.22,-warm)*(1.-smoothstep(85.,98.,height));
      brightness=1.68;
    }else if(model==2.){
      float weave=1.-smoothstep(.095,.19,base.r-base.g);
      cloth=torso*weave;
      pants=(1.-smoothstep(81.,94.,height))*weave;
      brightness=2.1;
    }else if(model==3.){
      cloth=torso*(1.-skin)*(1.-smoothstep(.44,.69,value));
      pants=(1.-smoothstep(79.,96.,height))*(1.-skin);
      brightness=5.1;
    }
    float shoeArea=1.-smoothstep(10.,16.,height);
    float hairArea=smoothstep(150.,161.,height)*(1.-smoothstep(.18,.38,value))*(1.-skin);
    float stripes=smoothstep(.29,.34,abs(fract(rest.z*.255)-.5));
    float checks=max(stripes,smoothstep(.32,.36,abs(fract(rest.x*.25)-.5)));
    float printFactor=pattern==1.?1.-.30*stripes:pattern==2.?1.-.29*checks:1.;
    base*=mix(1.,complexion,skin);
    base=mix(base,(.08+shirt*.94)*value*brightness*printFactor,cloth);
    float fabricLight=model==1.?2.3:model==2.?2.2:5.9;
    base=mix(base,denim*value*fabricLight,pants*(1.-shoeArea));
    if(shoes.r>=0.)base=mix(base,shoes*min(1.24,.17+value*3.),shoeArea);
    if(hair.r>=0.)base=mix(base,hair*(.34+value*3.2),hairArea);
    bool glasses=uv.x< -1.5, cup=uv.x<0.&&!glasses;
    if(cup)base=uv.y>.5?vec3(.93,.9,.81):vec3(.23,.10,.04);
    if(glasses)base=frameColor;
    vec3 normal=normalize(n), v=normalize(view);
    #ifdef GL_OES_standard_derivatives
    vec3 a=dFdx(-view), b=dFdy(-view);
    vec2 u=dFdx(uv), w=dFdy(uv);
    vec3 s=cross(b,normal),t=cross(normal,a);
    vec3 tangent=s*u.x+t*w.x,bitangent=s*u.y+t*w.y;
    float inv=inversesqrt(max(1.e-14,max(dot(tangent,tangent),dot(bitangent,bitangent))));
    vec3 bump=texture2D(detail,uv).xyz*2.-1.;
    if(uv.x>=0.)normal=normalize(normal+.48*inv*(tangent*bump.x-bitangent*bump.y));
    #endif
    // Broad fabric sheen, and a narrower highlight on skin. The source
    // roughness image is linear data and shares the original body UVs.
    float roughness=fullDetail&&uv.x>=0.?texture2D(roughMap,uv).r:mix(.7,.47,skin);
    vec3 key=normalize(vec3(-.38,.55,.77));
    vec3 fill=normalize(vec3(.57,-.78,.31));
    float wrap=.18*skin;
    float diff=max(0.,(dot(normal,key)+wrap)/(1.+wrap));
    float back=max(0.,dot(normal,fill));
    float rim=pow(clamp(1.-dot(v,normal),0.,1.),3.);
    float gloss=pow(max(0.,dot(normal,normalize(key+v))),cup||glasses?48.:mix(78.,12.,roughness));
    vec3 light=vec3(.59,.567,.55)+vec3(.57,.507,.45)*diff+.14*normal.z;
    light+=vec3(.146,.176,.216)*back;
    // Warm bounce below the face, cool window fill and broad fabric highlights.
    vec3 lit=base*(light+vec3(.105,.059,.041)*max(0.,-normal.z));
    lit+=vec3(.97,.89,.77)*gloss*(cup||glasses?.45:.026+.069*skin);
    lit+=vec3(.82,.89,1.)*rim*(.032+.11*back+.045*cloth);
    if(!cup&&!glasses){
      float velour=pow(max(0.,1.-abs(dot(normal,v))),2.5);
      lit+=cloth*velour*(.025+.105*diff)*mix(vec3(1.),base,.55);
      lit+=skin*vec3(.085,.035,.023)*max(0.,dot(-normal,key))*(.6+.4*rim);
    }
    lit/=1.+max(lit-.81,vec3(0.))*.77;
    gl_FragColor=vec4(lit*exp2(.45*ev),1.);
  }`;

// The frame and temples use the head joint in the same bind space as the face.
function spectacles(character){
  const vertices=[];
  const z=[163.25,161.9,162.0,162.35][characters.indexOf(character)];
  const y=[-11.7,-10.7,-11.85,-11.15][characters.indexOf(character)];
  function tube(a,b,r){
    const len=Math.hypot(...b.map((x,i)=>x-a[i]));
    const [dx,dy,dz]=b.map((x,i)=>(x-a[i])/len);
    const k=Math.hypot(dx,dz)||1;
    const across=Math.abs(dy)>.999?[1,0,0]:[-dz/k,0,dx/k];
    const up=[dy*across[2],dz*across[0]-dx*across[2],-dy*across[0]];
    const vertex=(p,j)=>{
      const angle=j*Math.PI/4;
      const normal=across.map((v,i)=>v*Math.cos(angle)+up[i]*Math.sin(angle));
      vertices.push(...p.map((v,i)=>v+r*normal[i]),...normal,-2,0,21,0,0,0,1,0,0,0);
    };
    for(let j=0;j<8;j++){
      vertex(a,j);vertex(a,j+1);vertex(b,j);
      vertex(b,j);vertex(a,j+1);vertex(b,j+1);
    }
  }
  for(const side of [-1,1]){
    const lens=j=>[side*(3.52+2.75*Math.cos(j*Math.PI/16)),y,z+1.98*Math.sin(j*Math.PI/16)];
    for(let j=0;j<32;j++)tube(lens(j),lens(j+1),.132);
    tube([side*6.27,y,z],[side*7.5,1,z-.25],.16);
    tube([side*7.5,1,z-.25],[side*7.4,4,z-1.7],.16);
  }
  tube([-.91,y,z+.45],[.91,y,z+.45],.16);
  return new Float32Array(vertices);
}

function imageFile(path){
  return new Promise((resolve,reject)=>{
    const image=new Image();
    image.onload=()=>resolve(image);
    image.onerror=()=>reject(Error('Texture unavailable'));
    image.src=path;
  });
}
const variants=new Map();
function variant(id){
  if(!variants.has(id)){
    const base='/avatars/'+id;
    variants.set(id,Promise.all([
      fetch(base+'.mesh').then(async response=>{
        if(!response.ok)throw Error('Character unavailable');
        const data=await response.arrayBuffer(), h=new DataView(data);
        if(h.getUint32(0)!==0x4d584331)throw Error('Invalid character geometry');
        const vertices=new Float32Array(data,12,h.getUint32(4,true)*16);
        const indices=new Uint16Array(data,12+vertices.byteLength,h.getUint32(8,true));
        return {vertices,indices,count:indices.length};
      }),
      imageFile(base+'.jpg'),imageFile(base+'-normal.jpg')
    ]).catch(error=>{variants.delete(id);throw error;}));
  }
  return variants.get(id);
}

let shared;
function assets(){
  if(!shared) shared=Promise.all([
    fetch('/worker.mesh').then(async response=>{
      if(!response.ok)throw Error('Character data unavailable');
      const data=await response.arrayBuffer(), header=new DataView(data);
      if(header.getUint32(0)!==0x4d584831)throw Error('Invalid character model');
      const size=header.getUint32(4,true);
      const info=JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,size)));
      const vertices=new Float32Array(data,8+size,info.vertices*16);
      const indices=new Uint16Array(data,data.byteLength-(info.count+info.cup)*2);
      const start=vertices.byteOffset+vertices.byteLength;
      const frames=new Float32Array(data,start,(indices.byteOffset-start)/4);
      return {...info,vertices,indices,frames};
    }),
    new Promise((resolve,reject)=>{
      const image=new Image();
      image.onload=()=>resolve(image);
      image.onerror=reject;
      image.src='/materials/jersey.jpg';
    }),imageFile('/avatars/jersey-normal.jpg')
  ]).catch(error=>{shared=null;throw error;});
  return shared;
}

const headings={up:0,right:Math.PI/2,down:Math.PI,left:-Math.PI/2};
const ease=x=>x*x*(3-2*x);
function blend(out,a,b,f){
  for(let i=0;i<out.length;i+=8){
    const dot=a[i]*b[i]+a[i+1]*b[i+1]+a[i+2]*b[i+2]+a[i+3]*b[i+3];
    const k=dot<0?-f:f;
    for(let j=i;j<i+8;j++)out[j]=(1-f)*a[j]+k*b[j];
  }
}

export async function loadActors(gl,compile,rgb,refresh=()=>{}){
  const [mesh,image,normal]=await assets();
  const extension=gl.getExtension('OES_standard_derivatives')?'#extension GL_OES_standard_derivatives : enable\n':'';
  const program=compile(gl,[[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,extension+fragment]]);
  const u={};
  for(const name of ['roughMap','fullDetail','ev','viewport','origin','tilt','right','pitch','eye','scale','walk','placement','shirt','denim','complexion','joints[0]','albedo','detail','model','frameColor','build','hair','shoes','pattern']){
    u[name]=gl.getUniformLocation(program,name);
  }
  const loaded=new Map(), fetching=new Map();
  function upload(id,geometry,albedo,normal){
    const buffer=gl.createBuffer(),elements=gl.createBuffer();
    const extra=spectacles(id);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,geometry.vertices.byteLength+extra.byteLength,gl.STATIC_DRAW);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,geometry.vertices);
    gl.bufferSubData(gl.ARRAY_BUFFER,geometry.vertices.byteLength,extra);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,geometry.indices,gl.STATIC_DRAW);
    function texture(image){
      const tex=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      return tex;
    }
    gl.activeTexture(gl.TEXTURE5);
    loaded.set(id,{buffer,elements,count:geometry.count,extra:extra.length/16,
      first:geometry.vertices.length/16,color:texture(albedo),normal:texture(normal)});
    gl.activeTexture(gl.TEXTURE0);
  }
  upload('jersey',mesh,image,normal);
  function prepare(id){
    if(loaded.has(id))return Promise.resolve();
    if(!fetching.has(id)){
      fetching.set(id,variant(id).then(data=>{
        upload(id,...data);
        refresh();
      }).finally(()=>fetching.delete(id)));
    }
    return fetching.get(id);
  }
  const attribs=['position','normal','texcoord','ids','weights'].map((name,i)=>
    [gl.getAttribLocation(program,name),[3,3,2,4,4][i],[0,12,24,32,48][i]]);
  function bind(id,closeup=false){
    const model=closeup?full:loaded.get(id);
    gl.uniform1i(u.fullDetail,closeup);
    gl.bindBuffer(gl.ARRAY_BUFFER,model.buffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,model.elements);
    for(const [loc,size,offset] of attribs){
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc,size,gl.FLOAT,false,64,offset);
    }
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,model.color);
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,model.normal);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1f(u.model,characters.indexOf(id));
    return model;
  }
  let full,loading;
  function prepareCloseup(){
    if(loading||!gl.createVertexArray)return;
    loading=true;
    Promise.all(['/avatars/jersey.mesh','/avatars/jersey-rough.bin'].map(async url=>{
      const response=await fetch(url);
      if(!response.ok)throw Error('Missing close-up asset');
      return response.arrayBuffer();
    })).then(([body,rough])=>{
      if(gl.isContextLost())return;
      const header=new DataView(body),count=header.getUint32(8,true),length=header.getUint32(4,true)*16;
      if(header.getUint32(0)!==0x4d584832||body.byteLength!==12+4*(count+length)||rough.byteLength!==2048**2)
        throw Error('Invalid close-up character');
      const buffer=gl.createBuffer(),elements=gl.createBuffer(),extra=spectacles('jersey');
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,length*4+extra.byteLength,gl.STATIC_DRAW);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(body,12,length));
      gl.bufferSubData(gl.ARRAY_BUFFER,length*4,extra);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(body,12+length*4,count),gl.STATIC_DRAW);
      const map=gl.createTexture();
      gl.activeTexture(gl.TEXTURE2);
      const previous=gl.getParameter(gl.TEXTURE_BINDING_2D);
      gl.bindTexture(gl.TEXTURE_2D,map);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,2048,2048,0,gl.RED,gl.UNSIGNED_BYTE,new Uint8Array(rough));
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.bindTexture(gl.TEXTURE_2D,previous);
      gl.activeTexture(gl.TEXTURE0);
      full={...loaded.get('jersey'),buffer,elements,count,first:length/16,map};
      gl.canvas.dataset.closeup='ready';
      refresh();
    }).catch(error=>console.warn('Using compact avatar.',error));
  }
  const stride=mesh.bones*8;
  const sample=i=>mesh.frames.subarray(i*stride,(i+1)*stride);
  function pose(target,mode,time){
    const [offset,steps,seconds]=mesh.clips[mode];
    const f=Math.max(0,Math.min(1,time/seconds))*steps;
    const i=Math.min(steps-1,Math.floor(f));
    blend(target,sample(offset+i),sample(offset+i+1),f-i);
  }

  const actors=new Map();
  function update(p,now,clock,still){
    let a=actors.get(p.id);
    const coffee=p.effect?.until>clock&&p.effect.text==='☕'&&!p.moving;
    const waving=p.effect?.until>clock&&p.effect.text==='👋';
    const heading=coffee?Math.PI/2:headings[p.dir]??Math.PI;
    if(!a){
      a={name:'',prev:new Float32Array(stride),bones:new Float32Array(stride),yaw:heading,
        x:p.x,y:p.y,seat:p.seat?1:0,phase:0,last:now,offset:(p.id.charCodeAt(0)%11)*.21};
      actors.set(p.id,a);
    }
    const dt=Math.min(.12,Math.max(0,(now-a.last)/1000));
    a.last=now;
    const dx=p.x-a.x, dy=p.y-a.y, distance=Math.hypot(dx,dy);
    a.x=p.x;a.y=p.y;
    const theta=p.moving?(distance>.015?Math.atan2(dx,-dy):a.yaw):heading;
    const delta=theta-a.yaw;
    a.yaw+=Math.atan2(Math.sin(delta),Math.cos(delta))*(still?1:1-Math.exp(-dt*16));
    a.seat=still?Number(!!p.seat):Math.max(0,Math.min(1,a.seat+(p.seat?dt:-dt)*1.85));
    const cycle=(now/1000+a.offset)%4;
    let mode=p.energy<=sleepyEnergy?'tired':'idle', time=cycle;
    if(a.seat>0&&a.seat<1){
      mode='sit';time=a.seat;
    }else if(p.seat){
      mode=p.working?'typing':'rest';
    }else if(p.moving){
      mode=p.walking?'walk':'run';
      const strideLength=p.walking?43:79;
      a.phase=(a.phase+Math.min(distance,dt*(p.walking?57:155))/strideLength)%1;
      time=a.phase*mesh.clips[mode][2];
    }else if(coffee||waving){
      mode=coffee?'coffee':'wave';
      time=mesh.clips[mode][2]-(p.effect.until-clock)/1000;
    }
    if(a.name!==mode){
      a.prev.set(a.bones);
      a.changed=a.name?now:now-1000;
      a.name=mode;
    }
    pose(a.bones,mode,still?(coffee?2.7:0):time);
    const fraction=Math.min(1,(now-a.changed)/(mode==='typing'?430:185));
    if(!still&&fraction<1){
      // The cup stays on the tray while the performer turns toward it.
      const body=a.bones.subarray(0,stride-8);
      blend(body,a.prev,body,ease(fraction));
    }
    a.coffee=coffee&&time>.75;
    if(coffee){
      const f=still?1:ease(Math.min(1,Math.max(0,time/.58)));
      a.x=p.x+f*(473.79-p.x);
      a.y=p.y+f*(524.71-p.y);
    }
    return a;
  }
  function draw(players,cam,now,clock,still,skip){
    gl.useProgram(program);
    gl.uniform1f(u.ev,cam.exposure||0);
    gl.uniform2fv(u.viewport,cam.viewport);
    gl.uniform2fv(u.origin,cam.origin);
    gl.uniform2fv(u.tilt,cam.tilt);
    gl.uniform2fv(u.right,cam.right);
    gl.uniform3fv(u.eye,cam.eye);
    gl.uniform1f(u.pitch,cam.pitch);
    gl.uniform1f(u.scale,cam.scale);
    gl.uniform1i(u.walk,cam.walk);
    gl.uniform1i(u.albedo,5);
    gl.uniform1i(u.detail,7);
    // Unit 6 is the room mirror, so restore it before the shared renderer resumes.
    const hasCloseup=full&&cam.walk;
    let mirror;
    if(hasCloseup){
      gl.activeTexture(gl.TEXTURE6);
      mirror=gl.getParameter(gl.TEXTURE_BINDING_2D);
      gl.bindTexture(gl.TEXTURE_2D,full.map);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1i(u.roughMap,hasCloseup?6:7);
    let holding=false;
    for(const id of actors.keys())if(!players.some(p=>p.id===id))actors.delete(id);
    for(const p of players){
      const a=update(p,now,clock,still);
      if(p.id===skip)continue;
      if(cam.walk&&!cam.preview){
        const dx=a.x-cam.eye[0],dy=a.y-cam.eye[1];
        const depth=dx*cam.right[1]-dy*cam.right[0];
        // Two people can stand on the same interaction spot. Avoid putting
        // the camera inside the other player's face or shoulder.
        if(dx*dx+dy*dy<81||depth< -25||Math.abs(dx*cam.right[0]+dy*cam.right[1])>
          (Math.max(0,depth)+65)*cam.viewport[0]/(2*cam.scale)+26)continue;
      }
      gl.uniform4f(u.placement,a.x,a.y,Math.cos(a.yaw),Math.sin(a.yaw));
      const id=characters.includes(p.character)?p.character:'jersey';
      if(!loaded.has(id)&&!fetching.has(id))prepare(id).catch(error=>console.warn(error.message));
      const closeup=cam.walk&&!cam.compact&&id==='jersey'&&Math.hypot(cam.eye[0]-a.x,cam.eye[1]-a.y)<115;
      if(closeup)prepareCloseup();
      const model=bind(loaded.has(id)?id:'jersey',Boolean(closeup&&full));
      const tint=value=>value&&value!=='natural'?rgb(value):[-1,-1,-1];
      gl.uniform3fv(u.hair,tint(p.hair));
      gl.uniform3fv(u.shoes,tint(p.shoes));
      gl.uniform1f(u.build,p.fit==='slim'?-.105:p.fit==='broad'?.14:0);
      gl.uniform1f(u.pattern,p.pattern==='stripe'?1:p.pattern==='check'?2:0);
      gl.uniform3fv(u.shirt,rgb(p.color));
      gl.uniform3fv(u.denim,rgb(p.denim||'#313e54'));
      gl.uniform1f(u.complexion,p.complexion??1);
      gl.uniform4fv(u['joints[0]'],a.bones);
      gl.drawElements(gl.TRIANGLES,model.count,model===full?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,0);
      if(id!=='tweed'&&p.eyewear&&p.eyewear!=='none'){
        gl.uniform3fv(u.frameColor,rgb(p.eyewear==='gold'?'#d0a557':'#242729'));
        gl.drawArrays(gl.TRIANGLES,model.first,model.extra);
      }
      if(a.coffee){
        bind('jersey');
        gl.drawElements(gl.TRIANGLES,mesh.cup,gl.UNSIGNED_SHORT,mesh.count*2);
        holding=true;
      }
    }
    if(!holding&&!cam.preview){
      bind('jersey');
      gl.uniform4f(u.placement,473.79,524.71,0,1);
      gl.uniform4fv(u['joints[0]'],sample(mesh.clips.coffee[0]));
      gl.drawElements(gl.TRIANGLES,mesh.cup,gl.UNSIGNED_SHORT,mesh.count*2);
    }
    if(hasCloseup){
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D,mirror);
      gl.activeTexture(gl.TEXTURE0);
    }
    for(const [loc] of attribs)gl.disableVertexAttribArray(loc);
  }
  draw.prepare=prepare;
  return draw;
}
