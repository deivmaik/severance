// The phone in your pocket. It buzzes when someone starts to need you, says who and for what, and takes the
// answer right there when that is one short choice. Everything else is worth a walk to their desk.
import { onlyInClaude } from './connected.js';
import { el, emitter, setAttr, setChildren, setHidden, setText, showHidden, statusMark } from './hud.js';
import { toolTitle } from './panel/steps.js';
import { clock, isAnswered, notSent, renderMarkdown } from './panel/text.js';

const PEEK_MS = 12000; // how long it stays up by itself
const GATHER_MS = 500; // several at once are one buzz
const FIRST_GATHER_MS = 1500; // a server that just started tells us about everyone bit by bit
const GUARD_MS = 700; // whatever just appeared or moved under the pointer takes no click yet
const SENT_MS = 1200;
const SETTLE_MS = 15000; // the files of an agent can show a request for a moment after it was answered
const KEEP_ANSWERED = 3;
const KEPT = new Set(['sending', 'sent', 'late']); // these leave by themselves. The floor hears of an answer before we do
const OVER = new Set(['sent', 'late', 'over']); // nobody waits for these any more
const SOUND = 'phone-sound';

// Short enough to decide without reading more. Above this the desk is the better place.
const MAX_OPTIONS = 4;
const MAX_WORDS = 300;
const MAX_QUESTION = 700; // with all its options and what they mean
const MAX_LINES = 12;

// ---------------------------------------------------------------- what to say

const TOOL_ASK = {
  __proto__: null, // tool names come from outside, so 'constructor' must not find anything
  Bash: 'Can I run this command?', Read: 'Can I read this file?', Write: 'Can I write this file?',
  Edit: 'Can I change this file?', MultiEdit: 'Can I change this file?', NotebookEdit: 'Can I change this file?',
  WebFetch: 'Can I open this web page?', WebSearch: 'Can I search the web for this?',
};
const MORE_TO_READ = 'There is more to read than fits here.';
const flat = (text) => text.replace(/\s+/g, ' ').trim();

/**
 * One request as a text message: { words, code, choices, why }. isRich: the words are Markdown.
 * Either there are choices ({ label, description, body, said }), or `why` says what makes it worth walking over.
 */
export function messageOf(pending) {
  const message = READ[pending.kind](pending);
  if (!pending.answerable) return { ...message, choices: [], why: onlyInClaude('This one') };
  return message.why ? { ...message, choices: [] } : message;
}

const READ = {
  question({ questions }) {
    const [q] = questions;
    if (!q) return { words: 'I have a question for you.', why: MORE_TO_READ };
    const length = [q.question, ...q.options.flatMap((o) => [o.label, o.description])].join('').length;
    let why = '';
    if (questions.length > 1) why = `It has ${questions.length} questions for you.`;
    else if (q.multiSelect) why = 'You can pick more than one answer.';
    else if (!q.options.length) why = 'It wants an answer in your own words.';
    else if (q.options.length > MAX_OPTIONS || q.question.length > MAX_WORDS || length > MAX_QUESTION) why = MORE_TO_READ;
    const choices = q.options.map(({ label, description }) => ({ label, description, said: label, body: { answers: { [q.question]: label } } }));
    return { words: q.question, choices, why };
  },
  ask({ ask, actions = [] }) {
    let why = '';
    if (!actions.length) why = 'It wants an answer in your own words.';
    else if (actions.length > MAX_OPTIONS || ask.length > MAX_WORDS) why = MORE_TO_READ;
    return { words: ask, isRich: true, choices: actions.map((label) => ({ label, said: label, body: { message: label } })), why };
  },
  plan({ plan }) {
    const title = (plan ?? '').split('\n').map((l) => l.replace(/^[#\s]+/, '')).find(Boolean) ?? '';
    return { words: `Can you check my plan?\n${title}`, why: 'It has a plan for you to read.' };
  },
  permission({ tool, summary, detail, cut }) {
    const ask = TOOL_ASK[tool] ?? (tool ? `Can I use ${toolTitle(tool)}?` : 'Can I go on?');
    const line = showHidden(summary ?? '');
    const code = showHidden(detail ?? '');
    // Allow is only for what stands here from the first to the last character.
    const isShort = !cut && code && line.length + code.length <= MAX_WORDS && code.split('\n').length <= MAX_LINES;
    if (!isShort) return { words: `${ask}\n${line}`, why: 'The details are too long for the phone.' };
    const isRepeated = flat(code).includes(flat(line.replace(/…$/, '')));
    return {
      words: isRepeated ? ask : `${ask}\n${line}`, code,
      choices: [
        { label: 'Deny', said: 'Denied', body: { decision: 'deny' }, tone: 'no' },
        { label: 'Allow', said: 'Allowed', body: { decision: 'allow' }, tone: 'yes' },
      ],
    };
  },
};

/** What the server did with an answer, when that is more than handing it over. */
const DELIVERY = {
  queued: 'Sent. The agent reads it as soon as it is done.',
  wake: 'Sent. The agent is waking up.',
  open: 'Kept. It goes in as soon as this chat is open in Claude.',
};

const ago = (at) => {
  const min = Math.floor((Date.now() - at) / 60000);
  return min < 1 ? 'now' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h`;
};

// ---------------------------------------------------------------- the buzz

/** Two soft, low pulses, like a phone on a wooden desk. */
function createHum() {
  let audio = null;
  let latest = null;
  return () => {
    if (!navigator.userActivation?.hasBeenActive) return; // a page is silent until the first click or key
    audio ??= new AudioContext();
    audio.resume();
    const at = audio.currentTime + 0.03;
    const motor = new OscillatorNode(audio, { type: 'triangle', frequency: 148 });
    const desk = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 340 });
    const level = new GainNode(audio, { gain: 0 });
    for (const start of [at, at + 0.27]) {
      level.gain.setValueAtTime(0, start);
      level.gain.linearRampToValueAtTime(0.14, start + 0.025);
      level.gain.setValueAtTime(0.14, start + 0.15);
      level.gain.linearRampToValueAtTime(0, start + 0.2);
    }
    motor.connect(desk).connect(level).connect(audio.destination);
    motor.start(at);
    motor.stop(at + 0.5);
    latest = motor;
    motor.onended = () => { if (latest === motor) audio.suspend(); }; // an open line to the speakers costs power
  };
}

const SHAKE = [0, -3, 3, -3, 3, 0, 0, -3, 3, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px) rotate(${x * 0.15}deg)` }));

// ---------------------------------------------------------------- one message

function createCard({ message, onChoose, onGo }) {
  const time = el('time');
  const title = el('b');
  const project = el('small');
  const note = el('p', { class: 'phone-note', role: 'status', hidden: true });
  const mark = statusMark('needs_you');
  const said = el('p', { class: 'phone-said', hidden: true });
  const buttons = message.choices.map((choice) => {
    const button = el('button', { class: `phone-choice ${choice.tone ?? ''}`, type: 'button', onclick: () => onChoose(choice) },
      el('b', { text: choice.label }), choice.description ? el('small', { text: choice.description }) : null);
    // A stray Enter can never say yes. Space and a click can, as on the laptop.
    if (choice.tone === 'yes') button.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); setNote('Press Space, not Enter.'); } });
    return button;
  });
  const goButton = el('button', { class: 'phone-go', type: 'button', onclick: (e) => { if (e.detail < 2) onGo(); } }); // a double click is one
  const node = el('article', { class: 'phone-card' },
    el('header', {}, mark, title, time, project),
    el('div', { class: 'phone-words' }, message.isRich ? renderMarkdown(message.words) : message.words),
    message.code ? el('pre', { class: 'phone-code', text: message.code }) : null,
    buttons.length ? el('div', { class: message.code ? 'phone-choices pair' : 'phone-choices' }, ...buttons) : null,
    message.why ? el('p', { class: 'phone-why', text: message.why }) : null,
    said, note, goButton);

  function setNote(text) {
    setText(note, text);
    setHidden(note, !text);
  }
  return {
    node,
    update(agent, since, goWords) {
      setText(goButton, goWords);
      setText(title, agent.title);
      setText(project, agent.department);
      setText(time, ago(since));
    },
    /** state: waiting, sending, sent, late (somebody was quicker), failed, or over (it failed and nobody waits for it any more). */
    setState(state, text = '', picked = null) {
      setAttr(node, 'data-state', state);
      setAttr(mark, 'data-status', OVER.has(state) ? 'done' : 'needs_you');
      buttons.forEach((b, i) => {
        b.disabled = state !== 'waiting' && state !== 'failed';
        b.classList.toggle('picked', message.choices[i] === picked);
      });
      if (state === 'sent') setText(said, picked.said);
      setHidden(said, state !== 'sent');
      setNote(text);
    },
  };
}

// ---------------------------------------------------------------- the phone

export function createPhone({ root, api }) {
  const { on, emit } = emitter();
  const hum = createHum();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const messages = new Map(); // agent id -> { id, agent, pending, key, state, card }
  const handled = new Map(); // agent id -> { id, at }: the request this phone answered last
  const fresh = new Set(); // agent ids that have not buzzed yet
  let answered = []; // newest first
  let agents = [];
  let openId = null; // whose screen is open
  let state = 'down'; // 'down' | 'peek' | 'up'
  let shownId = null; // the one message on a phone that only peeks out
  let movedAt = 0; // when something on it last changed its place
  let isMeasured = false;
  let order = '';
  let isOver = false;
  let writing = null; // the text field you were in when you lifted it
  let goWords = 'Go to their desk';
  let hasBuzzed = false;
  let gatherTimer = 0;
  let lowerTimer = 0;
  let sound = localStorage.getItem(SOUND) !== 'off';

  // ---- structure, built once
  const tabCount = el('span', { class: 'phone-count', hidden: true });
  const tab = el('button', { class: 'phone-tab', type: 'button', onclick: () => lift() }, el('kbd', { text: 'P' }), el('span', { text: 'Phone' }), tabCount);
  const time = el('span', { class: 'phone-clock' });
  const offline = el('span', { class: 'phone-offline', role: 'status', text: 'No connection', hidden: true });
  const bell = el('button', { class: 'phone-icon bell', type: 'button', 'aria-label': 'Sound', onclick: () => setSound(!sound, true) });
  const away = el('button', { class: 'phone-icon away', type: 'button', 'aria-label': 'Put the phone away', title: 'Put away', onclick: () => lower() });
  const heading = el('h2');
  const more = el('button', { class: 'phone-more', type: 'button', onclick: () => lift() });
  const doneTitle = el('h2', { text: 'Answered' });
  const doneList = el('ul', { class: 'phone-done' });
  const list = el('div', { class: 'phone-list', tabindex: -1 });
  const body = el('div', { class: 'phone-body' },
    el('div', { class: 'phone-screen' },
      el('div', { class: 'phone-bar' }, time, offline, el('i', { class: 'phone-camera', 'aria-hidden': 'true' }), bell, away),
      list,
      el('i', { class: 'phone-home', 'aria-hidden': 'true' })));
  const set = el('section', { class: 'phone-set', 'aria-label': 'Phone' }, body);
  const news = el('p', { class: 'sr', role: 'status' }); // a buzz for people who listen to the page
  const node = el('div', { class: 'phone', 'data-state': 'down' }, tab, set, news);
  root.append(node);
  setSound(sound);

  function setSound(value, byHand = false) {
    sound = value;
    setAttr(bell, 'aria-pressed', String(value));
    setAttr(bell, 'title', value ? 'Sound is on' : 'Sound is off');
    if (!byHand) return;
    localStorage.setItem(SOUND, value ? 'on' : 'off');
    if (value) hum();
  }

  // ---- keys and pointer. keyup is let through, so a held walking key is still released.
  node.addEventListener('keydown', (e) => {
    e.stopPropagation(); // nothing pressed on the phone may walk you, or close the laptop behind it
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.code === 'Escape' && state !== 'down') { e.preventDefault(); lower(); }
    if (e.code === 'KeyP') toggle();
  });
  // While it only peeks out, a click on it leaves the focus where it was, so you can walk on.
  node.addEventListener('mousedown', (e) => { if (state !== 'up') e.preventDefault(); });
  set.addEventListener('pointerenter', () => { isOver = true; });
  set.addEventListener('pointerleave', () => { isOver = false; lowerSoon(); });

  // ---- up and down
  const isSending = () => [...messages.values()].some((m) => m.state === 'sending');
  const waiting = () => [...messages.values()].filter((m) => m.id !== openId).sort((a, b) => b.pending.since - a.pending.since);

  const moved = () => { movedAt = performance.now(); isMeasured = false; };
  function setState(next) {
    if (state === next) return;
    state = next;
    moved();
    document.body.classList.toggle('phone-up', next !== 'down'); // the hint line makes room
    render();
    setAttr(node, 'data-state', next);
  }
  function lowerSoon() {
    clearTimeout(lowerTimer);
    lowerTimer = setTimeout(() => {
      if (state !== 'peek') return;
      if (isOver || isSending() || document.hidden) lowerSoon(); else lower();
    }, PEEK_MS);
  }
  function lift() {
    if (!node.contains(document.activeElement)) writing = document.activeElement.closest('textarea, input[type="text"]');
    setState('up');
    list.focus({ preventScroll: true });
    list.scrollTop = 0;
  }
  function lower() {
    const page = document.querySelector('dialog[open]');
    if (node.contains(document.activeElement)) (page?.contains(writing) ? writing : page ?? document.getElementById('view')).focus({ preventScroll: true });
    setState('down');
    for (const m of messages.values()) if (m.state === 'over') messages.delete(m.id);
  }
  const toggle = () => (state === 'up' ? lower() : lift());

  // ---- who waits
  function sync() {
    const now = Date.now();
    const here = new Set();
    for (const a of agents) {
      here.add(a.id);
      const pending = a.status === 'needs_you' ? a.pending : null;
      const old = messages.get(a.id);
      if (KEPT.has(old?.state)) continue;
      const mine = handled.get(a.id);
      const isLate = mine && now - mine.at < SETTLE_MS && pending && (pending.id === mine.id || !pending.answerable);
      if (!pending || isLate) {
        if (old?.state === 'failed') { old.state = 'over'; old.card.setState('over', old.error); } else if (old?.state !== 'over') messages.delete(a.id);
        continue;
      }
      if (old?.pending === pending) { old.agent = a; continue; }
      const key = JSON.stringify(pending);
      if (old?.key === key && old.state !== 'over') { old.agent = a; old.pending = pending; continue; }
      // A request can be known from the files first and get its live line a moment later. That is still the same one.
      const isSame = old && old.state !== 'over' && (old.pending.id === pending.id || (old.pending.kind === pending.kind && old.pending.answerable !== pending.answerable));
      add(a, pending, key);
      if (!isSame && a.id !== openId) { fresh.add(a.id); gather(); }
    }
    for (const m of messages.values()) if (!here.has(m.id) && !KEPT.has(m.state)) messages.delete(m.id);
    render();
  }

  function add(agent, pending, key) {
    const m = { id: agent.id, agent, pending, key, state: 'waiting', card: null };
    m.card = createCard({ message: messageOf(pending), onChoose: (choice) => choose(m, choice), onGo: () => go(m) });
    m.card.setState('waiting');
    messages.set(agent.id, m);
    moved();
  }

  let calmUntil = 0;
  function gather() {
    if (!gatherTimer) gatherTimer = setTimeout(buzz, hasBuzzed ? GATHER_MS : FIRST_GATHER_MS);
  }
  function buzz() {
    const left = calmUntil - performance.now();
    if (left > 0) { gatherTimer = setTimeout(buzz, left); return; }
    gatherTimer = 0;
    const [first, ...others] = waiting().filter((m) => fresh.has(m.id) && m.state === 'waiting');
    fresh.clear();
    if (!first) return;
    hasBuzzed = true;
    const isBusy = state === 'peek' && (isOver || isSending()); // do not take away what you are about to press
    if (!isBusy) shownId = first.id;
    if (state === 'down') setState('peek'); else render();
    if (!isOver) list.scrollTop = 0;
    lowerSoon();
    if (!calm.matches && !isBusy) body.animate(SHAKE, { duration: 520, delay: 160 });
    if (sound) hum();
    setText(news, `${first.agent.title} needs you.${others.length ? ` ${others.length} more wait.` : ''}`);
  }

  // ---- answering
  async function choose(m, choice) {
    if (m.state !== 'waiting' && m.state !== 'failed') return;
    if (performance.now() - movedAt < GUARD_MS) return;
    if (m.card.node.contains(document.activeElement)) list.focus({ preventScroll: true }); // its button goes gray now
    const setCard = (next, text) => {
      m.state = next;
      m.card.setState(next, text, choice);
      moved();
      render();
    };
    const settle = () => {
      handled.set(m.id, { id: m.pending.id, at: Date.now() });
      setTimeout(sync, SETTLE_MS + 100); // if it still waits by then, it did not take the answer
    };
    m.picked = choice;
    setCard('sending', 'Sending');
    try {
      const done = await api.answer(m.id, { pendingId: m.pending.id, ...choice.body });
      const text = DELIVERY[done?.delivery];
      if (done?.delivery === 'open') api.open(m.id).catch(() => {}); // the same as on the laptop. The words above hold either way
      settle();
      setCard('sent', text ?? 'Sent');
      setTimeout(() => finish(m, choice), text ? SENT_MS * 2.5 : SENT_MS);
    } catch (e) {
      if (isAnswered(e)) {
        settle();
        setCard('late', 'This was answered somewhere else first.');
        setTimeout(() => finish(m), SENT_MS * 2.5);
        return;
      }
      m.error = notSent(e);
      setCard('failed', m.error);
      sync(); // it may have been answered somewhere else in the meantime
      lowerSoon();
    }
  }
  /** choice: what you answered, if it was you. */
  function finish(m, choice) {
    messages.delete(m.id);
    if (choice) answered = [{ title: m.agent.title, said: choice.said, at: Date.now() }, ...answered].slice(0, KEEP_ANSWERED);
    sync(); // the same agent may have asked the next thing already
    if (state === 'down') return;
    if (waiting().length) lowerSoon(); else lower();
  }
  function go(m) {
    lower();
    emit('go', m.id);
  }

  // ---- drawing
  function render() {
    const all = waiting();
    const count = all.filter((m) => !OVER.has(m.state)).length;
    setText(tabCount, String(count));
    setHidden(tabCount, !count);
    setAttr(tab, 'aria-label', count ? `Phone, ${count === 1 ? '1 person needs' : `${count} people need`} you` : 'Phone');
    if (state === 'down') return; // it keeps its picture while it slides away

    for (const m of all) m.card.update(m.agent, m.pending.since, goWords);
    setText(time, clock(Date.now()));
    let nodes;
    if (state === 'peek') {
      const shown = all.find((m) => m.id === shownId) ?? all[0];
      if (!shown) { lower(); return; }
      shownId = shown.id;
      setText(more, `${all.length - 1} more waiting`);
      nodes = all.length > 1 ? [shown.card.node, more] : [shown.card.node];
    } else {
      setText(heading, count ? `${count} ${count === 1 ? 'needs' : 'need'} you` : 'Nobody needs you right now');
      doneList.replaceChildren(...answered.map((d) => el('li', {}, el('b', { text: d.title }), el('time', { text: ago(d.at) }), el('span', { text: d.said }))));
      nodes = [heading, ...all.map((m) => m.card.node), ...(answered.length ? [doneTitle, doneList] : [])];
    }
    setChildren(list, nodes);
    const next = `${state} ${all.map((m) => m.id)} ${shownId}`;
    if (next !== order) { order = next; moved(); }
    if (state === 'peek' && !isMeasured) {
      isMeasured = true;
      const last = nodes.at(-1);
      node.style.setProperty('--peek', `${last.offsetTop + last.offsetHeight + 22}px`); // as far out as its message is long
    }
  }

  return {
    on, toggle, lower,
    /** It does not come up by itself for so many seconds. */
    hold(seconds) { calmUntil = performance.now() + seconds * 1000; if (state === 'peek') lower(); },
    setAgents(next) { agents = next; sync(); },
    /** Upstairs nobody has a desk to go to, only a screen. */
    setUpstairs(isUp) { goWords = isUp ? 'Open their screen' : 'Go to their desk'; render(); },
    /** The agent whose screen you look at does not need the phone. An open page makes the rest inert, so move in there. */
    setOpenAgent(id) {
      openId = id;
      const home = document.querySelector('dialog[open]') ?? root;
      if (node.parentNode !== home) { if (home.moveBefore) home.moveBefore(node, null); else { home.append(node); isOver = false; } } // a plain move forgets the pointer
      if (id && state === 'up') lower(); else render();
    },
    setOnline(value) { setHidden(offline, value); setHidden(time, !value); },
    /** The first answer from a browser brings up a dialog on this Mac. */
    setPairing(isAsking) {
      for (const m of messages.values()) if (m.state === 'sending') m.card.setState('sending', isAsking ? 'Look for the dialog on this Mac and choose Allow.' : 'Sending', m.picked);
      moved();
      render();
    },
  };
}
