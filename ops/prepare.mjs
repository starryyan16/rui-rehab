import {existsSync,statSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {init} from '../live/init.mjs';
const {RUI_ORIGIN:origin,RUI_DB:file}=process.env;
if(!file||!isAbsolute(file)||!origin||!origin.startsWith('https://')||new URL(origin).origin!==origin){
  throw Error('配置缺失。请检查 RUI_DB 和 RUI_ORIGIN。');
}
if(!existsSync(file))await init(file,process.env.RUI_ADMIN||'owner');
if(!statSync(file).isFile()||statSync(file).size===0)throw Error('数据库无效，请核对已有文件。');
