import {readFile,writeFile,copyFile,mkdir,stat} from "node:fs/promises";
import {resolve,join} from "node:path";
import {fileURLToPath} from "node:url";
import {Script} from "node:vm";
import {videos,videoCode} from "./videos.mjs";
import {connectArrivals} from "./visit-cashier.mjs";

export const root=fileURLToPath(new URL("../",import.meta.url));
const read=(name)=>readFile(join(root,name),"utf8");
const loadAdmin=(name)=>read("upstream/admin/"+name);
const joinAll=async(files)=> (await Promise.all(files.map(read))).join("\n");
export const mediaNames=["breath-guided-3.mp3","slow5-standard.mp3",...videos.flatMap(v=>[v.file+".mp4",v.file+".jpg"])];
export function replaceOne(input,find,value){
  const before=input.split(find);
  if(before.length!==2)throw Error("Unexpected match count for "+find.slice(0,80)+": "+(before.length-1));
  return before[0]+value+before[1];
}
export async function legacy(){
  const raw=await loadAdmin("admin.html");
  const scripts=await Promise.all([...raw.matchAll(/<script defer src="([a-z.-]+)"><\/script>/g)].map(v=>loadAdmin(v[1])));
  if(scripts.length!==6)throw Error("Check source module loader");
  let js=scripts.join("\n");
  const patches=[
    ['<div class="wrap" tabindex="0" aria-label="结果表格">','<div class="wrap" role="region" tabindex="0" aria-label="结果表格">'],
    ['const key = "jinluo-preview-v1";','const key = "rui-pair-commerce-v1";'],
    ['function go(id) { if (location.hash === "#"+encodeURIComponent(id)) loadRoute(); else location.hash = encodeURIComponent(id); }',
      'function go(id) { parent.postMessage({type:"rui-route",id},"*"); }'],
    ['decodeURIComponent(location.hash.slice(1))','window.__RUI_FRAME__.route'],
    ['const samples = sampleRecords(source);',`const samples = sourceId==="0:项目预约" ? window.__RUI_FRAME__.visits :
       sourceId==="0:客户列表" ? sampleRecords(source).concat(window.__RUI_FRAME__.clients) : sampleRecords(source);`],
    ['function rowCommands(spec, row) {',`function rowCommands(spec, row) {
      if(active.id==="0:客户列表" && row.id.startsWith("linked-"))return button("详情","module-detail:"+row.id)+button("查看档案","module-person:"+row.id.slice(7));
      if(spec.source==="0:项目预约" && /^AP-/.test(row.id))return button("查看预约","module-visit:"+row.id);`],
    ['function moduleAction(code, arg) {',`function moduleAction(code, arg) {
      if(code==="module-person")return parent.postMessage({type:"rui-person",id:arg},"*");
      if(code==="module-visit")return parent.postMessage({type:"rui-visit",id:arg},"*");`]
  ];
  for(const [find,value] of patches)js=replaceOne(js,find,value);
  const preview=js.match(/  const fields = moduleView\("0:项目预约", ""\)\.fields\.slice\(0, 4\);[\s\S]*?\n}\n\nfunction showRecord/);
  if(!preview)throw Error("Check booking preview handler");
  js=replaceOne(js,preview[0],'  parent.postMessage({type:"rui-book"},"*");\n}\n\nfunction showRecord');
  js=connectArrivals(js,await read("src/visit-cashier.js"),replaceOne);
  new Script(js,{filename:"admin-frame.js"});
  const style=await loadAdmin("style.css")+"\n"+await read("src/legacy.css");
  const doc=raw.replace(/<script defer[^>]+><\/script>/g,"").replace('<link rel="stylesheet" href="style.css">',()=>"<style>"+style+"</style>");
  return replaceOne(doc,"</body>",'<script>window.__RUI_FRAME__=@@RUI_CONTEXT@@;<\/script><script>'+js+"<\/script></body>");
}
export async function sources(){
  const css=await joinAll(["base","views","sheet","schedule","mobile"].map(k=>"src/"+k+".css"));
  const html=await read("src/index.html");
  const logic=videoCode+await joinAll(["upstream/admin/catalog.js","upstream/admin/appointment-projects.js",
    ...["imported","model","art","lake","store","core","dashboard","booking","schedule","management","library","patient","planning","safety","player","followup","modules","paired","display","navigation","app"].map(k=>"src/"+k+".js")]);
  const js='(function(){\n"use strict";\nconst MEDIA={};\nconst STANDALONE=false;\nconst ADMIN_SOURCE='+JSON.stringify(await legacy())+';\n'+logic+'\n})();\n';
  new Script(js,{filename:"rui.js"});
  const pair=await read("src/pair.html");
  return {html,css,js,pair};
}
export async function build(){
  const {html,css,js,pair}=await sources();
  const site=join(root,"site");
  await mkdir(join(site,"media"),{recursive:true});
  for(const name of mediaNames){
    const file=join(root,"media",name);
    if((await stat(file)).size<1024)throw Error("Missing full media "+name);
    await copyFile(file,join(site,"media",name));
  }
  for(const [name,body] of Object.entries({"index.html":html,"pair.html":pair,"rui.css":css,"rui.js":js})){
    await writeFile(join(site,name),body);
  }
  console.log("Built site/index.html, pair.html, rui.js, rui.css and "+mediaNames.length+" media files");
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await build();

