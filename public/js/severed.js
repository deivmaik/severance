// The severed floor, as the game asks about it: where you can stand, how far you can see, what is in front of you and what
// lies under the pointer. office.js answers the same questions for the floor above, so main.js never asks which one it is on.
//
// What you can do something with is a thing: { kind: 'agent', id, laptop? }.
import { resolveCollision, DIM } from './layout.js';

const REACH = 1.9; // metres to a laptop

export function createSevered({ scene, camera, world, people, director, post, panel, agents }) {
  const me = people.add('player', { seed: 'player', role: 'player' });
  let layout = null;

  /** How far along a..b (0..1) the first wall is, or 1 when the way is clear. */
  function clear(a, b, pad = 0.14) {
    let first = 1;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    for (const w of layout.walls) {
      let t0 = 0;
      let t1 = first;
      const x0 = w.minX - pad;
      const x1 = w.maxX + pad;
      const z0 = w.minZ - pad;
      const z1 = w.maxZ + pad;
      if (Math.abs(dx) < 1e-6) { if (a.x < x0 || a.x > x1) continue; } else {
        const u = (x0 - a.x) / dx;
        const v = (x1 - a.x) / dx;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (Math.abs(dz) < 1e-6) { if (a.z < z0 || a.z > z1) continue; } else {
        const u = (z0 - a.z) / dz;
        const v = (z1 - a.z) / dz;
        t0 = Math.max(t0, Math.min(u, v));
        t1 = Math.min(t1, Math.max(u, v));
      }
      if (t0 <= t1 && t0 < first) first = t0;
    }
    return first;
  }

  return {
    name: 'severed', scene, me, panel, clear,
    tilt: [-0.5, 0.75], // how far you can look up and down
    setLayout(next) { layout = next; people.walls = next.walls; },
    setDoors: world.setElevatorOpen,

    /** Where you end up when you want to stand at x, z. People are solid too, but only softly. */
    settle(x, z) {
      for (const a of director.actors()) {
        const p = a.person.root.position;
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < 0.5 && d > 1e-3) { x = p.x + ((x - p.x) / d) * 0.5; z = p.z + ((z - p.z) / d) * 0.5; }
      }
      return resolveCollision(layout, x, z);
    },
    /** A manager may be standing right where you want to go. */
    isTaken(p) {
      for (const a of director.actors()) if (Math.hypot(a.person.root.position.x - p.x, a.person.root.position.z - p.z) < 0.5) return true;
      return false;
    },
    isInside(x, z) {
      const inside = (r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
      return [layout.corridor, layout.elevator, ...layout.rooms.map((r) => r.rect)].some(inside);
    },
    ceiling: ({ x }) => (Math.abs(x) < DIM.corridorW / 2 + 0.1 ? DIM.corridorH - 0.2 : DIM.roomH - 0.25),
    roomName(x, z) {
      for (const { rect: r, name } of layout.rooms) if (x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) return name;
      return 'Corridor';
    },

    /** The nearest desk around you. */
    ahead(player, head) {
      let near = null;
      let best = REACH;
      for (const a of director.actors()) {
        if (a.leaving) continue;
        const d = Math.hypot(a.seat.laptop.x - player.x, a.seat.laptop.z - player.z);
        if (d < best && clear(head, a.seat.laptop, 0) >= 1) { best = d; near = a; }
      }
      return near && { kind: 'agent', id: near.id, laptop: near.seat.laptop };
    },
    /** The agent on this ray: their laptop or the person. Walls in between block it. */
    under(ray, head) {
      const targets = [...world.pickables];
      for (const a of director.actors()) if (!a.leaving) targets.push(a.person.hitbox);
      for (const hit of ray.intersectObjects(targets, false)) {
        const id = hit.object.userData.personId || director.bySeat(hit.object.userData.seatId)?.id;
        if (!id || !agents().has(id)) continue;
        return clear(head, hit.point, 0) < 1 ? null : { kind: 'agent', id }; // from your head: the camera itself can touch a wall
      }
      return null;
    },
    /** The laptop of this agent, freshly painted, or null when they have no desk yet. */
    screenOf(id, now) {
      const actor = director.actor(id);
      if (!actor || actor.leaving || !actor.lidTo) return null;
      director.refreshScreen(id, now);
      return world.screen(actor.seat.id);
    },

    draw(dt, now) {
      people.update(dt, now, camera);
      world.update(dt, now, camera);
      post.render();
    },
  };
}
