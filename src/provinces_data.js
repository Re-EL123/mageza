// Per-province road character, infrastructure and landmarks, distilled from the
// December 2026 provincial dossier. Surface mixes, condition scores and pothole
// densities are TUNING DEFAULTS (game values), not survey results.
// Sources for the national figures: PMG briefing on SANRAL's 2026/27 APP,
// SAnews (Oct 2025) and TimesLIVE (12 Dec 2026).

export const NATIONAL_NETWORK = {
  sanralKm: 27478,
  tollSharePercent: 13,
  concessionKm: 1288,
  pastDesignLifePercent: 80, // most of the network is past its 20-year design life
  freightNote: 'most surface freight moves by road; coal and iron ore by dedicated rail',
};

export const NATIONAL_ROUTES = [
  { id: 'N1', path: 'Cape Town - Bloemfontein - Johannesburg - Pretoria - Polokwane - Beitbridge', tolled: true },
  { id: 'N2', path: 'Cape Town - Garden Route - Gqeberha - East London - Mthatha - Durban - Richards Bay', tolled: true },
  { id: 'N3', path: 'Durban - Pietermaritzburg - Van Reenen - Johannesburg', tolled: true },
  { id: 'N4', path: 'Pretoria - Mbombela - Komatipoort - Maputo; Pretoria - Rustenburg - Zeerust', tolled: true },
  { id: 'N7', path: 'Cape Town - Clanwilliam - Springbok - Namibia', tolled: false },
  { id: 'N12', path: 'Johannesburg - Klerksdorp - Kimberley - Beaufort West - George', tolled: false },
  { id: 'N14', path: 'Pretoria - Krugersdorp - Kuruman - Upington', tolled: false },
  { id: 'N10', path: 'Gqeberha - Colesberg - Upington - Namibia', tolled: false },
  { id: 'N6', path: 'East London - Queenstown - Bloemfontein', tolled: false },
  { id: 'N8', path: 'Bloemfontein - Maseru - Kimberley', tolled: false },
  { id: 'N17', path: 'Johannesburg - Springs - Ermelo - Oshoek', tolled: false },
];

export const PROVINCES = {
  GP: { name: 'Gauteng', capital: 'Johannesburg', elevation: [1300, 1800], condition: 0.65, potholes: 'medium',
    surface: { asphalt: 0.78, concrete: 0.08, gravel: 0.12, dirt: 0.02 },
    national: ['N1', 'N3', 'N4', 'N12', 'N14'], regional: ['R21', 'R24', 'R59', 'R101', 'R511'],
    character: 'densest freeway network, many interchanges, heavy taxi traffic, patched local roads',
    hazards: ['taxi stops on shoulders', 'pedestrians crossing freeways', 'stolen cables and dark lights', 'thunderstorm flooding'],
    landmarks: ['Hillbrow Tower', 'Ponte City', 'Orlando Towers', 'FNB Stadium', 'Union Buildings'] },
  KZN: { name: 'KwaZulu-Natal', capital: 'Pietermaritzburg', elevation: [0, 3450], condition: 0.6, potholes: 'medium_high',
    surface: { asphalt: 0.72, concrete: 0.05, gravel: 0.20, dirt: 0.03 },
    national: ['N2', 'N3'], regional: ['R102', 'R103', 'R74', 'R33'],
    character: 'N3 climbs from Durban through Pietermaritzburg and over Van Reenen; busy coastal N2; steep rural roads',
    hazards: ['fog on the escarpment', 'heavy freight on the N3', 'flash floods on low bridges', 'pedestrians on township arterials'],
    landmarks: ['Moses Mabhida Stadium', 'uShaka Marine World', 'Juma Masjid', 'Pietermaritzburg City Hall'] },
  WC: { name: 'Western Cape', capital: 'Cape Town', elevation: [0, 2000], condition: 0.75, potholes: 'low_medium',
    surface: { asphalt: 0.82, concrete: 0.04, gravel: 0.12, dirt: 0.02 },
    national: ['N1', 'N2', 'N7', 'N12'], regional: ['R27', 'R44', 'R301', 'R62'],
    character: 'mountain passes, scenic coastal roads, well surfaced but congested near Cape Town',
    hazards: ['crosswinds on the N1 and N7', 'rockfalls on passes', 'mountain fog', 'Cape Flats taxi congestion'],
    landmarks: ['Table Mountain', 'Cape Point', 'Castle of Good Hope', 'Bo-Kaap'] },
  EC: { name: 'Eastern Cape', capital: 'Bhisho', elevation: [0, 3000], condition: 0.5, potholes: 'high',
    surface: { asphalt: 0.62, concrete: 0.02, gravel: 0.30, dirt: 0.06 },
    national: ['N2', 'N6', 'N9', 'N10'], regional: ['R61', 'R56', 'R72'],
    character: 'long rural stretches, livestock on roads, winding coastal sections, variable surface quality',
    hazards: ['cattle and goats on road', 'pedestrians on shoulders', 'flooded low-water crossings', 'steep winding sections'],
    landmarks: ['Hole in the Wall', 'Addo Elephant Park', 'Mandela museum, Qunu'] },
  FS: { name: 'Free State', capital: 'Bloemfontein', elevation: [1100, 3000], condition: 0.55, potholes: 'medium_high',
    surface: { asphalt: 0.70, concrete: 0.02, gravel: 0.25, dirt: 0.03 },
    national: ['N1', 'N3', 'N5', 'N6', 'N8'], regional: ['R26', 'R30', 'R57'],
    character: 'very long straight roads, heavy freight on the N1 and N3, few big towns',
    hazards: ['freight trucks', 'stray livestock', 'fatigue on long straights', 'wind'],
    landmarks: ['Golden Gate Highlands', 'Clarens', 'Naval Hill', 'Vredefort Dome'] },
  NC: { name: 'Northern Cape', capital: 'Kimberley', elevation: [0, 1800], condition: 0.55, potholes: 'medium',
    surface: { asphalt: 0.55, concrete: 0.01, gravel: 0.38, dirt: 0.06 },
    national: ['N7', 'N8', 'N10', 'N12', 'N14'], regional: ['R27', 'R31'],
    character: 'very long straights, fuel stops far apart, small towns, gravel farm roads',
    hazards: ['fuel range limits', 'extreme heat', 'wildlife on roads at night', 'dust on gravel'],
    landmarks: ['Kimberley Big Hole', 'Augrabies Falls', 'Kgalagadi'] },
  NW: { name: 'North West', capital: 'Mahikeng', elevation: [1000, 1700], condition: 0.55, potholes: 'medium_high',
    surface: { asphalt: 0.66, concrete: 0.02, gravel: 0.28, dirt: 0.04 },
    national: ['N4', 'N12', 'N14', 'N18'], regional: ['R30', 'R49', 'R53'],
    character: 'mine-shift commuter flows, heavy trucks to Botswana, patched provincial roads',
    hazards: ['mine-shift traffic peaks', 'heavy truck traffic', 'livestock'],
    landmarks: ['Pilanesberg', 'Sun City', 'Madikwe'] },
  LP: { name: 'Limpopo', capital: 'Polokwane', elevation: [300, 2000], condition: 0.5, potholes: 'high',
    surface: { asphalt: 0.62, concrete: 0.02, gravel: 0.30, dirt: 0.06 },
    national: ['N1', 'N11'], regional: ['R71', 'R101', 'R81'],
    character: 'N1 freight corridor to Zimbabwe, rural villages with roadside pedestrians and livestock',
    hazards: ['truck queues near Beitbridge', 'pedestrians and livestock', 'flooded low-water bridges in summer'],
    landmarks: ['Mapungubwe', 'Sagole baobab', 'ZCC Moria', 'Soutpansberg'] },
  MP: { name: 'Mpumalanga', capital: 'Mbombela', elevation: [100, 2300], condition: 0.5, potholes: 'high',
    surface: { asphalt: 0.68, concrete: 0.03, gravel: 0.25, dirt: 0.04 },
    national: ['N4', 'N12', 'N17', 'N11'], regional: ['R36', 'R37', 'R40', 'R532'],
    character: 'N4 corridor to Maputo, steep escarpment passes, heavy coal-truck traffic',
    hazards: ['coal-truck damage to road edges', 'fog on passes', 'steep switchbacks', 'wildlife near Kruger'],
    landmarks: ['Blyde River Canyon', 'God\u2019s Window', 'Pilgrim\u2019s Rest', 'Kruger National Park'] },
};

export const PROVINCE_IDS = Object.keys(PROVINCES);
export function provinceRoad(prov) { return PROVINCES[prov] || PROVINCES.GP; }

// Pothole density as a starting tunable (potholes per 100 m), not a survey.
export const POTHOLE_DENSITY = { low: 0.02, low_medium: 0.05, medium: 0.09, medium_high: 0.14, high: 0.2 };

// Signature crossings and passes named in the dossier (positions still to be placed).
export const SIGNATURE_CROSSINGS = [
  { name: 'Nelson Mandela Bridge', province: 'GP', type: 'cable-stayed', note: 'over the Newtown rail yards' },
  { name: 'Bloukrans Bridge', province: 'WC', type: 'concrete arch', note: 'N2 Garden Route gorge' },
  { name: 'Storms River Bridge', province: 'EC', type: 'gorge bridge', note: 'Tsitsikamma' },
  { name: 'Msikaba Bridge', province: 'EC', type: 'cable-stayed', lengthM: 580, gorgeDepthM: 195, status: 'under construction' },
  { name: 'Mtentu Bridge', province: 'EC', type: 'cable-stayed', status: 'under construction' },
  { name: 'Beitbridge', province: 'LP', type: 'border bridge', note: 'Limpopo River, N1 to Zimbabwe' },
];

export const PASSES = [
  { name: 'Van Reenen\u2019s Pass', route: 'N3', province: 'KZN', note: 'steep, fog and snow risk' },
  { name: 'Sani Pass', route: 'gravel', province: 'KZN', surface: 'gravel', note: '4x4 only, into Lesotho' },
  { name: 'Huguenot Tunnel', route: 'N1', province: 'WC' },
  { name: 'Hex River Pass', route: 'N1', province: 'WC' },
  { name: 'Sir Lowry\u2019s Pass', route: 'N2', province: 'WC' },
  { name: 'Du Toit\u2019s Kloof', route: 'R301', province: 'WC' },
  { name: 'Chapman\u2019s Peak Drive', route: 'Cape Peninsula', province: 'WC', toll: true },
  { name: 'Meiringspoort', route: 'N12', province: 'WC', note: 'Swartberg with many river crossings' },
  { name: 'Swartberg Pass', route: 'R328', province: 'WC', surface: 'gravel' },
  { name: 'Abel Erasmus Pass', route: 'R36', province: 'MP' },
  { name: 'Long Tom Pass', route: 'R37', province: 'MP' },
];

export const BORDER_POSTS = [
  { name: 'Beitbridge', province: 'LP', country: 'Zimbabwe' },
  { name: 'Lebombo', province: 'MP', country: 'Mozambique' },
  { name: 'Oshoek', province: 'MP', country: 'Eswatini' },
  { name: 'Maseru Bridge', province: 'FS', country: 'Lesotho' },
  { name: 'Kopfontein', province: 'NW', country: 'Botswana' },
  { name: 'Skilpadshek', province: 'NW', country: 'Botswana' },
  { name: 'Vioolsdrif', province: 'NC', country: 'Namibia' },
  { name: 'Nakop', province: 'NC', country: 'Namibia' },
];
