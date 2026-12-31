// The office's end of the line into every running chat. The other end is mod/hooks/register.ts.
//
// A chat keeps one request open here (/mod/inbox) and asks again as soon as it is answered. That is how we know the chat
// can be reached, and how a job gets to it. What a job says is decided in outbox.mjs. Nothing here can approve anything.
import { EventEmitter } from 'node:events';

const HOLD = 45_000; // answer an empty inbox before the other end gives up after 60 s
const GAP = 5_000; // the time a chat may take between two requests and still count as there
const SAY_TIME = 60_000; // how long a chat may take to say what became of a message
const START_TIME = 2_000; // and then to say that it is busy with it
const SETTLE = 1_000; // the two kinds of requests can overtake each other, and /mod/state is the one that knows

/**
 * Events: 'change' (session id) when a line opened, closed or has another status, and
 * 'done' (session id, { id, ok, said }) when a chat says what became of a job.
 */
export class Line extends EventEmitter {
  #chats = new Map(); // session id -> { id, res, timer, status, statedAt, watching, canCarry, saying }

  constructor({ live, now = Date.now, hold = HOLD, gap = GAP }) {
    super();
    this.live = live;
    this.now = now;
    this.hold = hold;
    this.gap = gap;
    live.on('watched', (id) => this.#checkWatch(id));
  }

  // --- what the chats ask --------------------------------------------------------------------------

  inbox(id, { status, watching, canCarry, taken }, res) {
    // The same chat runs twice, in the app and in a terminal. The newer one has the line, and the other waits until that one is gone.
    if (taken && this.#chats.has(id)) { res.writeHead(409).end(); return; }
    const chat = this.#chats.get(id) ?? { id, res: null, statedAt: 0, saying: null };
    const older = chat.res;
    this.#chats.set(id, chat);
    clearTimeout(chat.timer);
    if (this.now() - chat.statedAt > SETTLE) chat.status = status;
    Object.assign(chat, { res, watching: !!watching, canCarry: !!canCarry });
    older?.writeHead(409).end();
    chat.timer = setTimeout(() => this.#answer(chat), this.hold);
    res.on('close', () => { if (chat.res === res) this.#release(chat); });
    this.emit('change', id); // this may already bring a job
    this.#checkWatch(id);
  }

  state(id, { status }) {
    const chat = this.#chats.get(id);
    if (!chat) return;
    chat.statedAt = this.now();
    if (chat.status === status) return;
    chat.status = status;
    if (!chat.saying?.job) chat.saying = null;
    this.emit('change', id);
  }

  done(id, { id: job, ok, said }) {
    const chat = this.#chats.get(id);
    if (chat?.saying && chat.saying.job === job) chat.saying = ok === true && chat.status === 'idle' ? { job: null, until: this.now() + START_TIME } : null;
    this.emit('done', id, { id: job, ok: ok === true, said: String(said ?? '') });
  }

  // --- what the office asks ------------------------------------------------------------------------

  isOpen(id) { return this.#chats.has(id); }

  /** Can it take a message now? Between a message and the turn it starts, a chat still calls itself idle. */
  isIdle(id) {
    const chat = this.#chats.get(id);
    return chat?.status === 'idle' && !(chat.saying && this.now() < chat.saying.until);
  }

  /** The chats that can hand a message to another one, idle ones first. */
  carriers() {
    return [...this.#chats.values()].filter((c) => c.canCarry).sort((a, b) => (a.status === 'idle' ? 0 : 1) - (b.status === 'idle' ? 0 : 1)).map((c) => c.id);
  }

  /** Hands a job to a chat. False when it is between two requests: then nothing was given out. */
  give(id, job) {
    const chat = this.#chats.get(id);
    if (!chat?.res || chat.res.destroyed) return false;
    if (job.do === 'say') chat.saying = { job: job.id, until: this.now() + SAY_TIME };
    this.#answer(chat, [job]);
    return true;
  }

  stop() {
    for (const chat of this.#chats.values()) {
      clearTimeout(chat.timer);
      chat.res?.writeHead(503).end();
      chat.res = null;
    }
    this.#chats.clear();
  }

  // --- inside --------------------------------------------------------------------------------------

  #checkWatch(id) {
    const chat = this.#chats.get(id);
    if (chat?.res && chat.watching !== this.live.isWatched(id)) this.#answer(chat);
  }

  #answer(chat, jobs = []) {
    const { res } = chat;
    const watch = this.live.isWatched(chat.id);
    if (watch && !chat.watching) this.live.forget(chat.id); // it starts again at the beginning of the step
    chat.watching = watch;
    this.#release(chat);
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ watch, jobs }));
  }

  /** Its request ended. The next one follows at once, unless the chat is gone. */
  #release(chat) {
    chat.res = null;
    clearTimeout(chat.timer);
    chat.timer = setTimeout(() => {
      this.#chats.delete(chat.id);
      this.live.finish(chat.id);
      this.emit('change', chat.id);
    }, this.gap);
  }
}
