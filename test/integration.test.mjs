import {videoCode,videos} from "../scripts/videos.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFile,stat} from "node:fs/promises";
import {join} from "node:path";
import vm from "node:vm";
import {sources,replaceOne,root,legacy,mediaNames} from "../scripts/build.mjs";

const read=f=>readFile(join(root,f),"utf8");
const {html,css,js,pair}=await sources();
const modules=await legacy();
const modelSources=await Promise.all(["upstream/admin/appointment-projects.js","src/imported.js","src/model.js"].map(read));
const model=vm.runInNewContext(videoCode+modelSources.join("\n")+";\nRUI",{window:{}});
const date="2026-12-13";

test("构建可重现，任何上游替换数量不对都停止",async()=>{
  assert.throws(()=>replaceOne("aab","a","x"),/match count/);
  assert.throws(()=>replaceOne("aab","c","x"),/match count/);
  assert.equal(replaceOne("aaabb","aab","zz"),"azzb");
  assert.equal(html,await read("site/index.html"));
  assert.equal(pair,await read("site/pair.html"));
  assert.equal(pair.match(/<iframe /g).length,2);
  assert.match(pair,/index.html#user\/today/);
  assert.match(pair,/index.html#admin\/home/);
  assert.equal(css,await read("site/rui.css"));
  assert.equal(js,await read("site/rui.js"));
  assert.doesNotThrow(()=>new vm.Script(js));
});
test("站点只使用相对路径和本地文件，可挂在任意子目录",async()=>{
  assert.match(html,/lang="zh-CN"/);
  assert.match(html,/viewport-fit=cover/);
  assert.doesNotMatch(html+pair+css+js,/\/Users\/|file:\/\/|https?:\/\/(?!www.w3.org\/2000\/svg)/);
  assert.doesNotMatch(html+css+js,/\bfetch\s*\(|new WebSocket\s*\(|sendBeacon\(|XMLHttpRequest/);
  for(const name of mediaNames){
    const size=(await stat(join(root,"site/media",name))).size;
    assert.ok(size>1024);
    assert.equal(size,(await stat(join(root,"media",name))).size);
  }
  assert.equal(mediaNames.length,2+2*videos.length);
});
test("保留门店应用，双端共享的预约替换演示表，不修改原版存储",async()=>{
  const catalog=vm.runInNewContext(await read("upstream/admin/catalog.js")+"; window.RUI_MENUS",{window:{}});
  const ids=catalog.flatMap((gs,side)=>gs.flatMap(g=>(g.children.length?g.children:[g]).map(m=>side+":"+m.name)));
  assert.equal(new Set(ids).size,56);
  assert.ok(ids.includes("0:项目预约")&&ids.includes("1:工作台"));
  assert.equal(modules.split("@@RUI_CONTEXT@@").length,2);
  assert.doesNotMatch(modules,/jinluo-preview-v1|<script defer src=|href="style.css"|putRecord\("0:项目预约"/);
  assert.match(modules,/rui-pair-commerce-v1/);
  assert.match(modules,/__RUI_FRAME__\.visits/);
  assert.match(modules,/__RUI_FRAME__\.clients/);
});
test("新建演示档案不带出其他档案的授权、记录与活动",()=>{
  const initial=model.seed(date),a=initial.users[0];
  a.claim={project:"示例"};a.feedback.push("x");a.plans.push("x");a.viewed["x"]=99;
  const {state,id}=model.evolve(initial,{type:"add-user",name:"测试昵称"},{role:"desk"},date);
  const person=model.profile(state,id);
  assert.equal(model.gate(person),"待授权");
  for(const prop of ["checkins","feedback","history","plans","effective"])assert.equal(person[prop].length,0);
  assert.equal(person.claim,null);
  assert.equal(Object.keys(person.viewed).length,0);
  assert.equal(person.screen,null);
  assert.equal(person.approved,false);
});
test("所有排期保留原有课程和休息日，时段放不下时不保存",()=>{
  const state=model.seed(date),p=state.users[0];
  for(const minutes of [15,20,30,45,60])for(const slots of [["am"],["am","pm"],["pm","noon","am"]]){
    const item=model.plan(p,slots,minutes,date);
    assert.deepEqual([...item.blocks.flatMap(b=>b.courses)],[...p.daily]);
    if(item.blocks.some(block=>block.courses.reduce((n,id)=>n+model.courses[id].duration,0)>minutes*60)){
      assert.throws(()=>model.evolve(state,{type:"plan",slots,minutes},{role:"patient",uid:p.id},date),/时段不足/);
    }else{
      const saved=model.evolve(state,{type:"plan",slots,minutes},{role:"patient",uid:p.id},date).state.users[0];
      assert.equal(saved.rest,p.rest);
      assert.equal(saved.plans[0].version,1);
      assert.deepEqual([...saved.daily],[...p.daily]);
      assert.equal(model.week[saved.rest],"二");
    }
  }
});
test("演示记录按北京时间自然日统计，休息日不打断连续记录",()=>{
  const p=model.seed(date).users[0];
  p.effective=["2026-12-07","2026-12-09","2026-12-10","2026-12-11","2026-12-12"];
  assert.equal(model.streak(p,date),5);
  assert.equal(model.streak(p,model.day(date,1)),0);
  assert.equal(model.monday("2027-01-01"),"2026-12-28");
  assert.equal(model.day("2028-02-28",1),"2028-02-29");
  assert.equal(model.validDate("2026-02-29"),false);
});
test("页面保留辅助功能、减少动效和移动端安全区",()=>{
  for(const pattern of [/prefers-reduced-motion/,/safe-area-inset-bottom/,/safe-area-inset-top/,/focus-visible/,/100dvh/])assert.match(css,pattern);
  assert.doesNotMatch(html,/user-scalable=no|maximum-scale/);
  assert.match(html,/aria-labelledby="sheet-title"/);
  assert.match(html,/role="status"/);
  assert.match(js,/role="alert"/);
  assert.match(js,/aria-pressed=/);
});

