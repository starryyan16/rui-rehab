"use strict";
function patientOverview(){
  const p=me(),available=R.allowed(p,today),dayOff=R.rest(p,today)&&R.eligible(p);
  const next=available?p.daily.find(id=>!R.finished(p,today,id)):null;
  const title=next?R.courses[next].title:dayOff?"今天是休息日":available?"今日训练已完成":R.gate(p);
  const subtitle=next?`阶段一 · 基础感知　${R.clock(R.courses[next].duration)}`:dayOff?"休息日不影响连续记录。":available?"可以在记录中回顾本次训练。":p.pause?"请等待专业人员复核。":"请先核对建档及方案状态。";
  const primary=next?btn(resumePoint(next)>0?"继续跟练":"开始跟练","course:"+next,"primary","play"):R.eligible(p)?btn("查看记录","nav:records","primary","chart"):btn("查看状态","safety","soft","shield");
  return `<section class="panorama patient-hero">${lakeArt}<div class="scenery-text">
    <div class="dateline">${R.md(today)}<span class="greeting-weekday"> ${R.weekday(today)}</span> · ${h(p.name)}，<span class="salute">${greeting()}</span></div>
    <h2>${h(title)}</h2><p>${h(subtitle)}</p>${primary}
    </div></section>`;
}
function courseCard(){
  const p=me(),count=R.usage(p,today),active=R.allowed(p,today);
  const schedule=R.scheduleAt(p,today);
  const rows=p.daily.map(id=>{
    const c=R.courses[id],done=R.finished(p,today,id);
    const block=schedule?.blocks.find(b=>b.courses.includes(id));
    return row("course:"+id,c.title,(block?block.time+" · ":"")+c.version+" · "+R.clock(c.duration),c.icon,c.color,done?status("已完成"):active?`<span class="play-circle">${icon("play",18)}</span>`:icon("lock",18));
  }).join("");
  return panel("今日训练",`<div class="rows">${active?rows:
    `<div class="pad">${notice(R.eligible(p)?"今天安排休息，无需跟练。":p.pause?"训练已暂停，等待专业人员完成复核。":"方案尚不可用，请先查看安全建档。",p.pause?"red":"blue",p.pause?"alert":"shield")}</div>`}</div>
    <div class="panel-link">${link("查看本周计划","nav:plan")}</div>`,
    active?chip(count.done+" / "+count.total+" 已完成",count.done===count.total?"green":"blue"):status(R.gate(p)));
}
function safetyActions(){
  return `<div class="panel safety-actions">
    ${row("discomfort","身体不适","上报后立即暂停，等待专业复核","heart","red","","red-link")}
    ${row("tech","技术反馈","播放或操作问题不会暂停训练","headphones","grey")}
    </div>`;
}
function patientHome(){
  const p=me(),next=myBookings().find(b=>R.follow(b)||b.status==="已确认"&&R.when(b).slice(0,10)>=today);
  const clips=R.content.filter(c=>data.published.includes(c.id)).slice(0,2);
  const paths=[["safety","安全建档","shield","blue"],["ai","AI 安排","spark","purple"],["nav:records","训练记录","chart","mint"],["new-book","预约到店","calendar","orange"]];
  return `<div class="stack patient-home">
    ${patientOverview()}
    <div class="columns"><div class="stack">
    <div class="shortcuts panel">${paths.map(([cmd,label,glyph,color])=>`<button type="button" ${action(cmd)}>${boxIcon(glyph,color,24)}<span>${label}</span></button>`).join("")}</div>
    ${courseCard()}
    ${safetyActions()}
    </div>
    <div class="stack">
    ${panel("我的预约",next?visitItem(next):row("new-book","预约到店","选择项目和时间","calendar","blue"),link("全部","nav:visits"))}
    ${panel("康复科普",clips.length?clips.map(articleRow).join(""):empty("暂无已发布的科普","","book"),link("全部","nav:library"))}
    ${row("nav:records","连续有效训练 "+R.streak(p,today)+" 天","累计 "+p.effective.length+" 个有效训练日","chart","mint","","panel")}
    </div></div></div>`;
}
function planPage(){
  const p=me(),plan=R.scheduleAt(p,today);
  return `<div class="stack">${subhead("本周计划",R.md(R.monday(today))+" 至 "+R.md(R.day(R.monday(today),6)),btn("AI 安排","ai","soft","spark"))}
    <div class="columns"><div class="stack">
    ${panel("每周安排",R.eligible(p)?`<div class="week-plan">${R.days(R.monday(today),7).map(d=>{
      const rest=R.rest(p,d),done=p.effective.includes(d);
      const upcoming=d<p.approvedOn;
      const schedule=R.scheduleAt(p,d)?.blocks.map(b=>b.time+" "+b.courses.map(k=>R.courses[k].title).join("、")).join(" · ");
      return `<div class="plan-day ${d===today?"chosen":""}"><div><strong>${d===today?"今天":R.weekday(d)}</strong><small>${R.md(d)}</small></div>
      <div>${upcoming?"方案尚未生效":rest?"休息日":h(schedule||p.daily.map(k=>R.courses[k].title).join("、"))}</div>
      ${upcoming?chip("未安排"):rest?chip("休息"):done?status("已完成"):d===today?btn("跟练","nav:today","soft"):chip(d<today?"未完成":"待训练")}</div>`;
    }).join("")}</div>`:`<div class="pad">${notice("请先核对授权及评估状态。暂停或未获批期间不能开始训练或生成安排。","orange","shield") }${row("safety","查看安全建档")}</div>`,
      plan?chip("v1."+plan.version,"blue"):"")}</div>
    <div class="stack">${panel("方案信息",`<div class="pad stack tight"><div class="spread"><strong>专业评估</strong>${status(R.gate(p))}</div>
      ${p.approved?kv([["当前阶段","阶段一 · 基础感知"],["批准日期",p.approvedOn],["批准人","演示专业负责人"],["休息日","周"+R.week[p.rest]]]):""}
      ${hint("训练内容为虚构方案演示，正式参数待专业机构提供。")}</div>`)}
    ${arrangementLog(p)}
    ${safetyActions()}</div></div></div>`;
}
function aiSheet(slots,minutes){
  const p=me(),prev=R.scheduleAt(p,today);
  if(!R.eligible(p)){
    sheet("AI 安排",`<div class="stack tight">${notice("待评估、未授权或暂停期间不能生成新安排。","orange","shield")}
      ${prev?kv([["最近采用","v1."+prev.version],["训练时段",prev.blocks.map(b=>b.time).join("、")]]):""}
      ${btn("查看安全建档","safety","soft wide")}</div>`);return;
  }
  const selected=slots||prev?.slots||["am","pm"];
  sheet("AI 安排",`<div class="stack tight">
    ${notice("本地规则演示。只安排已获批课程的时段，保留休息日，不改变动作、时长或次数。","blue","spark")}
    <fieldset><legend>方便的时段，可多选</legend>
    ${Object.entries(R.slots).map(([k,time])=>check("slot",R.slotNames[k]+"　"+time,selected.includes(k),false).replace('name="slot"','name="slot" value="'+k+'"')).join("")}</fieldset>
    ${select("每次方便的时间","minutes",[15,20,30,45,60].map(n=>[String(n),n+" 分钟"]),String(minutes||prev?.minutes||30))}
    ${hint("生成后，你可以先查看本周安排，再决定是否采用。")}
    ${prev?btn("一周回顾","weekly-review","soft wide","chart"):""}
  </div>`,{observe:s=>[formSubject(s,p.id),R.profile(s,p.id)?.plans],submit:"生成本周安排",save:f=>previewPlan(f.getAll("slot"),Number(f.get("minutes")))});
}
function previewPlan(slots,minutes){
  const p=me(),prev=R.scheduleAt(p,today);
  let plan;
  try{plan=R.plan(p,slots,minutes,today);}catch(e){return setError(e.message);}
  const tooLong=!R.fits(plan);
  const explanation=plan.blocks.length>1?"可用时间少于两节录音的总时长，已分到不同时间。":"按照选择的可用时段，保留原有课程顺序。";
  sheet("本周安排预览",`<div class="stack tight"><div class="spread"><h3>阶段一 · 基础感知</h3>${chip("v1."+plan.version,"blue")}</div>
    ${kv(plan.blocks.map(b=>[b.time+" "+R.slotNames[b.slot],b.courses.map(k=>R.courses[k].title).join("、")]))}
    ${weekPreview(p,plan)}
    ${hint("每周"+R.week[p.rest]+"休息。新安排从采用当天开始，过去的安排保留原样。")}
    ${tooLong?notice("当前时段放不下完整录音，请调整时段或可用时间。","orange"):""}
    <h3>为什么这样安排</h3><p>${explanation}所有必做课程均来自当前已批准的演示方案。</p>
    ${prev?notice("对比 v1."+prev.version+"，"+R.difference(prev,plan)):""}
    ${scheduleChecks(p,plan)}
    ${btn("修改时段","ai-again:"+slots.join(",")+"|"+minutes,"soft wide")}</div>`,
    {observe:s=>[formSubject(s,p.id),R.profile(s,p.id)?.plans],submit:tooLong?"":"采用安排",save:tooLong?null:()=>act({type:"plan",slots,minutes})});
}
function calendarView(p){
  const m=ui.recordMonth+"-01",count=new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5,7)),0)).getUTCDate();
  const dates=R.days(m,count);
  return `<div class="month-head">${ib("上个月","month:-1","left")}<strong>${m.slice(0,4)}年${Number(m.slice(5,7))}月</strong>${ib("下个月","month:1","right")}</div>
    <div class="month-grid">${Array.from("一二三四五六日").map(x=>`<small>${x}</small>`).join("")}
    ${dates.map((d,i)=>`<button type="button" class="${p.effective.includes(d)?"effective":""} ${d===today?"now":""}" ${action("record-day:"+d)} ${!i?'style="grid-column:'+((R.dow(m)+6)%7+1)+'"':""} aria-label="${R.md(d)} ${p.effective.includes(d)?"有效训练日":"查看详情"}">${i+1}</button>`).join("")}</div>
    <div class="month-legend"><i></i>有效训练日<span>本月 ${dates.filter(d=>p.effective.includes(d)).length} 天</span></div>`;
}
function records(){
  const p=me();
  return `<div class="stack">${subhead("训练记录","完成当天全部必做课程后自动计入有效训练日。")}
    <div class="columns"><div class="stack">
      <div class="panel metrics">${[["累计有效",p.effective.length],["连续有效",R.streak(p,today)],["最近 7 天",R.days(R.day(today,-6),7).filter(d=>p.effective.includes(d)).length]].map(([label,count])=>`<div><small>${label}</small><div><b>${count}</b> 天</div></div>`).join("")}</div>
      <div class="panel">${calendarView(p)}</div></div>
      <div class="stack">${panel("训练感受",p.feedback.length?auditList(p.feedback.slice(-8).reverse().map(f=>({label:f.feel,who:R.courses[f.course].title,date:f.date}))):empty("暂无反馈","跟练完成后可记录当次感受。","heart"))}
      ${campaignCard()}</div>
    </div></div>`;
}
function recordDay(d){
  const p=me(),items=p.history.filter(e=>e.date===d);
  sheet(R.md(d)+" · 训练详情",`<div class="stack tight">
    ${p.effective.includes(d)?notice("当天已完成全部必做课程。","green","checkCircle"):hint(R.rest(p,d)?"这是休息日。":"当天暂无有效训练记录。")}
    ${items.length?kv(items.map(e=>[R.courses[e.course]?.title||"训练",e.complete?"已完成":"已练 "+R.clock(e.at)])):hint("暂无分节记录。")}
    ${p.feedback.filter(f=>f.date===d).map(f=>hint(R.courses[f.course].title+" · "+f.feel)).join("")}
    ${btn("返回记录","close","soft wide")}</div>`);
}
function mine(){
  const p=me();
  return `<div class="stack">${subhead("我的","",btn("切换身份","account","soft","users"))}
  <div class="columns"><div class="stack">
    <section class="panel"><div class="pad spread">${userline(p)}${status(R.gate(p))}</div>
    ${row("safety","安全建档","核对档案及专业评估状态","shield","blue")}
    ${row("reports","反馈记录","查看上报与处理进度","chat","mint")}
    ${row("consent","授权管理",p.consent?"演示已授权":"未授权","lock","purple")}
    ${row("ai","AI 本周安排","","spark","purple")}
    ${row("nav:visits","我的预约","","calendar","orange")}
    ${row("nav:library","康复科普","","book","blue")}
    ${row("nav:records","训练记录","","chart","mint")}</section>
    ${safetyActions()}</div>
    <div class="stack">${campaignCard()}
    <section class="panel">${row("display","显示设置","大字、对比度与动效","gear","blue")}${row("about","关于 rui","演示说明及数据范围","info","grey")}</section></div></div></div>`;
}
