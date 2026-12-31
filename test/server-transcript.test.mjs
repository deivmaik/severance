import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Conversation, readPage, Tail } from '../server/transcript.mjs';
import { agent, call, noise, QUESTION, result, started, you } from './fixtures/office.mjs';

const line = (r) => `${JSON.stringify(r)}\n`;
function tempFile(t, records = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'floor-tail-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'x.jsonl');
  fs.writeFileSync(file, records.map(line).join(''));
  return file;
}
const texts = (tail) => tail.conversation.preview.map((p) => p.text);
const feed = (...records) => { const c = new Conversation(); records.forEach((r, i) => c.add(r, i)); return c; };

test('a tail picks up lines as they are finished, even when cut inside a letter', (t) => {
  const file = tempFile(t, [you('One')]);
  const tail = new Tail(file);
  assert.equal(tail.read(), true);
  assert.equal(tail.read(), false, 'nothing new');
  const bytes = Buffer.from(line(agent('Voilà, the doors are open')));
  const cut = bytes.indexOf(Buffer.from('à')) + 1;
  fs.appendFileSync(file, bytes.subarray(0, cut));
  tail.read();
  assert.deepEqual(texts(tail), ['One']);
  fs.appendFileSync(file, bytes.subarray(cut));
  tail.read();
  tail.read();
  assert.deepEqual(texts(tail), ['One', 'Voilà, the doors are open']);
});

test('a tail starts again when the file is cut short or replaced', (t) => {
  const file = tempFile(t, [you('Old'), agent('Old answer')]);
  const tail = new Tail(file);
  tail.read();
  fs.writeFileSync(file, line(you('New')));
  tail.read();
  assert.deepEqual(texts(tail), ['New']);
  fs.writeFileSync(`${file}.2`, line(you('Another file that is a good bit longer than the first')));
  fs.renameSync(`${file}.2`, file);
  tail.read();
  assert.equal(texts(tail).length, 1);
  assert.match(texts(tail)[0], /^Another/);
});

test('only the end of a big file is read, and lines longer than the window still work', (t) => {
  const file = tempFile(t, [you('Far away'), noise(3e6), you('Near'), result('x', 'r'.repeat(2.5e6)), ...['a', 'b', 'c', 'd'].map((x) => agent(x))]);
  const tail = new Tail(file, { startBytes: 1000 });
  tail.read();
  assert.deepEqual(texts(tail), ['a', 'b', 'c', 'd']);
  fs.appendFileSync(file, line(you(`Long ${'x'.repeat(2.5e6)}`)));
  tail.read();
  assert.match(texts(tail).at(-1), /^Long x+…$/);
});

test('a plan further up is looked for when only its ticks are near', (t) => {
  const plan = call('p', 'mcp__ccd_turn__update_plan', { items: [{ content: 'First', status: 'in_progress' }, { content: 'Second', status: 'pending' }] });
  const file = tempFile(t, [plan, noise(5000), ...'abcd'.split('').map((x) => agent(x)), call('q', 'mcp__ccd_turn__update_plan', { advance: true })]);
  const tail = new Tail(file, { startBytes: 2500 });
  tail.read();
  assert.deepEqual(tail.conversation.plan, [{ text: 'First', status: 'completed' }, { text: 'Second', status: 'in_progress' }]);
});

test('older pages join up exactly', (t) => {
  const records = Array.from({ length: 150 }, (_, i) => [call(`c${i}`, 'Bash', { command: 'ls', description: `Step ${i}` }), noise(30_000), result(`c${i}`, `out ${i}`, { failed: i === 7 })]).flat();
  const file = tempFile(t, [you('Go'), ...records]);
  const all = [];
  for (let before; ;) {
    const page = readPage(file, { limit: 40, before });
    all.unshift(...page.items);
    if (!page.more) break;
    before = page.items[0].id;
  }
  assert.equal(all.length, 151);
  assert.deepEqual(all.map((i) => i.text), ['Go', ...Array.from({ length: 150 }, (_, i) => `Step ${i}`)]);
  assert.equal(new Set(all.map((i) => i.id)).size, 151);
  assert.ok(all.slice(1).every((i, n) => i.ok === (n !== 7) && i.detail.endsWith(`Result:\nout ${n}`)), 'every call has its own result, across page edges too');
});

test('what the person typed is told apart from what was wrapped around it', () => {
  const said = (text, more) => { const c = feed(you(text, more)); return c.preview[0]?.text ?? null; };
  assert.equal(said('<system-reminder>\nLots of context\n</system-reminder>\nMake it green'), 'Make it green');
  assert.equal(said('<system-reminder>only this</system-reminder>'), null);
  assert.equal(said('A hint', { isMeta: true }), null);
  assert.equal(said('<command-name>/compact</command-name>\n<command-args>now</command-args>'), '/compact now');
  assert.equal(said('<task-notification><summary>Build done</summary></task-notification>', { origin: { kind: 'task-notification' } }), null);
  assert.equal(said('Task from another session', { origin: undefined, turnOrigin: 'host_synthetic' }), null);
  assert.equal(said('Paint it', { origin: { kind: 'plugin', name: 'severed-floor', asUser: true } }), 'Paint it');
  assert.equal(said('Paint it', { origin: { kind: 'plugin', name: 'other' } }), null);
  const queued = { type: 'attachment', timestamp: new Date().toISOString(), attachment: { type: 'queued_command', prompt: 'And a door', origin: { kind: 'human' } } };
  assert.equal(feed(queued).preview[0].text, 'And a door');
});

test('what was sent from the office is in the conversation, whichever way it came', () => {
  const words = 'The user wrote this from the office page:\n\nYes,\nship it\n';
  const wrap = call('w', 'mcp__ccd_turn__wrap_up', { ask: 'Ship it?' });
  for (const [text, more] of [
    [`<system-reminder>\nStop hook feedback:\n${words}</system-reminder>`, { isMeta: true, origin: undefined }],
    [`<task-notification><summary>Stop hook feedback</summary></task-notification>\n<system-reminder>${words}</system-reminder>`, { origin: { kind: 'task-notification' } }],
    [`Another Claude session sent a message:\n<cross-session-message from-session="local_1" from-name="Other">\n${words}\n</cross-session-message>\n\nDecide how to respond.`, { origin: { kind: 'peer' } }],
  ]) {
    const c = feed(wrap, agent('Done.'), you(text, more));
    assert.deepEqual([c.preview.at(-1), c.preview.length, c.ask], [{ kind: 'you', text: 'Yes, ship it' }, 3, null]);
    assert.equal(c.said.at(-1).text, 'Yes,\nship it');
  }
  const both = feed(you(`<system-reminder>${words}</system-reminder>\nAnd paint it`));
  assert.deepEqual(both.preview.map((p) => p.text), ['Yes, ship it', 'And paint it'], 'it can come along with what was typed in the app');
  const quoted = feed(you(`What does this mean? ${words}`));
  assert.equal(quoted.preview.length, 1);
  assert.match(quoted.preview[0].text, /^What does this mean/);
  const busy = { type: 'attachment', timestamp: new Date().toISOString(), attachment: { type: 'queued_command', prompt: `<cross-session-message from-session="x">\n${words}</cross-session-message>`, origin: { kind: 'peer' } } };
  assert.deepEqual(feed(busy).preview, [{ kind: 'you', text: 'Yes, ship it' }]);
});

test('short notes from between the steps are kept, long thinking and empty thoughts are not', () => {
  const think = (thinking) => { const r = agent(''); r.message.content = [{ type: 'thinking', thinking, signature: 'x' }]; return r; };
  const c = feed(you('Go'), think(''), think('The date is wrong, so I look there first.\n\n'), think('Hm. '.repeat(200)), call('a', 'Read', { file_path: '/x/date.js' }));
  assert.deepEqual(c.preview, [{ kind: 'you', text: 'Go' }, { kind: 'thought', text: 'The date is wrong, so I look there first.' }, { kind: 'tool', text: 'Reading date.js' }]);
});

test('plan updates: a new list, advance, done with start (counted from 1), and TodoWrite', () => {
  const update = (input) => call('u', 'mcp__ccd_turn__update_plan', input);
  const items = ['A', 'B', 'C', 'D'].map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' }));
  const states = (c) => c.plan.map((p) => p.status[0]).join('');
  assert.equal(states(feed(update({ items }))), 'ippp');
  assert.equal(states(feed(update({ items }), update({ advance: true }))), 'cipp');
  assert.equal(states(feed(update({ items }), update({ done: [1, 2], start: 3 }))), 'ccip');
  assert.equal(states(feed(update({ items }), update({ done: [1, 2, 3, 4] }))), 'cccc');
  assert.equal(states(feed(update({ items }), update({ done: [9], start: 0 }))), 'ippp');
  assert.deepEqual(feed(call('t', 'TodoWrite', { todos: [{ content: 'Sweep', status: 'completed' }] })).plan, [{ text: 'Sweep', status: 'completed' }]);
});

test('a call is open from its start to its result, however often it is mentioned', () => {
  const c = feed(you('Go'), started('a', 'AskUserQuestion', QUESTION), call('a', 'AskUserQuestion', QUESTION));
  assert.deepEqual([...c.open.keys()], ['a']);
  c.add(result('a', 'answered', { toolUseResult: { answers: { 'Which color?': 'Green' } } }), 9);
  assert.equal(c.open.size, 0);
  assert.deepEqual(c.preview.at(-1), { kind: 'you', text: 'Green' });
});
