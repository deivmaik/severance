// Works out the bounced light of the office upstairs and writes public/assets/upstairs-light.bin. Run it again after any
// shape up there has changed: node tools/bake-upstairs.mjs [--rays 1024] [--parts hall,garden] [--out file]
// It opens dev/bake.html in a throwaway headless Chrome and lets the graphics chip do the work.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CHROME } from './chrome.mjs';

const root = path.resolve(import.meta.dirname, '..');
const opt = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const out = path.resolve(opt('out', path.join(root, 'public/assets/upstairs-light.bin')));
const port = 4700 + Math.floor(Math.random() * 200);
const started = Date.now();

const dir = await mkdtemp(path.join(os.tmpdir(), 'floor-bake-'));
const server = spawn(process.execPath, [path.join(root, 'tools/static.mjs'), String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--window-size=400,300', '--use-angle=metal', '--enable-gpu', '--no-first-run', '--use-mock-keychain', '--no-default-browser-check', '--disable-extensions', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
try {
  await new Promise((ok) => server.stdout.once('data', ok));
  const address = await new Promise((ok, no) => { let b = ''; chrome.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error(`Chrome did not start: ${b}`)), 20000); });
  const tab = (await (await fetch(`http://127.0.0.1:${new URL(address).port}/json`)).json()).find((t) => t.type === 'page');
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok) => { socket.onopen = ok; });
  let id = 0;
  const waiting = new Map();
  const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); socket.send(JSON.stringify({ id, method, params })); });
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result); }
    if (m.method === 'Runtime.consoleAPICalled') console.log(m.params.args.map((a) => a.value ?? a.description).join(' '));
    if (m.method === 'Runtime.exceptionThrown') console.log(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  const ask = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/dev/bake.html?rays=${opt('rays', '1024')}${opt('parts') ? `&parts=${opt('parts')}` : ''}` });
  while (!(await ask('!!window.baking').catch(() => false))) await new Promise((ok) => setTimeout(ok, 200));
  const count = await ask('window.baking.then((parts) => (window.parts = parts).length)');
  const parts = [];
  for (let i = 0; i < count; i++) parts.push(Buffer.from(await ask(`window.parts[${i}]`), 'base64'));
  const file = Buffer.concat(parts);
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, file);
  console.log(`${path.relative(process.cwd(), out)}: ${(file.length / 1e6).toFixed(2)} MB, ${((Date.now() - started) / 1000).toFixed(0)} s in all`);
} finally {
  chrome.kill();
  server.kill();
  await new Promise((ok) => setTimeout(ok, 300));
  await rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
}
process.exit();
