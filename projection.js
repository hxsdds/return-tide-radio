'use strict';
let stopProjection=null,tapeFrame=0;
const operatorImage=new Image();
operatorImage.src='shift.webp';
const newLayer=(w,h)=>{
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
};
function progressBetween(n,a,b){
 const x=Math.max(0,Math.min(1,(n-a)/(b-a)));return x*x*(3-2*x);
}
// All glints are part of the portrait. Mask the full portrait before compositing.
function exposure(g,t,live){
 const seen=progressBetween(t,1.4,5.8),beam=progressBetween(t,3.2,5.4)*(1-.55*progressBetween(t,6.6,9));
 const width=live?226:174;
 const left=live?165+seen*17:213+seen*20,top=live?39:13;
 if(!operatorImage.naturalWidth)return;
 g.save();
 if(!live){
  // Three window panes. Exclude the window frames, console, headphones and chair.
  g.clip(new Path2D('M216 14L268 10L268 117L216 123Z M280 9L384 3L384 117L344 122L341 145L338 145Q329 126 307 132Q293 133 290 146L279 146Z M398 1L452 0L453 102L398 111Z'));
 }
 g.globalAlpha=live?.1+.43*seen+.21*beam:.08+.37*seen+.18*beam;
 g.filter='blur('+(live?4.3-2.1*beam:3.2-1.65*beam)+'px) brightness('+(1.03+beam*.62)+')';
 g.drawImage(operatorImage,left,top,width,1.5*width);
 g.restore();
 if(!live){
  const lamp=g.createRadialGradient(368,74,0,368,74,99);
  lamp.addColorStop(0,'rgba(255,160,112,'+beam*.26+')');
  lamp.addColorStop(1,'rgba(154,50,34,0)');
  g.fillStyle=lamp;g.fillRect(271,0,192,124);
 }
}
function tapeReflection(){
 const film=$('glass'),g=film.getContext('2d'),start=time();
 let prev=-200;
 function draw(now){
  if(!film.isConnected)return;
  if(!suspended&&now-prev>80){
   prev=now;g.clearRect(0,0,640,360);
   exposure(g,(time()-start)/1000,false);
  }
  tapeFrame=requestAnimationFrame(draw);
 }
 draw(performance.now());
}
function drawLive(ticket){
 const worker=new Worker('vision/portrait.js');
 const frame=newLayer(640,360),small=newLayer(256,144),mask=newLayer(256,144),layer=newLayer(640,360);
 const capture=frame.getContext('2d'),down=small.getContext('2d'),matte=mask.getContext('2d');
 const effect=layer.getContext('2d'),pixels=matte.createImageData(256,144);
 let display,first=0,stamp=0,lost=0,slow=0,expired=false;
 let watchdog=setTimeout(fail,12000);
 function fail(){if(!expired&&ticket===sessionNumber)fallback(false)}
 stopProjection=()=>{
  expired=true;clearTimeout(watchdog);worker.terminate();cancelAnimationFrame(frameId);
  for(const c of [frame,small,mask,layer]){c.width=0;c.height=0}
  pixels.data.fill(0);
 };
 worker.onerror=e=>{e.preventDefault();fail()};
 function sample(now){
  if(expired||ticket!==sessionNumber)return;
  if(document.hidden||!player||!stream){fail();return}
  if(now-stamp<52||player.readyState<2||!player.videoWidth){frameId=requestAnimationFrame(sample);return}
  stamp=now;
  const ratio=Math.max(640/player.videoWidth,360/player.videoHeight);
  const w=player.videoWidth*ratio,h=player.videoHeight*ratio;
  capture.setTransform(-1,0,0,1,640,0);
  capture.drawImage(player,(640-w)/2,(360-h)/2,w,h);
  down.drawImage(frame,0,0,256,144);
  // Back pressure: never capture the next frame while this mask is pending.
  createImageBitmap(small).then(bitmap=>{
   if(expired){bitmap.close();return}
   worker.postMessage(bitmap,[bitmap]);
  }).catch(fail);
 }
 function compose(alpha){
  const dt=(time()-first)/1000;
  effect.clearRect(0,0,640,360);
  if(alpha){
   const rgba=pixels.data;
   // Pad the silhouette before feathering to protect hair and shoulder edges.
   for(let p=0;p<alpha.length;p++){
    rgba[4*p+3]=Math.max(alpha[p],alpha[p-2]||0,alpha[p+2]||0,alpha[p-512]||0,alpha[p+512]||0);
   }
   matte.putImageData(pixels,0,0);
   exposure(effect,dt,true);
   effect.save();effect.globalCompositeOperation='destination-out';
   effect.filter='blur(1.8px)';effect.drawImage(mask,0,0,640,360);effect.restore();
  }
  display.drawImage(frame,0,0);display.drawImage(layer,0,0);
 }
 worker.onmessage=({data})=>{
  if(expired||ticket!==sessionNumber)return;
  if(data.failed||document.hidden){fail();return}
  clearTimeout(watchdog);watchdog=setTimeout(fail,1800);
  if(data.ready){frameId=requestAnimationFrame(sample);return}
  const valid=data.w===256&&data.h===144&&data.coverage>.035&&data.coverage<.96;
  slow=performance.now()-stamp>190?slow+1:0;
  lost=valid?0:lost+1;
  if(lost>12||slow>=4){fail();return}
  if(!display&&valid){
   watchRoom(true);first=time();display=$('mirror').getContext('2d');
  }
  if(display)compose(valid?data.alpha:null);
  frameId=requestAnimationFrame(sample);
 };
}

