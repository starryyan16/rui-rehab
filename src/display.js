"use strict";
const appearanceKey="rui-display-settings-v1";
const contrastMedia=matchMedia("(prefers-contrast: more)");
const motionMedia=matchMedia("(prefers-reduced-motion: reduce)");
function readAppearance(){
  try{
    const value=JSON.parse(localStorage.getItem(appearanceKey));
    if(value)return {large:value.large===true,contrast:value.contrast===true,reduce:value.reduce===true};
  }catch{}
  return {large:false,contrast:false,reduce:false};
}
let settings=readAppearance();
function applyAppearance(){
  const root=document.documentElement;
  root.classList.toggle("large-type",settings.large);
  root.classList.toggle("high-contrast",settings.contrast||contrastMedia.matches);
  root.classList.toggle("fewer-effects",settings.reduce||motionMedia.matches);
}
function displaySettings(){
  sheet("显示设置",`<div class="stack tight">
    <div class="appearance-example" aria-hidden="true"><strong>本周计划</strong><p>回顾训练记录，查看预约时间。</p></div>
    <fieldset><legend>文字大小</legend><div class="form-pair">
      <label class="radio"><input type="radio" name="font" value="standard" ${settings.large?"":"checked"}>标准</label>
      <label class="radio"><input type="radio" name="font" value="large" ${settings.large?"checked":""}>大字</label>
    </div></fieldset>
    ${check("contrast","增强对比度",settings.contrast,false)}
    ${check("reduce","减少动态效果",settings.reduce,false)}
    ${hint("只调整本机的显示方式。系统已启用的增强对比度和减少动态效果会继续生效。")}
  </div>`,{submit:"应用设置",save:f=>{
    settings={large:f.get("font")==="large",contrast:f.has("contrast"),reduce:f.has("reduce")};
    let saved=true;
    try{localStorage.setItem(appearanceKey,JSON.stringify(settings));}catch{saved=false;}
    applyAppearance();hideSheet();toast(saved?"显示设置已更新":"仅在当前页面应用显示设置");
  }});
  const form=$("dialog-form"),demo=form.querySelector(".appearance-example");
  function display(){
    demo.classList.toggle("enlarged",form.elements.font.value==="large");
    demo.classList.toggle("strong",form.elements.contrast.checked||contrastMedia.matches);
  }
  form.addEventListener("change",display);display();
}
contrastMedia.addEventListener?.("change",applyAppearance);
motionMedia.addEventListener?.("change",applyAppearance);
window.addEventListener("storage",e=>{if(e.key===appearanceKey){settings=readAppearance();applyAppearance();}});
applyAppearance();
