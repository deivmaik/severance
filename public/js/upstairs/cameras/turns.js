// Whose picture is taken next. Everybody has a time at which they are due. Taking a picture moves it on, by less for
// whoever matters more. Nobody is ever forgotten, and nothing depends on chance.

const SLACK = 0.6; // how early someone may come so that the same room is filmed twice in a row, which is cheaper

/** How often someone is filmed compared with a person who quietly works. */
export function weightOf({ status, pointed, inView, far }) {
  if (!inView) return 0;
  return (pointed ? 6 : status === 'needs_you' ? 2.5 : status === 'working' ? 1 : 0.5) * (far ? 0.5 : 1);
}

export function createTurns() {
  const line = new Map(); // id -> { due, room, weight, rest, last }
  let clock = 0;
  let room = null;

  return {
    /** rest: seconds that must pass between two pictures, for one that costs more than the others. */
    add(id, { room: where = null, rest = 0 } = {}) {
      const t = line.get(id);
      if (t) { t.room = where; t.rest = rest; } else line.set(id, { due: clock - 1, room: where, weight: 1, rest, last: -Infinity });
    },
    remove(id) { line.delete(id); },
    weigh(id, weight) {
      const t = line.get(id);
      if (!t || t.weight === weight) return;
      if (!t.weight) t.due = Math.max(t.due, clock - 1); // back in view: soon, but no more than one turn ahead of the others
      t.weight = weight;
    },
    /** The next one to film, or null when nobody is in view. */
    next(time = 0) {
      let first = null;
      let near = null;
      for (const [id, t] of line) {
        if (!t.weight || (t.rest && time - t.last < t.rest)) continue;
        if (!first || t.due < first.t.due) first = { id, t };
        if (t.room === room && (!near || t.due < near.t.due)) near = { id, t };
      }
      if (!first) return null;
      const pick = near && near.t.due <= first.t.due + SLACK ? near : first;
      clock = Math.max(clock, first.t.due);
      pick.t.due = Math.max(pick.t.due, clock) + 1 / pick.t.weight;
      pick.t.last = time;
      ({ room } = pick.t);
      return pick.id;
    },
  };
}
