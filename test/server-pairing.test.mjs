import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { makeOffice } from './fixtures/office.mjs';
import { openOffice } from './fixtures/server.mjs';
import { withOurs } from '../server/connect.mjs';

const setup = async (t, options) => {
  const files = makeOffice(t);
  const s = files.session?.({ title: 'A' }) ?? null;
  return { files, s, office: await openOffice(t, files.paths ?? files, options) };
};
const id = `local_${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}`;

test('nothing can be answered or written without a key, and the page is told to pair', async (t) => {
  const { office } = await setup(t, { askPerson: async () => false });
  for (const action of ['answer', 'message', 'forget']) {
    for (const key of ['', 'x', 'a'.repeat(64)]) assert.equal((await office.call(id, action, {}, { 'x-floor-key': key })).status, 401);
  }
});
test('no key when the person says no, and no second dialog right after', async (t) => {
  let asked = 0;
  const { office } = await setup(t, { askPerson: async () => { asked++; return false; } });
  const refused = await office.pair();
  assert.deepEqual([refused.status, refused.json.error], [403, 'This browser may only watch until you allow it in the dialog.']);
  assert.equal((await office.pair()).status, 403);
  assert.equal(asked, 1);
});
test('one dialog at a time', async (t) => {
  let answer;
  const { office } = await setup(t, { askPerson: () => new Promise((r) => { answer = r; }) });
  const first = office.pair();
  while (!answer) await new Promise((r) => setTimeout(r, 5));
  assert.equal((await office.pair()).status, 409);
  answer(true);
  assert.match((await first).json.key, /^[0-9a-f]{64}$/);
});
test('pairing needs the page token and our own origin, and only a hash is stored', async (t) => {
  let asked = 0;
  const { files, office } = await setup(t, { askPerson: async () => { asked++; return true; } });
  assert.equal((await office.pair({ 'x-floor-token': 'wrong' })).status, 403);
  assert.equal((await office.pair({ origin: 'https://evil.example' })).status, 403);
  assert.equal(asked, 0);
  const { key } = (await office.pair()).json;
  const saved = fs.readFileSync(path.join((files.paths ?? files).stateDir, 'browsers.json'), 'utf8');
  assert.ok(!saved.includes(key));
  assert.notEqual((await office.call(id, 'message', { text: 'x' }, { 'x-floor-key': key })).status, 401);
});
test('the installed command does nothing when the project is gone, and passes exit 2 through', () => {
  const { command } = withOurs({}).hooks.Stop[0].hooks[0];
  assert.equal(spawnSync('/bin/sh', ['-c', command.replaceAll('floor-hook.sh', 'gone.sh')], { input: '{}' }).status, 0);
  assert.equal(spawnSync('/bin/sh', ['-c', command.replace(/\/bin\/sh .*/, "/bin/sh -c 'exit 2'")]).status, 2);
});
