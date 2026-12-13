"use strict";
function bookingHeader(calendar){
  const text=calendar?"虚构时段仅供演示。待确认的意向不占用治疗师时间。":"意向时间需前台确认。改期确认前保留原到店时间。";
  return `<div class="booking-heading">
    <div class="booking-layout" role="group" aria-label="预约视图">
      <button type="button" ${action("booking-layout:appointments")} aria-pressed="${!calendar}">${icon("log",17)}列表</button>
      <button type="button" ${action("booking-layout:schedule")} aria-pressed="${calendar}">${icon("calendar",17)}日历</button>
    </div>
    ${hint(text)}
    ${btn("新增预约","new-book","primary","plus")}
    </div>`;
}
function schedule(){
  const date=ui.dates.schedule,rows=R.dailyGrid(data,date);
  const byPerson=R.people.map((_,i)=>rows.reduce((n,r)=>n+r.cells[i].held.length,0));
  const awaiting=rows.flatMap(r=>r.cells).reduce((n,c)=>n+c.requests.length,0);
  const cellVisit=(b,intent)=>{
    const p=R.profile(data,b.uid),moved=b.status==="改期待确认",arrived=b.status==="已到店";
    const shade=intent?"requested":arrived?"arrived":moved?"reserve":"confirmed";
    const status=intent?moved?"新意向":"待确认":arrived?"已到店":moved?"原时段":"已确认";
    return `<button class="slot-visit ${shade}" type="button" ${action("booking:"+b.id)}
      aria-label="${h([p.name,status,b.project,b.therapist,intent?b.intent:b.confirmed].join("，"))}">
        <strong>${h(p.name)}</strong><span>${status}</span><small>${h(b.project)}</small></button>`;
  };
  return `<div class="stack">${bookingHeader(true)}
    <section class="panel schedule">
      <div class="schedule-actions">
        <div class="day-controls">
        ${ib("前一天","schedule-day:-1","left",17)}
        <input type="date" id="schedule-date" aria-label="日历日期" value="${date}">
        ${ib("后一天","schedule-day:1","right",17)}
        ${btn("今天","schedule-day:today","text")}
        </div>
        <div>${R.weekday(date)} · 已排 ${byPerson.reduce((a,b)=>a+b,0)} 次 · ${awaiting} 个意向</div>
      </div>
      <table class="schedule-grid" aria-label="${R.longDate(date)}治疗师预约时段">
        <thead><tr><th scope="col">时间</th>
        ${R.people.map((name,i)=>`<th scope="col">
          <div class="grid-person">${avatar([6,1,3][i],32)}
          <div>${h(name)}<small>已排 ${byPerson[i]} 次</small></div></div></th>`).join("")}</tr></thead>
        <tbody>${rows.map(({time,cells})=>`<tr><th scope="row">${time}</th>${cells.map((c,i)=>`<td>
            ${c.held.map(b=>cellVisit(b,false)).join("")}
            ${c.requests.map(b=>cellVisit(b,true)).join("")}
            ${!c.held.length&&date>=today?`<button type="button" class="free-slot" ${action("slot-book:"+i+"|"+time)}
              aria-label="登记 ${h(c.person)} ${time} 预约" title="登记 ${h(c.person)} ${time} 预约">${icon("plus",18)}</button>`:""}
          </td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </section>
    ${hint("原时段持续保留到新时间确认。正等待确认的改期，也会在新意向时间单独显示。")}
    </div>`;
}
