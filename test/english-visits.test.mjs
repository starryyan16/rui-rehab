import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const script = readFileSync(new URL('../english/visits.js',import.meta.url),'utf8');
const today = '2026-12-15', tomorrow = '2026-12-16';
const assessment = 'Rehabilitation Assessment', manual = 'Manual Therapy';
const electrical = 'Electrical Stimulation', magnetic = 'Magnetic Stimulation';
const item = (project = manual,time = '10:00',therapist = null) => ({project,time,therapist});
const peak = {date:'',start:'10:00',end:'11:00',rooms:1};

function fixture() {
  const d = {
    today,now:'09:20',projects:[assessment,manual,electrical,magnetic,'Rectus Abdominis 1','Rectus Abdominis 2'],
    clients:[1,2,3,4].map(id => ({id,display:'Client ' + id,source:'Outpatient referral',proId:3})),
    workers:[1,2,3].map(id => ({id,display:'Therapist ' + id})),
    visits:[],resources:{revision:0,rooms:3,machines:1,therapists:[1,2,3],peaks:[]}
  };
  const actions = vm.runInNewContext(script + '\n;({ ...visitSchedule, clinicVisits, clinicResources, clinicVisitAction })',{
    document:{addEventListener(){},querySelector(){return null}},
    h:value => String(value).replaceAll('<','&lt;'), clinicData:()=>d, clinicRender(){}
  });
  return {d,...actions,
    configure:options => actions.configure(d,{...d.resources,...options}),
    book:(uid,...items) => actions.create(d,{date:today,uid,items}),
    walk:(uid,service = item()) => actions.create(d,{date:today,uid,items:[service]},true),
    confirm:id => actions.change(d,id,'Confirmed'),
    cancel:id => actions.change(d,id,'Cancelled')
  };
}

test('a multi-service request is atomic, one time per service and one service per client slot',()=>{
  const {book,d} = fixture();
  assert.throws(()=>book(1),/service/);
  assert.throws(()=>book(1,item(),item(manual,'10:30')),/once/);
  assert.throws(()=>book(1,item(),item(magnetic)),/different time/);
  assert.throws(()=>book(1,item(),item(assessment,'10:20')),/future/);
  assert.throws(()=>book(1,item(),item('Other','10:30')),/service/);
  assert.equal(d.visits.length,0);
  book(1,item(assessment),item(electrical,'10:30',2));
  assert.deepEqual(d.visits.map(v=>[v.id,v.time,v.therapist,v.status,v.channel,v.source]),[
    [1,'10:00',null,'Pending','Booking','Outpatient referral'],
    [2,'10:30',2,'Pending','Booking','Outpatient referral']
  ]);
  d.visits[0].time = '10:14';
  assert.throws(()=>book(1,item(electrical,'11:00'),item(manual)),/Client already booked/);
  assert.equal(d.visits.length,2);
});

test('confirmation rechecks machines, rooms and individual therapists, cancellation releases them',()=>{
  const {book,confirm,cancel,configure,d} = fixture();
  configure({rooms:2});
  book(1,item(electrical,'10:00',1));
  book(2,item(magnetic,'10:00',2));
  confirm(1);
  assert.throws(()=>confirm(2),/machines/);
  for (const service of ['Rectus Abdominis 1','Rectus Abdominis 2'])
    assert.throws(()=>book(3,item(service)),/machines/);
  assert.throws(()=>book(3,item(manual,'10:00',1)),/Therapist/);
  book(3,item());
  confirm(3);
  assert.equal(d.visits[2].therapist,2);
  assert.equal(d.clients[2].proId,3);
  assert.throws(()=>book(4,item()),/rooms/);
  cancel(1);
  assert.throws(()=>confirm(2),/Therapist/);
  cancel(3);
  confirm(2);
  assert.equal(d.visits[1].status,'Confirmed');
  book(1,item());
});

test('daily peak capacity preserves walk-in rooms and the end boundary, with normal equipment limits',()=>{
  const {book,confirm,configure,d,walk} = fixture();
  configure({rooms:2,peaks:[peak]});
  book(1,item(electrical));
  confirm(1);
  assert.throws(()=>book(2,item()),/Walk-ins only/);
  book(2,item(manual,'11:00'));
  assert.throws(()=>walk(2),/started today/);
  d.now = '10:09';
  assert.throws(()=>walk(2,item(magnetic)),/machines/);
  walk(2);
  const visit = d.visits.at(-1);
  assert.deepEqual([visit.channel,visit.status,visit.arrived,visit.therapist],['Walk-in','Arrived',today,2]);
  assert.throws(()=>walk(3),/rooms/);
  assert.throws(()=>walk(2),/Client already booked/);
});

test('resource validation protects prior revisions and checks repeating and dated periods together',()=>{
  const {configure,d,book,confirm,create} = fixture();
  for (const invalid of [{therapists:[1,1]},{therapists:[4]},{rooms:-1},{machines:1.5},{rooms:1000},
    {peaks:[{...peak,start:'10:05'}]},{peaks:[{...peak,end:'10:00'}]},{peaks:[{...peak,date:'2026-02-31'}]},
    {peaks:[{...peak,rooms:4}]},{peaks:[peak,{...peak,date:today}]},{peaks:Array(31).fill(peak)}])
    assert.throws(()=>configure(invalid));
  assert.equal(d.resources.revision,0);
  book(1,item());
  configure({peaks:[{...peak,date:today,rooms:3},{...peak,start:'11:00',end:'12:00'}]});
  assert.throws(()=>configure({revision:0}),/Refresh/);
  assert.equal(d.resources.revision,1);
  assert.throws(()=>confirm(1),/Walk-ins only/);
  create(d,{date:tomorrow,uid:1,items:[item()]});
  configure({peaks:[{...peak,date:today},{...peak,date:tomorrow}]});
  assert.equal(d.resources.revision,2);
});

test('arrival uses the actual day, only confirmed visits can arrive and paused capacity keeps existing visits',()=>{
  const {create,confirm,change,configure,d,cancel,book} = fixture();
  create(d,{date:tomorrow,uid:1,items:[item()]});
  assert.throws(()=>change(d,1,'Arrived'));
  confirm(1);
  assert.throws(()=>change(d,1,'Arrived'),/on or after/);
  book(2,item());
  configure({therapists:[]});
  assert.throws(()=>confirm(2),/therapists/);
  configure({rooms:0,therapists:[1,2,3]});
  assert.throws(()=>confirm(2),/rooms/);
  d.today = '2026-12-17';
  assert.throws(()=>confirm(2),/passed/);
  change(d,1,'Arrived');
  assert.equal(d.visits[0].arrived,d.today);
  assert.equal(d.visits[0].date,tomorrow);
  assert.throws(()=>cancel(1));
  cancel(2);
  assert.throws(()=>confirm(2));
});

test('changes in staffing, machine count or the clock can block a pending request',()=>{
  const {book,confirm,configure,d,walk,create} = fixture();
  book(1,item(electrical,'10:00',1));
  configure({therapists:[2,3]});
  assert.throws(()=>confirm(1),/Therapist unavailable/);
  configure({therapists:[1,2,3],machines:0});
  assert.throws(()=>confirm(1),/machines/);
  d.now = '10:00';
  assert.throws(()=>confirm(1),/passed/);
  assert.throws(()=>book(2,item()),/future/);
  assert.throws(()=>walk(2,item(manual,'09:43')),/started today/);
  assert.throws(()=>create(d,{uid:2,date:tomorrow,items:[item()]},true),/started today/);
  assert.equal(d.visits.length,1);
  assert.equal(d.visits[0].status,'Pending');
});

test('English pages expose status-specific actions, escaped names and editable resource controls',()=>{
  const {book,confirm,d,clinicVisits,clinicResources,clinicVisitAction} = fixture();
  d.clients[0].display = '<Demo>';
  book(1,item());
  book(2,item());
  confirm(2);
  assert.match(clinicVisits(),/&lt;Demo>/);
  assert.match(clinicVisits(),/visits-arrive:2/);
  clinicVisitAction('visits-filter','Pending');
  assert.match(clinicVisits(),/visits-confirm:1/);
  assert.doesNotMatch(clinicVisits(),/visits-arrive:2/);
  assert.match(clinicResources(),/visits-add-peak/);
  assert.doesNotMatch(script,/\p{Script=Han}|\bfetch\s*\(|XMLHttpRequest/u);
});
