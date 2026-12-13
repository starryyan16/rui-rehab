// Local preview only. Serve the exact upload set and allow audio/video seeking.
import {createServer} from "node:http";
import {createReadStream} from "node:fs";
import {stat,realpath} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {resolve,join,extname,sep} from "node:path";
import {mediaNames,root} from "./build.mjs";
const types={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"text/javascript; charset=utf-8",".mp3":"audio/mpeg",".mp4":"video/mp4",".jpg":"image/jpeg"};
const allowed=new Set(["index.html","pair.html","rui.css","rui.js",...mediaNames.map(n=>"media/"+n)]);
export function fileFor(url){
  let path;
  try{path=decodeURIComponent(url.split("?",1)[0]);}catch{return null;}
  if(!path.startsWith("/")||path.includes("\\")||path.includes("..")||path.includes("//"))return null;
  const name=(path.startsWith("/rui/")?path.slice(5):path.slice(1))||"index.html";
  return allowed.has(name)?name:null;
}
export function rangeFor(range,size){
  if(!range)return {start:0,end:size-1,status:200};
  const match=/^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  if(!match||(!match[1]&&!match[2]))return null;
  const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
  const end=match[1]&&match[2]?Math.min(Number(match[2]),size-1):size-1;
  if(start>end||start>=size||!Number.isSafeInteger(start)||!Number.isSafeInteger(end))return null;
  return {start,end,status:206};
}
export function createPreview(site=join(root,"site")){
  return createServer(async(req,res)=>{
    const reply=(status,headers={})=>{res.writeHead(status,headers);res.end();};
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("Cache-Control","no-store");
    if(!["HEAD","GET"].includes(req.method))return reply(405,{Allow:"GET, HEAD"});
    if(req.url==="/rui")return reply(308,{Location:"/rui/"});
    const name=fileFor(req.url);
    if(!name)return reply(404);
    try{
      const file=await realpath(join(site,name));
      if(!file.startsWith(await realpath(site)+sep))return reply(404);
      const info=await stat(file);
      if(!info.isFile()||info.size===0)return reply(404);
      const size=info.size,r=rangeFor(req.headers.range,size);
      const headers={"Content-Type":types[extname(file)],"Accept-Ranges":"bytes"};
      if(!r)return reply(416,{...headers,"Content-Range":"bytes */"+size});
      const {start,end,status}=r;
      headers["Content-Length"]=end-start+1;
      if(status===206)headers["Content-Range"]=`bytes ${start}-${end}/${size}`;
      if(req.method==="HEAD")return reply(status,headers);
      res.writeHead(status,headers);
      const stream=createReadStream(file,{start,end});
      stream.on("error",err=>res.destroy(err));
      res.on("close",()=>stream.destroy());
      stream.pipe(res);
    }catch{if(!res.headersSent)reply(404);else res.destroy();}
  });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.argv[2]||8768);
  if(!Number.isInteger(port)||port<1||port>65535)throw Error("无效端口");
  const server=createPreview();
  server.listen(port,"127.0.0.1",()=>console.log("rui 本机预览 http://127.0.0.1:"+port+"/"));
}

