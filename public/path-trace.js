// Progressive secondary lighting for the static office. Keep detailed primary
// shading, glass film, hardware and animated characters in their live passes.
const vertex=`
  varying vec2 at;
  void main(){
    at=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    gl_Position=vec4(at*2.-1.,0.,1.);
  }`;

const fragment=`
  precision highp int;
  varying vec2 at;
  uniform highp sampler2D tree,history;
  uniform int nodes,iteration,maxBounces;
  uniform vec2 resolution;
  uniform vec3 environmentLight;
  uniform vec3 eye;
  uniform vec2 right,plane;
  uniform float pitch;
  uniform vec4 leaves[6];
  uniform vec4 lamps[LIGHTS],power[LIGHTS],axisX[LIGHTS],axisY[LIGHTS];
  uint seed;
  float random01(){
    seed=seed*747796405u+2891336453u;
    uint word=((seed>>((seed>>28u)+4u))^seed)*277803737u;
    return float((word>>22u)^word)/4294967296.;
  }
  vec3 hemisphere(vec3 n){
    float a=random01()*6.2831853,r=sqrt(random01());
    vec3 t=normalize(cross(n,abs(n.z)<.9?vec3(0,0,1):vec3(1,0,0)));
    return n*sqrt(1.-r*r)+r*(t*cos(a)+cross(n,t)*sin(a));
  }
  vec4 readNode(int i){return texelFetch(tree,ivec2(i&2047,i>>11),0);}
  struct Hit { float t; vec3 n; vec3 color; float rough; float metal; float emission; };
  Hit trace(vec3 o,vec3 d,float limit,bool shadow){
    Hit hit=Hit(limit,vec3(0),vec3(0),0.,0.,0.);
    // Animated doors use the same hinge and extent as collision detection.
    for(int i=0;i<6;i++){
      vec4 leaf=leaves[i];
      vec3 n=vec3(normalize(vec2(-leaf.w,leaf.z)),0.);
      float t=dot(leaf.xy-o.xy,n.xy)/dot(n,d);
      if(t<=.025||t>=hit.t)continue;
      vec3 q=o+d*t;
      float u=dot(q.xy-leaf.xy,leaf.zw)/dot(leaf.zw,leaf.zw);
      if(u<0.||u>1.||q.z<0.||q.z>72.)continue;
      bool glass=i<5&&u>.07&&u<.93&&q.z>4.&&q.z<68.;
      if(shadow&&glass)continue;
      hit=Hit(t,faceforward(n,d,n),vec3(.04,.025,.018),glass?-1.:.4,0.,0.);
    }
    vec3 inv=1./(d+vec3(1.e-8));
    int index=0;
    for(int stepId=0;stepId<1024&&index<nodes;stepId++){
      vec4 lo=readNode(2*index),hi=readNode(2*index+1);
      vec3 a=(lo.xyz-o)*inv,b=(hi.xyz-o)*inv;
      vec3 nearT=min(a,b),farT=max(a,b);
      if(max(max(nearT.x,nearT.y),max(.02,nearT.z))>min(min(farT.x,farT.y),min(hit.t,farT.z))){
        index=int(lo.w);
        continue;
      }
      index++;
      if(hi.w<0.)continue;
      int count=int(hi.w)&7;
      int first=nodes*2+3*(int(hi.w)>>3);
      for(int i=0;i<count;i++){
        int k=first+3*i;
        vec4 v=readNode(k),w=readNode(k+1),z=readNode(k+2);
        if(shadow&&w.w<0.)continue;
        vec3 e=w.xyz-v.xyz,f=z.xyz-v.xyz,h=cross(d,f);
        float det=dot(h,e);
        if(abs(det)<.000001)continue;
        vec3 s=o-v.xyz,q=cross(s,e);
        float x=dot(s,h)/det,y=dot(q,d)/det,t=dot(q,f)/det;
        if(x<0.||y<0.||x+y>1.||t<=.025||t>=hit.t)continue;
        hit.t=t;
        if(shadow)return hit;
        vec3 n=normalize(cross(e,f));
        hit.n=faceforward(n,d,n);
        vec3 encoded=mod(floor(v.w/vec3(65536.,256.,1.)),256.)/255.;
        hit.color=encoded*encoded;
        hit.rough=w.w;
        hit.metal=mod(z.w,2.);
        hit.emission=floor(z.w*.5);
      }
    }
    return hit;
  }
  // Sample one area emitter, importance weighted by its estimated contribution.
  // Geometry and energy are in Blender metres and watts in studio.json.
  vec3 directLight(vec3 p,vec3 n){
    float sum=0.,chosen=0.;
    int id=0;
    for(int i=0;i<LIGHTS;i++){
      vec3 v=lamps[i].xyz-p;
      float r=max(1.,dot(v,v));
      float score=lamps[i].w*max(0.,dot(n,v))*max(0.,dot(power[i].xyz,-v))/(r*r);
      sum+=score;
      if(random01()*sum<score){id=i;chosen=score;}
    }
    if(chosen<=0.)return vec3(0.);
    // Balance-heuristic MIS between area sampling and a cosine-weighted
    // BSDF direction. Convert both densities to solid angle at the hit.
    vec3 a=axisX[id].xyz,b=axisY[id].xyz,centre=lamps[id].xyz-p;
    vec3 front=power[id].xyz;
    bool disk=power[id].w>0.;
    float area=length(cross(a,b))*(disk?3.14159265:4.);
    vec3 v;
    if(random01()<.5){
      vec2 point=vec2(random01(),random01())*2.-1.;
      if(disk)point=sqrt(random01())*vec2(cos(point.x*3.14159),sin(point.x*3.14159));
      v=centre+point.x*a+point.y*b;
    }else{
      vec3 direction=hemisphere(n);
      float denom=dot(front,direction);
      if(denom>=-.00001)return vec3(0.);
      float travel=dot(centre,front)/denom;
      if(travel<=0.)return vec3(0.);
      v=direction*travel;
      vec2 point=vec2(dot(v-centre,a)/dot(a,a),dot(v-centre,b)/dot(b,b));
      if(disk?dot(point,point)>1.:max(abs(point.x),abs(point.y))>1.)return vec3(0.);
    }
    float dist=length(v);
    vec3 l=v/dist;
    float sourceCos=dot(-l,front),surfaceCos=dot(n,l);
    if(min(sourceCos,surfaceCos)<=0.||dist<.25||trace(p,l,dist-.25,true).t<dist-.25)return vec3(0.);
    float pdfArea=dist*dist/(area*sourceCos);
    float pdfBSDF=surfaceCos*.318309886;
    float mis=2.*pdfBSDF/(pdfArea+pdfBSDF);
    vec3 color=vec3(axisX[id].w,axisY[id].w,1.);
    return color*(sum/chosen)*lamps[id].w*mis*286.4789/area;
  }
  void main(){
    seed=uint(gl_FragCoord.x)+uint(gl_FragCoord.y)*4096u+uint(iteration)*134217757u;
    vec2 centre=gl_FragCoord.xy/resolution;
    vec2 jitter=vec2(random01(),random01())-.5;
    vec2 q=(centre-.5+jitter/resolution)*plane;
    vec3 forward=vec3(right.y*cos(pitch),-right.x*cos(pitch),sin(pitch));
    vec3 o=eye,d=normalize(forward+vec3(right,0.)*q.x+
      vec3(-right.y*sin(pitch),right.x*sin(pitch),cos(pitch))*q.y);
    vec3 throughput=vec3(1.),sum=vec3(0.);
    float depth=0.;
    int bounces=0;
    for(int i=0;i<24;i++){
      Hit hit=trace(o,d,900.,false);
      if(hit.t>=900.){sum+=throughput*environmentLight;break;}
      o+=d*hit.t;
      if(hit.rough<0.){
        float fresnel=.04+.96*pow(1.-abs(dot(d,hit.n)),5.);
        if(random01()<fresnel)d=reflect(d,hit.n);
        else{
          vec3 inside=refract(d,hit.n,1./1.5);
          o+=inside*(.32/max(.1,abs(dot(inside,hit.n))));
          d=refract(inside,hit.n,1.5);
          throughput*=vec3(.94,.98,.99);
        }
        o+=d*.045;
        continue;
      }
      if(depth==0.)depth=dot(o-eye,forward);
      o+=hit.n*.045;
      vec3 f0=mix(vec3(.04),hit.color,hit.metal);
      vec3 fresnel=mix(f0,vec3(1.),pow(max(0.,1.+dot(d,hit.n)),5.));
      vec3 diffuse=hit.color*(1.-hit.metal)*(1.-fresnel);
      sum+=throughput*(hit.color*hit.emission+diffuse*directLight(o,hit.n));
      if(++bounces>=maxBounces)break;
      if(bounces>=3){
        float survive=clamp(max(throughput.x,max(throughput.y,throughput.z)),.12,.94);
        if(random01()>=survive)break;
        throughput/=survive;
      }
      float spec=clamp(max(fresnel.r,max(fresnel.g,fresnel.b)),.08,.92);
      vec3 scatter=hemisphere(hit.n);
      if(random01()<spec){
        // GGX half-vector sampling, with Smith masking and Schlick Fresnel.
        float alpha=max(.002,hit.rough*hit.rough);
        float phi=6.2831853*random01(),xi=random01();
        float nh=sqrt((1.-xi)/(1.+(alpha*alpha-1.)*xi));
        vec3 t=normalize(cross(hit.n,abs(hit.n.z)<.9?vec3(0,0,1):vec3(1,0,0)));
        vec3 halfVector=hit.n*nh+(t*cos(phi)+cross(hit.n,t)*sin(phi))*sqrt(max(0.,1.-nh*nh));
        float vh=-dot(d,halfVector),nv=-dot(d,hit.n);
        d=reflect(d,halfVector);
        float nl=dot(d,hit.n);
        if(min(nl,vh)<=0.)break;
        float g=4.*nl*nv/((nl+sqrt(alpha*alpha+(1.-alpha*alpha)*nl*nl))*
          (nv+sqrt(alpha*alpha+(1.-alpha*alpha)*nv*nv)));
        vec3 f=mix(f0,vec3(1.),pow(clamp(1.-vh,0.,1.),5.));
        throughput*=f*g*vh/max(.00001,spec*nv*nh);
      }else{
        d=scatter;
        throughput*=diffuse/(1.-spec);
      }
    }
    vec4 old=texelFetch(history,ivec2(gl_FragCoord.xy),0);
    gl_FragColor=mix(old,vec4(clamp(sum,0.,32.),depth),1./float(iteration+1));
  }`;

export async function createTracer(gl,compile,total,valid){
  if(!gl.getExtension('EXT_color_buffer_float'))throw Error('Floating point targets unavailable');
  const [bytes,studio]=await Promise.all([fetch('/rays.bin').then(r=>r.arrayBuffer()),fetch('/studio.json').then(r=>r.json())]);
  if(!valid())return;
  const header=new DataView(bytes),nodes=header.getUint32(4,true),count=header.getUint32(8,true);
  if(header.getUint32(0)!==0x4d585254||header.getUint32(12,true)!==total||
      bytes.byteLength!==16+nodes*32+count*48)throw Error('Incorrect ray geometry');
  const lights=studio.lights.filter(l=>l.type==='AREA');
  const program=compile(gl,[[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment.replaceAll('LIGHTS',String(lights.length))]]);
  const loc=name=>gl.getUniformLocation(program,name);
  const map=(v,k)=>[v[0]*k,-v[1]*k,v[2]*k];
  gl.useProgram(program);
  const set=(name,f)=>gl.uniform4fv(loc(name+'[0]'),new Float32Array(lights.flatMap(f)));
  set('lamps',l=>{
    const [x,y,z]=map(l.position,30);
    return [x+288,y+337,z,l.power*l.color[2]];
  });
  set('power',l=>[...map(l.direction,1),Number(['DISK','ELLIPSE'].includes(l.shape))]);
  for(const i of [0,1])set(i?'axisY':'axisX',l=>{
    const size=i&&['RECTANGLE','ELLIPSE'].includes(l.shape)?l.sizeY:l.size;
    return [...map(l.matrix.map(row=>row[i]),15*size),l.color[i]/Math.max(.001,l.color[2])];
  });
  gl.uniform3fv(loc('environmentLight'),studio.background||studio.world);
  gl.uniform1i(loc('nodes'),nodes);
  gl.uniform1i(loc('tree'),4);
  gl.uniform1i(loc('history'),5);
  function allocate(filter){
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return t;
  }
  gl.activeTexture(gl.TEXTURE4);
  const raw=new Float32Array(bytes,16);
  const padded=new Float32Array(8192*Math.ceil(raw.length/8192));
  padded.set(raw);
  const tree=allocate(gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,2048,padded.length/8192,0,gl.RGBA,gl.FLOAT,padded);
  const frame=gl.createFramebuffer();
  const targets=[allocate(gl.LINEAR),allocate(gl.LINEAR)];
  const linear32=!!gl.getExtension('OES_texture_float_linear');
  let w,h,row=0,precision;
  function sampleFrame({width,height,scale,eye,pitch,right,leaves,settings,w:outputW,h:outputH},sample){
    const manual=settings.resolution!==0;
    const ratio=Math.min(1,Math.sqrt(128000/(width*height)));
    const a=manual?outputW:Math.max(1,Math.round(width*ratio));
    const b=manual?outputH:Math.max(1,Math.round(height*ratio));
    gl.activeTexture(gl.TEXTURE4);
    const full=linear32&&settings.samples>512;
    if(w!==a||h!==b||precision!==full){
      w=a;h=b;row=0;precision=full;
      gl.canvas.dataset.tracePrecision=full?'32F':'16F';
      sampleFrame.step=[1/w,1/h];
      for(const t of targets){
        gl.bindTexture(gl.TEXTURE_2D,t);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D,0,full?gl.RGBA32F:gl.RGBA16F,w,h,0,gl.RGBA,full?gl.FLOAT:gl.HALF_FLOAT,null);
      }
    }
    gl.bindTexture(gl.TEXTURE_2D,tree);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D,targets[1-sample%2]);
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,targets[sample%2],0);
    if(row===0&&gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      throw Error('Insufficient GPU memory for path tracing');
    }
    // Submit bounded strips. A partially filled target is never composited.
    const rows=Math.min(h-row,Math.max(1,Math.floor(48000/w)));
    gl.viewport(0,row,w,rows);
    gl.useProgram(program);
    gl.uniform1i(loc('maxBounces'),settings.bounces);
    gl.uniform2f(loc('resolution'),w,h);
    gl.uniform1i(loc('iteration'),sample);
    gl.uniform3fv(loc('eye'),eye);
    gl.uniform2fv(loc('right'),right);
    gl.uniform2f(loc('plane'),width/scale,height/scale);
    gl.uniform1f(loc('pitch'),pitch);
    gl.uniform4fv(loc('leaves[0]'),new Float32Array(leaves.flatMap(({hx,hy,angle,span})=>
      [hx,hy,span*Math.cos(angle),span*Math.sin(angle)])));
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    row+=rows;
    sampleFrame.fraction=row/h;
    if(row<h)return null;
    row=0;
    return targets[sample%2];
  }
  sampleFrame.reset=()=>{row=0;sampleFrame.fraction=0;};
  sampleFrame.release=()=>{
    sampleFrame.reset();
    if(!w)return;
    for(const t of targets)gl.deleteTexture(t);
    targets[0]=gl.createTexture();
    targets[1]=gl.createTexture();
    w=h=0;
  };
  return sampleFrame;
}
