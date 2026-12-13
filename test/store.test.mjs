import {videoCode} from "../scripts/videos.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=["upstream/admin/appointment-projects.js","src/imported.js","src/model.js","src/store.js"].map(file=>readFileSync(new URL("../"+file,import.meta.url),"utf8")).join("\n");
const make=localStorage=>vm.runInNewContext(videoCode+source+"\n;({RUI,firstRead,readData})",{window:{},localStorage});
const {RUI:R,readData}=make({});
const d="2026-12-13",staff={role:"pro"},user={role:"patient",uid:"u-a"};
const clone=v=>readData(JSON.stringify(v));
test("合法快照可以从建档到恢复、采用安排和结束课程反复读写",()=>{
  let state=clone(R.seed(d));
  const step=(a,actor=user)=>{state=clone(R.evolve(state,a,actor,d,new Date(d+"T08:00:00+08:00")).state)};
  step({type:"report",kind:"身体不适",reason:"演示"});
  step({type:"review",uid:user.uid,reviewIds:["R-2"],signed:true,decision:"continue"},staff);
  step({type:"withdraw"});
  step({type:"profile",period:"暂不填写",delivery:"暂不填写",consent:true,screen:Array(5).fill(false)});
  step({type:"review",uid:user.uid,signed:true,decision:"continue"},staff);
  step({type:"plan",slots:["am","pm"],minutes:30});
  step({type:"session",course:"breath",at:918.19,ended:true});
  step({type:"feedback",course:"breath",feel:"刚好"});
  step({type:"session",course:"slow5",at:1205.64,ended:true});
  step({type:"submit",source:"自助预约",project:R.projects[1],date:d,time:"17:00",contact:true});
  const id=state.bookings.at(-1).id;
  step({type:"confirm",id,rev:1,date:d,time:"17:00",therapist:"吴雨桐"},staff);
  step({type:"arrive",id,rev:2},staff);
  step({type:"add-user",name:"本地样例"},staff);
  assert.equal(state.users.length,17);
  assert.ok(state.users[0].effective.includes(d));
});
test("拒绝有未处理不适却缺少暂停标志的记录及其他不完整数据",()=>{
  const bad=[
    s=>s.users[2].pause=false,s=>s.users[0].pause=true,s=>s.users[0].approvedOn="2026-12-45",
    s=>s.users[0].daily=["wrong"],s=>s.users[0].consent="true",s=>s.users[0].screen=[],
    s=>s.users[0].viewed=null,s=>s.users[0].history.push({}),s=>s.users.pop(),
    s=>s.users[0].id=s.users[1].id,s=>s.bookings[0].confirmed=null,s=>s.bookings[0].id="bad",
    s=>s.bookings[1].rev=0,s=>s.bookings[3].intent=d+" 24:03",s=>s.published.push("missing"),
    s=>s.config.threshold=-1,s=>s.reports[0].kind="unknown",s=>s.read.push({}),s=>s.audit.push({})
  ];
  for(const mutate of bad){const state=R.seed(d);mutate(state);assert.throws(()=>clone(state),mutate.toString());}
});
test("损坏的存档仅允许只读预览，禁止静默覆盖",()=>{
  for(const raw of ["","invalid","{}","null","[]"]){
    let writes=0;
    const {firstRead}=make({getItem:()=>raw,setItem:()=>writes++});
    assert.equal(firstRead().locked,true);
    assert.equal(writes,0);
  }
});
test("禁用站点存储时明确降级到单页临时演示",()=>{
  for(const store of [{getItem(){throw Error("denied");}},{getItem(){return null;},setItem(){throw Error("full");}}]){
    const result=make(store).firstRead();
    assert.equal(result.memoryOnly,true);
    assert.equal(result.locked,false);
    assert.equal(result.data.version,1);
  }
});
test("旧快照可以追加专业签署，签署与反馈一一对应，备注不进入通用日志",()=>{
  const before=R.seed(d);
  delete before.signoffs;
  let s=clone(before);
  assert.equal(s.signoffs.length,0);
  s=clone(R.evolve(s,{type:"report",kind:"身体不适",reason:"模拟不适"},user,d).state);
  const review={type:"review",uid:user.uid,decision:"keep",signed:true,reviewIds:["R-2"],memo:"  仅供演示的备注  "};
  assert.throws(()=>R.evolve(s,{...review,memo:"示".repeat(161)},staff,d),/160/);
  assert.throws(()=>R.evolve(s,{...review,memo:123},staff,d),/160/);
  s=clone(R.evolve(s,review,staff,d).state);
  assert.equal(s.signoffs[0].memo,"仅供演示的备注");
  assert.equal(s.signoffs[0].result,"暂停待复核");
  assert.equal(s.signoffs[0].reviewer,R.staffMembers.pro.name);
  assert.equal(s.signoffs[0].kind,"不适复核");
  assert.doesNotMatch(JSON.stringify([s.users,s.audit,s.reports]),/仅供演示的备注/);
  s=clone(R.evolve(s,{...review,decision:"continue",memo:""},staff,d).state);
  assert.equal(s.signoffs.length,2);
  assert.notEqual(s.signoffs[0].id,s.signoffs[1].id);
  assert.equal(s.signoffs[0].result,"方案已批准");
  assert.deepEqual([...s.signoffs[0].reportIds],["R-2"]);
  const wrongOwner=clone(s);
  wrongOwner.signoffs[0].reportIds=["R-1"];
  assert.throws(()=>clone(wrongOwner));
  const duplicate=clone(s);
  duplicate.signoffs.push(duplicate.signoffs[0]);
  assert.throws(()=>clone(duplicate));
});
test("新建账号首次方案为第 1 次批准，撤回后需重新审核且旧安排不复用",()=>{
  let s=clone(R.seed(d));
  const patient={role:"patient",uid:"u-b"};
  const submit={type:"profile",period:"暂不填写",delivery:"暂不填写",consent:true,screen:Array(5).fill(false)};
  const approve={type:"review",uid:patient.uid,signed:true,decision:"continue"};
  s=clone(R.evolve(s,approve,staff,d).state);
  assert.equal(s.users[1].approval,1);
  assert.equal(s.signoffs[0].approval,1);
  assert.equal(s.signoffs[0].kind,"方案审核");
  s=clone(R.evolve(s,{type:"plan",slots:["am","pm"],minutes:30},patient,d).state);
  s=clone(R.evolve(s,{type:"withdraw"},patient,d).state);
  assert.ok(!R.allowed(s.users[1],d));
  s=clone(R.evolve(s,submit,patient,d).state);
  assert.ok(!R.allowed(s.users[1],d));
  s=clone(R.evolve(s,approve,staff,d).state);
  assert.equal(s.signoffs[0].approval,2);
  assert.equal(R.scheduleAt(s.users[1],d),undefined);
});
