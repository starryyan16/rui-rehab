"use strict";

// The form preview and the write transaction check the same half-hour slots.
const visitSchedule = (() => {
  const times = ['09:00','09:30','10:00','10:30','11:00','11:30','13:30',
    '14:00','14:30','15:00','15:30','16:00','16:30','17:00'];
  const machines = ['Electrical Stimulation','Magnetic Stimulation','Rectus Abdominis 1','Rectus Abdominis 2'];
  const bucket = time => time.slice(0,3) + (time.slice(3) < '30' ? '00' : '30');
  const halfHour = time => typeof time === 'string' && /^(?:[01]\d|2[0-3]):(?:00|30)$/.test(time);
  const day = date => typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date))
    && new Date(date).toISOString().slice(0,10) === date;
  const count = n => Number.isInteger(n) && n >= 0 && n <= 999;
  const staff = d => d.workers.filter(worker => d.resources.therapists.includes(worker.id));

  function configure(d, {revision,rooms,machines,therapists,peaks}) {
    if (revision !== d.resources.revision) throw Error('Resources changed. Refresh the page before saving.');
    if (!count(rooms) || !count(machines)) throw Error('Enter whole numbers from 0 to 999 for rooms and machines.');
    if (!Array.isArray(therapists) || new Set(therapists).size !== therapists.length || therapists.some(id => !d.workers.some(w => w.id === id)))
      throw Error('Select each available therapist only once.');
    if (!Array.isArray(peaks) || peaks.length > 30) throw Error('You can set up to 30 peak periods.');
    peaks = peaks.map(p => ({date:'', ...p}));
    for (const [i, p] of peaks.entries()) {
      if ((p.date !== '' && !day(p.date)) || !halfHour(p.start) || !halfHour(p.end) || p.start >= p.end)
        throw Error('Check period ' + (i + 1) + '. Use whole or half hours with the start before the end.');
      if (!count(p.rooms) || p.rooms < 1 || p.rooms > rooms)
        throw Error('Reserve at least one room and stay within the total number of rooms.');
      if (peaks.slice(0, i).some(q => (!p.date || !q.date || p.date === q.date) && p.start < q.end && q.start < p.end))
        throw Error('Peak periods overlap. Daily periods also apply on specific dates.');
    }
    d.resources = {revision: revision + 1, rooms, machines, therapists, peaks};
  }

  function availability(d, {uid,date,time,project,therapist,id}, walkin = false) {
    const slot = bucket(time);
    const visits = d.visits.filter(v => v.id !== id && v.date === date && bucket(v.time) === slot && v.status !== 'Cancelled');
    if (visits.some(v => v.uid === uid)) return {error:'Client already booked'};
    // A pending request only prevents another booking by the same client.
    const held = visits.filter(v => v.status === 'Confirmed' || v.status === 'Arrived');
    const r = d.resources;
    const peak = r.peaks.find(p => (!p.date || p.date === date) && p.start <= slot && slot < p.end);
    if (held.length >= r.rooms) return {error:'No rooms available'};
    if (!walkin && peak && held.filter(v => v.channel === 'Booking').length >= r.rooms - peak.rooms)
      return {error:'Walk-ins only'};
    const team = staff(d);
    const free = team.filter(w => !held.some(v => v.therapist === w.id));
    if (team.length <= held.length || !free.length) return {error:'No therapists available'};
    if (machines.includes(project) && held.filter(v => machines.includes(v.project)).length >= r.machines)
      return {error:'No machines available'};
    if (therapist != null && !free.some(w => w.id === therapist)) return {error:'Therapist unavailable'};
    return {assigned: therapist ?? free[0].id};
  }

  function create(d, {uid,date,items}, walkin = false) {
    const client = d.clients.find(c => c.id === uid);
    if (!client) throw Error('Select a client.');
    if (!day(date)) throw Error('Choose a valid date.');
    if (!Array.isArray(items) || !items.length || (walkin && items.length !== 1)) throw Error('Choose a service.');
    let next = d.visits.reduce((max,v) => Math.max(max,v.id), 0);
    const services = new Set(), used = new Set();
    const rows = items.map(({project,time,therapist = null}) => {
      if (!d.projects.includes(project) || services.has(project)) throw Error('Choose each service only once.');
      if (used.has(time)) throw Error('Choose a different time for each service.');
      services.add(project);
      used.add(time);
      if (walkin) {
        if (date !== d.today || !halfHour(time) || time > d.now)
          throw Error('Choose a 30-minute slot that has already started today.');
      } else if (!times.includes(time) || date < d.today || (date === d.today && time <= d.now)) {
        throw Error('Choose a future slot for ' + project + '.');
      }
      const choice = availability(d, {uid,date,time,project,therapist}, walkin);
      if (choice.error) throw Error(project + ' at ' + time + '. ' + choice.error + '. Choose another slot or therapist.');
      return {id:++next, uid, date, time, project, therapist:walkin ? choice.assigned : therapist,
        channel:walkin ? 'Walk-in' : 'Booking', status:walkin ? 'Arrived' : 'Pending',
        arrived:walkin ? date : null, source:client.source};
    });
    d.visits.push(...rows);
  }

  function change(d, id, target) {
    const v = d.visits.find(row => row.id === id);
    if (target === 'Confirmed' && v?.status === 'Pending') {
      if (v.date < d.today || (v.date === d.today && v.time <= d.now))
        throw Error('This slot has passed. Cancel the request and book again or record a walk-in.');
      const choice = availability(d,v);
      if (choice.error) throw Error(choice.error + '. Check availability before confirming.');
      v.therapist = choice.assigned;
    } else if (target === 'Arrived' && v?.status === 'Confirmed') {
      if (v.date > d.today) throw Error('You can record arrival on or after the appointment date.');
      v.arrived = d.today;
    } else if (target !== 'Cancelled' || !['Pending','Confirmed'].includes(v?.status)) {
      throw Error('This appointment has changed. Refresh the list and try again.');
    }
    v.status = target;
  }

  return {times, machines, bucket, staff, availability, create, change, configure};
})();

const {clinicVisits, clinicResources, clinicVisitAction} = (() => {
  const schedule = visitSchedule;
  const filters = ['All', 'Pending', 'Confirmed', 'Arrived', 'Cancelled'];
  let filter = 'All', peakId = 0;
  const button = (action, label, primary = false) =>
    `<button class="btn${primary ? ' primary' : ''}" type="button" data-action="${h(action)}">${h(label)}</button>`;
  const submit = label => `<button class="btn primary" type="submit">${h(label)}</button>`;
  const field = (label, control) => `<label class="module-field"><span>${h(label)}</span>${control}</label>`;
  const option = (value, label, disabled = false) =>
    `<option value="${h(value)}"${disabled ? ' disabled' : ''}>${h(label)}</option>`;
  const people = list => list.map(p => option(p.id, p.display + ' · ' + p.id)).join('');
  const person = (list, id) => list.find(p => p.id === id)?.display || '#' + id;
  const error = '<p class="module-error" role="alert" tabindex="-1"></p>';
  const tomorrow = date => new Date(Date.parse(date) + 86400000).toISOString().slice(0,10);

  function visitRow(d, v) {
    const pending = v.status === 'Pending', confirmed = v.status === 'Confirmed';
    const therapist = v.therapist == null ? 'Any therapist' : person(d.workers, v.therapist);
    return `<li class="visits-row" data-visit-id="${h(v.id)}">
      <time datetime="${h(v.date + 'T' + v.time)}"><b>${h(v.time)}</b><span>${h(v.date)}</span></time>
      <div><strong>${h(person(d.clients,v.uid))}</strong><span>${h(v.project)}</span></div>
      <div><span>${h(therapist)}</span><span>${h(v.channel)}</span></div>
      <div><span class="module-status" data-status="${h(v.status)}">${h(v.status)}</span>
        ${v.arrived && v.arrived !== v.date ? `<span>${h(v.arrived)}</span>` : ''}</div>
      <div class="visits-actions">
        ${pending || confirmed ? button('visits-cancel:' + v.id, 'Cancel') : ''}
        ${pending ? button('visits-confirm:' + v.id, 'Confirm', true) : ''}
        ${confirmed && v.date <= d.today ? button('visits-arrive:' + v.id, 'Mark arrived', true) : ''}
      </div></li>`;
  }

  function clinicVisits() {
    const d = clinicData();
    const list = d.visits.filter(v => filter === 'All' || v.status === filter)
      .sort((a,b) => b.date.localeCompare(a.date) || a.time.localeCompare(b.time) || b.id - a.id);
    return `<article class="module-page visits">
      <header class="module-heading visits-head">
        <div><h1>Booking desk</h1><p>${h(d.today)} · ${h(d.now)}</p></div>
        <div class="visits-actions">${button('visits-walkin', 'Record walk-in')}${button('visits-book', 'New booking', true)}</div>
      </header>
      <section class="module-data" aria-label="Appointments">
        <div class="module-data-heading"><div class="module-schedule" role="group" aria-label="Filter by status">
          ${filters.map(label => `<button type="button" class="btn" aria-pressed="${filter === label}"
            data-action="visits-filter:${label}">${label} (${label === 'All' ? d.visits.length : d.visits.filter(v => v.status === label).length})</button>`).join('')}
        </div></div>
        ${list.length ? `<ul class="visits-list">${list.map(v => visitRow(d,v)).join('')}</ul>`
          : `<div class="module-empty">${filter === 'All' ? 'Create a booking or record a walk-in to start the list.' : 'No ' + filter.toLowerCase() + ' appointments.'}</div>`}
      </section>
      <dialog id="visits-dialog" aria-labelledby="visits-title"></dialog>
    </article>`;
  }

  function save(form, mutate, audit, success) {
    try {
      clinicUpdate(mutate, audit);
    } catch (e) {
      const warning = form.querySelector('.module-error');
      warning.textContent = e.message;
      warning.focus();
      return;
    }
    form.closest('dialog')?.close();
    clinicRender();
    notify(success);
  }

  function dialog(title, body, label, onSave, audit, success) {
    const panel = $('visits-dialog');
    panel.innerHTML = `<form id="visits-form">
      <div class="dialog-title" id="visits-title">${h(title)}</div>
      <div class="dialog-body">${body}</div>${error}
      <div class="dialog-footer">${button('visits-close', 'Back')}${submit(label)}</div>
    </form>`;
    const form = $('visits-form');
    form.onsubmit = e => {
      e.preventDefault();
      const data = new FormData(form);
      save(form, draft => onSave(draft, data), audit, success);
    };
    panel.showModal();
    return form;
  }

  const therapistSelect = d => field('Therapist (optional)', `<select class="control" name="therapist">
    ${option('', 'Any available')}${people(schedule.staff(d))}</select>`);
  const clientSelect = d => field('Client', `<select class="control" name="uid" required>
    ${option('', 'Select a client')}${people(d.clients)}</select>`);

  function booking(d) {
    const date = tomorrow(d.today);
    const services = d.projects.map((project, i) => `<div class="visits-service">
      <label class="visits-choice"><input type="checkbox" name="project" value="${h(project)}"${i ? '' : ' checked'}>
        <span>${h(project)}</span>${schedule.machines.includes(project) ? '<small>Machine</small>' : ''}</label>
      <div class="visits-pair"${i ? ' hidden' : ''}>
        ${field('Start time', '<select class="control" name="time" required></select>')}${therapistSelect(d)}
      </div></div>`).join('');
    const form = dialog('New booking', `
      <div class="visits-pair">${clientSelect(d)}
        ${field('Date', `<input class="control" name="date" type="date" value="${date}" min="${d.today}" required>`)}
      </div>
      <p>Choose a different 30-minute slot for each service. All times are in Beijing time.</p>
      <fieldset><legend>Services</legend>${services}</fieldset>
      <p>Requests stay pending until you confirm them. Only confirmed appointments reserve resources.</p>`,
      'Request booking', (draft, f) => {
        schedule.create(draft, {uid:Number(f.get('uid')),date:f.get('date'),items:chosen()});
        filter = 'All';
      }, 'Requested an appointment', 'Booking submitted for confirmation.');

    const rows = Array.from(form.querySelectorAll('.visits-service'), el => ({
      checkbox:el.querySelector('[name=project]'), pair:el.querySelector('.visits-pair'),
      time:el.querySelector('[name=time]'), therapist:el.querySelector('[name=therapist]')
    }));
    function chosen() {
      return rows.filter(row => row.checkbox.checked).map(row => ({
        project:row.checkbox.value, time:row.time.value, therapist:Number(row.therapist.value) || null
      }));
    }
    function refresh(initial = false) {
      const uid = Number(form.elements.uid.value);
      const date = form.elements.date.value;
      const selected = chosen();
      for (const row of rows) {
        row.pair.hidden = row.time.disabled = row.therapist.disabled = !row.checkbox.checked;
        if (!row.checkbox.checked) { row.time.value = ''; continue; }
        const project = row.checkbox.value, therapist = Number(row.therapist.value) || null;
        const previous = row.time.value;
        const open = [];
        const options = schedule.times.map(time => {
          let reason;
          if (date < d.today || (date === d.today && time <= d.now)) reason = 'Past';
          else if (selected.some(item => item.project !== project && item.time === time)) reason = 'Already selected';
          else reason = schedule.availability(d, {uid,date,time,project,therapist}).error;
          if (!reason) open.push(time);
          return option(time, reason ? time + ' · ' + reason : time, !!reason);
        });
        row.time.innerHTML = option('', open.length ? 'Choose time' : 'No slots available') + options.join('');
        row.time.value = initial ? (open.includes('10:00') ? '10:00' : open[0] || '') :
          (open.includes(previous) ? previous : '');
      }
    }
    form.onchange = () => refresh();
    refresh(true);
  }

  function walkin(d) {
    const slot = schedule.bucket(d.now);
    const form = dialog('Record walk-in', `
      <p>This records an arrival today, ${h(d.today)}. Walk-ins can use reserved rooms.</p>
      ${clientSelect(d)}
      ${field('Service', `<select class="control" name="project">${d.projects.map(p => option(p,p)).join('')}</select>`)}
      <div class="visits-pair">${therapistSelect(d)}
        ${field('Start time (Beijing)', `<input class="control" name="time" type="time" step="1800" min="00:00" max="${slot}" value="${slot}" required>`)}
      </div><p id="visits-availability" role="status"></p>`,
      'Record walk-in', (draft, f) => {
        schedule.create(draft, {uid:Number(f.get('uid')),date:d.today,items:[item(f)]}, true);
        filter = 'All';
      }, 'Recorded a walk-in', 'Walk-in recorded.');
    function item(f) {
      return {time:f.get('time'),project:f.get('project'),therapist:Number(f.get('therapist')) || null};
    }
    function refresh() {
      const f = new FormData(form);
      const choice = schedule.availability(d,{uid:Number(f.get('uid')),date:d.today,...item(f)},true);
      $('visits-availability').textContent = form.elements.time.validity.valid ?
        (choice.error || 'Available for a walk-in.') : 'Select a 30-minute slot that has started today.';
    }
    form.onchange = refresh;
    refresh();
  }

  function updateStatus(d, id, target) {
    const v = d.visits.find(row => row.id === id);
    if (!v) return notify('Appointment unavailable. Refresh the list.');
    const [label, audit, note] = {
      Confirmed:['Confirm booking','Confirmed an appointment',v.therapist == null ?
        'An available therapist will be assigned.' : 'This reserves the room, therapist and any required machine.'],
      Arrived:['Mark arrived','Recorded an arrival','The arrival will be recorded for ' + d.today + '.'],
      Cancelled:['Cancel booking','Cancelled an appointment','The record will stay in the Cancelled list.']
    }[target];
    dialog(label, `<p><strong>${h(person(d.clients,v.uid))}</strong> · ${h(v.project)}</p>
      <p>${h(v.date)} · ${h(v.time)} · ${h(v.therapist == null ? 'Any therapist' : person(d.workers,v.therapist))}</p>
      <p>${h(note)}</p>`, label, draft => schedule.change(draft,id,target), audit, audit + '.');
  }

  function peak({date = '', start = '09:00', end = '12:00', rooms = 1} = {}) {
    const id = ++peakId;
    const time = (name,value) => `<input class="control" type="time" name="${name}" min="00:00" step="1800" required value="${h(value)}">`;
    return `<div class="visits-peak" id="visits-peak-${id}">
      ${field('Date (blank for daily)', `<input class="control" name="peakDate" type="date" value="${h(date)}">`)}
      ${field('From',time('peakStart',start))}${field('Until',time('peakEnd',end))}
      ${field('Rooms',`<input class="control" name="peakRooms" type="number" min="1" max="999" required value="${h(rooms)}">`)}
      ${button('visits-remove-peak:' + id, 'Remove')}</div>`;
  }

  function clinicResources() {
    const {resources:r, workers} = clinicData();
    const counter = (name,value) => `<input class="control" type="number" name="${name}" min="0" max="999" value="${h(value)}" required>`;
    return `<article class="module-page visits">
      <header class="module-heading visits-head">
        <div><h1>Rooms &amp; capacity</h1><p>Each service uses one room and one therapist for 30 minutes.</p></div>
      </header>
      <form id="visits-resources" data-revision="${h(r.revision)}" class="module-view">
        <section class="module-data visits-block">
          <h2>Capacity per slot</h2>
          <div class="visits-pair">${field('Total rooms',counter('rooms',r.rooms))}
            ${field('Total machines',counter('machines',r.machines))}</div>
          <p>${schedule.machines.join(', ').replace(/, ([^,]+)$/, ' and $1')} each use one machine.</p>
          <fieldset><legend>Available therapists</legend>
            <div class="visits-team">${workers.map(w => `<label class="visits-choice">
              <input type="checkbox" name="therapists" value="${h(w.id)}"${r.therapists.includes(w.id) ? ' checked' : ''}>
              ${h(w.display)} · ${h(w.id)}</label>`).join('') || 'No therapists available.'}</div>
          </fieldset>
          <p>Set rooms to zero or clear all therapists to pause bookings and walk-ins. Confirmed visits stay on the schedule.</p>
        </section>
        <section class="module-data visits-block">
          <div class="visits-head"><h2>Rooms reserved for walk-ins</h2>${button('visits-add-peak','Add peak period')}</div>
          <p>Leave the date blank for a daily period. Use whole or half hours. Reservations end at the selected time. Therapists and machines must still be available.</p>
          <div id="visits-peaks">${r.peaks.map(peak).join('')}</div>
        </section>
        ${error}<div class="visits-actions">${submit('Save resources')}</div>
      </form>
    </article>`;
  }

  document.addEventListener('submit', event => {
    const form = event.target;
    if (form.id !== 'visits-resources') return;
    event.preventDefault();
    const f = new FormData(form);
    const peaks = Array.from(form.querySelectorAll('.visits-peak'), row => {
      const key = name => row.querySelector('[name=peak' + name + ']').value;
      return {date:key('Date'),start:key('Start'),end:key('End'),rooms:Number(key('Rooms'))};
    });
    save(form, draft => schedule.configure(draft, {
      revision:Number(form.dataset.revision), rooms:Number(f.get('rooms')), machines:Number(f.get('machines')),
      therapists:f.getAll('therapists').map(Number), peaks
    }), 'Updated booking resources', 'Booking resources saved.');
  });

  function clinicVisitAction(code,arg) {
    switch (code) {
      case 'visits-filter':
        if (!filters.includes(arg)) return;
        filter = arg;
        clinicRender();
        document.querySelector('[data-action="visits-filter:' + arg + '"]')?.focus();
        return;
      case 'visits-book':
      case 'visits-walkin': {
        const data = clinicData();
        if (!data.clients.length) return notify('Add a client first.');
        return code === 'visits-book' ? booking(data) : walkin(data);
      }
      case 'visits-close': return $('visits-dialog').close();
      case 'visits-confirm': return updateStatus(clinicData(), Number(arg), 'Confirmed');
      case 'visits-cancel': return updateStatus(clinicData(), Number(arg), 'Cancelled');
      case 'visits-arrive': return updateStatus(clinicData(), Number(arg), 'Arrived');
      case 'visits-add-peak': {
        const list = $('visits-peaks');
        if (list.children.length >= 30) return notify('You can set up to 30 peak periods.');
        list.insertAdjacentHTML('beforeend',peak());
        list.lastElementChild.querySelector('input').focus();
        return;
      }
      case 'visits-remove-peak': $('visits-peak-' + arg)?.remove(); return;
    }
  }
  return {clinicVisits, clinicResources, clinicVisitAction};
})();
