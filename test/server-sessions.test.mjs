import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { departmentOf, modelLabel, toolLine } from '../server/describe.mjs';
import { Sessions } from '../server/sessions.mjs';
import { agent, call, makeOffice, QUESTION, result, until, WORK, you } from './fixtures/office.mjs';

const MINUTE = 60_000;

/** Sessions without timers and file events: the test decides when to look and what time it is. */
function lookAt(t, office) {
  let shift = 0;
  const sessions = new Sessions({ home: office.home, account: WORK, watch: false, now: () => Date.now() + shift });
  t.after(() => sessions.stop());
  return {
    sessions,
    later(ms) { shift += ms; },
    see(id) { sessions.look(); return sessions.agent(id); },
  };
}

test('status follows the turn: working, done, then idle', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Paint the wall'), call('a', 'Read', { file_path: '/x/layout.js' })] });
  const { see, later } = lookAt(t, office);
  s.openTurn();
  let a = see(s.id);
  assert.equal(a.status, 'working');
  assert.equal(a.statusText, 'Reading layout.js');
  assert.equal(a.modelLabel, 'Opus 5.6');
  assert.deepEqual(a.preview, [{ kind: 'you', text: 'Paint the wall' }, { kind: 'tool', text: 'Reading layout.js' }]);
  assert.equal(a.canReply, 'app', 'no hooks, so only the app can answer');

  s.say(result('a'), agent('Painted.'));
  s.closeTurn();
  a = see(s.id);
  assert.equal(a.status, 'done');
  assert.equal(a.tokens, 1000);
  later(31 * MINUTE);
  assert.equal(see(s.id).status, 'idle');
});

test('a turn left open by an app that quit does not work forever', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ alive: false, records: [you('Go')], turnOpenAt: Date.now() });
  const { see, later } = lookAt(t, office);
  assert.equal(see(s.id).status, 'working');
  later(5 * MINUTE);
  assert.notEqual(see(s.id).status, 'working');
});

test('a waiting question is shown until it is answered', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Go'), call('q', 'AskUserQuestion', QUESTION)] });
  const { see } = lookAt(t, office);
  s.openTurn();
  let a = see(s.id);
  assert.equal(a.status, 'needs_you');
  assert.equal(a.pending.kind, 'question');
  assert.equal(a.pending.answerable, false, 'nobody holds the line, so it is for the app');
  assert.deepEqual(a.pending.questions, QUESTION.questions);
  s.say(result('q', 'done', { toolUseResult: { answers: { 'Which color?': 'Green' } } }));
  a = see(s.id);
  assert.equal(a.pending, null);
  assert.equal(a.status, 'working');
});

test('a plan and a permission prompt count as waiting too', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Go'), call('p', 'ExitPlanMode', { plan: '# Plan' })] });
  const { see } = lookAt(t, office);
  s.openTurn();
  assert.equal(see(s.id).pending.plan, '# Plan');
  s.say(result('p'), call('b', 'Bash', { command: 'rm x', description: 'Remove x' }));
  s.process('waiting');
  const a = see(s.id);
  assert.equal(a.status, 'needs_you');
  assert.deepEqual([a.pending.kind, a.pending.tool, a.pending.summary, a.pending.answerable], ['permission', 'Bash', 'Removing x', false]);
});

test('a turn that ends with a question needs you, and the next turn clears it', (t) => {
  const office = makeOffice(t);
  const wrap = call('w', 'mcp__ccd_turn__wrap_up', { recap: 'All painted.', ask: 'Open a PR?', actions: [{ label: 'Yes, open it' }, { action: 'create_pr' }] });
  const s = office.addSession({ records: [you('Go'), wrap, result('w'), agent('All painted.')] });
  const { see } = lookAt(t, office);
  s.closeTurn();
  let a = see(s.id);
  assert.equal(a.status, 'needs_you');
  assert.deepEqual([a.pending.kind, a.pending.ask, a.pending.actions], ['ask', 'Open a PR?', ['Yes, open it', 'Create a PR']]);
  s.say(you('No thanks'));
  s.openTurn();
  a = see(s.id);
  assert.equal(a.pending, null);
  s.say(call('w2', 'mcp__ccd_turn__wrap_up', { recap: 'Fine.' }), result('w2'), agent('Fine.'));
  s.closeTurn();
  assert.equal(see(s.id).status, 'done');
});

test('an API error at the end of a turn is a failure', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Go'), agent('You hit your limit', { isApiErrorMessage: true, error: 'rate_limit' })] });
  const { see } = lookAt(t, office);
  s.closeTurn();
  const a = see(s.id);
  assert.equal(a.status, 'failed');
  assert.equal(a.statusText, 'Stopped by an error: You hit your limit');
});

test('archived and deleted sessions leave the floor', (t) => {
  const office = makeOffice(t);
  const [a, b] = [office.addSession(), office.addSession()];
  office.addSession({ isArchived: true });
  const { sessions } = lookAt(t, office);
  const gone = [];
  sessions.on('remove', (id) => gone.push(id));
  sessions.look();
  assert.deepEqual(sessions.agents().map((x) => x.id).sort(), [a.id, b.id].sort());
  a.set({ isArchived: true });
  fs.rmSync(b.recordFile);
  sessions.look();
  assert.deepEqual(gone.sort(), [a.id, b.id].sort());
  assert.deepEqual(sessions.agents(), []);
});

test('helpers: they work, finish, stay a moment, and make their session a manager', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Go'), call('h', 'Agent', { description: 'Sweep' })] });
  const { see, later, sessions } = lookAt(t, office);
  s.openTurn();
  assert.equal(see(s.id).isOrchestrator, false);

  const plain = s.addHelper('aaa', { meta: { description: 'Sweep the hall' }, records: [call('x', 'WebSearch', { query: 'brooms' })] });
  const team = s.addHelper('bbb', { workflow: 'wf_1', records: [agent('Hm')] });
  fs.writeFileSync(team.journal, '{"type":"launched"}\n{"type":"started","agentId":"bbb","label":"b"}\n');
  let boss = see(s.id);
  assert.equal(boss.isOrchestrator, true);
  assert.equal(boss.statusText, 'Waiting for 2 helpers');
  assert.deepEqual(boss.childIds.length, 2);
  const id = `sub:${s.id}:aaa`;
  const helper = sessions.agent(id);
  assert.deepEqual([helper.parentId, helper.title, helper.status, helper.statusText, helper.modelLabel, helper.canReply, helper.departmentId],
    [s.id, 'Sweep the hall', 'working', 'Searching the web', 'Haiku 5.5', 'app', boss.departmentId]);
  assert.equal(sessions.items(id, { limit: 5 }).items.length, 1);

  plain.finish();
  fs.appendFileSync(team.journal, '{"type":"failed","agentId":"bbb"}\n');
  s.closeTurn();
  boss = see(s.id);
  assert.equal(boss.status, 'done');
  assert.equal(sessions.agent(id).status, 'done');
  assert.equal(sessions.agent(`sub:${s.id}:bbb`).status, 'failed');
  later(95_000);
  boss = see(s.id);
  assert.deepEqual(boss.childIds, []);
  assert.equal(sessions.agent(id), null);
  assert.equal(boss.isOrchestrator, true, 'for ten minutes more');
  later(10 * MINUTE);
  assert.equal(see(s.id).isOrchestrator, false);
});

test('a session whose turn ended still works while its helpers do, and quiet helpers end', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Go'), agent('They are on it.')] });
  s.addHelper('ccc', { records: [call('x', 'Read', { file_path: 'a.js' })] });
  const { see, later } = lookAt(t, office);
  s.closeTurn();
  const a = see(s.id);
  assert.deepEqual([a.status, a.statusText], ['working', 'Waiting for 1 helper']);
  later(13 * MINUTE);
  assert.equal(see(s.id).status, 'done');
});

test('a helper that waits for your OK stays until it is answered, and works on after that', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Go'), agent('They are on it.')] });
  s.addHelper('ddd', { records: [call('x', 'Bash', { command: 'ls' })] });
  const { see, later, sessions } = lookAt(t, office);
  const id = `sub:${s.id}:ddd`;
  let question = { id: 'p', kind: 'permission', tool: 'Bash', answerable: true, since: Date.now() };
  sessions.desk = { ...sessions.desk, pendingFor: (agentId) => (agentId === id ? question : null) };
  s.closeTurn();
  see(s.id);
  for (let hour = 0; hour < 10; hour++) {
    later(60 * MINUTE);
    see(s.id);
    assert.equal(sessions.agent(id)?.status, 'needs_you');
  }
  question = null;
  later(5 * MINUTE);
  see(s.id);
  assert.equal(sessions.agent(id).status, 'working');
  later(8 * MINUTE);
  see(s.id);
  assert.notEqual(sessions.agent(id)?.status, 'working');
});

test('no more than 40 helpers per session', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Go')] });
  for (let i = 0; i < 45; i++) s.addHelper(`h${i}`, { records: [agent('Hi')] });
  assert.equal(lookAt(t, office).see(s.id).childIds.length, 40);
});

test('changes on disk arrive by themselves, and only when something changed', async (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Go')] });
  const sessions = new Sessions({ home: office.home, account: WORK });
  t.after(() => sessions.stop());
  const seen = [];
  sessions.on('agent', (a) => seen.push(a));
  sessions.start();
  await new Promise((r) => setTimeout(r, 300)); // let the file events of the setup pass
  seen.length = 0;
  sessions.look();
  sessions.look();
  assert.equal(seen.length, 0);
  s.say(agent('A new line'));
  await until(() => seen.some((a) => a.preview.at(-1).text === 'A new line'), 'the new line', 3000); // sooner than the slow timer
  const fresh = office.addSession({ title: 'Just started', alive: false });
  assert.equal(sessions.sessionByCliId(fresh.cliId)?.id, fresh.id, 'a hook can ask about a session before its file event came');
});

test('the page hears that a step is over, also when nothing else changed', (t) => {
  const office = makeOffice(t);
  const s = office.addSession({ records: [you('Go'), call('a', 'Read', { file_path: '/x/a.js' })] });
  const { sessions, see } = lookAt(t, office);
  s.openTurn();
  assert.equal(see(s.id).running, 1);
  const told = [];
  sessions.on('agent', (a) => told.push(a.running));
  s.say(result('a'));
  see(s.id);
  assert.deepEqual(told, [0]);
});

test('departments are the repositories that own the folders', (t) => {
  const { root } = makeOffice(t);
  const repo = path.join(root, 'ios-photo-kit');
  const tree = path.join(root, 'elsewhere', 'wt');
  fs.mkdirSync(path.join(repo, '.git/worktrees/wt'), { recursive: true });
  fs.mkdirSync(path.join(repo, 'Sources/UI'), { recursive: true });
  fs.mkdirSync(tree, { recursive: true });
  fs.writeFileSync(path.join(tree, '.git'), `gitdir: ${repo}/.git/worktrees/wt\n`);
  const expected = { departmentId: 'ios-photo-kit', department: 'iOS Photo Kit' };
  for (const cwd of [repo, path.join(repo, 'Sources/UI'), tree, path.join(root, 'ios-photo-kit/.claude/worktrees/gone')]) assert.deepEqual(departmentOf(cwd, root), expected, cwd);
  assert.deepEqual(departmentOf('/gone/api-docs/.claude/worktrees/x', root), { departmentId: 'api-docs', department: 'API Docs' });
  assert.equal(departmentOf('/a/garden-diary', root).department, 'Garden Diary');
  assert.equal(departmentOf('/a/PhotoDiary', root).department, 'Photo Diary');
  assert.equal(departmentOf('/a/scratch-workspaces/1/2/scratch-3', root).department, 'Special Projects');
});

test('tool calls read like plain words', () => {
  const line = (name, input = {}) => toolLine(name, input);
  assert.equal(line('Bash', { command: 'x', description: 'Run the tests' }), 'Running the tests');
  assert.equal(line('Bash', { command: 'cd a && npm test' }), 'Running tests');
  assert.equal(line('Bash', { command: 'cd a && git status' }), 'Running git');
  assert.equal(line('Bash', {}), 'Running a command');
  assert.equal(line('mcp__plugin_design_figma__use_figma'), 'Using Figma');
  assert.equal(line('mcp__77777777-7777-4777-8777-777777777777__search_screens'), 'Using Search Screens');
  assert.equal(line('constructor'), 'Using Constructor');
  assert.equal(line('WebFetch', { url: 'https://example.com/a?b=c' }), 'Reading example.com');
  assert.deepEqual(['claude-opus-5-6', 'claude-haiku-5-5-20260101', 'claude-sonnet-5', 'claude-opus-5-6[1m]', undefined].map(modelLabel), ['Opus 5.6', 'Haiku 5.5', 'Sonnet 5', 'Opus 5.6', 'Claude']);
});
