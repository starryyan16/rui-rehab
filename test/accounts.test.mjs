import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {randomBytes} from "node:crypto";
import {createAuth} from "../live/accounts.mjs";

const password = () => randomBytes(24).toString("base64url");
const status = code => err => err instanceof Error && err.status === code;
const keys = ["id", "username", "display", "role", "enabled", "mustChange"];
const temporary = (role = "patient") => ({
  username: "test." + role, role, display: "测试用户", password: password()
});
const database = t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  return db;
};
async function setup(t) {
  const db = database(t);
  const auth = createAuth(db);
  const secret = password();
  const admin = await auth.bootstrap("Admin", secret);
  return {db, auth, secret, admin};
}

test("初始化只能创建一个管理员，重启和并发创建都不会覆盖已有口令", async t => {
  const db = database(t), auth = createAuth(db);
  await assert.rejects(auth.bootstrap("root", "short"), status(400));
  const secret = password();
  const results = await Promise.all([auth.bootstrap("Admin", secret),auth.bootstrap("Admin", secret)]);
  const created = results.find(Boolean);
  assert.equal(results.filter(Boolean).length, 1);
  assert.deepEqual(Object.keys(created), keys);
  assert.equal(created.username, "admin");
  assert.equal(created.mustChange, false);
  assert.equal(await auth.bootstrap("root", password()), null);
  const {token, user} = await auth.login(" ADMIN ", secret, "local");
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.deepEqual(Object.keys(user), keys);
  assert.deepEqual(auth.get(user.id), user);
  assert.equal(auth.get(-1), null);
  const raw = db.prepare("SELECT password_hash FROM users").get().password_hash;
  assert.match(raw, /^scrypt\$/);
  assert.ok(!raw.includes(secret));
  const stored = db.prepare("SELECT token_hash,expires_at FROM auth_sessions").get();
  assert.notEqual(stored.token_hash,token);
  assert.ok(stored.expires_at>Date.now());
  const restarted = createAuth(db);
  assert.equal(await restarted.bootstrap("Other",password()),null);
  assert.deepEqual(restarted.authenticate(token), user);
  assert.equal(restarted.authenticate(stored.token_hash),null);
  assert.equal(restarted.authenticate(null),null);
  db.exec("UPDATE auth_sessions SET expires_at=1");
  assert.equal(restarted.authenticate(token),null);
  assert.throws(()=>auth.list(user),status(401));
});

test("创建、停用和重置受服务端角色限制，不能伪造管理员或覆盖管理员自己", async t => {
  const {auth, admin, db} = await setup(t);
  const person = temporary("lead");
  await assert.rejects(auth.create(admin, temporary("admin")),status(400));
  for (const change of [
    {username:"."}, {username:"bad name"}, {display:"  "}, {display:"A\u200bB"}, {role:"unexpected"},
    {password:"short"}, {password:" ".repeat(16)}, {password:"x".repeat(129)}
  ]) await assert.rejects(auth.create(admin,{...person,...change}),status(400));
  const lead = await auth.create(admin,person);
  assert.equal(lead.mustChange,true);
  await assert.rejects(auth.create(admin,{...person,username:person.username.toUpperCase()}),status(409));
  for (const role of ["desk","pro","patient"]) {
    const row = await auth.create(admin,{...temporary(role),password:person.password});
    assert.equal(row.role,role);
    assert.deepEqual(Object.keys(row),keys);
  }
  assert.equal(db.prepare("SELECT count(DISTINCT password_hash) AS amount FROM users").get().amount,5);
  assert.equal(auth.list(admin).length,5);
  assert.throws(()=>auth.list({...admin}),status(401));
  assert.throws(()=>auth.list(auth.get(admin.id)),status(401));
  assert.throws(()=>auth.setEnabled(admin,{id:admin.id,enabled:false}),status(403));
  await assert.rejects(auth.resetPassword(admin,{id:admin.id,password:password()}),status(403));
  assert.throws(()=>auth.setEnabled(admin,{id:lead.id,enabled:"false"}),status(400));
  assert.throws(()=>auth.setEnabled(admin,{id:999,enabled:true}),status(404));
  const signed = await auth.login(lead.username,person.password,"test");
  signed.user.role = "admin";
  signed.user.mustChange = false;
  assert.throws(()=>auth.list(signed.user),status(403));
  await assert.rejects(auth.verify(signed.user,person.password,"test"),status(403));
  const newSecret = password();
  await auth.changePassword(signed.user,person.password,newSecret);
  const {user} = await auth.login(lead.username,newSecret,"test");
  user.role="admin";
  assert.throws(()=>auth.list(user),status(403));
  assert.throws(()=>auth.audit(user),status(403));
  await assert.rejects(auth.create(user,temporary()),status(403));
  await assert.rejects(auth.resetPassword(user,{id:lead.id,password:password()}),status(403));
  assert.throws(()=>auth.setEnabled(user,{id:lead.id,enabled:false}),status(403));
});

test("改密、重置和停用撤销所有会话，旧资料、旧令牌和失效账号均不可签署", async t => {
  const {auth, admin, db} = await setup(t);
  const item = temporary("pro");
  const created = await auth.create(admin,item);
  const enter = secret => auth.login(item.username,secret,"test");
  const a = await enter(item.password), b = await enter(item.password);
  const secret = password();
  await assert.rejects(auth.changePassword(a.user,password(),secret),status(401));
  await assert.rejects(auth.changePassword(a.user,item.password,item.password),status(400));
  assert.ok(auth.authenticate(a.token));
  const changed = await auth.changePassword(a.user,item.password,secret,"test");
  assert.equal(changed.mustChange,false);
  for (const session of [a,b]) {
    assert.equal(auth.authenticate(session.token),null);
    await assert.rejects(auth.verify(session.user,secret),status(401));
  }
  await assert.rejects(enter(item.password),status(401));
  const c = await enter(secret);
  assert.equal(await auth.verify(auth.authenticate(c.token),secret,"test"),true);
  await assert.rejects(auth.verify(c.user,password(),"test"),status(401));
  assert.equal(db.prepare("SELECT count(*) AS n FROM auth_sessions").get().n,1);
  const reset = password();
  const row = await auth.resetPassword(admin,{id:created.id,password:reset});
  assert.equal(row.mustChange,true);
  assert.equal(auth.authenticate(c.token),null);
  await assert.rejects(enter(secret),status(401));
  const d = await enter(reset);
  assert.equal(d.user.mustChange,true);
  auth.setEnabled(admin,{id:created.id,enabled:false});
  assert.equal(auth.authenticate(d.token),null);
  await assert.rejects(enter(reset),status(401));
  auth.setEnabled(admin,{id:created.id,enabled:true});
  assert.equal(auth.authenticate(d.token),null);
  const e = await enter(reset);
  auth.logout(e.token);
  auth.logout(e.token);
  assert.equal(auth.authenticate(e.token), null);
});

test("审核验证、登录和改密共用账号限速，失败日志不保存输入或会话密钥", async t => {
  const {auth, admin, db, secret} = await setup(t);
  const ip = "example-local";
  const {user,token} = await auth.login("Admin",secret,ip);
  const wrong = password();
  await assert.rejects(auth.login("unknown.user",wrong,ip),status(401));
  await assert.rejects(auth.verify(user,wrong,ip), status(401));
  await assert.rejects(auth.changePassword(user,wrong,password(),ip),status(401));
  await Promise.all(Array.from({length:6},(_,i)=>
    assert.rejects(auth.login(" admin ",wrong,"device"+i),status(401))
  ));
  await assert.rejects(auth.login("ADMIN",secret,"other"),status(429));
  await assert.rejects(auth.verify(user,secret,ip),status(429));
  db.exec("UPDATE auth_throttle SET since=1");
  assert.equal(await auth.verify(user,secret,ip),true);
  // Simulate an IP-wide limit with a fresh username, without expensive password loops.
  db.exec("UPDATE auth_throttle SET hits=60");
  await assert.rejects(auth.login("new.user",wrong,ip),status(429));
  const audit=auth.audit(admin);
  for (const action of ["登录成功","登录失败","验证次数过多","签署验证失败","签署验证通过"])
    assert.ok(audit.some(e=>e.action===action));
  for (const entry of audit) {
    assert.deepEqual(Object.keys(entry),["at","actor","action","target"]);
    assert.equal(new Date(entry.at).toISOString(),entry.at);
  }
  const text = JSON.stringify(audit);
  for (const data of [token,secret,ip,wrong,"unknown.user"]) assert.equal(text.includes(data),false);
});

test("异步口令校验期间发生停用、退出或撤权时，不能恢复访问或继续创建新账号", async t => {
  const {auth, admin, secret} = await setup(t);
  const profile = temporary();
  const {id} = await auth.create(admin,profile);
  const attempt = auth.login(profile.username,profile.password,"test");
  auth.setEnabled(admin,{id,enabled:false});
  auth.setEnabled(admin,{id,enabled:true});
  await assert.rejects(attempt,status(401));
  const {user,token}=await auth.login("admin",secret,"test");
  const operation=auth.create(user,temporary("desk"));
  auth.logout(token);
  await assert.rejects(operation,status(401));
  assert.equal(auth.list(admin).length,2);
});

test("既有开发库增量升级保留账号和会话，审计失败时敏感操作整体回滚", async t => {
  const {auth, admin, db, secret}=await setup(t);
  const {token}=await auth.login("admin",secret,"test");
  const patient=await auth.create(admin,temporary());
  db.exec("ALTER TABLE users DROP COLUMN auth_revision; ALTER TABLE auth_throttle DROP COLUMN notified");
  const upgraded=createAuth(db);
  const actor=upgraded.authenticate(token);
  assert.ok(actor);
  db.exec("CREATE TRIGGER simulated_audit_failure BEFORE INSERT ON auth_audit BEGIN SELECT RAISE(ABORT,'audit unavailable'); END");
  assert.throws(()=>upgraded.setEnabled(actor,{id:patient.id,enabled:false}),/audit unavailable/);
  assert.equal(upgraded.get(patient.id).enabled,true);
  assert.equal(db.isTransaction,false);
});
