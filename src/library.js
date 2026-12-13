"use strict";
function watched(item){
  const seconds=ui.patient&&item.file?me().viewed[item.id]||0:0;
  const ended=seconds>0&&seconds>=item.durationSec-.05;
  return {seconds,ended,remaining:seconds>=1&&!ended};
}
function cover(item){
  if(item.file){
    const {seconds}=watched(item);
    return `<div class="thumbnail"><img loading="lazy" src="${asset(item.file+".jpg")}" alt=""><span>${icon("play",20)}</span>
      ${seconds>0?`<i class="watched" style="width:${Math.min(100,seconds/item.durationSec*100).toFixed(2)}%"></i>`:""}</div>`;
  }
  return `<div class="thumbnail paper-art ${item.id==="home-article"?"lilac":""}">${icon(item.id==="home-article"?"leaf":"book",34)}</div>`;
}
function articleRow(item){
  const published=data.published.includes(item.id),patient=ui.patient;
  const {seconds,ended,remaining}=watched(item);
  const tip=ended?" · 已看完":remaining?" · 看到 "+R.clock(seconds):"";
  return `<div class="content-item"><button type="button" class="story" ${action("story:"+item.id)}>
    ${cover(item)}<span class="row-text"><strong>${h(item.title)}</strong>
    <small>${h(item.topic)} · ${h(item.length)}${tip}</small></span>
    ${patient?icon("right",16):status(published?"已上架":"已下架")}</button>
    ${!patient&&ui.role==="admin"?btn(published?"下架":"上架","publish:"+item.id,"soft"):""}</div>`;
}
function stories(){
  const q=ui.filters.library.trim().toLowerCase();
  const all=R.content.filter(c=>
    (!ui.patient||data.published.includes(c.id))&&
    (ui.libraryType==="全部"||c.type===ui.libraryType||ui.libraryType==="继续观看"&&watched(c).remaining)&&
    (!q||[c.title,c.topic].some(v=>v.toLowerCase().includes(q)))
  );
  const blank=q?"未找到相关科普":ui.libraryType==="继续观看"?"暂无未看完的视频":"暂无相关内容";
  return all.map(articleRow).join("")||empty(blank,q?"试试其他关键词。":"","book");
}
function library(){
  const categories=ui.patient?["全部","视频","图文","继续观看"]:["全部","视频","图文"];
  return `<div class="stack">
    ${subhead(ui.patient?"康复科普":"科普内容",ui.patient?"随时可以观看，不计入训练时长。":"管理用户端的图文和视频。仅管理员可调整上架状态。")}
    <section class="panel">
    <div class="query">${searchInput("library-query","搜索科普标题或主题",ui.filters.library)}</div>
    ${filters(categories,ui.libraryType,"library-type")}
    <div id="stories" class="stories">${stories()}</div></section>
    ${hint("演示素材仅供预览。标题、内容和发布授权待机构确认。")}
    </div>`;
}
function story(id){
  const item=R.content.find(c=>c.id===id);
  if(!item||ui.patient&&!data.published.includes(id))return;
  const {seconds,remaining}=watched(item);
  let resume=remaining?seconds:0;
  const playable=!!item.file;
  const media=playable?`<video aria-label="${h(item.title)}" playsinline webkit-playsinline controls preload="metadata" poster="${asset(item.file+".jpg")}" id="clip" src="${asset(item.file+".mp4")}"></video>
    <div id="video-error" role="alert"></div>
    <div id="clip-state" class="clip-state" ${resume?"":"hidden"}>
      <small role="status">${resume?"上次看到 "+R.clock(resume):""}</small>
      ${btn("从头播放","clip-replay","text","play")}</div>`:
    `<article class="reading">${item.text.map(([title,para])=>`<h3>${h(title)}</h3><p>${h(para)}</p>`).join("")}</article>`;
  sheet(item.type==="视频"?"科普视频":"科普阅读",`<div class="stack tight"><h2 class="reading-title">${h(item.title)}</h2>${media}
    ${hint("仅作科普演示，内容与发布授权待机构确认。")}
    ${ui.patient?btn("预约到店评估","from-story:"+id,"primary wide","calendar"):btn("完成","close","soft wide")}</div>`,
    {cls:"reader",close:()=>{
      const el=$("clip");
      if(!el)return;
      const time=el.ended?item.durationSec:Math.floor(el.currentTime);
      el.pause();el.removeAttribute("src");el.load();
      if(ui.patient&&time>0&&time!==seconds)act({type:"watch",content:id,time},{keep:true});
    }});
  $("sheet").dataset.content=id;
  if(playable){
    const video=$("clip"),state=$("clip-state"),error=$("video-error");
    video.addEventListener("loadedmetadata",()=>{
      if(ui.patient&&resume>=1&&resume<video.duration-.1)video.currentTime=resume;
    });
    video.addEventListener("playing",()=>{state.hidden=true;});
    video.addEventListener("ended",()=>{
      state.hidden=false;state.querySelector("small").textContent="已看完";
    });
    video.addEventListener("error",()=>{
      if(video.hasAttribute("src")){
        state.hidden=true;error.innerHTML=notice("视频暂时无法播放，请重试。","orange")+btn("重新加载","clip-retry","soft wide");
      }
    });
    error.addEventListener("click",event=>{
      if(!event.target.closest('[data-act="clip-retry"]'))return;
      resume=video.currentTime||resume;error.textContent="";reloadMedia(video,item.file+".mp4");
    });
  }
}
function publish(id){
  const c=R.content.find(c=>c.id===id),show=!data.published.includes(id);
  sheet(show?"上架内容":"下架内容",`<div class="stack tight"><div class="story">${cover(c)}<strong>${h(c.title)}</strong></div>
    ${notice(show?"这条内容将显示在本机的用户端科普列表。":"下架后，用户端将不再显示这条内容。已有预约不受影响。")}</div>`,
    {observe:s=>s.published.includes(id),submit:show?"确认上架":"确认下架",save:()=>act({type:"publish",content:id})});
}
function activityManagement(){
  const c=data.config,totals=[data.users.filter(p=>p.checkins.length).length,data.users.filter(p=>p.claim).length,data.users.filter(p=>p.claim?.booking).length];
  const claims=data.users.filter(p=>p.claim);
  return `<div class="stack">${subhead("打卡活动","活动打卡和有效训练日分别记录，不鼓励额外训练。")}
    <div class="columns"><div class="stack">
    ${panel("活动设置",`<div class="pad stack tight"><h3>${h(c.project)}</h3><p>${h(c.description)}</p>${kv([["达标条件","累计打卡 "+c.threshold+" 天"],["领取后有效期",c.validDays+" 天"],["每人领取次数","1 次"]])}
    ${ui.role==="admin"?btn("编辑活动","campaign-edit","soft wide","edit"):hint("仅管理员可修改。")}
    ${hint("更新仅影响尚未领取的用户。正式活动规则待机构确认。")}</div>`)}
    ${panel("领取记录",claims.length?claims.map(p=>row("user:"+p.id,p.name,"有效期至 "+p.claim.expires,"gift","purple",status(R.phase(data,p,today)))).join(""):empty("暂无领取记录","","gift"))}
    </div>
    ${panel("参与情况",`<div class="pad">${kv(["已参与","已领取","已预约"].map((label,i)=>[label,totals[i]+" 人"]))}</div>`)}
    </div></div>`;
}
function editCampaign(){
  const c=data.config;
  sheet("编辑打卡活动",`<div class="stack tight">
    ${input("项目名称","project",c.project,"text",'required maxlength="40"')}
    <div class="form-pair">${input("打卡天数","threshold",c.threshold,"number",'min="1" max="99" step="1" required') }
    ${input("有效天数","validDays",c.validDays,"number",'min="1" max="365" step="1" required')}</div>
    ${textArea("活动说明","description",c.description,200)}
    ${notice("已领取用户的项目和到期日保持不变。")}</div>`,
    {observe:s=>s.config,submit:"保存设置",save:f=>act({type:"config",...Object.fromEntries(f)})});
}
function campaignCard(){
  const p=me(),state=R.phase(data,p,today),pending=p.checkins.includes(today);
  const threshold=p.claim?.threshold||data.config.threshold;
  const take=state==="已达标"||state==="已保留资格";
  return panel("打卡活动",`<div class="pad stack tight">
    <div class="spread"><strong>${h(p.claim?.project||data.config.project)}</strong>${status(state)}</div>
    <div class="progress"><span style="width:${Math.min(100,p.checkins.length/threshold*100)}%"></span></div>
    <div class="spread"><small>累计 ${p.checkins.length} / ${threshold} 天</small><small>${p.claim?"有效期至 "+R.md(p.claim.expires):"领取后 "+data.config.validDays+" 天有效"}</small></div>
    <p>${h(p.claim?.description||data.config.description)}</p>
    ${p.claim?.booking?btn("查看活动预约","booking:"+p.claim.booking,"soft wide","calendar"):take?
      `<div class="flex-buttons">${state==="已达标"?btn("保留资格","hold","soft"):""}${btn("使用资格预约","redeem","primary")}</div>`:
      state==="资格已过期"?"":btn(pending?"今日已打卡":"活动打卡","checkin","soft wide","checkCircle",pending?"disabled":"")}
    ${hint("每天最多打卡一次，不计为有效训练。活动规则待机构确认。")}</div>`,"","activity");
}
