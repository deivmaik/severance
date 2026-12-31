import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { resolveAccount, sessionsFolder } from '../server/account.mjs';
import { loadEnv, portIn } from '../server/env.mjs';
import { Sessions } from '../server/sessions.mjs';
import { makeOffice, PERSONAL, WORK, you } from './fixtures/office.mjs';

const named = { FLOOR_ACCOUNT: WORK.email };
const signIn = (dir, account) => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: account.email, accountUuid: account.accountUuid, organizationUuid: account.organizationUuid } }));
};
const idsOf = ({ account }) => account && [account.accountUuid, account.organizationUuid];
const ids = (account) => [account.accountUuid, account.organizationUuid];

/** Every path the code under test hands to fs. */
function recordPaths(t) {
  const seen = [];
  for (const name of ['readFileSync', 'readdirSync', 'statSync', 'existsSync', 'openSync', 'watch', 'realpathSync', 'createReadStream']) {
    const real = fs[name];
    t.mock.method(fs, name, (...args) => { seen.push(String(args[0])); return real.apply(fs, args); });
  }
  return seen;
}

test('with a named account, the folder of another one beside it is never opened, listed or looked up', (t) => {
  const office = makeOffice(t);
  const work = office.addSession({ title: 'Work', records: [you('Hello')] });
  const personal = office.addSession({ title: 'Private', account: PERSONAL, alive: false, cwd: path.join(office.root, 'private'), records: [you('Secret')] });
  const seen = recordPaths(t);

  const { account } = resolveAccount({ home: office.home, env: named });
  const sessions = new Sessions({ home: office.home, account });
  t.after(() => sessions.stop());
  sessions.start();
  assert.deepEqual(sessions.agents().map((a) => a.title), ['Work']);
  assert.equal(sessions.sessionByCliId(personal.cliId), null, 'its hooks are told no');
  assert.equal(sessions.sessionByCliId(work.cliId).id, work.id);

  assert.ok(seen.length > 5);
  const parent = path.join(office.home, 'Library/Application Support/Claude/claude-code-sessions');
  for (const p of seen) {
    assert.ok(!p.includes(PERSONAL.accountUuid) && !p.includes(personal.cliId), `touched ${p}`);
    assert.ok(p !== parent && p !== path.join(parent, WORK.accountUuid), `listed ${p}`);
  }
});

test('a named account is that one or nobody', (t) => {
  const { home, addSession } = makeOffice(t);
  addSession({ account: PERSONAL });
  const refused = (env) => {
    const { account, error } = resolveAccount({ home, env });
    assert.equal(account, null);
    assert.match(error, /Nothing is shown/);
    const sessions = new Sessions({ home, account });
    sessions.start();
    assert.deepEqual(sessions.agents(), []);
    assert.equal(sessions.sessionByCliId('anything'), null);
    sessions.stop();
  };
  assert.deepEqual(resolveAccount({ home, env: { FLOOR_ACCOUNT: ' Worker@Example.com ' } }), { account: WORK, error: null });
  refused({ FLOOR_ACCOUNT: 'someone@example.com' });
  refused({ FLOOR_ACCOUNT: `../../${WORK.organizationUuid}` });
  refused({ FLOOR_PROFILE: '~/.claude-second' });
  signIn(home, { ...PERSONAL, email: 'someone@example.com' });
  refused(named);
  signIn(home, { ...WORK, accountUuid: '../..' });
  refused(named);
  fs.writeFileSync(path.join(home, '.claude.json'), '{');
  refused(named);

  signIn(path.join(home, '.claude-second'), WORK);
  assert.deepEqual(resolveAccount({ home, env: { ...named, FLOOR_PROFILE: '~/.claude-second' } }), { account: WORK, error: null });
  assert.deepEqual(resolveAccount({ home, env: { FLOOR_PROFILE: path.join(home, '.claude-second') } }), { account: WORK, error: null });
  assert.deepEqual(idsOf(resolveAccount({ home, env: { FLOOR_ACCOUNT: ids(PERSONAL).join('/') } })), ids(PERSONAL), 'by the names of its folders');
  assert.deepEqual(idsOf(resolveAccount({ home, env: { FLOOR_ACCOUNT: `${ids(PERSONAL).join('/')}/` } })), ids(PERSONAL), 'and with a slash at the end');
  assert.deepEqual(resolveAccount({ home, env: { FLOOR_PROFILE: '.claude-second/' } }), { account: WORK, error: null }, 'a folder without ~ is one in your home folder');
  signIn(home, { ...WORK, email: 7 });
  refused(named);
});

test('without a name it is whoever uses the Claude app here, and it never guesses between two', (t) => {
  const { home, addSession } = makeOffice(t);
  const who = () => resolveAccount({ home, env: {} });
  assert.deepEqual(who(), { account: WORK, error: null }, 'signed in, no chats yet');
  fs.rmSync(path.join(home, '.claude.json'));
  assert.match(who().error, /no Claude chats/);

  addSession({ account: PERSONAL });
  assert.deepEqual(idsOf(who()), ids(PERSONAL), 'the only one with chats');
  signIn(home, WORK);
  assert.deepEqual(idsOf(who()), ids(PERSONAL), 'the terminal is signed in as someone who has none');
  addSession();
  assert.deepEqual(who(), { account: WORK, error: null }, 'two have chats, one is signed in');
  fs.rmSync(path.join(home, '.claude.json'));
  assert.equal(who().account, null);
  assert.match(who().error, /FLOOR_ACCOUNT in \.env\.local/);
  assert.ok(sessionsFolder(home, WORK).endsWith(ids(WORK).join('/')));
});

test('.env.local fills in what the terminal did not set, and may be missing', (t) => {
  const { root } = makeOffice(t);
  const file = path.join(root, '.env.local');
  t.after(() => { delete process.env.FLOOR_TEST_A; delete process.env.FLOOR_TEST_B; });
  loadEnv(file);
  process.env.FLOOR_TEST_A = 'terminal';
  fs.writeFileSync(file, 'FLOOR_TEST_A=file\n# note\nFLOOR_TEST_B=file\n');
  loadEnv(file);
  assert.deepEqual([process.env.FLOOR_TEST_A, process.env.FLOOR_TEST_B], ['terminal', 'file']);
});

test('a .env.local that is there but cannot be read stops the start, it is never ignored', (t) => {
  const { root } = makeOffice(t);
  const file = path.join(root, '.env.local');
  t.after(() => { delete process.env.FLOOR_TEST_C; });
  const text = 'FLOOR_TEST_C=mine\n';
  const refused = (put) => {
    fs.rmSync(file, { force: true, recursive: true });
    put();
    assert.throws(() => loadEnv(file), (e) => e.message.startsWith(file) && /cannot be read/.test(e.message));
    assert.equal(process.env.FLOOR_TEST_C, undefined);
  };
  refused(() => fs.writeFileSync(file, `\uFEFF${text}`, 'utf16le'));
  refused(() => fs.symlinkSync(path.join(root, 'gone'), file));
  refused(() => fs.mkdirSync(file));
  if (process.getuid() !== 0) refused(() => fs.writeFileSync(file, text, { mode: 0 })); // root may read everything
  fs.rmSync(file, { force: true });
  fs.writeFileSync(file, `\uFEFF${text}`);
  loadEnv(file);
  assert.equal(process.env.FLOOR_TEST_C, 'mine', 'the mark that some editors put in front is no part of the first name');
});

test('PORT is a port or it is refused', () => {
  assert.deepEqual([undefined, '', ' ', '5000', ' 1 ', '65535'].map((v) => portIn(v, 4777)), [4777, 4777, 4777, 5000, 1, 65535]);
  for (const wrong of ['abc', '0', '-5', '4753.5', '0x1292', '65536']) assert.throws(() => portIn(wrong, 4777), /PORT is .* whole number/);
});
