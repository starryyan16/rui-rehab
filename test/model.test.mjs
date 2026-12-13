import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import {videoCode,videos} from "../scripts/videos.mjs";
import test from "node:test";
import vm from "node:vm";
const files = ["upstream/admin/appointment-projects.js","src/imported.js","src/model.js"];
const source = files.map(f=>readFileSync(new URL("../"+f,import.meta.url),"utf8")).join("\n");
const {RUI:R,IMPORTED} = vm.runInNewContext(videoCode+source+";({RUI,IMPORTED})",{window:{}});
const d="2026-12-13", tomorrow=R.day(d,1);
const admin={role:"admin"}, pro={role:"pro"},desk={role:"desk"}, patient={role:"patient",uid:"u-a"};
const apply=(s,a,actor=patient,date=d)=>R.evolve(s,a,actor,date).state;
const request={type:"submit",project:R.projects[1],contact:true,date:tomorrow,time:"16:00"};
const start=()=>R.seed(d);
test("九个预约项目、两段时间轴、四个视频和原版问答均在",()=>{
  assert.equal(R.projects.length,9);
  assert.equal(IMPORTED.questions.length,5);
  assert.equal(R.content.filter(c=>c.type==="视频").length,videos.length);
  for (const c of Object.values(R.courses)){
    const cues=IMPORTED.cues[c.audio];
    assert.equal(cues[0][0],0);
    assert.ok(cues.every((item,i)=>item[0]<c.duration&&(!i||item[0]>cues[i-1][0])));
  }
});
test("提交、确认、改期、再确认和取消始终指向同一预约",()=>{
  const initial=start();
  let s=apply(initial,request), id=s.bookings.at(-1).id;
  assert.equal(initial.bookings.length,s.bookings.length-1);
  assert.equal(R.booking(s,id).status,"待确认");
  assert.throws(()=>apply(s,request),/已有预约/);
  assert.throws(()=>apply(s,{...request,type:"confirm",id,rev:1}));
  s=apply(s,{...request,type:"confirm",id,rev:1},desk);
  const when=R.when(R.booking(s,id));
  s=apply(s,{type:"reschedule",id,rev:2,date:tomorrow,time:"15:00"});
  assert.equal(R.when(R.booking(s,id)),when);
  assert.equal(R.booking(s,id).status,"改期待确认");
  assert.throws(()=>apply(s,{type:"cancel",id,rev:2}));
  assert.throws(()=>apply(s,{type:"cancel",id,rev:3},{...patient,uid:"u-b"}));
  s=apply(s,{type:"confirm",id,rev:3,date:tomorrow,time:"15:00"},admin);
  assert.equal(R.when(R.booking(s,id)),tomorrow+" 15:00");
  s=apply(s,{type:"cancel",id,rev:4});
  assert.equal(s.bookings.at(-1).status,"已取消");
  assert.throws(()=>apply(s,{type:"arrive",id,rev:5},desk));
});
test("预约校验拒绝无联系授权、错日期、错项目和治疗师冲突",()=>{
  for(const change of [{contact:false},{date:"2027-02-29"},{date:"2026-12-01"},{time:"24:00"},{project:"没有这个项目"}])assert.throws(()=>apply(start(),{...request,...change}));
  const b=start().bookings[0];
  assert.throws(()=>apply(start(),{type:"register",date:d,time:b.confirmed.slice(11),therapist:b.therapist,project:b.project,uid:"u-a"},desk),/占用/);
});
test("用户预约和改期按北京时间拒绝已过的分钟，前台仍能补登当天到店",()=>{
  const instant=new Date("2026-12-13T06:20:51Z");
  assert.equal(R.beijingMinute(instant),"14:20");
  assert.equal(R.beijingMinute(new Date("2026-12-13T16:00:00Z")),"00:00");
  const seed=start(),requestNow={...request,date:d,time:"14:20"};
  const run=(a,actor=patient)=>R.evolve(seed,a,actor,undefined,instant);
  for(const time of ["00:00","09:00","14:19","14:20"]){
    assert.throws(()=>run({...requestNow,time}),/时段已过/);
    assert.throws(()=>run({type:"reschedule",id:"AP-1008",rev:1,date:d,time}),/时段已过/);
  }
  assert.equal(run({...requestNow,time:"14:21"}).state.bookings.at(-1).intent,d+" 14:21");
  assert.equal(run({...request,time:"09:00"}).state.bookings.at(-1).intent,tomorrow+" 09:00");
  assert.equal(run({...requestNow,type:"register",uid:"u-a",time:"09:06"},desk).state.bookings.at(-1).status,"已确认");
  assert.equal(seed.bookings.length,20);
  assert.equal(R.booking(seed,"AP-1008").confirmed,d+" 14:30");
});
test("技术反馈与不适分开，暂停后仅专业负责人可以签署模拟恢复",()=>{
  const report={type:"report",reason:"示例",kind:"技术问题"};
  let s=apply(start(),report);
  assert.ok(R.allowed(s.users[0],d));
  s=apply(s,{...report,kind:"身体不适"});
  const review={type:"review",uid:"u-a",decision:"continue",signed:true,reviewIds:["R-3"]};
  assert.ok(!R.allowed(s.users[0],d));
  assert.throws(()=>apply(s,{type:"session",course:"breath",at:918,ended:true}));
  assert.throws(()=>R.plan(s.users[0],["am"],30,d));
  for(const actor of [admin,desk,patient])assert.throws(()=>apply(s,review,actor));
  assert.throws(()=>apply(s,{...review,signed:false},pro));
  assert.ok(!R.allowed(apply(s,{...review,decision:"keep"},pro).users[0],d));
  s=apply(s,review,pro);
  assert.ok(R.allowed(s.users[0],d));
  assert.equal(s.reports.find(r=>r.kind==="技术问题").status,"待处理");
});
test("撤回授权和需核实问答均不允许直接开练",()=>{
  let s=apply(start(),{type:"withdraw"});
  const setup={type:"profile",screen:[true,false,false,false,false],consent:true,period:"暂不填写",delivery:"暂不填写"};
  assert.ok(!R.eligible(s.users[0]));
  s=apply(s,setup);
  const review={type:"review",uid:"u-a",signed:true,decision:"continue"};
  assert.throws(()=>apply(s,review,pro));
  s=apply(s,{...setup,screen:Array(5).fill(false)});
  assert.ok(!R.eligible(s.users[0]));
  s=apply(s,review,pro);
  assert.ok(R.eligible(s.users[0]));
});
test("活动打卡不等于有效训练，两个必做项目都完成后同日仅计一次",()=>{
  let s=apply(start(),{type:"checkin"});
  const n=s.users[0].effective.length;
  const breath={type:"session",course:"breath",at:918,ended:true};
  s=apply(s,breath);
  s=apply(s,{...breath,course:"slow5",ended:false,at:300});
  assert.equal(s.users[0].effective.length,n);
  s=apply(s,{...breath,course:"slow5",at:1205.64});
  s=apply(s,breath);
  assert.equal(s.users[0].effective.length,n+1);
  assert.throws(()=>apply(s,breath,patient,R.day(d,2)));
  assert.throws(()=>apply(s,{...breath,course:"fast"}));
});
test("活动保留资格不会随新规则变更，取消后原到期日不变",()=>{
  const config={type:"config",threshold:5,validDays:2,project:"演示体验",description:"示例说明"};
  let s=apply(start(),config,admin);
  s=apply(s,{type:"hold"});
  s=apply(s,{...config,threshold:12,validDays:30},admin);
  assert.equal(s.users[0].claim.expires,tomorrow);
  assert.throws(()=>apply(s,{...request,source:"打卡领取",date:R.day(d,2)}));
  s=apply(s,{...request,source:"打卡领取"});
  assert.throws(()=>apply(s,{...request,source:"打卡领取",time:"16:15"}));
  s=apply(s,{type:"cancel",id:s.bookings.at(-1).id,rev:1});
  assert.equal(R.phase(s,s.users[0],d),"已保留资格");
  assert.equal(R.phase(s,s.users[0],R.day(d,2)),"资格已过期");
});
test("每周回顾只统计批准后的应练日，不计今天或休息日",()=>{
  const p=start().users[0];
  const report=R.lastWeek(p,d);
  assert.equal(report.all.length,7);
  assert.equal(report.planned.length,6);
  assert.equal(report.percent,100);
  assert.equal(report.all.includes(d),false);
  p.approvedOn=R.day(d,-2);
  assert.equal(R.lastWeek(p,d).planned.length,2);
  p.approvedOn=d;
  assert.equal(R.lastWeek(p,d).percent,null);
  p.approvedOn=tomorrow;
  assert.equal(R.allowed(p,d),false);
  assert.throws(()=>R.plan(p,["am"],60,d));
});
test("有点吃力可建议已选备用时段，不能自行改课、采用或解除暂停",()=>{
  const initial=start();
  const s=apply(initial,{type:"plan",slots:["am","pm"],minutes:60});
  const p=s.users[0];assert.equal(R.suggestion(p,d).changed,false);
  p.feedback.push({date:R.day(d,-1),course:"breath",feel:"有点吃力"});
  const rec=R.suggestion(p,d);assert.ok(rec.changed);
  assert.deepEqual([...rec.slots],["pm"]);
  const review=R.plan(p,rec.slots,rec.minutes,d);
  assert.deepEqual([...review.blocks[0].courses],[...p.daily]);
  assert.ok(R.difference(p.plans[0],review).includes("20:30"));
  assert.equal(p.plans.length,1);
  assert.equal(p.plans[0].blocks[0].time,"08:00");
  p.pause=true;
  assert.equal(R.suggestion(p,d),null);
  assert.throws(()=>R.plan(p,rec.slots,rec.minutes,d));
});
test("采用的时段不回填过去，也不会跨越授权撤回和重新批准",()=>{
  let s=apply(start(),{type:"plan",slots:["noon"],minutes:45});
  assert.equal(R.scheduleAt(s.users[0],R.day(d,-1)),undefined);
  assert.equal(R.scheduleAt(s.users[0],tomorrow).blocks[0].time,"12:30");
  s=apply(s,{type:"withdraw"});
  s=apply(s,{type:"profile",period:"暂不填写",delivery:"暂不填写",screen:Array(5).fill(false),consent:true});
  s=apply(s,{type:"review",uid:"u-a",signed:true,decision:"continue"},pro);
  assert.equal(R.scheduleAt(s.users[0],tomorrow),undefined);
  assert.equal(s.users[0].plans.length,1);
});
test("缺失问答、非布尔授权、缺失审批日期等异常数据都不能直接开练",()=>{
  for(const value of [{screen:null},{screen:[]},{screen:[false]},{consent:"true"},{approved:1},{pause:null},{approvedOn:null}]){
    const p={...start().users[0],...value};
    assert.ok(!R.allowed(p,d));
    assert.throws(()=>R.plan(p,["pm"],45,d));
  }
});
test("同一预约保留变更时间、来源与角色，取消释放新时段",()=>{
  let s=apply(start(),request);
  const id=s.bookings.at(-1).id;
  const applyChange=(type,rev,time,actor)=>{s=apply(s,{type,id,rev,date:tomorrow,time,therapist:R.people[0]},actor);};
  const first=tomorrow+" 16:00",second=tomorrow+" 15:00";
  assert.equal(R.occupied(s,"u-a",first).samePerson,true);
  assert.deepEqual([...R.occupied(s,"u-a",first).therapists],[]);
  applyChange("confirm",1,"16:00",desk);
  applyChange("reschedule",2,"15:00",patient);
  assert.equal(R.occupied(s,"u-a",first).samePerson,true);
  assert.equal(R.occupied(s,"u-a",second).samePerson,true);
  assert.equal(R.occupied(s,"u-a",first,id).samePerson,false);
  assert.deepEqual([...R.occupied(s,"u-a",first).therapists],[R.people[0]]);
  assert.deepEqual([...R.occupied(s,"u-a",second).therapists],[]);
  applyChange("confirm",3,"15:00",admin);
  applyChange("cancel",4,"15:00",patient);
  assert.equal(R.occupied(s,"u-a",second).samePerson,false);
  const events=R.booking(s,id).events;
  assert.equal(events.map(v=>v.actor).join("|"),"用户|前台接待|用户|管理员|用户");
  assert.equal(events[2].intent,second);assert.equal(events[2].confirmed,first);
  assert.equal(events[4].confirmed,second);
  assert.throws(()=>apply(s,{...request,source:"前台登记"}),/自助预约/);
  const b=s.bookings.find(v=>v.status==="已确认");
  s=apply(s,{type:"cancel",id:b.id,rev:1},desk);
  assert.equal(R.booking(s,b.id).events[0].confirmed,b.confirmed);
});
test("多个未解决上报须全部查看后再签署，技术反馈另行处理",()=>{
  let s=start();
  const report={type:"report",kind:"身体不适",reason:"演示"};
  s=apply(s,report);s=apply(s,{...report,kind:"技术问题"});s=apply(s,report);
  const decision={type:"review",uid:patient.uid,signed:true,decision:"continue"};
  for(const reviewIds of [undefined,[],["R-2"],["R-4"],["R-3","R-2"]]){
    assert.throws(()=>apply(s,{...decision,reviewIds},pro),/重新核对/);
  }
  s=apply(s,{...decision,reviewIds:["R-4","R-2"]},pro);
  assert.ok(!R.profile(s,patient.uid).pause);
  assert.equal(s.reports.filter(r=>r.uid===patient.uid&&r.reviewer==="专业负责人"&&r.reviewed===d).length,2);
  assert.equal(s.reports[1].status,"待处理");
  s=apply(s,{type:"resolve",report:"R-3",uid:patient.uid},desk);
  assert.equal(s.reports[1].reviewer,"前台接待");
  assert.equal(s.reports[1].reviewed,d);
  assert.ok(R.profile(s,"u-c").pause);
});
test("隔日和旧批准版本的播放不能计入新计划",()=>{
  const s=start(),a={type:"session",course:"breath",at:918,ended:true};
  for(const change of [{day:R.day(d,-1)},{approval:9}]){
    assert.throws(()=>apply(s,{...a,...change}),/已变化/);
  }
  const saved=apply(s,{...a,day:d,approval:1});
  assert.equal(saved.users[0].history.at(-1).approval,1);
  assert.ok(R.finished(saved.users[0],d,"breath"));
});
test("日历同时展示改期待确认的原时段和新意向，支持非整点与取消",()=>{
  const initial=start(),id="AP-1010";
  const find=(s,date,key)=>R.dailyGrid(s,date).flatMap(r=>r.cells).flatMap(c=>c[key]).map(b=>b.id);
  assert.ok(find(initial,d,"held").includes(id));
  assert.ok(find(initial,tomorrow,"requests").includes(id));
  assert.equal(R.dailyGrid(initial,d).length,R.times.length);
  const confirmed=apply(initial,{type:"confirm",id,rev:1,date:tomorrow,time:"10:07",therapist:R.people[2]},desk);
  assert.ok(!find(confirmed,d,"held").includes(id));
  assert.ok(!find(confirmed,tomorrow,"requests").includes(id));
  const rows=R.dailyGrid(confirmed,tomorrow);
  assert.equal(rows.length,R.times.length+1);
  assert.equal(rows.find(r=>r.time==="10:07").cells[2].held[0].id,id);
  const canceled=apply(confirmed,{type:"cancel",id,rev:2},desk);
  assert.equal(R.dailyGrid(canceled,tomorrow).length,R.times.length);
  assert.throws(()=>R.dailyGrid(initial,"N/A"));
});
