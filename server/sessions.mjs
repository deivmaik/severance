// Watches one account's sessions and turns them into Agent objects (see CONTRACT.md).
// Everything here only reads. File events say what to look at again; a slow timer catches what they miss.
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { sessionsFolder } from './account.mjs';
import { actionLabel, departmentOf, isScratch, modelLabel, oneLine, toolLine, toRead } from './describe.mjs';
import { Helpers, MANAGER_LINGER } from './helpers.mjs';
import { readPage, Tail } from './transcript.mjs';

const MINUTE = 60_000;
const DONE_FOR = 30 * MINUTE;
const POLL = 5_000;
const SETTLE = 200; // gather a burst of writes into one look
const WAKE_TIME = 30_000; // how long a session that was just handed something counts as at work before its files say so
const RECORD = /^local_[0-9a-f-]{36}\.json$/;
const HELPER_TOOLS = new Set(['Agent', 'Task', 'Workflow', 'TaskOutput']);

/** Only what the page needs. The files also hold connector settings and prompts, which stay on disk. */
const trimRecord = (r) => ({
  sessionId: r.sessionId, cliSessionId: r.cliSessionId, title: r.title, cwd: r.cwd ?? '', originCwd: r.originCwd ?? r.cwd ?? '',
  branch: r.branch ?? null, model: r.model, effort: r.effort ?? null, isArchived: !!r.isArchived,
  lastActivityAt: r.lastActivityAt ?? 0, createdAt: r.createdAt ?? 0,
  turnOpenAt: r.turnOpenAt ?? 0, lastTurnEdgeAt: r.lastTurnEdgeAt ?? 0,
  recap: r.postTurnSummary?.status_detail || r.turnWrapUp?.description || null,
});

export function questionsOf(input) {
  return (Array.isArray(input?.questions) ? input.questions : []).map((q) => ({
    question: String(q.question ?? ''), header: String(q.header ?? ''), multiSelect: !!q.multiSelect,
    options: (Array.isArray(q.options) ? q.options : []).map((o) => ({ label: String(o.label ?? o), description: String(o.description ?? '') })),
  }));
}

const PENDING_LINE = {
  question: () => 'Has a question for you',
  plan: () => 'Has a plan for you to check',
  permission: (p) => `Needs your OK: ${toolLine(p.tool ?? 'tool', null)}`,
  ask: () => 'Is waiting for your answer',
};

/**
 * Events: 'agent' (agent), 'remove' (id), 'session' (session) after every look at a session.
 * home and now can be replaced in tests. watch: false leaves out file events and timers, so a test calls look() itself.
 */
export class Sessions extends EventEmitter {
  #sessions = new Map(); // 'local_<uuid>' -> { id, record, tail, helpers, watchers, live, turnOpen, working, wokenAt }
  #records = new Map(); // file name -> { mtimeMs, record }
  #processes = new Map(); // file name -> { mtimeMs, entry }
  #sent = new Map(); // agent id -> { agent, json }
  #timers = new Map();
  #watchers = [];
  #poll = null;
  // How answers reach a session. The answer desk replaces this; without it everything goes through the app.
  desk = { pendingFor: () => null, reachOf: () => 'app', outboxOf: () => [], hasAnswered: () => false };

  constructor({ home, account, now = Date.now, watch = true }) {
    super();
    this.home = home;
    this.now = now;
    this.watching = watch;
    this.folder = account && sessionsFolder(home, account);
    this.projects = path.join(home, '.claude', 'projects');
    this.processFolder = path.join(home, '.claude', 'sessions');
  }

  start() {
    if (!this.folder) return;
    this.look();
    if (!this.watching) return;
    this.#watchers.push(
      this.#watch(this.folder, {}, (name) => { if (!name || RECORD.test(name)) this.#soon('records', () => this.#lookAtRecords()); }),
      this.#watch(this.processFolder, {}, (name) => { if (!name || /^\d+\.json$/.test(name)) this.#soon('processes', () => this.#lookAtProcesses()); }),
    );
    this.#poll = setInterval(() => this.look(), POLL);
  }

  stop() {
    clearInterval(this.#poll);
    for (const t of this.#timers.values()) clearTimeout(t);
    for (const w of this.#watchers) w?.close();
    for (const s of this.#sessions.values()) this.#unwatch(s);
  }

  // --- what others ask ---------------------------------------------------------------------------

  agents() { return [...this.#sent.values()].map((x) => x.agent); }
  agent(id) { return this.#sent.get(id)?.agent ?? null; }
  session(id) { return this.#sessions.get(id) ?? null; }

  /** The session behind a Claude Code session id. A session can be seconds old, so look once more before saying no. */
  sessionByCliId(cliId) {
    if (!this.folder || !cliId) return null;
    const find = () => [...this.#sessions.values()].find((s) => s.record.cliSessionId === cliId) ?? null;
    const known = find();
    if (known) return known;
    this.#lookAtRecords();
    return find();
  }

  items(id, options) {
    const [, sessionId, helperId] = /^sub:(local_[^:]+):(.+)$/.exec(id) ?? [null, id, null];
    const s = this.#sessions.get(sessionId);
    const file = helperId ? s?.helpers?.get(helperId)?.file : s?.tail?.file;
    return file ? readPage(file, options) : { items: [], more: false };
  }

  /** Something outside the files changed (an answer, a connection): work the session out again. */
  touch(id) {
    const s = this.#sessions.get(id);
    if (s) this.#publish(s);
  }
  touchAll() { for (const s of this.#sessions.values()) this.#publish(s); }

  // --- looking at the disk -------------------------------------------------------------------------

  look() {
    if (!this.folder) return;
    this.#lookAtRecords({ quiet: true }); // whether a chat is at work is only known after the processes, and what waits for it depends on that
    this.#lookAtProcesses();
    for (const s of this.#sessions.values()) this.#lookAt(s);
  }

  #lookAtRecords({ quiet = false } = {}) {
    let names = [];
    try { names = fs.readdirSync(this.folder).filter((n) => RECORD.test(n)); } catch { /* no sessions yet */ }
    const present = new Set(names);
    for (const name of this.#records.keys()) if (!present.has(name)) { this.#records.delete(name); this.#drop(name.slice(0, -5)); }
    for (const name of names) {
      const file = path.join(this.folder, name);
      let mtimeMs;
      try { ({ mtimeMs } = fs.statSync(file)); } catch { continue; }
      if (this.#records.get(name)?.mtimeMs === mtimeMs) continue;
      let record;
      try { record = trimRecord(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { continue; } // half written: next time
      this.#records.set(name, { mtimeMs, record });
      this.#take(name.slice(0, -5), record, quiet);
    }
  }

  #take(id, record, quiet) {
    if (record.isArchived) { this.#drop(id); return; }
    let s = this.#sessions.get(id);
    if (!s) {
      s = { id, record, tail: null, helpers: null, watchers: [], live: null, wokenAt: 0 };
      this.#sessions.set(id, s);
    }
    if (s.record.cliSessionId !== record.cliSessionId) this.#detach(s);
    if (!s.room || s.record.originCwd !== record.originCwd) s.room = departmentOf(record.originCwd, this.home);
    s.record = record;
    if (!quiet) this.#lookAt(s);
  }

  #drop(id) {
    const s = this.#sessions.get(id);
    if (!s) return;
    this.#sessions.delete(id);
    this.#unwatch(s);
    s.gone = true;
    this.emit('session', s);
    for (const key of this.#sent.keys()) if (key === id || key.startsWith(`sub:${id}:`)) this.#retract(key);
  }

  /** ~/.claude/sessions/<pid>.json tells which sessions have a running process, and whether it is busy. */
  #lookAtProcesses() {
    let names = [];
    try { names = fs.readdirSync(this.processFolder).filter((n) => /^\d+\.json$/.test(n)); } catch { /* none running */ }
    for (const name of this.#processes.keys()) if (!names.includes(name)) this.#processes.delete(name);
    const alive = new Map();
    for (const name of names) {
      const file = path.join(this.processFolder, name);
      let known = this.#processes.get(name);
      try {
        const { mtimeMs } = fs.statSync(file);
        if (known?.mtimeMs !== mtimeMs) {
          const { sessionId, hostSessionId, status, statusUpdatedAt } = JSON.parse(fs.readFileSync(file, 'utf8'));
          known = { mtimeMs, entry: { sessionId, hostSessionId, status, statusAt: statusUpdatedAt ?? mtimeMs } };
          this.#processes.set(name, known);
        }
        process.kill(Number(name.slice(0, -5)), 0); // sends nothing, only asks whether it exists
      } catch (e) {
        if (e.code !== 'EPERM') continue;
      }
      if (!known) continue;
      for (const s of this.#sessions.values()) {
        const { entry } = known;
        if (entry.hostSessionId === s.id || entry.sessionId === s.record.cliSessionId) alive.set(s, entry);
      }
    }
    for (const s of this.#sessions.values()) {
      const live = alive.get(s) ?? null;
      const changed = s.live?.status !== live?.status || !s.live !== !live;
      s.live = live;
      if (changed) this.#soon(s.id, () => this.#lookAt(s));
    }
  }

  #findTranscript(cliId, cwd) {
    if (!/^[\w-]+$/.test(cliId ?? '')) return null;
    const usual = path.join(this.projects, cwd.replace(/[^a-zA-Z0-9]/g, '-'), `${cliId}.jsonl`);
    if (fs.existsSync(usual)) return usual;
    let dirs = [];
    try { dirs = fs.readdirSync(this.projects); } catch { /* nothing written yet */ }
    return dirs.map((d) => path.join(this.projects, d, `${cliId}.jsonl`)).find((f) => fs.existsSync(f)) ?? null;
  }

  #lookAt(s) {
    if (s.gone) return;
    const now = this.now();
    if (!s.tail) {
      const due = now - (s.searchedAt ?? 0) > MINUTE || now - s.record.lastActivityAt < MINUTE;
      const file = due ? this.#findTranscript(s.record.cliSessionId, s.record.cwd) : null;
      s.searchedAt = due ? now : s.searchedAt;
      if (file) {
        s.tail = new Tail(file);
        s.helpers = new Helpers(file.replace(/\.jsonl$/, ''));
      }
    }
    if (s.tail) {
      s.tail.read();
      this.#keepWatching(s);
      s.helpers.update(now, {
        alive: !!s.live, busy: this.#turnIsOpen(s, now) || s.live?.status === 'busy',
        waiting: (helperId) => !!this.desk.pendingFor(`sub:${s.id}:${helperId}`),
      });
    }
    this.#publish(s);
  }

  #detach(s) {
    this.#unwatch(s);
    s.tail = s.helpers = null;
    s.searchedAt = 0;
  }

  // --- file events -------------------------------------------------------------------------------

  #keepWatching(s) {
    if (!this.watching) return;
    const again = () => this.#soon(s.id, () => this.#lookAt(s));
    let inode = 0;
    try { inode = fs.statSync(s.tail.file).ino; } catch { return; }
    if (s.watchedInode !== inode) { // a watcher stays on the old file when a new one takes its place
      s.watchers[0]?.close();
      s.watchers[0] = this.#watch(s.tail.file, {}, again);
      s.watchedInode = inode;
    }
    if (!s.watchers[1] && fs.existsSync(s.helpers.folder)) {
      s.watchers[1] = this.#watch(s.helpers.folder, { recursive: true }, (name) => {
        if (name?.endsWith('.jsonl')) s.helpers?.wake(path.join(s.helpers.folder, name));
        again();
      });
    }
  }

  #unwatch(s) {
    for (const w of s.watchers) w?.close();
    s.watchers = [];
    s.watchedInode = 0;
  }

  #watch(target, options, onChange) {
    try {
      const w = fs.watch(target, options, (_, name) => onChange(name));
      w.on('error', () => w.close()); // the slow timer still covers it
      return w;
    } catch { return null; }
  }

  #soon(key, run) {
    if (this.#timers.has(key)) return;
    this.#timers.set(key, setTimeout(() => { this.#timers.delete(key); run(); }, SETTLE));
  }

  // --- from facts to agents ------------------------------------------------------------------------

  /** It was handed a message a moment ago. The record follows seconds later, or never when Claude did not start. */
  #isWaking(s, now) { return s.wokenAt > s.record.lastTurnEdgeAt - 2000 && now - s.wokenAt < WAKE_TIME; }

  #turnIsOpen(s, now) {
    const { turnOpenAt, lastTurnEdgeAt, lastActivityAt } = s.record;
    const { live } = s;
    if (turnOpenAt > s.wokenAt) s.wokenAt = 0; // here is the turn it was woken for
    if (this.#isWaking(s, now)) return true;
    if (!turnOpenAt) return live?.status === 'busy' && live.statusAt > lastTurnEdgeAt + 2000; // the record is a moment behind
    if (live) return !(live.status === 'idle' && live.statusAt > turnOpenAt + 2000);
    // No process: either it is starting, or the app quit in the middle of a turn.
    return now - Math.max(turnOpenAt, lastActivityAt, s.tail?.conversation.lastAt ?? 0) < 90_000;
  }

  /** A question the files show. The answer desk may know the same one with a live line, and then that one wins. */
  #pendingInFiles(s, c, open) {
    if (!open) {
      if (!c?.ask || this.desk.hasAnswered(s.id, c.ask.at)) return null;
      const actions = c.ask.actions.map(actionLabel).filter(Boolean);
      return { id: c.ask.id, kind: 'ask', ask: c.ask.question, actions, answerable: this.desk.reachOf(s) !== 'app', since: c.ask.at };
    }
    for (const [id, call] of c?.open ?? []) {
      const base = { id, answerable: false, since: call.at };
      if (call.name === 'AskUserQuestion') return { ...base, kind: 'question', questions: questionsOf(call.input) };
      if (call.name === 'ExitPlanMode') return { ...base, kind: 'plan', ...toRead('plan', String(call.input?.plan ?? '')) };
    }
    if (s.live?.status !== 'waiting') return null;
    // The process also waits when one of its helpers asks. That question is shown on the helper, where it can be answered.
    if (s.helpers?.visible(this.now()).some((h) => this.desk.pendingFor(`sub:${s.id}:${h.id}`))) return null;
    const call = c?.lastCall;
    return { id: `wait:${s.live.statusAt}`, kind: 'permission', tool: call?.name, summary: call?.line ?? 'Waiting for your OK', detail: '', answerable: false, since: s.live.statusAt };
  }

  #publish(s) {
    if (s.gone) return;
    const now = this.now();
    s.turnOpen = this.#turnIsOpen(s, now);
    this.emit('session', s); // the desk clears what was answered elsewhere before we ask it, and may hand over a message
    s.turnOpen = this.#turnIsOpen(s, now);
    const helpers = s.helpers?.visible(now) ?? [];
    s.working = s.turnOpen || helpers.some((h) => !h.endedAt);
    const session = this.#sessionAgent(s, helpers, now);
    this.#send(session);
    for (const h of helpers) this.#send(this.#helperAgent(s, h, session));
    const present = new Set(session.childIds);
    for (const key of this.#sent.keys()) if (key.startsWith(`sub:${s.id}:`) && !present.has(key)) this.#retract(key);
  }

  #sessionAgent(s, helpers, now) {
    const r = s.record;
    const c = s.tail?.conversation;
    const atWork = helpers.filter((h) => !h.endedAt).length;
    const pending = this.desk.pendingFor(s.id) ?? this.#pendingInFiles(s, c, s.turnOpen);
    const endedAt = Math.max(r.lastTurnEdgeAt, s.turnOpen ? 0 : c?.lastAt ?? 0);

    let status = 'idle';
    let since = endedAt || r.createdAt;
    let line = r.recap ?? c?.recap ?? 'Nothing to do right now';
    if (pending) {
      status = 'needs_you';
      since = pending.since;
      line = PENDING_LINE[pending.kind](pending);
    } else if (s.turnOpen || atWork) {
      status = 'working';
      const waking = this.#isWaking(s, now); // what the files say is still about the turn before
      since = waking ? s.wokenAt : r.turnOpenAt || (atWork ? Math.min(...helpers.filter((h) => !h.endedAt).map((h) => h.startedAt)) : endedAt);
      const waits = atWork && (!s.turnOpen || HELPER_TOOLS.has(c?.lastCall?.name));
      line = waking ? 'Reading your message' : waits ? `Waiting for ${atWork} helper${atWork > 1 ? 's' : ''}` : c?.lastCall?.line ?? 'Thinking';
    } else if (c?.error) {
      status = 'failed';
      since = c.error.at;
      line = `Stopped by an error: ${c.error.text}`;
    } else if (endedAt && now - endedAt < DONE_FOR) {
      status = 'done';
    }

    return {
      id: s.id, parentId: null, title: r.title || 'Untitled session', ...s.room,
      model: r.model ?? c?.model ?? '', modelLabel: modelLabel(r.model ?? c?.model), effort: r.effort,
      status, statusText: oneLine(line, 100), statusSince: Math.round(since),
      lastActivityAt: Math.max(r.lastActivityAt, c?.lastAt ?? 0),
      isOrchestrator: atWork > 0 || helpers.length > 0 || now - (s.helpers?.lastEndAt ?? 0) < MANAGER_LINGER,
      childIds: helpers.map((h) => `sub:${s.id}:${h.id}`),
      plan: c?.plan ?? [], preview: c?.preview ?? [], running: c?.open.size ?? 0, pending, canReply: this.desk.reachOf(s),
      branch: isScratch(r.cwd) ? null : r.branch ?? c?.branch ?? null,
      cwdName: isScratch(r.cwd) ? 'Scratch folder' : path.basename(r.cwd), tokens: c?.tokens ?? null,
      outbox: this.desk.outboxOf(s.id),
    };
  }

  #helperAgent(s, h, boss) {
    const c = h.tail.conversation;
    const id = `sub:${s.id}:${h.id}`;
    const pending = h.endedAt ? null : this.desk.pendingFor(id);
    const model = h.meta.model ?? c.model ?? boss.model;
    const status = pending ? 'needs_you' : !h.endedAt ? 'working' : h.failed ? 'failed' : 'done';
    const line = pending ? PENDING_LINE[pending.kind](pending)
      : { working: c.lastCall?.line ?? 'Getting started', failed: 'Stopped before it was finished', done: 'Finished' }[status];
    return {
      id, parentId: s.id, title: oneLine(h.meta.description || 'Helper', 120), departmentId: boss.departmentId, department: boss.department,
      model, modelLabel: modelLabel(model), effort: c.effort,
      status, statusText: oneLine(line, 100), statusSince: Math.round(pending?.since ?? (h.endedAt || h.startedAt)),
      lastActivityAt: Math.round(Math.max(c.lastAt, h.writtenAt)), isOrchestrator: false, childIds: [],
      plan: c.plan, preview: c.preview, running: c.open.size, pending, canReply: 'app', branch: boss.branch, cwdName: boss.cwdName, tokens: c.tokens,
      outbox: [],
    };
  }

  /** Tell the page only when something it can see changed. A newer lastActivityAt alone counts every 10 s. */
  #send(agent) {
    const { lastActivityAt, ...rest } = agent;
    const json = JSON.stringify(rest);
    const last = this.#sent.get(agent.id);
    if (last?.json === json && lastActivityAt - last.agent.lastActivityAt < 10_000) return;
    // Preview and plan are live arrays, so keep a copy that later records cannot change.
    this.#sent.set(agent.id, { json, agent: { ...JSON.parse(json), lastActivityAt } });
    this.emit('agent', this.#sent.get(agent.id).agent);
  }

  #retract(id) {
    this.#sent.delete(id);
    this.emit('remove', id);
  }
}
