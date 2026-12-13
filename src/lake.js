"use strict";
// A small procedural lake panorama. Fixed seed keeps the shoreline stable between views.
function lake(){
  let r=93827;
  const random=()=>((r=Math.imul(1664525,r)+1013904223>>>0)/4294967296);
  const range=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join("");
  const n=x=>Math.round(x*10)/10;
  const ridge=(points,rough=5)=>{
    function split(a,b,scale){
      if(b[0]-a[0]<3)return "L"+b.join(" ");
      const mid=[n((a[0]+b[0])*0.5),n((a[1]+b[1])*.5+scale*(random()-.5))];
      return split(a,mid,scale*.66)+split(mid,b,scale*.66);
    }
    return "M"+points[0].join(" ")+points.slice(1).map((b,i)=>split(points[i],b,rough)).join("");
  };
  const peaks=[
    [[0,102],[138,115],[168,95],[228,103],[328,55],[395,89],[450,78],[516,105],[590,92],[636,105],[731,29],[789,64],[852,18],[906,31]],
    [[0,115],[128,125],[208,104],[292,125],[369,90],[475,126],[532,119],[561,131],[671,99],[733,106],[806,60],[897,90]],
    [[0,113],[120,94],[215,110],[263,96],[345,125],[399,118],[473,149],[590,144],[666,115],[707,124],[789,94],[884,75]],
    [[0,146],[170,117],[206,124],[243,119],[348,151],[375,147],[472,163],[610,169],[705,136],[761,141],[846,100],[905,113]],
  ];
  const horizon=175;
  const mountain=peaks.map((p,i)=>`<path d="${ridge(p,15-i)}V${horizon}H0Z" fill="url(#m${i})"/>`).join("");
  const bank=ridge([[533,179],[607,174],[639,166],[680,161],[718,145],[748,148],[796,132],[861,118],[880,119]],8);
  const trees=range(164,i=>{
    let x=588+i*1.72, base=x<725?176-(x-588)*.2:151-(x-725)*.19, height=(x-580)/255*(7+random()*27);
    let w=height*.14;
    return `<path fill="#285fc0" opacity=".85" d="M${n(x)} ${n(base-height)}l${n(w)} ${n(height+4)}h${n(-w*2)}Z"/>`;
  });
  const lakeRipples=range(121,i=>{
    let y=random()*85,x=100+random()*780,l=3+random()*32;
    return `<path stroke="${i%4?"#fff":"#3388ce"}" stroke-width="${n(.3+random()*1.3)}" opacity="${n(random()*.5+.1)}" d="M${n(x)} ${n(y+175)}h${n(l)}"/>`;
  });
  const glints=range(78,i=>{
    const y=random()*78,x=489+(random()-.5)*(40+2*y),w=random()*(y/3+6);
    return `<path stroke="white" stroke-linecap="round" stroke-width="${n(.5+random()*2)}" opacity="${n(.45+random()*.55)}" d="M${n(x)} ${n(176+y)}h${n(w)}"/>`;
  });
  const gradients=[["#95b9f6","#edf4ff"],["#7ca7ec","#d8e9ff"],["#719de8","#c3deff"],["#437cdc","#9bc7fa"]];
  return `<svg class="lake" aria-hidden="true" viewBox="0 0 860 260" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#acd5ff"/><stop offset=".48" stop-color="#e1ecff"/><stop offset="1" stop-color="#fff5ee"/></linearGradient>
    <linearGradient id="water" x2=".1" y2="1"><stop stop-color="#c2defe"/><stop offset=".52" stop-color="#9acaff"/><stop offset="1" stop-color="#6ba8f5"/></linearGradient>
    <linearGradient id="mist"><stop stop-color="#e9f3ff"/><stop offset=".14" stop-color="#e9f3ff" stop-opacity=".98"/><stop offset=".35" stop-color="#e9f3ff" stop-opacity=".62"/><stop offset=".59" stop-color="#e9f3ff" stop-opacity=".08"/><stop offset=".79" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <radialGradient id="sun"><stop stop-color="#fff6e1"/><stop offset=".36" stop-color="#fff7ea" stop-opacity=".81"/><stop offset="1" stop-color="#fff1ed" stop-opacity="0"/></radialGradient>
    <linearGradient id="bank" x1="0" x2="1" y1=".3" y2=".8"><stop stop-color="#89b9ef"/><stop offset="1" stop-color="#1856b5"/></linearGradient>
    ${gradients.map(([a,b],i)=>`<linearGradient id="m${i}" x1=".3" x2=".36" y1=".17" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`).join("")}
    <filter id="haze" x="-.4" width="1.8" y="-2" height="5"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="paper"><feTurbulence type="fractalNoise" baseFrequency=".83" numOctaves="3" stitchTiles="stitch"/></filter>
    <path id="bird" d="M-7 -2Q-3 -2.5 0 1Q3 -2.5 7 -3" stroke="#3766ab" stroke-width="1.35" fill="none" stroke-linecap="round"/>
    </defs>
    <path fill="url(#sky)" d="M0 0H860V260H0z"/>
    <circle cx="493" cy="82" r="183" fill="url(#sun)"/>
    <g fill="#fff" opacity=".54" filter="url(#haze)"><path d="M130 40 292 27l78 9 78 2-196 11zM554 51l103-12 90 5-129 7Zm-200 54 257-21 120 19-111 4Z"/></g>
    <circle cx="493" cy="84" r="26" fill="#fffefa"/>
    ${mountain}
    <path d="M0 174H860V260H0z" fill="url(#water)"/>
    <ellipse cx="496" cy="183" rx="143" ry="34" fill="url(#sun)"/>
    <g fill="white" opacity=".64" filter="url(#haze)"><path d="M80 158 452 160 310 178H30Zm477-13 291-35v8l-121 13Zm-42-29 204-17-108 18Z"/></g>
    <path d="${bank}V181L530 179Z" fill="url(#bank)"/>
    ${trees}
    <path d="${bank}V181L530 179Z" transform="translate(0 361) scale(1 -1)" opacity=".26" fill="url(#bank)"/>
    <path d="M592 181Q780 190 860 181V161Z" fill="#205ab8" opacity=".65"/>
    ${lakeRipples}${glints}
    <g transform="translate(583 195)"><path d="M-10 7 1 45 5 12 16 6Z" fill="#fff" opacity=".34"/><path d="M-24 6Q0 8 31 4" fill="none" stroke="#f6fbff" stroke-width="2"/><path d="M-16 0H21l-6 5h-25Z" fill="#2253a3"/>
    <path d="M2-46V0" stroke="#316db3" stroke-width="1.2"/>
    <path d="M.8-44Q-5-17-16-4L.8-2Z" fill="#fffdf5"/><path d="M4-38V-3L20-5Q8-14 4-38" fill="white"/><path d="M2-46v5l9-3Z" fill="#ff9978"/></g>
    <use href="#bird" transform="translate(653 51) rotate(-12)"/><use href="#bird" transform="translate(676 40) scale(.65) rotate(9)"/><use href="#bird" transform="translate(629 44) scale(.59)"/>
    <path fill="#ffffff" filter="url(#paper)" opacity=".065" d="M0 0H860V260H0z"/>
    <path fill="url(#mist)" d="M0 0H860V260H0z"/>
  </svg>`;
}
const lakeArt=lake();
