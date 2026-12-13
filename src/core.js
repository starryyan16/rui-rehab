"use strict";
const $=id=>document.getElementById(id);
const h=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const R=RUI,key=demoKey;
let {raw,data,locked,memoryOnly}=firstRead();
let today=R.today();
const ui={
  role:"admin",uid:"u-a",tab:"home",patient:false,compact:false,
  dates:{agenda:today,bookings:"",schedule:today},filters:{status:"",search:"",review:"",type:"",users:"",library:""},
  trend:7,back:null,expanded:false,libraryType:"全部",recordMonth:today.slice(0,7),
  clinic:"南塘店", adminName:"宋知夏",legacy:"",modal:null,audioMuted:false
};
const actor=()=>({role:ui.patient?"patient":ui.role,uid:ui.patient?ui.uid:undefined});
const me=()=>R.profile(data,ui.uid);
const visibleName=p=>p?.name||"演示用户";
const masked=p=>p.phone.slice(0,3)+" **** "+p.phone.slice(-4);
const action=(cmd)=>`data-act="${h(cmd)}"`;
const btn=(text,cmd,cls="",img="",extra="")=>`<button type="button" class="btn ${cls}" ${action(cmd)} ${extra}>${img?icon(img,18):""}${h(text)}</button>`;
const ib=(label,cmd,img,size=20,cls="")=>`<button type="button" title="${h(label)}" aria-label="${h(label)}" class="ib ${cls}" ${action(cmd)}>${icon(img,size)}</button>`;
const empty=(text,tip="",img="inbox")=>`<div class="empty">${icon(img,32)}<strong>${h(text)}</strong>${tip?`<span>${h(tip)}</span>`:""}</div>`;
const chip=(text,colour="grey")=>`<span class="chip ${colour}">${h(text)}</span>`;
const status=s=>chip(s,({"已到店":"green","已确认":"blue","已预约":"blue","待确认":"orange","改期待确认":"purple","待评估":"orange","暂停待复核":"red","待复核":"red","方案已批准":"green","已完成":"green","已上架":"green","待授权":"orange","已批准":"green","待处理":"orange","已保留资格":"green","已达标":"blue"})[s]||"grey");
const boxIcon=(name,color="blue",size=21)=>`<span class="box-icon ${color}">${icon(name,size)}</span>`;
function row(cmd,title,subtitle="",glyph="",shade="blue",trailing="",extra=""){
  return `<button type="button" class="row ${extra}" ${action(cmd)}>${glyph?boxIcon(glyph,shade):""}<span class="row-text"><strong>${h(title)}</strong>${subtitle?`<small>${h(subtitle)}</small>`:""}</span>${trailing}${icon("right",15)}</button>`;
}
const link=(label,cmd)=>`<button class="link" type="button" ${action(cmd)}>${h(label)}${icon("right",13)}</button>`;
const panel=(title,body,extra="",cls="")=>`<section class="panel ${cls}"><div class="panel-head"><h2>${h(title)}</h2>${extra}</div>${body}</section>`;
const field=(label,control)=>`<label class="field"><span>${h(label)}</span>${control}</label>`;
const input=(label,name,value="",type="text",attrs="")=>field(label,`<input type="${type}" name="${name}" value="${h(value)}" ${attrs}>`);
const options=(entries,value)=>entries.map(item=>{const [id,name]=Array.isArray(item)?item:[item,item];return `<option value="${h(id)}" ${id===value?"selected":""}>${h(name)}</option>`}).join("");
const select=(label,name,entries,value,attr="")=>field(label,`<select name="${name}" ${attr}>${options(entries,value)}</select>`);
const check=(name,label,checked=false,req=true)=>`<label class="check"><input type="checkbox" name="${name}" ${req?"required":""} ${checked?"checked":""}><span>${h(label)}</span></label>`;
const textArea=(label,name,value,limit=160)=>field(label,`<textarea name="${name}" rows="3" maxlength="${limit}" required>${h(value)}</textarea>`);
const kv=items=>`<dl class="kv">${items.map(([a,b])=>`<div><dt>${h(a)}</dt><dd>${h(b)}</dd></div>`).join("")}</dl>`;
const notice=(text,kind="blue",glyph="info")=>`<div class="notice ${kind}">${icon(glyph,19)}<span>${h(text)}</span></div>`;
const subhead=(title,subtitle="",right="")=>`<div class="subhead"><div><h2>${h(title)}</h2>${subtitle?`<p>${h(subtitle)}</p>`:""}</div>${right}</div>`;
const userline=(p,sub)=>`<div class="identity">${avatar(p.idx,46)}<span class="row-text"><strong>${h(p.name)}</strong><small>${h(sub||masked(p))}</small></span></div>`;
let toastTimeout, cleanup=null, onsubmit=null, observeDraft=null;
function toast(text){
  if(!text)return;
  clearTimeout(toastTimeout);$("toast").textContent=text;
  toastTimeout=setTimeout(()=>$("toast").textContent="",3000);
}
function setError(message){
  if($("sheet").open&&$("form-error")){
    $("form-error").textContent=message;
    $("form-error").scrollIntoView({block:"nearest"});
  }else toast(message);
}
function hideSheet(){
  const fn=cleanup;cleanup=null;onsubmit=null;observeDraft=null;
  if(fn)fn();
  if($("sheet").open)$("sheet").close();
  $("sheet").replaceChildren();delete $("sheet").dataset.booking;delete $("sheet").dataset.content;ui.modal=null;
}
function sheet(title,body,{submit="",save=null,cls="",back="",lead="",danger=false,close=null,observe=null}={}){
  if(cleanup){const fn=cleanup;cleanup=null;fn();}
  const dialog=$("sheet");
  onsubmit=save;cleanup=close;observeDraft=observe;ui.modal=title;
  dialog.className=cls;
  delete dialog.dataset.booking;delete dialog.dataset.content;
  dialog.innerHTML=`<form id="dialog-form">
    <div class="sheet-top">${back?ib("返回",back,"left",20):lead||'<span class="ib"></span>'}<h2 id="sheet-title">${h(title)}</h2>${ib("关闭","close","close",19,"round")}</div>
    <div class="sheet-inside">${body}</div><p id="form-error" role="alert"></p>
    ${submit?`<div class="sheet-bottom"><button class="btn ${danger?"danger":"primary"} wide" type="submit">${h(submit)}</button></div>`:""}</form>`;
  if(!dialog.open)dialog.showModal();
  dialog.querySelector(".sheet-inside").scrollTop=0;
  const target=dialog.querySelector("[autofocus]")||dialog.querySelector(".sheet-top button");
  target?.focus({preventScroll:true});
}
function act(change,{keep=false,silent=false,update=true}={}){
  if(locked){setError(invalidData);return false;}
  let result;
  try{result=R.evolve(data,change,actor(),R.today());}
  catch(e){setError(e.message);return false;}
  try{
    if(!memoryOnly&&localStorage.getItem(key)!==raw){
      readExternal();
      setError("其他页面刚更新了数据，请核对最新记录后重试。");return false;
    }
    const next=JSON.stringify(result.state);
    if(!memoryOnly){localStorage.setItem(key,next);raw=next;}
    data=result.state;
  }catch{setError("未能保存。请检查浏览器的存储权限或剩余空间。");return false;}
  if(paired)sendDemoStep(change,result);
  if(!keep)hideSheet();
  if(update)render();
  if(!silent)toast(result.message);
  return result;
}
function formSubject(s,id){
  const p=R.profile(s,id);
  if(!p)return null;
  return [p.id,p.profile,p.consent,p.screen,p.pause,p.requested,p.approval,p.approved,p.approvedOn];
}
function primaryRecords(s){
  return JSON.stringify({...s,revision:0,read:[],users:s.users.map(p=>({...p,viewed:{}}))});
}
function readExternal(){
  if(locked||memoryOnly||ui.presenting)return;
  let next;
  try{
    const changed=localStorage.getItem(key);
    if(changed===raw)return;
    next=readData(changed);raw=changed;
  }catch{
    locked=true;cleanup=null;stopMedia();hideSheet();render();return;
  }
  if(!next.revision)discardBookmark();
  const previous=me(),same=R.profile(next,ui.uid),wasOpen=$("sheet").open;
  // Read receipts and video bookmarks do not change the data being edited in the other pane.
  if(next.revision>0&&primaryRecords(next)===primaryRecords(data)){
    data=next;$("toolbar").innerHTML=toolbar();
    if(ui.modal==="通知")notifications();
    if(ui.patient&&["library","today"].includes(ui.tab)&&JSON.stringify(same?.viewed)!==JSON.stringify(previous?.viewed))render();
    return;
  }
  const form=$("dialog-form");
  const appointment=$("sheet").dataset.booking||form?.dataset.editing;
  const live=next.revision>0&&!ui.patient&&ui.role==="pro"&&form?.dataset.trackUser;
  const openDetails=live&&[...form.querySelectorAll("details")].map(node=>node.open);
  const keepDraft=wasOpen&&next.revision>0&&observeDraft&&JSON.stringify(observeDraft(data))===JSON.stringify(observeDraft(next));
  const keepArticle=$("sheet").dataset.content&&next.revision>0&&(!ui.patient||next.published.includes($("sheet").dataset.content));
  const keepAudio=playing&&same&&R.allowed(same,R.today())&&same.approval===previous?.approval&&same.daily.includes(playing.id)&&next.revision>0;
  const keep=!!(keepAudio||keepArticle&&same||keepDraft);
  const module=$("module-frame")?.contentDocument;
  const editing=module?.querySelector("dialog[open]")||module?.activeElement?.matches("input,textarea,select");
  data=next;
  if(!me())ui.uid="u-a";
  if(wasOpen&&!keep){
    cleanup=null;stopMedia();hideSheet();
  }
  if(editing&&next.revision>0){
    $("rail").innerHTML=rail();$("toolbar").innerHTML=toolbar();
    toast("双端数据已更新。完成输入后可刷新当前模块。");
  }else render();
  if(keepDraft)form.dispatchEvent(new Event("rui-refresh"));
  if(keep||editing)return;
  if(live&&R.profile(data,live)){
    userDetail(live,true);
    $("dialog-form").querySelectorAll("details").forEach((node,i)=>node.open=!!openDetails[i]);
    return;
  }
  if(appointment&&R.booking(data,appointment)&&(!ui.patient||R.booking(data,appointment).uid===ui.uid)){
    showBooking(appointment,"已同步其他页面的最新预约状态");
  }else if(!next.revision)toast("本机演示已重置");
  else toast(ui.patient&&me().pause?"训练已暂停，等待专业复核":"另一页面已更新，当前显示最新记录");
}
function filters(items,current,cmd){
  return `<div class="filters">${items.map(v=>{const [id,title]=Array.isArray(v)?v:[v,v];return `<button type="button" ${action(cmd+":"+id)} aria-pressed="${id===current}">${h(title)}</button>`;}).join("")}</div>`;
}
function hint(text){return `<div class="fine">${h(text)}</div>`;}
const asset=name=>MEDIA[name]||"media/"+name;
function reloadMedia(element,file){
  // A browser can reuse a failed empty media response. Ask the static server for a fresh copy.
  const src=asset(file);
  element.src=/^https?:$/.test(location.protocol)&&!src.startsWith("blob:")?src+"?retry="+Date.now():src;
  element.load();
}
function searchInput(id,placeholder,value=""){
  return `<label class="search">${icon("search",18)}<input type="search" id="${id}" aria-label="${h(placeholder)}" placeholder="${h(placeholder)}" value="${h(value)}"></label>`;
}
