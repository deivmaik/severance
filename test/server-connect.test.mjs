import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { hooksInstalled, lineInstalled, withOurs } from '../server/connect.mjs';
import { makeOffice } from './fixtures/office.mjs';

const SCRIPT = path.resolve(import.meta.dirname, '../server/connect.mjs');
const MOD = path.resolve(import.meta.dirname, '../mod');
const BEFORE = {
  model: 'opus',
  hooks: {
    SessionStart: [{ hooks: [{ type: 'command', command: 'echo hi', timeout: 5 }] }],
    Stop: [{ matcher: '', hooks: [{ type: 'command', command: 'say done' }] }],
  },
  permissions: { allow: ['Bash(ls:*)'] },
};

function setup(t, text = JSON.stringify(BEFORE, null, 4)) {
  const { settings: file } = makeOffice(t);
  if (text !== null) fs.writeFileSync(file, text, { mode: 0o640 });
  return {
    file,
    read: () => fs.readFileSync(file, 'utf8'),
    files: () => fs.readdirSync(path.dirname(file)).filter((n) => n.startsWith('settings.json')),
    // FLOOR_SETTINGS is always set here: these tests must never reach the real settings.
    run: (...args) => promisify(execFile)(process.execPath, [SCRIPT, ...args], { env: { ...process.env, FLOOR_SETTINGS: file } }),
  };
}

test('without a flag it only shows what it would add', async (t) => {
  const { run, read, files } = setup(t);
  const before = read();
  const { stdout } = await run();
  assert.match(stdout, /"PermissionRequest"[\s\S]*floor-hook\.sh' permission[\s\S]*"asyncRewake": true[\s\S]*"CLAUDE_CODE_PLUGIN_DIRS": "[^"]*\/mod"[\s\S]*Nothing was changed/);
  assert.match(stdout, /three things[\s\S]*All three run in every Claude Code session on this Mac, talk to 127\.0\.0\.1 only and never call a model/);
  assert.equal(read(), before);
  assert.deepEqual(files(), ['settings.json']);
});

test('--yes keeps everything, makes a backup, and does nothing the second time; --remove takes only ours out', async (t) => {
  const { run, read, files, file } = setup(t);
  const before = read();
  await run('--yes');
  const now = JSON.parse(read());
  assert.deepEqual([hooksInstalled(file), lineInstalled(file)], [true, true]);
  assert.deepEqual({ ...now, hooks: null }, { ...BEFORE, hooks: null, env: { CLAUDE_CODE_PLUGIN_DIRS: MOD } });
  assert.deepEqual(now.hooks.SessionStart, BEFORE.hooks.SessionStart);
  assert.deepEqual(now.hooks.Stop[0], BEFORE.hooks.Stop[0]);
  assert.deepEqual(now.hooks.Stop[1].hooks[0].timeout, 86400);
  assert.equal(now.hooks.PermissionRequest.length, 1);
  assert.equal(fs.statSync(file).mode & 0o777, 0o640);
  const backup = files().find((n) => n.includes('before-floor'));
  assert.equal(fs.readFileSync(path.join(path.dirname(file), backup), 'utf8'), before);

  const after = read();
  assert.match((await run('--yes')).stdout, /Already connected/);
  assert.equal(read(), after);
  assert.equal(files().length, 2);

  await run('--remove');
  assert.equal(read().trim(), before.trim());
  assert.deepEqual([hooksInstalled(file), lineInstalled(file)], [false, false]);
  assert.match((await run('--remove')).stdout, /Nothing to do/);
});

test('the line joins the folders of others, and leaves them there', async (t) => {
  const env = { EDITOR: 'vim', CLAUDE_CODE_PLUGIN_DIRS: '/theirs/one:~/two' };
  const { run, read, file } = setup(t, JSON.stringify({ env, hooks: withOurs({}).hooks }));
  assert.deepEqual([hooksInstalled(file), lineInstalled(file)], [true, false], 'the hooks alone still count as connected');
  const { stdout } = await run();
  assert.match(stdout, /one thing, the line,[\s\S]*stay there: \/theirs\/one, ~\/two[\s\S]*It runs in every Claude Code session/);
  assert.doesNotMatch(stdout, /PermissionRequest/);
  assert.match((await run('--yes')).stdout, /Added the line to/);
  assert.deepEqual(JSON.parse(read()), { env: { ...env, CLAUDE_CODE_PLUGIN_DIRS: `/theirs/one:~/two:${MOD}` }, hooks: withOurs({}).hooks });
  await run('--remove');
  assert.deepEqual(JSON.parse(read()), { env });
});

test('entries of an older copy of the project are replaced, not doubled', async (t) => {
  const old = { hooks: { Stop: [{ hooks: [{ type: 'command', command: "'/old/hooks/floor-hook.sh' stop" }, { type: 'command', command: 'mine' }] }] }, env: { CLAUDE_CODE_PLUGIN_DIRS: '/old/mod:/other/mod' } };
  const { run, read } = setup(t, JSON.stringify(old));
  await run('--yes');
  const commands = JSON.parse(read()).hooks.Stop.flatMap((g) => g.hooks.map((h) => h.command));
  assert.equal(commands.length, 2);
  assert.equal(commands[0], 'mine');
  assert.ok(!commands.some((c) => c.includes('/old/')));
  assert.equal(JSON.parse(read()).env.CLAUDE_CODE_PLUGIN_DIRS, `/other/mod:${MOD}`);
});

test('a missing file is made, a broken one is left alone', async (t) => {
  const missing = setup(t, null);
  await missing.run('--yes');
  assert.equal(hooksInstalled(missing.file), true);
  assert.deepEqual(missing.files(), ['settings.json']);

  for (const text of ['{ "a": 1, }', '[]', '{"hooks":{"Stop":"x"}}', '{"hooks":[[]]}', '{"env":[]}', '{"env":{"CLAUDE_CODE_PLUGIN_DIRS":["/a"]}}']) {
    const broken = setup(t, text);
    await assert.rejects(broken.run('--yes'), /nothing was changed/);
    assert.equal(broken.read(), text);
  }
  await assert.rejects(missing.run('--force'), /Use no flag/);
});

test('a link stays a link', async (t) => {
  const { file, run } = setup(t, null);
  const target = path.join(path.dirname(file), 'dotfiles.json');
  fs.symlinkSync('dotfiles.json', file);
  await assert.rejects(run('--yes'), /a file that is not there, so nothing was changed/);
  assert.equal(fs.existsSync(target), false);
  fs.writeFileSync(target, '{"model":"opus"}');
  await run('--yes');
  assert.equal(fs.lstatSync(file).isSymbolicLink(), true);
  assert.deepEqual([hooksInstalled(target), JSON.parse(fs.readFileSync(target, 'utf8')).model], [true, 'opus']);
});
