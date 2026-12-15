const educationCatalogue = [
  .../* VIDEO_METADATA */,
  {id:'visit',type:'Articles',title:'Your first clinic visit',icon:'calendar',text:[
    'Check each service and time in your appointment list. Each service has its own entry.',
    'A pending request still needs confirmation from the front desk. Contact the clinic to arrange a change.',
    'Check in at reception when you arrive. Walk-ins are recorded separately.'
  ]},
  {id:'plan',type:'Articles',title:'Reading your home programme',icon:'list',text:[
    'Check your assessment status and professional review before starting.',
    'After approval, scheduling suggestions only affect timing. They do not change exercises or rest days.',
    'Reporting discomfort pauses training until a professional reviews it. A technical issue goes to support separately.'
  ]},
  {id:'lin',type:'Experts',title:'Lin · Assessment support',icon:'user',text:[
    'Helps visitors check their assessment materials and explains the visit process.',
    'Fictional profile. The clinic must confirm professional credentials and the final introduction.'
  ]},
  {id:'song',type:'Experts',title:'Song · Follow-up support',icon:'user',text:[
    'Follows up on home programmes and explains the progress of reviews.',
    'Fictional profile. The clinic must confirm professional credentials and the final introduction.'
  ]}
];
let educationFilter='All';
function clinicLibrary() {
  const {visibility}=clinicData();
  const list=educationCatalogue.filter(item=>educationFilter==='All'||item.type===educationFilter);
  return `<article class="module-page"><header class="module-heading"><h1>Education</h1>
    <p>Preview videos, articles and specialist profiles. Visibility affects this demo only.</p></header>
    <div class="edu-filters" role="group" aria-label="Content type">
    ${['All','Videos','Articles','Experts'].map(key=>`<button class="btn" data-action="education-filter:${key}" aria-pressed="${key===educationFilter}">${key}</button>`).join('')}</div>
    <div class="edu-grid">${list.map(item=>{
      const shown=visibility[item.id]!==false;
      return `<article class="edu-card">
        <div>${icon(item.icon||'monitor')}<span>${h(item.type)}${item.duration?' · '+Math.round(item.duration)+'s':''}</span><span class="edu-tag" data-live="${shown}">${shown?'Visible':'Hidden'}</span></div>
        <h2>${h(item.title)}</h2>
        <div>${button('Preview','education-open:'+item.id)}
          ${button(shown?'Hide':'Show','education-toggle:'+item.id,!shown)}</div></article>`;
    }).join('')}</div></article>`;
}
function educationAction(code,arg) {
  if(code==='education-filter'&&['All','Videos','Articles','Experts'].includes(arg)) {
    educationFilter=arg;
    clinicRender();
    document.querySelector('.edu-filters [aria-pressed=true]')?.focus();
    return;
  }
  const item=educationCatalogue.find(c=>c.id===arg);
  if (!item) return;
  if (code==='education-toggle') {
    const shown=clinicData().visibility[arg]!==false;
    clinicUpdate(data=>{ data.visibility[arg]=!shown },(shown?'Hid ':'Showed ')+item.title);
    clinicRender();
    document.querySelector('[data-action="education-toggle:'+arg+'"]')?.focus();
    return;
  }
  if (code!=='education-open') return;
  if (!item.file) {
    const steps=item.text.map(t=>`<li>${h(t)}</li>`).join('');
    return modal(item.title,`<div class="edu-article">${icon(item.icon)}<ol>${steps}</ol></div>`);
  }
  const clip=$('video-'+item.file);
  modal(item.title, `<p>Original video in Mandarin · ${Math.round(item.duration)} seconds</p>
    ${clip?'':`<label class="module-field">Choose an authorised local copy of ${h(item.file)}.mp4 for this preview.
    <input id="edu-local" type="file" accept="video/mp4"></label><p>The file stays on this device and is not saved.</p>`}
    <video hidden id="edu-player" controls playsinline preload="metadata" aria-label="${h(item.title)}"></video>`);
  const player=$('edu-player');
  let url;
  function playFile(file) {
    if(url)URL.revokeObjectURL(url);
    url=URL.createObjectURL(file);
    player.hidden=false;
    player.src=url;
  }
  if (clip) {
    const chars=atob(clip.textContent), bytes=new Uint8Array(chars.length);
    for(let i=0;i<bytes.length;i++)bytes[i]=chars.charCodeAt(i);
    playFile(new Blob([bytes],{type:'video/mp4'}));
  } else {
    $('edu-local').onchange=e=>{ if(e.target.files[0])playFile(e.target.files[0]); };
  }
  $('dialog').addEventListener('close',()=>{
    player.pause();player.removeAttribute('src');player.load();
    if(url)URL.revokeObjectURL(url);
  },{once:true});
}
