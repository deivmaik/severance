// What Claude is writing right now, at the end of the conversation. Each piece stays until the conversation itself
// shows it, and then makes room in the same moment, so nothing jumps and nothing is there twice.
import { el, setText } from '../hud.js';
import { addStep, isOpened, openable, press, removeStep, runningSign, toolNode } from './steps.js';
import { growingMarkdown, grown } from './text.js';

const LINGER_MS = 3500; // some pieces never get into the conversation, so a finished one does not wait forever
const LATEST = 160; // characters of a thought that fit on its line
const SHORT_THOUGHT = 600; // up to here it is a note that the conversation keeps, as in server/transcript.mjs

// Each kind is { node, isStep, set(block, isNow) }. isNow: Claude is writing this very piece.
const KINDS = {
  text() {
    const words = growingMarkdown();
    const node = el('div', { class: 'agent' }, words.node);
    return {
      node,
      set(block, isNow) {
        words.set(block.text, isNow);
        node.classList.toggle('writing', isNow);
      },
    };
  },

  thinking() {
    const all = el('p', { class: 'thought' });
    const name = el('span', { class: 'thinking-name' });
    const latest = el('bdi');
    const node = openable('tool thinking', [name, el('span', { class: 'tool-text' }, latest), runningSign()], () => all);
    return {
      node, isStep: true,
      set(block, isNow) {
        setText(name, isNow ? 'Thinking' : 'Thought');
        node.classList.toggle('now', isNow);
        const text = block.text.trim();
        setText(latest, text.slice(-LATEST).replace(/\s+/g, ' '));
        setText(all, text || 'Claude keeps this thought to itself.');
      },
    };
  },

  thought() {
    const node = el('p', { class: 'agent aside' });
    return {
      node,
      set(block, isNow) {
        setText(node, block.text.trim());
        node.classList.toggle('writing', isNow);
      },
    };
  },

  tool(first) {
    const item = { tool: first.tool, text: '', detail: '', ok: null };
    const node = toolNode(item);
    node.classList.add('now');
    return {
      node, isStep: true,
      set(block) {
        item.text = block.line || 'Getting ready';
        // The input arrives as JSON. Line breaks and quotes are easier to read than their codes.
        item.detail = block.text.replaceAll('\\n', '\n').replaceAll('\\"', '"');
        setText(node.querySelector('.tool-text'), item.text);
        if (isOpened(node)) setText(node.querySelector('pre'), item.detail);
      },
    };
  },
};

const kindOf = (b) => (b.kind === 'thinking' && b.text.trim() && b.text.length < SHORT_THOUGHT ? 'thought' : b.kind);

/** Is this item of the conversation the piece `b` of `step`? */
function isTwin({ item, born }, b, step, isDone) {
  // An item from before this step can only be it when you came in the middle, and the piece was complete by then.
  const isNew = born >= step.since;
  if (b.kind === 'tool') return item.kind === 'tool' && item.tool === b.tool && (isNew || (item.ok == null && item.text === b.line && b.first.endsWith('}')));
  if (item.kind !== (kindOf(b) === 'thought' ? 'thought' : 'agent')) return false;
  if (!isNew) return item.text === b.first.trim();
  const text = b.text.trim();
  return item.text === text || ((isDone || text.length > 40) && item.text.startsWith(text.slice(0, 1000)));
}

/**
 * list: where the conversation is. latest(): its newest items as { item, node, born }. changed(hasWords): called after drawing.
 */
export function createLive({ list, latest, changed }) {
  // Oldest first: { key, since, overAt, blocks: Map(i -> block) }. There is more than one while the last ones are handed over.
  // A block also has first (its text when we first saw it), view (what is on the page) and gone (the page is done with it).
  let steps = [];
  let frame = 0;

  const isLast = (step, b) => b === [...step.blocks.values()].at(-1);
  const isNow = (step, b) => !step.overAt && isLast(step, b);
  const put = ({ view }) => { if (view.isStep) addStep(list, view.node); else list.append(view.node); };
  const take = ({ view }) => { if (view?.isStep) removeStep(view.node); else view?.node.remove(); };
  const isRead = (b) => b.view?.kind === 'thinking' && isOpened(b.view.node);
  /** A thought you opened stays where it is, so it does not close while you read. */
  const drop = (b) => { if (!isRead(b)) take(b); b.gone = true; };
  function* here() {
    for (const step of steps) for (const b of step.blocks.values()) if (!b.gone) yield [step, b];
  }

  /** Let go of every piece that the conversation shows by now. */
  function settle() {
    const now = performance.now();
    const passed = []; // pieces that the conversation does not show so far
    for (const [step, b] of here()) {
      const isDone = !isNow(step, b);
      const twin = kindOf(b) !== 'thinking' && latest().find((v) => !v.twin && isTwin(v, b, step, isDone));
      if (twin) {
        twin.twin = true;
        if (b.view?.isStep && isOpened(b.view.node)) press(twin.node);
        drop(b);
        passed.splice(0).forEach(drop); // it shows a later one already, so those never come
      } else if (step.overAt && now - step.overAt > LINGER_MS) drop(b);
      else passed.push(b);
    }
    steps = steps.filter((step, i) => i === steps.length - 1 || [...step.blocks.values()].some((b) => !b.gone));
  }

  function draw() {
    frame = 0;
    settle();
    for (const [step, b] of here()) {
      // What it was thinking makes room for what it says, unless you are reading it.
      const kind = kindOf(b);
      if (kind === 'thinking' && !isLast(step, b) && !isRead(b)) { drop(b); continue; }
      if (b.view && b.view.kind !== kind && !isRead(b)) { take(b); b.view = null; }
      if (!b.view) { b.view = { kind, ...KINDS[kind](b) }; put(b); }
      b.view.set(b, isNow(step, b));
    }
    changed(!here().next().done);
  }

  return {
    /** One event of api.live, or null when the line is gone and nobody knows what goes on. */
    take(event) {
      const now = performance.now();
      let step = steps.at(-1);
      if (step && step.key !== event?.step) { step.overAt ||= now; step = null; }
      if (event && !step && !event.over) { // one that is over before we saw any of it is in the conversation already
        step = { key: event.step, since: now, overAt: 0, blocks: new Map() };
        steps.push(step);
      }
      if (step) {
        step.overAt = event.over ? step.overAt || now : 0;
        for (const block of event.blocks) {
          const known = step.blocks.get(block.i) ?? { first: block.text, text: '' };
          step.blocks.set(block.i, Object.assign(known, block, { text: grown(known.text, block.text) }));
        }
      }
      frame ||= requestAnimationFrame(draw); // never more than one drawing per frame, and none in a hidden tab
    },

    /** Make room at the end while `add` puts new items there. */
    around(add) {
      for (const [step, b] of here()) if (isRead(b) && !isNow(step, b)) drop(b); else take(b);
      add();
      settle();
      for (const [, b] of here()) if (b.view) put(b);
    },
    settle,

    /** There is a piece on the page that is being written. */
    get isWriting() { return [...here()].some(([step, b]) => isNow(step, b)); },
    /** Finished pieces are still here, so the conversation is about to grow. */
    get isWaiting() { return steps.some((step) => step.overAt && [...step.blocks.values()].some((b) => !b.gone)); },

    clear() {
      cancelAnimationFrame(frame);
      frame = 0;
      steps = [];
    },
  };
}
