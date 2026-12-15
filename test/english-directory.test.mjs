import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFile} from 'node:fs/promises';
import {directoryScript} from '../english/directory.mjs';

const script = await directoryScript();
const css = await readFile(new URL('../english/directory.css', import.meta.url), 'utf8');
const h = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');

function open() {
  const data = {
    today:'2026-12-15',
    workers:[{id:1, display:'Therapist A'}, {id:2, display:'Therapist B'}],
    clients:[
      {id:1, display:'Client A', source:'Walk-in', proId:1},
      {id:2, display:'Client B', source:'Health check', proId:2},
      {id:5, display:'Client C', source:'Other', proId:null},
    ],
    visits:[{id:1, uid:1, therapist:1, source:'Walk-in'}],
  };
  const dialog = {showModal() { this.open = true; }, close() { this.open = false; }};
  const form = {}, error = {focus() {}}, audit = [];
  const elements = {'directory-dialog':dialog, 'directory-form':form, 'directory-error':error};
  const api = runInNewContext(script + '\n({clinicDirectory, clinicDirectoryAction, directoryRegistration})', {
    h, $:id => elements[id],
    document:{querySelector:() => null},
    FormData:class {constructor(form) { return new Map(Object.entries(form.values)); }},
    clinicData:() => structuredClone(data),
    clinicUpdate(mutate, label) {
      const draft = structuredClone(data);
      mutate(draft);
      Object.assign(data, structuredClone(draft));
      audit.push(label);
      return true;
    },
    clinicRender() {}, notify() {},
  });
  const submit = values => {
    error.textContent = '';
    form.values = values;
    form.onsubmit({preventDefault() {}});
    return error.textContent;
  };
  return {
    data, dialog, form, audit, submit, render:api.clinicDirectory, model:api.directoryRegistration,
    action:(key, arg='') => api.clinicDirectoryAction('directory-' + key, String(arg)),
  };
}

test('Directory is English and offline. Preview filters without changing assignments', () => {
  assert.doesNotMatch(script + css, /\p{Script=Han}|<\/script|https?:\/\/|fetch\(/u);
  const {render, data, action, audit, dialog} = open();
  const before = structuredClone(data);
  const all = render();
  assert.match(all, /<h1>Clients &amp; teams<\/h1>/);
  assert.match(all, /directory-new/);
  assert.equal(all.match(/<details open>/g).length, 3);
  assert.match(all, /Therapist A[\s\S]*Client A[\s\S]*Therapist B[\s\S]*Client B[\s\S]*Unassigned[\s\S]*Client C/);
  assert.match(all, /directory-assign:1/);
  action('filter',1);
  const preview = render();
  assert.match(preview, /directory-filter:1" aria-pressed="true"/);
  assert.match(preview, /does not change access permissions/);
  assert.match(preview, /directory-view:1/);
  assert.doesNotMatch(preview, /directory-assign|directory-new|Client B|Client C|Unassigned/);
  assert.equal(preview.match(/<details open>/g).length, 1);
  action('view',1);
  assert.match(dialog.innerHTML, /Client A[\s\S]*Therapist A/);
  assert.doesNotMatch(dialog.innerHTML, /type="submit"/);
  action('close');
  assert.equal(dialog.open, false);
  action('filter','all');
  assert.equal(render(), all);
  assert.deepEqual(data, before);
  assert.deepEqual(audit, []);
});

test('Changing or clearing assignments leaves visits intact and rejects stale forms', () => {
  const {data, dialog, submit, action, render, audit} = open();
  const visits = structuredClone(data.visits);
  action('assign',1);
  assert.match(dialog.innerHTML, /option value="1" selected/);
  assert.match(submit({proId:'99'}), /available therapist/);
  assert.equal(dialog.open, true);
  assert.equal(submit({proId:'2'}), '');
  assert.equal(data.clients[0].proId, 2);
  assert.match(render(), /Therapist B <span>2 clients/);
  assert.match(render(), /No clients in this group/);
  action('assign',1);
  assert.equal(submit({proId:''}), '');
  assert.equal(data.clients[0].proId, null);
  assert.match(render(), /Unassigned <span>2 clients/);
  action('assign',1);
  data.clients[0].proId = 1;
  assert.match(submit({proId:'2'}), /assignment changed/);
  assert.equal(data.clients[0].proId, 1);
  assert.equal(audit.length, 2);
  assert.deepEqual(data.visits, visits);
});

const fictional = {'reg-name':'Demo Client Q', proId:'', fictional:'on'};

test('Registration form covers every shared field, computes BMI live and saves an escaped record', () => {
  const {action, form, dialog, submit, model, data, audit, render} = open();
  action('filter',1);
  action('new');
  assert.match(render(), /directory-filter:all" aria-pressed="true"/);
  for (const [key] of model.fields) assert.ok(dialog.innerHTML.includes('name="reg-' + key + '"'), key);
  assert.match(dialog.innerHTML, /name="reg-date"[^>]+value="2026-12-15"/);
  assert.match(dialog.innerHTML, /name="reg-name"[^>]+required/);
  assert.match(dialog.innerHTML, /name="fictional" required/);
  assert.match(dialog.innerHTML, /name="reg-phone"[^>]+pattern="000\[0-9\]\{8\}"/);
  form.elements = {'reg-bmi':{}, 'reg-height':{value:'160'}, 'reg-weight':{value:'60'}};
  form.oninput();
  assert.equal(form.elements['reg-bmi'].value, '23.4');
  form.elements['reg-height'].value = '';
  form.oninput();
  assert.match(form.elements['reg-bmi'].value, /height and weight/);
  const registration = {date:'2026-12-01', source:'Maternity ward', name:'Demo Client Q', age:'23',
    address:'<script>sample', phone:'00000000001', occupation:'<img src=x>', education:'College diploma',
    marriage:'Married', weight:'60', height:'160', pregnancies:'1', births:'0'};
  const values = Object.fromEntries(Object.entries(registration).map(([key, value]) => ['reg-' + key, value]));
  assert.equal(submit({...fictional, ...values, proId:'1', 'reg-bmi':'999'}), '');
  assert.equal(dialog.open, false);
  assert.deepEqual(data.clients.at(-1), {
    id:6, display:registration.name, source:registration.source, proId:1, registration:{...registration,bmi:'23.4'},
  });
  assert.doesNotMatch(audit[0], /Demo Client Q|00000000001/);
  assert.match(render(), /directory-view:6/);
  action('view',6);
  assert.match(dialog.innerHTML, /23\.4/);
  assert.match(dialog.innerHTML, /00000000001/);
  assert.match(dialog.innerHTML, /&lt;script>/);
  assert.doesNotMatch(dialog.innerHTML, /<img|<script>/);
});

test('Invalid entries stay open without partial writes. Minimal fictional entries use defaults', () => {
  const {action, submit, dialog, data, audit} = open();
  action('new');
  for (const [fields, reason] of [
    [{'reg-name': 'Demo Client Q', proId:''}, /Confirm/],
    [{...fictional,'reg-name':'   '}, /fictional client name/],
    [{...fictional,'reg-phone':'99999999999'}, /000/],
    [{...fictional,'reg-phone':'0004'}, /11-digit/],
    [{...fictional,'reg-pregnancies':'0','reg-births':'1'}, /Births cannot exceed/],
    [{...fictional,'reg-source':'unexpected'}, /Acquisition channel/],
    [{...fictional,'reg-date':'2026-12-16'}, /Registration date/],
    [{...fictional,'reg-date':'2026-02-30'}, /Registration date/],
    [{...fictional,'reg-age':'23.5'}, /Age/],
    [{...fictional,'reg-weight':'-3'}, /Weight/],
    [{...fictional,proId:'999'}, /therapist/],
  ]) {
    assert.match(submit(fields), reason);
    assert.equal(data.clients.length, 3);
    assert.equal(dialog.open, true);
    assert.equal(audit.length, 0);
  }
  assert.equal(submit(fictional), '');
  assert.equal(data.clients.at(-1).proId, null);
  assert.equal(data.clients.at(-1).source, 'Unknown');
  assert.equal(data.clients.at(-1).registration.date, data.today);
});
