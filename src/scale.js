// Distance model: separate GAME UNITS (movement/rendering/collision) from REPRESENTED KILOMETRES
// (GPS, fares, fuel, odometer, ETA). A single compression ratio cannot span 5 km township hops
// and 1,400 km inter-province runs, so known real distances anchor the graph and a smooth
// compression curve fills the gaps. Pure module: shared by game and Node tests.

export const KM_PER_UNIT = 0.012; // base scale of the OSM-fitted map

// Anchored real road distances (km) for route pairs. Replace/augment from OSM Dijkstra runs.
export const REAL_KM = {
  'alex-sand': 5, 'sow-job': 20, 'kat-job': 25, 'tem-pre': 40,
  'job-pre': 55, 'dur-pmb': 80, 'job-pol': 320, 'job-mb': 330,
  'job-blo': 400, 'job-dur': 560, 'job-cpt': 1400, 'cpt-gqb': 750,
  'kat-germ': 14, 'germ-job': 16, 'job-sand': 12, 'sow-pre': 45,
  'dur-um': 12, 'dur-rbay': 190, 'pmb-rbay': 260,
};
const pairKey = (a, b) => [a, b].sort().join('|');

export function anchoredKm(from, to) {
  const k = pairKey(from, to);
  return REAL_KM[k] ?? null;
}
export function anchoredForRoute(routeId) { return REAL_KM[routeId] ?? null; }

// Smooth compression factor by game length and road class. Local edges stay near-real;
// long open-country edges compress heavily. The curve is continuous so scale never jumps.
export function compressionFor(gameLength, cls = 'local', nearTown = false) {
  const base = 2.4 + 0.010 * gameLength;                  // 100u -> 3.4x, 1000u -> 12.4x
  let f = nearTown ? Math.min(base, 4.2) : base;
  if (/^N\d/.test(cls || '')) f *= 1.55;                  // national corridors compress more
  if ((cls || '') === 'gravel') f *= 0.85;                // rural tracks feel slower/longer
  return Math.max(2, Math.min(80, f));
}

export function gameLengthOf(graph, path) {
  let d = 0;
  for (let i = 1; i < path.length; i++) {
    const a = graph[path[i - 1]], b = graph[path[i]];
    if (a && b) d += Math.hypot(a.x - b.x, a.z - b.z);
  }
  return d;
}

// Represented kilometres for a path: anchored pair wins; otherwise integrate the smooth curve.
export function pathRealKm(graph, path, meta = {}, from = null, to = null, routeId = null) {
  if (!path || path.length < 2) return 0;
  const anchor = (routeId && anchoredForRoute(routeId)) || (from && to ? anchoredKm(from, to) : null);
  if (anchor != null) return anchor;
  let km = 0;
  for (let i = 1; i < path.length; i++) {
    const a = graph[path[i - 1]], b = graph[path[i]];
    if (!a || !b) continue;
    const L = Math.hypot(a.x - b.x, a.z - b.z);
    const ekey = pairKey(path[i - 1], path[i]);
    const cls = meta[ekey]?.cls || 'local';
    km += L * KM_PER_UNIT * compressionFor(L, cls, L < 120);
  }
  return Math.round(km * 10) / 10;
}

// Fare bands: short township hops, medium city runs, long-distance trips (higher per trip,
// lower per km). Satisfaction and passengers still scale the result.
export function fareForKm(km, passengers = 1, satisfaction = 100) {
  let base;
  if (km <= 10) base = 8 + km * 1.8;
  else if (km <= 80) base = 15 + km * 1.3;
  else base = 80 + km * 0.9;
  const mult = satisfaction >= 85 ? 1.15 : satisfaction >= 60 ? 1 : satisfaction >= 35 ? 0.85 : 0.6;
  return Math.round(base * passengers * mult * 100) / 100;
}

export const ECONOMY = { dieselKmpl: 9.5, petrolKmpl: 7.8, tankLitres: 65 };
export function fuelForKm(km, kind = 'minibus') {
  const kmpl = (kind === 'minibus' || kind === 'bus' || kind === 'truck' || kind === 'bakkie') ? ECONOMY.dieselKmpl : ECONOMY.petrolKmpl;
  return Math.round((km / kmpl) * 100) / 100;
}
export function rangeKm(kind = 'minibus', fuelPct = 100) {
  const kmpl = (kind === 'minibus' || kind === 'bus' || kind === 'truck' || kind === 'bakkie') ? ECONOMY.dieselKmpl : ECONOMY.petrolKmpl;
  return Math.round(ECONOMY.tankLitres * fuelPct / 100 * kmpl);
}

// ETA in represented real time (hours), plus fatigue accumulation and warnings.
export function etaHours(km, kind = 'minibus', stops = 0) {
  const speed = /^N\d/.test(kind) ? 95 : km > 100 ? 78 : km > 30 ? 48 : 28;
  return Math.round((km / speed + stops * 0.15) * 100) / 100;
}
export function fatigueAfter(hours) {
  if (hours < 3) return { level: 'fresh', steerPenalty: 0, warn: false };
  if (hours < 5) return { level: 'tired', steerPenalty: 0.08, warn: true };
  return { level: 'drowsy', steerPenalty: 0.2, warn: true };
}

// Waypoint towns break up long real routes into memorable set-pieces.
export const WAYPOINTS = {
  'job-dur': ['Heidelberg', 'Standerton', 'Harrismith', 'Van Reenen Pass', 'Pietermaritzburg'],
  'job-cpt': ['Kroonstad', 'Bloemfontein', 'Colesberg', 'Three Sisters', 'Beaufort West', 'Hex River Pass'],
  'job-pol': ['Midrand', 'Pretoria', 'Mookgophong', 'Polokwane'],
  'job-blo': ['Vereeniging', 'Kroonstad', 'Bloemfontein'],
  'cpt-gqb': ['Swellendam', 'Mossel Bay', 'Knysna', 'Gqeberha'],
};
export function waypointsFor(routeId) { return WAYPOINTS[routeId] || []; }

// Signed note shown in the menu so the player knows the map is condensed.
export const SCALE_NOTE = 'Map distances are condensed: game units drive the car, but GPS, fares, fuel and ETA use real represented kilometres.';
