// The quiet layer over the 3D floor: room name, directory, round map, hint line.
// Also home of the few DOM helpers that the panel shares.

/** Build an element. Text always goes through textContent, so nothing from an agent can become markup. */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.filter((c) => c != null));
  return node;
}

/** Write only what changed: an untouched node costs no style or layout work. */
export function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
export function setAttr(node, name, value) {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}
export function setHidden(node, hidden) {
  if (node.hidden !== hidden) node.hidden = hidden;
}

/** Characters that hide or reorder text are spelled out, so a command cannot look like a different one. */
export const showHidden = (text) => text.replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/** Make `parent` hold exactly `nodes`, in this order, moving as little as possible. */
export function setChildren(parent, nodes) {
  nodes.forEach((node, i) => {
    if (parent.children[i] !== node) parent.insertBefore(node, parent.children[i] ?? null);
  });
  while (parent.children.length > nodes.length) parent.lastElementChild.remove();
}

export function emitter() {
  const map = new Map();
  return {
    on(event, fn) {
      if (!map.has(event)) map.set(event, new Set());
      map.get(event).add(fn);
      return () => map.get(event).delete(fn);
    },
    emit(event, value) { for (const fn of map.get(event) ?? []) fn(value); },
  };
}

export const STATUS_LABEL = {
  working: 'Working', needs_you: 'Needs you', done: 'Done', idle: 'Idle', failed: 'Failed',
};

/** The status mark differs in shape as well as color. The shapes live in css/tokens.css. */
export const statusMark = (status) => el('i', { class: 'mark', 'data-status': status, 'aria-hidden': 'true' });

const byTitle = (a, b) => (b.isOrchestrator - a.isOrchestrator) || a.title.localeCompare(b.title) || (a.id < b.id ? -1 : 1);
const people = (n) => (n === 0 ? 'Nobody' : n === 1 ? '1 person' : `${n} people`);

const RENDER_EVERY_MS = 200; // agent events can come in bursts
const MAP = { size: 148, scale: 4, everyMs: 90 }; // css pixels, css pixels per metre
const MAP_COLOR = { working: '#1c4a37', needs_you: '#f0ae1f', done: '#8b9a92', idle: '#8b9a92', failed: '#9c372e' };

export function createHud({ root, directoryOpen = true }) {
  const { on, emit } = emitter();
  const baseTitle = document.title;
  let visible = true;
  let hintText = null;

  const room = el('div', { class: 'hud-room', role: 'status', hidden: true });
  const hint = el('div', { class: 'hud-hint', role: 'status', hidden: true });
  const offline = el('div', { class: 'hud-offline', role: 'alert', hidden: true, text: 'Connection lost. Trying again.' });
  const canvas = el('canvas', { class: 'hud-map', role: 'img', 'aria-label': 'Floor map', hidden: true });
  const directory = createDirectory({ emit, open: directoryOpen });
  const map = createMap(canvas);
  const layer = el('div', { class: 'hud' }, room, canvas, offline, hint, directory.node);
  root.append(layer);

  // Tab belongs to the directory while the person is walking. Inside a dialog it moves focus as usual.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
    if (!visible || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    if (!e.repeat) directory.toggle(!directory.isOpen(), true);
  });
  // A click on the HUD is not a click on the floor behind it.
  for (const type of ['pointerdown', 'mousedown', 'click', 'wheel']) {
    directory.node.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  }

  let latest = null;
  let renderTimer = 0;
  const render = () => {
    renderTimer = 0;
    if (!latest) return;
    const agents = latest;
    latest = null;
    directory.render(agents);
    map.setAgents(agents);
    const waiting = agents.filter((a) => a.status === 'needs_you').length;
    const title = waiting ? `(${waiting}) Needs you` : baseTitle;
    if (document.title !== title) document.title = title;
    renderTimer = setTimeout(render, RENDER_EVERY_MS);
  };

  return {
    on,
    setAgents(agents) {
      latest = agents;
      if (!renderTimer) render();
    },
    setRoom(text) {
      setText(room, text ?? '');
      setHidden(room, !text);
    },
    /** "E  Look at the screen": two spaces split a key from what it does. More pairs may follow. */
    setHint(text) {
      if (text === hintText) return; // called every frame
      hintText = text;
      const parts = (text ?? '').split(/\s{2,}/).filter(Boolean);
      // Hints can hold a title from an agent, so only something as short as a key becomes a key.
      const isKey = (part, i) => i % 2 === 0 && parts.length > 1 && part.length <= 6;
      const pairs = []; // a key and what it does stay together when the line has to break
      parts.forEach((part, i) => {
        if (i % 2 === 0) pairs.push(el('span', { class: 'hint-pair' }));
        pairs.at(-1).append(el(isKey(part, i) ? 'kbd' : 'span', { text: part }));
      });
      hint.replaceChildren(...pairs);
      setHidden(hint, !parts.length);
    },
    setOnline(isOnline) {
      setHidden(offline, isOnline);
      layer.classList.toggle('is-offline', !isOnline);
    },
    setAccount(email) { directory.setAccount(email); },
    /** For people who listen to the page: what a click on a row does here. It counts from the next setAgents on. */
    setUpstairs(isUp) { directory.setUpstairs(isUp); },
    /** Safe to call every frame. It draws at most about ten times a second, and only after a move. null: no map here. */
    setPlayer(player, layout) { if (visible) map.setPlayer(player, layout); },
    /** Optional: Map(agentId -> { x, z }) so the map can show each person at their own desk. */
    setSeats(seats) { map.setSeats(seats); },
    setVisible(value) {
      visible = value;
      setHidden(layer, !value);
    },
  };
}

function createDirectory({ emit, open }) {
  const sections = new Map(); // key -> { node, title, count, list }
  const rows = new Map(); // agent id -> row

  const summary = el('span', { class: 'dir-summary' });
  const head = el('button', { class: 'dir-head', type: 'button', 'aria-controls': 'dir-body', onclick: () => toggle(!isOpen) },
    el('span', { class: 'dir-name', text: 'Directory' }), summary, el('kbd', { text: 'Tab' }));
  const list = el('div', { class: 'dir-list' });
  const empty = el('p', { class: 'dir-empty', text: 'Nobody is in yet. Start a chat in Claude and someone will take a desk.' });
  const account = el('p', { class: 'dir-account', hidden: true });
  const body = el('div', { class: 'dir-body', id: 'dir-body' }, empty, list, account);
  const node = el('nav', { class: 'dir', 'aria-label': 'Directory' }, head, body);
  let isOpen = open;
  let waitingCount = 0;
  let total = 0;
  let goWords = 'Walk there.';

  function toggle(value, byKey = false) {
    isOpen = value;
    body.hidden = !value;
    setAttr(head, 'aria-expanded', String(value));
    node.classList.toggle('is-open', value);
    showSummary();
    if (!byKey) return;
    if (value) {
      document.exitPointerLock?.(); // give the mouse back, the list is clickable
      (list.querySelector('.row-go') ?? head).focus();
    } else if (node.contains(document.activeElement)) document.activeElement.blur();
  }
  toggle(open);

  // Arrow keys move through the list. They are kept from the player only while focus is in here.
  list.addEventListener('keydown', (e) => {
    const row = e.target.closest('.row');
    if (!row || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'ArrowLeft') row.querySelector('.row-go').focus();
    else if (e.key === 'ArrowRight') row.querySelector('.row-open').focus();
    else {
      const all = [...list.querySelectorAll(e.target.classList.contains('row-open') ? '.row-open' : '.row-go')];
      all[all.indexOf(e.target) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
    }
  });

  function makeRow(id) {
    const mark = statusMark('idle');
    const title = el('span', { class: 'row-title' });
    const line = el('span', { class: 'row-line' });
    const status = el('span', { class: 'sr' });
    const go = el('button', { class: 'row-go', type: 'button', onclick: () => emit('go', id) }, mark, title, line, status);
    const look = el('button', { class: 'row-open', type: 'button', onclick: () => emit('open', id) });
    return { node: el('li', { class: 'row' }, go, look), mark, title, line, status, look };
  }

  function updateRow(row, agent, { indent, showDepartment }) {
    const waits = agent.status === 'needs_you';
    const canAnswer = waits && !!agent.pending?.answerable; // some can only be answered in the Claude app
    setAttr(row.mark, 'data-status', agent.status);
    setText(row.title, agent.title);
    setAttr(row.title, 'title', agent.title); // the list cuts long titles
    const line = agent.statusText || STATUS_LABEL[agent.status];
    setText(row.line, showDepartment ? `${line} · ${agent.department}` : line);
    setText(row.status, `, ${STATUS_LABEL[agent.status]}. ${goWords}`);
    setText(row.look, canAnswer ? 'Answer' : 'Open');
    setAttr(row.look, 'aria-label', `${canAnswer ? 'Answer' : 'Open the screen of'} ${agent.title}`);
    row.node.classList.toggle('needs', waits);
    row.node.classList.toggle('indent', indent);
    row.node.classList.toggle('quiet', agent.status === 'idle' || agent.status === 'done');
  }

  function sectionFor(key) {
    let s = sections.get(key);
    if (!s) {
      const title = el('span');
      const count = el('span', { class: 'dir-count' });
      const ul = el('ul');
      s = { node: el('section', { class: key === 'needs' ? 'dir-section needs' : 'dir-section' }, el('h2', {}, title, count), ul), title, count, list: ul };
      sections.set(key, s);
    }
    return s;
  }

  function render(agents) {
    const waiting = agents.filter((a) => a.status === 'needs_you').sort((a, b) => a.statusSince - b.statusSince);
    const groups = [];
    if (waiting.length) groups.push({ key: 'needs', name: 'Needs you', members: waiting });
    const byDept = new Map();
    for (const a of agents) {
      if (a.status === 'needs_you') continue;
      if (!byDept.has(a.departmentId)) byDept.set(a.departmentId, { key: `d:${a.departmentId}`, name: a.department, members: [] });
      byDept.get(a.departmentId).members.push(a);
    }
    for (const g of [...byDept.values()].sort((a, b) => a.name.localeCompare(b.name))) {
      // Helpers stand right under their manager. The order never depends on status, so rows do not jump around.
      const here = new Set(g.members.map((a) => a.id));
      const own = g.members.filter((a) => !here.has(a.parentId)).sort(byTitle);
      g.members = own.flatMap((a) => [a, ...g.members.filter((h) => h.parentId === a.id).sort(byTitle)]);
      g.nested = here;
      groups.push(g);
    }

    const focused = document.activeElement;
    const seen = new Set();
    setChildren(list, groups.map((g) => {
      const s = sectionFor(g.key);
      setText(s.title, g.name);
      setText(s.count, String(g.members.length));
      setChildren(s.list, g.members.map((a) => {
        seen.add(a.id);
        if (!rows.has(a.id)) rows.set(a.id, makeRow(a.id));
        const row = rows.get(a.id);
        updateRow(row, a, { indent: !!g.nested?.has(a.parentId), showDepartment: g.key === 'needs' });
        return row.node;
      }));
      return s.node;
    }));
    for (const id of rows.keys()) if (!seen.has(id)) rows.delete(id);
    if (focused !== document.activeElement && list.contains(focused)) focused.focus(); // moving a row drops its focus

    setHidden(empty, agents.length > 0);
    setHidden(list, !agents.length);
    waitingCount = waiting.length;
    total = agents.length;
    head.classList.toggle('needs', waitingCount > 0);
    showSummary();
  }

  /** Closed, the button is all there is, so it says who waits. Open, the list right below says that. */
  function showSummary() {
    setText(summary, waitingCount && !isOpen ? `${waitingCount} ${waitingCount === 1 ? 'needs' : 'need'} you` : people(total));
  }

  return {
    node, render, toggle,
    isOpen: () => isOpen,
    setUpstairs(isUp) { goWords = isUp ? 'Open their screen.' : 'Walk there.'; },
    setAccount(email) {
      setText(account, email ? `Signed in as ${email}` : '');
      account.hidden = !email;
    },
  };
}

/** North (-z, the way you face when you step out of the elevator) is up. You are always in the middle. */
function createMap(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const px = MAP.size * dpr;
  const scale = MAP.scale * dpr;
  const mid = px / 2;
  canvas.width = canvas.height = px;
  const g = canvas.getContext('2d');
  let floor = null; // the walls and desks, drawn once per floor plan
  let layout = null;
  let agents = [];
  let seats = null;
  let x = NaN;
  let z = NaN;
  let ry = NaN;
  let drawnAt = 0;

  function drawFloor() {
    const b = layout.bounds;
    floor = document.createElement('canvas');
    floor.width = Math.ceil((b.maxX - b.minX) * scale);
    floor.height = Math.ceil((b.maxZ - b.minZ) * scale);
    const f = floor.getContext('2d');
    const rect = (r, color) => {
      f.fillStyle = color;
      f.fillRect((r.minX - b.minX) * scale, (r.minZ - b.minZ) * scale, Math.max(dpr, (r.maxX - r.minX) * scale), Math.max(dpr, (r.maxZ - r.minZ) * scale));
    };
    rect(layout.corridor, '#f5f7f4');
    rect(layout.elevator, '#f5f7f4');
    for (const r of layout.rooms) rect(r.rect, '#bcd3c5');
    for (const c of layout.colliders) if (c.tag === 'pod' || c.tag === 'managerDesk') rect(c, '#dfe9e3');
    for (const w of layout.walls) rect(w, '#47574f');
  }

  function dot(wx, wz, color, r) {
    let dx = (wx - x) * scale;
    let dz = (wz - z) * scale;
    const far = Math.hypot(dx, dz);
    const rim = mid - 7 * dpr;
    if (far > rim) {
      if (color !== MAP_COLOR.needs_you) return;
      dx *= rim / far; // someone who needs you stays visible at the edge, in their direction
      dz *= rim / far;
    }
    g.fillStyle = color;
    g.beginPath();
    g.arc(mid + dx, mid + dz, r * dpr, 0, 7);
    g.fill();
    g.strokeStyle = color === MAP_COLOR.needs_you ? '#15201b' : '#f5f7f4'; // keeps neighbors apart
    g.lineWidth = dpr;
    g.stroke();
  }

  function draw() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#d3dbd6';
    g.fillRect(0, 0, px, px);
    g.drawImage(floor, Math.round(mid - (x - layout.bounds.minX) * scale), Math.round(mid - (z - layout.bounds.minZ) * scale));
    // People who wait are drawn last, on top of the others.
    for (const waits of [false, true]) {
      for (const a of agents) {
        if ((a.status === 'needs_you') !== waits) continue;
        const seat = seats?.get(a.id);
        if (seat) dot(seat.x, seat.z, MAP_COLOR[a.status], waits ? 4.5 : 3.2);
        else if (waits) {
          const r = layout.rooms.find((o) => o.id === a.departmentId);
          if (r) dot(r.cx, r.cz, MAP_COLOR.needs_you, 4.5);
        }
      }
    }
    g.translate(mid, mid);
    g.rotate(Math.PI - ry);
    g.beginPath();
    g.moveTo(0, -9 * dpr);
    g.lineTo(6.5 * dpr, 7 * dpr);
    g.lineTo(0, 3.5 * dpr);
    g.lineTo(-6.5 * dpr, 7 * dpr);
    g.closePath();
    g.fillStyle = '#15201b';
    g.strokeStyle = '#f5f7f4';
    g.lineWidth = 2 * dpr;
    g.lineJoin = 'round';
    g.stroke();
    g.fill();
  }

  const redraw = () => { if (layout) draw(); };
  return {
    setPlayer(player, nextLayout) {
      if (!player) { setHidden(canvas, true); layout = null; return; }
      const newFloor = nextLayout !== layout;
      if (!newFloor && Math.abs(player.x - x) + Math.abs(player.z - z) < 0.04 && Math.abs(player.ry - ry) < 0.03) return;
      const now = performance.now();
      if (!newFloor && now - drawnAt < MAP.everyMs) return; // the next frame tries again
      drawnAt = now;
      ({ x, z, ry } = player);
      if (newFloor) { layout = nextLayout; drawFloor(); canvas.hidden = false; }
      draw();
    },
    setAgents(next) {
      // Only status, desk owner and room show up here, so most agent events need no drawing.
      const key = (list) => list.map((a) => `${a.id} ${a.status} ${a.departmentId}`).join('|');
      const changed = key(next) !== key(agents);
      agents = next;
      if (changed) redraw();
    },
    setSeats(next) { seats = next; redraw(); },
  };
}
