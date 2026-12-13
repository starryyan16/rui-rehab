import {readFile,writeFile,mkdir} from "node:fs/promises";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {mediaNames,root,sources,replaceOne} from "./build.mjs";
const mimes={jpg:"image/jpeg",mp3:"audio/mpeg",mp4:"video/mp4"};
// Decode each embedded recording only once, on first use. Avoid base64 in rendered page fragments.
export const inlineAssets=String.raw`const MEDIA=new Proxy(Object.create(null),{
  get(cache,name){
    if(typeof name!=="string")return;
    if(Object.hasOwn(cache,name))return cache[name];
    const el=document.getElementById("embedded-"+name);
    if(!el)return;
    const b64=el.textContent,parts=[];
    for(let pos=0;pos<b64.length;pos+=65536){
      const ascii=atob(b64.slice(pos,pos+65536));
      const bytes=new Uint8Array(ascii.length);
      for(let n=0;n<ascii.length;n++)bytes[n]=ascii.charCodeAt(n);
      parts.push(bytes);
    }
    const file=new Blob(parts,{type:el.dataset.mime});
    const localURL=URL.createObjectURL(file);
    cache[name]=localURL;
    el.remove();
    return localURL;
  }
});`;
export function bundlePresenter(pair){
  let doc=replaceOne(pair,'src="index.html#admin/home"','data-pane="admin"');
  doc=replaceOne(doc,'src="index.html#user/today"','data-pane="user"');
  doc=doc.replaceAll('href="index.html"','href="#standard"');
  doc=replaceOne(doc,'document.querySelector("#exit").href="index.html#"+(side==="user"?"user/today":"admin/home");',"");
  // A srcdoc inherits its parent origin. The children never load files from the file system.
  return replaceOne(doc,"</script>",`
    const pack=window.parent.ruiLocalBundle;
    window.ruiLocalAssets=pack.assets;
    for(const side of [admin,user])side.srcdoc=pack.html;
    function returnToMain(event){
      event.preventDefault();
      let uid;
      try{uid=JSON.parse(sessionStorage.getItem("rui-pair-context-v1-user")||"{}").uid;}catch{}
      post("user",{kind:"sleep"});
      window.parent.postMessage({kind:"rui-return",side:main.dataset.visible,uid},"*");
    }
    document.querySelectorAll("a").forEach(a=>a.addEventListener("click",returnToMain));
    </script>`);
}
export async function standalone(){
  const {html,css,js,pair}=await sources();
  const doc=replaceOne(html,'<link rel="stylesheet" href="rui.css">','<style>'+css+'</style>');
  const shared=replaceOne(js,"const STANDALONE=false;","const STANDALONE=true;");
  const guestScript=replaceOne(shared,"const MEDIA={};","const MEDIA=window.parent.ruiLocalAssets;").replace(/<\/script/gi,"<\\/script");
  const guest=replaceOne(doc,'<script src="rui.js"></script>',"<script>"+guestScript+"</script>");
  const file=name=>JSON.stringify(name).replaceAll("<","\\u003c");
  const insert=[inlineAssets,"const PAIR_FILE="+file(bundlePresenter(pair))+";","const GUEST_FILE="+file(guest)+";",
    await readFile(join(root,"src","offline-pair.js"),"utf8")].join("\n");
  let logic=replaceOne(shared,"const MEDIA={};",insert);
  // Embedded admin modules contain literal closing script tags. Escape those in the outer JS string.
  logic=logic.replace(/<\/script/gi,"<\\/script");
  const embeds=[];
  for(const file of mediaNames){
    const mime=mimes[file.split(".").at(-1)],data=(await readFile(join(root,"media",file))).toString("base64");
    if(!mime||!data)throw Error("Unknown file "+file);
    embeds.push('<script type="text/plain" data-mime="'+mime+'" id="embedded-'+file+'">'+data+'</script>');
  }
  return replaceOne(doc,'<script src="rui.js"></script>',embeds.join("\n")+"\n<script>"+logic+"\n</script>");
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const single=await standalone(),target=join(root,"delivery");
  await mkdir(target,{recursive:true});
  await writeFile(join(target,"rui-demo.html"),single);
  console.log("Offline single file, "+(Buffer.byteLength(single)/1048576).toFixed(1)+" MiB. No server required.");
}
