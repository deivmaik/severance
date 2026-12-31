// A map of the clouds around the towers, painted once. Red: the clouds rise a little where they meet a wall.
// Green: the shadows that the towers throw across the sea of clouds, long and to the left.
import * as THREE from 'three';
import { CLOUD_SUN } from './light.js';
import { GROUND } from './glsl.js';

export function paintGround(towers) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.fillStyle = 'rgb(0, 255, 0)';
  c.fillRect(0, 0, size, size);
  const k = size / GROUND.size;
  const flat = Math.hypot(CLOUD_SUN[0], CLOUD_SUN[2]);
  const away = [-CLOUD_SUN[0] / flat, -CLOUD_SUN[2] / flat];
  c.lineCap = 'round';
  c.globalCompositeOperation = 'multiply';
  for (const t of towers) {
    const x = (t.x - GROUND.x) * k;
    const y = (t.z - GROUND.z) * k;
    const long = (Math.max(0, t.top + 48) / (CLOUD_SUN[1] / flat)) * k;
    for (const [wide, dark, reach] of [[2.3, 0.2, 1], [1.7, 0.3, 0.97], [1.1, 0.4, 0.92]]) {
      const fade = c.createLinearGradient(x, y, x + away[0] * long, y + away[1] * long);
      fade.addColorStop(0, `rgba(255, 20, 255, ${dark})`);
      fade.addColorStop(1, `rgba(255, 20, 255, ${dark * 0.45})`);
      c.strokeStyle = fade;
      c.lineWidth = t.r * wide * k;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + away[0] * long * reach, y + away[1] * long * reach);
      c.stroke();
    }
  }
  c.globalCompositeOperation = 'lighter';
  for (const t of towers) {
    const [x, y, r] = [(t.x - GROUND.x) * k, (t.z - GROUND.z) * k, (t.r * 1.5 + 26) * k];
    const swell = c.createRadialGradient(x, y, t.r * 0.6 * k, x, y, r);
    swell.addColorStop(0, 'rgb(230, 0, 0)');
    swell.addColorStop(0.45, 'rgb(110, 0, 0)');
    swell.addColorStop(1, 'rgb(0, 0, 0)');
    c.fillStyle = swell;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  return map;
}
