// The oldest kind of captcha: letters bent out of shape, and two words from a badly scanned book. What to type is worked out
// without a page; the drawing is on a canvas.
import { chance } from './chance.js';

export const SIZE = { w: 320, h: 96 };

// Only what stays readable when it is bent: no 0 and O, no 1, I and l, no 5 and S, no 2 and Z, no g, q and 9.
const SIGNS = [...'ADEFHKMNPRTWXYadefhkmnrtwxy347'];
const WORDS = ('upon morning inquiry lantern orchard pencil biscuit railway captain velvet marble window copper weather island button kettle winter '
  + 'mirror ladder pepper cousin garden silver thunder carpet letter Monday waffle melon corridor elevator goat finger sweater memory manager Thursday').split(' ');

/** Six letters and numbers. */
export const codeOf = (seed) => { const rnd = chance(seed); return Array.from({ length: 6 }, () => rnd.pick(SIGNS)).join(''); };
/** Two different words. */
export const wordsOf = (seed) => chance(seed).shuffle(WORDS).slice(0, 2).join(' ');
/** Capitals and spaces do not count: nobody can tell them apart in there. */
export const isSame = (typed, text) => typed.replace(/\s+/g, '').toLowerCase() === text.replace(/\s+/g, '').toLowerCase();

const INKS = ['#273c75', '#7a2b2b', '#1f5a3c', '#4b3378', '#333a40'];

/** An empty canvas of w by h (css pixels) and its pen. */
function sheet(w, h, k, canvas = document.createElement('canvas')) {
  canvas.width = Math.round(w * k);
  canvas.height = Math.round(h * k);
  const g = canvas.getContext('2d');
  g.scale(k, k);
  return [canvas, g];
}
const ratio = () => Math.min(3, Math.max(2, Math.ceil(globalThis.devicePixelRatio || 1)));

/** Draws a sheet onto g, bent like a flag: every column goes up or down a little, then every row left or right. */
function bend(g, from, { w, h }, k, rnd, up, side) {
  const [mid, m] = sheet(w, h, k);
  const [a, b, c] = [rnd.from(0, 6.3), rnd.from(0, 6.3), rnd.from(0, 6.3)];
  const step = 1 / k;
  for (let x = 0; x < w; x += step) m.drawImage(from, x * k, 0, 1, h * k, x, up * (Math.sin(x / 27 + a) + 0.5 * Math.sin(x / 11 + b)), step, h);
  for (let y = 0; y < h; y += step) g.drawImage(mid, 0, y * k, w * k, 1, side * Math.sin(y / 13 + c), y, w, step);
}

function wave(g, rnd, { w, h }, color, width) {
  const y = rnd.from(h * 0.3, h * 0.7);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-4, y + rnd.from(-14, 14));
  g.bezierCurveTo(w * 0.3, y + rnd.from(-34, 34), w * 0.65, y + rnd.from(-34, 34), w + 4, y + rnd.from(-14, 14));
  g.stroke();
}

export function drawCode(canvas, code, seed) {
  const k = ratio();
  const { w, h } = SIZE;
  const rnd = chance(seed + 7000);
  const [, g] = sheet(w, h, k, canvas);
  const ink = rnd.pick(INKS);
  const paper = g.createLinearGradient(0, 0, w, h);
  paper.addColorStop(0, '#e6ecf4');
  paper.addColorStop(1, '#f6f1e2');
  g.fillStyle = paper;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgb(90 110 150 / 0.22)';
  g.lineWidth = 1;
  g.beginPath();
  for (let x = rnd.from(0, 12); x < w; x += 12) { g.moveTo(x, 0); g.lineTo(x + 8, h); }
  for (let y = rnd.from(0, 12); y < h; y += 12) { g.moveTo(0, y); g.lineTo(w, y + 5); }
  g.stroke();

  const [flat, f] = sheet(w, h, k);
  f.fillStyle = ink;
  f.textAlign = 'center';
  f.textBaseline = 'middle';
  const wide = (w - 44) / code.length;
  [...code].forEach((sign, i) => {
    f.save();
    f.translate(22 + wide * (i + 0.5) + rnd.from(-2, 2), h / 2 + rnd.from(-6, 6));
    f.rotate(rnd.from(-0.3, 0.3));
    f.scale(rnd.from(0.92, 1.12), 1);
    f.font = `${rnd.pick(['700', '400 italic', '700 italic']).split(' ').reverse().join(' ')} ${Math.round(rnd.from(47, 56))}px ${rnd.pick(['Georgia, serif', '"Times New Roman", serif', 'Verdana, sans-serif', '"Courier New", monospace'])}`;
    f.fillText(sign, 0, 2);
    f.restore();
  });
  bend(g, flat, SIZE, k, rnd, 4.5, 3);
  for (let i = 0; i < 3; i++) wave(g, rnd, SIZE, ink, rnd.from(1.2, 2.4));
  for (let i = 0; i < 340; i++) { g.fillStyle = rnd() < 0.7 ? ink : '#fff'; g.globalAlpha = rnd.from(0.3, 0.8); g.fillRect(rnd() * w, rnd() * h, rnd.from(0.8, 1.9), rnd.from(0.8, 1.9)); }
  g.globalAlpha = 1;
}

export function drawWords(canvas, words, seed) {
  const k = ratio();
  const { w, h } = SIZE;
  const rnd = chance(seed + 9000);
  const [, g] = sheet(w, h, k, canvas);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, w, h);
  const [flat, f] = sheet(w, h, k);
  f.fillStyle = '#101010';
  f.textBaseline = 'middle';
  const parts = words.split(' ');
  let size = 48;
  const font = () => { f.font = `${size}px "Times New Roman", Times, serif`; };
  const gap = 26;
  for (font(); parts.reduce((sum, p) => sum + f.measureText(p).width, gap) > w - 34; size--) font();
  let x = (w - parts.reduce((sum, p) => sum + f.measureText(p).width, gap)) / 2;
  const spots = parts.map((part, i) => {
    const wide = f.measureText(part).width;
    f.save();
    f.translate(x + wide / 2, h / 2 + rnd.from(-5, 5));
    f.rotate(rnd.from(-0.07, 0.07));
    f.transform(1, 0, rnd.from(-0.16, 0.16), 1, 0, 0);
    f.textAlign = 'center';
    f.fillText(part, 0, 0);
    if (i) { f.lineWidth = 0.7; f.strokeStyle = '#101010'; f.strokeText(part, 0.4, 0.4); } // too much ink on the old press
    f.restore();
    x += wide + gap;
    return [x - gap - wide / 2, wide];
  });
  bend(g, flat, SIZE, k, rnd, 3.4, 2.4);
  // One word has been worn by a hundred years on a shelf, the other one was spoilt on purpose.
  const [old, blot] = rnd.shuffle(spots);
  for (let i = 0; i < 260; i++) { g.fillStyle = '#fff'; g.globalAlpha = rnd.from(0.5, 1); g.fillRect(old[0] + rnd.from(-0.55, 0.55) * old[1], rnd() * h, rnd.from(0.5, 1.7), rnd.from(0.5, 1.7)); }
  for (let i = 0; i < 70; i++) { g.fillStyle = '#222'; g.globalAlpha = rnd.from(0.3, 0.8); g.fillRect(old[0] + rnd.from(-0.6, 0.6) * old[1], rnd() * h, rnd.from(0.5, 1.5), rnd.from(0.5, 1.5)); }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'difference'; // black turns white in there, and white turns black
  g.fillStyle = '#fff';
  g.beginPath();
  g.ellipse(blot[0] + rnd.from(-0.2, 0.2) * blot[1], h / 2 + rnd.from(-6, 6), Math.min(34, blot[1] * 0.34), rnd.from(20, 27), rnd.from(-0.4, 0.4), 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'source-over';
  wave(g, rnd, { w, h }, '#101010', 1.6);
}
