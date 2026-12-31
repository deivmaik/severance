// The two screens on the desk: the MacBook from downstairs in space black, and an ultrawide as thin as a book cover.
import * as THREE from 'three';
import * as laptop from '../../world/laptop.js';
import { laptopTextures } from '../../world/textures.js';
import { laptopMaterial } from '../../world/materials.js';
import { softBox, slab, roundedRect, finish, merge } from '../../world/geo.js';
import { MACBOOK, ULTRAWIDE, DESK } from '../plan.js';
import { sheet, contact, box, mix } from './shapes.js';

/** What a screen shows until somebody puts a picture on it: a calm dusk over dunes. */
function wallpaper() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#1d2429'); sky.addColorStop(0.5, '#6d6257'); sky.addColorStop(0.72, '#c79a6b'); sky.addColorStop(1, '#e2b987');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);
  ['#9a6b45', '#6f4a30', '#432d20', '#1f1712'].forEach((color, i) => {
    const y = 330 + i * 46;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, 512);
    for (let x = 0; x <= 1024; x += 16) g.lineTo(x, y + Math.sin(x * 0.0045 * (1 + i * 0.22) + i * 2.1) * (34 - i * 4) + Math.sin(x * 0.011 + i) * 6);
    g.lineTo(1024, 512);
    g.fill();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const glass = (geometry, map, name) => {
  const m = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.15, 1.15, 1.15), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.userData.screen = name;
  return m;
};

export function screens(pile, shade) {
  const picture = wallpaper();

  // MacBook: base and open lid are one mesh, because it never closes.
  const at = new THREE.Matrix4().makeRotationY(MACBOOK.ry).setPosition(MACBOOK.x, MACBOOK.y + 0.0006, MACBOOK.z);
  const lid = laptop.setLid(new THREE.Matrix4(), at, 1);
  const body = merge([laptop.laptopBaseGeometry().applyMatrix4(at), laptop.laptopLidGeometry().applyMatrix4(lid)]);
  finish(body, { color: '#2c2b2d' });
  const art = laptopTextures(laptop.LAPTOP.w, laptop.LAPTOP.d);
  const material = laptopMaterial(art);
  material.vertexColors = true;
  const computer = new THREE.Mesh(body, material);
  const macbook = glass(laptop.displayGeometry().applyMatrix4(new THREE.Matrix4().multiplyMatrices(lid, laptop.DISPLAY_IN_LID)), picture, 'macbook');
  shade.push(contact(box(laptop.LAPTOP.w - 0.01, laptop.LAPTOP.d - 0.01), 0.045, 0.8, 0.0009).translate(0, 0, laptop.LAPTOP.d / 2).applyMatrix4(at));

  // Ultrawide: bent around a point in front of it. Glass, a black rim no wider than a finger, a bronze back.
  const { w, h, curve: R } = ULTRAWIDE;
  const bent = (x, y, z) => [ULTRAWIDE.x + Math.sin(x / R) * (R - z), ULTRAWIDE.y + y, ULTRAWIDE.z + R - Math.cos(x / R) * (R - z)];
  const face = sheet((u, v) => bent((u - 0.5) * w, (v - 0.5) * h, 0), 32, 1, { flip: true, uv: (u, v) => [u, v] });
  const ultrawide = glass(face, picture, 'ultrawide');
  const shell = (gw, gh, z0, z1, r) => { // a bent plate: front, back and the rim between them
    const pts = roundedRect(gw, gh, r, 4);
    const long = []; // the long sides need points of their own to bend
    pts.forEach((p, i) => { long.push(p); const q = pts[(i + 1) % pts.length]; const n = Math.floor(Math.abs(q.x - p.x) / 0.06); for (let k = 1; k < n; k++) long.push({ ...p, x: mix(p.x, q.x, k / n) }); });
    const g = slab(long, z1 - z0, Math.min(0.0025, (z1 - z0) / 2.2), { seg: 2, rings: 1 });
    return { g, z: (z0 + z1) / 2 };
  };
  const bendTo = ({ g, z }) => {
    const { position: p, normal: n } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) / R; const s = Math.sin(a); const c = Math.cos(a);
      p.setXYZ(i, ...bent(p.getX(i), p.getY(i), p.getZ(i) + z));
      n.setXYZ(i, n.getX(i) * c - n.getZ(i) * s, n.getY(i), n.getX(i) * s + n.getZ(i) * c);
    }
    return g;
  };
  // Flat faces are fans from the middle, which cannot bend: front and back are skins of their own.
  const rimOnly = (part) => { part.g.setIndex([...part.g.index.array].slice(0, (part.g.userData.rim / (6)) * 5 * 6)); return bendTo(part); };
  const plateAt = (gw, gh, z, front) => sheet((u, v) => bent((u - 0.5) * gw, (v - 0.5) * gh, z), 28, 1, { flip: front });
  pile.add(rimOnly(shell(w + 0.012, h + 0.012, -0.006, 0.0006, 0.006)), 'black', { rough: 0.3 });
  pile.add(plateAt(w + 0.008, h + 0.008, -0.0004, true), 'black', { rough: 0.16 });
  pile.add(rimOnly(shell(w - 0.012, h - 0.03, -0.0125, -0.0055, 0.012)), 'bronzeDark');
  pile.add(plateAt(w - 0.022, h - 0.04, -0.0125, false), 'bronzeDark', { rough: 0.38 });

  // The foot: one upright blade and a thin tongue on the wood.
  const { x, y, z } = ULTRAWIDE;
  const low = DESK.h;
  pile.add(softBox(0.09, y - low - 0.02, 0.006, 0.0025, { seg: 2 }).translate(x, (y + low) / 2 + 0.004, z - 0.0165), 'bronze');
  pile.add(slab(roundedRect(0.24, 0.16, 0.0795, 12), 0.0055, 0.002, { seg: 2 }).rotateX(-Math.PI / 2).translate(x, low + 0.00275, z + 0.018), 'bronzeDark', { rough: 0.46 });
  shade.push(contact(roundedRect(0.24, 0.16, 0.0795, 12).map((p) => ({ x: p.x, z: p.y, nx: p.nx, nz: p.ny })), 0.045, 0.75, low + 0.0009).translate(x, 0, z + 0.018));
  return { computer, macbook, ultrawide };
}
