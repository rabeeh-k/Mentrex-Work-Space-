import { setupRelay } from './meeting-relay.js';

const $=id=>document.getElementById(id);
const panel=$('meeting');
const voice=$('meeting-voice');
const mute=$('meeting-mute');
const camera=$('meeting-camera');
const lock=$('meeting-lock');
const end=$('huddle-end');
const title=$('meeting-title');
const summary=$('meeting-summary');
const error=$('meeting-error');
const mediaLayer=$('meeting-media');

export function setupMeeting(action, sound) {
  let self=null, partner=null, room={lockOwner:null,occupants:0,members:[]};
  let microphone=null, cameraTrack=null, callId=null, iceServers=[];
  let joining=false, changingCamera=false, changingLock=false, generation=0;
  const peers=new Map(), earlySignals=[];
  const cameraTops=new Map();
  const localPreview=document.createElement('video');
  localPreview.autoplay=localPreview.playsInline=localPreview.muted=true;
  localPreview.setAttribute('aria-label','Your camera');
  mediaLayer.append(localPreview);

  const relay=setupRelay((kind,body)=>{
    const targets=[...peers.values()].filter(peer=>peer.relayed).map(({member})=>({id:member.id,callId:member.callId}));
    if(!callId||!targets.length) return Promise.resolve();
    return action('meeting-relay',{kind,body,targets,callId});
  },message=>{error.textContent=message;});

  function render() {
    panel.hidden=!self;
    if(!self) return;
    const live=Boolean(callId);
    const connected=[...peers.values()].some(peer=>peer.relayed?peer.receivedAudio:peer.connection.connectionState==='connected');
    const relaying=[...peers.values()].some(peer=>peer.relayed);
    const failed=[...peers.values()].some(peer=>!peer.relayed&&peer.connection.connectionState==='failed');
    const subtitle=live
      ? connected?'Voice connected':relaying?'Connecting through the server…':failed?'Connection failed. Leave and rejoin voice.':peers.size?'Connecting voice…':'Waiting for someone to join voice…'
      : room.occupants>1?'Someone is here. Join voice when ready.':'You’re the first one here.';
    const label=partner&&!live?'Join voice when ready.':room.lockOwner?'Locked · '+subtitle:subtitle;
    title.textContent=partner?'Huddle with '+partner.peerName:'Meeting room';
    lock.hidden=Boolean(partner);
    end.hidden=!partner||live;
    if(summary.textContent!==label) summary.textContent=label;
    voice.disabled=joining;
    voice.textContent=live?'Leave voice':joining?'Joining…':'Join voice';
    mute.hidden=camera.hidden=!live;
    mute.textContent=microphone?.enabled?'Mute mic':'Unmute mic';
    mute.setAttribute('aria-pressed',String(microphone?.enabled===false));
    camera.disabled=changingCamera;
    camera.textContent=cameraTrack?'Turn camera off':'Turn camera on';
    camera.setAttribute('aria-pressed',String(Boolean(cameraTrack)));
    lock.disabled=changingLock||Boolean(room.lockOwner&&room.lockOwner!==self);
    lock.textContent=room.lockOwner?'Unlock room':'Lock room';
  }

  function removePeer(id) {
    const peer=peers.get(id);
    if(!peer) return;
    peers.delete(id);
    clearTimeout(peer.relayTimer);
    peer.connection.close();
    peer.relayImage?.remove();
    if(![...peers.values()].some(other=>other.relayed)) relay.stop();
    peer.video.srcObject=null;
    peer.video.remove();
    peer.audio.srcObject=null;
    peer.audio.remove();
  }

  function resetMedia() {
    generation++;
    callId=null;
    earlySignals.length=0;
    relay.stop();
    for(const id of peers.keys()) removePeer(id);
    microphone?.stop();
    cameraTrack?.stop();
    microphone=cameraTrack=null;
    localPreview.srcObject=null;
    localPreview.style.visibility='hidden';
    render();
  }

  function send(peer, signal) {
    return action('meeting-signal',{target:peer.member.id,targetCall:peer.member.callId,signal});
  }

  async function attachTracks(connection) {
    await Promise.all(connection.getTransceivers().map(transceiver=>{
      transceiver.direction='sendrecv';
      const track=transceiver.receiver.track.kind==='audio'?microphone:cameraTrack;
      return transceiver.sender.replaceTrack(track);
    }));
  }

  function startRelay(peer, notify) {
    if(!callId||!microphone||peer.relayed||peers.get(peer.member.id)!==peer) return;
    peer.relayed=true;
    clearTimeout(peer.relayTimer);
    peer.video.srcObject=null;
    peer.audio.srcObject=null;
    peer.video.style.visibility='hidden';
    peer.connection.close();
    peer.relayImage=document.createElement('img');
    peer.relayImage.alt=peer.member.name+' camera';
    mediaLayer.append(peer.relayImage);
    if(notify) send(peer,{type:'relay'}).catch(()=>{});
    relay.start(microphone,localPreview);
    render();
  }

  function receivedRelay(message) {
    if(!callId||message.targetCall!==callId) return;
    const member=room.members.find(person=>person.id===message.sender&&person.callId===message.senderCall);
    if(!member) return;
    const peer=newPeer(member);
    startRelay(peer,false);
    if(message.kind==='audio'){
      const first=!peer.receivedAudio;
      peer.receivedAudio=true;
      relay.play(peer.member.id,message.body);
      if(first) render();
    }else if(message.kind==='video'&&member.video&&peer.relayImage){
      peer.relayImage.src='data:image/jpeg;base64,'+message.body;
      peer.relayFrameAt=performance.now();
    }
  }

  function newPeer(member) {
    if(peers.has(member.id)) return peers.get(member.id);
    const connection=new RTCPeerConnection({iceServers});
    const video=document.createElement('video');
    video.autoplay=video.playsInline=video.muted=true;
    video.setAttribute('aria-label',member.name+' camera');
    const audio=document.createElement('audio');
    audio.autoplay=true;
    mediaLayer.append(video,audio);
    const peer={member,connection,video,audio,candidates:[],work:Promise.resolve()};
    peers.set(member.id,peer);
    peer.relayTimer=setTimeout(()=>{
      if(connection.connectionState!=='connected') startRelay(peer,true);
    },8500);
    connection.addEventListener('track',event=>{
      if(peer.relayed) return;
      const element=event.track.kind==='audio'?audio:video;
      element.srcObject=new MediaStream([event.track]);
      element.play().catch(()=>{
        if(element===audio) error.textContent='Audio playback was blocked. Leave and rejoin voice to try again.';
      });
    });
    connection.addEventListener('icecandidate',event=>{
      if(!peer.relayed&&event.candidate&&peers.get(member.id)===peer){
        send(peer,{type:'ice',candidate:event.candidate.toJSON()}).catch(()=>{});
      }
    });
    connection.addEventListener('connectionstatechange',()=>{
      if(peer.relayed) return;
      if(connection.connectionState==='failed'){
        startRelay(peer,true);
      }else if(connection.connectionState==='connected'){
        clearTimeout(peer.relayTimer);
      }else if(connection.connectionState==='disconnected'){
        clearTimeout(peer.relayTimer);
        peer.relayTimer=setTimeout(()=>{
          if(connection.connectionState!=='connected') startRelay(peer,true);
        },4500);
      }
      render();
    });
    return peer;
  }

  function queue(peer, operation) {
    peer.work=peer.work.then(async()=>{
      if(!peer.relayed&&peers.get(peer.member.id)===peer) await operation();
    }).catch(()=>{
      if(!peer.relayed&&peers.get(peer.member.id)===peer) startRelay(peer,true);
    });
  }

  function reconcile() {
    if(!callId) return;
    const members=room.members.filter(member=>member.id!==self);
    for(const [id,peer] of peers){
      if(!members.some(member=>member.id===id&&member.callId===peer.member.callId)) removePeer(id);
    }
    for(const member of members){
      if(peers.has(member.id)) continue;
      const peer=newPeer(member);
      if(self>member.id) continue;
      queue(peer,async()=>{
        const {connection}=peer;
        for(const kind of ['audio','video']) connection.addTransceiver(kind,{direction:'sendrecv'});
        await attachTracks(connection);
        await connection.setLocalDescription();
        await send(peer,connection.localDescription.toJSON());
      });
    }
  }

  function signal(message) {
    if(!callId){
      if(joining&&earlySignals.length<120) earlySignals.push(message);
      return;
    }
    if(message.targetCall!==callId) return;
    const member=room.members.find(member=>member.id===message.sender&&member.callId===message.senderCall);
    if(!member) return;
    const peer=newPeer(member);
    if(message.signal.type==='relay'){
      startRelay(peer,false);
      return;
    }
    queue(peer,async()=>{
      const {connection}=peer;
      if(message.signal.type==='ice'){
        if(connection.remoteDescription) await connection.addIceCandidate(message.signal.candidate);
        else peer.candidates.push(message.signal.candidate);
        return;
      }
      await connection.setRemoteDescription(message.signal);
      for(const candidate of peer.candidates.splice(0)) await connection.addIceCandidate(candidate);
      if(message.signal.type==='offer'){
        await attachTracks(connection);
        await connection.setLocalDescription();
        await send(peer,connection.localDescription.toJSON());
      }
    });
  }

  voice.addEventListener('click',async()=>{
    error.textContent='';
    if(callId){
      resetMedia();
      await action('meeting-media',{mode:'leave'}).catch(failure=>{error.textContent=failure.message;});
      return;
    }
    if(!self||joining) return;
    if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){
      error.textContent='Voice requires HTTPS and a browser with microphone support.';
      return;
    }
    relay.prime();
    joining=true;
    render();
    const attempt=generation;
    try{
      const media=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
      if(generation!==attempt||!self){media.getTracks().forEach(track=>track.stop());return;}
      [microphone]=media.getAudioTracks();
      const response=await action('meeting-media',{mode:'join'});
      if(generation!==attempt||!self) return;
      callId=response.callId;
      iceServers=response.iceServers;
      reconcile();
      for(const message of earlySignals.splice(0)) signal(message);
      sound('join');
    }catch(failure){
      if(generation===attempt){
        resetMedia();
        error.textContent=failure.name==='NotAllowedError'?'Allow microphone access to join voice.':failure.message||'Could not open your microphone.';
      }
    }finally{
      joining=false;
      render();
    }
  });

  mute.addEventListener('click',()=>{
    if(!microphone) return;
    microphone.enabled=!microphone.enabled;
    render();
  });

  camera.addEventListener('click',async()=>{
    if(!callId||changingCamera) return;
    changingCamera=true;
    error.textContent='';
    render();
    const attempt=generation;
    const requestedCall=callId;
    let next=null;
    try{
      if(!cameraTrack){
        const media=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640,max:640},height:{ideal:360},frameRate:{ideal:20,max:30}},audio:false});
        [next]=media.getVideoTracks();
      }
      if(generation!==attempt||!callId){next?.stop();return;}
      const previous=cameraTrack;
      cameraTrack=next;
      previous?.stop();
      await Promise.all([...peers.values()].filter(peer=>!peer.relayed).map(({connection})=>{
        const transceiver=connection.getTransceivers().find(item=>item.receiver.track.kind==='video');
        return transceiver?.sender.replaceTrack(cameraTrack);
      }));
      if(generation!==attempt) return;
      localPreview.srcObject=next?new MediaStream([next]):null;
      if(next) localPreview.play().catch(()=>{});
      else localPreview.style.visibility='hidden';
      await action('meeting-media',{mode:'camera',enabled:Boolean(next),callId:requestedCall});
    }catch(failure){
      next?.stop();
      cameraTrack?.stop();
      cameraTrack=null;
      localPreview.srcObject=null;
      localPreview.style.visibility='hidden';
      if(generation===attempt){
        action('meeting-media',{mode:'camera',enabled:false,callId:requestedCall}).catch(()=>{});
        error.textContent=failure.name==='NotAllowedError'?'Allow camera access to turn on video.':failure.message;
      }
    }finally{
      changingCamera=false;
      render();
    }
  });

  end.addEventListener('click',async()=>{
    try{await action('meeting-media',{mode:'end'});}
    catch(failure){error.textContent=failure.message;}
  });
  lock.addEventListener('click',async()=>{
    if(!self||changingLock) return;
    changingLock=true;
    error.textContent='';
    render();
    try{await action('meeting-lock',{locked:!room.lockOwner});}
    catch(failure){error.textContent=failure.message;}
    finally{changingLock=false;render();}
  });

  function placeCameras(view, sprites) {
    cameraTops.clear();
    if(!cameraTrack&&!peers.size) return cameraTops;
    const {width,height,scale,x,y}=view;
    const cardWidth=Math.round(Math.max(84,Math.min(140,width*0.14)));
    const cardHeight=Math.round(cardWidth*9/16);
    const cameras=[[self,localPreview,Boolean(cameraTrack),false]];
    const placed=[];
    for(const member of room.members){
      const peer=peers.get(member.id);
      if(peer?.relayImage){
        cameras.push([member.id,peer.relayImage,member.video&&performance.now()-peer.relayFrameAt<1400,true]);
      }else if(peer){
        cameras.push([member.id,peer.video,member.video,false]);
      }
    }
    for(const [id,video,enabled,image] of cameras){
      const avatar=sprites.get(id);
      const track=video.srcObject?.getVideoTracks()[0];
      const ready=enabled&&(image?video.complete&&video.naturalWidth>0:
        track?.readyState==='live'&&!track.muted&&video.readyState>=2&&video.videoWidth>0);
      const anchorX=avatar?x+avatar.x*scale:0;
      const anchorY=avatar?y+(avatar.y-41)*scale:0;
      if(!avatar||!ready||anchorX<0||anchorX>width||anchorY<0||anchorY>height){
        video.style.visibility='hidden';
        continue;
      }
      const left=Math.round(Math.max(8,Math.min(width-cardWidth-8,anchorX-cardWidth/2)));
      let top=anchorY-cardHeight-8;
      for(const other of placed){
        if(left<other.right&&left+cardWidth>other.left&&top<other.bottom&&top+cardHeight>other.top){
          top=other.top-cardHeight-7;
        }
      }
      top=Math.round(Math.max(8,top));
      placed.push({left,right:left+cardWidth,top,bottom:top+cardHeight});
      video.style.width=cardWidth+'px';
      video.style.height=cardHeight+'px';
      video.style.transform='translate('+left+'px, '+top+'px)';
      video.style.visibility='visible';
      cameraTops.set(id,top);
    }
    return cameraTops;
  }

  return {
    placeCameras,
    enter(playerId,nextPartner=null) {
      if(playerId===self&&nextPartner?.peerId===partner?.peerId) return;
      self=playerId;
      partner=nextPartner;
      error.textContent='';
      resetMedia();
    },
    update(next) {
      if(Boolean(room.lockOwner)!==Boolean(next.lockOwner)&&self) sound('lock');
      room=next;
      reconcile();
      render();
    },
    signal,
    receivedRelay,
    get locked(){return Boolean(room.lockOwner);},
  };
}
