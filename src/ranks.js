// Pure rank economy + demand helpers (no DOM/Three). Shared by the game and Node tests.
// Demand follows real commuter rhythm: township mornings/evenings, CBD evenings, quiet midday.

// 0..1 demand multiplier for a place at a given hour and day.
export function demandLevel(district, hour, day = 1) {
  const h = ((hour % 24) + 24) % 24;
  const gauss = (c, w) => Math.exp(-((h - c) ** 2) / (2 * w * w));
  const morning = gauss(7.5, 1.3), evening = gauss(17.5, 1.7), midday = gauss(12.5, 3.2);
  let base = { township: 0.45, suburban: 0.3, cbd: 0.4, industrial: 0.22 }[district] ?? 0.35;
  let peak;
  if (district === 'township') peak = morning * 0.8 + evening * 0.45 + midday * 0.2;
  else if (district === 'cbd') peak = morning * 0.4 + evening * 0.85 + midday * 0.2;
  else if (district === 'suburban') peak = evening * 0.6 + morning * 0.3 + midday * 0.25;
  else peak = morning * 0.4 + evening * 0.3;
  let d = base + peak;
  // Friday and month-end are busier; public-holiday-like quiet on the 1st.
  const weekday = (day - 1) % 7;
  if (weekday === 4) d += 0.18; // Friday
  if (weekday === 5 || weekday === 6) d -= 0.12; // weekend
  const dom = ((day - 1) % 30) + 1;
  if (dom >= 28) d += 0.12; // month-end payday surge
  if (dom === 1) d -= 0.15; // holiday lull
  return Math.max(0.08, Math.min(1, d));
}

export function demandLabel(level) {
  if (level >= 0.72) return 'Packed — queues around the block';
  if (level >= 0.48) return 'Busy — steady queue';
  if (level >= 0.28) return 'Steady — a few waiting';
  return 'Quiet — long wait';
}

// Departure fee by rank type. Reliable drivers at a rank pay less (marshal remembers them).
export function rankFee(type, rankRep = 50) {
  const base = { formal: 25, interchange: 35, informal: 12 }[type] ?? 20;
  const discount = Math.max(0, Math.min(1, (rankRep - 50) / 50)); // reputation 100 = free
  return Math.round(base * (1 - discount * 0.8));
}

// How many passengers wait at the rank for a shift, from capacity and demand.
export function waitingCount(capacity, level) {
  const full = Math.max(2, Math.min(capacity, 16));
  const n = Math.round(full * (0.35 + level * 0.65));
  return Math.max(2, Math.min(full, n));
}

export function marshalLine(level, rankRep = 50) {
  if (level >= 0.72) return 'Marshal: "Hamba! Hamba! Route full — two seats!"';
  if (level <= 0.2) return 'Marshal: "Eish, quiet today. Wait for the queue, driver."';
  if (rankRep >= 75) return 'Marshal: "Sharp, driver — your bay is ready."';
  if (rankRep < 30) return 'Marshal: "Wait your turn — I am watching this queue."';
  return 'Marshal: "Next taxi — load by route!"';
}

// Queue standing after a shift: good driving lifts rank reputation, rule-breaking drops it.
export function repChange({ missedStops = 0, collisions = 0, fullLoad = false, onTime = true }) {
  let d = 1 + (fullLoad ? 1 : 0) - missedStops * 2 - collisions * 2 - (onTime ? 0 : 1);
  return Math.max(-4, Math.min(4, d));
}
