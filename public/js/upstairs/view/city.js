// The city: where every tower stands and what it looks like. Places are given as seen from the middle of the hall:
// azimuth in degrees (0 is north, right is positive) and distance in metres. Heights are metres above our floor.
import { HALL } from '../plan.js';
import { CITY_SUN } from './light.js';
import { Mass, KIND } from './loft.js';

const FOOT = -120; // below the clouds
const rad = (deg) => (deg * Math.PI) / 180;
const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const WHITE = [0.84, 0.82, 0.78];
const PEARL = [0.76, 0.745, 0.72];
const BRONZE = [0.62, 0.4, 0.235];
const LEAVES = [[0.062, 0.108, 0.03], [0.084, 0.122, 0.034], [0.046, 0.09, 0.034], [0.1, 0.116, 0.036]];
// look: glass, fin, slab, kind
const glassy = { tint: WHITE, look: [0.96, 0.05, 0.13, KIND.wall] };
const ribbed = { tint: WHITE, look: [0.95, 0.2, 0.045, KIND.wall] };
const calm = { tint: PEARL, look: [0.93, 0.27, 0.06, KIND.wall] };
const bronzed = { tint: [0.5, 0.35, 0.23], look: [0.94, 0.2, 0.05, KIND.wall] };
const plain = { tint: WHITE };
const paving = { tint: [0.72, 0.68, 0.62] };
const metal = { tint: BRONZE, look: [0, 0, 0, KIND.metal] };
const water = { look: [0, 0, 0, KIND.water] };
const bark = { tint: [0.2, 0.15, 0.11] };
const lawn = { tint: [0.075, 0.12, 0.035], look: [0, 0, 0, KIND.leaf] };

export function buildCity() {
  const mass = new Mass();
  const towers = []; // { x, z, r, top, tip } for the shadows on the clouds and the lamps on the roofs
  let seed = 5;
  const chance = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const place = (az, d) => ({ x: HALL.x + Math.sin(rad(az)) * d, z: HALL.z - Math.cos(rad(az)) * d });
  const note = (x, z, r, top, tip = { x, y: top + 0.8, z }) => towers.push({ x, z, r, top, tip });
  const bush = (x, y, z, r) => mass.crown(x, y + r * 0.45, z, r, chance() * 9, LEAVES[Math.floor(chance() * LEAVES.length)], 0.8, r < 1.7);
  /** A trunk and a wide flat crown, or two when it is large. */
  const tree = (x, y, z, r) => {
    const h = r * (1 + chance() * 0.5);
    mass.loft({ rows: 1, cols: 4, style: bark, top: false, at: (t) => ({ x, z, y: y + h * t, a: 0.09 * r, b: 0.09 * r, n: 2 }) });
    const tint = LEAVES[Math.floor(chance() * LEAVES.length)];
    mass.crown(x, y + h + r * 0.35, z, r, chance() * 9, tint, 0.58);
    if (r > 2.2) mass.crown(x + r * 0.55, y + h - r * 0.1, z + r * 0.3, r * 0.62, chance() * 9, tint, 0.6);
  };

  /** Shadow of round bodies on each other: circles(y) -> [{ x, z, r }] for every vertex since \`from\`. */
  function shadeSince(from, circles, reach = 60) {
    for (let v = from; v < mass.count; v++) {
      const [x, y, z] = [mass.pos[v * 3], mass.pos[v * 3 + 1], mass.pos[v * 3 + 2]];
      let sun = 1;
      for (let s = 2; s < reach && sun > 0.02; s += 2.5) {
        for (const c of circles(y + CITY_SUN[1] * s)) {
          const d = Math.hypot(x + CITY_SUN[0] * s - c.x, z + CITY_SUN[2] * s - c.z) / c.r;
          sun = Math.min(sun, ease(0.62, 1.12, d));
        }
      }
      mass.shade[v * 2] *= sun;
    }
  }

  // ------------------------------------------------------------ the two you remember

  /** A blade of glass that opens around a perfect circle, like the opening in our own roof stood on its edge. */
  function needle(az, d, { y, r, top, turn = 0 }) {
    const { x, z } = place(az, d);
    const a = rad(az) + turn; // the blade's wide side looks at us
    const across = [Math.cos(a), Math.sin(a)];
    const deep = [-Math.sin(a), Math.cos(a)];
    const at = (u, h, w) => [x + across[0] * u + deep[0] * w, h, z + across[1] * u + deep[1] * w];
    const cols = 32;
    // Both wings run into the outer edge of the ring at the same slope, so that the whole outline is one line.
    const rim = r + 2.2;
    const wide = rim * Math.cos(0.45);
    const wing = (from, slim_, thick, rows, side) => {
      const long = Math.abs(y + side * rim * Math.sin(0.45) - from);
      const power = (Math.tan(0.45) * long) / (wide - slim_);
      mass.grid(cols, rows, (i, j) => {
        const t = side > 0 ? 1 - j / rows : j / rows; // t = 1 where it meets the ring
        const k = (i / cols) * Math.PI * 2;
        const u = Math.cos(k) * (slim_ + (wide - slim_) * t ** power);
        return at(u, mix(from, y + side * Math.sqrt(rim * rim - u * u), t), Math.sin(k) * Math.abs(Math.sin(k)) ** 0.25 * thick(t));
      }, (i, j, p) => [(i / cols) * 72, p[1] / 8.4], ribbed);
    };
    wing(FOOT, 8, (t) => mix(6.5, 5.2, t), 26, -1);
    wing(top, 0.2, (t) => 0.2 + 5 * t ** 0.7, 22, 1);
    // The ring: white outside, bronze inside, where the light runs round.
    const steps = 80;
    const line = Array.from({ length: steps + 1 }, (_, k) => { const g = (k / steps) * Math.PI * 2 - Math.PI / 2; return at(Math.cos(g) * r, y + Math.sin(g) * r, 0); });
    mass.beam(line, () => [2.4, 7.2], { cols: 12, up: [deep[0], 0, deep[1]], n: 3.2, style: (i) => (i > 3 && i < 9 ? metal : plain) });
    for (const u of [-11, -6.5, -2.5, 2, 6, 11.5]) {
      const p = at(u, y - Math.sqrt(r * r - u * u) + 2.2, (chance() - 0.5) * 5);
      bush(p[0], p[1], p[2], 2.3 + chance() * 1.5);
    }
    note(x, z, 12, top - 20, { x, y: top + 0.5, z });
  }

  /** Three slim towers that wind round each other, with gardens hung in the space between them. */
  function braid(az, d, tips) {
    const { x, z } = place(az, d);
    const turnAt = (y) => (y - FOOT) * 0.0235 + 0.2;
    const spread = (y) => mix(9.2, 6, ease(10, 105, y));
    const strand = (k, y) => {
      const a = turnAt(y) + (k * Math.PI * 2) / 3;
      const t = (y - FOOT) / (tips[k] - FOOT);
      const body = 6.7 * (1 - 0.56 * ease(0.55, 1, t)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.93) / 0.07) ** 2)); // round at the very top
      return { x: x + Math.cos(a) * spread(y), z: z + Math.sin(a) * spread(y), r: t > 1 ? 0.01 : Math.max(0.05, body) };
    };
    const from = mass.count;
    tips.forEach((tip, k) => {
      mass.loft({
        rows: 52, cols: 18, bay: 1.7, style: k === 1 ? bronzed : ribbed,
        at: (t) => { const y = mix(FOOT, tip, t ** 0.9); const s = strand(k, y); return { y, x: s.x, z: s.z, a: s.r, b: s.r * 0.86, n: 2.3, turn: turnAt(y) + (k * Math.PI * 2) / 3 }; },
        open: (p) => { const s = strand(k, p[1]); return 0.62 + 0.38 * Math.max(-1, Math.min(1, ((p[0] - s.x) * (s.x - x) + (p[2] - s.z) * (s.z - z)) / (s.r * spread(p[1])))); },
      });
      note(strand(k, 0).x, strand(k, 0).z, 7, tip - 8, { x: strand(k, tip).x, y: tip + 0.6, z: strand(k, tip).z });
    });
    for (const y of [-6, 24, 52]) {
      mass.plate({ x, z, y, a: spread(y) - 0.5, b: spread(y) - 0.5, thick: 1.2, cols: 28, style: plain, roof: lawn, under: metal });
      for (let i = 0; i < 6; i++) { const g = chance() * 6.3; const q = 1 + chance() * (spread(y) - 3); bush(x + Math.cos(g) * q, y, z + Math.sin(g) * q, 1.7 + chance() * 1.5); }
    }
    shadeSince(from, (y) => tips.map((_, k) => strand(k, y)));
  }

  // ------------------------------------------------------------ near neighbours

  /** Floor over floor of rounded terraces, every one a little different, with trees on their widest corners. */
  function terraces(az, d, { top, a, b, sway, phase, turn }) {
    const { x, z } = place(az, d);
    const edge = (y) => ({ a: a + Math.sin(y * 0.105 + phase) * sway, b: b + Math.cos(y * 0.083 + phase * 2) * sway, turn: turn + Math.sin(y * 0.03 + phase) * 0.35, n: 2.5 });
    mass.loft({ rows: 14, cols: 28, bay: 1.5, style: { tint: [0.6, 0.45, 0.31], look: [0.95, 0.12, 0.06, KIND.wall] }, open: () => [0.4, 0.55], at: (t) => { const y = mix(FOOT, top - 1, t); const e = edge(y); return { y, x, z, a: e.a - 3, b: e.b - 3, n: 2.5, turn: e.turn }; } });
    for (let y = top; y > -66; y -= 4.2) {
      const e = edge(y);
      mass.plate({ x, z, y, ...e, thick: 0.8, cols: 32, style: plain, roof: y === top ? lawn : paving, under: paving });
      const many = y === top ? 8 : chance() < 0.4 ? 3 : 2;
      for (let i = 0; i < many; i++) {
        const g = chance() * Math.PI * 2;
        const k = y === top ? 0.25 + chance() * 0.6 : 1 - 1.5 / Math.max(e.a, e.b);
        const u = Math.cos(g) * e.a * k;
        const w = Math.sin(g) * e.b * k;
        (y === top ? tree : bush)(x + u * Math.cos(e.turn) - w * Math.sin(e.turn), y, z + u * Math.sin(e.turn) + w * Math.cos(e.turn), y === top ? 1.6 + chance() * 1.4 : 0.9 + chance() * 0.7);
      }
    }
    note(x, z, a, top);
  }

  /** A lens-shaped tower whose roof is one long sweep, planted from end to end. */
  function sail(az, d, { top, a, b, turn = 0, rise = 14, style = ribbed }) {
    const { x, z } = place(az, d);
    const face = turn + rad(az);
    const sweep = (u) => { const k = u / a; return rise * (0.5 * k + 0.42 * k * k); };
    const along = (px, pz) => px * Math.cos(face) + pz * Math.sin(face);
    mass.loft({ rows: 2, cols: 44, bay: 1.25, style, roof: lawn, at: (t) => ({ x, z, y: mix(FOOT, top, t), a, b, n: 1.75, turn: face }), lean: (px, pz, t) => (t === 1 ? sweep(along(px, pz)) : 0) });
    // A thin white rim keeps the garden in.
    const rim = Array.from({ length: 45 }, (_, i) => {
      const k = (i / 44) * Math.PI * 2;
      const r = (Math.abs(Math.cos(k)) ** 1.75 + Math.abs(Math.sin(k)) ** 1.75) ** (-1 / 1.75);
      const [u, w] = [a * r * Math.cos(k), b * r * Math.sin(k)];
      return [x + u * Math.cos(face) - w * Math.sin(face), top + sweep(u) + 0.2, z + u * Math.sin(face) + w * Math.cos(face)];
    });
    mass.beam(rim, () => [0.45, 0.8], { cols: 4, style: plain });
    for (let i = 0; i < 9; i++) {
      const u = a * (-0.78 + i * 0.19 + chance() * 0.08);
      const w = (chance() - 0.5) * b * 1.1 * (1 - (u / a) ** 2);
      tree(x + u * Math.cos(face) - w * Math.sin(face), top + sweep(u) - 0.4, z + u * Math.sin(face) + w * Math.cos(face), 1.5 + chance() * 1.2);
    }
    note(x, z, a * 0.7, top);
  }

  /** A roof garden just above the clouds. You only find it when you step up to the glass and look down. */
  function island(az, d, y) {
    const { x, z } = place(az, d);
    const turn = 0.3;
    const spot = (u, w) => [x + u * Math.cos(turn) - w * Math.sin(turn), z + u * Math.sin(turn) + w * Math.cos(turn)];
    mass.loft({ rows: 2, cols: 48, bay: 1.3, style: glassy, open: () => [0.62, 0.7], at: (t) => ({ x, z, y: mix(FOOT, y - 1, t), a: 24.6, b: 15.6, n: 2, turn }) });
    for (let h = y - 4.2; h > -60; h -= 4.2) mass.plate({ x, z, y: h, a: 26, b: 17, turn, thick: 0.55, cols: 48, style: plain });
    mass.plate({ x, z, y, a: 27, b: 18, turn, thick: 1.1, cols: 64, style: plain, roof: { tint: [0.6, 0.55, 0.47] }, under: metal });
    const bed = (u, w, a, b, style, up) => { const [px, pz] = spot(u, w); mass.plate({ x: px, z: pz, y: y + up, a, b, turn, thick: 0.5, cols: 40, style: plain, roof: style }); };
    bed(-6, 0, 16, 12.5, lawn, 0.3);
    bed(-4, 1, 7.5, 5.2, water, 0.45);
    bed(17, 1, 5.5, 8, lawn, 0.3);
    const [px, pz] = spot(8.2, -5);
    mass.loft({ rows: 1, cols: 24, bay: 1.2, style: bronzed, top: false, at: (t) => ({ x: px, z: pz, y: y + t * 3.6, a: 4, b: 3, n: 2, turn }) });
    mass.plate({ x: px, z: pz, y: y + 4, a: 6, b: 4.8, turn, thick: 0.4, cols: 32, style: plain, under: metal });
    for (const [u, w, r] of [[-18, -3, 2.6], [-15, 5, 2.1], [-14, -7, 2.9], [-9, -9, 2], [-8, 8.6, 2.5], [-1, -9.4, 2.3], [2, 8.6, 1.8], [5.4, 3.5, 1.7], [17, 5, 2.4], [15.6, 0.4, 1.8], [18.6, -3.4, 2.7], [-18.4, 2.4, 1.8]]) { const [tx, tz] = spot(u, w); tree(tx, y + 0.3, tz, r); }
    note(x, z, 25, y);
  }

  // ------------------------------------------------------------ the city behind

  /** One tower of a group: slim, a little narrower at the top, cut at a slant or drawn out to a point. */
  function slim(az, d, { top, a, b, n = 2.4, turn = 0, taper = 0.75, cut = 0, style = calm, point = false, cols = 16 }) {
    const { x, z } = place(az, d);
    mass.loft({
      rows: point ? 9 : 2, cols, bay: 3, style, roof: point ? null : metal, top: !point,
      at: (t) => { const k = point ? 1 - 0.97 * Math.max(0, (t - 0.3) / 0.7) ** 2.3 : mix(1, taper, t * t); return { y: mix(FOOT, top, t), x, z, a: a * k, b: b * k, n, turn: turn + rad(az) }; },
      lean: cut ? (px, pz, t) => (t === 1 ? px * cut : 0) : null,
    });
    note(x, z, (a + b) / 2, top);
    return { x, z };
  }

  /** Two blades that grow from one root and part high up. */
  function fork(az, d, top) {
    const { x, z } = place(az, d);
    const a = rad(az) + 0.35;
    [[1, top], [-1, top - 34]].forEach(([side, tip]) => {
      mass.loft({ rows: 18, cols: 16, bay: 3, style: side > 0 ? ribbed : calm, top: false, at: (t) => {
        const y = mix(FOOT, tip, t);
        const part = 6.5 + 13 * ease(-10, tip, y) - 5 * ease(tip - 60, tip, y);
        const k = 1 - 0.96 * ease(0.35, 1.02, t);
        return { y, x: x + Math.cos(a) * part * side, z: z + Math.sin(a) * part * side, a: 6.8 * k, b: 14 * k, n: 2.1, turn: a };
      } });
    });
    const [u, w] = [Math.cos(a) * 9, Math.sin(a) * 9];
    mass.beam([[x - u, 8, z - w], [x, 8, z], [x + u, 8, z + w]], () => [2.6, 1.8], { cols: 8, style: plain });
    note(x, z, 13, top - 30, { x: x + Math.cos(a) * 14.5, y: top + 0.5, z: z + Math.sin(a) * 14.5 });
  }

  /** A foot bridge between two towers, slightly arched. */
  function bridge(p, q, y, rise = 3) {
    const n = 14;
    mass.beam(Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [mix(p.x, q.x, t), y + 4 * rise * t * (1 - t), mix(p.z, q.z, t)]; }), (t) => [2.1, 1.1 + 1.6 * (2 * t - 1) ** 2], { cols: 8, style: (i) => (i > 3 && i < 8 ? metal : plain) });
  }

  needle(-27, 430, { y: 38, r: 27, top: 150, turn: 0.32 });
  braid(34, 262, [98, 82, 64]);
  terraces(-53, 136, { top: 62, a: 15, b: 11.5, sway: 2.3, phase: 0.6, turn: 0.5 });
  terraces(-66, 158, { top: 26, a: 12, b: 10, sway: 1.9, phase: 2.9, turn: -0.4 });
  bridge(place(-54.5, 141), place(-64.5, 155), 13.4, 1.6);
  sail(58, 172, { top: 42, a: 17, b: 8, turn: 0.35, rise: 26 });
  sail(68, 205, { top: 78, a: 15, b: 7.5, turn: 0.1, rise: -24, style: bronzed });
  const from = mass.idx.length;
  island(-7.5, 106, -11);
  const below = mass.idx.splice(from);
  fork(17.5, 1040, 176);

  const near = mass.idx.length;
  // A row like organ pipes on the left, behind the needle's shoulder.
  for (let i = 0; i < 8; i++) { const t = i / 7; slim(-46 + t * 11.5, 660 + Math.sin(t * 3.1) * 70, { top: 26 + 92 * Math.sin(0.35 + t * 2.1) ** 2, a: 10.5, b: 10.5, n: 2, taper: 0.9, cut: 0.7, style: i % 3 === 1 ? bronzed : ribbed }); }
  // Buds on the right, close together, the middle three tied by bridges.
  const line = [];
  for (const [az, d, top, a] of [[40.5, 800, 72, 12], [42.8, 760, 118, 14], [46.4, 830, 178, 16], [49, 780, 136, 14], [52.6, 850, 88, 13], [54.4, 900, 60, 12]]) line.push(slim(az, d, { top, a, b: 8.5, n: 2, turn: 0.5, point: true, style: line.length % 3 === 1 ? bronzed : ribbed }));
  bridge(line[1], line[2], 22, 2);
  bridge(line[2], line[3], 22, 2);
  // Far groups, simpler and paler with every step back: a crowd around one tall tower each. Low in the north, behind the screens.
  for (const [az, d, many, tall, wide] of [[-67, 1250, 6, 150, 9], [-41, 1700, 7, 190, 8], [-17, 1500, 6, 105, 6], [-5, 2500, 6, 60, 7], [7, 2250, 5, 78, 5], [27, 1750, 7, 170, 7], [50, 1900, 6, 150, 8], [69, 1300, 6, 170, 8]]) {
    const pointed = chance() < 0.5;
    for (let i = 0; i < many; i++) {
      const off = ((i + 0.5) / many - 0.5) * 2; // -1..1 across the group
      const size = 0.8 + chance() * 0.4;
      slim(az + off * wide * 0.42 + (chance() - 0.5) * 1.2, d * (0.88 + chance() * 0.26), {
        top: 6 + tall * Math.exp(-((off * 1.5) ** 2)) * (0.7 + chance() * 0.4), a: 17 * size, b: 12 * size, n: pointed ? 2 : 3.2, turn: chance(), taper: 0.7,
        cut: pointed || chance() < 0.5 ? 0 : 0.7, point: pointed && Math.abs(off) < 0.6, style: chance() < 0.2 ? bronzed : calm, cols: 10,
      });
    }
  }

  mass.idx.push(...below);
  /** near: how much of the index the near towers take. After them comes what no floor inside ever mirrors: pale far towers, and the island below us. */
  return { geometry: mass.geometry(), near, towers };
}
