// Reads Claude Code transcripts (JSON lines, often 60 MB and more) without ever loading one whole:
// a Tail follows the end of a file, readPage walks backwards for older messages.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { clip, oneLine, toolDetail, toolLine } from './describe.mjs';

const CHUNK = 1 << 19;
const NEWLINE = 10;
const LONG_TEXT = 30_000;
const LONG_LINE = 1 << 17;
const SHORT_THOUGHT = 600; // characters. These are notes about what goes on. Longer ones are Claude thinking aloud

// All reading here is synchronous, so one buffer serves every file. Only a line longer than it needs its own.
const shared = Buffer.allocUnsafeSlow(CHUNK);
function readRange(fd, from, length) {
  const buf = length <= shared.length ? shared : Buffer.allocUnsafeSlow(length);
  fs.readSync(fd, buf, 0, length, from);
  return buf.subarray(0, length);
}

// Most lines are bookkeeping, and some are hundreds of KB. The first bytes tell which ones are worth decoding.
const KEEP = new Set(['assistant', 'user', 'system', 'call-started']);
function worthReading(buf, start, end) {
  if (end - start < 2) return false;
  const head = buf.latin1Slice(start, Math.min(end, start + 400));
  const type = /^\{"type":"([^"]+)"/.exec(head)?.[1];
  if (type) return KEEP.has(type);
  return !head.includes('"attachment":{') || head.includes('"attachment":{"type":"queued_command"');
}

/**
 * Tool results with pictures run to megabytes, and all we want from them is which call ended and how.
 * Quotes inside the content are escaped, so the first plain key is the record's own.
 */
function longResult(buf, start, end) {
  const head = buf.latin1Slice(start, start + 1000);
  const id = /"type":"user","message":\{"role":"user","content":\[\{(?:"type":"tool_result",)?"tool_use_id":"([\w-]+)"/.exec(head)?.[1];
  const time = id ? buf.indexOf('"timestamp":"', start) : -1;
  if (time < 0 || time >= end) return null;
  const error = buf.indexOf('"is_error":true', start);
  return {
    type: 'user', timestamp: buf.latin1Slice(time + 13, time + 37),
    message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: error > 0 && error < time, content: '(A long result or a picture. Open it in Claude to see it.)' }] },
  };
}

function parseLine(buf, start, end) {
  try {
    return (end - start > LONG_LINE && longResult(buf, start, end)) || JSON.parse(buf.toString('utf8', start, end));
  } catch { return null; } // a damaged line: skip it
}

/** Calls onRecord(record, byteOffset) for every complete line in buf[from, to). Returns where the last complete line ends. */
function eachRecord(buf, from, to, base, onRecord) {
  let start = from;
  for (;;) {
    const end = buf.indexOf(NEWLINE, start);
    if (end < 0 || end >= to) return start;
    if (worthReading(buf, start, end)) {
      const record = parseLine(buf, start, end);
      if (record) onRecord(record, base + start);
    }
    start = end + 1;
  }
}

// --- from records to items -----------------------------------------------------------------------

const blocksOf = (message) => (Array.isArray(message?.content) ? message.content : [{ type: 'text', text: String(message?.content ?? '') }]);
const textOf = (blocks) => blocks.map((b) => (b.type === 'text' ? b.text : b.type === 'image' ? '[picture]' : '')).filter(Boolean).join('\n').trim();
const BY_MACHINE = new Set(['sdk', 'host_synthetic', 'peer', 'task_notification']);

// How a message from the office reads when a hook or another chat brings it (outbox.mjs writes it). Claude Code puts such
// a text in a tag of its own, and only there does it count: a prompt may quote the line.
export const FROM_OFFICE = 'The user wrote this from the office page:\n\n';
const BROUGHT = new RegExp(`<(system-reminder|cross-session-message)\\b[^>]*>(?:(?!</\\1>)[\\s\\S])*?${FROM_OFFICE}([\\s\\S]*?)\\s*</\\1>`);
const broughtFromOffice = (text) => (text.includes(FROM_OFFICE) && BROUGHT.exec(text)?.[2].trim()) || null;

/**
 * What a prompt-like text says, and who said it. Claude Code wraps extra context around what was typed.
 * Returns { kind: 'you' | 'note', text } or null when there is nothing to show.
 */
function readPrompt(raw, { origin, turnOrigin, sidechain, summary }) {
  if (summary) return { kind: 'note', text: 'Earlier messages were summarized to make room.' };
  const text = raw.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();
  if (!text) return null;
  if (text.startsWith('<task-notification>')) {
    const said = /<summary>([\s\S]*?)<\/summary>/.exec(text)?.[1];
    return said ? { kind: 'note', text: clip(said.trim(), 400) } : null;
  }
  if (text.startsWith('[Request interrupted')) return { kind: 'note', text: 'You stopped this turn.' };
  if (/^<(local-command|artifact-content|agent-message)/.test(text)) return null;
  const command = /^<command-(?:name|message)>/.test(text) && /<command-name>([\s\S]*?)<\/command-name>/.exec(text)?.[1];
  if (command) return { kind: 'you', text: `${command} ${/<command-args>([\s\S]*?)<\/command-args>/.exec(text)?.[1] ?? ''}`.trim() };
  const shell = /^<bash-input>([\s\S]*?)<\/bash-input>/.exec(text)?.[1];
  if (shell) return { kind: 'you', text: `! ${shell}` };
  // asUser: the line submitted what the person typed in the office.
  const byPerson = !sidechain && (origin ? origin.kind === 'human' || origin.asUser === true : !BY_MACHINE.has(turnOrigin));
  return { kind: byPerson ? 'you' : 'note', text: clip(text, LONG_TEXT) };
}

// Calls that only move the app's own furniture. They would drown the real work in the item list.
export const QUIET = new Set(['mcp__ccd_turn__update_plan', 'mcp__ccd_turn__wrap_up', 'TodoWrite', 'ToolSearch', 'AskUserQuestion']);

/**
 * One record as { items, calls, results, startsTurn }.
 * calls are tool uses that began, results are tool uses that ended.
 */
export function readRecord(record, offset) {
  const out = { items: [], calls: [], results: [], startsTurn: false };
  const at = Date.parse(record.timestamp) || 0;
  let n = 0;
  const item = (kind, text, more) => out.items.push({ id: `${offset}.${n++}`, at, kind, text, ...more });

  if (record.type === 'assistant') {
    for (const block of blocksOf(record.message)) {
      if (block.type === 'text' && block.text.trim()) item('agent', clip(block.text.trim(), LONG_TEXT));
      if (block.type === 'thinking' && block.thinking?.trim() && block.thinking.length < SHORT_THOUGHT) item('thought', block.thinking.trim());
      if (block.type !== 'tool_use') continue;
      out.calls.push({ id: block.id, name: block.name, input: block.input, at });
      if (block.name === 'AskUserQuestion') {
        for (const q of block.input?.questions ?? []) item('agent', clip(String(q.question ?? ''), LONG_TEXT));
      } else if (block.name === 'mcp__ccd_turn__wrap_up' && block.input?.ask) {
        item('agent', clip(String(block.input.ask), LONG_TEXT));
      }
      if (!QUIET.has(block.name)) {
        item('tool', toolLine(block.name, block.input), { tool: block.name, ok: null, detail: toolDetail(block.input), callId: block.id });
      }
    }
  } else if (record.type === 'call-started') {
    out.calls.push({ id: record.toolUseId, name: record.name, input: record.input, at });
  } else if (record.type === 'attachment' && record.attachment?.type === 'queued_command') {
    // Typed while the agent was busy, so it never becomes a normal user record.
    const { prompt, origin } = record.attachment;
    const text = textOf(blocksOf({ content: prompt }));
    const brought = broughtFromOffice(text);
    const said = brought ? { kind: 'you', text: brought } : readPrompt(text, { origin, sidechain: record.isSidechain });
    if (said) item(said.kind, said.text);
  } else if (record.type === 'user') {
    const blocks = blocksOf(record.message);
    const results = blocks.filter((b) => b.type === 'tool_result');
    for (const r of results) out.results.push({ id: r.tool_use_id, ok: !r.is_error, text: clip(textOf(blocksOf(r)), 2500) });
    const answers = record.toolUseResult?.answers;
    if (answers && typeof answers === 'object') {
      item('you', clip(Object.values(answers).flat().join('\n'), LONG_TEXT));
    }
    const text = results.length ? '' : textOf(blocks);
    const brought = broughtFromOffice(text); // often in a meta record, which is skipped otherwise
    if (brought) {
      item('you', brought);
      out.startsTurn = true;
    }
    if (!results.length && !record.isMeta && !(brought && record.origin?.kind !== 'human')) {
      const said = readPrompt(text, {
        origin: record.origin, turnOrigin: record.turnOrigin, sidechain: record.isSidechain, summary: record.isCompactSummary,
      });
      if (said) item(said.kind, said.text);
      out.interrupted = said?.text === 'You stopped this turn.';
      out.startsTurn ||= !!said && !out.interrupted && !record.isCompactSummary;
    }
  }
  return out;
}

const MAX_LOOK_BACK = 96 << 20;
const publicItem = ({ callId, ...item }) => item;

/** A page of items, oldest first, ending just before the item id `before` (or at the end of the file). */
export function readPage(file, { limit, before }) {
  const [cut, cutBlock] = before ? before.split('.').map(Number) : [Infinity, 0];
  const fd = fs.openSync(file, 'r');
  try {
    const { size } = fs.fstatSync(fd);
    const pages = []; // newest chunk first
    const results = new Map();
    let count = 0;
    let window = CHUNK;
    const from = Math.min(size, cut + (1 << 21)); // a little past the cut, because the result of a call comes after it
    let hi = from; // everything from here on was read
    while (hi > 0 && count <= limit && from - hi < MAX_LOOK_BACK) {
      const lo = Math.max(0, hi - window);
      const buf = readRange(fd, lo, hi - lo);
      const first = lo === 0 ? 0 : buf.indexOf(NEWLINE) + 1;
      if (lo > 0 && (first === 0 || first === buf.length)) { window *= 2; continue; } // one line is longer than the window
      const items = [];
      eachRecord(buf, first, buf.length, lo, (record, offset) => {
        const r = readRecord(record, offset);
        for (const x of r.results) results.set(x.id, x);
        for (const x of r.items) {
          const [o, b] = x.id.split('.').map(Number);
          if (o < cut || (o === cut && b < cutBlock)) items.push(x);
        }
      });
      pages.push(items);
      count += items.length;
      hi = lo + first; // the line that was cut in half is read again with the next chunk
      window = CHUNK;
    }
    const all = pages.reverse().flat();
    const page = all.slice(-limit).map((x) => {
      const result = x.callId && results.get(x.callId);
      if (result) { x.ok = result.ok; if (result.text) x.detail += `\n\nResult:\n${result.text}`; }
      return publicItem(x);
    });
    return { items: page, more: page.length > 0 && (hi > 0 || all.length > page.length) };
  } finally {
    fs.closeSync(fd);
  }
}

// --- the live picture of one conversation ---------------------------------------------------------

const PREVIEW = 8;
const SAID = 5;
const contextTokens = (u) => (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.output_tokens ?? 0);

/** Tells two calls apart that read the same on one line. */
export const inputHash = (input) => createHash('sha1').update(JSON.stringify(input) ?? '').digest('base64');

/** What the last records say: preview lines, plan, open tool calls, the closing question, errors. */
export class Conversation {
  preview = [];
  plan = [];
  planIncomplete = false; // a plan step was ticked off, but the plan itself is further up the file
  open = new Map(); // tool calls without a result yet: id -> { name, line, hash, input?, at }
  said = []; // the last things the person said, in full: { at, text }
  spokeAt = 0; // when Claude last wrote something
  lastCall = null;
  ask = null; // { id, at, question, actions } when the turn ended by asking the person something
  recap = null;
  error = null;
  finished = false; // the last thing written was a closing answer
  promptAt = 0;
  lastAt = 0;
  tokens = null;
  model = null;
  effort = null;
  branch = null;

  add(record, offset) {
    const at = Date.parse(record.timestamp) || 0;
    if (at > this.lastAt) this.lastAt = at;
    if (record.gitBranch) this.branch = record.gitBranch;
    const { items, calls, results, startsTurn, interrupted } = readRecord(record, offset);

    if (startsTurn || interrupted) {
      this.open.clear();
      this.ask = this.error = this.recap = this.lastCall = null;
      this.finished = false;
      if (startsTurn) this.promptAt = at;
    }
    for (const r of results) this.open.delete(r.id);
    for (const c of calls) this.#call(c);
    for (const i of items) {
      if (i.kind === 'note') continue;
      if (i.kind === 'you') this.said = [...this.said, { at, text: i.text }].slice(-SAID);
      this.preview.push({ kind: i.kind, text: oneLine(i.text, 160) });
      if (this.preview.length > PREVIEW) this.preview.shift();
    }
    if (record.type !== 'assistant') return;
    const m = record.message ?? {};
    this.spokeAt = at;
    this.error = record.isApiErrorMessage ? { at, text: oneLine(textOf(blocksOf(m)), 120) } : null;
    this.finished = m.stop_reason === 'end_turn';
    if (record.isApiErrorMessage) return; // its model is a placeholder and its usage is zero
    if (m.model) this.model = m.model;
    if (record.effort) this.effort = record.effort;
    if (m.usage) this.tokens = contextTokens(m.usage) || this.tokens;
  }

  #call({ id, name, input, at }) {
    if (this.open.has(id)) return; // seen as call-started, and now again in the message
    if (name === 'mcp__ccd_turn__update_plan') { this.#updatePlan(input ?? {}); return; }
    if (name === 'TodoWrite') { this.#setPlan(input?.todos); return; }
    if (name === 'mcp__ccd_turn__wrap_up') {
      this.recap = input?.recap ? oneLine(input.recap, 160) : null;
      this.ask = input?.ask ? { id, at, question: clip(String(input.ask), 2000), actions: Array.isArray(input.actions) ? input.actions : [] } : null;
      return;
    }
    // Only questions and plans need their full input later. The rest can be large file contents.
    const keep = name === 'AskUserQuestion' || name === 'ExitPlanMode';
    this.lastCall = { id, name, at, line: toolLine(name, input), hash: inputHash(input), input: keep ? input : undefined };
    this.open.set(id, this.lastCall);
  }

  #setPlan(items) {
    if (!Array.isArray(items)) return;
    this.plan = items.slice(0, 40).map((i) => ({
      text: oneLine(typeof i === 'string' ? i : i.content ?? i.text, 200),
      status: ['completed', 'in_progress'].includes(i?.status) ? i.status : 'pending',
    }));
    this.planIncomplete = false;
  }

  #updatePlan({ items, advance, done, start }) {
    if (items) { this.#setPlan(items); return; }
    if (!this.plan.length) { this.planIncomplete = true; return; }
    if (advance) {
      const now = this.plan.findIndex((p) => p.status === 'in_progress');
      if (now >= 0) this.plan[now].status = 'completed';
      const next = this.plan.find((p) => p.status === 'pending');
      if (next) next.status = 'in_progress';
    }
    // Steps are counted from 1.
    for (const n of Array.isArray(done) ? done : []) if (this.plan[n - 1]) this.plan[n - 1].status = 'completed';
    if (this.plan[start - 1]) this.plan[start - 1].status = 'in_progress';
  }
}

/** Follows one transcript from its end. read() is cheap when nothing changed. */
export class Tail {
  conversation = new Conversation();
  #offset = 0;
  #inode = 0;

  constructor(file, { startBytes = 1 << 20, maxStartBytes = 1 << 24 } = {}) {
    this.file = file;
    this.startBytes = startBytes;
    this.maxStartBytes = maxStartBytes;
  }

  /** Takes in whatever was added. Returns true when there was something new. */
  read() {
    let fd;
    try { fd = fs.openSync(this.file, 'r'); } catch { return false; }
    try {
      const { size, ino } = fs.fstatSync(fd);
      if (ino === this.#inode && size === this.#offset) return false;
      if (ino === this.#inode && size > this.#offset) return this.#follow(fd, size);
      this.#inode = ino; // first read, or the file was replaced or cut short
      for (let span = this.startBytes; ; span *= 4) {
        this.conversation = new Conversation();
        this.#offset = Math.max(0, size - span);
        this.#follow(fd, size, this.#offset > 0);
        const c = this.conversation;
        const enough = c.preview.length >= 4 && !c.planIncomplete;
        if (enough || span >= size || span * 4 > this.maxStartBytes) return true;
      }
    } finally {
      fs.closeSync(fd);
    }
  }

  #follow(fd, size, midLine = false) {
    let window = CHUNK;
    let got = false;
    while (this.#offset < size) {
      const length = Math.min(window, size - this.#offset);
      const buf = readRange(fd, this.#offset, length);
      let from = 0;
      if (midLine) {
        from = buf.indexOf(NEWLINE) + 1;
        if (from === 0) { this.#offset += length; continue; } // still inside the line we landed in
        midLine = false;
      }
      const end = eachRecord(buf, from, length, this.#offset, (record, offset) => { got = true; this.conversation.add(record, offset); });
      if (end === 0) {
        if (length === size - this.#offset) break; // a half-written last line: wait for the rest
        window *= 2; // one line is longer than the window
        continue;
      }
      this.#offset += end;
    }
    return got;
  }
}
