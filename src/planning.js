"use strict";
function arrangementLog(p){
  const current=R.scheduleAt(p,today);
  const all=p.plans.slice().reverse();
  const body=all.length?`<div class="rows">
    ${all.slice(0,4).map(v=>row("plan-item:"+v.version,"v1."+v.version+"　"+v.blocks.map(b=>b.time).join("、"),R.md(v.date)+" 采用","clock","blue",
      v===current?chip(R.eligible(p)?"使用中":"暂停中",R.eligible(p)?"blue":"grey"):"")).join("")}
    ${all.length>4?`<div class="panel-link">${link("全部安排记录","plan-history")}</div>`:""}
    </div>`:row("ai","设置方便的训练时段","不会改变获批的课程或次数","spark","purple");
  return panel("安排记录",body,current&&R.eligible(p)?link("一周回顾","weekly-review"):"");
}
function planHistory(){
  const all=me().plans.slice().reverse();
  sheet("安排记录",all.map(v=>row("plan-item:"+v.version,"v1."+v.version+" · "+v.blocks.map(b=>b.time).join("、"),v.date,"clock","blue")).join(""));
}
function planItem(version){
  const p=me(),item=p.plans.find(v=>v.version===version);
  if(!item)return;
  const prev=p.plans.find(v=>v.version===version-1);
  const active=R.scheduleAt(p,today)===item&&R.eligible(p);
  sheet("安排详情",`<div class="stack tight">
    <div class="spread"><h3>v1.${item.version}</h3>${chip(active?"使用中":"历史安排",active?"blue":"grey")}</div>
    ${kv([["采用日期",item.date],["方便时段",item.slots.map(k=>R.slotNames[k]).join("、")],["每次可用",item.minutes+" 分钟"]])}
    <h3>训练日安排</h3>
    ${kv(item.blocks.map(b=>[b.time,b.courses.map(id=>R.courses[id].title).join("、")]))}
    ${hint(R.difference(prev,item))}
    ${R.eligible(p)?btn("调整方便的时段","ai","soft wide","spark"):notice("历史记录只供查看。当前方案状态不允许安排。","orange","shield")}
  </div>`);
}
function weekPreview(p,plan){
  const legend=d=>d<today?d<p.approvedOn?"未排":p.effective.includes(d)?"完成":"未完":R.rest(p,d)?"休息":d===today?"今天":"训练";
  return `<div class="plan-strip" role="list" aria-label="本周安排">
    ${R.days(R.monday(today),7).map(d=>{
      const text=R.rest(p,d)&&p.approvedOn<=d?"休息":legend(d);
      const title=d<today?text:text==="休息"?text:plan.blocks.map(b=>b.time).join("、");
      return `<div role="listitem" class="${text==="休息"?"off":d===today?"focus":d<today?"earlier":""}" aria-label="${R.md(d)}，${title}">
        <small>${R.weekday(d)}</small><strong>${Number(d.slice(8))}</strong><small>${text}</small>
      </div>`;
    }).join("")}
  </div>`;
}
function scheduleChecks(p,plan){
  const list=plan.blocks.flatMap(b=>b.courses);
  const checks=[
    ["授权与评估",R.eligible(p),"当前档案有授权，方案已批准，没有待复核的不适反馈。"],
    ["课程来源",list.every(id=>p.daily.includes(id)),"只使用当前获批的两节录音。"],
    ["时段容量",R.fits(plan),"录音共约 "+plan.need+" 分钟，保留完整音频。"],
    ["任务与休息日",list.join("|")===p.daily.join("|"),"课程顺序及次数保持不变，周"+R.week[p.rest]+"休息。"],
    ["本人确认",null,"选择采用后才会替换当前时段。"]
  ];
  return `<details class="check-list">
    <summary>查看 5 项安排依据</summary>
    ${checks.map(([label,pass,note])=>`<div class="${pass===false?"needs-time":""}">${icon(pass===null?"person":pass?"checkCircle":"clock",19)}
      <span class="row-text"><strong>${h(label)}</strong><small>${h(pass===false?"当前时段不足，无法采用。":note)}</small></span></div>`).join("")}
  </details>`;
}
function weeklyReview(){
  const p=me(),result=R.suggestion(p,today);
  if(!result)return aiSheet();
  const {week,changed,reason}=result,prior=R.scheduleAt(p,today);
  sheet("一周回顾",`<div class="stack tight">
    <div class="spread"><h3>${R.md(week.all[0])} 至 ${R.md(week.all[6])}</h3>${chip("本地演示","blue")}</div>
    <div class="plan-strip history" role="list" aria-label="最近七个完整自然日">
      ${week.all.map(date=>{
        const done=week.done.includes(date),planned=week.planned.includes(date);
        const label=done?"完成":!planned?R.rest(p,date)?"休息":"未排":"未完";
        return `<div role="listitem" aria-label="${R.md(date)}，${label}" class="${done?"done":!planned?"off":"earlier"}">
        <small>${R.weekday(date)}</small><strong>${Number(date.slice(8))}</strong><small>${label}</small></div>`;
      }).join("")}
    </div>
    ${kv([["应练日完成",week.done.length+" / "+week.planned.length+" 天"],["完成率",week.percent===null?"暂无记录":week.percent+"%"],
      ["有点吃力",week.effort+" 次反馈"],["当前时段",prior.blocks.map(b=>b.time).join("、")]])}
    ${hint("仅统计前七个完整自然日，排除批准前和休息日。")}
    ${notice(reason,"blue","spark")}
    ${changed?btn("预览可选时段","review-proposal","primary wide","calendar"):""}
    ${btn("自己选择时段","ai","soft wide")}
    ${hint("回顾仅用于调整日程，课程和训练量保持不变。")}
    </div>`);
}
function reviewProposal(){
  const proposed=R.suggestion(me(),today);
  if(proposed?.changed)previewPlan(proposed.slots,proposed.minutes);
  else aiSheet();
}
