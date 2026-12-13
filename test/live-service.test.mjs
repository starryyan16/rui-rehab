import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {openService} from '../live/server.mjs';
import {init} from '../live/init.mjs';

async function fixture(t,initOwner=false){
  const tmp=mkdtempSync(join(tmpdir(),'rui-fixture-'));
  const file=join(tmp,'data.sqlite');
  let owner=randomUUID();
  const clients={},ids={};
  let now=Date.parse('2026-12-14T06:00:00+08:00');
  let server,base;
  async function stop(){
    if(!server?.listening)return;
    const stopped=once(server,'close');server.close();server.closeAllConnections();await stopped;
  }
  async function start(){
    server=await openService({file,password:owner,clock:()=>now});
    server.listen(0,'127.0.0.1');await once(server,'listening');
    base='http://127.0.0.1:'+server.address().port;
  }
  t.after(async()=>{await stop();rmSync(tmp,{recursive:true,force:true})});
  if(initOwner){
    const path=await init(file);
    assert.equal(statSync(path).mode&0o077,0);
    owner=readFileSync(path,'utf8').match(/首次登录密码\s+(\S+)/)[1];
    await assert.rejects(()=>init(file),/未覆盖/);
  }
  await start();
  async function api(name,action,body,code=200,headers={}){
    const response=await fetch(base+'/rui/api/'+action,{method:body?'POST':'GET',
      headers:{'X-Rui':'1','Content-Type':'application/json',Origin:base,Cookie:clients[name]||'',...headers},
      body:body?JSON.stringify(body):undefined});
    const data=await response.json();
    assert.equal(response.status,code,action+' / '+String(data.error||''));
    assert.equal(response.headers.get('cache-control'),'no-store');
    if(response.headers.has('set-cookie')){
      const cookie=response.headers.get('set-cookie');
      assert.match(cookie,/HttpOnly; SameSite=Strict/);assert.match(cookie,/Path=\/rui\//);
      clients[name]=cookie.split(';')[0];
    }
    return data;
  }
  const passwords={admin:owner};
  const me=await api('admin','login',{username:'owner',password:owner});
  async function add(name,role=name){
    const original=randomUUID();
    const r=await api('admin','accounts',{username:name,role,display:name,password:original});
    ids[name]=r.users.find(u=>u.username===name).id;
    const login=await api(name,'login',{username:name,password:original});
    assert.equal(login.user.mustChange,true);
    assert.deepEqual(Object.keys(login),['user']);
    await api(name,'book',{},403);
    const password=passwords[name]=randomUUID();
    await api(name,'password',{oldPassword:original,newPassword:password});
    await api(name,'login',{username:name,password});
  }
  const get=(name='patient')=>api(name,'state');
  const profile=async()=>(await get()).patients[0];
  const intake=async (flag=false)=>api('patient','intake',{period:'暂不填写',delivery:'暂不填写',answers:[flag,false,false,false,false],consent:true,rev:(await profile()).rev});
  const sign=async (decision='approve',code=200,as='lead',overrides={})=>
    api(as,'review',{id:ids.patient,rev:(await profile()).rev,note:'仅为虚构意见',password:passwords[as],decision,signed:true,...overrides},code);
  return {api,add,get,profile,sign,intake,ids,passwords,clients,me,base,advance:n=>{now+=n},restart:async()=>{await stop();await start()}};
}
test('首登凭据独立存放，强制改密、重新登录、退出、重启与请求来源检查',async t=>{
  const {me,api,get,base,restart,passwords}=await fixture(t,true);
  assert.equal(me.user.mustChange,true);
  await api('admin','accounts',{},403);
  const secret=randomUUID();
  await api('admin','password',{oldPassword:passwords.admin,newPassword:secret});
  assert.equal((await get('admin')).user,null);
  await api('admin','login',{username:'owner',password:secret});
  await restart();
  assert.equal((await get('admin')).user.role,'admin');
  await api('admin','logout',{},403,{Origin:base+'.invalid'});
  await api('admin','logout',{},403,{'X-Rui':''});
  await api('admin','logout',{});
  assert.equal((await get('admin')).user,null);
});
test('五角色按授权及分配读取，二次签署、暂停、技术回复以及撤权不会越权恢复',async t=>{
  const {api,add,get,ids,profile,sign,intake}=await fixture(t);
  for(const role of ['lead','pro','desk','patient'])await add(role);
  await intake(true);
  assert.equal((await get('pro')).patients.length,0);
  assert.equal((await get('desk')).patients.length,0);
  assert.deepEqual(Object.keys((await get('admin')).patients[0]).sort(),['display','id','proId']);
  await api('admin','assign',{id:ids.patient,proId:ids.pro});
  assert.equal((await get('pro')).patients[0].answers[0],true);
  await sign('approve',403,'pro');
  await sign('approve',403,'admin');
  await sign('approve',409);
  await sign('approve',400,'lead',{signed:false});
  await sign('approve',401,'lead',{password:randomUUID()});
  await sign('hold');
  await intake();
  await sign('opinion',200,'pro');
  const before=(await profile()).rev;
  const danger={kind:'身体不适',reason:'虚构记录'};
  await api('patient','feedback',danger);
  await sign('resume',409,'lead',{rev:before});
  const report=(await profile()).openReports[0];
  await api('pro','resolve',{id:ids.patient,rev:(await profile()).rev,reportId:report.id},409);
  await sign('resume');
  assert.equal((await profile()).status,'待审核');
  await sign();
  await api('patient','feedback',{kind:'技术问题',reason:'播放按钮'});
  const active=await profile();
  assert.equal(active.status,'已批准');
  await api('pro','resolve',{id:ids.patient,rev:active.rev,reportId:active.openReports[0].id});
  await api('patient','feedback',danger);
  const rev=(await profile()).rev;
  await api('patient','feedback',danger);
  await sign('resume',409,'lead',{rev});
  await sign('hold');assert.equal((await profile()).status,'暂停待复核');
  await sign('resume');assert.equal((await profile()).status,'已批准');
  await api('patient','withdraw',{rev:(await profile()).rev});
  assert.equal((await get('pro')).patients[0].reviews.length,0);
  assert.equal((await profile()).status,'待建档');
  await sign('approve',409);
  assert.doesNotMatch(JSON.stringify((await get('admin')).audit),/虚构记录|虚构意见|身体不适|播放按钮/);
});
test('模型只提议可用时段，采纳以服务端版本为准，暂停阻断播放和旧计划',async t=>{
  const {api,clients,base,add,intake,sign,profile,advance}=await fixture(t);
  await add('patient');await add('lead');
  const propose=async(code=200,extra={})=>api('patient','proposal',{rev:(await profile()).rev,text:'下班后再练',minutes:45,available:['am','pm'],...extra},code);
  await propose(403);await intake();await sign();
  await propose(400,{minutes:30,available:['am']});
  const {proposal}=await propose();
  assert.equal(proposal.confident,true);
  assert.deepEqual(proposal.blocks,[{course:'breath',slot:'pm'},{course:'slow5',slot:'pm'}]);
  const rev=(await profile()).rev;
  const fake={id:proposal.id,rev,blocks:[{course:'unknown'}]};
  await api('patient','adopt',fake);
  assert.deepEqual((await profile()).plan.blocks,proposal.blocks);
  await api('patient','adopt',fake,409);
  const path=base+'/rui/audio/breath.mp3';
  const audio=()=>fetch(path,{headers:{Cookie:clients.patient,Range:'bytes=1-99'}});
  assert.equal((await audio()).status,409);
  const {playback}=await api('patient','start',{rev:(await profile()).rev,course:'breath'});
  const stream=await audio();
  assert.equal(stream.status,206);
  assert.equal((await stream.arrayBuffer()).byteLength,99);
  await api('patient','finish',playback,409);
  for(let i=0;i<31;i++){advance(30000);await api('patient','pulse',playback)}
  await api('patient','finish',playback);
  assert.deepEqual((await profile()).done,['breath']);
  const other=await api('patient','start',{rev:(await profile()).rev,course:'slow5'});
  await api('patient','feedback',{kind:'身体不适',reason:'仅为测试'});
  await api('patient','pulse',other.playback,403);
  await propose(403);assert.equal((await profile()).plan,null);
  await sign('resume');advance(86400000);
  const tuesday=await profile();assert.ok(tuesday.restToday);
  await api('patient','start',{rev:tuesday.rev,course:'slow5'},403);
});
test('不同会话共享预约，前台处理时间冲突，停用会撤销已有登录',async t=>{
  const {api,get,add,ids}=await fixture(t);
  await add('patient');await add('other','patient');await add('desk');
  const choice={date:'2026-12-14',time:'10:00'};
  await api('patient','book',{...choice,time:'05:59'},400);
  const visit=await api('patient','book',choice);
  const id=visit.appointments[0].id;
  await api('other','cancel',{id},404);
  const other=await api('other','book',choice);
  assert.equal((await get('desk')).appointments.length,2);
  await api('desk','visit',{id,status:'已确认'});
  await api('desk','visit',{id:other.appointments[0].id,status:'已确认'},409);
  assert.equal((await get()).appointments[0].status,'已确认');
  await api('admin','access',{id:ids.patient,enabled:false});
  assert.equal((await get()).user,null);
  await api('patient','cancel',{id},401);
});
test('匿名访客可看双端演示，无法读取账户档案、私有录音、源码和数据库',async t=>{
  const {base}=await fixture(t);
  for(const [url,code] of Object.entries({'/rui/':200,'/rui-demo/pair.html':200,'/rui/lake.svg':200,
      '/rui/audio/breath.mp3':403,'/rui/server.mjs':404,'/runtime/first-login.txt':404,'/rui-demo/.git/config':404})){
    assert.equal((await fetch(base+url)).status,code,url);
  }
  const state=await fetch(base+'/rui/api/state');
  assert.deepEqual(await state.json(),{user:null});
  const sample=await fetch(base+'/rui-demo/media/assessment.mp4',{headers:{Range:'bytes=-12'}});
  assert.equal(sample.status,206);assert.equal((await sample.arrayBuffer()).byteLength,12);
});

test('代理模式只接受配置的 HTTPS 来源，凭据不交给公开演示路径',async t=>{
  const {request}=await import('node:http');
  const password=randomUUID();
  const origin='https://pilot.example.test';
  const app=await openService({file:':memory:',password,origin});
  app.listen(0,'127.0.0.1');await once(app,'listening');
  t.after(()=>{app.close();app.closeAllConnections()});
  function login(extra){
    return new Promise((resolve,reject)=>{
      const r=request({hostname:'127.0.0.1',port:app.address().port,path:'/rui/api/login',method:'POST',
        headers:{Host:'pilot.example.test','X-Forwarded-Proto':'https','Content-Type':'application/json',
          Origin:origin,'X-Rui':'1',...extra}},res=>{
        res.resume();res.on('end',()=>resolve({code:res.statusCode,headers:res.headers}));
      });
      r.on('error',reject);
      r.end(JSON.stringify({username:'owner',password}));
    });
  }
  assert.equal((await login({Host:'another.example.test'})).code,403);
  assert.equal((await login({'X-Forwarded-Proto':'http'})).code,403);
  assert.equal((await login({Origin:'https://another.example.test'})).code,403);
  const result=await login();
  assert.equal(result.code,200);
  const cookie=result.headers['set-cookie'][0];
  assert.match(cookie,/^__Secure-rui_session=/);
  assert.match(cookie,/Path=\/rui\/; HttpOnly; SameSite=Strict; Max-Age=43200; Secure/);
});
