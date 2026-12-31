// The page you see after flying into a laptop: the same display, now readable and answerable.
// Its parts: panel/log.js (the conversation), panel/answer.js (requests) and panel/composer.js (the message box).
import { el, emitter, setAttr, setChildren, setHidden, setText, statusMark, STATUS_LABEL } from './hud.js';
import { createAnswer } from './panel/answer.js';
import { createComposer } from './panel/composer.js';
import { createLog } from './panel/log.js';
import { clock, duration } from './panel/text.js';
export { renderMarkdown } from './panel/text.js';

const GO_ON_MS = 1500; // who was typing when the form went away types on for a moment before they see it
/** Two unsent texts for the same agent, or the one there is. */
const join = (...texts) => texts.filter((t) => t?.trim()).join('\n\n');

export function createPanel({ root, api }) {
  const { on, emit } = emitter();
  let agent = null;
  let others = new Map(); // manager and helpers, by id
  let answer = null; // the request in the dock
  let timer = 0;
  let dockTimer = 0;
  let cutOffAt = -Infinity; // when the text field you were in went away
  let heldFromWalk = false; // a movement key can still be down when the page opens
  let hasLeft = false; // the open agent is not on the floor any more
  const answers = new Map(); // agent id -> its open answer area, so half-written answers survive a walk
  const drafts = new Map(); // agent id -> unsent message
  let halfWritten = new Map(); // agent id -> { id, values, typed }: open answer areas from before a reload

  // ---- structure, built once
  const mark = statusMark('idle');
  const status = el('span');
  const title = el('h1', { id: 'mb-title' });
  const subtitle = el('p', { class: 'mb-sub' });
  const time = el('span', { class: 'mb-clock' });
  const notice = el('p', { class: 'mb-notice', role: 'alert', hidden: true });
  const planCount = el('span');
  const planList = el('ol', { class: 'steps' });
  const planBox = el('section', {}, el('h2', {}, el('span', { text: 'Plan' }), planCount), planList);
  const bossList = el('div', { class: 'chips' });
  const bossBox = el('section', {}, el('h2', { text: 'Works for' }), bossList);
  const helperCount = el('span');
  const helperList = el('div', { class: 'chips' });
  const helperTitle = el('span');
  const helperBox = el('section', {}, el('h2', {}, helperTitle, helperCount), helperList);
  const facts = el('dl');
  const chips = new Map(); // agent id -> { node, mark, name, line }

  const openInClaude = async () => {
    try { await api.open(agent.id); showNotice(''); } catch (e) { showNotice(`Could not open Claude. ${e.message}`); }
  };
  const log = createLog({
    api, openInClaude,
    onTakenBack: (id, text) => {
      if (id !== agent?.id) { drafts.set(id, join(text, drafts.get(id))); return; } // you are at another desk by now
      composer.add(text);
      if (dock.contains(composer.text)) composer.text.focus();
    },
    onNotice: (text, kind) => showNotice(text, kind),
  });
  const composer = createComposer({
    onSend: (text) => { drafts.delete(agent.id); log.send(agent.id, text); },
    onTakeToManager(text) {
      drafts.set(agent.parentId, join(text, drafts.get(agent.parentId)));
      go(agent.parentId);
    },
    onCopyAndOpen: async (text) => {
      if (text) {
        try { await navigator.clipboard.writeText(text); } catch { throw new Error('Could not copy. Select the text and copy it yourself, then open Claude from the menu bar.'); }
      }
      await api.open(agent.id);
      return text ? 'Copied. Paste it in Claude to send it.' : 'Opened in Claude.';
    },
  });
  const dock = el('div', { class: 'dock' });
  // Helpers take no messages. Only their manager talks to them.
  const helperNote = el('div', { class: 'answer-actions helper-note' },
    el('p', { class: 'answer-note', text: 'Helpers only listen to their manager.' }),
    el('button', { class: 'choice-button', type: 'button', text: 'Go to the manager', onclick: () => go(agent.parentId) }));

  let noticeText = '';
  let noticeKind = 'bad';
  let isOnline = true;
  /** kind: 'bad' when something did not work, 'news' for what is only good to know. */
  const showNotice = (text, kind = 'bad') => {
    noticeText = text;
    noticeKind = kind;
    const shown = isOnline ? text : 'Connection lost. Nothing can be sent right now. Trying again.';
    setAttr(notice, 'data-kind', isOnline ? kind : 'bad');
    setText(notice, shown);
    setHidden(notice, !shown);
  };

  const dialog = el('dialog', { class: 'mb', 'aria-labelledby': 'mb-title', tabindex: -1 },
    el('div', { class: 'mb-display' },
      el('div', { class: 'mb-bar' },
        el('i', { class: 'mb-logo', 'aria-hidden': 'true' }),
        el('button', { type: 'button', text: 'Open in Claude', onclick: openInClaude }),
        el('i', { class: 'mb-notch', 'aria-hidden': 'true' }),
        time,
        el('button', { class: 'mb-leave', type: 'button', onclick: () => close() }, 'Step away', el('kbd', { text: 'Esc' }))),
      el('div', { class: 'mb-window' },
        el('header', { class: 'mb-head' },
          el('span', { class: 'mb-lights', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')),
          el('div', { class: 'mb-titles' }, title, subtitle),
          el('p', { class: 'mb-status' }, mark, status)),
        notice,
        el('div', { class: 'mb-body' },
          el('div', { class: 'mb-main' }, el('div', { class: 'log-wrap' }, log.node, log.jump), dock),
          el('aside', { class: 'mb-side', tabindex: 0, 'aria-label': 'Plan, helpers and details' }, planBox, bossBox, helperBox, el('section', {}, el('h2', { text: 'Details' }), facts))))));
  root.append(dialog);

  // ---- keys and pointer stay in here. keyup is let through, so a held walking key is still released.
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (heldFromWalk && e.repeat) { e.preventDefault(); return; }
    heldFromWalk = false;
    // Letters that would go nowhere go to the message box. A change of the focus on keydown takes this very letter along.
    const isLost = (e.key.length === 1 || e.key === 'Dead') && !e.metaKey && !e.ctrlKey && (e.target === dialog || e.target === answer?.node);
    if (isLost && (dock.contains(composer.node) || performance.now() - cutOffAt < GO_ON_MS)) typeOn();
  });
  for (const type of ['pointerdown', 'pointermove', 'mousedown', 'mousemove', 'click', 'wheel']) {
    dialog.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  }
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  dialog.addEventListener('close', () => { if (agent && !dialog.open) close(); }); // the browser may close it without asking

  const go = (id) => { close(); emit('go', id); };

  // ---- drawing, each part only when its own data changed
  function renderHead() {
    setText(title, agent.title);
    setText(subtitle, [agent.department, agent.modelLabel + (agent.effort ? `, ${agent.effort} effort` : ''), agent.parentId ? 'Helper' : agent.isOrchestrator ? 'Manager' : null].filter(Boolean).join('  ·  '));
    setAttr(mark, 'data-status', agent.status);
    setAttr(mark.parentElement, 'data-status', agent.status);
    renderTime();
  }
  function renderTime() {
    const now = Date.now();
    const age = now - agent.statusSince;
    const past = agent.status === 'done' || agent.status === 'failed';
    setText(status, `${STATUS_LABEL[agent.status]}${age < 60000 ? (past ? ' just now' : '') : past ? ` ${duration(age)} ago` : ` for ${duration(age)}`}`);
    setText(time, `${new Date(now).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}  ${clock(now)}`);
  }

  let planKey = '';
  function renderPlan() {
    const key = JSON.stringify(agent.plan);
    if (key === planKey) return;
    planKey = key;
    setHidden(planBox, !agent.plan.length);
    const done = agent.plan.filter((p) => p.status === 'completed').length;
    setText(planCount, `${done} of ${agent.plan.length}`);
    planList.replaceChildren(...agent.plan.map((p) => el('li', { 'data-status': p.status },
      el('i', { 'aria-hidden': 'true' }),
      el('span', { text: p.text }),
      el('span', { class: 'sr', text: { completed: ', done', in_progress: ', in progress', pending: ', not started' }[p.status] }))));
    planList.querySelector('[data-status="in_progress"]')?.scrollIntoView?.({ block: 'nearest' });
  }

  function chip(a) {
    let c = chips.get(a.id);
    if (!c) {
      c = { mark: statusMark(a.status), name: el('b'), line: el('small') };
      c.node = el('button', { class: 'chip', type: 'button', title: 'Open this screen', onclick: () => go(a.id) }, c.mark, c.name, c.line);
      chips.set(a.id, c);
    }
    setAttr(c.mark, 'data-status', a.status);
    setText(c.name, a.title);
    setText(c.line, a.statusText || STATUS_LABEL[a.status]);
    return c.node;
  }
  function renderPeople() {
    const boss = others.get(agent.parentId);
    // On a helper's screen: the other helpers of the same manager.
    const helpers = [...others.values()].filter((a) => a.parentId === (agent.parentId ?? agent.id) && a.id !== agent.id);
    setHidden(bossBox, !boss);
    setHidden(helperBox, !helpers.length);
    setText(helperTitle, agent.parentId ? 'Other helpers' : 'Helpers');
    setText(helperCount, String(helpers.length));
    setChildren(bossList, boss ? [chip(boss)] : []);
    setChildren(helperList, helpers.map(chip));
  }

  let factKey = '';
  function renderFacts() {
    const list = [
      ['Folder', agent.cwdName], ['Branch', agent.branch],
      ['Tokens', agent.tokens == null ? null : agent.tokens < 1000 ? String(agent.tokens) : `${Math.round(agent.tokens / 1000).toLocaleString('en-US')}k`],
    ].filter(([, v]) => v);
    const key = JSON.stringify(list);
    if (key === factKey) return;
    factKey = key;
    facts.replaceChildren(...list.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v, title: v })]));
  }

  /** A request is leaving the page. What you typed for it is not lost: it waits in the message box. */
  function letGo(old) {
    if (old.typed && !old.isMine) composer.add(old.typed);
  }

  /** The form that goes away may be the one you are in. Its text goes to the message box, and so do you. */
  function holdFocus(change) {
    const from = dock.contains(document.activeElement) ? document.activeElement : null;
    const isTyping = !!from?.matches('textarea, input[type="text"]');
    change();
    if (!from || dock.contains(document.activeElement)) return;
    if (isTyping && composer.text.value.trim()) { typeOn(); return; }
    dialog.focus();
    if (isTyping) cutOffAt = performance.now();
  }
  function typeOn() {
    const { text } = composer;
    if (!dock.contains(text)) {
      composer.setMode(modeOf(), true);
      fillDock(...(answer ? [answer.node] : []), composer.node);
      composer.shown();
      if (answer) showNotice('');
    }
    text.focus();
    text.setSelectionRange(text.value.length, text.value.length);
  }
  /** From top to bottom. What stays is not moved, so it keeps the focus. */
  function fillDock(...nodes) {
    for (const child of [...dock.children]) if (!nodes.includes(child)) child.remove();
    setChildren(dock, nodes);
  }
  const modeOf = () => (hasLeft ? 'gone' : agent.parentId ? 'helper' : agent.canReply);

  function renderDock() {
    const { id, pending } = agent;
    const known = answers.get(id);
    clearTimeout(dockTimer);
    // Your own answer stays readable for a moment, unless the agent needs the next thing.
    const isNext = pending?.answerable && pending.id !== known?.id;
    if (known?.isMine && dock.contains(known.node) && !isNext) {
      dockTimer = setTimeout(() => { if (agent) holdFocus(renderDock); }, 1000);
      return;
    }
    const kept = halfWritten.get(id);
    halfWritten.delete(id);
    const hasBox = dock.contains(composer.node);
    if (pending) {
      const isSame = known?.id === pending.id && known.answerable === pending.answerable && !known.isSent;
      if (!isSame) {
        if (known) letGo(known);
        answers.set(id, createAnswer({ agent, pending, api, openInClaude, onLost: (text) => { if (agent?.id === id) showNotice(text); } }));
        const isCutOff = dock.firstChild && !hasBox && composer.text.value.trim(); // what you typed for the last request
        showNotice(isCutOff ? 'What you were writing is kept. You get it back after this.' : '', 'news');
      }
      answer = answers.get(id);
      if (kept?.id === pending.id) answer.fill(kept.values); else if (kept) letGo(kept);
      if (hasBox) composer.setMode(modeOf());
      if (dock.firstChild === answer.node) return;
      // It came while you were writing, or you come back to both: then the box is below it, and you can finish your sentence.
      const isWriting = !!composer.text.value.trim() && (hasBox || !dock.firstChild);
      if (isWriting && !hasBox) composer.setMode(modeOf(), true);
      fillDock(answer.node, ...(isWriting ? [composer.node] : []));
      answer.shown();
      return;
    }
    if (known) letGo(known);
    if (kept) letGo(kept);
    const isElsewhere = answer && !answer.isOver;
    const isSwap = !!answer;
    answer = null;
    answers.delete(id);
    const isBox = !agent.parentId || !!composer.text.value.trim(); // a helper only has one for what you typed and could not send
    if (isBox) composer.setMode(modeOf(), !hasBox);
    fillDock(isBox ? composer.node : helperNote);
    if (!isSwap) return;
    if (!hasBox) composer.shown();
    showNotice(isElsewhere ? 'The agent went on. Its question was answered somewhere else or is no longer open.' : '', 'news');
  }

  function render() {
    renderHead();
    renderPlan();
    renderPeople();
    renderFacts();
    renderDock();
  }

  // ---- public
  function open(next, { siblings = [] } = {}) {
    document.exitPointerLock?.();
    if (agent) drafts.set(agent.id, composer.text.value);
    agent = next;
    others = new Map(siblings.map((a) => [a.id, a]));
    answer = null;
    hasLeft = false;
    chips.clear();
    dock.replaceChildren();
    showNotice('');
    composer.text.value = drafts.get(agent.id) ?? '';
    render();
    log.show(agent);
    if (!dialog.open) dialog.showModal();
    heldFromWalk = true;
    // Type right away when it is a plain chat. A request gets the focus as a whole and none of its controls,
    // so nothing is chosen yet, but the next Tab lands on the first choice instead of far up in the conversation.
    (answer?.node ?? (dock.contains(composer.text) ? composer.text : dialog)).focus();
    clearInterval(timer);
    timer = setInterval(renderTime, 5000);
  }

  /** Give it every agent event. It ignores people who have nothing to do with the open one. */
  function update(next) {
    if (!agent) return;
    if (next.id !== agent.id) {
      if (next.id !== agent.parentId && next.parentId !== (agent.parentId ?? agent.id)) return;
      others.set(next.id, next);
      renderPeople();
      return;
    }
    // A result alone does not always count as activity, and its step would keep the sign of a running one.
    const moved = next.lastActivityAt !== agent.lastActivityAt || next.status !== agent.status || next.running !== agent.running;
    agent = next;
    if (hasLeft) { hasLeft = false; showNotice(''); }
    holdFocus(render);
    log.update(agent);
    if (moved) log.refresh();
  }

  /** Optional: call it when an agent leaves the floor. */
  function remove(id) {
    const form = answers.get(id);
    answers.delete(id);
    drafts.delete(id);
    log.remove(id);
    if (!agent) return;
    if (id === agent.id) {
      hasLeft = true;
      clearTimeout(dockTimer);
      showNotice('This agent has left. You can still read the conversation here.', 'news');
      holdFocus(() => {
        if (form) letGo(form);
        answer = null;
        composer.setMode(modeOf());
        fillDock(...(composer.text.value.trim() ? [composer.node] : [])); // what you typed is still yours to copy
      });
    } else if (others.delete(id)) {
      chips.delete(id);
      renderPeople();
    }
  }

  function close() {
    if (!agent) return;
    drafts.set(agent.id, composer.text.value);
    agent = null;
    clearInterval(timer);
    clearTimeout(dockTimer);
    log.hide();
    dialog.close();
    emit('close');
  }

  /** Optional: say in here too that the server is away. The HUD is hidden behind this page. */
  function setOnline(value) {
    if (value === isOnline) return;
    isOnline = value;
    showNotice(noticeText, noticeKind);
    if (value && agent) log.refresh();
  }

  /** Everything typed and not sent, for a page that is about to reload. restore() takes it back. */
  function keep() {
    if (agent) drafts.set(agent.id, composer.text.value);
    const texts = new Map(drafts);
    for (const [id, text] of log.unsent) texts.set(id, join(text, texts.get(id)));
    const forms = new Map(halfWritten);
    for (const [id, { id: requestId, values, typed }] of answers) if (typed || values.includes(true)) forms.set(id, { id: requestId, values, typed });
    return { texts: [...texts].filter(([, text]) => text.trim()), forms: [...forms] };
  }
  function restore(kept) {
    for (const [id, text] of kept?.texts ?? []) drafts.set(id, text);
    halfWritten = new Map(kept?.forms);
  }

  return {
    on, open, update, remove, close, setOnline, keep, restore,
    get isSending() { return api.isSending; },
    get isOpen() { return !!agent; },
    get agentId() { return agent?.id ?? null; },
  };
}
