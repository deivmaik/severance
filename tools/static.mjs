// Dev only: serves public/, dev/ and three, so one module can be looked at on its own. Nothing else in this folder.
import http from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const open = ['public', 'dev', 'node_modules/three'].map((d) => path.join(root, d) + path.sep);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
const port = Number(process.argv[2] || 4650);
http.createServer(async (req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  if (p.startsWith('/vendor/three/')) p = p.replace('/vendor/three/', '/node_modules/three/');
  else if (!p.startsWith('/dev/') && !p.startsWith('/node_modules/')) p = '/public' + (p === '/' ? '/index.html' : p);
  if (p === '/dev/') {
    const pages = (await readdir(path.join(root, 'dev'))).filter((n) => n.endsWith('.html'));
    res.writeHead(200, { 'content-type': 'text/html' }).end(`<!doctype html><title>dev</title>${pages.map((n) => `<p><a href="/dev/${n}">${n}</a>`).join('')}`);
    return;
  }
  const file = path.join(root, p);
  if (!open.some((dir) => file.startsWith(dir))) { res.writeHead(403).end(); return; }
  try { const b = await readFile(file); res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(b); }
  catch { res.writeHead(404).end('not found'); }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/dev/`));
