"use strict";
const staffMembers={admin:{name:"宋知夏",idx:6},pro:{name:"吴雨桐",idx:1},desk:{name:"许悦悦",idx:4}};
const adminSections=[
  ["home","工作台","grid",dashboard],
  ["appointments","预约管理","calendar",appointments],
  ["schedule","预约日历","calendar",schedule],
  ["users","用户档案","users",users],
  ["reviews","训练管理","pulse",reviews],
  ["library","科普内容","book",library],
  ["campaign","打卡活动","gift",activityManagement],
  ["apps","全部应用","apps",allApps],
  ["log","操作记录","log",eventLog],
  ["module","门店应用","apps",moduleScreen]
];
const userSections=[
  ["today","今日","home",patientHome],
  ["plan","计划","calendar",planPage],
  ["visits","预约","clipboard",visits],
  ["library","科普","book",library],
  ["records","记录","chart",records],
  ["mine","我的","person",mine]
];
const startTab=()=>ui.patient?"today":"home";
const sections=()=>ui.patient?userSections:adminSections.filter(([key])=>{
  if(["module","apps","log"].includes(key))return ui.role==="admin";
  if(key==="reviews"||key==="campaign")return ui.role!=="desk";
  return true;
});
const activeEntry=()=>sections().find(it=>it[0]===ui.tab)||sections()[0];
const selectedProfile=()=>ui.patient?me():staffMembers[ui.role];
function navButton(key,label,glyph,extra="",cmd=""){
  const current=ui.tab===key||key==="appointments"&&ui.tab==="schedule"||key==="apps"&&ui.tab==="module"||
    key==="more"&&!["home","appointments","schedule","users","reviews"].includes(ui.tab)||
    key==="mine"&&cmd==="nav:mine"&&ui.tab==="records";
  return `<button type="button" class="nav-item" ${action(cmd||"nav:"+key)} title="${h(label)}" aria-label="${h(label)}" ${current?'aria-current="page"':""}>${icon(glyph,21)}<span>${h(label)}</span>${extra?`<small>${h(extra)}</small>`:""}</button>`;
}
function rail(){
  const p=selectedProfile(),entries=sections();
  const menu=(ids)=>entries.filter(([k])=>ids.includes(k)).map(([k,label,g])=>navButton(k,label,g,k==="appointments"?pending().length:k==="reviews"?reviewList().length+techList().length:0)).join("");
  const group=(label,ids)=>{
    const links=menu(ids);
    return links?`<div class="nav-group"><div class="group-label">${label}</div>${links}</div>`:"";
  };
  return `<div class="traffic"><div aria-hidden="true"><i></i><i></i><i></i></div>${ib(ui.compact?"展开侧栏":"收起侧栏","compact","side",20)}</div>
    <button type="button" aria-label="rui 首页" class="brand" ${action("nav:"+startTab())}>${logo()}<span>rui</span></button>
    <nav aria-label="功能导航">${ui.patient?group("居家康复",["today","plan","visits","library","records","mine"]):
      group("日常工作",["home","appointments","users","reviews"])+group("内容与服务",["library","campaign","apps"])}
    </nav>
    <div class="rail-foot">
      ${navButton("about","演示说明","info","","about")}
      <button class="who" type="button" aria-label="切换演示身份" title="切换演示身份" ${action("account")}>${avatar(p.idx,39)}
      <span><strong>${h(p.name)}</strong><small>${ui.patient?"用户":R.roleNames[ui.role]}</small></span>${icon("both",16)}</button>
    </div>`;
}
function dock(){
  const ids=ui.patient?["today","plan","visits","library","mine"]:["home","appointments","users","reviews"];
  const short={appointments:"预约",users:"用户",reviews:"训练"};
  const items=sections().filter(([k])=>ids.includes(k)).map(([k,l,g])=>navButton(k,short[k]||l,g,"","nav:"+k));
  if(!ui.patient)items.push(navButton("more","更多","more","","more"));
  return items.join("");
}
function showMore(){
  const entries=sections().filter(([key])=>!["module","home","appointments","schedule","users","reviews"].includes(key));
  sheet("更多功能",`<div class="rows">
    ${entries.map(([k,l,g])=>row("nav:"+k,l,"",g)).join("")}
    ${row("search","搜索","","search")}
    ${row("display","显示设置","大字、对比度与动效","gear","grey")}
    ${row("notifications","通知","","bell")}
    ${row("account","切换身份",R.roleNames[ui.role],"person","purple")}
    ${row("about","演示说明","","info","grey")}
  </div>`);
}
function toolbar(){
  const p=selectedProfile(),unread=messageList().filter(m=>!data.read.includes(m.id)).length;
  const userTitles={plan:"本周计划",library:"康复科普",visits:"我的预约",records:"训练记录"};
  const title=ui.tab==="module"?moduleById(ui.legacy)?.name:ui.patient&&userTitles[ui.tab]||activeEntry()[1];
  const primary=ui.patient?"预约到店":"新增预约";
  const quick=["home","today"].includes(ui.tab)?btn(primary,"new-book","primary plus-book","plus"):"";
  return `<div class="toolbar-name"><button type="button" class="mobile-brand" aria-label="rui 演示说明" ${action("about")}>rui<small>演示</small></button><h1>${h(title)}</h1>
    <button type="button" ${action("about")} class="demo-badge" title="演示说明">演示</button></div>
    ${paired?`<div class="mode-label">${icon(isClientPane?"phone":"laptop",18)}${isClientPane?"用户端":"管理端"}</div>`:`<div class="mode" role="group" aria-label="选择演示端">
      <button type="button" ${action("mode:admin")} aria-pressed="${!ui.patient}">${icon("laptop",18)}管理端</button>
      <button type="button" ${action("mode:user")} aria-pressed="${ui.patient}">${icon("phone",17)}用户端</button>
    </div>`}
    <div class="tools">
    ${ib("搜索","search","search",21,"search-trigger")}
    <button type="button" class="ib notification" ${action("notifications")} aria-label="${unread?unread+' 条未读通知':'通知'}" title="通知">${icon("bell",21)}${unread?'<span class="unread"></span>':""}</button>
    ${quick}
    <button type="button" class="mobile-who" ${action("account")} aria-label="切换演示身份">${avatar(p.idx,32)}</button></div>`;
}
function frontDeskLinks(){
  return panel("常用操作",`<div class="rows">${row("new-book","新增预约","","calendar") }${row("add-user","建立档案","","users","purple") }${row("book-filter:arrived","今日到店","","checkCircle","green")}</div>`);
}
function eventLog(){
  return `<div class="stack">${subhead("操作记录","记录本机演示的最近 200 次业务操作。门店模块的操作可在用户日志中查看。")}
    ${panel("双端动态",auditList(data.audit),link("门店日志","module:1:操作日志"))}</div>`;
}
function account(){
  const loops=[["admin","业务管理和内容配置"],["pro","模拟专业签署和复核"],["desk","预约登记、档案和技术反馈"]];
  const current=ui.patient?ui.uid:ui.role;
  function entry(id,p,role,desc){
    return `<button type="button" class="row account-line" ${action("identity:"+id)} aria-pressed="${current===id}">${avatar(p.idx,40)}<span class="row-text"><strong>${h(p.name)}${role?`<span class="role-label">${h(role)}</span>`:""}</strong><small>${h(desc)}</small></span>${current===id?icon("checkCircle",22):icon("right",16)}</button>`;
  }
  const patients=data.users.filter((p,i)=>i<4||p.id===ui.uid||p.id.startsWith("demo-"));
  sheet("切换演示身份",`<div class="stack tight">
    ${hint("全部身份均为虚构，切换后可体验同一份演示数据。")}
    ${!paired||!isClientPane?`<div><h3>管理端</h3>${loops.map(([role,desc])=>entry(role,staffMembers[role],R.roleNames[role],desc)).join("")}</div>`:""}
    ${!paired||isClientPane?`<div><h3>用户端</h3>${patients.map(p=>entry(p.id,p,"",R.gate(p)+(p.id==="u-d"?" · 活动"+R.phase(data,p,today):""))).join("")}</div>`:""}
    ${btn("关于 rui","about","soft wide","info")}</div>`);
}
function about(){
  sheet("关于 rui",`<div class="stack tight">
    <div class="about-heading"><b>rui</b>${chip("双端演示","blue")}</div>
    <p>从管理端切换到用户端，可以用同一份虚构档案预约、确认到店、播放跟练和查看记录。</p>
    <div>${row("account","切换身份","管理、专业负责人、前台与演示用户","users")}
    ${!paired?row("walkthrough","体验指南","按步骤试用主要流程","book","purple"):""}
    ${!paired&&STANDALONE?row("offline-pair","并排体验双端","在单文件中同步查看管理端和用户端","side","mint","","pair-link"):""}
    ${!paired&&!STANDALONE?`<a class="row pair-link" href="pair.html">${boxIcon("side","mint")}<span class="row-text"><strong>并排体验双端</strong><small>适合在电脑上同时查看管理端和用户端</small></span>${icon("right",15)}</a>`:""}
    ${row("display","显示设置","大字、对比度与动效","gear","grey")}
    ${!ui.patient&&ui.role==="admin"?row("nav:log","操作记录","查看本机双端动态","log","grey"):""}</div>
    ${notice("无真实账号、支付或诊疗服务。数据仅存于当前浏览器，清理站点数据后会丢失。请勿填写真实身份或健康资料。","orange","lock")}
    ${hint("专业方案、活动规则与内容发布授权待机构确认。当前 AI 安排使用本地规则，不调用外部服务。")}
    ${isClientPane?"":btn("重置演示数据","reset","soft text-danger wide")}</div>`);
}
function walkthrough(){
  sheet("体验指南",`<div class="stack tight">
    <div>${row("walk:booking","预约到店","选择项目和意向时间，提交后切到管理端确认。","calendar")}
    ${row("walk:training","体验跟练","使用林小禾的演示方案，尝试播放、快进和反馈。","wind","purple")}
    ${row("walk:review","体验复核","在训练管理中选择陈可欣，切换至专业负责人。","shield","orange")}
    ${row("walk:campaign","使用打卡资格","用许念的演示档案，体验领取资格和预约。","gift","purple")}
    ${row("walk:post","管理科普","调整上架状态，切到用户端核对列表。","book","green")}
    ${row("walk:store","查看门店应用","浏览收银、库存、排班和系统设置。","apps","grey")}</div>
    ${hint("选择项目会切到相应的演示身份。不会自动提交表单或改变审批结论。")}</div>`,{back:"about"});
}
function resetSheet(){
  sheet("重置演示数据",`<div class="stack tight">
    ${notice("将清除当前站点 rui 双端及门店演示的本地改动，恢复初始虚构数据。此操作不可撤销。","orange","alert")}
    ${btn("保留当前数据","close","soft wide")}</div>`,
    {submit:"确认重置",danger:true,save:()=>{
      try{
        const seed=R.seed(),next=JSON.stringify(seed);
        if(!memoryOnly){localStorage.setItem(key,next);localStorage.removeItem("rui-pair-commerce-v1");}
        data=seed;raw=next;locked=false;
      }catch{return setError("无法重置，请检查浏览器的站点存储设置。");}
      hideSheet();ui.role="admin";ui.uid="u-a";ui.dates.agenda=today;ui.recordMonth=today.slice(0,7);
      navigate("home",false);toast("已恢复初始演示数据");
    }});
}
function results(q){
  const needle=q.trim().toLowerCase();
  const candidates=sections().filter(([key])=>key!=="module").map(([key,label,icon])=>["nav:"+key,label,"功能",icon]);
  if(!needle){
    return (ui.patient?[["new-book","预约到店","自助选择项目","calendar"],["safety","安全建档","查看评估状态","shield"],["ai","AI 安排","调整时段","spark"]]:
       [["new-book","新增预约","登记并确认到店时间","calendar"],["tasks","全部待办","查看待处理事项","clipboard"],["nav:users","用户档案","查找虚构用户","users"]])
       .map(it=>row(...it)).join("");
  }
  if(!ui.patient){
    for(const p of data.users)candidates.push(["user:"+p.id,p.name,masked(p)+" · "+p.id,"person",p.phone]);
    if(ui.role==="admin")for(const n of modules)candidates.push(["module:"+n.id,n.name,n.group,"apps"]);
  }
  for(const b of ui.patient?myBookings():data.bookings)candidates.push(["booking:"+b.id,b.project,R.profile(data,b.uid).name+" · "+b.id+" · "+R.fmt(R.when(b)),"calendar",b.therapist]);
  for(const c of R.content)if(!ui.patient||data.published.includes(c.id))candidates.push(["story:"+c.id,c.title,c.topic+" · "+c.type,c.file?"video":"book"]);
  return candidates.filter(([cmd,...item])=>item.join(" ").toLowerCase().includes(needle))
    .slice(0,40).map(([cmd,title,subtitle,icon])=>row(cmd,title,subtitle,icon)).join("")||empty("没有找到结果","可以尝试其他关键词。","search");
}
function globalSearch(){
  sheet("搜索",`<div class="stack tight">${searchInput("global-query",ui.patient?"搜索功能、科普或预约":"搜索用户、预约、科普或应用").replace('type="search"','type="search" autofocus')}
    <div id="results">${results("")}</div></div>`);
}
function trendPicker(){
  sheet("训练趋势",`<div class="rows">${[7,30].map(n=>row("trend:"+n,"近 "+n+" 天","","chart","blue",ui.trend===n?icon("check",22):"")).join("")}</div>`);
}
function showTrend(){
  sheet("近 "+ui.trend+" 天有效训练",`<div class="stack tight">${hint("完成当日全部必做课程，同一用户每天计一次。")}
    ${kv(trendData().reverse().map(({date,n})=>[R.md(date)+" "+R.weekday(date),n+" 人"]))}</div>`);
}

