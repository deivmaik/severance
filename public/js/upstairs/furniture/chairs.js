// Two chairs from one idea: a single thin petal of walnut that starts under the seat and rises around the person, lined
// with cognac leather in narrow channels, on a bronze star. The desk chair stands upright, the lounge chair lies back.
// Both face +z. The desk chair fits the seated pose of everybody downstairs: cushion top at 0.46, back at -0.2.
import { softBox, turned, deform } from '../../world/geo.js';
import { sheet, open, upholstery, range, mix, smooth } from './shapes.js';

const TAU = Math.PI * 2;

export const DESK_CHAIR = { half: 0.315, back: 0.285, front: 0.255, seat: 0.372, bowl: 0.055, arm: 0.215, rise: 0.6, lean: 0.17, flare: 0.05, cushion: { w: 0.5, d: 0.47, t: 0.082, top: 0.462, z: 0.012 }, channels: 17, legs: 5, leg: 0.32, hub: 0.115 };
export const LOUNGE_CHAIR = { half: 0.41, back: 0.36, front: 0.36, seat: 0.262, bowl: 0.075, arm: 0.2, rise: 0.57, lean: 0.44, flare: 0.1, cushion: { w: 0.66, d: 0.64, t: 0.125, top: 0.408, z: 0.03 }, channels: 19, legs: 4, leg: 0.36, hub: 0.1 };

/** Point of the petal: a runs round (0 is the front, 0.5 the back), q outwards from the middle and then up the wall. */
function petal(c) {
  const wall = (a) => { const t = Math.abs(a - 0.5) * 2; return c.arm * smooth(0.88, 0.62, t) * mix(1, 0.78, smooth(0.5, 0.8, t)) + (c.rise - c.arm) * smooth(0.52, 0.02, t) ** 1.15; };
  const at = (a, q) => {
    const phi = a * TAU;
    const s = Math.sin(phi); const k = Math.cos(phi);
    const round = (v) => Math.sign(v) * Math.abs(v) ** 0.8;
    const turn = (Math.min(1, Math.max(0, (q - 0.66) / 0.34)) * Math.PI) / 2;
    const up = Math.max(0, q - 1);
    const h = wall(a);
    const open = smooth(0.0, 0.09, h); // at the front the shell only rolls over the edge of the seat
    const tall = up * h;
    const out = Math.min(q, 0.66) + 0.34 * Math.sin(turn);
    const lean = tall * (c.lean * Math.max(0, -k) + c.flare * Math.abs(s));
    const y = c.seat + 0.012 * Math.min(1, q) ** 2 + c.bowl * (1 - Math.cos(turn)) * mix(-0.35, 1, open) + tall;
    return [round(s) * (c.half * out) + s * lean, y, round(k) * ((k > 0 ? c.front : c.back) * out) + k * lean];
  };
  return { at, wall };
}

const shift = (fn, d, eps = 1e-3) => (u, v) => { // moves a skin along its own normal
  const p = fn(u, v);
  const a = fn(u + eps, v); const b = fn(u - eps, v); const c = fn(u, v + eps); const e = fn(u, v - eps);
  const du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; const dv = [c[0] - e[0], c[1] - e[1], c[2] - e[2]];
  const n = [dv[1] * du[2] - dv[2] * du[1], dv[2] * du[0] - dv[0] * du[2], dv[0] * du[1] - dv[1] * du[0]];
  const l = Math.hypot(...n) || 1;
  const k = typeof d === 'function' ? d(u, v) : d;
  return [p[0] + (n[0] / l) * k, p[1] + (n[1] / l) * k, p[2] + (n[2] / l) * k];
};

export function chair(pile, c) {
  const { at, wall } = petal(c);
  const T = 0.0105;
  // v runs from under the seat to the rim. Three rows round the edge over.
  const top = (u, v) => at(u, mix(0.12, 2, v));
  const outer = shift(top, -T); // away from the person
  const around = 72;
  const vs = [0, 0.14, 0.26, 0.33, 0.39, 0.45, 0.51, 0.6, 0.72, 0.86, 1];
  // Grain climbs the back: v of the texture runs around, u goes up.
  const grain = (u, v) => [mix(0.12, 1.15, v) * 0.55, u * TAU * c.half * 0.95 + 0.33];
  pile.add(sheet(outer, around, vs, { flip: true, uv: grain }), 'walnut', { rough: 0.36, shade: (x, y) => mix(0.72, 1, smooth(c.seat - 0.02, c.seat + 0.12, y)) });
  pile.add(sheet(top, around, [0, 0.26, 0.39, 0.5, 0.7, 0.85, 1], { uv: grain }), 'walnut', { rough: 0.36 });
  const rim = sheet((u, v) => { // half a turn over the edge
    const p = top(u, 1); const q = outer(u, 1); const r = top(u, 1.002); const w = top(u, 0.998);
    const l = Math.hypot(r[0] - w[0], r[1] - w[1], r[2] - w[2]) || 1;
    const t = v * Math.PI; const k = (1 - Math.cos(t)) / 2; const o = (Math.sin(t) * T * 0.42) / l;
    return [0, 1, 2].map((i) => mix(p[i], q[i], k) + (r[i] - w[i]) * o);
  }, around, 3); // as many steps as the shell, or light shows through between them
  pile.add(rim, 'bronze', { rough: 0.3 });

  // The lining ends a finger's breadth below the rim. Narrow channels run up the back; their seams are the valleys.
  const seam = (u) => Math.abs(Math.sin((u - 0.5) * Math.PI * c.channels * 1.5));
  const soft = (u, v) => {
    const h = wall(u);
    const a = Math.abs(u - 0.5);
    const edge = Math.min(1, (1 - v) / 0.09) * smooth(0.395, 0.37, a);
    const pad = Math.sqrt(Math.max(0, 1 - (1 - edge) ** 2));
    return 0.002 + pad * (0.01 + 0.017 * seam(u) ** 0.6) * mix(0.55, 1, smooth(0.05, 0.3, h));
  };
  const inner = (u, v) => { const h = wall(u); return at(u, mix(0.86, 2 - 0.016 / Math.max(h, 0.05), v)); };
  const lining = shift(inner, soft);
  const n = Math.round(c.channels * 1.5 * 0.8) * 6;
  const us = range(n + 1, (i) => mix(0.1, 0.9, i / n));
  const leather = pile.add(sheet(lining, us, [0, 0.25, 0.5, 0.75, 0.9, 0.96, 0.985, 1]), 'hide', { shade: (x, y) => mix(0.5, 1, smooth(c.cushion.top - 0.05, c.cushion.top + 0.09, y)) });
  // Little light gets down into a seam.
  const { color } = leather.attributes;
  for (let i = 0; i < color.count; i++) { const k = mix(0.5, 1, smooth(0, 0.7, seam(us[i % us.length]))); color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k); }

  // Seat: a deep cushion that falls away at the knees, with a welt around it.
  const { w, d, t, top: ty, z: cz } = c.cushion;
  const rounded = (x, z, k) => 1 - Math.min(1, Math.abs(x / (w / 2)) ** 3.2 + Math.abs(z / (d / 2)) ** 3.2) ** k;
  const dish = (x, y, z) => {
    const crown = 0.012 * rounded(x, z, 1) - 0.026 * smooth(0.3, 1, z / (d / 2)) ** 2 + 0.012 * smooth(-0.3, -1, z / (d / 2));
    return [x, y + (y > 0 ? crown : crown * 0.5), z];
  };
  const outline = superEllipse(w, d, 40);
  const cushion = open(upholstery(outline, t, 0.028, { seg: 4, rings: 6 }), (x, y) => y < 0.028 - t / 2);
  pile.add(deform(cushion, dish).translate(0, ty - 0.012 - t / 2, cz), 'hide', { shade: (x, y) => mix(0.55, 1, smooth(ty - t, ty - t * 0.35, y)) });
  const welt = outline.map((p) => { const [x, y, z] = dish(p.x * 0.985, t / 2 - 0.0165, p.y * 0.985); return [x, y + ty - 0.012 - t / 2, z + cz]; });
  pile.add(loop(welt, 0.0032, 5), 'hide', { color: '#d6c3b2', rough: 0.45 });

  base(pile, c);
}

function superEllipse(w, d, n, e = 2 / 3.4) {
  const p = range(n, (i) => { const a = (i / n) * TAU; const s = (v) => Math.sign(v) * Math.abs(v) ** e; return [s(Math.cos(a)) * (w / 2), s(Math.sin(a)) * (d / 2)]; });
  return p.map(([x, y], i) => { const [ax, ay] = p[(i + n - 1) % n]; const [bx, by] = p[(i + 1) % n]; const l = Math.hypot(bx - ax, by - ay); return { x, y, nx: (by - ay) / l, ny: -(bx - ax) / l }; });
}

/** A thin round cord along a closed line that lies flat, or stands upright facing z. */
export function loop(points, r, sides = 6, upright = false) {
  const n = points.length;
  const at = (i) => points[((i % n) + n) % n];
  const spot = (u) => { const f = u * n; const i = Math.floor(f); const k = f - i; const a = at(i); const b = at(i + 1); return [0, 1, 2].map((q) => mix(a[q], b[q], k)); };
  return sheet((u, v) => {
    const p = spot(u); const a = spot(u - 0.5 / n); const b = spot(u + 0.5 / n);
    const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(t[0], upright ? t[1] : t[2]) || 1;
    const c = v * TAU;
    if (upright) return [p[0] + (t[1] / l) * Math.cos(c) * r, p[1] - (t[0] / l) * Math.cos(c) * r, p[2] + Math.sin(c) * r];
    return [p[0] + (t[2] / l) * Math.cos(c) * r, p[1] + Math.sin(c) * r, p[2] - (t[0] / l) * Math.cos(c) * r];
  }, n, sides, { flip: upright });
}

/** A star of slim legs that spring from the column in one curve and touch the floor with their tips. */
function base(pile, c) {
  const y = c.hub;
  for (let i = 0; i < c.legs; i++) {
    const a = ((i + 0.5) / c.legs) * TAU;
    const arm = sheet((u, v) => { // u around the leg, v outwards
      const t = u * TAU;
      const r = mix(0.016, c.leg, v);
      const mid = mix(y, 0.0085, smooth(0, 1, v) * 0.55 + v * 0.45);
      const h = mix(0.019, 0.0058, v ** 0.8); const w = mix(0.0135, 0.0095, v);
      const s = (k) => Math.sign(k) * Math.abs(k) ** 0.75;
      return [s(Math.cos(t)) * w, mid + s(Math.sin(t)) * h, r];
    }, 8, 8, { flip: true, uv: (u, v) => [v * c.leg, u * 0.08] });
    const tip = softBox(0.019, 0.0116, 0.02, 0.005).translate(0, 0.0085, c.leg + 0.002);
    const pad = turned([[0, 0], [0.011, 0], [0.011, 0.004], [0, 0.004]], 10).translate(0, 0, c.leg - 0.008);
    for (const g of [arm, tip]) pile.add(g.rotateY(a), 'bronze', { rough: 0.32, shade: (x, yy, z, ny) => (ny < -0.4 ? 0.5 : 1) });
    pile.add(pad.rotateY(a), 'shadow');
  }
  pile.add(turned([[0, y - 0.024], [0.02, y - 0.024], [0.026, y - 0.019], [0.027, y + 0.012], [0.0225, y + 0.026], [0.0195, y + 0.03], [0.0195, c.seat - 0.05], [0.032, c.seat - 0.03], [0.075, c.seat - 0.017], [0.078, c.seat - 0.011], [0.05, c.seat - 0.005]], 24), 'bronze', { rough: 0.28, shade: (x, yy) => mix(1, 0.55, smooth(c.seat - 0.09, c.seat - 0.02, yy)) });
}
