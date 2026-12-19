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
  return { speeding:750, redLight:20, dangerous:1500, overload:2000, noLicence:2500, roadworthiness:1200, illegalParking:500 }[kind] ?? 500; // robots: a R20 spot fine
}
export function satisfactionScore({collisions=0, harshBrakes=0, speedingSecs=0, durationMins=0, expectedMins=999, missedStops=0}={}){
  let s=100 - collisions*18 - harshBrakes*6 - speedingSecs*2 - (missedStops||0)*12;
  if(durationMins>expectedMins) s -= (durationMins-expectedMins)*4;
  return Math.max(5, Math.min(100, Math.round(s)));
}
// --- Two-level road network: national corridors (N/R routes, freeways) stay resident, while
// local streets live in spatial chunks that stream in around the player. This keeps long-haul
// routing and future provinces cheap: the national graph is small and always available, and
// only the streets near the player (plus the route's endpoints) need to be in memory. ---
export function roadLevelOf(meta={}){
  const cls=String(meta.cls||'').toUpperCase();
  if(meta.freeway) return 'national';
  if(/^[NR]\d/.test(cls)) return 'national';
  const nm=String(meta.name||'').toUpperCase();
  if(/(^|\s)[NR]\d/.test(nm)) return 'national';
  return 'local';
}
export function chunkKeyAt(x,z,chunkSize=400){ return Math.floor(x/chunkSize)+','+Math.floor(z/chunkSize); }
export function buildRoadLevels(graph, edges, meta={}, {chunkSize=400, places=null}={}){
  const key=(a,b)=>[a,b].sort().join('|');
  const levelOf=new Map(), nationalEdges=[], localEdges=[];
  for(const e of edges){ const k=key(e[0],e[1]); const lv=roadLevelOf(meta[k]||{}); levelOf.set(k,lv); (lv==='national'?nationalEdges:localEdges).push(e); }
  const nationalNodes=new Set(); for(const e of nationalEdges){ nationalNodes.add(e[0]); nationalNodes.add(e[1]); }
  const chunkMap=new Map();
  for(const e of localEdges){ const A=graph[e[0]],B=graph[e[1]]; if(!A||!B) continue;
    const id=chunkKeyAt((A.x+B.x)/2,(A.z+B.z)/2,chunkSize), [cx,cz]=id.split(',').map(Number);
    let c=chunkMap.get(id); if(!c){ c={id,cx:cx*chunkSize+chunkSize/2,cz:cz*chunkSize+chunkSize/2,edges:[],nodes:new Set(),province:null}; chunkMap.set(id,c); }
    c.edges.push(e); c.nodes.add(e[0]); c.nodes.add(e[1]); }
  const chunks=[...chunkMap.values()].map(c=>({...c,nodes:[...c.nodes]}));
  const placeList=places?(Array.isArray(places)?places:Object.values(places)):null; // accept array or id->place map
  if(placeList) for(const c of chunks){ let best=null,bd=Infinity; for(const p of placeList){ const d=(p.x-c.cx)**2+(p.z-c.cz)**2; if(d<bd){bd=d;best=p;} } c.province=best?.province||null; }
  return {chunkSize, levelOf, national:{edges:nationalEdges,nodes:nationalNodes}, local:{edges:localEdges}, chunks};
}
// Keeps the nearest chunks active (optionally weighted toward where the player is heading).
// The active set changes only when the ranking changes, so callers can react to enter/leave.
export function makeChunkStreamer(chunks, {radius=700, maxActive=10, preload=350}={}){
  const active=new Set();
  const streamer={ active, radius, maxActive,
    update(x,z,heading=null){
      const must=[], want=[], inner=radius*0.6; // closest chunks are never dropped, the budget only gates the outer ring
      for(const c of chunks){ const d=Math.hypot(c.cx-x,c.cz-z); let score=d;
        if(heading!==null){ const px=x-Math.sin(heading)*preload, pz=z-Math.cos(heading)*preload; score=Math.min(d,Math.hypot(c.cx-px,c.cz-pz)); }
        if(d<inner) must.push([d,c.id]); else if(score<radius) want.push([score,c.id]); }
      must.sort((a,b)=>a[0]-b[0]); want.sort((a,b)=>a[0]-b[0]);
      active.clear(); for(const [,id] of must) active.add(id);
      for(const [,id] of want){ if(active.size>=maxActive) break; active.add(id); }
      return active; },
    isActive:id=>active.has(id) };
  return streamer;
}
// National edges + the local chunks that are active (or nearest the given points).
export function networkSubgraph(levels, graph, {streamer=null, points=[]}={}){
  const nodes=new Set(levels.national.nodes), edges=[...levels.national.edges];
  const active=streamer?streamer.active:new Set(levels.chunks.map(c=>c.id));
  for(const c of levels.chunks){
    let take=active.has(c.id);
    if(!take) for(const p of points){ if(Math.hypot(c.cx-p.x,c.cz-p.z)<levels.chunkSize){ take=true; break; } }
    if(!take) continue;
    for(const id of c.nodes) nodes.add(id); edges.push(...c.edges);
  }
  for(const e of edges){ nodes.add(e[0]); nodes.add(e[1]); }
  const sub={}; for(const id of nodes) if(graph[id]) sub[id]=graph[id];
  return {graph:sub, edges};
}
// Route over the two-level network: local streets around both endpoints + national corridors in
// between. Falls back to the full graph if a connector happens to be outside the active chunks.
export function twoLevelPath(graph, edges, levels, fromId, toId, {streamer=null}={}){
  if(!levels || !graph[fromId] || !graph[toId]) return shortestPath(graph, edges, fromId, toId);
  if(fromId===toId) return [fromId];
  const sub=networkSubgraph(levels, graph, {streamer, points:[graph[fromId],graph[toId]]});
  const p=shortestPath(sub.graph, sub.edges, fromId, toId);
  return p.length>1?p:shortestPath(graph, edges, fromId, toId);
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

// --- Accurate collision maths: oriented boxes (OBB) via SAT, circles, point resolution ---
// OBB: {x,z,hw,hd,rot} with hw = half-width along local X, hd = half-depth along local Z.
// Local axes in world (three.js rotationY convention): X -> (cos, -sin), Z -> (sin, cos) in XZ.
export function obbAxes(o){ const c=Math.cos(o.rot||0), s=Math.sin(o.rot||0); return [{x:c,z:-s},{x:s,z:c}]; }
export function obbCorners(o){
  const [ax,az]=obbAxes(o);
  return [[1,1],[1,-1],[-1,-1],[-1,1]].map(([sx,sz])=>({x:o.x+ax.x*o.hw*sx+az.x*o.hd*sz, z:o.z+ax.z*o.hw*sx+az.z*o.hd*sz}));
}
function projRange(pts,axis){ let mn=Infinity,mx=-Infinity; for(const p of pts){ const d=p.x*axis.x+p.z*axis.z; if(d<mn)mn=d; if(d>mx)mx=d; } return [mn,mx]; }
// Minimum translation to separate a from b; normal points from a toward b. Null if separated.
export function satOBB(a,b){
  const axes=[...obbAxes(a),...obbAxes(b)]; const ca=obbCorners(a), cb=obbCorners(b);
  let best=Infinity, bestAxis=null;
  for(const axis of axes){
    const [a0,a1]=projRange(ca,axis), [b0,b1]=projRange(cb,axis);
    const overlap=Math.min(a1,b1)-Math.max(a0,b0);
    if(overlap<=0) return null;
    if(overlap<best){ best=overlap; bestAxis=axis; }
  }
  const dx=b.x-a.x, dz=b.z-a.z; const sgn=(dx*bestAxis.x+dz*bestAxis.z)>=0?1:-1;
  return {depth:best, nx:bestAxis.x*sgn, nz:bestAxis.z*sgn};
}
// Circle (a post/pole) vs OBB: returns MTV from the OBB toward the circle, or null.
export function circleOBB(o,cx,cz,r){
  const [ax,az]=obbAxes(o); const dx=cx-o.x, dz=cz-o.z;
  const lx=dx*ax.x+dz*ax.z, lz=dx*az.x+dz*az.z;
  const qx=Math.max(-o.hw,Math.min(o.hw,lx)), qz=Math.max(-o.hd,Math.min(o.hd,lz));
  const wx=o.x+ax.x*qx+az.x*qz, wz=o.z+ax.z*qx+az.z*qz;
  let nx=cx-wx, nz=cz-wz; const d=Math.hypot(nx,nz);
  if(d>=r) return null;
  if(d<1e-6){ // centre inside box: push along shallowest local axis
    const px=o.hw-Math.abs(lx), pz=o.hd-Math.abs(lz);
    if(px<pz){ const sgn=lx>=0?1:-1; return {depth:px+r, nx:ax.x*sgn, nz:ax.z*sgn}; }
    const sgn=lz>=0?1:-1; return {depth:pz+r, nx:az.x*sgn, nz:az.z*sgn};
  }
  return {depth:r-d, nx:nx/d, nz:nz/d};
}
// --- Spatial index for static colliders (2,500+ entries: scanning all of them per car/pedestrian
// per frame was a top CPU hotspot). Each collider is bucketed into every grid cell its bounding
// circle overlaps; query(x,z,r,cb) visits each candidate once and stops early if cb returns true.
export function makeColliderIndex(list, cell=24){
  const grid=new Map(); const stamp=new Int32Array(list.length); let qid=0;
  list.forEach((c,i)=>{
    c._bound=c.circle?(c.r||0):Math.sqrt((c.hw||0)*(c.hw||0)+(c.hd||0)*(c.hd||0));
    const h=c._bound;
    const x0=Math.floor((c.x-h)/cell), x1=Math.floor((c.x+h)/cell), z0=Math.floor((c.z-h)/cell), z1=Math.floor((c.z+h)/cell);
    for(let cx=x0;cx<=x1;cx++) for(let cz=z0;cz<=z1;cz++){ const k=cx+','+cz; let a=grid.get(k); if(!a){a=[];grid.set(k,a);} a.push(i); } });
  return { list, count:list.length, cell,
    query(x,z,r,cb){ qid++; if(qid>=2**30){ stamp.fill(0); qid=1; }
      const x0=Math.floor((x-r)/cell), x1=Math.floor((x+r)/cell), z0=Math.floor((z-r)/cell), z1=Math.floor((z+r)/cell);
      for(let cx=x0;cx<=x1;cx++) for(let cz=z0;cz<=z1;cz++){ const a=grid.get(cx+','+cz); if(!a) continue;
        for(const i of a){ if(stamp[i]===qid) continue; stamp[i]=qid; if(cb(list[i])===true) return true; } }
      return false; } };
}
export function colliderIndexFor(list){
  if(!list) return null;
  if(list._cidx && list._cidx.count===list.length) return list._cidx;
  list._cidx=makeColliderIndex(list); return list._cidx;
}
// Distance from (x,z) along the unit direction (ux,uz) to the first collider inside a corridor
// of the given half-width, capped at maxDist. This is what the parking sensors read; it uses the
// same spatial collider index as collisions, and ignores overhead decks (bridges, platforms).
export function probeDistance(colliders, x, z, ux, uz, maxDist = 12, halfWidth = 1, step = 0.5) {
  const ix = colliderIndexFor(colliders);
  if (!ix) return maxDist;
  const nx = -uz, nz = ux;
  for (let d = step; d <= maxDist + 1e-6; d += step) {
    for (const off of [-halfWidth, 0, halfWidth]) {
      const px = x + ux * d + nx * off, pz = z + uz * d + nz * off;
      let hit = false;
      ix.query(px, pz, 0.1, c => {
        if (c.circle) { if (Math.hypot(px - c.x, pz - c.z) < (c.r || 0.3)) { hit = true; return true; } return false; }
        if (c.y0 !== undefined && c.y0 > 2.0) return false; // elevated deck: drive under it
        const cs = Math.cos(c.rot || 0), sn = Math.sin(c.rot || 0), dx = px - c.x, dz = pz - c.z;
        const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
        if (Math.abs(lx) <= (c.hw || 0) && Math.abs(lz) <= (c.hd || 0)) { hit = true; return true; }
        return false;
      });
      if (hit) return d;
    }
  }
  return maxDist;
}
// Is (x,z) inside a pulsing stop box {x,z,r}? Used for rank bays, pickups, drop-offs and
// traffic-officer inspections so every action has a visible place to stop.
export function insideStopBox(box, x, z){ return !!box && Math.hypot(x-box.x, z-box.z) <= (box.r||6); }
// Resolve overlapping pairs (e.g. NPC cars) by pushing each apart along the SAT minimum
// translation vector. `obbOf(item)` returns {x,z,hw,hd,rot} or null. Items need a `pos` {x,z}.
export function resolveOverlaps(items, obbOf, { push = 0.03, range = 20 } = {}) {
  let resolved = 0;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    const oa = obbOf(a), ob = obbOf(b);
    if (!oa || !ob || !a.pos || !b.pos) continue;
    if (Math.abs(oa.x - ob.x) > range || Math.abs(oa.z - ob.z) > range) continue;
    const mtv = satOBB(oa, ob); if (!mtv) continue;
    const d = mtv.depth / 2 + push;
    a.pos.x -= mtv.nx * d; a.pos.z -= mtv.nz * d;
    b.pos.x += mtv.nx * d; b.pos.z += mtv.nz * d;
    resolved++;
  }
  return resolved;
}
// Push a point out of an OBB (expanded by margin). Returns corrected {x,z} or null if clear.
export function resolvePointOBB(x,z,o,margin=0.4){
  const [ax,az]=obbAxes(o); const dx=x-o.x, dz=z-o.z;
  const lx=dx*ax.x+dz*ax.z, lz=dx*az.x+dz*az.z;
  const hw=o.hw+margin, hd=o.hd+margin;
  if(Math.abs(lx)>=hw||Math.abs(lz)>=hd) return null;
  const px=hw-Math.abs(lx), pz=hd-Math.abs(lz);
  let nlx=lx, nlz=lz;
  if(px<pz) nlx=(lx>=0?hw:-hw); else nlz=(lz>=0?hd:-hd);
  return {x:o.x+ax.x*nlx+az.x*nlz, z:o.z+ax.z*nlx+az.z*nlz};
}
