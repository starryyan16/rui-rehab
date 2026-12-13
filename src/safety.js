"use strict";
function safety(){
  const p=me();
  sheet("安全建档",`<div class="stack tight">
    <div class="spread">${userline(p)}${status(R.gate(p))}</div>
    ${p.pause?notice("已暂停训练，等待专业人员复核。","red","alert"):p.screen?.some(Boolean)?notice("问答中有待专业人员核实的回答，请暂不开始训练。","orange","shield"):""}
    ${kv([["个人档案",p.profile.period||"未填写"],["健康信息授权",p.consent?"已授权（演示）":"未授权"],
    ["适宜性问答",p.screen?p.screen.some(Boolean)?"需核实":"已填写":"待填写"],["专业方案",p.approved?"阶段一 · 基础感知":"待专业评估"],
    ...(p.approved?[["批准日期",p.approvedOn],["批准人","演示专业负责人"]]:[])])}
    ${signoffHistory(p)}
    ${hint("资料和方案均为演示内容。完成问答不能替代专业评估。")}
    ${btn(p.screen?"更新建档信息":"开始建档","intake","primary wide")}
    ${btn("上报身体不适","discomfort","soft text-danger wide","alert")}
    ${p.pause||p.requested?btn("查看管理端复核流程","cross-review:"+p.id,"subtle wide","laptop"):""}
    </div>`);
}
let intakeDraft;
function intake(step=0){
  const p=me();
  if(!step){
    intakeDraft={period:p.profile.period||"暂不填写",delivery:p.profile.delivery||"暂不填写",consent:p.consent,screen:p.screen?p.screen.slice():[]};
    step=1;
  }
  const draft=intakeDraft;
  const heading=["个人档案","健康信息授权","适宜性问答","专业方案核验"][step-1];
  let body="";
  if(step===1){
    body=`${userline(p,"虚构档案 · 仅限演示")}
      ${select("产后时间","period",["暂不填写","3 个月内","3–6 个月","6–12 个月","1 年以上"],draft.period)}
      ${select("分娩方式","delivery",["暂不填写","自然分娩","剖宫产","其他"],draft.delivery)}
      ${hint("仅用于体验流程，请勿填写真实个人信息。") }`;
  }else if(step===2){
    body=`${notice("演示数据仅保存在此浏览器中。正式授权文本待机构与法务确认。","blue","lock")}
      <p>这次模拟授权用于展示建档、专业评估、训练记录和反馈流程。可随时在「我的」中撤回。</p>
      ${check("consent","在虚构身份下模拟同意健康信息授权",draft.consent)}`;
  }else if(step===3){
    body=`${notice("以下题目与判断规则待专业机构审定。请使用虚构情形体验，不作为自我评估工具。","orange")}
      ${IMPORTED.questions.map((q,i)=>`<fieldset class="question"><legend>${i+1}. ${h(q)}</legend>
        <div class="form-pair">${[false,true].map(v=>`<label class="radio"><input type="radio" name="q${i}" required value="${v?"y":"n"}" ${draft.screen[i]===v?"checked":""}>${v?"是":"否"}</label>`).join("")}</div></fieldset>`).join("")}`;
  }else{
    body=`${kv([["产后时间",draft.period],["分娩方式",draft.delivery],["模拟授权","已选择同意"],["问答提示",draft.screen.some(Boolean)?"需要专业人员核实":"已完成问答"]])}
      ${notice(draft.screen.some(Boolean)?"本次问答有待核实项。提交后训练暂不可用，需专业人员重新评估。":p.pause?"提交建档不会解除暂停。":p.approved?"将更新档案，保留原有专业批准状态。":"提交后请等待专业人员评估，批准前无法训练。",draft.screen.some(Boolean)?"orange":"blue","shield") }`;
  }
  sheet("安全建档",`<div class="stack tight">
    <div class="spread"><h3>${heading}</h3><span class="muted">${step} / 4</span></div>
    <div class="progress"><span style="width:${step*25}%"></span></div>
    ${body}</div>`,{observe:s=>formSubject(s,p.id),back:step>1?"intake-back:"+(step-1):"safety",submit:step===4?"提交演示档案":"下一步",save:f=>{
      if(step===1){draft.period=f.get("period");draft.delivery=f.get("delivery");}
      if(step===2)draft.consent=f.has("consent");
      if(step===3)draft.screen=IMPORTED.questions.map((_,i)=>f.get("q"+i)==="y");
      if(step<4)intake(step+1);
      else if(act({type:"profile",...draft}))safety();
    }});
}
function consent(){
  const p=me();
  sheet("授权管理",`<div class="stack tight">
    ${notice("这里仅模拟授权状态，正式授权文本待机构确认。","blue","lock")}
    ${kv([["健康信息授权",p.consent?"演示已授权":"未授权"]])}
    ${p.consent?`<p>模拟撤回后不能再开始训练。重新建档并经专业人员批准后才能恢复。</p>${btn("模拟撤回授权","withdraw","soft text-danger wide") }`:btn("重新建档","intake","primary wide")}</div>`);
}
function reportSheet(danger){
  const list=danger?["训练中感到不适","训练结束后感到不适","其他身体不适"]:["音频播放异常","画面或按钮异常","预约操作问题","其他技术问题"];
  const title=danger?"上报身体不适":"技术反馈";
  sheet(title,`<div class="stack tight">
    ${notice(danger?"提交后立即暂停当前用户的训练，等待专业人员复核。演示不会联系真实机构。":"技术反馈不会触发训练暂停。仅保存到本机演示环境。",danger?"red":"blue",danger?"alert":"info")}
    <fieldset><legend>选择反馈类型</legend>
    ${list.map((item,i)=>`<label class="radio"><input type="radio" name="reason" required value="${item}" ${i===0?"checked":""}>${item}</label>`).join("")}</fieldset>
    ${hint("不要填写真实健康资料。本演示不提供诊断或紧急响应。")}
    </div>`,{observe:s=>R.profile(s,ui.uid)?.id,submit:danger?"确认上报并暂停训练":"提交技术反馈",danger,save:f=>{
      const r=act({type:"report",kind:danger?"身体不适":"技术问题",reason:f.get("reason")},{silent:true});
      if(r)sheet(danger?"训练已暂停":"已提交",`<div class="stack tight">
        ${notice(r.message,danger?"red":"green",danger?"shield":"checkCircle")}
        ${btn("返回今日","nav:today","primary wide")}
        ${danger?btn("查看管理端复核流程","cross-review:"+ui.uid,"soft wide","laptop"):""}</div>`);
    }});
}
