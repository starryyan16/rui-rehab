"use strict";
const glyphs = {
  grid:'<rect x="3" y="3" width="7.2" height="7.2" rx="2"/><rect x="13.8" y="3" width="7.2" height="7.2" rx="2"/><rect x="3" y="13.8" width="7.2" height="7.2" rx="2"/><rect x="13.8" y="13.8" width="7.2" height="7.2" rx="2"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="4"/><path d="M7.5 3v4m9-4v4M3 10h18M8 14h.5m3.25 0h.5m3.25 0h.5M8 17.5h.5m3.25 0h.5"/>',
  person:'<circle cx="12" cy="7.3" r="4"/><path d="M4.5 20c0-4 3-6 7.5-6s7.5 2 7.5 6c0 1-15 1-15 0Z"/>',
  users:'<circle cx="9.5" cy="8" r="3.7"/><path d="M2 19.7C2 16 5 14 9.5 14s7.5 2 7.5 5.7c0 1-15 1-15 0ZM16 4.7a3.6 3.6 0 0 1 0 6.7m2 3a5.5 5.5 0 0 1 4 5h-2"/>',
  pulse:'<path d="M2 12h4l3.5-9 5 18 3.2-9H22"/>',
  heart:'<path d="M20.8 5.6A5.5 5.5 0 0 0 12 6.8a5.5 5.5 0 0 0-8.8-1.2C.1 9.1 2.5 14 12 21c9.5-7 11.9-11.9 8.8-15.4Z"/><path d="M5.2 12h3l1.6-3.3 3 6.6 1.8-3.3h4"/>',
  chart:'<path d="M4 20v-7m5.4 7V5m5.2 15V9M20 20V2.8" stroke-width="3.1"/>',
  bars:'<path d="M3 3v17h18M7 14l4-4 3 2 6-7"/>',
  play:'<path d="M7 5.5q0-2.6 2.3-1.2l10.5 6.4q2.1 1.3 0 2.6L9.3 19.7Q7 21.1 7 18.5Z" stroke="none" fill="currentColor"/>',
  volume:'<path d="M3 9h4l5-4v14l-5-4H3ZM15.5 8.6q3.6 3.4 0 6.8M18.6 5.5q6.4 6.5 0 13"/>',
  muted:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 9.5l5 5m0-5-5 5"/>',
  pause:'<path d="M8 5v14M16 5v14" stroke-width="4.7"/>',
  video:'<rect x="2.7" y="4.5" width="18.6" height="15" rx="4"/><path d="M10 9l5 3-5 3Z" fill="currentColor" stroke-width="1.3"/>',
  book:'<path d="M12 6C9.5 4 5 4 2 5.5v14c3-1.5 7-1.5 10 .2 3-1.7 7-1.7 10-.2v-14C19 4 14.5 4 12 6Zm0 0v13"/>',
  clipboard:'<rect x="4" y="4" width="16" height="18" rx="4"/><rect x="8" y="2" width="8" height="4" rx="1.5" fill="var(--paper,#fff)"/><path d="m8 14 3 3 5-6"/>',
  gift:'<rect x="2.8" y="8" width="18.4" height="4" rx="1.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7M12 8v13m0-13C10-3 0 5 8.2 8m3.8 0C14-3 24 5 15.8 8"/>',
  apps:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><path d="M14.5 6.5h6m-3-3v6"/>',
  money:'<rect x="2" y="5" width="20" height="15" rx="3.4"/><path d="M3 10h18M6 15h4"/>',
  side:'<rect x="2.5" y="4" width="19" height="16" rx="3.4"/><path d="M9 4v16M5.4 8H6m-.6 3H6m-.6 3H6"/>',
  laptop:'<rect x="3" y="4" width="18" height="13" rx="2.5"/><path d="M1.5 20h21"/>',
  phone:'<rect x="6" y="2" width="12" height="20" rx="3.2"/><path d="M11 5h2m-2 14h2"/>',
  search:'<circle cx="10.6" cy="10.6" r="7.4"/><path d="m16 16 5 5"/>',
  bell:'<path d="M5.2 10.6C5.2 5.7 8 3 12 3s6.8 2.7 6.8 7.6c0 2.4 1 4.1 2 5.6.6 1-.4 1.8-1.3 1.8h-15c-.9 0-1.9-.8-1.3-1.8 1-1.5 2-3.2 2-5.6ZM9.8 21a4 4 0 0 0 4.4 0"/>',
  gear:'<path d="m10 2-1 2.5-2 .9L4.6 5 2.5 8.5l1.8 1.9v3.2l-1.8 1.9L4.6 19l2.4-.4 2 .9 1 2.5h4l1-2.5 2-.9 2.4.4 2.1-3.5-1.8-1.9v-3.2l1.8-1.9L19.4 5l-2.4.4-2-.9L14 2Z"/><circle cx="12" cy="12" r="3.6"/>',
  check:'<path d="m4.5 12.5 5 5L20 6.7" stroke-width="2.5"/>',
  checkCircle:'<circle cx="12" cy="12" r="9.5"/><path d="m7.6 12 3 3 5.8-6"/>',
  right:'<path d="m9 5 7 7-7 7" stroke-width="2.1"/>',left:'<path d="m15 5-7 7 7 7" stroke-width="2.1"/>',
  down:'<path d="m6 9 6 6 6-6" stroke-width="2.1"/>',both:'<path d="m8 8 4-4 4 4m-8 8 4 4 4-4"/>',
  plus:'<path d="M12 4v16M4 12h16" stroke-width="2.1"/>',close:'<path d="m6 6 12 12M18 6 6 18" stroke-width="2.15"/>',
  more:'<path d="M5 12h.1m6.9 0h.1m6.9 0h.1" stroke-width="3.5"/>',
  clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6.6V12l3.8 2.3"/>',
  timeChange:'<path d="m2.8 4 .3 5.5 5-.4M3.3 9A9 9 0 1 1 4 16M12 7v5l3 2"/>',
  shield:'<path d="m12 2 8 3.5v6.2Q20 18 12 22 4 18 4 11.7V5.5Z"/><path d="m8.6 11.7 2.3 2.5 4.7-5"/>',
  alert:'<path d="M10.2 4a2 2 0 0 1 3.6 0l8 14a2 2 0 0 1-1.8 3H4a2 2 0 0 1-1.8-3Z"/><path d="M12 9v5m0 3h.01" stroke-width="2.2"/>',
  info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5m0-9h.01" stroke-width="2.4"/>',
  spark:'<path d="M10 4c1 7 2.6 8.4 8.5 9.5-6 1-7.5 2.5-8.5 8.5-1-6-2.5-7.4-8.5-8.5C7.5 12.4 9 11 10 4Zm8.5-2v6m-3-3h6"/>',
  wind:'<path d="M2 8h9a3 3 0 1 0-3-3M3 12h16a2.6 2.6 0 1 0-2.6-2.6M5 16h9a2.6 2.6 0 1 1-2.6 2.6"/>',
  home:'<path d="m2 11 8.5-7.5a2.5 2.5 0 0 1 3 0L22 11m-17-2v10a2 2 0 0 0 2 2h3v-7h4v7h3a2 2 0 0 0 2-2V9"/>',
  leaf:'<path d="M5 18C-1 5 16 6 21 3c0 9-3 19-14 16M3 22 15 10"/>',
  building:'<path d="M4 21V4q0-1 1-1h10v18m0-13h5v13M2 21h20M8 7h3M8 11h3M8 15h3"/>',
  inbox:'<path d="M2 13 6 4h12l4 9v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Zm1 0h5l1 3h6l1-3h5"/>',
  log:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1" stroke-width="2.3"/>',
  forward:'<path d="M5 6a9 9 0 1 0 7-3h5m-3-2 3 2-3 3"/><text x="12" y="16.1" text-anchor="middle" stroke="none" fill="currentColor" font-size="10" font-weight="650">15</text>',
  back:'<path d="M19 6a9 9 0 1 1-7-3H7m3-2L7 3l3 3"/><text x="12" y="16.1" text-anchor="middle" stroke="none" fill="currentColor" font-size="10" font-weight="650">15</text>',
  edit:'<path d="m4 16 12-12q1.5-1.5 3 0l1 1q1.5 1.5 0 3L8 20l-5 1Zm10-10 4 4"/>',
  file:'<path d="M5 4a2 2 0 0 1 2-2h7l5 5v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Zm9-2v6h5M9 12h6m-6 4h5"/>',
  chat:'<path d="M8 19q-3 2-6 2l1.5-5C-2 3 17-2 21 8c3 8-5 13-13 11Z"/><path d="M7.5 11h.1m4.4 0h.1m4.4 0h.1" stroke-width="2.5"/>',
  headphones:'<path d="M3 15v-3a9 9 0 0 1 18 0v3M3 14q0-2 2-2h2v8H5q-2 0-2-2Zm18 0q0-2-2-2h-2v8h2q2 0 2-2Z"/>',
  location:'<path d="M12 22S4 14 4 10a8 8 0 1 1 16 0c0 5-8 12-8 12Z"/><circle cx="12" cy="10" r="2.5"/>',
  arrow:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  expand:'<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
  lock:'<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7.5 10V7a4.5 4.5 0 1 1 9 0v3M12 14v3"/>',
  export:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>'
};
const icon=(name,size=20)=>`<svg class="i i-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[name]||glyphs.grid}</svg>`;
function logo(){
  return `<svg viewBox="0 0 64 64" class="brandmark" aria-hidden="true">
  <defs><linearGradient id="l1" x1=".8" y1="0" x2=".2" y2=".9"><stop stop-color="#80c8ff"/><stop offset=".55" stop-color="#297aff"/><stop offset="1" stop-color="#2947ed"/></linearGradient>
  <linearGradient id="l2" x2="0.8" y2="0.9"><stop stop-color="#92cbff"/><stop offset="1" stop-color="#5841e8"/></linearGradient>
  <linearGradient id="l3" x1=".3" x2=".8" y2=".9"><stop stop-color="#80f2ff"/><stop offset="1" stop-color="#1563fc"/></linearGradient></defs>
  <path d="M30 58C10 50 9 19 35 3c16 14 14 38-5 55" fill="url(#l2)"/>
  <path d="M34 59C14 59 1 43 3 20c19 0 34 13 31 39" fill="url(#l3)"/>
  <path d="M19 57C22 34 39 17 61 16c0 26-16 48-42 41" fill="url(#l1)"/>
  <path d="M19 57c2-12 6-20 10-23 4 6 6 15 5 24q-6 1-15-1" fill="#1149df" opacity=".33"/>
  </svg>`;
}
function avatar(i=0,size=40){
  const palette=[["#d9e8ff","#382b38","#496ba7"],["#ffe2d0","#59382f","#ea8573"],["#e4dafd","#302535","#8670be"],["#ffe3e8","#473333","#db7379"],["#d7efee","#332b34","#479590"],["#ede6d5","#694936","#9d6947"],["#dbe4fa","#2b293a","#617edf"],["#ffeacc","#503630","#db9959"]];
  const [bg,hair,cloth]=palette[i%palette.length];
  const skin=i%3===1?"#f4bb94":"#ffcfac";
  const styles=[
    '<path d="M16 33C12 3 51 2 49 26c0 12-1 17 4 23l-12 7-21-3-11-6c4-4 7-9 7-14Z"/>',
    '<circle cx="32" cy="12" r="10"/><ellipse cx="32" cy="29" rx="18.5" ry="21"/>',
    '<path d="M11 35C9 2 53 1 53 32c0 9-1 14-9 19H19c-5-4-8-10-8-16Z"/>',
    '<path d="M13 31C10 6 49 1 50 27c1 12 3 17 6 26l-43 2c-3-9 0-18 0-24Z"/>'
  ];
  const fronts=[
    '<path d="M15 34c0-14 4-23 17-23 13 0 18 8 17 23-5-3-8-7-10-14-6 6-13 10-24 11Z"/>',
    '<path d="M15 32C14 6 48 4 50 30c-9-2-15-7-17-11-4 7-12 9-18 13Z"/>',
    '<path d="M14 33c0-26 35-30 36 1l-5-8-4-5 1 6-12-2-3-6-1 6-7 2-3 6Z"/>',
    '<path d="M14 36C11 5 52 4 49 34c-11-4-16-10-21-15-1 6-5 11-14 17Z"/>'
  ];
  return `<svg aria-hidden="true" class="avatar" width="${size}" height="${size}" viewBox="0 0 64 64"><circle fill="${bg}" cx="32" cy="32" r="32"/><g fill="${hair}">${styles[i%4]}</g>
    <path fill="${cloth}" d="M8 65c0-9 12-16 24-16s24 7 24 16Z"/>
    <path fill="${skin}" d="M26 42h12v10q-6 6-12 0Z"/><path fill="#c87f68" opacity=".45" d="M26 45h12v4l-12 3Z"/>
    <g fill="${skin}"><circle cx="17.5" cy="34" r="3.5"/><circle cx="46.5" cy="34" r="3.5"/><path d="M17 30a15 15 0 0 1 30 0c0 14-8 19-15 19S17 43 17 30Z"/></g>
    <g fill="${hair}">${fronts[i%4]}<ellipse cx="25.5" cy="33" rx="1.35" ry="1.9"/><ellipse cx="38.5" cy="33" rx="1.35" ry="1.9"/></g>
    <path d="M23 29q2-1 5 0m8 0q2-1 5 0" fill="none" stroke="${hair}" stroke-linecap="round"/>
    <path d="M29 40q3 3 6 0" stroke="#a3564e" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <path d="M21 37h4m14 0h4" stroke="#ef8b78" opacity=".55" stroke-width="2.6" stroke-linecap="round"/>
    ${i%5===0?'<path d="M16 33h4m10 0h4m10 0h4" stroke="#514555"/><g stroke="#514555" stroke-width="1.3" fill="none"><circle cx="25" cy="33.5" r="5"/><circle cx="39" cy="33.5" r="5"/></g>':""}
    <path d="M24 50l8 5 8-5-3 10-5-4-5 4Z" fill="#fff" opacity=".86"/></svg>`;
}
