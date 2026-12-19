'use strict';
// A live view exists only for the lifetime of a single handover.
let sessionNumber=0, stream=null, player=null, frameId=0, pendingCamera=false, cameraUnavailable=false;
function stopTracks(source){
 if(source)for(const track of source.getTracks()){track.onended=null;track.stop()}
}
function releaseCamera(){
 sessionNumber++;pendingCamera=false;
 cancelAnimationFrame(frameId);frameId=0;
 stopTracks(stream);stream=null;
 if(player){player.pause();player.srcObject=null;player=null}
 const surface=document.getElementById('mirror');
 if(surface){surface.width=0;surface.height=0;surface.remove()}
}
function handover(){
 world.classList.add('watching');
 present('handover','02:20　/　值班室','交班的那个人',
 '七分钟前，他把耳机递给你，走出了值班室。<br>为什么监视器里，他还坐在你的位置上？',
 '<div class="privacy"><strong>摄像头说明 · 两种模式剧情相同</strong>默认关闭。选择实时倒影才请求摄像头，仅在本机短暂显示镜像和虚构人影。不开麦、不识别人脸、不上传、不录制。可随时关闭，离开或切到后台即停止。拒绝或不可用时播放旧录像。</div>');
 action('实时倒影<small>使用摄像头</small>',requestLive,'choice route','live');
 action('电台旧录像<small>不用摄像头</small>',()=>watchRoom(false),'choice route','tape');
 if(cameraUnavailable){
  $('live').disabled=true;
  $('live').innerHTML='实时倒影<small>本页不再请求</small>';
  $('live').style.opacity=.55;
 }
}
function dismissMonitor(){
 releaseCamera();world.classList.remove('watching');$('log').disabled=false;
 mode('发信');choices();
}
function fallback(unavailable=true){
 if(unavailable)cameraUnavailable=true;
 releaseCamera();
 watchRoom(false,true);
}
function hideCamera(){
 if(pendingCamera||stream)fallback(false);
}
function drawLive(ticket){
 if(ticket!==sessionNumber||!stream)return;
 const surface=$('mirror');
 if(!surface){releaseCamera();return}
 const g=surface.getContext('2d');
 let prev=-100;
 function render(t){
  if(sessionNumber!==ticket||!stream||!player)return;
  if(document.hidden||state!=='monitor'){hideCamera();return}
  if(t-prev>=48&&player.readyState>=2&&player.videoWidth){
   prev=t;
   const w=surface.width,h=surface.height;
   const ratio=Math.max(w/player.videoWidth,h/player.videoHeight);
   const dw=player.videoWidth*ratio,dh=player.videoHeight*ratio;
   g.setTransform(-1,0,0,1,w,0);
   g.drawImage(player,(w-dw)/2,(h-dh)/2,dw,dh);
  }
  frameId=requestAnimationFrame(render);
 }
 frameId=requestAnimationFrame(render);
}
async function requestLive(){
 if(state!=='handover'||pendingCamera||document.hidden||cameraUnavailable)return;
 if(!navigator.mediaDevices?.getUserMedia){fallback();return}
 const ticket=++sessionNumber;
 pendingCamera=true;
 $('log').disabled=true;
 present('waiting','摄像头　/　未开启','等待浏览器授权','只使用视频。可取消并直接看旧录像。');
 action('取消并看旧录像',()=>fallback(false),'minor','cancel');
 later(18000,()=>fallback(false));
 try{
  const source=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'user'},width:{ideal:640},height:{ideal:360}},audio:false});
  if(ticket!==sessionNumber||document.hidden||state!=='waiting'){
   stopTracks(source);
   if(ticket===sessionNumber)fallback(false);
   return;
  }
  stream=source;pendingCamera=false;
  if(!stream.getVideoTracks().length){fallback();return}
  for(const track of stream.getTracks())track.onended=()=>{if(ticket===sessionNumber)fallback()};
  player=document.createElement('video');player.muted=true;player.playsInline=true;
  player.srcObject=source;
  $('text').textContent='摄像头已开启 · 正在载入本机镜像。';
  $('cancel').textContent='关闭摄像头，改看旧录像';
  await player.play();
  if(ticket!==sessionNumber)return;
  if(document.hidden||state!=='waiting'){fallback(false);return}
  watchRoom(true);drawLive(ticket);
 }catch{
  if(ticket===sessionNumber)fallback();
 }
}
function watchRoom(live,fromFallback=false){
 $('log').disabled=true;
 const feed=live?'<canvas id="mirror" width="640" height="360" aria-label="仅本机显示的摄像头镜像"></canvas>':'<img alt="七分钟前的值班员仍坐在椅子上" src="room.webp">';
 present('monitor',live?'摄像头已开启　/　本机镜像':'摄像头关闭　/　电台旧录像','值班室 · 交班',
 fromFallback?'实时倒影未使用，已切换到旧录像。':live?'你戴着他的耳机。画面里只有你。':'录像停在 02:13。值班员还戴着那副耳机。',
 '<div class="monitor" id="crt">'+feed+'<div class="shade-man"></div><time id="stamp">CH 07　02:13:00</time></div><span class="sub" id="reveal">[ 椅子向后挪动的声音 ]</span>');
 if(live)action('关闭摄像头，改看旧录像',()=>fallback(false),'minor','stopCamera');
 action('关闭监视器',dismissMonitor,'minor','leave');
 sound.warn();sound.intensity=.76;
 later(1760,()=>{sound.knock(1);$('stamp').textContent='CH 07　02:20:00';$('crt').classList.add('awake')});
 later(2970,()=>{
  sound.knock(2);
  $('text').textContent='时间跳过了七分钟。椅子后面多了一个人。';
  $('reveal').textContent='“我没走。刚才出去的那个，才是你。”';
  historyLines.push('交班录像　“刚才出去的那个，才是你。”');
 });
 later(10800,dismissMonitor);
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&['monitor','waiting'].includes(state)){e.preventDefault();dismissMonitor()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideCamera()});
window.addEventListener('pagehide',hideCamera);
document.addEventListener('freeze',hideCamera);

