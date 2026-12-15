import * as THREE from './three.js';

// World units per repeat, contrast, normal strength, colour variation and
// average sRGB. Keep the tints chosen for the furniture in Blender.
const finishes={
  oak_veneer_01:[46.2,.56,.95,.32,166,130,91],
  wood_table_001:[49.5,.28,.64,.12,62,25,10],
  brown_leather:[14.1,.56,.65,.1,80,45,17],
  rectangular_parquet:[115.2,.61,.68,.33,119,91,49],
};

function readRanges(data,total){
  const view=new DataView(data);
  if(view.getUint32(0)!==0x4d585031)throw Error('Invalid Blender material stream');
  const size=view.getUint32(4,true);
  const ranges=JSON.parse(new TextDecoder().decode(new Uint8Array(data,8,size)));
  let offset=8+size,vertices=0;
  for(const range of ranges){
    if(range.start!==vertices||range.count%3||range.count<=0)throw Error('Invalid surface range');
    if(range.native){
      range.uv=new Uint16Array(data,offset,3*range.count);
      offset+=range.uv.byteLength;
    }
    vertices+=range.count;
  }
  if(offset!==data.byteLength||vertices!==total)throw Error('Office mesh and materials do not match');
  return ranges;
}

async function binary(name){
  const response=await fetch('/'+name+'.bin');
  if(!response.ok)throw Error('Missing '+name);
  return response.arrayBuffer();
}

function texture(data,w,h,format=THREE.RGBFormat,mips=false){
  const map=new THREE.DataTexture(data,w,h,format);
  if(format===THREE.RGBFormat)map.internalFormat='RGB8';
  map.generateMipmaps=mips;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=mips?THREE.LinearMipmapLinearFilter:THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

async function studio(triangles){
  const [params,gi,noise,hdr,view]=await Promise.all(
    ['principled','lightmap','procedural','radiance','view'].map(binary));
  const header=new DataView(gi),size=header.getUint32(4,true);
  if(header.getUint32(0)!==0x4d584749||header.getUint32(8,true)!==triangles||
    gi.byteLength!==12+12*triangles+size*size*3||noise.byteLength!==size*size*3||
    params.byteLength!==12288+13*triangles||hdr.byteLength!==1024*2048*3||view.byteLength!==48**3*4)
    throw Error('Mismatched Blender lighting assets');
  const palette=new THREE.DataTexture(new Float32Array(params,0,3072),3,256,THREE.RGBAFormat,THREE.FloatType);
  palette.needsUpdate=true;
  return {
    indices:new Uint8Array(params,12288,triangles),
    projected:new Uint16Array(params.slice(12288+triangles)),
    uv:new Uint16Array(gi,12,6*triangles),
    maps:{palette,irradiance:texture(new Uint8Array(gi,12+12*triangles),size,size),
      procedural:texture(new Uint8Array(noise),size,size),
      radiance:texture(new Uint8Array(hdr),1024,2048,THREE.RGBFormat,true),
      viewLut:texture(new Uint8Array(view),48,48*48,THREE.RGBAFormat)},
  };
}

export async function createRoom(gl,state,mesh,shaders,refresh){
  const [data,lighting]=await Promise.all([binary('surfaces'),studio(mesh.length/30)]);
  const ranges=readRanges(data,mesh.length/10);
  if(!refresh())return;
  state.viewTransform=lighting.maps.viewLut.image.data;
  const renderer=new THREE.WebGLRenderer({canvas:gl.canvas,context:gl,alpha:true,antialias:true});
  renderer.autoClear=false;
  renderer.resetState();
  const camera=new THREE.PerspectiveCamera();
  camera.up.set(0,0,1);
  const scene=new THREE.Scene();
  const target=new THREE.WebGLRenderTarget(1,1);
  const mirror=new THREE.ExternalTexture(state.reflection?.mirror);
  const shared={...lighting.maps,ev:0,
    shadows:new THREE.ExternalTexture(state.textures[0]),ambient:new THREE.ExternalTexture(state.ambient),
    mirror,environment:new THREE.ExternalTexture(state.environment),
    desktop:new THREE.ExternalTexture(state.textures[12]),feet:new Float32Array(8).fill(-100),
    eye:new THREE.Vector3(),hinge:new THREE.Vector4(0,0,1,0),pixels:new THREE.Vector2(),
    model:true,walk:true,shadowPass:false,glazing:false,reflection:false,rotor:0,fidelity:2,probesReady:false,
  };
  for(const [key,value] of Object.entries(shared))shared[key]={value};
  const packed=new Int16Array(mesh.buffer,mesh.byteOffset,mesh.byteLength/2);
  const jobs=[],swatches=[];
  const filter=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  for(const {name,start,count,native,uv} of ranges){
    const settings=native?[-1,1,1,0,255,255,255]:finishes[name];
    const surface=new THREE.Vector4(0,0,0,0);
    const average=new THREE.Vector3(1,1,1);
    const uniforms={...shared,surface:{value:surface},average:{value:average},
      baseMap:{value:null},finishMap:{value:null},metalMap:{value:null},hasMetal:{value:false},
      sourceMaps:{value:false},sourceRoughness:{value:null}};
    const material=new THREE.RawShaderMaterial({
      name:name||'Fittings',glslVersion:THREE.GLSL3,defines:{ROOM:1},
      vertexShader:shaders[0],fragmentShader:shaders[1],side:THREE.DoubleSide,uniforms,
    });
    // Spatially sorted vertex batches keep out-of-view furniture off the GPU.
    for(let first=0;first<count;first+=9216){
      const length=Math.min(9216,count-first);
      const position=new Float32Array(3*length),color=new Uint8Array(4*length);
      for(let i=0;i<length;i++){
        const k=(start+first+i)*5;
        position[i*3]=packed[k]/32;
        position[i*3+1]=-packed[k+1]/32;
        position[i*3+2]=packed[k+2]/32;
        for(let j=0;j<4;j++)color[4*i+j]=mesh[k*2+6+j];
      }
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.BufferAttribute(position,3));
      geometry.setAttribute('color',new THREE.BufferAttribute(color,4,true));
      if(native)geometry.setAttribute('surfaceUV',new THREE.BufferAttribute(uv.subarray(3*first,3*(first+length)),3,true));
      else material.defaultAttributeValues={surfaceUV:[0,0,0]};
      const index=start+first;
      const ids=new Uint8Array(length);
      for(let i=0;i<length;i+=3)ids.fill(lighting.indices[(index+i)/3],i,i+3);
      geometry.setAttribute('shaderId',new THREE.BufferAttribute(ids,1));
      geometry.setAttribute('bakedUV',new THREE.BufferAttribute(lighting.uv.subarray(index*2,(index+length)*2),2,true));
      geometry.setAttribute('boxUV',new THREE.Float16BufferAttribute(lighting.projected.subarray(index*2,(index+length)*2),2));
      geometry.computeBoundingSphere();
      geometry.boundingSphere.radius+=7;
      scene.add(new THREE.Mesh(geometry,material));
    }
    if(!settings)continue;
    jobs.push(async()=>{
      const maps=await Promise.all(['','-finish'].map(async suffix=>{
        const image=new Image();
        image.src='/pbr/'+name+suffix+'.jpg';
        await image.decode();
        const texture=new THREE.Texture(image);
        if(!suffix)texture.colorSpace=THREE.SRGBColorSpace;
        texture.anisotropy=suffix?Math.min(2,filter):filter;
        texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
        texture.minFilter=THREE.LinearMipmapLinearFilter;
        texture.needsUpdate=true;
        return texture;
      }));
      if(/^(book_.*_cover|coffee-machine_|toilet_)/.test(name)){
        const metal=new Uint8Array(await binary('pbr/'+name+'-metal'));
        const {width,height}=maps[0].image;
        if(metal.length!==width*height)throw Error('Invalid metallic map');
        uniforms.metalMap.value=texture(metal,width,height,THREE.RedFormat,true);
        uniforms.hasMetal.value=true;
      }
      if(!native)swatches.push({name,maps,uniforms});
      uniforms.baseMap.value=maps[0];
      uniforms.finishMap.value=maps[1];
      surface.fromArray(settings);
      average.fromArray(settings,4).multiplyScalar(1/255);
      refresh();
    });
  }

  // Limit concurrent decodes. Keep the low-bandwidth mesh visible during loading.
  let failed=false;
  async function load(){
    while(jobs.length){
      try{await jobs.shift()();}
      catch(error){failed=true;console.warn('Using baked material colour.',error);}
    }
  }
  let ready=false,requested='original',revision=0;
  async function setTextures(size){
    if(!ready||requested===size)return;
    requested=size;
    const ticket=++revision;
    state.textureStatus(size==='original'?'':'Loading '+size.toUpperCase()+' scans…');
    try{
      for(const swatch of swatches){
        const {name,maps,uniforms}=swatch;
        const originals=size==='original'?maps:[];
        if(size!=='original'){
          if(renderer.capabilities.maxTextureSize<parseInt(size)*1024)throw Error('Texture size exceeds GPU limit');
          for(const role of ['Diffuse','nor_gl','Rough']){
            const image=new Image();
            image.src='/source/'+size+'/'+name+'-'+role+'.jpg';
            await image.decode();
            if(revision!==ticket)return;
            const map=new THREE.Texture(image);
            if(role==='Diffuse')map.colorSpace=THREE.SRGBColorSpace;
            map.wrapS=map.wrapT=THREE.RepeatWrapping;
            map.anisotropy=filter;
            map.needsUpdate=true;
            originals.push(map);
          }
        }
        if(!refresh())return;
        for(const old of swatch.large||[])old.dispose();
        swatch.large=size==='original'?null:originals;
        uniforms.sourceMaps.value=!!swatch.large;
        uniforms.baseMap.value=originals[0];
        uniforms.finishMap.value=originals[1];
        uniforms.sourceRoughness.value=originals[2]||null;
      }
      state.textureStatus(size==='original'?'':size.toUpperCase()+' scans ready');
      gl.canvas.dataset.scans=size;
    }catch(error){
      if(ticket!==revision)return;
      await setTextures('original');
      state.textureStatus('Source maps unavailable. Using 2K.');
      console.warn(error);
    }
  }
  Promise.all([load(),load(),load()]).then(()=>{
    if(refresh()){
      gl.canvas.dataset.surfaces=failed?'partial':'ready';
      ready=true;
      setTextures(state.settings.textures);
    }
  });

  const drawRoom=({width,height,eye,right,pitch,focal,feet,rotor,quality,reflection},frame,w,h)=>{
    shared.mirror.value=reflection?null:mirror;
    shared.reflection.value=reflection;
    const [x,y,z]=eye;
    camera.position.set(x,-y,z);
    camera.lookAt(x+right[1]*Math.cos(pitch),-y+right[0]*Math.cos(pitch),z+Math.sin(pitch));
    camera.aspect=width/height;
    camera.fov=Math.atan(height/(2*focal))*360/Math.PI;
    // The dynamic actor and door passes share this exact depth projection.
    camera.near=1.6/2.002;
    camera.far=800;
    camera.updateProjectionMatrix();
    shared.ev.value=state.exposure||0;
    shared.eye.value.fromArray(eye);
    shared.pixels.value.set(w,h);
    shared.feet.value=feet;
    shared.rotor.value=rotor;
    shared.fidelity.value=quality;
    shared.probesReady.value=!!state.probesReady;
    renderer.resetState();
    target.viewport.set(0,0,w,h);
    renderer.setRenderTargetFramebuffer(target,frame);
    renderer.setRenderTarget(target);
    renderer.render(scene,camera);
    renderer.resetState();
  };
  drawRoom.setTextures=setTextures;
  return drawRoom;
}
