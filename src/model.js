"use strict";
// All patient and staff views use the same records. This reducer has no DOM or network access.
const RUI = (() => {
  const projects = Object.freeze(["到店康复评估", ...window.RUI_APPOINTMENT_PROJECTS]);
  const courses = {
    breath: { title: "呼吸放松", audio: "breath-guided-3", duration: 918.19, version: "引导版 3", icon: "wind", color: "blue" },
    slow5: { title: "5 秒慢肌训练", audio: "slow5-standard", duration: 1205.64, version: "标准版", icon: "pulse", color: "purple" }
  };
  const slots = { am:"08:00", noon:"12:30", pm:"20:30" };
  const slotNames = { am:"晨间", noon:"午后", pm:"晚间" };
  function clockLength(sec){return Math.floor(sec/60)+" 分 "+String(Math.floor(sec%60)).padStart(2,"0")+" 秒";}
  const content = [
    ...RUI_VIDEOS.map(v=>({...v,type:"视频",length:v.durationSec<60?Math.round(v.durationSec)+" 秒":clockLength(v.durationSec)})),
    { id:"assessment-article", title:"初次到店，提前了解评估流程", type:"图文", topic:"到店评估", length:"约 2 分钟",
      text:[["确认预约","打开「预约」，核对已确认的日期、时间及项目。待确认的时间是你的意向，前台确认后才是最终安排。"],["到店登记","在前台核对预约编号和到店信息。具体登记要求待机构确认。"],["与专业人员沟通","说明希望了解的问题和日常安排。是否适合开始训练、采用什么方案，都需要专业人员评估和批准。"]] },
    { id:"home-article", title:"如何查看我的居家训练计划", type:"图文", topic:"居家训练", length:"约 1 分钟",
      text:[["先查看方案状态","从「今日」进入安全建档，可以核对授权和评估状态。待评估或暂停期间，仍然可以阅读科普。"],["安排时间","在「计划」中选择时段，查看本周安排。演示中的 AI 只调整时段，不修改专业人员批准的课程。"],["回顾训练","完成后在「记录」中查看进度。身体不适和播放问题有不同的反馈入口，提交身体不适会暂停训练，等待专业人员复核。"]] }
  ];
  const dateFmt = new Intl.DateTimeFormat("sv-SE", { timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit" });
  const today = () => dateFmt.format(new Date());
  const minuteFmt=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const beijingMinute=(instant=new Date())=>minuteFmt.format(instant);
  const slotElapsed=(date,time,d,minute)=>date<d||date===d&&time<=minute;
  const day = (date,n) => new Date(Date.parse(date+"T00:00:00Z")+86400000*n).toISOString().slice(0,10);
  const dow = date => new Date(date+"T12:00:00Z").getUTCDay();
  const monday = date => day(date,-((dow(date)+6)%7));
  const days = (from,n) => Array.from({length:n},(_,i)=>day(from,i));
  const validDate = d => typeof d==="string" && /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && day(d,0)===d;
  const validTime = t => typeof t==="string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t);
  const week = ["日","一","二","三","四","五","六"];
  const md = d => Number(d.slice(5,7))+"月"+Number(d.slice(8,10))+"日";
  const weekday = d => "周"+week[dow(d)];
  const longDate = d => d.slice(0,4)+"年"+md(d)+" 星期"+week[dow(d)];
  const fmt = value => value ? md(value.slice(0,10))+" "+value.slice(11,16) : "未确认";
  const clock = n => [Math.floor(n/60),Math.floor(n%60)].map(x=>String(x).padStart(2,"0")).join(":");
  const times = ["09:00","09:30","10:00","10:30","11:00","11:30","13:30","14:00","14:30","15:00","15:30","16:00","16:30","17:00"];
  const names = ["林小禾","周知晴","陈可欣","许念","沈初夏","江悦宁","苏晚晴","顾晨","叶安","唐婉清","杨思思","温予星","林静","夏恬","乔雨","孟鹿"];
  const people = ["宋知夏","吴雨桐","许静怡"];
  const staffMembers={admin:{name:"宋知夏",idx:6},pro:{name:"吴雨桐",idx:1},desk:{name:"许悦悦",idx:4}};
  const roleNames = { admin:"管理员", pro:"专业负责人", desk:"前台接待" };
  const profile = (s,id) => s.users.find(p=>p.id===id);
  const booking = (s,id) => s.bookings.find(b=>b.id===id);
  const when = b => b.confirmed || b.intent;
  const follow = b => b.status==="待确认" || b.status==="改期待确认";
  const canChange = (b,d) => !["已到店","已取消"].includes(b.status) && (!b.confirmed || b.confirmed.slice(0,10)>=d);
  // Slot hints in the form and final validation use the same reservation rules.
  function occupied(s,uid,moment,skip){
    const live=s.bookings.filter(b=>b.id!==skip && b.status!=="已取消");
    return {
      samePerson:live.some(b=>b.uid===uid&&(b.confirmed===moment||follow(b)&&b.intent===moment)),
      therapists:live.filter(b=>b.confirmed===moment).map(b=>b.therapist)
    };
  }
  function dailyGrid(s,date){
    if(!validDate(date))throw Error("请选择有效日期。");
    const groups=new Map();
    const ensure=time=>{
      if(!groups.has(time))groups.set(time,people.map(person=>({person,held:[],requests:[]})));
      return groups.get(time);
    };
    for(const t of times)ensure(t);
    const place=(b,stamp,queue)=>{
      if(!stamp||!stamp.startsWith(date+" "))return;
      const col=ensure(stamp.slice(11)).find(g=>g.person===b.therapist);
      if(col)col[queue].push(b);
    };
    for(const b of s.bookings){
      if(b.status==="已取消")continue;
      place(b,b.confirmed,"held");
      if(follow(b)&&b.intent!==b.confirmed)place(b,b.intent,"requests");
    }
    return [...groups].sort(([a],[b])=>a.localeCompare(b)).map(([time,cells])=>({time,cells}));
  }
  const rest = (p,d) => p.rest===dow(d);
  const screened = p=>Array.isArray(p.screen)&&p.screen.length===IMPORTED.questions.length&&p.screen.every(v=>typeof v==="boolean");
  const gate = p => p.pause!==false ? "暂停待复核" : p.consent!==true ? "待授权" :
    screened(p)&&p.screen.some(Boolean) ? "待复核" : !screened(p)||p.approved!==true||!validDate(p.approvedOn) ? "待评估" : "方案已批准";
  const eligible = p => gate(p)==="方案已批准";
  const allowed = (p,d) => eligible(p) && p.approvedOn<=d && !rest(p,d);
  const finished = (p,d,id) => p.history.some(x=>x.date===d && x.course===id && x.complete);
  const completeDay = (p,d) => p.daily.every(c=>finished(p,d,c));
  function streak(p,d) {
    let n=0;
    for(let i=0;i<Math.min(3650,p.effective.length*2+4);i++){
      const date=day(d,-i);
      if (p.effective.includes(date)) n++;
      else if(i!==0 && !rest(p,date)) break;
    }
    return n;
  }
  function phase(s,p,d) {
    const c=p.claim;
    if (c?.booking) return booking(s,c.booking)?.status || "已使用";
    if (c) return d>c.expires ? "资格已过期" : "已保留资格";
    return p.checkins.length>=s.config.threshold ? "已达标" : "未达标";
  }
  function plan(p,slotIds,minutes,start) {
    if(!eligible(p)||!validDate(start)||p.approvedOn>start) throw Error("当前方案不可安排，请先查看评估状态。");
    if(!Array.isArray(slotIds)||slotIds.some(k=>!Object.hasOwn(slots,k)))throw Error("请选择已提供的时段。");
    const selected=Object.keys(slots).filter(k=>slotIds.includes(k));
    if(!selected.length || ![15,20,30,45,60].includes(minutes))throw Error("请选择方便的时段和可用时间。");
    const need=p.daily.reduce((n,c)=>n+courses[c].duration,0);
    const split=minutes*60<need && selected.length>1;
    const blocks=[];
    p.daily.forEach((course,i)=>{
      const slot=selected[split?Math.min(i,selected.length-1):0];
      const last=blocks.at(-1);
      if(last?.slot===slot)last.courses.push(course);
      else blocks.push({slot,time:slots[slot],courses:[course]});
    });
    return {slots:selected,minutes,need:Math.ceil(need/60),blocks,approval:p.approval||1,version:p.plans.length+1,date:start};
  }
  const fits=plan=>plan.blocks.every(b=>b.courses.reduce((n,id)=>n+courses[id].duration,0)<=plan.minutes*60);
  const scheduleAt=(p,d)=> p.plans.findLast(s=>s.date<=d&&s.date>=p.approvedOn&&(s.approval||1)===(p.approval||1));
  // Compare only the seven completed days. Today is still open, and approved rest days are excluded.
  function lastWeek(p,d){
    const all=days(day(d,-7),7);
    const planned=all.filter(date=>p.approvedOn&&date>=p.approvedOn&&!rest(p,date));
    const done=planned.filter(date=>p.effective.includes(date));
    const feedback=p.feedback.filter(f=>planned.includes(f.date));
    return {all,planned,done,percent:planned.length?Math.round(100*done.length/planned.length):null,
      effort:feedback.filter(f=>f.feel==="有点吃力").length,feedback:feedback.length};
  }
  function suggestion(p,d){
    const previous=scheduleAt(p,d);
    if(!previous||!eligible(p)||p.approvedOn>d)return null;
    const week=lastWeek(p,d);
    const adjust=week.effort>0||week.percent!==null&&week.percent<75;
    const alternatives=Object.keys(slots).filter(k=>previous.slots.includes(k));
    const count=previous.blocks.length;
    let chosen=previous.slots.slice(),reason=week.percent===null?"还没有完整的应练日，可以先保留当前时段。":"上周安排可继续使用。";
    if(adjust){
      if(alternatives.length>count){
        chosen=alternatives.slice(-count);
        reason="试试你选过的另一组时段，课程内容与总时长保持不变。";
      }else reason="当前可用时段已经全部用上，可以重新选择方便的时段。";
    }
    return {week,changed:chosen.join(",")!==previous.slots.join(","),slots:chosen,minutes:previous.minutes,reason};
  }
  function difference(oldItem,item){
    if(!oldItem)return "这是首次安排。";
    const before=oldItem.blocks.map(b=>b.time).join("、"),after=item.blocks.map(b=>b.time).join("、");
    const result=before===after?"训练时段保持不变。":"训练时段从 "+before+" 调整到 "+after+"。";
    return result+(oldItem.minutes===item.minutes?"":"每次可用时间由 "+oldItem.minutes+" 分钟改为 "+item.minutes+" 分钟。");
  }
  function seed(d=today()){
    const users=names.map((name,i)=>{
      const restDay=(dow(d)+2+(i%3))%7;
      const effective=days(day(d,-30),30).filter((date,j)=>i!==1 && dow(date)!==restDay && (i===0 ? ![19,25].includes(j) : ((j*7+i*13+j*i)%19)>([6,9,4,7,3,5,2][j%7])) );
      if ([4,5,8,9,11,12,14].includes(i)) effective.push(d);
      const history=effective.flatMap(date=>Object.keys(courses).map(course=>({date,course,complete:true,at:courses[course].duration})));
      return {id:"u-"+String.fromCharCode(97+i),idx:i,name,phone:"000000000"+String(27+i).padStart(2,"0"),rest:restDay,
        consent:true, approved:i!==1, pause:i===2, requested:i===1, screen:[false,false,false,false,false],
        profile:{period:"暂不填写",delivery:"暂不填写"},daily:["breath","slow5"],effective,history,
        feedback:[],plans:[],viewed:{},checkins:(i===3?[-10,-9,-7,-6,-4,-3,-1]:[-8,-6,-4,-3,-1]).map(n=>day(d,n)),claim:null,approval:i===1?0:1,approvedOn:i===1?null:day(d,-31)};
    });
    const appointments=[
      [3,0,"09:00",0,"已到店"],[4,0,"09:30",2,"已到店"],[6,0,"10:00",6,"已到店"],[7,0,"10:30",1,"已到店"],
      [5,0,"11:00",3,"已到店"],[1,0,"13:30",0,"已确认"],[9,0,"14:00",6,"待确认"],[0,0,"14:30",7,"已确认"],
      [10,0,"15:00",4,"已确认"],[12,0,"15:30",8,"改期待确认"],[11,0,"16:00",2,"已确认"],[13,0,"16:30",5,"待确认"],
      [8,1,"09:00",0,"待确认"],[6,1,"11:30",6,"已确认"],[5,2,"13:30",0,"已确认"],[15,4,"10:30",1,"已确认"],
      [14,-1,"11:00",0,"已到店"],[4,-2,"15:00",7,"已到店"],[7,-4,"10:30",4,"已到店"],[0,-6,"09:00",0,"已到店"]
    ];
    const bookings=appointments.map(([u,offset,t,k,status],i)=>{
      const date=day(d,offset)+" "+t;
      return {id:"AP-"+(1001+i),uid:users[u].id,project:projects[k],status,therapist:people[i%3],
        source:i%3===0?"前台登记":"自助预约",intent:status==="改期待确认"?day(d,1)+" 10:00":date,
        confirmed:status==="待确认"?null:date, rev:1,contactConsent:true};
    });
    return {version:1,revision:0,seedDate:d,users,bookings,next:1021,
      reports:[{id:"R-1",uid:"u-c",kind:"身体不适",date:d,status:"待复核",reason:"训练中感到不适"}],
      catalog:content.map(c=>c.id),published:content.filter(c=>c.visible!==false).map(c=>c.id),config:{threshold:7,validDays:30,project:"到店康复评估体验",description:"达标后可保留一次到店评估体验资格。活动规则待机构确认。"},
      audit:[],read:[],signoffs:[],lastEvent:0};
  }
  function guard(ok,message){if(!ok)throw Error(message);}
  function field(v,len=60){guard(typeof v==="string" && !!v.trim() && v.trim().length<=len,"请检查必填项和字数。");return v.trim();}
  function whenChecked(a,d,expiry,cutoff){
    guard(validDate(a.date) && a.date>=d && validTime(a.time),"请选择今天或之后的有效日期与时间。");
    guard(!cutoff||!slotElapsed(a.date,a.time,d,cutoff),"所选时段已过，请选择之后的时间。");
    guard(!expiry || a.date<=expiry,"预约时间超过资格有效期。");
    return a.date+" "+a.time;
  }
  const staffActions=new Set(["confirm","arrive","config","publish","review","resolve","register","add-user"]);
  // The role selector is for simulation only. Production authorization must be checked on the server.
  function evolve(current,a,actor,d,instant=new Date()){
    d??=dateFmt.format(instant);
    const s=JSON.parse(JSON.stringify(current));
    const admin=actor.role==="admin",pro=actor.role==="pro",staff=Object.hasOwn(roleNames,actor.role);
    // Front-desk registration may be retrospective on the same day. A client request must be in the future.
    const cutoff=staff||!["submit","reschedule"].includes(a.type)?null:beijingMinute(instant);
    const requireStaff=()=>guard(staff,"请切换到管理端操作。");
    if(staffActions.has(a.type))requireStaff();
    const b=a.id?booking(s,a.id):null;
    const p=profile(s,b?.uid||a.uid||actor.uid);
    if(!staff)guard(actor.role==="patient" && p && p.id===actor.uid,"只能操作当前用户的记录。");
    const own=()=>guard(!staff && p?.id===actor.uid,"请从用户端操作。");
    const note=(label,details="")=>{
      s.audit.unshift({id:++s.lastEvent,date:d,who:staff?roleNames[actor.role]:p.name,role:actor.role,uid:p?.id,label,details});
      s.audit=s.audit.slice(0,200);
    };
    const event=(item,label)=>({
      date:d,actor:staff?roleNames[actor.role]:"用户",label,status:item.status,therapist:item.therapist,
      intent:item.intent,confirmed:item.confirmed
    });
    const hold=()=>({project:s.config.project,description:s.config.description,threshold:s.config.threshold,from:d,expires:day(d,s.config.validDays-1),booking:null});
    const noConflict=(uid,when,skip)=>guard(!occupied(s,uid,when,skip).samePerson,"该用户在这个时段已有预约，请更换时间。");
    let message="已保存",resultId="";
    switch(a.type){
      case "add-user":{
        const name=field(a.name,20);
        guard(s.users.length<999,"演示档案已满。");
        const idx=s.users.length, id="demo-"+idx;
        s.users.push({...s.users[0],id,idx,name,phone:"0000000"+String(1000+idx),approved:false,requested:false,consent:false,screen:null,pause:false,
          approval:0,approvedOn:null,profile:{},effective:[],history:[],feedback:[],plans:[],viewed:{},checkins:[],claim:null});
        resultId=id;message="演示档案已建立";note(message,name);break;
      }
      case "register":
      case "submit":{
        guard(p,"请选择用户。");
        if(a.type==="submit")own();
        guard(a.type==="register" || a.contact===true,"请确认同意前台就本次预约联系。");
        const source=a.type==="register"?"前台登记":a.source||"自助预约";
        let project=a.project,claim=null;
        if(source==="打卡领取"){
          guard(["已达标","已保留资格"].includes(phase(s,p,d)),"当前没有可使用的活动资格。");
          claim=p.claim||hold();project=claim.project;
        }else if(source==="科普预约"){
          guard(s.published.includes(a.content),"内容已下架。");project=projects[0];
        }else guard(["自助预约","前台登记"].includes(source)&&projects.includes(project),"请选择目录中的项目。");
        const intent=whenChecked(a,d,claim?.expires,cutoff);
        noConflict(p.id,intent);
        const id="AP-"+s.next++;
        const confirmed=staff?intent:null;
        if(!staff)guard(source!=="前台登记","请使用自助预约。");
        const therapist=people.includes(a.therapist)?a.therapist:people[(s.next-1)%people.length];
        if(confirmed)checkStaffTime(s,therapist,confirmed);
        s.bookings.push({id,uid:p.id,intent,confirmed,status:confirmed?"已确认":"待确认",therapist,project,source,rev:1,
          contactConsent:!staff,expiry:claim?.expires||null,content:a.content||null});
        const created=s.bookings.at(-1);
        created.events=[event(created,staff?"前台登记并确认":"提交预约")];
        if(claim)p.claim={...claim,booking:id};
        message=staff?"预约已登记":"预约已提交，等待前台确认";resultId=id;
        note(staff?"登记预约":"提交预约",id+" · "+project);break;
      }
      case "reschedule":case "confirm":case "cancel":case "arrive":{
        guard(b && p && b.rev===a.rev,"预约已变更，请重新打开记录。");
        if(!b.events)b.events=[{...event(b,"原预约记录"),actor:"演示资料",date:s.seedDate}];
        if(a.type==="arrive"){
          guard(b.status==="已确认" && b.confirmed.slice(0,10)<=d,"仅可登记已到日期的已确认预约。");
          b.status="已到店";message="已登记到店";
        }else if(a.type==="cancel"){
          guard(canChange(b,d),"当前预约不可取消。");
          if(p.claim?.booking===b.id)p.claim.booking=null;
          b.status="已取消";message="预约已取消";
        }else{
          const target=whenChecked(a,d,b.expiry,cutoff);
          noConflict(p.id,target,b.id);
          if(a.type==="confirm"){
            guard(follow(b),"这条预约已处理。");
            const person=people.includes(a.therapist)?a.therapist:b.therapist;
            checkStaffTime(s,person,target,b.id);
            b.confirmed=target;b.status="已确认";b.therapist=person;message="到店时间已确认";
          }else{
            guard(canChange(b,d),"当前预约不可改期。");
            guard(target!==(follow(b)?b.intent:b.confirmed),"请选择不同的意向时间。");
            b.intent=target;b.status=b.confirmed?"改期待确认":"待确认";message="改期申请已提交";
          }
        }
        b.rev++;b.events.push(event(b,message));resultId=b.id;note(message,b.id+" · "+b.project);break;
      }
      case "profile":{
        own();
        const answers=a.screen;
        guard(a.consent && Array.isArray(answers) && answers.length===IMPORTED.questions.length && answers.every(v=>typeof v==="boolean"),"请先确认演示授权并完成全部问答。");
        p.profile={period:field(a.period),delivery:field(a.delivery)};p.consent=true;
        const flagged=answers.some(Boolean);
        p.screen=answers;
        if(flagged){p.approved=false;p.approvedOn=null;}
        p.requested=!p.approved;
        message=p.requested?"已提交，等待专业人员评估":"档案已保存";
        note("更新安全档案");break;
      }
      case "withdraw":{
        own();p.consent=false;p.approved=false;p.approvedOn=null;p.requested=false;p.screen=null;
        message="已撤回演示授权，训练不可用";note("撤回演示授权");break;
      }
      case "report":{
        own();guard(["身体不适","技术问题"].includes(a.kind),"请选择反馈类型。");
        const danger=a.kind==="身体不适";
        if(danger)p.pause=true;
        s.reports.unshift({id:"R-"+(s.reports.length+1),uid:p.id,kind:a.kind,reason:field(a.reason,160),date:d,status:danger?"待复核":"待处理"});
        message=danger?"训练已暂停，等待专业人员复核":"技术反馈已提交，训练状态未变";
        note("提交"+a.kind);break;
      }
      case "review":{
        guard(pro && a.signed===true,"只有专业负责人完成模拟签署后才能复核。");
        guard(p && p.consent && p.screen && (p.pause||p.requested),"请先完成建档和授权。");
        const memo=a.memo??"";
        guard(typeof memo==="string"&&memo.trim().length<=160,"复核备注请控制在 160 字以内。");
        const kind=p.pause?"不适复核":"方案审核";
        const open=s.reports.filter(r=>r.uid===p.id&&r.kind==="身体不适"&&r.status==="待复核");
        if(open.length||a.reviewIds)guard(Array.isArray(a.reviewIds)&&a.reviewIds.join("|")===open.map(r=>r.id).join("|"),"反馈已变化，请重新核对。");
        if(a.decision==="continue"){
          if(p.pause){
            guard(open.length>0,"没有待复核反馈。");
            for(const r of open){r.status="已复核";r.reviewed=d;r.reviewer=roleNames[actor.role];}
            p.pause=false;message="已完成模拟复核";
          }else{
            guard(!p.screen.some(Boolean),"问答有待核实项目，请先重新评估。");
            p.approved=true;p.approval=(p.approval??1)+1;p.approvedOn=d;p.requested=false;message="演示方案已批准";
          }
        }else{
          guard(a.decision==="keep","请选择处理方式。");
          message="已记录暂缓意见，状态保持不变";
        }
        // Keep reviewer-only notes out of general notifications and the store log.
        (s.signoffs??=[]).unshift({
          id:"SG-"+(s.lastEvent+1),uid:p.id,date:d,kind,reviewer:staffMembers.pro.name,
          decision:a.decision,memo:memo.trim(),reportIds:open.map(r=>r.id),result:gate(p),
          approval:p.approved?(p.approval||1):null
        });
        note(message,p.name);break;
      }
      case "resolve":{
        const report=s.reports.find(r=>r.id===a.report && r.uid===p?.id && r.kind==="技术问题" && r.status==="待处理");
        guard(report,"反馈不存在或已处理。");report.status="已处理";report.reviewed=d;report.reviewer=roleNames[actor.role];message="技术反馈已处理";note(message);break;
      }
      case "plan":{
        own();const item=plan(p,a.slots,Number(a.minutes),d);
        guard(fits(item),"时段不足，请调整可用时间。");
        p.plans.push(item);message="已采用安排 v1."+item.version;note("采用时段安排");break;
      }
      case "session":{
        own();guard(allowed(p,d) && p.daily.includes(a.course) && Object.hasOwn(courses,a.course),"方案状态已更新，无法记录本次训练。");
        guard((!a.day||a.day===d)&&(!a.approval||a.approval===p.approval),"训练日期或批准版本已变化，请核对今日计划。");
        const max=courses[a.course].duration;
        guard(Number.isFinite(a.at) && a.at>=0 && a.at<=max+1,"播放进度无效。");
        const complete=a.ended===true && a.at>=max-1;
        p.history.push({date:d,course:a.course,at:a.at,complete,approval:p.approval});
        if(completeDay(p,d) && !p.effective.includes(d))p.effective.push(d);
        message=complete?"本次训练完成":"本次进度已保留";note(message,courses[a.course].title);break;
      }
      case "feedback":{
        own();guard(["轻松","刚好","有点吃力"].includes(a.feel) && finished(p,d,a.course),"请选择本次感受。");
        p.feedback.push({date:d,course:a.course,feel:a.feel});message="感受已记录";break;
      }
      case "watch":{
        own();
        const clip=content.find(c=>c.id===a.content&&c.file);
        guard(clip&&s.published.includes(a.content)&&Number.isFinite(a.time)&&a.time>=0&&a.time<=clip.durationSec+1,"内容已下架或进度无效。");
        p.viewed[a.content]=Math.min(clip.durationSec,a.time);message="";break;
      }
      case "publish":{
        guard(admin && content.some(item=>item.id===a.content),"请切换为管理员。");
        const was=s.published.includes(a.content);
        s.published=was?s.published.filter(id=>id!==a.content):[...s.published,a.content];
        message=was?"内容已下架":"内容已上架";note(message,content.find(c=>c.id===a.content).title);break;
      }
      case "config":{
        guard(admin,"仅管理员可编辑活动。");
        const threshold=Number(a.threshold), validDays=Number(a.validDays);
        guard(Number.isInteger(threshold)&&threshold>0&&threshold<=99 && Number.isInteger(validDays)&&validDays>0&&validDays<=365,"请检查活动天数。");
        s.config={threshold,validDays,project:field(a.project,40),description:field(a.description,200)};
        message="活动设置已更新";note(message);break;
      }
      case "checkin":{
        own();guard(!p.checkins.includes(d),"今天已打卡。");p.checkins.push(d);message="活动打卡成功";break;
      }
      case "hold":{
        own();guard(phase(s,p,d)==="已达标","当前没有可领取的资格。");p.claim=hold();message="已保留资格";note(message);break;
      }
      case "read":s.read=[...new Set([...s.read,...a.ids])].slice(-250);message="已标记为已读";break;
      default: throw Error("未知操作");
    }
    s.revision++;
    return {state:s,message,id:resultId};
  }
  function checkStaffTime(s,person,moment,skip){
    guard(!occupied(s,null,moment,skip).therapists.includes(person),"这位治疗师的时段已占用，请更换时间或治疗师。");
  }
  const usage=(p,d)=>({ done:p.daily.filter(id=>finished(p,d,id)).length,total:p.daily.length });
  return {projects,courses,slots,slotNames,content,today,beijingMinute,slotElapsed,day,days,screened,fits,scheduleAt,lastWeek,suggestion,difference,dow,monday,week,md,weekday,longDate,fmt,clock,times,people,roleNames,staffMembers,profile,booking,when,follow,canChange,occupied,dailyGrid,rest,gate,eligible,allowed,finished,completeDay,streak,phase,plan,seed,evolve,usage,validDate};
})();
