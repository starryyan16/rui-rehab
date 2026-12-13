"use strict";
function userRows(){
  const q=ui.filters.users.trim().toLowerCase();
  const subset=data.users.filter(p=>[p.name,p.id,p.phone].some(v=>v.toLowerCase().includes(q))&&(ui.role==="desk"||!ui.filters.type||R.gate(p)===ui.filters.type));
  return `<div class="list-title"><h3>用户列表</h3><span>共 ${subset.length} 位</span></div>${subset.map(p=>{
    const items=data.bookings.filter(b=>b.uid===p.id && b.status!=="已取消");
    return `<button type="button" class="person-row" ${action("user:"+p.id)}>
    ${userline(p)}<div class="person-count">${items.length} 次预约</div>
    <div class="person-count">${ui.role==="desk"||!p.consent?"":p.effective.length+" 天有效训练"}</div>
    ${ui.role==="desk"?chip("档案","grey"):status(R.gate(p))}
    ${icon("right",16)}</button>`;
  }).join("")||empty("未找到用户","请尝试其他昵称或编号。") }`;
}
function users(){
  return `<div class="stack">${subhead("用户档案","演示档案使用虚构昵称和号码。",btn("建立档案","add-user","primary","plus"))}
    <section class="panel"><div class="query">${searchInput("user-query","搜索昵称、编号或演示号码",ui.filters.users)}</div>
    ${ui.role==="desk"?"":filters([["","全部"],"方案已批准","待评估","暂停待复核","待复核","待授权"],ui.filters.type,"user-filter")}
    <div id="user-results">${userRows()}</div></section></div>`;
}
function userDetail(id,track=false){
  const p=R.profile(data,id);
  const records=activeBookings().filter(b=>b.uid===p.id).sort((a,b)=>R.when(b).localeCompare(R.when(a)));
  const review=p.requested||p.pause;
  const info=ui.role==="desk"?"":`<div class="spread"><h3>居家训练</h3>${status(R.gate(p))}</div>${kv([["健康信息授权",p.consent?"演示已授权":"未授权"],...(p.consent?[["有效训练日",p.effective.length+" 天"],["最近有效日",p.effective.at(-1)||"暂无"],["方案",p.approved?"阶段一 · 基础感知":"待评估"]]:[])])}
    ${ui.role==="pro"&&p.consent?professionalSummary(p):""}
    ${review?btn("查看复核事项","review:"+id,"soft wide","shield"):""}`;
  sheet("用户档案",`<div class="stack tight">
    <div class="spread">${userline(p)}${chip(id.toUpperCase())}</div>
    ${info}
    <div><div class="spread"><h3>预约记录</h3>${link("新增预约","register:"+p.id)}</div>
    ${records.length?records.slice(0,6).map(visitItem).join(""):hint("暂无有效预约。")}</div>
    ${ui.role!=="desk"?btn("查看该用户的演示页面","as-patient:"+p.id,"soft wide","phone"):""}
    </div>`);
  if(track&&ui.role==="pro"&&!ui.patient){
    const form=$("dialog-form");form.dataset.trackUser=id;
    const summary=form.querySelector("details");
    if(summary)summary.open=true;
  }
}
function reviews(){
  const list=reviewList(),tech=techList(),filter=ui.filters.review;
  const type=p=>p.pause?"pause":"assessment";
  let body=list.filter(p=>!filter||type(p)===filter).map(p=>`<button class="person-row review-row" type="button" ${action("review:"+p.id)}>
      ${userline(p,p.pause?"身体不适反馈":"方案审核")}${status(R.gate(p))}${icon("right",16)}
    </button>`).join("");
  if(!filter||filter==="tech")body+=tech.map(item=>`<button class="person-row review-row" type="button" ${action("tech-view:"+item.id)}>
    ${userline(R.profile(data,item.uid),"技术反馈 · "+item.date)}${status("待处理")}${icon("right",16)}</button>`).join("");
  const reviewed=data.audit.filter(a=>a.label.includes("批准")||a.label.includes("复核")||a.label.includes("暂缓")||a.label.includes("技术反馈已处理"));
  return `<div class="stack">${subhead("训练管理","身体不适上报后立即暂停。技术问题不影响训练状态。",btn(R.roleNames[ui.role],"account","soft","person"))}
    <div class="columns"><section class="panel"><div class="panel-head"><h2>等待处理</h2></div>
    ${filters([["","全部"],["pause","身体不适"],["assessment","方案审核"],["tech","技术反馈"]],filter,"review-list")}
    ${body||empty("当前没有待处理事项","","checkCircle")}</section>
    <div class="stack">${panel("复核记录",auditList(reviewed,"完成模拟复核后，处理记录会出现在这里。"))}
    ${notice("只有专业负责人能在演示中签署复核或批准方案。实际复核标准、审核资质与评估内容待机构确认。","blue","shield")}</div></div></div>`;
}
function reviewDetail(id){
  if(ui.patient||ui.role==="desk")return;
  const p=R.profile(data,id), pro=ui.role==="pro",reports=data.reports.filter(r=>r.uid===id&&r.kind==="身体不适"&&r.status==="待复核");
  const flagged=p.screen?.some(Boolean);
  const valid=p.consent && p.screen && (p.pause||!flagged);
  const label=p.pause?"模拟复核并解除暂停":"模拟批准方案";
  const details=!pro?notice("当前为管理员。专业评估资料和复核签署仅向专业负责人展示。"):!p.consent?notice("用户未授权，无法查看健康资料或签署。","orange"):
    `${kv([["资料状态",p.screen?"已完成问答":"未完成建档"],["问答提示",flagged?"有待核实的回答":"无待核实提示"],["产后时间",p.profile.period||"未填写"],["分娩方式",p.profile.delivery||"未填写"],["方案",p.approved?"阶段一 · 基础感知":"演示方案 v1 · 待评估"]])}
    ${reports.map(report=>notice(report.reason+" · "+report.date+" · "+report.id,"red","heart")).join("")}
    ${answerDetails(p)}${signoffHistory(p)}
    ${flagged?notice("问答仍有待核实项目。即使解除暂停，也需重新评估并批准后才能开始。","orange"):""}
    ${notice("此处仅模拟机构专业人员完成线下复核后的签署，不构成实际处方。正式方案待专业机构提供。","blue","shield") }`;
  sheet(p.pause?"不适复核":"方案审核",`<div class="stack tight">
    <div class="spread">${userline(p)}${status(R.gate(p))}</div>${details}
    ${!pro?btn("切换至专业负责人","switch-pro:"+p.id,"primary wide","person"):valid?`
      ${select("演示处理结论","decision",[["keep","继续暂缓"],["continue",label]],"keep")}
      ${field("专业备注（选填）",'<textarea name="memo" rows="2" maxlength="160" placeholder="仅填写虚构内容，备注只在专业负责人界面显示"></textarea>')}
      ${check("signed","已模拟完成专业复核，确认签署本次结论") }`:btn("返回待办","close","soft wide")}
    </div>`,{observe:s=>[formSubject(s,id),s.reports.filter(r=>r.uid===id&&r.kind==="身体不适"),s.signoffs.find(e=>e.uid===id)?.id],submit:pro&&valid?"签署演示结论":"",save:form=>act({type:"review",uid:id,reviewIds:reports.map(r=>r.id),decision:form.get("decision"),memo:form.get("memo"),signed:form.has("signed")})});
  const form=$("dialog-form");
  if(pro&&valid){
    const invalidate=()=>{
      if(!form.elements.signed.checked)return;
      form.elements.signed.checked=false;
      $("form-error").textContent="结论或备注已修改，请重新确认签署。";
    };
    form.elements.decision.addEventListener("change",invalidate);
    form.elements.memo.addEventListener("input",invalidate);
    form.elements.signed.addEventListener("change",()=>{$("form-error").textContent="";});
  }
}
function techDetail(id){
  const item=data.reports.find(r=>r.id===id&&r.kind==="技术问题");
  if(!item)return;
  sheet("技术反馈",`<div class="stack tight">${userline(R.profile(data,item.uid))}${kv([["提交日期",item.date],["问题",item.reason],["状态",item.status]])}
  ${notice("处理技术反馈不会改变用户的训练状态。")}</div>`,{observe:s=>s.reports.find(r=>r.id===id),submit:"标记为已处理",save:()=>act({type:"resolve",uid:item.uid,report:id})});
}
function auditList(items,blank="暂无操作记录"){
  return items.length?`<ul class="logs">${items.map(item=>`<li><div><strong>${h(item.label)}</strong><small>${h(item.who)}${item.details?" · "+h(item.details):""}</small></div><time>${R.md(item.date)}</time></li>`).join("")}</ul>`:empty(blank,"","log");
}
function showTasks(){
  const items=tasks().filter(task=>ui.role!=="desk"||task[0].startsWith("book-")||task[0].endsWith("tech"));
  sheet("全部待办",`<div class="rows">${items.map(([cmd,title,glyph,color,n])=>row(cmd,title,"",glyph,color,chip(n+" 项",n?color:"grey"))).join("")}</div>`);
}
function notifications(){
  const messages=messageList();
  sheet("通知",`<div class="stack tight">
    ${messages.length?messages.map(m=>row("message:"+m.id,m.text,m.note,m.icon,m.color,!data.read.includes(m.id)?'<span class="unread" aria-label="未读"></span>':"")).join(""):empty("暂无新通知","","bell")}
    ${messages.some(m=>!data.read.includes(m.id))?btn("全部标为已读","mark-read","soft wide"):""}
    </div>`);
}
function messageList(){
  if(ui.patient){
    return data.audit.filter(a=>a.uid===ui.uid&&(a.role?a.role!=="patient":a.who!==me().name)).slice(0,15).map(a=>{
      const id=a.details.split(" ")[0],booking=R.booking(data,id);
      const report=/技术反馈|模拟复核/.test(a.label);
      return {text:a.label,note:booking?a.details:a.date,cmd:booking?"booking:"+id:report?"reports":"nav:plan",
        icon:booking?"calendar":report?"chat":"bell",color:"blue",id:"user-"+ui.uid+"-"+a.id};
    });
  }
  const canceled=data.audit.filter(a=>a.label==="预约已取消"&&a.role==="patient"&&R.booking(data,a.details.split(" ")[0])).slice(0,8);
  return [...(ui.role==="desk"?[]:reviewList().map(p=>({text:p.pause?"身体不适待复核":"方案待审核",note:p.name,cmd:"review:"+p.id,icon:p.pause?"heart":"clipboard",color:p.pause?"red":"purple",id:"review-"+p.id+"-"+(data.audit.find(a=>a.uid===p.id&&/提交身体不适|更新安全档案|复核|暂缓/.test(a.label))?.id||0)}))),
    ...pending().map(b=>({text:b.status==="待确认"?"新预约待确认":"改期待确认",note:R.profile(data,b.uid).name+" · "+R.fmt(b.intent),cmd:"booking:"+b.id,icon:"calendar",color:"blue",id:b.id+"-"+b.rev})),
    ...techList().map(r=>({text:"技术反馈",note:R.profile(data,r.uid).name,cmd:"tech-view:"+r.id,icon:"chat",color:"orange",id:r.id})),
    ...canceled.map(a=>({text:"用户已取消预约",note:a.who+" · "+a.details,cmd:"booking:"+a.details.split(" ")[0],icon:"calendar",color:"grey",id:"cancel-"+a.id}))].map(m=>({...m,id:ui.role+"-"+m.id}));
}
