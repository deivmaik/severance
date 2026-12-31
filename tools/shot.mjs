// Dev only: opens a page in a throwaway headless Chrome, prints console output, and saves pictures.
// node tools/shot.mjs <url> <out.png> [--size 1440x900] [--wait 2500] [--eval "js"] [--steps steps.json]
// steps.json: [{ "eval": "js", "wait": 500, "shot": "b.png" }, { "keyDown": "w" }, { "keyUp": "w" }, { "click": [x, y] }]
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CHROME } from './chrome.mjs';
const [url, out, ...rest] = process.argv.slice(2);
const opt = (n, d) => { const i = rest.indexOf(`--${n}`); return i < 0 ? d : rest[i + 1]; };
const [w, h] = opt('size', '1440x900').split('x').map(Number);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const dir = await mkdtemp(path.join(os.tmpdir(), 'floor-shot-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, `--window-size=${w},${h}`, '--use-angle=metal', '--enable-gpu', '--no-first-run', '--use-mock-keychain', '--no-default-browser-check', '--disable-extensions', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let failed = false;
try {
  const ws = await new Promise((ok, no) => { let b = ''; chrome.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) ok(m[0]); }); setTimeout(() => no(new Error('Chrome did not start: ' + b)), 15000); });
  const port = new URL(ws).port;
  const tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const sock = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => { sock.onopen = r; });
  let id = 0; const wait = new Map();
  const send = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, { ok, no }); sock.send(JSON.stringify({ id, method, params })); });
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const p = wait.get(m.id); wait.delete(m.id); m.error ? p.no(new Error(m.error.message)) : p.ok(m.result); return; }
    if (m.method === 'Runtime.consoleAPICalled') console.log(`[${m.params.type}]`, m.params.args.map((a) => a.value ?? a.description ?? JSON.stringify(a.preview?.properties)).join(' '));
    if (m.method === 'Runtime.exceptionThrown') { failed = true; console.log('[EXCEPTION]', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); }
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') console.log('[log error]', m.params.entry.text, m.params.entry.url || '');
  };
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(Number(opt('wait', 2500)));
  const ev = async (js) => { const r = await send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) { failed = true; console.log('[eval error]', r.exceptionDetails.exception?.description); } else if (r.result.value !== undefined) console.log('=>', typeof r.result.value === 'string' ? r.result.value : JSON.stringify(r.result.value)); };
  const shot = async (f) => { const r = await send('Page.captureScreenshot', { format: 'png' }); await writeFile(f, Buffer.from(r.data, 'base64')); console.log('saved', f); };
  const key = (type, k) => send('Input.dispatchKeyEvent', { type, key: k, code: k.length === 1 ? `Key${k.toUpperCase()}` : k, windowsVirtualKeyCode: k.length === 1 ? k.toUpperCase().charCodeAt(0) : ({ Escape: 27, Enter: 13, Tab: 9, Shift: 16 })[k] || 0 });
  if (opt('eval')) { await ev(opt('eval')); await sleep(300); }
  if (out && out !== '-') await shot(out);
  if (opt('steps')) for (const s of JSON.parse(await readFile(opt('steps'), 'utf8'))) {
    if (s.eval) await ev(s.eval);
    if (s.keyDown) await key('keyDown', s.keyDown);
    if (s.keyUp) await key('keyUp', s.keyUp);
    if (s.click) for (const t of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type: t, x: s.click[0], y: s.click[1], button: 'left', clickCount: 1 });
    if (s.move) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: s.move[0], y: s.move[1] });
    if (s.type) await send('Input.insertText', { text: s.type });
    if (s.wait) await sleep(s.wait);
    if (s.shot) await shot(s.shot);
  }
} finally { chrome.kill(); await sleep(300); await rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => {}); }
process.exitCode = failed ? 1 : 0;
