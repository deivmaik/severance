// What the person wrote on the page and which way it takes to its chat (see "Reaching a chat" in CONTRACT.md).
//
// A message is given out once. When it is not known to have arrived it becomes 'lost', and only the person sends it
// again. The one exception: another chat that was asked to carry it says that it could not.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { noAnswer, Refusal } from './refusal.mjs';
import { FROM_OFFICE } from './transcript.mjs';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const OPEN_FOR = 10 * MINUTE; // a chat you open later than this gets no old message from you
const START_IN = MINUTE; // Claude has this long to start on what it was given
const ORPHAN_AFTER = 15_000; // a turn that ended without asking for messages by now will not ask any more
const LINE_FIRST = 2_000; // at the end of a turn the line may take a message before the Stop hook, as the person's own words
const KEEP_QUEUED = 7 * DAY;
const KEEP_GIVEN = DAY;
const MAX_CARRIERS = 2;
const CLAIM_IN = 2 * MINUTE;

const FIRST_STATE = { live: 'queued', queued: 'queued', wake: 'waking', open: 'open' };
const STATES = new Set(['queued', 'waking', 'open', 'sent', 'lost']);
// The app may still deliver after one of these, so nobody else gets the message.
const UNSURE = /unconfirmed|timed? ?out|abort/i;
const STARTED = /delivery: delivered/;

/** Is this text, or the several that were sent as one, what the conversation shows? */
const shows = (said, text) => `\n\n${said}\n\n`.includes(`\n\n${text}\n\n`);

export class Outbox {
  // session id -> what was sent there, oldest first: { id, text, at, state } for the page, and for us
  //   givenAt, sentAt, by        when it left, since when we wait for a turn, and which chat took it
  //   job                        as which job it went over a line. A Stop hook has none
  //   carried                    it left through another chat
  //   started                    a turn began after it left
  //   turn, overAt               the turn it waits for, and when that ended
  //   tried                      chats that could not carry it
  #sent = {};
  #waiters = new Map(); // session id -> { res, since }: Stop hooks that wait after a turn
  #canCarry = false;
  #saved = '{}';

  constructor({ sessions, line, stateDir, hooksOn, lineOn, now = Date.now }) {
    this.sessions = sessions;
    this.line = line;
    this.hooksOn = hooksOn; // are the hooks in the settings file?
    this.lineOn = lineOn; // and the line?
    this.now = now;
    this.file = path.join(stateDir, 'queue.json');
    this.#load();
    sessions.on('session', (s) => this.#catchUp(s));
    line.on('change', (id) => this.#lineChanged(id));
    line.on('done', (by, report) => this.#done(by, report));
  }

  // --- the Stop hook -------------------------------------------------------------------------------

  holdStop(s, res) {
    this.#endWaiter(s.id); // a newer one takes over
    const waiter = { res, since: this.now() };
    this.#waiters.set(s.id, waiter);
    res.on('close', () => {
      if (this.#waiters.get(s.id) !== waiter) return;
      this.#waiters.delete(s.id);
      this.sessions.touch(s.id);
    });
    if (this.line.isOpen(s.id)) setTimeout(() => this.sessions.touch(s.id), LINE_FIRST).unref();
    this.sessions.touch(s.id);
  }

  // --- what the page asks --------------------------------------------------------------------------

  /** Which way is open right now: 'live', 'queued', 'wake', 'open' or 'app'. */
  reachOf(s) {
    if (this.line.isIdle(s.id) || this.#waiterOf(s)) return 'live';
    if (this.line.isOpen(s.id) || (s.working && this.hooksOn())) return 'queued';
    if (!this.lineOn()) return 'app';
    return this.line.carriers().some((id) => id !== s.id) ? 'wake' : 'open';
  }

  send(sessionId, text) {
    const s = this.sessions.session(sessionId);
    const delivery = this.reachOf(s);
    if (delivery === 'app') throw new Refusal(409, 'This chat cannot be reached from here. Open it in Claude to write to it.');
    (this.#sent[sessionId] ??= []).push({ id: randomUUID(), text, at: this.now(), state: FIRST_STATE[delivery] });
    this.sessions.touch(sessionId); // this hands it over
    return delivery;
  }

  /** Takes back what nobody has read. */
  forget(sessionId, messageId) {
    const m = this.#sent[sessionId]?.find((x) => x.id === messageId);
    if (!m) throw new Refusal(409, 'This message is no longer waiting.');
    if (m.givenAt && m.state !== 'lost') throw new Refusal(409, 'Claude already has this message.');
    this.#remove(sessionId, m);
    this.#save();
    this.sessions.touch(sessionId);
    return { text: m.text };
  }

  /**
   * A chat that was just woken asks for the message that woke it. It came in through another chat, so Claude would read it
   * as somebody else's words. The chat puts the person's own in its place and reports on that like on any other message.
   */
  claim(s, carried) {
    const now = this.now();
    // The words decide which one it is: an earlier one that was given up can still come in. Of 'Yes' and 'Yes, but' the longer one.
    const words = carried.split(FROM_OFFICE)[1] ?? '';
    const [m] = (this.#sent[s.id] ?? []).filter((x) => x.carried && x.by !== s.id && now - x.givenAt < CLAIM_IN && words.startsWith(x.text))
      .sort((a, b) => b.text.length - a.text.length);
    if (!m) return {};
    Object.assign(m, { state: 'sent', sentAt: now, by: s.id, job: m.id });
    s.wokenAt = now;
    this.#save();
    this.sessions.touch(s.id);
    return { id: m.id, text: m.text };
  }

  of(sessionId) { return (this.#sent[sessionId] ?? []).map(({ id, text, at, state }) => ({ id, text, at, state })); }

  /** Was something sent since then that may still arrive? */
  hasSentSince(sessionId, at) { return !!this.#sent[sessionId]?.some((m) => m.at >= at && m.state !== 'lost'); }

  stop() {
    for (const { res } of this.#waiters.values()) noAnswer(res);
    this.#waiters.clear();
  }

  // --- giving things out ---------------------------------------------------------------------------

  /** The hook that can take a message now. It can come so late that the next turn runs already, and then the line is the way. */
  #waiterOf(s) { return this.line.isOpen(s.id) && s.turnOpen ? undefined : this.#waiters.get(s.id); }

  /** The files of a session moved on, or its line did. See what arrived, what never will, and what can go now. */
  #catchUp(s) {
    const now = this.now();
    // A hook can outlive its session when the app is force quit. Nobody would read what we hand it.
    const waiter = this.#waiters.get(s.id);
    if (waiter && (s.gone || s.record.turnOpenAt > waiter.since || (!s.live && now - waiter.since > ORPHAN_AFTER))) this.#endWaiter(s.id);
    if (s.gone || !this.#sent[s.id]) return;

    for (const m of [...this.#sent[s.id]]) {
      // Whoever took a job says what became of it. Until then a turn proves nothing: you may have typed something else there.
      if (m.givenAt && !m.job) m.started ||= hasTurnSince(s, m.givenAt);
      if (this.#hasArrived(s, m) || now - m.at > (m.givenAt || m.state === 'lost' ? KEEP_GIVEN : KEEP_QUEUED)) this.#remove(s.id, m);
      else if (m.givenAt) this.#followGiven(s, m, now);
      else if ((m.state === 'open' || m.state === 'waking') && now - m.at > OPEN_FOR) m.state = 'lost';
      else if (m.state === 'queued' && this.#isOrphaned(s, m, now)) m.state = 'lost';
    }
    this.#pass(s, now);
    this.#save();
  }

  #hasArrived(s, m) {
    const c = s.tail?.conversation;
    if (!m.givenAt || !c) return false;
    if (c.said.some((said) => said.at >= m.givenAt && shows(said.text, m.text))) return true;
    return m.state !== 'lost' && m.started && c.spokeAt > m.givenAt; // Claude went on, so it has read it
  }

  #followGiven(s, m, now) {
    // The chat that carries it went away or says nothing. It may have worked, so nobody else gets it.
    if (m.state === 'waking' && (!this.line.isOpen(m.by) || now - m.givenAt > START_IN)) Object.assign(m, { state: 'sent', sentAt: now });
    const isInLine = m.job && m.by === s.id && this.line.isOpen(s.id) && !this.line.isIdle(s.id); // Claude takes it after what it does now
    if (m.state === 'sent' && !m.started && !isInLine && now - m.sentAt > START_IN) m.state = 'lost';
  }

  /**
   * A turn that was stopped or failed never asks for messages, and what waited for it must not end up in a later,
   * unrelated turn. Counted from the end of the turn, because its Stop hook comes a moment after that.
   */
  #isOrphaned(s, m, now) {
    const { turnOpenAt, lastTurnEdgeAt } = s.record;
    if (turnOpenAt && !m.overAt) m.turn ??= turnOpenAt; // it may have opened after the message was written
    if (this.line.isOpen(s.id)) { m.overAt = 0; return false; } // the line says when the chat is idle
    const endedAt = turnOpenAt ? (turnOpenAt !== m.turn && turnOpenAt) : (lastTurnEdgeAt > m.at && lastTurnEdgeAt);
    const isQuiet = !s.turnOpen && !s.working && !this.#waiters.has(s.id);
    if (endedAt || isQuiet) m.overAt ||= endedAt || now;
    else m.overAt = 0;
    return m.overAt > 0 && now - m.overAt > ORPHAN_AFTER;
  }

  /** Gives out what is still here, if a way is open now. */
  #pass(s, now) {
    const here = (this.#sent[s.id] ?? []).filter((m) => !m.givenAt && m.state !== 'lost');
    if (this.line.isOpen(s.id)) for (const m of here) m.state = 'queued'; // the chat was opened in the meantime
    // One at a time: the first one opens its line, and the others go in there.
    const isComing = this.#sent[s.id]?.some((m) => m.carried && m.state !== 'lost');
    const next = here.find((m) => m.state === 'waking');
    if (next && !isComing) this.#wake(s, next, now);

    const queued = here.filter((m) => m.state === 'queued');
    if (!queued.length) return;
    const job = this.line.isIdle(s.id) ? randomUUID() : null;
    const text = queued.map((m) => m.text).join('\n\n');
    const waiter = this.#waiterOf(s);
    if (job) {
      if (!this.line.give(s.id, { id: job, do: 'say', session: s.record.cliSessionId, text })) return; // it asks again in a moment
    } else {
      if (!waiter || waiter.res.destroyed || (this.line.isOpen(s.id) && now - waiter.since < LINE_FIRST)) return;
      this.#waiters.delete(s.id);
      waiter.res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end(`${FROM_OFFICE}${text}\n`);
    }
    for (const m of queued) Object.assign(m, { state: 'sent', givenAt: now, sentAt: now, by: s.id, job });
    s.wokenAt = now;
  }

  /** The chat is asleep. Another one asks the Claude app to start it with this message. */
  #wake(s, m, now) {
    const carriers = this.line.carriers().filter((id) => id !== s.id && !m.tried?.includes(id));
    if (!carriers.length || m.tried?.length >= MAX_CARRIERS) { m.state = 'open'; return; }
    const job = randomUUID();
    const by = carriers.find((id) => this.line.give(id, { id: job, do: 'carry', to: s.id, text: `${FROM_OFFICE}${m.text}\n` }));
    if (by) Object.assign(m, { givenAt: now, by, job, carried: true });
  }

  /** What became of a job, from the chat that did it. */
  #done(by, { id, ok, said }) {
    for (const [sessionId, list] of Object.entries(this.#sent)) {
      const mine = list.filter((m) => m.job === id && m.by === by);
      if (!mine.length) continue;
      const s = this.sessions.session(sessionId);
      const carried = by !== sessionId;
      for (const m of mine) {
        if (ok || (carried && UNSURE.test(said))) {
          if (carried && s && m.state === 'waking') s.wokenAt = this.now();
          // A chat's own report comes when its turn starts, and the app says when it has seen that.
          Object.assign(m, { state: 'sent', sentAt: this.now(), started: m.started || (ok && (!carried || STARTED.test(said))) });
        } else if (!carried) {
          m.state = 'lost';
          if (s) s.wokenAt = 0;
        } else if (m.state !== 'lost') {
          Object.assign(m, { state: 'waking', tried: [...m.tried ?? [], by], givenAt: 0, by: null, job: null, carried: false });
        }
      }
      this.sessions.touch(sessionId);
    }
    this.#save();
  }

  #lineChanged(id) {
    const canCarry = this.line.carriers().length > 0;
    const changed = canCarry !== this.#canCarry;
    this.#canCarry = canCarry;
    // Whoever has no line of their own can be woken now, or no longer.
    if (changed) this.sessions.touchAll();
    else {
      this.sessions.touch(id);
      for (const [other, list] of Object.entries(this.#sent)) if (other !== id && list.some((m) => m.state === 'waking')) this.sessions.touch(other);
    }
  }

  #endWaiter(sessionId) {
    const waiter = this.#waiters.get(sessionId);
    if (!waiter) return;
    this.#waiters.delete(sessionId);
    noAnswer(waiter.res);
  }

  // --- the file ------------------------------------------------------------------------------------

  #remove(sessionId, message) {
    this.#sent[sessionId] = this.#sent[sessionId].filter((m) => m !== message);
    if (!this.#sent[sessionId].length) delete this.#sent[sessionId];
  }

  #load() {
    let saved = {};
    try { saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* nothing was sent */ }
    for (const [sessionId, list] of Object.entries(saved ?? {})) {
      if (!Array.isArray(list)) continue;
      const good = list.filter((m) => typeof m?.text === 'string' && this.now() - m.at < KEEP_QUEUED)
        .map((m) => ({
          ...m, id: m.id ?? randomUUID(), state: STATES.has(m.state) ? m.state : 'queued', // before there were states, all of them waited
          // The office was closed. An older message is only kept while its turn still runs, or last night's would go out in the morning.
          overAt: this.now() - m.at > OPEN_FOR ? m.at : m.overAt,
        }));
      if (good.length) this.#sent[sessionId] = good;
    }
    this.#saved = JSON.stringify(saved);
  }

  #save() {
    const text = JSON.stringify(this.#sent);
    if (text === this.#saved) return;
    const draft = `${this.file}.new`;
    fs.writeFileSync(draft, text, { mode: 0o600 });
    fs.renameSync(draft, this.file);
    this.#saved = text;
  }
}

const hasTurnSince = ({ record, live, tail }, at) => record.turnOpenAt >= at || (live?.status === 'busy' && live.statusAt >= at) || tail?.conversation.promptAt >= at;
