import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { act, AGENTS, judge, load, play, SCENES } from '../dev/motion.mjs';

const kit = await load();
const up = (f) => Math.min(...f.up); // the lower hand, in degrees above its shoulder

test('both arms are up in every phase of the run', () => {
  for (const seed of ['player', 'zoe', 'max']) {
    const run = play(kit, 'run', { seed }).filter((f) => f.t > 1.6);
    const phases = new Set(run.map((f) => Math.floor(f.stride * 12)));
    assert.equal(phases.size, 12, 'the whole stride was seen');
    for (const f of run) {
      assert.ok(up(f) > 15, `${seed}: a hand is down at ${f.t.toFixed(2)} s, ${f.up.map(Math.round)}`);
      assert.ok(Math.abs(f.up[0] - f.up[1]) < 15, `${seed}: one hand is much higher at ${f.t.toFixed(2)} s, ${f.up.map(Math.round)}`);
    }
  }
});

test('never just one hand up: in turns, for a manager with a tablet, or at a jog', () => {
  for (const [name, role] of [...Object.keys(SCENES).map((n) => [n, 'player']), ['hurry', 'manager'], ['hurry', 'lead'], ['jog', 'manager'], ['late', 'manager']]) {
    for (const f of play(kit, name, { seed: role === 'player' ? 'player' : 'boss', role })) assert.ok(!(Math.max(...f.up) > 10 && up(f) < -10), `${name}, ${role}, ${f.t.toFixed(2)} s: ${f.up.map(Math.round)}`);
  }
});

test('nothing jumps from one frame to the next', () => {
  // Change of speed in m/s. A run into a wall is left out: that is a jolt for real.
  const most = { hips: 1.6, chest: 1.6, head: 2, handL: 4, handR: 4 };
  for (const [fps, dt] of [[50, () => 1 / 50], [60, () => 1 / 60], [100, () => 1 / 100]]) {
    for (const name of [...Object.keys(SCENES), ...Object.keys(AGENTS)].filter((n) => n !== 'wall')) {
      const { jump } = judge(play(kit, name, { dt, ...(name in AGENTS && { seed: 'boss', role: 'manager' }) }));
      for (const [part, limit] of Object.entries(most)) assert.ok(jump[part][0] < limit, `${name} at ${fps}: ${part} ${jump[part][0].toFixed(2)} at ${jump[part][1].toFixed(2)} s`);
    }
  }
});

test('a foot on the floor stays where it is, also in turns and with a long frame', () => {
  const long = (n) => (n % 20 === 19 ? 0.06 : 1 / 60);
  for (const dt of [() => 1 / 60, long]) for (const name of [...Object.keys(SCENES), ...Object.keys(AGENTS)]) {
    const j = judge(play(kit, name, { dt }), { sitting: true });
    assert.ok(j.stand < 0.015, `${name}: ${(j.stand * 100).toFixed(1)} cm`);
    assert.ok(j.under > -0.003, `${name}: ${(j.under * 100).toFixed(1)} cm under the floor`);
  }
});

test('leans into a turn, and stands straight again on a straight line', () => {
  const value = (s) => s.value;
  const { Person, createLook } = kit;
  const p = new Person('player', createLook('player', 'player'), null);
  const camera = { position: { x: 0, y: 1.7, z: -3 } };
  let now = 0;
  const run = (seconds, turn) => {
    for (const end = now + seconds; now < end;) {
      now += 1 / 60;
      const { position, rotation } = p.root;
      rotation.y += turn / 60; position.x += Math.sin(rotation.y) * 4.6 / 60; position.z += Math.cos(rotation.y) * 4.6 / 60;
      p.update(1 / 60, now, camera);
    }
  };
  p.setPose('walk'); p.setSpeed(4.6);
  run(1.5, 0); run(1, 2.3);
  assert.ok(Math.abs(value(p.body.bank)) > 0.15, `leans ${value(p.body.bank).toFixed(2)}`);
  run(1.5, 0);
  assert.ok(Math.abs(value(p.body.bank)) < 0.005, `still leans ${value(p.body.bank).toFixed(3)}`);
  assert.ok(Math.abs(value(p.body.surge)) < 0.005, `still leans forward ${value(p.body.surge).toFixed(3)}`);
  p.dispose();
  const straight = play(kit, 'run').filter((f) => f.t > 2);
  const tilt = straight.reduce((sum, f) => sum + f.tilt, 0) / straight.length;
  assert.ok(Math.abs(tilt) < 0.03, `leans to one side on average: ${tilt.toFixed(3)}`);
  assert.ok(Math.max(...straight.map((f) => Math.abs(f.tilt))) < 0.16);
});

test('the back of a hem goes along with a leg that goes back, and stays where it is on a chair', () => {
  const { Person, createLook, BONE } = kit;
  const p = new Person('player', createLook('player', 'player'), null);
  const camera = { position: { x: 0, y: 1.7, z: -3 } };
  let far = 0;
  for (const { h, now } of act(p, 'walk', () => 1 / 60)) {
    p.update(h, now, camera);
    for (const s of ['L', 'R']) {
      const [tail, thigh] = ['tail', 'thigh'].map((n) => { const q = p.skeleton.bones[BONE[n + s]].quaternion; return 2 * Math.atan2(q.x, q.w); });
      assert.ok(tail >= -1e-6 && tail > thigh - 0.05, `${now.toFixed(2)} s: leg ${thigh.toFixed(2)}, hem ${tail.toFixed(2)}`);
      far = Math.max(far, tail);
    }
  }
  assert.ok(far > 0.3, 'a leg went back');
  p.setPose('sit_type'); p.setSpeed(0);
  for (let i = 0; i < 120; i++) p.update(1 / 60, 10 + i / 60, camera);
  for (const s of ['L', 'R']) assert.ok(Math.abs(p.skeleton.bones[BONE[`tail${s}`]].quaternion.x) < 0.01);
  p.dispose();
});

test('next to a wall and in a doorway both hands stay up and out of the wall', () => {
  const long = (x) => [{ minX: x, maxX: 99, minZ: -99, maxZ: 99 }];
  const door = [{ minX: 1.1, maxX: 9, minZ: 4, maxZ: 4.16 }, { minX: -9, maxX: -0.5, minZ: 4, maxZ: 4.16 }]; // not through the middle
  for (const [name, walls] of [['close', long(0.27)], ['near', long(0.6)], ['door', door]]) for (const [seed, role] of [['player', 'player'], ['boss', 'manager'], ['crowd13', 'helper']]) {
    const p = new kit.Person(seed, kit.createLook(seed, role), null);
    for (const { h, now } of act(p, 'run', () => 1 / 60)) {
      p.update(h, now, null, walls);
      p.root.updateMatrixWorld(true);
      if (now < 1.4) continue; // the arms are up
      const at = (bone) => p.skeleton.bones[kit.BONE[bone]].getWorldPosition(new THREE.Vector3());
      for (const s of ['L', 'R']) {
        const hand = at(`hand${s}`);
        assert.ok(hand.y > at(`arm${s}`).y + 0.15, `${name}, ${seed}: hand ${s} is up at ${now.toFixed(2)} s`);
        for (const w of walls) assert.ok(hand.x < w.minX || hand.x > w.maxX || hand.z < w.minZ || hand.z > w.maxZ, `${name}, ${seed}: hand ${s} is in the wall at ${now.toFixed(2)} s`);
      }
    }
    p.dispose();
  }
});
