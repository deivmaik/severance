// The round wall: lime plaster on a slow curve, standing free of the floor by a shadow gap and of the roof by a gap of light:
// a line of lamps lies on top of it, out of sight, and lets the ribs float. It is not a closed circle.
// In the east it slips past its own end, and daylight falls down the gap and washes over the inner leaf: a blade of light
// as tall as the room. In the south it is cut open for the passage, with stone in the thickness of the cut.
import * as THREE from 'three';
import { HALL, PASSAGE, SHELVES, WINDOW, edgeHeight, smooth } from '../plan.js';
import { surface } from '../surface.js';
import { finish, merge, softBox } from '../../world/geo.js';
import { sheet, steps } from './shapes.js';

const rad = (d) => (d * Math.PI) / 180;
const R = HALL.r;
const PLASTER = { color: '#dcd4c6', rough: 0.72 };
const DARK = { color: '#2a231c', rough: 0.9 };
const BRONZE = { color: '#a97f52', rough: 0.34, metal: 1 };
const SKIN = { color: '#a08a70', rough: 0.85 }; // like the skin of the roof
const SOLE = -0.2; // walls run on under the floor: the mirror (mirror.js) looks up from a hand below it and would see daylight there
const COVE = { color: '#ffd2a0', rough: 1, shade: () => 2.4 }; // the lamps on top of the wall

export const DOOR = Math.PI - Math.asin(PASSAGE.half / R); // where the wall stops beside the passage
export const DEEP = 0.42; // how thick the wall is there
/** The gap in the east: the outer leaf leaves the circle, the inner leaf ends in a sharp edge in front of it. */
export const BLADE = { from: rad(84), edge: rad(103), end: rad(108.5), out: 1.15, thick: 0.16 };

const top = (az) => edgeHeight(az) - 0.05;
const onWall = (r, az, y) => [HALL.x + Math.sin(az) * r, y, HALL.z - Math.cos(az) * r];
const leaf = (az) => R + BLADE.out * smooth(BLADE.from, BLADE.end - 0.03, az);
const plasterUv = (u, v, x, y, z) => [(Math.atan2(x - HALL.x, HALL.z - z) * R) / 3, y / 3];

/** A stretch of wall between two azimuths, seen from inside, with its dark foot and head gaps. */
function stretch(a0, a1, lamps, { radius = () => R, low = 0.05, cell = 0.3, fine = 'both', edges = null } = {}) {
  const az = steps(a0, a1, Math.max(2, Math.round(((a1 - a0) * R) / cell)), { ends: fine, power: 1.25 });
  // The light is kept per point. So points lie right along the edges of the library, or the dark behind it would leak out.
  if (edges) { for (const e of edges.az) if (e > a0 && e < a1) az.push(e); az.sort((a, b) => a - b); }
  const n = az.length - 1;
  const rows = steps(0, 1, 16, { power: 1.5 });
  const rise = (a, j) => {
    const all = top(a) - low;
    if (!edges) return low + all * rows[j];
    const k = 9; // this row lies on top of the library
    return j <= k ? low + ((edges.y - low) * j) / k : edges.y + (top(a) - edges.y) * ((j - k) / (16 - k)) ** 1.3;
  };
  const face = sheet(n, 16, (u, v, i, j) => onWall(radius(az[i]), az[i], rise(az[i], j)), plasterUv);
  // The top of the wall, seen by nobody: a lip, the groove with the lamps in it, and the back of the groove that carries on up.
  const over = (profile) => sheet(n, profile.length - 1, (u, v, i, j) => onWall(radius(az[i]) + profile[j][0], az[i], top(az[i]) + profile[j][1]), plasterUv);
  const parts = [finish(face, PLASTER), finish(over([[0, 0], [0.05, 0]]), PLASTER), finish(over([[0.17, -0.03], [0.17, 0.2], [0.17, 0.6]]), PLASTER)];
  lamps.push(finish(over([[0.075, -0.02], [0.1, -0.02]]), COVE));
  if (low < 1) parts.push(finish(sheet(n, 2, (u, v, i, j) => onWall(radius(az[i]) + (j < 2 ? 0.03 : 0), az[i], j ? low : SOLE), plasterUv), DARK));
  return parts;
}

/** A flat upright strip of wall between two places in plan, seen with a on the left. */
function strip(a, b, y0, y1, look, n = 4) {
  const rows = steps(0, 1, 14, { power: 1.4 });
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return finish(sheet(n, 14, (u, v, i, j) => [a[0] + (b[0] - a[0]) * u, y0 + (y1 - y0) * rows[j], a[1] + (b[1] - a[1]) * u], (u, v, x, y) => [(u * len) / 3, y / 3]), look);
}

/** wall: the plaster. lamps: the light on top of it. */
export function wallGeometry() {
  const { edge, end, thick } = BLADE;
  const lamps = [];
  const parts = [
    ...stretch(-DOOR, -WINDOW.half, lamps, { edges: { az: [SHELVES.from - 0.002, SHELVES.to + 0.002], y: SHELVES.top + 0.004 } }),
    ...stretch(edge, DOOR, lamps),
    ...stretch(DOOR, Math.PI * 2 - DOOR, lamps, { low: PASSAGE.h, cell: 0.2 }),
    ...stretch(WINDOW.half, end, lamps, { radius: leaf, cell: 0.16 }),
  ];
  const flat = (r, az) => { const [x, , z] = onWall(r, az, 0); return [x, z]; };
  // The sharp end of the inner leaf, its back, and the ends of the wall at the window.
  parts.push(strip(flat(R + thick, edge), flat(R, edge), SOLE, top(edge) + 0.05, PLASTER, 2));
  const n = 12;
  parts.push(finish(sheet(n, 14, (u, v) => onWall(R + thick, end + (edge - end) * u, (top(edge) + 0.05) * v), plasterUv), PLASTER));
  const head = top(WINDOW.half) + 0.05;
  parts.push(strip(flat(R, -WINDOW.half), flat(R + 0.4, -WINDOW.half), SOLE, head, PLASTER));
  parts.push(strip(flat(R + 0.4, WINDOW.half), flat(R, WINDOW.half), SOLE, head, PLASTER));
  return { wall: merge(parts), lamps: merge(lamps) };
}

/** Daylight at the far end of the gap. It comes from above, so it is strongest there. */
export function bladeLight() {
  const { end, thick, out } = BLADE;
  const g = finish(sheet(2, 12, (u, v) => onWall(R + out + 0.02 + (thick - 0.02 - out) * u, end - 0.002, (top(end) + 0.4) * v)), { color: '#fff3e0', rough: 1, shade: (x, y) => 2.2 + 1.8 * smooth(0.5, 4.5, y) });
  return g;
}

/** The thickness of the wall where the passage cuts through it: travertine on three sides. */
export function portalGeometry() {
  const { half, h } = PASSAGE;
  const z0 = HALL.z + Math.sqrt(R * R - half * half);
  const z1 = z0 + DEEP;
  const look = { color: '#f2ebe0', rough: 0.42 };
  const n = 5;
  const uv = (u, v, x, y, z) => [y / 2.2 + 0.2, (z + x) / 2.2 + 0.37];
  const sides = [-1, 1].map((s) => sheet(n, 14, (u, v) => [s * half, h * v, s < 0 ? z1 + (z0 - z1) * u : z0 + (z1 - z0) * u], uv));
  // The soffit follows the curve of the wall on its hall side.
  const soffit = sheet(12, n, (u, v) => {
    const x = -half + 2 * half * u;
    const edge = HALL.z + Math.sqrt(R * R - x * x);
    return [x, h, z1 + (edge - z1) * (1 - v)];
  }, (u, v, x, y, z) => [x / 2.2, z / 2.2]);
  return merge([...sides, soffit].map((g) => finish(g, look)));
}

/** Hair-thin bronze fins between very few, very tall panes; a flush sill; and the beam the glass hangs from. */
export const PANES = 9;
export function windowFrame() {
  const parts = [];
  const { half } = WINDOW;
  const n = 72;
  const arc = (profile) => sheet(n, profile.length - 1, (u, v, i, j) => {
    const az = -half + 2 * half * u;
    return onWall(profile[j][0], az, profile[j][1] + (profile[j][2] ? edgeHeight(az) : 0));
  });
  parts.push(finish(arc([[R + 0.12, 0, 1], [R + 0.12, 0.62, 1]]), SKIN)); // closes the roof above the glass
  parts.push(finish(arc([[R + 0.12, -0.12, 1], [R - 0.05, -0.12, 1]]), BRONZE));
  parts.push(finish(arc([[R - 0.05, -0.12, 1], [R - 0.05, 0.03, 1]]), BRONZE));
  parts.push(finish(arc([[R - 0.035, 0.0015], [R + 0.09, 0.0015]]), BRONZE));
  for (let i = 0; i <= PANES; i++) {
    const az = -half + (2 * half * i) / PANES;
    const h = edgeHeight(az) - 0.12;
    const fin = finish(softBox(0.014, h, 0.15, 0.002, { mid: [1, 10, 1] }), BRONZE);
    const [x, , z] = onWall(R + 0.02, az, 0);
    parts.push(fin.rotateY(-az).translate(x, h / 2, z));
  }
  return merge(parts);
}

/** Panes bent to the curve of the wall. */
export const glassGeometry = () => finish(sheet(PANES * 8, 1, (u, v) => {
  const az = -WINDOW.half + 2 * WINDOW.half * u;
  return onWall(R + 0.045, az, v * (edgeHeight(az) - 0.12));
}), { color: '#000000', rough: 0.2 });

/** Glass you only notice at a slant: a little smoke in it keeps the sun in the garden brighter than the sky outside, and it lays a faint picture of the room over it. */
export function glassMaterial() {
  const m = surface({ env: 0.5 }); // any more, and the opening in the roof hangs in the sky like a white disc
  Object.assign(m, { transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  return m;
}
