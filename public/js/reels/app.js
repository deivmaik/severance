// Slopstagram on the wide screen: the video in the middle, its light all around it, the menu on the left and what the bots say
// on the right. The video is a small film (projector.js), everything with letters is painted, and one shader puts it together.
import * as THREE from 'three';
import { createFeed } from './feed.js';
import { createProjector } from './projector.js';
import { loadClips, nudge } from './clips.js';
import { fit, oneLine, wrap } from '../upstairs/cameras/type.js';

const W = 2048;
const H = 600;
const REEL = { x: 868, y: 14, w: 322, h: 572 };
const CARD = { w: 540, h: 960 };
const UI = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
const FILM = 1 / 31; // seconds from one picture of the video to the next
const ASK = { x: 44, y: 446, w: 560, h: 112 }; // who needs you
const HEART = { x: REEL.x + REEL.w - 68, y: REEL.y + REEL.h * 0.52 - 8, w: 68, h: 52 };
const isIn = (r, x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;

const paper = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { g: canvas.getContext('2d'), texture, w, h };
};
const hue = (name) => { let n = 7; for (const c of name) n = (n * 31 + c.charCodeAt(0)) % 360; return n; };

/** Icons on a square of 24, as lines. */
const ICONS = {
  home: 'M4 11 12 4l8 7v9h-5.500v-6h-5v6H4Z', search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13ZM15.500 15.500 20.500 20.500',
  reels: 'M4 7.500A3.500 3.500 0 0 1 7.500 4h9A3.500 3.500 0 0 1 20 7.500v9a3.500 3.500 0 0 1-3.500 3.500h-9A3.500 3.500 0 0 1 4 16.500ZM10 9.500v5.500l5-2.750Z',
  chat: 'M12 4c5 0 8.500 3.300 8.500 7.500S17 19 12 19c-1 0-2-.2-3-.5L4.500 20l1-3.500C4.200 15 3.500 13.300 3.500 11.500 3.500 7.300 7 4 12 4Z',
  bell: 'M12 4c-3.300 0-5.500 2.500-5.500 5.500 0 4-2 5.500-2 6.500h15c0-1-2-2.500-2-6.500C17.500 6.500 15.300 4 12 4ZM10 19c.5 1.300 3.500 1.300 4 0',
  heart: 'M12 20C5.500 15.500 3 12.300 3 8.900 3 6.200 5 4.300 7.500 4.300c1.900 0 3.500 1 4.500 2.700 1-1.700 2.600-2.700 4.500-2.700C19 4.300 21 6.200 21 8.900c0 3.400-2.500 6.600-9 11.100Z',
  send: 'M20.500 4 3.500 10l6.500 3.500L13.500 20ZM10 13.500 20.500 4', keep: 'M6 4h12v16.500l-6-4.500-6 4.500Z', dots: 'M5.500 12h.01M12 12h.01M18.500 12h.01',
};
function icon(g, name, x, y, size, { color = '#fff', fill = false, width = 1.9 } = {}) {
  const path = ICONS[name] instanceof Path2D ? ICONS[name] : (ICONS[name] = new Path2D(ICONS[name]));
  g.save();
  g.translate(x, y);
  g.scale(size / 24, size / 24);
  g.lineWidth = name === 'dots' ? 3 : width;
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = g.fillStyle = color;
  if (fill) g.fill(path);
  g.stroke(path);
  g.restore();
}
function face(g, name, x, y, r) { // nobody in here has a real one
  const h = hue(name);
  const f = g.createLinearGradient(x - r, y - r, x + r, y + r);
  f.addColorStop(0, `hsl(${h} 75% 66%)`);
  f.addColorStop(1, `hsl(${(h + 70) % 360} 70% 42%)`);
  g.fillStyle = f;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  g.fillStyle = 'rgb(255 255 255 / 0.92)';
  g.font = `700 ${r * 1.05}px ${UI}`;
  g.textAlign = 'center';
  g.fillText(name[0].toUpperCase(), x, y + r * 0.37);
  g.textAlign = 'left';
}

export async function createReels({ renderer, screen }) {
  const clips = await loadClips();
  const projector = createProjector({ renderer });
  const feed = createFeed({ clips, nudge, isReady: projector.isReady });
  const page = paper(W, H);
  const cards = [paper(CARD.w, CARD.h), paper(CARD.w, CARD.h)];
  const plain = screen.material;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      roll0: { value: projector.textures[0] }, roll1: { value: projector.textures[1] }, card0: { value: cards[0].texture }, card1: { value: cards[1].texture },
      page: { value: page.texture }, slide: { value: 0 }, done: { value: 0 }, gain: { value: 1 }, burst: { value: 0 },
      reel: { value: new THREE.Vector4(REEL.x / W, 1 - (REEL.y + REEL.h) / H, REEL.w / W, REEL.h / H) },
    },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 at;
      uniform sampler2D roll0, roll1, card0, card1, page;
      uniform vec4 reel;
      uniform float slide, done, gain, burst;
      // The film look at the very end (ACES in post.js) would wash the video out, so it is undone here, before it is done.
      vec3 unfilm(vec3 c) {
        c = mat3(0.643038, 0.059269, 0.005962, 0.311187, 0.931436, 0.063929, 0.045775, 0.009295, 0.930118) * c;
        c = clamp(c, 0.0, 0.9);
        vec3 a = 0.983729 * c - 1.0, b = 0.4329510 * c - 0.0245786, d = 0.238081 * c + 0.000090537;
        c = (-b - sqrt(max(b * b - 4.0 * a * d, 0.0))) / (2.0 * a);
        return max(vec3(0.0), mat3(1.764741, -0.147028, -0.036337, -0.675778, 1.160252, -0.162436, -0.088963, -0.013224, 1.198773) * c) * 0.6;
      }
      vec3 both(vec2 q, float lod) { return mix(textureLod(roll0, q, lod).rgb, textureLod(roll1, q, lod).rgb, clamp(abs(slide), 0.0, 1.0)); }
      void main() {
        vec2 q = (at - reel.xy) / reel.zw;
        vec2 px = reel.zw * vec2(${W}.0, ${H}.0);
        vec2 edge = abs(q - 0.5) * px - px * 0.5 + 14.0;
        float out_ = length(max(edge, 0.0)) + min(max(edge.x, edge.y), 0.0) - 14.0;
        // Around it: the same video, far out of focus.
        vec3 glow = both(vec2(0.5 + (at.x - 0.5) * 0.7, 0.15 + at.y * 0.7), 5.2);
        vec3 c = glow * 0.2 * (0.55 + 0.45 * smoothstep(0.62, 0.0, abs(at.x - 0.5))) + 0.004;
        vec4 over = texture2D(page, at);
        c = mix(c, over.rgb, over.a);
        vec2 r = clamp(q, 0.001, 0.999);
        r.y -= slide; // up when he goes on, down when he goes back
        bool isNext = r.y < 0.0 || r.y > 1.0;
        r.y -= floor(r.y);
        vec3 v = isNext ? texture2D(roll1, r).rgb : texture2D(roll0, r).rgb;
        vec4 k = isNext ? texture2D(card1, r) : texture2D(card0, r);
        v = mix(v, k.rgb, k.a);
        vec2 h = (r - vec2(0.5, 0.52)) * vec2(0.5625, 1.0) / max(0.001, 0.16 + 0.1 * sin(min(burst, 1.0) * 3.1416)); // the big heart
        h.y -= 0.12;
        float x = abs(h.x);
        float heart = (h.y - 0.62 * sqrt(x) * (1.0 - 0.18 * x)); heart = length(vec2(h.x * 0.92, heart)) - 0.62;
        if (!isNext && burst > 0.0) v = mix(v, vec3(1.0, 0.07, 0.17), smoothstep(0.03, -0.03, heart) * smoothstep(1.0, 0.75, burst));
        v = mix(v, vec3(1.0), 0.85 * step(q.y, 0.006) * step(q.x, done)); // how far it is
        c = mix(c, v, smoothstep(0.8, -0.8, out_));
        gl_FragColor = vec4(unfilm(c * 0.84) * gain, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });

  let isOn = false;
  let office = { waiting: [], working: 0, done: 0, since: 0 };
  let said = 0; // comments that are there
  let filmIn = 0;
  let burst = 0;
  let isClose = false;
  let side = 1e4; // so many pixels to the left and right of the middle can be seen
  let ask = ASK;
  const written = [null, null]; // what is on the two cards
  const wordsOf = (clip) => (typeof clip.words === 'function' ? (clip.said ??= clip.words({ ...office, since: feed.since })) : clip.words ?? []);
  const wordAt = (clip, t) => wordsOf(clip).find(([from, to]) => t >= from && t < to)?.[2] ?? '';

  /** Name, words and buttons over a video. */
  function writeCard(i, clip, word, isLiked) {
    const key = `${clip.id}|${word}|${isLiked}`;
    if (written[i] === key) return;
    written[i] = key;
    const { g, texture, w, h } = cards[i];
    g.clearRect(0, 0, w, h);
    const shade = g.createLinearGradient(0, h * 0.68, 0, h);
    shade.addColorStop(0, 'rgb(0 0 0 / 0)');
    shade.addColorStop(1, 'rgb(0 0 0 / 0.72)');
    g.fillStyle = shade;
    g.fillRect(0, h * 0.68, w, h * 0.32);
    g.fillStyle = 'rgb(0 0 0 / 0.42)';
    g.beginPath(); g.roundRect(20, 20, 148, 38, 19); g.fill();
    g.fillStyle = '#fff';
    g.font = `600 21px ${UI}`;
    g.fillText('100% real', 48, 46);
    const x = w - 62;
    [['heart', clip.likes], ['chat', String(clip.comments.length * 1371 % 9000 + 800)], ['send', ''], ['keep', ''], ['dots', '']].forEach(([name, n], k) => {
      const y = h * 0.52 + k * 82;
      icon(g, name, x - 24, y, 48, { color: name === 'heart' && isLiked ? '#ff2d46' : '#fff', fill: name === 'heart' && isLiked });
      if (n) { g.fillStyle = '#fff'; g.font = `600 20px ${UI}`; g.textAlign = 'center'; g.fillText(n, x, y + 68); g.textAlign = 'left'; }
    });
    face(g, clip.user, 46, h - 134, 24);
    g.fillStyle = '#fff';
    g.font = `700 25px ${UI}`;
    const name = fit(g, clip.user, 270);
    g.fillText(name, 82, h - 126);
    const after = 82 + g.measureText(name).width + 18;
    g.strokeStyle = 'rgb(255 255 255 / 0.8)';
    g.lineWidth = 2;
    g.beginPath(); g.roundRect(after, h - 152, 96, 36, 9); g.stroke();
    g.font = `600 20px ${UI}`;
    g.fillText('Follow', after + 18, h - 127);
    g.font = `400 23px ${UI}`;
    wrap(g, clip.caption, w - 130, 2).forEach((text, k) => g.fillText(text, 24, h - 82 + k * 29));
    g.font = `400 19px ${UI}`;
    g.fillStyle = 'rgb(255 255 255 / 0.85)';
    g.fillText(fit(g, `♫ ${clip.sound}`, w - 120), 24, h - 20);
    if (word) {
      let size = 58;
      const set = () => { g.font = `900 ${size}px "Arial Black", "Helvetica Neue", sans-serif`; };
      set();
      const lines = wrap(g, word, w - 150, 3);
      g.textAlign = 'center';
      g.lineJoin = 'round';
      g.lineWidth = 13;
      g.strokeStyle = '#000';
      g.fillStyle = '#fff';
      lines.forEach((text, k) => { const y = h * 0.7 + (k - (lines.length - 1)) * 64; g.strokeText(text, w / 2 - 38, y); g.fillText(text, w / 2 - 38, y); });
      g.textAlign = 'left';
    }
    texture.needsUpdate = true;
  }

  let drawn = '';
  /** The menu and the comments. */
  function writePage() {
    const clip = feed.now;
    const [first] = office.waiting;
    const key = JSON.stringify([clip.id, said, office.waiting.length, first?.title, isClose, side]);
    if (key === drawn) return;
    drawn = key;
    const { g, texture } = page;
    g.clearRect(0, 0, W, H);
    const text = (words, x, y, size, weight = 400, color = '#fff', width = Infinity) => { g.font = `${weight} ${size}px ${UI}`; g.fillStyle = color; const cut = width === Infinity ? words : fit(g, words, width); g.fillText(cut, x, y); return g.measureText(cut).width; };
    const middle = REEL.x + REEL.w / 2;
    const z = isClose ? 0.72 : 1; // from close by, small letters will do, and all of it stays near the video: the ends of the glass bend away
    const left = Math.max(isClose ? REEL.x - 400 : 52, Math.round(middle - side + 26));
    const right = Math.min(isClose ? REEL.x + REEL.w + 440 : W - 60, Math.round(middle + side - 26));
    const h = H / z;

    // On the left. In here 0, 0 is its corner.
    g.setTransform(z, 0, 0, z, left, 0);
    const wide = (REEL.x - left - 26) / z;
    const isTight = wide < 330; // then the menu is only icons
    if (!isTight) text('Slopstagram', 0, 92, 56, 800, '#fff', wide);
    [['home', 'Home'], ['search', 'Search'], ['reels', 'Reels'], ['chat', 'Messages'], ['bell', 'Notifications']].forEach(([name, label], i) => {
      const y = (isTight ? 48 : 148) + i * 56;
      const isHere = name === 'reels';
      icon(g, name, 0, y - 6, 38, { width: isHere ? 2.6 : 1.9 });
      const x = isTight ? 42 : 74 + text(label, 58, y + 24, 29, isHere ? 700 : 400);
      const n = name === 'bell' ? '999+' : name === 'chat' && office.waiting.length ? String(office.waiting.length) : '';
      if (n) { g.font = `700 21px ${UI}`; const w = g.measureText(n).width + 22; g.fillStyle = '#ff2d46'; g.beginPath(); g.roundRect(x, y - 3, w, 32, 16); g.fill(); text(n, x + 11, y + 21, 21, 700); }
    });
    if (isClose) {
      [['↓', 'Next'], ['↑', 'Back'], ['L', 'Like'], ['Esc', 'Leave']].forEach(([name, does], i) => { // two in a row
        const kx = (i % 2) * 150;
        const ky = (isTight ? 400 : 490) + (i >> 1) * 48;
        g.font = `600 22px ${UI}`;
        const w = g.measureText(name).width + 18;
        g.strokeStyle = 'rgb(255 255 255 / 0.5)'; g.lineWidth = 1.6;
        g.beginPath(); g.roundRect(kx, ky, w, 32, 7); g.stroke();
        text(name, kx + 9, ky + 24, 22, 600);
        text(does, kx + w + 9, ky + 24, 22, 400, 'rgb(255 255 255 / 0.8)');
      });
    }
    const box = { x: -8, y: h - 154, w: Math.min(560, wide + 8), h: 112 };
    ask = { x: left + box.x * z, y: box.y * z, w: box.w * z, h: box.h * z };
    if (first) { // the only thing on here that matters
      g.fillStyle = '#f0ae1f';
      g.beginPath(); g.roundRect(box.x, box.y, box.w, box.h, 16); g.fill();
      text(office.waiting.length === 1 ? '1 agent needs you' : `${office.waiting.length} agents need you`, box.x + 24, box.y + 48, 33, 700, '#1c1405', box.w - 48);
      text(oneLine(first.title) || 'No title', box.x + 24, box.y + 87, 26, 500, '#3b2b06', box.w - 48);
    }

    // On the right.
    const x = isClose ? REEL.x + REEL.w + 30 : 1290;
    g.setTransform(z, 0, 0, z, x, 0);
    const room = (right - x) / z;
    const after = text('Comments', 0, 74, 34, 700) + 20;
    if (room - after > 270) text('Sorted by least human', after, 74, 24, 400, 'rgb(255 255 255 / 0.55)');
    const line = (words) => { g.font = `400 27px ${UI}`; return wrap(g, words, room - 68 - 44, isClose ? 3 : 2); };
    const tall = (words) => 58 + line(words).length * 32;
    const shown = clip.comments.slice(0, said);
    let y = 128;
    let at = shown.length; // the newest ones that fit
    for (let free = h - 30 - y; at > 0 && free >= tall(shown[at - 1][1]) - 24; at--) free -= tall(shown[at - 1][1]);
    for (const [name, words] of shown.slice(at)) {
      face(g, name, 25, y + 20, 25);
      text(name, 68, y + 12, 25, 700, '#fff', room - 116);
      const lines = line(words);
      lines.forEach((l, k) => text(l, 68, y + 45 + k * 32, 27));
      icon(g, 'heart', room - 26, y + 14, 24, { color: 'rgb(255 255 255 / 0.6)' });
      y += tall(words);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    texture.needsUpdate = true;
  }

  function show(dt) {
    const { now, other } = feed;
    projector.load(other);
    filmIn -= dt;
    if (filmIn <= 0) {
      filmIn = Math.max(0, filmIn + FILM);
      if (projector.isReady(now)) projector.show(now, feed.time, 0);
      if (feed.isSliding && projector.isReady(other)) projector.show(other, 0, 1);
    }
    const t = feed.time % now.seconds;
    writeCard(0, now, wordAt(now, t), feed.isLiked);
    if (feed.isSliding) writeCard(1, other, '', false);
    const u = material.uniforms;
    u.slide.value = feed.slide;
    u.done.value = Math.min(1, feed.time / now.seconds);
    if (burst > 0) { burst += dt / 0.9; if (burst >= 1) burst = 0; }
    u.burst.value = burst;
    const count = Math.min(now.comments.length, 1 + Math.floor(feed.time / 1.3));
    if (count !== said) said = count;
    writePage();
  }

  return {
    material, feed,
    texture: projector.textures[0], // what plays: its light falls on whoever sits there
    height: REEL.h / H,
    get isOn() { return isOn; },
    get isClose() { return isClose; },
    /** by: 1 as it is. When the room gets darker the screen does not. */
    setGain(by) { material.uniforms.gain.value = by; },
    get isSliding() { return isOn && (feed.isSliding || burst > 0); },
    /** Builds the first videos, so that nothing stops when he sits down. */
    async warm() { feed.start(); await projector.load(feed.now); await projector.load(feed.other); },
    /** Builds all the others, one at a time. pause(): resolves when a short stop is least noticed. */
    async warmAll(pause) { for (const clip of [...clips, nudge]) if (!projector.isReady(clip)) { await pause(); await projector.load(clip); } },
    start() {
      if (isOn) return;
      isOn = true;
      feed.start();
      nudge.said = null;
      screen.material = material;
      show(0);
    },
    stop() { isOn = false; if (isClose) this.setClose(false); screen.material = plain; },
    /** The people downstairs: who waits comes first. */
    setPeople(list) {
      const waiting = list.filter((a) => a.status === 'needs_you').sort((a, b) => a.statusSince - b.statusSince);
      office = { waiting, working: list.filter((a) => a.status === 'working').length, done: list.filter((a) => a.status === 'done').length };
    },
    /** You look at nothing else: more pixels, and the keys are written down. half: how much of the screen, 0..1, you see to each side of the middle. */
    setClose(is, half = 1) { isClose = is; side = is ? Math.round(half * W) : 1e4; projector.resize(...(is ? [504, 896] : [360, 640])); filmIn = 0; },
    next() { feed.wait(12); return feed.next(); },
    back() { feed.wait(12); return feed.back(); },
    like() { if (feed.like()) burst = 0.001; },
    /** What lies under this point of the screen: the one who needs you by id, 'like', 'video', or null. u, v: 0..1 from the left and from the bottom. */
    at(u, v) {
      const x = u * W;
      const y = (1 - v) * H;
      if (office.waiting.length && isIn(ask, x, y)) return office.waiting[0].id;
      return isIn(HEART, x, y) ? 'like' : isIn(REEL, x, y) ? 'video' : null;
    },
    /** What he did since the last call. */
    update(dt) {
      if (!isOn) return [];
      const events = feed.update(dt);
      for (const event of events) {
        if (event === 'arrive') { said = 0; filmIn = 0; nudge.said = null; }
        if (event === 'like') burst = 0.001;
      }
      show(dt);
      return events;
    },
    dispose() { projector.dispose(); material.dispose(); for (const p of [page, ...cards]) p.texture.dispose(); },
  };
}
