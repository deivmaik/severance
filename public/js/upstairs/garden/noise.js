// Chance that comes out the same every time, and smooth noise for shapes. No three.js in here.

/** A stream of numbers in [0, 1). The same seed gives the same garden. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lattice(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
}
const ease = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

/** Smooth noise in space, -1..1, about one bump per unit. */
export function noise(x, y, z = 0) {
  const ix = Math.floor(x); const iy = Math.floor(y); const iz = Math.floor(z);
  const u = ease(x - ix); const v = ease(y - iy); const w = ease(z - iz);
  const sheet = (k) => mix(
    mix(lattice(ix, iy, k), lattice(ix + 1, iy, k), u),
    mix(lattice(ix, iy + 1, k), lattice(ix + 1, iy + 1, k), u), v);
  return mix(sheet(iz), sheet(iz + 1), w);
}

export const lerp = mix;
export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const smooth = (a, b, v) => ease(clamp((v - a) / (b - a)));
