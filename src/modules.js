"use strict";
// The original Chinese management modules are kept separate to preserve their table and form behavior.
const groups=window.RUI_MENUS.flatMap((list,side)=>list.map(group=>({
  name:group.name,side,items:(group.children.length?group.children:[group]).map(m=>({
    name:m.name,side,id:side+":"+m.name,group:group.name,section:side?"企业设置":"门店经营"
  }))
})));
const modules=groups.flatMap(g=>g.items);
const moduleById=id=>modules.find(item=>item.id===id);
const moduleIcons=["chart","money","calendar","users","inbox","bars","chat","gear","clipboard","grid","person","building","users","gear","log","money","apps"];
const moduleShades=["blue","purple","orange","mint"];
function appDirectory(query=""){
  const needle=query.trim().toLowerCase();
  const sections=[0,1].map(side=>{
    const rows=groups.map((group,i)=>{
      if(group.side!==side)return "";
      const found=group.items.filter(m=>[m.name,m.group,m.section].some(v=>v.toLowerCase().includes(needle)));
      if(!found.length)return "";
      return `<div class="app-category"><h3>${boxIcon(moduleIcons[i],moduleShades[i%4],20)}${h(group.name)}</h3>
        <div class="app-links">${found.map(item=>btn(item.name,"module:"+item.id,"app-link")).join("")}</div></div>`;
    }).join("");
    return rows?panel(side?"企业设置":"门店经营",`<div class="app-directory">${rows}</div>`):"";
  }).join("");
  return sections||empty("未找到应用","请换个关键词试试。","apps");
}
function allApps(){
  return `<div class="stack">
    ${subhead("全部应用",modules.length+" 个管理入口 · 仅限虚构业务演示",btn("操作记录","nav:log","soft","log"))}
    <section class="panel quick-apps">
      ${[["0:收银开单","money"],["0:员工排班","calendar"],["0:库存管理","inbox"],["0:经营数据","bars"]].map(([id,glyph],i)=>`<button type="button" ${action("module:"+id)}>${boxIcon(glyph,moduleShades[i],22)}${h(moduleById(id).name)}${icon("right",16)}</button>`).join("")}
    </section>
    ${searchInput("app-query","搜索应用名称或分类")}
    <div id="app-directory" class="stack">${appDirectory()}</div>
    ${hint("项目预约和工作台进入双端共享页面。门店收银、库存和企业设置均使用本地模拟记录。")}
    </div>`;
}
const landingRoutes={"1:工作台":"home","0:项目预约":"appointments"};
function openModule(id){
  if(!moduleById(id)||ui.patient||ui.role!=="admin")return;
  if(landingRoutes[id])return navigate(landingRoutes[id]);
  ui.legacy=id;navigate("module");
}
function moduleScreen(){
  const item=moduleById(ui.legacy);
  return `<div class="module-pane"><div class="module-head">
    ${btn("全部应用","nav:apps","text","left")}<span>${h(item.section)} / ${h(item.group)}</span>
    ${ib("刷新当前模块","refresh-module","timeChange",18)}
    </div><iframe id="module-frame" title="${h(item.name)}" referrerpolicy="no-referrer"></iframe></div>`;
}
function frameContext(){
  const site="示例南塘店（门店）";
  return {
    route:ui.legacy,
    visits:data.bookings.slice().reverse().map(b=>{
      const when=R.when(b),p=R.profile(data,b.uid);
      return {id:b.id,"客户姓名":p.name,"日期":when.slice(0,10),"时间":when.slice(11),"项目":b.project,"手机号":p.phone,"产康师":b.therapist,"所属门店":site,
        "状态":b.status==="已确认"?"已预约":b.status,"备注":b.status==="改期待确认"?"意向 "+b.intent:b.id};
    }),
    // No screening, training reports or approvals are shared with store applications.
    clients:data.users.map(p=>({
      id:"linked-"+p.id,"客户姓名":p.name,"手机号":p.phone,"卡号":"R-"+String(p.idx+1).padStart(3,"0"),
      "所属门店":site,"客户类型":"新客","来源渠道":"用户档案","总消费":0,"到店次数":0,"备注":"来自双端演示档案"
    }))
  };
}
function mountModule(){
  const frame=$("module-frame");
  if(!frame)return;
  const payload=JSON.stringify(frameContext()).replaceAll("<","\\u003c").replaceAll(">","\\u003e").replaceAll("&","\\u0026");
  frame.srcdoc=ADMIN_SOURCE.replace("@@RUI_CONTEXT@@",()=>payload);
}
window.addEventListener("message",event=>{
  if(ui.patient||ui.role!=="admin"||ui.tab!=="module"||!$("module-frame")||event.source!==$("module-frame").contentWindow)return;
  const msg=event.data;
  if(msg?.type==="rui-route"&&moduleById(msg.id))openModule(msg.id);
  if(msg?.type==="rui-book"){if(paired)return relay("new-visit");navigate("visits",true);bookSheet();}
  if(msg?.type==="rui-person"&&R.profile(data,msg.id))userDetail(msg.id);
  if(msg?.type==="rui-visit"&&R.booking(data,msg.id))showBooking(msg.id);
});

