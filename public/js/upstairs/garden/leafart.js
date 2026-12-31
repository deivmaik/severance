// Every leaf of the garden, drawn once on one canvas: three sprays of a Japanese maple, a single fallen leaf, the frond
// of a fern, and a plain patch for grass. The colour of a plant comes from its corners; what is
// drawn here is only lighter and darker, with fine veins.
import * as THREE from 'three';
import { seeded, lerp } from './noise.js';

/** Where each drawing sits: [u0, v0, u1, v1], v upwards. Stems start at the middle of the lower edge. */
export const ART = {
  sprays: [[0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1], [0, 0, 0.5, 0.5]],
  leaf: [0.75, 0.25, 1, 0.5],
  fern: [0.5, 0, 0.75, 0.5],
  plain: [0.88, 0.235],
};
const SIZE = 1024;

export function drawLeaves() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const c = canvas.getContext('2d');
  const rand = seeded(7);
  const box = (b, fn) => {
    c.save();
    c.beginPath();
    c.rect(b[0] * SIZE + 2, (1 - b[3]) * SIZE + 2, (b[2] - b[0]) * SIZE - 4, (b[3] - b[1]) * SIZE - 4);
    c.clip();
    c.translate(((b[0] + b[2]) / 2) * SIZE, (1 - b[1]) * SIZE);
    c.scale(SIZE, -SIZE); // one unit is the whole canvas, y upwards from the stem
    fn(b[2] - b[0], b[3] - b[1]);
    c.restore();
  };
  const grey = (v, warm = 0) => `rgb(${Math.round(255 * Math.min(1, v + warm))},${Math.round(255 * v)},${Math.round(255 * Math.max(0, v - warm * 1.5))})`;

  /** A maple leaf with seven pointed fingers. It hangs from (0, 0) and points up. */
  function maple(x, y, turn, size, tone) {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(size, size);
    const fingers = [[-2.25, 0.42], [-1.45, 0.72], [-0.7, 0.93], [0, 1], [0.7, 0.93], [1.45, 0.72], [2.25, 0.42]];
    const shape = () => {
      c.beginPath();
      fingers.forEach(([a0, l0], i) => {
        const a = a0 + (rand() - 0.5) * 0.1;
        const l = l0 * lerp(0.92, 1.06, rand());
        const at = (r, off) => [Math.sin(a + off) * r * l, Math.cos(a + off) * r * l];
        const [sx, sy] = at(0.24, -0.4);
        if (i) c.lineTo(sx, sy); else c.moveTo(0, 0);
        c.quadraticCurveTo(...at(0.62, -0.3), ...at(0.8, -0.085));
        c.quadraticCurveTo(...at(0.92, -0.03), ...at(1, 0));
        c.quadraticCurveTo(...at(0.92, 0.03), ...at(0.8, 0.085));
        c.quadraticCurveTo(...at(0.62, 0.3), ...at(0.24, 0.4));
      });
      c.closePath();
    };
    const shade = c.createRadialGradient(0, 0.05, 0.03, 0, 0.05, 1);
    shade.addColorStop(0, grey(tone * 0.86));
    shade.addColorStop(0.55, grey(tone));
    shade.addColorStop(1, grey(tone * 0.94, 0.05));
    c.fillStyle = shade;
    shape();
    c.fill();
    c.strokeStyle = grey(Math.min(1, tone * 1.2), 0.03);
    c.lineCap = 'round';
    for (const [a, l] of fingers) {
      c.lineWidth = 0.017;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.sin(a) * l * 0.9, Math.cos(a) * l * 0.9);
      c.stroke();
      c.lineWidth = 0.007;
      for (let k = 0.35; k < 0.8; k += 0.13) {
        for (const side of [-1, 1]) {
          c.beginPath();
          c.moveTo(Math.sin(a) * l * k, Math.cos(a) * l * k);
          c.lineTo(Math.sin(a + side * 0.16) * l * (k + 0.13), Math.cos(a + side * 0.16) * l * (k + 0.13));
          c.stroke();
        }
      }
    }
    c.restore();
  }
  const twig = (points, width) => {
    c.strokeStyle = 'rgb(150,112,84)';
    c.lineWidth = width;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(points[0], points[1]);
    c.quadraticCurveTo(points[2], points[3], points[4], points[5]);
    c.stroke();
  };

  // Sprays: opposite pairs of leaves along a thin twig and one at its end, each a little different.
  const plans = [
    [[-0.1, 0.12, 1.15, 0.13], [0.09, 0.15, -1.0, 0.14], [-0.085, 0.24, 0.72, 0.15], [0.1, 0.27, -0.62, 0.145], [0.01, 0.31, 0.05, 0.17]],
    [[-0.07, 0.1, 1.35, 0.14], [0.11, 0.2, -0.95, 0.155], [-0.09, 0.27, 0.6, 0.165], [0.06, 0.33, -0.25, 0.15]],
    [[0.09, 0.09, -1.3, 0.125], [-0.1, 0.17, 0.95, 0.15], [0.1, 0.23, -0.7, 0.15], [-0.06, 0.29, 0.35, 0.15], [0.05, 0.345, -0.15, 0.135]],
  ];
  ART.sprays.forEach((b, i) => box(b, () => {
    twig([0, 0, 0.012 * (i - 1), 0.16, 0.0, 0.33], 0.0035);
    for (const [x, y, turn, size] of plans[i]) {
      twig([0, Math.max(0.02, y - 0.07), x * 0.4, y - 0.03, x, y], 0.0022);
      maple(x, y, turn, size, lerp(0.74, 0.9, rand()));
    }
  }));
  box(ART.leaf, () => { twig([0.008, 0.002, 0.012, 0.04, 0, 0.09], 0.004); maple(0, 0.085, 0.04, 0.145, 0.85); });

  // Fern: pairs of feathers that get shorter towards the tip, each cut into small lobes.
  box(ART.fern, (w, h) => {
    twig([0, 0, 0.004, h * 0.5, 0, h * 0.98], 0.0042);
    const n = 30;
    for (let i = 0; i < n; i++) {
      const t = (i + 1.2) / (n + 1);
      const y = t * h * 0.98;
      const reach = w * 0.46 * Math.sin(Math.min(1, t * 2.6 + 0.25) * Math.PI * 0.5) * (1 - t ** 2.2) + 0.004;
      for (const side of [-1, 1]) {
        c.fillStyle = grey(lerp(0.72, 0.9, rand()));
        const rise = reach * 0.34;
        const lobes = 9;
        for (let k = 0; k < lobes; k++) {
          const s = (k + 0.4) / lobes;
          const r = (h / n) * 0.46 * (1 - s * 0.72);
          c.beginPath();
          c.ellipse(side * reach * s, y + rise * s, reach / lobes * 0.72, r, side * 0.5, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  });
  const [px, py] = ART.plain;
  c.fillStyle = 'rgb(225,225,225)';
  c.fillRect((px - 0.012) * SIZE, (1 - py - 0.012) * SIZE, 0.024 * SIZE, 0.024 * SIZE);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.premultiplyAlpha = true; // so that the empty canvas does not darken the edge of a leaf; the shader divides again
  texture.anisotropy = 8;
  return texture;
}
