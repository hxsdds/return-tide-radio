'use strict';
const soundtrack = (() => {
  let ctx, master, bed, radio, hiss, wind, choral, lfo, impulse, noise, running = false, enabled = true;
  let clip, timer, intensity=0, focus=0;
  let journalBus, tone, reading=false, away=false, voiceFade=0, voiceLevel=.55;
  function mixJournal(){
    if(!ctx||!journalBus)return;
    // Keep the oscillators and the sea loop on their own continuous clock.
    volume(journalBus,reading?.62:1,reading?.15:.22);
    tone.frequency.setTargetAtTime(reading?1050:Math.min(18500,ctx.sampleRate*.45),ctx.currentTime,reading?.13:.23);
  }
  function fadeVoice(){
    cancelAnimationFrame(voiceFade);
    if(!clip||clip.ended)return;
    const voice=clip, from=voice.volume, to=reading?0:voiceLevel;
    if(away){voice.pause();return}
    if(!reading&&voice.paused)voice.play().catch(()=>{});
    const start=performance.now();
    const step=now=>{
      if(clip!==voice)return;
      const k=Math.min(1,Math.max(0,(now-start)/140));
      voice.volume=from+(to-from)*k;
      if(k<1)voiceFade=requestAnimationFrame(step);
      else if(reading)voice.pause();
    };
    voiceFade=requestAnimationFrame(step);
  }
  const samples=new Map();
  function volume(input,v,time=.08){
    if(!input)return;
    input.gain.setTargetAtTime(v,ctx.currentTime,time);
  }
  function gain(to,v=1){
    const g=ctx.createGain();g.gain.value=v;g.connect(to);return g;
  }
  function pan(to,side){
    if(!ctx.createStereoPanner)return to;
    const p=ctx.createStereoPanner();p.pan.value=side;p.connect(to);return p;
  }
  function drone(freq,to,v,side=0){
    const o=ctx.createOscillator();o.frequency.value=freq;o.connect(gain(pan(to,side),v));o.start();return o;
  }
  function filtered(to,type,f,q){
    const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.connect(to);return b;
  }
  function ocean(to,type,f,q,vol,side){
    const loop=ctx.createBufferSource();loop.buffer=noise;loop.loop=true;
    const level=gain(pan(to,side),vol);
    loop.connect(filtered(level,type,f,q));loop.start(0,Math.random()*3);return level;
  }
  function note(hz,endHz,sec,amp,side=0,offset=0,attack=.015,type='sine',to=master){
    if(!ctx)return;
    const time=ctx.currentTime+offset;
    const g=gain(pan(to,side),0);
    const o=ctx.createOscillator();o.frequency.value=hz;o.type=type;
    o.frequency.exponentialRampToValueAtTime(endHz,time+sec);
    g.gain.setValueAtTime(.00001,time);
    g.gain.exponentialRampToValueAtTime(amp,time+attack);
    g.gain.exponentialRampToValueAtTime(.00001,time+sec);
    o.connect(g);o.start(time);o.stop(time+sec+.04);
  }
  function breath(hz,endHz,time,amp,side,offset=0,q=1.5,to=master){
    if(!ctx)return;
    const start=ctx.currentTime+offset;
    const level=gain(pan(to,side),0),src=ctx.createBufferSource();
    src.buffer=noise;
    const band=filtered(level,'bandpass',hz,q);
    band.frequency.exponentialRampToValueAtTime(endHz,start+time);
    level.gain.setValueAtTime(.00001,start);
    level.gain.linearRampToValueAtTime(amp,start+Math.min(.06,time*.13));
    level.gain.exponentialRampToValueAtTime(.00001,start+time);
    src.connect(band);src.start(start);src.stop(start+time+.02);
  }
  function pulse(){
    if(!ctx||!running)return;
    const s=ctx.currentTime;
    wind.gain.setTargetAtTime(.18+.11*Math.sin(s*.68),s,.7);
    choral.gain.setTargetAtTime(.5+.29*Math.sin(s*.43),s,.5);
    lfo.frequency.setTargetAtTime(111+1.7*Math.cos(s*.81),s,.42);
    if(intensity>0){
      note(81,39,.68,.18*intensity,-.18,0,.04,'sine',bed);
      note(69,35,.48,.11*intensity,.17,.23,.05,'sine',bed);
    }
    if(Math.random()<.17){
      const side=Math.random()>.5?.79:-.84;
      breath(940,330,2.9,.15,side,0,2,bed);
      note(652,641,3.4,.021,side,.1,.63,'sine',bed);
      note(932,884,4,.012,side,.32,.87,'sine',bed);
    }
    timer=setTimeout(pulse,1450-540*intensity);
  }
  function start(){
    running=true;
    if(!enabled)return;
    if(ctx){ctx.resume().catch(()=>{});return}
    try{
      ctx=new (window.AudioContext||window.webkitAudioContext)();
      const limit=ctx.createDynamicsCompressor();limit.threshold.value=-17;limit.ratio.value=8;limit.attack.value=.004;limit.release.value=.22;limit.connect(ctx.destination);
      master=gain(limit,0);volume(master,.56,.17);
      tone=filtered(master,'lowpass',Math.min(18500,ctx.sampleRate*.45),.32);
      journalBus=gain(tone,1);mixJournal();
      bed=gain(journalBus,.75);radio=gain(bed,.9);choral=gain(bed,.3);
      noise=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
      const samples=noise.getChannelData(0);
      for(let k=0;k<samples.length;k++)samples[k]=Math.random()*2-1;
      wind=ocean(bed,'lowpass',610,.9,.25,-.21);
      ocean(bed,'lowpass',2050,.5,.038,.55);
      hiss=ocean(radio,'bandpass',2200,1.3,.14,0);
      drone(50.9,bed,.083,-.2);drone(51.34,bed,.085,.23);
      drone(76.5,choral,.11,-.55);drone(102.3,choral,.09,.52);
      lfo=drone(111,choral,.068,.23);
      drone(156.3,choral,.029,-.77);drone(154.1,choral,.028,.68);
      drone(417,choral,.012,.82);
      pulse();
      note(125,91,4,.22,-.54,.12,.55,'triangle',bed);
      note(184,175,5,.085,.56,.32,.6,'sine',bed);
    }catch(e){ctx=null}
  }
  function mute(val){
    enabled=!val;
    if(clip)clip.muted=val;
    if(enabled&&running)start();
    volume(master,enabled?.56:0,.018);
  }
  function prepare(i){
    if(!samples.has(i)){
      const a=new Audio('rx'+i+'.mp3');a.preload='auto';samples.set(i,a);
    }
    return samples.get(i);
  }
  function stop(){
    cancelAnimationFrame(voiceFade);
    if(clip){clip.pause();clip.currentTime=0;clip=null}
  }
  function speech(i){
    stop();clip=prepare(i);clip.muted=!enabled;
    voiceLevel=i===4?.42:.55;clip.volume=voiceLevel;
    clip.play().catch(()=>{});
  }
  function signal(strength){
    focus=strength;
    volume(hiss,.018+.147*(1-strength));
  }
  function knock(n){
    const side=[-.77,.14,.83][n];
    note(239,114,.26,.29,side,0,.005,'triangle');
    note(482,335,.11,.16,side,0,.004);
    note(903,880,.48,.047,side,.007,.004);
    breath(1800,610,.17,.31,side);
    note(181,153,.23,.074,-side,.105,.005);
  }
  return {
    start,mute,prepare,stop,speech,signal,knock,
    reset(){
      running=false;clearTimeout(timer);stop();
      if(ctx)ctx.close().catch(()=>{});
      ctx=master=bed=radio=hiss=wind=choral=lfo=noise=journalBus=tone=null;
      intensity=focus=0;reading=away=false;
    },
    set intensity(x){intensity=x},
    tick(){note(1410,1050,.046,.048,0,0,.003,'triangle')},
    press(){breath(2390,630,.19,.2,0);note(265,105,.17,.18,0,0,.004,'triangle')},
    found(){signal(1);note(650,650,.2,.071);note(975,975,.33,.051,0,.16)},
    miss(){note(162,123,.34,.13,0,0,.017,'triangle');note(141,99,.4,.1,.12,.15)},
    warn(){breath(720,290,2,.3,-.87);breath(1380,442,2.1,.32,.85,.41);note(68,49,2.2,.25,0,0,.34)},
    quiet(on){volume(bed,on?0:.78,on?.025:.6)},
    scare(){
      note(178,32,1.6,.36,0,0,.024,'triangle');
      for(let k=0;k<5;k++)note(486+75*k,116+51*k,.65+k*.13,.063,k%2?-.67:.68,0,.042,'triangle');
      breath(3250,130,.88,.35,-.57);
      breath(2680,650,1.1,.27,.72,.06);
      speech(4);
    },
    light(n){note([440,554,660][n], [440,554,660][n],.37,.14,(n-1)*.6);note(880,871,.21,.04)},
    finish(){for(const [j,f] of [196,293.66,369.99,440].entries())note(f,f*.992,4,.093,(j-1)*.3,j*.53,.43)},
    view(hidden,open){
      if(away===hidden&&reading===open)return;
      const visibilityChanged=away!==hidden;
      away=hidden;reading=open;
      if(ctx&&visibilityChanged){
        if(hidden)ctx.suspend().catch(()=>{});
        else ctx.resume().catch(()=>{});
      }
      mixJournal();fadeVoice();
    }
  }
})();
