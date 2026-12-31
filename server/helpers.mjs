// Finds the helpers (subagents) of one session on disk and decides which ones are still working.
//   <session>/subagents/agent-<id>.jsonl + .meta.json
//   <session>/subagents/workflows/wf_*/   the same files plus journal.jsonl
import fs from 'node:fs';
import path from 'node:path';
import { Tail } from './transcript.mjs';

const MINUTE = 60_000;
export const HELPER_LINGER = 90_000; // a finished helper stays visible this long
export const MANAGER_LINGER = 10 * MINUTE; // and its session counts as a manager this long
const MAX_HELPERS = 40;

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const statOf = (file) => { try { return fs.statSync(file); } catch { return null; } };

export class Helpers {
  #dirs = new Map(); // folder -> { mtimeMs, journalAt } so an unchanged folder is not listed again
  #all = new Map(); // agentId -> helper, without the ones that ended long ago
  #old = new Set(); // meta files of helpers that ended long ago
  lastEndAt = 0;

  /** root is the transcript path without .jsonl */
  constructor(root) {
    this.folder = path.join(root, 'subagents');
  }

  /** Look at the disk again. facts: { alive, busy, waiting(agentId) } of the session. Returns nothing; read visible() after it. */
  update(now, facts) {
    this.#scan(this.folder, now, false);
    for (const dir of this.#workflowDirs()) this.#scan(dir, now, true);
    for (const h of this.#all.values()) this.#refresh(h, now, facts);
  }

  /** Helpers to show, oldest first: the ones at work plus the ones that just ended. */
  visible(now) {
    const list = [...this.#all.values()].filter((h) => !h.endedAt || now - h.endedAt < HELPER_LINGER);
    if (list.length <= MAX_HELPERS) return list;
    return list.sort((a, b) => (a.endedAt ? 1 : 0) - (b.endedAt ? 1 : 0) || b.startedAt - a.startedAt).slice(0, MAX_HELPERS)
      .sort((a, b) => a.startedAt - b.startedAt);
  }

  get(agentId) { return this.#all.get(agentId); }

  /** A file changed. An old helper that writes again was picked up for more work, so look at it afresh. */
  wake(file) {
    const metaFile = file.replace(/\.jsonl$/, '.meta.json');
    if (this.#old.delete(metaFile)) this.#dirs.delete(path.dirname(file));
  }

  #workflowDirs() {
    const parent = path.join(this.folder, 'workflows');
    const stat = statOf(parent);
    if (!stat) return [];
    const known = this.#dirs.get(parent);
    if (known?.mtimeMs === stat.mtimeMs) return known.list;
    const list = fs.readdirSync(parent).filter((n) => n.startsWith('wf_')).map((n) => path.join(parent, n));
    this.#dirs.set(parent, { mtimeMs: stat.mtimeMs, list });
    return list;
  }

  #scan(dir, now, isWorkflow) {
    const stat = statOf(dir);
    if (!stat) return;
    const known = this.#dirs.get(dir) ?? { mtimeMs: 0, journalAt: 0 };
    this.#dirs.set(dir, known);
    if (known.mtimeMs !== stat.mtimeMs) {
      known.mtimeMs = stat.mtimeMs;
      for (const name of fs.readdirSync(dir)) {
        const id = /^agent-([\w-]+)\.meta\.json$/.exec(name)?.[1];
        if (id && !this.#all.has(id) && !this.#old.has(path.join(dir, name))) this.#adopt(dir, id, now);
      }
    }
    if (isWorkflow) this.#readJournal(path.join(dir, 'journal.jsonl'), known);
  }

  #adopt(dir, id, now) {
    const file = path.join(dir, `agent-${id}.jsonl`);
    const metaFile = path.join(dir, `agent-${id}.meta.json`);
    const stat = statOf(file);
    if (!stat) { this.#dirs.get(dir).mtimeMs = 0; return; } // the meta file comes first: look again next time
    if (now - stat.mtimeMs > MANAGER_LINGER) { this.#old.add(metaFile); return; }
    this.#all.set(id, {
      id, file, metaFile, metaAt: 0, meta: {}, tail: new Tail(file, { startBytes: 1 << 18 }),
      startedAt: stat.birthtimeMs, writtenAt: stat.mtimeMs, heldAt: 0, endedAt: 0, failed: false, journalEnd: null,
    });
  }

  /** Workflow runs note every start and end in one journal: {type: 'started' | 'result' | 'failed', agentId}. */
  #readJournal(file, known) {
    const stat = statOf(file);
    if (!stat || stat.size === known.journalAt) return;
    known.journalAt = stat.size;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const type = /^\{"type":"(started|result|failed)"/.exec(line)?.[1];
      if (!type) continue;
      const helper = this.#all.get(/"agentId":"([\w-]+)"/.exec(line)?.[1]);
      if (helper) helper.journalEnd = type === 'started' ? null : type;
    }
  }

  #refresh(h, now, { alive, busy, waiting }) {
    const stat = statOf(h.file);
    if (stat) h.writtenAt = stat.mtimeMs;
    const meta = statOf(h.metaFile);
    if (meta && meta.mtimeMs !== h.metaAt) {
      h.meta = readJson(h.metaFile) ?? h.meta;
      h.metaAt = meta.mtimeMs;
    }
    h.tail.read();
    const c = h.tail.conversation;
    if (waiting(h.id)) h.heldAt = now; // it writes nothing while it waits for the person, and that can take all night
    const quiet = now - Math.max(h.writtenAt, h.heldAt);

    h.failed = h.journalEnd === 'failed';
    // A long command writes nothing for minutes, so an open call gets more patience than silence.
    const patience = busy ? 20 * MINUTE : c.open.size ? 12 * MINUTE : 4 * MINUTE;
    const finished = h.meta.finished && h.writtenAt < h.metaAt + 10_000; // writing on after that means it got more work
    const ended = h.journalEnd || finished
      || (c.finished && quiet > 20_000)
      || (!alive && quiet > MINUTE)
      || quiet > patience;
    if (!ended) { h.endedAt = 0; return; }
    if (!h.endedAt) h.endedAt = Math.min(now, h.writtenAt);
    this.lastEndAt = Math.max(this.lastEndAt, h.endedAt);
    if (now - h.endedAt > MANAGER_LINGER) { this.#all.delete(h.id); this.#old.add(h.metaFile); }
  }
}
