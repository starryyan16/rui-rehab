// Same application, storage key and save/rollback checks as the original offline workbench.
const clinicPages = {
  visits: ['Booking desk','calendar',clinicVisits],
  resources: ['Rooms & capacity','clock',clinicResources],
  directory: ['Clients & teams','group',clinicDirectory],
  reports: ['Reports','chart',clinicReports],
  library: ['Education','list',clinicLibrary]
};
const clinicGroup = 'Clinic operations';
const clinicRoute = key => '1:' + clinicPages[key][0];
function enableClinic() {
  const children = [];
  for (const [key,[name]] of Object.entries(clinicPages)) {
    const id = clinicRoute(key);
    if (routes.has(id)) throw Error('Duplicate clinic page');
    routes.set(id, {id,side:1,name,group:clinicGroup,clinic:key});
    children.push({name});
  }
  menus[1].splice(1,0,{name:clinicGroup,children});
  family[clinicGroup] = 'heart';
  expanded.add('1:'+clinicGroup);
}
function clinicClock() {
  const bj = new Date(Date.now()+8*3600000).toISOString();
  return {today:bj.slice(0,10),now:bj.slice(11,16)};
}
function clinicSeed(today) {
  const first=today.slice(0,7)+'-01';
  const previous=new Date(Date.parse(first)-86400000).toISOString().slice(0,7)+'-01';
  const tomorrow=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
  const workers=[1,2,3].map(id=>({id,display:'Therapist '+String.fromCharCode(64+id)}));
  const clients=['Outpatient referral','Friends and family','WeChat','Health check','Walk-in','Postnatal centre','Maternity ward','Other'].map((source,n)=>({
    id:n+1,display:'Client '+String(n+1).padStart(2,'0')+' (demo)',source,proId:[1,1,1,1,2,2,3,null][n]
  }));
  const service='Rehabilitation Assessment';
  const visits=[
    [1,previous,'10:00',service,1],[2,previous,'11:30','Manual Therapy',2],
    [1,first,'09:00',service,1],[2,first,'10:00','Manual Therapy',2],
    [1,today,'11:30','Manual Therapy',1],[5,today,'09:00',service,3,'Arrived','Walk-in'],
    [3,tomorrow,'14:00','Electrical Stimulation',1,'Pending'],
    [7,tomorrow,'15:00','Magnetic Stimulation',3,'Confirmed']
  ].map(([uid,date,time,project,therapist,status='Arrived',channel='Booking'],i)=>({
    id:i+1,uid,date,time,project,therapist,status,channel,arrived:status==='Arrived'?date:null
  }));
  const daily=[
    {date:first,worker:1,counts:{New:1},rev:1},
    {date:first,worker:0,counts:{fresh:5,weak:1,treated:2,births:8},rev:1},
    {date:previous,worker:0,counts:{fresh:3,weak:1,treated:1,births:6},rev:1}
  ];
  return {clients,workers,visits,daily,resources:{revision:0,rooms:3,machines:2,therapists:[1,2,3],peaks:[]},visibility:{}};
}
const clinicInitial = clinicSeed(clinicClock().today);
// The original storage decoder also runs this guard before the first render.
function checkClinic(data) {
  if (data===undefined) return;
  const validList=key=>Array.isArray(data[key])&&data[key].every(isObject);
  if (!isObject(data)||!['visits','clients','workers','daily'].every(validList)||
      !Array.isArray(data.resources?.peaks)||!data.resources.peaks.every(isObject)||
      !Array.isArray(data.resources?.therapists)||!isObject(data.visibility)||
      !data.daily.every(r=>isObject(r.counts)&&typeof r.date==='string')||
      !data.visits.every(v=>typeof v.time==='string'&&typeof v.date==='string'&&typeof v.project==='string')||
      !['workers','clients','visits'].every(key=>data[key].every(r=>Number.isSafeInteger(r.id)&&r.id>0)&&
        new Set(data[key].map(r=>r.id)).size===data[key].length))
    throw Error('Invalid clinic data. Restore your demo backup in a separate profile.');
}
function clinicData() {
  const data=JSON.parse(JSON.stringify(state.clinic??clinicInitial));
  const channels=new Map(data.clients.map(c=>[c.id,c.source]));
  for(const visit of data.visits) visit.source=channels.get(visit.uid)||'Unknown';
  return {...data,...clinicClock(),projects:['Rehabilitation Assessment',...window.RUI_APPOINTMENT_PROJECTS]};
}
function clinicUpdate(mutate, label) {
  const draft = clinicData();
  mutate(draft);
  const {today,now,projects,...saved} = draft;
  for (const visit of saved.visits) delete visit.source;
  checkClinic(saved);
  state.clinic = saved;
  writeAudit(label);
  if (!save()) throw Error(storageWarning || 'Could not save. Refresh before trying again.');
  return true;
}
function clinicShortcuts() {
  const d=clinicData();
  const summaries={
    visits:d.visits.filter(v=>v.status==='Pending').length+' pending',
    resources:d.resources.rooms+' rooms · '+d.resources.machines+' machines',
    directory:d.clients.length+' clients',
    reports:'Flow & workload',
    library:'Videos & articles'
  };
  return `<section class="ops-home"><div class="ops-head"><h2>Clinic operations</h2>
    <span>Fictional data only · Beijing time</span></div>
    <div class="ops-links">${Object.entries(clinicPages).map(([key,[label,ic]])=>`<button data-action="clinic:${key}">
      ${icon(ic)}<strong>${h(label)}</strong><small>${h(summaries[key])}</small>
      </button>`).join('')}</div></section>`;
}
function clinicRender() {
  if (!active.clinic) return render();
  const links = Object.entries(clinicPages).map(([key,[label]]) =>
    `<button type="button" data-action="clinic:${key}" ${active.clinic===key?'aria-current="page"':''}>${h(label)}</button>`);
  $('main').innerHTML=`<div class="ops-content"><div class="ops-nav" role="navigation" aria-label="Clinic operations">${links.join('')}</div>
    <p class="ops-note">Local demo · Use fictional data only · Beijing time (UTC+8)</p>
    ${clinicPages[active.clinic][2]()}</div>`;
}
let clinicNextAction='';
function openClinic(key,after='') {
  if (!Object.hasOwn(clinicPages,key)) return;
  clinicNextAction=after;
  if (narrowScreen?.matches) collapsed=true;
  go(clinicRoute(key));
}
function clinicAfterRoute(){
  if (!clinicNextAction) return;
  const command=clinicNextAction;
  clinicNextAction='';
  if(active.clinic) action(command);
}
function handleClinicAction(code,arg){
  try {
    if(code==='clinic') return openClinic(arg);
    if(code.startsWith('directory-')) return clinicDirectoryAction(code,arg);
    if(code.startsWith('visits-')) return clinicVisitAction(code,arg);
    if(code.startsWith('reports-')) return clinicReportAction(code,arg);
    if(code.startsWith('education-')) return educationAction(code,arg);
  } catch(error){notify(error.message)}
}
// Project live demo rows into the existing client list, appointment filters, exports and checkout.
// Never load legacy imports into the clinical forms or synthesize a second copy of a linked record.
function withClinicRows(id,rows) {
  if(!['0:Appointments','0:Clients'].includes(id))return rows;
  const d=clinicData();
  const worker=id=>d.workers.find(w=>w.id===id)?.display||'Unassigned';
  if(id==='0:Clients') return rows.concat(d.clients.map(c=>({
    id:'ops-client-'+c.id,'Client Name':c.display,'Mobile Number':c.registration?.phone||'',
    'Card Number':'DEMO-'+c.id, 'Assigned Branch':stores[0], 'Client Type':'New Client',
    'Acquisition Channel':c.source,'Postnatal Therapist':worker(c.proId),
    'Visit Count':d.visits.filter(v=>v.uid===c.id&&v.status==='Arrived').length
  })));
  return rows.concat(d.visits.map(v=>{
    const client=d.clients.find(c=>c.id===v.uid);
    return {id:'ops-visit-'+v.id,'Client Name':client?.display||'Unknown',Date:v.date,Time:v.time,
      Service:v.project,'Mobile Number':client?.registration?.phone||'','Postnatal Therapist':worker(v.therapist),
      'Assigned Branch':stores[0],Status:v.status==='Confirmed'?'Booked':v.status,Notes:v.channel};
  }));
}
function clinicLinkedButtons(row) {
  const key=row.id.startsWith('ops-visit-')?'visits':'directory';
  return button('Details','module-detail:'+row.id)+button(clinicPages[key][0],'clinic:'+key);
}
