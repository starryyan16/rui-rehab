import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {rankSlots} from './ai/model.mjs';

// Use the questions already supplied with the prototype; do not evaluate its code.
const imported = readFileSync(new URL('../src/imported.js',import.meta.url),'utf8');
const {questions}=JSON.parse(imported.slice(imported.indexOf('{'),imported.lastIndexOf('}')+1));
export const courses=[
  {id:'breath',title:'呼吸放松',seconds:918.192,audio:'./audio/breath.mp3',file:'breath-guided-3.mp3'},
  {id:'slow5',title:'5 秒慢肌训练',seconds:1205.64,audio:'./audio/slow5.mp3',file:'slow5-standard.mp3'}
];
const slots={am:'08:00',noon:'12:30',pm:'20:30'};
const restDay=2;
const dayOf=t=>new Date(t+28800000).toISOString().slice(0,10);
const onRest=d=>new Date(d+'T12:00:00Z').getUTCDay()===restDay;
const iso=t=>new Date(t).toISOString();
const idOk=n=>Number.isSafeInteger(n)&&n>0;
export function check(test,status=400,message='请检查所填信息。'){
  if(!test)throw Object.assign(new Error(message),{status});
}
function field(value,max=240){
  check(typeof value==='string'&&value.isWellFormed()&&value.trim()&&value.length<=max&&!/[\0-\x08\x0b\x0c\x0e-\x1f]/.test(value));
  return value.trim();
}
function parse(raw){return raw?JSON.parse(raw):null}
function status(r){
  if(r.paused)return '暂停待复核';
  if(!r.answers)return '待建档';
  return r.approved?'已批准':r.held?'暂缓':'待审核';
}
function eligible(p){
  const a=parse(p.answers);
  return status(p)==='已批准'&&a?.length===questions.length&&a.every(v=>v===false);
}

export function createCare(db,auth,clock=Date.now){
  db.exec(`
  CREATE TABLE IF NOT EXISTS profiles(
    id INTEGER PRIMARY KEY REFERENCES users(id), pro INTEGER REFERENCES users(id), rev INTEGER DEFAULT 1,
    answers TEXT, period TEXT, delivery TEXT, consented TEXT,
    paused INTEGER DEFAULT 0, approved INTEGER DEFAULT 0, held INTEGER DEFAULT 0,
    plan TEXT, generation INTEGER DEFAULT 0
  ) STRICT;
  CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users(id),at TEXT,
    kind TEXT,reason TEXT,closed_at TEXT) STRICT;
  CREATE TABLE IF NOT EXISTS signatures(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users(id),staff INTEGER REFERENCES users(id),
    at TEXT,decision TEXT,note TEXT,snapshot TEXT) STRICT;
  CREATE TABLE IF NOT EXISTS proposals(uid INTEGER PRIMARY KEY REFERENCES users(id),id TEXT,rev INTEGER,
    expires INTEGER,body TEXT) STRICT;
  CREATE TABLE IF NOT EXISTS plays(uid INTEGER PRIMARY KEY REFERENCES users(id),id TEXT,course TEXT,
    day TEXT,started INTEGER,last INTEGER,generation INTEGER) STRICT;
  CREATE TABLE IF NOT EXISTS completions(uid INTEGER REFERENCES users(id),course TEXT,day TEXT,at TEXT,
    PRIMARY KEY(uid,day,course)) STRICT;
  CREATE TABLE IF NOT EXISTS visits(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users(id),date TEXT,time TEXT,status TEXT) STRICT;
  CREATE UNIQUE INDEX IF NOT EXISTS visit_person_time ON visits(uid,date,time) WHERE status!='已取消';
  CREATE UNIQUE INDEX IF NOT EXISTS confirmed_time ON visits(date,time) WHERE status IN ('已确认','已到店');
  CREATE INDEX IF NOT EXISTS reports_queue ON reports(uid,closed_at);
  CREATE INDEX IF NOT EXISTS review_history ON signatures(uid,id);
  CREATE TRIGGER IF NOT EXISTS init_profile AFTER INSERT ON users WHEN NEW.role='patient' BEGIN
    INSERT OR IGNORE INTO profiles(id) VALUES(NEW.id);
  END;
  INSERT OR IGNORE INTO profiles(id) SELECT id FROM users WHERE role='patient';
  `);
  const run=(sql,...args)=>db.prepare(sql).run(...args);
  const one=(sql,...args)=>db.prepare(sql).get(...args);
  const many=(sql,...args)=>db.prepare(sql).all(...args);
  const patient=id=>{
    check(idOk(id));
    const row=one('SELECT p.*,u.display,u.enabled FROM profiles p JOIN users u ON u.id=p.id WHERE p.id=?',id);
    check(row,404,'未找到档案。');
    return row;
  };
  const consistent=(p,rev)=>check(p.rev===rev,409,'档案或审核状态已变化，请刷新并重新核对。');
  const open=id=>many('SELECT id,at,kind,reason FROM reports WHERE uid=? AND closed_at IS NULL ORDER BY id DESC',id);
  const done=(id,d)=>many('SELECT course FROM completions WHERE uid=? AND day=?',id,d).map(r=>r.course);
  function describe(p,user,d){
    const base={id:p.id,display:p.display,proId:p.pro};
    if(user.role==='admin')return base;
    const allow=!!p.consented||user.id===p.id;
    return {...base,rev:p.rev,status:status(p),consent:!!p.consented,previouslyApproved:!!p.approved,answers:parse(p.answers),
      period:p.period,delivery:p.delivery,openReports:allow?open(p.id):[],
      reviews:allow?many(`SELECT s.at,u.display AS actor,s.decision,s.note FROM signatures s JOIN users u ON u.id=s.staff
         WHERE s.uid=? ORDER BY s.id DESC LIMIT 50`,p.id):[],
      plan:eligible(p)?parse(p.plan):null,done:allow?done(p.id,d):[],restDay,restToday:onRest(d)};
  }
  function state(user){
    if(!user||user.mustChange)return {user:user||null};
    const d=dayOf(clock()),admin=user.role==='admin',own=user.role==='patient';
    let rows=[];
    if(own)rows=[{id:user.id}];
    if(admin||user.role==='lead'||user.role==='pro'){
      rows=many(`SELECT p.id FROM profiles p JOIN users u ON p.id=u.id WHERE
        (? OR u.enabled) AND (? OR p.pro=?) ORDER BY p.paused DESC,p.id DESC`,+admin,+(user.role!=='pro'),user.id);
    }
    const appointments=admin||own||user.role==='desk'?many(`SELECT v.id,u.display,v.date,v.time,v.status
      FROM visits v JOIN users u ON v.uid=u.id WHERE ? OR v.uid=? ORDER BY date DESC,time DESC`,+!own,user.id):[];
    return {user,today:d,users:admin?auth.list(user):[],audit:admin?auth.audit(user):[],appointments,
      patients:rows.map(r=>describe(patient(r.id),user,d)),questions,courses:courses.map(({file,...c})=>c),slots};
  }
  function log(actor,label,target){
    run('INSERT INTO auth_audit(at,actor,action,target) VALUES(?,?,?,?)',iso(clock()),actor.username,label,String(target));
  }
  function invalidate(id){
    run('DELETE FROM proposals WHERE uid=?',id);
    run('DELETE FROM plays WHERE uid=?',id);
  }
  function checkPlayback(p,d){
    check(eligible(p)&&!onRest(d)&&p.enabled,403,'当前不可跟练，请查看审批状态及休息日。');
  }
  function playRow(p,d,now){
    checkPlayback(p,d);
    const row=one('SELECT * FROM plays WHERE uid=?',p.id);
    check(row&&row.day===d&&row.generation===p.generation&&now>=row.started&&now-row.last<=35000&&now-row.started<=7200000,
      409,'本次播放已过期，请重新开始。');
    return row;
  }
  function media(user,course){
    check(user?.role==='patient'&&!user.mustChange,403);
    const t=clock();
    check(playRow(patient(user.id),dayOf(t),t).course===course,403);
  }
  function change(user,action,a){
    const role=user.role,own=role==='patient',now=clock(),d=dayOf(now),at=iso(now);
    const requireRole=(...roles)=>check(roles.includes(role),403,'当前角色无权进行此操作。');
    if(action==='assign'){
      requireRole('admin');
      const p=patient(a.id),pro=auth.get(a.proId);
      check(a.proId===null||pro?.role==='pro'&&pro.enabled);
      run('UPDATE profiles SET pro=?,rev=rev+1 WHERE id=?',a.proId,p.id);
      log(user,'调整分配',p.id+' / '+(a.proId??'未分配'));return;
    }
    if(action==='book'){
      requireRole('patient');
      const {date,time}=a;
      check(typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&typeof time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(time));
      const instant=Date.parse(date+'T'+time+':00+08:00');
      check(Number.isFinite(instant)&&dayOf(instant)===date&&instant>now,400,'请按北京时间选择有效的未来时段。');
      check(!one("SELECT 1 FROM visits WHERE uid=? AND date=? AND time=? AND status!='已取消'",user.id,date,time),409,'此时段已有预约。');
      const v=run("INSERT INTO visits(uid,date,time,status) VALUES(?,?,?,'待确认')",user.id,date,time);
      log(user,'提交预约',v.lastInsertRowid);return;
    }
    if(action==='cancel'||action==='visit'){
      if(action==='cancel')requireRole('patient');else requireRole('admin','desk');
      check(idOk(a.id));
      const v=one('SELECT * FROM visits WHERE id=?',a.id);
      check(v&&(!own||v.uid===user.id),404,'未找到预约。');
      const target=own?'已取消':a.status;
      check((v.status==='待确认'&&['已确认','已取消'].includes(target))||
        (v.status==='已确认'&&(target==='已取消'||target==='已到店'&&v.date<=d)),409,'该预约状态已更新或尚未到店。');
      if(target==='已确认')check(!one("SELECT 1 FROM visits WHERE date=? AND time=? AND status IN ('已确认','已到店')",v.date,v.time),409,'该时段已确认其他预约。');
      run('UPDATE visits SET status=? WHERE id=?',target,v.id);log(user,'预约'+target,v.id);return;
    }
    if(action==='resolve'){
      requireRole('lead','pro');
      const p=patient(a.id);
      check(p.enabled&&p.consented&&(role==='lead'||p.pro===user.id),403,'无权处理这条反馈。');
      consistent(p,a.rev);
      check(idOk(a.reportId));
      const result=run("UPDATE reports SET closed_at=? WHERE uid=? AND id=? AND kind='技术问题' AND closed_at IS NULL",at,p.id,a.reportId);
      check(result.changes===1,409,'仅能处理仍待处理的技术反馈。');
      run('UPDATE profiles SET rev=rev+1 WHERE id=?',p.id);
      log(user,'处理技术反馈',p.id);return;
    }
    if(action==='review'){
      requireRole('lead','pro');
      check(a.signed===true,400,'请确认签署。');
      const p=patient(a.id),decision=a.decision;
      check(p.enabled&&p.consented&&p.answers,409,'未获得有效授权及建档资料。');
      check(role==='lead'?['approve','hold','resume'].includes(decision):p.pro===user.id&&decision==='opinion',403,'无权执行本次审核。');
      consistent(p,a.rev);
      const reports=open(p.id),note=field(a.note);
      const snapshot=JSON.stringify({rev:p.rev,consented:p.consented,answers:parse(p.answers),period:p.period,
        delivery:p.delivery,reports:reports.map(r=>r.id),status:status(p),template:'pilot-1',restDay,
        courses:courses.map(({id,seconds})=>({id,seconds}))});
      if(decision==='opinion'){
        run('UPDATE profiles SET rev=rev+1 WHERE id=?',p.id);
      }else{
        check(!p.approved||p.paused,409,'该档案没有待审事项。');
        if(decision==='hold'){
          run('UPDATE profiles SET approved=CASE WHEN paused THEN approved ELSE 0 END,held=1,rev=rev+1,plan=NULL WHERE id=?',p.id);
        }else{
          check(decision===(p.paused?'resume':'approve'),409,'请核对当前审核类型。');
          check(parse(p.answers).length===questions.length&&parse(p.answers).every(v=>v===false),409,'问答存在待核实内容，不能批准或恢复。');
          if(p.paused)check(reports.some(r=>r.kind==='身体不适'),409,'需要复核对应反馈。');
          if(p.paused)run("UPDATE reports SET closed_at=? WHERE uid=? AND closed_at IS NULL AND kind='身体不适'",at,p.id);
          // Resolving discomfort alone cannot confer an initial approval or restore a withdrawn one.
          run('UPDATE profiles SET paused=0,approved=?,held=0,generation=generation+1,rev=rev+1,plan=NULL WHERE id=?',p.paused?p.approved:1,p.id);
        }
        invalidate(p.id);
      }
      run('INSERT INTO signatures(uid,staff,at,decision,note,snapshot) VALUES(?,?,?,?,?,?)',p.id,user.id,at,decision,note,snapshot);
      log(user,'签署专业记录',p.id);return;
    }
    requireRole('patient');
    const p=patient(user.id),id=p.id;
    if(action==='intake'||action==='withdraw'){
      consistent(p,a.rev);
      if(action==='intake'){
        check(a.consent===true&&Array.isArray(a.answers)&&a.answers.length===questions.length&&a.answers.every(x=>typeof x==='boolean'));
        run(`UPDATE profiles SET answers=?,period=?,delivery=?,consented=?,approved=0,held=0,plan=NULL,rev=rev+1 WHERE id=?`,
          JSON.stringify(a.answers),field(a.period,40),field(a.delivery,40),at,id);
      }else{
        run('UPDATE profiles SET answers=NULL,period=NULL,delivery=NULL,consented=NULL,approved=0,held=0,plan=NULL,rev=rev+1 WHERE id=?',id);
      }
      invalidate(id);log(user,'更新档案状态',id);return;
    }
    if(action==='feedback'){
      check(['身体不适','技术问题'].includes(a.kind));
      const danger=a.kind==='身体不适';
      run('INSERT INTO reports(uid,at,kind,reason) VALUES(?,?,?,?)',id,at,a.kind,field(a.reason));
      if(danger){
        run('UPDATE profiles SET paused=1,plan=NULL,rev=rev+1 WHERE id=?',id);invalidate(id);
      }else run('UPDATE profiles SET rev=rev+1 WHERE id=?',id);
      log(user,'提交反馈',id);return;
    }
    if(action==='proposal'||action==='adopt'){
      consistent(p,a.rev);
      check(eligible(p),403,'须先通过专业审核。');
      if(action==='proposal'){
        const {available,minutes,text}=a;
        check(typeof text==='string'&&text.length<=120&&[30,45,60].includes(minutes));
        check(Array.isArray(available)&&available.length>0&&available.every(s=>typeof s==='string'&&Object.hasOwn(slots,s))&&new Set(available).size===available.length);
        const {order,model,confident}=rankSlots(text,available);
        const split=courses.reduce((sum,c)=>sum+c.seconds,0)>minutes*60;
        check(!split||available.length>=2,400,'请增加可用时段或选择更长的可用时间。');
        const selected=order.slice(0,split?2:1).sort((a,b)=>slots[a].localeCompare(slots[b]));
        const blocks=courses.map((c,i)=>({slot:selected[split?i:0],course:c.id}));
        const proposal={id:randomUUID(),model,confident,blocks};
        run('INSERT OR REPLACE INTO proposals(uid,id,rev,expires,body) VALUES(?,?,?,?,?)',id,proposal.id,p.rev,now+900000,JSON.stringify(proposal));
        return {proposal};
      }
      const draft=one('SELECT * FROM proposals WHERE uid=?',id);
      check(draft&&draft.id===a.id&&draft.rev===p.rev&&draft.expires>now,409,'安排已过期，请重新生成。');
      run('UPDATE profiles SET plan=?,rev=rev+1 WHERE id=?',draft.body,id);
      run('DELETE FROM proposals WHERE uid=?',id);log(user,'采用时段安排',id);return;
    }
    if(action==='start'){
      consistent(p,a.rev);checkPlayback(p,d);
      check(courses.some(c=>c.id===a.course)&&!done(id,d).includes(a.course),409,'课程无效或今日已完成。');
      const play=randomUUID();
      run('INSERT OR REPLACE INTO plays(uid,id,course,day,started,last,generation) VALUES(?,?,?,?,?,?,?)',id,play,a.course,d,now,now,p.generation);
      return {playback:{id:play}};
    }
    if(action==='pulse'||action==='finish'){
      const row=playRow(p,d,now);
      check(row.id===a.id,409,'本次播放已结束。');
      if(action==='pulse'){
        run('UPDATE plays SET last=? WHERE uid=?',now,id);
        return {ok:true};
      }
      const course=courses.find(c=>c.id===row.course);
      check(now-row.started>=course.seconds*1000-500,409,'播放时间不足，未计入完成。');
      run('INSERT INTO completions(uid,course,day,at) VALUES(?,?,?,?)',id,row.course,d,at);
      run('DELETE FROM plays WHERE uid=?',id);log(user,'记录跟练',id);return;
    }
    check(false,404,'未找到操作。');
  }
  function apply(user,action,body){
    db.exec('BEGIN IMMEDIATE');
    try{
      const result=change(user,action,body);
      db.exec('COMMIT');
      return result;
    }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
  }
  return {apply,state,media,invalidate};
}
