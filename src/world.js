import { seededRandom, dist, buildRoadLevels, makeChunkStreamer, roadLevelOf, chunkKeyAt } from './logic.js';
import { buildVehicleMesh, mergeStaticMeshes, buildAircraftMesh } from './vehicles.js';
import { OSM_CORRIDORS } from './osm_corridors.js';
import { HAWKERS } from './ranks.js';
import { provinceAt } from './regions.js';
import { compressionFor } from './scale.js';
import { roadLook } from './province_roads.js';
import { RAIL_LINES } from './rail_data.js';

// Scaled Gauteng geography (1 unit ≈ 12 m). Real relative positions of places,
// compressed for browser playability. Roads follow graph nodes, never straight teleport lines.
export const PLACES = {
  katlehong:{id:'katlehong',name:'Katlehong',x:-410,z:441,district:'township',province:'Gauteng'},
  germiston:{id:'germiston',name:'Germiston',x:-196,z:152,district:'industrial',province:'Gauteng'},
  joburg:{id:'joburg',name:'Johannesburg CBD',x:-355,z:-24,district:'cbd',province:'Gauteng'},
  soweto:{id:'soweto',name:'Soweto',x:-623,z:-102,district:'township',province:'Gauteng'},
  alberton:{id:'alberton',name:'Alberton',x:-342,z:212,district:'suburban',province:'Gauteng'},
  tembisa:{id:'tembisa',name:'Tembisa',x:221,z:-437,district:'township',province:'Gauteng'},
  pretoria:{id:'pretoria',name:'Pretoria',x:565,z:-1229,district:'cbd',province:'Gauteng'},
  alexandra:{id:'alexandra',name:'Alexandra',x:-125,z:-273,district:'township',province:'Gauteng'},
  sandton:{id:'sandton',name:'Sandton',x:-146,z:-417,district:'suburban',province:'Gauteng'},
  benoni:{id:'benoni',name:'Benoni',x:52,z:150,district:'suburban',province:'Gauteng'},
  boksburg:{id:'boksburg',name:'Boksburg',x:-48,z:168,district:'industrial',province:'Gauteng'},
  kempton:{id:'kempton',name:'Kempton Park',x:90,z:-187,district:'suburban',province:'Gauteng'},
  randburg:{id:'randburg',name:'Randburg',x:-250,z:-388,district:'suburban',province:'Gauteng'},
  // KwaZulu-Natal (second playable region, reached via the N3)
  durban:{id:'durban',name:'Durban',x:689,z:1524,district:'cbd',province:'KwaZulu-Natal'},
  umlazi:{id:'umlazi',name:'Umlazi',x:621,z:1559,district:'township',province:'KwaZulu-Natal'},
  pietermaritzburg:{id:'pietermaritzburg',name:'Pietermaritzburg',x:276,z:1356,district:'suburban',province:'KwaZulu-Natal'},
  richardsbay:{id:'richardsbay',name:'Richards Bay',x:1339,z:1087,district:'industrial',province:'KwaZulu-Natal'},
  // Limpopo
  polokwane:{id:'polokwane',name:'Polokwane',x:80,z:-1150,district:'cbd',province:'Limpopo'},
  musina:{id:'musina',name:'Musina',x:120,z:-1450,district:'suburban',province:'Limpopo'},
  // Mpumalanga
  mbombela:{id:'mbombela',name:'Mbombela (Nelspruit)',x:760,z:-620,district:'cbd',province:'Mpumalanga'},
  // North West
  rustenburg:{id:'rustenburg',name:'Rustenburg',x:-700,z:-520,district:'industrial',province:'North West'},
  mahikeng:{id:'mahikeng',name:'Mahikeng',x:-1150,z:-420,district:'cbd',province:'North West'},
  // Free State
  bloemfontein:{id:'bloemfontein',name:'Bloemfontein',x:-900,z:1150,district:'cbd',province:'Free State'},
  // Northern Cape
  kimberley:{id:'kimberley',name:'Kimberley',x:-1500,z:1050,district:'cbd',province:'Northern Cape'},
  upington:{id:'upington',name:'Upington',x:-2600,z:800,district:'suburban',province:'Northern Cape'},
  // Western Cape
  capeTown:{id:'capeTown',name:'Cape Town',x:-3200,z:2600,district:'cbd',province:'Western Cape'},
  khayelitsha:{id:'khayelitsha',name:'Khayelitsha',x:-3130,z:2700,district:'township',province:'Western Cape'},
  // Eastern Cape
  gqeberha:{id:'gqeberha',name:'Gqeberha (PE)',x:-1900,z:2650,district:'cbd',province:'Eastern Cape'},
  eastLondon:{id:'eastLondon',name:'East London',x:-1350,z:2750,district:'cbd',province:'Eastern Cape'},
  mthatha:{id:'mthatha',name:'Mthatha',x:-750,z:2250,district:'cbd',province:'Eastern Cape'},
};
export { RAIL_LINES };
export const ROUTES = [
  {id:'kat-germ',signLabel:'GERMISTON',signColor:'#facc15',gesture:{raise:2.9,wave:false},from:'katlehong',to:'germiston',name:'Katlehong → Germiston',farePerKm:9},
  {id:'germ-job',signLabel:'JOBURG',signColor:'#2563eb',gesture:{raise:2.6,wave:true},from:'germiston',to:'joburg',name:'Germiston → Johannesburg CBD',farePerKm:9},
  {id:'sow-job',signLabel:'JOBURG CBD',signColor:'#16a34a',gesture:{raise:3.0,wave:true},from:'soweto',to:'joburg',name:'Soweto → Johannesburg CBD',farePerKm:9},
  {id:'tem-pre',signLabel:'PRETORIA',signColor:'#dc2626',gesture:{raise:2.2,wave:false},from:'tembisa',to:'pretoria',name:'Tembisa → Pretoria',farePerKm:9},
  {id:'alex-sand',signLabel:'SANDTON',signColor:'#9333ea',gesture:{raise:1.5,wave:false},from:'alexandra',to:'sandton',name:'Alexandra → Sandton',farePerKm:9},
  {id:'job-pre',signLabel:'PRETORIA N1',signColor:'#ea580c',gesture:{raise:2.75,wave:true},from:'joburg',to:'pretoria',name:'Johannesburg → Pretoria (Ben Schoeman)',farePerKm:10},
  {id:'kat-job',signLabel:'JOBURG',signColor:'#0d9488',gesture:{raise:2.9,wave:true},from:'katlehong',to:'joburg',name:'Katlehong → Johannesburg CBD',farePerKm:9},
  {id:'sow-pre',signLabel:'PRETORIA',signColor:'#db2777',gesture:{raise:2.4,wave:false},from:'soweto',to:'pretoria',name:'Soweto → Pretoria',farePerKm:10},
  {id:'dur-um',signLabel:'Umlazi',signColor:'#0891b2',gesture:{raise:2.8,wave:true},from:'durban',to:'umlazi',name:'Durban CBD → Umlazi',farePerKm:9},
  {id:'dur-pmb',signLabel:'PMBURG',signColor:'#65a30d',gesture:{raise:2.3,wave:false},from:'durban',to:'pietermaritzburg',name:'Durban → Pietermaritzburg',farePerKm:10},
  {id:'job-dur',signLabel:'DURBAN',signColor:'#0891b2',gesture:{raise:2.85,wave:true},from:'joburg',to:'durban',name:'Johannesburg → Durban (N3 long-haul)',farePerKm:11},
  {id:'job-cpt',signLabel:'CAPE TOWN',signColor:'#0e7490',gesture:{raise:2.7,wave:true},from:'joburg',to:'capeTown',name:'Johannesburg → Cape Town (N1 long-haul)',farePerKm:11},
  {id:'job-pol',signLabel:'POLOKWANE',signColor:'#b45309',gesture:{raise:2.5,wave:false},from:'joburg',to:'polokwane',name:'Johannesburg → Polokwane (N1 North)',farePerKm:10},
  {id:'job-mb',signLabel:'MBOMBELA',signColor:'#15803d',gesture:{raise:2.3,wave:false},from:'joburg',to:'mbombela',name:'Johannesburg → Mbombela (N4)',farePerKm:10},
  {id:'job-blo',signLabel:'BLOEMFONTEIN',signColor:'#a16207',gesture:{raise:2.6,wave:true},from:'joburg',to:'bloemfontein',name:'Johannesburg → Bloemfontein (N1)',farePerKm:10},
  {id:'cpt-gqb',signLabel:'GQEBERHA',signColor:'#0369a1',gesture:{raise:2.8,wave:true},from:'capeTown',to:'gqeberha',name:'Cape Town → Gqeberha (N2 Garden Route)',farePerKm:10},
  {id:'job-rust',signLabel:'RUSTENBURG',signColor:'#7c3aed',gesture:{raise:2.2,wave:false},from:'joburg',to:'rustenburg',name:'Johannesburg → Rustenburg (N4)',farePerKm:9},
  {id:'blo-kim',signLabel:'KIMBERLEY',signColor:'#be123c',gesture:{raise:2.4,wave:false},from:'bloemfontein',to:'kimberley',name:'Bloemfontein → Kimberley (R64)',farePerKm:9},
];

export function buildGraph(){
  const graph={}, edges=[], surface={}, meta={};
  const key=(a,b)=>[a,b].sort().join('|');
  const addEdge=(a,b,type='main',cls=null,freeway=false,name='')=>{
    if(surface[key(a,b)]!==undefined) return;
    edges.push([a,b]); surface[key(a,b)]=type;
    meta[key(a,b)]={cls:cls||(type==='gravel'?'gravel':type==='highway'?'N1':'local'),freeway:!!freeway&&type==='highway',name:name||cls||''};
  };
  // Grid street network (local streets; southern rows unpaved gravel)
  const xs=[-1000,-800,-600,-400,-200,0,200,400,600,800,1000];
  const zs=[-1200,-1000,-800,-600,-400,-200,0,200,400,600,800]; // OSM-fitted extent (Pretoria z=-1229) + outer ring
  for(const x of xs) for(const z of zs) graph[`g_${x}_${z}`]={id:`g_${x}_${z}`,x,z};
  for(let i=0;i<xs.length;i++) for(let j=0;j<zs.length;j++){
    if(i<xs.length-1) addEdge(`g_${xs[i]}_${zs[j]}`,`g_${xs[i+1]}_${zs[j]}`, zs[j]>=400?'gravel':'main', zs[j]>=400?'gravel':'local');
    if(j<zs.length-1) addEdge(`g_${xs[i]}_${zs[j]}`,`g_${xs[i]}_${zs[j+1]}`, xs[i]===-400&&zs[j]<0?'highway':'main', xs[i]===-400&&zs[j]<0?'N1':'local', xs[i]===-400&&zs[j]<0, xs[i]===-400&&zs[j]<0?'N1 Western Bypass':'');
  }
  // Junction / corridor nodes (ring-road interchanges + off-map route exits)
  const extraNodes={midrand:[79,-552],roodepoort:[-527,-295],edenvale:[-97,-138],diepsloot:[11,-841],n1north:[655,-1589],n7west:[-947,-375],r28west:[-847,-105],n3exit:[372,570],r59south:[-292,652],n12east:[523,-188],n3kzn:[446,1156],empangeni:[1235,1064]};
  for(const [id,[x,z]] of Object.entries(extraNodes)) graph[id]={id,x,z};
  // Named places connect to nearest grid nodes
  for(const p of Object.values(PLACES)){
    graph[p.id]={id:p.id,x:p.x,z:p.z};
    let best=null,bd=1e9; for(const id of Object.keys(graph)){ if(id.startsWith('g_')){ const d=dist(p,graph[id]); if(d<bd){bd=d;best=id;} } }
    addEdge(p.id,best, p.district==='township'?'gravel':'main', p.district==='township'?'gravel':'local');
  }
  // Classified arterials: [a, b, surface, class, freeway, name]
  const arterials=[
    ['katlehong','germiston','main','local',false,''],
    ['germiston','joburg','main','R29',false,'R29'],
    ['soweto','joburg','highway','M2',true,'M2 Motorway'],
    ['tembisa','pretoria','main','R101',false,'Old Pretoria Road'],
    ['alexandra','sandton','main','local',false,''],
    ['joburg','pretoria','highway','N1',true,'N1 Ben Schoeman'],
    ['katlehong','alberton','main','M17',false,'M17'],
    ['alberton','germiston','main','local',false,''],
    ['benoni','boksburg','main','local',false,''],
    ['boksburg','germiston','main','R21',false,'R21'],
    ['kempton','tembisa','main','local',false,''],
    ['randburg','sandton','main','local',false,''],
    ['randburg','joburg','main','M5',false,'M5 Malibongwe'],
    ['soweto','randburg','main','M11',false,'M11'],
    ['joburg','alexandra','main','local',false,''],
    // Freeway corridors + ring roads + exits (SANRAL / metro)
    ['joburg','sandton','highway','M1',true,'M1 Freeway'],
    ['sandton','midrand','highway','M1',true,'M1 Freeway'],
    ['midrand','pretoria','highway','N1',true,'N1 Ben Schoeman'],
    ['pretoria','n1north','highway','N1',true,'N1 North'],
    ['germiston','benoni','highway','N3',true,'N3'],
    ['benoni','n3exit','highway','N3',true,'N3 to Durban'],
    ['boksburg','edenvale','highway','N12',true,'N12'],
    ['edenvale','n12east','highway','N12',true,'N12 to Emalahleni'],
    ['kempton','edenvale','main','local',false,''],
    ['kempton','boksburg','main','R21',false,'R21'],
    ['soweto','roodepoort','highway','N1',true,'N1 Western Bypass'],
    ['roodepoort','randburg','highway','N1',true,'N1 Western Bypass'],
    ['roodepoort','n7west','highway','N7',true,'N7 to Cape Town'],
    ['roodepoort','r28west','main','R28',false,'R28 to Krugersdorp'],
    ['randburg','diepsloot','main','R512',false,'R512'],
    ['diepsloot','midrand','main','R512',false,'R512'],
    ['alberton','r59south','main','R59',false,'R59 to Vereeniging'],
    ['alexandra','tembisa','main','R101',false,'R101'],
    // N3 into KwaZulu-Natal + N2 coastal corridor
    ['n3exit','n3kzn','highway','N3',true,'N3'],
    ['n3kzn','pietermaritzburg','highway','N3',true,'N3'],
    ['pietermaritzburg','durban','highway','N3',true,'N3'],
    ['n3kzn','durban','highway','N3',true,'N3 Coastal Link'],
    ['durban','umlazi','main','local',false,''],
    ['durban','empangeni','highway','N2',true,'N2 North'],
    ['empangeni','richardsbay','highway','N2',true,'N2'],
    // --- national corridors to the other provinces ---
    ['joburg','bloemfontein','highway','N1',true,'N1 South'],
    ['bloemfontein','capeTown','highway','N1',true,'N1 Cape Town'],
    ['capeTown','gqeberha','highway','N2',true,'N2 Garden Route'],
    ['gqeberha','eastLondon','highway','N2',true,'N2'],
    ['eastLondon','mthatha','highway','N2',true,'N2 Wild Coast'],
    ['mthatha','durban','highway','N2',true,'N2'],
    ['joburg','polokwane','highway','N1',true,'N1 North'],
    ['polokwane','musina','highway','N1',true,'N1 to Zimbabwe'],
    ['pretoria','rustenburg','highway','N4',true,'N4'],
    ['joburg','mbombela','highway','N4',true,'N4 East'],
    ['rustenburg','mahikeng','main','R503',false,'R503'],
    ['joburg','kimberley','highway','N12',true,'N12'],
    // --- scenic mountain passes (high roads over the major ranges) ---
    ['capeTown','khayelitsha','main','M3',false,'M3 Ou Kaapse Weg'],
    ['polokwane','mbombela','main','R37',false,'R37 Magoebaskloof Pass'],
    ['pietermaritzburg','bloemfontein','main','R74',false,'R74 Oliviershoek Pass'],
    ['gqeberha','mthatha','main','R61',false,'R61 Wild Coast'],
    ['kimberley','bloemfontein','main','R64',false,'R64'],
    ['kimberley','upington','main','N8',false,'N8'],
    ['capeTown','khayelitsha','main','local',false,''],
    ['bloemfontein','mthatha','main','R56',false,'R56'],
  ];
  for(const [a,b,t,cls,fw,nm] of arterials) addEdge(a,b,t,cls,fw,nm);
  // Extra gravel spurs (township / rural driving)
  graph['gravel1']={id:'gravel1',x:-632,z:472}; graph['gravel2']={id:'gravel2',x:-412,z:502}; graph['gravel3']={id:'gravel3',x:612,z:230}; graph['gravel4']={id:'gravel4',x:732,z:70};
  addEdge('gravel1','gravel2','gravel','gravel'); addEdge('gravel2','alberton','gravel','gravel'); addEdge('gravel3','gravel4','gravel','gravel'); addEdge('gravel4','benoni','gravel','gravel');
  // Township street patterns (leaf spurs off each place node, so inter-place routes are unchanged):
  // matchbox grids (wide avenues), tight RDP cul-de-sac loops, organic informal gravel tracks.
  const sections=[]; const gridRnd=seededRandom(20261215);
  function streetGrid(prefix,cx,cz,rot,cols,rows,sx,sz,jitter,surf,kind,sectionName,linkId,skipFn){
    const cs=Math.cos(rot),sn=Math.sin(rot); const ids=[];
    for(let j=0;j<rows;j++){ ids.push([]); for(let i=0;i<cols;i++){
      const lx=(i-(cols-1)/2)*sx+(gridRnd()*2-1)*jitter, lz=(j-(rows-1)/2)*sz+(gridRnd()*2-1)*jitter;
      const id=`${prefix}_${i}_${j}`; ids[j].push(id);
      graph[id]={id,x:cx+lx*cs-lz*sn,z:cz+lx*sn+lz*cs}; } }
    const cls=surf==='gravel'?'gravel':'local';
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){
      if(i<cols-1&&!skipFn(i,j,'h')) addEdge(ids[j][i],ids[j][i+1],surf,cls,false,sectionName);
      if(j<rows-1&&!skipFn(i,j,'v')) addEdge(ids[j][i],ids[j+1][i],surf,cls,false,sectionName); }
    const lp=graph[linkId]; let entry=null,bd=1e18;
    for(const row of ids) for(const id of row){ const d=dist(lp,graph[id]); if(d<bd){bd=d;entry=id;} }
    addEdge(linkId,entry,surf,cls,false,sectionName);
    sections.push({name:sectionName,kind,x:graph[entry].x,z:graph[entry].z,placeId:linkId,entry});
  }
  streetGrid('kat7',-240,301,0.15,5,4,72,72,1.5,'main','matchbox','Katlehong Ext 7','katlehong',()=>false);
  streetGrid('sowold',-443,-182,-0.10,5,4,78,78,1.5,'main','matchbox','Soweto Old Section','soweto',()=>false);
  streetGrid('tem9',51,-317,0.35,5,4,54,54,1.2,'main','rdp','Tembisa Ext 9','tembisa',(i,j,d)=> d==='h'?(j===3&&i%2===0):(i===4&&j%2===1));
  streetGrid('alexinf',-5,-383,0.5,5,4,44,44,6,'gravel','informal','Alexandra Inf.','alexandra',(i,j,d)=> d==='h'?((i*3+j*5)%4===0):((i+j*2)%4===0));
  streetGrid('umlsec',471,1439,-0.2,5,4,66,66,1.5,'main','rdp','Umlazi Section','umlazi',(i,j,d)=> d==='v'?(j===3&&i%2===1):false);
  // Curved alignments: long roads meander gently (envelope tapers to zero at junctions)
  const curves={};
  const hashKey=k=>{ let h=2166136261; for(const ch of k){ h^=ch.charCodeAt(0); h=Math.imul(h,16777619)>>>0; } return h; };
  for(const [a,b] of edges){
    const A=graph[a],B=graph[b]; const len=dist(A,B); const key=[a,b].sort().join('|');
    if(len<220){ curves[key]={a,pts:[{x:A.x,z:A.z},{x:B.x,z:B.z}]}; continue; }
    const ux=(B.x-A.x)/len,uz=(B.z-A.z)/len,nx=-uz,nz=ux;
    const phase=(hashKey(key)%628)/100, waves=len>650?2:1, amp=Math.min(26,len*0.055), nseg=waves===2?5:3;
    const pts=[{x:A.x,z:A.z}];
    for(let i=1;i<nseg;i++){ const t=i/nseg; const off=amp*Math.sin(Math.PI*t*waves+phase)*Math.sin(Math.PI*t);
      pts.push({x:A.x+(B.x-A.x)*t+nx*off, z:A.z+(B.z-A.z)*t+nz*off}); }
    pts.push({x:B.x,z:B.z});
    curves[key]={a,pts};
    const oc=OSM_CORRIDORS?.[key];
    if(oc&&oc.length>1){ // real OSM alignment for this numbered route replaces the sine meander
      const raw=[{x:A.x,z:A.z},...oc.map(q=>({x:q[0],z:q[1]})),{x:B.x,z:B.z}];
      const clean=[raw[0]];
      for(const q of raw.slice(1)) if(Math.hypot(q.x-clean[clean.length-1].x,q.z-clean[clean.length-1].z)>3) clean.push(q);
      if(clean.length>2) curves[key]={a,pts:clean}; }
  }
  return {graph,edges,surface,meta,curves,sections};
}
export function curvePoints(world,fromId,toId){
  const key=[fromId,toId].sort().join('|'); const c=world.curves?.[key];
  if(!c) return [world.graph[fromId],world.graph[toId]];
  return c.a===fromId?c.pts:[...c.pts].reverse();
}

export function nearestNode(graph,x,z){ let best=null,bd=1e18; for(const n of Object.values(graph)){ const d=(n.x-x)**2+(n.z-z)**2; if(d<bd){bd=d;best=n.id;} } return best; }
// --- Spatial index over road segments (120-unit cells, segments bucketed by bbox+24). Queries
// check the 3x3 cells around the point: any segment closer than 120 units is guaranteed to be
// among them, so results under 120 are exact; farther queries fall back to a flat scan. This
// replaces per-call curvePoints() scans (the #1 CPU hotspot: hundreds of calls per frame). ---
const _roadIdxCache=new WeakMap();
function buildRoadIndex(graph,edges,curves){
  const segs=[], cell=120, grid=new Map(); const fake={graph,edges,curves};
  for(const [a,b] of edges){ const pts=curves?curvePoints(fake,a,b):[graph[a],graph[b]]; if(!pts) continue;
    const ek=[a,b].sort().join('|');
    for(let i=0;i<pts.length-1;i++){ const A=pts[i],B=pts[i+1]; if(!A||!B) continue;
      const si=segs.length; segs.push({ax:A.x,az:A.z,bx:B.x,bz:B.z,a,b,ek});
      const x0=Math.floor((Math.min(A.x,B.x)-24)/cell), x1=Math.floor((Math.max(A.x,B.x)+24)/cell);
      const z0=Math.floor((Math.min(A.z,B.z)-24)/cell), z1=Math.floor((Math.max(A.z,B.z)+24)/cell);
      for(let cx=x0;cx<=x1;cx++) for(let cz=z0;cz<=z1;cz++){ const k=cx+','+cz; let arr=grid.get(k); if(!arr){arr=[];grid.set(k,arr);} arr.push(si); } } }
  return {segs,grid,cell,stamp:new Int32Array(segs.length),qid:0};
}
function roadIndexFor(keyObj,graph,edges,curves){
  let ix=_roadIdxCache.get(keyObj);
  if(!ix){ ix=buildRoadIndex(graph,edges,curves); _roadIdxCache.set(keyObj,ix); }
  return ix;
}
function nearestSeg(ix,x,z,fullScanIfFar){
  let best=1e18,bs=null,bpx=0,bpz=0;
  const consider=s=>{ const vx=s.bx-s.ax,vz=s.bz-s.az,L2=vx*vx+vz*vz||1; let t=((x-s.ax)*vx+(z-s.az)*vz)/L2; t=t<0?0:t>1?1:t;
    const px=s.ax+vx*t,pz=s.az+vz*t,dx=x-px,dz=z-pz,d=dx*dx+dz*dz; if(d<best){best=d;bs=s;bpx=px;bpz=pz;} };
  ix.qid++; if(ix.qid>=2**30){ ix.stamp.fill(0); ix.qid=1; }
  const cx=Math.floor(x/ix.cell), cz=Math.floor(z/ix.cell);
  for(let gx=cx-1;gx<=cx+1;gx++) for(let gz=cz-1;gz<=cz+1;gz++){ const arr=ix.grid.get(gx+','+gz); if(!arr) continue;
    for(const si of arr){ if(ix.stamp[si]===ix.qid) continue; ix.stamp[si]=ix.qid; consider(ix.segs[si]); } }
  if(fullScanIfFar&&best>=120*120){ for(const s of ix.segs) consider(s); }
  return {bs,best,bpx,bpz};
}
export function nearestRoadSurface(world,x,z){
  const info=nearestRoadInfo(world,x,z);
  return info.dist<11 ? (info.surf||'asphalt') : 'offroad';
}
export function distToSegment(px,pz,a,b){ const vx=b.x-a.x,vz=b.z-a.z,L2=vx*vx+vz*vz||1; let t=((px-a.x)*vx+(pz-a.z)*vz)/L2; t=Math.max(0,Math.min(1,t)); return Math.hypot(px-(a.x+vx*t),pz-(a.z+vz*t)); }
// Full road info at a point: surface, SA route class, freeway flag, closest point + normal (over curved alignments). Indexed.
export function nearestRoadInfo(world,x,z){
  const ix=roadIndexFor(world,world.graph,world.edges,world.curves);
  const r=nearestSeg(ix,x,z,true); const s=r.bs;
  if(!s) return {dist:1e9,surf:'offroad',cls:'local',freeway:false,name:'',px:x,pz:z,nx:0,nz:1};
  const vx=s.bx-s.ax,vz=s.bz-s.az,il=1/Math.sqrt(vx*vx+vz*vz||1); const m=world.meta?.[s.ek]||{};
  return {dist:Math.sqrt(r.best),surf:world.surface[s.ek]||'main',cls:m.cls||'local',freeway:!!m.freeway,name:m.name||'',px:r.bpx,pz:r.bpz,nx:-(vz*il),nz:(vx*il),a:s.a,b:s.b};
}

// --- Topography: Highveld rolling terrain + Magaliesberg ridge north of Pretoria ---
export const MINE_DUMPS=[[-300,-60,95,7.5],[-120,95,85,6],[85,-265,75,5.5],[-435,55,80,6.5],[-40,300,70,5]];
export const KOPJES=[[-720,-760,125,10],[420,-990,115,9],[-180,660,135,8],[905,700,145,10],[-980,180,110,8]];
// Major SA mountain ranges as elongated ridges: [x, z, radiusX, radiusZ, height, sharpness].
// Anchored to real geography of the compressed map: Drakensberg between KZN and the Free State,
// Table Mountain south of Cape Town, Cederberg to the north-west, the Southern Cape ranges,
// Soutpansberg behind Musina, Pilanesberg by Rustenburg and Karoo escarpments inland.
export const MOUNTAINS=[
  [-50,1250,360,130,55,1.9],   // uKhahlamba-Drakensberg ampitheatre
  [300,1080,220,110,42,1.8],   // northern Berg
  [430,1390,190,100,32,1.7],   // southern Berg
  [650,-720,200,110,34,1.6],   // Mpumalanga escarpment below Mbombela
  [-3350,2850,170,110,48,2.0], // Table Mountain
  [-3500,2100,160,130,30,1.4], // Cederberg
  [-2500,2750,210,150,27,1.4], // Outeniqua
  [-1550,2850,180,130,23,1.4], // Tsitsikamma
  [-150,-1400,230,120,32,1.6], // Soutpansberg
  [-950,-700,190,140,24,1.4],  // Pilanesberg
  [-500,700,250,180,20,1.3],   // Free State sandstone (Golden Gate direction)
  [-2100,900,230,160,21,1.3],  // Karoo escarpment
];
export const VLEIS=[[-520,-310,155],[185,-125,175],[625,305,165],[-240,520,140]];
export function terrainTypeAt(x,z){
  for(const [mx,mz,mr] of MINE_DUMPS) if(Math.hypot(x-mx,z-mz)<mr*1.25) return 'mine-dump';
  if(x>1450) return 'coast';
  for(const [kx,kz,kr] of KOPJES) if(Math.hypot(x-kx,z-kz)<kr*1.2) return 'rocky';
  if(z<-950) return 'bushveld';
  for(const [vx,vz,vr] of VLEIS) if(Math.hypot(x-vx,z-vz)<vr) return 'wetland';
  return 'highveld';
}
export function rawTerrainHeight(x,z){
  let h = Math.sin(x*0.004+1.7)*Math.cos(z*0.0035)*3.4
        + Math.sin((x-z)*0.0021)*2.1
        + Math.sin(x*0.011)*Math.sin(z*0.009)*0.7
        + Math.cos((x+z)*0.0016)*1.8;
  // Magaliesberg-style ridge running E-W north of Pretoria (z < -900)
  const dzN=(z+1180)/210; h += Math.exp(-dzN*dzN)*13*(0.75+0.25*Math.sin(x*0.004));
  // Western ridge (Soweto / West Rand higher ground)
  const dxW=(x+780)/280; h += Math.exp(-dxW*dxW)*4.5;
  // Southern gold-veld undulation
  const dzS=(z-720)/300; h += Math.exp(-dzS*dzS)*2.5*Math.cos(x*0.003);
  // Witwatersrand mine dumps: flat-topped ochre cones on the reef (Joburg / Germiston / Benoni)
  for(const [mx,mz,mr,mh] of MINE_DUMPS){ const d=Math.hypot(x-mx,z-mz); if(d<mr*2.2) h+=mh*Math.exp(-((d/mr)**2))*(0.85+0.15*Math.sin(x*0.02)); }
  // Rocky kopjes scattered through the veld (sharp, small-radius relief)
  for(const [kx,kz,kr,kh] of KOPJES){ const d=Math.hypot(x-kx,z-kz); if(d<kr*2.2) h+=kh*Math.exp(-((d/kr)**4))*(0.8+0.2*Math.sin(z*0.015)); }
  // Seasonal vleis: shallow wetland basins that hold water and stay lush green
  for(const [vx,vz,vr] of VLEIS){ const d=Math.hypot(x-vx,z-vz); if(d<vr*1.6){ const tt=Math.max(0,1-d/vr); h-=1.6*tt*tt; } }
  // KZN coastal plain: the land falls away to sea level east of Durban / Richards Bay
  { const ct=smoothstep(1020,1760,x); h=h*(1-ct*0.92)+(0.5)*ct*0.92; } // coastal land stays ABOVE sea level (-0.6)
  // Bushveld beyond the Magaliesberg gentles out
  if(z<-950) h*=0.82;
  // Major mountain ranges (Drakensberg, Table Mountain, Cederberg, Soutpansberg, ...).
  for(const [mx,mz,rx,rz,mh,sh] of MOUNTAINS){
    const dx=(x-mx)/rx, dz=(z-mz)/rz, d2=dx*dx+dz*dz;
    if(d2<4) h+=mh*Math.exp(-Math.pow(d2,sh))*(0.86+0.14*Math.sin(x*0.011+z*0.013));
  }
  // Drakensberg wall along the N3 descent into KZN (segment 250,850 -> 560,1260)
  { const vx=310,vz=410,L2=vx*vx+vz*vz,T=Math.max(0,Math.min(1,((x-250)*vx+(z-850)*vz)/L2)); const dx=x-(250+vx*T),dz=z-(850+vz*T); const dd=Math.hypot(dx,dz)/185; h+=Math.exp(-dd*dd)*11*(0.8+0.2*Math.sin(x*0.01)); }
  return h;
}
function smoothstep(a,b,v){ const t=Math.max(0,Math.min(1,(v-a)/(b-a))); return t*t*(3-2*t); }
// Height flattened near roads (cuttings/embankments) and damped inside town centres.
export function flattenedHeight(x,z,graph,edges,curves){
  let h=rawTerrainHeight(x,z);
  // Indexed nearest-road distance, capped: smoothstep(16,100,d) is saturated at 1 for d>=100,
  // and any road within 120 units is guaranteed found in the 3x3 cells, so the cap is exact.
  const ix=roadIndexFor(curves||edges,graph,edges,curves);
  const r=nearestSeg(ix,x,z,false);
  let dMin=r.bs?Math.sqrt(r.best):200; if(dMin>=120) dMin=200;
  if(dMin<100){
    // Roads climb hills: smooth out the sharp local bumps near a carriageway but KEEP the
    // large-scale elevation trend, instead of flattening the corridor to zero (which buried
    // roads in flat trenches while the surrounding veld rose metres above them).
    const s=22; const smooth=(h*4+rawTerrainHeight(x+s,z)+rawTerrainHeight(x-s,z)+rawTerrainHeight(x,z+s)+rawTerrainHeight(x,z-s))/8;
    h=smooth*(1-smoothstep(16,100,dMin))+h*smoothstep(16,100,dMin);
  }
  let dPlace=1e9; for(const p of Object.values(PLACES)){ const d=dist(p,{x,z}); if(d<dPlace)dPlace=d; }
  h *= 0.3+0.7*smoothstep(120,330,dPlace);
  return h;
}

let THREE_R=null;
function canvasTexture(w,h,draw){ const c=document.createElement('canvas'); c.width=w;c.height=h; draw(c.getContext('2d'),w,h); const t=new THREE_R.CanvasTexture(c); t.colorSpace=THREE_R.SRGBColorSpace; t.needsUpdate=true; return t; }

export function buildWorld(THREE, scene){
  THREE_R=THREE;
  const worldBits={trafficLights:[],ranks:[],petrols:[],colliders:[],lamps:null,signs:[]};
  const rnd=seededRandom(20261215);
  const {graph,edges,surface,meta,curves,sections}=buildGraph(); const world={graph,edges,surface,meta,curves,sections};
  // Two-level road network: national corridors stay resident, local streets stream in chunks
  world.levels=buildRoadLevels(graph,edges,meta,{chunkSize:400,places:PLACES});
  world.streamer=makeChunkStreamer(world.levels.chunks,{radius:2200,maxActive:64}); // roads stay visible across the whole view; streaming only sheds far chunks
  const heightAt=(x,z)=>flattenedHeight(x,z,graph,edges,curves);
  world.heightAt=heightAt; worldBits.heightAt=heightAt; worldBits.world=world;
  // Road ribbon sits above the terrain by this amount (base lift + crown). Exposed so vehicle
  // physics rides exactly on the tarmac instead of the grass ground beneath it.
  world.roadLiftAt=(x,z)=>{ const inf=nearestRoadInfo(world,x,z); const half=inf.freeway?((inf.cls||'')[0]==='N'?11:9.5):(inf.cls||'').startsWith('R')?7.5:(inf.cls||'').startsWith('M')?7:inf.surf==='gravel'?4.5:6;
    const t=Math.max(0,Math.min(1,(inf.dist-(half-1))/2.7)); return 0.175*(1-t); };
  // Local compression factor at a point: short/urban edges stay near-real, long open stretches compress.
  world.roadScaleAt=(x,z)=>{ const inf=nearestRoadInfo(world,x,z); const len=Math.hypot(inf.bx-inf.ax,inf.bz-inf.az)||20;
    return compressionFor(len,inf.cls||'local',len<120); };
  // Road-clash test for furniture placed along other corridors (rail stations etc.): true only if
  // the footprint is over a carriageway AND low enough to be an obstacle (elevated decks are fine).
  const roadHalfOf=inf=> inf.freeway?((inf.cls||'')[0]==='N'?11:9.5):(inf.cls||'').startsWith('R')?7.5:(inf.cls||'').startsWith('M')?7:inf.surf==='gravel'?4.5:6;
  const roadClash=(x,z,yBottom,clear=9)=>{ const inf=nearestRoadInfo(world,x,z); return inf.dist<roadHalfOf(inf)+clear && yBottom<heightAt(x,z)+4.5; };

  // --- Ground: displaced Highveld terrain, vertex-coloured by height (dry highs, green dips, rocky ridge) ---
  // Four small tiling detail textures, blended by region in a custom shader (Slow Roads-style
  // stochastic texturing: small source textures, multiple scales, no large downloads).
  const detailTex=(base,specks,streaks)=>canvasTexture(256,256,(g,w,h)=>{
    g.fillStyle=base; g.fillRect(0,0,w,h);
    for(let i=0;i<260;i++){ g.fillStyle=specks[i%specks.length]; g.globalAlpha=0.12+rnd()*0.18;
      g.beginPath(); g.ellipse(rnd()*w,rnd()*h,3+rnd()*18,2+rnd()*10,rnd()*3,0,7); g.fill(); }
    g.globalAlpha=1;
    for(let i=0;i<3000;i++){ g.fillStyle=specks[i%specks.length]; g.globalAlpha=0.3; g.fillRect(rnd()*w,rnd()*h,1+rnd()*3,1+rnd()*3); }
    g.globalAlpha=0.16; g.strokeStyle=streaks; g.lineWidth=1.4;
    for(let i=0;i<14;i++){ g.beginPath(); let x=rnd()*w,y=rnd()*h; g.moveTo(x,y); for(let k=0;k<5;k++){ x+=(rnd()-0.5)*40; y+=(rnd()-0.5)*40; g.lineTo(x,y); } g.stroke(); }
    g.globalAlpha=1; });
  const groundTex=detailTex('#7d8f4e',['#8aa05a','#6f8145','#97a86b','#a89a6a'],'#3f5029');
  const dirtTex=detailTex('#8a7350',['#9c8260','#6f5c3f','#b09670','#7a6647'],'#4a3a26');
  const rockTex=detailTex('#8d8b86',['#9b9993','#6e6d69','#adaaa3','#7c7a76'],'#454440');
  const sandTex=detailTex('#d7c698',['#e2d3a8','#bcae82','#eee0b5','#c8ba8e'],'#8a7c55');
  for(const tx of [groundTex,dirtTex,rockTex,sandTex]){ tx.wrapS=tx.wrapT=THREE.RepeatWrapping; tx.anisotropy=8; }
  const groundGeo=new THREE.PlaneGeometry(7600,7600,272,272); groundGeo.rotateX(-Math.PI/2); // 28u grid across the whole country layout
  { const pa=groundGeo.attributes.position; const cols=[]; const regions=[]; const cDip=new THREE.Color(0x9fc184),cMid=new THREE.Color(0xffffff),cDry=new THREE.Color(0xe6d29a),cRock=new THREE.Color(0x9b938a),tmp=new THREE.Color();
    const cSand=new THREE.Color(0xe6d3a3),cWetSand=new THREE.Color(0xb9a67e),cOchre=new THREE.Color(0xc9a86a),cBush=new THREE.Color(0x7e8f5f),cWet=new THREE.Color(0x74a856);
    for(let i=0;i<pa.count;i++){ const wx=pa.getX(i), wz=pa.getZ(i)+300; let h=heightAt(wx,wz); // mesh offset is z+300: sample at WORLD coords so ground matches roads/objects
      // Keep the ground under the road surface near carriageways: with ~47u quads a slope between
      // two vertices can otherwise interpolate straight over a road and bury it in grass.
      const ri=nearestRoadInfo(world,wx,wz);
      if(ri.dist<roadHalfOf(ri)+100) h=Math.min(h,heightAt(ri.px,ri.pz)-0.9); // wide/deep dip: 28u ground quads over now-elevated hilly roads must interpolate BELOW the ribbon
      pa.setY(i,h);
      const tt=terrainTypeAt(wx,wz);
      if(tt==='coast') tmp.copy(h<-0.5?cWetSand:cSand);
      else if(tt==='mine-dump') tmp.copy(cOchre).lerp(cRock,Math.min(0.5,Math.max(0,h-4)/14));
      else if(tt==='wetland') tmp.copy(cWet);
      else if(tt==='bushveld') tmp.copy(cBush).lerp(cDry,Math.min(1,Math.max(0,h)/10)*0.6);
      else if(h<0.5) tmp.copy(cDip); else if(h<4) tmp.copy(cMid).lerp(cDry,(h-0.5)/3.5); else tmp.copy(cDry).lerp(cRock,Math.min(1,(h-4)/7));
      if(tt==='rocky'&&h>3) tmp.lerp(cRock,Math.min(1,(h-3)/6));
      cols.push(tmp.r,tmp.g,tmp.b);
      // blend weights: grass, dirt, rock, sand (smooth, based on region and slope/height)
      let g=0.7,d=0.2,r=0,s=0;
      if(tt==='coast'){ g=0.1; d=0.2; s=0.9; }
      else if(tt==='mine-dump'){ g=0.05; d=0.85; r=0.25; }
      else if(tt==='wetland'){ g=0.9; d=0.15; }
      else if(tt==='bushveld'){ g=0.55; d=0.45; }
      else if(tt==='rocky'||h>5){ g=0.2; d=0.3; r=Math.min(1,(h-3)/6); }
      const tot=g+d+r+s||1; regions.push(g/tot,d/tot,r/tot,s/tot); }
    groundGeo.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));
    groundGeo.setAttribute('region',new THREE.Float32BufferAttribute(regions,4));
    groundGeo.computeVertexNormals(); }
  const groundMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:1});
  groundMat.onBeforeCompile=sh=>{
    sh.uniforms.tGrass={value:groundTex}; sh.uniforms.tDirt={value:dirtTex}; sh.uniforms.tRock={value:rockTex}; sh.uniforms.tSand={value:sandTex};
    sh.vertexShader='attribute vec4 region; varying vec4 vRegion; varying vec2 vWorldXZ;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vRegion=region; vWorldXZ=position.xz+vec2(0.0,300.0);');
    sh.fragmentShader='uniform sampler2D tGrass; uniform sampler2D tDirt; uniform sampler2D tRock; uniform sampler2D tSand; varying vec4 vRegion; varying vec2 vWorldXZ;\n'+
      sh.fragmentShader.replace('#include <map_fragment>',`
        vec2 uvA=vWorldXZ*0.022, uvB=vWorldXZ*0.085;
        vec3 grass=texture2D(tGrass,uvA).rgb*0.65+texture2D(tGrass,uvB).rgb*0.35;
        vec3 dirt =texture2D(tDirt, uvA).rgb*0.65+texture2D(tDirt, uvB).rgb*0.35;
        vec3 rock =texture2D(tRock, uvA).rgb*0.65+texture2D(tRock, uvB).rgb*0.35;
        vec3 sand =texture2D(tSand, uvA).rgb*0.65+texture2D(tSand, uvB).rgb*0.35;
        vec3 blend=grass*vRegion.x+dirt*vRegion.y+rock*vRegion.z+sand*vRegion.w;
        diffuseColor.rgb*=blend*1.35;
      `);
  };
  groundMat.color=new THREE.Color(0xffffff); worldBits.groundMaterial=groundMat;
  const ground=new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(0,0,300); ground.receiveShadow=true; ground.frustumCulled=false; scene.add(ground);
  // Indian Ocean off the KZN coast (east of Durban/Richards Bay)
  { const sea=new THREE.Mesh(new THREE.PlaneGeometry(1500,2100),new THREE.MeshStandardMaterial({color:0x1d6fb8,roughness:0.14,metalness:0.05}));
    // starts x=1400, east of all coastal roads
    sea.rotation.x=-Math.PI/2; sea.position.set(2150,-0.6,1350); sea.frustumCulled=false; scene.add(sea); }

  // --- Roads as merged ribbons with vertex colours ---
  const pos=[],col=[],idx=[]; let vi=0;
  const linePos=[],lineCol=[],lineIdx=[]; let li=0;
  const pushQuad=(arrP,arrC,arrI,center,dirx,dirz,w,y,color)=>{
    const nx=-dirz,nz=dirx; const corners=[[center.x+nx*w/2,center.z+nz*w/2],[center.x-nx*w/2,center.z-nz*w/2]];
    for(const [x,z] of corners){ arrP.push(x,y,z); arrC.push(color.r,color.g,color.b); }
    arrI.push(li0(arrP),li0(arrP)+1,li0(arrP)+2, li0(arrP)+1,li0(arrP)+3,li0(arrP)+2);
    function li0(a){ return a.length/3-2; }
  };
  // Simpler explicit road builder
  pos.length=0;col.length=0;idx.length=0;vi=0;
  const cAsphalt=new THREE.Color(0x4a4e54), cHighway=new THREE.Color(0x3d4147), cGravel=new THREE.Color(0xc7a06d), cLine=new THREE.Color(0xf2e6b8), cWhite=new THREE.Color(0xe8e8e8);
  const cMedian=new THREE.Color(0x9aa1a8), cYellow=new THREE.Color(0xf2c230), cTrack=new THREE.Color(0xb59a6e);
  const asphaltTex=canvasTexture(256,256,(g,w,h)=>{ g.fillStyle='#b8bbbe'; g.fillRect(0,0,w,h);
    for(let i=0;i<4200;i++){ g.fillStyle=['#a7aaae','#c9cccf','#9a9da1','#d2d5d8'][i%4]; g.globalAlpha=0.5; g.fillRect(rnd()*w,rnd()*h,1+rnd()*2.5,1+rnd()*2.5); }
    g.globalAlpha=0.16; g.fillStyle='#55585c'; for(let i=0;i<8;i++) g.fillRect(rnd()*w,rnd()*h,20+rnd()*50,10+rnd()*26);
    g.globalAlpha=0.4; g.strokeStyle='#4c4f53'; g.lineWidth=1.4;
    for(let i=0;i<7;i++){ g.beginPath(); let x=rnd()*w,y=rnd()*h; g.moveTo(x,y); for(let k=0;k<5;k++){ x+=(rnd()-0.5)*46; y+=(rnd()-0.5)*46; g.lineTo(x,y);} g.stroke(); }
    g.globalAlpha=1; });
  asphaltTex.wrapS=asphaltTex.wrapT=THREE.RepeatWrapping; asphaltTex.anisotropy=8;
  const uv=[];
  const roadWidthFor=(em,type)=> em.freeway?(em.cls[0]==='N'?22:19) : (em.cls||'').startsWith('R')?15 : (em.cls||'').startsWith('M')?14 : type==='gravel'?9:12;
  const cConcrete=new THREE.Color(0x84898e), cSkirt=new THREE.Color(0x4c4f53), cShoulder=new THREE.Color(0x97906f);
  const edgeRanges=[]; // per-edge vertex/index ranges, so road geometry can be regrouped by chunk
  for(const [a,b] of edges){ const A=graph[a],B=graph[b]; if(!A||!B) continue;
    const v0=pos.length/3, i0=idx.length, lv0=linePos.length/3, li0=lineIdx.length;
    const ekey=[a,b].sort().join('|'); const type=surface[ekey]; const em=meta[ekey]||{}; const cls=em.cls||'local';
    let hsh=0; for(const ch of ekey){ hsh^=ch.charCodeAt(0); hsh=Math.imul(hsh,16777619)>>>0; }
    const w=roadWidthFor(em,type)*(1+(((hsh>>3)%17)-8)*0.01);
    const concrete=em.freeway&&(hsh%3===0);
    const cBase= type==='gravel'?cGravel: concrete?cConcrete: type==='highway'?cHighway:cAsphalt;
    const cps=curves[ekey].pts;
    // Continuous ribbon on a Catmull-Rom spline sampled every ~7u with SHARED vertices:
    // smooth normals + aligned markings (the old per-step quads read as squares glued together).
    const curve3=new THREE.CatmullRomCurve3(cps.map(q=>new THREE.Vector3(q.x,0,q.z)),false,'catmullrom',0.5);
    const totalLen=curve3.getLength()||1;
    const nSamp=Math.max(2,Math.ceil(totalLen/7));
    const sp=curve3.getSpacedPoints(nSamp);
    const SAMP=[];
    for(let i=0;i<=nSamp;i++) SAMP.push({x:sp[i].x,z:sp[i].z,cum:totalLen*i/nSamp});
    const rawH=SAMP.map(q=>heightAt(q.x,q.z));
    const smH=rawH.map((_,i)=>{ let s=0,wt=0; for(let k=-4;k<=4;k++){ const j=Math.max(0,Math.min(rawH.length-1,i+k)); const wgt=5-Math.abs(k); s+=rawH[j]*wgt; wt+=wgt; } return s/wt; });
    for(let i=0;i<SAMP.length;i++){ const p0=SAMP[Math.max(0,i-1)],p1=SAMP[Math.min(SAMP.length-1,i+1)];
      let dx=p1.x-p0.x,dz=p1.z-p0.z; const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
      const oo=w/2+1.7;
      SAMP[i].nx=-dz; SAMP[i].nz=dx; SAMP[i].y=rawH[i]+0.12; // ribbon sits at exactly heightAt+lift, the same surface vehicles ride (max(smH,rawH) lifted it above them on hills)
      { // superelevation: bank the surface into the bend like a real road (inside edge lower)
        const pa2=SAMP[Math.max(0,i-1)], pb2=SAMP[i], pc2=SAMP[Math.min(SAMP.length-1,i+1)];
        let ax=pb2.x-pa2.x, az=pb2.z-pa2.z; const al=Math.hypot(ax,az)||1; ax/=al; az/=al;
        let bx=pc2.x-pb2.x, bz=pc2.z-pb2.z; const bl=Math.hypot(bx,bz)||1; bx/=bl; bz/=bl;
        const crossY=az*bx-ax*bz; // >0 turning left: the right edge (off>0 in this frame) is raised
        SAMP[i].bank=Math.max(-0.06,Math.min(0.06,crossY*1.5)); }
      SAMP[i].oyP=heightAt(SAMP[i].x+SAMP[i].nx*oo,SAMP[i].z+SAMP[i].nz*oo)+0.03;
      SAMP[i].oyM=heightAt(SAMP[i].x-SAMP[i].nx*oo,SAMP[i].z-SAMP[i].nz*oo)+0.03; }
    const crownAt=off=>{ const a=Math.min(1,Math.abs(off)/(w/2)); return a<=0.36?0.055:0.055*(1-(a-0.36)/0.64); };
    // sample terrain at the vertex's own XZ: on a cross-slope the edge is metres from the
    // centreline, so using the centreline height buried vehicles in the crossing road.
    const surfY=(i,off)=>heightAt(SAMP[i].x+SAMP[i].nx*off,SAMP[i].z+SAMP[i].nz*off)+0.12+crownAt(off); // no banking: it would lift one edge 0.65u above where vehicles ride
    const emitStrip=(arrP,arrC,arrI,uvArr,cols,colr,yFn)=>{
      const base=arrP.length/3;
      for(let i=0;i<SAMP.length;i++) for(const c of cols){
        arrP.push(SAMP[i].x+SAMP[i].nx*c.off, yFn(i,c), SAMP[i].z+SAMP[i].nz*c.off);
        arrC.push(colr.r,colr.g,colr.b);
        if(uvArr) uvArr.push(c.u??0, SAMP[i].cum/14); }
      for(let i=0;i<SAMP.length-1;i++) for(let ci=0;ci<cols.length-1;ci++){
        const a=base+i*cols.length+ci, b=a+cols.length;
        arrI.push(a,b,a+1, b,b+1,a+1); } };
    // crowned surface
    emitStrip(pos,col,idx,uv,[{off:-w/2,u:0},{off:-w*0.18,u:0.32},{off:w*0.18,u:0.68},{off:w/2,u:1}],cBase,(i,c)=>surfY(i,c.off));
    // skirts (edge thickness) + shoulders (blend to terrain)
    for(const sd of [-1,1]){
      emitStrip(pos,col,idx,uv,[{off:sd*w/2,u:sd<0?0:1,dy:0},{off:sd*w/2,u:sd<0?0:1,dy:-0.16}],cSkirt,(i,c)=>surfY(i,c.off)+c.dy);
      emitStrip(pos,col,idx,uv,[{off:sd*w/2,u:sd<0?0:1},{off:sd*(w/2+1.7),u:sd<0?0:1,outer:true}],cShoulder,(i,c)=>c.outer?(sd>0?SAMP[i].oyP:SAMP[i].oyM):surfY(i,c.off)); }
    // markings: continuous strips that follow the crown; dashes gated by arc length
    const dashOn=c=>(c%12)<4; // 4 m painted, 8 m gap: standard SA broken line
    const emitMark=(off,hw,colr,dashed,lift=0.03)=>{
      const base=linePos.length/3;
      for(let i=0;i<SAMP.length;i++) for(const oo2 of [off-hw,off+hw]){
        linePos.push(SAMP[i].x+SAMP[i].nx*oo2, surfY(i,oo2)+lift, SAMP[i].z+SAMP[i].nz*oo2);
        lineCol.push(colr.r,colr.g,colr.b); }
      for(let i=0;i<SAMP.length-1;i++){
        if(dashed&&!dashOn((SAMP[i].cum+SAMP[i+1].cum)/2)) continue;
        const a=base+i*2; lineIdx.push(a,a+2,a+1, a+2,a+3,a+1); } };
    // SA markings: 12 cm lines. White lane lines; solid double yellow where overtaking is
    // unsafe; yellow edge lines in built-up areas (no stopping/parking), white in the country.
    const rural=cls.startsWith('N')||cls.startsWith('R');
    // Province road condition from the dossier: faded markings and potholes on worn tar.
    const PROV_ID={Gauteng:'GP','KwaZulu-Natal':'KZN','Western Cape':'WC','Eastern Cape':'EC','Free State':'FS','Northern Cape':'NC','North West':'NW',Limpopo:'LP',Mpumalanga:'MP'};
    const mid=SAMP[Math.floor(SAMP.length/2)]||{x:0,z:0};
    const look=type==='gravel'?null:roadLook(PROV_ID[provinceAt(mid.x,mid.z,PLACES)]||'GP',cls,((hsh%97)+1)/98);
    const markFade=look?0.55+0.45*look.condition:1;
    const mkWhite=look?cWhite.clone().multiplyScalar(markFade):cWhite;
    const mkYellow=look?cYellow.clone().multiplyScalar(markFade):cYellow;
    if(em.freeway){
      emitMark(0,0.08,mkWhite,false);                                  // median edge line
      emitMark(-3.7,0.06,mkWhite,true); emitMark(3.7,0.06,mkWhite,true); // lane dividers
      if(w>19){ emitMark(-7.4,0.06,mkWhite,true); emitMark(7.4,0.06,mkWhite,true); } // second lane each way on wide freeways
    } else if(type==='gravel'){
      emitMark(-1.7,0.55,cTrack,false,0.02); emitMark(1.7,0.55,cTrack,false,0.02);
    } else if(rural&&(hsh%5)<2){
      emitMark(-0.18,0.055,mkYellow,false); emitMark(0.18,0.055,mkYellow,false); // double yellow: no overtaking
    } else {
      emitMark(0,0.06,mkWhite,true);
    }
    if(type!=='gravel'){ const edgeCol=rural?mkWhite:mkYellow; emitMark(-(w/2-0.85),0.05,edgeCol,false,0.045); emitMark(w/2-0.85,0.05,edgeCol,false,0.045); }
    // potholes where the province's condition is poor (worst on local/provincial tar)
    if(look&&look.condition<0.7){
      const rp=seededRandom(((hsh>>>0)||7)*13+3), n=Math.min(7,Math.round((1-look.condition)*9));
      for(let k=0;k<n;k++){
        const i=1+Math.floor(rp()*(SAMP.length-2)), off=(rp()*2-1)*(w/2-1.2);
        const cx=SAMP[i].x+SAMP[i].nx*off, cz=SAMP[i].z+SAMP[i].nz*off, cy=surfY(i,off)+0.025;
        const hw2=0.22+rp()*0.4, hl=0.3+rp()*0.6, base=linePos.length/3;
        for(const [ox,oz] of [[-hw2,-hl],[hw2,-hl],[hw2,hl],[-hw2,hl]]) linePos.push(cx+ox,cy,cz+oz);
        for(let v=0;v<4;v++) lineCol.push(0.07,0.07,0.075);
        lineIdx.push(base,base+2,base+1, base+2,base+3,base+1);
      }
    }
    edgeRanges.push({v0,v1:pos.length/3,i0,i1:idx.length,lv0,lv1:linePos.length/3,li0,li1:lineIdx.length,
      national:roadLevelOf(em)==='national', chunk:chunkKeyAt((A.x+B.x)/2,(A.z+B.z)/2,400)});
  }

  // Regroup the merged ribbons by road chunk (national corridors in one always-loaded group) so
  // distant streets can be unloaded from the GPU: geometry is rebuilt from the raw arrays on entry
  // and disposed on exit, driven by the chunk streamer.
  worldBits.roadMaterial=new THREE.MeshStandardMaterial({map:asphaltTex,bumpMap:asphaltTex,bumpScale:0.35,vertexColors:true,roughness:0.95,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-5,polygonOffsetUnits:-5}); // depth-bias the road over the ground (pairs with the adaptive camera near plane)
  const lineMaterial=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-8,polygonOffsetUnits:-8});
  const roadGroups=new Map();
  for(const rg of edgeRanges){
    const key=rg.national?'national':rg.chunk;
    let g=roadGroups.get(key); if(!g){ g={v:[],c:[],u:[],i:[],lv:[],lc:[],li:[]}; roadGroups.set(key,g); }
    const base=g.v.length/3, lbase=g.lv.length/3; // vertices from earlier edges already live in this chunk: shift this edge's local indices by that base
    for(let k=rg.v0*3;k<rg.v1*3;k++){ g.v.push(pos[k]); g.c.push(col[k]); }
    for(let k=rg.v0*2;k<rg.v1*2;k++) g.u.push(uv[k]);
    for(let k=rg.i0;k<rg.i1;k++) g.i.push(idx[k]-rg.v0+base);
    for(let k=rg.lv0*3;k<rg.lv1*3;k++){ g.lv.push(linePos[k]); g.lc.push(lineCol[k]); }
    for(let k=rg.li0;k<rg.li1;k++) g.li.push(lineIdx[k]-rg.lv0+lbase);
  }
  const mkGeo=(v,c,uvv,ii)=>{ const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
    if(c) geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
    if(uvv) geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvv,2));
    geo.setIndex(ii); geo.computeVertexNormals(); return geo; };
  const emptyGeo=new THREE.BufferGeometry();
  world.chunkMeshes={};
  for(const [key,g] of roadGroups){
    const road=new THREE.Mesh(mkGeo(g.v,g.c,g.u,g.i),worldBits.roadMaterial); road.receiveShadow=true; road.frustumCulled=false; scene.add(road);
    const lines=new THREE.Mesh(mkGeo(g.lv,g.lc,null,g.li),lineMaterial); lines.frustumCulled=false; scene.add(lines);
    world.chunkMeshes[key]={road,lines,data:g,loaded:true};
  }
  world.streamChunkMeshes=active=>{
    for(const [key,e] of Object.entries(world.chunkMeshes)){
      const on=key==='national'||active.has(key);
      if(on===e.loaded) continue;
      if(on){ e.road.geometry=mkGeo(e.data.v,e.data.c,e.data.u,e.data.i); e.lines.geometry=mkGeo(e.data.lv,e.data.lc,null,e.data.li); e.road.visible=true; e.lines.visible=true; }
      else { e.road.geometry.dispose(); e.road.geometry=emptyGeo; e.lines.geometry.dispose(); e.lines.geometry=emptyGeo; e.road.visible=false; e.lines.visible=false; }
      e.loaded=on;
    }
  };

  // Junction aprons (rounded asphalt discs filling intersections), cat's-eye studs, potholes
  const dummyI=new THREE.Object3D();
  { const apronGeo=new THREE.CircleGeometry(1,20); apronGeo.rotateX(-Math.PI/2);
    const nodes=Object.values(graph);
    { const auv=apronGeo.attributes.uv; for(let ui=0;ui<auv.count;ui++) auv.setXY(ui,auv.getX(ui)*2,auv.getY(ui)*2); }
    const apronMat=new THREE.MeshStandardMaterial({map:asphaltTex,color:0x777d84,roughness:0.97,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3});
    const apronMesh=new THREE.InstancedMesh(apronGeo,apronMat,nodes.length);
    const qApron=new THREE.Quaternion(), vApron=new THREE.Vector3();
    nodes.forEach((n,i)=>{ let mx=7; for(const [a,b] of edges){ if(a!==n.id&&b!==n.id) continue; const ek=[a,b].sort().join('|'); mx=Math.max(mx,roadWidthFor(meta[ek]||{},surface[ek])/2+1.4); }
      // tilt the disc to the local road grade so its downhill edge never pokes above the ribbon
      const s=4, hx=heightAt(n.x+s,n.z)-heightAt(n.x-s,n.z), hz=heightAt(n.x,n.z+s)-heightAt(n.x,n.z-s);
      vApron.set(-hx/(2*s),1,-hz/(2*s)).normalize();
      qApron.setFromUnitVectors(new THREE.Vector3(0,1,0),vApron);
      dummyI.position.set(n.x,heightAt(n.x,n.z)+0.10,n.z); dummyI.quaternion.copy(qApron); dummyI.scale.set(mx,1,mx); dummyI.updateMatrix(); apronMesh.setMatrixAt(i,dummyI.matrix); });
    apronMesh.receiveShadow=true; scene.add(apronMesh); }
  { const studPts=[];
    for(const [a,b] of edges){ const ek=[a,b].sort().join('|'); if(!meta[ek]?.freeway) continue;
      const pts=curves[ek].pts; let cum=0;
      for(let si=0;si<pts.length-1;si++){ const P0=pts[si],P1=pts[si+1]; const dl=Math.hypot(P1.x-P0.x,P1.z-P0.z)||1, ux=(P1.x-P0.x)/dl,uz=(P1.z-P0.z)/dl,nx=-uz,nz=ux;
        let d0=20-(cum%20); if(d0<4)d0+=20;
        for(let dd=d0;dd<dl;dd+=20){ const tt=dd/dl; const cx=P0.x+(P1.x-P0.x)*tt, cz=P0.z+(P1.z-P0.z)*tt;
          studPts.push({x:cx+nx*1.35,z:cz+nz*1.35}); studPts.push({x:cx-nx*1.35,z:cz-nz*1.35}); }
        cum+=dl; } }
    const studGeo=new THREE.SphereGeometry(0.09,6,5), studMat=new THREE.MeshBasicMaterial({color:0xdfe9f5});
    const studChunks=new Map();
    for(const pt of studPts){ const k=Math.floor(pt.x/700)+','+Math.floor(pt.z/700); if(!studChunks.has(k)) studChunks.set(k,[]); studChunks.get(k).push(pt); }
    for(const list of studChunks.values()){ const studMesh=new THREE.InstancedMesh(studGeo,studMat,list.length);
      list.forEach((pt,i)=>{ dummyI.position.set(pt.x,heightAt(pt.x,pt.z)+0.31,pt.z); dummyI.scale.set(1,0.6,1); dummyI.rotation.set(0,0,0); dummyI.updateMatrix(); studMesh.setMatrixAt(i,dummyI.matrix); });
      scene.add(studMesh); } }
  worldBits.potholes=[];
  { const potPts=[];
    for(const [a,b] of edges){ const ek=[a,b].sort().join('|'); const em=meta[ek]||{}; if(em.freeway) continue;
      const isGravel=surface[ek]==='gravel'; let hsh=0; for(const ch of ek){ hsh^=ch.charCodeAt(0); hsh=Math.imul(hsh,16777619)>>>0; }
      if(!isGravel&&(hsh%4!==0)) continue;
      const pts=curves[ek].pts; let totalLen=0; for(let i=1;i<pts.length;i++) totalLen+=Math.hypot(pts[i].x-pts[i-1].x,pts[i].z-pts[i-1].z);
      const cnt=Math.max(1,Math.floor(totalLen/170));
      for(let ci=0;ci<cnt;ci++){ const frac=(((hsh>>(ci*3))%97)/97)*0.8+0.1; let rem=frac*totalLen, px=pts[0].x,pz=pts[0].z,ux2=1,uz2=0;
        for(let si=0;si<pts.length-1;si++){ const dl=Math.hypot(pts[si+1].x-pts[si].x,pts[si+1].z-pts[si].z); if(rem<=dl){ const tt=dl?rem/dl:0; px=pts[si].x+(pts[si+1].x-pts[si].x)*tt; pz=pts[si].z+(pts[si+1].z-pts[si].z)*tt; ux2=(pts[si+1].x-pts[si].x)/(dl||1); uz2=(pts[si+1].z-pts[si].z)/(dl||1); break; } rem-=dl; }
        const side=(ci%2?1:-1)*(1.6+rnd()*1.4); const wx=px-uz2*side, wz=pz+ux2*side; const wr=0.9+rnd()*0.9;
        potPts.push({x:wx,z:wz,r:wr}); worldBits.potholes.push({x:wx,z:wz,r:wr}); } }
    const potGeo=new THREE.CircleGeometry(1,14); potGeo.rotateX(-Math.PI/2);
    const potMesh=new THREE.InstancedMesh(potGeo,new THREE.MeshBasicMaterial({color:0x101215}),Math.max(1,potPts.length));
    potMesh.count=potPts.length; potPts.forEach((pt,i)=>{ dummyI.position.set(pt.x,heightAt(pt.x,pt.z)+0.175,pt.z); dummyI.scale.set(pt.r,1,pt.r); dummyI.rotation.set(0,0,0); dummyI.updateMatrix(); potMesh.setMatrixAt(i,dummyI.matrix); });
    scene.add(potMesh); }

  // River + N2 bridge (spline road crosses water on a parapet deck with pillars)
  { const riverPts=[{x:760,z:1150},{x:830,z:1250},{x:900,z:1330},{x:980,z:1420},{x:1080,z:1500}];
    const rPos=[],rIdx=[]; let rvi=0;
    for(let i=0;i<riverPts.length-1;i++){ const A=riverPts[i],B=riverPts[i+1]; const dl=Math.hypot(B.x-A.x,B.z-A.z)||1, ux=(B.x-A.x)/dl,uz=(B.z-A.z)/dl,nx=-uz,nz=ux;
      const steps=Math.max(2,Math.round(dl/20));
      for(let k=0;k<steps;k++){ const t0=k/steps,t1=(k+1)/steps;
        const p0={x:A.x+(B.x-A.x)*t0,z:A.z+(B.z-A.z)*t0}, p1={x:A.x+(B.x-A.x)*t1,z:A.z+(B.z-A.z)*t1};
        const hw2=6.5;
        rPos.push(p0.x+nx*hw2,heightAt(p0.x+nx*hw2,p0.z+nz*hw2)-0.45,p0.z+nz*hw2, p0.x-nx*hw2,heightAt(p0.x-nx*hw2,p0.z-nz*hw2)-0.45,p0.z-nz*hw2,
                  p1.x+nx*hw2,heightAt(p1.x+nx*hw2,p1.z+nz*hw2)-0.45,p1.z+nz*hw2, p1.x-nx*hw2,heightAt(p1.x-nx*hw2,p1.z-nz*hw2)-0.45,p1.z-nz*hw2);
        rIdx.push(rvi,rvi+2,rvi+1, rvi+2,rvi+3,rvi+1); rvi+=4; } }
    const rGeo=new THREE.BufferGeometry(); rGeo.setAttribute('position',new THREE.Float32BufferAttribute(rPos,3)); rGeo.setIndex(rIdx); rGeo.computeVertexNormals();
    const river=new THREE.Mesh(rGeo,new THREE.MeshStandardMaterial({color:0x2b6cb0,roughness:0.14,metalness:0.05,side:THREE.DoubleSide}));
    river.receiveShadow=true; river.frustumCulled=false; scene.add(river);
    // Bridge parapets + pillars where the N2 (durban->empangeni) crosses the river
    const ekB=['durban','empangeni'].sort().join('|'); const bpts=curves[ekB].pts;
    const concMat=new THREE.MeshStandardMaterial({color:0xa8adb0,roughness:0.85});
    const riverC={x:900,z:1330};
    for(let si=0;si<bpts.length-1;si++){ const P0=bpts[si],P1=bpts[si+1]; const dl=Math.hypot(P1.x-P0.x,P1.z-P0.z)||1, ux=(P1.x-P0.x)/dl,uz=(P1.z-P0.z)/dl,nx=-uz,nz=ux;
      const steps=Math.max(1,Math.round(dl/18));
      for(let k=0;k<steps;k++){ const tt=(k+0.5)/steps; const mx=P0.x+(P1.x-P0.x)*tt, mz=P0.z+(P1.z-P0.z)*tt;
        if(Math.hypot(mx-riverC.x,mz-riverC.z)>34) continue;
        const segLen=dl/steps, yaw=Math.atan2(-uz,ux);
        for(const sd of [-1,1]){ const px=mx+nx*sd*10.4, pz=mz+nz*sd*10.4;
          const par=new THREE.Mesh(new THREE.BoxGeometry(segLen+0.5,0.95,0.4),concMat);
          par.position.set(px,heightAt(mx,mz)+0.6,pz); par.rotation.y=yaw; par.castShadow=true; par.receiveShadow=true; scene.add(par);
          worldBits.colliders.push({x:px,z:pz,hw:0.2,hd:segLen/2,rot:yaw+Math.PI/2}); } } }
    for(const along of [-9,9]){ const px=riverC.x+along*0.8, pz=riverC.z+along*0.35;
      const pil=new THREE.Mesh(new THREE.CylinderGeometry(1.15,1.35,3.6,12),concMat);
      pil.position.set(px,heightAt(px,pz)-1.4,pz); pil.castShadow=true; scene.add(pil);
      worldBits.colliders.push({circle:true,x:px,z:pz,r:1.3}); }
    worldBits.bridge=riverC;
  }
  let railDistC=()=>99; // assigned by the rail block below: distance to nearest rail point
  // --- Railways: ballast beds, rails, sleepers, stations (geometry; trains live in main.js) ---
  { let _gs=1234567; const trnd=()=>{ _gs=(_gs*16807)%2147483647; return (_gs&0xffff)/0xffff; }; // local RNG: must not shift world scatter sequence
    const gravelTex=canvasTexture(256,256,(g,w,h)=>{ g.fillStyle='#7b7264'; g.fillRect(0,0,w,h);
      for(let i=0;i<5200;i++){ g.fillStyle=['#8a8175','#665d50','#9a9284','#574f45','#a39a8b'][i%5]; g.globalAlpha=0.75; g.fillRect(trnd()*w,trnd()*h,1+trnd()*3,1+trnd()*2); }
      g.globalAlpha=0.22; g.fillStyle='#4c453c'; for(let i=0;i<10;i++) g.fillRect(trnd()*w,trnd()*h,14+trnd()*40,8+trnd()*20); g.globalAlpha=1; });
    gravelTex.wrapS=gravelTex.wrapT=THREE.RepeatWrapping; gravelTex.anisotropy=8;
    const ballastMat=new THREE.MeshStandardMaterial({map:gravelTex,color:0xcfc8ba,roughness:1,side:THREE.DoubleSide}); // strip winding faces down: double-side or the bed is invisible from above
    const steelMat=new THREE.MeshStandardMaterial({color:0xd9dde1,roughness:0.24,metalness:0.95,envMapIntensity:1.25,side:THREE.DoubleSide});
    const sleeperMat=new THREE.MeshStandardMaterial({color:0x3d332a,roughness:1});
    const sleeperXf=[]; const gantryXf=[]; const builtStationPts=[]; // station furniture dedupe: converging lines share one set of platforms
    worldBits.railLines=[];
    const railPtsAll=[];
    // Trains get their OWN corridor: push alignment points that fall near a place centre
    // away from that place's taxi rank (rank sits at place+14,+16), so tracks never
    // pierce rank canopies, queues or rank buildings.
    const adjPt=pt=>{ let [x,z]=pt;
      for(const pl of Object.values(PLACES)){ const rx=pl.x+14, rz=pl.z+16; const dx=x-rx, dz=z-rz, d=Math.hypot(dx,dz);
        if(d<38){ if(d<0.01){ x=rx-27; z=rz-30; } else { x=rx+dx/d*38; z=rz+dz/d*38; } } }
      return [x,z]; };
    const roadHalfForInfo=info=> info.freeway?((info.cls||'')[0]==='N'?11:9.5):(info.cls||'').startsWith('R')?7.5:(info.cls||'').startsWith('M')?7:info.surf==='gravel'?4.5:6;
    // Corridor separation: where a rail alignment converges onto a road corridor and runs inside it for a
    // long stretch at a shallow angle (coincident track, not a crossing), shift it to run BESIDE the road.
    const roadSeparate=pts=>{
      if(pts.length<8) return pts;
      const infos=pts.map(pt=>nearestRoadInfo(world,pt.x,pt.z));
      const halfs=infos.map(roadHalfForInfo);
      const signed=pts.map((pt,i)=>(pt.x-infos[i].px)*infos[i].nx+(pt.z-infos[i].pz)*infos[i].nz);
      const angs=pts.map((pt,i)=>{ const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)]; let dx=b.x-a.x,dz=b.z-a.z; const l=Math.hypot(dx,dz)||1; dx/=l; dz/=l; return Math.abs(dx*infos[i].nx+dz*infos[i].nz); });
      const inside=pts.map((pt,i)=>infos[i].dist<halfs[i]+4);
      const keyOf=i=>[infos[i].a,infos[i].b].sort().join('|');
      const out=pts.map(pt=>new THREE.Vector3(pt.x,0,pt.z));
      let i=0;
      while(i<pts.length){
        if(!inside[i]){ i++; continue; }
        let j=i; while(j+1<pts.length&&inside[j+1]) j++;
        let runLen=0; for(let k=i;k<j;k++) runLen+=Math.hypot(pts[k+1].x-pts[k].x,pts[k+1].z-pts[k].z);
        if(runLen>=54){
          const mid=Math.floor((i+j)/2), keyMid=keyOf(mid);
          let same=0,sumAng=0,sumSigned=0;
          for(let k=i;k<=j;k++){ if(keyOf(k)===keyMid) same++; sumAng+=angs[k]; sumSigned+=signed[k]; }
          const meanAng=sumAng/(j-i+1);
          if(same/(j-i+1)>=0.75&&meanAng<0.38){
            const firstAvg=(signed[i]+signed[i+1]+signed[i+2])/3;
            const side=Math.abs(firstAvg)>2?Math.sign(firstAvg):(sumSigned>=0?1:-1);
            const target=side*(halfs[mid]+11);
            const taper=5;
            for(let k=Math.max(0,i-taper);k<=Math.min(pts.length-1,j+taper);k++){
              if(keyOf(k)!==keyMid) continue;
              const dIn=k<i?-(i-k):(k>j?-(k-j):Math.min(k-i,j-k));
              const f=smoothstep(-taper,taper,dIn);
              if(f<=0) continue;
              const delta=target-signed[k];
              out[k].x+=infos[k].nx*delta*f; out[k].z+=infos[k].nz*delta*f; } }
        }
        i=j+1; }
      return out; };
    for(const line of RAIL_LINES){
      let curve=new THREE.CatmullRomCurve3(line.pts.map(q=>adjPt(q)).map(q=>new THREE.Vector3(q[0],0,q[1])),false,'catmullrom',0.15);
      for(let pass=0;pass<2;pass++){ // chords between adjusted control points can still cut past a rank: push samples laterally away (twice: spline sag needs a second pass)
        const rankPts=Object.values(PLACES).map(pl=>[pl.x+14,pl.z+16]);
        const rawPts=curve.getSpacedPoints(Math.max(24,Math.ceil(curve.getLength()/8)));
        const rankPush=rankPts.map(([rx,rz])=>{
          let bi=0,bd=1e18; rawPts.forEach((pt,i)=>{ const d=Math.hypot(pt.x-rx,pt.z-rz); if(d<bd){bd=d;bi=i;} });
          const pa=rawPts[Math.max(0,bi-1)], pb=rawPts[Math.min(rawPts.length-1,bi+1)];
          let tx=pb.x-pa.x, tz=pb.z-pa.z; const tl=Math.hypot(tx,tz)||1; tx/=tl; tz/=tl;
          const px=-tz, pz=tx, sd0=(rx-rawPts[bi].x)*px+(rz-rawPts[bi].z)*pz;
          return {rx,rz,px,pz,side:sd0>=0?-1:1}; });
        const pushed=rawPts.map(pt=>{ let {x,z}=pt;
          for(const {rx,rz,px,pz,side} of rankPush){ if(Math.hypot(x-rx,z-rz)>72) continue;
            const u=(x-rx)*px+(z-rz)*pz, need=48-u*side;
            if(need>0){ x+=px*side*need; z+=pz*side*need; } }
          return new THREE.Vector3(x,0,z); });
        const sepPts=roadSeparate(pushed);
        const dec=[sepPts[0]]; for(let i=3;i<sepPts.length-1;i+=3) dec.push(sepPts[i]); dec.push(sepPts[sepPts.length-1]);
        curve=new THREE.CatmullRomCurve3(dec,false,'catmullrom',0.15); }
      const len=curve.getLength();
      const nS=Math.max(8,Math.ceil(len/6));
      const sp=curve.getSpacedPoints(nS);
      const rows=[];
      for(let i=0;i<=nS;i++){ const p0=sp[Math.max(0,i-1)],p1=sp[Math.min(nS,i+1)];
        let dx=p1.x-p0.x,dz=p1.z-p0.z; const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
        rows.push({x:sp[i].x,z:sp[i].z,nx:-dz,nz:dx,tx:dx,tz:dz,y:heightAt(sp[i].x,sp[i].z)}); }
      { // Formation height + grade separation: the line runs on a raised embankment (as built in real life),
        // and at roads climbs on long approaches to a level bridge PLATEAU spanning the exact road interval
        // (rail head ~8m over the road across the whole carriageway, not just at a centre peak)
        const EMB=line.type==='gautrain'?2.2:(line.type==='shosholoza'?1.5:1.7); // baseline formation above terrain
        const bumpPeak=(line.type==='gautrain'?13.5:(line.type==='shosholoza'?12.0:12.5))-EMB-0.92; // rail head 12-13.5u over the road: proper high viaducts/flyovers, well clear of the tallest vehicles
        const rowStep=len/nS;
        const infos=rows.map(r=>nearestRoadInfo(world,r.x,r.z));
        const spanFlags=rows.map((r,i)=>infos[i].dist<roadHalfForInfo(infos[i])+2.5); // rows over the carriageway + shoulder
        const crossings=[]; let ci0=-1;
        for(let i=0;i<=rows.length;i++){ const on=i<rows.length&&spanFlags[i];
          if(on&&ci0<0) ci0=i;
          if(!on&&ci0>=0){ crossings.push({start:ci0,end:i-1,mid:Math.round((ci0+i-1)/2)}); ci0=-1; } }
        if(ci0>=0) crossings.push({start:ci0,end:rows.length-1,mid:Math.round((ci0+rows.length-1)/2)});
        const bump=new Array(rows.length).fill(0);
        for(const cr of crossings) for(let j=0;j<rows.length;j++){
          const d=j<cr.start?(cr.start-j)*rowStep:(j>cr.end?(j-cr.end)*rowStep:0);
          if(d<110) bump[j]=Math.max(bump[j],bumpPeak*0.5*(1+Math.cos(Math.PI*d/110))); }
        rows.forEach((r,i)=>{ r.gy=r.y; r.y+=bump[i]+EMB; r.bump=bump[i]; });
        line._crossings=crossings; }
      for(const r of rows) railPtsAll.push([r.x,r.z]);
      const stripGeo=(cols,yOff,mat)=>{
        const pp=[],ii=[],uu=[];
        rows.forEach((r,i)=>cols.forEach((c,ci)=>{ pp.push(r.x+r.nx*c, r.y+(Array.isArray(yOff)?yOff[ci]:yOff), r.z+r.nz*c); uu.push(ci/Math.max(1,cols.length-1), i*(len/nS)/3); }));
        for(let i=0;i<rows.length-1;i++) for(let ci=0;ci<cols.length-1;ci++){ const a=i*cols.length+ci,b=a+cols.length; ii.push(a,b,a+1,b,b+1,a+1); }
        const g2=new THREE.BufferGeometry(); g2.setAttribute('position',new THREE.Float32BufferAttribute(pp,3)); g2.setAttribute('uv',new THREE.Float32BufferAttribute(uu,2)); g2.setIndex(ii); g2.computeVertexNormals();
        const m=new THREE.Mesh(g2,mat); m.receiveShadow=true; m.frustumCulled=false; scene.add(m); return m; };
      const bw=line.type==='gautrain'?6.0:6.8; // double track: two lines at +/-1.7 (SA railways run left)
      stripGeo([-bw/2,bw/2],0.75,ballastMat); // raised embankment bed: coarse terrain mesh (46u grid) can poke through a flush strip
      { // embankment slopes down to the ground everywhere EXCEPT the bridge span over a road, where the deck hangs open
        const rowStep0=len/nS; const inSpan=new Array(rows.length).fill(false);
        for(const cr of line._crossings||[]) for(let j=cr.start;j<=cr.end;j++) inSpan[j]=true;
        for(const sd of [-1,1]){ const pp=[],ii=[],uu=[];
          rows.forEach((r,i)=>{ const topY=r.y+0.75, topLat=sd*bw/2; let botY,botLat;
            if(inSpan[i]){ botY=r.y-0.4; botLat=sd*(bw/2+0.8); } // bridge fascia: slope stops at deck underside, road passes underneath
            else { const toeLat=bw/2+Math.max(1.4,(r.y+0.2-r.gy)*1.15);
              const tinfo=nearestRoadInfo(world,r.x+r.nx*sd*toeLat,r.z+r.nz*sd*toeLat);
              if(tinfo.dist<roadHalfForInfo(tinfo)+1){ const wlat=bw/2+0.8;
                const winfo=nearestRoadInfo(world,r.x+r.nx*sd*wlat,r.z+r.nz*sd*wlat);
                if(winfo.dist<roadHalfForInfo(winfo)){ botY=r.y-0.4; botLat=sd*wlat; } // bridge fascia: even a wall would land on the road
                else { botY=r.gy-0.6; botLat=sd*wlat; } } // retaining wall: the earth slope would spill onto the carriageway
              else { botY=r.gy-0.6; botLat=sd*toeLat; } } // 1.15:1 earth slope to ground
            pp.push(r.x+r.nx*topLat,topY,r.z+r.nz*topLat, r.x+r.nx*botLat,botY,r.z+r.nz*botLat);
            uu.push(0,i*rowStep0/3, 1,i*rowStep0/3); });
          for(let i=0;i<rows.length-1;i++){ const a=i*2; ii.push(a,a+2,a+1, a+1,a+2,a+3); }
          const g2=new THREE.BufferGeometry(); g2.setAttribute('position',new THREE.Float32BufferAttribute(pp,3)); g2.setAttribute('uv',new THREE.Float32BufferAttribute(uu,2)); g2.setIndex(ii); g2.computeVertexNormals();
          const m=new THREE.Mesh(g2,ballastMat); m.receiveShadow=true; m.frustumCulled=false; scene.add(m); } }
      { // bridges at crossings: pitched concrete deck slab over the exact road interval, segmented parapets
        // following the grade, piers + abutments just OUTSIDE the carriageway (span ends), never on the road
        const concMat=new THREE.MeshStandardMaterial({color:0xa3a8ab,roughness:0.85});
        const rowStep=len/nS;
        for(const cr of line._crossings||[]){ const r=rows[cr.mid];
          const iA=Math.max(0,cr.start-1), iB=Math.min(rows.length-1,cr.end+1);
          const deck=new THREE.Mesh(new THREE.BoxGeometry(bw+1.6,1.15,Math.hypot(rows[iB].x-rows[iA].x,rows[iB].z-rows[iA].z)+5),concMat);
          deck.position.set(r.x,r.y+0.1,r.z);
          deck.lookAt(r.x+(rows[iB].x-rows[iA].x), r.y+0.1+(rows[iB].y-rows[iA].y), r.z+(rows[iB].z-rows[iA].z));
          deck.castShadow=true; deck.receiveShadow=true; scene.add(deck);
          const segStep=Math.max(1,Math.round(8/rowStep));
          for(let sri=cr.start;;sri+=segStep){ const sr=rows[sri]; const syaw=Math.atan2(sr.tx,sr.tz);
            for(const sd of [-1,1]){ const par=new THREE.Mesh(new THREE.BoxGeometry(0.35,0.6,8.6),concMat);
              par.position.set(sr.x+sr.nx*sd*(bw/2+0.55), sr.y+1.05, sr.z+sr.nz*sd*(bw/2+0.55)); par.rotation.y=syaw; par.castShadow=true; par.receiveShadow=true; scene.add(par); }
            if(sri>=cr.end) break; if(sri+segStep>cr.end) sri=cr.end-segStep; }
          for(const pi2 of [...new Set([iA,iB])]){ const pr=rows[pi2];
            const pinfo=nearestRoadInfo(world,pr.x,pr.z); if(pinfo.dist<roadHalfForInfo(pinfo)+4.0) continue; // never found a pier on/near a carriageway (junctions/line ends): wide clear zone
            const pierH=Math.max(1,(pr.y-0.4)-(pr.gy-0.6)); const pier=new THREE.Mesh(new THREE.BoxGeometry(1.7,pierH,1.7),concMat);
            pier.position.set(pr.x,pr.gy-0.6+pierH/2,pr.z); pier.rotation.y=Math.atan2(pr.tx,pr.tz); pier.castShadow=true; pier.receiveShadow=true; scene.add(pier);
            worldBits.colliders.push({circle:true,x:pr.x,z:pr.z,r:1.2}); }
          for(const ai of [...new Set([iA,iB])]){ const ar=rows[ai];
            let abUnsafe=false;
            for(const sd of [-1,1]) for(const along of [-0.75,0.75]){ const cx=ar.x+ar.nx*sd*(bw/2+0.9)+ar.tx*along, cz=ar.z+ar.nz*sd*(bw/2+0.9)+ar.tz*along; const cinfo=nearestRoadInfo(world,cx,cz); if(cinfo.dist<roadHalfForInfo(cinfo)+3.5){ abUnsafe=true; break; } }
            if(abUnsafe) continue; // never found an abutment on a carriageway
            const abH=Math.max(1,(ar.y-0.4)-(ar.gy-0.6)); const abut=new THREE.Mesh(new THREE.BoxGeometry(bw+1.8,abH,1.5),concMat);
            const ayaw=Math.atan2(ar.tx,ar.tz);
            abut.position.set(ar.x,ar.gy-0.6+abH/2,ar.z); abut.rotation.y=ayaw; abut.castShadow=true; abut.receiveShadow=true; scene.add(abut);
            worldBits.colliders.push({x:ar.x,z:ar.z,hw:(bw+1.8)/2,hd:0.8,rot:ayaw}); } } }
      { // twin rails: two separate strips (inner pair bridge would slab across the gauge)
        for(const rc of [[-2.55,-2.35],[-1.85,-1.65],[1.65,1.85],[2.35,2.55]]) stripGeo(rc,0.92,steelMat); } // rails for both tracks
      for(let d=0;d<len;d+=1.3){ const u=d/len; const pt=curve.getPointAt(u), tan=curve.getTangentAt(u);
        { const rIdx=Math.max(0,Math.min(rows.length-1,Math.round(d/(len/nS)))); const yawS=Math.atan2(tan.x,tan.z);
          for(const so of [-1.7,1.7]) sleeperXf.push({x:pt.x-tan.z*so,z:pt.z+tan.x*so,yaw:yawS,y:rows[rIdx].y+0.86}); } }
      const stationObjs=[];
      for(const [sName,sx,sz] of line.stations){
        let bi=0,bd=1e18; rows.forEach((r,ri)=>{ const dd=Math.hypot(r.x-sx,r.z-sz); if(dd<bd){bd=dd;bi=ri;} });
        const r=rows[bi]; const yaw=Math.atan2(r.tx,r.tz);
        const dupStation=builtStationPts.some(([bx,bz])=>Math.hypot(bx-sx,bz-sz)<11);
        if(!dupStation) builtStationPts.push([sx,sz]);
        if(!dupStation){
        const platMat=new THREE.MeshStandardMaterial({color:0x9aa0a4,roughness:0.9});
        const shelterMat=new THREE.MeshStandardMaterial({color:0x374151,roughness:0.6,metalness:0.4});
        for(const side of [1,-1]){ // side platforms for BOTH tracks (left-hand running: each direction has its own platform face)
          const px2=r.x+r.nx*side*5.0, pz2=r.z+r.nz*side*5.0, py2=r.y; // platform clear of the outer track (centre 1.7 + train halfwidth)
          for(const segOff of [-30,0,30]){ // platform follows the track curve in segments (a single 90u slab would swing into the track on bends)
            const sri=Math.max(0,Math.min(rows.length-1,bi+Math.round(segOff/(len/nS)))); const sr=rows[sri]; const syaw=Math.atan2(sr.tx,sr.tz);
            const px3=sr.x+sr.nx*side*5.0, pz3=sr.z+sr.nz*side*5.0;
            if(roadClash(px3,pz3,sr.y+0.57,9)) continue; // never a platform across a carriageway it is not well above
            const plat=new THREE.Mesh(new THREE.BoxGeometry(3,0.55,31),platMat);
            plat.position.set(px3,sr.y+0.85,pz3); plat.rotation.y=syaw; plat.castShadow=true; plat.receiveShadow=true; scene.add(plat);
            if(!((line._crossings||[]).some(cr=>sri>=cr.start-12&&sri<=cr.end+12))) // no collider at all near bridges: platform is overhead there
              worldBits.colliders.push({x:px3,z:pz3,hw:1.6,hd:15.5,rot:syaw,y0:sr.y+0.57,y1:sr.y+1.13}); } // elevated platform: height-aware, never blocks traffic passing UNDER it
          if(!roadClash(px2,pz2,py2,6)){
            const roof=new THREE.Mesh(new THREE.BoxGeometry(2.6,0.12,30),shelterMat);
            roof.position.set(px2+r.nx*side*0.4,py2+2.6,pz2+r.nz*side*0.4); roof.rotation.y=yaw; roof.castShadow=true; scene.add(roof);
            for(const dz2 of [-12,0,12]){ const post=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,2.6,6),shelterMat);
              const ox=Math.sin(yaw), oz=Math.cos(yaw);
              post.position.set(px2+r.nx*side*0.4+ox*dz2,py2+1.3,pz2+r.nz*side*0.4+oz*dz2); scene.add(post); } } }
        const signTex=canvasTexture(512,96,(g,w,h)=>{ g.fillStyle='#0b3d66'; g.beginPath(); g.roundRect(2,2,w-4,h-4,14); g.fill();
          g.strokeStyle='rgba(255,255,255,0.9)'; g.lineWidth=5; g.stroke();
          g.fillStyle='#fff'; g.font='900 44px Arial'; g.textAlign='center'; g.fillText(sName.toUpperCase(),w/2,62); });
        const board=line.type==='shosholoza'
          ? new THREE.Mesh(new THREE.BoxGeometry(3.6,0.7,0.1),[shelterMat,shelterMat,shelterMat,shelterMat,new THREE.MeshBasicMaterial({map:signTex}),new THREE.MeshBasicMaterial({map:signTex})])
          : new THREE.Mesh(new THREE.PlaneGeometry(3.6,0.7),new THREE.MeshBasicMaterial({map:signTex,side:THREE.DoubleSide}));
        { const px2=r.x+r.nx*6.2, pz2=r.z+r.nz*6.2;
          if(!roadClash(px2,pz2,r.y,4)){ board.position.set(px2,r.y+2.0,pz2); board.rotation.y=yaw+Math.PI/2; scene.add(board); } } }
        stationObjs.push({name:sName,x:sx,z:sz,s:len*bi/nS});
      }
      if(line.type!=='shosholoza'){ // overhead equipment: contact wires over both tracks + portal gantries (pantographs reach y≈5.15)
        const wireMat=new THREE.MeshStandardMaterial({color:0x2b2f33,roughness:0.5,metalness:0.7,side:THREE.DoubleSide});
        for(const rc of [[-1.78,-1.62],[1.62,1.78]]) stripGeo(rc,5.15,wireMat);
        for(let d=24;d<len;d+=48){ const u=d/len; const pt=curve.getPointAt(u), tan=curve.getTangentAt(u);
          const rIdx=Math.max(0,Math.min(rows.length-1,Math.round(d/(len/nS))));
          gantryXf.push({x:pt.x,z:pt.z,yaw:Math.atan2(tan.x,tan.z),y:rows[rIdx].y}); } }
      worldBits.railLines.push({def:line,curve,len,stations:stationObjs,rows,rowsY:rows.map(r=>r.y),rowStep:len/nS});
    }
    { // A station for every town: nearest track point on any line, platform on the town's side.
      const platMat2=new THREE.MeshStandardMaterial({color:0x9aa0a4,roughness:0.9});
      const shelterMat2=new THREE.MeshStandardMaterial({color:0x374151,roughness:0.6,metalness:0.4});
      const allStations=()=>worldBits.railLines.flatMap(rl=>rl.stations.map(s=>[s.x,s.z]));
      for(const pl of Object.values(PLACES)){
        if(allStations().some(([sx,sz])=>Math.hypot(sx-pl.x,sz-pl.z)<25)) continue; // already served
        let best=null;
        for(const rl of worldBits.railLines){ rl.rows.forEach((r,ri)=>{ const d=Math.hypot(r.x-pl.x,r.z-pl.z); if(!best||d<best.d) best={rl,row:r,ri,d}; }); }
        if(!best||best.d>280) continue;
        const {rl,row,ri}=best; const yaw=Math.atan2(row.tx,row.tz);
        const side=((pl.x-row.x)*row.nx+(pl.z-row.z)*row.nz)>=0?1:-1;
        const px2=row.x+row.nx*side*5.0, pz2=row.z+row.nz*side*5.0;
        const platOk=!roadClash(px2,pz2,row.y+0.57,9);
        if(platOk){
          const plat=new THREE.Mesh(new THREE.BoxGeometry(3,0.55,44),platMat2);
          plat.position.set(px2,row.y+0.85,pz2); plat.rotation.y=yaw; plat.castShadow=true; plat.receiveShadow=true; scene.add(plat);
          if(!((rl.def._crossings||[]).some(cr=>ri>=cr.start-12&&ri<=cr.end+12))) worldBits.colliders.push({x:px2,z:pz2,hw:1.6,hd:22,rot:yaw,y0:row.y+0.57,y1:row.y+1.13});
          const plat2=new THREE.Mesh(new THREE.BoxGeometry(3,0.55,44),platMat2); // opposite face for the other direction's left track
          plat2.position.set(row.x-row.nx*side*5.0,row.y+0.85,row.z-row.nz*side*5.0); plat2.rotation.y=yaw; plat2.castShadow=true; plat2.receiveShadow=true; scene.add(plat2);
          if(!((rl.def._crossings||[]).some(cr=>ri>=cr.start-12&&ri<=cr.end+12))) worldBits.colliders.push({x:row.x-row.nx*side*5.0,z:row.z-row.nz*side*5.0,hw:1.6,hd:22,rot:yaw,y0:row.y+0.57,y1:row.y+1.13});
        }
        if(!roadClash(px2,pz2,row.y,6)){
          const roof=new THREE.Mesh(new THREE.BoxGeometry(2.6,0.12,30),shelterMat2);
          roof.position.set(px2+row.nx*side*0.4,row.y+2.6,pz2+row.nz*side*0.4); roof.rotation.y=yaw; roof.castShadow=true; scene.add(roof);
          for(const dz2 of [-12,0,12]){ const post=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,2.6,6),shelterMat2);
            const ox=Math.sin(yaw), oz=Math.cos(yaw);
            post.position.set(px2+row.nx*side*0.4+ox*dz2,row.y+1.3,pz2+row.nz*side*0.4+oz*dz2); scene.add(post); } }
        const sName=pl.name.replace(' CBD','')+' Station';
        const signTex=canvasTexture(512,96,(g,w,h)=>{ g.fillStyle='#0b3d66'; g.beginPath(); g.roundRect(2,2,w-4,h-4,14); g.fill();
          g.strokeStyle='rgba(255,255,255,0.9)'; g.lineWidth=5; g.stroke();
          g.fillStyle='#fff'; g.textAlign='center'; let fs=44; g.font=`900 ${fs}px Arial`;
          while(g.measureText(sName.toUpperCase()).width>470&&fs>18){ fs-=4; g.font=`900 ${fs}px Arial`; }
          g.fillText(sName.toUpperCase(),w/2,62); });
        const board=new THREE.Mesh(new THREE.PlaneGeometry(3.6,0.7),new THREE.MeshBasicMaterial({map:signTex,side:THREE.DoubleSide}));
        if(!roadClash(px2+row.nx*side*1.2,pz2+row.nz*side*1.2,row.y,4)){ board.position.set(px2+row.nx*side*1.2,row.y+2.0,pz2+row.nz*side*1.2); board.rotation.y=yaw+Math.PI/2; scene.add(board); }
        rl.stations.push({name:sName,x:row.x,z:row.z,s:rl.len*ri/Math.max(1,rl.rows.length-1)});
      } }
    { const railGrid=new Map();
      for(const [px,pz] of railPtsAll){ const k=Math.floor(px/20)+','+Math.floor(pz/20); if(!railGrid.has(k)) railGrid.set(k,[]); railGrid.get(k).push([px,pz]); }
      railDistC=(x,z)=>{ let best=99; const cx=Math.floor(x/20), cz=Math.floor(z/20);
        for(let gx=cx-1;gx<=cx+1;gx++) for(let gz=cz-1;gz<=cz+1;gz++){ const arr=railGrid.get(gx+','+gz); if(!arr) continue;
          for(const [px,pz] of arr){ const d=Math.hypot(px-x,pz-z); if(d<best) best=d; } }
        return best; }; }
    if(sleeperXf.length){ const slGeo=new THREE.BoxGeometry(2.3,0.09,0.55);
      const slMesh=new THREE.InstancedMesh(slGeo,sleeperMat,sleeperXf.length);
      const dum=new THREE.Object3D();
      sleeperXf.forEach((s2,i)=>{ dum.position.set(s2.x,s2.y,s2.z); dum.rotation.set(0,s2.yaw,0); dum.scale.set(1,1,1); dum.updateMatrix(); slMesh.setMatrixAt(i,dum.matrix); });
      slMesh.receiveShadow=true; scene.add(slMesh); }
    if(gantryXf.length){ const postGeo=new THREE.BoxGeometry(0.24,5.2,0.24); postGeo.translate(0,2.6,0);
      const beamGeo=new THREE.BoxGeometry(9.0,0.3,0.3);
      const postMat=new THREE.MeshStandardMaterial({color:0x5b6670,roughness:0.5,metalness:0.6});
      const posts=new THREE.InstancedMesh(postGeo,postMat,gantryXf.length*2);
      const beams=new THREE.InstancedMesh(beamGeo,postMat,gantryXf.length);
      const dumG=new THREE.Object3D();
      gantryXf.forEach((g2,i)=>{ const ox=Math.cos(g2.yaw), oz=-Math.sin(g2.yaw); // lateral unit vector of travel
        [-4.2,4.2].forEach((off,k)=>{ dumG.position.set(g2.x+ox*off,g2.y+0.7,g2.z+oz*off); dumG.rotation.set(0,g2.yaw,0); dumG.scale.set(1,1,1); dumG.updateMatrix(); posts.setMatrixAt(i*2+k,dumG.matrix); });
        dumG.position.set(g2.x,g2.y+5.8,g2.z); dumG.rotation.set(0,g2.yaw,0); dumG.scale.set(1,1,1); dumG.updateMatrix(); beams.setMatrixAt(i,dumG.matrix); });
      posts.castShadow=true; beams.castShadow=true; scene.add(posts,beams); }
  }
  // --- Buildings: instanced, district-aware, kept off roads ---
  const colliders=worldBits.colliders;
  const addColliders=(x,z,w,d,rot=0)=>colliders.push({x,z,hw:w/2,hd:d/2,rot});
  const addCircleCollider=(x,z,r)=>colliders.push({circle:true,x,z,r});
  const dummy=new THREE.Object3D();
  const _roadIx=roadIndexFor(world,graph,edges,curves);
  function roadDistC(x,z){ const r=nearestSeg(_roadIx,x,z,true); return r.bs?Math.sqrt(r.best):1e9; }
  // Road half-width by class (same convention as the rail/bridge clearance code).
  const halfForInfo=info=> info.freeway?((info.cls||'')[0]==='N'?11:9.5):(info.cls||'').startsWith('R')?7.5:(info.cls||'').startsWith('M')?7:info.surf==='gravel'?4.5:6;
  // Minimum clearance of an oriented rectangle's footprint from every carriageway edge, rail
  // corridor and building (negative = overlaps a road). Dense sampling catches diagonal roads.
  function rectClearance(x,z,hx,hz,rot=0,margin=2.5,roadOnly=false){
    const cs=Math.cos(rot), sn=Math.sin(rot); let minC=1e9;
    const test=(lx,lz)=>{
      const px=x+lx*cs+lz*sn, pz=z-lx*sn+lz*cs;
      const info=nearestRoadInfo(world,px,pz);
      minC=Math.min(minC, info.dist-halfForInfo(info)-margin);
      if(railDistC(px,pz)<14) minC=-1e3;
    };
    // Sample the whole perimeter every ~3 units (a road crossing the footprint must cross its
    // edge) plus the centre and quarter points, so wide roads cannot slip between samples.
    const NX=Math.max(2,Math.ceil(hx/3.5)), NZ=Math.max(2,Math.ceil(hz/3.5));
    for(let a=-NX;a<=NX&&minC>=-4;a++){ test(a*hx/NX,-hz); test(a*hx/NX,hz); }
    for(let b=-NZ;b<=NZ&&minC>=-4;b++){ test(-hx,b*hz/NZ); test(hx,b*hz/NZ); }
    if(minC>=-4) for(const a of [-1,0,1]) for(const b of [-1,0,1]) test(a*hx,b*hz);
    if(minC<-1e2) return -1e3;
    if(!roadOnly) for(const b of buildings){ // approximate OBB overlap (buildings are boxes, not circles)
      if(Math.abs(b.x-x)<hx+b.w/2+2.5 && Math.abs(b.z-z)<hz+b.d/2+2.5) return -1e3; }
    return minC;
  }
  // Find a clear footprint near (cx,cz): rings of candidates, preferring a spot that is close
  // to the road (for access) but never on it. This is what keeps ranks, fuel stations and large
  // POIs out of the carriageway instead of fighting for space with the roads.
  // Nearest off-carriageway point to a thin object (pole) within maxR: spirals out until clear.
  function clearPoleSpot(x,z,maxR=22){
    for(let r=0;r<=maxR;r+=1.5) for(let ai=0;ai<12;ai++){ const a=ai/12*Math.PI*2;
      const px=x+Math.cos(a)*r, pz=z+Math.sin(a)*r; const inf=nearestRoadInfo(world,px,pz);
      if(inf.dist>=halfForInfo(inf)+1.2) return {x:px,z:pz}; }
    return {x,z};
  }
  function findSpotRect(cx,cz,hx,hz,opts={}){
    const prefer=opts.prefer||40, roadGap=opts.roadGap||16, seed=opts.seed||0, margin=opts.margin??3;
    let best=null,bestScore=-1e9, bestFallback=null, fbScore=-1e9, bestRoad=null, roadScore=-1e9;
    const tryRing=(ring)=>{
      const rad=prefer*(0.5+ring*0.2);
      for(let ai=0;ai<20;ai++){
        const a=ai/20*Math.PI*2+seed*0.7+ring*0.13;
        const x=cx+Math.cos(a)*rad, z=cz+Math.sin(a)*rad;
        if(opts.avoid&&opts.avoid.some(a2=>Math.hypot(a2.x-x,a2.z-z)<a2.r+Math.hypot(hx,hz))) continue;
        const cl=rectClearance(x,z,hx,hz,0,margin);
        if(cl>fbScore){ fbScore=cl; bestFallback={x,z}; }
        // track the best road-only clearance too, so a last resort never lands on a carriageway
        const clr=cl>=0?cl:rectClearance(x,z,hx,hz,0,margin,true);
        if(clr>roadScore){ roadScore=clr; bestRoad={x,z}; }
        if(cl<0) continue;
        const rd=roadDistC(x,z);
        const score=-Math.abs(rd-roadGap)-Math.abs(rad-prefer)*0.15;
        if(score>bestScore){ bestScore=score; best={x,z}; }
      }
    };
    const rings0=opts.rings||10;
    for(let ring=0;ring<rings0;ring++) tryRing(ring);
    // Nothing fully clear nearby: keep widening instead of dropping the facility onto a road or building.
    for(let ring=rings0;ring<Math.min(rings0*3,rings0+26)&&!best;ring++) tryRing(ring);
    if(best) return best;
    if(bestRoad&&roadScore>=0) return bestRoad; // clear of the road even if it clips a building
    return bestFallback||bestRoad||{x:cx+prefer,z:cz};
  }
  function scatter(count, placer){
    const items=[]; let guard=0;
    while(items.length<count && guard<count*30){ guard++;
      const it=placer(); if(!it) continue;
      let ok=true; const need=Math.max(it.clear||22, Math.max(it.w||6,it.d||6)/2+13); if(roadDistC(it.x,it.z)<need) ok=false; if(ok&&railDistC(it.x,it.z)<16+Math.max(it.w||6,it.d||6)/2) ok=false; // rail reserve stays clear (edge-aware)
      // Buildings must not straddle steep slopes (no buried/floating corners on hillsides)
      if(ok&&it.w&&heightAt){ const cs=Math.cos(it.rot||0),sn=Math.sin(it.rot||0); let mn=1e9,mx=-1e9;
        for(const [lx,lz] of [[-it.w/2,-it.d/2],[it.w/2,-it.d/2],[it.w/2,it.d/2],[-it.w/2,it.d/2]]){
          const hh=heightAt(it.x+lx*cs+lz*sn, it.z-lx*sn+lz*cs); if(hh<mn)mn=hh; if(hh>mx)mx=hh; }
        if(mx-mn>2.4) ok=false; }
      if(!ok) continue; items.push(it);
    } return items;
  }
  const clusters=[...Object.values(PLACES),
    {x:-150,z:80,district:'industrial'},{x:150,z:-150,district:'suburban'},{x:-500,z:200,district:'township'}];
  function clusterItem(){
    const c=clusters[Math.floor(rnd()*clusters.length)]; const ang=rnd()*Math.PI*2, r=30+rnd()*210;
    const x=c.x+Math.cos(ang)*r, z=c.z+Math.sin(ang)*r;
    if(c.district==='cbd') return {x,z,w:18+rnd()*22,d:18+rnd()*22,h:30+rnd()*95,rot:Math.floor(rnd()*4)*Math.PI/2,district:'cbd'};
    if(c.district==='township') return {x,z,w:5+rnd()*5,d:5+rnd()*5,h:2.6+rnd()*1.6,rot:rnd()*Math.PI,district:'township'};
    if(c.district==='industrial') return {x,z,w:22+rnd()*30,d:16+rnd()*22,h:7+rnd()*8,rot:(rnd()*0.4-0.2),district:'industrial'};
    return {x,z,w:9+rnd()*6,d:8+rnd()*5,h:3.5+rnd()*3,rot:rnd()*Math.PI,district:'suburban'};
  }
  const buildings=scatter(1350,clusterItem);
  buildings.forEach(b=>{ const cs=Math.cos(b.rot),sn=Math.sin(b.rot); let mn=Infinity;
    for(const [lx,lz] of [[-b.w/2,-b.d/2],[b.w/2,-b.d/2],[b.w/2,b.d/2],[-b.w/2,b.d/2]])
      mn=Math.min(mn,heightAt(b.x+lx*cs+lz*sn, b.z-lx*sn+lz*cs));
    b.gy=mn; });
  // Procedural facades: weathered concrete + window grid (day map + night emissive windows).
  function facadeTextures(tall){
    const W=tall?256:256,Hh=tall?512:256;
    const cols=tall?7:3, rows=tall?14:2;
    const wins=[];
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++) wins.push({r,c,lit:rnd()<0.38,shade:rnd()});
    const map=canvasTexture(W,Hh,(g,w,h)=>{
      g.fillStyle='#e6dfd0'; g.fillRect(0,0,w,h);
      for(let i=0;i<2600;i++){ g.fillStyle=['#d8d0bf','#f0eadb','#c9bfa9'][(i%3)]; g.globalAlpha=0.35; g.fillRect(rnd()*w,rnd()*h,3+rnd()*8,2+rnd()*4); }
      g.globalAlpha=0.5; g.fillStyle='#8a8272';
      for(let i=0;i<22;i++){ const x=rnd()*w; g.fillRect(x,rnd()*h*0.4,2+rnd()*3,40+rnd()*120); } // rain stains
      g.globalAlpha=1;
      const cw=w/cols, chh=h/rows;
      for(const wn of wins){ const x=wn.c*cw+cw*0.18,y=wn.r*chh+chh*0.2,ww=cw*0.64,hh2=chh*0.58;
        g.fillStyle='#e8e4da'; g.fillRect(x-3,y-3,ww+6,hh2+6);
        g.fillStyle=wn.lit?'#ffe1a1':(wn.shade<0.5?'#5b7d8f':'#7496a8'); g.fillRect(x,y,ww,hh2);
        g.fillStyle='rgba(255,255,255,0.35)'; g.fillRect(x,y,ww*0.4,hh2*0.35);
        g.fillStyle='#22303a'; g.fillRect(x+ww/2-1,y,2,hh2); }
      if(!tall){ // door + graffiti strip for houses/shacks
        g.fillStyle='#5b4632'; g.fillRect(w*0.42,h*0.52,w*0.16,h*0.48); g.fillStyle='#c9a227'; g.fillRect(w*0.46,h*0.72,5,5);
        for(let i=0;i<26;i++){ g.fillStyle=['#dc2626','#2563eb','#16a34a','#f59e0b','#ec4899'][i%5]; g.beginPath(); g.arc(rnd()*w,h*0.94,2+rnd()*5,0,7); g.fill(); }
        g.fillStyle='rgba(20,20,20,0.8)'; g.font='bold 17px Arial'; g.fillText(['MZANSI','KASI','JOZI','SOWETO'][Math.floor(rnd()*4)],14,h*0.93);
      }
    });
    const emissiveMap=canvasTexture(W,Hh,(g,w,h)=>{
      g.fillStyle='#000'; g.fillRect(0,0,w,h); const cw=w/cols,chh=h/rows;
      for(const wn of wins){ if(!wn.lit) continue; const x=wn.c*cw+cw*0.18,y=wn.r*chh+chh*0.2; g.fillStyle=wn.shade<0.3?'#ffe9b8':'#ffc86b'; g.fillRect(x,y,cw*0.64,chh*0.58); }
    });
    map.wrapS=map.wrapT=THREE.RepeatWrapping; emissiveMap.wrapS=emissiveMap.wrapT=THREE.RepeatWrapping; map.anisotropy=8;
    return {map,emissiveMap};
  }
  const tallTex=facadeTextures(true), lowTex=facadeTextures(false);
  const mkBMat=t=>new THREE.MeshStandardMaterial({map:t.map,emissiveMap:t.emissiveMap,emissive:new THREE.Color(0xffc98a),emissiveIntensity:0,roughness:0.88,metalness:0.04});
  const tallMat=mkBMat(tallTex), lowMat=mkBMat(lowTex);
  worldBits.buildingMats=[tallMat,lowMat];
  const boxGeo=new THREE.BoxGeometry(1,1,1); boxGeo.translate(0,0.5,0);
  const tallB=buildings.filter(b=>b.h>11), lowB=buildings.filter(b=>b.h<=11);
  const mkInst=(list,mat)=>{ const m=new THREE.InstancedMesh(boxGeo,mat,list.length); m.castShadow=true; m.receiveShadow=false; return m; };
  const tallMesh=mkInst(tallB,tallMat), lowMesh=mkInst(lowB,lowMat);
  const roofBox=new THREE.BoxGeometry(1,1,1); roofBox.translate(0,0.5,0);
  const roofMesh=new THREE.InstancedMesh(roofBox,new THREE.MeshStandardMaterial({roughness:0.9}),tallB.length);
  const roofMeshLow=new THREE.InstancedMesh(new THREE.ConeGeometry(0.74,0.4,4),new THREE.MeshStandardMaterial({roughness:0.85}),lowB.length);
  const palettes={
    cbd:[0xbdd0e2,0xd6dee6,0xaec2d4,0xe2d2b2,0x9db0c4],
    township:[0xf08a5d,0xf2bc74,0x93c47d,0x74b3a0,0xf7dc9f,0xd4655f,0xa8d8f0,0xf2d06b],
    industrial:[0xcac4b8,0xbfae97,0xaebdcf,0xd3cec1],
    suburban:[0xfaecd4,0xf2ddc0,0xffffff,0xf9e2b0,0xe7d4b2,0xdcc0ba],
  };
  const fillInst=(list,mesh,roof)=>{ list.forEach((b,i)=>{ dummy.position.set(b.x,b.gy,b.z); dummy.rotation.set(0,b.rot,0); dummy.scale.set(b.w,b.h,b.d); dummy.updateMatrix(); mesh.setMatrixAt(i,dummy.matrix);
    const pal=palettes[b.district]; mesh.setColorAt(i,new THREE.Color(pal[Math.floor(rnd()*pal.length)]));
    if(roof){ dummy.position.set(b.x,b.gy+b.h,b.z); dummy.scale.set(b.w*0.8,3.0+b.h*0.4,b.d*0.8); dummy.updateMatrix(); roof.setMatrixAt(i,dummy.matrix);
      roof.setColorAt(i,new THREE.Color(b.district==='township'?[0x8d0801,0x6a040f,0x370617][Math.floor(rnd()*3)]: b.district==='cbd'?0x495057:0x7f4f24)); }
    addColliders(b.x,b.z,b.w,b.d,b.rot); }); };
  fillInst(tallB,tallMesh,null); fillInst(lowB,lowMesh,roofMeshLow);
  // Flat roofs for towers (parapets)
  tallB.forEach((b,i)=>{ dummy.position.set(b.x,b.gy+b.h,b.z); dummy.rotation.set(0,b.rot,0); dummy.scale.set(b.w*1.06,1.4,b.d*1.06); dummy.updateMatrix(); roofMesh.setMatrixAt(i,dummy.matrix); roofMesh.setColorAt(i,new THREE.Color(0x5b6670)); });
  scene.add(tallMesh,lowMesh,roofMesh,roofMeshLow); worldBits.colliders=colliders;
  // Backyard rental rooms densifying older township stands (small shacks behind low houses)
  { const shacks=[]; worldBits.yardShacks=shacks;
    for(const b of lowB){ if(b.district!=='township'||shacks.length>=220) continue; if(rnd()>0.42) continue;
      const fx=Math.sin(b.rot),fz=Math.cos(b.rot); const bx=b.x-fx*(b.d/2+3.2), bz=b.z-fz*(b.d/2+3.2);
      { const ri=nearestRoadInfo(world,bx,bz); if(ri.dist<halfForInfo(ri)+4||railDistC(bx,bz)<10) continue; }
      let mn=Infinity,mx=-Infinity; const cs2=Math.cos(b.rot),sn2=Math.sin(b.rot);
      for(const [lx,lz] of [[-2,-2],[2,-2],[2,2],[-2,2]]){ const hh=heightAt(bx+lx*cs2+lz*sn2,bz-lx*sn2+lz*cs2); if(hh<mn)mn=hh; if(hh>mx)mx=hh; }
      if(mx-mn>2.2) continue;
      shacks.push({x:bx,z:bz,gy:mn,rot:b.rot+(rnd()*0.4-0.2),w:3+rnd()*2.2,h:2+rnd()*0.9,d:2.6+rnd()*1.8}); }
    if(shacks.length){ const shackMesh=new THREE.InstancedMesh(boxGeo,new THREE.MeshStandardMaterial({roughness:0.75,metalness:0.25}),shacks.length);
      const shackRoof=new THREE.InstancedMesh(roofMeshLow.geometry,new THREE.MeshStandardMaterial({roughness:0.8,metalness:0.2}),shacks.length);
      const shackCols=[0x9aa5a1,0x7d8a99,0xb08d57,0x8a6f4d,0xa3a380,0x6f7d8c];
      shacks.forEach((s,i)=>{ dummy.position.set(s.x,s.gy,s.z); dummy.rotation.set(0,s.rot,0); dummy.scale.set(s.w,s.h,s.d); dummy.updateMatrix(); shackMesh.setMatrixAt(i,dummy.matrix); shackMesh.setColorAt(i,new THREE.Color(shackCols[Math.floor(rnd()*shackCols.length)]));
        dummy.position.set(s.x,s.gy+s.h,s.z); dummy.scale.set(s.w*1.05,1.1,s.d*1.05); dummy.updateMatrix(); shackRoof.setMatrixAt(i,dummy.matrix); shackRoof.setColorAt(i,new THREE.Color(0x5d6d7e));
        addColliders(s.x,s.z,s.w,s.d,s.rot); });
      shackMesh.castShadow=true; scene.add(shackMesh,shackRoof); worldBits.backyardShacks=shacks.length; } }
  // Yard boundary walls & fences on some residential stands: brick / precast walls, corrugated-iron sheets
  // (township staple) or wire-mesh fencing on poles, always with a gate gap at the front. Solid for cars/peds.
  { let _ys=987654; const yrnd=()=>{ _ys=(_ys*16807)%2147483647; return (_ys&0xffff)/0xffff; };
    const brickTex=canvasTexture(256,128,(g,w,h)=>{ g.fillStyle='#a89a88'; g.fillRect(0,0,w,h);
      const bh=16,bw=42; for(let y=0;y<h/bh;y++){ const off=(y%2)*bw/2; for(let x=-1;x<w/bw+1;x++){ g.fillStyle=['#9c5640','#a85f45','#8f4f3a','#b06a4e','#97543d'][Math.floor(yrnd()*5)]; g.fillRect(x*bw+off+2,y*bh+2,bw-4,bh-4); } }
      g.globalAlpha=0.16; g.fillStyle='#3f3428'; for(let i=0;i<14;i++) g.fillRect(yrnd()*w,yrnd()*h*0.5,3+yrnd()*6,10+yrnd()*30); g.globalAlpha=1; });
    brickTex.wrapS=brickTex.wrapT=THREE.RepeatWrapping; brickTex.repeat.set(3,1);
    const precastTex=canvasTexture(256,128,(g,w,h)=>{ g.fillStyle='#b5b3ad'; g.fillRect(0,0,w,h);
      for(let i=0;i<900;i++){ g.fillStyle=['#a8a69f','#c2c0b8','#9d9b94'][i%3]; g.globalAlpha=0.5; g.fillRect(yrnd()*w,yrnd()*h,2+yrnd()*5,1+yrnd()*3); } g.globalAlpha=1;
      g.fillStyle='#8f8d87'; g.fillRect(0,0,w,5); g.fillRect(0,h-6,w,6); g.fillRect(126,0,4,h); // two-panel joints
      g.fillStyle='rgba(90,88,80,0.35)'; for(let i=0;i<8;i++) g.fillRect(yrnd()*w,0,3+yrnd()*5,20+yrnd()*50); });
    precastTex.wrapS=precastTex.wrapT=THREE.RepeatWrapping;
    const corrTex=canvasTexture(256,128,(g,w,h)=>{ for(let x=0;x<w;x+=16){ const gr=g.createLinearGradient(x,0,x+16,0); gr.addColorStop(0,'#8e97a0'); gr.addColorStop(0.45,'#c9d1d8'); gr.addColorStop(0.75,'#9aa4ad'); gr.addColorStop(1,'#7d868f'); g.fillStyle=gr; g.fillRect(x,0,16,h); }
      g.fillStyle='rgba(122,72,40,0.5)'; for(let i=0;i<16;i++) g.fillRect(yrnd()*w,h*0.7+yrnd()*h*0.28,2+yrnd()*7,3+yrnd()*10); // rust at the foot
      g.fillStyle='rgba(60,64,68,0.6)'; g.fillRect(0,0,w,3); });
    corrTex.wrapS=corrTex.wrapT=THREE.RepeatWrapping; corrTex.repeat.set(2,1);
    const wireTex=canvasTexture(128,128,(g,w,h)=>{ g.clearRect(0,0,w,h); g.strokeStyle='rgba(190,198,205,0.95)'; g.lineWidth=2;
      for(let i=-h;i<w;i+=16){ g.beginPath(); g.moveTo(i,0); g.lineTo(i+h,h); g.stroke(); g.beginPath(); g.moveTo(i+h,0); g.lineTo(i,h); g.stroke(); } });
    wireTex.wrapS=wireTex.wrapT=THREE.RepeatWrapping; wireTex.repeat.set(10,3);
    const brickMat=new THREE.MeshStandardMaterial({map:brickTex,roughness:0.94});
    const precastMat=new THREE.MeshStandardMaterial({map:precastTex,roughness:0.96});
    const corrMat=new THREE.MeshStandardMaterial({map:corrTex,roughness:0.52,metalness:0.38});
    const wireMat=new THREE.MeshStandardMaterial({map:wireTex,transparent:true,alphaTest:0.25,side:THREE.DoubleSide,roughness:0.5,metalness:0.55,color:0xb8c0c6});
    const postMat=new THREE.MeshStandardMaterial({color:0x707880,roughness:0.55,metalness:0.55});
    const panels={brick:[],precast:[],corr:[],wire:[]}; const posts=[]; const yardRects=[];
    const shackList=worldBits.yardShacks||[];
    const toWorld=(b,lx,lz)=>{ const cs=Math.cos(b.rot),sn=Math.sin(b.rot); return {x:b.x+lx*cs+lz*sn,z:b.z-lx*sn+lz*cs}; };
    const insideRect=(x,z,cx,cz,rot,hx,hz,exp=0)=>{ const dx=x-cx,dz=z-cz; if(Math.abs(dx)>hx+hz+exp+2||Math.abs(dz)>hx+hz+exp+2) return false;
      const cs=Math.cos(rot),sn=Math.sin(rot); const lx=dx*cs-dz*sn,lz=dx*sn+dz*cs; return Math.abs(lx)<hx+exp&&Math.abs(lz)<hz+exp; };
    const tintOf=k=>({brick:[0xffffff,0xf3d9c8,0xe2cfc4,0xd8bda8],precast:[0xffffff,0xe8e8e2,0xd8d8d0,0xcfd4d2],corr:[0xffffff,0xd3dde2,0xb9c8bf,0xd8c9a8,0xaebfc9,0xc9b8a3],wire:[0xffffff]}[k][Math.floor(rnd()*4)]||0xffffff);
    let yardCount=0;
    for(const b of lowB){
      if(yardCount>=240) break;
      const isTown=b.district==='township';
      if(!isTown&&b.district!=='suburban') continue;
      if(rnd()>(isTown?0.68:0.72)) continue;
      const mx=(isTown?5.2:5.5)+rnd()*2.6, mz=(isTown?5.2:5.5)+rnd()*2.6;
      const hx=b.w/2+mx, hz=b.d/2+mz;
      const edgePts=[];
      { const corners=[[-hx,-hz],[hx,-hz],[hx,hz],[-hx,hz]];
        for(let e=0;e<4;e++){ const [ax,az]=corners[e],[bx,bz]=corners[(e+1)%4]; const el=Math.hypot(bx-ax,bz-az), n=Math.max(2,Math.round(el/3));
          for(let i2=0;i2<=n;i2++){ const t=i2/n; edgePts.push(toWorld(b,ax+(bx-ax)*t,az+(bz-az)*t)); } } }
      let ok=true,hMin=Infinity,hMax=-Infinity;
      for(const p of edgePts){ const rinfo=nearestRoadInfo(world,p.x,p.z); const rh=rinfo.freeway?((rinfo.cls||'')[0]==='N'?11:9.5):(rinfo.cls||'').startsWith('R')?7.5:(rinfo.cls||'').startsWith('M')?7:rinfo.surf==='gravel'?4.5:6;
        if(rinfo.dist<rh+2.5||railDistC(p.x,p.z)<12){ ok=false; break; } const hh=heightAt(p.x,p.z); if(hh<hMin)hMin=hh; if(hh>hMax)hMax=hh; }
      if(!ok||hMax-hMin>2.4) continue;
      outer: for(const p of edgePts){
        for(const ob of buildings){ if(ob===b) continue; const dx=p.x-ob.x; if(Math.abs(dx)>55) continue; if(Math.abs(p.z-ob.z)>55) continue; if(insideRect(p.x,p.z,ob.x,ob.z,ob.rot,ob.w/2,ob.d/2,1)){ ok=false; break outer; } }
        for(const s of shackList){ if(Math.abs(p.x-s.x)>12||Math.abs(p.z-s.z)>12) continue; if(insideRect(p.x,p.z,s.x,s.z,s.rot,s.w/2,s.d/2,0.6)){ ok=false; break outer; } }
        for(const yr of yardRects){ if(Math.abs(p.x-yr.x)>60||Math.abs(p.z-yr.z)>60) continue; if(insideRect(p.x,p.z,yr.x,yr.z,yr.rot,yr.hx,yr.hz,0.5)){ ok=false; break outer; } } }
      if(!ok) continue;
      const tr2=rnd(); let type,height;
      if(isTown){ type=tr2<0.48?'corr':(tr2<0.8?'brick':'wire'); }
      else { type=tr2<0.5?'precast':(tr2<0.84?'brick':'wire'); }
      height=type==='wire'?1.5:(isTown?1.75:1.85);
      const frontType=(isTown&&type==='corr'&&rnd()<0.5)?'brick':type;
      const thickOf=t=>t==='brick'||t==='precast'?0.26:(t==='corr'?0.1:0.06);
      const gateOff=(rnd()*0.9-0.45)*hx, gateHalf=1.7;
      const runs=[
        {axis:'x',fixed:hz,from:-hx,to:gateOff-gateHalf,front:true},
        {axis:'x',fixed:hz,from:gateOff+gateHalf,to:hx,front:true},
        {axis:'x',fixed:-hz,from:-hx,to:hx},
        {axis:'z',fixed:-hx,from:-hz,to:hz},
        {axis:'z',fixed:hx,from:-hz,to:hz} ];
      for(const run of runs){
        const runLen=run.to-run.from; if(runLen<1.2) continue;
        const rtype=run.front?frontType:type, thick=thickOf(rtype), rH=rtype==='wire'?1.5:height;
        const nPan=Math.max(1,Math.ceil(runLen/6.5)), panLen=runLen/nPan;
        for(let pi2=0;pi2<nPan;pi2++){
          const a=run.from+pi2*panLen, bb=a+panLen, mid=(a+bb)/2;
          const lc=run.axis==='x'?toWorld(b,mid,run.fixed):toWorld(b,run.fixed,mid);
          const la=run.axis==='x'?toWorld(b,a,run.fixed):toWorld(b,run.fixed,a);
          const lb=run.axis==='x'?toWorld(b,bb,run.fixed):toWorld(b,run.fixed,bb);
          const gy0=Math.min(heightAt(la.x,la.z),heightAt(lc.x,lc.z),heightAt(lb.x,lb.z))-0.25;
          const gy1=Math.max(heightAt(la.x,la.z),heightAt(lc.x,lc.z),heightAt(lb.x,lb.z))+rH;
          panels[rtype].push({x:lc.x,z:lc.z,y:gy0,rot:b.rot,sx:run.axis==='x'?panLen+0.08:thick,sy:gy1-gy0,sz:run.axis==='x'?thick:panLen+0.08,col:tintOf(rtype)});
          if(rtype==='wire'){ const pp=toWorld(b,run.axis==='x'?a:run.fixed,run.axis==='x'?run.fixed:a);
            posts.push({x:pp.x,z:pp.z,y:heightAt(pp.x,pp.z)-0.15,rot:b.rot,sx:0.16,sy:rH+0.3,sz:0.16}); } }
        if(rtype==='wire'){ const pp=toWorld(b,run.axis==='x'?run.to:run.fixed,run.axis==='x'?run.fixed:run.to);
          posts.push({x:pp.x,z:pp.z,y:heightAt(pp.x,pp.z)-0.15,rot:b.rot,sx:0.16,sy:rH+0.3,sz:0.16}); }
        const cm=run.axis==='x'?toWorld(b,(run.from+run.to)/2,run.fixed):toWorld(b,run.fixed,(run.from+run.to)/2);
        if(run.axis==='x') addColliders(cm.x,cm.z,runLen,0.55,b.rot); else addColliders(cm.x,cm.z,0.55,runLen,b.rot); }
      for(const gs of [-1,1]){ const gp=toWorld(b,gateOff+gs*gateHalf,hz); // gate posts (both jambs)
        posts.push({x:gp.x,z:gp.z,y:heightAt(gp.x,gp.z)-0.15,rot:b.rot,sx:0.3,sy:height+0.35,sz:0.3}); }
      if(rnd()<0.85){ const a2=0.7+rnd()*0.8; // steel gate left ajar inward
        const hinge=toWorld(b,gateOff-gateHalf,hz);
        const lc2={lx:gateOff-gateHalf+Math.cos(a2)*1.6,lz:hz-Math.sin(a2)*1.6}; const gc=toWorld(b,lc2.lx,lc2.lz);
        panels.wire.push({x:gc.x,z:gc.z,y:heightAt(hinge.x,hinge.z)-0.1,rot:b.rot+a2,sx:3.2,sy:1.4,sz:0.07,col:0xd8dee2}); }
      yardRects.push({x:b.x,z:b.z,rot:b.rot,hx,hz}); yardCount++; }
    const mkPanels=(list,mat,shadow=true)=>{ if(!list.length) return; const m=new THREE.InstancedMesh(boxGeo,mat,list.length);
      list.forEach((p,i)=>{ dummy.position.set(p.x,p.y,p.z); dummy.rotation.set(0,p.rot,0); dummy.scale.set(p.sx,p.sy,p.sz); dummy.updateMatrix(); m.setMatrixAt(i,dummy.matrix); if(p.col!==undefined) m.setColorAt(i,new THREE.Color(p.col)); });
      m.castShadow=shadow; m.receiveShadow=true; scene.add(m); };
    mkPanels(panels.brick,brickMat); mkPanels(panels.precast,precastMat); mkPanels(panels.corr,corrMat);
    mkPanels(panels.wire,wireMat,false); mkPanels(posts,postMat);
    worldBits.yards=yardCount; worldBits.yardList=yardRects; }
  worldBits.tallBuildings=tallB; worldBits.lowBuildings=lowB; worldBits.tallMesh=tallMesh; worldBits.lowMesh=lowMesh;

  // --- Murals & graffiti walls (drawn canvas art on real building faces) ---
  function muralTexture(kind){
    return canvasTexture(512,288,(g,w,h)=>{
      const grads={'protea':['#7c2d12','#431407'],'taxi':['#111827','#312e81'],'amapiano':['#581c87','#111827'],'heritage':['#7f1d1d','#451a03'],'joburg':['#0c4a6e','#082f49'],'graffiti':['#831843','#4c0519']};
      const gr=g.createLinearGradient(0,0,w,h); gr.addColorStop(0,grads[kind][0]); gr.addColorStop(1,grads[kind][1]); g.fillStyle=gr; g.fillRect(0,0,w,h);
      g.fillStyle='rgba(250,204,21,0.9)';
      if(kind==='joburg'){ for(let i=0;i<16;i++){ const bw=22+rnd()*20,bh=60+rnd()*140; g.fillStyle=['#38bdf8','#facc15','#f8fafc','#fb923c'][i%4]; g.fillRect(18+i*30,h-bh,bw,bh);} g.beginPath(); g.arc(w*0.8,56,34,0,7); g.fillStyle='#facc15'; g.fill(); }
      else if(kind==='taxi'){ g.fillStyle='#f8fafc'; g.fillRect(70,110,340,110); g.fillStyle='#2563eb'; g.fillRect(70,150,340,26); g.fillStyle='#111827'; for(let i=0;i<5;i++) g.fillRect(92+i*62,122,44,30); g.beginPath(); g.arc(140,222,26,0,7); g.arc(340,222,26,0,7); g.fill(); }
      else if(kind==='protea'){ for(let p=0;p<12;p++){ const a=p/12*Math.PI*2; g.save(); g.translate(w/2,120); g.rotate(a); g.fillStyle=p%2?'#ec4899':'#fb7185'; g.beginPath(); g.ellipse(0,-62,20,52,0,0,7); g.fill(); g.restore(); } g.beginPath(); g.arc(w/2,120,34,0,7); g.fillStyle='#facc15'; g.fill(); }
      else if(kind==='amapiano'){ g.fillStyle='#fff'; for(let i=0;i<14;i++){ g.fillRect(40+i*32,h-70,i%2?14:20,44);} g.fillStyle='#111827'; for(let i=0;i<9;i++) g.fillRect(62+i*46,h-70,12,28);
        g.fillStyle='#facc15'; for(const [nx,ny] of [[70,58],[112,84],[150,50]]){ g.beginPath(); g.ellipse(nx,ny+26,11,8,-0.4,0,7); g.fill(); g.fillRect(nx+9,ny-22,4,50); g.beginPath(); g.moveTo(nx+9,ny-22); g.quadraticCurveTo(nx+30,ny-14,nx+24,ny+4); g.quadraticCurveTo(nx+16,ny-6,nx+13,ny-10); g.fill(); } }
      else if(kind==='heritage'){ g.beginPath(); g.arc(w*0.78,66,40,0,7); g.fillStyle='#f97316'; g.fill(); g.fillStyle='#14532d'; g.beginPath(); g.moveTo(0,h); g.lineTo(w*0.35,h*0.45); g.lineTo(w*0.62,h*0.72); g.lineTo(w,h*0.4); g.lineTo(w,h); g.fill();
        g.fillStyle='#007749'; g.fillRect(0,h-58,w,13); g.fillStyle='#facc15'; g.fillRect(0,h-45,w,10); g.fillStyle='#de3831'; g.fillRect(0,h-35,w,13); }
      else { for(let i=0;i<90;i++){ g.fillStyle=['#22d3ee','#a3e635','#facc15','#f472b6','#fff'][i%5]; g.beginPath(); g.arc(rnd()*w,rnd()*h*0.7,3+rnd()*9,0,7); g.fill(); } }
      g.fillStyle='rgba(255,255,255,0.95)'; g.strokeStyle='rgba(0,0,0,0.55)'; g.lineWidth=8; g.font='900 44px Arial'; g.textAlign='center';
      const label={'protea':'MZANSI BLOOMS','taxi':'KASI TAXI','amapiano':'AMAPIANO FRIDAYS','heritage':'PROUDLY SA','joburg':'JOZI — JHB','graffiti':'SOWETO!!'}[kind];
      g.strokeText(label,w/2,h-26); g.fillText(label,w/2,h-26);
      for(let i=0;i<26;i++){ g.fillStyle='rgba(255,255,255,0.5)'; g.fillRect(rnd()*w,0,2,10+rnd()*30); } // drips
    });
  }
  const muralTex=['protea','taxi','amapiano','heritage','joburg','graffiti'].map(muralTexture);
  { const youths=buildings.filter(b=>b.district!=='cbd'&&b.h>=2.8);
    for(let i=0;i<46&&i<youths.length;i++){ const b=youths[Math.floor(rnd()*youths.length)];
      const mw=Math.min(20,Math.max(6,b.w*0.85)), mh=Math.min(mw*0.55,b.h*0.66);
      const dirx=Math.sin(b.rot),dirz=Math.cos(b.rot);
      const m=new THREE.Mesh(new THREE.PlaneGeometry(mw,mh),new THREE.MeshStandardMaterial({map:muralTex[i%6],roughness:0.92}));
      m.position.set(b.x+dirx*(b.d/2+0.16), b.gy+b.h*0.44, b.z+dirz*(b.d/2+0.16)); m.rotation.y=b.rot; scene.add(m); worldBits.signs.push(m); } }

  // Trees (instanced trunk+canopy, chunked into 700-unit cells so off-view chunks cull properly)
  const trees=scatter(1150,()=>({x:-3500+rnd()*5000,z:-1700+rnd()*4600,clear:14}));
  const trunkGeo=new THREE.CylinderGeometry(0.16,0.44,3.8,7), trunkMat=new THREE.MeshStandardMaterial({color:0x6b4226,roughness:1});
  const canopyGeo=new THREE.SphereGeometry(2.5,8,6), canopyMat=new THREE.MeshStandardMaterial({color:0x4a7038,roughness:1});
  // GPU wind: sway in the vertex shader (nearly free on instanced canopies), with a gust front that
  // travels across the map rather than every tree moving in lockstep.
  canopyMat.onBeforeCompile=sh=>{
    sh.uniforms.uTime={value:0}; sh.uniforms.uGust={value:0.6};
    sh.vertexShader='uniform float uTime; uniform float uGust;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 iw=vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);
      float hgt=max(0.0,transformed.y+2.5)*0.35;
      float gust=0.55+0.45*sin(uTime*0.55-iw.x*0.018-iw.z*0.022);
      float sway=sin(uTime*1.4+iw.x*0.05+iw.z*0.04)*0.06+sin(uTime*2.3+iw.z*0.07)*0.025;
      transformed.x+=(sway*uGust+gust*0.03)*hgt;
      transformed.z+=cos(uTime*1.1+iw.x*0.03+iw.z*0.05)*0.045*uGust*hgt;`);
    canopyMat.userData.shader=sh; };
  const canopyCols=[0x4a7038,0x5d8a44,0x6b7f3a,0x3f612f,0x71863c];
  const treeChunks=new Map();
  for(const t of trees){ addCircleCollider(t.x,t.z,0.4); const k=Math.floor(t.x/700)+','+Math.floor(t.z/700); if(!treeChunks.has(k)) treeChunks.set(k,[]); treeChunks.get(k).push(t); }
  for(const list of treeChunks.values()){
    const trunk=new THREE.InstancedMesh(trunkGeo,trunkMat,list.length);
    const canopy=new THREE.InstancedMesh(canopyGeo,canopyMat,list.length*5);
    list.forEach((t,i)=>{ const gy=heightAt(t.x,t.z); dummy.rotation.set(0,rnd()*Math.PI,0); dummy.position.set(t.x,gy+1.8,t.z); dummy.scale.set(1,1,1); dummy.updateMatrix(); trunk.setMatrixAt(i,dummy.matrix);
      const s=0.75+rnd()*0.85;
      const spin=rnd()*Math.PI*2, lean=(rnd()-0.5)*0.18;
      dummy.rotation.set(lean,spin,0); dummy.updateMatrix(); trunk.setMatrixAt(i,dummy.matrix);
      // layered crown: a tall central leader plus four asymmetrically placed side blobs
      const blobs=[[0,5.2,0,0.85],[1.45,4.35,0.55,0.78],[-1.35,4.45,-0.6,0.8],[0.4,3.85,-1.5,0.7],[-0.5,4.0,1.45,0.72]];
      const base=new THREE.Color(canopyCols[Math.floor(rnd()*canopyCols.length)]);
      blobs.forEach(([ox,oy,oz,bs],bi)=>{ const a2=spin+bi*1.9;
        dummy.rotation.set(0,a2,0);
        dummy.position.set(t.x+(ox*Math.cos(spin)-oz*Math.sin(spin))*s,gy+oy*s,t.z+(ox*Math.sin(spin)+oz*Math.cos(spin))*s);
        dummy.scale.set(s*bs,s*bs*(bi===0?1.05:0.78),s*bs); dummy.updateMatrix();
        canopy.setMatrixAt(i*5+bi,dummy.matrix);
        const col=base.clone().multiplyScalar(bi===0?1.12:(bi<3?0.95:0.82));
        canopy.setColorAt(i*5+bi,col); }); });
    canopy.castShadow=true; scene.add(trunk,canopy); }
  worldBits.treeWind=canopyMat;

  // Roadside grass tufts: instanced cross-quads along verges, low cost, breaks up the flat ground.
  { const tufts=[];
    for(const [a,b] of edges){ if(surface[[a,b].sort().join('|')]==='highway') continue;
      const A=graph[a],B=graph[b]; const len=Math.hypot(B.x-A.x,B.z-A.z)||1;
      const nx=-(B.z-A.z)/len, nz=(B.x-A.x)/len;
      const n=Math.min(14,Math.floor(len/16));
      for(let i=0;i<n;i++){ const f=(i+0.5)/n, px=A.x+(B.x-A.x)*f, pz=A.z+(B.z-A.z)*f;
        for(const sd of [-1,1]){ if(rnd()<0.35) continue;
          const off=7+rnd()*5, gx=px+nx*sd*off, gz=pz+nz*sd*off;
          const inf=nearestRoadInfo(world,gx,gz); if(inf.dist<6.5) continue;
          tufts.push({x:gx,z:gz,y:heightAt(gx,gz),s:0.5+rnd()*0.7,r:rnd()*6.28}); } } }
    if(tufts.length){
      const gGeo=new THREE.BufferGeometry();
      gGeo.setAttribute('position',new THREE.Float32BufferAttribute([-0.25,0,0,0.25,0,0,0,0.5,0, 0,0,-0.25,0,0,0.25,0,0.5,0],3));
      gGeo.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0.5,1, 0,0,1,0,0.5,1],2));
      gGeo.computeVertexNormals();
      const gMat=new THREE.MeshStandardMaterial({color:0xffffff,alphaMap:(()=>{ const c=document.createElement('canvas'); c.width=c.height=32; const x=c.getContext('2d');
        x.fillStyle='#000'; x.fillRect(0,0,32,32); x.fillStyle='#fff'; for(let i=0;i<5;i++){ const px=4+i*6; x.beginPath(); x.moveTo(px,32); x.lineTo(px+2,6+((i*7)%10)); x.lineTo(px+4,32); x.fill(); } return new THREE.CanvasTexture(c); })(),transparent:true,alphaTest:0.35,side:THREE.DoubleSide,roughness:1});
      const im=new THREE.InstancedMesh(gGeo,gMat,tufts.length); const cols=[0x6f8f45,0x8a9a55,0x5c7a3a,0x9aa063];
      tufts.forEach((g,i)=>{ dummy.position.set(g.x,g.y,g.z); dummy.rotation.set(0,g.r,0); dummy.scale.set(g.s,g.s,g.s); dummy.updateMatrix(); im.setMatrixAt(i,dummy.matrix); im.setColorAt(i,new THREE.Color(cols[Math.floor(rnd()*cols.length)])); });
      im.instanceMatrix.needsUpdate=true; im.frustumCulled=false; scene.add(im); worldBits.grassTufts=tufts.length; }
  }

  // Streetlights along roads (instanced poles + lamp heads emissive at night)
  const lampPts=[];
  for(const [a,b] of edges){ const A=graph[a],B=graph[b]; if(!A||!B) continue;
    const type=surface[[a,b].sort().join('|')]; const hw=(type==='highway'?20:type==='gravel'?8:13)/2;
    const pts=curvePoints(world,a,b); // lamps follow the curved alignment, never the straight chord
    let acc=0, nextAt=85, lampSide=1;
    for(let si=0;si<pts.length-1;si++){ const P0=pts[si],P1=pts[si+1]; const dl=Math.hypot(P1.x-P0.x,P1.z-P0.z)||1, ux=(P1.x-P0.x)/dl,uz=(P1.z-P0.z)/dl,nx=-uz,nz=ux;
      let d=nextAt-acc;
      while(d<dl){ const tt=d/dl, bx=P0.x+(P1.x-P0.x)*tt, bz=P0.z+(P1.z-P0.z)*tt, side=lampSide;
        const px2=bx+nx*side*(hw+2.6), pz2=bz+nz*side*(hw+2.6);
        const li=nearestRoadInfo(world,px2,pz2);
        if(li.dist>=halfForInfo(li)+1.2) lampPts.push({x:px2,z:pz2,dx:-nx*side,dz:-nz*side}); // never plant a pole in a carriageway (junctions, wide freeways)
        lampSide*=-1; nextAt+=85; d=nextAt-acc; }
      acc+=dl; } }
  const poleGeo=new THREE.CylinderGeometry(0.12,0.18,6,5), steelLampMat=new THREE.MeshStandardMaterial({color:0x555f66,roughness:0.6,metalness:0.5});
  const armGeo=new THREE.BoxGeometry(3.4,0.12,0.12); armGeo.translate(1.7,0,0);
  const lampMat=new THREE.MeshStandardMaterial({color:0xffd98a,emissive:0x000000});
  const lampGeoHead=new THREE.SphereGeometry(0.42,8,6);
  const lampChunks=new Map();
  for(const p of lampPts){ addCircleCollider(p.x,p.z,0.35); const k=Math.floor(p.x/700)+','+Math.floor(p.z/700); if(!lampChunks.has(k)) lampChunks.set(k,[]); lampChunks.get(k).push(p); }
  for(const list of lampChunks.values()){
    const poleMesh=new THREE.InstancedMesh(poleGeo,steelLampMat,list.length);
    const armMesh=new THREE.InstancedMesh(armGeo,steelLampMat,list.length);
    const lampMesh=new THREE.InstancedMesh(lampGeoHead,lampMat,list.length);
    list.forEach((p,i)=>{ const gy=heightAt(p.x,p.z); const ry=Math.atan2(-p.dz,p.dx);
      dummy.rotation.set(0,0,0); dummy.scale.set(1,1,1); dummy.position.set(p.x,gy+3,p.z); dummy.updateMatrix(); poleMesh.setMatrixAt(i,dummy.matrix);
      dummy.rotation.set(0,ry,0); dummy.position.set(p.x,gy+5.95,p.z); dummy.updateMatrix(); armMesh.setMatrixAt(i,dummy.matrix);
      dummy.position.set(p.x+p.dx*3.3,gy+5.9,p.z+p.dz*3.3); dummy.updateMatrix(); lampMesh.setMatrixAt(i,dummy.matrix); });
    scene.add(poleMesh,armMesh,lampMesh); }
  worldBits.lampMaterial=lampMat;
  worldBits.rankLights=[];

  // Sign placement: keep signs OFF the carriageway, on physical posts with colliders.
  const steelMat=new THREE.MeshStandardMaterial({color:0x6b7280,roughness:0.55,metalness:0.55});
  const routeKmPreview=r=>{ const A=PLACES[r.from],B=PLACES[r.to]; return A&&B?(Math.hypot(A.x-B.x,A.z-B.z)*0.012).toFixed(0):'?'; };
  const fmtRPreview=r=>Math.round(12+Number(routeKmPreview(r))*9);
  function roadDistAt(x,z){ return roadDistC(x,z); }
  function clearSignSpot(cx,cz,minD=13,halfW=8){
    const offs=[[0,0],[16,9],[-16,11],[11,-18],[-13,-15],[24,-6],[-26,5],[7,24],[-9,-26],[28,20],[-30,-22],[38,2],[-38,-4],[4,36]];
    const footprintClear=(x,z)=>{ for(const [ox,oz] of [[0,0],[halfW,0],[-halfW,0],[0,halfW],[0,-halfW],[halfW*0.7,halfW*0.7],[-halfW*0.7,-halfW*0.7]])
      if(roadDistAt(x+ox,z+oz)<minD) return false; return true; };
    let best=null,bestScore=-1e9;
    for(const [ox,oz] of offs){ const x=cx+ox,z=cz+oz;
      let bd=1e9; for(const b of buildings) bd=Math.min(bd,Math.hypot(b.x-x,b.z-z)-Math.max(b.w,b.d)*0.62);
      if(footprintClear(x,z)&&bd>2) return {x,z};
      const score=Math.min(roadDistAt(x,z)-minD,bd-2); if(score>bestScore){bestScore=score;best={x,z};} }
    return best||{x:cx,z:cz};
  }
  function addSignPosts(x,z,ry,w,panelCentreY){
    const dirx=Math.cos(ry),dirz=-Math.sin(ry);
    for(const sd of [-1,1]){
      // slide the post toward the panel centre until it is off the carriageway (or skip it)
      let px=x+dirx*sd*w*0.36, pz=z+dirz*sd*w*0.36, ok=false;
      for(let f=1;f>=0.15;f-=0.1){ const tx=x+dirx*sd*w*0.36*f, tz=z+dirz*sd*w*0.36*f; const inf=nearestRoadInfo(world,tx,tz);
        if(inf.dist>=halfForInfo(inf)+1.4){ px=tx; pz=tz; ok=true; break; } }
      if(!ok) continue;
      const pgy=heightAt(px,pz);
      const post=new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.18,panelCentreY,7),steelMat);
      post.position.set(px,pgy+panelCentreY/2,pz); post.castShadow=true; scene.add(post);
      addCircleCollider(px,pz,0.3); }
  }
  // --- Signs, taxi ranks, petrol stations, traffic lights ---
  function signPlane(text,sub,w=18,h=5,bg='#0b6e2f',fg='#fff'){
    const tex=canvasTexture(512,144,(g,cw,ch)=>{
      g.fillStyle=bg; const r=18; g.beginPath(); g.roundRect(3,3,cw-6,ch-6,r); g.fill();
      g.strokeStyle='rgba(255,255,255,0.95)'; g.lineWidth=6; g.beginPath(); g.roundRect(12,12,cw-24,ch-24,12); g.stroke();
      g.fillStyle='#facc15'; g.fillRect(24,ch-24,cw-48,6);
      g.fillStyle=fg; g.textAlign='center'; g.font='900 50px Arial'; g.fillText(text,cw/2,64);
      g.font='700 27px Arial'; g.fillStyle='rgba(255,255,255,0.88)'; g.fillText(sub,cw/2,108); });
    const back=new THREE.MeshStandardMaterial({color:0x374151,roughness:0.7,metalness:0.3});
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,0.18),[back,back,back,back,new THREE.MeshBasicMaterial({map:tex}),new THREE.MeshBasicMaterial({map:tex})]);
    return m;
  }
  function billboard(x0,z0,ry,title,sub,bg,fg){
    const spot=clearSignSpot(x0,z0,20); const x=spot.x, z=spot.z;
    const gy=heightAt(x,z);
    const tex=canvasTexture(768,256,(g,cw,ch)=>{
      g.fillStyle=bg; g.fillRect(0,0,cw,ch); g.strokeStyle='rgba(255,255,255,0.9)'; g.lineWidth=10; g.strokeRect(14,14,cw-28,ch-28);
      g.fillStyle=fg; g.textAlign='center'; g.font='900 78px Arial'; g.fillText(title,cw/2,118); g.font='700 42px Arial'; g.fillText(sub,cw/2,192);
      g.fillStyle='#facc15'; g.beginPath(); g.arc(cw-70,54,26,0,7); g.fill(); });
    const panel=new THREE.Mesh(new THREE.BoxGeometry(30,9,0.4),[new THREE.MeshStandardMaterial({color:0x4b5563}),new THREE.MeshStandardMaterial({color:0x4b5563}),new THREE.MeshStandardMaterial({color:0x4b5563}),new THREE.MeshStandardMaterial({color:0x4b5563}),new THREE.MeshBasicMaterial({map:tex}),new THREE.MeshBasicMaterial({map:tex})]);
    panel.position.set(x,gy+10,z); panel.rotation.y=ry; panel.castShadow=true; scene.add(panel); worldBits.signs.push(panel);
    for(const s of [-9,9]){ const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.35,0.45,10,7),new THREE.MeshStandardMaterial({color:0x6b7280,metalness:0.6,roughness:0.45}));
      const px2=x+Math.cos(ry)*s, pz2=z-Math.sin(ry)*s;
      pole.position.set(px2,heightAt(px2,pz2)+5,pz2); pole.castShadow=true; scene.add(pole); addCircleCollider(px2,pz2,0.5); }
  }
  billboard(-160,-430,Math.PI/2,'MZANSI MOTORS','Drive the Kasi way • GP',' #14532d'.trim(),'#ffffff');
  billboard(120,-700,-Math.PI/2,'KASI FM 87.9','Amampiano all day • Joburg',' #7c2d12'.trim(),'#fde68a');
  billboard(-430,180,0.7,'UBUNTU BANK','Banking for every rank • SA','#1e3a8a','#ffffff');
  billboard(240,-420,-0.8,'ENGEN','Open 24h • Diesel • LPG','#e30613','#ffffff');
  billboard(-560,-320,1.2,'PROTEA INSURANCE','Third-party taxi cover','#5b21b6','#ffffff');
  let rankSeed=0; const rankAvoid=[];
  const rankMat={
    asphalt:new THREE.MeshStandardMaterial({color:0x3a3d40,roughness:0.95}),
    gravel:new THREE.MeshStandardMaterial({color:0x6d6556,roughness:1}),
    concrete:new THREE.MeshStandardMaterial({color:0x8f8d84,roughness:0.95}),
    pale:new THREE.MeshStandardMaterial({color:0xa8a596,roughness:0.9}),
    white:new THREE.MeshStandardMaterial({color:0xe8e6dc,roughness:0.7}),
    yellow:new THREE.MeshStandardMaterial({color:0xfacc15,roughness:0.6}),
    blue:new THREE.MeshStandardMaterial({color:0x1d4ed8,roughness:0.6}),
    brick:new THREE.MeshStandardMaterial({color:0x7a3320,roughness:0.9}),
    steel:new THREE.MeshStandardMaterial({color:0x2b3036,metalness:0.6,roughness:0.5}),
    roof:new THREE.MeshStandardMaterial({color:0x4b5563,metalness:0.45,roughness:0.55}),
    line:new THREE.MeshStandardMaterial({color:0xe0dcc0,roughness:0.8}),
    green:new THREE.MeshStandardMaterial({color:0x14532d,roughness:0.8}),
    stallBlue:new THREE.MeshStandardMaterial({color:0x123a6b,roughness:0.8}),
    stallRed:new THREE.MeshStandardMaterial({color:0xa61a10,roughness:0.8}),
  };
  const rankKioskSigns=new Map();
  // A rank forecourt built the SA way: asphalt apron, kerbed pavement on the road side,
  // perimeter wall with brick piers and a gate, a corrugated-roof shelter over benches and
  // route boards, vendor kiosks, entrance signage, bins, bollards, lights and repair patches.
  function buildRankForecourt(rank,p,type,routes,rgy,seed){
    const M=rankMat, formal=type!=='informal';
    const W=formal?44:36, D=formal?30:24, gateHalf=formal?7:6;
    const g=new THREE.Group(); g.position.set(rank.x,rgy,rank.z); scene.add(g);
    // face the gate at the road (the layout only makes sense with the entrance on the road side)
    const inf=nearestRoadInfo(world,rank.x,rank.z);
    const yaw=Math.atan2(inf.px-rank.x,inf.pz-rank.z)||0;
    g.rotation.y=yaw;
    const cs=Math.cos(yaw), sn=Math.sin(yaw);
    const toW=(lx,lz)=>({x:rank.x+lx*cs+lz*sn, z:rank.z-lx*sn+lz*cs});
    const gY=(lx,lz)=>heightAt(rank.x+lx*cs+lz*sn,rank.z-lx*sn+lz*cs)-rgy;
    const bx=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
    const cyl=(r,h,s=8)=>new THREE.CylinderGeometry(r,r,h,s);
    const put=(geo,mat,x,y,z)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; g.add(m); return m; };
    const coll=(lx,lz,w,d)=>{ const c=toW(lx,lz); addColliders(c.x,c.z,w,d,yaw); };
    const rr=seededRandom(seed*31+7);

    // --- apron follows the ground; formal ranks paved, township ranks patched tar/gravel ---
    { const geo=new THREE.PlaneGeometry(W,D,8,8); geo.rotateX(-Math.PI/2);
      const pa=geo.attributes.position;
      for(let i=0;i<pa.count;i++) pa.setY(i,gY(pa.getX(i),pa.getZ(i))+0.03);
      geo.computeVertexNormals();
      const m=new THREE.Mesh(geo,formal?M.asphalt:M.gravel); m.receiveShadow=true; g.add(m); }
    for(let i=0;i<(formal?10:16);i++){ const lx=(rr()*2-1)*(W/2-2), lz=(rr()*2-1)*(D/2-3), py=gY(lx,lz);
      const patch=put(new THREE.PlaneGeometry(0.5+rr()*1.3,0.3+rr()*0.8),formal?M.concrete:M.asphalt,lx,py+0.045,lz);
      patch.rotation.x=-Math.PI/2; patch.rotation.z=rr()*0.8-0.4; patch.castShadow=false; }

    // --- kerbed pavement on the road side, with the gate opening left clear ---
    for(const sx of [-1,1]){ const segW=W/2-gateHalf, cx=sx*(gateHalf+segW/2), py=gY(cx,D/2-0.5);
      put(bx(segW,0.3,0.9),M.pale,cx,py+0.15,D/2-0.45);
      put(bx(segW,0.05,0.12),M.yellow,cx,py+0.32,D/2-0.05); }

    // --- perimeter: brick piers and a low wall, gate at the road ---
    if(formal){
      const wallH=1.15, wallT=0.35, wallZ=D/2-1.8;
      for(const sx of [-1,1]){ const len=W/2-gateHalf, cx=sx*(gateHalf+len/2);
        put(bx(len,wallH,wallT),M.concrete,cx,wallH/2,wallZ); coll(cx,wallZ,len,wallT);
        for(let k=0;k<=Math.round(len/5);k++) put(bx(0.42,2.0,0.5),M.brick,sx*(gateHalf+k*len/Math.round(len/5)),1.0,wallZ); }
      put(bx(W,wallH,wallT),M.concrete,0,wallH/2,-wallZ); coll(0,-wallZ,W,wallT);
      for(let k=0;k<=Math.round(W/5);k++) put(bx(0.42,2.0,0.5),M.brick,-W/2+k*W/Math.round(W/5),1.0,-wallZ);
      for(const sx of [-1,1]){ const len=2*wallZ;
        put(bx(wallT,wallH,len),M.concrete,sx*(W/2-0.6),wallH/2,0); coll(sx*(W/2-0.6),0,wallT,len);
        for(let k=0;k<=Math.round(len/5);k++) put(bx(0.5,2.0,0.42),M.brick,sx*(W/2-0.6),1.0,-wallZ+k*len/Math.round(len/5)); }
    } else {
      const fz=-D/2+1.2;
      for(let k=0;k<=8;k++){ const px=-W/2+2+k*(W-4)/8; put(cyl(0.07,1.6,6),M.steel,px,0.8,fz); }
      put(bx(W-4,0.08,0.08),M.steel,0,1.5,fz); put(bx(W-4,0.08,0.08),M.steel,0,0.9,fz);
      coll(0,fz,W-4,0.2);
    }
    for(const sx of [-1,1]) for(const o of [0.5,1.8]){ const bxp=sx*(gateHalf-o), bz=D/2-2.2, by=gY(bxp,bz);
      put(cyl(0.16,0.95,12),M.pale,bxp,by+0.48,bz); const c=toW(bxp,bz); addCircleCollider(c.x,c.z,0.25); }

    // --- shelter: steel posts, roof beams, corrugated roof, benches ---
    const shW=formal?20:10, shD=formal?5:4, shX=formal?-2:-4, shZ=formal?-9.5:-6.5, shH=formal?3.5:3.0;
    const postN=formal?4:2, postXs=[]; for(let i=0;i<=postN;i++) postXs.push(shX-shW/2+i*shW/postN);
    for(const px of postXs) for(const pz of [shZ-shD/2+0.3, shZ+shD/2-0.3]){ const yy=gY(px,pz);
      put(cyl(0.11,shH,8),M.steel,px,yy+shH/2,pz); const c=toW(px,pz); addCircleCollider(c.x,c.z,0.18); }
    for(const pz of [shZ-shD/2+0.3, shZ+shD/2-0.3]) put(bx(shW,0.16,0.16),M.steel,shX,shH+0.05,pz);
    for(const px of postXs) put(bx(0.14,0.14,shD-0.6),M.steel,px,shH+0.05,shZ);
    put(bx(shW+0.8,0.14,shD+0.6),M.roof,shX,shH+0.2,shZ);
    for(let i=0;i<Math.floor((shW+0.8)/0.35);i++) put(bx(0.045,0.05,shD+0.5),M.steel,shX-shW/2-0.3+i*0.35,shH+0.3,shZ);
    for(let b=0;b<(formal?3:2);b++){ const bxp=shX-6+b*6, byy=gY(bxp,shZ);
      put(bx(2.0,0.13,0.42),M.steel,bxp,byy+0.65,shZ+0.6);
      for(const dx of [-0.75,0.75]) put(bx(0.08,0.52,0.08),M.steel,bxp+dx,byy+0.4,shZ+0.6); }

    // --- office and toilets (formal sites) ---
    if(formal){
      const ox=-16, oz=-11, oy=gY(ox,oz);
      put(bx(8,3.2,4.5),M.blue,ox,oy+1.6,oz); coll(ox,oz,8,4.5);
      put(bx(5,0.4,0.6),M.pale,ox,oy+1.3,oz+2.4);
      const os=signPlane('RANK OFFICE','PERMITS • FEES • ASSOCIATION',9,2.2,'#1d4ed8'); os.position.set(ox,oy+4.1,oz+2.6); g.add(os); worldBits.signs.push(os);
      const tx=17, tz=-11, ty=gY(tx,tz);
      put(bx(6,2.6,3),M.pale,tx,ty+1.3,tz); coll(tx,tz,6,3);
    }

    // --- vendor kiosks ---
    const kiosk=(lx,lz,mat,label)=>{
      const ky=gY(lx,lz);
      put(bx(2.7,2.1,1.6),mat,lx,ky+1.05,lz);
      put(bx(1.75,0.72,0.05),M.steel,lx,ky+1.35,lz+0.82);
      put(bx(2.45,0.14,0.42),M.pale,lx,ky+0.92,lz+0.95);
      put(bx(3.0,0.18,1.9),M.yellow,lx,ky+2.22,lz);
      let sm=rankKioskSigns.get(label);
      if(!sm){ const tex=canvasTexture(256,64,(c,w,h)=>{ c.fillStyle='#111827'; c.fillRect(0,0,w,h); c.fillStyle='#facc15'; c.textAlign='center'; c.font='900 40px Arial'; c.fillText(label,w/2,46); }); sm=new THREE.MeshBasicMaterial({map:tex}); rankKioskSigns.set(label,sm); }
      const sp=new THREE.Mesh(new THREE.PlaneGeometry(2.2,0.5),sm); sp.position.set(lx,ky+2.35,lz+0.96); g.add(sp);
      for(const dx of [-0.75,0.75]) put(bx(0.45,0.55,0.45),M.green,lx+dx,ky+0.28,lz+1.05);
      coll(lx,lz,2.7,1.6);
    };
    kiosk(-W/2+4,4,M.stallBlue,'VETKOEK');
    kiosk(W/2-4,4,M.stallRed,'PHONE REPAIRS');

    // --- streetlights, bins ---
    for(const sx of [-1,1]){ const lx=sx*(W/2-2), lz=D/2-4, ly=gY(lx,lz);
      put(cyl(0.09,6.0,8),M.steel,lx,ly+3.0,lz);
      put(bx(1.0,0.09,0.09),M.steel,lx-sx*0.5,ly+5.95,lz);
      put(bx(0.55,0.16,0.28),M.yellow,lx-sx*1.0,ly+5.9,lz);
      const c=toW(lx,lz); addCircleCollider(c.x,c.z,0.2); }
    for(const [bxp,bzp] of [[-W/2+2,-D/2+3],[W/2-2,-D/2+3],[2,D/2-3]]){ const by=gY(bxp,bzp);
      put(cyl(0.34,1.15,16),M.green,bxp,by+0.62,bzp); put(cyl(0.37,0.1,16),M.steel,bxp,by+1.22,bzp); }

    // --- entrance sign and regulatory boards ---
    const rprov=provinceAt(p.x,p.z,PLACES);
    const langMap={Gauteng:'SEŠFIKILE • RANK','KwaZulu-Natal':'ISITESHI • RANK','Western Cape':'RANK • STASIE','Eastern Cape':'IRANKI • RANK'};
    const dests=routes.map(r=>PLACES[r.to].name.split(' ')[0]).join(' • ')||'ALL ROUTES';
    { const sz=D/2-2.4;
      for(const sx of [-4,4]) put(cyl(0.12,5.0,8),M.steel,sx,2.5,sz);
      const rs=signPlane(p.name.toUpperCase()+' RANK',(langMap[rprov]||'TAXI RANK')+' • '+dests,18,4.2,'#111827','#facc15');
      rs.position.set(0,5.4,sz); g.add(rs); worldBits.signs.push(rs); }
    { const ix=-W/2+1.2, iz=6, iy=gY(ix,iz);
      put(cyl(0.06,2.2,6),M.steel,ix,iy+1.1,iz);
      const ib=signPlane('RANK','ENTRANCE',3.2,1.6,'#facc15','#111827'); ib.position.set(ix,iy+2.6,iz); ib.rotation.y=Math.PI/2; g.add(ib); worldBits.signs.push(ib); }
    { const ix=W/2-1.2, iz=5, iy=gY(ix,iz);
      put(cyl(0.06,2.2,6),M.steel,ix,iy+1.1,iz);
      const np=signPlane('NO','PARKING',3.0,1.5,'#f8fafc','#dc2626'); np.position.set(ix,iy+2.5,iz); np.rotation.y=-Math.PI/2; g.add(np); worldBits.signs.push(np); }

    // --- loading bays by route: painted bay, stop line and a route board at the head ---
    const bays=[];
    const bayN=Math.max(1,Math.min(5,routes.length||1)), baySpacing=formal?5.6:5.0, bayZ=formal?-2.5:-1.5;
    for(let i=0;i<bayN;i++){
      const r=routes[i], bxp=(i-(bayN-1)/2)*baySpacing, py=gY(bxp,bayZ);
      for(const s of [-1,1]){ const ln=put(new THREE.PlaneGeometry(0.11,8),M.line,bxp+s*2.2,py+0.05,bayZ); ln.rotation.x=-Math.PI/2; ln.castShadow=false; }
      const sl=put(new THREE.PlaneGeometry(4.4,0.12),M.white,bxp,py+0.06,bayZ+4.0); sl.rotation.x=-Math.PI/2; sl.castShadow=false;
      const label=r?(PLACES[r.to]?.name||r.to).split(' ')[0]:'ALL ROUTES';
      const board=signPlane(label.toUpperCase(),r?`${routeKmPreview(r)} KM • FARE ${fmtRPreview(r)}`:'LOCAL',4.4,1.4,'#111827','#facc15');
      board.position.set(bxp,py+2.2,bayZ-5.2); g.add(board); worldBits.signs.push(board);
      for(const s of [-1,1]) put(cyl(0.05,2.0,6),M.steel,bxp+s*1.8,py+1.0,bayZ-5.2);
      const wp=toW(bxp,bayZ);
      bays.push({routeId:r?.id||null,dest:r?.to||null,x:wp.x,z:wp.z,yaw});
    }

    // merge the static forecourt by material; keep multi-material signs
    const keep=new Set();
    g.traverse(o=>{ if(o.isMesh&&Array.isArray(o.material)) keep.add(o); });
    mergeStaticMeshes(THREE,g,keep);
    return {bays};
  }
  for(const p of Object.values(PLACES)){
    const spot=clearSignSpot(p.x+16,p.z-14,13,11); const pgy=heightAt(spot.x,spot.z);
    const s=signPlane(p.name, p.district==='cbd'?'GAUTENG • N1 / M1':p.district.toUpperCase()+' • SOUTH AFRICA',22,6, p.district==='township'?'#b45309':'#14532d');
    s.position.set(spot.x,pgy+8,spot.z); s.rotation.y=Math.atan2(p.x-spot.x,p.z-spot.z); scene.add(s); worldBits.signs.push(s);
    addSignPosts(spot.x,spot.z,s.rotation.y,22,8);
    // Rank for every named place. Type drives the layout: formal paved bays with shelters and
    // an office, informal township patches with looser order, interchange ranks by stations/malls.
    const rspot=findSpotRect(p.x,p.z,22,16,{prefer:56,roadGap:20,seed:rankSeed++,avoid:rankAvoid,rings:22});
    const type=p.district==='township'?'informal':(p.district==='cbd'||p.district==='suburban')?'formal':'interchange';
    const rank={placeId:p.id,name:p.name,x:rspot.x,z:rspot.z,type}; const rgy=heightAt(rank.x,rank.z); rank.y=rgy;
    rankAvoid.push({x:rank.x,z:rank.z,r:22});
    const routes=ROUTES.filter(r=>r.from===p.id);
    const dests=routes.map(r=>PLACES[r.to].name.split(' ')[0]).join(' • ')||'ALL ROUTES';

    const rankScene=buildRankForecourt(rank,p,type,routes,rgy,rankSeed);
    rank.bays=rankScene.bays;
    // Rank hawkers: stalls around the perimeter, with a vendor behind each. Cheap boxes/cylinders.
    rank.hawkers=[];
    const hawkDefs=[HAWKERS[rankSeed%HAWKERS.length],HAWKERS[(rankSeed+2)%HAWKERS.length],HAWKERS[(rankSeed+5)%HAWKERS.length]];
    for(let h=0;h<hawkDefs.length;h++){
      const hw=hawkDefs[h], ha=rankSeed*1.7+h*2.1;
      const hx=rank.x+Math.cos(ha)*(type==='informal'?12:14), hz=rank.z+Math.sin(ha)*(type==='informal'?9:10);
      const inf=nearestRoadInfo(world,hx,hz); if(inf.dist<halfForInfo(inf)+2) continue;
      const hy=heightAt(hx,hz);
      const stall=new THREE.Group();
      const box=new THREE.Mesh(new THREE.BoxGeometry(1.6,0.8,0.9),new THREE.MeshStandardMaterial({color:hw.colors[0],roughness:0.8})); box.position.y=0.45; stall.add(box);
      const canopy=new THREE.Mesh(new THREE.BoxGeometry(2,0.08,1.2),new THREE.MeshStandardMaterial({color:hw.colors[1],roughness:0.9})); canopy.position.y=1.9; stall.add(canopy);
      for(const sx of [-0.8,0.8]){ const post=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,1.9,6),steelMat); post.position.set(sx,0.95,0); stall.add(post); }
      for(let ci=0;ci<3;ci++){ const good=new THREE.Mesh(new THREE.SphereGeometry(0.1,6,5),new THREE.MeshStandardMaterial({color:hw.colors[ci%3],roughness:0.7})); good.position.set(-0.4+ci*0.4,1.0,0); stall.add(good); }
      // type-specific art
      if(hw.id==='braai'){ const drum=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.38,0.6,10),new THREE.MeshStandardMaterial({color:0x3f3f46,metalness:0.6,roughness:0.6})); drum.position.set(0.5,0.35,0.7); stall.add(drum);
        const meat=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.05,0.2),new THREE.MeshStandardMaterial({color:0x7c2d12,roughness:0.8})); meat.position.set(0.5,0.68,0.7); stall.add(meat); }
      if(hw.id==='barber'){ const chair=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.5,0.5),new THREE.MeshStandardMaterial({color:0x111827,roughness:0.6})); chair.position.set(0.4,0.45,0.8); stall.add(chair);
        const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,1.2,8),new THREE.MeshStandardMaterial({color:0xef4444,roughness:0.5})); pole.position.set(0.95,0.7,0.8); stall.add(pole); }
      if(hw.id==='airtime'||hw.id==='charger'){ for(let p=0;p<3;p++){ const phone=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.16,0.02),new THREE.MeshStandardMaterial({color:0x1f2937,roughness:0.4})); phone.position.set(-0.3+p*0.3,0.95,0.35); stall.add(phone); } }
      if(hw.id==='drinks'){ for(let b=0;b<4;b++){ const bottle=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,0.28,8),new THREE.MeshStandardMaterial({color:hw.colors[b%3],roughness:0.3,transparent:true,opacity:0.8})); bottle.position.set(-0.45+b*0.3,1.02,0.15); stall.add(bottle); } }
      if(hw.id==='shoes'){ for(let s2=0;s2<3;s2++){ const shoe=new THREE.Mesh(new THREE.BoxGeometry(0.22,0.1,0.36),new THREE.MeshStandardMaterial({color:0x111827,roughness:0.8})); shoe.position.set(-0.4+s2*0.4,1.0,0.2); stall.add(shoe); } }
      stall.position.set(hx,hy,hz); stall.rotation.y=Math.atan2(rank.x-hx,rank.z-hz); scene.add(stall);
      // vendor: simple figure (one capsule + head + hi-vis or coloured apron)
      const vend=new THREE.Group();
      const body=new THREE.Mesh(new THREE.CapsuleGeometry(0.2,0.6,4,8),new THREE.MeshStandardMaterial({color:hw.colors[2],roughness:0.9})); body.position.y=1.05; vend.add(body);
      const head=new THREE.Mesh(new THREE.SphereGeometry(0.18,10,8),new THREE.MeshStandardMaterial({color:0x7a4a21,roughness:0.7})); head.position.y=1.72; vend.add(head);
      const arm=new THREE.Mesh(new THREE.CapsuleGeometry(0.05,0.45,3,6),new THREE.MeshStandardMaterial({color:hw.colors[2],roughness:0.9})); arm.position.set(0.25,1.2,0); arm.rotation.z=0.5; vend.add(arm);
      vend.position.set(hx-0.9,hy,hz+0.4); vend.rotation.y=stall.rotation.y; scene.add(vend);
      rank.hawkers.push({id:hw.id,label:hw.label,price:hw.price,stall,vendor:vend,arm,x:hx,z:hz});
    }
    // Security guard at formal/interchange ranks (visible association presence)
    // Interchange ranks get a second level: a pedestrian bridge over the road with stairs and
    // a raised concourse connecting the rank to the station/mall side (the Northgate direction).
    if(type==='interchange'){
      const deckMat=new THREE.MeshStandardMaterial({color:0x9aa3ad,roughness:0.85});
      const deck=new THREE.Mesh(new THREE.BoxGeometry(30,0.7,5),deckMat);
      deck.position.set(rank.x,rgy+5.6,rank.z-14); deck.castShadow=true; scene.add(deck);
      for(const s of [-1,1]){
        const stairs=new THREE.Mesh(new THREE.BoxGeometry(5,0.5,7),deckMat);
        stairs.position.set(rank.x+s*13,rgy+2.8+ s*1.4,rank.z-14); stairs.rotation.x=s*0.32; stairs.castShadow=true; scene.add(stairs);
        for(const dx of [-14,14]){ const col=new THREE.Mesh(new THREE.CylinderGeometry(0.4,0.5,5.6,8),steelMat);
          col.position.set(rank.x+dx,rgy+2.8,rank.z-14); scene.add(col); addCircleCollider(rank.x+dx,rank.z-14,0.5); }
        const rail=new THREE.Mesh(new THREE.BoxGeometry(30,0.9,0.2),steelMat); rail.position.set(rank.x,rgy+6.4,rank.z-14-(s>0?2.5:-2.5)); scene.add(rail); }
      const isign=signPlane('PEDESTRIAN BRIDGE','STATION • MALL • RANK',10,2,'#14532d'); isign.position.set(rank.x,rgy+6.9,rank.z-11.5); scene.add(isign);
      rank.levels=2;
    } else rank.levels=1;
    // Umbrellas under the shelter — raised only when it rains (toggled from main.js).
    rank.umbrellas=[];
    for(let u=0;u<3;u++){
      const ux=rank.x-6+u*4, uz=rank.z+5+u*1.5;
      const um=new THREE.Group();
      const cone=new THREE.Mesh(new THREE.ConeGeometry(0.55,0.35,9),new THREE.MeshStandardMaterial({color:[0x1d4ed8,0xdc2626,0x111827][u],roughness:0.85}));
      cone.position.y=1.9; um.add(cone);
      const stick=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,1.8,5),steelMat); stick.position.y=1.0; um.add(stick);
      um.position.set(ux,heightAt(ux,uz),uz); um.visible=false; scene.add(um); rank.umbrellas.push(um);
    }
    if(type!=='informal'){ const gx=rank.x+12,gz=rank.z+4;
      const guard=new THREE.Group();
      const gb=new THREE.Mesh(new THREE.CapsuleGeometry(0.22,0.65,4,8),new THREE.MeshStandardMaterial({color:0x1e3a8a,roughness:0.85})); gb.position.y=1.1; guard.add(gb);
      const gh=new THREE.Mesh(new THREE.SphereGeometry(0.19,10,8),new THREE.MeshStandardMaterial({color:0x5c3317,roughness:0.7})); gh.position.y=1.8; guard.add(gh);
      const gc=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.2,0.1,10),new THREE.MeshStandardMaterial({color:0x111827})); gc.position.y=1.95; guard.add(gc);
      guard.position.set(gx,heightAt(gx,gz),gz); scene.add(guard); rank.guard=guard; }
    worldBits.ranks.push(rank);
  }
  for(const sec of sections||[]){ const spot=clearSignSpot(sec.x,sec.z,17,9); const sgy=heightAt(spot.x,spot.z);
    const ss=signPlane(sec.name.toUpperCase(), sec.kind==='informal'?'INFORMAL EXT • GRAVEL TRACKS':sec.kind==='rdp'?'RDP EXTENSION • TAXI ROUTE':'OLD SECTION • TAXI ROUTE',18,4.2,'#7c2d12','#ffffff');
    ss.position.set(spot.x,sgy+5,spot.z); ss.rotation.y=Math.atan2(sec.x-spot.x,sec.z-spot.z); scene.add(ss); worldBits.signs.push(ss);
    addSignPosts(spot.x,spot.z,ss.rotation.y,18,5); }
  // --- Fuel stations: full-service SA forecourts ---
  // Structure follows a real SA forecourt: a canopy with a branded fascia over raised
  // pump islands, a tall price pylon facing the road, a glass-fronted shop, air/water,
  // toilets, bins, bollards, a car wash and hawkers where they belong, and a worn slab
  // with oil stains. Brands are named descriptively and use their real colour identities.
  worldBits.petrols=[];
  const FUEL_BRANDS=[
    {name:'ENGEN',primary:0xe30613,accent:0xffffff},
    {name:'SHELL',primary:0xf5c518,accent:0xd71920},
    {name:'BP',primary:0x0a7d38,accent:0xf5c518},
    {name:'TOTAL',primary:0xe30613,accent:0x1d4ed8},
    {name:'SASOL',primary:0x0b4ea2,accent:0xf5c518},
    {name:'CALTEX',primary:0xd71920,accent:0x1d4ed8}];
  // The same components at different scales: township stop, city forecourt, mall site,
  // highway service centre, truck stop and rural farm stop.
  const FUEL_TYPES={
    township_small:{canopy:[14,9],clearance:4.8,islands:2,per:1,shop:[9,5,3.2],pylon:6,wash:true,bars:true,hawker:true,toilets:false},
    urban_standard:{canopy:[22,12],clearance:5.0,islands:3,per:2,shop:[14,7,3.5],pylon:8,wash:false,bars:false,hawker:false,toilets:true},
    mall_forecourt:{canopy:[20,12],clearance:5.0,islands:3,per:2,shop:[14,8,3.6],pylon:8,wash:true,bars:false,hawker:false,toilets:false},
    highway_service_centre:{canopy:[40,16],clearance:5.4,islands:4,per:3,shop:[20,10,4.0],pylon:14,wash:false,bars:false,hawker:false,toilets:true},
    truck_stop:{canopy:[30,18],clearance:5.8,islands:3,per:3,shop:[12,8,3.6],pylon:16,wash:false,bars:false,hawker:false,toilets:true},
    rural_farm_stop:{canopy:[9,7],clearance:4.6,islands:1,per:2,shop:[9,6,3.2],pylon:5,wash:false,bars:true,hawker:false,toilets:false}};
  const FUEL_TYPE_OVERRIDE={musina:'highway_service_centre',upington:'rural_farm_stop',mthatha:'urban_standard'};
  const fuelTypeFor=p=>FUEL_TYPE_OVERRIDE[p.id]||(p.district==='township'?'township_small':p.district==='suburban'?'mall_forecourt':p.district==='industrial'?'truck_stop':'urban_standard');
  const fuelLayout=T=>{ const cw=T.canopy[0],cd=T.canopy[1],shopW=T.shop[0],shopD=T.shop[1];
    const zFront=cd/2+7, shopZ=-cd/2-2-shopD/2, zBack=shopZ-shopD/2-2;
    return {cw,cd,shopW,shopD,zFront,shopZ,zBack,padW:Math.max(cw,shopW)+14,padD:zFront-zBack}; };
  const fuelMatCache=new Map();
  const fuelMat=(col,extra)=>{ const key=col+'|'+JSON.stringify(extra||{}); let m=fuelMatCache.get(key);
    if(!m){ m=new THREE.MeshStandardMaterial({color:col,...(extra||{})}); fuelMatCache.set(key,m); } return m; };
  const fuelGlass=new THREE.MeshStandardMaterial({color:0x8cafbe,roughness:0.05,metalness:0.1,transparent:true,opacity:0.35});
  const fuelStain=new THREE.MeshBasicMaterial({color:0x0f0f0f,transparent:true,opacity:0.32,depthWrite:false});
  const fuelPriceTex=new Map();
  const priceTex=b=>{ if(fuelPriceTex.has(b.name)) return fuelPriceTex.get(b.name);
    const base=22.4+([...b.name].reduce((a,c)=>a+c.charCodeAt(0),0)%9)/10;
    const t=canvasTexture(256,384,(g,w,h)=>{
      g.fillStyle='#'+b.primary.toString(16).padStart(6,'0'); g.fillRect(0,0,w,h);
      g.fillStyle='#fff'; g.textAlign='center'; g.font='900 54px Arial'; g.fillText(b.name,w/2,66);
      g.fillStyle='#111827'; g.fillRect(12,84,w-24,h-116);
      [['ULP 93',base],['ULP 95',base+0.14],['DIESEL 50',base-0.55]].forEach(([lab,pr],i)=>{ const y=150+i*84;
        g.fillStyle='#f8fafc'; g.textAlign='left'; g.font='700 28px Arial'; g.fillText(lab,24,y);
        g.textAlign='right'; g.fillStyle='#fbbf24'; g.font='900 38px Arial'; g.fillText(pr.toFixed(2),w-24,y); });
      g.fillStyle='#9ca3af'; g.textAlign='center'; g.font='700 18px Arial'; g.fillText('PER LITRE • INCL.',w/2,h-22);
    });
    fuelPriceTex.set(b.name,t); return t; };

  function buildFuelStation(cx,cz,brand,T,seed){
    const L=fuelLayout(T), cw=L.cw, cd=L.cd, zFront=L.zFront, shopZ=L.shopZ, padW=L.padW, padD=L.padD;
    const shopW=T.shop[0], shopD=T.shop[1], shopH=T.shop[2];
    const padZ=(zFront+L.zBack)/2;
    const gy=heightAt(cx,cz);
    // terrain-following forecourt: the slab is cut and filled like a real pad, so cars and
    // buildings sit on the same surface as the ground they drive on (no floating platform)
    const gY=(lx,lz)=>heightAt(cx+lx,cz+lz)-gy;
    const rnd2=seededRandom(seed*97+13);
    const st=new THREE.Group(); st.position.set(cx,gy,cz); scene.add(st);
    const bx=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
    const cyl=(r,h,s=8)=>new THREE.CylinderGeometry(r,r,h,s);
    const put=(geo,mat,x,y,z,ry=0)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); if(ry) m.rotation.y=ry; m.castShadow=true; m.receiveShadow=true; st.add(m); return m; };
    const mBrand=fuelMat(brand.primary,{roughness:0.45});
    const mAccent=fuelMat(brand.accent,{roughness:0.5});
    const mConc=fuelMat(0x96948e,{roughness:0.95});
    const mConcD=fuelMat(0x5f5e5a,{roughness:0.95});
    const mWhite=fuelMat(0xebebe6,{roughness:0.6});
    const mSteel=fuelMat(0x787c80,{roughness:0.5,metalness:0.8});
    const mDark=fuelMat(0x19191c,{roughness:0.7});
    const mYellow=fuelMat(0xebbe1e,{roughness:0.6});
    const mLight=fuelMat(0xfff4d6,{emissive:0xfff4d6,emissiveIntensity:1.4,roughness:0.3});
    const mDisp=fuelMat(0x1e1e1e,{emissive:0xffbe46,emissiveIntensity:0.9,roughness:0.3});
    const mShopLight=fuelMat(0xfff7e0,{emissive:0xfff0c8,emissiveIntensity:0.9,roughness:0.6});

    // --- forecourt slab (follows the ground), apron, kerbed driveway openings ---
    { const g=new THREE.PlaneGeometry(padW,padD,10,10); g.rotateX(-Math.PI/2);
      const pa=g.attributes.position;
      for(let i=0;i<pa.count;i++) pa.setY(i,gY(pa.getX(i),pa.getZ(i))+0.04);
      g.computeVertexNormals();
      const pad=new THREE.Mesh(g,mConc); pad.position.z=padZ; pad.receiveShadow=true; st.add(pad); }
    { const g=new THREE.PlaneGeometry(cw+5,cd+5,8,8); g.rotateX(-Math.PI/2);
      const pa=g.attributes.position;
      for(let i=0;i<pa.count;i++) pa.setY(i,gY(pa.getX(i),pa.getZ(i))+0.06);
      g.computeVertexNormals();
      const ap=new THREE.Mesh(g,mConcD); ap.receiveShadow=true; st.add(ap); }
    const driveIn=-cw/2+3, driveOut=cw/2-3;
    for(let i=0;i<10;i++){ const kx=-padW/2+(i+0.5)*padW/10;
      if(Math.abs(kx-driveIn)<5||Math.abs(kx-driveOut)<5) continue;
      const ky=gY(kx,zFront);
      put(bx(padW/10-0.15,0.22,0.25),mConcD,kx,ky+0.09,zFront);
      put(bx(padW/10-0.25,0.05,0.12),mYellow,kx,ky+0.22,zFront+0.02); }
    for(let i=-1;i<=1;i++){ const lx=i*(cw/3); put(bx(0.14,0.02,cd+4),mWhite,lx,gY(lx,0.5)+0.05,0.5); }
    { const ax=driveIn, az=zFront-3, ay=gY(ax,az);
      put(bx(0.25,0.02,2.2),mWhite,ax,ay+0.05,az);
      put(bx(0.25,0.02,1.2),mWhite,ax-0.5,ay+0.05,az-1.2,Math.PI/4);
      put(bx(0.25,0.02,1.2),mWhite,ax+0.5,ay+0.05,az-1.2,-Math.PI/4);
      put(bx(0.25,0.02,2.2),mWhite,driveOut,ay+0.05,az);
      put(bx(0.25,0.02,1.2),mWhite,driveOut-0.5,ay+0.05,az+1.2,Math.PI/4);
      put(bx(0.25,0.02,1.2),mWhite,driveOut+0.5,ay+0.05,az+1.2,-Math.PI/4); }

    // --- canopy: roof slab, branded fascia all round, accent stripe, columns with guards ---
    put(bx(cw,0.5,cd),mWhite,0,T.clearance+0.25,0);
    put(bx(cw+0.3,0.9,0.16),mBrand,0,T.clearance+0.4,cd/2+0.08);
    put(bx(cw+0.3,0.9,0.16),mBrand,0,T.clearance+0.4,-cd/2-0.08);
    put(bx(0.16,0.9,cd+0.3),mBrand,-cw/2-0.08,T.clearance+0.4,0);
    put(bx(0.16,0.9,cd+0.3),mBrand,cw/2+0.08,T.clearance+0.4,0);
    put(bx(cw+0.34,0.14,0.02),mAccent,0,T.clearance+0.12,cd/2+0.17);
    put(bx(cw+0.34,0.14,0.02),mAccent,0,T.clearance+0.12,-cd/2-0.17);
    const nx=Math.max(2,Math.ceil(cw/7)+1), colZ=cd/2-0.7;
    for(let i=0;i<nx;i++){ const px=-cw/2+0.7+i*(cw-1.4)/(nx-1);
      for(const pz of [colZ,-colZ]){ const by=gY(px,pz), h=T.clearance-by;
        put(cyl(0.2,h,10),mSteel,px,by+h/2,pz); put(cyl(0.32,0.9,10),mYellow,px,by+0.45,pz); addCircleCollider(cx+px,cz+pz,0.45); } }

    // --- pump islands with pumps, bollards, canopy lights and stains ---
    const rows=Math.max(1,Math.min(T.islands,Math.floor((cd-3.8)/5)));
    const cols=Math.ceil(T.islands/rows);
    const islandLen=Math.max(3.4,Math.min(T.per*3+1.4,cw/cols-3));
    for(let i=0;i<T.islands;i++){
      const r=i%rows, c=Math.floor(i/rows);
      const ix=(c-(cols-1)/2)*(islandLen+3), iz=(r-(rows-1)/2)*5, iy=gY(ix,iz);
      put(bx(islandLen,0.18,1.2),mConc,ix,iy+0.09,iz);
      put(bx(0.18,0.02,1.2),mYellow,ix-islandLen/2+0.1,iy+0.19,iz);
      put(bx(0.18,0.02,1.2),mYellow,ix+islandLen/2-0.1,iy+0.19,iz);
      for(const s of [-1,1]) put(cyl(0.12,0.9,8),mYellow,ix+s*(islandLen/2-0.2),iy+0.63,iz);
      for(let u=0;u<T.per;u++){
        const px=ix+(u-(T.per-1)/2)*3;
        put(bx(0.55,1.65,0.42),mWhite,px,iy+1.005,iz);
        put(bx(0.62,0.4,0.5),mBrand,px,iy+1.63,iz);
        put(bx(0.62,0.1,0.5),mSteel,px,iy+0.23,iz);
        for(const s of [-1,1]){
          put(bx(0.32,0.2,0.02),mDisp,px,iy+1.38,iz+s*0.215);
          put(bx(0.14,0.3,0.1),mDark,px,iy+1.13,iz+s*0.24);
          put(cyl(0.025,0.7,6),mDark,px,iy+0.73,iz+s*0.27); }
      }
      addColliders(cx+ix,cz+iz,islandLen,1.2);
      for(let s=0;s<3;s++){ const stn=put(new THREE.PlaneGeometry(0.4+rnd2()*1.0,0.3+rnd2()*0.7),fuelStain,ix+(rnd2()-0.5)*islandLen,iy+0.045,iz+(rnd2()<0.5?-1:1)*(1.2+rnd2()*0.8)); stn.rotation.x=-Math.PI/2; stn.castShadow=false; }
    }
    for(let r=0;r<rows;r++){ const iz=(r-(rows-1)/2)*5; put(bx(cw-2,0.05,0.45),mLight,0,T.clearance-0.06,iz); }

    // --- price pylon at the road ---
    const ph=T.pylon, px=cw/2+3, pz=cd/2+5, py=gY(px,pz);
    put(cyl(0.16,ph,8),mSteel,px,py+ph/2,pz);
    put(bx(2.4,1.4,0.35),mBrand,px,py+ph-0.7,pz);
    put(bx(2.4,0.18,0.02),mAccent,px,py+ph-1.25,pz+0.18);
    { const sideMat=fuelMat(0x1e293b,{roughness:0.6}), boardMat=new THREE.MeshBasicMaterial({map:priceTex(brand)});
      const bh=2.0, bz=py+ph-1.4-bh/2-0.1;
      const bm=new THREE.Mesh(bx(2.0,bh,0.3),[sideMat,sideMat,sideMat,sideMat,boardMat,boardMat]);
      bm.position.set(px,bz,pz); st.add(bm); }
    addCircleCollider(cx+px,cz+pz,0.5);

    // --- shop: glass front, lit interior, fridges, burglar bars, fascia ---
    const sy=gY(0,shopZ);
    put(bx(shopW,shopH,shopD),mWhite,0,sy+shopH/2,shopZ);
    put(bx(shopW+0.5,0.3,shopD+0.5),mConcD,0,sy+shopH+0.15,shopZ);
    const frontZ=shopZ+shopD/2;
    put(bx(shopW+0.2,0.9,0.22),mBrand,0,sy+shopH-0.45,frontZ+0.12);
    put(bx(shopW+0.2,0.12,0.02),mAccent,0,sy+shopH-0.95,frontZ+0.24);
    const glW=shopW-2;
    put(bx(glW,2.1,0.06),fuelGlass,0,sy+1.35,frontZ+0.03);
    put(bx(glW-0.6,1.9,0.04),mShopLight,0,sy+1.3,frontZ-0.25);
    for(let f=0;f<3;f++){ const fx=-glW/2+1.0+f*(glW-2)/2;
      put(bx(0.8,1.7,0.5),mDark,fx,sy+0.95,frontZ-0.6);
      put(bx(0.7,1.5,0.02),fuelMat(0xdbeafe,{emissive:0x93c5fd,emissiveIntensity:0.5}),fx,sy+0.95,frontZ-0.34); }
    put(bx(1.2,2.2,0.08),mSteel,-glW/4,sy+1.1,frontZ+0.06);
    if(T.bars){ const nb=Math.max(2,Math.floor(glW/0.18)); for(let b=0;b<nb;b++) put(cyl(0.012,2.1,6),mDark,-glW/2+b*glW/(nb-1),sy+1.35,frontZ+0.14); }
    addColliders(cx,cz+shopZ,shopW,shopD);
    const shopSign=signPlane(brand.name+' SHOP','AIRTIME • ATM • COLD DRINKS',shopW+2,2.4,'#'+brand.primary.toString(16).padStart(6,'0'));
    shopSign.position.set(0,sy+shopH+0.8,frontZ+0.2); st.add(shopSign);

    // --- toilets, bins, air/water, car wash, hawkers ---
    if(T.toilets){ const tx=shopW/2+2.6, ty=gY(tx,shopZ);
      put(bx(3,2.6,2.6),mWhite,tx,ty+1.3,shopZ);
      put(bx(3.3,0.2,2.9),mConcD,tx,ty+2.7,shopZ);
      for(const s of [-0.7,0.7]) put(bx(0.8,2.0,0.06),mDark,tx+s,ty+1.0,shopZ+1.33);
      addColliders(cx+tx,cz+shopZ,3,2.6); }
    for(const bxp of [shopW/2-0.8,-shopW/2+0.8]) put(cyl(0.26,0.9,10),mDark,bxp,gY(bxp,frontZ+0.7)+0.45,frontZ+0.7);
    { const ax=-cw/2-1.5, az=cd/2-2, ay=gY(ax,az);
      put(cyl(0.07,1.2,8),mSteel,ax,ay+0.6,az); put(bx(0.35,0.3,0.25),mBrand,ax,ay+1.3,az);
      put(cyl(0.02,1.0,5),mDark,ax+0.1,ay+0.7,az); addCircleCollider(cx+ax,cz+az,0.2); }
    if(T.wash){ const wx=-cw/2-2.5, wz=0, wy=gY(wx,wz);
      put(bx(6,0.06,5),mConcD,wx,wy+0.03,wz); put(bx(6.4,0.2,5.4),mConcD,wx,wy+3.2,wz);
      for(const s of [-2.8,2.8]) for(const q of [-2.3,2.3]) put(cyl(0.1,3.2,6),mSteel,wx+s,wy+1.6,wz+q); }
    if(T.hawker){ for(let i=0;i<2;i++){ const hx=-padW/2+3+i*2.6, hz=zFront-1.5, hy=gY(hx,hz);
      put(bx(1.8,0.9,0.8),mDark,hx,hy+0.45,hz); put(cyl(0.03,2.2,6),mSteel,hx,hy+1.1,hz);
      const um=new THREE.Mesh(new THREE.ConeGeometry(1.1,0.35,8),i?mAccent:mBrand); um.position.set(hx,hy+2.3,hz); st.add(um); } }

    // --- full-service attendant (SA norm), car guard and informal seller ---
    const att=new THREE.Group();
    const vest=new THREE.Mesh(new THREE.CapsuleGeometry(0.22,0.6,4,8),fuelMat(brand.primary,{roughness:0.8})); vest.position.y=1.15; att.add(vest);
    const stripe=new THREE.Mesh(bx(0.46,0.08,0.44),fuelMat(brand.accent,{roughness:0.7})); stripe.position.y=1.25; att.add(stripe);
    const face=new THREE.Mesh(new THREE.SphereGeometry(0.19,10,8),new THREE.MeshStandardMaterial({color:[0x5c3317,0x7a4a21,0x3d2314,0xa0714f][seed%4],roughness:0.7})); face.position.y=1.72; att.add(face);
    const cap=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.2,0.12,10),fuelMat(brand.primary,{roughness:0.7})); cap.position.y=1.88; att.add(cap);
    const arms=[]; for(const s of [-1,1]){ const a=new THREE.Mesh(new THREE.CapsuleGeometry(0.06,0.5,3,6),fuelMat(0x374151,{roughness:0.9})); a.position.set(s*0.28,1.15,0); a.rotation.z=s*0.12; att.add(a); arms.push(a); }
    const legs=[]; for(const s of [-1,1]){ const l=new THREE.Mesh(new THREE.CapsuleGeometry(0.08,0.6,3,6),fuelMat(0x1f2937,{roughness:0.9})); l.position.set(s*0.11,0.42,0); att.add(l); legs.push(l); }
    const attX=cw*0.22, attZ=2;
    att.position.set(cx+attX,gy+gY(attX,attZ),cz+attZ); att.userData={home:{x:cx+attX,z:cz+attZ},arms,legs,face}; scene.add(att);
    const guard=new THREE.Group();
    const gb=new THREE.Mesh(new THREE.CapsuleGeometry(0.2,0.6,4,8),fuelMat(0xfacc15,{roughness:0.85})); gb.position.y=1.05; guard.add(gb);
    const gh=new THREE.Mesh(new THREE.SphereGeometry(0.18,10,8),fuelMat(0x3d2314,{roughness:0.7})); gh.position.y=1.72; guard.add(gh);
    guard.position.set(cx-cw/2-1,gy+gY(-cw/2-1,zFront-2),cz+zFront-2); scene.add(guard);
    const seller=new THREE.Group();
    const sb=new THREE.Mesh(bx(1.2,0.7,0.8),fuelMat(0x2563eb,{roughness:0.8})); sb.position.y=0.4; seller.add(sb);
    const small=new THREE.Mesh(new THREE.SphereGeometry(0.16,7,6),fuelMat(0x111827,{roughness:0.7})); small.position.y=0.9; seller.add(small);
    seller.position.set(cx+cw/2+2,gy+gY(cw/2+2,zFront-3),cz+zFront-3); scene.add(seller);

    // Merge the static forecourt by material; keep transparent and multi-material parts.
    const keep=new Set();
    st.traverse(o=>{ if(o.isMesh&&(Array.isArray(o.material)||o.material===fuelGlass||o.material===fuelStain)) keep.add(o); });
    mergeStaticMeshes(THREE,st,keep);
    return {x:cx,z:cz,y:gy,attendant:att,guard,seller};
  }

  const petrolPlaces=['joburg','germiston','soweto','pretoria','tembisa','sandton','katlehong',
    'capeTown','gqeberha','eastLondon','mthatha','bloemfontein','kimberley','polokwane','mbombela','rustenburg','mahikeng','upington','khayelitsha','musina'];
  for(let si=0;si<petrolPlaces.length;si++){ const p=PLACES[petrolPlaces[si]]; if(!p) continue;
    const brand=FUEL_BRANDS[si%FUEL_BRANDS.length], T=FUEL_TYPES[fuelTypeFor(p)], L=fuelLayout(T);
    const pf=findSpotRect(p.x,p.z,L.padW/2,L.padD/2,{prefer:58,roadGap:17,seed:si*1.3,avoid:rankAvoid,rings:22});
    const built=buildFuelStation(pf.x,pf.z,brand,T,si);
    worldBits.petrols.push({placeId:p.id,name:brand.name+' '+p.name,brand:brand.name,type:fuelTypeFor(p),x:built.x,z:built.z,y:built.y,attendant:built.attendant,guard:built.guard,seller:built.seller}); }
  // --- Garages / workshops: drive-in service bays with a shed, canopy, lift and sign ---
  worldBits.garages=[];
  { const garageDefs=[['joburg',-90],['pretoria',70],['tembisa',-60],['soweto',60],['katlehong',40],['durban',-50],['capeTown',-40],['gqeberha',30],['bloemfontein',-30],['polokwane',40]];
    let gSeed=0;
    const shedMat=new THREE.MeshStandardMaterial({color:0xb8bcc0,roughness:0.8,metalness:0.15});
    const bayMat=new THREE.MeshStandardMaterial({color:0x1d4ed8,roughness:0.6});
    const padMat=new THREE.MeshStandardMaterial({color:0x8a8f94,roughness:0.95});
    const doorMat=new THREE.MeshStandardMaterial({color:0x2b3036,roughness:0.6,metalness:0.4});
    for(const [pid] of garageDefs){ const p=PLACES[pid]; if(!p) continue;
      // keep clear of ranks and of the petrol stations already placed, so facilities never build into each other
      const gs=findSpotRect(p.x,p.z,15,13,{prefer:66,roadGap:17,seed:gSeed++*1.7,avoid:[...rankAvoid,...worldBits.petrols.map(pt=>({x:pt.x,z:pt.z,r:24}))]}); // pad + shed footprint stays clear of roads
      const x=gs.x,z=gs.z,gy=heightAt(x,z);
      const pad=new THREE.Mesh(new THREE.BoxGeometry(30,0.08,22),padMat); pad.position.set(x,gy+0.04,z); pad.receiveShadow=true; scene.add(pad);
      const shed=new THREE.Mesh(new THREE.BoxGeometry(22,6.4,12),shedMat); shed.position.set(x,gy+3.2,z-10); shed.castShadow=true; scene.add(shed);
      addColliders(x,z-10,22,12);
      const roof=new THREE.Mesh(new THREE.BoxGeometry(23,0.4,13),bayMat); roof.position.set(x,gy+6.6,z-10); roof.castShadow=true; scene.add(roof);
      for(const dx of [-7,0,7]){ const door=new THREE.Mesh(new THREE.PlaneGeometry(5.4,4.6),doorMat); door.position.set(x+dx,gy+2.35,z-3.95); scene.add(door); } // three roller doors
      const canopy=new THREE.Mesh(new THREE.BoxGeometry(20,0.3,10),bayMat); canopy.position.set(x,gy+5.0,z+2); canopy.castShadow=true; scene.add(canopy);
      for(const [dx,dz] of [[-9,-2],[9,-2],[-9,6],[9,6]]){ const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.2,5.0,6),steelMat); pole.position.set(x+dx,gy+2.5,z+dz); scene.add(pole); addCircleCollider(x+dx,z+dz,0.4); }
      const lift=new THREE.Mesh(new THREE.BoxGeometry(5,0.3,3),new THREE.MeshStandardMaterial({color:0xf59e0b,roughness:0.5,metalness:0.3})); lift.position.set(x-2,gy+0.2,z-1); scene.add(lift);
      // workshop clutter: tyre stacks, oil drums, compressor, used-car row
      const tyreMat=new THREE.MeshStandardMaterial({color:0x1b1b1b,roughness:0.95});
      for(const [sx,sz] of [[-12,4],[-10.5,6],[12,5]]) for(let k=0;k<3;k++){ const ty=new THREE.Mesh(new THREE.TorusGeometry(0.42,0.16,6,12),tyreMat); ty.rotation.x=Math.PI/2; ty.position.set(x+sx,gy+0.16+k*0.32,z+sz); scene.add(ty); }
      const drumMat=new THREE.MeshStandardMaterial({color:0xdc2626,roughness:0.7,metalness:0.3});
      for(const [sx,sz] of [[-12,8],[-11,8.9]]){ const dr=new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.32,0.9,10),drumMat); dr.position.set(x+sx,gy+0.45,z+sz); scene.add(dr); }
      const comp=new THREE.Mesh(new THREE.BoxGeometry(1.2,1.0,0.7),new THREE.MeshStandardMaterial({color:0x374151,roughness:0.5,metalness:0.5})); comp.position.set(x-13,gy+0.5,z-2); scene.add(comp);
      const gsign=signPlane('MAGEZA GARAGE','PANEL BEATING • SPRAY • TYRES • SERVICE',22,5,'#1d4ed8'); gsign.position.set(x,gy+8.2,z-6.6); scene.add(gsign);
      addSignPosts(x,z-6.6,0,22,8.2);
      worldBits.garages.push({placeId:pid,name:p.name+' Garage',x,z,y:gy}); }
  }
  // --- POIs: shops, malls, parks, taverns (signed places in the world) ---
  worldBits.pois=[]; worldBits.taverns=[];
  function clearOfRoads(x,z,minD){ return roadDistC(x,z)>=minD; }
  function clearOfCity(x,z,r){ for(const b of buildings){ if(Math.hypot(b.x-x,b.z-z)<r+Math.max(b.w,b.d)*0.72) return false; } return true; }
  function spotNear(cx,cz,minD=20,seedOff=0,cityR=12){
    const offs=[[30,20],[-34,16],[22,-32],[-26,-28],[46,-8],[-46,-12],[12,38],[-14,44],[54,28],[-54,32],[70,-30],[-70,36],[90,10],[-90,-14],[20,66],[-24,70]];
    const cands=[]; for(let i=0;i<offs.length;i++) cands.push(offs[(i+seedOff)%offs.length]);
    for(let i=0;i<30;i++) cands.push([(rnd()*2-1)*160,(rnd()*2-1)*160]);
    for(let ring=1;ring<=5;ring++) for(let ai=0;ai<12;ai++){ const a=ai/12*Math.PI*2+seedOff*0.4; cands.push([Math.cos(a)*(minD+18*ring),Math.sin(a)*(minD+18*ring)]); }
    let best=null,bestScore=-1e9;
    for(const [ox,oz] of cands){ const x=cx+ox,z=cz+oz;
      const rd=roadDistC(x,z); // curve-aware, not chord distance
      let cd=1e9; for(const b of buildings) cd=Math.min(cd,Math.hypot(b.x-x,b.z-z)-Math.max(b.w,b.d)*0.72);
      for(const q of worldBits.pois||[]) cd=Math.min(cd,Math.hypot(q.x-x,q.z-z)-q.w*0.6);
      if(rd>=minD&&cd>=cityR&&railDistC(x,z)>=22) return {x,z};
      const score=Math.min(rd-minD,cd-cityR);
      if(score>bestScore){ bestScore=score; best={x,z}; } }
    return best||{x:cx+34,z:cz+24};
  }
  function poiBox(w,h,d,color,x,y,z,ry=0,parent=scene,rough=0.85){ const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:rough})); m.position.set(x,y,z); m.rotation.y=ry; m.castShadow=true; m.receiveShadow=true; parent.add(m); return m; }
  const shopPalette=[0xf2e3c6,0xd9e6dd,0xf6d7b0,0xd7e3f2,0xf2d8d8,0xe6e0f0];
  const shopDefs=[['KASI MINI MARKET','#14532d'],['BUTCHERY & BRAAI','#991b1b'],['HAIR & BEAUTY SALON','#9d174d'],['CELLPHONE REPAIRS','#1e40af'],['TAKE-AWAY & CHIPS','#9a3412'],['INTERNET CAFE','#155e75'],['PHARMACY','#065f46'],['BUILDERS SUPPLY','#3f6212']];
  let shopIdx=0;
  for(const p of Object.values(PLACES).filter(p=>p.district==='township'||p.district==='suburban')){
    for(let k=0;k<2;k++){
      const [nm,bg]=shopDefs[shopIdx%shopDefs.length]; const s=spotNear(p.x,p.z,26,shopIdx*2+k,14); shopIdx++;
      const gy=heightAt(s.x,s.z), ry=Math.atan2(p.x-s.x,p.z-s.z), dirx=Math.sin(ry), dirz=Math.cos(ry), perpx=Math.cos(ry), perpz=-Math.sin(ry);
      const col=shopPalette[Math.floor(rnd()*shopPalette.length)];
      poiBox(11,4.2,8,col,s.x,gy+2.1,s.z,ry);
      poiBox(11.9,0.35,8.9,0x6b5b4a,s.x,gy+4.4,s.z,ry);
      const sign=signPlane(nm,'OPEN DAILY • LOCAL',10,2.1,bg); sign.position.set(s.x+dirx*4.2,gy+3.35,s.z+dirz*4.2); sign.rotation.y=ry; scene.add(sign);
      const awn=poiBox(10,0.14,3,bg,s.x+dirx*5.3,gy+2.72,s.z+dirz*5.3,ry); awn.rotation.x=-0.32;
      poiBox(1.5,2.5,0.18,0x1f2937,s.x+dirx*4.05,gy+1.25,s.z+dirz*4.05,ry);
      for(const sd of [-1,1]) poiBox(2.4,1.4,0.14,0x223f52,s.x+dirx*4.05+perpx*sd*3,gy+1.7,s.z+dirz*4.05+perpz*sd*3,ry,scene,0.25);
      poiBox(0.95,0.95,0.95,0xdc2626,s.x+dirx*5+perpx*4.4,gy+0.48,s.z+dirz*5+perpz*4.4,ry);
      poiBox(0.8,0.8,0.8,0x2563eb,s.x+dirx*5+perpx*4.4,gy+1.35,s.z+dirz*5+perpz*4.4,ry+0.4);
      addColliders(s.x,s.z,11,8,ry);
      worldBits.pois.push({kind:'Shop',name:nm,x:s.x,z:s.z,w:13,h:6,d:12,note:'Neighbourhood shop — provisions, airtime, bread run staples.'});
    }
  }
  const tavernNames=['SOWETO GOLD TAVERN','KASI BARREL','EMCIMBINI TAVERN','THE BLUE ROOM','ISIDWANA INN','BROWN SHOE LOUNGE','EKLERK TAVERN','SHA SHA LOUNGE'];
  let tavIdx=0;
  for(const p of Object.values(PLACES).filter(p=>p.district==='township')){
    for(let k=0;k<2;k++){
      const nm=tavernNames[tavIdx%tavernNames.length]; const s=spotNear(p.x,p.z,26,tavIdx*3+1,14);
      const gy=heightAt(s.x,s.z), ry=Math.atan2(p.x-s.x,p.z-s.z), dirx=Math.sin(ry), dirz=Math.cos(ry), perpx=Math.cos(ry), perpz=-Math.sin(ry);
      poiBox(10.5,3.9,8,0x9a5b43,s.x,gy+1.95,s.z,ry);
      poiBox(11.4,0.35,8.9,0x4a3728,s.x,gy+4.05,s.z,ry);
      const mural=new THREE.Mesh(new THREE.PlaneGeometry(8.6,2.6),new THREE.MeshStandardMaterial({map:muralTex[tavIdx%6],roughness:0.92}));
      mural.position.set(s.x+dirx*4.12,gy+2.1,s.z+dirz*4.12); mural.rotation.y=ry; scene.add(mural);
      const sign=signPlane(nm,'TAVERN • OPEN LATE',10,2,'#451a03'); sign.position.set(s.x+dirx*4.25,gy+3.45,s.z+dirz*4.25); sign.rotation.y=ry; scene.add(sign);
      poiBox(1.4,2.4,0.18,0x241812,s.x+dirx*4.05-perpx*2.6,gy+1.2,s.z+dirz*4.05-perpz*2.6,ry);
      // outdoor tables, chairs, umbrella
      for(let ti=0;ti<2;ti++){ const tx=s.x+dirx*(6.5+ti*3.4)+perpx*(ti?3.2:-3.4), tz=s.z+dirz*(6.5+ti*3.4)+perpz*(ti?3.2:-3.4), tgy=heightAt(tx,tz);
        const top=new THREE.Mesh(new THREE.CylinderGeometry(0.95,0.95,0.09,12),new THREE.MeshStandardMaterial({color:ti?0xf8fafc:0xfacc15,roughness:0.6})); top.position.set(tx,tgy+0.78,tz); top.castShadow=true; scene.add(top);
        const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,0.78,6),darkMat()); leg.position.set(tx,tgy+0.39,tz); scene.add(leg);
        for(let ci=0;ci<3;ci++){ const a=ci/3*Math.PI*2+ti; poiBox(0.5,0.55,0.5,[0x2563eb,0xdc2626,0x16a34a][ci],tx+Math.sin(a)*1.5,tgy+0.28,tz+Math.cos(a)*1.5,a); } }
      { const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,2.7,6),darkMat()); const ux=s.x+dirx*6.5-perpx*3.4, uz=s.z+dirz*6.5-perpz*3.4; pole.position.set(ux,gy+1.35,uz); scene.add(pole);
        const umb=new THREE.Mesh(new THREE.ConeGeometry(2.3,0.75,10),new THREE.MeshStandardMaterial({color:0xdc2626,roughness:0.8})); umb.position.set(ux,gy+2.65,uz); umb.castShadow=true; scene.add(umb); }
      addColliders(s.x,s.z,10.5,8,ry);
      worldBits.pois.push({kind:'Tavern',name:nm,x:s.x,z:s.z,w:13,h:5,d:12,note:'Shebeen vibes: mural wall, plastic chairs, cold ones after work. Patrons gather outside.'});
      worldBits.taverns.push({name:nm,x:s.x,z:s.z,ry});
      tavIdx++;
    }
  }
  function darkMat(){ return new THREE.MeshStandardMaterial({color:0x374151,roughness:0.6,metalness:0.4}); }
  // --- Shopping malls: large contemporary SA mall exteriors ---
  // Glazed frontage with mullions, entrance portal and canopy, anchor tenant signs, a parking
  // garage wing, landscaped plaza, parking rows with cars, shoppers, pylon and trolley bay.
  const mallMat={
    concrete:new THREE.MeshStandardMaterial({color:0x8a8678,roughness:0.8}),
    dark:new THREE.MeshStandardMaterial({color:0x1f2937,roughness:0.7,metalness:0.2}),
    white:new THREE.MeshStandardMaterial({color:0xd1cdc2,roughness:0.8}),
    glass:new THREE.MeshPhysicalMaterial({color:0x1d3448,roughness:0.08,metalness:0.4,transparent:true,opacity:0.45}),
    glassLight:new THREE.MeshPhysicalMaterial({color:0x2d4a5a,roughness:0.15,metalness:0.3}),
    metal:new THREE.MeshStandardMaterial({color:0x8a9499,roughness:0.35,metalness:0.7}),
    black:new THREE.MeshStandardMaterial({color:0x14171a,roughness:0.9}),
    asphalt:new THREE.MeshStandardMaterial({color:0x2e3236,roughness:0.95}),
    line:new THREE.MeshBasicMaterial({color:0xd8dde2}),
    grass:new THREE.MeshStandardMaterial({color:0x6b9a4a,roughness:1}),
    green:new THREE.MeshStandardMaterial({color:0x3f6b2c,roughness:1}),
    bark:new THREE.MeshStandardMaterial({color:0x6b4226,roughness:1}),
    yellow:new THREE.MeshStandardMaterial({color:0xf59e0b,roughness:0.6}),
    red:new THREE.MeshStandardMaterial({color:0xb91c1c,roughness:0.7}),
    blue:new THREE.MeshStandardMaterial({color:0x1d4ed8,roughness:0.7}),
    skin:new THREE.MeshStandardMaterial({color:0x7a4a21,roughness:0.7}),
    clothes:[new THREE.MeshStandardMaterial({color:0x1e293b,roughness:0.9}),new THREE.MeshStandardMaterial({color:0x7f1d1d,roughness:0.9}),
      new THREE.MeshStandardMaterial({color:0x92703a,roughness:0.9}),new THREE.MeshStandardMaterial({color:0x1f2937,roughness:0.9})],
    light:new THREE.MeshStandardMaterial({color:0xfff4d6,emissive:0xfff4d6,emissiveIntensity:1.2,roughness:0.4}),
    interior:new THREE.MeshStandardMaterial({color:0xffe9b8,emissive:0xffd98a,emissiveIntensity:1.4,roughness:0.8}),
  };
  const mallTextMats=new Map();
  const mallTextPanel=(body,sub,w,h,bg,fg)=>{
    const key=body+'|'+sub+'|'+bg+'|'+fg;
    let m=mallTextMats.get(key);
    if(!m){ const tex=canvasTexture(512,128,(c,cw,ch)=>{ c.fillStyle=bg; c.fillRect(0,0,cw,ch);
      c.fillStyle=fg; c.textAlign='center'; let fs=64; c.font='900 '+fs+'px Arial';
      while(c.measureText(body).width>cw-40&&fs>18){ fs-=2; c.font='900 '+fs+'px Arial'; }
      c.fillText(body,cw/2,sub?74:88);
      if(sub){ c.font='700 26px Arial'; c.fillStyle='#facc15'; c.fillText(sub,cw/2,110); } });
      m=new THREE.MeshBasicMaterial({map:tex}); mallTextMats.set(key,m); }
    return new THREE.Mesh(new THREE.PlaneGeometry(w,h),m);
  };
  function buildMall(md,s,gy){
    const M=mallMat, g=new THREE.Group(); g.position.set(s.x,gy,s.z); scene.add(g);
    const inf=nearestRoadInfo(world,s.x,s.z);
    const yaw=Math.atan2(inf.px-s.x,inf.pz-s.z)||0;
    g.rotation.y=yaw;
    const cs=Math.cos(yaw), sn=Math.sin(yaw);
    const toW=(lx,lz)=>({x:s.x+lx*cs+lz*sn,z:s.z-lx*sn+lz*cs});
    const gY=(lx,lz)=>heightAt(s.x+lx*cs+lz*sn,s.z-lx*sn+lz*cs)-gy;
    const bx=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
    const put=(geo,mat,x,y,z)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; g.add(m); return m; };
    const coll=(lx,lz,w,d)=>{ const c=toW(lx,lz); addColliders(c.x,c.z,w,d,yaw); };
    const tree=(lx,lz,sc=1)=>{ const py=gY(lx,lz); put(new THREE.CylinderGeometry(0.19*sc,0.24*sc,2.0*sc,12),M.bark,lx,py+1.0*sc,lz);
      const crown=put(new THREE.IcosahedronGeometry(1.0*sc,1),M.green,lx,py+2.55*sc,lz); crown.scale.set(1.05,1.25,1.0); };
    const rr=seededRandom(md.seed*53+11);

    // --- site, forecourt, parking lot and road edge ---
    { const geo=new THREE.PlaneGeometry(56,60,8,8); geo.rotateX(-Math.PI/2);
      const pa=geo.attributes.position;
      for(let i=0;i<pa.count;i++) pa.setY(i,gY(pa.getX(i),pa.getZ(i))+0.02);
      geo.computeVertexNormals();
      const site=new THREE.Mesh(geo,M.asphalt); site.position.z=0; site.receiveShadow=true; g.add(site); }
    put(bx(47,0.22,12),M.concrete,0,0.11,1);
    for(let x=-24;x<=24;x+=3) put(bx(0.075,0.025,12),M.line,x,0.24,10);
    for(let x=-21;x<=21;x+=6) put(bx(5.6,0.025,0.075),M.line,x+2.8,0.24,6);
    for(const rz of [16,24]){ for(let x=-21;x<=21;x+=6) put(bx(5.6,0.025,0.075),M.line,x+2.8,0.24,rz+6); }
    for(let x=-24;x<=24;x+=3) put(bx(0.075,0.025,20),M.line,x,0.24,20);

    // --- main mall massing ---
    put(bx(40,15,18),M.concrete,0,7.5,-14);
    put(bx(40.2,2.0,0.55),M.dark,0,14.1,-5.15);
    put(bx(36,8.8,0.16),M.glass,0,5.3,-4.9);
    put(bx(35,8.2,0.02),M.interior,0,5.2,-4.98); // lit mall interior just behind the glazing
    for(let x=-18;x<=18;x+=2) put(bx(0.075,8.7,0.11),M.metal,x,5.3,-4.86);
    for(const z of [1.2,4.0,7.8,9.65]) put(bx(36,0.075,0.11),M.metal,0,z,-4.86);
    put(bx(30,2.4,0.13),M.glassLight,0,11.6,-4.88);
    for(let x=-15;x<=15;x+=2) put(bx(0.07,2.35,0.1),M.metal,x,11.6,-4.86);
    // entrance portal, doors and canopy projecting over the drop-off
    put(bx(13,7.5,0.65),M.dark,0,4.0,-4.6);
    put(bx(8.7,4.7,0.08),M.glassLight,0,3.1,-4.25);
    for(const x of [-3.5,-1.75,0,1.75,3.5]) put(bx(0.055,4.6,0.06),M.metal,x,3.1,-4.2);
    put(bx(17,0.48,5.0),M.dark,0,7.35,-1.5);
    for(let x=-7;x<=7;x+=2) put(new THREE.CylinderGeometry(0.11,0.11,0.035,16),M.light,x,7.08,-1.5);
    // mall name fascia
    put(bx(22,1.55,0.45),M.dark,0,13.7,-4.75);
    { const nm=mallTextPanel(md.name,'SHOPPING • FOOD COURT • CINEMA',22,1.55,'#111827','#f8fafc'); nm.position.set(0,13.7,-4.5); g.add(nm); }
    // corner features and yellow accents
    for(const x of [-20.4,20.4]){ put(bx(1.3,15.7,0.8),M.white,x,8.0,-4.9);
      for(const z of [3.0,5.5,8.0,10.5,13.0]) put(bx(1.45,0.10,0.15),M.yellow,x,z,-4.45); }
    // rooftop plant
    for(const x of [-14,-7,0,7,14]){ put(bx(3.0,1.1,2.3),M.dark,x,15.55,-12);
      for(const dx of [-0.8,-0.4,0,0.4,0.8]) put(bx(0.08,0.75,0.04),M.metal,x+dx,15.55,-10.82); }
    coll(0,-14,40,18);

    // --- anchor tenant signs ---
    for(const [x,label,mat] of [[-14,'CHECKERS',M.red],[-7,'WOOLWORTHS',M.black],[7,'PICK n PAY',M.blue],[14,'GAME',M.red]]){
      put(bx(6.0,1.1,0.32),mat,x,9.45,-4.7);
      const tp=mallTextPanel(label,'',6.0,1.1,'#'+mat.color.getHexString(),'#ffffff'); tp.position.set(x,9.45,-4.51); g.add(tp); }

    // --- parking garage wing ---
    put(bx(8,14,18),M.dark,23,7.0,-12);
    for(const z of [2.5,5.0,7.5,10.0,12.5]){ put(bx(0.15,0.9,17.2),M.glassLight,19.92,z,-12);
      for(let y=-6;y<=6;y+=3) put(bx(0.2,0.85,0.12),M.metal,19.8,z,y-12); }
    put(bx(6.5,1.2,0.35),M.blue,23,12.4,-2.85);
    { const tp=mallTextPanel('PARKING','',6.5,1.2,'#1d4ed8','#ffffff'); tp.position.set(23,12.4,-2.65); g.add(tp); }
    coll(24,-12,8,18);

    // --- landscaped plaza: planters, trees, bollards, benches, palms ---
    for(const x of [-20,-14,-8,8,14,20]){
      const py=gY(x,1);
      put(bx(3.2,0.8,2.0),M.dark,x,py+0.4,1);
      put(bx(2.85,0.08,1.65),M.grass,x,py+0.83,1);
      tree(x,1,0.8); coll(x,1,3.2,2.0); }
    for(const x of [-8,-6,-4,4,6,8]) put(new THREE.CylinderGeometry(0.16,0.16,1.1,16),M.metal,x,0.55,7);
    for(const x of [-12,12]){ const py=gY(x,4); put(bx(2.6,0.16,0.45),M.bark,x,py+0.65,4);
      for(const dx of [-0.9,0.9]) put(bx(0.1,0.55,0.1),M.metal,x+dx,py+0.3,4); }
    for(const x of [-24,24]){ const py=gY(x,-2); put(new THREE.CylinderGeometry(0.22,0.26,4.0,12),M.bark,x,py+2.0,-2);
      for(let a=0;a<360;a+=45){ const leaf=put(bx(2.0,0.06,0.35),M.green,x+Math.cos(a*Math.PI/180)*1.0,py+4.1,-2+Math.sin(a*Math.PI/180)*1.0);
        leaf.rotation.y=-a*Math.PI/180; leaf.rotation.z=0.28; } }

    // --- parked cars in the bays ---
    const carTypes=['corolla','polo','golf','hilux','ranger','quantum','hiace','foton'];
    const carCols=[0xffffff,0xc0c4cc,0x111827,0xdc2626,0x2563eb,0xf97316,0xfacc15];
    for(let ci=0;ci<4;ci++){ const car=buildVehicleMesh(THREE,carTypes[Math.floor(rr()*carTypes.length)],{color:carCols[Math.floor(rr()*carCols.length)],plain:true});
      const lx=-18+ci*7.2, lz=(ci%3===0?10:ci%3===1?20:28)+(rr()*2-1);
      car.position.set(lx,0.1,lz); car.rotation.y=(ci%2?0:Math.PI); g.add(car);
      const cs2=car.userData.spec, c=toW(lx,lz);
      addColliders(c.x,c.z,cs2.wid,cs2.len,yaw+car.rotation.y); }

    // --- pylon, crossing, trolley bay ---
    { const px=25, pz=28, py=gY(px,pz);
      put(bx(1.2,4.0,1.0),M.dark,px,py+2.0,pz);
      put(bx(4.2,2.2,0.55),M.blue,px,py+5.1,pz);
      const tp=mallTextPanel('MALL','SHOPS • FOOD • CINEMA',4.2,2.2,'#1d4ed8','#ffffff'); tp.position.set(px,py+5.1,pz+0.3); g.add(tp);
      const c=toW(px,pz); addCircleCollider(c.x,c.z,0.9); }
    for(let x=-5;x<=5;x+=2) put(bx(1.0,0.035,1.6),M.line,x,0.24,29);
    put(bx(3.0,0.15,1.4),M.metal,17,1.5,8);
    for(const x of [15.8,18.2]) put(bx(0.1,2.8,0.1),M.metal,x,1.4,8);

    // --- shoppers ---
    for(let i=0;i<5;i++){ const lx=(rr()*2-1)*14, lz=2+rr()*6, py=gY(lx,lz), pg=new THREE.Group();
      const body=new THREE.Mesh(new THREE.CapsuleGeometry(0.22,0.6,4,8),M.clothes[i%4]); body.position.y=1.05; pg.add(body);
      const head=new THREE.Mesh(new THREE.SphereGeometry(0.17,10,8),M.skin); head.position.y=1.65; pg.add(head);
      for(const sd of [-1,1]){ const leg=new THREE.Mesh(new THREE.CapsuleGeometry(0.07,0.6,3,6),M.black); leg.position.set(sd*0.1,0.4,0); pg.add(leg); }
      pg.position.set(lx,py,lz); pg.rotation.y=rr()*6.28; g.add(pg); }

    // merge the static exterior by material; keep transparent glazing
    const keep=new Set();
    g.traverse(o=>{ if(o.isMesh&&(Array.isArray(o.material)||o.material.transparent)) keep.add(o); });
    mergeStaticMeshes(THREE,g,keep);
    return yaw;
  }
  const mallDefs=[
    {name:'Northgate Mall',near:'randburg',dx:55,dz:-35,seed:1},
    {name:'Eastgate Centre',near:'kempton',dx:65,dz:25,seed:2},
    {name:'Southgate Mall',near:'alberton',dx:-60,dz:35,seed:3},
    {name:'Gateway Mall',near:'durban',dx:70,dz:-45,seed:4},
    {name:'Canal Walk',near:'capeTown',dx:-70,dz:40,seed:5}];
  const mallAvoid=[];
  for(const md of mallDefs){ const p=PLACES[md.near]; if(!p) continue;
    const s=findSpotRect(p.x+md.dx,p.z+md.dz,28,32,{prefer:80,roadGap:28,seed:md.seed*1.9,rings:28,avoid:[...rankAvoid,...worldBits.petrols.map(pt=>({x:pt.x,z:pt.z,r:26})),...(worldBits.garages||[]).map(g0=>({x:g0.x,z:g0.z,r:24})),...mallAvoid]});
    const gy=heightAt(s.x,s.z);
    const yaw=buildMall(md,s,gy);
    mallAvoid.push({x:s.x,z:s.z,r:36});
    worldBits.pois.push({kind:'Shopping mall',name:md.name,x:s.x,z:s.z,w:56,h:15,d:64,yaw,note:'Glazed frontage, anchor stores, parking garage, landscaped plaza and a full parking lot.'});
  }
  // --- Airports, hospitals and churches ---
  // Big facilities share one avoid list so nothing builds into anything else.
  const bigSpot=(p,dx,dz,hx,hz,seed)=>{
    const s=findSpotRect(p.x+dx,p.z+dz,hx,hz,{prefer:88,roadGap:30,seed,rings:34,avoid:mallAvoid});
    mallAvoid.push({x:s.x,z:s.z,r:Math.max(hx,hz)+10});
    return {x:s.x,z:s.z,gy:heightAt(s.x,s.z)};
  };
  const rwyTex=canvasTexture(1024,128,(g,w,h)=>{
    g.fillStyle='#2b2e31'; g.fillRect(0,0,w,h);
    g.fillStyle='#e5e7eb'; g.fillRect(0,6,w,4); g.fillRect(0,h-10,w,4);
    for(let x=20;x<w-20;x+=28) g.fillRect(x,h/2-2,16,4);
    for(let k=0;k<8;k++){ g.fillRect(12+k*10,20,6,h-40); g.fillRect(w-18-k*10,20,6,h-40); }
    g.fillStyle='#f8fafc'; g.font='900 44px Arial'; g.textAlign='center';
    g.save(); g.translate(64,h/2); g.rotate(Math.PI/2); g.fillText('01',0,0); g.restore();
    g.save(); g.translate(w-64,h/2); g.rotate(-Math.PI/2); g.fillText('19',0,0); g.restore();
  });
  function buildAirport(name,code,s,gy,seed){
    const M=mallMat, g=new THREE.Group(); g.position.set(s.x,gy,s.z); scene.add(g);
    const inf=nearestRoadInfo(world,s.x,s.z), yaw=Math.atan2(inf.px-s.x,inf.pz-s.z)||0; g.rotation.y=yaw;
    const cs=Math.cos(yaw), sn=Math.sin(yaw);
    const toW=(lx,lz)=>({x:s.x+lx*cs+lz*sn,z:s.z-lx*sn+lz*cs});
    const gY=(lx,lz)=>heightAt(s.x+lx*cs+lz*sn,s.z-lx*sn+lz*cs)-gy;
    const bx=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
    const put=(geo,mat,x,y,z)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; g.add(m); return m; };
    const coll=(lx,lz,w,d)=>{ const c=toW(lx,lz); addColliders(c.x,c.z,w,d,yaw); };
    const rr=seededRandom(seed*41+5);
    // apron, taxiway and runway (each follows the ground)
    { const geo=new THREE.PlaneGeometry(34,16,8,4); geo.rotateX(-Math.PI/2); const pa=geo.attributes.position;
      for(let i=0;i<pa.count;i++) pa.setY(i,gY(pa.getX(i),pa.getZ(i))+0.04); geo.computeVertexNormals();
      const ap=new THREE.Mesh(geo,M.concrete); ap.position.z=1; ap.receiveShadow=true; g.add(ap); }
    { const geo=new THREE.PlaneGeometry(110,3,22,1); geo.rotateX(-Math.PI/2); const pa=geo.attributes.position;
      for(let i=0;i<pa.count;i++) pa.setY(i,gY(pa.getX(i),pa.getZ(i)-10)+0.05); geo.computeVertexNormals();
      const tw=new THREE.Mesh(geo,M.asphalt); tw.position.z=-10; tw.receiveShadow=true; g.add(tw);
      for(let x=-52;x<=52;x+=6) put(bx(2.0,0.02,0.12),M.yellow,x,gY(x,-10)+0.07,-10); }
    { const geo=new THREE.PlaneGeometry(112,8,24,2); geo.rotateX(-Math.PI/2); const pa=geo.attributes.position;
      for(let i=0;i<pa.count;i++) pa.setY(i,gY(pa.getX(i),pa.getZ(i)-20)+0.06); geo.computeVertexNormals();
      const rw=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map:rwyTex,roughness:0.95})); rw.position.z=-20; rw.receiveShadow=true; g.add(rw); }
    // runway edge lights and PAPI
    for(let x=-54;x<=54;x+=6){ for(const sd of [-1,1]) put(bx(0.18,0.12,0.18),M.light,x,gY(x,-20)+0.12,-20+sd*4.1); }
    for(let i=0;i<4;i++) put(bx(0.5,0.35,0.5),i<2?M.light:M.red,-54+i*2,gY(-54+i*2,-24)+0.2,-24);
    // terminal with glass front, canopy and name
    put(bx(18,6,10),M.white,0,3,9); coll(0,9,18,10);
    put(bx(18.4,0.5,10.4),M.concrete,0,6.2,9);
    put(bx(16,2.6,0.2),M.glass,0,2.2,14.05);
    put(bx(17,0.5,3.2),M.dark,0,4.6,15.4);
    for(const x of [-7,7]) put(bx(0.25,4.4,0.25),M.metal,x,2.2,15.8);
    { const tp=mallTextPanel(name,code+' • ARRIVALS • DEPARTURES',20,1.6,'#0f172a','#f8fafc'); tp.position.set(0,6.8,14.1); g.add(tp); }
    // control tower
    put(new THREE.CylinderGeometry(1.1,1.4,12,10),M.white,20,6,7); coll(20,7,3,3);
    put(new THREE.CylinderGeometry(2.2,1.8,2.2,10),M.glassLight,20,13.1,7);
    put(new THREE.CylinderGeometry(2.4,2.4,0.3,10),M.dark,20,14.3,7);
    put(new THREE.CylinderGeometry(0.05,0.05,4,5),M.metal,20,16.2,7);
    // hangars with arched roofs
    for(const hx of [-25,-36]){ put(bx(10,4,8),M.white,hx,2,9); coll(hx,9,10,8);
      const arch=new THREE.Mesh(new THREE.CylinderGeometry(4.2,4.2,10,14,1,false,0,Math.PI),M.metal); arch.rotation.z=Math.PI/2; arch.position.set(hx,4,9); g.add(arch);
      put(bx(6,3.4,0.2),M.dark,hx,1.7,13.05); }
    // fuel tanks, windsock, fence
    for(const tx of [10,13]) put(new THREE.CylinderGeometry(1.3,1.3,3,12),M.white,tx,1.5,-2);
    { const wx=-8, wz=-8; put(new THREE.CylinderGeometry(0.05,0.05,5,5),M.metal,wx,2.5,wz);
      const sock=new THREE.Mesh(new THREE.ConeGeometry(0.5,1.6,8),M.yellow); sock.rotation.z=Math.PI/2; sock.position.set(wx+1,4.6,wz); g.add(sock); }
    for(let x=-56;x<=56;x+=8){ for(const z of [-26,18]) put(new THREE.CylinderGeometry(0.06,0.06,1.8,5),M.metal,x,0.9,z); }
    // parked aircraft on the apron
    for(let i=0;i<2;i++){ const ac=buildAircraftMesh(THREE,'prop'); mergeStaticMeshes(THREE,ac); const lx=-8+i*13, lz=-1;
      ac.position.set(lx,gY(lx,lz)+0.05,lz); ac.rotation.y=i?0.4:-0.3; g.add(ac); coll(lx,lz,8,8); }
    // pylon at the road
    { const px=26, pz=22, py=gY(px,pz);
      put(bx(1.0,4.5,0.9),M.dark,px,py+2.25,pz); put(bx(3.6,1.8,0.5),M.blue,px,py+5.4,pz);
      const tp=mallTextPanel(name,code,3.6,1.8,'#1d4ed8','#ffffff'); tp.position.set(px,py+5.4,pz+0.27); g.add(tp);
      const c=toW(px,pz); addCircleCollider(c.x,c.z,0.8); }
    const keep=new Set(); g.traverse(o=>{ if(o.isMesh&&(Array.isArray(o.material)||o.material.transparent)) keep.add(o); });
    mergeStaticMeshes(THREE,g,keep);
    return {name,code,x:s.x,z:s.z,y:gy,yaw,kind:'Airport'};
  }

  function buildHospital(name,s,gy,seed){
    const M=mallMat, g=new THREE.Group(); g.position.set(s.x,gy,s.z); scene.add(g);
    const inf=nearestRoadInfo(world,s.x,s.z), yaw=Math.atan2(inf.px-s.x,inf.pz-s.z)||0; g.rotation.y=yaw;
    const cs=Math.cos(yaw), sn=Math.sin(yaw);
    const toW=(lx,lz)=>({x:s.x+lx*cs+lz*sn,z:s.z-lx*sn+lz*cs});
    const gY=(lx,lz)=>heightAt(s.x+lx*cs+lz*sn,s.z-lx*sn+lz*cs)-gy;
    const bx=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
    const put=(geo,mat,x,y,z)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; g.add(m); return m; };
    const coll=(lx,lz,w,d)=>{ const c=toW(lx,lz); addColliders(c.x,c.z,w,d,yaw); };
    // campus slab
    { const geo=new THREE.PlaneGeometry(46,36,8,6); geo.rotateX(-Math.PI/2); const pa=geo.attributes.position;
      for(let i=0;i<pa.count;i++) pa.setY(i,gY(pa.getX(i),pa.getZ(i))+0.03); geo.computeVertexNormals();
      const slab=new THREE.Mesh(geo,M.concrete); slab.receiveShadow=true; g.add(slab); }
    // main ward blocks with window bands
    const block=(lx,lz,w,d,h,mat)=>{ const py=gY(lx,lz); put(bx(w,h,d),mat,lx,py+h/2,lz); coll(lx,lz,w,d);
      for(let y2=1.6;y2<h-1;y2+=2.2){ put(bx(w+0.1,0.7,d+0.1),M.glassLight,lx,py+y2,lz); }
      put(bx(w+0.4,0.4,d+0.4),M.dark,lx,py+h+0.2,lz); };
    block(0,-7,20,11,12,M.white);
    block(-15,4,11,9,9,M.white);
    block(12,-10,10,8,7,M.white);
    // emergency wing with red canopy
    { const lx=11, lz=6, py=gY(lx,lz);
      put(bx(16,5,6),M.white,lx,py+2.5,lz); coll(lx,lz,16,6);
      put(bx(16.4,0.5,4.0),M.red,lx,py+5.1,lz+3.2);
      const ep=mallTextPanel('EMERGENCY','24 HOURS',12,1.2,'#b91c1c','#ffffff'); ep.position.set(lx,py+4.5,lz+3.1); g.add(ep);
      put(bx(8,0.15,4),M.concrete,lx,py+0.1,lz+5.2); }
    // ambulance bay with two ambulances
    for(let i=0;i<2;i++){ const lx=8+i*5, lz=11, py=gY(lx,lz);
      put(bx(4.6,1.8,2.0),M.white,lx,py+1.0,lz);
      put(bx(1.8,1.0,2.0),M.white,lx-1.4,py+1.0,lz);
      put(bx(4.6,0.35,2.02),M.red,lx,py+1.35,lz);
      put(bx(0.8,0.3,1.4),M.red,lx-0.4,py+2.05,lz);
      for(const wx of [-1.5,1.5]) for(const sd of [-1,1]) put(new THREE.CylinderGeometry(0.34,0.34,0.2,12),M.black,lx+wx,py+0.34,lz+sd*1.0); }
    // helipad
    { const lx=17, lz=-16, py=gY(lx,lz);
      put(new THREE.CircleGeometry(7,24),M.dark,lx,py+0.05,lz).rotation.x=-Math.PI/2;
      put(bx(1.0,0.06,4.2),M.white,lx-1.4,py+0.08,lz); put(bx(1.0,0.06,4.2),M.white,lx+1.4,py+0.08,lz); put(bx(2.8,0.06,1.0),M.white,lx,py+0.08,lz); }
    // parking rows
    for(let x=-18;x<=18;x+=3) put(bx(0.08,0.02,10),M.line,x,gY(x,15)+0.06,15);
    // pylon with a red H
    { const lx=-20, lz=14, py=gY(lx,lz);
      put(bx(0.9,5.0,0.8),M.dark,lx,py+2.5,lz);
      put(bx(3.6,2.4,0.5),M.white,lx,py+6.2,lz);
      put(bx(0.5,1.7,0.05),M.red,lx-0.8,py+6.2,lz+0.27); put(bx(0.5,1.7,0.05),M.red,lx+0.8,py+6.2,lz+0.27); put(bx(1.3,0.5,0.05),M.red,lx,py+6.2,lz+0.27);
      const tp=mallTextPanel(name,'HOSPITAL',10,1.2,'#111827','#f8fafc'); tp.position.set(lx,py+8.0,lz+0.27); g.add(tp);
      const c=toW(lx,lz); addCircleCollider(c.x,c.z,0.7); }
    const keep=new Set(); g.traverse(o=>{ if(o.isMesh&&(Array.isArray(o.material)||o.material.transparent)) keep.add(o); });
    mergeStaticMeshes(THREE,g,keep);
    return {name,x:s.x,z:s.z,y:gy,yaw,kind:'Hospital'};
  }

  function buildChurch(name,s,gy,style,seed){
    const M=mallMat, g=new THREE.Group(); g.position.set(s.x,gy,s.z); scene.add(g);
    const inf=nearestRoadInfo(world,s.x,s.z), yaw=Math.atan2(inf.px-s.x,inf.pz-s.z)||0; g.rotation.y=yaw;
    const cs=Math.cos(yaw), sn=Math.sin(yaw);
    const toW=(lx,lz)=>({x:s.x+lx*cs+lz*sn,z:s.z-lx*sn+lz*cs});
    const gY=(lx,lz)=>heightAt(s.x+lx*cs+lz*sn,s.z-lx*sn+lz*cs)-gy;
    const bx=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
    const put=(geo,mat,x,y,z)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; g.add(m); return m; };
    const coll=(lx,lz,w,d)=>{ const c=toW(lx,lz); addColliders(c.x,c.z,w,d,yaw); };
    const cross=(lx,ly,lz,sc=1)=>{ put(bx(0.18*sc,2.0*sc,0.18*sc),M.white,lx,ly,lz); put(bx(1.1*sc,0.18*sc,0.18*sc),M.white,lx,ly+0.35*sc,lz); };
    { const geo=new THREE.PlaneGeometry(30,26,6,6); geo.rotateX(-Math.PI/2); const pa=geo.attributes.position;
      for(let i=0;i<pa.count;i++) pa.setY(i,gY(pa.getX(i),pa.getZ(i))+0.03); geo.computeVertexNormals();
      const slab=new THREE.Mesh(geo,M.concrete); slab.receiveShadow=true; g.add(slab); }
    if(style==='cathedral'){
      // nave, pitched roof, tower, spire, arched windows, buttresses
      put(bx(10,8,20),M.white,0,4,-2); coll(0,-2,10,20);
      // proper gable roof over the nave
      for(const sd of [-1,1]){ const r=put(bx(6.1,0.3,20.6),M.dark,sd*2.55,9.35,-2); r.rotation.z=-sd*0.52; }
      put(bx(0.5,0.4,20.6),M.white,0,10.9,-2);
      for(const sd of [-1,1]) for(let z=-10;z<=6;z+=4) put(bx(0.9,2.6,1.0),M.white,sd*5.3,1.3,z);
      for(const sd of [-1,1]) for(const z of [-8,-3,2]){ put(bx(0.1,3.0,1.2),M.glassLight,sd*5.05,4.5,z);
        put(new THREE.CircleGeometry(0.6,10),M.glassLight,sd*5.06,6.2,z).rotation.y=sd*Math.PI/2; }
      put(bx(5,14,5),M.white,0,7,9); coll(0,9,5,5);
      put(new THREE.ConeGeometry(3.4,7,4),M.dark,0,17.5,9);
      cross(0,21.6,9,1.2);
      // tower front: arched doorway, rose window and side lancets
      put(bx(2.2,3.2,0.12),M.dark,0,1.6,11.55); put(new THREE.CircleGeometry(1.1,14),M.dark,0,3.2,11.56);
      put(new THREE.CircleGeometry(1.05,16),M.glassLight,0,8.0,11.56); put(new THREE.TorusGeometry(1.1,0.08,6,18),M.white,0,8.0,11.6);
      for(const sd of [-1,1]) put(bx(0.12,2.4,0.9),M.glassLight,sd*2.53,5.6,9);
      cross(0,11.4,11.62,0.7);
      put(bx(8,0.3,4),M.pale,0,0.15,13); put(bx(7,0.3,3),M.pale,0,0.45,12); put(bx(6,0.3,2),M.pale,0,0.75,11);
      put(new THREE.CircleGeometry(1.6,16),M.glassLight,0,10.3,11.55);
    } else if(style==='mega'){
      // big auditorium with a curved roof, glazed entrance, tall cross
      put(bx(26,10,14),M.white,0,5,-4); coll(0,-4,26,14);
      { const roof=new THREE.Mesh(new THREE.CylinderGeometry(7.2,7.2,26,16,1,false,0,Math.PI),M.metal); roof.rotation.z=Math.PI/2; roof.position.set(0,10,-4); g.add(roof); }
      put(bx(18,4.5,0.3),M.glass,0,2.8,3.1);
      put(bx(20,0.6,4),M.dark,0,5.6,4.4);
      for(const x of [-8,-4,0,4,8]) put(bx(0.2,5.2,0.2),M.metal,x,2.6,5.6);
      cross(0,14.5,2.4,1.6);
      for(let x=-20;x<=20;x+=3) put(bx(0.08,0.02,8),M.line,x,gY(x,12)+0.05,12);
    } else {
      // shrine / open-air church: white hall, colonnade, plaza and a big cross
      put(bx(22,7,10),M.white,0,3.5,-6); coll(0,-6,22,10);
      put(bx(23,0.5,11),M.dark,0,7.2,-6);
      for(let x=-10;x<=10;x+=5) put(bx(0.6,5,0.6),M.white,x,2.5,1);
      put(bx(23,0.6,4),M.white,0,5.2,2);
      put(bx(9,1.0,9),M.pale,0,0.5,10);
      cross(0,9,10,2.4);
    }
    const sp=mallTextPanel(name,style==='mega'?'CHURCH':'CATHEDRAL',8,1.2,'#111827','#facc15'); sp.position.set(0,style==='mega'?7.2:5.4,style==='cathedral'?11.7:style==='mega'?3.4:2.3); g.add(sp);
    const keep=new Set(); g.traverse(o=>{ if(o.isMesh&&(Array.isArray(o.material)||o.material.transparent)) keep.add(o); });
    mergeStaticMeshes(THREE,g,keep);
    return {name,x:s.x,z:s.z,y:gy,yaw,kind:'Church'};
  }

  const airportDefs=[['joburg','OR Tambo International Airport','JNB',95,-45],['durban','King Shaka International Airport','DUR',65,-55],['capeTown','Cape Town International Airport','CPT',85,35],['bloemfontein','Bram Fischer International Airport','BFN',55,55],['gqeberha','Chief Dawid Stuurman International Airport','PLZ',-75,45],['polokwane','Polokwane International Airport','PTG',65,-35]];
  const facilityBits=[];
  for(let i=0;i<airportDefs.length;i++){ const [pid,name,code,dx,dz]=airportDefs[i]; const p=PLACES[pid]; if(!p) continue;
    const s=bigSpot(p,dx,dz,58,30,i*2.3); facilityBits.push(buildAirport(name,code,s,s.gy,i)); }
  const hospitalDefs=[['joburg','Charlotte Maxeke Johannesburg Academic Hospital',30,20],['soweto','Chris Hani Baragwanath Hospital',40,-20],['pretoria','Steve Biko Academic Hospital',20,30],['durban','Inkosi Albert Luthuli Central Hospital',-30,20],['capeTown','Groote Schuur Hospital',40,-20],['bloemfontein','Universitas Academic Hospital',30,20],['gqeberha','Livingstone Hospital',20,-20],['polokwane','Polokwane Provincial Hospital',20,20],['kimberley','Kimberley Hospital',30,-10],['mbombela','Rob Ferreira Hospital',20,-20]];
  for(let i=0;i<hospitalDefs.length;i++){ const [pid,name,dx,dz]=hospitalDefs[i]; const p=PLACES[pid]; if(!p) continue;
    const s=bigSpot(p,dx,dz,27,22,100+i*1.7); facilityBits.push(buildHospital(name,s,s.gy,i)); }
  const churchDefs=[['soweto','Regina Mundi Cathedral','cathedral'],['capeTown',"St George's Cathedral",'cathedral'],['randburg','Rhema Bible Church','mega'],['polokwane','ZCC Moria Church','shrine'],['durban','Shembe Ekuphakameni','shrine']];
  for(let i=0;i<churchDefs.length;i++){ const [pid,name,style]=churchDefs[i]; const p=PLACES[pid]; if(!p) continue;
    const s=bigSpot(p,60+i*7,-45,22,19,200+i*2.1); facilityBits.push(buildChurch(name,s,s.gy,style,i)); }
  worldBits.pois.push(...facilityBits.map(f=>({kind:f.kind,name:f.name,x:f.x,z:f.z,w:f.kind==='Airport'?116:46,h:f.kind==='Airport'?18:14,d:f.kind==='Airport'?60:36,yaw:f.yaw,note:f.kind==='Airport'?'Runway, taxiway, apron, terminal, control tower and hangars.':f.kind==='Hospital'?'Wards, emergency department, ambulance bay and helipad.':'Place of worship.'})));

  // --- Districts: informal settlements, RDP housing, suburbs, industrial estates, forests, mines ---
  const zoneMat={
    dirt:new THREE.MeshStandardMaterial({color:0x8a7350,roughness:1}),
    shack:new THREE.MeshStandardMaterial({color:0x9aa0a6,roughness:0.85,metalness:0.4}),
    zinc:new THREE.MeshStandardMaterial({color:0x6e747a,roughness:0.7,metalness:0.5}),
    rdpWall:new THREE.MeshStandardMaterial({color:0xd8cfc0,roughness:0.9}),
    rdpRoof:new THREE.MeshStandardMaterial({color:0x8b4b3b,roughness:0.85}),
    house:new THREE.MeshStandardMaterial({color:0xe6e0d4,roughness:0.85}),
    tile:new THREE.MeshStandardMaterial({color:0x7c3f2f,roughness:0.8}),
    wall:new THREE.MeshStandardMaterial({color:0xb8a88e,roughness:0.95}),
    pool:new THREE.MeshStandardMaterial({color:0x3b82f6,roughness:0.2,metalness:0.3}),
    grass:new THREE.MeshStandardMaterial({color:0x6b9a4a,roughness:1}),
    tree:new THREE.MeshStandardMaterial({color:0x3f6b2c,roughness:1}),
    bark:new THREE.MeshStandardMaterial({color:0x6b4226,roughness:1}),
    pine:new THREE.MeshStandardMaterial({color:0x2f5d3a,roughness:1}),
    shed:new THREE.MeshStandardMaterial({color:0xb9c0c6,roughness:0.7,metalness:0.3}),
    rust:new THREE.MeshStandardMaterial({color:0x8a5a33,roughness:0.9}),
    concrete:new THREE.MeshStandardMaterial({color:0x9a978f,roughness:0.95}),
    tank:new THREE.MeshStandardMaterial({color:0xd9dde1,roughness:0.5,metalness:0.5}),
    water:new THREE.MeshStandardMaterial({color:0x1d4ed8,roughness:0.3}),
    dark:new THREE.MeshStandardMaterial({color:0x1f2937,roughness:0.8}),
  };
  const zoneAvoidAll=()=>[...mallAvoid,...rankAvoid,...worldBits.petrols.map(p=>({x:p.x,z:p.z,r:24})),...(worldBits.garages||[]).map(p=>({x:p.x,z:p.z,r:22}))];
  const zoneSpot=(p,dx,dz,hx,hz,seed)=>{
    const s=findSpotRect(p.x+dx,p.z+dz,hx,hz,{prefer:72,roadGap:24,seed,rings:30,avoid:zoneAvoidAll()});
    mallAvoid.push({x:s.x,z:s.z,r:Math.max(hx,hz)+6});
    return {x:s.x,z:s.z,gy:heightAt(s.x,s.z)};
  };
  const zoneInst=(geo,mat,n)=>{ const m=new THREE.InstancedMesh(geo,mat,n); m.instanceMatrix.setUsage(THREE.StaticDrawUsage); m.frustumCulled=false; scene.add(m); return m; };
  const putInst=(mesh,i,x,y,z,ry,sx=1,sy=1,sz=1)=>{ dummy.position.set(x,y,z); dummy.rotation.set(0,ry,0); dummy.scale.set(sx,sy,sz); dummy.updateMatrix(); mesh.setMatrixAt(i,dummy.matrix); };

  function buildInformalZone(z,seed){
    const rr=seededRandom(seed*17+3), cols=9, rows=7, n=cols*rows;
    const walls=zoneInst(new THREE.BoxGeometry(4,2.4,3),zoneMat.shack,n);
    const roofs=zoneInst(new THREE.BoxGeometry(4.4,0.12,3.5),zoneMat.zinc,n);
    const pal=[0x9aa0a6,0x8b8f94,0x7d8288,0xa8a29a,0x8a5a33,0x6b7280,0x5b6166,0x9c6b4a,0x4a5568];
    let i=0;
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
      const lx=(c-(cols-1)/2)*6.5+(rr()-0.5)*1.8, lz=(r-(rows-1)/2)*6.0+(rr()-0.5)*1.8;
      const wx=z.x+lx, wz=z.z+lz, y=heightAt(wx,wz), sc=0.8+rr()*0.4;
      putInst(walls,i,wx,y+1.2*sc,wz,(rr()-0.5)*0.3,sc,0.8+rr()*0.35,sc);
      walls.setColorAt(i,new THREE.Color(pal[Math.floor(rr()*pal.length)]));
      putInst(roofs,i,wx,y+2.45*sc,wz,0,sc,1,sc);
      addColliders(wx,wz,4*sc,3*sc);
      i++;
    }
    walls.instanceColor.needsUpdate=true;
    // communal tank, spaza container and toilets
    const tx=z.x+cols*3.6, tz=z.z-rows*3.2, ty=heightAt(tx,tz);
    const tank=new THREE.Mesh(new THREE.CylinderGeometry(1.2,1.2,2.4,12),zoneMat.water); tank.position.set(tx,ty+1.2,tz); scene.add(tank); addCircleCollider(tx,tz,1.2);
    const spaza=new THREE.Mesh(new THREE.BoxGeometry(6,2.6,2.4),new THREE.MeshStandardMaterial({color:0x2563eb,roughness:0.8})); spaza.position.set(z.x-cols*3.4,heightAt(z.x-cols*3.4,z.z)+1.3,z.z+2); scene.add(spaza); addColliders(z.x-cols*3.4,z.z+2,6,2.4);
    const spSign=signPlane('SPAZA','AIRTIME • BREAD • COLD DRINK',5,1.4,'#1d4ed8'); spSign.position.set(z.x-cols*3.4,heightAt(z.x-cols*3.4,z.z)+3.2,z.z+0.7); scene.add(spSign);
    for(let k=0;k<3;k++){ const px=z.x+(rr()-0.5)*cols*6, pz=z.z+(rr()-0.5)*rows*5, py=heightAt(px,pz);
      const loo=new THREE.Mesh(new THREE.BoxGeometry(1.2,1.8,1.2),zoneMat.rust); loo.position.set(px,py+0.9,pz); scene.add(loo); }
    // washing lines
    const lineMat=new THREE.MeshBasicMaterial({color:0xe5e7eb});
    for(let k=0;k<4;k++){ const px=z.x+(rr()-0.5)*cols*6, pz=z.z+(rr()-0.5)*rows*5, py=heightAt(px,pz);
      const ln=new THREE.Mesh(new THREE.BoxGeometry(0.03,0.03,4),lineMat); ln.position.set(px,py+2.1,pz); scene.add(ln); }
  }

  function buildRdpZone(z,seed){
    const rr=seededRandom(seed*23+5), rows=4, cols=10, n=rows*cols;
    const walls=zoneInst(new THREE.BoxGeometry(5,2.6,4.2),zoneMat.rdpWall,n);
    const roofs=zoneInst(new THREE.BoxGeometry(5.5,0.18,4.8),zoneMat.rdpRoof,n);
    const yard=zoneInst(new THREE.BoxGeometry(7.6,1.2,0.18),zoneMat.wall,n);
    let i=0;
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
      const lx=(c-(cols-1)/2)*8.4, lz=(r-(rows-1)/2)*9.2, wx=z.x+lx, wz=z.z+lz, y=heightAt(wx,wz);
      putInst(walls,i,wx,y+1.3,wz,0); putInst(roofs,i,wx,y+2.7,wz,0);
      addColliders(wx,wz,5,4.2);
      putInst(yard,i,wx,y+0.6,wz+3.0,0);
      i++;
    }
    // communal tap and a small play park
    const px=z.x, pz=z.z-rows*4.6-4, py=heightAt(px,pz);
    const tap=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,1.2,6),zoneMat.tank); tap.position.set(px,py+0.6,pz); scene.add(tap);
    const basin=new THREE.Mesh(new THREE.BoxGeometry(2,0.5,1.2),zoneMat.concrete); basin.position.set(px,py+0.25,pz); scene.add(basin);
    const park=new THREE.Mesh(new THREE.PlaneGeometry(14,8),zoneMat.grass); park.rotation.x=-Math.PI/2; park.position.set(z.x+30,heightAt(z.x+30,z.z)+0.05,z.z); scene.add(park);
  }

  function buildSuburbZone(z,seed){
    const rr=seededRandom(seed*29+7), rows=3, cols=6, n=rows*cols;
    const walls=zoneInst(new THREE.BoxGeometry(7,3.2,5.5),zoneMat.house,n);
    const roofs=zoneInst(new THREE.BoxGeometry(7.8,0.22,6.2),zoneMat.tile,n);
    const fences=zoneInst(new THREE.BoxGeometry(9,1.5,0.22),zoneMat.wall,n);
    const pools=zoneInst(new THREE.BoxGeometry(3,0.12,1.6),zoneMat.pool,n);
    const trunks=zoneInst(new THREE.CylinderGeometry(0.16,0.22,2.0,6),zoneMat.bark,cols*rows);
    const crowns=zoneInst(new THREE.IcosahedronGeometry(1.4,1),zoneMat.tree,cols*rows);
    let i=0;
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
      const lx=(c-(cols-1)/2)*12, lz=(r-(rows-1)/2)*13, wx=z.x+lx, wz=z.z+lz, y=heightAt(wx,wz);
      putInst(walls,i,wx,y+1.6,wz,0); putInst(roofs,i,wx,y+3.3,wz,0);
      addColliders(wx,wz,7,5.5);
      putInst(fences,i,wx,y+0.75,wz+5.0,0);
      const hasPool=rr()<0.55; putInst(pools,i,wx+1.2,y+0.1,wz-1.2,0,hasPool?1:0,1,hasPool?1:0);
      putInst(trunks,i,wx-5,y+1.0,wz+6.5,0); putInst(crowns,i,wx-5,y+2.6,wz+6.5,0);
      i++;
    }
  }

  function buildIndustrialZone(z,seed){
    const rr=seededRandom(seed*31+11);
    const g=new THREE.Group(); g.position.set(z.x,z.gy,z.z); scene.add(g);
    const add=(geo,mat,x,y,zz)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,zz); m.castShadow=true; m.receiveShadow=true; g.add(m); return m; };
    // four warehouses with gable roofs and roller doors
    for(let i=0;i<4;i++){
      const lx=-24+i*16, lz=-8;
      add(new THREE.BoxGeometry(13,6,16),zoneMat.shed,lx,3,lz);
      for(const sd of [-1,1]){ const r=add(new THREE.BoxGeometry(7.2,0.25,16.4),zoneMat.rust,lx+sd*3.1,7.0,lz); r.rotation.z=sd*0.5; }
      for(let k=-1;k<=1;k++) add(new THREE.BoxGeometry(3.2,4.2,0.15),zoneMat.dark,lx+k*4,2.1,lz+8.05);
      addColliders(z.x+lx,z.z+lz,13,16);
    }
    // silos, chimney, tank farm
    for(let i=0;i<4;i++) add(new THREE.CylinderGeometry(2.2,2.2,9,12),zoneMat.tank,28,4.5,-4+i*4.6);
    add(new THREE.CylinderGeometry(1.4,2.0,22,12),zoneMat.concrete,-32,11,10); add(new THREE.CylinderGeometry(1.5,1.5,1.0,12),zoneMat.dark,-32,22.4,10);
    for(let i=0;i<3;i++) add(new THREE.CylinderGeometry(3,3,5,14),zoneMat.tank,-8+i*8,2.5,12);
    // container stacks
    const cCols=[0xb91c1c,0x1d4ed8,0x15803d,0xd97706,0x6b7280];
    for(let i=0;i<10;i++){ const lx=-30+i*6.2, ly=(i%3)*2.6, lz=6+(i%2)*2.6;
      add(new THREE.BoxGeometry(6,2.5,2.4),new THREE.MeshStandardMaterial({color:cCols[i%cCols.length],roughness:0.7}),lx,ly+1.25,lz); }
    // loading canopy and a truck
    add(new THREE.BoxGeometry(20,0.4,8),zoneMat.shed,8,6,-20);
    for(const lx of [-1,17]) add(new THREE.CylinderGeometry(0.2,0.2,6,6),zoneMat.tank,lx,3,-20);
    const truck=buildVehicleMesh(THREE,'ranger',{color:0xd9dde1,plain:true}); truck.position.set(6,0.1,-15); truck.rotation.y=Math.PI/2; g.add(truck);
    const sign=signPlane('INDUSTRIAL PARK','WAREHOUSES • FREIGHT • LOGISTICS',10,2.6,'#111827'); sign.position.set(0,7.5,22); g.add(sign);
    const keep=new Set(); g.traverse(o=>{ if(o.isMesh&&Array.isArray(o.material)) keep.add(o); });
    mergeStaticMeshes(THREE,g,keep);
  }

  function buildForestZone(z,seed,kind){
    const rr=seededRandom(seed*37+13), rows=kind==='indigenous'?10:12, cols=kind==='indigenous'?16:20, n=rows*cols;
    const trunks=zoneInst(new THREE.CylinderGeometry(kind==='indigenous'?0.22:0.12,kind==='indigenous'?0.3:0.18,kind==='indigenous'?3.4:4.2,6),zoneMat.bark,n);
    const crowns=zoneInst(kind==='indigenous'?new THREE.IcosahedronGeometry(1.7,1):new THREE.ConeGeometry(1.5,5.0,7),kind==='indigenous'?zoneMat.tree:zoneMat.pine,n);
    let i=0;
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++){
      const lx=(c-(cols-1)/2)*(kind==='indigenous'?6.5:6.0)+(rr()-0.5)*2.2, lz=(r-(rows-1)/2)*6.5+(rr()-0.5)*2.2;
      const wx=z.x+lx, wz=z.z+lz, y=heightAt(wx,wz), sc=0.8+rr()*0.5;
      putInst(trunks,i,wx,y+(kind==='indigenous'?1.7:2.1)*sc,wz,0,sc,sc,sc);
      putInst(crowns,i,wx,y+(kind==='indigenous'?4.2:6.0)*sc,wz,rr()*3,sc,sc*1.1,sc);
      i++;
    }
  }

  function buildMineZone(z,seed,kind){
    const rr=seededRandom(seed*43+17);
    const g=new THREE.Group(); g.position.set(z.x,z.gy,z.z); scene.add(g);
    const add=(geo,mat,x,y,zz)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,zz); m.castShadow=true; m.receiveShadow=true; g.add(m); return m; };
    // headgear: four legs, cross braces and the sheave wheel
    for(const [sx,sz] of [[-3,-3],[3,-3],[-3,3],[3,3]]){ const leg=add(new THREE.BoxGeometry(0.35,18,0.35),zoneMat.rust,sx,9,sz); leg.rotation.z=sx*0.05; leg.rotation.x=-sz*0.05; }
    for(let k=2;k<16;k+=3){ add(new THREE.BoxGeometry(6.4,0.18,0.18),zoneMat.rust,0,k,-3); add(new THREE.BoxGeometry(6.4,0.18,0.18),zoneMat.rust,0,k,3); add(new THREE.BoxGeometry(0.18,0.18,6.4),zoneMat.rust,-3,k,0); add(new THREE.BoxGeometry(0.18,0.18,6.4),zoneMat.rust,3,k,0); }
    add(new THREE.BoxGeometry(7,0.4,7),zoneMat.dark,0,18.2,0);
    { const wheel=add(new THREE.CylinderGeometry(2.6,2.6,0.5,16),zoneMat.rust,0,19.6,0); wheel.rotation.x=Math.PI/2; }
    addColliders(z.x,z.z,8,8);
    // processing plant and conveyor
    add(new THREE.BoxGeometry(14,8,10),zoneMat.shed,16,4,-6); addColliders(z.x+16,z.z-6,14,10);
    add(new THREE.BoxGeometry(10,5,8),zoneMat.rust,16,2.5,8);
    { const conv=add(new THREE.BoxGeometry(24,0.8,1.6),zoneMat.dark,-2,9,8); conv.rotation.z=0.28; }
    for(let k=0;k<4;k++) add(new THREE.CylinderGeometry(1.8,1.8,8,12),zoneMat.tank,-20+k*4.2,4,-8);
    // slimes/tailings dam: broad flat-topped mound
    add(new THREE.CylinderGeometry(15,18,4,20),new THREE.MeshStandardMaterial({color:0xc9b98a,roughness:1}),-6,2,-22);
    // ore stockpiles
    for(let k=0;k<3;k++) add(new THREE.ConeGeometry(5,4,10),zoneMat.rust,22+k*6,2,12);
    // haul trucks
    for(let k=0;k<2;k++){ const tx=8+k*9, tz=16; add(new THREE.BoxGeometry(6,2.2,3.4),zoneMat.shed,tx,1.6,tz);
      add(new THREE.BoxGeometry(3,1.6,3.0),zoneMat.dark,tx+2.6,2.2,tz);
      for(const wx of [-2,2]) for(const sd of [-1,1]) add(new THREE.CylinderGeometry(0.9,0.9,0.7,10),zoneMat.dark,tx+wx,0.9,tz+sd*1.8); }
    // office, fence and warning sign
    add(new THREE.BoxGeometry(8,4,6),zoneMat.shed,-26,2,10); addColliders(z.x-26,z.z+10,8,6);
    for(let k=-30;k<=30;k+=6) add(new THREE.CylinderGeometry(0.07,0.07,1.8,5),zoneMat.dark,k,0.9,24);
    const sign=signPlane(kind.toUpperCase()+' MINE','AUTHORISED ACCESS ONLY • DANGER',10,2.6,'#b45309'); sign.position.set(0,3.6,24.2); g.add(sign);
    const keep=new Set(); g.traverse(o=>{ if(o.isMesh&&Array.isArray(o.material)) keep.add(o); });
    mergeStaticMeshes(THREE,g,keep);
  }

  for(let i=0;i<4;i++){ const p=PLACES[['khayelitsha','alexandra','umlazi','katlehong'][i]]; if(!p) continue;
    const s=zoneSpot(p,[60,50,-45,45][i],[-40,30,35,-35][i],35,27,300+i*1.9); buildInformalZone(s,i);
    worldBits.pois.push({kind:'Informal settlement',name:p.name+' informal settlement',x:s.x,z:s.z,w:64,h:4,d:52,note:'Dense backyard shacks, communal water tank, spaza and washing lines.'}); }
  for(let i=0;i<3;i++){ const p=PLACES[['soweto','tembisa','khayelitsha'][i]]; if(!p) continue;
    const s=zoneSpot(p,[70,-50,-55][i],[30,40,-30][i],42,28,400+i*2.3); buildRdpZone(s,i);
    worldBits.pois.push({kind:'RDP housing',name:p.name+' RDP extension',x:s.x,z:s.z,w:84,h:4,d:56,note:'Rows of state-built houses, yard walls, communal tap and a play park.'}); }
  for(let i=0;i<3;i++){ const p=PLACES[['sandton','alberton','capeTown'][i]]; if(!p) continue;
    const s=zoneSpot(p,[60,-55,-70][i],[40,35,45][i],36,26,500+i*2.7); buildSuburbZone(s,i);
    worldBits.pois.push({kind:'Suburb',name:p.name+' suburb',x:s.x,z:s.z,w:72,h:6,d:52,note:'Walled family homes with tiled roofs, driveways, pools and street trees.'}); }
  for(let i=0;i<2;i++){ const p=PLACES[['germiston','boksburg'][i]]; if(!p) continue;
    const s=zoneSpot(p,[60,-50][i],[-40,40][i],36,28,600+i*3.1); buildIndustrialZone(s,i);
    worldBits.pois.push({kind:'Industrial park',name:p.name+' industrial park',x:s.x,z:s.z,w:80,h:9,d:60,note:'Warehouses, silos, tank farm, container stacks and freight loading.'}); }
  for(let i=0;i<3;i++){ const p=PLACES[['mbombela','durban','gqeberha'][i]]; if(!p) continue;
    const s=zoneSpot(p,[-90,-80,-80][i],[-50,-60,-50][i],46,40,700+i*3.3); const kind=i===2?'indigenous':'pine'; buildForestZone(s,i,kind);
    worldBits.pois.push({kind:kind==='indigenous'?'Indigenous forest':'Timber plantation',name:(kind==='indigenous'?'Knysna forest ':p.name+' plantation'),x:s.x,z:s.z,w:84,h:8,d:68,note:kind==='indigenous'?'Dense indigenous canopy on the Garden Route.':'Rows of commercial pine for timber.'}); }
  for(let i=0;i<4;i++){ const p=PLACES[['kimberley','rustenburg','germiston','upington'][i]]; if(!p) continue;
    const s=zoneSpot(p,[-70,60,-70,60][i],[-40,-45,-40,-30][i],38,44,800+i*3.7); const kind=['diamond','platinum','gold','iron'][i]; buildMineZone(s,i,kind);
    worldBits.pois.push({kind:'Mine',name:kind.charAt(0).toUpperCase()+kind.slice(1)+' mine',x:s.x,z:s.z,w:76,h:20,d:88,note:'Headgear, processing plant, conveyor, slimes dam, stockpiles and haul trucks.'}); }

  // --- Bus terminals and stops, taxi stops ---
  const stopMat={
    body:new THREE.MeshStandardMaterial({color:0xf3f4f6,roughness:0.5}),
    glass:new THREE.MeshPhysicalMaterial({color:0x2d4a5a,roughness:0.12,metalness:0.3,transparent:true,opacity:0.6}),
    tyre:new THREE.MeshStandardMaterial({color:0x14171a,roughness:0.9}),
    steel:new THREE.MeshStandardMaterial({color:0x6b7280,metalness:0.6,roughness:0.5}),
    roof:new THREE.MeshStandardMaterial({color:0x9ca3af,roughness:0.8}),
    concrete:new THREE.MeshStandardMaterial({color:0x9a978f,roughness:0.95}),
    dark:new THREE.MeshStandardMaterial({color:0x1f2937,roughness:0.7}),
  };
  function buildBus(colour){
    const g=new THREE.Group();
    const add=(geo,mat,x,y,z)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); g.add(m); return m; };
    add(new THREE.BoxGeometry(11,2.6,2.5),stopMat.body,0,1.9,0);
    add(new THREE.BoxGeometry(10.6,0.9,2.54),stopMat.glass,0,2.45,0);
    add(new THREE.BoxGeometry(11.02,0.5,2.52),new THREE.MeshStandardMaterial({color:colour,roughness:0.55}),0,1.45,0);
    add(new THREE.BoxGeometry(2.6,0.4,0.1),stopMat.dark,3.6,3.05,1.28);
    add(new THREE.BoxGeometry(1.1,1.9,0.06),stopMat.glass,-3.2,1.9,1.28);
    add(new THREE.BoxGeometry(0.5,0.25,0.2),stopMat.dark,-5.5,1.1,0.9);
    for(const wx of [-3.8,3.8]) for(const sd of [-1,1]){ const wh=add(new THREE.CylinderGeometry(0.62,0.62,0.35,14),stopMat.tyre,wx,0.62,sd*1.15); wh.rotation.x=Math.PI/2; }
    mergeStaticMeshes(THREE,g); return g;
  }
  function busShelter(g,lx,lz,colour,title,sub){
    const add=(geo,mat,x,y,z)=>{ const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); g.add(m); return m; };
    add(new THREE.BoxGeometry(7,0.18,2.4),stopMat.roof,lx,2.6,lz);
    for(const dx of [-3,3]) add(new THREE.CylinderGeometry(0.09,0.09,2.6,6),stopMat.steel,lx+dx,1.3,lz);
    add(new THREE.BoxGeometry(7,1.6,0.08),stopMat.glass,lx,1.5,lz-1.1);
    add(new THREE.BoxGeometry(5,0.12,0.5),stopMat.steel,lx,0.55,lz-0.6);
    add(new THREE.CylinderGeometry(0.07,0.07,3.2,6),stopMat.steel,lx+3.6,1.6,lz);
    const sign=signPlane(title,sub,4.5,1.3,'#'+colour.toString(16).padStart(6,'0')); sign.position.set(lx+3.6,3.4,lz); g.add(sign);
  }
  const busDefs=[['joburg','Rea Vaya',0xf59e0b],['capeTown','MyCiTi',0xdc2626],['durban','People Mover',0x2563eb],['pretoria','A Re Yeng',0x16a34a],['gqeberha','Algoa Bus',0xf97316],['polokwane','Leeto la Polokwane',0x7c3aed]];
  for(let i=0;i<busDefs.length;i++){ const [pid,sys,col]=busDefs[i]; const p=PLACES[pid]; if(!p) continue;
    const s=zoneSpot(p,72,-50,28,19,900+i*1.3);
    const g=new THREE.Group(); g.position.set(s.x,s.gy,s.z); scene.add(g);
    const pad=new THREE.Mesh(new THREE.PlaneGeometry(44,28),stopMat.concrete); pad.rotation.x=-Math.PI/2; pad.position.y=0.05; pad.receiveShadow=true; g.add(pad);
    busShelter(g,-13,3,col,sys,'BUS TERMINAL • BRT');
    for(let b=0;b<2;b++){ const bus=buildBus(col); bus.position.set(-5+b*8,0.1,6-b*6); bus.rotation.y=b?0.12:-0.08; g.add(bus); addColliders(s.x-5+b*8,s.z+6-b*6,11,2.5); }
    const sign=signPlane(sys.toUpperCase(),'BUS • BRT • TICKETS',12,3,'#'+col.toString(16).padStart(6,'0')); sign.position.set(0,4.2,13); g.add(sign); addSignPosts(s.x,s.z+13,0,12,4.2);
    { const keep=new Set(); g.traverse(o=>{ if(o.isMesh&&(Array.isArray(o.material)||o.material.transparent)) keep.add(o); }); mergeStaticMeshes(THREE,g,keep); }
    worldBits.pois.push({kind:'Bus terminal',name:sys+' bus terminal',x:s.x,z:s.z,w:56,h:6,d:38,note:'Bus/BRT shelters, parked buses and a ticket sign. Buses run on the main corridors.'}); }
  const taxiStopDefs=[['soweto',0xd97706],['sandton',0x2563eb],['khayelitsha',0xdc2626],['umlazi',0x0891b2],['tembisa',0x16a34a],['katlehong',0xf59e0b],['mthatha',0x7c3aed],['bloemfontein',0xbe123c]];
  for(let i=0;i<taxiStopDefs.length;i++){ const [pid,col]=taxiStopDefs[i]; const p=PLACES[pid]; if(!p) continue;
    const s=zoneSpot(p,-58,44,15,11,1000+i*1.7);
    const g=new THREE.Group(); g.position.set(s.x,s.gy,s.z); scene.add(g);
    busShelter(g,0,0,col,'TAXI STOP','HAND SIGN • PICK UP');
    { const keep=new Set(); g.traverse(o=>{ if(o.isMesh&&(Array.isArray(o.material)||o.material.transparent)) keep.add(o); }); mergeStaticMeshes(THREE,g,keep); }
    worldBits.pois.push({kind:'Taxi stop',name:p.name+' taxi stop',x:s.x,z:s.z,w:18,h:5,d:13,note:'Roadside commuters hail taxis with hand signs showing the direction they are going.'}); }

  // --- Toll plazas on every long freeway corridor ---
  worldBits.tolls=[];
  { const tollMat={
      steel:new THREE.MeshStandardMaterial({color:0x6b7280,metalness:0.6,roughness:0.5}),
      roof:new THREE.MeshStandardMaterial({color:0xe5e7eb,roughness:0.7}),
      booth:new THREE.MeshStandardMaterial({color:0xf8fafc,roughness:0.6}),
      glass:new THREE.MeshPhysicalMaterial({color:0x2d4a5a,roughness:0.1,metalness:0.3}),
      yellow:new THREE.MeshStandardMaterial({color:0xfacc15,roughness:0.6}),
      red:new THREE.MeshStandardMaterial({color:0xdc2626,roughness:0.5}),
    };
    const seenToll=new Set();
    for(const [a,b] of edges){ const ek=[a,b].sort().join('|'); const m=meta[ek]||{}; if(!m.freeway||surface[ek]!=='highway') continue;
      const A=graph[a],B=graph[b]; if(!A||!B) continue; if(Math.hypot(B.x-A.x,B.z-A.z)<260) continue;
      if(seenToll.has(ek)) continue; seenToll.add(ek);
      const pts=curvePoints(world,a,b); if(pts.length<4) continue;
      const pi=Math.max(1,Math.min(pts.length-2,Math.floor(pts.length*0.42)));
      const P=pts[pi], Q=pts[pi+1]; const tx=Q.x-P.x, tz=Q.z-P.z, tl=Math.hypot(tx,tz)||1;
      const yaw=Math.atan2(tx/tl,tz/tl), gy=heightAt(P.x,P.z);
      const g=new THREE.Group(); g.position.set(P.x,gy,P.z); g.rotation.y=yaw; scene.add(g);
      const put2=(geo,mat,x,y,z)=>{ const mm=new THREE.Mesh(geo,mat); mm.position.set(x,y,z); mm.castShadow=true; mm.receiveShadow=true; g.add(mm); return mm; };
      const price=45+((a.length+b.length)%5)*12.5;
      put2(new THREE.BoxGeometry(30,0.6,10),tollMat.roof,0,6.2,0);
      put2(new THREE.BoxGeometry(30,1.0,0.2),tollMat.yellow,0,6.2,5.05);
      for(const sx of [-13,13]) for(const sz of [-3.5,3.5]){ put2(new THREE.CylinderGeometry(0.25,0.25,6,8),tollMat.steel,sx,3,sz);
        addCircleCollider(P.x+sx*Math.cos(yaw)+sz*Math.sin(yaw),P.z-sx*Math.sin(yaw)+sz*Math.cos(yaw),0.4); }
      for(const sx of [-8,-3,3,8]){ put2(new THREE.BoxGeometry(1.6,2.6,2.2),tollMat.booth,sx,1.3,0);
        put2(new THREE.BoxGeometry(1.4,1.1,0.06),tollMat.glass,sx,1.7,1.12);
        put2(new THREE.BoxGeometry(0.12,0.12,3.0),tollMat.red,sx+1.4,1.1,1.6);
        addColliders(P.x+sx*Math.cos(yaw),P.z-sx*Math.sin(yaw),1.6,2.2,yaw); }
      const ts=signPlane('TOLL GATE',(m.name||'N1')+' • R '+price.toFixed(2),12,2.6,'#0f172a','#facc15');
      ts.position.set(0,7.7,0.4); g.add(ts);
      { const keep=new Set(); g.traverse(o=>{ if(o.isMesh&&Array.isArray(o.material)) keep.add(o); }); mergeStaticMeshes(THREE,g,keep); }
      worldBits.tolls.push({x:P.x,z:P.z,y:gy,route:m.name||'',price}); }
  }

  // Parks: lawns, paths, trees, benches, playground, lamps (ponds at two)
  const parkDefs=[{name:'Riverside Park',near:'sandton'},{name:'Gold Reef Park',near:'joburg'},{name:'Jacques Park',near:'pretoria'},{name:'Willow Park',near:'alberton'},{name:'Kruger Park (mini)',near:'randburg',pond:true},{name:'Emfuleni Park',near:'kempton',pond:true}];
  { const trunkGeoP=new THREE.CylinderGeometry(0.18,0.3,2.8,6), canGeoP=new THREE.SphereGeometry(1.9,8,6), canGeoP2=new THREE.SphereGeometry(1.35,8,6);
    const trunkMatP=new THREE.MeshStandardMaterial({color:0x6b4226,roughness:1}), canMatP=new THREE.MeshStandardMaterial({color:0x4f7d3a,roughness:1}), canMatP2=new THREE.MeshStandardMaterial({color:0x6b8f46,roughness:1});
    for(const pd of parkDefs){
      const p=PLACES[pd.near]; const s=spotNear(p.x,p.z,54,Math.floor(rnd()*5),34);
      const gy=heightAt(s.x,s.z); const grp=new THREE.Group(); grp.position.set(s.x,gy,s.z); const pry=rnd()*3; grp.rotation.y=pry; scene.add(grp);
      const lawn=new THREE.Mesh(new THREE.CircleGeometry(27,26),new THREE.MeshStandardMaterial({color:0x63934a,roughness:1})); lawn.rotation.x=-Math.PI/2; lawn.position.y=0.06; lawn.receiveShadow=true; grp.add(lawn);
      const path1=new THREE.Mesh(new THREE.BoxGeometry(50,0.07,3.4),new THREE.MeshStandardMaterial({color:0xc9b18a,roughness:1})); path1.position.y=0.09; path1.receiveShadow=true; grp.add(path1);
      const path2=path1.clone(); path2.rotation.y=Math.PI/2; grp.add(path2);
      if(pd.pond){ const pond=new THREE.Mesh(new THREE.CircleGeometry(6.5,20),new THREE.MeshStandardMaterial({color:0x3b82f6,roughness:0.15,metalness:0.25})); pond.rotation.x=-Math.PI/2; pond.position.set(-11,0.1,-10); grp.add(pond);
        for(let ri=0;ri<3;ri++){ const rock=new THREE.Mesh(new THREE.SphereGeometry(0.7+ri*0.25,7,6),new THREE.MeshStandardMaterial({color:0x8a8d91,roughness:1})); rock.position.set(-11+Math.cos(ri*2.2)*7,0.25,-10+Math.sin(ri*2.2)*7); rock.scale.y=0.6; grp.add(rock); } }
      for(let ti=0;ti<5;ti++){ const a=ti/5*Math.PI*2+rnd()*0.5, r=13+rnd()*10, tx=Math.cos(a)*r, tz=Math.sin(a)*r;
        addCircleCollider(s.x+tx*Math.cos(pry)+tz*Math.sin(pry), s.z-tx*Math.sin(pry)+tz*Math.cos(pry), 0.4);
        const tr=new THREE.Mesh(trunkGeoP,trunkMatP); tr.position.set(tx,1.4,tz); tr.castShadow=true; grp.add(tr);
        const c1=new THREE.Mesh(canGeoP,ti%2?canMatP:canMatP2); c1.position.set(tx,3.6,tz); c1.castShadow=true; grp.add(c1);
        const c2=new THREE.Mesh(canGeoP2,canMatP); c2.position.set(tx+1.1,4.5,tz+0.4); c2.castShadow=true; grp.add(c2); }
      for(const [bx,bz,br] of [[7,2.6,0],[-8,-2.6,Math.PI],[2.6,9,Math.PI/2],[-2.6,-9,-Math.PI/2]]){
        const seat=new THREE.Mesh(new THREE.BoxGeometry(2.3,0.14,0.62),new THREE.MeshStandardMaterial({color:0x8a5a33,roughness:0.9})); seat.position.set(bx,0.55,bz); seat.rotation.y=br; seat.castShadow=true; grp.add(seat);
        const back=new THREE.Mesh(new THREE.BoxGeometry(2.3,0.55,0.1),seat.material); back.position.set(bx-Math.sin(br)*0.32,0.95,bz-Math.cos(br)*0.32); back.rotation.y=br; back.rotation.x=-0.18; grp.add(back); }
      for(const [lx,lz] of [[10,10],[-10,-10]]){ const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.13,3.6,6),darkMat()); pole.position.set(lx,1.8,lz); grp.add(pole);
        const head=new THREE.Mesh(new THREE.SphereGeometry(0.32,8,6),worldBits.lampMaterial||new THREE.MeshStandardMaterial({color:0xffd98a})); head.position.set(lx,3.7,lz); grp.add(head); }
      // playground: platform + slide + swings
      { const plat=new THREE.Mesh(new THREE.BoxGeometry(3,0.25,3),new THREE.MeshStandardMaterial({color:0x2563eb,roughness:0.7})); plat.position.set(12,1.25,10); plat.castShadow=true; grp.add(plat);
        for(const [lx,lz] of [[10.7,8.7],[13.3,8.7],[10.7,11.3],[13.3,11.3]]){ const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,1.25,6),darkMat()); leg.position.set(lx,0.62,lz); grp.add(leg); }
        const slide=new THREE.Mesh(new THREE.BoxGeometry(0.9,0.12,3.6),new THREE.MeshStandardMaterial({color:0xf97316,roughness:0.5})); slide.position.set(12,0.75,13.1); slide.rotation.x=0.62; slide.castShadow=true; grp.add(slide);
        const bar=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,4.4,8),darkMat()); bar.rotation.z=Math.PI/2; bar.position.set(-12,2.6,8); grp.add(bar);
        for(const sx2 of [-13.8,-10.2]){ for(const sz2 of [-0.9,0.9]){ const leg=new THREE.Mesh(new THREE.BoxGeometry(0.12,2.9,0.12),darkMat()); leg.position.set(sx2,1.35,8+sz2); leg.rotation.x=sz2>0?-0.35:0.35; grp.add(leg); }
          const sw=new THREE.Mesh(new THREE.BoxGeometry(0.55,0.09,0.4),new THREE.MeshStandardMaterial({color:0xdc2626,roughness:0.7})); sw.position.set(sx2,1.05,8); grp.add(sw);
          for(const cx2 of [-0.2,0.2]){ const ch=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.025,1.5,5),darkMat()); ch.position.set(sx2+cx2,1.82,8); grp.add(ch); } } }
      worldBits.pois.push({kind:'Park',name:pd.name,x:s.x,z:s.z,w:56,h:7,d:56,note:'Lawn, paths, benches, playground swings'+(pd.pond?' and a pond':'')+' — trees inside the park are its own, not the street scatter.'});
    } }
  // Traffic lights: mast-arm signals over EVERY approach lane, heads facing the traffic they control,
  // big lensed aspects with visors on yellow backing boards + additive glow halos (visible at distance, day/night)
  const tlNodes=['joburg','germiston','soweto','pretoria','tembisa','sandton','g_0_0','g_-200_-200','g_200_200','g_-400_200','g_0_-400','g_200_-200','g_-200_200','g_400_0','g_0_200'];
  { // every other junction that needs robots too: all place centres + any 3+-way junction on classified roads
    const seen=new Set(tlNodes);
    const classW=em=>{ if(!em) return 1; if(em.freeway) return (em.cls||'')[0]==='N'?6:4.5; if((em.cls||'').startsWith('R')) return 3.2; if((em.cls||'').startsWith('M')) return 2.4; return em.cls==='gravel'?0.4:1; };
    for(const nid of Object.keys(graph)){ if(seen.has(nid)) continue;
      let deg=0,score=0;
      for(const [a,b] of edges){ if(a!==nid&&b!==nid) continue; deg++; score+=classW(meta[[a,b].sort().join('|')]||{}); }
      if((deg>=3&&(PLACES[nid]||score>=11))||(PLACES[nid]&&deg>=2)){ seen.add(nid); tlNodes.push(nid); } } }
  const glowTex=canvasTexture(128,128,(g,w,h)=>{ const gr=g.createRadialGradient(64,64,2,64,64,62); gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.35,'rgba(255,255,255,0.5)'); gr.addColorStop(1,'rgba(255,255,255,0)'); g.fillStyle=gr; g.fillRect(0,0,w,h); });
  tlNodes.forEach((nid,ti)=>{ const n=graph[nid]; if(!n) return;
    const tspot=clearSignSpot(n.x+9,n.z+9,14,4); const ngy=heightAt(tspot.x,tspot.z);
    // Street-name board at the corner (kept, off the carriageway, with collider)
    const sn=signPlane(PLACES[nid]?PLACES[nid].name.split(' ')[0].toUpperCase():(nid.startsWith('g_')?'M1 • GAUTENG':nid.toUpperCase()), nid==='joburg'?'N1 SOUTH →':nid==='pretoria'?'N1 NORTH →':'KEEP LEFT • SA',8,2.1,'#14532d');
    sn.position.set(tspot.x,ngy+8.4,tspot.z); sn.rotation.y=0.78; scene.add(sn);
    addCircleCollider(tspot.x,tspot.z,0.4);
    const poleMat=new THREE.MeshStandardMaterial({color:0x3d4a42,roughness:0.5,metalness:0.45});
    const blackMat=new THREE.MeshStandardMaterial({color:0x111827,roughness:0.6,metalness:0.2});
    const yellowMat=new THREE.MeshStandardMaterial({color:0xfacc15,roughness:0.55,metalness:0.1});
    const cols=[0xff2a1e,0xffb000,0x2bff4d];
    // Approaches + phase groups by road axis: through-pairs (both directions on the same road) share green,
    // conflicting axes alternate — a fully functioning two/multi-phase junction for drivers from every side.
    const approaches=[];
    for(const [a,b] of edges){ if(a!==nid&&b!==nid) continue; const other=graph[a===nid?b:a]; if(!other) continue;
      const ek=[a,b].sort().join('|'); const em=meta[ek]||{}; const half=roadWidthFor(em,surface[ek])/2;
      let dx=other.x-n.x, dz=other.z-n.z; const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
      approaches.push({otherId:other.id,dx,dz,half}); }
    const phaseAxes=[]; const approachGroup={};
    for(const ap of approaches){ const axis=((Math.atan2(ap.dz,ap.dx)%Math.PI)+Math.PI)%Math.PI;
      let gi=phaseAxes.findIndex(ax=>{ let d=Math.abs(ax-axis); d=Math.min(d,Math.PI-d); return d<0.3; }); // only near-opposite directions share a phase
      if(gi<0){ phaseAxes.push(axis); gi=phaseAxes.length-1; }
      ap.group=gi; approachGroup[ap.otherId]=gi; }
    const lampMatsByGroup=phaseAxes.map(()=>cols.map(c=>new THREE.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:0.12,roughness:0.3})));
    const glowMatsByGroup=phaseAxes.map(()=>cols.map(c=>new THREE.SpriteMaterial({map:glowTex,color:c,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending})));
    for(const ap of approaches){ const dx=ap.dx, dz=ap.dz, half=ap.half;
      const lx=-dz, lz=dx; // left of approaching traffic (they travel along -d into the junction)
      let poleX=n.x+dx*11+lx*(half+2.4), poleZ=n.z+dz*11+lz*(half+2.4);
      { const cp=clearPoleSpot(poleX,poleZ); poleX=cp.x; poleZ=cp.z; } // never stand a mast in a crossing carriageway
      const pgy=heightAt(poleX,poleZ);
      const armLen=half+4.6, armDirX=-lx, armDirZ=-lz;
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.24,7.8,8),poleMat); pole.position.set(poleX,pgy+3.9,poleZ); pole.castShadow=true; scene.add(pole);
      addCircleCollider(poleX,poleZ,0.35);
      const arm=new THREE.Mesh(new THREE.BoxGeometry(armLen,0.2,0.2),poleMat);
      arm.position.set(poleX+armDirX*armLen/2,pgy+7.6,poleZ+armDirZ*armLen/2); arm.rotation.y=Math.atan2(-armDirZ,armDirX); arm.castShadow=true; scene.add(arm);
      const headX=poleX+armDirX*(armLen-1.1), headZ=poleZ+armDirZ*(armLen-1.1);
      const head=new THREE.Group(); head.position.set(headX,heightAt(headX,headZ),headZ); head.rotation.y=Math.atan2(dx,dz); scene.add(head); // local +Z faces approaching traffic
      const drop=new THREE.Mesh(new THREE.BoxGeometry(0.16,1.9,0.16),poleMat); drop.position.y=6.85; head.add(drop);
      const board=new THREE.Mesh(new THREE.BoxGeometry(1.75,3.9,0.1),yellowMat); board.position.set(0,5.9,-0.2); head.add(board); // yellow backing board
      const box=new THREE.Mesh(new THREE.BoxGeometry(1.3,3.4,0.5),blackMat); box.position.set(0,5.9,0); box.castShadow=true; head.add(box);
      cols.forEach((c,i)=>{ const ly=7.0-i*1.1;
        const lamp=new THREE.Mesh(new THREE.CylinderGeometry(0.42,0.42,0.16,16),lampMatsByGroup[ap.group][i]); lamp.rotation.x=Math.PI/2; lamp.position.set(0,ly,0.3); head.add(lamp);
        const visor=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.07,0.62),blackMat); visor.position.set(0,ly+0.44,0.52); visor.rotation.x=0.35; head.add(visor);
        const spr=new THREE.Sprite(glowMatsByGroup[ap.group][i]); spr.position.set(0,ly,0.6); spr.scale.set(2.7,2.7,1); head.add(spr); }); }
    worldBits.trafficLights.push({nodeId:nid,x:n.x,z:n.z,phase:(ti%4),groups:phaseAxes.length,approachGroup,
      approaches:approaches.map(a2=>({from:a2.otherId,dx:a2.dx,dz:a2.dz,group:a2.group})),
      lampsByGroup:lampMatsByGroup.map(ms=>ms.map(m=>({material:m}))), glowsByGroup:glowMatsByGroup.map(ms=>ms.map(m=>({material:m}))),
      lamps:lampMatsByGroup[0].map(m=>({material:m})), glows:glowMatsByGroup[0].map(m=>({material:m}))});
  });
  // Stop lines + zebra crossings at signalised junctions (instanced paint)
  { const marks=[];
    for(const nid of tlNodes){ const n=graph[nid]; if(!n) continue;
      for(const [a,b] of edges){ if(a!==nid&&b!==nid) continue; const other=graph[a===nid?b:a]; if(!other) continue;
        const ek=[a,b].sort().join('|'); const em=meta[ek]||{}; const wdt=roadWidthFor(em,surface[ek]);
        let dx=n.x-other.x, dz=n.z-other.z; const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
        const lx=dz, lz=-dx; // left of travel into the junction
        const yaw=Math.atan2(-lz,lx);
        for(let zi=-2;zi<=2;zi++) marks.push({x:n.x-dx*10+lx*zi*2.1, z:n.z-dz*10+lz*zi*2.1, yaw, w:1.15, len:2.6});
        marks.push({x:n.x-dx*6.4+lx*(wdt*0.25), z:n.z-dz*6.4+lz*(wdt*0.25), yaw, w:wdt*0.48, len:0.55});
      } }
    const markMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,0.03,1),new THREE.MeshBasicMaterial({color:0xe8eaec}),Math.max(1,marks.length));
    const dummyM=new THREE.Object3D();
    markMesh.count=marks.length; marks.forEach((mk,i)=>{ dummyM.position.set(mk.x,heightAt(mk.x,mk.z)+0.18,mk.z); dummyM.rotation.set(0,mk.yaw,0); dummyM.scale.set(mk.w,1,mk.len); dummyM.updateMatrix(); markMesh.setMatrixAt(i,dummyM.matrix); });
    scene.add(markMesh); }
  // Speed camera poles on highway
  worldBits.cameras=[{x:-180,z:-260,limitKmh:100},{x:180,z:-760,limitKmh:100},{x:-470,z:120,limitKmh:80}];
  for(const cam of worldBits.cameras){ const cspot=clearSignSpot(cam.x,cam.z,11); cam.x=cspot.x; cam.z=cspot.z; addCircleCollider(cam.x,cam.z,0.4); const gy=heightAt(cam.x,cam.z); const pole=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.25,7,6),new THREE.MeshStandardMaterial({color:0xf3f4f6})); pole.position.set(cam.x,gy+3.5,cam.z); const box=new THREE.Mesh(new THREE.BoxGeometry(2.2,0.6,0.6),new THREE.MeshStandardMaterial({color:0xfacc15})); box.position.set(cam.x,gy+6.8,cam.z); scene.add(pole,box);
    const limTex=canvasTexture(128,128,(g,w,h)=>{ g.fillStyle='#fff'; g.beginPath(); g.arc(64,64,60,0,7); g.fill(); g.strokeStyle='#dc2626'; g.lineWidth=14; g.beginPath(); g.arc(64,64,52,0,7); g.stroke(); g.fillStyle='#111827'; g.font='900 44px Arial'; g.textAlign='center'; g.fillText(String(cam.limitKmh),64,80); });
    const lim=new THREE.Mesh(new THREE.CircleGeometry(1.3,20),new THREE.MeshBasicMaterial({map:limTex,transparent:true,side:THREE.DoubleSide})); lim.position.set(cam.x+2.2,gy+4.6,cam.z); lim.rotation.y=0.6; scene.add(lim); }
  // Roadblock cones on Joburg→Pretoria highway
  worldBits.roadblock={x:-60,z:-410};
  for(let i=0;i<8;i++){ const cone=new THREE.Mesh(new THREE.ConeGeometry(0.55,1.3,8),new THREE.MeshStandardMaterial({color:0xf97316})); cone.position.set(worldBits.roadblock.x-7+i*2,heightAt(worldBits.roadblock.x-7+i*2,worldBits.roadblock.z)+0.65,worldBits.roadblock.z); scene.add(cone); }

  // ================= Road signs (SA / UN convention) =================
  // Every sign is placed on the verge, off the carriageway, on a physical post with a collider.
  // Textures are cached by key so repeated signs share one GPU texture.
  const signTexCache=new Map();
  const sTex=(key,w,h,draw)=>{ let tx=signTexCache.get(key); if(!tx){ tx=canvasTexture(w,h,draw); signTexCache.set(key,tx); } return tx; };
  const panelMatCache=new Map();
  const panelMat=(key,opaque)=>{ const k=key+(opaque?'O':'T'); let m=panelMatCache.get(k);
    if(!m){ m=new THREE.MeshBasicMaterial({transparent:!opaque,side:THREE.DoubleSide,depthWrite:opaque}); panelMatCache.set(k,m); } return m; };

  // --- face textures ---
  const speedTex=(kmh)=>sTex('spd'+kmh,128,128,(g,w,h)=>{ g.clearRect(0,0,w,h);
    g.fillStyle='#fff'; g.beginPath(); g.arc(64,64,60,0,7); g.fill();
    g.strokeStyle='#d71920'; g.lineWidth=13; g.beginPath(); g.arc(64,64,52,0,7); g.stroke();
    g.fillStyle='#111827'; g.font='900 '+(kmh>=100?46:56)+'px Arial'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(String(kmh),64,68); });
  const stopTex=()=>sTex('stop',128,128,(g,w,h)=>{ g.clearRect(0,0,w,h);
    g.fillStyle='#d71920'; g.strokeStyle='#fff'; g.lineWidth=8; g.beginPath();
    for(let i=0;i<8;i++){ const a=Math.PI/8+i*Math.PI/4, px=64+56*Math.cos(a),py=64+56*Math.sin(a); i?g.lineTo(px,py):g.moveTo(px,py); }
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle='#fff'; g.font='900 34px Arial'; g.textAlign='center'; g.textBaseline='middle'; g.fillText('STOP',64,66); });
  const giveWayTex=()=>sTex('giveway',128,128,(g,w,h)=>{ g.clearRect(0,0,w,h);
    g.fillStyle='#fff'; g.strokeStyle='#d71920'; g.lineWidth=11; g.beginPath(); g.moveTo(64,16); g.lineTo(118,108); g.lineTo(10,108); g.closePath(); g.fill(); g.stroke(); });
  const keepLeftTex=()=>sTex('keepleft',128,128,(g,w,h)=>{ g.clearRect(0,0,w,h);
    g.fillStyle='#1565c0'; g.beginPath(); g.arc(64,64,60,0,7); g.fill();
    g.strokeStyle='#fff'; g.lineWidth=9; g.beginPath(); g.arc(64,64,52,0,7); g.stroke();
    g.fillStyle='#fff'; g.beginPath(); g.moveTo(58,96); g.lineTo(58,54); g.quadraticCurveTo(58,34,84,34); g.lineTo(84,46); g.lineTo(100,28); g.lineTo(84,12); g.lineTo(84,22); g.quadraticCurveTo(38,22,38,54); g.lineTo(38,96); g.closePath(); g.fill(); });
  const noOvertakeTex=()=>sTex('notake',128,128,(g,w,h)=>{ g.clearRect(0,0,w,h);
    g.fillStyle='#fff'; g.beginPath(); g.arc(64,64,60,0,7); g.fill(); g.strokeStyle='#d71920'; g.lineWidth=12; g.beginPath(); g.arc(64,64,53,0,7); g.stroke();
    g.strokeStyle='#d71920'; g.lineWidth=8; g.beginPath(); g.moveTo(46,32); g.lineTo(30,64); g.lineTo(46,96); g.moveTo(82,32); g.lineTo(98,64); g.lineTo(82,96); g.stroke();
    g.strokeStyle='#111'; g.lineWidth=5; g.beginPath(); g.moveTo(20,64); g.lineTo(108,64); g.stroke(); });
  const warnTex=(kind)=>sTex('warn'+kind,128,128,(g,w,h)=>{ g.clearRect(0,0,w,h);
    g.fillStyle='#facc15'; g.strokeStyle='#d71920'; g.lineWidth=10; g.beginPath(); g.moveTo(64,12); g.lineTo(120,112); g.lineTo(8,112); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle='#111827'; g.fillStyle='#111827'; g.lineWidth=7; g.lineCap='round'; g.lineJoin='round';
    if(kind==='curveL'||kind==='curveR'){ const s=kind==='curveL'?-1:1; g.beginPath(); g.moveTo(90,98); g.quadraticCurveTo(74,52,64+s*22,44); g.stroke(); g.beginPath(); g.moveTo(64+s*22,44); g.lineTo(64+s*22+s*14,54); g.moveTo(64+s*22,44); g.lineTo(64+s*22+s*4,60); g.stroke(); }
    else if(kind==='cross'){ g.fillRect(56,44,16,52); g.fillRect(36,64,56,16); }
    else if(kind==='ped'){ g.beginPath(); g.arc(64,46,10,0,7); g.fill(); g.lineWidth=9; g.beginPath(); g.moveTo(64,60); g.lineTo(64,88); g.moveTo(64,66); g.lineTo(48,80); g.moveTo(64,66); g.lineTo(80,78); g.moveTo(64,88); g.lineTo(52,104); g.moveTo(64,88); g.lineTo(78,104); g.stroke(); }
    else if(kind==='animal'){ g.beginPath(); g.ellipse(64,74,26,16,0,0,7); g.fill(); g.fillRect(46,84,7,16); g.fillRect(76,84,7,16); g.beginPath(); g.ellipse(93,66,11,9,0,0,7); g.fill(); g.lineWidth=4; g.beginPath(); g.moveTo(86,58); g.lineTo(82,50); g.moveTo(98,58); g.lineTo(102,50); g.stroke(); }
    else if(kind==='hump'){ g.lineWidth=9; g.beginPath(); g.moveTo(24,92); g.quadraticCurveTo(64,52,104,92); g.stroke(); g.lineWidth=5; g.beginPath(); g.moveTo(30,100); g.lineTo(98,100); g.stroke(); }
    else if(kind==='gravel'){ for(const [px,py,r] of [[46,88,9],[70,92,7],[88,84,6],[58,70,6],[82,68,5]]){ g.beginPath(); g.arc(px,py,r,0,7); g.fill(); } }
    else if(kind==='bridge'){ g.lineWidth=7; g.beginPath(); g.moveTo(28,96); g.lineTo(28,58); g.moveTo(100,96); g.lineTo(100,58); g.moveTo(20,58); g.lineTo(108,58); g.moveTo(24,98); g.lineTo(104,98); g.stroke(); }
    else { g.font='900 56px Arial'; g.textAlign='center'; g.textBaseline='middle'; g.fillText('!',64,78); } });
  const dirTex=(key,title,sub,arrow)=>sTex('dir'+key,512,160,(g,w,h)=>{ g.fillStyle='#14532d'; g.fillRect(0,0,w,h);
    g.strokeStyle='#fff'; g.lineWidth=7; g.strokeRect(8,8,w-16,h-16);
    g.fillStyle='#fff'; g.textAlign='left'; g.textBaseline='middle'; g.font='900 54px Arial'; g.fillText(title,24,58);
    g.font='700 28px Arial'; g.fillStyle='#d1fae5'; g.fillText(sub,24,116);
    if(arrow){ g.strokeStyle='#fff'; g.lineWidth=12; g.lineCap='round'; g.beginPath(); g.moveTo(w-96,80); g.lineTo(w-42,80); g.moveTo(w-66,56); g.lineTo(w-42,80); g.lineTo(w-66,104); g.stroke(); } });
  const routeTex=(code)=>{ const nat=/^N\d/.test(code), reg=/^R\d/.test(code), metro=/^M\d/.test(code);
    return sTex('route'+code,256,120,(g,w,h)=>{ g.fillStyle=nat?'#0b6e2f':reg?'#facc15':metro?'#1d4ed8':'#374151'; g.fillRect(0,0,w,h);
      g.strokeStyle='#fff'; g.lineWidth=8; g.strokeRect(6,6,w-12,h-12);
      g.fillStyle=(nat||metro)?'#fff':'#111827'; g.font='900 70px Arial'; g.textAlign='center'; g.textBaseline='middle'; g.fillText(code,w/2,h/2+4); }); };

  // --- install helpers: offset to the LEFT verge (left-hand traffic), face oncoming traffic ---
  // Faces are batched into one InstancedMesh per texture (45 textures for 634 signs instead of
  // 634 draw calls); posts share a single InstancedMesh. This keeps the frame cost flat.
  const signGroup=new THREE.Group(); scene.add(signGroup);
  const signBatches=new Map(); const signPosts=[];
  function verge(x,z,dx,dz,gap){ const L=Math.hypot(dx,dz)||1; const lx=dz/L, lz=-dx/L; // left of travel
    const cands=[];
    for(const side of [1,-1]) for(const g of [gap,gap+4,gap+9,gap+15]){
      const px=x+lx*side*g, pz=z+lz*side*g, inf=nearestRoadInfo(world,px,pz);
      cands.push({x:px,z:pz,clear:inf.dist-(halfForInfo(inf)+2.8),side,g}); }
    cands.sort((a,b)=>{ const ac=a.clear>0,bc=b.clear>0; if(ac!==bc) return ac?-1:1; if(a.side!==b.side) return b.side-a.side; return a.g-b.g; });
    return cands[0].clear>0?{x:cands[0].x,z:cands[0].z}:{x:x+lx*gap,x2:0,z:z+lz*gap}; }
  function mount(tex,key,w,h,x,z,faceX,faceZ,gap,centreY,opaque=false){
    let v=verge(x,z,faceX,faceZ,gap);
    const L=Math.hypot(faceX,faceZ)||1, lx=faceZ/L, lz=-faceX/L;
    for(let k=0;k<8;k++){ const inf=nearestRoadInfo(world,v.x,v.z), need=halfForInfo(inf)+2.8;
      if(inf.dist>=need) break; v={x:v.x+lx*(need-inf.dist+0.5), z:v.z+lz*(need-inf.dist+0.5)}; }
    const fin=nearestRoadInfo(world,v.x,v.z); if(fin.dist<halfForInfo(fin)+2.5) return null; // nowhere clear: skip this sign entirely
    const gy=heightAt(v.x,v.z);
    const mat=panelMat(key,opaque); if(!mat.map){ mat.map=tex; mat.needsUpdate=true; }
    let batch=signBatches.get(mat); if(!batch){ batch={mat,list:[]}; signBatches.set(mat,batch); }
    batch.list.push({x:v.x,y:gy+centreY,z:v.z,ry:Math.atan2(-faceX,-faceZ),w,h});
    const postH=centreY-h/2; if(postH>0.3){ signPosts.push({x:v.x,y:gy+postH/2,z:v.z,h:postH}); addCircleCollider(v.x,v.z,0.22); }
    return null; }

  // --- speed limit by class ---
  const limitFor=em=>{ if(!em) return 60; if(em.freeway) return (em.cls||'')[0]==='N'?120:100;
    if(/^N\d/.test(em.cls||'')) return 100; if(/^R\d/.test(em.cls||'')) return 100;
    if(/^M\d/.test(em.cls||'')) return 70; return em.cls==='gravel'?40:60; };
  const classW=em=>{ if(!em) return 1; if(em.freeway) return (em.cls||'')[0]==='N'?6:4.5; if((em.cls||'').startsWith('R')) return 3.2; if((em.cls||'').startsWith('M')) return 2.4; return em.cls==='gravel'?0.4:1; };

  // --- 1) Signs at every junction approach: speed limit + stop/give-way + keep-left on majors ---
  const signJunctions=new Set(tlNodes);
  for(const nid of Object.keys(graph)){ const deg=edges.reduce((n,[a,b])=>n+(a===nid||b===nid?1:0),0); if(deg<3) continue;
    // local matchbox grids have hundreds of junctions: only sign the ones that matter
    const onClassified=edges.some(([a,b])=>(a===nid||b===nid)&&classW(meta[[a,b].sort().join('|')]||{})>=2.4);
    let hsh=0; for(const ch of nid) hsh=(Math.imul(hsh,31)+ch.charCodeAt(0))>>>0;
    if(onClassified||PLACES[nid]||hsh%3===0) signJunctions.add(nid); }
  for(const nid of signJunctions){ const n=graph[nid]; if(!n) continue;
    const signalised=tlNodes.includes(nid);
    for(const [a,b] of edges){ if(a!==nid&&b!==nid) continue; const other=graph[a===nid?b:a]; if(!other) continue;
      const ek=[a,b].sort().join('|'), em=meta[ek]||{}, type=surface[ek];
      let dx=other.x-n.x, dz=other.z-n.z; const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
      const half=roadWidthFor(em,type)/2, w=classW(em);
      const sx=n.x+dx*(half+9), sz=n.z+dz*(half+9); // just outside the junction, along the approach
      // speed limit on classified approaches (both directions get a sign from their own junction side)
      if(w>=2.4){ const lim=limitFor(em); mount(speedTex(lim),'spd'+lim,1.15,1.15,sx,sz,-dx,-dz,half+2.4,2.5); }
      // stop / give-way control on unsignalised minor approaches
      if(!signalised && w<3.2){ if(w<=1) mount(stopTex(),'stop',1.05,1.05,sx,sz,-dx,-dz,half+3.2,2.2);
        else mount(giveWayTex(),'giveway',1.05,1.05,sx,sz,-dx,-dz,half+3.2,2.2); }
      // keep-left on dual/major carriageways (SA-specific mandatory sign)
      if(w>=4.5) mount(keepLeftTex(),'keepleft',1.0,1.0,n.x+dx*(half+22),n.z+dz*(half+22),-dx,-dz,half+2.4,2.4); }
  }

  // --- 2) Along-road signs: route shields, periodic speed limits, curve/hump/gravel/animal warnings ---
  for(const [a,b] of edges){ const A=graph[a],B=graph[b]; if(!A||!B) continue;
    const ek=[a,b].sort().join('|'), em=meta[ek]||{}, type=surface[ek], w=classW(em);
    const pts=curvePoints(world,a,b); const curve=new THREE.CatmullRomCurve3(pts.map(q=>new THREE.Vector3(q.x,0,q.z)));
    const len=curve.getLength()||1;
    const at=(f)=>{ const p=curve.getPointAt(Math.max(0,Math.min(1,f))), tg=curve.getTangentAt(Math.max(0,Math.min(1,f))); return {p,tg}; };
    const half=roadWidthFor(em,type)/2;
    // route shield near the start, repeated on long intercity stretches
    if(/^[NRM]\d/.test(em.cls||'')){ const {p,tg}=at(0.12);
      mount(routeTex(em.cls),'route'+em.cls,1.6,0.75,p.x,p.z,tg.x,tg.z,half+2.6,2.7);
 }
    // periodic speed limit on long roads, facing both travel directions
    if(w>=2.4&&len>300){ const lim=limitFor(em);
      const q=at(0.45); mount(speedTex(lim),'spd'+lim,1.15,1.15,q.p.x,q.p.z,q.tg.x,q.tg.z,half+2.4,2.5); }
    // tight curve warning: look at the heading change across the curve
    { let maxTurn=0, turnF=0.5, turnSign=1; const steps=Math.max(4,Math.ceil(len/40));
      for(let i=1;i<steps;i++){ const t1=curve.getTangentAt((i-1)/steps), t2=curve.getTangentAt(i/steps);
        const a1=Math.atan2(t1.x,t1.z), a2=Math.atan2(t2.x,t2.z); let d=a2-a1; while(d>Math.PI)d-=2*Math.PI; while(d<-Math.PI)d+=2*Math.PI;
        if(Math.abs(d)>Math.abs(maxTurn)){ maxTurn=d; turnF=i/steps; } }
      if(Math.abs(maxTurn)>0.55&&len>140){ const q=at(Math.max(0.05,turnF-0.10)); // before the bend
        mount(warnTex(maxTurn>0?'curveR':'curveL'),'warn'+(maxTurn>0?'curveR':'curveL'),1.05,1.05,q.p.x,q.p.z,q.tg.x,q.tg.z,half+2.8,2.3); } }
    // gravel transition / rough road, and rural livestock warning
    if(type==='gravel'){ const q=at(0.30); mount(warnTex('gravel'),'warNgravel',1.05,1.05,q.p.x,q.p.z,q.tg.x,q.tg.z,half+2.8,2.3);
      if(len>180){ const r=at(0.68); mount(warnTex('animal'),'warnanimal',1.05,1.05,r.p.x,r.p.z,r.tg.x,r.tg.z,half+2.8,2.3); } }
    else if(w<=1&&len>320){ const q=at(0.5); mount(warnTex('animal'),'warnanimal',1.05,1.05,q.p.x,q.p.z,q.tg.x,q.tg.z,half+2.8,2.3); }
    // no-overtaking on solid-centre R/N routes
    if(/^[NR]\d/.test(em.cls||'')&&len>200){ const q=at(0.48); mount(noOvertakeTex(),'notake',1.05,1.05,q.p.x,q.p.z,q.tg.x,q.tg.z,half+2.6,2.3); }
  }

  // --- 3) Pedestrian crossing / speed hump signs near township ranks and section entrances ---
  for(const rank of worldBits.ranks){ const near=nearestNode(world.graph,rank.x,rank.z); const n=world.graph[near]; if(!n) continue;
    let dx=rank.x-n.x, dz=rank.z-n.z; const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
    mount(warnTex('ped'),'warnped',1.05,1.05,n.x+dx*8,n.z+dz*8,dx,dz,8,2.3);
    mount(warnTex('hump'),'warnhump',1.05,1.05,n.x-dx*16,n.z-dz*16,-dx,-dz,9,2.3); }
  // bridge narrow signs at rail road-crossings
  for(const cr of (RAIL_LINES||[])){ for(const c of (cr.crossings||[]).slice(0,3)){
    if(c.x===undefined) continue; mount(warnTex('bridge'),'warnbridge',1.05,1.05,c.x,c.z,1,0,10,2.4); } }

  // --- 4) Direction boards at major junctions, pointing to real route destinations ---
  for(const nid of signJunctions){ const n=graph[nid]; if(!n) continue;
    for(const r of ROUTES){ if(r.from!==nid) continue; const dest=PLACES[r.to]; if(!dest) continue;
      let dx=dest.x-n.x, dz=dest.z-n.z; const dl=Math.hypot(dx,dz)||1; dx/=dl; dz/=dl;
      const key=r.id; const txt=(r.signLabel||dest.name).slice(0,16);
      mount(dirTex(key,txt,dest.name.toUpperCase(),true),'dir'+key,4.2,1.35,n.x+dx*12,n.z+dz*12,dx,dz,12,3.6,true); } }


  // Flatten the sign batches into instanced meshes (one draw call per texture, plus posts).
  { const dummyI=new THREE.Object3D();
    for(const {mat,list} of signBatches.values()){
      const im=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),mat,list.length);
      list.forEach((s,i)=>{ dummyI.position.set(s.x,s.y,s.z); dummyI.rotation.set(0,s.ry,0); dummyI.scale.set(s.w,s.h,1); dummyI.updateMatrix(); im.setMatrixAt(i,dummyI.matrix); });
      im.instanceMatrix.needsUpdate=true; im.frustumCulled=false; signGroup.add(im); }
    if(signPosts.length){ const im=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07,0.09,1,6),steelMat,signPosts.length);
      signPosts.forEach((s,i)=>{ dummyI.position.set(s.x,s.y,s.z); dummyI.rotation.set(0,0,0); dummyI.scale.set(1,s.h,1); dummyI.updateMatrix(); im.setMatrixAt(i,dummyI.matrix); });
      im.instanceMatrix.needsUpdate=true; im.frustumCulled=false; signGroup.add(im); }
    worldBits.signInstances=[...signBatches.values()].reduce((n,b)=>n+b.list.length,0); }
  scene.traverse(o=>{ if(o.isInstancedMesh){ o.computeBoundingSphere(); o.frustumCulled=true; } }); // exact counts now: real bounds mean real culling (was: disappearing at origin)
  scene.traverse(o=>{ if(o.isMesh&&!o.isInstancedMesh){ o.updateMatrix(); o.matrixAutoUpdate=false; } }); // static world furniture: freeze local matrices
  world.colliders=colliders;
  return {world,...worldBits};
}
