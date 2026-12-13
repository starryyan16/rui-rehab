import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,createReadStream,statSync,mkdirSync} from 'node:fs';
import {dirname,resolve,join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {isIP} from 'node:net';
import {createAuth} from './accounts.mjs';
import {createCare,courses,check} from './care.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const read=name=>readFileSync(join(root,name),'utf8');
const lake=runInNewContext(read('src/lake.js')+'\nlakeArt;',{}, {timeout:1500});
const demo=new Set(['index.html','pair.html','rui.css','rui.js',...courses.map(c=>'media/'+c.file)]);
for(const {file} of JSON.parse(read('src/videos.json'))){
  check(/^[a-z0-9-]+$/.test(file));
  demo.add('media/'+file+'.mp4');demo.add('media/'+file+'.jpg');
}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.mp3':'audio/mpeg','.mp4':'video/mp4','.jpg':'image/jpeg'};
function sendFile(req,res,path){
  const {size}=statSync(path);
  let start=0,end=size-1;
  res.setHeader('Content-Type',types[extname(path)]);
  res.setHeader('Accept-Ranges','bytes');
  if(req.headers.range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if(m&&(m[1]||m[2])){
      start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
      end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
    }else start=size;
    if(start>end||!Number.isSafeInteger(start)){
      res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end();
    }
    res.statusCode=206;res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`);
  }
  res.setHeader('Content-Length',end-start+1);
  if(req.method==='HEAD')return res.end();
  const file=createReadStream(path,{start,end});
  res.once('close',()=>file.destroy());file.on('error',()=>res.destroy());file.pipe(res);
}
function reply(res,object,status=200){
  const json=JSON.stringify(object);
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(json);
}
async function parseBody(req){
  check(req.headers['x-rui']==='1'&&req.headers['content-type']?.split(';')[0]==='application/json',403,'请求来源无效。');
  const chunks=[];let bytes=0;
  for await(const c of req){
    bytes+=c.length;check(bytes<=8192,413,'提交的内容过长。');chunks.push(c);
  }
  let obj;
  try{obj=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{check(false)}
  check(obj&&typeof obj==='object'&&!Array.isArray(obj));
  return obj;
}
export async function openService({file,admin='owner',password,origin='',clock}){
  const secure=!!origin;
  if(secure&&(!origin.startsWith('https://')||new URL(origin).origin!==origin))throw Error('RUI_ORIGIN 必须为 HTTPS 站点地址，不含路径或末尾斜杠。');
  if(file!==':memory:')mkdirSync(dirname(resolve(file)),{recursive:true,mode:0o700});
  const db=new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;');
  const auth=createAuth(db),care=createCare(db,auth,clock);
  if(!db.prepare('SELECT 1 FROM users').get()){
    if(!password){db.close();throw Error('首次初始化需要 RUI_PASSWORD，至少 12 个字符。')}
    await auth.bootstrap(admin,password);
  }
  password=undefined;
  const cookieName=secure?'__Secure-rui_session':'rui_local';
  function cookie(res,value){
    res.setHeader('Set-Cookie',`${cookieName}=${value}; Path=/rui/; HttpOnly; SameSite=Strict; Max-Age=${value?43200:0}${secure?'; Secure':''}`);
  }
  const server=createServer({requestTimeout:18000,headersTimeout:12000},async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Permissions-Policy','geolocation=(), camera=(), microphone=()');
    const path=req.url.split('?')[0],readOnly=['GET','HEAD'].includes(req.method);
    const isDemo=path.startsWith('/rui-demo/');
    res.setHeader('X-Frame-Options',isDemo?'SAMEORIGIN':'DENY');
    res.setHeader('Content-Security-Policy',isDemo?
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'self'; base-uri 'none'":
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'; img-src 'self' data:; frame-src 'none'");
    try{
      const host=req.headers.host;
      const expected=secure?origin:'http://'+host;
      check(secure?host===new URL(origin).host&&req.headers['x-forwarded-proto']==='https':
        ['127.0.0.1','localhost'].some(name=>host===name+':'+server.address().port),403,'请使用已配置的站点访问。');
      if(path==='/'||path==='/rui'||path==='/rui-demo'||path==='/rui-demo/'){
        res.writeHead(302,{Location:path.startsWith('/rui-demo')?'/rui-demo/pair.html':'/rui/'});return res.end();
      }
      if(isDemo&&readOnly&&demo.has(path.slice(10))){
        const name=path.slice(10);
        return sendFile(req,res,join(root,name.startsWith("media/")?"":"site",name));
      }
      if(path==='/rui/lake.svg'&&readOnly){res.setHeader('Content-Type','image/svg+xml');return res.end(lake)}
      if(readOnly&&['/rui/','/rui/index.html','/rui/app.js','/rui/style.css'].includes(path))
        return sendFile(req,res,join(root,'live/public',path.slice(5)||'index.html'));
      const token=(req.headers.cookie||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(cookieName+'='))?.slice(cookieName.length+1);
      let user=auth.authenticate(token);
      if(readOnly&&path.startsWith('/rui/audio/')){
        const c=courses.find(c=>'/rui/'+c.audio.slice(2)===path);check(c,404);
        care.media(user,c.id);return sendFile(req,res,join(root,'media',c.file));
      }
      check(path.startsWith('/rui/api/'),404,'页面不存在。');
      const action=path.slice(9);
      if(action==='state'&&req.method==='GET')return reply(res,care.state(user));
      check(req.method==='POST',405,'请求方式无效。');
      check(req.headers.origin===expected&&(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin'),403,'请从本站操作。');
      const body=await parseBody(req);
      const ip=secure&&isIP(req.headers['x-real-ip']||'')?req.headers['x-real-ip']:req.socket.remoteAddress;
      if(action==='login'){
        const logged=await auth.login(body.username,body.password,ip);
        if(user)auth.logout(token);
        cookie(res,logged.token);return reply(res,care.state(logged.user));
      }
      if(action==='logout'){auth.logout(token);cookie(res,'');return reply(res,{user:null})}
      user=auth.authenticate(token);check(user,401,'请重新登录。');
      if(action==='password'){
        await auth.changePassword(user,body.oldPassword,body.newPassword,ip);
        cookie(res,'');return reply(res,{user:null,notice:'密码已更新，请重新登录。'});
      }
      check(!user.mustChange,403,'请先修改初始密码。');
      let extra;
      if(action==='accounts')await auth.create(user,body);
      else if(action==='reset'){await auth.resetPassword(user,body);care.invalidate(body.id)}
      else if(action==='access'){auth.setEnabled(user,body);if(!body.enabled)care.invalidate(body.id)}
      else{
        if(action==='review'){
          check(['lead','pro'].includes(user.role),403,'仅专业人员可签署。');
          await auth.verify(user,body.password,ip);
          user=auth.authenticate(token);check(user,401,'请重新登录。');
        }
        extra=care.apply(user,action,body);
        if(action==='pulse')return reply(res,extra);
      }
      return reply(res,{...care.state(user),...extra});
    }catch(e){
      if(res.headersSent)return res.destroy();
      const known=Number.isInteger(e.status)&&e.status>=400&&e.status<=599;
      if(!known)console.error('rui request failed',e.code||e.name);
      return reply(res,{error:known?e.message:'操作未完成，请刷新重试。'},known?e.status:500);
    }
  });
  server.once('close',()=>db.close());
  return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077);
  const port=Number(process.env.PORT||8790);
  const file=process.env.RUI_DB||join(root,'runtime','rui.sqlite');
  const instance=await openService({file,admin:process.env.RUI_ADMIN||'owner',password:process.env.RUI_PASSWORD,origin:process.env.RUI_ORIGIN||''});
  delete process.env.RUI_PASSWORD;
  instance.listen(port,'127.0.0.1',()=>console.log('rui listening on 127.0.0.1:'+port));
  for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>instance.close());
}
