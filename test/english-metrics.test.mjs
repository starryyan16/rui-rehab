import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { reportAssets } from '../english/metrics.mjs';

const { js, css } = await reportAssets();
const date = '2026-12-01', assessment = 'Rehabilitation Assessment';
const visit = {
  uid: 1, therapist: 1, date, arrived: date, time: '09:00', project: assessment,
  channel: 'Booking', status: 'Arrived', source: 'Referral',
};
const sample = () => ({
  today: date, projects: [assessment, 'Exercise'],
  workers: [{ id: 1, display: 'Demo A' }, { id: 2, display: 'Demo B' }],
  visits: [visit, { ...visit, time: '09:30', project: 'Exercise', channel: 'Walk-in' },
    { ...visit, uid: 2, therapist: 2, source: '=1+1', status: 'Cancelled', arrived: null },
    { ...visit, uid: 3, date: '2026-11-01', arrived: '2026-11-01' }],
  daily: [],
});
const h = value => String(value ?? '').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const { compute, tables, csv, saveDaily } = runInNewContext(js + '\nenglishReports', { h });

test('English report assets are offline, have a local dialog and render all four views', async () => {
  assert.doesNotMatch(js + css, /[\p{Script=Han}]|<\/script|https?:\/\/|fetch\(/u);
  const data = sample();
  data.workers[0].display = '<img src=x>';
  const events = {}, board = {}, link = {};
  let file;
  const render = runInNewContext(js + '\nclinicReports', {
    h, clinicData: () => data, document: {
      addEventListener: (key, fn) => { events[key] = fn; },
      querySelector: selector => selector === '.rm-root .rm-board' ? board : null,
      createElement: () => ({ click() { link.name = this.download; } }),
    }, Blob, URL: { createObjectURL: blob => { file = blob; } }, setTimeout() {},
  });
  const initial = render();
  assert.match(initial, /<h2>Reports<\/h2>/);
  assert.match(initial, /MoM \+100\.0%/);
  assert.match(initial, /<dialog id="rm-editor"/);
  assert.doesNotMatch(initial, /<img src=x>/);
  const tab = key => events.click({ target: { closest: () => ({
    hasAttribute: () => false, dataset: { mTab: key },
  }) } });
  const filter = (key, value) => events.change({ target: {
    value, dataset: { mFilter: key }, validity: { valid: true },
  } });
  for (const key of ['personal', 'monthly', 'clinic', 'flow']) {
    tab(key);
    assert.match(board.outerHTML, new RegExp(`data-m-tab="${key}" aria-pressed="true"`));
    assert.doesNotMatch(board.outerHTML, /NaN|Infinity|undefined/);
    assert.equal(board.outerHTML.includes('data-action="reports-edit"'), key !== 'flow');
  }
  filter('worker', '2');
  filter('source', '=1+1');
  assert.match(board.outerHTML, /value="2" selected/);
  events.click({ target: { closest: () => ({ hasAttribute: () => true }) } });
  assert.match(link.name, /2026-12-Service flow\.csv/);
  const exported = await file.text();
  assert.match(exported, /"'=1\+1"/);
  assert.doesNotMatch(exported, /"Referral"/);
  tab('monthly');
  assert.doesNotMatch(board.outerHTML, /reports-edit/);
  tab('clinic');
  assert.match(board.outerHTML, /reports-edit/);
});

test('Bookings, walk-ins, transitions and month-over-month change use actual arrivals', () => {
  const data = sample(), report = compute(data);
  assert.equal(report.now.total, 2);
  assert.equal(report.before.total, 1);
  assert.equal(report.byProject[0].booked, 2);
  assert.equal(report.byProject[0].canceled, 1);
  assert.equal(report.byProject[1].walkin, 1);
  assert.equal(report.transitions[0].to, 'Exercise');
  assert.equal(compute(data, { worker: 2 }).now.total, 0);
  assert.match(csv(tables(report, 'flow')), /"50.0%"/);
  assert.equal(tables(report, 'flow').at(-1).rows[0].at(-1), '0.0%');
});

test('Daily workload uses the higher per-service figure and safe service keys', () => {
  const data = sample();
  data.visits.push({ ...visit, project: 'constructor' }, { ...visit, project: '__proto__' });
  const row = { date, worker: 1, counts: { New: 2, Exercise: 1, 'Other services': 3 }, rev: 0 };
  saveDaily(data, row);
  assert.throws(() => saveDaily(data, row), /changed/);
  const r = compute(data);
  assert.equal(r.now.total, 8);
  assert.equal(r.now.rows[0].items.constructor, 1);
  assert.equal(r.now.rows[0].items.__proto__, 1);
  assert.equal(compute(data, { source: 'Referral' }).now.total, 4);
  assert.equal(tables(r, 'monthly')[0].foot[4], 2);
  assert.equal(tables(r, 'personal')[0].foot[6], 4);
  assert.doesNotMatch(csv(tables(r, 'personal')), /NaN|Infinity|function Object/);
  saveDaily(data, { ...row, counts: {}, rev: 1 });
  assert.equal(data.daily.length, 1);
  assert.equal(compute(data).now.total, 4);
  assert.throws(() => saveDaily(data, { ...row, rev: 1 }), /changed/);
});

test('Clinic counts distinguish zero and missing data, validate denominators and stay independent', () => {
  const data = sample(), row = { date, worker: 0, counts: { fresh: 4, weak: 0, treated: 1 }, rev: 0 };
  for (const invalid of [{ date: '2026-12-02' }, { date: '2026-02-29' }, { worker: 9 },
    { counts: {} }, { counts: { fresh: 5, weak: 6 } }, { counts: { treated: 1 } },
    { counts: { births: -1 } }, { counts: { births: 2.5 } }, { counts: { fresh: 1000000 } },
    { counts: { constructor: 1 } }, { worker: 1, counts: { fresh: 3 } }]) {
    assert.throws(() => saveDaily(data, { ...row, ...invalid }));
  }
  saveDaily(data, row);
  saveDaily(data, { ...row, date: '2026-11-01', counts: { fresh: 2, weak: 1 } });
  const result = compute(data);
  const [clinic, comparison] = tables(result, 'clinic');
  assert.equal(result.now.total, 2);
  assert.equal(clinic.foot[2], 0);
  assert.equal(clinic.foot[4], '25.0%');
  assert.equal(clinic.foot[5], null);
  assert.equal(comparison.rows[0].at(-1), '+100.0%');
  assert.equal(comparison.rows[2].at(-1), '—');
  data.today = '2026-12-02';
  assert.equal(tables(compute(data), 'clinic')[1].rows[0].at(-1), '—');
});
