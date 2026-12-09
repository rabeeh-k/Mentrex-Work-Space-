export function setupRelay(send, onError) {
  let context, moduleLoad, source, processor, silent, cameraTimer, version=0;
  let audioInFlight=0, videoInFlight=false;
  const playing=new Set(), clocks=new Map();
  const canvas=document.createElement('canvas');
  canvas.width=224;
  canvas.height=126;
  const canvasContext=canvas.getContext('2d');

  function prime() {
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio) return;
    context??=new Audio();
    context.resume().catch(()=>{});
  }

  function start(microphone, video) {
    if(cameraTimer||!context) return;
    const attempt=++version;
    cameraTimer=setInterval(()=>{
      if(videoInFlight||!video.srcObject?.getVideoTracks().some(track=>track.readyState==='live')||video.readyState<2) return;
      canvasContext.drawImage(video,0,0,canvas.width,canvas.height);
      const body=canvas.toDataURL('image/jpeg',0.48).split(',')[1];
      if(!body||body.length>18_000) return;
      videoInFlight=true;
      send('video',body).catch(()=>{}).finally(()=>{videoInFlight=false;});
    },285);
    if(!context.audioWorklet||!window.AudioWorkletNode){
      onError('This browser cannot relay audio. Try a current Chrome, Edge, Safari, or Firefox.');
      return;
    }
    moduleLoad??=context.audioWorklet.addModule('/meeting-audio-worklet.js').catch(error=>{
      moduleLoad=null;
      throw error;
    });
    moduleLoad.then(()=>{
      if(attempt!==version||microphone.readyState!=='live') return;
      source=context.createMediaStreamSource(new MediaStream([microphone]));
      processor=new AudioWorkletNode(context,'meeting-audio-packet',{channelCount:1});
      silent=context.createGain();
      silent.gain.value=0;
      processor.port.onmessage=({data})=>{
        if(audioInFlight>=2) return;
        const bytes=new Uint8Array(data);
        const body=btoa(String.fromCharCode(...bytes));
        audioInFlight++;
        send('audio',body).catch(()=>{}).finally(()=>{audioInFlight--;});
      };
      source.connect(processor).connect(silent).connect(context.destination);
    }).catch(()=>{
      if(attempt===version) onError('The browser could not start relayed audio.');
    });
  }

  function play(id,body) {
    if(!context||context.state!=='running') return;
    const message=atob(body);
    if(message.length!==3200) return;
    const buffer=context.createBuffer(1,1600,16000);
    const channel=buffer.getChannelData(0);
    for(let i=0;i<1600;i++){
      const value=message.charCodeAt(i*2)|(message.charCodeAt(i*2+1)<<8);
      channel[i]=(value>=32768?value-65536:value)/32768;
    }
    const now=context.currentTime;
    const next=clocks.get(id);
    const start=next&&next>=now&&next-now<0.28?next:now+0.10;
    clocks.set(id,start+0.10);
    const clip=context.createBufferSource();
    clip.buffer=buffer;
    clip.connect(context.destination);
    clip.onended=()=>playing.delete(clip);
    playing.add(clip);
    clip.start(start);
  }

  function stop() {
    version++;
    clearInterval(cameraTimer);
    cameraTimer=null;
    if(processor) processor.port.onmessage=null;
    source?.disconnect();
    processor?.disconnect();
    silent?.disconnect();
    source=processor=silent=null;
    for(const clip of playing) clip.stop();
    playing.clear();
    clocks.clear();
  }
  return {prime,start,play,stop};
}
