import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLayout, assignSeats, createNav, resolveCollision, clearLine } from '../public/js/layout.js';

const depts = (n) => Array.from({ length: n }, (_, i) => ({ id: `d${i}`, name: `D${i}` }));

test('every seat can be reached on foot from the elevator', () => {
  const l = buildLayout(depts(5));
  const nav = createNav(l);
  for (const room of l.rooms) for (const s of room.seats) {
    for (const goal of [s.stand, s.visit]) {
      const p = nav.findPath(l.elevator.exit, goal);
      assert.ok(p, `${s.id} unreachable`);
      let at = p[0];
      for (const q of p.slice(1, -1)) { assert.ok(clearLine(l, at, q, 0.15), `${s.id} path crosses a wall`); at = q; }
    }
  }
});
test('stand and visit points are not inside furniture', () => {
  const l = buildLayout(depts(2));
  for (const s of l.rooms.flatMap((r) => r.seats)) for (const p of [s.stand, s.visit])
    for (const c of l.colliders) assert.ok(!(p.x > c.minX && p.x < c.maxX && p.z > c.minZ && p.z < c.maxZ), `${s.id} in ${c.tag}`);
});
test('the player cannot walk through a wall', () => {
  const l = buildLayout(depts(2));
  let p = { x: 0, z: 5 };
  for (let i = 0; i < 200; i++) p = resolveCollision(l, p.x + 0.1, p.z);
  assert.ok(p.x < 1.3);
});
test('the player can walk through a door', () => {
  const l = buildLayout(depts(1));
  let p = { x: 0, z: l.rooms[0].cz };
  for (let i = 0; i < 40; i++) p = resolveCollision(l, p.x - 0.1, p.z);
  assert.ok(p.x < -3, String(p.x));
});
test('seats are sticky, managers get manager desks, extra people overflow', () => {
  const l = buildLayout(depts(1));
  const mk = (id, o = {}) => ({ id, departmentId: 'd0', parentId: null, isOrchestrator: false, ...o });
  const boss = mk('boss', { isOrchestrator: true });
  const a1 = assignSeats(l, [boss, mk('a'), mk('h1', { parentId: 'boss' })]);
  assert.equal(a1.seats.get('boss').kind, 'manager');
  const prev = new Map([...a1.seats].map(([k, s]) => [k, s.id]));
  const many = Array.from({ length: 30 }, (_, i) => mk(`x${i}`, { parentId: 'boss' }));
  const a2 = assignSeats(l, [...many, boss, mk('a'), mk('h1', { parentId: 'boss' })], prev);
  for (const id of ['boss', 'a', 'h1']) assert.equal(a2.seats.get(id).id, prev.get(id));
  assert.equal(new Set([...a2.seats.values()].map((s) => s.id)).size, a2.seats.size);
  assert.equal(a2.seats.size + a2.overflow.get('d0').length, 33);
});
