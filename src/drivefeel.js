// Pure driving-feel helpers: NPC personalities, visible congestion causes, passenger comfort,
// fault attribution and recovery costs. No DOM/Three, so Node tests cover them.
export const PERSONALITIES = {
  cautious: { label: 'Cautious', cruise: 0.78, follow: 1.35, overtake: 0.4, reaction: 0.7, hoot: 0.2 },
  aggressive: { label: 'Aggressive', cruise: 1.3, follow: 0.72, overtake: 1.6, reaction: 0.15, hoot: 0.9 },
  distracted: { label: 'Distracted', cruise: 0.92, follow: 1.05, overtake: 0.7, reaction: 1.3, hoot: 0.5 },
  slow: { label: 'Slow old bakkie', cruise: 0.55, follow: 1.5, overtake: 0.2, reaction: 1.0, hoot: 0.1 },
};
export const personalityFor = (seed = 0) => {
  const r = Math.abs(Math.floor(seed)) % 100;
  if (r < 18) return 'aggressive';
  if (r < 36) return 'distracted';
  if (r < 50) return 'slow';
  return 'cautious';
};

// A visible reason for congestion, placed on a road by main.js.
export const CAUSES = {
  accident: { label: 'Accident — lanes blocked', slow: 0.45, duration: 120 },
  breakdown: { label: 'Broken-down taxi', slow: 0.6, duration: 90 },
  roadworks: { label: 'Roadworks — single lane', slow: 0.5, duration: 180 },
  robotout: { label: 'Robot out (loadshedding)', slow: 0.7, duration: 60 },
};
export function causeFor(day, area = 0) {
  const seed = (day * 53 + area * 29) % 17;
  if (seed === 0) return 'accident';
  if (seed === 4) return 'roadworks';
  if (seed === 8) return 'breakdown';
  return null;
}

// Passenger comfort 0..100, shown subtly in the HUD. Harsh inputs cost comfort; smooth wins tips.
export function comfortDelta({ brake = 0, accel = 0, lateral = 0, bump = 0, speeding = false }) {
  // Per-second rates (the caller multiplies by dt). Normal throttle is fine; harsh braking,
  // sharp swerves, big bumps and speeding are not. Tuned to be felt, not punishing.
  let d = -brake * 5.5 - accel * 1.1 - lateral * 4.0 - bump * 3.0 - (speeding ? 4.0 : 0);
  if (brake < 0.08 && lateral < 0.08 && bump < 0.05) d = 4.5; // smooth = recovery
  return Math.max(-8, Math.min(5, d));
}
export function comfortComment(comfort) {
  if (comfort >= 85) return 'Passengers: "Sharp driving, driver!"';
  if (comfort >= 60) return 'Passengers: "Easy now, we are okay."';
  if (comfort >= 35) return 'Passengers: "Hey driver, slow down!"';
  return 'Passengers: "Ngiyehla! Let us off — too rough!"';
}

// Clear fault attribution + scalable, survivable penalties.
export function faultReason(event) {
  const m = {
    hardBrake: 'You braked too hard — passengers were thrown forward.',
    redLight: 'You ran the robot — R1,000 fine.',
    speeding: 'You were over the limit — Metro Police fined you.',
    pothole: 'Pothole damage — slow down on gravel and broken tar.',
    overload: 'Taxi overloaded — no more passengers until you drop some.',
    collision: 'Collision — careless lane change or following too close.',
    wrongGear: 'Engine lugged in too high a gear — clutch or change down.',
    wrongFuel: 'Wrong fuel for this engine — costly damage.',
  };
  return m[event] || 'Something went wrong — drive smoothly and check your mirrors.';
}
export function repairQuote(damage = 0) { return Math.max(0, Math.round((100 - Math.max(0, 100 - damage)) * 22 / 10) * 10); }
export function towCost(distanceKm = 0) { return 350 + Math.round(distanceKm * 12); }
export function loanOffer(wallet = 0) { return wallet < 200 ? 500 : 0; }

// Telemetry (local only, opt-in): where crashes happen and how long shifts take.
export function recordEvent(store, type, x, z) {
  if (!store.enabled) return;
  store.events.push({ type, x: Math.round(x), z: Math.round(z), t: Date.now() });
  if (store.events.length > 200) store.events.shift();
}
