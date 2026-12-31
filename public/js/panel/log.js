// The scrolling conversation. It owns its items, loads older ones, and stays at the bottom unless you scroll up.
// Below them: what Claude is writing right now, then what you sent and nobody has read yet.
import { el, setHidden } from '../hud.js';
import { createLive } from './live.js';
import { createOutbox } from './outbox.js';
import { addStep, isOpened, joinFront, press, runningSign, toolNode } from './steps.js';
import { clock, renderMarkdown } from './text.js';

const PAGE = 80; // items per request
const REFRESH_EVERY_MS = 700; // agent events come in bursts, one fetch covers them
const STICK_PX = 48; // this close to the bottom counts as "at the bottom"
const LONG_NOTE = 200;
const RECENT = 20; // a piece that was just written can only be one of the last few items
// Between two steps there is always a short pause, and that one needs no words. Longer than one refresh, so that the
// last step does not look as if it still runs.
const SILENT_MS = 1000;

/** Claude is at work and nothing on the page says so: no tool runs, and it does not wait for a helper. */
export const isSilent = (agent) => agent.status === 'working' && !agent.running && !agent.statusText.startsWith('Waiting for');

function itemNode(item) {
  if (item.kind === 'tool') return toolNode(item);
  if (item.kind === 'you') return el('div', { class: 'you' }, el('p', { class: 'you-head', text: `You, ${clock(item.at)}` }), renderMarkdown(item.text));
  if (item.kind === 'thought') return el('p', { class: 'agent aside', text: item.text });
  if (item.kind === 'agent') return el('div', { class: 'agent' }, renderMarkdown(item.text));
  // A helper's task arrives as a note, and it can be pages long.
  if (item.text.length > LONG_NOTE || item.text.includes('\n')) return el('div', { class: 'note-long' }, renderMarkdown(item.text));
  return el('p', { class: 'note', text: item.text });
}

/** outbox: what createOutbox needs, except for api and changed. */
export function createLog({ api, ...outboxOptions }) {
  const older = el('p', { class: 'log-older' });
  const list = el('div', { class: 'log-list' });
  const outbox = createOutbox({ api, ...outboxOptions, changed: () => { follow(false); schedule(); } });
  // An answer often arrives in one piece after some silent seconds. This line keeps its place until then.
  const writing = el('p', { class: 'log-writing', hidden: true }, 'Writing', runningSign(''));
  const node = el('div', { class: 'log', tabindex: 0, role: 'region', 'aria-label': 'Conversation' }, older, list, writing, outbox.node);
  const jump = el('button', { class: 'log-jump', type: 'button', text: 'Jump to latest', hidden: true, onclick: () => toBottom() });
  const live = createLive({
    list,
    latest: () => items.slice(-RECENT).map((i) => views.get(i.id)),
    changed(hasWords) {
      showWriting();
      follow(hasWords);
      if (live.isWaiting) schedule();
    },
  });

  let agentId = null;
  let visit = 0; // answers that belong to an earlier visit are dropped
  let line = null; // the live stream of the open agent
  let items = [];
  let views = new Map(); // item id -> { item, node, born }
  let more = false;
  let busyOlder = false;
  let stuck = true;
  let lastTop = 0;
  let refreshTimer = 0;
  let writingTimer = 0;
  let isQuiet = false; // see isSilent
  let refreshing = false;
  let again = false;

  const toBottom = () => {
    node.scrollTop = node.scrollHeight;
    lastTop = node.scrollTop;
    stuck = true;
    setHidden(jump, true);
  };
  const follow = (isNew) => { if (stuck) toBottom(); else if (isNew) setHidden(jump, false); };

  node.addEventListener('scroll', () => {
    const top = node.scrollTop;
    const below = node.scrollHeight - top - node.clientHeight;
    // While words keep coming, even a small move up means that you want to read there.
    stuck = below < (top < lastTop ? 2 : STICK_PX);
    lastTop = top;
    if (stuck) setHidden(jump, true);
    if (top < 240) loadOlder();
  }, { passive: true });
  // The answer area grows and shrinks below the log. Keep the last line in view when that happens.
  new ResizeObserver(() => { if (stuck) toBottom(); }).observe(node);

  /** Call it right after something was drawn, so that the words take the place of this line in the same moment. */
  function showWriting() {
    if (isQuiet && !live.isWriting) { expectWriting(); return; }
    clearTimeout(writingTimer);
    writingTimer = 0;
    setHidden(writing, true);
  }
  function expectWriting() {
    if (!writing.hidden) return;
    writingTimer ||= setTimeout(() => { setHidden(writing, false); follow(false); }, SILENT_MS);
  }

  /** born: when it appeared while you watched, or 0 when it was there before. */
  function append(target, item, born = 0) {
    const view = { item, node: itemNode(item), born };
    views.set(item.id, view);
    if (item.kind === 'tool') addStep(target, view.node); else target.append(view.node);
  }

  function prepend(batch) {
    const part = el('div');
    for (const item of batch) append(part, item);
    joinFront(list, part);
    items = [...batch, ...items];
  }

  function reset() {
    items = [];
    views = new Map();
    list.replaceChildren();
    stuck = true;
  }

  /** A running tool got its result. */
  function renew(view, item) {
    const { ok, text, detail } = view.item;
    if (ok === item.ok && text === item.text && detail === item.detail) return;
    const fresh = itemNode(item);
    const wasOpen = isOpened(view.node);
    fresh.classList.toggle('folded', view.node.classList.contains('folded'));
    view.node.replaceWith(fresh);
    Object.assign(view, { item, node: fresh });
    if (wasOpen) press(fresh);
  }

  function merge({ items: next, more: hasMore }, readAt) {
    const takeIn = () => {
      if (items.length && next.length && !views.has(next[0].id)) reset(); // too much happened since the last look
      if (!items.length) more = hasMore;
      const born = items.length ? performance.now() : 0;
      for (const item of next) {
        const view = views.get(item.id);
        if (view) { renew(view, item); continue; }
        append(list, item, born);
        items.push(item);
      }
    };
    const focused = list.contains(document.activeElement) ? document.activeElement : null;
    if (next.every((item) => views.has(item.id))) { takeIn(); live.settle(); } else live.around(takeIn);
    // Moving a line drops its focus, and a renewed one is gone. The arrow keys must still scroll in here.
    if (focused && document.activeElement !== focused) (focused.isConnected ? focused : node).focus({ preventScroll: true });
    outbox.settle(items, readAt);
    setOlder(items.length ? (more ? '' : 'Start of the conversation') : 'Nothing has been said yet.');
  }

  const setOlder = (text, retry) => {
    if (older.textContent !== text) older.replaceChildren(text);
    if (retry) older.append(el('button', { type: 'button', text: 'Try again', onclick: retry }));
  };

  async function refresh() {
    if (refreshing) { again = true; return; }
    refreshing = true;
    const mine = visit;
    const readAt = performance.now();
    try {
      const page = await api.items(agentId, { limit: PAGE });
      if (mine === visit) {
        const before = items.at(-1)?.id;
        merge(page, readAt);
        showWriting();
        follow(items.at(-1)?.id !== before);
        fill();
      }
    } catch (e) {
      if (mine !== visit) return;
      if (!items.length) setOlder(`Could not load the conversation. ${e.message} `, () => { setOlder('Loading'); refresh(); });
      live.settle();
    }
    if (mine !== visit) return;
    refreshing = false;
    if (again || live.isWaiting) { again = false; schedule(); }
  }
  function schedule() {
    if (refreshTimer) return;
    refreshTimer = setTimeout(() => { refreshTimer = 0; if (agentId) refresh(); }, REFRESH_EVERY_MS);
  }

  async function loadOlder() {
    if (!more || busyOlder || !items.length) return;
    busyOlder = true;
    const mine = visit;
    setOlder('Loading earlier messages');
    try {
      const page = await api.items(agentId, { limit: PAGE, before: items[0].id });
      if (mine !== visit) return;
      const fromBottom = node.scrollHeight - node.scrollTop;
      prepend(page.items.filter((i) => !views.has(i.id)));
      more = page.more && page.items.length > 0;
      setOlder(more ? '' : 'Start of the conversation');
      node.scrollTop = lastTop = node.scrollHeight - fromBottom; // what you were reading stays where it was
      queueMicrotask(fill);
    } catch (e) {
      if (mine === visit) setOlder(`Could not load earlier messages. ${e.message} `, loadOlder);
    } finally {
      if (mine === visit) busyOlder = false;
    }
  }
  /** A page of nothing but folded steps can be too short to scroll, and then nobody could ask for what came before. */
  const fill = () => { if (agentId && more && node.scrollHeight <= node.clientHeight) loadOlder(); };

  function hide() {
    line?.close();
    line = null;
    agentId = null;
    visit++;
    clearTimeout(refreshTimer);
    refreshTimer = 0;
    refreshing = again = busyOlder = isQuiet = false;
    live.clear();
    showWriting();
    outbox.hide();
    reset(); // long conversations should not stay in memory after you walk away
  }
  function setAgent(agent) {
    node.classList.toggle('busy', agent.status === 'working');
    isQuiet = isSilent(agent);
    if (isQuiet && !live.isWriting) expectWriting();
  }

  return {
    node, jump, refresh: schedule,
    get unsent() { return outbox.unsent; },
    show(agent) {
      hide();
      agentId = agent.id;
      more = false;
      setHidden(jump, true);
      setAgent(agent);
      outbox.show(agent);
      setOlder('Loading the conversation');
      refresh();
      line = api.live(agentId, (event) => live.take(event));
    },
    hide,
    /** The open agent changed. */
    update(agent) {
      setAgent(agent);
      if (outbox.show(agent)) schedule();
      follow(false);
    },
    remove(id) { outbox.remove(id); },
    send(id, text) {
      outbox.send(id, text);
      toBottom();
    },
  };
}
