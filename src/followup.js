"use strict";

function setupAvailability(visit,staffCheck){
  const form=$("dialog-form"),box=$("availability"),inputs=form.elements;
  const buttons=Array.from(form.querySelectorAll("[data-act^='pick-time:']"));
  const stateAt=(time,cutoff)=>{
    const uid=inputs.uid?.value||visit?.uid||ui.uid;
    const day=inputs.date.value;
    if(!R.validDate(day)||!time)return {};
    if(cutoff&&R.slotElapsed(day,time,today,cutoff))return {elapsed:true,msg:"所选时段已过，请选择之后的时间。"};
    const busy=R.occupied(data,uid,day+" "+time,visit?.id);
    if(busy.samePerson)return {msg:ui.patient?"这个时间你已有预约，请换个时间。":"该用户在这个时间已有预约，请换个时间。"};
    if(staffCheck&&busy.therapists.includes(inputs.therapist.value)){
      const other=R.people.filter(p=>!busy.therapists.includes(p));
      return {msg:inputs.therapist.value+" 此时已有预约。"+(other.length?"可以选择其他治疗师。":"请换个时间。"),other};
    }
    return {};
  };
  function refresh(){
    $("form-error").textContent="";
    const cutoff=ui.patient?R.beijingMinute():null;
    for(const control of buttons){
      const item=stateAt(control.textContent,cutoff);
      control.disabled=!!item.elapsed;
      control.classList.toggle("busy",!!item.msg);
      if(item.msg){
        control.title=item.msg;control.setAttribute("aria-description",item.msg);
      }else{
        control.removeAttribute("title");control.removeAttribute("aria-description");
      }
    }
    let {msg,other}=stateAt(inputs.time.value,cutoff);
    if(!inputs.time.value&&buttons.every(b=>b.disabled)){
      msg=inputs.date.max===today?"资格今天到期，常用时段已过。请向门店确认可约时间。":"今天的常用时段已过，可选择其他日期。";
    }
    box.innerHTML=msg?notice(msg,"orange","calendar")+(other?.length?`<div class="free-staff">${other.map(name=>btn("改为"+name,"choose-therapist:"+name,"soft")).join("")}</div>`:""):"";
  }
  form.addEventListener("input",refresh);
  form.addEventListener("change",refresh);
  form.addEventListener("rui-refresh",refresh);
  form.addEventListener("submit",refresh);
  refresh();
}

function bookingTimeline(b){
  if(!b.events?.length)return "";
  return `<details class="drawer">
    <summary>预约进程 <span>共 ${b.events.length} 条</span></summary>
    <ol class="activity-log">${b.events.slice().reverse().map(e=>{
      const at=e.status==="改期待确认"||e.status==="待确认"?"意向 "+R.fmt(e.intent):R.fmt(e.confirmed||e.intent);
      return `<li><strong>${h(e.label)}</strong><div>${h(at)}${e.confirmed?" · "+h(e.therapist):""}</div><small>${h(e.actor)} · ${h(e.date)}</small></li>`;
    }).join("")}</ol></details>`;
}

function answerDetails(p){
  if(ui.patient||ui.role!=="pro"||!p.consent||!R.screened(p))return "";
  return `<details class="drawer">
    <summary>适宜性问答 <span>查看 ${IMPORTED.questions.length} 项</span></summary>
    <div class="response-list">${IMPORTED.questions.map((q,i)=>`<div>${h(q)}${chip(p.screen[i]?"是":"否",p.screen[i]?"orange":"grey")}</div>`).join("")}</div>
    ${hint("题目与判断规则待专业机构审定。")}</details>`;
}

function signoffHistory(p){
  const professional=!ui.patient&&ui.role==="pro";
  if(!p.consent||(!professional&&!(ui.patient&&p.id===ui.uid)))return "";
  const rows=data.signoffs.filter(e=>e.uid===p.id);
  if(!rows.length)return "";
  return `<details class="drawer signoffs">
    <summary>审核记录 <span>共 ${rows.length} 次</span></summary>
    <ol class="activity-log">${rows.map(e=>{
      const decision=e.decision==="keep"?"继续暂缓":e.kind==="不适复核"?"已完成复核":"已批准演示方案";
      const ids=e.reportIds.length?" · "+e.reportIds.join("、"):"";
      const signer=professional?h(e.reviewer)+" · ":"";
      return `<li><strong>${h(e.kind)} · ${h(decision)}</strong>
        <div>当时状态 · ${h(e.result)}</div>
        ${professional&&e.memo?`<p class="signoff-note">${h(e.memo)}</p>`:""}
        <small>${signer}专业负责人 · ${h(e.date)}${h(ids)}</small></li>`;
    }).join("")}</ol></details>`;
}
function professionalSummary(p){
  if(ui.patient||ui.role!=="pro"||!p.consent)return "";
  const last=R.lastWeek(p,today);
  const plan=R.eligible(p)&&R.scheduleAt(p,today);
  const feelings=p.feedback.slice(-3).reverse().map(f=>[R.md(f.date)+" · "+R.courses[f.course].title,f.feel]);
  return `<details class="drawer">
    <summary>训练与反馈 <span>近 7 个完整日</span></summary>
    ${kv([["有效日 / 应练日",last.planned.length?last.done.length+" / "+last.planned.length+" 天":"暂无应练日"],
      ["今日完成",R.usage(p,today).done+" / "+p.daily.length+" 节"],
      ["已采用时段",plan?plan.blocks.map(b=>b.time).join("、"):"暂无"]])}
    <h3>最近的训练感受</h3>
    ${feelings.length?kv(feelings):hint("暂未记录训练感受。")}
    </details>${answerDetails(p)}${signoffHistory(p)}`;
}

function reportHistory(){
  if(!ui.patient)return;
  const entries=data.reports.filter(x=>x.uid===ui.uid);
  sheet("反馈记录",`<div class="stack tight">
    ${me().pause?notice("已暂停训练，等待专业人员复核。","red","shield"):""}
    ${entries.length?`<ol class="activity-log reports">${entries.map(e=>`<li>
      <div class="spread"><strong>${h(e.kind)}</strong>${status(e.status)}</div>
      <div>${h(e.reason)}</div><small>${h(e.date)} · ${h(e.id)}</small>
      ${e.reviewed?`<small>${h(e.reviewer)} · ${h(e.reviewed)} 已处理</small>`:""}</li>`).join("")}</ol>`:empty("还没有反馈记录","上报后可以在这里查看处理进度。","chat")}
    <div class="form-pair">${btn("技术反馈","tech","soft","chat") }${btn("身体不适","discomfort","soft text-danger","alert")}</div>
    ${hint("本页仅显示当前演示身份的本机记录。")}
  </div>`);
}
