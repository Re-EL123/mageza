// Pure gameplay logic — shared by browser game and Node tests. No DOM/Three.
export const CAREER_LEVELS = [
  { xp: 0, title: 'Taxi Employee' },
  { xp: 500, title: 'Independent Driver' },
  { xp: 2000, title: 'Taxi Owner' },
  { xp: 6000, title: 'Multiple Taxi Owner' },
  { xp: 15000, title: 'Taxi Business Operator' },
  { xp: 40000, title: 'Transport Company Owner' },
];
export function careerForXp(xp=0){ let cur=CAREER_LEVELS[0], next=null; for(let i=0;i<CAREER_LEVELS.length;i++){ if(xp>=CAREER_LEVELS[i].xp){cur={...CAREER_LEVELS[i],level:i+1}; next=CAREER_LEVELS[i+1]||null;} } return {...cur,next}; }
export function fareForDistanceKm(km, passengers=1, satisfaction=100){
  const base = 12 + km*9; // ZAR, SA minibus style
  const satMult = satisfaction>=85?1.15: satisfaction>=60?1: satisfaction>=35?0.8:0.5;
  return Math.round(base*passengers*satMult*100)/100;
}
export function fuelCost(litres, pricePerLitre=24.5){ return Math.round(litres*pricePerLitre*100)/100; }
export function fineForOffence(kind){
  return { speeding:750, redLight:1000, dangerous:1500, overload:2000, noLicence:2500, roadworthiness:1200, illegalParking:500 }[kind] ?? 500;
}
export function satisfactionScore({collisions=0, harshBrakes=0, speedingSecs=0, durationMins=0, expectedMins=999}={}){
  let s=100 - collisions*18 - harshBrakes*6 - speedingSecs*2;
  if(durationMins>expectedMins) s -= (durationMins-expectedMins)*4;
  return Math.max(5, Math.min(100, Math.round(s)));
}
// Dijkstra over {id:{x,z,neighbours}} graph. Returns [ids] or [].
export function shortestPath(graph, edges, fromId, toId){
  const adj=new Map(); Object.keys(graph).forEach(id=>adj.set(id,[]));
  for(const e of edges){ const [a,b]=e; if(adj.has(a)&&adj.has(b)){ const d=dist(graph[a],graph[b]); adj.get(a).push([b,d]); adj.get(b).push([a,d]); } }
  const D=new Map([[fromId,0]]), prev=new Map(), Q=new Set(Object.keys(graph));
  while(Q.size){ let u=null,best=Infinity; for(const id of Q){ const d=D.get(id)??Infinity; if(d<best){best=d;u=id;} } if(u===null||u===toId) break; Q.delete(u);
    for(const [v,w] of adj.get(u)||[]){ const nd=best+w; if(nd<(D.get(v)??Infinity)){ D.set(v,nd); prev.set(v,u); } } }
  if(!D.has(toId)) return [];
  const path=[]; let cur=toId; while(cur!==fromId){ path.unshift(cur); cur=prev.get(cur); if(cur===undefined) return []; } path.unshift(fromId); return path;
}
export function dist(a,b){ return Math.hypot(a.x-b.x, (a.z??a.y??0)-(b.z??b.y??0)); }
export function pathLengthKm(graph,path,scaleKmPerUnit=0.012){
  let d=0; for(let i=1;i<path.length;i++) d+=dist(graph[path[i-1]],graph[path[i]]);
  return d*scaleKmPerUnit;
}
export function seededRandom(seed){ let s=seed>>>0; return ()=>{ s=(s*1664525+1013904223)>>>0; return s/4294967296; }; }
