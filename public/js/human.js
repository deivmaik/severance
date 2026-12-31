// "Are you a human?" The elevator asks before every ride, up and down. In this building everybody else is an agent, so this is
// the only door that wants a human.
//
//   const human = createHumanCheck({ root });
//   if (await human.ask('up')) go();      // 'up' | 'down': where the ride goes. false: Escape, the cross, or human.close()
//   human.isOpen
//
// A checkbox, then one captcha of the old school: bent letters, a street cut into squares, two words from an old book, or nine
// bad photos. The next time it is another kind. The pictures are in human/letters.js and human/street.js.
import { codeOf, drawCode, drawWords, isSame, wordsOf } from './human/letters.js';
import { THINGS, drawPhoto, drawStreet, judge, photosOf, squaresOf, streetOf } from './human/street.js';
import { el, setText } from './hud.js';

const KEY = 'human-turn'; // how often it has asked, so that no kind comes twice in a row
const FLOORS = { up: 'Your office', down: 'Severed floor' };
const KINDS = ['letters', 'squares', 'words', 'photos'];
const BEAT = 800; // ms the little wheel turns
const THANKS = 950;

// ---------------------------------------------------------------- what is asked at which turn: 0, 1, 2 and so on (no page needed)

/** Everything one captcha needs. tries: how many pictures of this turn were wrong or too hard to read. */
export function captchaOf(turn, tries = 0) {
  const kind = KINDS[turn % KINDS.length];
  const seed = turn + tries * 1009;
  const round = Math.floor(turn / KINDS.length) + tries * 9; // so that it is also another thing to look for
  if (kind === 'letters') return { kind, seed, text: codeOf(seed) };
  if (kind === 'words') return { kind, seed, text: wordsOf(seed) };
  if (kind === 'photos') return { kind, seed, ...photosOf(round) };
  const scene = streetOf(round);
  return { kind, seed, what: scene.what, scene, ...squaresOf(scene) };
}

/** Counts how often it has asked. Kept in the browser, so that it goes on after the page was loaded again. */
export function nextTurn(store = localStorage) {
  const n = Number(store.getItem(KEY));
  const turn = Number.isSafeInteger(n) && n > 0 ? n : 0;
  store.setItem(KEY, String(turn + 1));
  return turn;
}

// ---------------------------------------------------------------- the card

export function createHumanCheck({ root, next = nextTurn }) {
  let waiting = null; // { promise, resolve } while it is open
  let timer = 0;
  let goal = 'up';
  let turn = 0;
  let tries = 0;
  let verify = null; // what the button means to the captcha that is shown
  let aloud = ''; // what the headphones read out

  const lead = el('p', { class: 'human-lead' });
  const title = el('h2', { id: 'human-title', tabindex: '-1' });
  const text = el('p', { class: 'human-text' });
  const stage = el('div', { class: 'human-stage' });
  const line = el('p', { class: 'human-line', role: 'status' });
  const again = el('button', { class: 'human-tool human-again', type: 'button', 'aria-label': 'Get a new challenge', title: 'Get a new challenge', onclick: () => renew('') });
  const listen = el('button', { class: 'human-tool human-listen', type: 'button', 'aria-label': 'Hear it', title: 'Hear it', onclick: speak });
  const act = el('button', { class: 'human-act', type: 'button', text: 'Verify', onclick: () => verify?.() });
  const dialog = el('dialog', { class: 'human', 'aria-labelledby': 'human-title', tabindex: '-1' },
    el('header', {}, lead, title, text, el('button', { type: 'button', class: 'human-leave', 'aria-label': 'Close and stay on this floor', title: 'Stay on this floor', onclick: () => dialog.close() })),
    stage, line, el('footer', {}, again, listen, act));
  root.append(dialog);

  // Nothing pressed in here may walk you through the shut doors. keyup is let through, so a held key is still released.
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Tab') goAround(e);
  });
  // On a busy machine Chrome sometimes drops the focus while the card opens. The keys still belong to the card then.
  addEventListener('keydown', (e) => {
    if (!waiting || dialog.contains(e.target)) return;
    e.stopPropagation();
    if (e.key !== 'Escape' && e.key !== 'Tab') (stage.querySelector('button, input') ?? title).focus();
  }, true);
  dialog.addEventListener('close', () => {
    clear();
    const { resolve } = waiting;
    waiting = null;
    resolve(dialog.returnValue === 'yes');
  });

  /** Tab goes from the last control to the first one, and not out to the browser's own buttons. */
  function goAround(e) {
    const all = [...dialog.querySelectorAll('button, input')].filter((node) => node.checkVisibility({ visibilityProperty: true }));
    const now = all.indexOf(document.activeElement);
    if (e.shiftKey ? now > 0 : now < all.length - 1) return;
    e.preventDefault();
    all.at(e.shiftKey ? -1 : 0).focus();
  }
  function clear() {
    clearTimeout(timer);
    globalThis.speechSynthesis?.cancel();
    verify = null;
    aloud = '';
  }
  function say(words) { setText(line, words); }
  /** before: the small line. heading: what to do or to look for, in the largest letters. words: a note about it. */
  function step(name, { before = '', heading, words = '' }, ...nodes) {
    clear();
    dialog.dataset.step = name;
    setText(lead, before);
    setText(title, heading);
    setText(text, words);
    say('');
    stage.replaceChildren(...nodes);
  }

  /** The gray box with the checkbox. How: '' to be ticked, 'done' at the end. */
  function widget(how) {
    const box = el('input', { type: 'checkbox', 'aria-describedby': 'human-floor', onchange: () => {
      if (dialog.dataset.busy !== undefined || how) { box.checked = true; return; } // you cannot take that back
      dialog.dataset.busy = '';
      timer = setTimeout(() => { delete dialog.dataset.busy; tries = 0; show(); }, BEAT);
    }, onkeydown: (e) => { if (e.key === 'Enter' && !box.checked) box.click(); } }); // by itself it only knows the space bar
    if (how) box.checked = true;
    const sign = el('span', { class: 'human-sign', id: 'human-floor', 'data-to': goal }, el('b', { text: FLOORS[goal] }), el('small', { text: 'Humans only' }));
    return [el('label', { class: 'human-box' }, el('span', { class: 'human-tick' }, box), el('span', { class: 'human-say', text: 'I’m not a robot' }), sign), box];
  }

  function show() {
    const captcha = captchaOf(turn, tries);
    ({ letters: typed, words: typed, squares: picked, photos: picked })[captcha.kind](captcha);
    listen.hidden = !aloud || !globalThis.speechSynthesis;
  }
  /** Another picture of the same kind. Whoever pressed the button keeps it, everybody else starts with the picture. */
  function renew(words) {
    const isPressed = document.activeElement === again;
    tries++;
    show();
    say(words);
    if (isPressed) again.focus();
  }

  /** Letters or words to type. */
  function typed({ kind, seed, text: answer }) {
    const canvas = el('canvas', { class: 'human-letters', role: 'img', 'aria-label': 'Bent letters. The headphones read them out.' });
    (kind === 'letters' ? drawCode : drawWords)(canvas, answer, seed);
    const input = el('input', { class: 'human-input', type: 'text', 'aria-label': kind === 'letters' ? 'The characters in the picture' : 'The two words in the picture', placeholder: kind === 'letters' ? 'Type the characters' : 'Type the two words',
      autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', maxlength: '40', oninput: () => say(''), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing && !e.repeat) verify?.(); } });
    step(kind, { before: 'To go on, type the', heading: kind === 'letters' ? 'characters you see' : 'two words you see', words: 'Small and capital letters are the same.' }, canvas, input);
    aloud = kind === 'letters' ? [...answer.toUpperCase()].join(', ') : answer.replace(' ', ', ');
    verify = () => {
      if (isSame(input.value, answer)) pass();
      else if (!input.value.trim()) { say('Please type what you see.'); input.focus(); } else renew('That was not it. Please try again.');
    };
    input.focus();
  }

  /** Pictures to pick: the squares of one street, or nine photos. */
  function picked(captcha) {
    const { kind, seed, what, scene, shown, must } = captcha;
    const across = scene ? 4 : 3;
    const chosen = new Set();
    const photo = scene && drawStreet(scene);
    const tiles = Array.from({ length: across * across }, (_, i) => {
      const canvas = el('canvas', { 'aria-hidden': 'true' });
      if (scene) {
        const cut = photo.width / across;
        canvas.width = cut;
        canvas.height = cut;
        canvas.getContext('2d').drawImage(photo, -(i % across) * cut, -Math.floor(i / across) * cut);
      } else drawPhoto(canvas, shown[i], seed * 9 + i);
      const label = scene ? `Row ${Math.floor(i / across) + 1}, square ${(i % across) + 1}` : THINGS[shown[i]].one;
      const tile = el('button', { type: 'button', class: 'human-tile', 'aria-pressed': 'false', 'aria-label': label, onclick: () => {
        chosen[chosen.has(i) ? 'delete' : 'add'](i);
        tile.setAttribute('aria-pressed', String(chosen.has(i)));
        say('');
      } }, canvas);
      return tile;
    });
    const board = el('div', { class: 'human-grid', role: 'group', 'aria-label': scene ? 'A street in 16 squares' : 'Nine photos', 'data-across': String(across), onkeydown: (e) => {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -across, ArrowDown: across }[e.key];
      if (!by) return;
      e.preventDefault();
      tiles[tiles.indexOf(document.activeElement) + by]?.focus();
    } }, ...tiles);
    step(kind, { before: scene ? 'Select all squares with' : 'Select all images with', heading: THINGS[what].many, words: 'Then press Verify.' }, board);
    verify = () => {
      const how = judge(captcha, chosen);
      if (how === 'right') pass();
      else if (how === 'wrong') renew('That was not it. Please try again.');
      else say(chosen.size && must.size ? 'There are more. Please select all of them.' : `Please select all ${scene ? 'squares' : 'images'} with ${THINGS[what].many}.`);
    };
    tiles[0].focus();
  }

  function speak() {
    speechSynthesis.cancel();
    const words = new SpeechSynthesisUtterance(aloud);
    const voices = speechSynthesis.getVoices().filter((voice) => voice.localService && voice.lang.startsWith('en')); // never one that needs the internet
    words.voice = voices.find((voice) => voice.default) ?? voices[0] ?? null;
    words.lang = 'en-US';
    words.rate = 0.7;
    speechSynthesis.speak(words);
  }

  function pass() {
    const [box] = widget('done');
    step('first', { heading: 'Are you a human?' }, box);
    dialog.dataset.passed = '';
    title.focus();
    say(`Thank you. Going ${goal}.`);
    timer = setTimeout(() => dialog.close('yes'), THANKS);
  }

  return {
    ask(to = 'up') {
      if (waiting) return waiting.promise;
      goal = to;
      turn = next();
      waiting = {};
      waiting.promise = new Promise((resolve) => { waiting.resolve = resolve; });
      dialog.returnValue = '';
      delete dialog.dataset.passed;
      delete dialog.dataset.busy;
      dialog.showModal();
      const [label, box] = widget('');
      step('first', { heading: 'Are you a human?' }, label);
      say('Everyone else in this building is an agent.');
      box.focus();
      return waiting.promise;
    },
    close() { if (waiting) dialog.close(); },
    get isOpen() { return !!waiting; },
  };
}
