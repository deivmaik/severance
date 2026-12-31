import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pace, Spring, room } from '../public/js/smooth.js';

test('the camera spring gets there without overshoot, and the same at every frame rate', () => {
  const at = (hz) => { const s = new Spring(0); let top = 0; for (let i = 0; i < hz * 0.3; i++) { s.to(1, 0.2, 1 / hz); top = Math.max(top, s.value); } assert.ok(top <= 1.0001); return s.value; };
  assert.ok(Math.abs(at(50) - at(100)) < 0.01);
  assert.ok(at(100) > 0.75);
});

test('it comes closer before a wall is in the way, step by step', () => {
  // A wall one metre behind you that starts at x = 0.6. You turn, so the camera swings towards it.
  const clear = (turn) => (dx, dz, a) => { const x = Math.sin(turn + a) * 2.7; return x > 0.6 ? 0.4 : 1; };
  let last = room(clear(-1), 0, 0);
  let jump = 0;
  for (let turn = -1; turn < 0.6; turn += 0.02) { const now = room(clear(turn), 0, 0); jump = Math.max(jump, Math.abs(now - last)); last = now; }
  assert.equal(last, 0.4);
  assert.ok(jump < 0.35, `the biggest change at once was ${jump}`); // straight to the wall it would be 0.6
});

const run = (pace, hz, seconds, cost = 0) => {
  const beat = 1000 / hz; let last = 0; let drawn = 0; const words = [];
  for (let t = beat; t < seconds * 1000; t += beat) {
    pace.tick(t);
    const gap = t - last;
    if (!pace.isDue(gap)) continue;
    last = t; drawn++;
    const word = pace.judge(gap, t);
    if (word) words.push(word);
    if (cost > beat) t += beat * Math.floor(cost / beat); // the next pictures of the screen are missed
  }
  return { fps: drawn / seconds, words };
};

test('it draws every picture of a 60, 100 and 120 Hz screen', () => {
  for (const hz of [60, 100, 120]) assert.ok(Math.abs(run(new Pace(), hz, 4).fps - hz) < 4, `${hz} Hz`);
  assert.ok(run(new Pace(), 240, 4).fps <= 125);
});

test('it says when the laptop cannot keep up', () => {
  const pace = new Pace();
  run(pace, 100, 1);
  pace.lastTick = 0;
  assert.ok(run(pace, 100, 3, 14).words.includes('slower'));
  assert.equal(Math.round(pace.beat), 10, 'it does not take it for a slow screen');
  assert.deepEqual(run(new Pace(), 100, 3).words, []);
});

test('no jump after standing still or after one late picture, and no slow motion when it stays slow', () => {
  const pace = new Pace();
  assert.ok(pace.time(170, true) < 17);
  for (let i = 0; i < 40; i++) pace.time(16.7, false);
  assert.ok(pace.time(90, false) < 32);
  let sum = 0;
  for (let i = 0; i < 40; i++) sum += pace.time(80, false);
  assert.ok(sum > 40 * 80 * 0.8);
});
