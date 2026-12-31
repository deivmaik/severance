// Walking and sitting upstairs with the real furniture in the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as plan from '../public/js/upstairs/plan.js';
import { placeScreens } from '../public/js/upstairs/cameras/places.js';
import { goAround } from '../public/js/upstairs/furniture.js';
import { nearSun } from '../public/js/upstairs/figure.js';
import { createSitting, wayToChair } from '../public/js/upstairs/sitting.js';

const { ARC, OCULUS, SEAT, SUN } = plan;
goAround();

/** Walks like the player does: straight at each goal, and the furniture pushes back. Returns how far from the last goal it ends. */
function walk(at, goals) {
  for (const goal of goals) {
    for (let i = 0; i < 600 && Math.hypot(goal.x - at.x, goal.z - at.z) > 0.12; i++) {
      const d = Math.hypot(goal.x - at.x, goal.z - at.z);
      at = plan.resolveUpstairs(at.x + ((goal.x - at.x) / d) * Math.min(0.05, d), at.z + ((goal.z - at.z) / d) * Math.min(0.05, d));
    }
  }
  return Math.hypot(goals.at(-1).x - at.x, goals.at(-1).z - at.z);
}

test('a click on the chair gets you there from anywhere, also from behind the desk and the screens', () => {
  for (const people of [2, 24, 60]) {
    plan.hangScreens(placeScreens(people));
    for (let x = -14.5; x < 15; x += 1.1) for (let z = -24.5; z < 9; z += 1.1) {
      const start = plan.resolveUpstairs(x, z);
      const left = walk(start, wayToChair(start.x, start.z).path);
      assert.ok(left < 0.15, `${people} people, from ${start.x.toFixed(2)}, ${start.z.toFixed(2)}: ${left.toFixed(2)} m missing`);
    }
  }
  plan.hangScreens([]);
});

test('sitting down: you end in the chair and face the desk, and standing up puts you beside it', () => {
  for (const x of [-0.9, 0.9]) {
    const poses = [];
    const chair = { rotation: { y: SEAT.ry } };
    const seat = createSitting({ chair, me: { setPose: (name) => poses.push(name), setSpeed() {} } });
    const run = (player, seconds) => { for (let i = 0; i < seconds * 60; i++) seat.update(1 / 60, player); };
    const { path, ry } = seat.come({ x, z: SEAT.z + 0.5 });
    const player = { ...path.at(-1), ry };
    assert.equal(Math.sign(player.x - SEAT.x), Math.sign(x), 'on the side you come from');
    run(player, 0.6);
    assert.ok(Math.abs(chair.rotation.y - SEAT.ry) > 1, 'the chair turns to you');
    assert.equal(seat.holds, false);
    seat.down(player);
    assert.deepEqual([seat.holds, seat.isDown, seat.isMoving], [true, true, true]);
    run(player, 2);
    assert.deepEqual([player.x, player.z, seat.isMoving], [SEAT.x, SEAT.z, false]);
    assert.ok(Math.abs(Math.sin((player.ry - SEAT.ry) / 2)) < 1e-6 && Math.abs(chair.rotation.y - SEAT.ry) < 1e-6);
    seat.up();
    assert.deepEqual([seat.holds, seat.isDown], [true, false]);
    run(player, 2);
    assert.deepEqual([seat.holds, seat.isMoving, poses.at(-1)], [false, false, 'stand']);
    const free = plan.resolveUpstairs(player.x, player.z);
    assert.ok(Math.hypot(free.x - player.x, free.z - player.z) < 0.05, 'nothing pushes you away from where you stand up');
  }
});

test('low screens are a wall to you and to the camera behind you, high ones are not', () => {
  const front = ARC.z - ARC.r;
  const through = () => walk({ x: 0, z: front + 1.5 }, [{ x: 0, z: front - 1 }]);
  plan.hangScreens(placeScreens(60));
  assert.ok(through() > 1, 'the lowest row of a big team hangs in your way');
  const inside = { x: 0, y: 1.7, z: front + 1.5 };
  const behind = { x: 0, y: 2, z: front - 1 };
  assert.ok(plan.clearOfThings(inside, behind) < 0.7);
  assert.equal(plan.clearOfThings(inside, { x: 0, y: 1.7, z: front + 0.5 }), 1);
  plan.hangScreens([{ ry: 0, w: 1.75, h: 1, y: 3.8 }]);
  assert.ok(through() < 0.15, 'one that hangs above your head does not');
  plan.hangScreens([]);
  assert.equal(plan.clearOfThings(inside, behind), 1);
});

test('a camera keeps off the walls, a button on a wall can still be seen', () => {
  const eye = { x: 0, z: 9.2 };
  const button = { x: 1.06, z: 11.23 };
  assert.ok(plan.clearUpstairs(eye, button) < 0.97);
  assert.equal(plan.clearUpstairs(eye, button, 0), 1);
  assert.ok(plan.clearUpstairs(eye, { x: 4, z: 9.2 }, 0) < 0.5, 'but nothing behind a wall');
});

test('you only throw a shadow where the sun comes down', () => {
  const down = OCULUS.y / -SUN.y;
  assert.ok(nearSun(OCULUS.x + SUN.x * down, OCULUS.z + SUN.z * down), 'the middle of the pool of light');
  assert.ok(!nearSun(SEAT.x, SEAT.z));
  assert.ok(!nearSun(0, 8));
});
