// What Claude is writing right now, for whoever looks at that laptop. The line (line.mjs) brings it in small pieces.
// Only the current step of a chat and of each of its helpers is kept, and only while someone looks at one of them.
import { EventEmitter } from 'node:events';
import { toolLine } from './describe.mjs';
import { QUIET } from './transcript.mjs';

const KINDS = new Set(['text', 'thinking', 'tool']);
// What one step may hold. Of a text the newest part is kept, of a tool's input the beginning, which names the file.
const MAX_BLOCKS = 100;
const MAX_TEXT = 60_000;
const MAX_INPUT = 20_000;
const STUCK = 8e6; // bytes a tab left unread

const sessionOf = (agentId) => /^sub:([^:]+):/.exec(agentId)?.[1] ?? agentId;

/**
 * The fields of a JSON object of which only the beginning has arrived. A value counts once it is complete: half a path
 * would name the wrong file. It stops at the first list or object, because what a line needs comes before those.
 */
export function readBeginning(json) {
  const fields = {};
  const field = /\s*[{,]\s*("[^"\\]*(?:\\.[^"\\]*)*")\s*:\s*("[^"\\]*(?:\\.[^"\\]*)*"|(?:-?\d[\d.eE+-]*|true|false|null)(?=\s*[,}]))/y;
  try {
    for (let m; (m = field.exec(json));) fields[JSON.parse(m[1])] = JSON.parse(m[2]);
  } catch { /* not JSON after all: what was read so far is still good */ }
  return fields;
}

/** Event: 'watched' (session id) when someone starts or stops looking. */
export class Live extends EventEmitter {
  #steps = new Map(); // agent id -> { step, blocks: Map(i -> block) }
  #viewers = new Map(); // agent id -> Set of open responses

  /** Does anyone look at this session or at one of its helpers? */
  isWatched(sessionId) { return [...this.#viewers.keys()].some((id) => sessionOf(id) === sessionId); }

  /** Keeps an answer to GET /api/agents/:id/live open. Its headers are already written. */
  watch(agentId, res) {
    const viewers = this.#viewers.get(agentId) ?? new Set();
    this.#viewers.set(agentId, viewers.add(res));
    res.on('close', () => {
      viewers.delete(res);
      if (!viewers.size && this.#viewers.get(agentId) === viewers) this.#viewers.delete(agentId);
      if (!this.isWatched(sessionOf(agentId))) this.forget(sessionOf(agentId));
      this.emit('watched', sessionOf(agentId));
    });
    if (this.#steps.has(agentId)) res.write(this.#event(agentId, false));
    this.emit('watched', sessionOf(agentId));
  }

  /** New pieces of a step: only what was added since the last ones. */
  add(agentId, { step, parts, over }) {
    if (typeof step !== 'string' || !Array.isArray(parts) || !this.isWatched(sessionOf(agentId))) return;
    if (this.#steps.get(agentId)?.step !== step) this.#steps.set(agentId, { step, blocks: new Map() });
    const { blocks } = this.#steps.get(agentId);
    for (const part of parts) {
      if (!Number.isInteger(part?.i) || !KINDS.has(part.kind) || typeof part.text !== 'string') continue;
      if (QUIET.has(part.tool)) continue; // the conversation does not show these either
      if (!blocks.has(part.i) && blocks.size >= MAX_BLOCKS) continue;
      const block = blocks.get(part.i) ?? { i: part.i, kind: part.kind, text: '' };
      const text = block.text + part.text;
      if (part.kind === 'tool') {
        block.tool = String(part.tool ?? block.tool ?? 'tool').slice(0, 200);
        block.text = text.slice(0, MAX_INPUT);
        block.line = toolLine(block.tool, readBeginning(block.text));
      } else block.text = text.slice(-MAX_TEXT);
      blocks.set(part.i, block);
    }
    if (blocks.size) this.#send(agentId, !!over);
    if (over) this.#steps.delete(agentId);
  }

  /** The line is gone, so nothing more comes. What is on the screens is all there will be. */
  finish(sessionId) {
    for (const id of this.#steps.keys()) if (sessionOf(id) === sessionId) this.#send(id, true);
    this.forget(sessionId);
  }

  forget(sessionId) {
    for (const id of this.#steps.keys()) if (sessionOf(id) === sessionId) this.#steps.delete(id);
  }

  ping() { for (const res of this.#all()) res.write(': ping\n\n'); }
  stop() { for (const res of this.#all()) res.end(); }

  #all() { return [...this.#viewers.values()].flatMap((viewers) => [...viewers]); }

  #event(agentId, over) {
    const { step, blocks } = this.#steps.get(agentId);
    return `event: live\ndata: ${JSON.stringify({ step, blocks: [...blocks.values()].sort((a, b) => a.i - b.i), over })}\n\n`;
  }

  #send(agentId, over) {
    const viewers = this.#viewers.get(agentId);
    if (!viewers) return;
    const text = this.#event(agentId, over);
    for (const res of viewers) {
      if (res.writableLength > STUCK) res.destroy();
      else res.write(text);
    }
  }
}
