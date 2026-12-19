// Floating origin: keep rendered geometry near (0,0,0) to avoid Float32 jitter at country scale.
// Game/logic coordinates stay absolute (Float64 on the CPU); only the render group is shifted.
export const ORIGIN_THRESHOLD = 40000; // game units; dormant until the map is very large

export function shouldShift(px, pz, threshold = ORIGIN_THRESHOLD) {
  return Math.abs(px) > threshold || Math.abs(pz) > threshold;
}
export function newOrigin(px, pz) {
  return { x: Math.round(px / 1000) * 1000, z: Math.round(pz / 1000) * 1000 };
}
export function shiftDelta(oldOrigin, newOriginValue) {
  return { x: newOriginValue.x - oldOrigin.x, z: newOriginValue.z - oldOrigin.z };
}
// Convert an absolute logic position into render-space after the origin shift.
export function toRender(x, z, origin) { return { x: x - origin.x, z: z - origin.z }; }
