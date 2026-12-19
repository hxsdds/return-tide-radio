'use strict';
// A live view exists only for the lifetime of a single handover.
let sessionNumber=0, stream=null, player=null, frameId=0, pendingCamera=false, cameraUnavailable=false;
function stopTracks(source){
 if(source)for(const track of source.getTracks()){track.onended=null;track.stop()}
}
function releaseCamera(){
 sessionNumber++;pendingCamera=false;
 cancelAnimationFrame(tapeFrame);tapeFrame=0;
 if(stopProjection){stopProjection();stopProjection=null}
 cancelAnimationFrame(frameId);frameId=0;
 stopTracks(stream);stream=null;
 if(player){player.pause();player.srcObject=null;player=null}
 const surface=document.getElementById('mirror');
 if(surface){surface.width=0;surface.height=0;surface.remove()}
}
function handover(){
 world.classList.add('watching');
 present('handover','02:20　/　值班室','交班的那个人',
 '七分钟前，有人把耳机递给你，说了句“到你了”。<br>交班和接班两栏，却都是你的笔迹。',
 '<div class="privacy"><strong>摄像头说明 · 两种模式剧情相同</strong>默认关闭。选择实时倒影才请求摄像头，在本机临时分离人物和背景，叠加虚构倒影。不开麦、不识别人脸、不上传、不录制。可随时关闭，离开或切到后台即停止。拒绝或不可用时播放旧录像。</div>');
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
async function requestLive(){
 if(state!=='handover'||pendingCamera||document.hidden||cameraUnavailable)return;
 if(!navigator.mediaDevices?.getUserMedia){fallback();return}
 const ticket=++sessionNumber;
 pendingCamera=true;
 $('log').disabled=false;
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
  $('text').textContent='摄像头已开启 · 正在本机分离背景，请保持上半身入镜。';
  drawLive(ticket);
 }catch{
  if(ticket===sessionNumber)fallback();
 }
}
function watchRoom(live,fromFallback=false){
 $('log').disabled=false;
 const feed=live?'<canvas id="mirror" width="640" height="360" aria-label="仅本机显示的摄像头镜像"></canvas>':'<img alt="七分钟前的值班员仍坐在椅子上" src="room.webp"><canvas id="glass" width="640" height="360" aria-hidden="true"></canvas>';
 present('monitor',live?'摄像头已开启　/　本机镜像':'摄像头关闭　/　电台旧录像','值班室 · 交班',
 fromFallback?'摄像头已关闭，已切换到旧录像。':live?'你正对着窗。耳机里，有人也在调整呼吸。':'交班后，你一个人坐在窗前，戴上了耳机。',
 '<div class="monitor" id="crt">'+feed+'<time id="stamp">CH 07　02:13:00</time></div><span class="sub" id="reveal">[ 椅子向后挪动的声音 ]</span>');
 if(live)action('关闭摄像头，改看旧录像',()=>fallback(false),'minor','stopCamera');
 action('关闭监视器',dismissMonitor,'minor','leave');
 if(!live)tapeReflection();
 sound.intensity=.42;
 later(1650,()=>{
  sound.knock(0);$('stamp').textContent='CH 07　02:20:00';
  $('reveal').textContent='[ 时间跳过七分钟 · 左耳传来轻敲 ]';
 });
 later(3120,()=>{
  sound.warn();world.classList.add('answering','reply');$('crt').classList.add('awake');
  $('text').textContent=live?'船灯扫过玻璃。慢慢往旁边挪一点。':'船灯照亮了窗玻璃。你没动，倒影却歪了歪头。';
  $('reveal').textContent='[ 第二次呼吸，来自椅背后面 ]';
 });
 later(5350,()=>{world.classList.remove('reply');sound.knock(2)});
 later(6800,()=>{
  $('text').textContent='耳机里，七分钟后的你读出了交班簿的最后一行。';
  $('reveal').textContent='“我把耳机交给了自己。她没跟我走。”';
  historyLines.push('交班记录　“我把耳机交给了自己。她没跟我走。”');
 });
 later(13200,dismissMonitor);
}
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&['monitor','waiting'].includes(state)){e.preventDefault();dismissMonitor()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideCamera()});
window.addEventListener('pagehide',hideCamera);
document.addEventListener('freeze',hideCamera);

