// What an agent needs from you: a question, a permission, a plan or the question at the end of its turn.
import { onlyInClaude } from '../connected.js';
import { el, setAttr, setText, showHidden } from '../hud.js';
import { toolTitle } from './steps.js';
import { isAnswered, notSent, renderMarkdown } from './text.js';

const KIND_TITLE = {
  question: 'has a question for you',
  permission: 'asks for permission',
  plan: 'has a plan for you to approve',
  ask: 'has finished and asks you something',
};
const NEXT = {
  live: 'The agent goes on in a moment.',
  queued: 'The agent is busy. It reads this as soon as it is done.',
  wake: 'The agent wakes up and goes on in a moment.',
  open: 'It goes in by itself as soon as this chat is open in Claude.',
};
const TOO_EARLY_MS = 700; // longer than a double click
const STAYS_MS = 4000; // how long "Allowed" can be read. The agent's own files need a moment to say the same.
let uid = 0;

/** Allow and Approve ignore the Enter key, so a stray Enter can never say yes. Space and click work. */
function yesButton(text, onclick) {
  const note = el('span', { class: 'yes-note', id: `yes-${++uid}`, text: 'Press Space, not Enter' });
  const button = el('button', { class: 'choice-button yes', type: 'button', text, onclick, 'aria-describedby': note.id });
  button.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  return el('span', { class: 'yes-wrap' }, button, note);
}

/**
 * Everything about one pending request. The node keeps its state, so leaving and coming back loses nothing.
 * onLost(message): it did not go out, and the form is not on the page any more to say so.
 */
export function createAnswer({ agent, pending, api, openInClaude, onLost }) {
  const foot = el('p', { class: 'answer-foot', role: 'status' });
  const fields = el('fieldset');
  const headline = el('strong', { text: 'Needs you' });
  const subline = el('span', { text: `This agent ${KIND_TITLE[pending.kind]}` });
  const node = el('section', { class: `answer ${pending.kind}`, tabindex: -1, 'aria-label': 'What the agent needs from you' },
    el('header', { class: 'answer-head', role: 'status' }, headline, subline), fields, foot);
  let shownAt = 0;
  let mineUntil = 0; // until then the answer is ours: on its way, or just sent
  let outcome = ''; // 'sent', or 'late' when somebody was quicker

  const setFoot = (state, text) => {
    setAttr(foot, 'data-state', state);
    setAttr(foot, 'role', state === 'failed' ? 'alert' : 'status');
    setText(foot, text);
  };
  /** Folds the form away and turns the bar from amber to green. */
  const finish = (how, head, sub, said, from) => {
    outcome = how;
    mineUntil = performance.now() + STAYS_MS;
    node.classList.add('is-over');
    setText(headline, head);
    setText(subline, sub);
    setFoot('sent', said);
    if (node.contains(from)) node.closest('dialog')?.focus();
  };
  /** done: what happened, in two words. said: your own answer, to read back while the agent picks it up. */
  async function submit(body, done, said = '') {
    // The second half of a double click must not answer the request that just took this place.
    if (fields.disabled || performance.now() - shownAt < TOO_EARLY_MS) return;
    const from = document.activeElement;
    fields.disabled = true;
    mineUntil = Infinity;
    setFoot('sending', 'Sending');
    try {
      const { delivery } = await api.answer(agent.id, { pendingId: pending.id, ...body });
      finish('sent', done, NEXT[delivery] ?? NEXT.live, said, from);
      if (delivery === 'open') openInClaude();
    } catch (e) {
      if (isAnswered(e)) { finish('late', 'Already answered', 'It was answered somewhere else first.', '', from); return; }
      mineUntil = 0;
      fields.disabled = false;
      setFoot('failed', notSent(e));
      if (!node.isConnected) onLost(notSent(e));
      else if (node.contains(from)) from.focus();
    }
  }

  const openButton = () => el('button', { class: 'choice-button', type: 'button', text: 'Open in Claude', onclick: openInClaude });
  const build = { question, permission, plan, ask }[pending.kind];
  build();
  if (!pending.answerable) {
    // Shown for reading only: no control may look as if it worked here.
    for (const control of fields.querySelectorAll('[data-control]')) control.remove();
    for (const input of fields.querySelectorAll('input, textarea, button')) input.disabled = true;
    node.classList.add('read-only');
    fields.append(el('div', { class: 'answer-actions' }, el('p', { class: 'answer-note', text: onlyInClaude('This one') }), openButton()));
  }

  function question() {
    const scroll = el('div', { class: 'answer-scroll' });
    const form = el('form', {}, scroll);
    const count = el('span', { class: 'answer-note' });
    const send = el('button', { class: 'choice-button main', type: 'submit', text: 'Send answer', disabled: true });
    const readers = pending.questions.map((q) => {
      const type = q.multiSelect ? 'checkbox' : 'radio';
      const name = `q${++uid}`;
      const card = (value, ...content) => {
        const input = el('input', { type, name, value });
        return { input, node: el('label', { class: 'option' }, input, el('span', { class: 'option-text' }, ...content)) };
      };
      const cards = q.options.map((o) => card(o.label, el('b', { text: o.label }), o.description ? el('small', { text: o.description }) : null));
      const text = el('input', { type: 'text', class: 'option-other', placeholder: 'Write your own answer', 'aria-label': `Your own answer to: ${q.question}` });
      const other = card('', text);
      other.node.classList.add('own');
      other.input.setAttribute('aria-label', 'Your own answer');
      text.addEventListener('input', () => { other.input.checked = !!text.value.trim(); });
      other.input.addEventListener('change', () => { if (other.input.checked) text.focus(); });
      if (!pending.answerable) other.node.setAttribute('data-control', '');
      const titleId = `${name}-title`;
      scroll.append(el('div', { class: 'question', role: q.multiSelect ? 'group' : 'radiogroup', 'aria-labelledby': titleId },
        el('p', { class: 'question-title', id: titleId }, el('span', { text: q.question }), el('small', { text: q.multiSelect ? 'Choose any' : 'Choose one' })),
        el('div', { class: 'options', 'data-count': cards.length }, ...cards.map((c) => c.node), other.node)));
      return () => {
        const picked = cards.filter((c) => c.input.checked).map((c) => c.input.value);
        if (other.input.checked && text.value.trim()) picked.push(text.value.trim());
        return [q.question, picked, q.multiSelect];
      };
    });
    const check = () => {
      const open = readers.filter((read) => !read()[1].length).length;
      send.disabled = open > 0;
      const n = readers.length;
      setText(count, n > 1 ? `${n - open} of ${n} answered` : '');
    };
    form.addEventListener('input', check);
    form.addEventListener('change', check);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const answers = Object.fromEntries(readers.map((read) => read()).map(([q, picked, multi]) => [q, multi ? picked : picked[0]]));
      submit({ answers }, 'Answer sent', Object.values(answers).flat().join(', '));
    });
    form.append(el('div', { class: 'answer-actions', 'data-control': '' }, count, send));
    check();
    fields.append(form);
  }

  function permission() {
    const detail = showHidden(pending.detail ?? '');
    const lines = detail.split('\n').length;
    const heading = pending.cut
      ? 'This is only the first part, the rest is too long to show. You can deny it here. To allow it, open Claude.'
      : `Exactly what it will do${lines > 1 ? `, ${lines} lines` : ''}`;
    const reason = el('input', { type: 'text', class: 'field', placeholder: 'If you deny, you can say why', 'aria-label': 'Reason for denying, optional' });
    fields.append(
      el('div', { class: 'answer-scroll' },
        el('p', { class: 'answer-title' }, el('code', { text: toolTitle(pending.tool) || 'Tool' }), el('span', { text: pending.summary || 'Wants to run this' })),
        ...(detail ? [el('p', { class: 'answer-note', text: heading }), el('pre', { class: 'answer-detail', tabindex: 0, text: detail })] : [])),
      el('div', { class: 'answer-actions', 'data-control': '' },
        reason,
        el('button', { class: 'choice-button no', type: 'button', text: 'Deny', onclick: () => { const message = reason.value.trim(); submit({ decision: 'deny', ...(message && { message }) }, 'Denied', message); } }),
        pending.cut ? openButton() : yesButton('Allow', () => submit({ decision: 'allow' }, 'Allowed', pending.summary))),
    );
  }

  function plan() {
    const text = el('textarea', { class: 'field', rows: 1, placeholder: 'What should change?', 'aria-label': 'What should change in the plan' });
    fields.append(
      el('div', { class: 'answer-scroll', tabindex: 0, role: 'region', 'aria-label': 'The plan' },
        pending.cut ? el('p', { class: 'answer-note', text: 'This is only the first part, the rest is too long to show. To approve it, open Claude.' }) : null,
        renderMarkdown(pending.plan)),
      el('div', { class: 'answer-actions', 'data-control': '' },
        text,
        el('button', {
          class: 'choice-button no', type: 'button', text: 'Ask for changes',
          onclick: () => {
            const message = text.value.trim();
            if (message) { submit({ decision: 'deny', message }, 'Changes sent', message); return; }
            setFoot('failed', 'Write what should change first.');
            text.focus();
          },
        }),
        pending.cut ? openButton() : yesButton('Approve', () => submit({ decision: 'allow' }, 'Plan approved'))),
    );
  }

  function ask() {
    const text = el('input', { type: 'text', class: 'field', placeholder: 'Or write your own answer', 'aria-label': 'Your own answer' });
    const reply = (message) => submit({ message }, 'Answer sent'); // it goes out like a message, so the conversation shows it
    fields.append(
      el('div', { class: 'answer-scroll' }, renderMarkdown(pending.ask)),
      el('div', { class: 'ask-actions' }, ...(pending.actions ?? []).map((label) => el('button', { class: 'choice-button', type: 'button', text: label, onclick: () => reply(label) }))),
      el('form', { class: 'answer-actions', 'data-control': '', onsubmit: (e) => { e.preventDefault(); if (text.value.trim()) reply(text.value.trim()); } },
        text, el('button', { class: 'choice-button main', type: 'submit', text: 'Send answer' })),
    );
  }

  const inputs = [...fields.querySelectorAll('input, textarea')];
  const isTick = (input) => input.type === 'radio' || input.type === 'checkbox';
  return {
    node, id: pending.id, answerable: pending.answerable,
    get isSent() { return outcome === 'sent'; },
    get isOver() { return outcome !== ''; },
    get isMine() { return performance.now() < mineUntil; },
    /** Call it when the form takes its place on the page. */
    shown() { shownAt = performance.now(); },
    /** What you typed and did not send. */
    get typed() { return this.isSent ? '' : inputs.filter((i) => !isTick(i)).map((i) => i.value.trim()).filter(Boolean).join('\n'); },
    /** Everything typed and ticked, in the order of the form. fill() puts it back. */
    get values() { return inputs.map((i) => (isTick(i) ? i.checked : i.value)); },
    fill(values) {
      inputs.forEach((input, i) => { if (isTick(input)) input.checked = values[i]; else input.value = values[i]; });
      fields.querySelector('form')?.dispatchEvent(new Event('change'));
    },
  };
}
