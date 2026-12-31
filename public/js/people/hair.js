// Hair: a cap that follows the skull, and tapered locks that fall from it, slide off the head and shoulders
// and bend with gravity. Every style is a recipe of those two, plus curls, braids and buns.
import { BONE } from './frame.js';
import { LAYER } from './layers.js';
import { CROWN, scalp } from './head.js';
import { bell, clamp, curve, lerp, noise, random, ringNoise, smooth } from './util.js';
import { bind, dim, mix, rgb } from './mesh.js';

const PI = Math.PI;
const UNDER_HAT = 10.7; // ring on the skull just below the edge of a hat
const wrap = (a) => { let b = a % (2 * PI); if (b > PI) b -= 2 * PI; if (b < -PI) b += 2 * PI; return b; };

/** Ring on the skull where hair starts, by angle from the front. */
const lineKeys = [[0, 12.45], [0.45, 12.5], [0.85, 11.95], [1.1, 11.2], [1.3, 9.8], [1.5, 9.1], [1.75, 9.9], [2.0, 8.7], [2.4, 6.2], [2.8, 5.0], [PI, 4.8]];
const natural = curve(lineKeys);
const hairline = (th) => natural(Math.abs(wrap(th)));

/** What the styles are built with. Everything is in head space until `place`. */
class Barber {
  constructor(body, m, look, far) {
    this.body = body; this.m = m; this.look = look; this.far = far;
    this.r = random(`hair${look.fold}`);
    this.p = { x: 0, y: 0, z: 0 };
    this.q = { x: 0, y: 0, z: 0 };
    this.skipped = 0;
    const S = m.head;
    this.shoulders = (m.shoulderY - 0.165 * m.k - m.chinY) / S;
    this.collarR = look.top.hooded ? 0.112 : 0.078;
  }

  place(v, x, y, z) {
    const { m } = this;
    v.x = x * m.head; v.y = m.chinY + y * m.head; v.z = m.headZ + z * m.head;
    const k = smooth(0.07, this.look.top.hooded ? -0.025 : -0.08, y) * 0.85; // all that lies on a hood moves as one
    bind(v, BONE.head, 1 - k, BONE.hair, k);
  }

  /** Under a hat hair starts below its edge, so a root above that slides down and loses the length in between. */
  underHat(spec) {
    const over = spec.v - UNDER_HAT;
    if (!this.look.hat || over <= 0) return spec;
    const side = Math.sign(wrap(spec.th)) || 1;
    return { ...spec, v: UNDER_HAT, th: Math.abs(wrap(spec.th)) < 1.08 ? side * 1.08 : spec.th, len: Math.max(0.03, spec.len - over * 0.021), up: 0.04, side: 0, lift: 0.002 };
  }

  /** Skull-hugging shell. lift(t, th): t = 0 at the hairline, 1 at the crown. */
  cap({ line = hairline, lift, col, edge = null, layer = LAYER.strand, rows = 8, cols = 24, rough = 0.5, repeat = 9 }) {
    const { far, p } = this;
    const R = far ? 3 : rows;
    const C = far ? 10 : cols;
    const { hat } = this.look;
    const top = hat ? UNDER_HAT + 1.2 : CROWN;
    this.body.grid({
      rows: R, cols: C, closed: true,
      vert: (i, j, v) => {
        const th = (j / C) * 2 * PI - PI;
        // A tight first ring keeps the hairline clean.
        const t = i === 0 ? 0 : i === 1 ? 0.035 : 0.035 + 0.965 * ((i - 1) / (R - 1));
        const at = Math.min(top, lerp(line(th), CROWN, t ** 0.9));
        const high = hat ? (line(th) > UNDER_HAT ? -0.004 : 0.003) : i === 1 ? Math.min(0.0045, lift(0.15, th)) : lift(t, th);
        scalp(at, th, i === 0 ? -0.0006 : high, this.look.face, p);
        this.place(v, p.x, p.y, p.z);
        v.layer = layer; v.rough = rough; v.u = (j / C) * repeat; v.v = t * 1.3;
        v.col = edge && t < 0.3 ? mix(edge, col(t, th), smooth(0, 0.3, t)) : col(t, th);
        v.shade = lerp(0.72, 1, smooth(0, 0.35, t));
      },
    });
  }

  /** Keep hair outside the skull, the neck and the shoulders. */
  clear(p, gap) {
    const push = (cx, cy, cz, rx, ry, rz) => {
      const x = (p.x - cx) / rx; const y = (p.y - cy) / ry; const z = (p.z - cz) / rz;
      const l = Math.hypot(x, y, z);
      if (l < 1 && l > 1e-6) { p.x = cx + (x / l) * rx; p.y = cy + (y / l) * ry; p.z = cz + (z / l) * rz; }
    };
    push(0, 0.122, -0.008, 0.0765 + gap, 0.113 + gap, 0.0985 + gap);
    if (p.y < 0.05) {
      const l = Math.hypot(p.x, p.z + 0.036);
      const { hooded } = this.look.top; // a hood stands higher, and further out behind
      const r = lerp(this.collarR + (hooded ? 0.06 * clamp(-(p.z + 0.036) / l) : 0), 0.062, hooded ? smooth(-0.02, 0.035, p.y) : smooth(-0.075, -0.02, p.y)) + gap;
      if (l < r && l > 1e-6) { p.x *= r / l; p.z = -0.036 + (p.z + 0.036) * (r / l); }
      push(0, this.shoulders, -0.03, 0.235 + gap, 0.225 + gap, 0.152 + gap);
    }
  }

  /**
   * The path hair takes from a root on the skull: first along `down`, `side` and `up` (away from the crown,
   * round to the left, outwards), then bent by gravity `g` and by `flick`, which grows towards the tip.
   */
  trace(spec, R) {
    const { v: at, th, lift = 0.004, down = 1, side = 0, up = 0.2, len, g = 0.5, flick = null, gap = 0.004 } = this.underHat(spec);
    const { p, q } = this;
    const { face } = this.look;
    scalp(at, th, lift, face, p);
    const x0 = p.x; const y0 = p.y; const z0 = p.z;
    scalp(Math.max(0, at - 0.35), th, lift, face, q);
    let dx = q.x - x0; let dy = q.y - y0; let dz = q.z - z0;
    const dl = Math.hypot(dx, dy, dz) || 1;
    scalp(at, th + 0.06, lift, face, q);
    const ex = q.x - x0; const ey = q.y - y0; const ez = q.z - z0;
    const el = Math.hypot(ex, ey, ez) || 1;
    scalp(at, th, lift + 0.01, face, q);
    const n = up / 0.01;
    dx = (dx / dl) * down + (ex / el) * side + (q.x - x0) * n;
    dy = (dy / dl) * down + (ey / el) * side + (q.y - y0) * n;
    dz = (dz / dl) * down + (ez / el) * side + (q.z - z0) * n;
    const step = len / R;
    const path = [];
    for (let i = 0; i <= R; i++) {
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      path.push([p.x, p.y, p.z]);
      const s = i / R;
      dy -= g * step * 24;
      if (flick) { const f = step * 22 * s * s; dx += flick[0] * f; dy += flick[1] * f; dz += flick[2] * f; }
      const m = Math.hypot(dx, dy, dz) || 1;
      const ox = p.x; const oy = p.y; const oz = p.z;
      p.x += (dx / m) * step; p.y += (dy / m) * step; p.z += (dz / m) * step;
      this.clear(p, gap);
      dx = (p.x - ox) / step; dy = (p.y - oy) / step; dz = (p.z - oz) / step; // it slides on along what it touched
    }
    return path;
  }

  /** One tapered lock. w and t are width and thickness; blunt is how much width is left at the tip. */
  lock(spec) {
    if (this.look.hat && spec.len < 0.17 && spec.v > UNDER_HAT) return; // tucked away
    if (this.far && ++this.skipped % 2) return; // from afar half the locks, twice as wide, look the same
    const { col, tip = col, blunt = 0.3, wave = 0, waves = 1.6, phase = 0, root = 0.8 } = spec;
    const w = spec.w * (this.far ? 1.7 : 1);
    const { t, len } = spec;
    const R = this.far ? 3 : spec.rows || 7;
    const C = this.far ? 3 : 4;
    const path = this.trace(spec, R);
    this.body.grid({
      rows: R, cols: C, closed: true,
      vert: (i, j, v) => {
        const s = i / R;
        const a = path[i];
        const { o, side } = this.frameAt(path, i);
        const width = w * 0.5 * lerp(0.72, 1, smooth(0, 0.28, s)) * (1 - (1 - blunt) * smooth(0.5, 1, s) ** 1.6);
        const thick = t * lerp(0.6, 1, smooth(0, 0.3, s)) * (1 - (1 - blunt) * smooth(0.5, 1, s));
        // Four sides with the flat one on top: a rounded ribbon, not a leaf with a spine.
        const ang = (j / C) * 2 * PI + PI / 4;
        const ca = Math.cos(ang) * 1.3; const sa = Math.sin(ang) * 1.25;
        const bow = wave * Math.sin(s * waves * 2 * PI + phase) * smooth(0.1, 0.5, s);
        const k = ca * width + bow;
        const h = (sa > 0 ? sa * thick : sa * thick * 0.35) + bow * 0.4;
        this.place(v, a[0] + side[0] * k + o[0] * h, a[1] + side[1] * k + o[1] * h, a[2] + side[2] * k + o[2] * h);
        v.layer = LAYER.strand; v.rough = 0.5;
        v.u = ca * w * 6 + phase; v.v = s * len * 2.5;
        v.col = mix(col, tip, smooth(0.3, 1, s));
        v.shade = lerp(root, 1.03, smooth(0, 0.4, s)) * (sa > 0 ? 1 : 0.7);
      },
    });
  }

  /** Outward and sideways directions of a hanging path at one point. */
  frameAt(path, i) {
    const a = path[i];
    const b = path[Math.min(path.length - 1, i + 1)];
    const c = path[Math.max(0, i - 1)];
    let tx = b[0] - c[0]; let ty = b[1] - c[1]; let tz = b[2] - c[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const cy = Math.min(a[1], 0.1); // from the middle of the head, or level once it hangs below the jaw
    let ox = a[0]; let oy = (a[1] - cy) * 0.8; let oz = a[2] + 0.015;
    const d = ox * tx + oy * ty + oz * tz;
    ox -= d * tx; oy -= d * ty; oz -= d * tz;
    const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
    return { o: [ox, oy, oz], side: [oy * tz - oz * ty, oz * tx - ox * tz, ox * ty - oy * tx] };
  }

  /**
   * A closed mass of hair hanging round the back of the head, from `from` on the left to the same angle on
   * the right. len(a) is its length by angle from the front; clumps give it soft folds and an uneven hem.
   */
  fall({ from, v: at, len, up = 0.18, g = 0.6, flick = null, gap = 0.008, thick = 0.016, clumps = 5, depth = 0.006, jag = 0.02, col, tip, wave = 0 }) {
    const R = this.far ? 4 : 8;
    const C = this.far ? 7 : 16;
    const inner = this.far ? 2 : 5;
    const paths = [];
    for (let j = 0; j <= C; j++) {
      const th = lerp(from, 2 * PI - from, j / C);
      const a = Math.abs(wrap(th));
      const s = wrap(th) > 0 ? 1 : -1;
      const clump = Math.cos(th * clumps * 2);
      paths.push(this.trace({ v: typeof at === 'function' ? at(a) : at, th, up, g, gap: gap + 0.004 * clump, len: len(a) + jag * (0.5 * clump + 0.5 * this.r.range(-1, 1)), flick: flick && [flick[0] * s, flick[1], flick[2]] }, R));
    }
    const loop = C + inner + 3;
    this.body.grid({
      rows: R + 1, cols: loop, closed: true, flip: true,
      vert: (i, j, v) => {
        const n = j === loop ? 0 : j;
        const outside = n <= C;
        const f = outside ? n : C * (1 - (n - C - 1) / (inner + 1)); // back again on the inside
        const j0 = Math.min(C - 1, Math.floor(f));
        const k = f - j0;
        const row = Math.min(i, R);
        const A = paths[j0]; const B = paths[j0 + 1];
        const th = lerp(from, 2 * PI - from, f / C);
        const { o } = this.frameAt(k < 0.5 ? A : B, row);
        const s = row / R;
        const clump = Math.cos(th * clumps * 2) * 0.65 + 0.35 * Math.cos(th * clumps * 3.3 + 1);
        const edge = Math.min(1, Math.min(n, C - n) / 1.5);
        const body = smooth(0, 0.25, s) * (1 - 0.55 * smooth(0.72, 1, s));
        const h = outside ? (thick * (0.35 + 0.65 * edge) + depth * clump) * body : -0.003;
        const bow = wave * Math.sin(s * 9 + th * 3) * s;
        const at3 = [0, 1, 2].map((c) => lerp(A[row][c], B[row][c], k) + o[c] * (h + bow));
        if (i > R) at3[1] -= 0.004;
        this.place(v, at3[0], at3[1], at3[2]);
        v.layer = LAYER.strand; v.rough = 0.5;
        v.u = (th / PI) * 5; v.v = s * 1.1;
        v.col = mix(col, tip, smooth(0.35, 1, s));
        v.shade = (outside ? lerp(0.86, 1.03, smooth(0, 0.4, s)) * (1 + 0.13 * clump) : 0.36) * (i > R ? 0.5 : 1);
      },
    });
  }

  /** The same lock on both sides of the head, never quite equal. */
  pair(spec) {
    for (const s of [1, -1]) {
      const j = this.r;
      this.lock({
        ...spec, th: s * spec.th, side: s * (spec.side || 0),
        flick: spec.flick && [s * spec.flick[0], spec.flick[1], spec.flick[2]],
        len: spec.len * j.range(0.93, 1.07), phase: (spec.phase || 0) + j.next() * 1.2,
      });
    }
  }

  /** A soft ball of hair: a curl, a bun. */
  ball(x, y, z, r, { col, layer = LAYER.curl, squash = [1, 1, 1], cols = 8, rows = 5, rep = 2, bumps = 0.12, shade = 1 }) {
    const C = this.far ? 5 : cols;
    const R = this.far ? 3 : rows;
    this.body.grid({
      rows: R, cols: C, closed: true,
      vert: (i, j, v) => {
        const a = -PI / 2 + (i / R) * PI;
        const b = (j / C) * 2 * PI;
        const c = Math.cos(a);
        const k = r * (1 + bumps * noise(Math.sin(b) * c * 2 + x * 60, Math.sin(a) * 2 + y * 60, Math.cos(b) * c * 2 + z * 60));
        this.place(v, x + Math.sin(b) * c * k * squash[0], y + Math.sin(a) * k * squash[1], z + Math.cos(b) * c * k * squash[2]);
        v.layer = layer; v.rough = 0.62; v.col = col; v.u = (j / C) * rep; v.v = (i / R) * rep * 0.5;
        v.shade = shade * lerp(0.68, 1.05, i / R);
      },
    });
  }
}

/** Soft cap height with a groove along the parting. */
const volume = (b, base, top, part, depth = 0.009) => (t, th) => {
  const front = Math.max(0, Math.cos(th));
  let l = base + top * Math.sin(Math.min(1, t * 1.15) * PI * 0.5) * (0.75 + 0.25 * Math.max(0, -Math.cos(th)));
  if (part !== null) l -= depth * bell(wrap(th - part), 0, 0.1 + 0.25 * t) * front ** 0.3 * smooth(1, 0.75, t);
  return Math.max(0.0015, l + 0.0015 * ringNoise(th, 3, t * 3, 2));
};

const STYLES = {
  curtain(b, c) { // long, parted in the middle, bangs that open over the cheekbones
    b.cap({ lift: volume(b, 0.008, 0.013, 0), col: c.at });
    b.fall({ from: 1.02, v: (a) => lerp(13.2, 14.2, smooth(1, 2.4, a)), len: (a) => lerp(0.29, 0.345, smooth(1, 2.6, a)), wave: 0.004, clumps: 4, depth: 0.0055, jag: 0.022, flick: [0.12, 0, 0.05], col: c.root, tip: c.tip });
    b.pair({ v: 13.6, th: 0.16, down: 0.55, side: 0.95, up: 0.3, len: 0.15, w: 0.05, t: 0.01, g: 0.66, flick: [0.42, 0.1, -0.3], col: c.root, tip: c.front, gap: 0.005, blunt: 0.06 });
    b.pair({ v: 13.8, th: 0.42, down: 0.8, side: 0.75, up: 0.3, len: 0.2, w: 0.062, t: 0.011, g: 0.7, flick: [0.22, 0.02, -0.2], col: c.root, tip: c.front, gap: 0.006, blunt: 0.06 });
    b.pair({ v: 14, th: 0.84, down: 1, side: 0.25, up: 0.26, len: 0.29, w: 0.066, t: 0.012, g: 0.7, wave: 0.005, waves: 1.2, flick: [-0.05, 0, 0.12], col: c.root, tip: c.front, gap: 0.008, blunt: 0.25, rows: 8 });
    b.pair({ v: 14.2, th: 1.75, up: 0.18, len: 0.31, w: 0.07, t: 0.012, wave: 0.005, waves: 1.2, col: c.root, tip: c.tip, gap: 0.013, blunt: 0.25, rows: 8 });
    b.pair({ v: 14.2, th: 2.6, up: 0.18, len: 0.34, w: 0.076, t: 0.012, wave: 0.005, waves: 1.2, col: c.root, tip: c.tip, gap: 0.014, blunt: 0.25, rows: 8 });
  },

  bob(b, c) { // chin length, blunt, tucked under, with a soft fringe
    b.cap({ lift: volume(b, 0.009, 0.013, 0.3, 0.005), col: c.at });
    b.fall({ from: 0.98, v: (a) => lerp(13.2, 14, smooth(1, 2.4, a)), len: (a) => lerp(0.2, 0.185, smooth(1, 2.6, a)), up: 0.24, clumps: 4, depth: 0.0035, jag: 0.005, thick: 0.02, flick: [-0.5, 0, 0.12], col: c.root, tip: c.tip });
    [[-0.62, 0.108], [-0.36, 0.098], [-0.1, 0.094], [0.16, 0.094], [0.42, 0.1], [0.66, 0.11]].forEach(([th, len], i) => b.lock({ v: 14.3, th, side: th * 0.25 - 0.06, up: 0.3, len: len + 0.006 * b.r.next(), w: 0.04, t: 0.008, g: 0.62, col: c.root, tip: i === 0 || i === 5 ? c.front : c.root, gap: 0.006, blunt: 0.55, rows: 6, phase: i * 1.7 }));
    b.pair({ v: 14.4, th: 0.92, up: 0.36, side: 0.2, len: 0.215, w: 0.05, t: 0.012, g: 0.62, flick: [-0.35, 0, 0.1], col: c.root, tip: c.front, gap: 0.014, blunt: 0.6 });
  },

  wolf(b, c) { // shaggy layers, full on top, thin and long at the nape
    b.cap({ lift: volume(b, 0.009, 0.018, 0.1, 0.004), col: c.at });
    b.fall({ from: 1.5, v: 11.4, len: (a) => lerp(0.11, 0.185, smooth(1.4, 2.6, a)), up: 0.14, clumps: 6, depth: 0.006, jag: 0.035, thick: 0.011, flick: [0.5, 0.1, -0.1], col: c.root, tip: c.tip });
    [[-0.66, -0.5, 0.125], [-0.36, -0.3, 0.1], [-0.08, -0.1, 0.088], [0.2, 0.22, 0.092], [0.46, 0.4, 0.11], [0.72, 0.6, 0.128]].forEach(([th, side, len], i) => b.lock({ v: 14.2, th, side, up: 0.42, len, w: 0.04, t: 0.011, g: 0.68, flick: [side * 0.7, 0.12, 0], col: c.root, tip: c.front, gap: 0.007, rows: 6, phase: i * 2.1 }));
    for (const [th, len] of [[1.05, 0.15], [1.6, 0.15], [2.2, 0.155], [2.8, 0.155]]) b.pair({ v: 14.5, th, up: 0.34, len, w: 0.056, t: 0.012, g: 0.62, flick: [0.32, 0.22, th < 1.5 ? 0.1 : -0.45], col: c.root, tip: c.tip, gap: 0.012, rows: 6, phase: th });
    b.pair({ v: 11, th: 1.32, up: 0.2, len: 0.12, w: 0.028, t: 0.007, flick: [0.4, 0, 0.3], col: c.root, tip: c.front, gap: 0.006, rows: 6 });
  },

  mullet(b, c) { // tapered sides, choppy top, length at the back
    b.cap({ lift: volume(b, 0.006, 0.016, null), col: c.at, edge: c.fade });
    b.fall({ from: 1.95, v: 10.6, len: (a) => lerp(0.1, 0.17, smooth(1.9, 2.7, a)), up: 0.14, clumps: 6, depth: 0.005, jag: 0.026, thick: 0.012, flick: [0.3, 0.2, -0.3], col: c.root, tip: c.tip });
    [[-0.62, 0.34, 0.088], [-0.34, 0.3, 0.086], [-0.06, 0.28, 0.08], [0.22, 0.3, 0.078], [0.5, 0.34, 0.078]].forEach(([th, side, len], i) => b.lock({ v: 14.4, th, side, up: 0.46, len, w: 0.042, t: 0.012, g: 0.7, flick: [0.2, 0.12, 0.05], col: c.root, tip: c.front, gap: 0.006, rows: 6, phase: i * 2.3 }));
    for (const [th, len] of [[0.95, 0.09], [1.6, 0.1], [2.25, 0.12], [2.85, 0.125]]) b.pair({ v: 14.7, th, up: 0.32, len, w: 0.054, t: 0.011, g: 0.62, flick: [0.25, 0.2, -0.25], col: c.root, tip: c.tip, gap: 0.009, rows: 5, phase: th * 3 });
  },

  fringe(b, c) { // textured crop: tapered back and sides, the top pushed forward and a little to one side
    const line = (th) => { const a = Math.abs(wrap(th)); return Math.max(hairline(th), lerp(11.5, 10.6, smooth(1, 2.2, a)) - 2.6 * bell(a, PI, 0.75)); };
    b.cap({ line, lift: volume(b, 0.006, 0.016, null), col: c.at, edge: c.fade, rows: 7, cols: 22 });
    const rows = [[15.4, 4, 0.088, 0.6], [14.7, 5, 0.082, 0.5], [13.9, 6, 0.07, 0.42]];
    rows.forEach(([v, n, len, up], row) => {
      for (let i = 0; i < n; i++) {
        const th = lerp(-1, 1, (i + 0.5) / n) * (row === 0 ? 1.25 : 0.95);
        b.lock({ v, th, side: 0.32 - th * 0.55, up, len: len * b.r.range(0.88, 1.12), w: 0.043, t: 0.0115, g: 0.6, flick: [0.22 * Math.sin(i * 2.1 + row), 0.3, 0.1], col: mix(c.root, c.tip, 0.25 * b.r.next()), tip: c.tip, gap: 0.006, blunt: 0.4, rows: 5, phase: i * 1.9 + row });
      }
    });
    // Behind, short layers lie flat over each other and get shorter towards the neck.
    for (const [v, n, len, from] of [[12.1, 7, 0.05, 1.45], [13.6, 7, 0.062, 1.25], [15.1, 6, 0.074, 1.1]]) for (let i = 0; i < n; i++) {
      const th = lerp(from, 2 * PI - from, i / (n - 1)) + b.r.range(-0.08, 0.08);
      b.lock({ v: v - 0.9 * bell(th, PI, 0.8) * (v < 13 ? 1 : 0.3), th, up: 0.16, side: b.r.range(-0.1, 0.35), len: len * b.r.range(0.85, 1.15), w: 0.052, t: 0.0085, g: 0.35, col: mix(c.root, c.tip, 0.2 * b.r.next()), tip: mix(c.root, c.tip, b.r.range(0.3, 0.7)), gap: 0.0035, blunt: 0.35, rows: 4, phase: i * 2.2 + v });
    }
  },

  curls(b, c) { // a cloud of loose curls
    b.cloud({ line: (th) => hairline(th) - 0.5 * bell(wrap(th), PI, 1.2), low: 0.026, high: 0.034, lump: 0.021, n: 70, cols: 40, rows: 12, c });
    b.rolls(b.far ? [] : [[12.7, 7, 0.75], [9.4, 6, 1.6], [6.4, 5, 2.1]], { lift: 0.022, size: [0.014, 0.019], w: 0.03 }, c);
  },

  curlTop(b, c) { // curls on top, faded sides
    const line = (th) => { const a = Math.abs(wrap(th)); return Math.max(hairline(th), 11.4 - 1.6 * bell(a, PI, 0.7)); };
    b.cloud({ line, low: 0.014, high: 0.03, lump: 0.018, n: 58, cols: 36, rows: 10, edge: c.fade, c });
    b.rolls(b.far ? [] : [[12.5, 8, 1.05], [14.4, 4, 1.4], [11.8, 5, 1.5]], { lift: 0.013, size: [0.012, 0.016], w: 0.026 }, c);
  },

  braids(b, c) { // box braids past the shoulder
    b.cap({ lift: (t, th) => 0.0045 + 0.004 * t - 0.0025 * Math.max(0, Math.cos(th * 11)) ** 6, col: c.at, layer: LAYER.braid, repeat: 22, rough: 0.62 });
    const rows = b.far ? [[13.8, 8]] : b.look.hat ? [[12.9, 9], [14.2, 10]] : [[12.9, 9], [14.2, 10], [15.2, 8]];
    const from = b.look.hat ? 1.1 : 0.42; // a hat covers the front ones
    for (const [v, n] of rows) for (let i = 0; i < n; i++) {
      // Closer together at the back, where they have the whole nape to cover. The middle ring fills the gaps.
      const t = v > 14 && v < 15 ? ((i + 0.5) / n) * 2 - 1 : (i / (n - 1)) * 2 - 1;
      const th = PI + (PI - from) * Math.sign(t) * Math.abs(t) ** 1.4;
      const a = Math.abs(wrap(th));
      const len = lerp(0.3, 0.41, smooth(0.5, 2.6, a)) * b.r.range(0.93, 1.06) + (v - 13) * 0.02;
      const w = wrap(th) > 0 ? 1 : -1;
      b.braid({ v, th, len, side: a < 0.8 ? w * 0.8 : 0, col: a < 0.75 && v < 13 ? c.front : c.root, tip: a < 0.75 && v < 13 ? c.front : c.tip });
    }
  },

  claw(b, c) { // twisted up and held with a claw clip
    b.cap({ lift: volume(b, 0.007, 0.008, 0.3, 0.004), col: c.at });
    b.pair({ v: 13.1, th: 0.42, down: 0.6, side: 0.6, up: 0.22, len: 0.165, w: 0.024, t: 0.006, g: 0.95, wave: 0.004, flick: [-0.2, 0, 0.06], col: c.root, tip: c.front, gap: 0.005 });
    b.pair({ v: 11.2, th: 1.12, down: 1, side: 0.1, up: 0.25, len: 0.13, w: 0.012, t: 0.004, g: 0.6, wave: 0.005, col: c.root, tip: c.front, gap: 0.004, rows: 6 });
    // The twist, then loose ends that spill over the clip.
    b.ball(0, 0.147, -0.116, 0.034, { col: c.root, layer: LAYER.strand, squash: [0.85, 1.85, 0.8], cols: 10, rows: 7, rep: 5, bumps: 0.18 });
    for (const [x, z, y, f] of [[-0.4, -0.2, 1, -0.5], [0.15, -0.6, 1, 0.2], [0.55, -0.1, 0.9, 0.6], [-0.1, 0.35, 1, 0]]) {
      b.spray(x * 0.03, 0.2, -0.108, [x, y, z - 0.5], { len: 0.085, w: 0.026, t: 0.008, g: 0.6, flick: f, col: c.root, tip: c.tip });
    }
    b.claw(c.clip);
  },

  buns(b, c) { // space buns
    b.cap({ lift: volume(b, 0.006, 0.006, 0, 0.005), col: c.at });
    b.pair({ v: 13.1, th: 0.36, down: 0.6, side: 0.62, up: 0.24, len: 0.155, w: 0.024, t: 0.007, g: 0.95, flick: [-0.2, 0, 0.06], col: c.root, tip: c.front, gap: 0.005 });
    for (const s of [1, -1]) {
      b.ball(s * 0.056, 0.226, -0.026, 0.0365, { col: c.tip, layer: LAYER.strand, squash: [1, 0.9, 1], cols: 11, rows: 8, rep: 6, bumps: 0.1 });
      for (let i = 0; i < 3; i++) b.spray(s * 0.05, 0.215, -0.05 + i * 0.022, [s * (0.7 - i * 0.2), 0.5, (i - 1) * 0.8], { len: 0.05, w: 0.016, t: 0.006, g: 0.9, flick: 0, col: c.root, tip: c.tip });
    }
    b.pair({ v: 6.4, th: 2.6, down: 0.6, side: -0.2, up: 0.2, len: 0.05, w: 0.012, t: 0.003, g: 0.4, col: c.root, tip: c.tip, rows: 4 });
  },

  buzz(b, c) {
    b.cap({ lift: (t) => 0.0012 + 0.0032 * smooth(0, 0.35, t), col: c.at, edge: mix(b.look.skin, c.root, 0.45), layer: LAYER.jersey, repeat: 10, rough: 0.8, rows: 6, cols: 24 });
  },
};

Object.assign(Barber.prototype, {
  /** One mass of curls: a cap that swells into round lumps with dark gaps between them. */
  cloud({ line, low, high, lump, n, cols, rows, edge = null, c }) {
    const { far, look: { face }, r, p, q } = this;
    const lumps = [];
    for (let i = 0; i < n; i++) { // spread evenly over the head, from the crown down
      const up = 1 - (i + 0.5) / n;
      const th = i * 2.39996 + r.range(-0.2, 0.2);
      const at = lerp(line(th) - 0.6, CROWN, up ** 0.8);
      scalp(at, th, lerp(low, high, up) * r.range(0.75, 1.1), face, p);
      lumps.push([p.x, p.y, p.z, r.range(0.85, 1.2) * lump, r.next()]);
    }
    const R = far ? 5 : rows;
    const C = far ? 12 : cols;
    this.body.grid({
      rows: R, cols: C, closed: true,
      vert: (i, j, v) => {
        const th = (j / C) * 2 * PI - PI;
        const t = i / R;
        // The edge starts on the skin, bulges out over it and only then climbs.
        const at = lerp(line(th), CROWN, t ** 0.95) - 0.4 * bell(t, 0.1, 0.08);
        const thick = lerp(low, high, t) * smooth(-0.03, 0.26, t) ** 0.7;
        scalp(at, th, i === 0 ? -0.001 : thick, face, p);
        let near = 9; let best = lumps[0];
        for (const l of lumps) { const d = Math.hypot(p.x - l[0], p.y - l[1], p.z - l[2]) / l[3]; if (d < near) { near = d; best = l; } }
        const dome = Math.sqrt(Math.max(0, 1 - Math.min(1, near) ** 2));
        scalp(at, th, thick + 0.02, face, q);
        const k = i === 0 ? 0 : (dome - 0.5) * lump * 1.5 * smooth(0, 0.18, t);
        this.place(v, p.x + (q.x - p.x) * 50 * k, p.y + (q.y - p.y) * 50 * k, p.z + (q.z - p.z) * 50 * k);
        v.layer = LAYER.curl; v.rough = 0.62; v.u = (j / C) * 7; v.v = t * 2.6;
        const col = mix(c.root, c.tip, 0.15 + 0.6 * best[4] * dome);
        v.col = edge && t < 0.12 ? edge : col;
        v.shade = i === 0 ? 0.6 : lerp(0.3, 1.15, dome);
      },
    });
  },

  /** Rings of rolled locks that stand up from the hair and curl over. rows: [ring on the skull, how many, angle where they start]. */
  rolls(rows, { lift, size, w }, c) {
    const { r } = this;
    for (const [v, n, from] of rows) for (let i = 0; i < n; i++) {
      // The front row runs across the forehead, the others round the back.
      const th = (v > 12 ? lerp(-from, from, i / (n - 1)) : lerp(from, 2 * PI - from, i / (n - 1))) + r.range(-0.1, 0.1);
      this.roll({
        v: v + r.range(-0.25, 0.25), th, lift: lift * r.range(0.8, 1.15), r: r.range(...size), w: w * r.range(0.85, 1.15),
        way: r.range(-1, 1), turn: r.range(3.2, 4.2), col: mix(c.root, c.tip, r.next() * 0.35), tip: mix(c.root, c.tip, r.range(0.4, 0.8)),
      });
    }
  },

  /** One curl: a flat lock that leaves the head and rolls back in on itself. way turns the roll away from straight down. */
  roll({ v: at, th, lift, r, w, way, turn, col, tip }) {
    const { p, q, look: { face } } = this;
    scalp(at, th, lift, face, p);
    const o = [p.x, p.y, p.z];
    const dirTo = (a, b, l) => { scalp(a, b, l, face, q); const d = [q.x - o[0], q.y - o[1], q.z - o[2]]; const n = Math.hypot(...d) || 1; return d.map((k) => k / n); };
    const n = dirTo(at, th, lift + 0.02);
    const down = dirTo(Math.max(0, at - 0.4), th, lift);
    const round = dirTo(at, th + 0.08, lift);
    const f = down.map((d, k) => d * Math.cos(way) + round[k] * Math.sin(way));
    const across = [n[1] * f[2] - n[2] * f[1], n[2] * f[0] - n[0] * f[2], n[0] * f[1] - n[1] * f[0]];
    const R = 5;
    const C = 4;
    this.body.grid({
      rows: R, cols: C, closed: true,
      vert: (i, j, v) => {
        const s = i / R;
        const a = s * turn;
        // A spiral that tightens towards the tip, drawn out sideways like a spring.
        const k = r * lerp(1, 0.55, s);
        const x = r - Math.cos(a) * k; // along the roll
        const y = Math.sin(a) * k; // away from the head
        const e = (j / C) * 2 * PI + 0.4;
        const width = Math.cos(e) * w * 0.5 * lerp(0.75, 1, smooth(0, 0.3, s)) * (1 - 0.8 * smooth(0.6, 1, s)) + (s - 0.4) * 0.35 * w;
        const thick = Math.sin(e) * 0.009 * (1 - 0.7 * smooth(0.7, 1, s));
        const u = x - Math.cos(a) * thick;
        const h = y + Math.sin(a) * thick;
        this.place(v, o[0] + f[0] * u + n[0] * h + across[0] * width, o[1] + f[1] * u + n[1] * h + across[1] * width, o[2] + f[2] * u + n[2] * h + across[2] * width);
        v.layer = LAYER.curl; v.rough = 0.62; v.u = Math.cos(e) * w * 9; v.v = s * 0.7 + at;
        v.col = mix(col, tip, Math.sin(Math.min(1, s * 1.3) * PI * 0.5));
        v.shade = lerp(0.55, 1.08, smooth(-0.3, 0.9, Math.sin(a))) * (Math.sin(e) > 0 ? 1 : 0.7);
      },
    });
  },

  /** A plait: a round cord with a knotted relief. */
  braid({ side, col, tip, ...root }) {
    const { p, look, far } = this;
    const { v, th, len } = this.underHat(root);
    scalp(v, th, 0.006, look.face, p);
    const o = {};
    scalp(v, th, 0.016, look.face, o);
    let dx = (o.x - p.x) * 55; let dy = (o.y - p.y) * 55; let dz = (o.z - p.z) * 55;
    dx += side * 0.5;
    const R = far ? 5 : 8;
    const step = len / R;
    const path = [];
    for (let i = 0; i <= R; i++) {
      path.push([p.x, p.y, p.z]);
      dy -= 0.75;
      const l = Math.hypot(dx, dy, dz);
      dx /= l; dy /= l; dz /= l;
      p.x += dx * step; p.y += dy * step; p.z += dz * step;
      this.clear(p, 0.009);
    }
    const C = far ? 3 : 4;
    this.body.grid({
      rows: R, cols: C, closed: true, flip: true,
      vert: (i, j, vtx) => {
        const s = i / R;
        const a = (j / C) * 2 * PI;
        const r = 0.0076 * lerp(1.05, 0.72, s);
        const q = path[i];
        // The cord mostly hangs, so a level ring is close enough, tipped where it leaves the head.
        const up = i < 2 ? 0.8 : 0;
        const l = Math.hypot(q[0], q[2]) || 1;
        const ox = q[0] / l; const oz = q[2] / l;
        const ca = Math.cos(a) * r; const sa = Math.sin(a) * r;
        this.place(vtx, q[0] + oz * -ca + ox * sa * (1 - up), q[1] + sa * up, q[2] + ox * ca + oz * sa * (1 - up));
        vtx.layer = LAYER.braid; vtx.rough = 0.6; vtx.u = j / C; vtx.v = s * len * 14;
        vtx.col = mix(col, tip, smooth(0.4, 1, s)); vtx.shade = lerp(0.8, 1.05, s);
      },
    });
  },

  /** A free lock that starts in the air, for buns and clips. */
  spray(x, y, z, dir, { len, w, t, g, flick, col, tip }) {
    const R = this.far ? 3 : 6;
    let [dx, dy, dz] = dir;
    const path = [];
    for (let i = 0; i <= R; i++) {
      const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l;
      path.push([x, y, z, dx, dy, dz]);
      dy -= (g * 14 * len) / R; dx += flick * 0.1;
      x += (dx * len) / R; y += (dy * len) / R; z += (dz * len) / R;
    }
    this.body.grid({
      rows: R, cols: 4, closed: true, flip: true,
      vert: (i, j, v) => {
        const s = i / R;
        const [a, b, c, tx, , tz] = path[i];
        const l = Math.hypot(tx, tz) || 1;
        const k = Math.sin(clamp(s * 0.82 + 0.16) * PI) ** 0.7;
        const e = (j / 4) * 2 * PI;
        const across = Math.cos(e) * w * 0.5 * k;
        const up = Math.sin(e) * t * k;
        this.place(v, a + (-tz / l) * across, b + up, c + (tx / l) * across);
        v.layer = LAYER.strand; v.rough = 0.46; v.u = Math.cos(e) * 0.3; v.v = s; v.col = mix(col, tip, s); v.shade = lerp(0.75, 1.05, s);
      },
    });
  },

  /** Two curved halves with teeth that meet over the twist. */
  claw(col) {
    if (this.far) return;
    for (const s of [1, -1]) for (let k = 0; k < 4; k++) {
      const y = 0.118 + k * 0.019;
      this.body.grid({
        rows: 6, cols: 4, closed: true, flip: s < 0,
        vert: (i, j, v) => {
          const a = lerp(-0.35, 1.75, i / 6);
          const e = (j / 4) * 2 * PI;
          const r = lerp(0.0036, 0.0018, i / 6);
          const R = 0.037 + Math.cos(e) * r;
          this.place(v, s * Math.sin(a) * R * 0.98, y + Math.sin(e) * r * 1.9 + 0.004 * Math.sin(k * 2), -0.112 - Math.cos(a) * R * 0.94);
          v.layer = 0; v.rough = 0.22; v.col = col; v.shade = 1;
        },
      });
    }
    this.body.grid({
      rows: 5, cols: 6, closed: true,
      vert: (i, j, v) => {
        const e = (j / 6) * 2 * PI;
        const r = [0, 0.006, 0.0068, 0.0068, 0.006, 0][i];
        this.place(v, Math.cos(e) * r, [0.106, 0.108, 0.112, 0.182, 0.186, 0.188][i], -0.1495 - Math.sin(e) * r * 0.7);
        v.layer = 0; v.rough = 0.22; v.col = dim(col, 0.85); v.shade = 1;
      },
    });
  },
});

/** Styles whose locks start high on the head: the cap below them has to be as dark as their roots, or the parting zigzags. */
const LAYERED = new Set(['curtain', 'bob', 'wolf']);

/** Styles with bare sides, where the scalp itself is shaded. */
const FADED = { fringe: 10.4, curlTop: 11, mullet: 11, buzz: 0 };

export function buildHair(body, m, look, far) {
  const h = look.hair;
  const barber = new Barber(body, m, look, far);
  const streak = h.streak && rgb(h.streak);
  const c = {
    root: look.hairRoot, tip: look.hairTip,
    front: h.colour === 'money' && streak ? streak : look.hairTip,
    fade: mix(look.skin, look.hairRoot, 0.5),
    clip: rgb(h.clip || '#6b3f22'),
    at: (t, th) => (h.colour === 'panel' && streak && th > 0.2 && th < 2.6 ? mix(streak, look.hairRoot, 0.15) : mix(look.hairTip, look.hairRoot, 0.35 + 0.65 * smooth(0.2, LAYERED.has(h.style) ? 0.45 : 1, t))),
  };
  if (h.colour === 'panel' && streak) { // one side of the head in the accent colour
    const lock = barber.lock.bind(barber);
    barber.lock = (s) => lock(wrap(s.th) > 0.15 && wrap(s.th) < 2.7 ? { ...s, col: mix(streak, look.hairRoot, 0.2), tip: streak } : s);
  }
  STYLES[h.style](barber, c);
}

/** How dark the scalp is under short hair, and which part of the scalp nobody can see. */
export function scalpUnder(look) {
  const top = FADED[look.hair.style];
  const bald = (v, th) => v > hairline(th) + 0.9 && v < CROWN + 1;
  return {
    hidden: (v, th) => bald(v, th) && (top === undefined || v > top + 0.9 || look.hair.style === 'mullet'),
    shadow: top === undefined ? null : (v, th) => {
      const a = Math.abs(wrap(th));
      if (a < 0.9) return 0;
      const line = hairline(th);
      return 0.92 * smooth(line - 0.4, Math.max(line + 1, top - 0.6), v) ** 0.55 * smooth(0.95, 1.2, a);
    },
  };
}
