"use strict";
const activeBookings=()=>data.bookings.filter(b=>b.status!=="已取消");
const agendaOn=d=>activeBookings().filter(b=>R.when(b).startsWith(d)).sort((a,b)=>R.when(a).localeCompare(R.when(b)));
const pending=()=>data.bookings.filter(R.follow);
const reviewList=()=>data.users.filter(p=>p.pause||p.requested);
const techList=()=>data.reports.filter(r=>r.kind==="技术问题"&&r.status==="待处理");
function greeting(){
  const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Shanghai",hour:"2-digit",hourCycle:"h23"}).format(new Date()));
  return hour<6?"夜深了":hour<12?"上午好":hour<14?"中午好":hour<18?"下午好":"晚上好";
}
function stat(label,n,cmd){return `<button type="button" ${action(cmd)}><span>${h(label)}</span><strong>${n}</strong></button>`;}
function overview(){
  const list=agendaOn(today),wait=pending(),visits=list.filter(b=>b.status==="已到店");
  const pendingCount=reviewList().length;
  return `<section class="panorama">${lakeArt}<div class="scenery-text">
    <div class="dateline">${R.longDate(today)}</div>
    <h2>${greeting()}，${ui.role==="desk"?"悦悦":ui.role==="pro"?"吴老师":"知夏"}</h2>
    <div class="stats">
    ${stat("今日预约",list.length,"book-filter:today")}
    ${stat("已到店",visits.length,"book-filter:arrived")}
    ${stat("预约待确认",wait.length,"book-filter:pending")}
    ${ui.role==="desk"?stat("用户档案",data.users.length,"nav:users"):stat("训练待复核",pendingCount,"review-filter:all")}
    </div></div></section>`;
}
function weekStrip(d,cmd="date"){
  return `<div class="week" role="group" aria-label="选择日期">${R.days(R.monday(d),7).map(date=>{
    const visits=agendaOn(date);
    return `<button ${action(cmd+":"+date)} type="button" aria-label="${R.md(date)}，${visits.length} 个预约" aria-pressed="${date===d}" class="${today===date?"today":""}"><small>${R.weekday(date)}</small><b>${Number(date.slice(8))}</b><span class="date-dot ${visits.length?"has":""}"></span></button>`;
  }).join("")}</div>`;
}
function agendaRows(list,all=false){
  if(!list.length)return empty("没有符合条件的预约","可以更换日期、调整筛选或新增预约。","calendar");
  return `<div class="agenda-list ${all?"detailed":""}">${list.map(b=>{
    const p=R.profile(data,b.uid);
    const date=R.when(b),change=b.status==="改期待确认";
    return `<button type="button" class="appt-row" ${action("booking:"+b.id)}>
      <span class="when"><b>${date.slice(11)}</b>${all?`<small aria-label="${R.md(date)}">${date.slice(5,10).replace("-","/")}</small>`:""}</span>
      <span class="name-unit">${avatar(p.idx,36)}<span><strong>${h(visibleName(p))}</strong><small class="compact-text">${h(b.project)}</small></span></span>
      <span class="appt-desc"><span>${h(b.project)}</span>${change&&all?`<small>申请改至 ${R.fmt(b.intent)}</small>`:""}</span>
      ${all?`<span class="clinician">${h(b.therapist)}</span>`:""}
      ${status(b.status)}${icon("right",15)}
    </button>`;
  }).join("")}</div>`;
}
// Keep remaining visits in chronological order. The full day is one click away.
function priorityList(list,d){
  const remaining=d===today?list.filter(b=>b.status!=="已到店"):[];
  return (remaining.length?remaining:list).slice(0,6);
}
function agenda(){
  const d=ui.dates.agenda,list=agendaOn(d);
  const controls=`<div class="week-arrows">${ib("上一周","week:-1","left",16)}${btn("今天","today","text")}${ib("下一周","week:1","right",16)}</div>`;
  const next=list.filter(b=>b.status!=="已到店").length;
  const dates=`<span class="month">${d===today&&next?"待到店 "+next+" 人":R.md(d)}</span>`;
  return `<section class="panel agenda"><div class="panel-head"><div class="agenda-heading"><h2>预约日程</h2>${dates}</div>${controls}</div>${weekStrip(d)}
    ${agendaRows(priorityList(list,d))}
    <div class="panel-link">${link(`查看当天全部预约（${list.length}）`,"book-filter:agenda")}</div></section>`;
}
function tasks(){
  return [
    ["review-filter:pause","身体不适反馈","heart","red",data.users.filter(p=>p.pause).length],
    ["book-filter:pending","预约确认","calendar","blue",pending().length],
    ["review-filter:assessment","方案审核","clipboard","purple",data.users.filter(p=>p.requested&&!p.pause).length],
    ["review-filter:tech","技术反馈","chat","orange",techList().length]
  ].filter(([cmd])=>ui.role!=="desk"||cmd.startsWith("book-")||cmd.endsWith("tech"));
}
function todo(){
  const list=tasks().filter(item=>item[4]>0);
  return panel("待办事项",list.length?`<div class="rows todo">${list.map(([cmd,title,glyph,shade,count])=>row(cmd,title,"",glyph,shade,`<strong class="task-num">${count}</strong>`)).join("")}</div>`:empty("全部处理完了","","checkCircle"),link("全部","tasks"));
}
function trendData(){
  return R.days(R.day(today,1-ui.trend),ui.trend).map(d=>({date:d,n:data.users.filter(p=>p.effective.includes(d)).length}));
}
function trend(){
  const list=trendData(),max=Math.max(...list.map(e=>e.n),1),total=list.reduce((n,it)=>n+it.n,0);
  const pts=list.map((e,i)=>[+(i*312/(list.length-1)+8).toFixed(2),+(98-e.n/max*82).toFixed(2)]);
  const line=pts.reduce((s,[x,y],i)=>{
    if(!i)return `M${x} ${y}`;
    const [a,b]=pts[i-1],d=(x-a)*.42;
    return s+`C${a+d} ${b},${x-d} ${y},${x} ${y}`;
  },"");
  const graph=`<button class="graph" type="button" ${action("trend-detail")} aria-label="查看近 ${ui.trend} 天的有效训练明细">
    <div class="graph-number"><strong>${total}</strong> 人次<span>有效训练</span></div>
    <svg viewBox="0 0 328 106" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="plot" x2="0" y2="1"><stop stop-color="#5b9cff" stop-opacity=".35"/><stop offset="1" stop-color="#85b7ff" stop-opacity=".02"/></linearGradient></defs>
    <path d="M8 17h312M8 57h312M8 98h312" stroke="#e1e7ef" stroke-dasharray="3 4"/>
    <path d="${line}V105H8Z" fill="url(#plot)"/><path d="${line}" stroke="#2978fb" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke" fill="none"/>
    ${pts.map(([x,y],i)=>i===pts.length-1||ui.trend===7?`<circle cx="${x}" cy="${y}" r="3.9" fill="white" stroke="#2978fb" stroke-width="2.5"/>`:"").join("")}</svg>
    <div class="xaxis">${list.filter((_,i)=>ui.trend===7 || [0,6,12,18,24,29].includes(i)).map((e)=>`<small>${e.date===today?"今天":ui.trend===7?R.weekday(e.date):e.date.slice(5).replace("-","/")}</small>`).join("")}</div>
    </button>`;
  return panel("训练趋势",graph,`<button type="button" class="range" ${action("trend-range")}>近 ${ui.trend} 天 ${icon("down",14)}</button>`,"trend");
}
function dashboard(){
  return `<div class="stack">${overview()}<div class="columns"><div>${agenda()}</div><div class="stack">${todo()}${ui.role==="desk"?frontDeskLinks():trend()}</div></div></div>`;
}
function bookingResults(){
  const q=ui.filters.search.trim().toLowerCase(),status=ui.filters.status,d=ui.dates.bookings;
  let list=data.bookings.filter(b=>{
    const p=R.profile(data,b.uid);
    return (!q||[b.project,p.name,b.id,b.therapist,p.phone].some(x=>x.toLowerCase().includes(q)))&&
      (!d||R.when(b).startsWith(d))&&
      (status==="pending"?R.follow(b):status==="active"?b.status!=="已取消":!status||b.status===status);
  });
  list=list.sort((a,b)=>Number(R.when(a).slice(0,10)<today)-Number(R.when(b).slice(0,10)<today)||R.when(a).localeCompare(R.when(b)));
  return `<div class="list-title"><h3>${d?R.md(d):"全部日期"}</h3><span>共 ${list.length} 条</span></div>${agendaRows(list,true)}`;
}
function appointments(){
  return `<div class="stack">${subhead("预约管理","意向时间需前台确认。改期确认前保留原到店时间。",btn("新增预约","new-book","primary","plus"))}
    <section class="panel"><div class="query">${searchInput("booking-query","姓名、预约编号或项目",ui.filters.search)}<div class="date-field"><input type="date" id="booking-date" aria-label="预约日期" value="${ui.dates.bookings}">${btn("重置","book-clear","text")}</div></div>
    ${filters([["","全部"],["active","有效预约"],["pending","待确认"],"改期待确认","已确认","已到店","已取消"],ui.filters.status,"filter")}
    <div id="booking-results">${bookingResults()}</div></section></div>`;
}
