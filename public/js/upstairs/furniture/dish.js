// The one thing on the long wall in the east: a shallow dish of beaten bronze, nearly as tall as you are. It is dark at the rim and
// polished in the middle, and because it is hollow it gathers the lit garden and hands it back upside down.
import * as THREE from 'three';
import { HALL } from '../plan.js';
import { noise } from '../../people/util.js';
import { turned } from '../../world/geo.js';
import { ring, range, mix, smooth, circle, contact } from './shapes.js';

const rad = Math.PI / 180;
const AT = 142 * rad; // on the wall you see behind the garden when you look up from the desk
const R = 1.02;
const HEIGHT = 1.62; // its middle, at the height of your eyes
const DEEP = 0.13;
const wall = ring(HALL.x, HALL.z, HALL.r, AT);

export function dish(pile, shade) {
  const hollow = (r) => 0.035 + DEEP * (r / R) ** 2; // how far it stands off the wall
  const front = range(15, (i) => { const r = 0.004 + (R - 0.004) * (i / 14); return [r, hollow(r)]; });
  const edge = hollow(R);
  const g = turned([...front, [R + 0.004, edge + 0.0035], [R + 0.009, edge + 0.002], [R + 0.01, edge - 0.004], [R - 0.02, edge - 0.02], [R - 0.16, 0.03]].reverse(), 112);
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + 3, p.getZ(i) + 3);
  // Lathes turn around y: lay it on its back edge so that the hollow looks into the room.
  g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2));
  const patina = (x, y) => { const r = Math.hypot(x, y) / R; return mix(1.1, 0.42, smooth(0.35, 1.02, r + 0.1 * noise(x * 2.1, y * 2.1) + 0.05 * noise(x * 7, y * 7))); };
  pile.add(g, ['beaten', { color: '#b98f60', rough: 0.3, metal: 1 }], { shade: patina });
  g.applyMatrix4(wall.matrix(0, HEIGHT, 0));
  // Its shadow: the light comes from above, so it hangs a little lower.
  const below = contact(circle(R * 0.97, 64), 0.3, 0.42, 0.006, 1).rotateX(Math.PI / 2).translate(0, HEIGHT - 0.075, 0);
  below.setAttribute('normal', below.attributes.position.clone());
  shade.push(wall.bend(below));
}
