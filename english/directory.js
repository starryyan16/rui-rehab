const directoryRegistration = (() => {
  const sources = ["Unknown","Outpatient referral","Maternity ward","Health check","Postnatal centre","Friends and family","Client referral","WeChat","RedNote","Douyin","Walk-in","Other"];
  const fields = [
    ["date","Registration date","date"],["source","Acquisition channel",sources],
    ["name","Client name (fictional)",40],["age","Age (years)","number",0,150],
    ["address","Address (fictional)",100],["phone","Phone (fictional)","tel"],
    ["occupation","Occupation",40],["education","Education",["Unspecified","Lower secondary or below","Upper secondary or vocational","College diploma","Bachelor’s degree","Postgraduate","Other"]],
    ["marriage","Marital status",["Unspecified","Single","Married","Other"]],["weight","Weight (kg)","number",0.1,999,0.1],
    ["height","Height (cm)","number",1,300,0.1],["bmi","BMI (calculated)","output"],
    ["pregnancies","Pregnancies","number",0,99],["births","Births","number",0,99]
  ];
  function bmi(w,h){
    const result=Number(w)/(Number(h)/100)**2;
    return Number.isFinite(result)&&result>0?result.toFixed(1):"";
  }
  function normalize(values,today){
    if(!values||typeof values!=="object"||Array.isArray(values))throw Error("Check the registration details.");
    const result={};
    for(const [key,label,kind,min,max,step=1] of fields){
      if(kind==="output")continue;
      let v=values[key]??"";
      const fail=()=>{throw Error("Check the value for "+label+".")};
      if(typeof v!=="string"||v.length>120||/[\u0000-\u001f]/.test(v))fail();
      v=v.trim();
      if(kind==="date"){
        v=v||today;
        if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||
          new Date(v).toISOString().slice(0,10)!==v||v>today)fail();
      }else if(Array.isArray(kind)){
        v=v||kind[0];if(!kind.includes(v))fail();
      }else if(kind==="tel"&&v&&!/^000\d{8}$/.test(v)){
        throw Error("Use an 11-digit fictional phone number starting with 000.");
      }else if(kind==="number"&&v){
        if(!/^\d{1,3}(\.\d)?$/.test(v)||Number(v)<min||Number(v)>max||(step===1&&!Number.isInteger(Number(v))))fail();
        v=String(Number(v));
      }else if(typeof kind==="number"&&v.length>kind)fail();
      if(v)result[key]=v;
    }
    if(result.pregnancies&&result.births&&Number(result.births)>Number(result.pregnancies))throw Error("Births cannot exceed pregnancies.");
    const index=bmi(result.weight,result.height);
    if(index)result.bmi=index;
    return result;
  }
  function read(form,today){
    return normalize(Object.fromEntries(fields.map(([key])=>[key,form.get("reg-"+key)])),today);
  }
  return {sources, fields, bmi, normalize, read};
})();
"use strict";

const {clinicDirectory, clinicDirectoryAction} = (() => {
  const {fields, bmi, read} = directoryRegistration;
  let filter = 'all';

  function clientRow(client, preview) {
    const button = (action, text) => `<button type="button" class="btn"
      data-action="directory-${action}:${h(client.id)}" aria-label="${text} for ${h(client.display)}">${text}</button>`;
    return `<li>
      <div><strong>${h(client.display)}</strong> <small>#${h(client.id)}</small></div>
      <small>Source · ${h(client.source || 'Unknown')}</small>
      <div class="directory-actions">${button('view','View registration')}
        ${preview ? '' : button('assign','Change therapist')}</div>
    </li>`;
  }

  function branch(group, preview) {
    const count = group.clients.length;
    return `<details open>
      <summary>${h(group.display)} <span>${count} ${count === 1 ? 'client' : 'clients'}</span></summary>
      ${count ? `<ul>${group.clients.map(c => clientRow(c, preview)).join('')}</ul>` :
        '<p>No clients in this group.</p>'}
    </details>`;
  }

  function clinicDirectory() {
    const {workers, clients} = clinicData();
    const groups = new Map(workers.map(w => [String(w.id), {display:w.display, clients:[]}]));
    const unassigned = {display:'Unassigned', clients:[]};
    for (const client of clients) (groups.get(String(client.proId)) || unassigned).clients.push(client);
    if (!groups.has(filter)) filter = 'all';
    const preview = filter !== 'all';
    const visible = preview ? [groups.get(filter)] : [...groups.values(), unassigned];
    const choice = (key, name) => `<button type="button" class="btn"
      data-action="directory-filter:${h(key)}" aria-pressed="${filter === key}">${h(name)}</button>`;
    return `<article class="module-page directory">
      <header class="module-heading">
        <h1>Clients &amp; teams</h1>
        ${preview ? '' : '<button type="button" class="btn primary" data-action="directory-new">Register new client</button>'}
      </header>
      <section class="module-data">
        <div class="directory-filters">
          <h2>Therapist assignments</h2>
          <div class="module-schedule" role="group" aria-label="Filter by therapist">
            ${choice('all','All teams')}${workers.map(w => choice(String(w.id),w.display)).join('')}
          </div>
          <p>${preview ? 'Preview only. Choose All teams to register clients or change assignments.' :
            'Select a therapist to preview their client list.'} Filtering does not change access permissions.</p>
        </div>
        ${visible.map(group => branch(group, preview)).join('')}
      </section>
      <dialog id="directory-dialog" aria-labelledby="directory-title"></dialog>
    </article>`;
  }

  function details(client, workers) {
    const values = {...client.registration, name:client.display, source:client.source};
    const therapist = workers.find(w => w.id === client.proId)?.display || 'Unassigned';
    const rows = fields.filter(([key]) => values[key]).map(([key, label]) =>
      `<div><dt>${h(label)}</dt><dd>${h(values[key])}</dd></div>`);
    return `<dl class="module-detail">${rows.join('')}
      <div><dt>Assigned therapist</dt><dd>${h(therapist)}</dd></div>
    </dl>${client.registration ? '' : '<p>No additional registration details were entered.</p>'}`;
  }

  function assignment(workers, id) {
    return `<label class="module-field">Assigned therapist
      <select class="control" name="proId">
        <option value="">Unassigned</option>
        ${workers.map(w => `<option value="${h(w.id)}"${w.id === id ? ' selected' : ''}>${h(w.display)}</option>`).join('')}
      </select></label>`;
  }

  const bmiHint = 'Enter height and weight';
  function registrationForm({today, workers}) {
    const inputs = {};
    for (const [key, label, kind, min, max, step=1] of fields) {
      const attrs = `class="control" name="reg-${key}"`;
      let control;
      if (Array.isArray(kind)) {
        control = `<select ${attrs}>${kind.map(o => `<option>${h(o)}</option>`).join('')}</select>`;
      } else if (kind === 'output') {
        control = `<output ${attrs} aria-live="polite">${bmiHint}</output>`;
      } else {
        const limits = kind === 'date' ? `required value="${h(today)}" max="${h(today)}"` :
          kind === 'number' ? `min="${min}" max="${max}" step="${step}"` :
          kind === 'tel' ? 'maxlength="11" pattern="000[0-9]{8}" placeholder="00000000001"' :
          `maxlength="${kind}"`;
        const name = key === 'name' ? 'required autofocus placeholder="Demo Client Q"' : '';
        control = `<input ${attrs} type="${typeof kind === 'number' ? 'text' : kind}" ${limits} ${name}>`;
      }
      inputs[key] = `<label class="module-field"><span>${h(label)}</span>${control}</label>`;
    }
    return `<p>Use fictional details only. Leave optional fields blank if unknown.</p>
      <div class="module-form-grid">
        ${inputs.name}${inputs.date}${inputs.source}${assignment(workers)}
      </div>
      <h3>Optional details</h3>
      <p>Use an 11-digit fictional phone number starting with 000.</p>
      <div class="module-form-grid">
        ${inputs.address}${inputs.phone}${inputs.age}${inputs.occupation}
        ${inputs.education}${inputs.marriage}${inputs.height}${inputs.weight}
        ${inputs.bmi}${inputs.pregnancies}${inputs.births}
      </div>
      <label class="directory-confirm"><input type="checkbox" name="fictional" required>
        I confirm that all details are fictional.</label>`;
  }

  function save(data, client) {
    clinicUpdate(draft => {
      const selected = data.get('proId');
      const proId = selected === '' ? null : draft.workers.find(w => String(w.id) === selected)?.id;
      if (proId === undefined) throw Error('Choose an available therapist or Unassigned.');
      if (client) {
        const current = draft.clients.find(c => c.id === client.id);
        if (!current || current.proId !== client.proId) throw Error('The assignment changed. Reopen the client to review it.');
        current.proId = proId;
        return;
      }
      if (!data.has('fictional')) throw Error('Confirm that all details are fictional.');
      const registration = read(data, draft.today);
      if (!registration.name) throw Error('Enter a fictional client name.');
      const id = draft.clients.reduce((max, c) => Math.max(max, c.id), 0) + 1;
      draft.clients.push({id, display:registration.name, source:registration.source, proId, registration});
    }, client ? 'Updated a client assignment' : 'Registered a fictional client');
  }

  function show(code, client, data) {
    const dialog = $('directory-dialog');
    const view = code === 'directory-view';
    const title = view ? 'Registration' : client ? 'Change therapist' : 'Register new client';
    const body = view ? details(client, data.workers) : client ?
      `<p><strong>${h(client.display)}</strong></p>${assignment(data.workers, client.proId)}
        <p>Existing appointments keep their current therapist.</p>` : registrationForm(data);
    dialog.innerHTML = `<form id="directory-form" autocomplete="off">
      <div class="dialog-title" id="directory-title">${title}${client ? ' · #' + h(client.id) : ''}</div>
      <div class="dialog-body">${body}</div>
      <p class="module-error" role="alert" id="directory-error" tabindex="-1"></p>
      <div class="dialog-footer">
        <button type="button" class="btn" data-action="directory-close">${view ? 'Close' : 'Cancel'}</button>
        ${view ? '' : `<button type="submit" class="btn primary">${client ? 'Save assignment' : 'Register client'}</button>`}
      </div></form>`;
    const form = $('directory-form');
    if (!client) form.oninput = () => {
      const els = form.elements;
      els['reg-bmi'].value = bmi(els['reg-weight'].value, els['reg-height'].value) || bmiHint;
    };
    form.onsubmit = event => {
      event.preventDefault();
      if (view || !dialog.open) return;
      try {
        save(new FormData(form), client);
      } catch (error) {
        const alert = $('directory-error');
        alert.textContent = error.message;
        alert.focus();
        return;
      }
      dialog.close();
      clinicRender();
      notify(client ? 'Assignment saved.' : 'Client registered.');
    };
    dialog.showModal();
  }

  function clinicDirectoryAction(code, arg) {
    if (code === 'directory-close') return $('directory-dialog').close();
    const data = clinicData();
    if (code === 'directory-filter') {
      if (arg !== 'all' && !data.workers.some(w => String(w.id) === arg)) return;
      filter = arg;
      clinicRender();
      document.querySelector('.directory [aria-pressed="true"]')?.focus?.({preventScroll:true});
      return;
    }
    if (code === 'directory-new') {
      // The Clients page can launch registration after a team preview.
      if (filter !== 'all') {
        filter = 'all';
        clinicRender();
      }
      return show(code, null, data);
    }
    if (code !== 'directory-view' && code !== 'directory-assign') return;
    const client = data.clients.find(c => String(c.id) === arg);
    if (!client || (filter !== 'all' && (code === 'directory-assign' || String(client.proId) !== filter))) return;
    show(code, client, data);
  }

  return {clinicDirectory, clinicDirectoryAction};
})();
