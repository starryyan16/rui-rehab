import {existsSync,mkdirSync,writeFileSync,openSync,closeSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname,join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createAuth} from './accounts.mjs';

// Local setup only. The web server never offers a public registration or bootstrap URL.
export async function init(file,name='owner'){
  const folder=dirname(file),entry=join(folder,'first-login.txt');
  mkdirSync(folder,{recursive:true,mode:0o700});
  if(existsSync(file)||existsSync(entry))throw Error('目录已有数据库或首次登录文件，未覆盖。');
  const key=randomBytes(24).toString('base64url');
  closeSync(openSync(file,'wx',0o600));
  const db=new DatabaseSync(file);
  try{
    const user=await createAuth(db).bootstrap(name,key);
    db.prepare('UPDATE users SET must_change=1 WHERE id=?').run(user.id);
    writeFileSync(entry,`rui 机构试用版\n管理员账号    ${user.username}\n首次登录密码  ${key}\n\n登录后立即修改密码，之后此密码失效。请将本文件保存在安全的位置，改密后删除。请勿转发。本机账号与云端账号独立。\n`,{flag:'wx',mode:0o600});
    return entry;
  }finally{db.close()}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077);
  const file=resolve(process.env.RUI_DB||fileURLToPath(new URL('../runtime/rui.sqlite',import.meta.url)));
  const entry=await init(file,process.env.RUI_ADMIN||'owner');
  console.log('管理员首次登录文件已生成于 '+entry);
}
