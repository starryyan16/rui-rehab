import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {mediaNames,root} from "./build.mjs";
import {createPreview} from "./serve.mjs";
import {once} from "node:events";
const serve=createPreview();
serve.listen(0,"127.0.0.1");
await once(serve,"listening");
const url="http://127.0.0.1:"+serve.address().port;
try{
  for(const prefix of ["/","/rui/"]){
    const page=await fetch(url+prefix);
    assert.equal(page.status,200);
    assert.match(await page.text(),/id="shell"/);
    for(const name of ["pair.html","rui.css","rui.js",...mediaNames.map(n=>"media/"+n)]){
      const file=await readFile(join(root,"site",name));
      const path=url+prefix+name;
      const head=await fetch(path,{method:"HEAD"});
      assert.equal(head.status,200);
      assert.equal(+head.headers.get("content-length"),file.length);
      assert.equal(head.headers.get("accept-ranges"),"bytes");
      const response=await fetch(path,{headers:{Range:"bytes=40-95"}});
      assert.equal(response.status,206);
      assert.equal(response.headers.get("content-range"),"bytes 40-95/"+file.length);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),file.subarray(40,96));
      const suffix=await fetch(path,{headers:{Range:"bytes=-24"}});
      assert.deepEqual(Buffer.from(await suffix.arrayBuffer()),file.subarray(-24));
      assert.equal((await fetch(path,{headers:{Range:"bytes="+file.length+"-"}})).status,416);
    }
  }
  for(const path of ["/.git/config","/src/index.html","/README.md","/%","/%5cdata","/media/.DS_Store"])assert.equal((await fetch(url+path)).status,404);
  assert.equal((await fetch(url+"/",{method:"POST"})).status,405);
  console.log("All local requests passed on / and /rui/ (GET, HEAD, byte ranges, suffixes, 404, 405, 416).");
}finally{serve.close();serve.closeAllConnections();}

