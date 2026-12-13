"use strict";
const sessionKey="rui-pair-context-v1"+(paired?"-"+paired:"");
function restoreContext(){
  try{
    const pref=JSON.parse(sessionStorage.getItem(sessionKey)||"{}");
    if(Object.hasOwn(staffMembers,pref.role))ui.role=pref.role;
    if(R.profile(data,pref.uid))ui.uid=pref.uid;
    ui.compact=pref.compact===true;
  }catch{/* The website also runs without session storage. */}
}
function rememberContext(){
  try{sessionStorage.setItem(sessionKey,JSON.stringify({role:ui.role,uid:ui.uid,compact:ui.compact}));}catch{}
}
function render(fresh=false){
  if(!me())ui.uid="u-a";
  const [key,label,,draw]=activeEntry();
  ui.tab=key;
  document.title=(key==="module"?moduleById(ui.legacy).name:label)+" · rui "+(ui.patient?"用户端":"管理端");
  $("shell").className=(ui.patient?"patient ":"staff ")+(ui.compact?"compact":"");
  $("shell").classList.toggle("paired",!!paired);
  $("rail").innerHTML=rail();
  $("toolbar").innerHTML=toolbar();
  $("dock").innerHTML=dock();
  $("storage-warning").hidden=!locked&&!memoryOnly;
  $("storage-warning").textContent=locked?invalidData:memoryOnly?memoryMessage:"";
  const page=$("page"),top=page.scrollTop;
  const focus=!fresh&&page.contains(document.activeElement)&&document.activeElement.matches("input[type=search]")?document.activeElement:null;
  page.dataset.page=ui.tab;
  page.innerHTML=`<div class="page-in">${draw()}</div>`;
  if(key==="module")mountModule();
  if(fresh){page.scrollTop=0;if(!$("sheet").open)page.focus({preventScroll:true});}
  else{
    page.scrollTop=top;
    if(focus?.id&&$(focus.id)){
      $(focus.id).focus({preventScroll:true});$(focus.id).setSelectionRange(focus.selectionStart,focus.selectionEnd);
    }
  }
  rememberContext();
}
function route(){
  return "#"+(ui.patient?"user":"admin")+"/"+ui.tab+(ui.tab==="module"?"/"+encodeURIComponent(ui.legacy)+(ui.moduleVisit?"/"+ui.moduleVisit:""):"");
}
function navigate(tab,patient=ui.patient,{keep=false,write=true}={}){
  if($("sheet").open)hideSheet();
  ui.patient=paired?isClientPane:patient;
  ui.tab=sections().some(([key])=>key===tab)?tab:startTab();
  if(ui.tab==="module"&&!moduleById(ui.legacy))ui.tab="apps";
  if(!keep){
    ui.filters.search="";ui.filters.status="";ui.dates.bookings="";
    ui.filters.review="";ui.filters.type="";ui.filters.users="";ui.filters.library="";ui.libraryType="全部";
    ui.recordMonth=today.slice(0,7);
    if(ui.tab==="home")ui.dates.agenda=today;
    if(ui.tab==="schedule")ui.dates.schedule=today;
  }
  const hash=route();
  if(location.hash!==hash){
    try{history[write?"pushState":"replaceState"](null,"",hash);}
    catch{location.hash=hash;}
  }
  render(true);
}
function restoreRoute(){
  let [where,tab,id,visitId]=location.hash.slice(1).split("/");
  if(tab==="module"){
    try{ui.legacy=decodeURIComponent(id||"");}catch{ui.legacy="";}
    ui.moduleVisit=visitForModule(ui.legacy,visitId);
    if(landingRoutes[ui.legacy])tab=landingRoutes[ui.legacy];
  }
  navigate(tab,where==="user",{write:false});
}
function chooseIdentity(id){
  if($("sheet").open)hideSheet();
  if(Object.hasOwn(staffMembers,id)){
    ui.role=id;navigate("home",false);
  }else if(R.profile(data,id)){
    ui.uid=id;navigate("today",true);
  }
}
function bookFilter(arg){
  ui.filters.search="";ui.filters.status=arg==="pending"?"pending":arg==="arrived"?"已到店":"active";
  ui.dates.bookings=arg==="pending"?"":arg==="agenda"?ui.dates.agenda:today;
  navigate("appointments",false,{keep:true});
}
function reviewFilter(arg){
  if(ui.role==="desk"){
    if(arg!=="tech")return;
    return sheet("技术反馈",techList().map(r=>row("tech-view:"+r.id,R.profile(data,r.uid).name,r.reason,"headphones")).join("")||empty("没有待处理的技术反馈"));
  }
  ui.filters.review=arg==="all"?"":arg;
  navigate("reviews",false,{keep:true});
}
function walk(item){
  if(item==="booking"||item==="training"){
    chooseIdentity("u-a");
    if(item==="booking")return bookSheet();
    if(R.allowed(me(),today))return courseDetail("breath");
    return safety();
  }
  if(item==="campaign"){chooseIdentity("u-d");navigate("visits",true);document.querySelector(".activity")?.scrollIntoView({block:"center"});return;}
  chooseIdentity("admin");
  if(item==="post")return navigate("library");
  if(item==="review"){
    navigate("reviews");
    if(R.profile(data,"u-c").pause)reviewDetail("u-c");
  }
  if(item==="store")navigate("apps");
}
function handle(cmd){
  const cut=cmd.indexOf(":"),code=cut<0?cmd:cmd.slice(0,cut),arg=cut<0?"":cmd.slice(cut+1);
  if(paired&&["cross-admin","cross-user","cross-review","as-patient"].includes(code))return relay(code,arg);
  switch(code){
    case "close":return hideSheet();
    case "nav":return navigate(arg);
    case "mode":{
      const patient=arg==="user";
      if(patient!==ui.patient)navigate(patient?"today":"home",patient);
      return;
    }
    case "compact":ui.compact=!ui.compact;$("shell").classList.toggle("compact",ui.compact);
      $("rail").innerHTML=rail();rememberContext();$("rail").querySelector("[data-act=compact]")?.focus();return;
    case "more":return showMore();
    case "account":return account();
    case "identity":case "as-patient":return chooseIdentity(arg);
    case "about":return about();
    case "display":return displaySettings();
    case "offline-pair":if(STANDALONE&&typeof openStandalonePair==="function")openStandalonePair();return;
    case "walkthrough":return walkthrough();
    case "walk":return walk(arg);
    case "reset":return resetSheet();
    case "search":return globalSearch();
    case "notifications":return notifications();
    case "message":{
      const m=messageList().find(note=>note.id===arg);
      if(m){
        if(!data.read.includes(arg))act({type:"read",ids:[arg]},{silent:true,keep:true,update:false});
        $("toolbar").innerHTML=toolbar();
        return handle(m.cmd);
      }
      return notifications();
    }
    case "mark-read":if(act({type:"read",ids:messageList().map(m=>m.id)}))notifications();return;
    case "tasks":return showTasks();
    case "module":return openModule(arg);
    case "checkout-visit":return openModule("0:收银开单",arg);
    case "order-visit":return openModule("0:订单管理",arg);
    case "refresh-module":return mountModule();
    case "trend-range":return trendPicker();
    case "trend-detail":return showTrend();
    case "trend":ui.trend=Number(arg);hideSheet();return render();
    case "today":ui.dates.agenda=today;return render();
    case "date":ui.dates.agenda=arg;return render();
    case "week":ui.dates.agenda=R.day(ui.dates.agenda,7*Number(arg));return render();
    case "book-filter":return bookFilter(arg);
    case "filter":ui.filters.status=arg;return render();
    case "book-clear":return navigate("appointments");
    case "new-book":return bookSheet({selectedDay:ui.tab==="schedule"?ui.dates.schedule:!ui.patient&&ui.tab==="home"?ui.dates.agenda:""});
    case "booking-layout":{
      if(ui.patient||arg===ui.tab)return;
      if(arg==="schedule")ui.dates.schedule=ui.dates.bookings||today;
      else if(arg==="appointments"){
        ui.dates.bookings=ui.dates.schedule;
        ui.filters.status="";ui.filters.search="";
      }
      return navigate(arg,false,{keep:true});
    }
    case "schedule-day":{
      const date=arg==="today"?today:R.day(ui.dates.schedule,Number(arg));
      if(R.validDate(date)){ui.dates.schedule=date;render(true);}return;
    }
    case "slot-book":{
      if(ui.patient||ui.tab!=="schedule")return;
      const [index,time]=arg.split("|"),person=R.people[Number(index)];
      if(!person||ui.dates.schedule<today)return;
      return bookSheet({selectedDay:ui.dates.schedule,selectedTime:time,staffName:person});
    }
    case "register":return bookSheet({uid:arg});
    case "project":bookSheet();$("dialog-form").elements.project.value=R.projects[Number(arg)];return;
    case "pick-time":{
      const time=$("dialog-form").elements.time;
      time.value=arg;return time.dispatchEvent(new Event("input",{bubbles:true}));
    }
    case "choose-therapist":{
      const who=$("dialog-form").elements.therapist;
      if(who && R.people.includes(arg)){
        who.value=arg;who.dispatchEvent(new Event("input",{bubbles:true}));who.focus();
      }
      return;
    }
    case "booking":return showBooking(arg);
    case "reschedule":case "confirm":return bookSheet({id:arg,mode:code});
    case "cancel":return cancelBooking(arg);
    case "arrive":{
      const result=act({type:"arrive",id:arg,rev:R.booking(data,arg).rev},{silent:true});
      if(result)showBooking(arg,result.message);return;
    }
    case "cross-admin":navigate("appointments",false);return showBooking(arg);
    case "cross-user":ui.uid=R.booking(data,arg).uid;navigate("visits",true);return showBooking(arg);
    case "user":return userDetail(arg);
    case "add-user":return newUser();
    case "user-filter":ui.filters.type=arg;return render();
    case "review-filter":case "review-list":return reviewFilter(arg);
    case "review":return reviewDetail(arg);
    case "tech-view":return techDetail(arg);
    case "switch-pro":ui.role="pro";navigate("reviews",false);return reviewDetail(arg);
    case "cross-review":if(ui.role==="desk")ui.role="admin";navigate("reviews",false);return reviewDetail(arg);
    case "library-type":ui.libraryType=arg;return render();
    case "story":return story(arg);
    case "clip-replay":{
      const el=$("clip");if(!el)return;
      el.currentTime=0;el.play().catch(()=>{if(el.isConnected)setError("请点击视频播放按钮继续。");});return;
    }
    case "publish":return publish(arg);
    case "from-story":hideSheet();return bookSheet({source:"科普预约",content:arg});
    case "campaign-edit":return editCampaign();
    case "hold":case "checkin":return act({type:code});
    case "redeem":return bookSheet({source:"打卡领取"});
    case "safety":return safety();
    case "ai":return aiSheet();
    case "plan-item":return planItem(Number(arg));
    case "plan-history":return planHistory();
    case "weekly-review":return weeklyReview();
    case "review-proposal":return reviewProposal();
    case "ai-again":{const [slots,mins]=arg.split("|");return aiSheet(slots.split(","),Number(mins));}
    case "month":{
      const d=new Date(ui.recordMonth+"-01T12:00:00Z");
      d.setUTCMonth(d.getUTCMonth()+Number(arg));
      ui.recordMonth=d.toISOString().slice(0,7);return render();
    }
    case "record-day":return recordDay(arg);
    case "intake":return intake();
    case "intake-back":return intake(Number(arg));
    case "consent":return consent();
    case "withdraw":return sheet("撤回授权",`<div class="stack tight">${notice("撤回后当前方案将无法继续使用。重新建档和授权后还需等待专业人员批准。","orange","shield") }${btn("保留授权","consent","soft wide")}</div>`,
      {submit:"确认撤回",danger:true,save:()=>act({type:"withdraw"})});
    case "reports":return reportHistory();
    case "discomfort":case "tech":if(playing)hideSheet();return reportSheet(code==="discomfort");
    case "course":return courseDetail(arg);
    case "play":case "restart":return beginAudio(arg,code==="restart");
    case "toggle-play":if(playing)playing.audio.paused||playing.audio.error?playing.play():playing.audio.pause();return;
    case "audio-mute":if(playing)playing.setMuted(!playing.audio.muted);return;
    case "seek":if(playing){
      const {audio,id}=playing;
      if(audio.error||!audio.readyState)return;
      audio.currentTime=Math.min(audio.duration||R.courses[id].duration,Math.max(0,audio.currentTime+Number(arg)));
    }return;
    case "feedback":{const [course,feel]=arg.split("|");return act({type:"feedback",course,feel});}
  }
}
function markTime(value){
  for(const b of $("sheet").querySelectorAll("[data-act^='pick-time:']"))b.setAttribute("aria-pressed",String(b.dataset.act==="pick-time:"+value));
}
document.addEventListener("click",event=>{
  const control=event.target.closest("[data-act]");
  if(!control||control.disabled)return;
  const cmd=control.dataset.act;
  const keyboard=event.detail===0;
  handle(cmd);
  if(keyboard&&!$("sheet").open&&!control.isConnected){
    [...document.querySelectorAll("[data-act]")].find(el=>el.offsetWidth>0&&el.dataset.act===cmd)?.focus({preventScroll:true});
  }
});
document.addEventListener("input",e=>{
  const el=e.target;
  if(el.id==="booking-query"){ui.filters.search=el.value;$("booking-results").innerHTML=bookingResults();}
  if(el.id==="user-query"){ui.filters.users=el.value;$("user-results").innerHTML=userRows();}
  if(el.id==="library-query"){ui.filters.library=el.value;$("stories").innerHTML=stories();}
  if(el.id==="global-query")$("results").innerHTML=results(el.value);
  if(el.id==="app-query")$("app-directory").innerHTML=appDirectory(el.value);
  if(el.name==="time")markTime(el.value);
});
document.addEventListener("change",e=>{
  if(e.target.id==="schedule-date"){
    if(R.validDate(e.target.value)){
      ui.dates.schedule=e.target.value;render(true);
      $("schedule-date").focus({preventScroll:true});
    }else e.target.value=ui.dates.schedule;
  }
  if(e.target.id==="booking-date"){ui.dates.bookings=e.target.value;$("booking-results").innerHTML=bookingResults();}
});
$("sheet").addEventListener("submit",e=>{
  e.preventDefault();
  if(onsubmit)onsubmit(new FormData(e.target));
  else if($("global-query"))$("results").querySelector("button")?.click();
});
$("sheet").addEventListener("cancel",e=>{e.preventDefault();hideSheet();});
let outside=false;
$("sheet").addEventListener("pointerdown",e=>{outside=e.target===$("sheet");});
$("sheet").addEventListener("click",e=>{if(e.target===$("sheet")&&outside)hideSheet();outside=false;});
window.addEventListener("keydown",e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"&&!$("sheet").open){e.preventDefault();globalSearch();}
});
window.addEventListener("storage",e=>{
  if(e.key===key||e.key===null)readExternal();
  if(e.key===commerceKey&&!ui.patient&&ui.role==="admin"){
    const activeVisit=ui.tab==="module"&&R.booking(data,ui.moduleVisit);
    if(paired&&activeVisit){
      const record=visitOrder(activeVisit);
      if(record)relay("progress",record["状态"]==="已审核"?"audited":"settled");
    }
    const id=$("sheet").open&&$("sheet").dataset.booking;
    if(id&&R.booking(data,id)?.status==="已到店")showBooking(id,"已同步门店开单记录");
    else if(ui.tab==="module"&&e.url!=="about:srcdoc")toast("门店记录已更新，刷新当前模块查看。");
  }
});
window.addEventListener("hashchange",()=>{if(location.hash!==route())restoreRoute();});
function checkDay(){
  const next=R.today();
  if(next!==today){
    if(playing)stopMedia();
    discardBookmark();hideSheet();today=next;ui.dates.agenda=today;ui.dates.schedule=today;ui.recordMonth=today.slice(0,7);
    render();toast("已切换至新的一天，日期按北京时间计算。");
  }
}
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){
    if(playing){bookmarkAudio(true);playing.audio.pause();}
    $("clip")?.pause();
  }
  else{readExternal();checkDay();}
});
window.addEventListener("pageshow",ev=>{if(ev.persisted){readExternal();checkDay();}});
window.addEventListener("pagehide",()=>{if(playing)hideSheet();if($("clip"))hideSheet();});
setInterval(checkDay,60000);
restoreContext();restoreRoute();

