import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLayout, DIM } from '../public/js/layout.js';
import { spotFor, aim, boredom, zoomed, fovOf, LENS } from '../public/js/upstairs/cameras/spots.js';
import { createTurns, weightOf } from '../public/js/upstairs/cameras/turns.js';
import { deskOrder } from '../public/js/upstairs/cameras/order.js';
import { besideRow, besideSize, placeScreens } from '../public/js/upstairs/cameras/places.js';
import { ARC, ceilingAt } from '../public/js/upstairs/plan.js';
import { oneLine } from '../public/js/upstairs/cameras/type.js';
import { overviewOf } from '../public/js/upstairs/overview.js';

const layout = buildLayout(['Storefront', 'Interface kit', 'Data platform', 'Release desk', 'Mobile app'].map((name, i) => ({ id: `d${i}`, name })));
const seats = layout.rooms.flatMap((room) => room.seats.map((seat) => ({ room, seat })));
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('every camera hangs in its own room, clear of walls, dividers and people', () => {
  assert.equal(seats.length, 5 * 19);
  for (const { room, seat } of seats) {
    const { at } = spotFor(seat);
    const r = room.rect;
    assert.ok(at.x > r.minX + 0.3 && at.x < r.maxX - 0.3 && at.z > r.minZ + 0.3 && at.z < r.maxZ - 0.3, `${seat.id}: in the room`);
    assert.ok(at.y > DIM.partitionH + 0.4 && at.y < DIM.roomH - 0.4, `${seat.id}: over the dividers, under the ceiling`);
    assert.ok(flat(at, seat.visit) > 1, `${seat.id}: not where a manager stands`);
    for (const other of room.seats) {
      assert.ok(flat(at, other) > 0.6, `${seat.id}: not in the head of ${other.id}`);
      assert.ok(flat(at, other.stand) > 0.55, `${seat.id}: not in ${other.id} when they get up`);
    }
  }
});

test('the person is on one side of the picture and the laptop on the other, both whole', () => {
  const half = Math.tan((LENS.fov * Math.PI) / 360);
  for (const { seat } of seats) {
    const spot = spotFor(seat);
    for (let time = 0; time < 40; time += 1.7) {
      const to = aim(spot, time, 0, 0, {});
      const f = { x: to.x - spot.at.x, y: to.y - spot.at.y, z: to.z - spot.at.z };
      const l = Math.hypot(f.x, f.y, f.z);
      const flatL = Math.hypot(f.x, f.z);
      const right = { x: -f.z / flatL, z: f.x / flatL };
      const across = (p, y) => { // where a point lands, -1..1 from left to right
        const d = { x: p.x - spot.at.x, y: y - spot.at.y, z: p.z - spot.at.z };
        const deep = (d.x * f.x + d.y * f.y + d.z * f.z) / l;
        assert.ok(deep > LENS.near);
        return (d.x * right.x + d.z * right.z) / deep / half / LENS.aspect;
      };
      const lid = across(seat.laptop, seat.laptop.y + 0.1);
      const head = across(seat, 1.15);
      assert.ok(Math.abs(lid) < 0.75 && Math.abs(head) < 0.85, `${seat.id}: laptop ${lid.toFixed(2)}, head ${head.toFixed(2)}`);
      assert.ok(Math.abs(lid - head) > 0.4, `${seat.id}: the head is not in front of the laptop`);
    }
  }
});

test('when somebody asks, the camera zooms out until the raised hand is in the picture, and the laptop still is', () => {
  let wide = 0;
  for (let i = 0; i < 40; i++) wide = zoomed(wide, true, 0.05);
  assert.equal(wide, 1);
  assert.ok(zoomed(wide, false, 0.05) < 1 && zoomed(0, false, 0.05) === 0);
  assert.equal(fovOf(0), LENS.fov);
  const half = Math.tan((fovOf(1) * Math.PI) / 360);
  for (const { seat } of seats) {
    const spot = spotFor(seat);
    const to = aim(spot, 0, 0, 1, {});
    const down = (p) => Math.atan2(spot.at.y - p.y, flat(spot.at, p));
    const hand = { x: seat.x, y: 1.6, z: seat.z + Math.sin(seat.ry) * 0.285 };
    for (const p of [hand, { x: seat.laptop.x, y: seat.laptop.y, z: seat.laptop.z }]) assert.ok(Math.abs(Math.tan(down(p) - down(to))) < half * 0.95, `${seat.id}: ${p === hand ? 'hand' : 'laptop'}`);
  }
});

test('a camera looks away only when nothing has happened for a while, and never for long', () => {
  const { seat } = seats[0];
  const spot = spotFor(seat);
  let away = 0;
  for (let t = 0; t < 640; t += 0.1) {
    assert.equal(boredom(spot.seed, t, 10), 0);
    const k = boredom(spot.seed, t, 100);
    assert.ok(k >= 0 && k <= 1);
    if (k > 0.5) away++;
  }
  assert.ok(away / 6400 > 0.03 && away / 6400 < 0.1, `away ${away / 64} % of the time`);
});

/** Who gets filmed in so many frames, from this second on. */
function film(turns, frames, from = 0) {
  const got = new Map();
  for (let i = 0; i < frames; i++) { const id = turns.next(from + i / 60); got.set(id, (got.get(id) ?? 0) + 1); }
  return got;
}

test('everybody in view is filmed, whoever matters more often, and nobody waits long', () => {
  const turns = createTurns();
  for (let i = 0; i < 60; i++) {
    turns.add(`a${i}`, { room: `r${i % 7}` });
    turns.weigh(`a${i}`, weightOf({ status: i < 5 ? 'needs_you' : i < 40 ? 'working' : 'idle', pointed: i === 50, inView: true, far: false }));
  }
  const got = film(turns, 1200);
  assert.equal(got.size, 60);
  const [asks, works, idles, pointed] = ['a0', 'a20', 'a45', 'a50'].map((id) => got.get(id));
  assert.ok(pointed > asks && asks > works * 2 && works > idles, JSON.stringify({ pointed, asks, works, idles }));

  const last = new Map();
  let longest = 0;
  for (let i = 0; i < 1200; i++) { const id = turns.next(20 + i / 60); longest = Math.max(longest, i - (last.get(id) ?? i)); last.set(id, i); }
  assert.ok(longest < 200, `${longest} frames between two pictures`);
});

test('nobody out of view is filmed, and somebody who comes back does not push the others aside', () => {
  const turns = createTurns();
  for (const id of ['a', 'b', 'c']) turns.add(id, { room: 'r' });
  turns.weigh('c', 0);
  assert.equal(film(turns, 300).has('c'), false);
  turns.weigh('c', 1);
  const got = film(turns, 30, 5);
  assert.ok(got.get('c') >= 9 && got.get('c') <= 12, `${got.get('c')} of 30`);
  for (const id of ['a', 'b', 'c']) turns.weigh(id, 0);
  assert.equal(turns.next(99), null);
  turns.remove('a');
  turns.weigh('a', 1); // gone, so this does nothing
  assert.equal(turns.next(99), null);
});

test('a picture that costs more waits its rest, also when it is the only one', () => {
  const turns = createTurns();
  turns.add('hall', { rest: 1 });
  assert.equal(film(turns, 600).get('hall'), 10);
});

test('the wall follows the desks, and the same people always hang in the same order', () => {
  const agents = seats.slice(0, 60).map(({ seat }, i) => ({ id: `a${(i * 37) % 60}`, seat }));
  const seatOf = (id) => (id === 'a7' ? null : agents.find((a) => a.id === id)?.seat);
  const order = deskOrder(layout, agents, seatOf);
  assert.equal(new Set(order.map((o) => o.agent.id)).size, 60);
  assert.equal(order.at(-1).agent.id, 'a7');
  assert.equal(order.at(-1).seat, null);
  assert.equal(order[0].seat.kind, 'manager');
  const rooms = order.slice(0, -1).map((o) => o.seat.roomId);
  assert.equal(rooms.filter((r, i) => r !== rooms[i - 1]).length, new Set(rooms).size, 'room by room');
  assert.deepEqual(deskOrder(layout, [...agents].reverse(), seatOf).map((o) => o.agent.id), order.map((o) => o.agent.id));
  const less = deskOrder(layout, agents.filter((a) => a.id !== 'a3'), seatOf).map((o) => o.agent.id);
  assert.deepEqual(less, order.map((o) => o.agent.id).filter((id) => id !== 'a3'), 'someone leaves, the others keep their order');
});

test('text from an agent becomes one plain line', () => {
  assert.equal(oneLine('  Fix\n\tthe \u202Eteg\u202C bug\u0007 \u200Bnow\u2069 '), 'Fix the teg bug now');
  assert.equal(oneLine(null), '');
  assert.equal(oneLine('<b>a</b>'), '<b>a</b>');
  assert.ok(oneLine('x'.repeat(1e6)).length <= 400);
});

test('the ultrawide says who waits longest first, and counts everybody', () => {
  const now = Date.UTC(2026, 0, 5, 9, 0);
  const agent = (id, status, minutes, department = 'Storefront') => ({ id, status, title: `Task ${id}`, statusText: status === 'needs_you' ? 'Asks to use Bash' : '', department, departmentId: department, statusSince: now - minutes * 60000 });
  const list = [agent('a', 'working', 3), agent('b', 'needs_you', 2), agent('c', 'needs_you', 90, 'Data'), agent('d', 'done', 1), agent('e', 'failed', 8, 'Data'), ...[1, 2, 3].map((i) => agent(`f${i}`, 'needs_you', 1, 'Data'))];
  const v = overviewOf(list, now);
  assert.equal(v.waiting, 5);
  assert.deepEqual(v.people.map((p) => p.id), ['c', 'b', 'f1', 'f2']);
  assert.equal(v.people[0].when, '1 h');
  assert.equal(v.more, 1);
  assert.deepEqual(v.tail.map((t) => [t.status, t.n]), [['working', 1], ['done', 1], ['failed', 1]]);
  assert.deepEqual(v.projects.map((p) => [p.name, p.people.map((a) => a.id).join(' ')]), [['Data', 'c f1 f2 f3 e'], ['Storefront', 'b a d']]);
  assert.equal(v.last.id, 'd');
  assert.equal(v.last.when, '1 min ago');

  const calm = overviewOf(list.filter((a) => a.status !== 'needs_you'), now);
  assert.equal(calm.waiting, 0);
  assert.deepEqual(calm.people.map((p) => p.id), ['e', 'a', 'd'], 'a small team fits as a whole, and what failed comes first');
  assert.equal(calm.last, null, 'and nothing is said twice');
  const large = overviewOf([...calm.people.map((p) => list.find((a) => a.id === p.id)), ...[4, 5, 6].map((i) => agent(`w${i}`, 'working', i))], now);
  assert.deepEqual(large.people.map((p) => [p.id, p.what]), [['e', 'Failed'], ['d', 'Done']], 'in a larger one only what you may want to look at');
  const [asks] = overviewOf([{ ...agent('q', 'needs_you', 1), pending: { kind: 'question', questions: [{ question: 'Which\ncarts?' }] } }], now).people;
  assert.equal(asks.ask, 'Which carts?');
  assert.equal(overviewOf([], now).last, null);
});

test('the fewer people, the larger the screens, and all of them hang around the middle, apart from each other', () => {
  let before = Infinity;
  for (let n = 1; n <= 60; n++) {
    const places = placeScreens(n);
    assert.equal(places.length, n);
    const { w, h } = places[0];
    if (n <= 11) { assert.ok(w <= before && w >= ARC.maxW, `${n} people: ${w} m`); before = w; }
    for (const p of places) {
      const row = places.filter((q) => q.row === p.row);
      assert.ok(Math.abs(row.reduce((sum, q) => sum + q.ry, 0)) < 1e-9, `${n} people: row ${p.row} is centered`);
      assert.ok(Math.abs(p.ry) + w / 2 / ARC.r <= ARC.half + 1e-6, `${n} people: on the arc`);
      assert.ok(p.y - h / 2 > (n <= 16 ? 1.85 : ARC.y0 - 1e-6), `${n} people: over the desk, and over your head when they are few`);
      assert.ok(p.y + h / 2 < Math.min(4.75, ceilingAt(p.x, p.z) - 1), `${n} people: under the roof, and in view from the chair`);
      for (const q of places) if (q !== p) assert.ok(Math.abs(p.ry - q.ry) * ARC.r >= w + ARC.gap - 1e-6 || Math.abs(p.y - q.y) >= h + ARC.gap - 1e-6, `${n} people: apart`);
    }
  }
});

test('the screen that shows you hangs beside a row and over your head, or not at all', () => {
  let shown = 0;
  for (let n = 1; n <= 60; n++) {
    const places = placeScreens(n);
    const size = besideSize(places[0].w);
    const at = besideRow(places, size);
    if (!at) continue;
    shown++;
    const low = at.y - (size * 0.625) / 2;
    assert.ok(low > 1.85, `${n} people: ${low.toFixed(2)} m over the floor`);
    for (const p of places) {
      const apart = Math.abs(at.a + p.ry) * ARC.r - (size + p.w) / 2;
      assert.ok(apart > 0.1 || Math.abs(at.y - p.y) > (size * 0.625 + p.h) / 2, `${n} people: not in front of another screen`);
    }
  }
  assert.ok(shown > 50);
});
