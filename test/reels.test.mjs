// The feed on the wide screen upstairs: how he scrolls, what the videos bring with them, and where the camera may go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { createFeed } from '../public/js/reels/feed.js';
import { loadClips, nudge } from '../public/js/reels/clips.js';
import { ANGLES, createSeatView, stringTo } from '../public/js/upstairs/seatview.js';
import { ULTRAWIDE } from '../public/js/upstairs/plan.js';

const luck = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const some = ['a', 'b', 'c', 'd'].map((id) => ({ id, seconds: 8 }));
const nap = { id: 'nudge', seconds: 8 };
const run = (feed, seconds, dt = 1 / 30) => { const all = []; for (let t = 0; t < seconds; t += dt) all.push(...feed.update(dt)); return all; };

test('he goes on by himself, every few seconds, and never sees the same one twice in a row', () => {
  const feed = createFeed({ clips: some, nudge: nap, random: luck(7) });
  feed.start();
  const seen = [feed.now.id];
  const began = [];
  let time = 0;
  for (; time < 600; time += 1 / 30) for (const e of feed.update(1 / 30)) if (e === 'arrive') { seen.push(feed.now.id); began.push(time); }
  assert.ok(seen.length > 80 && seen.length < 260, `${seen.length} in ten minutes`);
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
  seen.forEach((id, i) => assert.equal(id === 'nudge', i % 7 === 6, `number ${i}`));
  for (let i = 1; i < began.length; i++) assert.ok(began[i] - began[i - 1] > 1 && began[i] - began[i - 1] < 9);
});

test('your keys: next, back to the same one, not further back than the first', () => {
  const feed = createFeed({ clips: some, random: luck(3) });
  feed.start();
  const first = feed.now;
  assert.equal(feed.back(), false);
  assert.equal(feed.next(), true);
  assert.equal(feed.next(), false, 'one at a time');
  assert.equal(feed.other === first, false);
  run(feed, 0.6);
  const second = feed.now;
  feed.back();
  assert.equal(feed.other, first);
  run(feed, 0.6);
  assert.equal(feed.now, first);
  feed.next();
  run(feed, 0.6);
  assert.equal(feed.now, second);
});

test('he waits for a video that is not built yet, and for you when you scrolled yourself', () => {
  let isReady = false;
  const feed = createFeed({ clips: some, isReady: () => isReady, random: luck(5) });
  feed.start();
  feed.next();
  assert.deepEqual(run(feed, 3), ['flick']);
  assert.equal(feed.slide, 0);
  isReady = true;
  assert.ok(run(feed, 0.5).includes('arrive'));
  const other = createFeed({ clips: some, random: luck(5) });
  other.start();
  other.wait(12);
  assert.deepEqual(run(other, 11.8), []);
});

test('a like stays with its video', () => {
  const feed = createFeed({ clips: some, random: () => 0.5 });
  feed.start();
  assert.equal(feed.like(), true);
  assert.ok(feed.isLiked);
  feed.next();
  run(feed, 0.6);
  assert.ok(!feed.isLiked);
  feed.back();
  run(feed, 0.6);
  assert.ok(feed.isLiked);
  assert.equal(feed.like(), false);
});

test('every video brings what the app shows, and nobody real', async () => {
  const clips = await loadClips();
  const files = readdirSync(new URL('../public/js/reels/clips/', import.meta.url)).filter((f) => f.endsWith('.js'));
  assert.equal(clips.length, files.length, 'every file is in the list');
  assert.equal(new Set(clips.map((c) => c.id)).size, clips.length);
  for (const c of [...clips, nudge]) {
    for (const key of ['id', 'user', 'caption', 'sound', 'likes']) assert.ok(typeof c[key] === 'string' && c[key], `${c.id}: ${key}`);
    assert.ok(c.seconds >= 5 && c.seconds <= 16, `${c.id}: ${c.seconds} s`);
    assert.ok(c.comments.length >= 3 && c.comments.every(([name, text]) => name && text), c.id);
    assert.match(c.glsl, /vec3 film\s*\(\s*vec2 \w+,\s*float \w+\s*\)/, c.id);
    const words = typeof c.words === 'function' ? c.words({ since: 300, working: 2, done: 0 }) : c.words ?? [];
    for (const [from, to, text] of words) assert.ok(from < to && to <= c.seconds + 0.01 && text, `${c.id}: ${text}`);
    assert.doesNotMatch(JSON.stringify([c.user, c.caption, c.sound, c.comments, words]), /instagram|tiktok|youtube|facebook|https?:/i, c.id);
  }
});

test('the one in between knows how it is going downstairs', () => {
  const say = (o) => nudge.words({ since: 200, working: 0, done: 0, ...o })[1][2];
  assert.match(say({ done: 1 }), /1 of your agents is done/);
  assert.match(say({ done: 3 }), /3 of your agents are done/);
  assert.match(say({ working: 1 }), /1 agent is working/);
  assert.match(say({}), /Nobody/);
});

test('the camera around the seat never goes into the wide screen or the desk', () => {
  const head = { x: -0.02, y: 1.12, z: -15.98 };
  const view = createSeatView();
  view.jump();
  for (let yaw = -Math.PI; yaw < Math.PI; yaw += 0.07) for (const pitch of [-0.3, 0, 0.3, 0.8, 1.1]) for (const by of [-1.2, 0, 1]) {
    view.set('front');
    view.turn(yaw, pitch);
    view.zoom(by);
    view.jump();
    view.update(1 / 60, head, { aside: 0.2 });
    const { eye } = view;
    const isBeside = Math.abs(eye.x - ULTRAWIDE.x) > ULTRAWIDE.w / 2 || eye.y > ULTRAWIDE.y + ULTRAWIDE.h / 2;
    assert.ok(eye.z > ULTRAWIDE.z + 0.08 || isBeside, `in the glass at ${JSON.stringify(eye)}`);
    assert.ok(eye.y >= 0.4 && (eye.z > -15.8 || eye.y > 0.8), `in the desk at ${JSON.stringify(eye)}`);
  }
  assert.equal(stringTo(head, 0, 0, 3), 3, 'behind you there is room');
});

test('V goes once around and comes back, the short way', () => {
  const view = createSeatView();
  const names = ANGLES.map(() => view.next());
  assert.deepEqual(names, [...ANGLES.slice(1), ANGLES[0]].map((a) => a.name));
  view.set('side'); view.turn(9, 0); view.jump(); // more than once around you
  const from = view.yaw;
  view.set('front'); view.jump();
  assert.ok(Math.abs(view.yaw - from) <= Math.PI + 1e-6);
});
