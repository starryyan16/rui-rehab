import {readFile} from 'node:fs/promises';
import {directoryScript} from './directory.mjs';
import {reportAssets} from './metrics.mjs';

const read = name=>readFile(new URL(name,import.meta.url),'utf8');
const titles = new Map([
  ['postpartum-leakage-intimacy','Bladder leakage and pelvic health after birth'],
  ['postpartum-back-pain','Back discomfort after birth'],
  ['postpartum-anal-discomfort','Anorectal discomfort after birth'],
  ['assessment','What happens at a first assessment?']
]);
function once(s,find,replace) {
  if(s.split(find).length!==2)throw Error('Check English integration point '+find.slice(0,72));
  return s.replace(find,()=>replace);
}
export async function connect(html,withMedia=false) {
  const files = JSON.parse(await read('../src/videos.json')).map(({file,durationSec:duration,id})=>{
    if(!titles.has(file) || !/^[a-z0-9-]+$/.test(id))throw Error('Check video label and path');
    return {file,duration,id,title:titles.get(file),type:'Videos'};
  });
  const reports=await reportAssets();
  const js=[await read('visits.js'),await directoryScript(),reports.js,
    once(await read('education.js'),'/* VIDEO_METADATA */',JSON.stringify(files)),
    await read('clinic.js')].join('\n');
  const styles=[await read('clinic.css'),await read('visits.css'),await read('directory.css'),reports.css].join('\n');
  if (/<\/script/i.test(js)||/<\/style/i.test(styles))throw Error('Unexpected inline end tag');
  const redirects=`
  if (code==='clinic'||/^(visits|directory|education|reports)-/.test(code)) return handleClinicAction(code,arg);
  if (code==='module-create'&&active.id==='0:Appointments') return openClinic('visits','visits-book');
  if (code==='module-create'&&active.id==='0:Clients') return openClinic('directory','directory-new');
  if (code==='module-booking-preview') return openClinic('visits','visits-book');
`;
  const patches=[
    ['</style>',styles+'\n</style>'],
    ['const draft = next.records["cashier-draft"]', 'checkClinic(next.clinic);\n  const draft = next.records["cashier-draft"]'],
    ['const samples = sampleRecords(source);','const samples = withClinicRows(sourceId,sampleRecords(source));'],
    ['function rowCommands(spec, row) {','function rowCommands(spec, row) {\n  if (/^ops-(visit|client)-/.test(row.id)) return clinicLinkedButtons(row);'],
    ['if (code.startsWith("module-")) return moduleAction(code, arg);',redirects+'  if (code.startsWith("module-")) return moduleAction(code, arg);'],
    ['if (active === home) renderHome();','if (active.clinic) return clinicRender();\n  if (active === home) renderHome();'],
    ['    \'<section class="module-data"><div class="module-data-heading"><h2>To Do</h2>', '    clinicShortcuts() + \'<section class="module-data"><div class="module-data-heading"><h2>To Do</h2>'],
    ['$("main").scrollTop = 0;', '$("main").scrollTop = 0;\n clinicAfterRoute();'],
    ['window.addEventListener("hashchange", loadRoute);', js+'\nenableClinic();\nwindow.addEventListener("hashchange", loadRoute);']
  ];
  for (const [from,to] of patches) html=once(html,from,to);
  if(/\p{Script=Han}/u.test(html))throw Error('Untranslated text in the English workbench');
  if (withMedia) {
    const clips=[];
    for (const {file} of files) {
      const bytes=await readFile(new URL('../media/'+file+'.mp4',import.meta.url));
      clips.push(`<script type="text/plain" id="video-${file}">${bytes.toString('base64')}</script>`);
    }
    html=once(html,'</body>',clips.join('\n')+'\n</body>');
  }
  return html;
}
