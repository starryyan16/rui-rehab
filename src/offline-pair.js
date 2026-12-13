"use strict";
// Included only in the portable HTML file. The two child documents reuse one lazy Blob store.
const startSideBySide=!location.hash&&matchMedia("(min-width:1040px)").matches||location.hash==="#pair";
function openStandalonePair(){
  if(!STANDALONE||paired||ui.presenting)return;
  if(locked||memoryOnly){setError("浏览器限制了共享存储，请留在标准版体验。");return;}
  hideSheet();
  const parentFrame=document.createElement("iframe");
  parentFrame.id="offline-pair";
  parentFrame.title="rui 双端联动演示";
  parentFrame.style.cssText="border:0;position:fixed;inset:0;width:100%;height:100%;display:block;background:#eef2fc;z-index:99";
  window.ruiLocalBundle={html:GUEST_FILE,assets:MEDIA};
  ui.presenting=true;
  const hidden=$("shell");
  hidden.hidden=true;
  function leave(e){
    if(e.source!==parentFrame.contentWindow||e.data?.kind!=="rui-return")return;
    window.removeEventListener("message",leave);
    parentFrame.remove();delete window.ruiLocalBundle;
    ui.presenting=false;hidden.hidden=false;
    readExternal();
    const patient=e.data.side==="user";
    if(patient&&R.profile(data,e.data.uid))ui.uid=e.data.uid;
    navigate(patient?"today":"home",patient,{write:false});
  }
  window.addEventListener("message",leave);
  parentFrame.srcdoc=PAIR_FILE;
  document.body.append(parentFrame);
  try{history.replaceState(null,"","#pair");}catch{}
}
if(startSideBySide)queueMicrotask(()=>{if(!locked&&!memoryOnly)openStandalonePair()});
