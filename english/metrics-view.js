// The build inserts the live calculation, view and CSV event handlers here.
const englishReports = (() => {
  const current = () => clinicData();
    const assessment="Rehabilitation Assessment", categories=["Returning","New","Postnatal care","Health check"];
  const outpatient={fresh:"New assessments",weak:"Postpartum pelvic floor strength ≤ 2",treated:"New clients treated",births:"Births"};
  const sections={flow:"Service flow",personal:"Daily workload",monthly:"Monthly workload",clinic:"New outpatient assessments"};
  const source=v=>v.source||"Unknown";
  const staff=v=>String(v.therapist||"Unassigned");
  const project=v=>v.project||"Uncategorised";
  const serviceDay=v=>v.arrived||v.date;
  const unique=values=>[...new Set(values)];
  const divide=(n,d)=>d&&n!=null?n/d:null;
  const sum=values=>values.reduce((s,n)=>s+n,0);
  const knownSum=values=>values.some(n=>n!=null)?sum(values.filter(n=>n!=null)):null;
  function period(month,through=31){
    const [y,m]=month.split("-").map(Number);
    const count=Math.min(through,new Date(Date.UTC(y,m,0)).getUTCDate());
    const days=Array.from({length:count},(_,i)=>month+"-"+String(i+1).padStart(2,"0"));
    return {month,days,last:days.at(-1),first:days[0]};
  }
  function workRows(range,visits,reports,projects){
    const dates=new Map(range.days.map(date=>[date,new Map()]));
    function rowFor(date,id){
      const staffDay=dates.get(date);
      if(!staffDay.has(id))staffDay.set(id,{items:new Map(),counts:{}});
      return staffDay.get(id);
    }
    for(const v of visits){
      const row=rowFor(serviceDay(v),staff(v));
      row.items.set(project(v),(row.items.get(project(v))||0)+1);
    }
    for(const row of reports)rowFor(row.date,String(row.worker)).counts=row.counts;
    return [...dates].map(([date,employees])=>{
      const items=Object.fromEntries(projects.map(k=>[k,0]));
      const splits=Object.fromEntries(categories.map(k=>[k,0]));
      let people=0,automatic=0;
      for(const [id,{items:actual,counts}] of employees){
        // Submitted counts include registrations. A later registration can raise, never duplicate, that day's total.
        const classified=sum(categories.map(k=>counts[k]||0));
        let work=0;
        for(const k of projects){
          const reported=k===assessment?classified:Object.hasOwn(counts,k)?counts[k]:0;
          const recorded=actual.get(k)||0;
          const n=Math.max(recorded,reported);
          items[k]+=n;
          automatic+=recorded;
          work+=n;
        }
        for(const k of categories)splits[k]+=counts[k]||0;
        if(work&&id!=="Unassigned")people++;
      }
      const total=sum(Object.values(items)),unknown=employees.get("Unassigned");
      const missing=unknown?sum([...unknown.items.values()]):0;
      return {date,items,splits,people,total,automatic,missing,mean:missing?null:divide(total,people),
        unclassified:items[assessment]-sum(Object.values(splits))};
    });
  }
  function overview(range,visits,reports,projects){
    const inRange=d=>d>=range.first&&d<=range.last;
    const arrived=visits.filter(v=>v.status==="Arrived"&&inRange(serviceDay(v)));
    const manual=reports.filter(r=>r.worker&&inRange(r.date));
    const rows=workRows(range,arrived,manual,projects);
    const total=sum(rows.map(r=>r.total)),people=sum(rows.map(r=>r.people)),missing=sum(rows.map(r=>r.missing));
    return {...range,rows,total,people,missing,mean:missing?null:divide(total,people),
      arrived:arrived.length,patients:unique(arrived.map(v=>v.uid)).length,records:arrived};
  }
  function groupFlow(visits,group){
    const result=new Map();
    for(const v of visits){
      const key=group(v);
      if(!result.has(key))result.set(key,{name:key,booked:0,pending:0,confirmed:0,arrived:0,canceled:0,walkin:0});
      const row=result.get(key);
      if(v.channel==="Walk-in"){
        if(v.status==="Arrived")row.walkin++;
        continue;
      }
      row.booked++;
      if(v.status==="Arrived")row.arrived++;
      else if(v.status==="Cancelled")row.canceled++;
      else if(v.status==="Confirmed")row.confirmed++;
      else row.pending++;
    }
    return [...result.values()].sort((a,b)=>(b.booked+b.walkin)-(a.booked+a.walkin));
  }
  function transitions(records){
    const last=new Map(),pairs=new Map();
    for(const v of [...records].sort((a,b)=>(serviceDay(a)+a.time).localeCompare(serviceDay(b)+b.time))){
      const from=last.get(v.uid),to=project(v);
      if(from){
        const key=JSON.stringify([from,to]);
        if(!pairs.has(key))pairs.set(key,{from,to,count:0});
        pairs.get(key).count++;
      }
      last.set(v.uid,to);
    }
    return [...pairs.values()].sort((a,b)=>b.count-a.count);
  }
  function compute(data,{month=data.today.slice(0,7),worker="",source:origin=""}={}){
    const active=month===data.today.slice(0,7);
    const through=active?Number(data.today.slice(-2)):31;
    const previous=new Date(Date.parse(month+"-01T00:00:00Z")-86400000).toISOString().slice(0,7);
    const visits=data.visits.filter(v=>(!worker||staff(v)===String(worker))&&(!origin||origin===source(v)));
    const projects=unique([assessment,...data.projects,...visits.map(project),"Other treatment","Other services"]);
    const reports=(data.daily||[]).filter(r=>!origin&&(!worker||String(worker)===String(r.worker)));
    const now=overview(period(month,through),visits,reports,projects);
    const before=overview(period(previous,through),visits,reports,projects);
    const booked=visits.filter(v=>v.date.startsWith(month));
    const clinicReports=new Map(reports.filter(r=>!r.worker).map(r=>[r.date,r.counts]));
    const clinicDays=range=>range.days.map(date=>({date,...clinicReports.get(date)}));
    const clinic=clinicDays(now),clinicPrior=clinicDays(before);
    return {now,before,clinic,clinicPrior,projects,byProject:groupFlow(booked,project),
      byOrigin:groupFlow(booked,source),transitions:transitions(now.records)};
  }
  const dash="—";
  const percent=v=>v==null?dash:(v*100).toFixed(1)+"%";
  const decimal=v=>v==null?dash:v.toFixed(2);
  function change(n,last){
    if(!last||n==null)return dash;
    const ratio=(n-last)/last;
    return (ratio>0?"+":"")+percent(ratio);
  }
  function table(label,headers,rows,foot=null){
    return {label,headers,rows,foot};
  }
  function tables(report,section){
    const {now,before,clinic,projects}=report;
    const flows=(label,rows)=>table(label,["Group","Bookings","Pending","Confirmed","Cancelled","Booked arrivals","Arrival rate","Walk-ins"],
      rows.map(r=>[r.name,r.booked,r.pending,r.confirmed,r.canceled,r.arrived,percent(divide(r.arrived,r.booked)),r.walkin]));
    const totals=items=>items.map(projectName=>sum(now.rows.map(r=>r.items[projectName])));
    switch(section){
      case "flow":return [
        flows("Bookings and arrivals by service",report.byProject),
        flows("Bookings and arrivals by referral source",report.byOrigin),
        table("Consecutive services",["Previous service","Next service","Transitions"],report.transitions.map(r=>[r.from,r.to,r.count])),
        table("Workload by service",["Service","Current","Previous","Difference","MoM"],projects.map(key=>{
          const n=sum(now.rows.map(r=>r.items[key])),last=sum(before.rows.map(r=>r.items[key]));
          return [key,n,last,n-last,change(n,last)];
        }))
      ];
      case "personal":return [
        table("Daily workload by therapist",["Date","Total workload","Therapists","Daily average per therapist","Unassigned","Recorded arrivals","Additional cases",...projects],
          now.rows.map(r=>[r.date,r.total,r.people,decimal(r.mean),r.missing,r.automatic,r.total-r.automatic,...projects.map(k=>r.items[k])]),
          ["Total",now.total,now.people+" staff days",decimal(now.mean),now.missing,now.arrived,now.total-now.arrived,...totals(projects)])
      ];
      case "monthly":{
        const detail=projects.filter(k=>k!==assessment);
        return [table("Monthly workload",["Date","Total workload","Assessments",...categories.map(k=>"Assessment · "+k),"Unclassified",...detail],
          now.rows.map(r=>[r.date,r.total,r.items[assessment],...categories.map(k=>r.splits[k]),r.unclassified,...detail.map(k=>r.items[k])]),
          ["Total",now.total,...totals([assessment]),...categories.map(k=>sum(now.rows.map(r=>r.splits[k]))),
            sum(now.rows.map(r=>r.unclassified)),...totals(detail)])];
      }
      case "clinic":{
        const paired=clinic.filter(c=>c.treated!=null&&c.fresh!=null);
        const rate=divide(sum(paired.map(c=>c.treated)),sum(paired.map(c=>c.fresh)));
        const acc=key=>knownSum(clinic.map(c=>c[key]));
        return [table("New outpatient assessments",["Date",outpatient.fresh,outpatient.weak,outpatient.treated,"Treatment rate",outpatient.births],
          clinic.map(c=>[c.date,c.fresh,c.weak,c.treated,percent(divide(c.treated,c.fresh)),c.births]),
          ["Reported total",acc("fresh"),acc("weak"),acc("treated"),percent(rate),acc("births")]),
          table("Outpatient coverage and monthly change",["Metric","Current coverage","Previous coverage","Current total","Previous total","MoM"],Object.entries(outpatient).map(([k,label])=>{
            const days=clinic.filter(c=>c[k]!=null),prior=report.clinicPrior.filter(c=>c[k]!=null);
            const n=acc(k),prev=knownSum(prior.map(c=>c[k]));
            const complete=days.length===clinic.length&&prior.length===report.clinicPrior.length;
            return [label,days.length+"/"+clinic.length+" days",prior.length+"/"+report.clinicPrior.length+" days",n,prev,complete?change(n,prev):dash];
          }))];
      }
    }
  }

  function csv(items){
    const cell=value=>{
      const raw=String(value??"");
      const safe=!/^[-+]?\d+(\.\d+)?%?$/.test(raw)&&/^\s*[-+=@]/.test(raw)?"'"+raw:raw;
      return '"'+safe.replaceAll('"','""')+'"';
    };
    return items.map(t=>[[t.label],t.headers,...t.rows,...(t.foot?[t.foot]:[])]
      .map(row=>row.map(cell).join(",")).join("\r\n")).join("\r\n\r\n");
  }
  const workers=d=>d.workers||unique(d.visits.map(v=>v.therapist).filter(Boolean)).map(id=>({id,display:id}));
  const choices=(options,selected)=>options.map(([value,label])=>`<option value="${h(value)}"${String(value)===selected?" selected":""}>${h(label)}</option>`).join("");
  function drawTable(t){
    const values=(rows,cell)=>rows.map(v=>`<${cell}${cell==="th"?' scope="col"':""}>${h(v??dash)}</${cell}>`).join("");
    return `<section class="rm-section"><h3>${h(t.label)}</h3>${t.rows.length?
      `<div class="rm-scroll" role="region" tabindex="0" aria-label="${h(t.label)}"><table aria-label="${h(t.label)}">
      <thead><tr>${values(t.headers,"th")}</tr></thead><tbody>${t.rows.map(row=>`<tr>${values(row,"td")}</tr>`).join("")}</tbody>
      ${t.foot?`<tfoot><tr>${values(t.foot,"td")}</tr></tfoot>`:""}</table></div>`:
      `<p class="rm-empty">No data for “${t.label}” under the current filters.</p>`}</section>`;
  }
  const selected={month:"",worker:"",source:"",section:"flow"};

  function view(data,editable){
    const thisMonth=data.today.slice(0,7),staffOptions=workers(data);
    const origins=unique(data.visits.map(source));
    if(!selected.month||selected.month>thisMonth)selected.month=thisMonth;
    if(!staffOptions.some(w=>String(w.id)===selected.worker)&&selected.worker!=="Unassigned")selected.worker="";
    if(!origins.includes(selected.source))selected.source="";
    const {month,section,worker,source:origin}=selected;
    const report=compute(data,selected),{now,before}=report;
    const filter=(key,label,entries,value)=>`<label>${label}<select data-m-filter="${key}">${choices(entries,value)}</select></label>`;
    const notes={
      flow:"Bookings include future appointments for the entire selected month. Arrival rate divides booked arrivals by all bookings, including cancellations. Walk-ins count separately. Transitions follow each client’s consecutive arrivals in the filtered period, including repeat services.",
      personal:"Each arrival counts once on the day of service. Daily averages divide workload by distinct working therapists. Monthly averages use total staff days. Unassigned arrivals prevent an accurate average.",
      monthly:"Assessments are split into returning, new, postnatal care and health check visits. Assessments without a reported category appear under Unclassified.",
      clinic:"Outpatient totals are recorded for the clinic independently of therapist workload. Treatment rate divides new clients treated by new assessments, using only dates with both counts. A dash indicates missing data or a zero denominator."
    };
    const summary=[["Total workload","total"],["Recorded arrivals","arrived"],["Unique clients","patients"],["Cases per staff day","mean"]];
    const dates=`Current ${h(now.first)} to ${h(now.last)} vs ${h(before.first)} to ${h(before.last)}. `;
    const excluded=origin?"Source filters exclude manual totals because those have no referral source.":editable?
      "For each therapist, day and service, the higher of recorded arrivals and reported totals counts towards workload.":"Workload counts recorded arrivals.";
    return `<section class="rm-board" aria-label="Reports">
      <div class="rm-toolbar"><h2>Reports</h2><div>${editable&&section!=="flow"&&!origin?
      `<button type="button" class="rm-add" data-action="reports-edit">${section==="clinic"?"Enter clinic totals":"Enter workload"}</button>`:""}
      <button type="button" data-m-csv>Export CSV</button></div></div>
      <div class="rm-views">${Object.entries(sections).map(([key,label])=>`<button type="button" data-m-tab="${key}" aria-pressed="${section===key}">${label}</button>`).join("")}</div>
      <div class="rm-filters"><label>Month<input type="month" value="${h(month)}" min="1900-01" max="${h(thisMonth)}" data-m-filter="month" required></label>
      ${section==="clinic"?"":filter("worker","Therapist",[["","All therapists"],...staffOptions.map(w=>[w.id,w.display+(editable?" #"+w.id:"")+(w.enabled===0?" (inactive)":"")]),["Unassigned","Unassigned"]],worker)
          +filter("source","Referral source",[["","All sources"],...origins.map(v=>[v,v])],origin)}</div>
      ${section==="clinic"?`<p>${dates}Monthly change requires complete daily figures for both periods and a positive previous total.</p>`:`<div class="rm-kpi">${summary.map(([label,k])=>`<div><span>${label}</span><strong>${k==="mean"?decimal(now[k]):now[k]}</strong>
        <small>MoM ${change(now[k],before[k])} · Previous ${k==="mean"?decimal(before[k]):before[k]}</small></div>`).join("")}</div>
        <p>${dates}Month-over-month change (MoM) is unavailable for a zero baseline or missing averages. ${excluded}</p>`}
      <p>${notes[section]}</p>
      ${tables(report,section).map(drawTable).join("")}</section>`;
  }

  if(typeof document!=="undefined"){
    document.addEventListener("change",event=>{
      const el=event.target,key=el.dataset?.mFilter;
      if(key&&["month","worker","source"].includes(key)){
        if(key==="month"&&(!el.value||!el.validity.valid||!/^\d{4}-(0[1-9]|1[012])$/.test(el.value))){
          el.value=selected.month;return;
        }
        selected[key]=el.value;
        redraw(`[data-m-filter="${key}"]`);
      }
    });
    document.addEventListener("click",event=>{
      const el=event.target.closest("[data-m-tab],[data-m-csv]");
      if(!el)return;
      if(el.hasAttribute("data-m-csv")){
        const output=csv(tables(compute(current(),selected),selected.section));
        const url=URL.createObjectURL(new Blob(["\uFEFF",output],{type:"text/csv;charset=utf-8"}));
        const a=document.createElement("a");
        a.download=`rui-${selected.month}-${sections[selected.section]}.csv`;
        a.href=url;a.click();
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      }else if(Object.hasOwn(sections,el.dataset.mTab)){
        selected.section=el.dataset.mTab;
        if(selected.section==="clinic"){selected.worker="";selected.source=""}
        redraw(`[data-m-tab="${selected.section}"]`);
      }
    });
  }


  function render() {
    return `<div class="rm-root">${view(current(), true)}
      <dialog id="rm-editor" aria-labelledby="rm-heading"></dialog></div>`;
  }
  function redraw(control) {
    const board = document.querySelector('.rm-root .rm-board');
    if (!board) return;
    board.outerHTML = view(current(), true);
    if (control) document.querySelector('.rm-root ' + control)?.focus({ preventScroll: true });
  }
  const treatmentKeys = data => unique([
    ...data.projects.filter(key => key !== assessment), 'Other treatment', 'Other services',
  ]);
  const findEntry = (data, date, worker) =>
    data.daily?.find(row => row.date === date && row.worker === worker);

  // Clinic counts are independent of workload. Preserve empty fields as missing,
  // and retain a revision on cleared rows so stale forms cannot restore old totals.
  function saveDaily(data, { date, worker, counts, rev }) {
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
        || date < '1900-01-01' || date > data.today || !Number.isFinite(Date.parse(date))
        || new Date(date).toISOString().slice(0, 10) !== date) {
      throw Error('Choose a valid date up to today.');
    }
    if (!Number.isSafeInteger(worker) || worker < 0 || (worker && !data.workers.some(w => w.id === worker))) {
      throw Error('Choose an existing therapist.');
    }
    const keys = worker ? [...categories, ...treatmentKeys(data)] : Object.keys(outpatient);
    if (!counts || typeof counts !== 'object' || Array.isArray(counts) ||
        !Object.entries(counts).every(([key, n]) => keys.includes(key)
          && Number.isSafeInteger(n) && n >= 0 && n <= 999999)) {
      throw Error('Use whole numbers from 0 to 999,999 for the listed fields.');
    }
    if (!worker && ['weak', 'treated'].some(k =>
      Object.hasOwn(counts, k) && (!Object.hasOwn(counts, 'fresh') || counts[k] > counts.fresh))) {
      throw Error('Enter new assessments first. Neither subgroup may exceed that total.');
    }
    const previous = findEntry(data, date, worker);
    if (rev !== (previous?.rev ?? 0)) {
      throw Error('This report has changed. Reopen it to review the latest totals.');
    }
    if (!previous && !Object.keys(counts).length) throw Error('Enter at least one figure.');
    const row = { date, worker, counts: { ...counts }, rev: rev + 1 };
    if (previous) Object.assign(previous, row);
    else (data.daily ??= []).push(row);
  }

  function edit() {
    const data = current();
    const clinic = selected.section === 'clinic';
    if (!clinic && !data.workers.length) return notify('Add a therapist to enter individual workload.');
    const worker = clinic ? 0 : Number(selected.worker) || data.workers[0].id;
    const date = selected.month === data.today.slice(0, 7) ? data.today : selected.month + '-01';
    const dialog = $('rm-editor');
    const options = data.workers.map(w => [w.id, w.display + ' #' + w.id]);
    const title = clinic ? 'Enter clinic totals' : 'Enter workload';
    const hint = clinic
      ? 'Enter daily clinic totals. Leave unknown figures blank. Enter 0 for confirmed zero.'
      : 'Enter full daily totals, including recorded arrivals. Leave a service blank to use recorded arrivals.';
    dialog.innerHTML = `<form>
      <div class="dialog-title" id="rm-heading">${title}</div>
      <div class="dialog-body">
        <div class="rm-grid">
          <label>Date<input class="control" type="date" name="report-date" min="1900-01-01" max="${h(data.today)}" value="${h(date)}" required></label>
          ${clinic ? '' : `<label>Therapist<select class="control" name="report-worker">${choices(options, String(worker))}</select></label>`}
        </div>
        <p>${hint} Changing the date${clinic ? '' : ' or therapist'} reloads saved figures.</p>
        <div id="rm-counts"></div>
      </div>
      <p class="module-error" id="rm-error" role="alert"></p>
      <div class="dialog-footer">
        <button class="btn" type="button" data-rm-close>Cancel</button>
        <button class="btn primary" type="submit">Save totals</button>
      </div></form>`;
    const form = dialog.querySelector('form');
    let active;
    function reload() {
      const date = form.elements['report-date'].value;
      const worker = clinic ? 0 : Number(form.elements['report-worker'].value);
      const data = current();
      const entry = findEntry(data, date, worker);
      active = { date, worker, rev: entry?.rev ?? 0 };
      const visits = data.visits.filter(v => worker && v.therapist === worker &&
        serviceDay(v) === date && v.status === 'Arrived');
      const recorded = key => visits.filter(v => project(v) === key).length;
      function field(key, label) {
        const value = entry && Object.hasOwn(entry.counts, key) ? entry.counts[key] : '';
        return `<label>${h(label)}<input class="control" type="number" inputmode="numeric" name="count-${h(key)}"
          min="0" max="999999" step="1" placeholder="Not reported" value="${h(value)}"></label>`;
      }
      $('rm-error').textContent = '';
      $('rm-counts').innerHTML = clinic
        ? `<div class="rm-grid">${Object.entries(outpatient).map(([key, label]) => field(key, label)).join('')}</div>`
        : `<h3>Assessments (${recorded(assessment)} arrivals)</h3>
          <div class="rm-grid">${categories.map(k => field(k, k)).join('')}</div>
          <h3>Treatment and services</h3>
          <div class="rm-grid">${treatmentKeys(data).map(k => field(k, k + ' (' + recorded(k) + ' arrivals)')).join('')}</div>`;
    }
    form.querySelector('[data-rm-close]').onclick = () => dialog.close();
    form.onchange = event => {
      if (['report-date', 'report-worker'].includes(event.target.name) &&
          form.elements['report-date'].validity.valid) reload();
    };
    form.onsubmit = event => {
      event.preventDefault();
      const fd = new FormData(form);
      const entries = [...fd].filter(([key, value]) => key.startsWith('count-') && value !== '');
      const counts = Object.fromEntries(entries.map(([key, value]) => [key.slice(6), Number(value)]));
      try {
        if (fd.get('report-date') !== active.date || Number(fd.get('report-worker')) !== active.worker) {
          throw Error('Check the selected date and therapist.');
        }
        clinicUpdate(draft => saveDaily(draft, { ...active, counts }),
          clinic ? 'Saved daily outpatient totals' : 'Saved daily therapist workload');
      } catch (error) {
        $('rm-error').textContent = error.message;
        return;
      }
      dialog.close();
      selected.month = active.date.slice(0, 7);
      selected.worker = active.worker ? String(active.worker) : '';
      clinicRender();
      notify('Daily totals saved.');
    };
    reload();
    dialog.showModal();
  }
  return { render, edit, compute, tables, csv, saveDaily };
})();

function clinicReports() {
  return englishReports.render();
}

function clinicReportAction(code, arg) {
  if (code === 'reports-edit') return englishReports.edit();
}
