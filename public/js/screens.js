// The picture on a 3D laptop. A big-type version of the page in panel.js: same desktop, menu bar,
// window and amber answer area, so flying into a screen feels like one move.
import * as THREE from 'three';

const W = 768;
const H = 480;
// The same colors as css/tokens.css.
const C = {
  desk: '#1c4a37', paper: '#f5f7f4', bar: '#e8ede9', line: '#c3cdc6', ink: '#15201b', ink2: '#47574f',
  greenSoft: '#dbe7df', green: '#1c4a37', amber: '#f0ae1f', red: '#9c372e', redSoft: '#f4e0dd', off: '#b5c0b9',
};
const UI = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
const WIN = { x: 14, y: 40, w: W - 28, h: H - 54 };
const PAD = 30;
const LEFT = WIN.x + PAD;
const INNER = WIN.w - PAD * 2;

const STATUS_COLOR = { working: C.green, needs_you: C.amber, done: C.green, idle: C.off, failed: C.red };
const BIG = {
  done: { word: 'Done', fill: C.greenSoft, ink: C.green },
  failed: { word: 'Failed', fill: C.redSoft, ink: C.red },
};
const ASKING = { question: 'Has a question', permission: 'Asks for permission', plan: 'Has a plan to approve', ask: 'Finished, with a question' };

/** One line, cut with an ellipsis when it is too wide. */
function fit(g, text, width) {
  if (g.measureText(text).width <= width) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (g.measureText(`${text.slice(0, mid)}…`).width <= width) lo = mid; else hi = mid - 1;
  }
  return `${text.slice(0, lo).trimEnd()}…`;
}

function wrap(g, text, width, maxLines) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  while (words.length) {
    const next = line ? `${line} ${words[0]}` : words[0];
    if (!line || g.measureText(next).width <= width) { line = next; words.shift(); continue; }
    if (lines.length === maxLines - 1) break;
    lines.push(fit(g, line, width)); // one long word can be wider than the line
    line = '';
  }
  lines.push(fit(g, words.length ? `${line} ${words.join(' ')}` : line, width));
  return lines;
}

/** Markdown signs mean nothing in a painted line. */
const plain = (text) => (text ?? '').slice(0, 300).replace(/^\s*[-+]\s+/gm, '').replace(/[*`#]/g, '').replace(/\s+/g, ' ').trim();

/** Everything the picture shows, and nothing else, so equal views never repaint. */
function viewOf(agent) {
  const { pending, plan, preview, status } = agent;
  const last = preview.filter((p) => p.text).slice(-3).map((p) => ({ kind: p.kind, text: plain(p.text) }));
  return {
    title: plain(agent.title),
    status,
    line: plain(agent.statusText),
    plan: plan.map((p) => p.status),
    asking: pending ? ASKING[pending.kind] : null,
    ask: pending ? plain(pending.questions?.[0]?.question ?? pending.summary ?? pending.ask ?? (pending.plan ?? '').split('\n').find((l) => l.trim())) : null,
    last: status === 'working' ? last : [],
    said: BIG[status] ? last.findLast((p) => p.kind === 'agent')?.text ?? '' : '',
  };
}

export function createScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d', { alpha: false });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  let shown = '';

  return {
    texture,
    /** Returns true when the picture was painted again (one texture upload). */
    draw(agent) {
      const view = viewOf(agent);
      const key = JSON.stringify(view);
      if (key === shown) return false;
      shown = key;
      paint(g, view);
      texture.needsUpdate = true;
      return true;
    },
    dispose() { texture.dispose(); },
  };
}

function paint(g, v) {
  g.textBaseline = 'alphabetic';
  g.fillStyle = C.desk;
  g.fillRect(0, 0, W, H);

  // Menu bar and notch
  g.fillStyle = C.bar;
  g.fillRect(0, 0, W, 28);
  g.fillStyle = '#0a0c0b';
  g.beginPath();
  g.roundRect(W / 2 - 58, -10, 116, 32, 9);
  g.fill();
  g.fillStyle = C.ink;
  g.beginPath();
  g.arc(24, 14, 6, 0, 7);
  g.fill();

  // Window. Everything inside is clipped to its rounded corners.
  g.save();
  g.beginPath();
  g.roundRect(WIN.x, WIN.y, WIN.w, WIN.h, 12);
  g.clip();
  g.fillStyle = C.paper;
  g.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);

  g.fillStyle = C.line;
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.arc(LEFT + 8 + i * 22, WIN.y + 40, 8, 0, 7);
    g.fill();
  }
  g.font = `600 38px ${UI}`;
  g.fillStyle = v.status === 'idle' ? C.ink2 : C.ink;
  const waits = v.status === 'needs_you';
  const lines = wrap(g, v.title, INNER - 82, 2);
  let y = WIN.y + 54;
  for (const line of lines) { g.fillText(line, LEFT + 82, y); y += 44; }

  if (waits) paintBlock(g, y - 14, { fill: C.amber, ink: C.ink, word: 'Needs you', small: v.asking, text: v.ask });
  else if (BIG[v.status]) paintBlock(g, y - 14, { ...BIG[v.status], text: v.said || v.line });
  else paintWork(g, y, v);
  g.restore();
}

/** One big colored area, for the states you should recognize from across the room. */
function paintBlock(g, top, { fill, ink, word, small, text }) {
  const bottom = WIN.y + WIN.h;
  g.fillStyle = fill;
  g.fillRect(WIN.x, top, WIN.w, bottom - top);
  g.fillStyle = ink;
  g.font = `700 92px ${UI}`;
  let y = top + 100;
  g.fillText(word, LEFT - 4, y);
  if (small) {
    g.font = `600 34px ${UI}`;
    y += 52;
    g.fillText(small, LEFT, y);
  }
  g.fillStyle = C.ink;
  g.font = `400 34px ${UI}`;
  y += small ? 45 : 60;
  for (const line of wrap(g, text ?? '', INNER, Math.max(1, Math.floor((bottom - y - 18) / 42) + 1))) {
    g.fillText(line, LEFT, y);
    y += 42;
  }
}

function paintWork(g, y, v) {
  g.fillStyle = STATUS_COLOR[v.status];
  g.beginPath();
  g.arc(LEFT + 9, y - 6, 9, 0, 7);
  g.fill();
  g.font = `500 32px ${UI}`;
  g.fillStyle = v.status === 'idle' ? C.ink2 : C.green;
  g.fillText(fit(g, v.line || 'Working', INNER - 32), LEFT + 32, y + 4);
  y += 30;

  if (v.plan.length) {
    const label = `${v.plan.filter((s) => s === 'completed').length} of ${v.plan.length}`;
    g.font = `600 26px ${UI}`;
    const labelW = g.measureText(label).width;
    const gap = 6;
    const w = (INNER - labelW - 20 + gap) / v.plan.length - gap;
    v.plan.forEach((s, i) => {
      const x = LEFT + i * (w + gap);
      g.fillStyle = s === 'completed' ? C.green : C.line;
      g.fillRect(x, y, w, 14);
      if (s === 'in_progress') { g.fillStyle = C.green; g.fillRect(x, y, w / 2, 14); }
    });
    g.fillStyle = C.ink2;
    g.fillText(label, LEFT + INNER - labelW, y + 16);
    y += 34;
  }

  // The last lines sit at the bottom, newest last, as in the real conversation.
  const step = 48;
  const bottom = WIN.y + WIN.h - 24;
  const room = Math.floor((bottom - y - 12) / step);
  const last = room > 0 ? v.last.slice(-room) : [];
  let ly = bottom - (last.length - 1) * step;
  for (const p of last) {
    if (p.kind === 'you') {
      g.fillStyle = C.greenSoft;
      g.beginPath();
      g.roundRect(LEFT - 12, ly - 33, INNER + 24, 44, 6);
      g.fill();
    }
    g.fillStyle = p.kind === 'tool' ? C.ink2 : C.ink;
    g.font = `400 31px ${UI}`;
    g.fillText(fit(g, p.text, INNER), LEFT, ly);
    ly += step;
  }
}
