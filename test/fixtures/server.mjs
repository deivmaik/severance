// Starts the real server on a made-up office, plus small clients for the page and for the hook script.
import { spawn } from 'node:child_process';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { Answers } from '../../server/answers.mjs';
import { startServer } from '../../server/index.mjs';
import { Line } from '../../server/line.mjs';
import { Live } from '../../server/live.mjs';
import { Outbox } from '../../server/outbox.mjs';
import { Sessions } from '../../server/sessions.mjs';
import { WORK } from './office.mjs';

const HOOK = path.resolve(import.meta.dirname, '../../hooks/floor-hook.sh');

export async function openOffice(t, office, options = {}) {
  const opened = [];
  // Port 0 would mean "any", but the server treats 0 as "not set", so start from a random high one.
  const server = await startServer({ ...office, env: {}, port: 20_000 + Math.floor(Math.random() * 30_000), openUrl: async (url) => { opened.push(url); }, askPerson: async () => true, ...options });
  t.after(() => server.close());
  const page = { origin: server.url, 'x-floor-token': server.token, 'content-type': 'application/json' };
  const pair = (headers = {}) => request(server, '/api/pair', { method: 'POST', body: '{}', headers: { ...page, ...headers } });
  const key = options.askPerson ? '' : (await pair()).json.key;
  const call = (id, action, body, headers = {}) => request(server, `/api/agents/${encodeURIComponent(id)}/${action}`, {
    method: 'POST', body: JSON.stringify(body ?? {}), headers: { ...page, 'x-floor-key': key, ...headers },
  });
  return { ...server, stateDir: office.stateDir, opened, call, pair };
}

/** Plain http, because fetch does not let a test set Host or Origin. */
export function request({ port }, url, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((ok, no) => {
    const req = http.request({ host: '127.0.0.1', port, path: url, method, headers }, (res) => {
      let text = '';
      res.setEncoding('utf8').on('data', (d) => { text += d; }).on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { /* not JSON */ }
        ok({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on('error', no);
    req.end(body);
  });
}

/** Listens to an event stream. events collects { name, data }. */
export function listen({ port }, headers = {}, url = '/api/events') {
  const events = [];
  const req = http.get({ host: '127.0.0.1', port, path: url, headers }, (res) => {
    let rest = '';
    res.setEncoding('utf8').on('data', (d) => {
      const parts = (rest + d).split('\n\n');
      rest = parts.pop();
      for (const p of parts) {
        const name = /^event: (.+)$/m.exec(p)?.[1];
        if (name) events.push({ name, data: JSON.parse(/^data: (.+)$/m.exec(p)[1]), id: /^id: (.+)$/m.exec(p)?.[1] });
      }
    }).on('error', () => {});
  });
  req.on('error', () => {});
  return { events, close: () => req.destroy() };
}

/** Runs the hook script the way Claude Code does: JSON on stdin, then its exit code and what it printed. */
export function runHook(kind, stateDir, input) {
  const child = spawn(HOOK, [kind], { env: { PATH: '/usr/bin:/bin', FLOOR_STATE: stateDir } });
  const out = { stdout: '', stderr: '' };
  child.stdout.on('data', (d) => { out.stdout += d; });
  child.stderr.on('data', (d) => { out.stderr += d; });
  child.stdin.on('error', () => {}); // it may leave before it has read everything
  child.stdin.end(JSON.stringify(input));
  const done = new Promise((ok) => child.on('close', (code) => ok({ code, ...out })));
  return { child, done };
}

/**
 * A chat's end of the line, speaking to a real server the way mod/hooks/register.ts does.
 * onJob(job) says how a job ends: { ok, said }, or null for a chat that never says. claimed: what /mod/claim gave.
 */
export function openLine(office, session, { status = 'idle', canCarry = true, onJob = () => ({ ok: true, said: '' }) } = {}) {
  const [name, value] = fs.readFileSync(path.join(office.stateDir, 'hook-header'), 'utf8').trim().split(': ');
  const line = { jobs: [], refused: 0, watching: false, status };
  let open = null;
  const post = (action, body, onRequest) => new Promise((ok) => {
    const req = http.request({ host: '127.0.0.1', port: office.port, path: `/mod/${action}`, method: 'POST', headers: { [name]: value, 'content-type': 'application/json' } }, (res) => {
      let text = '';
      res.setEncoding('utf8').on('data', (d) => { text += d; }).on('end', () => ok({ status: res.statusCode, json: text ? JSON.parse(text) : null }));
    });
    req.on('error', () => ok({ status: 0, json: null }));
    req.end(JSON.stringify({ session: session.cliId, ...body }));
    onRequest?.(req);
  });
  const done = async (job) => { const said = onJob(job); if (said) await post('done', { id: job.id, ...said }); };
  (async () => {
    while (!line.closed) {
      const { status: code, json } = await post('inbox', { status: line.status, watching: line.watching, canCarry }, (req) => { open = req; });
      if (code !== 200) { line.refused = code; return; }
      line.watching = json.watch;
      line.jobs.push(...json.jobs);
      for (const job of json.jobs) done(job);
    }
  })();
  return Object.assign(line, {
    post,
    state(now) { line.status = now; return post('state', { status: now }); },
    write: (step, parts, more) => post('live', { step, parts, over: false, ...more }),
    async claim(text) { const { json } = await post('claim', { text }); if (json.id) await done({ do: 'say', ...json }); return json; },
    close() { line.closed = true; open?.destroy(); },
  });
}

/** What a request handler answers to, without a socket. */
export class PretendResponse extends EventEmitter {
  destroyed = false;
  writableLength = 0;
  written = '';
  writeHead(status) { this.status = status; return this; }
  write(text) { this.written += text; }
  end(text = '') { this.written += text; this.writableEnded = true; process.nextTick(() => this.emit('close')); return this; }
  destroy() { this.destroyed = true; this.emit('close'); }
  get json() { return JSON.parse(this.written); }
}

/** The answering half of the server without http and with a clock of its own. watch and timers are off: look() moves things on. */
export function openDesk(t, files, { hooks = true, line: hasLine = true, gap = 5_000, hold = 45_000 } = {}) {
  let shift = 0;
  const now = () => Date.now() + shift;
  const sessions = new Sessions({ home: files.home, account: WORK, watch: false, now });
  const live = new Live();
  const line = new Line({ live, now, gap, hold });
  const outbox = new Outbox({ sessions, line, stateDir: files.stateDir, hooksOn: () => hooks, lineOn: () => hasLine, now });
  const answers = new Answers({ sessions, outbox, now, openUrl: async () => {} });
  t.after(() => { sessions.stop(); line.stop(); outbox.stop(); answers.stop(); });
  sessions.look();
  /** The chat asks for work. jobs() is what it got, or null while it waits. */
  const ask = (s, { status = 'idle', watching = false, canCarry = true, taken = false } = {}) => {
    const res = new PretendResponse();
    line.inbox(s.id, { status, watching, canCarry, taken }, res);
    return Object.assign(res, { jobs: () => (res.writableEnded ? res.json.jobs : null) });
  };
  const stop = (s) => { const res = new PretendResponse(); outbox.holdStop(sessions.session(s.id), res); return res; };
  return {
    now, sessions, live, line, outbox, answers, ask, stop,
    later(ms) { shift += ms; sessions.look(); },
    look: () => sessions.look(),
    agent: (s) => sessions.agent(s.id),
    states: (s) => sessions.agent(s.id).outbox.map((m) => m.state).join(' '),
  };
}
