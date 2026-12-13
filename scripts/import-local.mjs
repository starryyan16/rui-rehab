// Optional, explicit local refresh. Build and tests use the checked snapshot.
import { readFile, writeFile, copyFile, mkdir, access } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const old = process.argv[2] || join(homedir(), "11.10");
const app = process.argv[3] || join(homedir(), "Documents/ChatGPT/work 1");
const patient = join(old, "shuyu-user-demo");
const out = join(root, "media");
await mkdir(out, { recursive: true });
const html = await readFile(join(patient, "artifact.html"), "utf8");
const prototype = await readFile(join(app, "designs/rui-mini-program/index.html"), "utf8");
const questions = JSON.parse(html.match(/var SCREEN_QS = (\[[\s\S]*?\n  \])/)[1].replace(/,\s*\]/,"]"));
if (questions.length !== 5) throw Error("Unexpected question list");
const cues = {};
for(const [name, expected] of [["breath-guided-3",155], ["slow5-standard",217]]){
  const timeline = html.split('"'+name+'":{rounds:')[1].split('cues:')[1].split(']]')[0]+']]';
  cues[name] = JSON.parse(timeline);
  if (cues[name].length !== expected) throw Error("Unexpected cue list: "+name);
  await copyFile(join(patient, "media/audio", name+".mp3"),join(out,name+".mp3"));
}
const directory = join(patient,"media/video");
const {videos} = JSON.parse(await readFile(join(directory,"catalog.json"),"utf8"));
const clips = {
  "postpartum-leakage-intimacy":"032733_343",
  "postpartum-back-pain":"032748_080",
  "postpartum-anal-discomfort":"032802_062",
};
for(const video of videos) {
  const bytes=await readFile(join(old,"微信视频2026-11-13_"+clips[video.id]+".mp4"));
  const offset=bytes.indexOf("mvhd");
  if (offset < 0 || Math.abs(bytes.readUInt32BE(offset+20)/bytes.readUInt32BE(offset+16)-video.durationSec)>.1) throw Error("Unexpected video length");
  await writeFile(join(out,video.file),bytes);
  await copyFile(join(directory,video.cover),join(out,video.cover));
}
for(const [id, file] of [["assessment-mp4","assessment.mp4"],["video-poster","assessment.jpg"]]){
  // Keep the corrected film and poster from the source bundle when refreshing inputs.
  if (await access(join(out,file)).then(()=>true,()=>false)) continue;
  const data = prototype.split('<script id="'+id+'" type="text/plain">')[1].split("</script>")[0];
  await writeFile(join(out, file),Buffer.from(data,"base64"));
}
const videoData=videos.map(({id,title,durationSec,tags})=>({id,title,durationSec,tags}));
await writeFile(join(root,"src/imported.js"),"const IMPORTED = "+JSON.stringify({questions,cues,videos:videoData})+";\n");
console.log("Verified local inputs: 2 recordings, 372 cues, 3 videos, 1 orientation clip, 5 questions.");
