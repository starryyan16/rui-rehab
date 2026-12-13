"use strict";
// Local demo storage. Reject broken snapshots rather than turning them into apparently approved plans.
const demoKey="rui-pair-demo-v1";
const invalidData="演示记录不完整，已进入只读预览。请保留原数据，或从「演示说明」重置本机演示。";
const memoryMessage="浏览器未开放站点存储。可以在当前页面体验，刷新后改动会丢失。";
function readData(raw){
  if(raw===null)return RUI.seed();
  const s=JSON.parse(raw), r=RUI;
  const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
  const arr=(v,fn)=>Array.isArray(v)&&v.every(fn);
  const str=v=>typeof v==="string";
  const flag=v=>typeof v==="boolean";
  const has=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  const unique=values=>new Set(values).size===values.length;
  const date=r.validDate,when=v=>str(v)&&date(v.slice(0,10))&&/^.{10} (?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
  const course=v=>str(v)&&Object.hasOwn(r.courses,v);
  const entry=v=>obj(v)&&date(v.date)&&course(v.course);
  const slot=v=>str(v)&&Object.hasOwn(r.slots,v);
  const plan=(v,idx)=>obj(v)&&v.version===idx+1&&date(v.date)&&
    arr(v.slots,slot)&&v.slots.length>0&&unique(v.slots)&&[15,20,30,45,60].includes(v.minutes)&&
    arr(v.blocks,b=>obj(b)&&slot(b.slot)&&r.slots[b.slot]===b.time&&arr(b.courses,course)&&b.courses.length>0)&&
    v.blocks.flatMap(b=>b.courses).join("|")==="breath|slow5"&&r.fits(v);
  const claim=v=>v===null||obj(v)&&str(v.project)&&str(v.description)&&has(v.threshold,1,99)&&date(v.from)&&date(v.expires)&&v.from<=v.expires&&(!v.booking||str(v.booking));
  const who=p=>obj(p)&&/^(?:u-[a-z]|demo-\d+)$/.test(p.id)&&has(p.idx,0,999)&&str(p.name)&&p.name.length>0&&p.name.length<=20&&
    /^000\d{8}$/.test(p.phone)&&str(p.phone)&&has(p.rest,0,6)&&[p.pause,p.approved,p.requested,p.consent].every(flag)&&
    (p.approval===undefined||has(p.approval,p.approved?1:0,Number.MAX_SAFE_INTEGER))&&
    obj(p.profile)&&(p.screen===null||r.screened(p))&&(!p.approved||p.consent&&date(p.approvedOn)&&r.screened(p)&&!p.screen.some(Boolean))&&
    arr(p.daily,course)&&p.daily.join("|")==="breath|slow5"&&arr(p.effective,date)&&unique(p.effective)&&
    arr(p.history,e=>entry(e)&&Number.isFinite(e.at)&&e.at>=0&&e.at<=r.courses[e.course].duration+1&&flag(e.complete))&&
    arr(p.plans,plan)&&arr(p.feedback,f=>entry(f)&&["轻松","刚好","有点吃力"].includes(f.feel))&&
    obj(p.viewed)&&Object.values(p.viewed).every(t=>Number.isFinite(t)&&t>=0)&&arr(p.checkins,date)&&unique(p.checkins)&&claim(p.claim);
  const guard=result=>{if(!result)throw Error("Invalid demo snapshot")};
  guard(obj(s)&&s.version===1&&has(s.revision,0,Number.MAX_SAFE_INTEGER)&&date(s.seedDate)&&has(s.lastEvent,0,Number.MAX_SAFE_INTEGER));
  guard(arr(s.users,who)&&s.users.length>=3&&unique(s.users.map(p=>p.id))&&s.users.slice(0,3).map(p=>p.id).join(",")==="u-a,u-b,u-c");
  const ids=new Set(s.users.map(p=>p.id));
  guard(obj(s.config)&&has(s.config.threshold,1,99)&&has(s.config.validDays,1,365)&&str(s.config.project)&&str(s.config.description));
  // Preserve local shelf choices across builds while picking up new, explicitly visible items.
  if(s.catalog===undefined)s.catalog=["postpartum-leakage-intimacy","postpartum-back-pain","postpartum-anal-discomfort","assessment-video","assessment-article","home-article"];
  guard(arr(s.catalog,str)&&unique(s.catalog)&&arr(s.published,id=>s.catalog.includes(id))&&unique(s.published)&&arr(s.read,str));
  const active=new Set(s.published);
  s.published=r.content.filter(c=>s.catalog.includes(c.id)?active.has(c.id):c.visible!==false).map(c=>c.id);
  s.catalog=r.content.map(c=>c.id);
  const issued=new Set();
  guard(has(s.next,1,Number.MAX_SAFE_INTEGER)&&arr(s.bookings,b=>{
    if(!obj(b)||!ids.has(b.uid)||!/^AP-\d+$/.test(b.id)||issued.has(b.id)||Number(b.id.slice(3))>=s.next)return false;
    issued.add(b.id);
    return str(b.project)&&!!b.project.length&&str(b.source)&&str(b.therapist)&&has(b.rev,1,Number.MAX_SAFE_INTEGER)&&
      (b.events===undefined||arr(b.events,e=>obj(e)&&date(e.date)&&str(e.label)&&str(e.actor)&&str(e.therapist)&&str(e.status)&&when(e.intent)&&(!e.confirmed||when(e.confirmed))))&&
      ["待确认","已确认","改期待确认","已到店","已取消"].includes(b.status)&&when(b.intent)&&
      (b.confirmed===null?["待确认","已取消"].includes(b.status):when(b.confirmed))&&(!b.expiry||date(b.expiry));
  }));
  guard(arr(s.reports,e=>obj(e)&&/^R-\d+$/.test(e.id)&&ids.has(e.uid)&&date(e.date)&&str(e.reason)&&
    (e.kind==="身体不适"?["待复核","已复核"].includes(e.status):e.kind==="技术问题"&&["待处理","已处理"].includes(e.status))));
  guard(unique(s.reports.map(e=>e.id)));
  if(s.signoffs===undefined)s.signoffs=[];
  const signals=new Map(s.reports.filter(e=>e.kind==="身体不适").map(e=>[e.id,e.uid]));
  guard(arr(s.signoffs,e=>obj(e)&&/^SG-\d+$/.test(e.id)&&ids.has(e.uid)&&date(e.date)&&
    ["方案审核","不适复核"].includes(e.kind)&&["continue","keep"].includes(e.decision)&&
    str(e.reviewer)&&str(e.memo)&&e.memo.length<=160&&arr(e.reportIds,id=>signals.get(id)===e.uid)&&
    unique(e.reportIds)&&((e.kind==="不适复核")===(e.reportIds.length>0))&&
    ["暂停待复核","待授权","待复核","待评估","方案已批准"].includes(e.result)&&
    (e.approval===null||has(e.approval,1,Number.MAX_SAFE_INTEGER))));
  guard(unique(s.signoffs.map(e=>e.id)));
  for(const p of s.users){
    guard(p.pause===s.reports.some(item=>item.uid===p.id&&item.kind==="身体不适"&&item.status==="待复核"));
    guard(!p.claim?.booking||s.bookings.some(b=>b.uid===p.id&&b.id===p.claim.booking&&b.status!=="已取消"));
  }
  guard(arr(s.audit,a=>obj(a)&&has(a.id,1,s.lastEvent)&&date(a.date)&&str(a.who)&&str(a.label)&&str(a.details)));
  return s;
}
function firstRead(){
  let raw=null,record;
  try{raw=localStorage.getItem(demoKey);}
  catch{return {raw:null,data:RUI.seed(),memoryOnly:true,locked:false};}
  try{record=readData(raw);}
  catch{return {raw,data:RUI.seed(),locked:true,memoryOnly:false};}
  if(raw===null){
    const initial=JSON.stringify(record);
    try{localStorage.setItem(demoKey,initial);raw=initial;}
    catch{return {raw:null,data:record,memoryOnly:true,locked:false};}
  }
  return {raw,data:record,locked:false,memoryOnly:false};
}
