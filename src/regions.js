// Regional identity: languages, climate, economy and radio for South Africa's nine provinces.
// Pure data + helpers (no DOM/Three), so the game and the Node tests share the same tables.
// Climate is deliberately coarse: rain/fog multipliers per season drive the existing automatic
// weather, and temperatures are seasonal baselines adjusted by the current weather.
export const PROVINCES = {
  Gauteng: { name: 'Gauteng', languages: ['isiZulu', 'Sesotho', 'English', 'Afrikaans'], greetings: ['Sanibonani', 'Dumela', 'Howzit'], biome: 'Highveld grassland',
    climate: { temp: { summer: 26, winter: 17 }, rain: { summer: 1.25, winter: 0.4 }, fog: { summer: 0.8, winter: 1.6 }, snow: false },
    economy: ['mining', 'manufacturing', 'government', 'services'], radio: ['Metro FM', '5FM', '702'] },
  'KwaZulu-Natal': { name: 'KwaZulu-Natal', languages: ['isiZulu', 'English'], greetings: ['Sawubona', 'Sanibonani'], biome: 'humid coast, sugarcane and the Drakensberg',
    climate: { temp: { summer: 29, winter: 21 }, rain: { summer: 1.6, winter: 0.6 }, fog: { summer: 0.9, winter: 1.1 }, snow: true },
    economy: ['shipping', 'sugar', 'tourism', 'manufacturing'], radio: ['Ukhozi FM', 'East Coast Radio'] },
  'Western Cape': { name: 'Western Cape', languages: ['isiXhosa', 'Afrikaans', 'English'], greetings: ['Molo', 'Hallo', 'Howzit'], biome: 'fynbos, vineyards and mountain passes',
    climate: { temp: { summer: 27, winter: 16 }, rain: { summer: 0.35, winter: 1.9 }, fog: { summer: 0.7, winter: 1.3 }, snow: true },
    economy: ['wine', 'tourism', 'port', 'finance'], radio: ['Good Hope FM', 'Kfm', 'Heart FM'] },
  'Eastern Cape': { name: 'Eastern Cape', languages: ['isiXhosa', 'English', 'Afrikaans'], greetings: ['Molo', 'Howzit'], biome: 'Wild Coast hills and Karoo edges',
    climate: { temp: { summer: 26, winter: 18 }, rain: { summer: 1.1, winter: 0.9 }, fog: { summer: 1.2, winter: 1 }, snow: true },
    economy: ['automotive', 'farming', 'port'], radio: ['Umhlobo Wenene', 'Algoa FM'] },
  'Free State': { name: 'Free State', languages: ['Sesotho', 'Afrikaans', 'English'], greetings: ['Dumela', 'Hallo'], biome: 'flat Highveld plains and maize silos',
    climate: { temp: { summer: 28, winter: 15 }, rain: { summer: 1.15, winter: 0.35 }, fog: { summer: 0.6, winter: 1.4 }, snow: true },
    economy: ['farming', 'gold', 'government'], radio: ['Lesedi FM', 'OFM'] },
  Limpopo: { name: 'Limpopo', languages: ['Sepedi', 'Tshivenda', 'Xitsonga', 'Afrikaans'], greetings: ['Thobela', 'Ndaa', 'Avuxeni'], biome: 'Bushveld, baobabs and citrus',
    climate: { temp: { summer: 31, winter: 21 }, rain: { summer: 1.3, winter: 0.35 }, fog: { summer: 0.8, winter: 1.1 }, snow: false },
    economy: ['mining', 'citrus', 'tourism'], radio: ['Thobela FM', 'Munghana Lonene', 'Phalaphala FM'] },
  Mpumalanga: { name: 'Mpumalanga', languages: ['siSwati', 'isiZulu', 'Afrikaans'], greetings: ['Sanibonani', 'Sawubona'], biome: 'escarpment passes and Lowveld citrus',
    climate: { temp: { summer: 28, winter: 19 }, rain: { summer: 1.35, winter: 0.5 }, fog: { summer: 1.1, winter: 1.2 }, snow: true },
    economy: ['coal power', 'forestry', 'tourism'], radio: ['Ligwalagwala FM', 'RMR'] },
  'North West': { name: 'North West', languages: ['Setswana', 'Afrikaans', 'English'], greetings: ['Dumela', 'Ahee', 'Hallo'], biome: 'platinum belt, Bushveld and maize farms',
    climate: { temp: { summer: 30, winter: 18 }, rain: { summer: 1.2, winter: 0.3 }, fog: { summer: 0.6, winter: 1.3 }, snow: false },
    economy: ['platinum', 'farming', 'tourism'], radio: ['Motsweding FM', 'Gagasi FM'] },
  'Northern Cape': { name: 'Northern Cape', languages: ['Afrikaans', 'Setswana', 'isiXhosa'], greetings: ['Hallo', 'Goeie dag', 'Dumela'], biome: 'Karoo and Kalahari emptiness',
    climate: { temp: { summer: 34, winter: 20 }, rain: { summer: 0.7, winter: 0.25 }, fog: { summer: 0.3, winter: 0.7 }, snow: true },
    economy: ['mining', 'farming', 'tourism'], radio: ['Radio Kalahari', 'Kfm'] },
};
export const PROVINCE_ORDER = Object.keys(PROVINCES);
// Nearest named place decides the province (the map is a compressed set of town clusters).
export function provinceAt(x, z, places) {
  let best = null, bd = Infinity;
  for (const p of Object.values(places || {})) {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < bd) { bd = d; best = p; }
  }
  return best?.province || 'Gauteng';
}
// Southern-hemisphere seasons: summer is December-February, winter June-August.
export function seasonOf(month) { const m = ((month % 12) + 12) % 12; return (m >= 11 || m <= 1) ? 'summer' : m <= 4 ? 'autumn' : m <= 7 ? 'winter' : 'spring'; }
// The in-game calendar: 30 in-game days per month, starting in January on day 1.
export function monthOfDay(day) { return Math.floor((Math.max(1, day) - 1) / 30) % 12; }
const blend = (pair, season) => season === 'winter' ? pair.winter : season === 'summer' ? pair.summer : (pair.summer + pair.winter) / 2;
// Weather weights for the auto-roll: region + season baseline, then the existing time-of-day
// shaping (morning mist, afternoon thunderheads) so the feel of a Highveld day is unchanged.
export function weatherWeights(province, month, hour) {
  const c = (PROVINCES[province] || PROVINCES.Gauteng).climate;
  const season = seasonOf(month);
  const w = { sunny: 34, cloudy: 20, rain: 16 * blend(c.rain, season), fog: 8 * blend(c.fog, season) };
  if (hour >= 5 && hour <= 8.5) { w.fog += 26; w.sunny -= 6; }
  if (hour >= 13 && hour < 18) { w.rain += 16; w.cloudy += 10; w.sunny -= 10; }
  if (hour >= 10 && hour < 13) { w.cloudy += 6; }
  return w;
}
export function temperatureFor(province, kind, month) {
  const c = (PROVINCES[province] || PROVINCES.Gauteng).climate;
  const base = seasonOf(month) === 'winter' ? c.temp.winter : c.temp.summer;
  return Math.round(base + ({ rain: -4, fog: -6, cloudy: -2, sunny: 1 }[kind] || 0));
}
export function greetingFor(province, seed = 0) {
  const p = PROVINCES[province];
  if (!p || !p.greetings.length) return 'Howzit';
  return p.greetings[Math.abs(seed) % p.greetings.length];
}
