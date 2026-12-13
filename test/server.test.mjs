import {rangeFor,fileFor} from "../scripts/serve.mjs";
import test from "node:test";
import assert from "node:assert/strict";
test("预览服务器只提供发布文件，支持根目录和模拟子目录",()=>{
  for(const prefix of ["/","/rui/"]){
    assert.equal(fileFor(prefix),"index.html");
    assert.equal(fileFor(prefix+"rui.css?version=2"),"rui.css");
    assert.equal(fileFor(prefix+"media/breath-guided-3.mp3"),"media/breath-guided-3.mp3");
    for(const item of ["",".git","../","%2e%2e/","//","%","%00","src/","/rui/","%5c"]){
      assert.equal(fileFor(prefix+item+"model.js"),null);
      if(item)assert.equal(fileFor(prefix+item+"index.html"),null);
    }
  }
  assert.equal(fileFor("https://example.com/"),null);
});
test("录音支持完整响应、范围、尾部请求与非法区间",()=>{
  assert.deepEqual(rangeFor(null,30),{start:0,end:29,status:200});
  for(const [input,start,end] of [["0-0",0,0],["10-19",10,19],["1-99",1,29],["-8",22,29],["-60",0,29],["15-",15,29]])
    assert.deepEqual(rangeFor("bytes="+input,30),{start,end,status:206});
  for(const invalid of ["-","-0","30-","49-99","15-4","abc","-22.5","1-8,9-11"]){
    assert.equal(rangeFor("bytes="+invalid,30),null);
  }
});

