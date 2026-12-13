"use strict";
// Account workspace. Only the server decides identity, permitted records and transitions.
const app = document.getElementById("app");
const sheet = document.getElementById("sheet");
const statusLine = document.getElementById("status");
const roles = {admin:"系统管理员",lead:"专业负责人",pro:"专业人员",desk:"前台",patient:"用户"};
const decisions = {approve:"批准方案",hold:"暂缓",resume:"恢复训练",opinion:"专业意见"};
const slots = {am:"晨间",noon:"午后",pm:"晚间"};
const views = {
  admin:{accounts:"账号管理",appointments:"预约管理",audit:"操作记录"},
  lead:{patients:"用户档案"}, pro:{patients:"分配给我"}, desk:{appointments:"预约管理"},
  patient:{today:"今日训练",record:"安全建档",appointments:"我的预约"}
};
const titles = {admin:"机构管理",lead:"专业审核",pro:"专业工作台",desk:"到店接待",patient:"居家训练"};
const paths = {
  arrow:"M9 5l7 7-7 7", close:"M6 6l12 12M6 18L18 6",
  refresh:"M20 8a8.6 8.6 0 1 0 .3 7M20 3v5h-5",
  person:"M20 21a8 7 0 0 0-16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  plus:"M4 12h16M12 4v16", calendar:"M5 4h14q2 0 2 2v13q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM7 2v4M17 2v4M3 9h18M8 13h2m4 0h2m-8 4h2",
  info:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v5M12 8v.1",
  play:"M7 4l12 8-12 8Z", pause:"M8 5v14M16 5v14",
  audio:"M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",
  review:"M20 12v7q0 2-2 2H5q-2 0-2-2V6q0-2 2-2h7M8 12l3 3L21 5",
  lock:"M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM7 10V7a5 5 0 1 1 10 0v3M12 14v3",
  alert:"M10.3 4a2 2 0 0 1 3.4 0l8 14a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3ZM12 9v5m0 3v.1",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6"
};
let state = {user:null}, tab = "", busy = false, active = null, playback = null, flashTimer;
let unsentReport = null;
const h = value => String(value ?? "").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
const mark = '<span class="wordmark">rui</span><span class="edition">机构试用</span>';
const warning = "仅用虚构资料，勿录入真实健康信息或实际跟练。";
const demo = `<a href="../rui-demo/pair.html" class="link">体验双端演示${icon("arrow")}</a>`;
const art = '<img class="lake" alt="" src="./lake.svg">';
const btn = (label,action,id="",cls="",glyph="") => `<button type="button" class="btn ${cls}" data-action="${h(action)}" data-id="${h(id)}">${glyph?icon(glyph):""}${h(label)}</button>`;
const title = (label,extra="") => `<div class="spread"><h2>${h(label)}</h2>${extra}</div>`;
const note = (text,cls="") => `<p class="note ${cls}">${icon(cls==="risk"?"alert":"info")}<span>${h(text)}</span></p>`;
const empty = text => `<p class="empty">${h(text)}</p>`;
const field = (label,input) => `<label class="field"><span>${h(label)}</span>${input}</label>`;
const pick = (name,options,selected="",prompt="") => `<select name="${name}"${prompt?" required":""}>${prompt?`<option value="" disabled selected>${h(prompt)}</option>`:""}${Object.entries(options).map(([value,label])=>`<option value="${h(value)}"${String(selected)===value?" selected":""}>${h(label)}</option>`).join("")}</select>`;
const choose = (name,options,selected) => pick(name,Object.fromEntries(options.map(o=>[o,o])),selected);
const check = (text,name="confirm") => `<label class="check"><input type="checkbox" name="${name}" required><span>${h(text)}</span></label>`;
const stamp = iso => new Date(iso).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false,year:"numeric",month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});
const duration = seconds => [Math.floor(seconds/60),Math.floor(seconds%60)].map(x=>String(x).padStart(2,"0")).join(":");
const chip = text => {
  const tone = ["已批准","已到店","已确认","已完成","已启用"].includes(text)?"green":
    ["暂停待复核","已停用"].includes(text)?"risk":["待建档","已取消","暂缓"].includes(text)?"grey":"";
  return `<span class="chip ${tone}">${h(text)}</span>`;
};
const pwd = (name,label,old=false) => field(label,`<input type="password" name="${name}" autocomplete="${old?"current-password":"new-password"}" ${old?"":'minlength="12"'} maxlength="128" required>`);
const username = field("账号",'<input name="username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" minlength="3" maxlength="64" required>');
const feedbackMessage = "如有不适，请停止训练，及时联系专业人员，不要等待线上回复。";
const errorField = '<p class="error" role="alert" tabindex="-1"></p>';
function form(api,content,submit,danger=false){
  return `<form method="post" data-api="${api}"><div class="fields">${content}</div>
    <div class="actions">${errorField}<button class="btn wide ${danger?"danger":"primary"}" type="submit">${h(submit)}</button></div></form>`;
}
function header(){
  return `<header><div class="bar"><div class="brand">${mark}</div>
    ${state.user?`<div class="account">
      ${!state.user.mustChange?`<button class="circle" data-action="refresh" aria-label="刷新数据" title="刷新数据">${icon("refresh")}</button>`:""}
      <button class="identity" data-action="me" aria-label="我的账号"><span class="avatar">${icon("person")}</span>
      <span class="identity-name">${h(state.user.display)}</span></button></div>`:demo}</div></header>`;
}
function login(){
  return `${header()}<main class="login-wrap"><div class="login">
    <div class="vista">${art}<div><h1>居家训练<br>与专业复核</h1><p>rui 康复工作台</p></div></div>
    <section class="signin"><h2>登录工作台</h2>
      <p>请使用机构分配的账号。</p>
      ${form("login",username+pwd("password","密码",true),"登录")}
      <small>忘记密码？请联系机构管理员重置。</small>
    </section></div><p class="caution">${icon("info")}${warning}</p></main>`;
}
function changePassword(){
  return form("password",`<p>设置 12 至 128 位新密码，保存后需重新登录。</p>
    ${pwd("oldPassword","当前密码",true)}${pwd("newPassword","新密码")}${pwd("confirmPassword","确认新密码")}`,"更新密码");
}
function dashboard(){
  const user = state.user;
  if(user.mustChange) return `${header()}<main class="shell required"><h1>请先修改初始密码</h1>${changePassword()}${btn("退出登录","logout","","plain")}</main>`;
  const tabs = views[user.role], p = state.patients?.[0];
  if(!Object.hasOwn(tabs,tab)) tab = Object.keys(tabs)[0];
  const nav = Object.keys(tabs).length>1 ? `<nav aria-label="工作区">
    ${Object.entries(tabs).map(([key,label])=>`<button type="button" data-action="tab" data-id="${key}" ${tab===key?'aria-current="page"':""}>${h(label)}</button>`).join("")}</nav>`:"";
  const pane = {accounts,appointments,audit,patients,today:()=>today(p),record:()=>record(p)}[tab];
  return `${header()}<main class="shell">
    <div class="horizon">${art}<div><p>${h(state.today)} · ${roles[user.role]}</p>
      <h1>${titles[user.role]}</h1></div></div>
    ${nav}<p class="caution">${icon("info")}${warning}</p><section id="view">${pane()}</section>
    <footer>北京时间 · 机构试用版 ${demo}</footer></main>`;
}
function accounts(){
  const names=new Map(state.users.map(u=>[u.id,u.display]));
  const assignments=new Map((state.patients||[]).map(p=>[p.id,names.get(p.proId)]));
  return `<div class="panel">
    ${title("机构账号",btn("新建账号","new-account","","primary","plus"))}
    <div class="search">${icon("search")}<input type="search" id="search" aria-label="查找账号" placeholder="昵称、账号或角色"></div>
    <div class="rows">${state.users.map(u=>{
      const assigned = assignments.get(u.id);
      const blurb = u.role==="patient"?` · ${assigned?`已分配给 ${assigned}`:"未分配"}`:"";
      return `<div class="row" data-search="${h([u.display,u.username,roles[u.role]].join(" "))}">
        <div class="who"><span class="avatar">${icon("person")}</span>
          <div><h3>${h(u.display)}</h3><small>${h(u.username)} · ${roles[u.role]}${h(blurb)}</small></div></div>
        <div class="tools">${chip(!u.enabled?"已停用":u.mustChange?"待改密":"已启用")}
        ${u.role!=="admin"?btn("管理","manage",u.id,"soft"):btn("我的账号","me","","soft")}</div></div>`;
    }).join("")}</div><p class="empty" id="no-match" hidden>没有匹配的账号，请更换关键词。</p></div>`;
}
function audit(){
  return `<div class="panel">${title("操作记录",btn("刷新","refresh","","soft","refresh"))}
    <div class="rows">${state.audit.map(r=>`<div class="row">
      <div><h3>${h(r.action)}</h3><small>${h(r.actor)}${r.target?` · ${h(r.target)}`:""}</small></div>
      <small>${h(stamp(r.at))}</small></div>`).join("")||empty("还没有记录。")}</div></div>`;
}
function newAccount(){
  const {admin:_,...allowed} = roles;
  openSheet("新建账号",form("accounts",`${field("角色",pick("role",allowed,"patient"))}
    ${field("虚构昵称",'<input name="display" maxlength="40" required>')}${username}
    <small>账号为 3 至 64 位，以字母或数字开头，可用字母、数字、点、下划线、@ 和短横线。</small>
    ${pwd("password","初始密码")}<small>12 至 128 位。首次登录需要修改。</small>
    ${check("已核对账号与角色，确认授予对应权限。")}`,"创建账号"));
}
function manage(u){
  const p = state.patients?.find(row=>row.id===u.id);
  const professionals = Object.fromEntries(state.users.filter(row=>row.enabled&&row.role==="pro").map(row=>[row.id,row.display+" · "+row.username]));
  const assign = u.role==="patient"&&p ? form("assign",
    field("分配专业人员",pick("proId",{"":"暂不分配",...professionals},Object.hasOwn(professionals,p.proId)?p.proId:""))+
      (Object.keys(professionals).length?"":'<small>请先创建或启用专业人员账号。</small>'),"保存分配"):"";
  openSheet("管理账号",`<div class="stack">
    <div><h3>${h(u.display)}</h3><p>${h(u.username)} · ${roles[u.role]}</p></div>
    ${assign}${btn("重置密码","reset",u.id,"soft")}
    ${btn(u.enabled?"停用账号":"启用账号","access",u.id,u.enabled?"tint-danger":"soft")}</div>`,u);
}
function appointments(){
  const own = state.user.role==="patient";
  return `<div class="panel">
    ${title(own?"我的预约":"预约管理",own?btn("预约到店","book","","primary","plus"):btn("刷新","refresh","","soft","refresh"))}
    <div class="rows">${state.appointments.map(a=>{
      const current = a.status==="待确认"||a.status==="已确认";
      const confirm = !own&&a.status==="待确认", arrive = !own&&a.status==="已确认"&&a.date<=state.today;
      return `<div class="row">
        <div><h3>${h(a.date)}　${h(a.time)}</h3><small>${h(a.display)} · 到店预约</small></div>
        <div class="tools">${chip(a.status)}
          ${current?btn("取消预约","cancel",a.id,"plain"):""}
          ${confirm?btn("确认预约","confirm",a.id,"soft"):""}
          ${arrive?btn("登记到店","arrive",a.id,"soft"):""}
        </div></div>`;
    }).join("")||empty(own?"暂无预约。选择「预约到店」提交意向时间。":"还没有预约，用户提交后可在这里处理。")}</div></div>`;
}
function booking(){
  const date = new Date(Date.parse(state.today+"T00:00:00Z")+86400000).toISOString().slice(0,10);
  openSheet("预约到店",form("book",`<p>提交意向后，由前台确认到店时间。以下时间均为北京时间。</p>
    ${field("意向日期",`<input type="date" name="date" required min="${h(state.today)}" value="${h(date)}">`)}
    ${field("意向时间",'<input type="time" name="time" required value="10:00">')}`,"提交预约"));
}
function visit(a,action){
  const status = {cancel:"已取消",confirm:"已确认",arrive:"已到店"}[action];
  const label = {cancel:"取消预约",confirm:"确认预约",arrive:"登记到店"}[action];
  const api = state.user.role==="patient"?"cancel":"visit";
  openSheet(label,form(api,`<p>${h(a.display)} · ${h(a.date)} ${h(a.time)}</p>
    <p>确认后，这条预约将更新为「${status}」。</p>`,label,action==="cancel"),{id:a.id,status});
}

function histories(p){
  const canResolve = state.user.role==="lead"||(state.user.role==="pro"&&p.proId===state.user.id);
  const reports = (p.openReports||[]).map(r=>`<li><strong>${h(r.kind)}</strong>
    <small>${h(stamp(r.at))}</small><p>${h(r.reason)}</p>
    ${canResolve&&r.kind==="技术问题"?btn("处理技术问题","resolve",r.id,"soft"):""}</li>`);
  const reviews = (p.reviews||[]).map(r=>`<li><strong>${h(r.decision==="resume"?"完成不适复核":decisions[r.decision]||r.decision)} · ${h(r.actor)}</strong>
    <small>${h(stamp(r.at))}</small><p>${h(r.note)}</p></li>`);
  return `${reports.length?`<div><h3>待处理反馈</h3><ul class="history">${reports.join("")}</ul></div>`:""}
    ${reviews.length?`<div><h3>专业意见与审核记录</h3><ul class="history">${reviews.join("")}</ul></div>`:""}`;
}
function summary(p){
  if(!p.consent||!p.answers) return note("尚未建档或已撤回授权。提交档案后才能进入审核。");
  return `<div class="stack">
    <p>${h(p.period)} · ${h(p.delivery)} · 已授权</p>
    <details><summary>查看适宜性问答</summary>
      <ol class="history">${state.questions.map((question,i)=>`<li><p>${h(question)}</p>
        <strong class="${p.answers[i]?"red":""}">${p.answers[i]?"是":"否"}</strong></li>`).join("")}</ol>
    </details>
    ${p.answers.some(Boolean)?note("存在待核实的回答，暂不能批准方案或恢复训练。","risk"):""}
  </div>`;
}
function patients(){
  const priority = ["暂停待复核","待审核","暂缓","已批准","待建档"];
  const list = state.patients.slice().sort((a,b)=>priority.indexOf(a.status)-priority.indexOf(b.status));
  return `<div class="panel">
    ${title(views[state.user.role].patients,btn("刷新","refresh","","soft","refresh"))}
    <p>${state.user.role==="lead"?"优先处理暂停中的档案。签署前请核对授权、问答与最新反馈。":"可为分配给你的用户提交专业意见，由专业负责人签署审核结论。"}</p>
    <div class="rows">${list.map(p=>`<div class="row">
      <div class="who"><span class="avatar">${icon("person")}</span>
        <div><h3>${h(p.display)}</h3><small>档案 ${h(p.id)}${p.openReports?.length?` · ${p.openReports.length} 条待处理反馈`:""}</small></div></div>
      <div class="tools">${chip(p.status)}${btn("查看档案","review",p.id,"soft","review")}</div></div>`).join("")||
      empty(state.user.role==="lead"?"暂无可审核档案。":"当前没有分配给你的用户。")}</div></div>`;
}
function resolveIssue(p,reportId){
  const report=p.openReports.find(item=>item.kind==="技术问题"&&String(item.id)===reportId);
  if(!report) return;
  openSheet("处理技术问题",form("resolve",`<h3>${h(p.display)} · 档案 ${h(p.id)}</h3>
    <p>${h(report.reason)}</p>${note("确认后标记为已处理。训练资格和不适复核状态保持不变。")}`,"确认已处理"),
    {id:p.id,rev:p.rev,reportId:report.id});
}
function review(p){
  const paused = p.status==="暂停待复核", lead = state.user.role==="lead";
  const options = lead?{hold:"暂缓"}:{opinion:"提交专业意见"};
  if(lead&&!p.answers?.some(Boolean)) {
    const decision = paused?"resume":"approve";
    options[decision] = paused&&p.previouslyApproved===false?"完成不适复核":decisions[decision];
  }
  const canReview = p.consent&&p.answers&&(!lead||["待审核","暂缓","暂停待复核"].includes(p.status));
  const content = `<div class="stack">
    <div class="spread"><h3>${h(p.display)} · 档案 ${h(p.id)}</h3>${chip(p.status)}</div>
    ${summary(p)}${p.consent?histories(p):""}
    ${paused&&p.previouslyApproved===false?note("该用户尚无已批准的方案。完成不适复核后，仍需单独审核方案才能开始训练。"):""}
    ${p.consent?note(`固定试用方案为${state.courses.map(c=>c.title).join("、")}。问卷与方案待专业机构审定。`):""}
    ${canReview?form("review",`${lead?field("审核结论",pick("decision",options,"","请明确选择审核结论")):""}
      ${field("专业意见（用户可见）",'<textarea rows="3" name="note" required maxlength="240" placeholder="仅填写虚构的试用意见"></textarea>')}
      ${pwd("password","输入当前账号密码确认身份",true)}
      ${check("我已核对本次提交的资料与意见，确认签署。")}`,lead?"签署审核结论":"提交专业意见"):""}
    </div>`;
  openSheet(paused?"不适复核":"查看档案",content,p);
  const detail = sheet.querySelector("details");
  if(detail) detail.open = true;
  sheet.querySelector("form")?.addEventListener("input",event=>{
    if(event.target.name==="decision"||event.target.name==="note") sheet.querySelector("[name=confirm]").checked=false;
  });
}
function record(p){
  return `<div class="panel stack">
    ${title("安全建档",chip(p.status))}${summary(p)}
    <div class="tools">${btn(p.consent?"更新建档信息":"开始建档","intake","","primary")}
      ${p.consent?btn("撤回授权","withdraw","","tint-danger"):""}</div>
    ${p.consent?histories(p):""}
    </div>`;
}
function intake(p){
  const questions = state.questions.map((question,i)=>`<fieldset>
      <legend>${i+1}. ${h(question)}</legend><div class="switches">
      ${["是","否"].map((label,idx)=>`<label><input type="radio" name="q${i}" value="${idx===0?"yes":"no"}"
        ${p.answers?.[i]===(idx===0)?"checked":""} required>${label}</label>`).join("")}</div></fieldset>`);
  openSheet(p.consent?"更新建档信息":"开始建档",form("intake",`
    ${note("请使用虚构情形。题目、授权文本与判断规则待机构审定。")}
    <div class="pair">
    ${field("产后时间",choose("period",["暂不填写","3 个月内","3–6 个月","6–12 个月","1 年以上"],p.period))}
    ${field("分娩方式",choose("delivery",["暂不填写","自然分娩","剖宫产","其他"],p.delivery))}
    </div>
    ${check("同意将试用档案保存在机构服务器，用于专业审核与训练记录，可在安全建档中撤回授权。","consent")}
    ${questions.join("")}
    ${note(p.status==="暂停待复核"?"更新档案不会解除暂停。":"提交后需要专业负责人审核，通过后方可跟练。")}`,"提交档案"),p);
}
function today(p){
  const pending=unsentReport===p.id;
  const approved = p.status==="已批准"&&!pending, paused = p.status==="暂停待复核";
  const viewPlan = p.plan?.blocks||[];
  const cards = state.courses.map(c=>{
    const slot = viewPlan.find(b=>b.course===c.id)?.slot;
    const done = p.done?.includes(c.id);
    return `<div class="row"><div class="who"><span class="avatar">${icon("audio")}</span>
        <div><h3>${h(c.title)}</h3><small>${slot?`${h(state.slots[slot])} · `:""}${duration(c.seconds)}</small></div></div>
      ${done?chip("已完成"):btn("开始跟练","start",c.id,"soft","play")}</div>`;
  });
  const message = {"待建档":"完成授权与问答后，提交档案供专业负责人审核。","待审核":"档案已提交，等待专业负责人审核。",
    "暂缓":"请在安全建档中查看审核意见。","暂停待复核":"跟练已暂停，等待专业负责人复核。"};
  return `<div class="columns">
    <div class="panel stack">${title("今日训练",chip(pending?"反馈未送达":p.status))}
    ${pending?`${note("身体不适反馈尚未确认送达，请联网后重新提交。","risk")}${btn("重新上报","discomfort","","tint-danger")}`:approved?`<p>试用方案 · 每周${h("日一二三四五六"[p.restDay])}休息</p>
      ${p.restToday?note("今天是休息日，课程已暂停。"):`<div class="rows">${cards.join("")}</div>`}
      <div class="tools">${btn("AI 安排","proposal","","primary")}
      ${p.plan?`<small>已采用 · ${h(p.plan.model)}</small>`:""}</div>`:
    `${note(message[p.status]||"请查看安全建档。",paused?"risk":"")}
      ${p.status==="待建档"?btn("开始建档","intake","","primary"):btn("查看安全建档","tab","record","soft")}`}
    </div>
    <div class="panel stack"><h2>反馈与支持</h2>
      <p>${feedbackMessage}</p>
      ${btn("身体不适","discomfort","","tint-danger","alert")}
      ${btn("反馈技术问题","tech","","soft")}
      <small>技术反馈不会暂停训练资格。</small></div>
    </div>`;
}
function feedback(kind){
  const danger = kind==="身体不适";
  openSheet(kind,form("feedback",`${danger?note(feedbackMessage,"risk"):note("技术反馈不会暂停训练资格。")}
      ${field("情况说明",'<textarea name="reason" maxlength="240" required rows="4" placeholder="请使用虚构信息"></textarea>')}
      ${danger?'<p>提交成功后训练将暂停，等待专业负责人复核。</p>':""}`,danger?"上报并暂停训练":"提交技术反馈",danger),{kind});
}
function proposal(p){
  openSheet("AI 安排",form("proposal",`
    <p>本地模型只对可用时段排序。课程、时长和休息日沿用已批准的方案。</p>
    <fieldset><legend>可用时段（可多选）</legend><div class="switches">
    ${Object.entries(state.slots).map(([key,time])=>`<label><input type="checkbox" name="available" value="${h(key)}" checked>${slots[key]} ${h(time)}</label>`).join("")}
    </div></fieldset>
    ${field("每个时段可用时间",pick("minutes",{30:"30 分钟",45:"45 分钟",60:"60 分钟"},30))}
    ${field("时段偏好（选填）",'<input name="text" maxlength="120" placeholder="例如，我早上更方便">')}
    <small>留空按所选时段的先后顺序安排。请勿提供个人或健康信息。</small>`,"生成安排"),p);
}
function preview(p){
  const plan = state.proposal;
  openSheet("预览安排",form("adopt",`
    ${note(plan.confident?"已根据可用时段和偏好排序，请确认是否合适。":"时间偏好不明确，以下为备选安排。请先核对时段。")}
    <div class="rows">${plan.blocks.map(b=>{
      const c = state.courses.find(row=>row.id===b.course);
      return `<div class="row"><h3>${h(state.slots[b.slot])} · ${h(c.title)}</h3><small>${duration(c.seconds)}</small></div>`;
    }).join("")}</div>
    <small>每周${h("日一二三四五六"[p.restDay])}休息 · ${h(plan.model)}</small>
    ${btn("调整偏好","proposal","","soft")}`,"采用安排"),{id:plan.id,rev:p.rev});
}

function notify(message){
  clearTimeout(flashTimer);
  statusLine.textContent = message||"";
  if(message) flashTimer = setTimeout(()=>{statusLine.textContent=""},4500);
}
function showError(message){
  const area = (sheet.open?sheet:app).querySelector(".error");
  if(!area) return notify(message);
  area.textContent=message;
  area.focus();
}
function openSheet(label,content,context=null){
  stopAudio();
  active = context;
  sheet.innerHTML=`<div class="sheet-head"><h2 id="sheet-title">${h(label)}</h2>
    <button aria-label="关闭" class="circle" data-action="close">${icon("close")}</button></div>
    <div class="sheet-body">${content}${content.includes(errorField)?"":errorField}</div>`;
  if(!sheet.open) sheet.showModal();
  sheet.scrollTop=0;
  sheet.querySelector("[data-action=close]").focus({preventScroll:true});
}
function closeSheet(){
  stopAudio();
  active=null;
  sheet.close();
  sheet.replaceChildren();
}
function render(next,notice=""){
  closeSheet();
  if(state.user?.id!==next.user?.id||state.user?.role!==next.user?.role) tab="";
  state=next;
  if(!state.user||state.user.id!==unsentReport||state.patients?.[0]?.status==="暂停待复核") unsentReport=null;
  app.innerHTML=state.user?dashboard():login();
  document.title=state.user?`rui · ${titles[state.user.role]}`:"rui · 登录";
  notify(state.notice||notice);
}
const channel = typeof BroadcastChannel==="function"?new BroadcastChannel("rui-institution-session"):null;
channel?.addEventListener("message",()=>location.reload());
window.addEventListener("pagehide",()=>{
  closeSheet();
  app.replaceChildren();
  state={user:null};
});
window.addEventListener("pageshow",ev=>{ if(ev.persisted) location.reload() });

async function request(endpoint,body){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),endpoint==="pulse"?6500:17000);
  try{
    const response=await fetch("./api/"+endpoint,{
      credentials:"same-origin",cache:"no-store",redirect:"error",
      headers:{"Content-Type":"application/json","X-Rui":"1"},
      method:body===undefined?"GET":"POST",body:JSON.stringify(body),signal:controller.signal
    });
    const result=await response.json().catch(()=>null);
    if(!response.ok||!result) throw Object.assign(new Error(result?.error||"服务器暂未响应，请稍后重试。"),{status:response.status});
    return result;
  }catch(error){
    if(error.status) throw error;
    throw new Error("未能连接服务器，请检查网络并刷新后重试。");
  }finally{ clearTimeout(timer) }
}
const success={
  accounts:"账号已创建，首次登录需修改密码。",reset:"密码已重置，原会话已失效。",access:"账号状态已更新。",
  assign:"已保存分配。",review:"已保存签署记录。",resolve:"技术反馈已处理。",intake:"已提交档案。",withdraw:"授权已撤回。",
  feedback:"反馈已提交。",adopt:"已采用时段安排。",book:"预约已提交，等待前台确认。",
  cancel:"预约已取消。",visit:"预约已更新。",logout:"已退出登录。",finish:"本次跟练已记录。"
};
function submission(formNode){
  const f=new FormData(formNode);
  const api=formNode.dataset.api;
  const {id,rev}=active||{};
  const text=key=>String(f.get(key)||"").trim();
  switch(api){
    case "login": return {username:text("username"),password:f.get("password")};
    case "password":
      if(f.get("newPassword")!==f.get("confirmPassword")) throw Error("两次输入的新密码不一致，请重新输入。");
      return {oldPassword:f.get("oldPassword"),newPassword:f.get("newPassword")};
    case "accounts": return {username:text("username"),display:text("display"),role:f.get("role"),password:f.get("password")};
    case "reset": return {id,password:f.get("password")};
    case "access": return {id,enabled:!active.enabled};
    case "assign": return {id,proId:text("proId")?Number(f.get("proId")):null};
    case "intake": return {rev,period:f.get("period"),delivery:f.get("delivery"),consent:f.has("consent"),
      answers:state.questions.map((_,i)=>f.get("q"+i)==="yes")};
    case "withdraw": return {rev};
    case "feedback": return {kind:active.kind,reason:text("reason")};
    case "review": return {id,rev,decision:f.get("decision")||"opinion",note:text("note"),password:f.get("password"),signed:f.has("confirm")};
    case "resolve": return {id,rev,reportId:active.reportId};
    case "proposal":
      if(!f.has("available")) throw Error("请至少选择一个可用时段。");
      return {rev,text:text("text"),minutes:Number(f.get("minutes")),available:f.getAll("available")};
    case "adopt": return {id,rev};
    case "book": return {date:f.get("date"),time:f.get("time")};
    case "cancel": return {id};
    case "visit": return {id,status:active.status};
    default: throw Error("操作已过期，请刷新后重试。");
  }
}
async function send(api,body,initial=false){
  if(busy) return;
  busy=true;
  const owner=sheet.open?sheet:app;
  owner.setAttribute("aria-busy","true");
  const submit=owner.querySelector('[type="submit"]');
  if(submit) submit.disabled=true;
  const error=owner.querySelector(".error");
  if(error) error.textContent="";
  try{
    const result=await request(api,body);
    if(["login","logout","password"].includes(api)) channel?.postMessage("changed");
    if(api==="intake"||api==="withdraw"||api==="adopt") tab="today";
    if(api==="book") tab="appointments";
    if(api==="feedback"&&body.kind==="身体不适") unsentReport=null;
    if(api==="proposal"){
      state=result;
      preview(result.patients[0]);
    }else if(api==="start"){
      state=result;
      startAudio(result.courses.find(c=>c.id===body.course),result.playback.id);
    }else{
      const changed=state.user&&result.user?.id!==state.user.id;
      render(result,api==="state"?(initial?"":changed?"会话已变更。":"已刷新。"):success[api]);
    }
  }catch(error){
    // A failed signature check can also respond with 401 while the session remains valid.
    const recheck=error.status===401&&["password","review"].includes(api);
    const stillSignedIn=recheck&&await request("state").then(s=>s.user?.id===state.user?.id).catch(()=>false);
    if(error.status===401&&api!=="login"&&!stillSignedIn){
      render({user:null},initial?"":"会话已结束，请重新登录。");
    }else{
      if(initial) render({user:null});
      if(api==="finish") stopAudio();
      if(api==="review") {
        const confirm=sheet.querySelector("input[name=confirm]");
        if(confirm) confirm.checked=false;
      }
      if(api==="feedback"&&body.kind==="身体不适"){
        unsentReport=state.user.id;
        if(tab==="today") document.getElementById("view").innerHTML=today(state.patients[0]);
        showError("不适反馈尚未确认送达。"+error.message+feedbackMessage);
      }else showError(error.message);
    }
  }finally{
    busy=false;
    owner.removeAttribute("aria-busy");
    if(submit) submit.disabled=false;
  }
}
function stopAudio(){
  const current=playback;
  if(!current) return;
  playback=null;
  clearInterval(current.timer);
  current.audio.pause();
  current.audio.removeAttribute("src");
  current.audio.load();
}
function stopWithMessage(current,message){
  if(playback!==current) return;
  stopAudio();
  openSheet("跟练已停止",`<div class="stack">${note(message,"risk")}${btn("刷新并查看状态","refresh","","primary")}
    ${btn("身体不适","discomfort","","tint-danger","alert")}</div>`);
}
async function pulse(current){
  if(playback!==current) return false;
  if(current.pending) return current.pending;
  current.pending=(async()=>{
    try{
      const result = await request("pulse",{id:current.id});
      if(result.ok!==true) throw Error("训练状态已变更，请刷新后重新查看。");
      return current===playback;
    }catch(error){
      stopWithMessage(current,error.message);
      return false;
    }finally{current.pending=null}
  })();
  return current.pending;
}
function startAudio(course,id){
  openSheet(course.title,`<div class="stack player">
    <div class="sound">${icon("audio")}</div>
    <progress max="${Number(course.seconds)}" value="0" aria-label="录音进度"></progress>
    <span id="elapsed">00:00 / ${duration(course.seconds)}</span>
    <p id="playing" role="status">正在加载录音…</p>
    ${errorField}${btn("播放录音","toggle","","primary wide","play")}
    <div class="pair">${btn("结束本次","close","","soft") }${btn("身体不适","discomfort","","tint-danger","alert")}</div>
    <small>试用录音 · 播放结束后记录本次跟练。提前结束不计完成。</small></div>`);
  const audio=new Audio();
  const current={audio,id,max:0};
  playback=current;
  const toggle=sheet.querySelector("[data-action=toggle]");
  const hint=sheet.querySelector("#playing");
  const elapsed=sheet.querySelector("#elapsed");
  const progress=sheet.querySelector("progress");
  function sync(){
    if(playback!==current) return;
    hint.textContent=audio.paused?"已暂停":"正在播放";
    toggle.innerHTML=audio.paused?icon("play")+"继续播放":icon("pause")+"暂停播放";
  }
  audio.onplaying=sync;
  audio.onpause=sync;
  audio.onerror=()=>stopWithMessage(current,"录音未能加载，请检查网络并刷新。");
  audio.onseeking=()=>{if(audio.currentTime>current.max+.25) audio.currentTime=current.max};
  audio.onratechange=()=>{if(audio.playbackRate!==1) audio.playbackRate=1};
  audio.ontimeupdate=()=>{
    if(playback!==current||audio.seeking) return;
    current.max=Math.max(current.max,audio.currentTime);
    progress.value=audio.currentTime;
    elapsed.textContent=duration(audio.currentTime)+" / "+duration(course.seconds);
  };
  audio.onended=()=>{
    if(playback!==current) return;
    stopAudio();
    toggle.disabled=true;
    hint.textContent="播放已结束，正在核验记录…";
    send("finish",{id});
  };
  current.timer=setInterval(()=>pulse(current),8000);
  audio.src=course.audio;
  audio.play().catch(()=>{ if(playback===current) hint.textContent="请点击下方按钮开始播放。" });
}
async function toggleAudio(){
  const current=playback;
  if(!current) return;
  if(!current.audio.paused){current.audio.pause();return}
  if(await pulse(current)){
    try{await current.audio.play()}catch{showError("无法继续播放，请检查网络后重试。")}
  }
}
window.addEventListener("offline",()=>{
  if(playback) stopWithMessage(playback,"网络已断开，暂时无法确认训练状态。");
});
document.addEventListener("visibilitychange",()=>{
  if(playback&&!document.hidden) pulse(playback);
});
function handle(action,id){
  const account=()=>state.users?.find(u=>String(u.id)===id);
  const patient=state.patients?.[0];
  switch(action){
    case "close": return closeSheet();
    case "refresh": return send("state");
    case "tab":
      tab=id;
      render(state);
      app.querySelector("nav [aria-current]")?.focus({preventScroll:true});
      return;
    case "me": return openSheet("我的账号",`<div class="stack">
      <div><h3>${h(state.user.display)}</h3><p>${h(state.user.username)} · ${roles[state.user.role]}</p></div>
      ${state.user.mustChange?"":btn("修改密码","password","","soft","lock")}
      ${btn("退出登录","logout","","tint-danger")}</div>`);
    case "logout": return send("logout",{});
    case "password": return openSheet("修改密码",changePassword());
    case "new-account": return newAccount();
    case "manage": return manage(account());
    case "access": {
      const u=account(), label=u.enabled?"停用账号":"启用账号";
      return openSheet(label,form("access",`<p>${h(u.display)} · ${h(u.username)}</p>
        ${note(u.enabled?"停用后，此账号将退出登录，无法继续访问。":"启用后，此账号可按原角色登录。")}`,label,u.enabled),u);
    }
    case "reset": {
      const u=account();
      return openSheet("重置密码",form("reset",`<p>${h(u.display)} · ${h(u.username)}</p>
        ${pwd("password","设置临时密码")}${check("确认重置密码并结束此账号的原有会话。")}`,"确认重置"),u);
    }
    case "review": return review(state.patients.find(p=>String(p.id)===id));
    case "resolve": return resolveIssue(active,id);
    case "intake": return intake(patient);
    case "withdraw": return openSheet("撤回授权",form("withdraw",
      note("撤回授权后无法继续训练。重新建档并通过审核后才可恢复。","risk"),"确认撤回",true),patient);
    case "discomfort": return feedback("身体不适");
    case "tech": return feedback("技术问题");
    case "proposal": return proposal(patient);
    case "start": return unsentReport===patient.id?feedback("身体不适"):send("start",{course:id,rev:patient.rev});
    case "toggle": return toggleAudio();
    case "book": return booking();
    case "cancel": case "arrive": case "confirm": return visit(state.appointments.find(a=>String(a.id)===id),action);
  }
}
document.addEventListener("click",event=>{
  const button=event.target.closest("button[data-action]");
  if(!button||button.disabled||busy) return;
  handle(button.dataset.action,button.dataset.id);
});
sheet.addEventListener("cancel",event=>{event.preventDefault();if(!busy) closeSheet()});
document.addEventListener("submit",event=>{
  event.preventDefault();
  if(busy) return;
  try{send(event.target.dataset.api,submission(event.target))}
  catch(error){showError(error.message)}
});
document.addEventListener("input",event=>{
  if(event.target.id!=="search") return;
  const key=event.target.value.trim().toLowerCase();
  let count=0;
  for(const row of app.querySelectorAll("[data-search]")){
    row.hidden=!row.dataset.search.toLowerCase().includes(key);
    if(!row.hidden) count++;
  }
  document.getElementById("no-match").hidden=count>0;
});
send("state",undefined,true);
