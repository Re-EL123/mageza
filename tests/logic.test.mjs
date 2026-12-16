import assert from 'node:assert';
import { shortestPath, fareForDistanceKm, fuelCost, fineForOffence, satisfactionScore, careerForXp, pathLengthKm, satOBB, circleOBB, resolvePointOBB, colliderIndexFor } from '../src/logic.js';
import { buildGraph, PLACES, ROUTES, rawTerrainHeight, flattenedHeight, curvePoints, nearestRoadInfo } from '../src/world.js';
import { leftOf, threatAt, lightStateInfo } from '../src/systems.js';

// Graph: all named Gauteng places reachable
const {graph,edges}=buildGraph();
for(const r of ROUTES){ const p=shortestPath(graph,edges,r.from,r.to); assert(p.length>=2, `route ${r.id} has path`); const km=pathLengthKm(graph,p,0.012); assert(km>0.5&&km<30, `route ${r.id} km sane ${km}`); /* OSM-fitted scale: Durban-Umlazi ~0.9km in-game */ console.log(`${r.name}: ${p.length} nodes, ${km.toFixed(1)} km`); }
// Fare math
assert(fareForDistanceKm(10,1,100)>fareForDistanceKm(10,1,40),'satisfaction affects fare');
assert(Math.round(fareForDistanceKm(10,2,100))===Math.round(fareForDistanceKm(10,1,100)*2),'multi-passenger fare scales');
// Fuel + fines
assert.strictEqual(fuelCost(10,24.5),245);
assert.strictEqual(fineForOffence('speeding'),750);
assert.strictEqual(fineForOffence('redLight'),1000);
// Satisfaction punishes collisions/harsh/speeding
assert(satisfactionScore({collisions:2})<satisfactionScore({}),'collisions reduce satisfaction');
assert(satisfactionScore({speedingSecs:30})<70,'speeding reduces satisfaction');
assert(satisfactionScore({missedStops:2})<satisfactionScore({})-20,'missed stops hurt satisfaction');
// Career progression
assert.strictEqual(careerForXp(0).title,'Taxi Employee');
assert.strictEqual(careerForXp(2000).title,'Taxi Owner');
assert.strictEqual(careerForXp(99999).level,6);
// Places count = Gauteng core
assert.strictEqual(Object.keys(PLACES).length,17); // 13 Gauteng + 4 KwaZulu-Natal
// Topography: roads are flattened, veld/ridge away from roads rises
assert(Math.abs(flattenedHeight(100,0,graph,edges))<0.6,'terrain flat on road corridor');
assert(Math.abs(rawTerrainHeight(430,-1180))>6,'Magaliesberg ridge raises terrain north of Pretoria');
assert(Number.isFinite(flattenedHeight(-720,620,graph,edges)),'gravel spur height finite');
// Curved alignments: long roads meander, terrain flattens onto curves
{ const {curves}=buildGraph(); const w={graph,edges,curves};
  const jp=curvePoints(w,'joburg','pretoria'); assert(jp.length>2,'Joburg->Pretoria is curved');
  const cp=w.curves[['joburg','pretoria'].sort().join('|')]; assert(cp&&cp.pts.length>2,'freeway curve exists');
  const mid=cp.pts[Math.floor(cp.pts.length/2)];
  assert(Math.abs(flattenedHeight(mid.x,mid.z,graph,edges,curves))<0.8,'terrain flat on curved road corridor'); }
// Collision maths (SAT OBB / circle / point resolution)
{ const a={x:0,z:0,hw:2,hd:2,rot:0};
  const hit=satOBB(a,{x:3,z:0,hw:2,hd:2,rot:0}); assert(hit&&Math.abs(hit.depth-1)<1e-9&&hit.nx>0.99,'SAT axis overlap depth/normal');
  assert.strictEqual(satOBB(a,{x:6,z:0,hw:2,hd:2,rot:0}),null,'SAT separated returns null');
  const rot=satOBB({x:0,z:0,hw:1,hd:3,rot:0},{x:0,z:3.4,hw:1,hd:1,rot:Math.PI/4}); assert(rot&&rot.depth>0&&rot.depth<2,'SAT rotated overlap');
  const circ=circleOBB(a,3,0,1.5); assert(circ&&Math.abs(circ.depth-0.5)<1e-9&&circ.nx>0.99,'circle vs OBB depth');
  assert.strictEqual(circleOBB(a,6,0,1),null,'circle clear of OBB');
  const rp=resolvePointOBB(0.5,0,a,0.4); assert(rp&&Math.abs(rp.x-2.4)<1e-9,'point pushed out of OBB');
  assert.strictEqual(resolvePointOBB(9,9,a),null,'point clear of OBB'); }
// Left-hand traffic: leftOf(f) must be 90deg CCW from f in world XZ (y-up, -Z=north)
// eastbound f=(1,0) -> left=north=(0,-1); northbound f=(0,-1) -> left=west=(-1,0)
const laneEq=(ux,uz,ex,ez,m)=>{ const l=leftOf(ux,uz); assert(l.x==ex&&l.z==ez,m+` got (${l.x},${l.z})`); };
laneEq(1,0,0,-1,'eastbound keeps LEFT (north side)');
laneEq(0,-1,-1,0,'northbound keeps LEFT (west side)');
laneEq(0,1,1,0,'southbound keeps LEFT (east side)');
laneEq(-1,0,0,1,'westbound keeps LEFT (south side)');
for(const [ux,uz] of [[1,0],[0,-1],[0.6,0.8],[-0.8,0.6]]){ const l=leftOf(ux,uz); assert(Math.abs(l.x*ux+l.z*uz)<1e-12,'lane offset perpendicular'); assert(Math.abs(Math.hypot(l.x,l.z)-1)<1e-12,'lane offset unit'); }
// Township street patterns: sections exist as leaf spurs off their place node, routes still resolve
{ const g2=buildGraph(); assert.strictEqual(g2.sections.length,5,'five township sections');
  for(const s of g2.sections){ assert(g2.graph[s.entry],'section entry node exists'); assert(g2.edges.some(e=>e.includes(s.placeId)&&e.includes(s.entry)),'section links to its place'); }
  assert(g2.graph['kat7_2_2']&&g2.graph['alexinf_0_0'],'matchbox + informal grid nodes exist');
  const p=shortestPath(g2.graph,g2.edges,'katlehong','germiston'); assert(p.length>=2,'routes unchanged through township spurs'); }
// Spatial indexes: indexed road query must match brute force; collider index finds only neighbours
{ const gw=buildGraph(); const brute=(x,z)=>{ let best=1e18;
    for(const [a,b] of gw.edges){ const pts=curvePoints(gw,a,b);
      for(let i=0;i<pts.length-1;i++){ const A=pts[i],B=pts[i+1]; const vx=B.x-A.x,vz=B.z-A.z,L2=vx*vx+vz*vz||1;
        let tt=((x-A.x)*vx+(z-A.z)*vz)/L2; tt=Math.max(0,Math.min(1,tt));
        const d=Math.hypot(x-(A.x+vx*tt),z-(A.z+vz*tt)); if(d<best) best=d; } }
    return best; };
  for(const [x,z] of [[-100,0],[218,-590],[900,1300],[-450,330],[5000,5000],[-620,470]]){
    const got=nearestRoadInfo(gw,x,z).dist, want=brute(x,z);
    assert(Math.abs(got-want)<1e-6,`indexed nearestRoadInfo == brute at ${x},${z}: ${got} vs ${want}`); }
  const cols=[{x:0,z:0,hw:2,hd:2,rot:0},{x:100,z:0,hw:2,hd:2,rot:0},{circle:true,x:5,z:5,r:0.4}];
  const idx=colliderIndexFor(cols); let seen=0; idx.query(0,0,3,()=>{seen++;return false;});
  assert.strictEqual(seen,2,'collider index returns only near colliders (box + circle)');
  seen=0; idx.query(1000,1000,3,()=>{seen++;return false;}); assert.strictEqual(seen,0,'collider index empty far away'); }
// Awareness threat prediction: swept path vs point
{ const east=[{x:0,z:0,vx:10,vz:0}];
  assert(threatAt(east,15,1,1.3,3),'vehicle path passes through point -> threat');
  assert.strictEqual(threatAt(east,15,9,1.3,3),null,'vehicle passes 9u away -> no threat');
  assert.strictEqual(threatAt(east,-20,0,1.3,3),null,'vehicle moving away -> no threat');
  const selfRef={}; const withSelf=[{x:15,z:1,vx:0,vz:0,ref:selfRef},{x:0,z:0,vx:10,vz:0}];
  assert.strictEqual(threatAt(withSelf,15,1,1.3,3,selfRef)?.v?.vx,10,'skip excludes own entry'); }
// Multi-phase signals: never two conflicting groups moving, every group gets a turn, countdowns sane
{ const tl={groups:4,phase:2};
  for(let tm=0;tm<120;tm+=0.25){ let moving=0; for(let g=0;g<4;g++){ const inf=lightStateInfo(tl,tm,g); if(inf.state!=='red') moving++; assert(inf.remaining>=0&&inf.remaining<=40,'remaining in range'); }
    assert(moving<=1,'at most one axis group has green/amber at a time'); }
  const seen=new Set(); for(let tm=0;tm<60;tm+=0.5) for(let g=0;g<4;g++) if(lightStateInfo(tl,tm,g).state==='green') seen.add(g);
  assert.strictEqual(seen.size,4,'every approach group gets a green window');
  const single={groups:1,phase:0}; for(let tm=0;tm<30;tm+=1) assert.strictEqual(lightStateInfo(single,tm,0).state,'green','single-axis junction stays green'); }
console.log('ALL LOGIC TESTS PASSED');
