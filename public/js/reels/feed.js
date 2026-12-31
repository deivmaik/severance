// How somebody doomscrolls: mostly a few seconds, sometimes to the end, sometimes three in a row without looking. No page
// needed, so it can be tested. It only knows clips by their id and length, and moves in update().
const SLIDE = 0.36; // seconds until the next one has pushed this one out
const FINGER = 0.1; // the finger moves first
const EVERY = 6; // after so many videos comes the one that asks whether you are still there

/** clips: [{ id, seconds }]. nudge: the clip in between. isReady(clip): it can be shown. random: 0..1. */
export function createFeed({ clips, nudge = null, isReady = () => true, random = Math.random }) {
  let bag = [];
  let list = []; // everything you have seen, in order
  let at = -1;
  let hold = 0; // seconds until he goes on
  let burst = 0; // how many he will not look at
  let time = 0; // of this clip
  let slide = 0; // 0 this one, 1 the other one is there
  let way = 0; // 1 on, -1 back
  let finger = 0; // seconds until the picture follows the finger
  let since = 0;
  const liked = new Set();
  const events = [];

  function draw() {
    if (nudge && list.length % (EVERY + 1) === EVERY) return nudge;
    if (!bag.length) {
      bag = clips.map((clip) => [random(), clip]).sort((a, b) => a[0] - b[0]).map(([, clip]) => clip);
      const last = list.findLast((clip) => clip !== nudge);
      if (bag.length > 1 && bag.at(-1) === last) bag.unshift(bag.pop()); // not the same one twice
    }
    const i = bag.findLastIndex(isReady); // whatever is still being built comes later
    return bag.splice(i, 1)[0]; // none is: then the last one
  }
  const get = (i) => { while (list.length <= i) list.push(draw()); return list[i]; };
  function plan() {
    const { seconds } = get(at);
    if (get(at) === nudge) { hold = seconds * 0.92; burst = 0; return; }
    if (burst > 0) { burst--; hold = 0.7 + random() * 0.5; return; }
    const mood = random();
    if (mood < 0.5) hold = seconds * (0.86 + 0.1 * random()); // to the end, for once
    else if (mood < 0.86) hold = 3 + random() * 2.5;
    else { hold = 1.6; burst = 2; }
  }
  function go(by) {
    if (way || at + by < 0) return false;
    get(at + by);
    way = by;
    finger = FINGER;
    events.push('flick');
    return true;
  }

  return {
    get now() { return list[at] ?? null; },
    /** The one that comes in, or the one after this one. Load it early. */
    get other() { return get(at + (way || 1)); },
    get time() { return time; },
    get slide() { return way ? way * (1 - (1 - slide) ** 3) : 0; }, // quickly, then it settles
    get isSliding() { return way !== 0; },
    get isLiked() { return liked.has(at); },
    /** Seconds since he sat down, and how many he has seen. */
    get since() { return since; },
    get seen() { return at + 1; },
    start() { if (at < 0) { at = 0; time = 0; plan(); } since = 0; },
    /** You do it yourself, so he waits for you. */
    next() { burst = 0; return go(1); },
    back() { burst = 0; return go(-1); },
    like() { const is = !liked.has(at); if (is) liked.add(at); else liked.delete(at); events.push(is ? 'like' : 'unlike'); return is; },
    wait(seconds) { hold = Math.max(hold, time + seconds); },
    /** What happened since the last call: 'flick', 'arrive', 'like', 'unlike'. */
    update(dt) {
      since += dt;
      if (way) {
        if (finger > 0) finger -= dt;
        else if (slide > 0 || isReady(get(at + way))) slide = Math.min(1, slide + dt / SLIDE);
        time += dt;
        if (slide >= 1) { at += way; way = 0; slide = 0; time = 0; plan(); events.push('arrive'); }
      } else {
        time += dt;
        if (time >= hold) {
          if (get(at) !== nudge && !liked.has(at) && random() < 0.12) this.like();
          go(1);
        }
      }
      return events.splice(0);
    },
  };
}
