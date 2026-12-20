// Turns the province dossier into road-generation decisions.
// Pure helpers only: no THREE, no DOM, so they are cheap to test and safe to call
// while the world is being built. `sample` is a deterministic 0..1 value (e.g. from
// the seeded random or a hash of the road edge key).
import { provinceRoad, POTHOLE_DENSITY } from './provinces_data.js';

// Road condition for a province and road class, 0..1 (1 = excellent).
// National routes are maintained better than provincial and local ones.
export function conditionFor(prov, roadClass = 'local') {
  const base = provinceRoad(prov).condition;
  const bonus = roadClass === 'N' ? 0.15 : roadClass === 'M' ? 0.08 : roadClass === 'R' ? 0 : -0.1;
  return Math.max(0.05, Math.min(1, base + bonus));
}

// Pick a surface from the province's surface mix, given a deterministic sample 0..1.
export function surfaceSample(prov, sample) {
  const mix = provinceRoad(prov).surface;
  let acc = 0;
  for (const key of ['asphalt', 'concrete', 'gravel', 'dirt']) { acc += mix[key] || 0; if (sample <= acc) return key; }
  return 'asphalt';
}

// How the road should look and drive for this province/class.
export function roadLook(prov, roadClass = 'local', sample = 0.5) {
  const p = provinceRoad(prov);
  const condition = conditionFor(prov, roadClass);
  const potholes = POTHOLE_DENSITY[p.potholes] ?? POTHOLE_DENSITY.medium;
  return {
    province: p.name,
    condition,
    surface: surfaceSample(prov, sample),
    potholePer100m: potholes * (roadClass === 'N' ? 0.35 : roadClass === 'R' ? 1 : 1.25),
    patchChance: Math.max(0, 1 - condition), // probability a given stretch carries a repair patch
    gripMultiplier: 0.85 + 0.15 * condition,
    lineFade: Math.max(0, 1 - condition * 1.2), // faded markings on worn roads
  };
}
