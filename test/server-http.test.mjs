import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { withOurs } from '../server/connect.mjs';
import { agent, call, makeOffice, result, until, WORK, you } from './fixtures/office.mjs';
import { listen, openOffice, request } from './fixtures/server.mjs';

async function setup(t) {
  const files = makeOffice(t);
  const s = files.addSession({ records: [you('Go'), call('a', 'Read', { file_path: 'x.js' }), result('a', 'text'), agent('<b>Done</b>')] });
  return { files, s, office: await openOffice(t, files) };
}

test('the page gets its token and may run only our own scripts', async (t) => {
  const { office } = await setup(t);
  const page = await request(office, '/');
  assert.equal(page.status, 200);
  assert.ok(page.text.includes(`content="${office.token}"`));
  const policy = page.headers['content-security-policy'];
  assert.match(policy, /default-src 'none'; script-src 'self' 'sha256-[^']+'; style-src 'self';.*frame-ancestors 'none'/);
  assert.ok(policy.includes(createHash('sha256').update('{"imports":{}}').digest('base64')), 'the import map is allowed by its hash');
  assert.doesNotMatch(policy, /unsafe|\*|https?:/);
  assert.equal(page.headers['access-control-allow-origin'], undefined);
});

test('files: public and the two parts of three, nothing around them', async (t) => {
  const { files, office } = await setup(t);
  fs.writeFileSync(path.join(files.root, 'secret.js'), 'secret');
  fs.writeFileSync(path.join(files.publicDir, '.hidden.js'), 'secret');
  const script = await request(office, '/js/main.js');
  assert.deepEqual([script.status, script.headers['content-type']], [200, 'text/javascript; charset=utf-8']);
  assert.equal((await request(office, '/js/main.js', { headers: { 'if-none-match': script.headers.etag } })).status, 304);
  assert.equal((await request(office, '/vendor/three/build/three.module.js')).status, 200);
  for (const url of [
    '/../secret.js', '/js/../../secret.js', '/%2e%2e/secret.js', '/..%2fsecret.js', '/js/..%2f..%2fsecret.js', '/js/%2e%2e%2f%2e%2e%2fsecret.js', '/..%5csecret.js',
    '/.hidden.js', '/js', '/js/', '/js/main.js%00.html', '/%', '//secret.js', `/${encodeURI(files.root)}/secret.js`,
    '/vendor/three/package.json', '/vendor/three/build/..%2f..%2fsecret.js', '/vendor/three/build/../../secret.js', '/config.json', '/.state/hook-header',
  ]) {
    const res = await request(office, url);
    assert.ok(res.status === 404 || res.status === 400, `${url} gave ${res.status}`);
    assert.ok(!res.text.includes('secret') || res.json?.error);
  }
});

test('only this Mac, only our page, only with the token', async (t) => {
  const { s, office } = await setup(t);
  for (const host of ['evil.example', `evil.example:${office.port}`, '127.0.0.1', `127.0.0.1:${office.port + 1}`]) {
    assert.equal((await request(office, '/', { headers: { host } })).status, 403, host);
    assert.equal((await request(office, '/api/events', { headers: { host } })).status, 403, host);
  }
  assert.equal((await request(office, '/', { headers: { host: `localhost:${office.port}` } })).status, 200);
  assert.equal((await request(office, '/api/events', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);

  const status = async (headers, action = 'open') => (await office.call(s.id, action, {}, headers)).status;
  assert.equal(await status({}), 200);
  assert.equal(await status({ 'x-floor-token': 'wrong' }), 403);
  assert.equal(await status({ 'x-floor-token': office.token.replace(/.$/, 'x') }), 403);
  assert.equal(await status({ origin: 'https://evil.example' }), 403);
  assert.equal(await status({ origin: 'null' }), 403);
  assert.equal(await status({ origin: '' }), 403);
  assert.equal(await status({ 'content-type': 'text/plain' }), 415);
  assert.equal(office.opened.length, 1);
  assert.equal((await request(office, `/api/agents/${s.id}/open`)).status, 405);
});

test('hook addresses need the hook token and refuse browsers', async (t) => {
  const { files, s, office } = await setup(t);
  const token = fs.readFileSync(path.join(files.stateDir, 'hook-header'), 'utf8').trim().split(': ')[1];
  const mine = async (headers) => { const r = await request(office, `/hook/mine?session=${s.cliId}`, { headers }); return r.status === 200 ? r.text : r.status; };
  assert.equal(await mine({ 'x-floor-hook': token }), 'yes');
  assert.equal(await mine({}), 403);
  assert.equal(await mine({ 'x-floor-hook': office.token }), 403);
  assert.equal(await mine({ 'x-floor-hook': token, origin: office.url }), 403);
  for (const action of ['inbox', 'state', 'live', 'claim', 'done']) {
    const post = async (headers, session = s.cliId) => (await request(office, `/mod/${action}`, { method: 'POST', body: JSON.stringify({ session }), headers: { 'content-type': 'application/json', ...headers } })).status;
    assert.equal(await post({}), 403, action);
    assert.equal(await post({ 'x-floor-hook': office.token }), 403);
    assert.equal(await post({ 'x-floor-hook': token, origin: office.url }), 403);
    assert.equal(await post({ 'x-floor-hook': token }, 'nobody'), 403, 'not a chat of this account');
  }
  assert.equal((await request(office, '/hook/mine?session=nobody', { headers: { 'x-floor-hook': token } })).text, 'no');
});

test('bad requests get a plain sentence', async (t) => {
  const { s, office } = await setup(t);
  const refused = async (id, action, body, status, words) => {
    const res = await office.call(id, action, body);
    assert.equal(res.status, status);
    assert.match(res.json.error, words);
  };
  await refused('local_nobody', 'message', { text: 'Hi' }, 404, /left the floor/);
  await refused(s.id, 'message', { text: '  ' }, 400, /Write something/);
  await refused(s.id, 'message', { text: 7 }, 400, /Write something/);
  await refused(s.id, 'message', { text: 'x'.repeat(30_000) }, 413, /too long/);
  await refused(s.id, 'message', { text: 'x'.repeat(300_000) }, 413, /too long/);
  await refused(s.id, 'message', { text: 'Hi' }, 409, /cannot be reached from here/);
  await refused(s.id, 'forget', { messageId: 'x' }, 409, /no longer waiting/);
  await refused(s.id, 'answer', { pendingId: 'x', decision: 'allow' }, 409, /already answered/);
  assert.equal((await request(office, `/api/agents/${s.id}/items?before=../../x`)).status, 400);
  assert.equal((await request(office, '/api/nothing')).status, 404);
  assert.equal((await request(office, '/api/agents/local_nobody/live')).status, 404);
});

test('items come oldest first, with the outcome of each call', async (t) => {
  const { s, office } = await setup(t);
  const { json } = await request(office, `/api/agents/${s.id}/items?limit=2`);
  assert.equal(json.more, true);
  assert.deepEqual(json.items.map((i) => [i.kind, i.text]), [['tool', 'Reading x.js'], ['agent', '<b>Done</b>']]);
  const older = await request(office, `/api/agents/${s.id}/items?limit=2&before=${json.items[0].id}`);
  assert.deepEqual([older.json.more, older.json.items.map((i) => i.text)], [false, ['Go']]);
  const tool = json.items.find((i) => i.kind === 'tool');
  assert.deepEqual([tool.tool, tool.ok, tool.detail], ['Read', true, 'file_path: x.js\n\nResult:\ntext']);
});

test('the stream: a snapshot, then changes, reloads and the hook state', async (t) => {
  const { files, s, office } = await setup(t);
  const { events, close } = listen(office);
  t.after(close);
  const got = (name, check = () => true) => until(() => events.find((e) => e.name === name && check(e.data)), name, 8000);
  const { data, id } = await got('snapshot');
  assert.deepEqual([data.agents.map((a) => a.id), data.connected, data.account, data.error], [[s.id], false, WORK.email, null]);

  s.say(agent('More'));
  await got('agent', (d) => d.agent.preview.at(-1).text === 'More');
  fs.writeFileSync(path.join(files.publicDir, 'js/main.js'), 'export default 1;\n');
  await got('reload');
  fs.writeFileSync(files.settings, JSON.stringify(withOurs({})));
  await got('connected', (d) => d.connected === true);
  s.set({ isArchived: true });
  await got('remove', (d) => d.id === s.id);

  const same = listen(office, { 'last-event-id': id });
  const old = listen(office, { 'last-event-id': 'before-the-restart' });
  t.after(() => { same.close(); old.close(); });
  await until(() => same.events.length && old.events.length > 1);
  assert.deepEqual([same.events.map((e) => e.name), old.events.map((e) => e.name)], [['snapshot'], ['reload', 'snapshot']]);
});

test('a taken port moves the server to the next one', async (t) => {
  const { office } = await setup(t);
  const second = await openOffice(t, makeOffice(t), { port: office.port });
  assert.ok(second.port > office.port);
});
