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
export async function standalone(){
  const {html,css,js}=await sources();
  let logic=replaceOne(js,"const MEDIA={};",inlineAssets);
  logic=replaceOne(logic,"const STANDALONE=false;","const STANDALONE=true;");
  // Embedded admin modules contain literal closing script tags. Escape those in the outer JS string.
  logic=logic.replace(/<\/script/gi,"<\\/script");
  const embeds=[];
  for(const file of mediaNames){
    const mime=mimes[file.split(".").at(-1)],data=(await readFile(join(root,"media",file))).toString("base64");
    if(!mime||!data)throw Error("Unknown file "+file);
    embeds.push('<script type="text/plain" data-mime="'+mime+'" id="embedded-'+file+'">'+data+'</script>');
  }
  const doc=replaceOne(html,'<link rel="stylesheet" href="rui.css">','<style>'+css+'</style>');
  return replaceOne(doc,'<script src="rui.js"></script>',embeds.join("\n")+"\n<script>"+logic+"\n</script>");
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const single=await standalone(),target=join(root,"delivery");
  await mkdir(target,{recursive:true});
  await writeFile(join(target,"rui-demo.html"),single);
  console.log("Offline single file, "+(Buffer.byteLength(single)/1048576).toFixed(1)+" MiB. No server required.");
}
