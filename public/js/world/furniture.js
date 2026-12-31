// Desks, dividers, chairs and the manager's desk. Sizes are real ones, in metres.
import * as THREE from 'three';
import { roundedRect, slab, plate, softBox, rod, turned, deform, finish, mapUv, merge } from './geo.js';

const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const WHITE = '#cfd0c8';
const TRIM = '#cdd3c9';
const FELT = '#1f4633';
const STEEL = '#b9bdbc';

/** Where a manager's lamp stands on the desk, in the desk's own coordinates (+x is the manager's side). */
export const BOSS_LAMP = { x: -0.2, z: 0.64, glowX: -0.06 };

/** Laminate fleck: metres on whichever plane a face lies in. */
const laminateUv = (geo) => mapUv(geo, (x, y, z, nx, ny) => (Math.abs(ny) > 0.6 ? [x * 4, z * 4] : [(Math.abs(nx) > 0.6 ? z : x) * 4, y * 4]));
/** Desk tops read the baked shadow, everything else reads the white block next to it. */
const topUv = (geo, uvOf) => mapUv(geo, (x, y, z, nx, ny) => (ny > -0.5 ? uvOf(x, z) : null), 'uv1');

/**
 * One island: four desks around a cross of dividers. Returns the hard parts and the fabric separately.
 * Origin on the floor in the middle, desks face each other along x.
 */
export function podGeometry(dim, desks) {
  const { deskW, deskD, deskH, partitionH } = dim;
  const uv1 = desks.whiteUv;
  const hard = [];
  const under = (x, y) => 0.34 + 0.66 * smooth(0.0, 0.5, Math.abs(x) - 0.1) * (0.55 + 0.45 * smooth(0.0, 0.3, y));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (deskD / 2 + 0.02);
      const cz = sz * (deskW / 2 + 0.02);
      // Only the outer corner of each top is generously round, the way modular desks meet.
      const big = 0.07;
      const small = 0.008;
      const corners = sx > 0 ? (sz > 0 ? [big, small, small, small] : [small, small, small, big]) : (sz > 0 ? [small, big, small, small] : [small, small, big, small]);
      const top = plate(roundedRect(deskD, deskW, corners, corners.map((r) => (r === big ? 9 : 2))), 0.03, 0.006, { seg: 2 }).translate(cx, deskH - 0.015, cz);
      hard.push(topUv(finish(top, { color: WHITE, rough: 0.42, uv1, shade: (x, y, z, ny) => (ny < -0.5 ? 0.35 : 1) }), desks.podUv));
      // Side panel at the open end.
      hard.push(finish(softBox(0.6, 0.665, 0.026, 0.006, { mid: [1, 4, 1] }).translate(sx * 0.41, 0.02 + 0.3325, sz * (deskW - 0.036)), {
        color: WHITE, rough: 0.5, uv1, bounce: 0.34, shade: (x, y) => 0.72 + 0.28 * smooth(0.0, 0.35, y) - 0.2 * smooth(0.55, 0.7, y),
      }));
      // Drawer pedestal on castor plinth, fronts towards the person.
      const px = sx * 0.4;
      const pz = sz * 0.255;
      hard.push(finish(softBox(0.54, 0.62, 0.38, 0.006, { mid: [2, 2, 1] }).translate(px, 0.37, pz), { color: WHITE, rough: 0.5, uv1, bounce: 0.4, shade: under }));
      for (let i = 0; i < 3; i++) {
        const y = 0.165 + i * 0.205;
        hard.push(finish(softBox(0.018, 0.19, 0.366, 0.005).translate(sx * 0.68, y, pz), { color: WHITE, rough: 0.45, uv1, bounce: 0.34, shade: (x, yy) => 0.55 + 0.4 * smooth(0.0, 0.5, yy) - 0.18 * smooth(0.58, 0.69, yy) }));
        hard.push(finish(softBox(0.014, 0.01, 0.12, 0).translate(sx * 0.693, y + 0.066, pz), { color: STEEL, rough: 0.35, metal: 1, uv1 }));
      }
    }
  }

  // Dividers. A pale welt runs around the edge of each fabric panel.
  const low = 0.34;
  const h = partitionH - low;
  const felt = [];
  const panel = (w, turnY) => {
    const shape = roundedRect(w, h, [0.11, 0.11, 0.03, 0.03], [10, 10, 3, 3]);
    const wide = roundedRect(w + 0.012, h + 0.012, [0.116, 0.116, 0.034, 0.034], [10, 10, 3, 3]);
    const place = (g) => g.rotateY(turnY).translate(0, low + h / 2, 0);
    const shade = (x, y) => 0.3 + 0.7 * smooth(low + 0.1, deskH + 0.16, y) + (y > deskH ? 0.12 * smooth(0.9, partitionH, y) : 0);
    // Rings give the big faces enough vertices to carry the shadow above the desk.
    felt.push(finish(place(slab(shape, 0.046, 0.012, { seg: 1, rings: 5 })), { color: FELT, rough: 0.96, shade }));
    hard.push(finish(place(slab(wide, 0.02, 0.008, { seg: 1 })), { color: TRIM, rough: 0.6, uv1, shade: (x, y) => 0.5 + 0.5 * smooth(low, 0.9, y) }));
    for (const end of [-1, 1]) {
      const foot = merge([rod([end * (w / 2 - 0.12), 0.012, 0], [end * (w / 2 - 0.12), low + 0.02, 0], 0.013), softBox(0.06, 0.012, 0.3, 0.003).translate(end * (w / 2 - 0.12), 0.007, 0)]);
      hard.push(finish(foot.rotateY(turnY), { color: STEEL, rough: 0.4, metal: 1, uv1, shade: () => 0.55 }));
    }
  };
  panel(deskW * 2 + 0.1, Math.PI / 2);
  panel(deskD * 2 + 0.12, 0);
  // Little clamps that carry the status lamps, one per person, always at their right hand.
  for (const fx of [-1, 1]) for (const dz of [-1, 1]) hard.push(...lampClip(0, partitionH + 0.004, dz * (deskW / 2 + 0.02) + fx * 0.5, uv1));

  const fabric = merge(felt);
  // Weave runs along the panel, whichever way it stands.
  mapUv(fabric, (x, y, z, nx) => [(Math.abs(nx) > 0.5 ? z : x) * 16, y * 16]);
  return { hard: laminateUv(merge(hard)), fabric };
}

function lampClip(x, y, z, uv1) {
  return [
    finish(softBox(0.058, 0.03, 0.03, 0.003).translate(x, y - 0.004, z), { color: STEEL, rough: 0.35, metal: 1, uv1 }),
    finish(rod([x, y + 0.008, z], [x, y + 0.03, z], 0.011, 0.011, 9), { color: STEEL, rough: 0.25, metal: 1, uv1 }),
  ];
}

/** The glowing part of a status lamp: a short opal cylinder. Its origin is where it meets the clamp. */
export const BULB_H = 0.026;
export const bulbGeometry = () => turned([[0.0155, 0], [0.0165, 0.002], [0.0165, 0.02], [0.0145, 0.0248], [0, BULB_H]], 14);

/** Where the status lamp sits on a manager's desk, in the desk's own coordinates. */
export const BOSS_STATUS = { x: -0.3, y: 0.024, z: -0.74 };

/** Dark walnut, two pedestals, a leather pad and a lamp. The manager sits on the +x side. */
export function managerDeskGeometry(dim, desks) {
  const H = dim.deskH;
  const D = 0.86;
  const W = 1.8;
  const uv1 = desks.whiteUv;
  const wood = [];
  const hard = [];
  // Grain along z on tops and fronts. uv in metres, scaled to the 0.9 m wood tile.
  const grain = (g) => mapUv(g, (x, y, z, nx, ny, nz) => (Math.abs(ny) > 0.6 ? [z * 1.1, x * 1.1] : Math.abs(nx) > 0.6 ? [z * 1.1, y * 1.1 + 0.37] : [x * 1.1, y * 1.1 + 0.11]));
  const add = (g, shade) => wood.push(grain(finish(g, { color: '#ffffff', rough: 0.38, uv1, shade })));
  wood.push(topUv(grain(finish(plate(roundedRect(D, W, 0.05, 6), 0.042, 0.009, { seg: 3 }).translate(0, H - 0.021, 0), { rough: 0.3, uv1, shade: (x, y, z, ny) => (ny < -0.5 ? 0.3 : 0.72) })), desks.bossUv));
  const fade = (x, y) => 0.5 + 0.5 * smooth(0, 0.4, y) - 0.3 * smooth(0.55, 0.7, y);
  for (const s of [-1, 1]) {
    add(softBox(0.7, 0.6, 0.38, 0.012, { mid: [1, 3, 1] }).translate(-0.01, 0.39, s * 0.67), fade);
    for (let i = 0; i < 2; i++) {
      const y = 0.24 + i * 0.29;
      add(softBox(0.018, 0.27, 0.355, 0.006).translate(0.345, y, s * 0.67), fade);
      hard.push(finish(rod([0.366, y + 0.06, s * 0.67 - 0.055], [0.366, y + 0.06, s * 0.67 + 0.055], 0.006), { color: '#b48a4a', rough: 0.3, metal: 1 }));
    }
    for (const x of [-0.3, 0.28]) for (const z of [0.52, 0.82]) hard.push(finish(rod([x, 0, s * z], [x, 0.1, s * z], 0.012, 0.018), { color: '#b48a4a', rough: 0.35, metal: 1, shade: () => 0.6 }));
  }
  add(softBox(0.022, 0.5, 0.98, 0.006, { mid: [1, 3, 1] }).translate(-0.33, 0.43, 0), fade);

  // Desk pad.
  hard.push(finish(plate(roundedRect(0.4, 0.66, 0.012, 3), 0.004, 0.0015, { seg: 1 }).translate(0.2, H + 0.002, 0), { color: '#1c3a2c', rough: 0.62 }));

  // Lamp: weighted foot, slim stem, a wide enamel shade that glows inside.
  const { x: lx, z: lz } = BOSS_LAMP;
  const brass = { color: '#c39a55', rough: 0.24, metal: 1 };
  hard.push(finish(turned([[0, 0.02], [0.02, 0.019], [0.06, 0.014], [0.068, 0.008], [0.068, 0], [0, 0]].reverse(), 20).translate(lx, H, lz), brass));
  hard.push(finish(rod([lx, H + 0.015, lz], [lx, H + 0.37, lz], 0.0065, 0.0065, 10), brass));
  hard.push(finish(turned([[0.125, 0.3], [0.121, 0.325], [0.1, 0.362], [0.06, 0.387], [0.015, 0.396], [0, 0.397]], 24).translate(lx, H, lz), { color: '#21402f', rough: 0.28 }));
  const glow = finish(turned([[0, 0.388], [0.015, 0.387], [0.058, 0.379], [0.096, 0.355], [0.117, 0.323], [0.1235, 0.3]], 24).translate(lx, H, lz), { color: '#ffd9a0', rough: 1, shade: () => 4 });
  hard.push(glow);
  hard.push(finish(new THREE.SphereGeometry(0.026, 10, 6).translate(lx, H + 0.335, lz), { color: '#ffe3b8', rough: 1, shade: () => 9 }));

  // Dark puck under the status lamp.
  const { x: bx, y: by, z: bz } = BOSS_STATUS;
  hard.push(finish(turned([[0, 0], [0.0195, 0], [0.0205, 0.001], [0.0205, by - 0.0015], [0.019, by], [0, by]], 18).translate(bx, H, bz), { color: '#1f2322', rough: 0.45 }));
  return { wood: merge(wood), hard: merge(hard) };
}

/**
 * Swivel chair in the spirit of 1960: a thin white shell, slate wool pads, a polished column on a star base.
 * Faces +z. The seat pad's top is at 0.46 m and the back reaches 0.86 m.
 * simple: a coarser copy for rooms seen through two doors.
 */
export function chairGeometry(simple = false) {
  const round = (n) => (simple ? 2 : n);
  const rings = simple ? 2 : 3;
  const parts = [];
  const shell = { color: '#cbcbc0', rough: 0.36 };
  const wool = '#38474f';

  // Seat: pad in a shallow tray that turns up at the sides.
  const dish = (lift) => (x, y, z) => [x, y + 0.055 * (x / 0.25) ** 2 * lift + 0.03 * Math.max(0, -z / 0.24) ** 2 * lift - 0.02 * Math.max(0, z / 0.24) ** 3, z];
  parts.push(finish(deform(plate(roundedRect(0.455, 0.44, 0.16, round(5)), 0.052, 0.024, { seg: simple ? 1 : 2, rings }), dish(0.55)).translate(0, 0.434, 0.005), {
    color: wool, rough: 0.94, shade: (x, y, z, ny) => (0.62 + 0.38 * smooth(-0.3, 0.6, ny)) * (0.82 + 0.18 * smooth(-0.2, 0, z)),
  }));
  parts.push(finish(deform(plate(roundedRect(0.505, 0.485, 0.18, round(5)), 0.016, 0.007, { seg: 1, rings }), dish(0.95)).translate(0, 0.404, 0), {
    ...shell, shade: (x, y, z, ny) => (ny < -0.2 ? 0.42 : 0.9),
  }));

  // Back: wrapped around the sitter and leaning away.
  const wrap = (radius, lean) => (x, y, z) => {
    const a = x / radius;
    const r = radius + z;
    return [Math.sin(a) * r, y, radius - Math.cos(a) * r - lean * (y + 0.2) - 0.05 * Math.max(0, -y / 0.2) ** 2 * -1];
  };
  const backAt = (g) => g.translate(0, 0.675, -0.222);
  const backPad = slab(roundedRect(0.41, 0.33, [0.13, 0.13, 0.11, 0.11], round(7)), 0.044, 0.02, { seg: simple ? 1 : 2, rings });
  const backShell = slab(roundedRect(0.465, 0.385, [0.155, 0.155, 0.13, 0.13], round(7)), 0.015, 0.0065, { seg: 1, rings });
  // Slabs bend towards -z, so turn them to hug +z instead.
  const hug = (g, off) => backAt(deform(g.rotateY(Math.PI).translate(0, 0, off), (x, y, z) => { const [a, b, c] = wrap(0.36, 0)(x, y, -z); return [a, b, c - 0.16 * (y + 0.19)]; }));
  parts.push(finish(hug(backPad, 0.03), { color: wool, rough: 0.94, shade: (x, y, z) => 0.68 + 0.32 * smooth(0.5, 0.74, y) }));
  parts.push(finish(hug(backShell, 0), { ...shell, shade: (x, y) => 0.72 + 0.28 * smooth(0.48, 0.7, y) }));

  // Spine joining back and seat.
  const steel = { color: '#c4c8c8', rough: 0.2, metal: 1 };
  const spine = new THREE.CatmullRomCurve3([[0, 0.385, -0.03], [0, 0.375, -0.17], [0, 0.42, -0.262], [0, 0.56, -0.262], [0, 0.64, -0.262]].map((p) => new THREE.Vector3(...p)));
  parts.push(finish(new THREE.TubeGeometry(spine, 9, 0.012, 6).scale(1.9, 1, 1), { ...steel, shade: () => 0.8 }));

  // Column and five-star base on soft castors.
  parts.push(finish(softBox(0.17, 0.028, 0.17, 0.01).translate(0, 0.383, 0), { color: '#26282a', rough: 0.6, shade: () => 0.7 }));
  parts.push(finish(rod([0, 0.2, 0], [0, 0.375, 0], 0.014, 0.014, 8), { ...steel, shade: () => 0.75 }));
  parts.push(finish(turned([[0.034, 0.07], [0.034, 0.1], [0.024, 0.125], [0.022, 0.26], [0.018, 0.265]], 12), { ...steel, shade: (x, y) => 0.55 + 0.3 * smooth(0.05, 0.25, y) }));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const leg = rod([0, 0.128, 0.02], [0, 0.092, 0.275], 0.0205, 0.0115, simple ? 4 : 8).scale(1, 0.72, 1);
    parts.push(finish(leg.rotateY(a), { ...steel, rough: 0.26, shade: (x, y, z, ny) => (ny < -0.3 ? 0.35 : 0.72) }));
    const wx = Math.sin(a) * 0.262;
    const wz = Math.cos(a) * 0.262;
    parts.push(finish(new THREE.CylinderGeometry(0.0235, 0.0235, 0.03, simple ? 5 : 10).rotateZ(Math.PI / 2).rotateY(a * 2.7).translate(wx, 0.0235, wz), { color: '#1b1d1e', rough: 0.55 }));
    if (!simple) parts.push(finish(rod([wx, 0.03, wz], [wx, 0.062, wz], 0.007, 0.007, 5), { ...steel, shade: () => 0.5 }));
  }
  return merge(parts);
}
