import assert from 'node:assert/strict';
import { workbench } from '../english/build.mjs';
import test from 'node:test';
import vm from 'node:vm';

const html = await workbench();
const code = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function open(storage = new Map()) {
  const dialog = { open: false, showModal() { this.open = true; }, close() { this.open = false; } };
  const elements = new Map([['dialog', dialog]]);
  const location = { hash: '' };
  const document = {
    addEventListener() {},
    querySelector: () => ({ classList: { toggle() {} } }),
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, {});
      return elements.get(id);
    },
  };
  const runtime = vm.createContext({
    document, location,
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    window: { addEventListener() {} },
    FormData: class {},
    setTimeout() {},
    clearTimeout() {},
  });
  const run = source => vm.runInContext(source, runtime);
  run(code);
  return { run, location, document, elements, dialog };
}

test('the English workbench is self-contained and renders all modules and tabs in English', () => {
  assert.match(html, /lang="en-GB"/);
  assert.doesNotMatch(html, /\p{Script=Han}|<script[^>]+src=|<link[^>]+stylesheet/u);
  const { run, elements, location } = open();
  const ids = run('nodes.map(node => node.id)');
  assert.equal(ids.length, 56);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(run('Object.keys(modules).length'), 55);
  let visitedTabs = 0;
  for (const id of ids) {
    location.hash = '#' + encodeURIComponent(id);
    run('loadRoute()');
    assert.equal(run('active.id'), id);
    assert.match(elements.get('main').innerHTML, /<h1>/);
    if (id === '1:Workbench') continue;
    const tabs = run('Object.keys(modules[active.id].views || {})');
    visitedTabs += tabs.length;
    for (const tab of tabs.length ? tabs : ['']) {
      run('selectedTab = ' + JSON.stringify(tab) + '; render()');
      assert.ok(run(`(() => {
        const spec = moduleView();
        const labels = (spec.fields || []).map(labelOf);
        return new Set(labels).size === labels.length && (spec.filters || []).every(filter => labels.includes(filter));
      })()`), id + ' / ' + tab);
    }
  }
  assert.equal(visitedTabs, 78);
});

test('appointment actions preserve status and use separate browser storage', async () => {
  const original = JSON.stringify({ profile: '中文管理员', records: { '0:项目预约': [{ id: 'original' }] } });
  const storage = new Map([['jinluo-preview-v1', original]]);
  const { run, location, document, elements, dialog } = open(storage);
  assert.equal(document.title, 'Workbench - rui');
  assert.match(elements.get('toolbar').innerHTML, /Demo Administrator/);
  run('action("pending-appointments")');
  location.hash = '#' + location.hash;
  run('loadRoute()');
  assert.match(elements.get('main').innerHTML, /module-appointment-status:Booked" aria-pressed="true"/);
  assert.match(elements.get('main').innerHTML, /Demo Client A/);
  assert.doesNotMatch(elements.get('main').innerHTML, /Demo Client B/);
  assert.deepEqual(Array.from(run('window.RUI_APPOINTMENT_PROJECTS')), [
    'Electrical Stimulation', 'Magnetic Stimulation', 'Manual Therapy', 'Rectus Abdominis 1', 'Rectus Abdominis 2',
    'Comprehensive Postnatal Rehabilitation', 'Pelvic Alignment', 'Manual Lymphatic Drainage',
  ]);
  run('action("module-cancel-booking:sample-0")');
  assert.match(dialog.innerHTML, /Cancel the appointment for Demo Client A\?/);
  await elements.get('modal-form').onsubmit({
    preventDefault() {},
    currentTarget: { isConnected: true, querySelector: () => ({ disabled: false }) },
  });
  assert.equal(storage.get('jinluo-preview-v1'), original);
  assert.equal(open(storage).run('currentRecords("0:Appointments", "")[0].Status'), 'Cancelled');
});

test('English CSV fields, stock updates and percentage validation use the translated labels', () => {
  const { run } = open();
  const stock = 'moduleView("0:Stock Receipts", "")';
  const csv = 'SKU,Warehouse/Branch,Quantity\nG-101,Demo Nantang Branch,2';
  assert.equal(run(`csvRecords(${stock}, ${JSON.stringify(csv)})[0].Quantity`), 2);
  assert.equal(run(`changeStock(${stock}, csvRecords(${stock}, ${JSON.stringify(csv)})[0])`), '');
  assert.equal(run('currentRecords("0:Inventory", "").find(row => row.SKU === "G-101")["Stock Quantity"]'), 39);
  assert.match(run('control(["Commission Rate (%)", "number"], 12)'), /min="0" max="100"/);
});

test('clinic routes share demo data with booking and client lists and preserve existing storage',()=>{
  const old=JSON.stringify({notices:0,profile:'Offline User',records:{'0:Inventory':[{id:'saved-item'}]}});
  const storage=new Map([['rui-english-demo-v1',old]]);
  const page=open(storage);
  assert.equal(page.run('routes.size'),61);
  assert.equal(page.run('state.profile'),'Offline User');
  for(const key of ['visits','resources','directory','reports','library']){
    page.location.hash='#'+encodeURIComponent(page.run('clinicRoute('+JSON.stringify(key)+')'));
    page.run('loadRoute()');
    assert.equal(page.run('active.clinic'),key);
    assert.match(page.elements.get('main').innerHTML,/Fictional data only|Use fictional data only/);
  }
  assert.equal(storage.get('rui-english-demo-v1'),old);
  page.run("clinicUpdate(d=>{d.clients[0].source='RedNote';d.visibility.song=false},'Demo change')");
  const reloaded=open(storage);
  assert.equal(reloaded.run("clinicData().visits.find(v=>v.uid===1).source"),"RedNote");
  assert.equal(reloaded.run("currentRecords('0:Clients','').find(c=>c.id==='ops-client-1')['Acquisition Channel']"),'RedNote');
  assert.equal(reloaded.run("currentRecords('0:Appointments','').filter(c=>c.id.startsWith('ops-visit-')).length"),8);
  assert.equal(reloaded.run('clinicData().visibility.song'),false);
  assert.equal(reloaded.run("rows('0:Inventory')[0].id"),'saved-item');
  assert.equal(storage.size,1);
  const otherTab=open(storage);
  reloaded.run("clinicUpdate(d=>{d.visibility.song=true},'Newer edit')");
  const newer=storage.get('rui-english-demo-v1');
  assert.throws(()=>page.run("clinicUpdate(d=>{d.visibility.song=false},'Stale edit')"),/refresh/i);
  assert.throws(()=>otherTab.run("clinicUpdate(d=>{d.clients=[]},'Stale edit')"),/refresh/i);
  assert.equal(storage.get('rui-english-demo-v1'),newer);
  assert.equal(open(storage).run("clinicData().visibility.song"),true);
  assert.equal(open(storage).run("clinicData().clients.length"),8);
});

test('clinic preview rejects invalid persisted data and cannot write over it',()=>{
  const broken=JSON.stringify({clinic:{visits:[null]}});
  const storage=new Map([['rui-english-demo-v1',broken]]);
  const page=open(storage);
  assert.ok(page.run('storageWarning'));
  assert.throws(()=>page.run("clinicUpdate(d=>{d.daily=[]},'Attempt')"),/preview only/i);
  assert.equal(storage.get('rui-english-demo-v1'),broken);
});

test('the compact English file has no embedded media, remote dependencies or account API',()=>{
  assert.doesNotMatch(html,/data:video|<script type="text\/plain"|fetch\(|XMLHttpRequest|\/rui\/api\/|https?:\/\//);
  assert.equal(open().run("educationCatalogue.filter(x=>x.file).length"),4);
});
