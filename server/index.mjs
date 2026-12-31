// The office server: static files, a live stream of agents, and the way back to them. 127.0.0.1 only.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { resolveAccount, sessionsFolder } from './account.mjs';
import { Answers } from './answers.mjs';
import { hooksInstalled, lineInstalled, settingsPath } from './connect.mjs';
import { loadEnv, portIn } from './env.mjs';
import { Line } from './line.mjs';
import { Live } from './live.mjs';
import { Outbox } from './outbox.mjs';
import { Pairing } from './pairing.mjs';
import { noAnswer, Refusal } from './refusal.mjs';
import { Sessions } from './sessions.mjs';

const PROJECT = path.resolve(import.meta.dirname, '..');
const DEFAULT_PORT = 4777;
const PORT_TRIES = 20;
const PING = 20_000;
const LOOK_AGAIN = 5_000; // while there is no account to show
const PAGE_BODY = 128 * 1024;
const HOOK_BODY = 16 * 1024 * 1024; // a permission request carries the whole file a session wants to write

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary',
  '.bin': 'application/octet-stream',
};

const secretsMatch = (given, real) => typeof given === 'string' && given.length === real.length && timingSafeEqual(Buffer.from(given), Buffer.from(real));

/**
 * Starts everything. Every path can be replaced, which is how the tests stay away from real data.
 * Returns { url, port, token, sessions, answers, outbox, error, hasAccount, close }.
 */
export async function startServer({
  home = os.homedir(), port = portIn(process.env.PORT, DEFAULT_PORT),
  publicDir = path.join(PROJECT, 'public'), threeDir = path.join(PROJECT, 'node_modules', 'three'),
  stateDir = path.join(PROJECT, '.state'), env = process.env, settings = settingsPath(), openUrl, askPerson,
} = {}) {
  const token = randomBytes(24).toString('hex');
  const hookToken = randomBytes(24).toString('hex');
  const boot = randomBytes(6).toString('hex');
  fs.mkdirSync(stateDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(stateDir, 0o700);

  const { account, error } = resolveAccount({ home, env });
  /** Why nobody is here, or null. */
  const problem = () => error ?? (fs.existsSync(sessionsFolder(home, account)) ? null
    : `${account.email ?? 'This account'} has no chats in the Claude app on this Mac yet. The first one shows up here by itself. If you do have chats, they are in another account or organization: set FLOOR_ACCOUNT to its two folder names (see .env.example) and start the office again.`);
  const sessions = new Sessions({ home, account });
  let connected = hooksInstalled(settings);
  let hasLine = lineInstalled(settings);
  const live = new Live();
  const line = new Line({ live });
  const outbox = new Outbox({ sessions, line, stateDir, hooksOn: () => connected, lineOn: () => hasLine });
  const answers = new Answers({ sessions, outbox, openUrl });
  const pairing = new Pairing({ stateDir, askPerson });

  // --- the live stream ---------------------------------------------------------------------------

  const clients = new Set();
  const send = (event, data) => {
    if (!clients.size) return;
    const text = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of clients) {
      if (res.writableLength > 8e6) res.destroy(); // a stuck tab: it reconnects and gets a fresh snapshot
      else res.write(text);
    }
  };
  sessions.on('agent', (agent) => send('agent', { agent }));
  sessions.on('remove', (id) => send('remove', { id }));

  function stream(req, res) {
    startEvents(res);
    // A page from before a restart holds an old token. The id it sends back when it reconnects gives it away.
    const seen = req.headers['last-event-id'];
    if (seen && seen !== boot) res.write('event: reload\ndata: {}\n\n');
    const snapshot = { agents: sessions.agents(), connected, account: account?.email ?? null, error: problem() };
    res.write(`retry: 1000\nid: ${boot}\nevent: snapshot\ndata: ${JSON.stringify(snapshot)}\n\n`);
    clients.add(res);
    res.on('close', () => clients.delete(res));
  }
  const ping = setInterval(() => {
    for (const res of clients) res.write(': ping\n\n');
    live.ping();
  }, PING);

  const settingsCheck = setInterval(() => {
    const hooksNow = hooksInstalled(settings);
    const lineNow = lineInstalled(settings);
    if (hooksNow === connected && lineNow === hasLine) return;
    if (hooksNow !== connected) send('connected', { connected: hooksNow });
    connected = hooksNow;
    hasLine = lineNow;
    sessions.touchAll();
  }, 5_000);

  let reloadTimer = null;
  const pageWatch = fs.watch(publicDir, { recursive: true }, () => {
    clearTimeout(reloadTimer);
    reloadTimer = setTimeout(() => send('reload', {}), 200);
  });

  // --- files -------------------------------------------------------------------------------------

  /** The file behind a url path, or null. Only public/ and the two parts of three the page imports. */
  function fileFor(pathname) {
    let p;
    try { p = decodeURIComponent(pathname); } catch { return null; }
    if (p.includes('\0') || p.includes('\\') || p.split('/').some((part) => part.startsWith('.'))) return null;
    const three = /^\/vendor\/three\/(build|examples\/jsm)\//.test(p);
    const root = three ? threeDir : publicDir;
    const file = path.join(root, three ? p.slice('/vendor/three/'.length) : p === '/' ? 'index.html' : p);
    return file.startsWith(root + path.sep) && TYPES[path.extname(file)] ? file : null;
  }

  function serveFile(req, res, pathname) {
    const file = fileFor(pathname);
    let stat = null;
    try { stat = file && fs.statSync(file); } catch { /* not there */ }
    if (!stat?.isFile()) { fail(res, 404, 'There is nothing at this address.'); return; }

    if (path.basename(file) === 'index.html') {
      const html = fs.readFileSync(file, 'utf8').replaceAll('%FLOOR_TOKEN%', token);
      res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-store', 'content-security-policy': policyFor(html) });
      res.end(req.method === 'HEAD' ? undefined : html);
      return;
    }
    const etag = `"${stat.size.toString(36)}-${Math.round(stat.mtimeMs).toString(36)}"`;
    const headers = { 'content-type': TYPES[path.extname(file)], 'cache-control': 'no-cache', etag };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers).end(); return; }
    res.writeHead(200, { ...headers, 'content-length': stat.size });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  }

  // --- requests ----------------------------------------------------------------------------------

  /** A POST counts only when it comes from our own page, as it was served by this run of the server. */
  function checkPage(req, host) {
    if (req.method !== 'POST') throw new Refusal(405, 'Not allowed.');
    if (req.headers.origin !== `http://${host}`) throw new Refusal(403, 'Not allowed.');
    if (!secretsMatch(req.headers['x-floor-token'], token)) throw new Refusal(403, 'The office was restarted. Reload this page and try again.');
  }

  /** What the line in a chat sends. It says what the chat is doing and takes what the page queued for it, nothing more. */
  function fromLine(pathname, body, res) {
    const s = sessions.sessionByCliId(body.session);
    if (!s) throw new Refusal(403, 'Not allowed.');
    if (pathname === '/mod/inbox') { line.inbox(s.id, body, res); return; }
    if (pathname === '/mod/claim') { reply(res, outbox.claim(s, String(body.text ?? ''))); return; }
    if (pathname === '/mod/state') line.state(s.id, body);
    else if (pathname === '/mod/live') live.add(body.agentId ? `sub:${s.id}:${body.agentId}` : s.id, body);
    else if (pathname === '/mod/done') line.done(s.id, body);
    else throw new Refusal(404, 'Not found.');
    res.writeHead(204).end();
  }

  async function handle(req, res) {
    const host = req.headers.host;
    // Any other name means a web page made its own domain point at this Mac (DNS rebinding).
    if (host !== `127.0.0.1:${actualPort}` && host !== `localhost:${actualPort}`) throw new Refusal(403, 'This server only answers on this Mac.');
    const url = req.url.startsWith('//') ? null : URL.parse(req.url, `http://${host}`); // '//x' would name another host
    if (!url) throw new Refusal(400, 'This address is not valid.');
    const { pathname } = url;

    if (pathname.startsWith('/hook/') || pathname.startsWith('/mod/')) {
      if (req.headers.origin || !secretsMatch(req.headers['x-floor-hook'], hookToken)) throw new Refusal(403, 'Not allowed.');
      if (req.method === 'GET' && pathname === '/hook/mine') {
        res.writeHead(200, { 'content-type': 'text/plain' }).end(sessions.sessionByCliId(url.searchParams.get('session')) ? 'yes' : 'no');
        return;
      }
      if (req.method !== 'POST') throw new Refusal(405, 'Not allowed.');
      const body = await readBody(req, HOOK_BODY);
      if (pathname.startsWith('/mod/')) { fromLine(pathname, body, res); return; }
      const s = sessions.sessionByCliId(body.session_id);
      if (!s) noAnswer(res);
      else if (pathname === '/hook/permission') answers.holdPermission(s, body, res);
      else if (pathname === '/hook/stop') outbox.holdStop(s, res);
      else throw new Refusal(404, 'Not found.');
      return;
    }

    if (pathname.startsWith('/api/')) {
      if (req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(req.headers['sec-fetch-site'])) throw new Refusal(403, 'Not allowed.');
      if (req.method === 'GET' && pathname === '/api/events') { stream(req, res); return; }
      if (pathname === '/api/pair') {
        checkPage(req, host);
        await readBody(req, PAGE_BODY);
        reply(res, await pairing.pair());
        return;
      }
      const [, rawId, action] = /^\/api\/agents\/([^/]+)\/(items|live|answer|message|forget|open)$/.exec(pathname) ?? [];
      if (!action) throw new Refusal(404, 'There is nothing at this address.');
      let id;
      try { id = decodeURIComponent(rawId); } catch { throw new Refusal(400, 'This address is not valid.'); }

      if (action === 'items') {
        if (req.method !== 'GET') throw new Refusal(405, 'Not allowed.');
        if (!sessions.agent(id)) throw new Refusal(404, 'This person has left the floor.');
        const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 80));
        const before = url.searchParams.get('before');
        if (before && !/^\d{1,15}\.\d{1,6}$/.test(before)) throw new Refusal(400, 'This page of messages does not exist.');
        reply(res, sessions.items(id, { limit, before }));
        return;
      }
      if (action === 'live') {
        if (req.method !== 'GET') throw new Refusal(405, 'Not allowed.');
        if (!sessions.agent(id)) throw new Refusal(404, 'This person has left the floor.');
        startEvents(res);
        live.watch(id, res);
        return;
      }
      checkPage(req, host);
      // 401 tells the page to pair first. Opening the Claude app decides nothing, so it needs no key.
      if (action !== 'open' && !pairing.knows(req.headers['x-floor-key'])) throw new Refusal(401, 'This browser may only watch until you allow it.');
      const body = await readBody(req, PAGE_BODY);
      if (action === 'answer') reply(res, answers.answer(id, body));
      else if (action === 'message') reply(res, answers.message(id, body.text));
      else if (action === 'forget') reply(res, answers.forget(id, body.messageId));
      else reply(res, await answers.open(id));
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Refusal(405, 'Not allowed.');
    serveFile(req, res, pathname);
  }

  const server = http.createServer((req, res) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('cross-origin-resource-policy', 'same-origin');
    res.setHeader('cross-origin-opener-policy', 'same-origin');
    handle(req, res).catch((e) => {
      if (!(e instanceof Refusal)) console.error(e);
      if (res.headersSent) res.destroy();
      else fail(res, e.status ?? 500, e instanceof Refusal ? e.message : 'Something went wrong in the office server.');
    });
  });

  await listen(server, port);
  const actualPort = server.address().port;
  sessions.start();

  const stateFiles = { port: `${actualPort}\n`, 'hook-header': `x-floor-hook: ${hookToken}\n` };
  for (const [name, text] of Object.entries(stateFiles)) {
    fs.rmSync(path.join(stateDir, name), { force: true }); // so that the mode below always applies
    fs.writeFileSync(path.join(stateDir, name), text, { mode: 0o600 });
  }

  let closing = null;
  const close = () => (closing ??= new Promise((done) => {
    for (const [name, text] of Object.entries(stateFiles)) {
      const file = path.join(stateDir, name);
      // A second office may have started since and written its own.
      try { if (fs.readFileSync(file, 'utf8') === text) fs.rmSync(file); } catch { /* already gone */ }
    }
    clearInterval(ping);
    clearInterval(settingsCheck);
    clearTimeout(reloadTimer);
    pageWatch.close();
    sessions.stop();
    answers.stop();
    outbox.stop();
    line.stop();
    live.stop();
    for (const res of clients) res.end();
    server.close(() => done());
    setTimeout(() => server.closeAllConnections(), 100); // time for the hooks to hear "no decision"
  }));

  return { url: `http://127.0.0.1:${actualPort}`, port: actualPort, token, sessions, answers, outbox, error: problem(), hasAccount: !!account, close };
}

// --- small helpers -----------------------------------------------------------------------------------

/** Only our own files may run. Inline scripts in index.html, such as the import map, are allowed by their hash. */
function policyFor(html) {
  const hashes = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
  return [
    "default-src 'none'", `script-src 'self' ${hashes.join(' ')}`.trim(), "style-src 'self'", "img-src 'self' data: blob:", "font-src 'self'",
    "connect-src 'self'", "worker-src 'self' blob:", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
  ].join('; ');
}

function startEvents(res) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  res.flushHeaders(); // the page counts as connected before the first event
}

function reply(res, data) {
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(data));
}

function fail(res, status, message) {
  // The rest of a refused body is not read, so this line cannot be used again.
  res.writeHead(status, { 'content-type': 'application/json', connection: 'close' }).end(JSON.stringify({ error: message }));
}

async function readBody(req, max) {
  if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Refusal(415, 'Send this as JSON.');
  if (Number(req.headers['content-length']) > max) throw new Refusal(413, 'This is too long.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new Refusal(413, 'This is too long.');
    chunks.push(chunk);
  }
  let body = null;
  try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* answered below */ }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Refusal(400, 'This could not be read.');
  return body;
}

async function listen(server, first) {
  for (let port = first; ; port++) {
    try {
      await new Promise((ok, no) => { server.once('error', no).listen(port, '127.0.0.1', () => { server.off('error', no); ok(); }); });
      return;
    } catch (e) {
      if (e.code !== 'EADDRINUSE' || port >= Math.min(first + PORT_TRIES, 65_535)) throw e;
    }
  }
}

/** The address of the office that already uses this state folder, or null. A dead one left its files, but does not answer. */
export async function officeAt(stateDir) {
  try {
    const port = fs.readFileSync(path.join(stateDir, 'port'), 'utf8').trim();
    const [name, value] = fs.readFileSync(path.join(stateDir, 'hook-header'), 'utf8').trim().split(': ');
    const url = `http://127.0.0.1:${port}`;
    const res = await fetch(`${url}/hook/mine?session=x`, { headers: { [name]: value }, signal: AbortSignal.timeout(1000) });
    return res.ok ? url : null;
  } catch { return null; }
}

async function main() {
  let port;
  try { loadEnv(); port = portIn(process.env.PORT, DEFAULT_PORT); } catch (e) {
    console.error(`${e.message} The office does not start.`);
    process.exit(1);
  }
  const forPeople = (url) => url.replace('127.0.0.1', 'localhost'); // one name everywhere, or a browser has to be allowed twice
  // Two offices would share the state folder, and the chats would only talk to the newer one.
  const open = await officeAt(path.join(PROJECT, '.state'));
  if (open) {
    console.log(`The office is already open: ${forPeople(open)}\nIt keeps the settings it was started with. To use new ones, stop it with Ctrl+C in its own terminal and start it again.`);
    process.exit(0);
  }
  let office = await startServer({ port });
  console.log(`The Severed Floor is open: ${forPeople(office.url)}`);
  if (office.error) console.log(`${office.error}\nMade-up people work there meanwhile: ${forPeople(office.url)}/?demo=1`);
  if (!hooksInstalled()) console.log('You can look around. To answer from the page as well, see: npm run connect');
  else if (!lineInstalled()) console.log('To watch agents write and to wake the ones that sleep, run once more: npm run connect -- --yes');

  let closing = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => { closing = true; office.close().then(() => process.exit(0)); });
  // Nobody to show yet, so look again until there is. The page notices the new start and reloads itself.
  while (!office.hasAccount && !closing) {
    await new Promise((ok) => setTimeout(ok, LOOK_AGAIN));
    if (closing || !resolveAccount({ home: os.homedir() }).account) continue;
    const { port: same } = office;
    await office.close();
    if (!closing) office = await startServer({ port: same });
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) await main();
