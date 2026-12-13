import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const css=["base","views","sheet","mobile"].map(f=>readFileSync(new URL("../src/"+f+".css",import.meta.url),"utf8")).join("\n");
function luminance(hex){
  const rgb=hex.match(/../g).map(h=>parseInt(h,16)/255).map(n=>n<.04045?n/12.92:((n+.055)/1.055)**2.4);
  return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
}
function ratio(a,b){
  const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
function check(a,b,expected=4.5){
  const measured=ratio(a,b);
  assert.ok(measured>=expected,a+" / "+b+" = "+measured.toFixed(2)+" < "+expected);
}
test("侧栏、选中日期和按钮的渐变亮端仍满足正文对比度",()=>{
  const selection=css.match(/\.nav-item\[aria-current\]\{background:linear-gradient\(180deg,#(\w{6}),#(\w{6})\)/);
  const activeDay=css.match(/\.week \[aria-pressed=true\]\{background:linear-gradient\(#(\w{6}),#(\w{6})\)/);
  for(const bg of [...selection.slice(1),...activeDay.slice(1),"155be3","104bb4"])check("ffffff",bg);
  for(const c of ["5a6579","343d4d","5f6879","171a22"])check(c,"e2eafb");
  check("808ba2","ffffff",3);
});
test("移动端临时提示在白色背景上叠加时仍能看清白字",()=>{
  const toast=css.match(/#toast\{[^}]*?background:#([0-9a-f]{6})([0-9a-f]{2})[^}]*\}/i);
  assert.ok(toast);
  assert.match(toast[0],/color:white(?:;|\})/);
  const opacity=parseInt(toast[2],16)/255;
  const brightest=toast[1].match(/../g).map(channel=>
    Math.ceil(parseInt(channel,16)*opacity+255*(1-opacity)).toString(16).padStart(2,"0")
  ).join("");
  check("ffffff",brightest);
});
test("状态颜色、弹层、浅色图表和安全操作具有可读对比度",()=>{
  const pairs=[["145ad9","eaf2ff"],["985108","fff3df"],["6840bb","f1ecff"],["b1452a","ffebe9"],
    ["555e71","eff1f6"],["167451","e4f7ee"],["30548a","edf4ff"],["155be3","e4eeff"],["475f86","edf5ff"],
    ["173c86","e4eeff"],["445a78","d1e7ff"],["425774","cee2fb"],["415778","cee2fb"],["b1452a","ffffff"]];
  for(const [a,b] of pairs){
    assert.ok(css.includes("#"+a)&&css.includes("#"+b)||["cee2fb","d1e7ff"].includes(b));
    check(a,b);
  }
});
