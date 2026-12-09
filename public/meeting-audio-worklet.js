class MeetingAudioPacket extends AudioWorkletProcessor {
  constructor() {
    super();
    this.packet=new Int16Array(1600);
    this.offset=0;
    this.phase=0;
    this.sum=0;
    this.samples=0;
  }

  process(inputs) {
    const input=inputs[0]?.[0];
    if(!input) return true;
    for(const sample of input){
      this.sum+=sample;
      this.samples++;
      this.phase+=16000;
      if(this.phase<sampleRate) continue;
      this.phase-=sampleRate;
      this.packet[this.offset++]=Math.round(Math.max(-1,Math.min(1,this.sum/this.samples))*32767);
      this.sum=0;
      this.samples=0;
      if(this.offset===this.packet.length){
        this.port.postMessage(this.packet.buffer,[this.packet.buffer]);
        this.packet=new Int16Array(1600);
        this.offset=0;
      }
    }
    return true;
  }
}
registerProcessor('meeting-audio-packet',MeetingAudioPacket);
