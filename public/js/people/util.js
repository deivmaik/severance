// Small maths shared by the body builders. No three.js in here.

export const clamp = (x, lo = 0, hi = 1) => (x < lo ? lo : x > hi ? hi : x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const bell = (x, centre, width) => { const d = (x - centre) / width; return Math.exp(-d * d); };
export const rad = (deg) => (deg * Math.PI) / 180;

/** A repeatable random source: the same seed always gives the same person. */
export function random(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  let a = (h ^ (h >>> 13)) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next(); next();
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    chance: (p) => next() < p,
    pick: (list) => list[Math.floor(next() * list.length)],
    /** entries: [[value, weight], ...] */
    weighted(entries) {
      let r = next() * entries.reduce((s, e) => s + e[1], 0);
      for (const [v, w] of entries) { r -= w; if (r <= 0) return v; }
      return entries[entries.length - 1][0];
    },
  };
}

const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Smooth value noise in -1..1. */
export function noise(x, y = 0, z = 0) {
  const xi = Math.floor(x); const yi = Math.floor(y); const zi = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t);
  const u = f(x - xi); const v = f(y - yi); const w = f(z - zi);
  const row = (j, k) => lerp(hash3(xi, yi + j, zi + k), hash3(xi + 1, yi + j, zi + k), u);
  return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w) * 2 - 1;
}

/** Noise for a ring: angle `a` wraps round without a seam. `f` is how busy it is. */
export const ringNoise = (a, f, y, z) => noise(Math.cos(a) * f + 7.3, Math.sin(a) * f + z * 1.7, y + z);

/** Smooth curve through [t, value] keys that never overshoots between them. */
export function curve(keys) {
  const n = keys.length;
  const t = keys.map((k) => k[0]);
  const y = keys.map((k) => k[1]);
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (t[i + 1] - t[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  return (x) => {
    if (x <= t[0]) return y[0];
    if (x >= t[n - 1]) return y[n - 1];
    let i = 0;
    while (x > t[i + 1]) i++;
    const h = t[i + 1] - t[i];
    const s = (x - t[i]) / h;
    const s2 = s * s; const s3 = s2 * s;
    return y[i] * (2 * s3 - 3 * s2 + 1) + m[i] * h * (s3 - 2 * s2 + s) + y[i + 1] * (3 * s2 - 2 * s3) + m[i + 1] * h * (s3 - s2);
  };
}

/** n + 1 values from a hand-placed list of ring positions, so the light version keeps the same shape. */
export function resample(list, n) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = (i / n) * (list.length - 1);
    const k = Math.min(list.length - 2, Math.floor(f));
    return lerp(list[k], list[k + 1], f - k);
  });
}
