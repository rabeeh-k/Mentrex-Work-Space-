// Decode the preview and final PNGs independently of the interactive frame loop.
// A change to the static plate cancels the old request and releases its texture.
export function cyclesView(gl,report,refresh){
  let key,controller,texture,start,requested;
  function clear(){
    controller?.abort();
    controller=null;
    if(texture)gl.deleteTexture(texture);
    texture=null;
    delete gl.canvas.dataset.cycles;
    requested=false;
    key=null;
  }
  async function load(view,signal){
    const response=await fetch('/cycles',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(view),signal});
    if(!response.ok)throw Error((await response.json()).error);
    const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
    let pending='';
    while(!signal.aborted){
      const {value,done}=await reader.read();
      if(done)break;
      pending+=value;
      let split;
      while((split=pending.indexOf('\n'))!==-1){
        const packet=JSON.parse(pending.slice(0,split));
        pending=pending.slice(split+1);
        if(signal.aborted)return;
        if(packet.stage==='error')throw Error(packet.error);
        if(packet.stage==='retry')report('GPU unavailable · retrying on CPU');
        if(packet.stage==='preview')report('Cycles preview · '+packet.device);
        if(packet.current)report('Cycles · '+packet.device+' · '+packet.current+' / '+view.samples+' samples');
        if(!packet.image)continue;
        const data=Uint8Array.from(atob(packet.image),ch=>ch.charCodeAt(0));
        const bitmap=await createImageBitmap(new Blob([data],{type:'image/png'}),
          {imageOrientation:'flipY',colorSpaceConversion:'none'});
        try{
          if(signal.aborted||gl.isContextLost())return;
          const previous=gl.getParameter(gl.TEXTURE_BINDING_2D);
          texture??=gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D,texture);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
          gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
          gl.bindTexture(gl.TEXTURE_2D,previous);
          gl.canvas.dataset.cycles=packet.stage;
          const label=packet.stage==='done'?'Rendered':'Rendering';
          report(label+' · '+packet.device+' · '+view.samples+' samples'+(packet.cached?' · Cached':''));
          refresh();
        }finally{bitmap.close();}
      }
    }
  }
  return {
    clear,
    update(view,now){
      const next=JSON.stringify(view);
      if(key!==next){
        clear();
        key=next;
        start=now;
        report('Stand still to render with Cycles');
        refresh();
      }
      if(!requested&&now-start>850){
        requested=true;
        controller=new AbortController();
        const {signal}=controller;
        report('Starting Blender…');
        load(view,signal).catch(error=>{
          if(signal.aborted)return;
          report(error.message+' Pause and resume to retry.');
          console.warn('Cycles render',error.message);
        });
      }
      return texture;
    }
  };
}
