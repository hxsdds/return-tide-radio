'use strict';
const $=id=>document.getElementById(id);
const world=$('world'), eventBox=$('events'), story=$('story'), journal=$('journal'), sound=soundtrack;
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const endings=[
 ['借声','你刚说完“收到”，耳机里就传来了你的声音。<br>它正在向七分钟前的白礁台求救。','回应了呼救',6],
 ['隔窗','你拔掉电源，敲击却没有停。<br>最后一下，来自你身后的玻璃。','拔掉了电源',7],
 ['归航','你用灯光送回那段节奏。渔船调转了方向。<br>七分钟后，你第一次听见自己的声音说了别的话。','用灯光送它回了岸',8]
];
const phrases=[
 '“白礁，白礁。这里是回潮号，有人在吗？”',
 '“别说话。听，船上有人在敲玻璃。”',
 '“白礁台，收到请回答。我在外面，开门。”',
 '“我就是你。现在是两点二十。千万别让它听见你的声音。”',
 '“听见了。”',
 '“白礁，白礁。这里是回潮号，有人在吗？”',
 '“原来，你的声音是这样的。”',
 '“你没说话。可是，你的心跳好大声。”',
 '“收到。灯灭了，我看见岸了。”',
 '“你在听吗？”'
];
let state='intro', freq=964, target=916, attempt=0, muted=false, distance=0, locked=false;
let taps=[], expected=[], returned=[], hints=false, signal=0, lastTick=-100, historyLines=[];
let previous=-1, collected=[], loopUnlocked=false, near=false, picked=-1, started=false;
const storage='return-tide-radio-v1';
try{
 const saved=JSON.parse(localStorage.getItem(storage));
 if(saved&&endings[saved.last]){previous=saved.last;collected=saved.seen.filter(i=>endings[i])}
}catch{}
const jobs=new Set();
let suspended=false, pauseAt=0, pausedTime=0;
function time(){return (suspended?pauseAt:performance.now())-pausedTime}
function arm(job){
 if(suspended)return;
 job.id=setTimeout(()=>{jobs.delete(job);job.run()},Math.max(0,job.at-time()));
}
function later(ms,run){const job={at:time()+ms,run};jobs.add(job);arm(job);return job}
function cancel(job){if(job){clearTimeout(job.id);jobs.delete(job)}}
function resetTimers(){for(const job of jobs)cancel(job)}
function pause(){
 sound.view(document.hidden,journal.open);
 const value=journal.open||document.hidden;
 if(suspended===value)return;
 suspended=value;
 if(suspended){
  pauseAt=performance.now();for(const j of jobs)clearTimeout(j.id);
 }else{
  pausedTime+=performance.now()-pauseAt;for(const j of jobs)arm(j);
 }

}
document.addEventListener('visibilitychange',pause);
function action(label,handler,style='minor',id=''){
 const button=document.createElement('button');button.className=style;button.innerHTML=label;
 if(id)button.id=id;
 button.onclick=()=>{sound.press();handler()};$('actions').append(button);return button;
}
function present(phase,label,title,lines,extra=''){
 resetTimers();state=phase;world.classList.remove('answering','reply');
 $('log').classList.remove('active');
 const movable=phase==='tuning'||phase==='intro';
 $('receiver').classList.toggle('locked',!movable);
 $('tune').disabled=!movable;
 $('minus').disabled=$('plus').disabled=!movable;
 $('dial').tabIndex=movable?0:-1;
 $('dial').setAttribute('aria-disabled',String(!movable));
 $('mark').style.display=phase==='tuning'&&(target===916||hints)?'block':'none';
 eventBox.innerHTML='<div class="kicker"><b></b>'+label+'</div><h2>'+title+'</h2><p id="text">'+lines+'</p>'+extra+'<div class="row actions" id="actions"></div>';
 eventBox.hidden=false;
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)eventBox.animate([{opacity:.5,translate:'0 5px'},{opacity:1,translate:'0 0'}],{duration:340,easing:'ease-out'});
}
function caption(i){
 $('text').textContent=phrases[i];sound.speech(i);
 if(!historyLines.includes(phrases[i]))historyLines.push(phrases[i]);
}
function mode(str,clock){$('status').textContent=str;if(clock)$('clock').textContent=clock}
function logged(){
 if(stream||pendingCamera)hideCamera();
 $('forget').classList.toggle('complete',collected.length===3);
 const prev=previous>=0?'上一次，你'+endings[previous][2]+'。':'值夜员签名栏里，已经有了你的笔迹。';
 const rule='船铃分两组报频。起点是 100 MHz，第一组报个位，第二组报小数第一位。';
 const reply='遇到模仿人声的信号，不要开口。把自己的节拍用船灯送回去。';
 journal.querySelector('article').innerHTML='<h3>02:13　值班记录</h3>'+prev+'<h3>白礁台操作规程</h3><div>将下方刻度拖至 91.6 MHz，停留片刻即可接入。也可用旋钮、加减键或方向键微调。</div><div>'+rule+'</div>'+
 (previous>=0?'<div><strong>背页的铅笔字</strong><br>'+reply+'</div>':'')+
 (historyLines.length?'<h3>监听抄录</h3>'+historyLines.map(l=>'<div>'+l+'</div>').join(''):'')+
 '<h3>已收录结局　'+collected.length+' / 3</h3>'+endings.map((v,i)=>'<div>0'+(i+1)+'　'+(collected.includes(i)?v[0]:'未收录')+'</div>').join('');
 journal.showModal();journal.scrollTop=0;pause();
}
$('log').onclick=logged;
$('forget').onclick=()=>$('erase').showModal();
$('keep').onclick=()=>$('erase').close();
$('confirmErase').onclick=()=>{
 try{
  localStorage.removeItem(storage);
 }catch{
  if(collected.length){$('eraseBody').textContent='暂时无法访问本机存档。进度已保留，请取消后重试。';return}
 }
 resetTimers();releaseCamera();sound.reset();
 collected=[];previous=picked=-1;
 loopUnlocked=near=started=hints=dragging=false;
 historyLines=[];taps=[];returned=[];expected=[];bellJobs=[];
 origin=dwell=null;distance=attempt=signal=0;target=916;lastTick=-100;
 world.className='';state='intro';mode('待机','02:13');
 eventBox.hidden=true;eventBox.replaceChildren();$('intro').hidden=false;
 $('log').classList.remove('active');$('log').disabled=false;
 $('receiver').classList.remove('locked');$('mark').style.display='none';
 range.disabled=$('minus').disabled=$('plus').disabled=false;
 dial.tabIndex=0;dial.setAttribute('aria-disabled','false');tuneTo(964,false);
 journal.querySelector('article').replaceChildren();
 $('erase').close();journal.close('erased');$('start').focus({preventScroll:true});window.scrollTo(0,0);
};
$('back').onclick=$('close').onclick=()=>journal.close();
journal.addEventListener('click',e=>{if(e.target===journal&&e.clientX<journal.getBoundingClientRect().left||e.target===journal&&e.clientX>journal.getBoundingClientRect().right)journal.close()});
journal.addEventListener('close',()=>{
 if(journal.returnValue==='erased'){journal.returnValue='';pause();return}
 near=true;world.classList.add('near');
 if(previous>=0)loopUnlocked=true;
 pause();
 if(state==='choice')choices();
 if(state==='tuning'&&target===1032)showHint(1);
});
$('sound').onclick=()=>{
 muted=!muted;sound.mute(muted);
 try{sessionStorage.setItem(storage+'-mute',muted?'1':'0')}catch{}
 $('sound').innerHTML=icon(muted?'mute':'volume')+'<span>'+(muted?'已静音':'声音开')+'</span>';
 $('sound').setAttribute('aria-pressed',String(!muted));
};
if(!document.fullscreenEnabled)$('screen').hidden=true;
$('screen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}};
const track=$('scale'), range=$('tune'), dial=$('dial');
for(let i=0;i<=100;i++){
 const el=document.createElement('div');
 el.className='tick'+(i%10===0?' major':i%5===0?' mid':'');
 el.style.left=i+'%';
 if(i%10===0)el.innerHTML='<span>'+(88+i/5)+'</span>';
 $('ticks').append(el);
}
let dwell,dragging=false;
function tuneTo(val,fromHand=true){
 if(state!=='tuning'&&state!=='intro')return;
 const n=Math.min(1080,Math.max(880,Math.round(val))), change=freq!==n;
 freq=n;range.value=n;
 const mhz=(n/10).toFixed(1);
 $('freq').textContent=mhz;
 range.setAttribute('aria-valuetext',mhz+' MHz');
 dial.setAttribute('aria-valuenow',mhz);
 track.style.setProperty('--pos',((n-880)/2)+'%');
 dial.style.setProperty('--angle',(n-980)*1.45+'deg');
 if(change&&fromHand&&time()-lastTick>52){sound.tick();lastTick=time()}
 if(state!=='tuning')return;
 distance=Math.abs(n-target);
 signal=Math.exp(-distance/12);
 sound.signal(signal);
 const direction=n>target?'向左调低':'向右调高';
 $('needle').style.opacity=1;
 $('direction').textContent=distance<=1?'正在锁定…':distance<8?'快了，'+direction:direction;
 $('meter').querySelectorAll('span').forEach((x,i)=>x.classList.toggle('on',i<Math.ceil(signal*22)));
 cancel(dwell);
 if(distance<=1&&!dragging)dwell=later(530,lock);
}
range.oninput=e=>tuneTo(+e.target.value);
$('minus').onclick=()=>tuneTo(freq-1);
$('plus').onclick=()=>tuneTo(freq+1);
document.addEventListener('keydown',e=>{
 if(journal.open||!['intro','tuning'].includes(state)||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)||e.target===range)return;
 e.preventDefault();tuneTo(freq+(['ArrowLeft','ArrowDown'].includes(e.key)?-1:1));
});
let origin;
function drag(e){
 if(!dragging||!origin)return;
 tuneTo(origin.f+((e.clientX-origin.x)-(e.clientY-origin.y))*.68);
}
dial.onpointerdown=e=>{
 if(!['tuning','intro'].includes(state))return;
 dial.setPointerCapture(e.pointerId);dragging=true;origin={x:e.clientX,y:e.clientY,f:freq};cancel(dwell);
};
dial.onpointermove=drag;
range.onpointerdown=()=>{dragging=true;cancel(dwell)};
function drop(){
 if(!dragging)return;
 dragging=false;origin=null;tuneTo(freq);
}
window.addEventListener('pointerup',drop);
window.addEventListener('pointercancel',drop);
function showHint(level){
 if(state!=='tuning'||target!==1032)return;
 $('hint').textContent=level===1?'从 100 MHz 起，三声是个位，两声是小数。':'将频率调到 103.2 MHz，停住指针。';
 if(level===2){hints=true;$('mark').style.display='block'}
}
function tuner(next){
 sound.stop();target=next;hints=false;attempt=0;
 const first=target===916;
 mode('搜台',first?'02:13':'02:18');
 const prev=previous<0?'海面传来一声很长的汽笛。':'“上一次，你'+endings[previous][2]+'。”';
 present('tuning',first?'01　/　遇险频道':'03　/　船铃报频',first?'找到求救信号':'找到第二个频率',
 first?prev+'<br>拖动下方刻度，对准 <strong>91.6 MHz</strong> 后松手。':'船铃响了两组。<strong>三声，停顿，两声。</strong><br>打开航海日志，查出频率，再调到那个位置。',
 '<div id="meter" aria-hidden="true">'+('<span></span>'.repeat(22))+'</div><div class="tiny">信号强度　 /　 <span id="direction"></span></div><div id="hint"></div>');
 $('mark').style.left=(target-880)/2+'%';
 tuneTo(freq,false);
 if(first){
  sound.prepare(0);sound.prepare(1);
  later(11500,()=>{if(state==='tuning')action('对准 91.6 MHz',()=>tuneTo(916))});
 }else{
  $('log').classList.add('active');
  historyLines.push('船铃　叮叮叮　／　叮叮');
  action(icon('book')+'查日志',logged);
  action('再听一次',bells,'plain');
  action('提示',()=>{showHint(++attempt>1?2:1)},'plain');
  sound.prepare(2);sound.prepare(3);sound.prepare(4);
  later(15500,()=>{showHint(2);action('自动调谐',()=>tuneTo(target),'plain')});
 }
}
function lock(){
 if(state!=='tuning')return;
 tuneTo(target,false);signal=1;mode('锁定');sound.found();
 if(target===916){
  present('voice','91.6 MHz　/　02:13','回潮号呼叫白礁',phrases[0],'<div class="sub">[ 男声 · 断断续续的电流声 ]</div>');
  caption(0);sound.intensity=.35;
  action('跳过通话',record,'plain');
  later(7200,()=>caption(1));later(12800,record);
 }else{
  present('warning','103.2 MHz　/　发信时间 02:20','门外的女声',phrases[2],'<div class="sub">[ 右耳附近 · 有水滴落 ]</div>');
  caption(2);sound.intensity=.85;
  action('继续收听',warning,'plain');
  later(9850,warning);
 }
}
function pattern(){
 return '<div class="rhythm" aria-hidden="true">'+Array.from({length:9},()=>'<span></span>').join('')+'</div>';
}
function displayBeat(i,reply=false){
 const bars=eventBox.querySelectorAll('.rhythm span');if(!bars[i])return;
 bars[i].className='beat';
 world.classList.add('reply');
 later(94,()=>{world.classList.remove('reply');bars[i].className='faint'});
 if(reply)$('listener').textContent='回声　'+(i+1)+' / '+taps.length;
}
function record(){
 sound.stop();taps=[];signal=.32;mode('录入','02:15');
 present('record','02　/　无声呼叫','敲一段暗号','别用人声。按自己的节奏敲 <strong>3 至 9 下</strong>。<br>长短停顿都可以，记住你的节拍。',
 pattern()+'<button class="primary" id="tap">'+icon('play')+'敲击玻璃</button><div id="feedback">点击、轻触或按空格 · 最长 6 秒</div>');
 world.classList.add('answering');
 const send=action('发送暗号 '+icon('arr'),sendRhythm,'minor','send');
 send.disabled=true;send.style.opacity=.4;
 action('重敲',record,'plain');
 $('tap').onpointerdown=e=>{if(e.button===0){e.preventDefault();tap()}};
 $('tap').onclick=e=>{if(e.detail===0)tap()};
}
// Capture the user's own intervals against the pausable score clock.
function tap(){
 if(state!=='record'||suspended||taps.length>=9||$('tap').disabled)return;
 const now=time();
 if(!taps.length){
  later(6000,()=>{
   if(taps.length<3){record();$('feedback').textContent='时间到了，请再敲至少 3 下。';return}
   $('tap').disabled=true;$('feedback').textContent='已录好，发送或重敲。';
  })
 }
 if(taps.length&&now-taps.at(-1)<60)return;
 taps.push(now);sound.knock((taps.length-1)%3);displayBeat(taps.length-1);
 const n=taps.length;
 $('feedback').textContent='已敲 '+n+' 下　·　'+(n<3?'再敲 '+(3-n)+' 下':n<9?'可以继续或发送':'录制完成');
 if(n>=3){$('send').disabled=false;$('send').style.opacity=1}
 if(n===9)$('tap').disabled=true;
}
document.addEventListener('keydown',e=>{
 if(e.code==='Space'&&state==='record'&&!journal.open&&![...$('actions').querySelectorAll('button'),...document.querySelectorAll('nav button')].includes(e.target)){
  e.preventDefault();if(!e.repeat)tap();
 }
});
function sendRhythm(){
 if(taps.length<3)return;
 expected=taps.map(t=>t-taps[0]);returned=[];
 present('echo','02:16　/　等待回波','海上没有回答','船灯熄了一瞬。<br>远处传来玻璃震动的声音。',pattern()+'<div id="listener">等待信号</div>');
 mode('回波','02:16');world.classList.add('answering');signal=.1;
 later(1750,()=>{eventBox.querySelector('h2').textContent='海面敲了回来';$('text').innerHTML='[ 海上 · 一模一样的节奏 ]<br>可船上明明没有人。';signal=.98});
 expected.forEach((t,i)=>later(2230+t,()=>{
  returned.push(time());sound.knock(i%3);displayBeat(i,true);
 }));
 later(3500+expected.at(-1),()=>{
  historyLines.push('海上原样敲回了你的 '+taps.length+' 下暗号。');
  tuner(1032);bells();
 });
}
let bellJobs=[];
function bells(){
 if(state!=='tuning'||target!==1032)return;
 bellJobs.forEach(cancel);bellJobs=[];
 [0,360,720,1670,2030].forEach((n,i)=>bellJobs.push(later(n,()=>{
   sound.light(i<3?1:2);world.classList.add('reply','answering');
   later(130,()=>world.classList.remove('reply'));
 })));
}
function warning(){
 present('warning','103.2 MHz　/　发信时间 02:20','另一个你',phrases[3],'<div class="sub">[ 男声 · 越来越近 ]</div>');
 mode('异常','02:19');sound.intensity=1;caption(3);
 action('听清最后一句',approach,'plain');
 later(9900,approach);
}
function approach(){
 sound.stop();sound.warn();signal=.03;
 present('approach','距离　/　0 m','信号就在这里','[ 呼吸声从左耳移到右耳 ]<br>两点二十。门缝里涌进了海水。');
 $('log').disabled=true;
 later(2400,()=>{sound.quiet(true);world.classList.add('silent')});
 later(3490,()=>{world.classList.remove('silent');world.classList.add('jump');sound.scare()});
 later(4830,()=>{
  world.classList.remove('jump');sound.quiet(false);sound.intensity=.69;signal=.54;
  $('log').disabled=false;historyLines.push(phrases[4]);mode('交班','02:20');handover();
 });
}
function choices(){
 present('choice','04　/　最后一次呼叫','你要回答吗？','“听见了。”<br>话筒里传来你自己的呼吸声。');
 action('回应呼救',()=>ending(0),'choice');
 action('拔掉电源',()=>ending(1),'choice');
 if(loopUnlocked)action('灯光回信',returnLight,'choice');
 else if(previous>=0){$('log').classList.add('active');action('翻看背页',logged,'plain')}
}
function returnLight(){
 present('lamp','02:20　/　无声应答','把它送回去','你关掉话筒，按下了信号灯。<br>海雾里，有人跟着你一起数。',pattern());
 world.classList.add('answering');
 expected.forEach((t,i)=>later(t+300,()=>{sound.light(i%3);displayBeat(i)}));
 later(expected.at(-1)+1350,()=>ending(2));
}
function ending(i){
 picked=i;sound.stop();mode('离线');sound.quiet(true);signal=0;
 present('credits','白礁海岸电台　/　02:20','值班结束','信号已断开。海面恢复了平静。','<div class="sub">回 潮　 ·　 完</div>');
 world.classList.add('ending');
 later(4630,()=>{
  world.classList.remove('ending');sound.quiet(false);signal=1;
  sound.found();mode('来电','02:13');
  present('again','91.6 MHz　/　02:13','电台又响了',i===0?phrases[5]:i===1?phrases[9]:phrases[8]);
  freq=916;range.value=freq;$('freq').textContent='91.6';track.style.setProperty('--pos','18%');dial.style.setProperty('--angle','-92.8deg');
  dial.setAttribute('aria-valuenow','91.6');range.setAttribute('aria-valuetext','91.6 MHz');
  sound.intensity=i===2?0:1;
  if(i===2)sound.finish();
  caption(i===0?5:i===1?9:8);
  if(i===1){later(1200,()=>sound.knock(2));later(1780,()=>sound.knock(2))}
  later(i===0?8120:i===1?2780:5400,()=>finale(i));
 });
}
function finale(i){
 previous=i;
 if(!collected.includes(i))collected.push(i);
 try{localStorage.setItem(storage,JSON.stringify({last:i,seen:collected}))}catch{}
 world.classList.add('end',i===2?'light':'far');
 const e=endings[i];
 present('end','结局 0'+(i+1)+'　/　'+collected.length+' OF 3',e[0],e[1],'<div class="sub">'+phrases[e[3]]+'</div>');
 if(i!==2)sound.speech(e[3]);
 sound.intensity=.12;signal=.2;
 action(icon('redo')+'再次值班',begin,'primary');
 action('航海日志',logged,'plain');
}
function begin(){
 const replay=started;started=true;
 if(replay){near=false;loopUnlocked=false;world.classList.remove('end','light','far','near');freq=964}
 world.classList.add('playing');$('intro').hidden=true;
 historyLines=[];sound.start();sound.press();sound.quiet(false);sound.intensity=.18;tuner(916);
}
$('start').onclick=begin;
try{if(sessionStorage.getItem(storage+'-mute')==='1')$('sound').click()}catch{}
tuneTo(964,false);
window.radioLevel=()=>({signal,active:state!=='intro',flash:world.classList.contains('reply')});

