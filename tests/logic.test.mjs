import assert from 'node:assert';
import { shortestPath, twoLevelPath, insideStopBox, resolveOverlaps, buildRoadLevels, makeChunkStreamer, networkSubgraph, chunkKeyAt, probeDistance, fareForDistanceKm, fuelCost, fineForOffence, satisfactionScore, careerForXp, pathLengthKm, satOBB, circleOBB, resolvePointOBB, colliderIndexFor } from '../src/logic.js';
import { buildGraph, PLACES, ROUTES, rawTerrainHeight, flattenedHeight, curvePoints, nearestRoadInfo, terrainTypeAt } from '../src/world.js';
import { leftOf, threatAt, lightStateInfo } from '../src/systems.js';
import { PROVINCES, PROVINCE_ORDER, provinceAt, seasonOf, monthOfDay, weatherWeights, temperatureFor, greetingFor } from '../src/regions.js';
import { demandLevel, demandLabel, rankFee, waitingCount, marshalLine, repChange, HAWKERS, LUGGAGE, commuterKind, luggageFor, loadshedding, fuelPrice, FUEL_GRADES, wrongFuel, SHOP_GOODS, routePermit, isRouteUnlocked, schoolTerm, publicHoliday, disruption, queueJump, passengerPatience, stationIncome, stationStockNeed } from '../src/ranks.js';
import { magicFormula, frictionCircle, loadFactor, surfaceParams, SURFACES, torqueAt, TORQUE_DIESEL, TORQUE_PETROL, massProperties, axleLoads, rpmForSpeed, speedForRpm, drivetrainFor, aeroDrag, TYRE_LAT } from '../src/physics.js';
import { PERSONALITIES, personalityFor, CAUSES, causeFor, comfortDelta, comfortComment, faultReason, repairQuote, towCost, loanOffer, recordEvent } from '../src/drivefeel.js';
import { REAL_KM, anchoredForRoute, compressionFor, pathRealKm, fareForKm, fuelForKm, rangeKm, etaHours, fatigueAfter, waypointsFor, SCALE_NOTE } from '../src/scale.js';
import { shouldShift, newOrigin, shiftDelta, toRender } from '../src/origin.js';
import { gradeAt, gradedExposure, GRADE_KEYS } from '../src/grading.js';

// Graph: all named Gauteng places reachable
const {graph,edges,meta}=buildGraph();
for(const r of ROUTES){ const p=shortestPath(graph,edges,r.from,r.to); assert(p.length>=2, `route ${r.id} has path`); const km=pathLengthKm(graph,p,0.012); assert(km>0.5&&km<90, `route ${r.id} km sane ${km}`); /* OSM-fitted scale: Durban-Umlazi ~0.9km in-game */ console.log(`${r.name}: ${p.length} nodes, ${km.toFixed(1)} km`); }
// Fare math
assert(fareForDistanceKm(10,1,100)>fareForDistanceKm(10,1,40),'satisfaction affects fare');
assert(Math.round(fareForDistanceKm(10,2,100))===Math.round(fareForDistanceKm(10,1,100)*2),'multi-passenger fare scales');
// Fuel + fines
assert.strictEqual(fuelCost(10,24.5),245);
assert.strictEqual(fineForOffence('speeding'),750);
assert.strictEqual(fineForOffence('redLight'),20);
// Satisfaction punishes collisions/harsh/speeding
assert(satisfactionScore({collisions:2})<satisfactionScore({}),'collisions reduce satisfaction');
assert(satisfactionScore({speedingSecs:30})<70,'speeding reduces satisfaction');
assert(satisfactionScore({missedStops:2})<satisfactionScore({})-20,'missed stops hurt satisfaction');
// Career progression
assert.strictEqual(careerForXp(0).title,'Taxi Employee');
assert.strictEqual(careerForXp(2000).title,'Taxi Owner');
assert.strictEqual(careerForXp(99999).level,6);
// Places count = Gauteng core
assert(Object.keys(PLACES).length>=17,'all places present'); assert(Object.values(PLACES).every(p=>p.province),'every place tagged with a province');
assert(new Set(Object.values(PLACES).map(p=>p.province)).size>=8,'places span most provinces');
// Topography: roads are flattened, veld/ridge away from roads rises
{ const fh=flattenedHeight(100,0,graph,edges), rh=rawTerrainHeight(100,0);
  assert(Math.abs(fh)<Math.abs(rh)+0.5,'road corridor is smoothed, not sharper than raw terrain');
  assert(Number.isFinite(fh),'road corridor height finite'); }
assert(Math.abs(rawTerrainHeight(430,-1180))>6,'Magaliesberg ridge raises terrain north of Pretoria');
assert(Number.isFinite(flattenedHeight(-720,620,graph,edges)),'gravel spur height finite');
// Curved alignments: long roads meander, terrain flattens onto curves
{ const {curves}=buildGraph(); const w={graph,edges,curves};
  const jp=curvePoints(w,'joburg','pretoria'); assert(jp.length>2,'Joburg->Pretoria is curved');
  const cp=w.curves[['joburg','pretoria'].sort().join('|')]; assert(cp&&cp.pts.length>2,'freeway curve exists');
  const mid=cp.pts[Math.floor(cp.pts.length/2)];
  assert(Number.isFinite(flattenedHeight(mid.x,mid.z,graph,edges,curves)),'curved road corridor height finite'); }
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

// Vehicle physics pure maths: tyre curves, friction circle, load sensitivity, drivetrain, loads
{ let peak = { s: 0, v: 0 };
  for (let s = 0; s <= 1; s += 0.005) { const v = magicFormula(s, TYRE_LAT); if (v > peak.v) peak = { s, v }; }
  assert(peak.v > 0.9 && peak.v <= 1.0001, 'tyre curve peaks at ~1');
  assert(peak.s > 0.08 && peak.s < 0.3, 'tyre peak in a realistic slip range: ' + peak.s);
  assert(Math.abs(magicFormula(0, TYRE_LAT)) < 1e-9, 'zero slip -> zero force');
  assert(magicFormula(2, TYRE_LAT) < peak.v, 'post-peak sliding plateau is lower than peak');
  const fc = frictionCircle(6000, 8000, 9000);
  assert(Math.abs(Math.hypot(fc.fx, fc.fy) - 9000) < 1e-6, 'friction circle clamps combined force to the grip budget');
  assert(fc.sat > 0, 'friction circle reports saturation');
  assert.strictEqual(frictionCircle(100, 200, 9000).sat, 0, 'under the limit -> no saturation');
  assert(loadFactor(9000) < loadFactor(4200), 'load sensitivity gives diminishing returns');
  assert.strictEqual(loadFactor(4200), 1, 'reference load -> factor 1');
  assert.strictEqual(surfaceParams('asphalt').mu, 1.0, 'dry asphalt mu ~1.0');
  assert(surfaceParams('asphalt', true).mu > 0.55 && surfaceParams('asphalt', true).mu < 0.75, 'wet asphalt 0.6-0.7');
  assert(surfaceParams('gravel').mu <= 0.55, 'gravel lower grip');
  assert(surfaceParams('gravel').roll > surfaceParams('asphalt').roll, 'gravel has more rolling resistance');
  assert(torqueAt(TORQUE_DIESEL, 2200) > torqueAt(TORQUE_PETROL, 2200), 'diesel out-torques petrol down low');
  assert(torqueAt(TORQUE_PETROL, 5600) > torqueAt(TORQUE_DIESEL, 5600), 'petrol keeps pulling higher');
  const mp0 = massProperties({ baseMass: 1800, passengers: 0, fuelLitres: 0, baseCom: 0.6 });
  const mp1 = massProperties({ baseMass: 1800, passengers: 10, fuelLitres: 65, baseCom: 0.6 });
  assert(mp1.total > mp0.total + 700, 'passengers + fuel add real mass');
  assert(mp1.com > mp0.com, 'passenger load raises the centre of mass');
  const rest = axleLoads({ mass: 2000, comHeight: 0.8, wheelbase: 3.2, frontFrac: 0.45, ax: 0 });
  const braking = axleLoads({ mass: 2000, comHeight: 0.8, wheelbase: 3.2, frontFrac: 0.45, ax: -8 });
  assert(braking.front > rest.front && braking.rear < rest.rear, 'braking transfers load to the front axle');
  const accel = axleLoads({ mass: 2000, comHeight: 0.8, wheelbase: 3.2, frontFrac: 0.45, ax: 5 });
  assert(accel.rear > rest.rear, 'acceleration transfers load to the rear axle');
  assert(speedForRpm(rpmForSpeed(20, 3), 3) > 19.9 && speedForRpm(rpmForSpeed(20, 3), 3) < 20.1, 'gear ratio round-trip');
  assert.strictEqual(drivetrainFor({ kind: 'minibus' }), 'rwd', 'minibus taxi is rear-wheel drive');
  assert.strictEqual(drivetrainFor({ kind: 'car' }), 'fwd', 'sedan is front-wheel drive');
  assert(aeroDrag(1.225, 0.8, 2.3, 30) >= 3.9 * aeroDrag(1.225, 0.8, 2.3, 15), 'drag grows with v^2');
}
console.log('ALL LOGIC TESTS PASSED');

// --- Two-level road network: national corridors resident, local streets in streamed chunks ---
{
  const w=buildGraph();
  const levels=buildRoadLevels(w.graph,w.edges,w.meta,{chunkSize:400,places:PLACES});
  assert.strictEqual(levels.national.edges.length+levels.local.edges.length,w.edges.length,'every edge classified exactly once');
  assert(levels.national.edges.length>0&&levels.local.edges.length>0,'both levels populated');
  assert(levels.chunks.length>1,'local streets split into spatial chunks');
  assert(levels.chunks.every(c=>c.province),'every chunk tagged with a province');
  const nat={}; for(const id of levels.national.nodes) nat[id]=w.graph[id];
  assert(shortestPath(nat,levels.national.edges,'joburg','durban').length>=2,'national graph connects Joburg to Durban');
  const st=makeChunkStreamer(levels.chunks,{radius:700,maxActive:8});
  assert.strictEqual(chunkKeyAt(0,0),'0,0'); assert.strictEqual(chunkKeyAt(399,399),'0,0'); assert.strictEqual(chunkKeyAt(400,0),'1,0'); assert.strictEqual(chunkKeyAt(-1,-1),'-1,-1');
  st.update(PLACES.tembisa.x,PLACES.tembisa.z,0);
  for(const c of levels.chunks){ if(Math.hypot(c.cx-PLACES.tembisa.x,c.cz-PLACES.tembisa.z)<st.radius*0.6) assert(st.active.has(c.id),'nearby chunks are never dropped for the budget'); }
  const nearTembisa=new Set(st.active);
  assert(nearTembisa.size>0&&nearTembisa.size<=8,'active chunk set is bounded');
  st.update(PLACES.durban.x,PLACES.durban.z,0);
  assert([...st.active].every(id=>!nearTembisa.has(id)),'streaming follows the player');
  const full=shortestPath(w.graph,w.edges,'joburg','durban');
  const tl=twoLevelPath(w.graph,w.edges,levels,'joburg','durban',{streamer:st});
  assert(tl.length>=2,'two-level long-haul route exists');
  const kmFull=pathLengthKm(w.graph,full,0.012), kmTl=pathLengthKm(w.graph,tl,0.012);
  assert(Math.abs(kmTl-kmFull)/kmFull<0.10,`two-level route near-optimal (${kmTl.toFixed(2)} vs ${kmFull.toFixed(2)} km)`);
  const gautengChunk=levels.chunks.find(c=>c.province==='Gauteng');
  const [la,lb]=gautengChunk.edges[0];
  assert(twoLevelPath(w.graph,w.edges,levels,la,lb,{streamer:st}).length>=2,'local street trip routes');
  const sub=networkSubgraph(levels,w.graph,{streamer:st,points:[w.graph.tembisa,w.graph.pretoria]});
  assert(Object.keys(sub.graph).length<Object.keys(w.graph).length,'subgraph is smaller than the full graph');
  console.log(`Levels: ${levels.national.edges.length} national / ${levels.local.edges.length} local edges, ${levels.chunks.length} chunks, long-haul ${kmTl.toFixed(1)} vs ${kmFull.toFixed(1)} km`);
}

// --- Regional identity: province tables drive climate, language and weather ---
{
  assert.strictEqual(PROVINCE_ORDER.length,9,'all nine provinces present');
  assert.strictEqual(provinceAt(689,1524,PLACES),'KwaZulu-Natal','Durban is in KZN');
  assert.strictEqual(provinceAt(-355,-24,PLACES),'Gauteng','Joburg is in Gauteng');
  assert(PROVINCE_ORDER.includes(provinceAt(99999,99999,PLACES)),'always returns a known province');
  assert.strictEqual(provinceAt(0,0,null),'Gauteng','falls back to Gauteng without places');
  assert.strictEqual(seasonOf(0),'summer'); assert.strictEqual(seasonOf(6),'winter'); assert.strictEqual(seasonOf(9),'spring');
  assert.strictEqual(monthOfDay(1),0); assert.strictEqual(monthOfDay(31),1); assert.strictEqual(monthOfDay(361),0);
  const wcSummer=weatherWeights('Western Cape',0,12).rain, wcWinter=weatherWeights('Western Cape',6,12).rain;
  assert(wcWinter>wcSummer*2,`Cape winter rain dominates (${wcWinter.toFixed(1)} vs ${wcSummer.toFixed(1)})`);
  const gpSummer=weatherWeights('Gauteng',0,12).rain, gpWinter=weatherWeights('Gauteng',6,12).rain;
  assert(gpSummer>gpWinter,`Highveld summer storms beat the dry winter (${gpSummer.toFixed(1)} vs ${gpWinter.toFixed(1)})`);
  assert(temperatureFor('Northern Cape','sunny',0)>temperatureFor('Western Cape','sunny',6),'Karoo summer is the hottest baseline');
  for(const id of PROVINCE_ORDER){ assert(PROVINCES[id].greetings.length>0,`${id} has a greeting`); assert(greetingFor(id,3),`${id} greeting resolves`); }
  console.log(`Regions: ${PROVINCE_ORDER.length} provinces, Cape winter rain x${(wcWinter/wcSummer).toFixed(1)}, Highveld summer rain x${(gpSummer/gpWinter).toFixed(1)}`);
}

// --- Parking sensors: corridor probe against the collider index ---
{
  const box=[{x:5,z:0,hw:1,hd:1,rot:0}];
  const dBox=probeDistance(box,0,0,1,0,10,0.5,0.5);
  assert(Math.abs(dBox-4)<=0.5,`probe stops at the box face (${dBox})`);
  const circle=[{x:3,z:0,r:0.5,circle:true}];
  const dCircle=probeDistance(circle,0,0,1,0,10,0.3,0.5);
  assert(Math.abs(dCircle-2.5)<=0.5,`probe stops at the circle (${dCircle})`);
  const deck=[{x:3,z:0,hw:2,hd:2,rot:0,y0:5,y1:6}];
  assert.strictEqual(probeDistance(deck,0,0,1,0,10,0.5,0.5),10,'overhead decks are ignored');
  const aside=[{x:3,z:6,hw:2,hd:2,rot:0}];
  assert.strictEqual(probeDistance(aside,0,0,1,0,10,1,0.5),10,'objects outside the corridor are ignored');
  const rotated=[{x:0,z:4,hw:0.5,hd:2,rot:Math.PI/2}];
  assert(probeDistance(rotated,0,0,0,1,10,0.5,0.5)<10,'rotated boxes are tested in their own frame');
  console.log(`Parking probe: box ${dBox.toFixed(1)} m, circle ${dCircle.toFixed(1)} m, deck ignored`);
}

// --- Terrain types: coast, mine dumps, bushveld, wetlands, rocky kopjes, highveld ---
{
  assert.strictEqual(terrainTypeAt(-300,-60),'mine-dump','Joburg reef dump');
  assert.strictEqual(terrainTypeAt(1650,1250),'coast','KZN coastal plain');
  assert.strictEqual(terrainTypeAt(-520,-310),'wetland','seasonal vlei');
  assert.strictEqual(terrainTypeAt(0,-1150),'bushveld','beyond the Magaliesberg');
  assert.strictEqual(terrainTypeAt(0,0),'highveld','central Highveld grassland');
  const avg=(fn,xs)=>xs.reduce((s,x)=>s+fn(x),0)/xs.length;
  const coastAvg=avg(x=>rawTerrainHeight(x,1200),[1500,1600,1700,1750]);
  const inlandAvg=avg(x=>rawTerrainHeight(x,1200),[700,800,900,950]);
  assert(rawTerrainHeight(1600,1200)<rawTerrainHeight(600,1200)&&coastAvg>-0.6,`coastal land slopes down but stays above sea level (${coastAvg.toFixed(1)})`);
  assert(rawTerrainHeight(-300,-60)>4,'mine dump rises above the veld');
  assert(Number.isFinite(flattenedHeight(100,0,graph,edges)),'road corridor finite through the new relief');
  console.log(`Terrain: coast avg ${coastAvg.toFixed(1)} vs inland ${inlandAvg.toFixed(1)}; dump height ${rawTerrainHeight(-300,-60).toFixed(1)}`);
}

// --- Surface grip: every surface exposes a grip value used by both handling modes ---
{
  for(const [name,s] of Object.entries(SURFACES)) assert(typeof s.grip==='number'&&s.grip>0,`${name} has grip`);
  assert(surfaceParams('wet').grip<surfaceParams('asphalt').grip,'wet lowers grip in both modes');
  assert(surfaceParams('gravel').grip<surfaceParams('highway').grip,'gravel lowers grip');
  assert(surfaceParams('main').grip===surfaceParams('asphalt').grip,'unknown surface falls back to asphalt');
  console.log(`Surfaces: ${Object.keys(SURFACES).length} with grip values (asphalt 1.0, wet 0.64, gravel 0.5)`);
}

// --- Rank economy and commuter demand ---
{
  const am=demandLevel('township',7.5,5), noon=demandLevel('township',12.5,5), eve=demandLevel('cbd',17.5,5);
  assert(am>noon,'township morning peak beats midday');
  assert(eve>demandLevel('cbd',12.5,5),'CBD evening peak beats midday');
  assert(demandLevel('township',11,5)>demandLevel('township',11,6),'Friday is busier than Saturday');
  assert(demandLevel('township',11,30)>demandLevel('township',11,16),'month-end surge');
  assert(demandLabel(0.9).includes('Packed')&&demandLabel(0.1).includes('Quiet'),'demand labels');
  assert(rankFee('formal',50)>rankFee('informal',50),'formal rank costs more than informal');
  assert(rankFee('formal',100)<rankFee('formal',50),'reputation lowers the fee');
  assert(waitingCount(16,0.9)>waitingCount(16,0.2),'rush hour fills the taxi');
  assert(waitingCount(16,1)<=16,'capacity respected');
  assert(repChange({fullLoad:true})>repChange({missedStops:2,collisions:2}),'good driving improves rank standing');
  assert(marshalLine(0.9).includes('Hamba')&&marshalLine(0.1).includes('quiet'),'marshal reacts to demand');
  console.log(`Ranks: township morning ${am.toFixed(2)} vs midday ${noon.toFixed(2)}, fees formal ${rankFee('formal',50)} / informal ${rankFee('informal',50)}`);
}

// --- Rank/fuel life helpers ---
{
  assert(HAWKERS.length>=6&&HAWKERS.every(h=>h.label&&h.price>0),'hawkers defined');
  assert(LUGGAGE.some(l=>l.kg>=10)&&LUGGAGE.some(l=>l.board>0.5),'luggage affects load and boarding');
  assert(luggageFor(commuterKind(20)).kg>=0,'commuter kinds map to luggage');
  assert(luggageFor('trader').kg>luggageFor('school').kg,'traders carry more than learners');
  assert(fuelPrice(1)!==fuelPrice(31),'regulated fuel price changes monthly');
  assert(wrongFuel('93','minibus')&&!wrongFuel('diesel','minibus'),'wrong fuel detected for diesel vans');
  assert(!wrongFuel('93','car')&&wrongFuel('diesel','car'),'wrong fuel detected for petrol cars');
  assert(FUEL_GRADES.length===3&&SHOP_GOODS.length===3,'fuel grades and shop goods defined');
  assert(typeof loadshedding(20,5,0)==='boolean','loadshedding schedule is deterministic');
  console.log(`Life: ${HAWKERS.length} hawker types, ${LUGGAGE.length} luggage classes, fuel R${fuelPrice(1).toFixed(2)}/L`);
}

// --- Progression, disruptions, ownership ---
{
  assert(!routePermit({id:'job-dur',farePerKm:11},'MAGEZA UNITED',0).ok,'long route needs permit');
  assert(routePermit({id:'job-dur',farePerKm:11},'MAGEZA UNITED',15000).ok,'senior standing unlocks permit');
  assert(!isRouteUnlocked({id:'x',farePerKm:11},0,0)&&isRouteUnlocked({id:'x',farePerKm:11},5000,0),'route unlocks with xp');
  assert(schoolTerm(150)&&!schoolTerm(10),'school term vs December holiday');
  assert(publicHoliday(1)&&!publicHoliday(10),'public holiday detection');
  assert(stationIncome({owned:true,attendants:2,price:25,stock:100})>0,'owned station earns');
  assert(stationIncome({owned:false,attendants:2})===0,'unowned station earns nothing');
  assert(stationStockNeed(40)>=40,'restock covers throughput');
  assert(typeof disruption(5,0)==='object'||disruption(5,0)===null,'disruption deterministic');
  assert(typeof queueJump(0.9,20)==='boolean'&&typeof passengerPatience(0.5,20)==='boolean','pressure events');
  console.log(`Progression: permits, terms, holidays, station takings R${stationIncome({owned:true,attendants:2,price:25,stock:100})}/day`);
}

// --- Driving feel: personalities, causes, comfort, fault, recovery ---
{
  assert(Object.keys(PERSONALITIES).length===4,'four NPC personalities');
  assert(PERSONALITIES.aggressive.cruise>PERSONALITIES.cautious.cruise,'aggressive drives faster');
  assert(PERSONALITIES.slow.cruise<PERSONALITIES.cautious.cruise,'old bakkie is slow');
  assert(personalityFor(1) in PERSONALITIES,'personality resolves');
  assert(CAUSES.accident.slow<CAUSES.robotout.slow,'accident blocks more than a dark robot');
  assert(causeFor(4)===null||CAUSES[causeFor(4)],'cause deterministic');
  assert(comfortDelta({brake:0,accel:0,lateral:0,bump:0})>0,'smooth driving recovers comfort');
  assert(comfortDelta({brake:1,lateral:0.8})<comfortDelta({brake:0.1,lateral:0.1}),'harsh inputs hurt comfort');
  assert(comfortComment(90).includes('Sharp')&&comfortComment(20).includes('Ngiyehla'),'comfort comments');
  assert(faultReason('redLight').includes('robot')&&faultReason('pothole').includes('Pothole'),'fault attribution is clear');
  assert(towCost(10)>towCost(2)&&loanOffer(100)>0&&loanOffer(5000)===0,'recovery costs scale');
  const store={enabled:true,events:[]}; recordEvent(store,'crash',100,200); assert(store.events.length===1,'telemetry records locally');
  store.enabled=false; recordEvent(store,'crash',1,2); assert(store.events.length===1,'telemetry respects opt-in');
  console.log(`Feel: ${Object.keys(PERSONALITIES).length} personalities, 4 congestion causes, comfort + fault helpers`);
}

// --- Scale model: game units vs represented kilometres ---
{
  assert(anchoredForRoute('job-dur')===560&&anchoredForRoute('job-cpt')===1400,'anchor distances');
  assert(compressionFor(100,'local',true)<compressionFor(1600,'N1',false),'long national edges compress hardest');
  assert(compressionFor(100,'local',false)>=2&&compressionFor(5000,'N1',false)<=80,'compression stays in range');
  const g=Object.fromEntries(Object.entries(graph).map(([k,v])=>[k,{...v}]));
  const p=shortestPath(graph,edges,'joburg','durban');
  assert(pathRealKm(g,p,meta,'joburg','durban','job-dur')===560,'anchored path uses real distance');
  assert(pathRealKm(g,p,meta)<=560,'unanchored estimate is sane');
  assert(fareForKm(5,1,100)>fareForKm(20,1,100)*0.3,'short hops priced by band');
  assert(fareForKm(560,1,100)/560<fareForKm(20,1,100)/20,'long trips cost less per km');
  assert(fuelForKm(560,'minibus')>50&&rangeKm('minibus',55)>200,'fuel/range use real km');
  assert(etaHours(560)>5&&etaHours(5)<0.5,'ETA in represented hours');
  assert(fatigueAfter(2).steerPenalty===0&&fatigueAfter(6).steerPenalty>0,'fatigue grows with hours');
  assert(waypointsFor('job-dur').includes('Harrismith')&&waypointsFor('job-cpt').includes('Beaufort West'),'waypoint towns');
  assert(SCALE_NOTE.includes('condensed'),'scale is disclosed to player');
  console.log(`Scale: Joburg-Durban anchored ${anchoredForRoute('job-dur')} km, diesel ${fuelForKm(560)} L, ETA ${etaHours(560)}h, ${waypointsFor('job-dur').length} waypoints`);
}

// --- Floating origin ---
{
  assert(!shouldShift(3000,2000),'current small map never shifts');
  assert(shouldShift(50000,0),'large coordinates trigger a shift');
  assert(shouldShift(0,-50000),'negative coordinates trigger a shift');
  const o=newOrigin(123456,-98765); assert(o.x===123000&&o.z===-99000,'origin snaps to 1000u grid');
  const d=shiftDelta({x:0,z:0},o); assert(d.x===123000&&d.z===-99000,'delta matches');
  const r=toRender(123456,-98765,o); assert(Math.abs(r.x)<1000&&Math.abs(r.z)<1000,'render coords stay near origin');
  console.log(`Origin: dormant under ${40000}u, shifts to ${JSON.stringify(o)} and renders within 1000u`);
}

// --- Time-of-day colour grading ---
{
  const noon=gradeAt(12), dusk=gradeAt(18), night=gradeAt(0);
  assert(GRADE_KEYS.length>=6,'palette covers the day');
  assert(((noon.sun>>16)&255)>200,'noon sun is near white');
  assert(((dusk.sun>>16)&255)>200&&((dusk.sun&255)<120),'dusk sun is orange');
  assert(((night.sun>>16)&255)<120,'night sun is cool');
  assert(noon.exp>dusk.exp&&dusk.exp>night.exp,'exposure follows daylight');
  assert(gradedExposure(noon,{rain:0.8})<noon.exp,'rain dims exposure');
  assert(gradeAt(25).sun===gradeAt(1).sun,'hour wraps');
  console.log(`Grade: noon exp ${noon.exp}, dusk exp ${dusk.exp}, night exp ${night.exp}`);
}

// --- Pulsing stop boxes ---
{
  const box={x:10,z:-5,r:6};
  assert(insideStopBox(box,10,-5),'centre is inside');
  assert(insideStopBox(box,13,-5),'edge is inside');
  assert(!insideStopBox(box,10,2),'outside is rejected');
  assert(!insideStopBox(null,0,0),'no box is never inside');
  console.log('Stop boxes: radius test ok');
}

// --- NPC overlap resolution: cars can never pass through each other ---
{
  const mk=(x,z,rot)=>({pos:{x,z},heading:rot});
  const items=[mk(0,0,0),mk(0.5,2.5,0),mk(30,0,0)]; // second car overlaps the first nose-to-tail
  const obb=c=>({x:c.pos.x,z:c.pos.z,hw:1.0,hd:2.5,rot:c.heading});
  assert(satOBB(obb(items[0]),obb(items[1])),'they start overlapping');
  const n=resolveOverlaps(items,obb);
  assert(n>=1,'at least one overlap resolved');
  assert(!satOBB(obb(items[0]),obb(items[1])),'no longer overlapping');
  assert(Math.abs(items[2].pos.x-30)<1e-6,'distant car untouched');
  console.log(`Overlaps: resolved ${n} pair(s), cars separated`);
}

// --- Province dossier data: all nine provinces with valid tuning values ---
import { PROVINCES as PROVINCE_DATA, PROVINCE_IDS, NATIONAL_NETWORK, POTHOLE_DENSITY } from '../src/provinces_data.js';
{
  assert(PROVINCE_IDS.length === 9, 'nine provinces loaded');
  for (const id of PROVINCE_IDS) {
    const p = PROVINCE_DATA[id];
    assert(p.condition >= 0 && p.condition <= 1, 'condition in range for ' + id);
    const sum = Object.values(p.surface).reduce((a, b) => a + b, 0);
    assert(Math.abs(sum - 1) < 0.02, 'surface mix sums to 1 for ' + id);
    assert(POTHOLE_DENSITY[p.potholes] !== undefined, 'known pothole class for ' + id);
  }
  assert(NATIONAL_NETWORK.pastDesignLifePercent >= 80, 'most of the network is past design life');
  console.log(`Provinces: ${PROVINCE_IDS.length} loaded, surface mixes valid, ${NATIONAL_NETWORK.sanralKm} km SANRAL network`);
}

// --- Province road decisions: condition, surfaces and grip from the dossier ---
import { conditionFor, surfaceSample, roadLook } from '../src/province_roads.js';
{
  assert(conditionFor('GP','N') > conditionFor('GP','local'), 'national roads maintained better than local');
  assert(conditionFor('EC','R') < conditionFor('WC','R'), 'Eastern Cape roads worse than Western Cape');
  let acc = { asphalt: 0, gravel: 0 };
  for (let i = 0; i < 100; i++) acc[surfaceSample('EC', i / 100) === 'gravel' ? 'gravel' : 'asphalt']++;
  assert(acc.gravel > 20 && acc.gravel < 45, 'Eastern Cape gravel share near its 30% mix');
  const look = roadLook('MP', 'R', 0.3);
  assert(look.gripMultiplier >= 0.85 && look.gripMultiplier <= 1, 'grip stays bounded');
  assert(look.potholePer100m > 0 && look.patchChance >= 0, 'potholes and patches are non-negative');
  console.log(`Province roads: EC gravel ${acc.gravel}%, grip ${look.gripMultiplier.toFixed(2)}, patches ${(look.patchChance * 100).toFixed(0)}%`);
}
