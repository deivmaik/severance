// What a session asks and what the page answers.
//
// The permission hook (hooks/floor-hook.sh) calls this server when a session wants a yes, an answer or a plan check, and
// we hold it until the page decides. Messages, and answers to a finished turn, go out through outbox.mjs.
//
// The one rule that matters: 'allow' is only ever written in #decide(), and only a POST from the page calls it.
// A timeout, a lost line, a restart or an error always ends in "no decision", and the app's own prompt stands.
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { clip, toolDetail, toolLine, toolSummary, toRead } from './describe.mjs';
import { noAnswer, Refusal } from './refusal.mjs';
import { questionsOf } from './sessions.mjs';
import { inputHash } from './transcript.mjs';

const MAX_MESSAGE = 20_000;
const ORPHAN_AFTER = 15_000;

const openInApp = (url) => new Promise((ok, no) => {
  execFile('/usr/bin/open', [url], (e) => (e ? no(new Refusal(500, 'The Claude app could not be opened.')) : ok()));
});

export class Answers {
  #pending = new Map(); // id -> { id, agentId, sessionId, res, body, line, hash, view, callId, waited }

  constructor({ sessions, outbox, now = Date.now, openUrl = openInApp }) {
    this.sessions = sessions;
    this.outbox = outbox;
    this.now = now;
    this.openUrl = openUrl;
    sessions.desk = {
      pendingFor: (id) => this.#pendingFor(id), reachOf: (s) => outbox.reachOf(s),
      outboxOf: (id) => outbox.of(id), hasAnswered: (id, at) => outbox.hasSentSince(id, at),
    };
    sessions.on('session', (s) => this.#catchUp(s));
  }

  // --- what the hook asks --------------------------------------------------------------------------

  holdPermission(s, body, res) {
    if (typeof body.tool_name !== 'string') { noAnswer(res); return; }
    const helperId = body.agent_id && `sub:${s.id}:${body.agent_id}`;
    const agentId = helperId && this.sessions.agent(helperId) ? helperId : s.id;
    const entry = { id: randomUUID(), agentId, sessionId: s.id, res, body, line: toolLine(body.tool_name, body.tool_input), hash: inputHash(body.tool_input), callId: null };
    entry.view = this.#view(entry);
    this.#pending.set(entry.id, entry);
    // The hook process ends when the question was answered in the app, and its line closes with it.
    res.on('close', () => { if (this.#pending.delete(entry.id)) this.sessions.touch(s.id); });
    this.sessions.touch(s.id);
  }

  // --- what the page asks --------------------------------------------------------------------------

  answer(agentId, { pendingId, answers, decision, message }) {
    const agent = this.#agent(agentId);
    if (!agent.pending || agent.pending.id !== pendingId) throw new Refusal(409, 'This was already answered.');
    const said = this.#text(message, { optional: true });
    if (agent.pending.kind === 'ask') {
      const session = this.sessions.session(agentId);
      const picked = session?.tail.conversation.ask?.actions.find((a) => a?.label && a.label === said);
      if (!said) throw new Refusal(400, 'Pick an answer or write one first.');
      return { delivery: this.outbox.send(agentId, picked?.message ?? said) };
    }
    const entry = this.#pending.get(pendingId);
    if (!entry) throw new Refusal(409, 'This can only be answered in the Claude app.');
    this.#decide(entry, { answers, decision, message: said });
    return { delivery: 'live' };
  }

  message(agentId, text) {
    const agent = this.#agent(agentId);
    const said = this.#text(text);
    if (agent.parentId) throw new Refusal(409, 'Helpers only listen to their manager. Write to the manager instead.');
    return { delivery: this.outbox.send(agentId, said) };
  }

  forget(agentId, messageId) {
    this.#agent(agentId);
    return this.outbox.forget(agentId, messageId);
  }

  async open(agentId) {
    const agent = this.#agent(agentId);
    const id = agent.parentId ?? agent.id;
    if (!/^local_[0-9a-f-]{36}$/.test(id)) throw new Refusal(400, 'This session cannot be opened.');
    await this.openUrl(`claude://claude.ai/epitaxy/${id}`);
    return { opened: true };
  }

  /** Let every waiting hook go home without a decision. */
  stop() {
    for (const { res } of this.#pending.values()) noAnswer(res);
    this.#pending.clear();
  }

  // --- inside --------------------------------------------------------------------------------------

  #agent(id) {
    const agent = this.sessions.agent(id);
    if (!agent) throw new Refusal(404, 'This person has left the floor.');
    return agent;
  }

  #text(value, { optional = false } = {}) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text && !optional) throw new Refusal(400, 'Write something first.');
    if (text.length > MAX_MESSAGE) throw new Refusal(413, 'This message is too long.');
    return text;
  }

  #view({ id, body }) {
    const input = body.tool_input ?? {};
    const base = { id, answerable: true, since: this.now() };
    if (body.tool_name === 'AskUserQuestion') return { ...base, kind: 'question', questions: questionsOf(input) };
    if (body.tool_name === 'ExitPlanMode') return { ...base, kind: 'plan', ...toRead('plan', String(input.plan ?? '')) };
    return { ...base, kind: 'permission', tool: body.tool_name, summary: toolSummary(body.tool_name, input), ...toRead('detail', toolDetail(input, Infinity)) };
  }

  #decide(entry, { answers, decision, message }) {
    const { body, res, view } = entry;
    if (view.cut && decision === 'allow') throw new Refusal(409, 'This is too long to show here in full. Open it in Claude to allow it.');
    const input = body.tool_input ?? {};
    let result;
    if (body.tool_name === 'AskUserQuestion' && decision !== 'deny') {
      const given = {};
      for (const { question } of questionsOf(input)) {
        const a = answers && Object.hasOwn(answers, question) ? answers[question] : null;
        const text = (Array.isArray(a) ? a : [a]).filter((x) => typeof x === 'string' && x.trim()).join(', ');
        if (!text) throw new Refusal(400, 'Answer every question first.');
        given[question] = clip(text, MAX_MESSAGE);
      }
      result = { behavior: 'allow', updatedInput: { ...input, answers: given } };
    } else if (decision === 'allow') {
      result = body.tool_name === 'ExitPlanMode' ? { behavior: 'allow', updatedInput: input } : { behavior: 'allow' };
    } else if (decision === 'deny') {
      result = { behavior: 'deny', message: message || 'The user said no to this from the office page.' };
    } else {
      throw new Refusal(400, 'Say yes or no first.');
    }
    this.#pending.delete(entry.id);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: result } }));
    this.sessions.touch(entry.sessionId);
  }

  #pendingFor(agentId) {
    for (const p of this.#pending.values()) if (p.agentId === agentId) return p.view; // oldest first
    return null;
  }

  /** The files of a session moved on. Let go of whatever that made pointless. */
  #catchUp(s) {
    // A hook can outlive its session when the app is force quit. Nobody would read what we hand it.
    const orphaned = (since) => !s.live && this.now() - since > ORPHAN_AFTER;
    for (const p of this.#pending.values()) {
      if (p.sessionId !== s.id) continue;
      const helperId = p.agentId === s.id ? null : p.agentId.split(':').at(-1);
      const helper = helperId && s.helpers?.get(helperId);
      const own = (helperId ? helper : s)?.tail?.conversation;
      // The hook does not say which call it is about, so find it: the same call, still without a result.
      // Of two that read the same, the one with the same input. Claude Code may change an input a little, so not only that.
      const alike = p.callId ? [] : [...own?.open ?? []].filter(([id, call]) => call.name === p.body.tool_name && call.line === p.line && !this.#isBound(id));
      p.callId ??= (alike.find(([, call]) => call.hash === p.hash) ?? alike[0])?.[0] ?? null;
      const answered = p.callId && own && !own.open.has(p.callId);
      const over = helperId ? !helper || helper.endedAt : s.record.lastTurnEdgeAt > p.view.since && !s.turnOpen;
      // The process waited for the person and works again, so the app was quicker. The result can take minutes to follow.
      if (s.live?.status === 'waiting') p.waited = true;
      const movedOn = !helperId && p.waited && s.live?.status === 'busy';
      if (!s.gone && !answered && !over && !movedOn && !orphaned(p.view.since)) continue;
      this.#pending.delete(p.id);
      noAnswer(p.res);
    }
  }

  #isBound(callId) { return [...this.#pending.values()].some((p) => p.callId === callId); }
}
