// What you sent and the agent has not read yet. The server keeps the real list (Agent.outbox), so it is still here
// after a reload. A message is ours alone only while it is on its way to the server, or when it never got there.
import { el, setHidden } from '../hud.js';
import { hasLines, isRead, notSent, renderMarkdown } from './text.js';
import { runningSign } from './steps.js';

const WORDS = {
  sending: 'Sending',
  sent: 'Sent. The agent starts on it in a moment.',
  queued: 'Waiting. The agent reads it as soon as it is done.',
  waking: 'Sent. The agent is waking up.',
  open: 'Goes in by itself as soon as this chat is open in Claude.',
  lost: 'The agent never read this.',
};
const DELIVERED = { live: 'sent', queued: 'queued', wake: 'waking', open: 'open' };
const MOVING = new Set(['sending', 'sent', 'waking']);
const BAD = new Set(['failed', 'lost']);
const FORGET_AFTER_MS = 5000; // a message that the server never lists was read at once

/**
 * openInClaude(): brings the chat up in the Claude app. onTakenBack(agentId, text): it is yours again.
 * onNotice(text, kind): say it on the page. changed(): something moved, and the conversation may have news.
 */
export function createOutbox({ api, openInClaude, onTakenBack, onNotice, changed }) {
  const node = el('div', { class: 'log-list' });
  const lists = new Map(); // agent id -> [{ agentId, id?, text, at, state, landed, error, busy, node }], oldest first
  const forgotten = new Set(); // ids that an event from a moment ago can still bring up
  let agentId = null;

  const listOf = (id) => {
    if (!lists.has(id)) lists.set(id, []);
    return lists.get(id);
  };
  const drop = (entry) => {
    lists.set(entry.agentId, listOf(entry.agentId).filter((o) => o !== entry));
    entry.node.remove();
  };
  const place = () => {
    const nodes = listOf(agentId).map((entry) => entry.node);
    if (nodes.length !== node.children.length || nodes.some((n, i) => node.children[i] !== n)) node.replaceChildren(...nodes);
  };

  // A message can be gone after the first click, and the next one stands in its place. The second half of a double click is not for that one.
  const button = (text, act) => el('button', { type: 'button', text, onclick: (e) => { if (e.detail < 2) act(); } });
  function draw(entry) {
    const { state } = entry;
    const isBad = BAD.has(state);
    const actions = [];
    if (state === 'open') actions.push(button('Open in Claude', openInClaude));
    if (entry.id && (state === 'queued' || state === 'open')) actions.push(button('Take it back', () => forget(entry, (text) => onTakenBack(entry.agentId, text))));
    if (isBad) {
      actions.push(button('Send again', () => sendAgain(entry)));
      actions.push(button('Remove', () => (entry.id ? forget(entry) : drop(entry))));
    }
    entry.node.className = `you ${isBad ? 'failed' : 'waiting'}`;
    // This line is where "You, 14:05" will be once it was read, so nothing moves then.
    entry.node.replaceChildren(
      el('div', { class: 'you-head' },
        el('span', { role: isBad ? 'alert' : 'status', text: state === 'failed' ? entry.error : WORDS[state] }),
        MOVING.has(state) ? runningSign() : null, ...actions),
      renderMarkdown(entry.text),
    );
  }
  function set(entry, change) {
    const { state, id } = entry;
    Object.assign(entry, change);
    if (entry.state !== state || entry.id !== id) draw(entry);
  }

  async function deliver(entry) {
    set(entry, { state: 'sending', at: Date.now() });
    try {
      const { delivery } = await api.message(entry.agentId, entry.text);
      if (!entry.id) set(entry, { state: DELIVERED[delivery] }); // the live stream can be faster, and it knows better
      if (delivery === 'open' && entry.agentId === agentId) openInClaude();
    } catch (e) {
      if (!entry.id) set(entry, { state: 'failed', error: notSent(e) });
    }
    if (entry.agentId === agentId) changed();
  }

  /** Take it off the server's list. then(text) runs when that worked. It is refused when Claude has the message after all, which is no failure. */
  async function forget(entry, then) {
    if (entry.busy) return;
    entry.busy = true;
    try {
      const { text } = await api.forget(entry.agentId, entry.id);
      forgotten.add(entry.id);
      drop(entry);
      then?.(text ?? entry.text);
    } catch (e) {
      if (isRead(e)) set(entry, { state: 'sent' });
      if (entry.agentId === agentId) {
        if (isRead(e)) onNotice('The agent already has this message.', 'news'); else onNotice(`That did not work. ${e.message}`);
        changed();
      }
    }
    entry.busy = false;
  }
  function sendAgain(entry) {
    if (entry.id) forget(entry, (text) => send(entry.agentId, text)); // as a new message, so it can never go out twice
    else deliver(entry);
  }
  function send(id, text) {
    const entry = { agentId: id, text, node: el('div') };
    listOf(id).push(entry);
    if (id === agentId) node.append(entry.node);
    deliver(entry);
  }

  /** The server's list, as it is now. */
  function sync(agent) {
    const sent = (agent.outbox ?? []).filter((s) => !forgotten.has(s.id));
    const mine = listOf(agent.id);
    for (const s of sent) {
      let entry = mine.find((o) => o.id === s.id) ?? mine.find((o) => !o.id && o.text === s.text);
      if (!entry) {
        entry = { agentId: agent.id, text: s.text, node: el('div') };
        const next = mine.findIndex((o) => o.at > s.at);
        mine.splice(next < 0 ? mine.length : next, 0, entry);
      }
      set(entry, { id: s.id, at: s.at, state: s.state });
    }
    for (const entry of mine) {
      const isListed = sent.some((s) => s.id === entry.id);
      const isOld = !['sending', 'failed'].includes(entry.state) && Date.now() - entry.at > FORGET_AFTER_MS;
      if (isListed || !(entry.id || isOld)) continue;
      entry.landed ||= performance.now();
      if (entry.state === 'lost' && !entry.busy) set(entry, { state: 'sent' }); // it arrived late, but it did
    }
    if (agent.id === agentId) place();
    return mine.some((entry) => entry.landed);
  }

  return {
    node, send,
    /** Show this agent's list. Returns true when one of them was read, and the conversation has it. */
    show(agent) {
      agentId = agent.id;
      return sync(agent);
    },
    hide() { agentId = null; node.replaceChildren(); },
    remove(id) { lists.delete(id); },

    /** The conversation was read at `readAt`. What is in there does not belong here any more. */
    settle(items, readAt) {
      for (const entry of listOf(agentId)) {
        // Two messages can arrive as one, and the server may put a line of its own in front.
        // One that seemed to fail can be there too, but then a 'yes' must not be found inside of other words.
        const isIn = BAD.has(entry.state) ? hasLines : (text, part) => text.includes(part);
        const isThere = items.some((i) => (i.kind === 'you' || i.kind === 'note') && i.at > entry.at - 1000 && isIn(i.text, entry.text));
        if (isThere || entry.landed < readAt) drop(entry);
      }
    },

    /** Texts that only this page knows: [agentId, text]. */
    get unsent() {
      return [...lists.values()].flat().filter((e) => !e.id && (e.state === 'sending' || e.state === 'failed')).map((e) => [e.agentId, e.text]);
    },
  };
}
