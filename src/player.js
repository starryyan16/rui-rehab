"use strict";
let playing=null;
const phaseNames={intro:"准备",inhale:"吸气",exhale:"呼气",contract:"收缩",hold:"保持",relax:"放松"};
function cueAt(cues,time){
  let lo=0,hi=cues.length;
  while(lo+1<hi){
    const mid=(lo+hi)>>1;
    if(cues[mid][0]<=time)lo=mid;
    else hi=mid;
  }
  return lo;
}
// A transient bookmark lets the current tab recover from an interrupted mobile page.
// It never adds a session, a completed course or an effective day to the demo ledger.
const resumeKey="rui-playback-position-v1";
function discardBookmark(){
  try{sessionStorage.removeItem(resumeKey);}catch{}
}
function validPosition(id,at){
  return Number.isFinite(at)&&at>1&&at<R.courses[id].duration-1;
}
function resumeStamp(p,id){
  return [data.seedDate,p.id,today,id,p.approval||1,p.history.length,data.signoffs.find(e=>e.uid===p.id)?.id||""].join("/");
}
function bookmarkAudio(force=false){
  if(!playing||!playing.started||playing.audio.error||playing.audio.ended||memoryOnly||locked)return;
  const {id,audio,day,stamp}=playing,at=audio.currentTime;
  if(day!==R.today()||!validPosition(id,at)||!R.allowed(me(),day)||stamp!==resumeStamp(me(),id))return;
  if(!force&&playing.lastBookmark!==undefined&&Math.abs(at-playing.lastBookmark)<15)return;
  try{
    sessionStorage.setItem(resumeKey,JSON.stringify({stamp,at}));
    playing.lastBookmark=at;
  }catch{/* An explicit exit can still save a regular session. */}
}
function resumePoint(id){
  const p=me();
  if(!R.allowed(p,today)||!p.daily.includes(id)||locked)return 0;
  if(!memoryOnly)try{
    const mark=JSON.parse(sessionStorage.getItem(resumeKey));
    if(mark?.stamp===resumeStamp(p,id)&&validPosition(id,mark.at))return mark.at;
  }catch{}
  const last=p.history.findLast(e=>e.date===today&&e.course===id);
  return last&&(last.approval||1)===(p.approval||1)&&!last.complete&&validPosition(id,last.at)?last.at:0;
}
function checkCourse(id){
  if(locked){toast(invalidData);return false;}
  if(!R.allowed(me(),R.today())||!me().daily.includes(id)||!Object.hasOwn(R.courses,id)){
    if(R.eligible(me()))toast("今天是休息日。");
    else safety();
    return false;
  }
  return true;
}
function courseDetail(id){
  if(!checkCourse(id))return;
  const c=R.courses[id],point=resumePoint(id);
  sheet("课程详情",`<div class="stack tight">
    <div class="course-name">${boxIcon(c.icon,c.color,28)}<div><h3>${c.title}</h3><small>阶段一 · 基础感知</small></div></div>
    ${kv([["本地录音",c.version],["录音时长",R.clock(c.duration)],["今日状态",R.finished(me(),today,id)?"已完成":point?"已练 "+R.clock(point):"未开始"]])}
    ${notice("本次为虚构用户已获批的方案演示。正式训练参数待专业机构提供。","blue","shield")}
    ${btn(point?"从 "+R.clock(point)+" 继续":"开始播放","play:"+id,"primary wide","play")}
    ${point?btn("从头播放","restart:"+id,"soft wide"):""}
    ${btn("上报身体不适","discomfort","subtle text-danger wide","heart")}</div>`);
}
function stopMedia(){
  if(playing){
    const player=playing;playing=null;
    discardBookmark();
    cancelAnimationFrame(player.raf);
    player.audio.pause();player.audio.removeAttribute("src");player.audio.load();
  }
  const v=$("clip");if(v)v.pause();
}
function finishAudio(complete=false){
  if(!playing)return;
  const {audio,id,started,day,approval}=playing;
  const at=audio.currentTime;
  stopMedia();
  if(!started||at<.1||day!==R.today())return;
  const r=act({type:"session",course:id,at,day,approval,ended:complete},{keep:true,silent:true});
  if(r&&complete)feedback(id);
  else if(r)toast("本次进度已保留");
}
function feedback(id){
  const c=R.courses[id],count=R.usage(me(),today);
  sheet("本次训练完成",`<div class="stack tight">
    <div class="result-mark">${icon("checkCircle",46)}</div>
    <h2 class="center">${c.title}</h2>
    <p class="center">今日已完成 ${count.done} / ${count.total} 项${count.done===count.total?"，已记为有效训练日":""}</p>
    <h3>这次练完感觉怎么样？</h3>
    <div class="form-pair">${["轻松","刚好","有点吃力"].map(feel=>btn(feel,"feedback:"+id+"|"+feel,"soft")).join("")}
      ${btn("有不适","discomfort","soft text-danger")}</div>
    ${btn("暂时跳过","close","subtle wide")}</div>`);
}
function breathFlower(){
  return `<svg class="flower" aria-hidden="true" viewBox="0 0 250 250">
    <defs><linearGradient id="bloom" x1="0" y1="0" x2=".8" y2=".95"><stop stop-color="#91e6ff" stop-opacity=".76"/><stop offset="1" stop-color="#2757eb" stop-opacity=".63"/></linearGradient></defs>
    ${Array.from({length:8},(_,i)=>`<ellipse cx="125" cy="84" rx="47" ry="68" transform="rotate(${i*45} 125 125)" fill="url(#bloom)" stroke="#fff" stroke-opacity=".18"/>`).join("")}
    </svg>`;
}
function beginAudio(id,restart=false){
  if(!checkCourse(id))return;
  const c=R.courses[id],cues=IMPORTED.cues[c.audio];
  let point=restart?0:resumePoint(id);
  sheet(c.title,`<div class="player">
    <p id="state-text" role="status">正在加载录音</p>
    <div class="bloom">${breathFlower()}<div><strong id="phase">准备</strong><span id="phase-time"></span></div></div>
    <div id="phase-caption">阶段一 · 基础感知</div>
    <audio id="audio" preload="metadata" playsinline src="${asset(c.audio+".mp3")}"></audio>
    <input aria-label="播放进度" type="range" id="scrub" min="0" step="0.1" max="${c.duration}" value="${point}">
    <div class="spread elapsed"><span id="elapsed">00:00</span><span id="total">${R.clock(c.duration)}</span></div>
    <div class="transport">${ib("后退 15 秒","seek:-15","back",31)}${ib("暂停","toggle-play","pause",31,"toggle") }${ib("快进 15 秒","seek:15","forward",31)}</div>
    <div class="form-pair">${btn("结束本次","close","soft") }${btn("身体不适","discomfort","danger","heart")}</div>
    ${btn("遇到技术问题","tech","subtle wide")}
    <p class="fine">演示支持快进，跳至结尾也计为完成。正式计时规则待机构确认。</p>
    </div>`,{cls:"playing",lead:ib("录音静音","audio-mute","volume",22),close:()=>finishAudio(false)});
  const audio=$("audio"),scrub=$("scrub");
  const player={audio,id,started:false,raf:0,idx:-1,day:today,approval:me().approval,stamp:resumeStamp(me(),id)};
  const flower=$("sheet").querySelector(".flower"),phaseTime=$("phase-time"),elapsed=$("elapsed");
  const mute=$("sheet").querySelector('[data-act="audio-mute"]');
  const reduce=()=>document.documentElement.classList.contains("fewer-effects");
  playing=player;
  player.setMuted=muted=>{
    ui.audioMuted=audio.muted=muted;
    mute.innerHTML=icon(muted?"muted":"volume",22);
    mute.title=muted?"取消录音静音":"将录音静音";
    mute.setAttribute("aria-pressed",String(muted));
    if(!audio.paused&&!audio.error)label(muted?"正在跟练 · 录音已静音":"正在跟练");
  };
  function update(){
    if(playing!==player)return;
    const time=audio.currentTime,end=isFinite(audio.duration)?audio.duration:c.duration;
    const idx=cueAt(cues,time),[start,phase,round]=cues[idx],next=cues[idx+1]?.[0]??end;
    const progress=Math.min(1,Math.max(0,(time-start)/Math.max(.01,next-start)));
    const expand=(1-Math.cos(progress*Math.PI))*.5;
    const k=phase==="intro"?.56:phase==="hold"?1:["inhale","contract"].includes(phase)?.56+.44*expand:1-.44*expand;
    if(!reduce()&&k!==player.size){flower.style.setProperty("--breathe",k.toFixed(4));player.size=k;}
    if(player.idx!==idx){
      $("phase").textContent=phaseNames[phase];
      $("phase-caption").textContent=round?"第 "+round+" / "+cues.at(-1)[2]+" 轮":c.version+" · 跟随录音节奏";
      player.idx=idx;
    }
    const left=Math.ceil(Math.max(0,next-time)),sec=Math.floor(time),tenths=Math.round(time*10);
    if(player.left!==left){phaseTime.textContent=left+" 秒";player.left=left;}
    if(player.sec!==sec||player.end!==end){
      elapsed.textContent=R.clock(time);
      scrub.setAttribute("aria-valuetext",R.clock(time)+" / "+R.clock(end));
      player.sec=sec;player.end=end;
    }
    if(player.tenths!==tenths){
      scrub.value=String(time);
      scrub.style.setProperty("--progress",time/end*100+"%");player.tenths=tenths;
    }
  }
  function tick(frame){
    player.raf=0;
    if(playing!==player||audio.paused||reduce())return;
    if(!player.last||frame-player.last>=30){update();player.last=frame;}
    player.raf=requestAnimationFrame(tick);
  }
  const on=(event,fn)=>audio.addEventListener(event,()=>{if(playing===player)fn();});
  const label=text=>{if(playing===player)$("state-text").textContent=text;};
  function transport(paused,retry=false){
    const control=$("sheet").querySelector('[data-act="toggle-play"]');
    control.setAttribute("aria-label",retry?"重试播放":paused?"继续播放":"暂停");control.title=control.getAttribute("aria-label");
    control.innerHTML=icon(paused?"play":"pause",31);
  }
  on("loadedmetadata",()=>{
    if(Number.isFinite(audio.duration)){scrub.max=String(audio.duration);$("total").textContent=R.clock(audio.duration);}
    if(point>0)audio.currentTime=point;update();
  });
  on("playing",()=>{player.started=true;label(audio.muted?"正在跟练 · 录音已静音":"正在跟练");transport(false);cancelAnimationFrame(player.raf);tick();});
  on("waiting",()=>label("正在缓冲"));
  on("pause",()=>{
    cancelAnimationFrame(player.raf);player.raf=0;
    if(!audio.error){bookmarkAudio(true);label("已暂停");transport(true);update();}
  });
  on("seeked",()=>{bookmarkAudio(true);update();});on("timeupdate",()=>{
    bookmarkAudio();update();if(!audio.paused&&!player.raf&&!reduce())tick();
  });
  on("ended",()=>finishAudio(true));
  on("error",()=>{cancelAnimationFrame(player.raf);player.raf=0;label("录音暂时不可用，请点击播放重试");transport(true,true);});
  scrub.oninput=()=>{audio.currentTime=Number(scrub.value);update();};
  player.play=()=>{
    if(!checkCourse(id))return;
    if(audio.error){
      point=audio.currentTime||point;
      label("正在重新加载录音");
      reloadMedia(audio,c.audio+".mp3");
    }
    audio.play().catch(()=>{if(playing===player&&!audio.error){label("请点击播放继续");transport(true);}});
  };
  player.setMuted(ui.audioMuted);update();player.play();
}
