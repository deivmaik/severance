// Words for the laptop page: a small, safe part of Markdown, and how times and errors are written.
import { el } from '../hud.js';

/** Bold, inline code and links. Links become plain text with their address, so nothing here can be clicked by mistake. */
function inline(parent, text) {
  const rx = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\(([^()\s]+)\)/g;
  let at = 0;
  for (const m of text.matchAll(rx)) {
    if (m.index > at) parent.append(text.slice(at, m.index));
    if (m[1]) parent.append(el('code', { text: m[1] }));
    else if (m[2]) parent.append(el('strong', { text: m[2] }));
    else parent.append(m[3] === m[4] ? m[3] : `${m[3]} (${m[4]})`);
    at = m.index + m[0].length;
  }
  if (at < text.length) parent.append(text.slice(at));
  return parent;
}

const isRow = (line) => /^\s*\|.*\|\s*$/.test(line ?? '');
const isRule = (line) => /^\s*\|[\s:|-]*-[\s:|-]*\|\s*$/.test(line ?? '');
const cellsOf = (line) => line.trim().slice(1, -1).split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll('\\|', '|'));

/** A wide table scrolls inside its own box. */
function table(rows) {
  const right = isRule(rows[1]) ? cellsOf(rows[1]).map((rule) => /^-+:$/.test(rule)) : [];
  const line = (row, tag) => el('tr', {}, ...cellsOf(row).map((cell, i) => inline(el(tag, right[i] ? { align: 'right' } : {}), cell)));
  const head = isRule(rows[1]) ? el('thead', {}, line(rows[0], 'th')) : null;
  const body = rows.slice(head ? 2 : 0).filter((row) => !isRule(row));
  return el('div', { class: 'md-table', tabindex: 0 }, el('table', {}, head, el('tbody', {}, ...body.map((row) => line(row, 'td')))));
}

/** A small, safe part of Markdown, built from DOM nodes and textContent only. */
export function renderMarkdown(text) {
  const out = el('div', { class: 'md' });
  const lines = (text ?? '').replace(/\r/g, '').split('\n');
  let para = [];
  let list = null;
  const flush = () => {
    if (para.length) out.append(inline(el('p'), para.join('\n')));
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^\s*(```+|~~~+)/);
    if (fence) {
      const code = [];
      while (++i < lines.length && !lines[i].trim().startsWith(fence[1])) code.push(lines[i]);
      flush();
      list = null;
      out.append(el('pre', { tabindex: 0, text: code.join('\n') }));
      continue;
    }
    if (isRow(line)) {
      const rows = [line];
      while (isRow(lines[i + 1])) rows.push(lines[++i]);
      flush();
      list = null;
      out.append(table(rows));
      continue;
    }
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    const item = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (heading) {
      flush();
      list = null;
      out.append(inline(el('p', { class: 'md-heading' }), heading[1]));
    } else if (item) {
      flush();
      const ordered = /\d/.test(item[2]);
      const tag = ordered ? 'OL' : 'UL';
      if (list?.tagName !== tag) {
        list = el(tag, ordered ? { start: parseInt(item[2], 10) } : {});
        out.append(list);
      }
      const depth = Math.min(3, Math.floor(item[1].length / 2));
      list.append(inline(el('li', depth ? { 'data-depth': depth } : {}), item[3]));
    } else if (!line.trim()) {
      flush();
      if (!/^\s*([-*+]|\d+[.)])\s/.test(lines[i + 1] ?? '')) list = null;
    } else if (list && /^\s+\S/.test(line)) {
      inline(list.lastElementChild, `\n${line.trim()}`);
    } else {
      list = null;
      para.push(line);
    }
  }
  flush();
  return out;
}

/** Make `node` look like `next` and touch only what differs, which is nearly always the last bit of text. */
function patch(node, next) {
  if (node.nodeType === Node.TEXT_NODE && next.nodeType === Node.TEXT_NODE) {
    if (node.data !== next.data) node.data = next.data;
  } else if (node.cloneNode(false).isEqualNode(next.cloneNode(false))) patchFrom(node, 0, [...next.childNodes]);
  else node.replaceWith(next);
}
function patchFrom(parent, first, nodes) {
  nodes.forEach((next, i) => {
    const now = parent.childNodes[first + i];
    if (now) patch(now, next); else parent.append(next);
  });
  while (parent.childNodes.length > first + nodes.length) parent.lastChild.remove();
}

/** Where the last part that can still change begins: after a blank line, outside of code, and not inside a list. */
function settledUpTo(text, from) {
  let fence = null;
  let end = from;
  for (let at = from; ;) {
    const next = text.indexOf('\n', at) + 1;
    if (!next) return end;
    const line = text.slice(at, next);
    const mark = line.match(/^\s*(```+|~~~+)/)?.[1];
    if (fence) { if (line.trim().startsWith(fence)) fence = null; }
    else if (mark) fence = mark;
    else if (!line.trim() && /[^\s\-*+\d]/.test(text[next] ?? '')) end = next;
    at = next;
  }
}

const SEAM = 200;
/** A text that grows, as it is now. Of a very long one the server only has the newest part, and `old` still has the beginning. */
export function grown(old, next) {
  if (next.startsWith(old.slice(0, SEAM))) return next;
  const seam = old.slice(-SEAM);
  const at = next.lastIndexOf(seam);
  return at < 0 ? next : old + next.slice(at + seam.length);
}

/** Markdown that is still being written. Finished parts are left alone, so a long answer costs no more than a short one. */
export function growingMarkdown() {
  const node = el('div', { class: 'md' });
  let done = 0; // this many characters are drawn for good
  let fixed = 0; // in this many nodes
  return {
    node,
    /** isNow: more is coming. */
    set(all, isNow) {
      // Half a table row would show its pipes, and a list mark without words would first be drawn as text.
      const text = isNow ? all.replace(/(^|\n)[ \t]*(\|[^\n]*|[-*+#]+[ \t]*|\d+[.)]?[ \t]*)$/, '$1') : all;
      if (text.length < done) done = fixed = 0;
      const nodes = [...renderMarkdown(text.slice(done)).childNodes];
      patchFrom(node, fixed, nodes);
      const end = settledUpTo(text, done);
      if (end === done) return;
      fixed += nodes.length - renderMarkdown(text.slice(end)).childNodes.length;
      done = end;
    },
  };
}

export const clock = (at) => new Date(at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** How long something has lasted, from one minute up. */
export function duration(ms) {
  const min = Math.floor(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? '1 day' : `${d} days`;
}

/** Does `part` stand in `text` as whole lines? */
export const hasLines = (text, part) => `\n${text}\n`.includes(`\n${part}\n`);

// Two refusals mean that nothing went wrong. The server says them with these words, see answers.mjs and outbox.mjs.
/** Somebody was quicker with the answer: you on another screen, or in Claude. */
export const isAnswered = (e) => e.message === 'This was already answered.';
/** A message cannot be taken back, because it has arrived. */
export const isRead = (e) => e.message === 'This message is no longer waiting.' || e.message === 'Claude already has this message.';

/** Why something did not go out. After a timeout nobody knows, so that one does not claim it was not sent. */
export const notSent = (e) => (e.unsure ? e.message : `Not sent. ${e.message.replace(/^Not sent\. /, '')}`);
