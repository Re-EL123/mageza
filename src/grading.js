// Time-of-day colour grading: one palette drives sky, fog, sun, hemisphere light, ground tint
// and exposure so the world reads as one photograph (the cohesion Slow Roads gets from art direction).
export const GRADE_KEYS = [
  { h: 0,  sun: 0x3a4a7a, sky: 0x1b2440, ground: 0x0d1220, tint: 0x8fa3c4, exp: 0.78 },
  { h: 5,  sun: 0xff8a5c, sky: 0x46587f, ground: 0x2a2018, tint: 0xb59a8c, exp: 0.86 },
  { h: 7,  sun: 0xffb36b, sky: 0xe4a878, ground: 0x6b5136, tint: 0xffd0a0, exp: 1.02 },
  { h: 10, sun: 0xfff3d6, sky: 0xa8cbe8, ground: 0x7a6a4e, tint: 0xfff8e8, exp: 1.06 },
  { h: 15, sun: 0xfff0c8, sky: 0x9fc6e6, ground: 0x74664a, tint: 0xfff4dc, exp: 1.04 },
  { h: 18, sun: 0xff8c42, sky: 0xe89060, ground: 0x5a3c2a, tint: 0xffb784, exp: 0.96 },
  { h: 20, sun: 0x6a72b8, sky: 0x2f3a63, ground: 0x161a2a, tint: 0x9aa6c8, exp: 0.82 },
  { h: 24, sun: 0x3a4a7a, sky: 0x1b2440, ground: 0x0d1220, tint: 0x8fa3c4, exp: 0.78 },
];
export function gradeAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  let a = GRADE_KEYS[0], b = GRADE_KEYS[GRADE_KEYS.length - 1];
  for (let i = 1; i < GRADE_KEYS.length; i++) { if (h < GRADE_KEYS[i].h) { a = GRADE_KEYS[i - 1]; b = GRADE_KEYS[i]; break; } }
  const t = Math.max(0, Math.min(1, (h - a.h) / Math.max(0.001, b.h - a.h)));
  const mix = (x, y) => Math.round(x + (y - x) * t);
  const c = (x, y) => (mix((x >> 16) & 255, (y >> 16) & 255) << 16) | (mix((x >> 8) & 255, (y >> 8) & 255) << 8) | mix(x & 255, y & 255);
  return { sun: c(a.sun, b.sun), sky: c(a.sky, b.sky), ground: c(a.ground, b.ground), tint: c(a.tint, b.tint), exp: a.exp + (b.exp - a.exp) * t };
}
// Weather desaturates and cools the grade.
export function gradedExposure(grade, { rain = 0, fog = 0, cloud = 0 } = {}) {
  return Math.max(0.6, grade.exp * (1 - rain * 0.18 - fog * 0.12 - cloud * 0.06));
}
