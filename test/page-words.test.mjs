// What the laptop and the phone make of what the server says. The server's own words come from the real server code.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isSilent } from '../public/js/panel/log.js';
import { toolTitle } from '../public/js/panel/steps.js';
import { grown, hasLines, isAnswered, isRead, notSent } from '../public/js/panel/text.js';
import { messageOf } from '../public/js/phone.js';
import { agent, call, makeOffice, result, you } from './fixtures/office.mjs';
import { openDesk, PretendResponse } from './fixtures/server.mjs';

const refusalOf = (run) => { try { run(); } catch (e) { return e; } throw new Error('It was not refused'); };

test('a second answer to the same request is not a failure', (t) => {
  const files = makeOffice(t);
  const s = files.addSession({ records: [you('Go')] });
  s.openTurn();
  const desk = openDesk(t, files);
  desk.answers.holdPermission(desk.sessions.session(s.id), { tool_name: 'Bash', tool_input: { command: 'ls' } }, new PretendResponse());
  const pendingId = desk.agent(s).pending.id;
  desk.answers.answer(s.id, { pendingId, decision: 'deny' });
  const late = refusalOf(() => desk.answers.answer(s.id, { pendingId, decision: 'allow' }));
  assert.equal(isAnswered(late), true);
  assert.equal(isAnswered(refusalOf(() => desk.answers.message(s.id, ''))), false);
});

test('a message that cannot be taken back has arrived', (t) => {
  const files = makeOffice(t);
  const s = files.addSession({ records: [you('Go'), agent('Done.')], lastTurnEdgeAt: Date.now() - 60_000 });
  const desk = openDesk(t, files);
  desk.ask(s);
  desk.answers.message(s.id, 'Hello');
  assert.equal(isRead(refusalOf(() => desk.answers.forget(s.id, desk.agent(s).outbox[0].id))), true, 'Claude has it');
  assert.equal(isRead(refusalOf(() => desk.answers.forget(s.id, 'x'))), true, 'it is in the conversation');
  assert.equal(isRead(refusalOf(() => desk.answers.forget('nobody', 'x'))), false);
  assert.equal(isRead(Object.assign(new Error('A dialog on this Mac is already waiting for your answer.'), { status: 409 })), false);
});

test('"Writing" only when nothing else says what goes on', (t) => {
  const files = makeOffice(t);
  const s = files.addSession({ records: [you('Go')] });
  s.openTurn();
  const desk = openDesk(t, files);
  assert.equal(isSilent(desk.agent(s)), true);
  s.say(call('a', 'Read', { file_path: 'a.js' }));
  desk.later(1000);
  assert.equal(isSilent(desk.agent(s)), false, 'a tool runs, and its line says so');
  s.say(result('a'));
  desk.later(1000);
  assert.equal(isSilent(desk.agent(s)), true);
  s.say(call('b', 'Agent', { description: 'Sweep the hall' }), result('b'));
  s.addHelper('aaa', { records: [agent('Hm')] });
  desk.later(1000);
  assert.equal(desk.agent(s).status, 'working');
  assert.equal(isSilent(desk.agent(s)), false, desk.agent(s).statusText);
  assert.equal(isSilent({ status: 'done', running: 0, statusText: 'Finished' }), false);
});

test('a very long answer keeps its beginning', () => {
  const all = Array.from({ length: 900 }, (_, i) => `Line ${i} of the answer.`).join('\n');
  let text = '';
  for (let at = 0; at < all.length; at += 700) text = grown(text, all.slice(0, at + 700).slice(-6000)); // the server keeps the newest part
  assert.equal(text, all);
  assert.equal(grown('Hello wor', 'Hello world'), 'Hello world');
  assert.equal(grown('', 'Hello'), 'Hello');
  assert.equal(grown('One text', 'Another one'), 'Another one');
});

test('a short message is only found as a line of its own', () => {
  assert.equal(hasLines('yes', 'yes'), true);
  assert.equal(hasLines('First\n\nyes', 'yes'), true, 'two that arrived as one');
  assert.equal(hasLines('yes, but not today', 'yes'), false);
});

test('after a timeout nobody claims that it was not sent', () => {
  assert.equal(notSent(new Error('The office is not running.')), 'Not sent. The office is not running.');
  assert.equal(notSent(Object.assign(new Error('This may not have arrived.'), { unsure: true })), 'This may not have arrived.');
});

test('names of tools for a person', () => {
  assert.equal(toolTitle('Bash'), 'Bash');
  assert.equal(toolTitle('mcp__Claude_Browser__browser_batch'), 'browser batch in Claude Browser');
  assert.equal(toolTitle('mcp__plugin_design_figma__use_figma'), 'use figma in design figma');
  assert.equal(toolTitle('mcp__77777777-7777-4777-8777-777777777777__update'), 'update');
});

test('the phone takes only what is short and complete', () => {
  const ask = (more) => messageOf({ kind: 'permission', answerable: true, tool: 'Bash', summary: 'npm test', detail: 'command: npm test', ...more });
  assert.deepEqual(ask().choices.map((c) => [c.label, c.body.decision]), [['Deny', 'deny'], ['Allow', 'allow']]);
  for (const more of [{ cut: true }, { detail: '' }, { detail: 'x'.repeat(400) }, { detail: 'x\n'.repeat(20) }, { answerable: false }]) {
    assert.deepEqual(ask(more).choices, [], JSON.stringify(more).slice(0, 40));
    assert.ok(ask(more).why);
  }
  assert.ok(ask({ detail: 'rm \u202egnp.x' }).code.includes('\\u202e'), 'hidden characters are spelled out');

  const question = (q, more = []) => messageOf({ kind: 'question', answerable: true, questions: [{ question: 'Which color?', multiSelect: false, options: [{ label: 'Green' }, { label: 'White' }], ...q }, ...more] });
  assert.deepEqual(question().choices[1].body, { answers: { 'Which color?': 'White' } });
  assert.deepEqual(question({ multiSelect: true }).choices, []);
  assert.deepEqual(question({ options: [] }).choices, []);
  assert.deepEqual(question({}, [{}]).choices, []);
  assert.deepEqual(messageOf({ kind: 'plan', answerable: true, plan: '# Move the rows\n\n1. First' }).choices, []);
  assert.deepEqual(messageOf({ kind: 'ask', answerable: true, ask: 'Post it?', actions: ['Yes', 'No'] }).choices.map((c) => c.body), [{ message: 'Yes' }, { message: 'No' }]);
});
