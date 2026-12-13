import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {validateVideos,videos,videoCode} from "../scripts/videos.mjs";
import {mediaNames} from "../scripts/build.mjs";

const read=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
const source=["upstream/admin/appointment-projects.js","src/imported.js","src/model.js","src/store.js"].map(read).join("\n");
function app(rows){
  const code="const RUI_VIDEOS="+JSON.stringify(validateVideos(rows))+";";
  return vm.runInNewContext(code+source+";({r:RUI,readData,IMPORTED})",{window:{}});
}

test("视频清单与三个归档视频一致，封面和视频都进入发布包",()=>{
  const {IMPORTED}=app(videos);
  for(const source of IMPORTED.videos){
    const video=videos.find(v=>v.id===source.id);
    assert.equal(video.durationSec,source.durationSec);
  }
  for(const v of videos){
    for(const ext of [".jpg",".mp4"])assert.ok(mediaNames.includes(v.file+ext));
  }
  assert.doesNotMatch(videoCode,/<\/script/i);
});
test("添加视频可先预览，默认不上架，清单拒绝重复编号、不安全路径或异常时长",()=>{
  const item={id:"new-video",file:"new-video",title:"新素材",topic:"到店评估",durationSec:31};
  assert.equal(validateVideos([item])[0].visible,false);
  for(const bad of [{id:"../mmm"},{file:"https://invalid"},{id:"constructor"},{id:"assessment-article"},{title:""},{durationSec:"31"},{durationSec:0},{visible:1},{file:"bad.name"}]){
    assert.throws(()=>validateVideos([{...item,...bad}]));
  }
  assert.throws(()=>validateVideos([item,item]));
  const extra={...item,id:"second-clip",file:"second-clip",visible:true};
  const old=app(videos).r.seed("2026-12-13");
  old.published=old.published.filter(id=>id!=="assessment-video");
  const future=app([...videos,item,extra]);
  const updated=future.readData(JSON.stringify(old));
  assert.ok(updated.catalog.includes(item.id));
  assert.ok(updated.published.includes(extra.id));
  assert.ok(!updated.published.includes(item.id));
  assert.ok(!updated.published.includes("assessment-video"));
  const hidden=future.r.evolve(updated,{type:"publish",content:extra.id},{role:"admin"}).state;
  assert.ok(!future.readData(JSON.stringify(hidden)).published.includes(extra.id));
  const rolledBack=app(videos).readData(JSON.stringify(hidden));
  assert.ok(!rolledBack.catalog.includes(item.id));
  assert.ok(!rolledBack.published.includes("assessment-video"));
});
test("视频观看与完成课程互不影响，用户端不能写入下架内容、图文或超长时间",()=>{
  const {r}=app(videos);
  const day="2026-12-13",actor={role:"patient",uid:"u-b"};
  const base=r.seed(day),id=videos[0].id;
  const watch=(content,time)=>r.evolve(base,{type:"watch",content,time},actor,day).state;
  const s=watch(id,4);
  assert.equal(s.users[1].viewed[id],4);
  assert.equal(s.users[1].history.length,0);
  assert.ok(!r.allowed(s.users[1],day));
  for(const [k,at] of [[id,1e6],[id,-1],["home-article",3],["invalid",0]])assert.throws(()=>watch(k,at));
  base.published=base.published.filter(k=>k!==id);
  assert.throws(()=>watch(id,1));
});
