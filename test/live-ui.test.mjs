import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const read = file=>readFileSync(new URL("../live/public/"+file,import.meta.url),"utf8");
const source = read("app.js");
const html = read("index.html");
const css = read("style.css");
const display = '<img src=x onerror="alert(1)">';
const payload = (role,changes={})=>({
  user:{id:1,username:"trial",display,role,mustChange:false},today:"2026-12-14",
  users:[{id:1,username:"trial",display,role,enabled:true}],
  patients:[{id:1,display,rev:9,status:"待审核",consent:true,restDay:2,answers:[false],
    reviews:[{at:"2026-12-14T03:00:00Z",actor:"专业人员",decision:"opinion",note:display}],openReports:[],...changes}],
  appointments:[{id:2,date:"2026-12-14",time:"15:30",display,status:"待确认"}],
  courses:[{id:"breath",title:"呼吸放松",audio:"./media/breath.mp3",seconds:918}],
  questions:["虚构问题"],slots:{am:"08:00",noon:"12:30",pm:"20:30"},audit:[]
});

// Render the real helpers with minimal stubs. The tests don't rely on a browser or a running server.
async function workspace(){
  const calls=[], nodes=new Map(), events={};
  function node(name){
    if(!nodes.has(name)) nodes.set(name,{
      innerHTML:"",textContent:"",open:false,
      setAttribute(){},removeAttribute(){},focus(){},replaceChildren(){this.innerHTML=""},
      showModal(){this.open=true},close(){this.open=false},
      addEventListener(){}, querySelector(sel){return node(sel)}
    });
    return nodes.get(name);
  }
  const env={
    document:{getElementById:node,addEventListener(){}},
    window:{addEventListener:(name,fn)=>{events[name]=fn}},
    AbortController,clearTimeout,setTimeout(){},clearInterval,setInterval(){},
    FormData:class {
      constructor(form){this.data=form.values}
      get(key){return this.data[key]??null}
      has(key){return Object.hasOwn(this.data,key)}
    },
    Audio:class{
      async play(){this.paused=false;this.onplaying?.()}
      pause(){this.paused=true;this.onpause?.()}
      removeAttribute(){} load(){}
    },
    fetch:async(url,opts)=>{
      calls.push({url,opts});
      return {ok:true,json:async()=>({user:null})};
    }
  };
  const ui = runInNewContext(source+
    "\n;({render,handle,send,review,startAudio,pulse,submission,current:()=>playback,view:()=>tab})",env);
  await new Promise(resolve=>setImmediate(resolve));
  return {ui,env,calls,events,main:node("app"),sheet:node("sheet")};
}

test("试用网页使用相对路径、同源会话和外置脚本，不存储账号或健康信息",async()=>{
  const {calls,main}=await workspace();
  assert.match(html,/viewport-fit=cover/);
  assert.match(css,/:focus-visible/);
  assert.match(css,/prefers-reduced-motion/);
  assert.doesNotMatch(source+html+css,/https?:\/\/|localStorage|sessionStorage|document\.cookie|indexedDB|<style\b|\sstyle=|\son(?:click|submit|load|error)=/i);
  assert.match(main.innerHTML,/data-api="login"/);
  assert.match(main.innerHTML,/href="\.\.\/rui-demo\/pair\.html"/);
  assert.equal(calls[0].url,"./api/state");
  assert.equal(calls[0].opts.headers["X-Rui"],"1");
  assert.equal(calls[0].opts.credentials,"same-origin");
  assert.equal(calls[0].opts.cache,"no-store");
});

test("强制改密、账号管理与前台视图分离，名单和审核意见按文本显示",async()=>{
  const {ui,main,sheet}=await workspace();
  const s=payload("admin");
  s.user.mustChange=true;
  ui.render(s);
  assert.match(main.innerHTML,/data-api="password"/);
  assert.doesNotMatch(main.innerHTML,/新建账号|登记到店|查看档案/);
  ui.render(payload("admin"));
  assert.match(main.innerHTML,/新建账号/);
  assert.doesNotMatch(main.innerHTML,/<img src=x/);
  assert.match(main.innerHTML,/&lt;img src=x/);
  ui.handle("new-account");
  assert.doesNotMatch(sheet.innerHTML,/value="admin"/);
  ui.render(payload("desk"));
  assert.doesNotMatch(main.innerHTML,/新建账号|查看档案|安全建档|操作记录/);
  assert.match(main.innerHTML,/确认预约/);
});

test("专业人员只提交意见，负责人复核需要当前密码，待核实项不可批准或恢复",async()=>{
  const {ui,sheet}=await workspace();
  function inspect(role,changes){
    const s=payload(role,changes);
    ui.render(s);
    ui.review(s.patients[0]);
    return sheet.innerHTML;
  }
  const pro=inspect("pro");
  assert.match(pro,/提交专业意见/);
  assert.doesNotMatch(pro,/name="decision"|<img src=x/);
  const lead=inspect("lead");
  assert.match(lead,/value="approve"/);
  assert.match(lead,/name="decision" required>/);
  assert.match(lead,/autocomplete="current-password"/);
  assert.match(lead,/name="confirm" required/);
  assert.doesNotMatch(inspect("lead",{answers:[true]}),/value="approve"/);
  assert.doesNotMatch(inspect("lead",{consent:false,answers:null}),/data-api="review"|专业意见与审核记录/);
  const paused=inspect("lead",{status:"暂停待复核"});
  assert.match(paused,/value="resume"/);
  assert.doesNotMatch(paused,/value="approve"/);
  assert.doesNotMatch(inspect("lead",{status:"暂停待复核",answers:[true]}),/value="resume"/);
});

test("待审核、暂停和休息日均无跟练入口，AI 仅在批准后可安排时段",async()=>{
  const {ui,main}=await workspace();
  for(const status of ["待建档","待审核","暂停待复核","暂缓"]){
    ui.render(payload("patient",{status}));
    assert.doesNotMatch(main.innerHTML,/开始跟练|AI 安排/);
  }
  ui.render(payload("patient",{status:"已批准",restToday:true}));
  assert.doesNotMatch(main.innerHTML,/开始跟练/);
  ui.render(payload("patient",{status:"已批准"}));
  assert.match(main.innerHTML,/开始跟练/);
  assert.match(main.innerHTML,/AI 安排/);
});

test("离线或会话心跳失效会停止录音。未送达的不适反馈明确提示且阻止本页续播",async()=>{
  const {ui,sheet,main,events,env}=await workspace();
  const s=payload("patient",{status:"已批准"});
  ui.render(s);
  ui.startAudio(s.courses[0],"first");
  const initial=ui.current().audio;
  events.offline();
  assert.equal(initial.paused,true);
  assert.equal(ui.current(),null);
  ui.startAudio(s.courses[0],"second");
  env.fetch=async()=>{throw Error("offline")};
  await ui.pulse(ui.current());
  assert.equal(ui.current(),null);
  ui.startAudio(s.courses[0],"third");
  ui.handle("discomfort");
  assert.equal(ui.current(),null);
  assert.match(sheet.innerHTML,/上报并暂停训练/);
  await ui.send("feedback",{kind:"身体不适",reason:"虚构反馈"});
  const pane=env.document.getElementById("view");
  assert.match(pane.innerHTML,/反馈未送达/);
  // Re-rendering cached state after dismissing the form must not restore playback.
  ui.render(s);
  assert.doesNotMatch(main.innerHTML,/开始跟练|AI 安排/);
  assert.match(main.innerHTML,/未送达/);
});

test("分配人员和负责人可处理技术问题，不适单独复核，首次审核前不能恢复训练",async()=>{
  const {ui,sheet,main}=await workspace();
  const example={status:"暂停待复核",previouslyApproved:false,proId:1,
    openReports:[{id:5,kind:"身体不适",reason:"试用不适",at:"2026-12-14T11:12:00Z"},
                 {id:8,kind:"技术问题",reason:"录音按钮",at:"2026-12-14T09:00:00Z"}]};
  ui.render(payload("patient",example));
  ui.handle("tab","record");
  assert.doesNotMatch(main.innerHTML,/处理技术问题/);
  for(const role of ["lead","pro"]){
    const s=payload(role,example);
    ui.render(s);
    ui.review(s.patients[0]);
    assert.equal(sheet.innerHTML.match(/处理技术问题/g).length,1);
    assert.match(sheet.innerHTML,/尚无已批准/);
    assert.doesNotMatch(sheet.innerHTML,/恢复训练/);
    const form={dataset:{api:"review"},values:{password:"local",note:"虚构意见"}};
    assert.equal(ui.submission(form).signed,false);
    form.values.confirm="on";
    assert.equal(ui.submission(form).signed,true);
    ui.handle("resolve","8");
    assert.deepEqual({...ui.submission({dataset:{api:"resolve"},values:{}})},{id:1,rev:9,reportId:8});
  }
});
