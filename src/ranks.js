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

// --- Rank and forecourt life ---------------------------------------------------------------
export const HAWKERS = [
  { id: 'fruit', label: 'Fruit & veg', colors: [0xf97316, 0xdc2626, 0x84cc16], price: 8 },
  { id: 'airtime', label: 'Airtime & data', colors: [0x1d4ed8, 0x2563eb, 0x0ea5e9], price: 10 },
  { id: 'snacks', label: 'Vetkoek & snacks', colors: [0xf59e0b, 0x92400e, 0xfbbf24], price: 6 },
  { id: 'drinks', label: 'Cold drinks', colors: [0xdc2626, 0x16a34a, 0xfacc15], price: 7 },
  { id: 'charger', label: 'Phone charging', colors: [0x374151, 0x0ea5e9, 0x111827], price: 5 },
  { id: 'shoes', label: 'Shoes & SIM cards', colors: [0x1f2937, 0x7c3aed, 0x111827], price: 15 },
  { id: 'braai', label: 'Braai & grill', colors: [0xdc2626, 0xf97316, 0x78350f], price: 20 },
  { id: 'barber', label: 'Container barber', colors: [0x38bdf8, 0xef4444, 0x1e3a8a], price: 25 },
];
export const LUGGAGE = [
  { id: 'none', label: 'hand bag', kg: 0, board: 0 },
  { id: 'school', label: 'school bag', kg: 4, board: 0.3 },
  { id: 'work', label: 'laptop bag', kg: 3, board: 0.2 },
  { id: 'trader', label: 'trading bags', kg: 16, board: 1.1 },
  { id: 'groceries', label: 'groceries', kg: 9, board: 0.7 },
  { id: 'elderly', label: 'small parcel', kg: 2, board: 0.5 },
  { id: 'child', label: 'child & pram', kg: 11, board: 0.9 },
];
export const commuterKind = (seed) => {
  const r = Math.abs(Math.floor(seed)) % 100;
  if (r < 22) return 'school';
  if (r < 48) return 'work';
  if (r < 68) return 'trader';
  if (r < 82) return 'groceries';
  if (r < 92) return 'elderly';
  return 'child';
};
export const luggageFor = (kind) => LUGGAGE.find(l => l.id === kind) || LUGGAGE[0];

// Loadshedding: 4 blocks of 2.5h off per day on a rotating schedule by area id.
export function loadshedding(hour, day = 1, area = 0) {
  const h = ((hour % 24) + 24) % 24;
  const slot = Math.floor(h / 2.5);
  const stage = ((day - 1 + area) % 3); // 0 = no shedding today for this area
  if (stage === 0) return false;
  const offset = (area + day) % 4;
  return ((slot + offset) % 3) < stage;
}

// Monthly regulated fuel price (rand/litre), announced on the radio on day 1.
export function fuelPrice(day = 1) {
  const month = Math.floor(((day - 1) % 360) / 30);
  const cycle = [23.4, 24.5, 25.1, 24.2, 26.0, 25.4, 24.8, 25.9, 26.4, 25.2, 24.6, 25.7];
  return cycle[month % cycle.length];
}
export const FUEL_GRADES = [
  { id: '93', label: 'Unleaded 93', mul: 1.0 },
  { id: '95', label: 'Unleaded 95', mul: 1.08 },
  { id: 'diesel', label: 'Diesel', mul: 1.02 },
];
export function wrongFuel(grade, vehicleKind) {
  const diesel = vehicleKind === 'minibus' || vehicleKind === 'bus' || vehicleKind === 'truck' || vehicleKind === 'bakkie';
  return (diesel && grade !== 'diesel') || (!diesel && grade === 'diesel');
}
export const SHOP_GOODS = [
  { id: 'drink', label: 'Cold drink', price: 8, stamina: 12 },
  { id: 'snack', label: 'Vetkoek & coffee', price: 15, stamina: 24 },
  { id: 'airtime', label: 'Airtime R20', price: 20, goodwill: 6 },
];

// --- Progression, associations, disruptions and ownership ----------------------------------
export const ASSOCIATIONS = ['MAGEZA UNITED', 'GOLDEN HIGHWAY TAXI ASSOC', 'IBHAYI TAXIS', 'KASI EXPRESS', 'SOWETO UNITED'];

// Some long-distance routes are reserved for associations with standing (level/xp).
export function routePermit(route, association, xp = 0) {
  const restricted = /^job-dur$|^job-pre$|long/i.test(route.id) || route.farePerKm >= 11;
  if (!restricted) return { ok: true, reason: '' };
  if (xp >= 15000 && association === 'MAGEZA UNITED') return { ok: true, reason: '' };
  if (xp >= 40000) return { ok: true, reason: '' };
  return { ok: false, reason: 'Association permit required (senior standing / 15,000 XP)' };
}
export function isRouteUnlocked(route, xp = 0, trips = 0) {
  if (route.xpRequired) return xp >= route.xpRequired;
  if (route.farePerKm >= 11) return xp >= 5000 || trips >= 12;
  return true;
}

// School terms roughly: holidays in Dec/Jan, Apr, Jul, Sep-Oct (day-of-year mod 360).
export function schoolTerm(day = 1) {
  const doy = ((day - 1) % 360) + 1;
  if (doy <= 45 || (doy >= 96 && doy <= 115) || (doy >= 181 && doy <= 200) || (doy >= 256 && doy <= 280)) return false;
  return true;
}
export function publicHoliday(day = 1) {
  const doy = ((day - 1) % 360) + 1;
  return [1, 21, 35, 60, 121, 146, 161, 201, 231, 286, 316, 356].includes(doy);
}

// Rare strike/shutdown: deterministic by day and area (0 = no disruption most days).
export function disruption(day = 1, area = 0) {
  const seed = (day * 37 + area * 91) % 29;
  if (seed !== 0) return null;
  return { type: area % 2 ? 'fuel-shortage' : 'taxi-strike', label: area % 2 ? 'Fuel shortage — queues at pumps' : 'Association strike — rank quiet' };
}

// Queue pressure: a taxi may jump the queue when load is high and your standing is low;
// waiting passengers leave if kept waiting past their patience.
export function queueJump(demand, rankRep = 50) {
  return demand > 0.6 && rankRep < 45 && Math.random() < (demand - 0.6) * 0.5;
}
export function passengerPatience(level, waitedMins) {
  return waitedMins > 6 + level * 8 && Math.random() < 0.25;
}

// Owned station economics: daily takings from throughput, attendants and stock.
export function stationIncome({ attendants = 1, price = 24.5, throughput = 40, stock = 100, owned = false } = {}) {
  if (!owned) return 0;
  const served = Math.min(throughput, Math.max(0, stock));
  return Math.round(served * (price - 17) * (0.5 + attendants * 0.25));
}
export function stationStockNeed(throughput = 40) { return Math.ceil(throughput * 1.1); }
