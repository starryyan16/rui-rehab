import {readFileSync} from "node:fs";
const safeId=/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export function validateVideos(rows){
  if(!Array.isArray(rows))throw new Error("视频清单必须是数组");
  const names=new Set(),ids=new Set(["assessment-article","home-article","constructor","prototype"]);
  const label=(value,len)=>typeof value==="string"&&!!value.trim()&&value.length<=len;
  return rows.map((item,i)=>{
    const error=msg=>{throw new Error("视频清单第 "+(i+1)+" 条，"+msg)};
    if(!item||typeof item!=="object"||Array.isArray(item))error("请使用对象格式");
    const {id,file,title,topic,durationSec,visible}=item;
    for(const key of [id,file])if(!label(key,80)||!safeId.test(key))error("编号和文件名只可使用小写英文、数字和连字符，以字母开头");
    if(ids.has(id)||names.has(file))error("编号或文件名重复");
    if(!label(title,72)||!label(topic,32))error("标题或分类缺失、过长");
    if(!Number.isFinite(durationSec)||durationSec<=0||durationSec>86400)error("请核对视频秒数");
    if(visible!==undefined&&typeof visible!=="boolean")error("visible 应为 true 或 false");
    ids.add(id);names.add(file);
    return {id,file,title:title.trim(),topic:topic.trim(),durationSec,visible:visible===true};
  });
}

export const videos=validateVideos(JSON.parse(readFileSync(new URL("../src/videos.json",import.meta.url),"utf8")));
export const videoCode="const RUI_VIDEOS="+JSON.stringify(videos).replaceAll("<","\\u003c")+";\n";
