// The words under each picture, painted on a canvas and kept as layers of one texture, and the few cards that stand in
// for a picture. Two inks: red channel is ivory, green channel takes the color of the status in the glass shader.
import * as THREE from 'three';
import { STATUS_LABEL } from '../../hud.js';
import { FACE } from './panels.js';
import { FONT, INK, fit, mark, oneLine } from './type.js';

const W = 1024;
const H = Math.round((W * FACE.band.h) / FACE.band.w);
const PER = W / FACE.band.w; // pixels in one screen width
const LEVELS = 6; // sizes of each caption, from this one down to 32 pixels wide

const SAYS = { needs_you: 0, working: 1.5, failed: 1.5 }; // metres a screen must be wide to say what they do, or what went wrong

/** Everything a caption shows, and nothing else, so equal ones are never painted twice. w: width of the screen in metres. */
export function captionOf(agent, w) {
  return {
    title: oneLine(agent.title) || 'No title',
    status: agent.status,
    word: STATUS_LABEL[agent.status] ?? '',
    what: w >= SAYS[agent.status] ? oneLine(agent.statusText) : '',
    project: oneLine(agent.department),
    // Small screens get larger letters: fewer of them fit, but they can still be read from the chair.
    size: w < 1.1 ? 0.06 : w < 1.9 ? 0.054 : 0.048,
  };
}

/** Under CAM 00, the one that films you. */
export const YOU = { title: 'You', status: 'working', word: 'Working, probably', what: '', project: 'Upstairs', size: 0.06 };

export function createCaptions({ renderer }) {
  // Every caption is painted once and then drawn smaller and smaller, and all sizes are copied into its own layer. Letting
  // the graphics chip make the small sizes would do it for all layers again after each caption, and that takes seconds.
  const sheets = Array.from({ length: LEVELS }, (_, i) => {
    const canvas = document.createElement('canvas');
    canvas.width = W >> i;
    canvas.height = H >> i;
    return { canvas, g: canvas.getContext('2d', { willReadFrequently: true }), texture: new THREE.CanvasTexture(canvas) };
  });
  const at = new THREE.Vector3();
  let texture = null;
  let layers = 0;

  return {
    get texture() { return texture; },
    /** Room for this many. True when it is new and empty. */
    fit(count) {
      const next = count <= 16 ? 16 : count <= 32 ? 32 : 64;
      if (next <= layers) return false;
      layers = next;
      texture?.dispose();
      texture = new THREE.DataArrayTexture(null, W, H, layers);
      Object.assign(texture, { format: THREE.RGFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, anisotropy: 8, flipY: true, needsUpdate: true });
      texture.mipmaps = sheets.map(() => null); // room for all sizes
      texture.source.dataReady = false; // and nothing to fill it with yet
      return true;
    },
    paint(caption, layer) {
      paint(sheets[0].g, caption);
      at.set(0, 0, layer);
      sheets.forEach(({ canvas, g, texture: sheet }, i) => {
        if (i) g.drawImage(sheets[i - 1].canvas, 0, 0, canvas.width, canvas.height);
        renderer.copyTextureToTexture(sheet, texture, null, at, 0, i);
      });
    },
    dispose() { texture?.dispose(); for (const s of sheets) s.texture.dispose(); },
  };
}

const IVORY = (k = 1) => `rgb(${Math.round(255 * k)}, 0, 0)`;
const STATUS = (k = 1) => `rgb(0, ${Math.round(255 * k)}, 0)`;

function paint(g, { title, status, word, what, project, size }) {
  const asks = status === 'needs_you'; // dark words on amber, so all of them are strong
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'alphabetic';
  const big = PER * size;
  const less = big * 0.7;
  const first = H * 0.43;
  const second = H * 0.88;
  g.font = `600 ${big}px ${FONT.ui}`;
  g.fillStyle = IVORY(asks ? 1 : status === 'idle' ? 0.6 : 0.95);
  g.fillText(fit(g, title, W), 0, first);

  g.font = `500 ${less}px ${FONT.ui}`;
  const right = fit(g, project, W * 0.4);
  const rightW = g.measureText(right).width;
  g.fillStyle = IVORY(asks ? 0.88 : 0.42);
  g.fillText(right, W - rightW, second);

  const side = less * 0.74;
  mark(g, status, 0, second - side * 0.97, side, STATUS(), '#000');
  let x = side * 1.5;
  if (word) {
    g.font = `${status === 'working' ? 500 : 600} ${less}px ${FONT.ui}`;
    g.fillStyle = status === 'working' ? IVORY(0.42) : STATUS(); // work goes on: nothing to look at
    g.fillText(word, x, second);
    x += g.measureText(`${word}  `).width;
  }
  if (what) {
    g.font = `500 ${less}px ${FONT.ui}`;
    g.fillStyle = asks ? STATUS(0.94) : status === 'failed' ? STATUS(0.72) : IVORY(0.62);
    g.fillText(fit(g, what, W - rightW - x - less), x, second);
  }
}

// ---------------------------------------------------------------- cards

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A paper sign with a soft shadow, a little crooked. */
function paper(g, w, h, turn, head, line) {
  g.save();
  g.rotate(turn);
  g.shadowColor = 'rgba(0, 0, 0, 0.5)';
  g.shadowBlur = h * 0.12;
  g.shadowOffsetY = h * 0.05;
  g.fillStyle = '#e9e1cf';
  g.fillRect(-w / 2, -h / 2, w, h);
  g.shadowColor = 'transparent';
  g.textAlign = 'center';
  g.fillStyle = INK.ground;
  g.font = `600 ${line ? h * 0.36 : h * 0.52}px ${FONT.label}`;
  g.fillText(head, 0, line ? h * 0.02 : h * 0.18);
  if (line) {
    g.fillStyle = '#6a5f51';
    g.font = `400 ${h * 0.17}px ${FONT.ui}`;
    g.fillText(line, 0, h * 0.29);
  }
  g.restore();
}

/** What hangs in the picture of an empty chair. */
export const lunchSign = () => canvasTexture(480, 240, (g, w, h) => {
  g.translate(w / 2, h / 2);
  paper(g, 352, 112, -0.035, 'Out to lunch');
});

/** A card in place of a picture: a note on the green felt of the desks. */
export const card = (head, line) => canvasTexture(768, 384, (g, w, h) => {
  g.fillStyle = '#17382b';
  g.fillRect(0, 0, w, h);
  g.translate(w / 2, h / 2);
  paper(g, 410, line ? 164 : 124, 0.02, head, line);
});
