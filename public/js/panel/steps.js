// Tool calls and thoughts: one line each that opens, and the block that keeps neighbors together.
import { el, setAttr, setText } from '../hud.js';

const SHOWN = 3; // a longer run of steps shows its last three until you ask for the rest

/** A line you can open. draw() returns what goes below it. */
export function openable(className, line, draw) {
  const button = el('button', { class: 'tool-line', type: 'button', 'aria-expanded': 'false' }, ...line);
  const root = el('div', { class: className }, button);
  button.addEventListener('click', (e) => {
    const open = button.getAttribute('aria-expanded') !== 'true';
    setAttr(button, 'aria-expanded', String(open));
    if (!open) { button.nextSibling.remove(); return; }
    root.append(draw());
    // The last step would open below the edge. Only for your own click: press() must not move what you are reading.
    if (e.isTrusted) root.scrollIntoView({ block: 'nearest' });
  });
  return root;
}
export const isOpened = (node) => !!node.querySelector('.tool-line[aria-expanded="true"]');
export const press = (node) => node.querySelector('.tool-line').click();

/** A small sign that something is still going on. */
export const runningSign = (words = 'running') => el('span', { class: 'running' }, el('span', { class: 'sr', text: words }));

/** 'mcp__Claude_Browser__browser_batch' -> 'browser batch'. Built-in tools keep their name. */
const shortName = (tool) => /^mcp__.+?__(.+)$/.exec(tool ?? '')?.[1].replace(/[_-]+/g, ' ') ?? (tool || 'Tool');

/** The same for a request, where it matters whose tool it is: 'browser batch in Claude Browser'. Some connectors only have a number. */
export function toolTitle(tool) {
  const owner = /^mcp__(?:plugin_)?(.+?)__/.exec(tool ?? '')?.[1];
  const name = tool && shortName(tool);
  return owner && !/^[0-9a-f-]{36}$/.test(owner) ? `${name} in ${owner.replace(/[_-]+/g, ' ')}` : name;
}

/** ok: null means no result yet. Whether that is still true is up to the log: see .busy in panel.css. */
export function toolNode(item) {
  return openable(`tool${item.ok === false ? ' bad' : item.ok == null ? ' unfinished' : ''}`, [
    el('span', { class: 'tool-name', text: shortName(item.tool), title: item.tool }),
    el('span', { class: 'tool-text', text: item.text }),
    item.ok === false ? el('span', { class: 'tool-bad', text: 'failed' }) : item.ok == null ? runningSign() : null,
  ], () => el('pre', { tabindex: 0, text: item.detail || item.text }));
}

/** Neighboring steps share one block. */
function runNode() {
  const all = el('button', { class: 'run-more', type: 'button', onclick: () => run.classList.add('all') });
  const run = el('div', { class: 'run' }, all);
  return run;
}
const isRun = (node) => !!node?.classList.contains('run');
function countRun(run) {
  const steps = [...run.children].slice(1);
  // While a step in here is open or has the focus, no more of them go: you are reading here.
  const isRead = run.querySelector('.tool-line:is([aria-expanded="true"], :focus)');
  const hidden = isRead ? steps.findLastIndex((step) => step.classList.contains('folded')) + 1 : steps.length - SHOWN;
  const isLong = hidden > 1; // hiding a single line would not save any space
  if (isLong) setText(run.firstChild, `Show ${hidden} earlier steps`);
  run.classList.toggle('long', isLong);
  steps.forEach((step, i) => step.classList.toggle('folded', i < hidden));
}

/** Put a step at the end of `target`, next to the ones before it. */
export function addStep(target, node) {
  let run = target.lastElementChild;
  if (!isRun(run)) { run = runNode(); target.append(run); }
  run.append(node);
  countRun(run);
}

/** Take a step out again, and its block with it when nothing else is in there. */
export function removeStep(node) {
  const run = node.closest('.run');
  node.remove();
  if (run?.children.length > 1) countRun(run); else run?.remove();
}

/** `part` goes in front of `list`. Steps on both sides of the seam become one block. */
export function joinFront(list, part) {
  const last = part.lastElementChild;
  const first = list.firstElementChild;
  if (isRun(last) && isRun(first)) {
    first.firstChild.after(...[...last.children].slice(1));
    last.remove();
    countRun(first);
  }
  list.prepend(...part.children);
}
