// The MacBook Pro on every desk. Its own coordinates: hinge line on x at the origin, +z towards the person.
import * as THREE from 'three';
import { roundedRect, plate, rod, softBox, mapUv, merge } from './geo.js';
import { LAPTOP_ART } from './textures.js';

const W = 0.3557;
const D = 0.24;
const BASE_T = 0.0112;
const LID_T = 0.0044;
const PIVOT = { y: 0.0136, z: 0.007 };
const OPEN_ANGLE = THREE.MathUtils.degToRad(110);
export const LAPTOP = { w: W, d: D };
/** The lid's outer face, for stickers: size, height, and how far its middle sits from the hinge. */
export const LID_FACE = { w: W, d: D, y: 0.0006 + LID_T + 0.0002, z: -PIVOT.z };
export const DISPLAY = { w: 0.342, h: 0.342 / 1.6 };

const { deckH, lidTop, lidScale } = LAPTOP_ART;
// Plain patches in the texture: glass-black and bare metal (see laptopTextures).
const GLASS = LAPTOP_ART.glassUv;
const METAL = LAPTOP_ART.metalUv;

export function laptopBaseGeometry() {
  const body = plate(roundedRect(W, D, 0.0125, 4), BASE_T, 0.0022, { seg: 2 }).translate(0, 0.0014 + BASE_T / 2, D / 2);
  const { rim } = body.userData;
  mapUv(body, (x, y, z, nx, ny, nz, i) => (i >= rim && ny > 0 ? [x / W + 0.5, 1 - (z / D) * deckH] : METAL));
  const parts = [body];
  for (const x of [-0.14, 0.14]) for (const z of [0.022, D - 0.022]) parts.push(solidUv(softBox(0.022, 0.0016, 0.012, 0).translate(x, 0.0008, z), GLASS));
  parts.push(solidUv(rod([-0.128, PIVOT.y - 0.003, PIVOT.z - 0.002], [0.128, PIVOT.y - 0.003, PIVOT.z - 0.002], 0.0052, 0.0052, 8), GLASS));
  return merge(parts);
}

/** The lid lies closed here, with the hinge as origin. setLid() turns it. */
export function laptopLidGeometry() {
  const lid = plate(roundedRect(W, D, 0.0125, 4), LID_T, 0.0016, { seg: 1 }).translate(0, 0.0006 + LID_T / 2, D / 2 - PIVOT.z);
  const { rim } = lid.userData;
  mapUv(lid, (x, y, z, nx, ny, nz, i) => {
    if (i < rim) return METAL;
    if (ny < 0) return GLASS;
    return [(x / W + 0.5) * lidScale, 1 - lidTop - ((z + PIVOT.z) / D) * lidScale * (D / W)];
  });
  // The camera notch hangs over the top of the display.
  const top = D - PIVOT.z - 0.0085;
  const notch = plate(roundedRect(0.032, 0.0098, [0.0004, 0.0004, 0.0024, 0.0024], 3), 0.0008, 0.0001, { seg: 1 }).translate(0, 0.0003, top + 0.0049 - 0.0068);
  return merge([lid, solidUv(notch, GLASS)]);
}

const solidUv = (g, uv) => mapUv(g, () => uv);

const AXIS_X = new THREE.Vector3(1, 0, 0);
const lidLocal = new THREE.Matrix4();
/** Lid matrix for an opening of 0..1, given the laptop's own matrix. */
export function setLid(out, laptopMatrix, amount) {
  lidLocal.makeRotationAxis(AXIS_X, -OPEN_ANGLE * amount).setPosition(0, PIVOT.y, PIVOT.z);
  return out.multiplyMatrices(laptopMatrix, lidLocal);
}

/** The display's place in the lid: its up is away from the hinge, its front is the lid's inner side. */
export const DISPLAY_IN_LID = new THREE.Matrix4()
  .makeBasis(AXIS_X, new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0))
  .setPosition(0, 0.0002, D - PIVOT.z - 0.0085 - DISPLAY.h / 2);

export const displayGeometry = () => new THREE.PlaneGeometry(DISPLAY.w, DISPLAY.h);
