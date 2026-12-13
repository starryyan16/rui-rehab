import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {Script} from "node:vm";
import assert from "node:assert/strict";
import {mediaNames,root} from "./build.mjs";
import {standalone} from "./offline.mjs";
const filename=join(root,"delivery","rui-demo.html");
const doc=await readFile(filename,"utf8");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
assert.equal(hash(doc),hash(await standalone()),"Offline build is out of date");
const executable=doc.match(/<script>([\s\S]*?)<\/script>\s*<\/body>/);
assert.ok(executable);
assert.doesNotThrow(()=>new Script(executable[1]));
assert.match(executable[1],/const STANDALONE=true/);
const contents=[...doc.matchAll(/<script type="text\/plain" data-mime="[^"]+" id="embedded-([^"]+)">([a-zA-Z0-9+/=]+)<\/script>/g)];
assert.deepEqual(contents.map(item=>item[1]).sort(),mediaNames.slice().sort());
for(const [_,name,data] of contents){
  assert.equal(hash(Buffer.from(data,"base64")),hash(await readFile(join(root,"site","media",name))));
}
const visible=doc.slice(0,doc.indexOf('<script type="text/plain"'));
assert.doesNotMatch(visible,/<script[^>]+src=|<link rel="stylesheet"|https?:\/\/(?!www.w3.org)/);
console.log("Verified inline scripts, CSS and all "+contents.length+" embedded media assets.");
