'use strict';
(()=>{
 const sea=document.getElementById('weather'),scope=document.getElementById('wave');
 const water=sea.getContext('2d'),meter=scope.getContext('2d');
 const motion=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const rand=Math.random,TAU=2*Math.PI;
 let drops=Array.from({length:130},()=>[rand(),rand(),rand()*.7+.3]);
 let lines=Array.from({length:110},()=>[rand()-.5,rand(),rand(),rand()*TAU]);
 let before=0;
 function size(){
  let w=Math.min(1660,sea.clientWidth);
  sea.width=w;sea.height=w/2;
  scope.width=scope.clientWidth*2;scope.height=scope.clientHeight*2;
 }
 window.addEventListener('resize',size);size();
 function seaFrame(t){
  const w=sea.width,h=sea.height;
  water.clearRect(0,0,w,h);
  water.lineWidth=1;
  for(let i=0;i<drops.length;i++){
   let [x,y,r]=drops[i];
   x=((x-t*r*.048)%1+1)%1*w;y=(y+t*r*.55)%1*h;
   water.strokeStyle='rgba(206,238,240,'+(r*.20)+')';
   water.beginPath();water.moveTo(x,y);water.lineTo(x+r*2.4,y-r*12);water.stroke();
  }
  for(let [x,y,r,phase] of lines){
   const glow=Math.pow(.5+.5*Math.sin(phase+t*(1+r*3)),3);
   const cy=h*(.695+y*.28+Math.sin(t*1.85+phase)*.003);
   const cx=w*(.712+x*(.095+y*.12)+.006*Math.cos(phase+t*2.2));
   water.fillStyle='rgba(255,105,71,'+(.32*glow)+')';
   water.fillRect(cx,cy,w*(.003+.012*r),.7+1.3*glow);
  }
 }
 function wave(t){
  const w=scope.width,h=scope.height;
  if(!h||!w)return;
  const {signal=0,active=false,flash=false}=window.radioLevel?.()||{};
  meter.clearRect(0,0,w,h);
  const amp=flash?.99:active?.25+signal*.58:.57;
  meter.strokeStyle=flash?'#ff7666':'#89c6c6';meter.lineWidth=1.4;
  meter.beginPath();
  for(let i=0;i<=w;i+=2){
   let f=i/w;
   let a=.12+.41*Math.pow(Math.sin(f*14+t*.5),8)+.2*Math.sin(f*55-t)*Math.sin(f*66+t);
   a+=.65*Math.exp(-Math.pow((f-.39-Math.sin(t*.7)*.02)*21,2));
   a+=.38*Math.exp(-Math.pow((f-.73)*19,2));
   let x=f*320+t*5;
   let y=.52+amp*a*(.21*Math.sin(x)+.17*Math.cos(x*2.3)+.15*Math.sin(x*4.6)+.55*(rand()-.5));
   meter.lineTo(i,h*y);
  }
  meter.stroke();
 }
 function draw(now){
  if(now-before>(motion?350:42)){
   if(!motion)seaFrame(now*.001);
   wave(motion?0:now*.001);
   before=now;
  }
  requestAnimationFrame(draw);
 }
 requestAnimationFrame(draw);
})();
