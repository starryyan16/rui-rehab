"use strict";
function bookSheet({id="",mode="",source="自助预约",content="",uid="",selectedDay="",selectedTime="",staffName=""}={}){
  const b=id?R.booking(data,id):null;
  const isAdmin=!ui.patient,approve=mode==="confirm",editing=mode==="reschedule",creating=!b;
  const p=b?R.profile(data,b.uid):uid?R.profile(data,uid):me();
  const heading=approve?"确认到店时间":editing?"申请改期":isAdmin?"新增预约":"预约到店";
  const original=b?.status==="已确认"?b.confirmed:b?.intent;
  const date=original?.slice(0,10) || selectedDay || (isAdmin?(ui.dates.bookings||today):R.day(today,1));
  const activity=source==="打卡领取";
  const expiry=b?.expiry||(activity?p.claim?.expires||R.day(today,data.config.validDays-1):"");
  const nearest=date<today?today:expiry&&date>expiry&&expiry>=today?expiry:date;
  const time=original?.slice(11)||selectedTime;
  const officeBook=creating&&isAdmin;
  const project=b?.project || (activity?p.claim?.project||data.config.project:R.projects[0]);
  const chooseProject=creating&&!activity&&source!=="科普预约";
  const fields=`<div class="stack tight">
    ${officeBook?select("预约用户","uid",data.users.map(person=>[person.id,person.name+" · "+masked(person)]),p.id):userline(p)}
    ${chooseProject?select("预约项目","project",R.projects,project,"required"):kv([["预约项目",project],...(b?.confirmed?[["已确认时间",R.fmt(b.confirmed)]]:[]),...(approve?[["用户意向",R.fmt(b.intent)]]:[])])}
    ${isAdmin&&!editing?select("治疗师","therapist",R.people,b?.therapist||staffName||R.people[0]):""}
    <div class="form-pair">${input(isAdmin&&!editing?"到店日期":"意向日期","date",nearest,"date",`required min="${today}"${expiry?` max="${expiry}"`:""}`)}
    ${input(isAdmin&&!editing?"到店时间":"意向时间","time",time,"time","required")}</div>
    <div class="time-options" role="group" aria-label="常用时间">${R.times.map(t=>`<button type="button" ${action("pick-time:"+t)} aria-pressed="${time===t}">${t}</button>`).join("")}</div>
    <div id="availability" aria-live="polite"></div>
    ${editing&&b.confirmed?notice("新时间确认前，原到店时间仍然保留。"):""}
    ${expiry?notice("预约有效期至 "+R.md(expiry)+"。"):""}
    ${ui.patient&&creating?check("contact","同意门店就本次预约联系我（演示，不会实际联系）"):""}
    ${hint("南塘店 · 北京时间。仅使用虚构资料，展示时段不代表实际号源。")}
    </div>`;
  sheet(heading,fields,{submit:approve?"确认预约":editing?"提交改期":officeBook?"登记并确认":"提交预约",
    observe:s=>[R.profile(s,p.id)?.id,b?R.booking(s,b.id):null,activity?[s.config,R.profile(s,p.id)?.claim]:null,content&&s.published.includes(content)],
    back:b?"booking:"+b.id:"",save:form=>{
      const a={type:mode||(officeBook?"register":"submit"),id,rev:b?.rev,uid:form.get("uid")||p.id,project:form.get("project")||project,source,content,date:form.get("date"),time:form.get("time"),therapist:form.get("therapist"),contact:form.has("contact")};
      const result=act(a,{silent:true,update:false});
      if(!result)return;
      if(ui.patient){navigate("visits");}
      else{
        if(ui.tab==="home")ui.dates.agenda=a.date;
        if(ui.tab==="schedule")ui.dates.schedule=a.date;
        if(ui.tab==="appointments"&&!approve){ui.filters.status="";ui.filters.search="";ui.dates.bookings=a.date;}
        render();
      }
      showBooking(result.id,result.message);
    }});
  if(b)$("dialog-form").dataset.editing=b.id;
  setupAvailability(b,isAdmin&&!editing);
}
function showBooking(id,message=""){
  const b=R.booking(data,id);
  if(!b || (ui.patient&&b.uid!==ui.uid))return;
  const p=R.profile(data,b.uid);
  const change=R.canChange(b,today),verify=R.follow(b)&&!ui.patient;
  const arrive=!ui.patient&&b.status==="已确认"&&b.confirmed.slice(0,10)<=today;
  const billable=!ui.patient&&ui.role==="admin"&&b.status==="已到店";
  const order=billable?visitOrder(b):null;
  const items=[["预约编号",b.id],["预约项目",b.project],["门店","南塘店"],["治疗师",b.therapist]];
  if(b.confirmed)items.push(["到店时间",R.fmt(b.confirmed)]);
  if(!b.confirmed||b.intent!==b.confirmed)items.push([b.status==="改期待确认"?"新意向时间":"意向时间",R.fmt(b.intent)]);
  items.push(["预约来源",b.source]);
  const article=R.content.find(item=>item.id===b.content);
  if(article)items.push(["来源内容",article.title]);
  if(order)items.push(["关联订单",order["订单编号"]+" · "+order["状态"]],["演示实收","¥ "+Number(order["实收金额"]).toFixed(2)]);
  sheet("预约详情",`<div class="stack tight">
    ${message?notice(message,"green","checkCircle"):""}
    <div class="spread">${userline(p)}${status(b.status)}</div>
    ${kv(items)}
    ${b.status==="改期待确认"?notice("改期仍待确认，请暂时保留原到店安排。","orange","timeChange"):""}
    ${b.status==="待确认"&&!message?hint("待确认的意向时间尚未锁定。"):""}
    ${verify?btn("确认到店时间","confirm:"+id,"primary wide","check"):""}
    ${arrive?btn("登记到店","arrive:"+id,"primary wide","check"):""}
    ${billable?order?btn("查看关联订单","order-visit:"+id,"primary wide","money"):btn("到店开单","checkout-visit:"+id,"primary wide","money"):""}
    ${change?`<div class="form-pair">${btn("申请改期","reschedule:"+id,"soft") }${btn("取消预约","cancel:"+id,"soft text-danger")}</div>`:""}
    ${ui.patient&&R.follow(b)?btn("切到管理端确认","cross-admin:"+id,"subtle wide","laptop"):!ui.patient&&ui.role!=="desk"?btn("在用户端查看","cross-user:"+id,"subtle wide","phone"):""}
    ${bookingTimeline(b)}
    ${!change&&!verify&&!arrive?btn("完成","close","soft wide"):""}
    </div>`);
  $("sheet").dataset.booking=id;
}
function cancelBooking(id){
  const b=R.booking(data,id);
  sheet("取消预约",`<div class="stack tight">${userline(R.profile(data,b.uid))}${kv([["项目",b.project],["时间",R.fmt(R.when(b))]])}
    ${notice("取消后仍可在预约记录中查看。"+(b.expiry?"活动资格保留原到期日。":""),"orange","info")}
    ${btn("保留预约","booking:"+id,"soft wide")}</div>`,
    {observe:s=>R.booking(s,id),submit:"确认取消预约",danger:true,save:()=>act({type:"cancel",id,rev:b.rev})});
}
function visitItem(b){
  const moment=R.when(b);
  return `<button type="button" class="visit" ${action("booking:"+b.id)}>
  <span class="date-tile"><small>${Number(moment.slice(5,7))}月</small><b>${Number(moment.slice(8,10))}</b></span>
  <span class="row-text"><strong>${h(b.project)}</strong><small>${R.weekday(moment.slice(0,10))} ${moment.slice(11)} · 南塘店</small>
  ${b.status==="改期待确认"?`<small>申请改至 ${R.fmt(b.intent)}</small>`:""}</span>${status(b.status)}${icon("right",15)}</button>`;
}
function myBookings(){
  return data.bookings.filter(b=>b.uid===ui.uid).sort((a,b)=>R.when(a).localeCompare(R.when(b)));
}
function visits(){
  const all=myBookings(),upcoming=all.filter(b=>R.follow(b)||b.status==="已确认"&&R.when(b).slice(0,10)>=today);
  const past=all.filter(b=>!upcoming.includes(b)).reverse();
  return `<div class="stack">${subhead("我的预约","南塘店 · 时间以门店确认为准",btn("预约到店","new-book","primary","plus"))}
    <div class="columns"><div class="stack">
    ${panel("待到店",upcoming.length?upcoming.map(visitItem).join(""):empty("暂时没有待到店预约","选择项目和希望到店的时间。","calendar"))}
    ${panel("历史预约",past.map(visitItem).join("")||empty("还没有历史预约"))}</div>
    <div class="stack">${panel("可预约项目",`<div class="project-list">${R.projects.map((title,i)=>btn(title,"project:"+i,"project")).join("")}</div>`)}
    ${campaignCard()}</div></div></div>`;
}
function newUser(){
  sheet("建立演示档案",`<div class="stack tight">${input("虚构昵称","name","","text",'required maxlength="20" autofocus placeholder="请输入虚构昵称"') }
  ${notice("将自动分配演示号码。新用户需完成建档、授权和专业评估后才能训练。")}</div>`,
    {observe:()=>true,submit:"建立档案",save:form=>{
      const r=act({type:"add-user",name:form.get("name")});
      if(r)userDetail(r.id);
    }});
}
