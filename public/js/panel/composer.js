// The plain message box, for when an agent needs nothing from you.
import { onlyInClaude } from '../connected.js';
import { el, setAttr, setText } from '../hud.js';

const WORDS = { // Agent.canReply -> button, placeholder, what happens when you send
  live: ['Send', 'Write to this agent', 'It starts right away. Shift and Enter makes a new line.'],
  queued: ['Send', 'Write to this agent', 'The agent is busy. It reads this as soon as it is done.'],
  wake: ['Send', 'Write to this agent', 'The agent is asleep. Your message wakes it up.'],
  open: ['Send and open Claude', 'Write to this agent', 'The agent is asleep. Sending opens this chat in Claude, and your message goes in by itself.'],
  app: ['Copy and open Claude', 'Write here, then paste it in Claude', () => onlyInClaude('This agent')],
  helper: ['Take it to the manager', '', 'That request is over, and helpers only listen to their manager. Nothing is sent yet.'],
  gone: ['Send', '', 'This was not sent. Copy it if you want to keep it.'], // the agent left while you were writing
};
const NOT_BY_ENTER = new Set(['app', 'helper', 'gone']); // these do not send anything
const TOO_EARLY_MS = 700; // as in answer.js

export function createComposer({ onSend, onCopyAndOpen, onTakeToManager }) {
  const text = el('textarea', { class: 'field', rows: 1, 'aria-label': 'Message to this agent' });
  const button = el('button', { class: 'choice-button main', type: 'submit' });
  const note = el('p', { class: 'answer-note', role: 'status' });
  const node = el('form', { class: 'composer' }, el('div', { class: 'composer-row' }, text, button), note);
  let mode = null;
  let shownAt = 0;

  const setNote = (words, state = '') => { setText(note, words); setAttr(note, 'data-state', state); };

  text.addEventListener('keydown', (e) => {
    // 229: in Safari the Enter that picks a Japanese or Chinese word comes after the word is done.
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229 || NOT_BY_ENTER.has(mode)) return;
    e.preventDefault();
    node.requestSubmit();
  });
  node.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (performance.now() - shownAt < TOO_EARLY_MS) return; // that click was meant for the form that was here
    const value = text.value.trim();
    if (mode === 'app') {
      try { setNote(await onCopyAndOpen(value), 'sent'); } catch (err) { setNote(err.message, 'failed'); }
    } else if (value) {
      text.value = '';
      if (mode === 'helper') onTakeToManager(value); else onSend(value);
    } else text.focus();
  });
  return {
    node, text,
    /** Call it when the box takes the place of a request. */
    shown() { shownAt = performance.now(); },
    /** Put a text in, in front of what is being typed. */
    add(words) { text.value = [words, text.value].filter((t) => t.trim()).join('\n\n'); },
    /** fresh: also bring the standard hint back, for a newly opened agent. */
    setMode(next, fresh = false) {
      if (next === mode && !fresh) return;
      mode = next;
      const [label, placeholder, words] = WORDS[next];
      setText(button, label);
      button.disabled = next === 'gone';
      setAttr(text, 'placeholder', placeholder);
      setNote(typeof words === 'function' ? words() : words);
    },
  };
}
