// MAGEZA vehicle physics: a per-wheel raycast suspension model on Rapier.
// The pure tyre / drivetrain / load maths is exported separately so it can be unit-tested in Node
// without WebAssembly. Rapier itself is passed in by the caller (lazy-loaded in the browser).
import { colliderIndexFor } from './logic.js';

export const GRAVITY = 9.81;

// ---------------------------------------------------------------- pure maths
// Simplified Pacejka "magic formula" (no tyre data needed, but the right shape: a peak then a
// long sliding plateau).  slip is normalized (slip ratio, or slip angle in radians).
export const TYRE_LONG = { B: 15.0, C: 1.62, D: 1, E: 0.45 };
export const TYRE_LAT  = { B: 21.5, C: 1.42, D: 1, E: 0.62 };
export function magicFormula(slip, { B, C, D = 1, E }) {
  const s = B * slip;
  return D * Math.sin(C * Math.atan(s - E * (s - Math.atan(s))));
}
export function tyreCurve(slip, kind = 'lat') {
  return magicFormula(slip, kind === 'lat' ? TYRE_LAT : TYRE_LONG);
}
// Per-surface friction and rolling resistance. Wet asphalt is a separate surface.
export const SURFACES = {
  asphalt: { mu: 1.0, grip: 1.0, roll: 0.014, loose: 0 },
  highway: { mu: 1.02, grip: 1.02, roll: 0.012, loose: 0 },
  wet:     { mu: 0.64, grip: 0.64, roll: 0.020, loose: 0.08 },
  gravel:  { mu: 0.50, grip: 0.50, roll: 0.045, loose: 0.62 },
  dirt:    { mu: 0.42, grip: 0.42, roll: 0.060, loose: 0.72 },
  mud:     { mu: 0.30, grip: 0.30, roll: 0.090, loose: 0.82 },
  offroad: { mu: 0.45, grip: 0.45, roll: 0.055, loose: 0.65 },
};
export function surfaceParams(surf, wet = false) {
  if (wet && (surf === 'asphalt' || surf === 'highway' || surf === 'main')) return SURFACES.wet;
  return SURFACES[surf] || SURFACES.asphalt;
}
// Friction circle: longitudinal and lateral share one grip budget.
export function frictionCircle(fx, fy, max) {
  const m = Math.hypot(fx, fy);
  if (m > max && m > 1e-6) { const s = max / m; return { fx: fx * s, fy: fy * s, sat: 1 - max / m }; }
  return { fx, fy, sat: 0 };
}
// More vertical load gives more absolute grip, with diminishing returns (tyre load sensitivity).
export function loadFactor(Fz, Fz0 = 4200, sens = 0.10) {
  return Math.max(0.72, 1 - sens * Math.log(Math.max(1, Fz / Fz0)));
}
// Engine torque curves (Nm vs rpm). Diesel makes its torque low and runs out early; petrol
// needs revs and pulls to a higher redline.
export const TORQUE_PETROL = [[0, 95], [900, 135], [2000, 160], [3200, 172], [4400, 168], [5600, 145], [6600, 105], [7200, 0]];
export const TORQUE_DIESEL = [[0, 250], [900, 390], [1600, 470], [2400, 460], [3200, 395], [4000, 280], [4800, 130], [5200, 0]];
export function torqueAt(curve, rpm) {
  if (!curve || !curve.length) return 0;
  if (rpm <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    if (rpm <= curve[i][0]) {
      const [r0, t0] = curve[i - 1], [r1, t1] = curve[i];
      const u = (rpm - r0) / Math.max(1, r1 - r0);
      return t0 + (t1 - t0) * u;
    }
  }
  return curve[curve.length - 1][1];
}
export const GEAR_RATIOS = [3.62, 2.06, 1.32, 0.98, 0.78];
export const FINAL_DRIVE = 4.1;
export const WHEEL_RADIUS = 0.34;
export function rpmForSpeed(speed, gear, wheelR = WHEEL_RADIUS, final = FINAL_DRIVE) {
  const ratio = gear > 0 ? GEAR_RATIOS[gear - 1] : gear < 0 ? 3.4 : 0;
  return Math.abs(speed) / (2 * Math.PI * wheelR) * 60 * Math.abs(ratio) * final;
}
export function speedForRpm(rpm, gear, wheelR = WHEEL_RADIUS, final = FINAL_DRIVE) {
  const ratio = gear > 0 ? GEAR_RATIOS[gear - 1] : gear < 0 ? 3.4 : 0;
  return rpm / 60 * 2 * Math.PI * wheelR / Math.max(0.001, Math.abs(ratio) * final);
}
// Mass and centre of mass with passengers, luggage and fuel. Fuel is ~0.75 kg/L.
export function massProperties({ baseMass = 1800, passengers = 0, luggage = 0, fuelLitres = 55, paxKg = 72, baseCom = 0.65, seatHeight = 0.8 }) {
  const fuel = Math.max(0, fuelLitres) * 0.75;
  const total = baseMass + passengers * paxKg + Math.max(0, luggage) + fuel;
  const com = (baseCom * baseMass + seatHeight * passengers * paxKg + 0.45 * Math.max(0, luggage) + 0.35 * fuel) / Math.max(1, total);
  return { total, fuel, payload: passengers * paxKg + Math.max(0, luggage), com };
}
// Axle loads including longitudinal and lateral load transfer (for tests / the debug overlay).
export function axleLoads({ mass, comHeight = 0.7, wheelbase = 3.2, frontFrac = 0.45, ax = 0, ay = 0 }) {
  const W = mass * GRAVITY;
  const frontStatic = W * frontFrac, rearStatic = W * (1 - frontFrac);
  const dLong = mass * ax * comHeight / Math.max(0.5, wheelbase);
  const dLatF = mass * ay * comHeight / Math.max(0.5, wheelbase) * frontFrac;
  const dLatR = mass * ay * comHeight / Math.max(0.5, wheelbase) * (1 - frontFrac);
  return { front: frontStatic - dLong, rear: rearStatic + dLong, left: W / 2 - dLatF - dLatR, right: W / 2 + dLatF + dLatR };
}
export function aeroDrag(rho, Cd, area, v) { return 0.5 * rho * Cd * area * v * Math.abs(v); }
export function drivetrainFor(spec) {
  const k = spec?.kind;
  if (k === 'minibus' || k === 'bakkie' || k === 'truck' || k === 'bus') return 'rwd';
  if (k === 'police') return 'rwd';
  return 'fwd';
}

// ---------------------------------------------------------------- vector helpers
const v3 = (x, y, z) => ({ x, y, z });
const add = (a, b) => v3(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a, b) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, s) => v3(a.x * s, a.y * s, a.z * s);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = (a) => Math.hypot(a.x, a.y, a.z);
const norm = (a) => { const l = len(a) || 1; return mul(a, 1 / l); };
export function qRot(q, v) {
  const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
  return v3(v.x + q.w * tx + (q.y * tz - q.z * ty), v.y + q.w * ty + (q.z * tx - q.x * tz), v.z + q.w * tz + (q.x * ty - q.y * tx));
}
export function qInv(q) { return { x: -q.x, y: -q.y, z: -q.z, w: q.w }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- Rapier vehicle
// createVehiclePhysics({ RAPIER, THREE, scene, vehicle, world, worldData, spec, opts })
//  opts: { start:{x,z,heading}, surfaceAt(x,z), onImpact(impact), getLoad(), handling:'realistic'|'arcade' }
export async function createVehiclePhysics(cfg) {
  const { RAPIER, scene, vehicle, world, worldData, spec } = cfg;
  const opts = cfg.opts || {};
  const surfaceAt = opts.surfaceAt || (() => 'asphalt');
  const onImpact = opts.onImpact || (() => {});
  const getLoad = opts.getLoad || (() => ({ passengers: 0, luggage: 0, fuelLitres: 55 }));
  if (!RAPIER || !worldData) throw new Error('Rapier world data missing');
  // The visual road ribbon is lifted above the terrain height function (base lift + crown) so it
  // wins the depth test against the grass ground. The physics world must ride on that same surface
  // or the wheels sink into the tarmac. Prefer an explicit road-surface sampler when available.
  const sampler=opts.groundSampler||null;
  const groundY=(x,z)=>{ if(sampler) return sampler(x,z); const h=worldData.heightAt?worldData.heightAt(x,z):0;
    const lift=worldData.roadLiftAt?worldData.roadLiftAt(x,z):0.175; return h+lift; };

  const rw = new RAPIER.World(v3(0, -GRAVITY, 0));
  rw.timestep = 1 / 60;
  const eventQueue = new RAPIER.EventQueue(true);
  const tagMap = new Map(); // collider handle -> { tag, ref }
  const chassisTag = { tag: 'chassis' };

  // ---- player chassis -------------------------------------------------------------------
  const baseMass = spec.kind === 'bus' ? 3200 : spec.kind === 'truck' ? 4500 : spec.kind === 'car' || spec.kind === 'police' ? 1300 : 1950;
  const comY = clamp(spec.h * 0.30, 0.42, 0.95);
  const halfW = spec.wid / 2 * 0.94, halfH = Math.max(0.5, spec.h * 0.34), halfL = spec.len / 2 * 0.94;
  const colCenterY = (0.28 + halfH) - comY;
  const inertia = { x: baseMass / 12 * ((2 * halfH) ** 2 + (2 * halfL) ** 2), y: baseMass / 12 * ((2 * halfW) ** 2 + (2 * halfL) ** 2), z: baseMass / 12 * ((2 * halfW) ** 2 + (2 * halfH) ** 2) };
  let mass = massProperties({ baseMass, ...getLoad(), baseCom: comY });
  const start = opts.start || { x: vehicle.position.x, z: vehicle.position.z, heading: 0 };
  const startY = groundY(start.x, start.z);
  const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(start.x, startY + comY, start.z)
    .setLinearDamping(0.02).setAngularDamping(0.55).setCcdEnabled(true).setCanSleep(false);
  if (start.heading) bodyDesc.setRotation({ x: 0, y: Math.sin(start.heading / 2), z: 0, w: Math.cos(start.heading / 2) });
  const chassis = rw.createRigidBody(bodyDesc);
  const chassisCollider = rw.createCollider(
    RAPIER.ColliderDesc.cuboid(halfW, halfH, halfL).setTranslation(0, colCenterY, 0)
      .setMassProperties(mass.total, v3(0, -colCenterY, 0), inertia, { x: 0, y: 0, z: 0, w: 1 })
      .setFriction(0.55).setRestitution(0.12)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(5500),
    chassis);
  tagMap.set(chassisCollider.handle, chassisTag);

  const inertia0 = { ...inertia };
  function applyMass(m) {
    const s = m.total / Math.max(1, mass.total);
    mass = m;
    chassisCollider.setMassProperties(m.total, v3(0, -colCenterY, 0), { x: inertia0.x * s, y: inertia0.y * s, z: inertia0.z * s }, { x: 0, y: 0, z: 0, w: 1 });
  }

  // ---- wheel model ----------------------------------------------------------------------
  const wheelR = spec.kind === 'truck' ? 0.45 : spec.kind === 'bus' ? 0.40 : 0.34;
  const restLength = 0.45, maxTravel = 0.28;
  const staticComp = 0.14;
  const springK = mass.total * GRAVITY / (4 * staticComp);
  const damperC = 2 * Math.sqrt(springK * mass.total / 4) * 0.62;
  const mountY = wheelR + restLength - staticComp - comY;
  const halfTrack = spec.wid * 0.40;
  const axleF = -spec.len * 0.31, axleR = spec.len * 0.31, wheelbase = axleR - axleF;
  const wheels = [
    { name: 'FL', x: -halfTrack, z: axleF, front: true, driven: false },
    { name: 'FR', x: halfTrack, z: axleF, front: true, driven: false },
    { name: 'RL', x: -halfTrack, z: axleR, front: false, driven: false },
    { name: 'RR', x: halfTrack, z: axleR, front: false, driven: false },
  ];
  const drive = drivetrainFor(spec);
  for (const w of wheels) {
    w.omega = 0; w.load = 0; w.compression = 0; w.slipRatio = 0; w.slipAngle = 0;
    w.fx = 0; w.fy = 0; w.mu = 0; w.sat = 0; w.driveTorque = 0; w.brakeTorque = 0; w.contact = null;
    if (drive === 'rwd' ? !w.front : w.front) w.driven = true;
  }
  const wheelInertia = 4.2; // wheel + brake disc + half-shaft, not just the rim
  // Tyre compound: taxi/bus rubber is harder and less grippy than a performance car's.
  const gripScale = (spec.kind === 'minibus' ? 0.90 : (spec.kind === 'truck' || spec.kind === 'bus') ? 0.86 : 0.94) * (opts.gripMul || 1);
  const assist = opts.assist || 0; // stability assist: self-aligning torque nudges the car straight

  // ---- chunked terrain + static colliders ------------------------------------------------
  const CHUNK = 220, CH_RAD = 2, STAT_RAD = 200;
  const chunks = new Map();
  function chunkKey(cx, cz) { return cx + ',' + cz; }
  function buildChunk(cx, cz) {
    const N = 14, step = CHUNK / N, n1 = N + 1;
    const verts = new Float32Array(n1 * n1 * 3);
    for (let i = 0; i < n1; i++) for (let j = 0; j < n1; j++) {
      const x = cx * CHUNK + i * step, z = cz * CHUNK + j * step, y = groundY(x, z);
      const k = (i * n1 + j) * 3; verts[k] = x; verts[k + 1] = y; verts[k + 2] = z;
    }
    const idx = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const a = i * n1 + j, b = (i + 1) * n1 + j, c = i * n1 + j + 1, d = (i + 1) * n1 + j + 1;
      idx.push(a, c, b, b, c, d);
    }
    const rb = rw.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const col = rw.createCollider(RAPIER.ColliderDesc.trimesh(verts, new Uint32Array(idx)).setFriction(0.9), rb);
    tagMap.set(col.handle, { tag: 'terrain' });
    return { rb, col, cx, cz };
  }
  let statBody = null, statCell = null;
  function refreshWorldColliders() {
    const t = chassis.translation();
    const cx = Math.floor(t.x / CHUNK), cz = Math.floor(t.z / CHUNK);
    const need = new Set();
    for (let i = -CH_RAD; i <= CH_RAD; i++) for (let j = -CH_RAD; j <= CH_RAD; j++) need.add(chunkKey(cx + i, cz + j));
    for (const [k, ch] of chunks) if (!need.has(k)) { rw.removeRigidBody(ch.rb); chunks.delete(k); }
    for (const k of need) if (!chunks.has(k)) { const [a, b] = k.split(',').map(Number); chunks.set(k, buildChunk(a, b)); }
    // buildings / signs / poles / trees near the player, rebuilt only when they cross a cell
    const cell = Math.floor(t.x / 80) + ',' + Math.floor(t.z / 80);
    if (cell !== statCell) {
      statCell = cell;
      if (statBody) { rw.removeRigidBody(statBody); statBody = null; }
      statBody = rw.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      const ix = colliderIndexFor(worldData.colliders);
      ix.query(t.x, t.z, STAT_RAD, c => {
        const gy = groundY(c.x, c.z);
        let desc, y;
        if (c.circle) { y = gy + 2.4; desc = RAPIER.ColliderDesc.cylinder(2.4, Math.max(0.2, c.r)).setTranslation(c.x, y, c.z); }
        else if (c.y0 !== undefined) { const h = Math.max(0.4, (c.y1 - c.y0) / 2); y = (c.y0 + c.y1) / 2; desc = RAPIER.ColliderDesc.cuboid(c.hw, h, c.hd).setTranslation(c.x, y, c.z).setRotation({ x: 0, y: Math.sin(-(c.rot || 0) / 2), z: 0, w: Math.cos(-(c.rot || 0) / 2) }); }
        else { const h = 4; y = gy + h; desc = RAPIER.ColliderDesc.cuboid(c.hw, h, c.hd).setTranslation(c.x, y, c.z).setRotation({ x: 0, y: Math.sin(-(c.rot || 0) / 2), z: 0, w: Math.cos(-(c.rot || 0) / 2) }); }
        const col = rw.createCollider(desc.setFriction(0.8), statBody);
        tagMap.set(col.handle, { tag: 'building' });
        return false;
      });
    }
  }

  // ---- near traffic: kinematic colliders so the player can actually crash into cars -----
  const trafficBodies = new Map();
  function syncTraffic(list, px, pz) {
    const seen = new Set();
    for (const car of list || []) {
      const d = Math.hypot(car.pos.x - px, car.pos.z - pz);
      if (d > 90) continue;
      seen.add(car);
      let rec = trafficBodies.get(car);
      const ts = car.mesh?.userData?.spec;
      if (!rec) {
        const rb = rw.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(car.pos.x, groundY(car.pos.x, car.pos.z) + 1.1, car.pos.z));
        const col = rw.createCollider(RAPIER.ColliderDesc.cuboid((ts?.wid || 2) / 2, 0.9, (ts?.len || 5) / 2), rb);
        tagMap.set(col.handle, { tag: 'traffic', ref: car });
        rec = { rb, col }; trafficBodies.set(car, rec);
      }
      const gy = groundY(car.pos.x, car.pos.z);
      rec.rb.setNextKinematicTranslation(v3(car.pos.x, gy + 1.1, car.pos.z));
      rec.rb.setNextKinematicRotation({ x: 0, y: Math.sin(car.heading / 2), z: 0, w: Math.cos(car.heading / 2) });
    }
    for (const [car, rec] of trafficBodies) if (!seen.has(car)) { rw.removeRigidBody(rec.rb); trafficBodies.delete(car); }
  }

  // ---- damage ---------------------------------------------------------------------------
  const damageZones = { front: 0, rear: 0, left: 0, right: 0, roof: 0 };
  let lastImpact = null, damageAccum = 0;
  function zoneFor(colliderHandle, q) {
    const col = rw.getCollider(colliderHandle); if (!col) return 'front';
    const t = col.translation(), bt = chassis.translation();
    const local = qRot(qInv(q), sub(t, bt));
    if (Math.abs(local.x) > Math.abs(local.z)) return local.x > 0 ? 'right' : 'left';
    return local.z > 0 ? 'rear' : 'front';
  }

  // ---- state ----------------------------------------------------------------------------
  const state = { gear: 1, rpm: 800, speed: 0, heading: start.heading || 0, steer: 0, surface: 'asphalt', reverseT: 0, lastShift: 0, engineOn: true };
  let accum = 0, disposed = false;

  function engineType() { return spec.kind === 'truck' || spec.kind === 'bakkie' || spec.kind === 'bus' ? 'diesel' : spec.kind === 'minibus' ? 'diesel' : 'petrol'; }
  const torqueCurve = engineType() === 'diesel' ? TORQUE_DIESEL : TORQUE_PETROL;
  const redline = engineType() === 'diesel' ? 4800 : 6800, idle = engineType() === 'diesel' ? 750 : 850, shiftUp = redline * 0.80, shiftDown = redline * 0.35;

  function control(input) {
    const h = 1 / 60;
    const q = chassis.rotation(), com = chassis.translation(), lv = chassis.linvel(), av = chassis.angvel();
    // Rapier keeps applied forces until cleared, so each step must start from zero or the
    // suspension force compounds frame after frame and launches the car.
    chassis.resetForces(false); chassis.resetTorques(false);
    const down = qRot(q, v3(0, -1, 0));
    // Ackermann steering with speed-sensitive lock
    const spd = dot(lv, qRot(q, v3(0, 0, -1)));
    const speedRatio = clamp(Math.abs(spd) / 32, 0, 1);
    const maxLock = 0.62 - 0.42 * speedRatio;
    let steerInput = clamp(input.steer || 0, -1, 1);
    steerInput += (damageZones.right - damageZones.left) * 0.0012; // bent steering pulls to the damaged side
    steerInput = clamp(steerInput, -1, 1);
    const baseAngle = steerInput * maxLock;
    const turnR = Math.abs(baseAngle) > 1e-4 ? wheelbase / Math.tan(Math.abs(baseAngle)) : 1e6;
    const inner = Math.atan(wheelbase / Math.max(1, turnR - halfTrack));
    const outer = Math.atan(wheelbase / (turnR + halfTrack));
    state.steer = baseAngle;
    // drivetrain
    const driven = wheels.filter(w => w.driven);
    const avgOmega = driven.reduce((a, w) => a + w.omega, 0) / Math.max(1, driven.length);
    const wheelRpm = Math.abs(avgOmega) * 60 / (2 * Math.PI);
    const ratio = state.gear === 0 ? 0 : state.gear < 0 ? 3.4 : GEAR_RATIOS[state.gear - 1];
    const clutch = input.manual ? !!input.clutch : false;
    // In reverse the same key that selected R becomes the reverse throttle.
    let throttleIn = input.throttle || 0, brakeIn = input.brake || 0;
    if (!input.manual && state.gear === -1 && brakeIn > 0.1) { throttleIn = brakeIn; brakeIn = 0; }
    let rpm = ratio ? wheelRpm * ratio * FINAL_DRIVE : idle;
    rpm = Math.max(idle, rpm);
    const stall = engineType() === 'diesel' ? 2100 : 2400; // torque-converter stall speed
    if (clutch) rpm = Math.max(rpm, idle + (input.throttle || 0) * (redline - idle));
    else rpm = Math.max(rpm, idle + throttleIn * (stall - idle)); // converter slips up to stall under throttle
    rpm = clamp(rpm, idle, redline + 150);
    state.rpm = rpm;
    // Torque multiplication: strongest at stall, fading to 1:1 once the turbine matches the pump.
    // Without it an automatic launches from idle torque only and feels like it is stuck.
    const sr = ratio ? clamp((wheelRpm * ratio * FINAL_DRIVE) / Math.max(1, rpm), 0, 1) : 0;
    const convMul = (!clutch && ratio) ? 1 + 1.15 * (1 - sr) * (1 - sr) : 1;
    const powerScale = Math.max(0.35, 1 - damageZones.front / 120) * (input.engineOn === false ? 0 : 1);
    const engTorque = torqueAt(torqueCurve, Math.min(rpm, redline)) * throttleIn * powerScale * (clutch ? 0 : 1) * convMul;
    const driveTorque = engTorque * Math.abs(ratio) * FINAL_DRIVE * 0.90 * (state.gear === -1 ? -1 : 1);
    for (const w of wheels) w.driveTorque = w.driven ? driveTorque / Math.max(1, driven.length) : 0;
    // automatic gearbox
    if (!input.manual) {
      if (state.gear === -1) {
        // Stay in reverse until the driver asks to go forward again.
        if ((input.throttle || 0) > 0.15) { state.gear = 1; state.reverseT = 0; } // accelerator always means forward
      } else if (Math.abs(spd) < 0.5 && (input.brake || 0) > 0.6) {
        state.reverseT += h; if (state.reverseT > 0.45) state.gear = -1;
      } else {
        state.reverseT = 0;
        if (state.gear < 1) state.gear = 1;
        // Shift on road speed: wheel-spin rpm would otherwise slam 1st -> 5th at launch.
        const top = [0, 9, 16, 24, 32, 40][state.gear] || 40;
        if ((input.throttle || 0) > 0.1 && spd > top * 0.92 && state.gear < 5) state.gear++;
        else if (state.gear > 1 && spd < ([0, 5, 11, 19, 27, 35][state.gear] || 35)) state.gear--;
      }
    } else if (input.gear !== undefined) {
      state.gear = input.gear;
    }
    // wheels
    const absOn = input.abs !== false, tcOn = input.tc !== false;
    let anyWheel = false;
    for (const w of wheels) {
      const mount = add(com, qRot(q, v3(w.x, mountY, w.z)));
      let toi, normal, cp;
      if (sampler) {
        // Analytic ground at the wheel's exact XZ: the visible road is a 7u-sampled ribbon with
        // crown/banking; the Rapier trimesh is 15.7u triangles. Sampling the same function the
        // renderer uses keeps wheels on the tarmac on hills instead of dipping into it.
        const gy = sampler(mount.x, mount.z);
        toi = (mount.y - gy) / Math.max(0.5, -down.y);
        if (toi > restLength + wheelR + 0.12 || toi < wheelR - 0.2) { w.load = 0; w.compression = 0; w.fx = w.fy = 0; w.cp = null; w.contact = null; w.omega *= 0.98; continue; }
        normal = v3(0,1,0); cp = v3(mount.x, gy, mount.z);
      } else {
        const ray = new RAPIER.Ray(mount, down);
        const hit = rw.castRayAndGetNormal(ray, restLength + wheelR + 0.12, true, undefined, undefined, chassisCollider);
        if (!hit) { w.load = 0; w.compression = 0; w.fx = w.fy = 0; w.cp = null; w.contact = null; w.omega *= 0.98; continue; }
        toi = hit.timeOfImpact; normal = hit.normal.y < 0 ? mul(hit.normal, -1) : hit.normal; cp = add(mount, mul(down, toi));
      }
      anyWheel = true;
      const compression = clamp(restLength - (toi - wheelR), 0, maxTravel + 0.1);
      const rvec = sub(cp, com), vp = add(lv, cross(av, rvec));
      const vn = dot(vp, normal);
      let spring = springK * compression - damperC * vn;
      if (compression > maxTravel) spring += springK * 6 * (compression - maxTravel); // bump stop
      const Fz = Math.max(0, spring);
      chassis.addForceAtPoint(mul(normal, Fz), cp, true);
      // tyre frame
      const steer = w.front ? baseAngle : 0;
      let fwd = qRot(q, v3(-Math.sin(steer), 0, -Math.cos(steer)));
      fwd = norm(sub(fwd, mul(normal, dot(fwd, normal))));
      const lat = cross(normal, fwd);
      const vLong = dot(vp, fwd), vLat = dot(vp, lat);
      // low-speed reference keeps the slip ratio finite at a standstill (no divide-by-zero)
      const vRef = Math.max(3, Math.abs(vLong));
      const slipOf = om => clamp((om * wheelR - vLong) / vRef, -4, 4);
      const slipAngle = Math.atan2(vLat, Math.max(1.2, Math.abs(vLong)));
      const surf = surfaceAt(cp.x, cp.z);
      state.surface = surf;
      const sp = surfaceParams(surf);
      const corner = w.name[1] === 'L' ? damageZones.left : damageZones.right;
      const mu = sp.mu * gripScale * loadFactor(Fz) * (1 - corner / 300);
      const muLong = mu * 1.15; // tyres make more peak force longitudinally than laterally
      // ---- wheel spin ----
      // The tyre is far stiffer than a 1/60 s explicit step, so the wheel angular velocity is
      // solved implicitly (a few Newton iterations) instead of integrated Euler-style.
      let brakeT = (w.front ? 2600 : 1600) * brakeIn;
      if (!w.front) brakeT += (input.handbrake || 0) * 1600;
      if (!throttleIn && w.driven && !clutch) brakeT += 40 + rpm * 0.03; // engine braking / driveline drag
      let driveT = w.driveTorque;
      if (tcOn && driveT !== 0 && slipOf(w.omega) > 0.28) driveT *= 0.25;
      let omega = w.omega;
      for (let it = 0; it < 4; it++) {
        const s = slipOf(omega);
        const fx = Fz * muLong * tyreCurve(s, 'long');
        const dfx = Fz * muLong * (tyreCurve(s + 1e-3, 'long') - tyreCurve(s - 1e-3, 'long')) / 2e-3 * wheelR / vRef;
        const resid = wheelInertia * (omega - w.omega) / h - driveT + fx * wheelR;
        omega -= resid / Math.max(1e-6, wheelInertia / h + dfx * wheelR);
      }
      if (absOn && brakeT > 0 && slipOf(omega) < -0.25 && Math.abs(vLong) > 3) brakeT *= 0.25;
      if (brakeT > 0) {
        const cap = Math.min(brakeT, Math.abs(omega) * wheelInertia / h);
        omega -= Math.sign(omega) * cap * h / wheelInertia; // brakes can lock the wheel, never reverse it
      }
      if (!isFinite(omega)) omega = 0;
      w.omega = clamp(omega, -500, 500);
      const slipRatio = slipOf(w.omega);
      const fx0 = Fz * muLong * tyreCurve(slipRatio, 'long');
      const fy0 = -Fz * mu * tyreCurve(slipAngle, 'lat');
      const fc = frictionCircle(fx0, fy0, mu * Fz);
      const rr = -Math.sign(vLong) * sp.roll * Fz;
      chassis.addForceAtPoint(add(mul(fwd, fc.fx + rr), mul(lat, fc.fy)), cp, true);
      w.load = Fz; w.compression = compression; w.cp = cp; w.normal = normal; w.slipRatio = slipRatio; w.slipAngle = slipAngle;
      w.fx = fc.fx; w.fy = fc.fy; w.mu = mu; w.sat = fc.sat; w.contact = cp; w.surface = surf;
    }
    // ---- anti-roll bars ----
    // Without these, a tall minibus rolls until the inner wheels carry almost no load and the
    // outside pair is overloaded (load-sensitive grip then collapses -> feels slippery in corners).
    // The bar transfers force between the left/right wheels of each axle, resisting roll while
    // keeping the total vertical load unchanged, so all four tyres stay on the road.
    if (anyWheel) {
      const arb = springK * 0.62;
      for (const [L, R] of [[wheels[0], wheels[1]], [wheels[2], wheels[3]]]) {
        if (!L.cp || !R.cp) continue;
        const delta = (L.compression || 0) - (R.compression || 0); // >0 = left compressed more
        const f = delta * arb;
        chassis.addForceAtPoint(mul(L.normal, f), L.cp, true);  // loaded side pushed down, unloaded side lifted
        chassis.addForceAtPoint(mul(R.normal, -f), R.cp, true);
      }
    }
      chassis.setAngvel(v3(av.x, av.y * (1 - assist * 0.9 * Math.min(1, h * 4)), av.z), true);
    // aero + rolling resistance is in the wheels; add body drag
    const spdAbs = len(lv);
    if (spdAbs > 0.1) {
      const CdA = spec.kind === 'truck' ? 3.2 : spec.kind === 'bus' ? 3.6 : spec.kind === 'minibus' ? 2.3 : 1.5;
      chassis.addForceAtPoint(mul(norm(lv), -aeroDrag(1.225, 0.8, CdA, spdAbs)), com, true);
    }
    return { spd, anyWheel };
  }

  function step(dt, input = {}) {
    if (disposed) return;
    accum = Math.min(accum + dt, 0.2);
    let guard = 0;
    while (accum >= 1 / 60 && guard++ < 5) {
      accum -= 1 / 60;
      refreshWorldColliders();
      const t = chassis.translation();
      syncTraffic(input.traffic, t.x, t.z);
      control(input);
      rw.step(eventQueue);
      eventQueue.drainContactForceEvents(e => {
        const h1 = e.collider1(), h2 = e.collider2();
        const a = tagMap.get(h1), b = tagMap.get(h2);
        if (!a || !b) return;
        const other = a.tag === 'chassis' ? b : b.tag === 'chassis' ? a : null;
        if (!other) return;
        const mag = e.totalForceMagnitude();
        if (mag < 5200) return;
        const q = chassis.rotation();
        const zone = zoneFor(a.tag === 'chassis' ? h2 : h1, q);
        const dmg = clamp((mag - 5200) / 900, 0, 22);
        damageZones[zone] += dmg;
        damageAccum += dmg;
        lastImpact = { zone, magnitude: mag, tag: other.tag, ref: other.ref || null };
        onImpact(lastImpact);
      });
    }
    const t = chassis.translation(), q = chassis.rotation(), lv = chassis.linvel();
    const fwd = qRot(q, v3(0, 0, -1));
    state.speed = dot(lv, fwd);
    state.heading = Math.atan2(-fwd.x, -fwd.z);
    const l = getLoad(); const nm = massProperties({ baseMass, ...l, baseCom: comY, seatHeight: comY + 0.25 });
    if (Math.abs(nm.total - mass.total) > 2) applyMass(nm);
  }

  function sync(dt = 1 / 60) {
    const t = chassis.translation(), q = chassis.rotation();
    const off = qRot(q, v3(0, -comY, 0));
    // small lift so the tyres kiss the road surface instead of sinking into it (more on slopes)
    vehicle.position.set(t.x + off.x, t.y + off.y + (opts.visualLift||0.14), t.z + off.z);
    vehicle.quaternion.set(q.x, q.y, q.z, q.w);
    const visList = vehicle.userData?.wheels || [];
    for (const w of wheels) {
      const vis = visList.find(v => { const p = v.pivot?.position; if (!p) return false; return (p.z < 0) === w.front && (p.x < 0) === (w.x < 0); });
      if (!vis) continue;
      if (vis.pivot) {
        if (vis.pivot.userData.baseY === undefined) vis.pivot.userData.baseY = vis.pivot.position.y;
        vis.pivot.position.y = vis.pivot.userData.baseY + (w.compression - staticComp);
        vis.pivot.rotation.y = w.front ? state.steer : 0; // positive steer = left, same as the physics
      }
      if (vis.mesh) vis.mesh.rotation.x -= w.omega * dt;
    }
  }

  function dispose() {
    disposed = true;
    try { rw.free(); } catch (e) {}
  }
  function debug() {
    return { speed: state.speed, rpm: state.rpm, gear: state.gear, steer: state.steer, surface: state.surface, mass: mass.total,
      wheels: wheels.map(w => ({ name: w.name, load: w.load, compression: w.compression, slipRatio: w.slipRatio, slipAngle: w.slipAngle, fx: w.fx, fy: w.fy, mu: w.mu, sat: w.sat })) };
  }

  // spawn a little above the ground so the suspension settles
  chassis.setTranslation(v3(start.x, startY + comY + 0.15, start.z), true);
  refreshWorldColliders();

  return { get ready() { return !disposed; }, step, sync, dispose, debug, damageZones, repair() { for (const k of Object.keys(damageZones)) damageZones[k] = 0; damageAccum = 0; lastImpact = null; }, chassis, world: rw, get speed() { return state.speed; }, get heading() { return state.heading; }, get rpm() { return state.rpm; }, get gear() { return state.gear; }, get surface() { return state.surface; }, get steer() { return state.steer; }, get mass() { return mass.total; }, get damageTotal() { return damageAccum; } };
}
