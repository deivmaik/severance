import test from 'node:test';
import assert from 'node:assert/strict';
import { captchaOf, nextTurn } from '../public/js/human.js';
import { codeOf, isSame, wordsOf } from '../public/js/human/letters.js';
import { SIDE, THINGS, judge, photosOf, squaresOf, streetOf } from '../public/js/human/street.js';
import { createElevator, glow, levelAt, levelName, sway } from '../public/js/elevator.js';

const TURNS = Array.from({ length: 60 }, (_, i) => i);
const MANY = Array.from({ length: 1500 }, (_, i) => i);

// ---------------------------------------------------------------- the check

test('it is another kind of captcha every time, and every kind comes round', () => {
  for (const turn of TURNS.slice(1)) assert.notEqual(captchaOf(turn).kind, captchaOf(turn - 1).kind);
  assert.deepEqual(new Set(TURNS.map((turn) => captchaOf(turn).kind)), new Set(['letters', 'squares', 'words', 'photos']));
});

test('a new picture is really another one, and the same turn is always the same', () => {
  for (const turn of TURNS) {
    const { kind, text, what } = captchaOf(turn);
    assert.deepEqual(captchaOf(turn), captchaOf(turn));
    for (let tries = 1; tries < 4; tries++) {
      const other = captchaOf(turn, tries);
      assert.equal(other.kind, kind);
      if (text) assert.notEqual(other.text, text); else assert.notEqual(other.what, what);
    }
    const later = captchaOf(turn + 4);
    if (text) assert.notEqual(later.text, text); else assert.notEqual(later.what, what);
  }
});

test('the turns count on, also after the page was loaded again or with nonsense in the store', () => {
  const kept = new Map();
  const store = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  assert.deepEqual([nextTurn(store), nextTurn(store), nextTurn({ ...store })], [0, 1, 2]);
  for (const bad of ['x', '-4', '1.5', 'Infinity', '']) {
    kept.set([...kept.keys()][0], bad);
    assert.deepEqual([nextTurn(store), nextTurn(store)], [0, 1], bad);
  }
});

test('six characters, and none that could be another one', () => {
  for (const i of MANY) assert.match(codeOf(i), /^[ADEFHKMNPRTWXYadefhkmnrtwxy347]{6}$/);
  assert.ok(new Set(MANY.map(codeOf)).size > 1490);
  for (const i of MANY) { const [a, b, ...more] = wordsOf(i).split(' '); assert.ok(a && b && a !== b && !more.length); }
});

test('capitals and spaces do not count, everything else does', () => {
  for (const typed of ['aKx7Wn', 'AKX7WN', ' akx 7wn ']) assert.ok(isSame(typed, 'aKx7Wn'), typed);
  for (const typed of ['', 'akx7w', 'akx7wm', 'akx7wnn']) assert.ok(!isSame(typed, 'aKx7Wn'), typed);
  assert.ok(isSame('Pencil  island', 'pencil island') && isSame('pencilisland', 'pencil island') && !isSame('island pencil', 'pencil island'));
});

test('every street has two to nine squares to pick, and what is looked for is inside the photo', () => {
  for (const i of MANY) {
    const scene = streetOf(i);
    const { must, may } = squaresOf(scene);
    assert.ok(must.size >= 2 && must.size <= 9, `${i} ${scene.what} ${must.size}`);
    assert.ok([...must].every((c) => !may.has(c)));
    assert.ok(THINGS[scene.what].many);
    for (const [x, y, w, h] of scene.core) assert.ok(x > -12 && y >= 0 && x + w < SIDE + 12 && y + h <= SIDE, `${i} ${scene.what} ${[x, y, w, h].map(Math.round)}`);
  }
});

test('nine photos, three or four of them right', () => {
  for (const i of MANY) {
    const { what, shown, must } = photosOf(i);
    assert.equal(shown.length, 9);
    assert.ok(must.size === 3 || must.size === 4);
    shown.forEach((name, n) => assert.equal(must.has(n), name === what));
    assert.ok(shown.every((name) => THINGS[name].one));
  }
});

test('all of it and nothing else, but a square with only a corner of it is right both ways', () => {
  const board = { must: new Set([1, 5]), may: new Set([4]) };
  for (const [picked, how] of [[[1, 5], 'right'], [[1, 4, 5], 'right'], [[1], 'some'], [[], 'some'], [[4], 'some'], [[1, 5, 9], 'wrong'], [[9], 'wrong']]) assert.equal(judge(board, new Set(picked)), how, String(picked));
});

// ---------------------------------------------------------------- the ride

/** An elevator with everything around it written down. `answer(yes)` is the person at the card. */
function setup({ onArrive = () => {}, calm = false, isReady } = {}) {
  const log = [];
  const seen = { doors: 0, asked: 0, askedFor: null, floor: null, level: null };
  let reply = null;
  const human = { ask: (to) => { seen.asked++; seen.askedFor = to; return new Promise((resolve, reject) => { reply = { resolve, reject }; }); } };
  const note = (name) => () => log.push(name);
  const panel = { press: (to) => log.push(`press ${to}`), update() {}, setFloor(floor, level) { seen.floor = floor; seen.level = level; } };
  const elevator = createElevator({
    human, isReady, panels: [panel], calm: { matches: calm },
    setDoors(k) { seen.doors = k; },
    sound: { click: note('click'), doors: note('doors'), ride: note('ride'), chime: note('chime') },
    onArrive(floor) { log.push(`arrive ${floor}`); assert.equal(seen.doors, 0, 'the scene only changes behind shut doors'); onArrive(floor); },
  });
  const run = (seconds, open) => { for (let i = 0; i < seconds * 60; i++) elevator.update(1 / 60, open); };
  const settle = () => new Promise((r) => { setImmediate(r); });
  const answer = async (yes) => { reply.resolve(yes); await settle(); };
  run(3);
  return { elevator, log, seen, run, answer, settle, fail: async () => { reply.reject(new Error('gone')); await settle(); }, count: (name) => log.filter((l) => l === name).length };
}

test('up: shut the doors, ask, ride, arrive once, open', async () => {
  const { elevator, seen, run, answer, count } = setup();
  assert.deepEqual([elevator.state, elevator.floor, seen.doors, seen.level], ['idle', 'down', 1, -4]);
  assert.equal(elevator.call('up'), true);
  assert.equal(elevator.locked, true);
  assert.equal(seen.floor, 'up', 'the button you pressed lights up');
  run(1);
  assert.deepEqual([elevator.state, seen.asked], ['closing', 0]);
  run(1);
  assert.deepEqual([elevator.state, seen.asked, seen.doors], ['asking', 1, 0]);
  run(30);
  assert.equal(elevator.state, 'asking', 'it waits as long as you need');
  await answer(true);
  run(1);
  assert.deepEqual([elevator.state, elevator.floor], ['riding', 'down']);
  assert.ok(seen.level > -4 && seen.level < 60);
  run(1);
  assert.equal(elevator.floor, 'up');
  run(4);
  assert.deepEqual([elevator.state, elevator.locked, seen.doors, seen.level, seen.floor], ['idle', false, 1, 60, 'up']);
  assert.deepEqual([count('arrive up'), count('chime'), count('ride')], [1, 1, 1]);
});

test('every ride asks, up and down, and says where it goes', async () => {
  const { elevator, seen, run, answer, count } = setup();
  for (let trip = 1; trip <= 3; trip++) {
    for (const [i, to] of ['up', 'down'].entries()) {
      assert.equal(elevator.call(to), true);
      run(2);
      assert.deepEqual([elevator.state, seen.asked, seen.askedFor, seen.doors], ['asking', trip * 2 - 1 + i, to, 0]);
      await answer(true); run(8);
      assert.deepEqual([elevator.state, elevator.floor, seen.doors, count(`arrive ${to}`)], ['idle', to, 1, trip]);
    }
  }
  assert.equal(seen.level, -4);
});

test('no on the way down keeps you in your office', async () => {
  const { elevator, seen, run, answer, count } = setup();
  elevator.call('up'); run(2); await answer(true); run(6);
  elevator.call('down'); run(2); await answer(false); run(2);
  assert.deepEqual([elevator.state, elevator.floor, seen.doors, seen.floor, seen.level, count('arrive down')], ['idle', 'up', 1, 'up', 60, 0]);
});

test('no: the doors open again and you are where you were', async () => {
  for (const say of ['answer', 'fail']) { // a broken card is a no as well
    const s = setup();
    const quiet = console.error;
    console.error = () => {};
    s.elevator.call('up'); s.run(2);
    await s[say](false);
    console.error = quiet;
    s.run(2);
    assert.deepEqual([s.elevator.state, s.elevator.floor, s.seen.doors, s.seen.floor, s.seen.level], ['idle', 'down', 1, 'down', -4]);
    assert.equal(s.count('ride'), 0);
    assert.equal(s.elevator.call('up'), true, 'and you can ask again');
  }
});

test('pressing again changes nothing', async () => {
  const { elevator, seen, run, answer, count } = setup();
  assert.equal(elevator.call('down'), false, 'you are already here');
  elevator.call('up');
  assert.equal(elevator.call('up'), false);
  run(0.5);
  assert.equal(elevator.call('down'), false);
  run(2);
  assert.equal(elevator.call('up'), false);
  await answer(true);
  run(0.5);
  assert.equal(elevator.call('down'), false);
  run(8);
  assert.deepEqual([elevator.state, elevator.floor, seen.asked, count('arrive up')], ['idle', 'up', 1, 1]);
});

test('a press from outside is only a press', () => {
  const { elevator, log, run } = setup();
  elevator.press('up');
  assert.deepEqual(log.slice(-2), ['press up', 'click']);
  run(3);
  assert.deepEqual([elevator.state, elevator.floor, elevator.locked], ['idle', 'down', false]);
});

test('as soon as you can walk out you can also ride again', async () => {
  const { elevator, run, answer, count } = setup();
  elevator.call('up'); run(2); await answer(false);
  assert.equal(elevator.call('up'), false, 'the doors have only started to open');
  while (elevator.locked) run(1 / 60);
  assert.equal(elevator.state, 'opening');
  assert.equal(elevator.call('up'), true);
  run(2); await answer(true); run(8);
  assert.deepEqual([elevator.state, elevator.floor, count('arrive up')], ['idle', 'up', 1]);
});

test('a hidden tab stands still, and one long step afterwards still gets everywhere', async () => {
  const { elevator, seen, answer, count } = setup();
  elevator.call('up');
  elevator.update(600);
  assert.deepEqual([elevator.state, seen.asked, seen.doors], ['asking', 1, 0]);
  await answer(true);
  elevator.update(600);
  assert.deepEqual([elevator.state, elevator.floor, seen.doors, count('arrive up'), count('chime')], ['idle', 'up', 1, 1, 1]);
});

test('when the other floor cannot be shown, the car brings you back', async () => {
  const quiet = console.error;
  console.error = () => {};
  const { elevator, seen, run, answer } = setup({ onArrive() { throw new Error('no graphics'); } });
  elevator.call('up'); run(2); await answer(true); run(6);
  console.error = quiet;
  assert.deepEqual([elevator.state, elevator.floor, seen.doors, seen.level], ['idle', 'down', 1, -4]);
});

test('a floor that is not built yet makes the ride longer, not wrong', async () => {
  let isBuilt = false;
  const { elevator, seen, run, answer, count } = setup({ isReady: (to) => to === 'down' || isBuilt });
  elevator.call('up'); run(2); await answer(true); run(20);
  assert.deepEqual([elevator.state, elevator.floor, elevator.locked, seen.doors, count('arrive up')], ['riding', 'down', true, 0, 0]);
  assert.ok(elevator.light < 0.2, 'it waits in the dark, and the change of the scene stays hidden');
  isBuilt = true;
  run(5);
  assert.deepEqual([elevator.state, elevator.floor, seen.doors, count('arrive up')], ['idle', 'up', 1, 1]);
  elevator.call('down'); run(2); await answer(true); run(8);
  assert.equal(elevator.floor, 'down');
});

test('the lights are only down while the scene changes', () => {
  assert.deepEqual([glow(0), glow(0.8), glow(2.3), glow(3.1)], [1, 1, 1, 1]);
  assert.ok(glow(1.55) < 0.2);
});

test('after the page was loaded again the car stands where it was, and a second panel shows it too', async () => {
  const { elevator, seen, run, answer, count } = setup();
  elevator.standAt('up');
  assert.deepEqual([elevator.state, elevator.floor, seen.doors, seen.floor, seen.level], ['idle', 'up', 0, 'up', 60]);
  const other = {};
  elevator.add({ press() {}, update() {}, setFloor(floor, level) { Object.assign(other, { floor, level }); } });
  assert.deepEqual(other, { floor: 'up', level: 60 });
  assert.equal(seen.asked, 0, 'coming back is not a ride');
  elevator.call('down'); run(2); await answer(true); run(8);
  assert.deepEqual([elevator.floor, seen.asked, count('arrive down'), other.level], ['down', 1, 1, -4]);
});

test('while nobody rides the doors do what they are told', () => {
  const { seen, run } = setup();
  run(2, false);
  assert.equal(seen.doors, 0);
  run(2, true);
  assert.equal(seen.doors, 1);
});

test('the ride is barely felt, and not at all when motion is reduced', async () => {
  for (const calm of [false, true]) {
    const { elevator, run, answer } = setup({ calm });
    elevator.call('up'); run(2); await answer(true);
    let low = 0;
    let high = 0;
    for (let i = 0; i < 200; i++) { run(1 / 60); low = Math.min(low, elevator.offset); high = Math.max(high, elevator.offset); }
    if (calm) assert.deepEqual([low, high], [0, 0]);
    else assert.ok(low < -0.005 && low > -0.02 && high > 0.005 && high < 0.02, `${low} ${high}`);
  }
  assert.equal(sway(1.5, true), 0, 'nothing in the middle, where the scene changes');
});

test('the display counts without a floor 0', () => {
  const up = Array.from({ length: 200 }, (_, i) => levelAt(i / 199, -4, 60));
  assert.deepEqual([up[0], up.at(-1)], [-4, 60]);
  assert.ok(!up.includes(0));
  assert.ok(up.every((level, i) => !i || level >= up[i - 1]));
  assert.deepEqual([-4, -1, 1, 60].map(levelName), ['B4', 'B1', '1', '60']);
});
