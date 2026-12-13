// Each auth instance owns one SQLite connection. Keep async password work outside transactions.
import {createHash, randomBytes, scrypt, timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";

const derive = promisify(scrypt);
const params = {N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024};
const prefix = "scrypt$32768$8$3$";
const digest = value => createHash("sha256").update(value).digest("hex");
const tokenKey = token => typeof token === "string" && /^[a-f0-9]{64}$/.test(token) ? digest(token) : null;
const random = size => randomBytes(size).toString("hex");
const dummy = prefix + random(16) + "$" + random(32);
const ttl = 12 * 60 * 60 * 1000;
const throttleWindow = 15 * 60 * 1000;
const roles = new Set(["lead", "pro", "desk", "patient"]);
const uid = id => Number.isSafeInteger(id) && id > 0;
const normalize = value => typeof value === "string" ? value.trim().toLowerCase() : "";
const validLogin = name => /^[a-z0-9][a-z0-9._@-]{2,63}$/.test(name);
function ensure(ok, status, message) {
  if (!ok) throw Object.assign(new Error(message), {status});
}
function clean(value, max) {
  return typeof value === "string" && value.length <= 2*max && value.isWellFormed() &&
    !/\p{Cc}/u.test(value) && [...value].length <= max;
}
function publicUser(row) {
  if (!row) return null;
  const {id, username, display, role, enabled, must_change} = row;
  return {id, username, display, role, enabled: !!enabled, mustChange: !!must_change};
}

// Bound queued work independently of the size of the process's shared libuv pool.
let active = 0;
async function key(password, salt) {
  ensure(active < 8, 503, "验证服务繁忙，请稍后重试。");
  active++;
  try { return await derive(password, Buffer.from(salt, "hex"), 32, params); }
  finally { active--; }
}
async function encode(password) {
  ensure(clean(password, 128) && [...password.trim()].length >= 12,
    400, "密码请使用 12 至 128 个字符。");
  const salt = random(16);
  return prefix + salt + "$" + (await key(password, salt)).toString("hex");
}
async function matches(password, hash) {
  const inputOK = clean(password, 128);
  const hashOK = typeof hash === "string" && hash.startsWith(prefix) &&
    /^[a-f0-9]{32}\$[a-f0-9]{64}$/.test(hash.slice(prefix.length));
  const [salt, expected] = (hashOK ? hash : dummy).slice(prefix.length).split("$");
  const actual = await key(inputOK ? password : "", salt);
  return timingSafeEqual(actual, Buffer.from(expected, "hex")) && inputOK && hashOK;
}

export function createAuth(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin','lead','pro','desk','patient')),
      password_hash TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
      must_change INTEGER NOT NULL CHECK(must_change IN (0,1)),
      auth_revision INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    ) STRICT;
    CREATE UNIQUE INDEX IF NOT EXISTS users_single_admin ON users(role) WHERE role='admin';
    CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS auth_user_sessions ON auth_sessions(user_id);
    CREATE INDEX IF NOT EXISTS auth_session_expiry ON auth_sessions(expires_at);
    CREATE TABLE IF NOT EXISTS auth_throttle (
      bucket TEXT PRIMARY KEY, since INTEGER NOT NULL, hits INTEGER NOT NULL,
      notified INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE INDEX IF NOT EXISTS auth_throttle_expiry ON auth_throttle(since);
    CREATE TABLE IF NOT EXISTS auth_audit (
      id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL
    ) STRICT;
  `);
  // Upgrade initial pilot databases without replacing existing identities or hashes.
  if (!db.prepare("PRAGMA table_info(users)").all().some(c => c.name === "auth_revision"))
    db.exec("ALTER TABLE users ADD COLUMN auth_revision INTEGER NOT NULL DEFAULT 0");
  if (!db.prepare("PRAGMA table_info(auth_throttle)").all().some(c => c.name === "notified"))
    db.exec("ALTER TABLE auth_throttle ADD COLUMN notified INTEGER NOT NULL DEFAULT 0");
  const account = db.prepare("SELECT * FROM users WHERE id=?");
  const find = db.prepare("SELECT * FROM users WHERE username=?");
  const session = db.prepare(`SELECT u.* FROM auth_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at>? AND u.enabled=1`);
  const note = db.prepare("INSERT INTO auth_audit(at,actor,action,target) VALUES(?,?,?,?)");
  const count = db.prepare("SELECT hits,notified FROM auth_throttle WHERE bucket=?");
  const bump = db.prepare(`INSERT INTO auth_throttle(bucket,since,hits) VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET hits=hits+1`);
  const nameKey = name => digest("user:" + name);
  const event = (actor, action, target = "") =>
    note.run(new Date().toISOString(), actor, action, target);
  const principals = new WeakMap();
  function commit(fn) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (err) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw err;
    }
  }
  function bind(row, reference) {
    const user = publicUser(row);
    if (user) principals.set(user, reference);
    return user;
  }
  // Neither a copied user object nor a caller-supplied role authorizes a request.
  function principal(user, allowTemporary = false) {
    const ref = principals.get(user);
    let row;
    if (ref?.key) row = session.get(ref.key, Date.now());
    if (ref?.bootstrap && ref.until > Date.now()) {
      const original = account.get(ref.id);
      if (original?.enabled && original.password_hash === ref.bootstrap) row = original;
    }
    ensure(row, 401, "登录已失效，请重新登录。");
    ensure(allowTemporary || !row.must_change, 403, "请先修改初始密码。");
    return row;
  }
  function admin(user) {
    const actor = principal(user);
    ensure(actor.role === "admin", 403, "仅系统管理员可进行此操作。");
    return actor;
  }
  function other(id) {
    const target = uid(id) && account.get(id);
    ensure(target, 404, "账号不存在。");
    ensure(target.role !== "admin", 403, "无法在此处更改管理员自己的账号。");
    return target;
  }
  function insert(username, display, role, hash) {
    ensure(!find.get(username), 409, "该账号已被使用。");
    const inserted = db.prepare(`INSERT INTO users(username,display,role,password_hash,must_change,created_at)
      VALUES(?,?,?,?,?,?)`).run(username,display,role,hash,Number(role !== "admin"),new Date().toISOString());
    db.prepare("DELETE FROM auth_throttle WHERE bucket=?").run(nameKey(username));
    return account.get(inserted.lastInsertRowid);
  }
  async function bootstrap(username, password) {
    const any = db.prepare("SELECT 1 FROM users LIMIT 1");
    if (any.get()) return null;
    const name = normalize(username);
    ensure(validLogin(name), 400, "管理员账号格式无效。");
    const hash = await encode(password);
    return commit(() => {
      if (any.get()) return null;
      const row = insert(name, "系统管理员", "admin", hash);
      event("系统", "初始化管理员", name);
      return bind(row, {bootstrap: hash, id: row.id, until: Date.now() + ttl});
    });
  }
  async function create(user, input = {}) {
    admin(user);
    const {username, display, role, password} = input ?? {};
    const name = normalize(username);
    ensure(validLogin(name), 400, "账号需以字母或数字开头，可用字母、数字、点、下划线、@ 或短横线，共 3 至 64 位。");
    ensure(clean(display, 40) && display.trim() && !/\p{Cf}|\p{Zl}|\p{Zp}/u.test(display),
      400, "显示名请使用 1 至 40 个可见字符。");
    ensure(roles.has(role), 400, "请选择有效的账号角色。");
    const hash = await encode(password);
    return commit(() => {
      const actor = admin(user);
      const row = insert(name, display.trim(), role, hash);
      event(actor.username, "创建账号", name);
      return publicUser(row);
    });
  }

  // Reserve the attempt before awaiting scrypt. This closes the parallel-login window.
  // The DB buckets hold digests only. Denied attempts do not extend the lock period.
  function reserve(name, ip) {
    const origin = typeof ip === "string" && ip.length <= 128 ? ip.trim() : "";
    const buckets = [[digest("ip:" + origin), 60], [nameKey(name), 8]];
    const now = Date.now();
    const ok = commit(() => {
      db.prepare("DELETE FROM auth_throttle WHERE since<=?").run(now - throttleWindow);
      for (const [bucket, limit] of buckets) {
        const existing = count.get(bucket);
        if (existing?.hits >= limit) {
          if (!existing.notified) {
            db.prepare("UPDATE auth_throttle SET notified=1 WHERE bucket=?").run(bucket);
            event("系统", "验证次数过多");
          }
          return false;
        }
      }
      for (const [bucket] of buckets) bump.run(bucket, now);
      return true;
    });
    ensure(ok, 429, "验证次数过多，请稍后重试。");
    return () => {
      const release = db.prepare("UPDATE auth_throttle SET hits=hits-1 WHERE bucket=? AND since<=? AND hits>0");
      for (const [bucket] of buckets) release.run(bucket, now);
    };
  }

  async function check(name, password, ip, kind, user) {
    const release = reserve(name, ip);
    const before = validLogin(name) ? find.get(name) : null;
    let correct;
    try { correct = await matches(password, before?.password_hash); }
    catch (err) { commit(release); throw err; }
    const result = commit(() => {
      const current = before && account.get(before.id);
      if (!correct || !before?.enabled || !current?.enabled || current.auth_revision !== before.auth_revision ||
          current.password_hash !== before.password_hash) {
        event(kind === "登录" ? "未登录" : before?.username || "未知账号", kind + "失败", current?.username ?? "");
        return null;
      }
      if (kind !== "登录") {
        ensure(principal(user, kind === "改密验证").id === current.id, 401, "请重新登录。");
        release();
        event(current.username, kind + "通过");
        return current;
      }
      release();
      const token = random(32);
      const key = digest(token);
      const now = Date.now();
      db.prepare("DELETE FROM auth_sessions WHERE expires_at<=?").run(now);
      db.prepare("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)")
        .run(key, current.id, now + ttl);
      event(current.username, "登录成功");
      return {token, user: bind(current, {key})};
    });
    ensure(result, 401, kind === "登录" ? "账号或密码不正确，或账号已停用。" : "密码验证失败。");
    return result;
  }
  async function login(username, password, ip) {
    return check(normalize(username), password, ip, "登录");
  }
  async function verify(user, password, ip) {
    await check(principal(user).username, password, ip, "签署验证", user);
    return true;
  }
  function authenticate(token) {
    const key = tokenKey(token);
    return key ? bind(session.get(key, Date.now()), {key}) : null;
  }
  function logout(token) {
    const key = tokenKey(token);
    if (!key) return;
    commit(() => {
      const row = session.get(key, Date.now());
      db.prepare("DELETE FROM auth_sessions WHERE token_hash=?").run(key);
      if (row) event(row.username, "退出登录");
    });
  }

  function replace(row, hash, temporary, actor) {
    db.prepare("UPDATE users SET password_hash=?,must_change=?,auth_revision=auth_revision+1 WHERE id=?").run(hash, Number(temporary), row.id);
    db.prepare("DELETE FROM auth_sessions WHERE user_id=?").run(row.id);
    db.prepare("DELETE FROM auth_throttle WHERE bucket=?").run(nameKey(row.username));
    event(actor.username, temporary ? "重置初始密码" : "修改密码", row.username);
    return publicUser(account.get(row.id));
  }
  async function changePassword(user, oldPassword, newPassword, ip) {
    const before = await check(principal(user, true).username, oldPassword, ip, "改密验证", user);
    ensure(oldPassword !== newPassword, 400, "新密码不能与原密码相同。");
    const hash = await encode(newPassword);
    return commit(() => {
      const actor = principal(user, true);
      ensure(actor.password_hash === before.password_hash, 409, "密码已变更，请重新登录。");
      return replace(actor, hash, false, actor);
    });
  }
  async function resetPassword(user, input = {}) {
    admin(user);
    const {id,password} = input ?? {};
    const before = other(id);
    const hash = await encode(password);
    return commit(() => {
      const actor = admin(user);
      const row = other(id);
      ensure(row.password_hash === before.password_hash, 409, "账号已更新，请刷新重试。");
      return replace(row, hash, true, actor);
    });
  }
  function setEnabled(user, input = {}) {
    return commit(() => {
      const actor = admin(user);
      const {id, enabled} = input ?? {};
      const row = other(id);
      ensure(typeof enabled === "boolean", 400, "启用状态不正确。");
      if (!!row.enabled !== enabled) {
        db.prepare("UPDATE users SET enabled=?,auth_revision=auth_revision+1 WHERE id=?").run(Number(enabled), id);
        db.prepare("DELETE FROM auth_sessions WHERE user_id=?").run(id);
        event(actor.username, enabled ? "启用账号" : "停用账号", row.username);
      }
      return publicUser(account.get(id));
    });
  }
  function get(id) { return uid(id) ? publicUser(account.get(id)) : null; }
  function list(user) {
    admin(user);
    return db.prepare("SELECT id,username,display,role,enabled,must_change FROM users ORDER BY id").all().map(publicUser);
  }
  function audit(user) {
    admin(user);
    return db.prepare("SELECT at,actor,action,target FROM auth_audit ORDER BY id DESC LIMIT 200")
      .all().map(row => ({...row}));
  }
  return {bootstrap, create, list, setEnabled, resetPassword, changePassword, get, login,
    verify, authenticate, logout, audit};
}
