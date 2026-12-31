// The picture on the ultrawide: the whole floor at a glance. Who needs you comes first and largest, then how the
// others are doing, project by project. It is painted only when something in it changed, at most once a minute for time.
import * as THREE from 'three';
import { INK, FONT, fit, wrap, mark, oneLine } from './cameras/type.js';

const W = 2048;
const H = 600;
const ROWS = 4; // people in the middle column
const PROJECTS = 6;
const RANK = { needs_you: 0, failed: 1, working: 2, done: 3, idle: 4 };
const TAIL = [['working', 'working'], ['done', 'done'], ['idle', 'idle'], ['failed', 'failed']];
const DID = { failed: 'Failed', done: 'Done', idle: 'Nothing to do' };
const HAPPENED = { working: 'started', done: 'finished', idle: 'has nothing to do', failed: 'stopped with an error' };

const ago = (ms) => {
  const min = Math.max(0, Math.floor(ms / 60000));
  if (min < 1) return 'just now';
  return min < 60 ? `${min} min` : min < 2880 ? `${Math.floor(min / 60)} h` : `${Math.floor(min / 1440)} days`;
};
/** What they ask, in their own words. */
const askOf = ({ pending: p }) => oneLine(p?.questions?.[0]?.question ?? p?.ask ?? p?.summary);
const since = (ms) => { const t = ago(ms); return t === 'just now' ? t : `${t} ago`; };

/** Everything the picture says, and nothing else. now in ms. */
export function overviewOf(agents, now) {
  const of = (status) => agents.filter((a) => a.status === status);
  const oldest = (a, b) => a.statusSince - b.statusSince || (a.id < b.id ? -1 : 1);
  const newest = (a, b) => b.statusSince - a.statusSince || (a.id < b.id ? -1 : 1);
  const waiting = of('needs_you').sort(oldest);
  const failed = of('failed').sort(newest);
  const done = of('done').sort(newest);
  // The middle has room for a whole small team. In a larger one it is for those who wait, and when nobody does, for what you
  // may want to look at: what failed, then what was finished last.
  const isSmall = agents.length <= ROWS;
  const middle = isSmall ? [...waiting, ...failed, ...of('working').sort(oldest), ...done, ...of('idle').sort(oldest)] : waiting.length ? waiting : [...failed, ...done];
  const people = middle.slice(0, ROWS).map((a) => ({
    id: a.id, status: a.status, title: oneLine(a.title) || 'No title', project: oneLine(a.department),
    what: a.status === 'needs_you' ? oneLine(a.statusText) || 'Needs you' : a.status === 'working' ? oneLine(a.statusText) || 'Working' : DID[a.status],
    ask: a.status === 'needs_you' ? askOf(a) : '',
    when: a.status === 'needs_you' || a.status === 'working' ? ago(now - a.statusSince) : since(now - a.statusSince),
  }));
  const projects = new Map();
  for (const a of agents) {
    if (!projects.has(a.departmentId)) projects.set(a.departmentId, { name: oneLine(a.department), people: [] });
    projects.get(a.departmentId).people.push(a);
  }
  const rows = [...projects.values()].sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({
    name: p.name,
    people: p.people.sort((a, b) => RANK[a.status] - RANK[b.status] || (a.id < b.id ? -1 : 1)).map((a) => ({ id: a.id, status: a.status })),
  }));
  const last = isSmall ? null : agents.filter((a) => a.status !== 'needs_you').sort(newest)[0];
  return {
    waiting: waiting.length,
    people,
    more: Math.max(0, waiting.length - ROWS),
    tail: TAIL.map(([status, word]) => ({ status, word, n: of(status).length })).filter((t) => t.n),
    projects: rows.slice(0, PROJECTS),
    hidden: Math.max(0, rows.length - PROJECTS),
    last: last ? { id: last.id, status: last.status, title: oneLine(last.title) || 'No title', did: HAPPENED[last.status] ?? '', when: since(now - last.statusSince) } : null,
    clock: new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
  };
}

export function createOverview() {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  let list = null;
  let minute = -1;
  let shown = '';
  let spots = []; // { x, y, w, h, id }

  return {
    texture,
    /** Call it as often as you like. True when the picture was painted again (one upload). */
    draw(agents, now = Date.now()) {
      const m = Math.floor(now / 60000);
      if (agents === list && m === minute) return false;
      list = agents;
      minute = m;
      const view = overviewOf(agents, now);
      const key = JSON.stringify(view);
      if (key === shown) return false;
      shown = key;
      spots = paint(g, view);
      texture.needsUpdate = true;
      return true;
    },
    /** Whose line or mark lies under this point. u from the left, v from the bottom, both 0..1. */
    at(u, v) {
      const x = u * W;
      const y = (1 - v) * H;
      return spots.find((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h)?.id ?? null;
    },
    dispose() { texture.dispose(); },
  };
}

const LEFT = 84;
const MIDDLE = 604;
const RIGHT = 1388;
const EDGE = W - 84;
const TOP = 84;

function paint(g, v) {
  const spots = [];
  const text = (words, x, y, { size, weight = 400, color = INK.ivory, width = Infinity, end = false }) => {
    g.font = `${weight} ${size}px ${FONT.ui}`;
    g.fillStyle = color;
    const cut = width === Infinity ? words : fit(g, words, width);
    const w = g.measureText(cut).width;
    g.fillText(cut, end ? x - w : x, y);
    return w;
  };
  const rule = (x, y, w) => { g.fillStyle = 'rgba(243, 235, 222, 0.13)'; g.fillRect(x, y, w, 2); };

  g.textBaseline = 'alphabetic';
  g.fillStyle = INK.ground;
  g.fillRect(0, 0, W, H);
  const warm = g.createRadialGradient(LEFT + 180, H * 0.4, 0, LEFT + 180, H * 0.4, 900);
  warm.addColorStop(0, v.waiting ? 'rgba(240, 174, 31, 0.075)' : 'rgba(163, 205, 182, 0.05)');
  warm.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = warm;
  g.fillRect(0, 0, W, H);

  // Left: the one number that matters.
  if (v.waiting) {
    text(String(v.waiting), LEFT - 14, 338, { size: 330, weight: 200, color: INK.needs_you });
    text(v.waiting === 1 ? 'needs you' : 'need you', LEFT, 414, { size: 54, weight: 500 });
  } else {
    text('Nobody', LEFT - 5, 186, { size: 104, weight: 300 });
    text('needs you', LEFT - 5, 296, { size: 104, weight: 300 });
    text('The garden is open.', LEFT, 372, { size: 36, color: INK.soft });
  }
  v.tail.forEach(({ status, word, n }, i) => { // two by two
    const x = LEFT + (i % 2) * 200;
    const y = 478 + (i >> 1) * 48;
    mark(g, status, x, y - 20, 22);
    text(`${n} ${word}`, x + 34, y, { size: 30, color: INK.soft });
  });

  // Middle: who, for what, since when. The longest waiting first.
  const isRoomy = v.people.length <= 2; // then the whole title fits, and what they ask
  const step = isRoomy ? 232 : 116;
  const w = RIGHT - 92 - MIDDLE;
  v.people.forEach((p, i) => {
    const top = TOP + i * step;
    if (i) rule(MIDDLE, top - 21, w);
    mark(g, p.status, MIDDLE, top + 8, 27);
    let y = top + 34;
    g.font = `600 40px ${FONT.ui}`;
    for (const line of wrap(g, p.title, w - 48, isRoomy ? 2 : 1)) { text(line, MIDDLE + 48, y, { size: 40, weight: 600 }); y += 46; }
    y -= 4;
    const whenW = text(p.when, MIDDLE + w, y, { size: 29, color: INK.soft, end: true });
    const whatW = text(p.what, MIDDLE + 48, y, { size: 29, weight: 500, color: INK[p.status], width: w * 0.55 });
    text(p.project, MIDDLE + 48 + whatW + 20, y, { size: 29, color: INK.soft, width: w - 48 - whatW - whenW - 48 });
    if (isRoomy && p.ask) {
      g.font = `400 29px ${FONT.ui}`;
      for (const line of wrap(g, p.ask, w - 48, 2)) { y += 37; text(line, MIDDLE + 48, y, { size: 29 }); }
    }
    spots.push({ x: MIDDLE - 12, y: top - 14, w: w + 24, h: step - 10, id: p.id });
  });
  if (v.more) text(`and ${v.more} more`, MIDDLE + 48, TOP + ROWS * step + 14, { size: 29, color: INK.soft });
  if (!v.people.length) text('It is quiet down there.', MIDDLE, 186, { size: 40, color: INK.soft });

  // Right: the time, what happened last, and every project as a row of marks. From the chair the lamp stands before the lower
  // end, so that stays empty.
  text(v.clock, EDGE + 4, 152, { size: 112, weight: 200, end: true });
  let from = 226;
  if (v.last) {
    const y = 222;
    mark(g, v.last.status, RIGHT, y - 18, 20);
    const whenW = text(v.last.when, EDGE, y, { size: 28, color: INK.soft, end: true });
    g.font = `400 28px ${FONT.ui}`;
    const did = ` ${v.last.did}`;
    const didW = g.measureText(did).width;
    const titleW = text(v.last.title, RIGHT + 32, y, { size: 28, width: EDGE - RIGHT - 32 - didW - whenW - 28 });
    text(did, RIGHT + 32 + titleW, y, { size: 28, color: INK.soft });
    spots.push({ x: RIGHT - 8, y: y - 38, w: EDGE - RIGHT + 16, h: 56, id: v.last.id });
    rule(RIGHT, y + 24, EDGE - RIGHT);
    from = 264;
  }
  const lines = v.projects.length + (v.hidden ? 1 : 0);
  const pitchY = Math.min(50, (440 - from) / Math.max(1, lines));
  const size = Math.min(29, pitchY * 0.94);
  v.projects.forEach((p, i) => {
    const y = from + (i + 0.5) * pitchY; // the middle of its line
    text(p.name, RIGHT, y + size * 0.35, { size, color: INK.soft, width: 232 });
    const pitch = Math.min(33, (EDGE - RIGHT - 252) / p.people.length);
    const side = Math.min(21, pitch - 5, pitchY - 6);
    p.people.forEach((a, k) => {
      const x = EDGE - (p.people.length - k) * pitch + (pitch - side);
      mark(g, a.status, x, y - side / 2, side);
      spots.push({ x: x - 5, y: y - pitchY / 2, w: pitch, h: pitchY, id: a.id });
    });
  });
  if (v.hidden) text(`and ${v.hidden} more`, RIGHT, from + (lines - 0.5) * pitchY + size * 0.35, { size, color: INK.faint });
  return spots;
}
