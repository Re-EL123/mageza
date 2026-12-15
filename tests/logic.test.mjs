import assert from 'node:assert';
import { shortestPath, fareForDistanceKm, fuelCost, fineForOffence, satisfactionScore, careerForXp, pathLengthKm } from '../src/logic.js';
import { buildGraph, PLACES, ROUTES, rawTerrainHeight, flattenedHeight } from '../src/world.js';

// Graph: all named Gauteng places reachable
const {graph,edges}=buildGraph();
for(const r of ROUTES){ const p=shortestPath(graph,edges,r.from,r.to); assert(p.length>=2, `route ${r.id} has path`); const km=pathLengthKm(graph,p,0.012); assert(km>1&&km<25, `route ${r.id} km sane ${km}`); console.log(`${r.name}: ${p.length} nodes, ${km.toFixed(1)} km`); }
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
console.log('ALL LOGIC TESTS PASSED');
