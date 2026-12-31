// Your office upstairs, as plain data. No three.js in here, so it can be tested in Node.
//
// Metres, y is up. The elevator car stands exactly where it stands downstairs (doors at z = 10), so a ride needs no jump.
// You arrive through a low dark passage. It opens into a round hall. The garden lies right in front of you under a round
// opening in the roof, the path runs through it, and behind it your desk stands before the window with the screens around it.
import { DIM } from '../layout.js';

const rad = (deg) => (deg * Math.PI) / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const HALL = { x: 0, z: -10, r: 15 };
export const PASSAGE = { half: 1.3, h: 2.45, from: DIM.lobbyZ, to: 4.7 }; // it meets the hall at z = 4.94
export const PASSAGE_WALLS = [-1, 1].map((s) => ({ minX: s > 0 ? PASSAGE.half : -9, maxX: s > 0 ? 9 : -PASSAGE.half, minZ: PASSAGE.to, maxZ: PASSAGE.from }));
export const ELEVATOR = { half: DIM.elevatorW / 2, from: DIM.lobbyZ, to: DIM.lobbyZ + DIM.elevatorD };
/** The opening in the roof. You never see the sun in it, only what the sun does. */
export const OCULUS = { x: 1.6, z: -3.2, r: 3, y: 8.2 };
/** The way the sunlight travels. It comes from high in the south-east and lands on the garden, the path and the tree. */
export const SUN = (() => { const v = [-1.9, -8.2, -2.7]; const l = Math.hypot(...v); return { x: v[0] / l, y: v[1] / l, z: v[2] / l }; })();
export const GARDEN = { x: 0, z: -5.2, rx: 6.4, rz: 4.4 };
/** Stone slabs through the garden, over the water. Floor level, 1.7 m wide. */
export const PATH = { w: 1.7, line: [[0, 0.4], [0.35, -1.6], [0.75, -3.8], [0.45, -6.4], [0, -8.6], [0, -10.4]] };
export const TREE = { x: -2.5, z: -5.9 }; // left of the path, where the sun lands
/** The library along the wall in the west: where it begins and ends, and how high it is. */
export const SHELVES = { from: rad(-150), to: rad(-82), top: 2.6 };
export const WINDOW = { half: rad(74) }; // glass from -74 to 74 degrees, 0 is straight north (-z)

export const DESK = { x: 0, z: -16.45, w: 3.2, d: 1.05, h: DIM.deskH };
export const SEAT = { x: 0, z: -15.45, ry: Math.PI };
export const ULTRAWIDE = { x: 0.3, y: 1.09, z: -16.78, w: 1.56, h: 0.46, curve: 1.9 }; // centre of the glass; curve = its radius
export const MACBOOK = { x: -1.02, y: DIM.deskH, z: -16.36, ry: 0.42 }; // hinge line; the screen looks at the seat
/** The screens hang on an arc around the seat, between the desk and the window. */
export const ARC = { x: 0, z: -15.45, r: 5.6, half: rad(66), y0: 1.32, y1: 4.35, gap: 0.13, maxW: 1.75 };

/** Which way a point lies from the middle of the hall: 0 is north, a quarter turn is east. */
export const azimuth = (x, z) => Math.atan2(x - HALL.x, HALL.z - z);
/** The roof is low where you come in and high at the window. */
export const edgeHeight = (az) => 3.1 + 3.5 * smooth(-0.35, 0.95, Math.cos(az));
/** Underside of the roof, near enough for a camera to stay below it. */
export const ceilingAt = (x, z) => (z > PASSAGE.to ? PASSAGE.h : roofAt(x, z));
/** The same over the whole round of the hall, also where the passage breaks into it. */
export function roofAt(x, z) {
  const dx = x - OCULUS.x;
  const dz = z - OCULUS.z;
  const d = Math.hypot(dx, dz);
  if (d <= OCULUS.r) return OCULUS.y;
  // From the ring to the wall along the line of the rib that passes here.
  const ux = dx / d;
  const uz = dz / d;
  const ox = OCULUS.x - HALL.x;
  const oz = OCULUS.z - HALL.z;
  const b = ox * ux + oz * uz;
  const far = -b + Math.sqrt(b * b - (ox * ox + oz * oz - HALL.r * HALL.r));
  const edge = edgeHeight(azimuth(OCULUS.x + ux * far, OCULUS.z + uz * far));
  const t = clamp((d - OCULUS.r) / (far - OCULUS.r), 0, 1);
  return edge + (OCULUS.y - edge) * (1 - t) ** 2;
}

// ---------------------------------------------------------------- walking

/** Solid things, as circles { x, z, r } and boxes { minX, maxX, minZ, maxZ }. tall: higher than a camera behind you. The furniture adds its own with solids.push(). */
export const solids = [{ minX: -1.6, maxX: 1.6, minZ: -17, maxZ: -15.95 }];

/** The camera screens as a wall: how far they reach to each side of straight ahead, and their lower edge. */
const screens = { half: 0, low: Infinity };
/** places: from placeScreens() in cameras/places.js. Low screens are something to walk around. */
export function hangScreens(places) {
  screens.half = Math.max(0, ...places.map((p) => Math.abs(p.ry) + p.w / 2 / ARC.r));
  screens.low = Math.min(Infinity, ...places.map((p) => p.y - p.h / 2));
}
/** The point of that wall that is nearest to you, written into `out`. */
function onScreens(x, z, out) {
  const a = clamp(Math.atan2(x - ARC.x, ARC.z - z), -screens.half, screens.half);
  out.x = ARC.x + Math.sin(a) * ARC.r;
  out.z = ARC.z - Math.cos(a) * ARC.r;
  return out;
}
const spot = { x: 0, z: 0 };

/** The nearest point on the middle line of the path, and how far away it is. */
export function onPath(x, z) {
  let best = { d: Infinity, x: 0, z: 0 };
  for (let i = 1; i < PATH.line.length; i++) {
    const [ax, az] = PATH.line[i - 1];
    const [bx, bz] = PATH.line[i];
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
    const px = ax + (bx - ax) * t;
    const pz = az + (bz - az) * t;
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, x: px, z: pz };
  }
  return best;
}

const HEAD = 1.85; // what hangs higher is no trouble

/** Keep a walker of this radius on the floor: inside the walls, on the path in the garden, around the furniture. */
export function resolveUpstairs(x, z, radius = 0.27) {
  for (let pass = 0; pass < 4; pass++) {
    const x0 = x;
    const z0 = z;
    // Elevator, passage, hall.
    const mouth = HALL.z + Math.sqrt((HALL.r - radius) ** 2 - PASSAGE.half ** 2);
    if (z > ELEVATOR.from - radius) { // through the 1.5 m wide doors
      const deep = z > ELEVATOR.from + DIM.wallT + radius;
      const half = deep ? ELEVATOR.half - radius : 0.75 - radius;
      x = clamp(x, -half, half);
      z = Math.min(z, ELEVATOR.to - radius);
    } else if (z > mouth) x = clamp(x, -PASSAGE.half + radius, PASSAGE.half - radius);
    else {
      const d = Math.hypot(x - HALL.x, z - HALL.z);
      const max = HALL.r - radius - 0.1;
      if (d > max && !(z > HALL.z && Math.abs(x) < PASSAGE.half - radius)) { x = HALL.x + ((x - HALL.x) / d) * max; z = HALL.z + ((z - HALL.z) / d) * max; }
    }
    // The garden: only the path.
    const gx = (x - GARDEN.x) / (GARDEN.rx + radius);
    const gz = (z - GARDEN.z) / (GARDEN.rz + radius);
    const g = Math.hypot(gx, gz);
    const half = PATH.w / 2 - radius * 0.5;
    if (g < 1) {
      const p = onPath(x, z);
      if (p.d > half) {
        const out = { x: GARDEN.x + (gx / (g || 1)) * (GARDEN.rx + radius), z: GARDEN.z + (gz / (g || 1)) * (GARDEN.rz + radius) };
        const back = { x: p.x + ((x - p.x) / p.d) * half, z: p.z + ((z - p.z) / p.d) * half };
        ({ x, z } = Math.hypot(out.x - x, out.z - z) < Math.hypot(back.x - x, back.z - z) ? out : back);
      }
    }
    for (const s of solids) {
      if (s.r) {
        const d = Math.hypot(x - s.x, z - s.z);
        const min = s.r + radius;
        if (d < min) { x = s.x + ((x - s.x) / (d || 1)) * min; z = s.z + ((z - s.z) / (d || 1)) * min; }
        continue;
      }
      const nx = clamp(x, s.minX, s.maxX);
      const nz = clamp(z, s.minZ, s.maxZ);
      const d = Math.hypot(x - nx, z - nz);
      if (d >= radius) continue;
      if (d > 1e-6) { x = nx + ((x - nx) / d) * radius; z = nz + ((z - nz) / d) * radius; continue; }
      const sides = [[s.minX - radius - x, 0], [s.maxX + radius - x, 0], [0, s.minZ - radius - z], [0, s.maxZ + radius - z]];
      const [dx, dz] = sides.reduce((a, b) => (Math.abs(a[0] + a[1]) <= Math.abs(b[0] + b[1]) ? a : b));
      x += dx;
      z += dz;
    }
    if (screens.low < HEAD) {
      const p = onScreens(x, z, spot);
      const d = Math.hypot(x - p.x, z - p.z);
      const min = radius + 0.08;
      if (d < min) { x = p.x + ((x - p.x) / (d || 1)) * min; z = p.z + ((z - p.z) / (d || 1)) * min; }
    }
    if (Math.hypot(x - x0, z - z0) < 1e-5) break;
  }
  return { x, z };
}

/** True where a camera can be without poking through a wall. */
export function insideUpstairs(x, z, pad = 0.2) {
  if (Math.hypot(x - HALL.x, z - HALL.z) < HALL.r - pad) return true;
  if (z <= ELEVATOR.from) return z > HALL.z && Math.abs(x) < PASSAGE.half - pad;
  return z < ELEVATOR.to - pad && Math.abs(x) < (z < ELEVATOR.from + DIM.wallT + 0.05 ? 0.75 : ELEVATOR.half - pad * 0.5);
}

/**
 * How far along a..b (0..1) a camera can go before it meets the camera screens or the back of the library.
 * This runs hundreds of times per picture, so it compares squares: Math.hypot leaves a number behind in memory each time.
 */
export function clearOfThings(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  let t = 1;
  for (const s of solids) if (s.tall) t = Math.min(t, entersCircle(a.x - s.x, a.z - s.z, dx, dz, s.r + 0.12));
  const low = screens.low - 0.1;
  if (Math.max(a.y, b.y) <= low) return t;
  const n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dz * dz) / 0.08));
  for (let i = 1; i <= n && i <= t * n + 1; i++) {
    if (a.y + (dy * i) / n <= low) continue;
    const x = a.x + (dx * i) / n;
    const z = a.z + (dz * i) / n;
    onScreens(x, z, spot);
    if ((x - spot.x) ** 2 + (z - spot.z) ** 2 < 0.16 ** 2) return Math.min(t, (i - 1) / n);
  }
  return t;
}
/** Where (0..1) a way that starts at x, z from the middle of a circle enters it. 1 when it never does. */
function entersCircle(x, z, dx, dz, r) {
  const a = dx * dx + dz * dz;
  const b = x * dx + z * dz;
  const c = x * x + z * z - r * r;
  if (c <= 0) return b < 0 ? 0 : 1; // you are in it already: only the way out is free
  const root = b * b - a * c;
  return b < 0 && root > 0 ? Math.min(1, (-b - Math.sqrt(root)) / a) : 1;
}

/** How far along a..b (0..1) a camera can go before it meets a wall. */
export function clearUpstairs(a, b, pad = 0.2) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08));
  for (let i = 1; i <= n; i++) if (!insideUpstairs(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, pad)) return (i - 1) / n;
  return 1;
}

/** Places to look from, for pictures and checks: [camera x, y, z, look-at x, y, z]. */
export const VIEWS = {
  passage: [0, 1.6, 9.2, 0, 1.55, 0],
  arrival: [0, 1.65, 4.2, 0, 2.1, -8],
  garden: [4.6, 1.6, -0.6, -2, 1.7, -6.4],
  path: [0.6, 1.6, -2.2, 0, 1.5, -14],
  desk: [0.9, 1.75, -11.6, 0, 1.6, -18],
  seat: [0, 1.32, -15.1, 0, 1.75, -20],
  back: [0, 1.6, -14.4, 0, 2.3, -4],
  up: [-0.8, 1.6, -9.4, 1.4, 7, -3.4],
  west: [3, 1.6, -11, -13, 1.6, -10],
  east: [-3, 1.6, -11, 13, 1.6, -9],
  window: [-6, 1.6, -18.5, 3, 3, -30],
  whole: [-9.5, 2.6, -18.6, 3, 1.6, -3],
};
