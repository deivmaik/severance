// Decides where every agent is and what they are doing with their body.
// Reads agents and the floor plan, moves people and laptops. No input, no camera.
import { assignSeats, createNav } from './layout.js';

const WALK = 1.45;
const HURRY = 3.1; // people arriving late to a far desk
const ROUND_STOP = [5, 11]; // seconds a manager looks at one screen
const LANE = 0.34; // in the corridor people keep to their right, so two can pass
const DESK_STOP = [8, 18]; // seconds a manager stays at their own desk between rounds

const SIT = { working: 'sit_type', needs_you: 'sit_hand', failed: 'sit_slump', done: 'sit_idle', idle: 'sit_idle' };
const between = ([a, b]) => a + Math.random() * (b - a);

export function createDirector({ people, world, createScreen }) {
  let layout = null;
  let nav = null;
  let seatIds = new Map(); // agentId -> seatId, kept between syncs so nobody swaps desks
  let overflow = new Map();
  const cast = new Map(); // agentId -> actor
  let started = false;
  let order = 0;

  function setLayout(next) {
    layout = next;
    nav = createNav(layout);
    for (const a of cast.values()) if (a.seat) a.seat = seatById(a.seat.id) || a.seat;
  }
  const seatById = (id) => {
    for (const r of layout.rooms) for (const s of r.seats) if (s.id === id) return s;
    return null;
  };

  /** atOnce: nobody is watching, so people appear at their desks and vanish instead of walking. */
  function sync(agents, { atOnce = false } = {}) {
    const live = new Map(agents.map((a) => [a.id, a]));
    const result = assignSeats(layout, agents, seatIds);
    seatIds = new Map([...result.seats].map(([id, s]) => [id, s.id]));
    overflow = result.overflow;

    for (const [id, actor] of cast) {
      if (live.has(id) && result.seats.has(id)) continue;
      leave(actor);
      if (atOnce) cut(actor);
    }
    for (const [id, seat] of result.seats) {
      const agent = live.get(id);
      let actor = cast.get(id);
      if (actor?.leaving) { cut(actor); actor = null; }
      if (!actor) {
        actor = arrive(agent, seat, atOnce);
      } else if (actor.seat.id !== seat.id) { // promoted to manager, or back to a normal desk
        clearDesk(actor);
        if (actor.state === 'seated') standUp(actor); // at the old desk
        actor.seat = seat;
        if (atOnce) sitDown(actor); else goSit(actor);
      }
      const changed = actor.agent !== agent;
      actor.agent = agent;
      if (changed) { actor.dirty = true; if (actor.state === 'seated') settle(actor); }
    }
    started = true;
  }

  function arrive(agent, seat, atOnce) {
    const role = agent.isOrchestrator ? 'manager' : agent.parentId ? 'helper' : 'lead';
    const person = people.add(agent.id, { seed: agent.id, role });
    const actor = { id: agent.id, agent, person, seat, state: 'new', path: [], speed: 0, screen: createScreen(), dirty: true, timer: 0, visiting: null, leaving: false, lid: 0, lidTo: 0, drawnAt: 0, order: order++, at: { x: 0, z: 0 }, side: { x: 0, z: 0 } };
    cast.set(agent.id, actor);
    if (!started || atOnce) sitDown(actor); // people who were here before you are already at their desks
    else {
      const e = layout.elevator.exit;
      place(actor, e.x + (Math.random() - 0.5) * 0.8, e.z + Math.random() * 0.4, Math.PI);
      goSit(actor);
    }
    return actor;
  }

  function place(actor, x, z, ry) {
    actor.at = { x, z };
    actor.side = { x: 0, z: 0 };
    actor.person.root.position.set(x, 0, z);
    actor.person.root.rotation.y = ry;
  }

  function sitDown(actor) {
    const { seat } = actor;
    place(actor, seat.x, seat.z, seat.ry);
    actor.state = 'seated';
    actor.path = [];
    actor.speed = 0;
    actor.person.setSpeed(0);
    actor.visiting = null;
    actor.timer = between(DESK_STOP);
    actor.lidTo = 1;
    settle(actor);
  }

  function settle(actor) {
    actor.person.setPose(SIT[actor.agent.status] || 'sit_idle');
    actor.person.lookAt(null);
    world.setSeatLight(actor.seat.id, actor.agent.status === 'idle' ? 'off' : actor.agent.status);
  }

  function clearDesk(actor) {
    world.setSeatLight(actor.seat.id, 'off');
    world.setLaptopOpen(actor.seat.id, 0);
    world.clearScreen(actor.seat.id);
    actor.lid = 0;
    actor.lidTo = 0;
  }

  function standUp(actor) {
    place(actor, actor.seat.stand.x, actor.seat.stand.z, actor.seat.ry);
    actor.state = 'standing';
  }

  function walk(actor, to, then) {
    if (actor.state === 'seated') standUp(actor);
    const p = actor.at;
    actor.path = nav.findPath({ x: p.x, z: p.z }, to) || [{ x: to.x, z: to.z }];
    let len = 0;
    let at = p;
    for (const q of actor.path) { len += Math.hypot(q.x - at.x, q.z - at.z); at = q; }
    actor.pace = Math.min(HURRY, Math.max(WALK, len / 11));
    actor.then = then;
    actor.state = 'walking';
    actor.person.lookAt(null);
    actor.person.setPose('walk');
  }

  const goSit = (actor) => walk(actor, actor.seat.stand, () => sitDown(actor));

  function leave(actor) {
    if (actor.leaving) return;
    actor.leaving = true;
    clearDesk(actor);
    walk(actor, layout.elevator.exit, () => cut(actor));
  }

  function cut(actor) {
    if (!actor.leaving) clearDesk(actor);
    people.remove(actor.id);
    actor.screen.dispose();
    cast.delete(actor.id);
  }

  // A manager with people at work does rounds: desk, helper, helper, desk.
  function rounds(actor, dt) {
    const { agent } = actor;
    if (!agent.isOrchestrator || actor.leaving) return;
    const team = agent.childIds.map((id) => cast.get(id)).filter((c) => c && c.state === 'seated' && c.agent.status === 'working');
    const stayPut = agent.status !== 'working' || !team.length; // a question waits at the manager's own desk
    if (actor.state === 'seated') {
      if (stayPut) return;
      actor.timer -= dt;
      if (actor.timer <= 0) visit(actor, team);
    } else if (actor.state === 'visiting') {
      actor.timer -= dt;
      const gone = !cast.has(actor.visiting) || cast.get(actor.visiting).leaving;
      if (stayPut || gone || actor.timer <= 0) {
        const rest = team.filter((c) => !actor.seen.has(c.id));
        if (stayPut || !rest.length) goSit(actor);
        else visit(actor, rest);
      }
    }
  }

  function visit(actor, team) {
    if (actor.state === 'seated') actor.seen = new Set();
    const p = actor.person.root.position;
    const next = team.reduce((best, c) => (dist(c.seat, p) < dist(best.seat, p) ? c : best));
    actor.visiting = next.id;
    actor.seen.add(next.id);
    walk(actor, next.seat.visit, () => {
      actor.state = 'visiting';
      actor.timer = between(ROUND_STOP);
      actor.turnTo = next.seat.visit.ry;
      actor.person.setSpeed(0);
      actor.person.setPose(Math.random() < 0.25 ? 'point' : 'inspect');
      actor.person.lookAt({ x: next.seat.laptop.x, y: next.seat.laptop.y + 0.12, z: next.seat.laptop.z });
    });
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  function turn(root, ry, dt, rate = 9) {
    let d = (ry - root.rotation.y) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    root.rotation.y += d * Math.min(1, dt * rate);
    return Math.abs(d);
  }

  function step(actor, dt, player) {
    const { root } = actor.person;
    const { at, side } = actor; // where the path has them, and how far they step aside from it
    const goal = actor.path[0];
    if (!goal) { const f = actor.then; actor.then = null; f?.(); return; }
    const dx = goal.x - at.x;
    const dz = goal.z - at.z;
    const d = Math.hypot(dx, dz);
    // Slow down for sharp turns and wait for you rather than walk through you.
    const off = turn(root, Math.atan2(dx, dz), dt);
    const px = player.x - root.position.x;
    const pz = player.z - root.position.z;
    const ahead = (px * dx + pz * dz) / (d || 1);
    const inWay = ahead > 0 && Math.hypot(px, pz) < 0.75;
    actor.blocked = inWay ? (actor.blocked || 0) + dt : 0;
    const want = (inWay && actor.blocked < 2.5) || behind(actor, dx / (d || 1), dz / (d || 1)) ? 0 : actor.pace * (off > 0.9 ? 0.25 : 1);
    actor.speed += (want - actor.speed) * Math.min(1, dt * 7);
    actor.person.setSpeed(actor.speed);
    const move = Math.min(d, actor.speed * dt);
    if (d > 1e-4) { at.x += (dx / d) * move; at.z += (dz / d) * move; }
    if (d - move < 0.06) actor.path.shift();
    const lane = Math.abs(at.x) < layout.dim.corridorW / 2 - 0.55 && d > 0.6 ? LANE : 0;
    const k = Math.min(1, dt * 3);
    side.x += ((-dz / (d || 1)) * lane - side.x) * k;
    side.z += ((dx / (d || 1)) * lane - side.z) * k;
    root.position.set(at.x + side.x, 0, at.z + side.z);
  }

  /** Someone just ahead walks the same way: hang back instead of walking inside them.
   *  Only ever wait for people who came earlier, or a few of them could wait for each other forever. */
  function behind(actor, ux, uz) {
    for (const o of cast.values()) {
      if (o.order >= actor.order || o.state !== 'walking' || !o.path[0]) continue;
      const x = o.at.x - actor.at.x;
      const z = o.at.z - actor.at.z;
      const gap = Math.hypot(x, z);
      if (gap > 0.85) continue;
      if (gap < 0.12) return true; // same spot: the first one to come goes first
      const w = Math.hypot(o.path[0].x - o.at.x, o.path[0].z - o.at.z) || 1;
      const same = ((o.path[0].x - o.at.x) * ux + (o.path[0].z - o.at.z) * uz) / w > 0.3;
      if (same && (x * ux + z * uz) / gap > 0.5) return true;
    }
    return false;
  }

  /** player: {x, z}. eye: the camera's {x, z}. `now` is seconds. isShut: you ride in the elevator, so nobody else can get in or out. */
  function update(dt, now, player, eye, isShut = false) {
    let door = 0;
    let paint = 2; // screens repainted per frame, so a full room does not cause a hitch
    for (const actor of [...cast.values()]) {
      const waits = isShut && actor.state === 'walking' && actor.at.z > layout.dim.lobbyZ - 0.9; // before the doors, or in the car after this one
      if (waits) { actor.speed = 0; actor.person.setSpeed(0); } else if (actor.state === 'walking') step(actor, dt, player);
      else if (actor.state === 'visiting') turn(actor.person.root, actor.turnTo, dt);
      rounds(actor, dt);
      if (!cast.has(actor.id)) continue;
      const p = actor.person.root.position;
      if (actor.state === 'walking' && p.z > layout.dim.lobbyZ - 2.5) door = 1;
      if (actor.lid !== actor.lidTo) {
        const d = actor.lidTo - actor.lid;
        actor.lid = Math.abs(d) < 0.004 ? actor.lidTo : actor.lid + d * Math.min(1, dt * 4);
        world.setLaptopOpen(actor.seat.id, actor.lid);
      }
      // Only redraw screens you could actually read, at most twice a second each.
      if (paint && actor.dirty && actor.lidTo && now - actor.drawnAt > 0.5 && dist(actor.seat, player) < 13) { drawScreen(actor, now); paint--; }
      actor.person.setVisible(!(waits && p.z > layout.dim.lobbyZ) && inSight(p) && Math.hypot(p.x - eye.x, p.z - eye.z) > 0.6); // never fill the view with a shoulder
    }
    return { elevatorBusy: door };
  }

  /** People behind walls are not drawn. Anyone in the corridor or a doorway is. */
  function inSight(p) {
    for (const r of layout.rooms) {
      if (p.x > r.rect.minX && p.x < r.rect.maxX && p.z > r.rect.minZ && p.z < r.rect.maxZ) return world.isRoomVisible(r.id);
    }
    return true;
  }

  function drawScreen(actor, now) {
    const { mesh } = world.screen(actor.seat.id);
    actor.screen.draw(actor.agent);
    if (mesh.material.map !== actor.screen.texture) {
      const first = !mesh.material.map;
      mesh.material.map = actor.screen.texture;
      if (first) mesh.material.needsUpdate = true;
    }
    actor.dirty = false;
    actor.drawnAt = now;
  }

  return {
    setLayout,
    sync,
    update,
    refreshScreen: (id, now) => { const a = cast.get(id); if (a && a.lidTo) drawScreen(a, now); },
    /** After the world is rebuilt every laptop starts closed and dark, so put them back. */
    restoreDesks() {
      for (const a of cast.values()) {
        if (a.leaving) continue;
        world.setLaptopOpen(a.seat.id, a.lid);
        world.setSeatLight(a.seat.id, a.lidTo ? (a.agent.status === 'idle' ? 'off' : a.agent.status) : 'off');
        a.dirty = true;
        a.drawnAt = 0;
      }
    },
    actor: (id) => cast.get(id) || null,
    actors: () => cast.values(),
    bySeat: (seatId) => { for (const a of cast.values()) if (a.seat.id === seatId && !a.leaving) return a; return null; },
    overflow: () => overflow,
    places: () => new Map([...cast.values()].filter((a) => !a.leaving).map((a) => [a.id, { x: a.seat.x, z: a.seat.z }])),
    findPath: (from, to) => nav.findPath(from, to),
  };
}
