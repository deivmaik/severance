import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { withOurs } from '../server/connect.mjs';
import { readBeginning } from '../server/live.mjs';
import { agent, call, makeOffice, PERSONAL, until, you } from './fixtures/office.mjs';
import { listen, openDesk, openLine, openOffice, PretendResponse } from './fixtures/server.mjs';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function setup(t, records = [you('Go'), agent('Done.')]) {
  const files = makeOffice(t);
  fs.writeFileSync(files.settings, JSON.stringify(withOurs({})));
  const s = files.addSession({ records });
  const other = files.addSession({ alive: false, title: 'Other' });
  const office = await openOffice(t, files);
  const lines = [];
  t.after(() => lines.forEach((l) => l.close()));
  const lineOf = async (session, options) => {
    const line = openLine(office, session, options);
    lines.push(line);
    await until(() => line.refused || ['live', 'queued'].includes(office.sessions.agent(session.id)?.canReply), 'the line');
    return line;
  };
  const watch = (id) => {
    const viewer = listen(office, {}, `/api/agents/${encodeURIComponent(id)}/live`);
    t.after(viewer.close);
    return Object.assign(viewer, { last: () => viewer.events.at(-1)?.data });
  };
  return { files, s, other, office, lineOf, watch, outbox: (x) => office.sessions.agent(x.id).outbox.map((m) => m.state) };
}

test('a message goes in over the line and leaves the outbox when the conversation shows it', async (t) => {
  const { s, office, lineOf, outbox } = await setup(t);
  const line = await lineOf(s);
  assert.deepEqual((await office.call(s.id, 'message', { text: 'Paint it' })).json, { delivery: 'live' });
  await until(() => line.jobs.length);
  assert.deepEqual([line.jobs[0].do, line.jobs[0].text, outbox(s)], ['say', 'Paint it', ['sent']]);
  await line.state('busy');
  assert.deepEqual((await office.call(s.id, 'message', { text: 'Not this' })).json, { delivery: 'queued' });
  const { id } = office.sessions.agent(s.id).outbox[1];
  assert.deepEqual((await office.call(s.id, 'forget', { messageId: id })).json, { text: 'Not this' });
  assert.deepEqual((await office.call(s.id, 'message', { text: 'And this' })).json, { delivery: 'queued' });
  s.say(you('Paint it', { origin: { kind: 'plugin', name: 'severed-floor', asUser: true } }));
  await until(() => outbox(s).length === 1, 'the first one to arrive');
  await line.state('idle');
  await until(() => line.jobs.length === 2);
  assert.equal(line.jobs[1].text, 'And this');
});

test('what Claude writes, while someone looks', async (t) => {
  const { s, other, office, lineOf, watch } = await setup(t);
  s.addHelper('abc', { records: [you('Go')] });
  await until(() => { office.sessions.look(); return office.sessions.agent(`sub:${s.id}:abc`); });
  const line = await lineOf(s, { status: 'busy' });
  await line.write('t.0', [{ i: 0, kind: 'text', text: 'Nobody looks' }]);
  const viewer = watch(s.id);
  await until(() => line.watching, 'the line to be asked');
  assert.equal(viewer.last(), undefined, 'and nothing was kept');

  await line.write('t.1', [{ i: 0, kind: 'text', text: 'Hel' }]);
  await line.write('t.1', [{ i: 0, kind: 'text', text: 'lo' }, { i: 1, kind: 'tool', tool: 'Edit', text: '' }]);
  await line.write('t.1', [{ i: 1, kind: 'tool', tool: 'Edit', text: '{"file_path":"/x/lay' }]);
  await until(() => viewer.events.length === 3);
  assert.deepEqual(viewer.last(), { step: 't.1', over: false, blocks: [{ i: 0, kind: 'text', text: 'Hello' }, { i: 1, kind: 'tool', text: '{"file_path":"/x/lay', tool: 'Edit', line: 'Editing a file' }] });
  const second = watch(s.id);
  await until(() => second.last()?.step === 't.1', 'someone who comes later sees it too');
  await line.write('t.1', [{ i: 1, kind: 'tool', tool: 'Edit', text: 'out.js"' }], { over: true });
  await until(() => viewer.last().over);
  assert.equal(viewer.last().blocks[1].line, 'Editing layout.js');

  await line.write('t.2', [{ i: 0, kind: 'thinking', text: 'Hm' }]);
  await until(() => viewer.last().step === 't.2');
  assert.equal(viewer.last().blocks.length, 1, 'a new step replaces the old one');
  await line.write('h.0', [{ i: 0, kind: 'text', text: 'From the helper' }], { agentId: 'abc' });
  await pause(50);
  assert.equal(viewer.last().step, 't.2');
  const helper = watch(`sub:${s.id}:abc`);
  await until(() => helper.last()?.blocks[0].text === 'From the helper');

  viewer.close();
  second.close();
  await pause(100);
  assert.equal(line.watching, true, 'its helper is still looked at');
  helper.close();
  await until(() => !line.watching, 'the line to go quiet');
  const quiet = watch(other.id);
  await pause(50);
  assert.deepEqual(quiet.events, [], 'a chat without a line says nothing');
});

test('the same step looked at twice is not there twice', async (t) => {
  const { s, lineOf, watch } = await setup(t);
  const line = await lineOf(s, { status: 'busy' });
  const first = watch(s.id);
  await until(() => line.watching);
  await line.write('t.1', [{ i: 0, kind: 'text', text: 'Hello' }]);
  await until(() => first.last());
  first.close();
  await until(() => !line.watching);
  const again = watch(s.id);
  await until(() => line.watching);
  await line.write('t.1', [{ i: 0, kind: 'text', text: 'Hello there' }]); // from the start, as the line does
  await until(() => again.last());
  assert.equal(again.last().blocks[0].text, 'Hello there');
});

test('a sleeping chat is woken, claims the words, and gets the next message itself', async (t) => {
  const { s, other, office, lineOf, outbox } = await setup(t);
  const carrier = await lineOf(s, { onJob: () => null });
  assert.equal(office.sessions.agent(other.id).canReply, 'wake');
  assert.deepEqual((await office.call(other.id, 'message', { text: 'Good morning' })).json, { delivery: 'wake' });
  await until(() => carrier.jobs.length);
  assert.deepEqual([carrier.jobs[0].do, carrier.jobs[0].to, outbox(other)], ['carry', other.id, ['waking']]);

  const woken = await lineOf(other, { status: 'busy' });
  const { text } = carrier.jobs[0];
  assert.deepEqual(await woken.claim('Something else'), {});
  assert.equal((await woken.claim(text)).text, 'Good morning');
  assert.deepEqual(await woken.claim(text), {});
  assert.deepEqual(outbox(other), ['sent']);
  other.say(you('Good morning'));
  await until(() => !outbox(other).length);
  assert.deepEqual(woken.jobs, []);
  assert.deepEqual((await office.call(other.id, 'message', { text: 'More' })).json, { delivery: 'queued' });
});

test('the question of a finished turn is answered over the line', async (t) => {
  const wrap = call('w', 'mcp__ccd_turn__wrap_up', { recap: 'Done.', ask: 'Ship it?', actions: [{ label: 'Yes', message: 'Yes, ship it to main' }] });
  const { s, office, lineOf } = await setup(t, [you('Go'), wrap, agent('Done.')]);
  const line = await lineOf(s);
  const { pending } = office.sessions.agent(s.id);
  assert.equal(pending.answerable, true);
  assert.deepEqual((await office.call(s.id, 'answer', { pendingId: pending.id, message: 'Yes' })).json, { delivery: 'live' });
  await until(() => line.jobs.length);
  assert.equal(line.jobs[0].text, 'Yes, ship it to main');
  assert.equal(office.sessions.agent(s.id).pending, null);
});

test('the line of another account is refused, and a second one of the same chat takes over', async (t) => {
  const { files, s, lineOf } = await setup(t);
  const stranger = files.addSession({ account: PERSONAL, alive: false });
  assert.equal((await lineOf(stranger)).refused, 403);
  const first = await lineOf(s);
  const second = await lineOf(s);
  await until(() => first.refused === 409);
  assert.equal(second.refused, 0);
});

test('the server closes: every chat is let go at once', async (t) => {
  const { s, office, lineOf, watch } = await setup(t);
  const line = await lineOf(s);
  watch(s.id);
  await until(() => line.watching);
  office.close();
  await until(() => line.refused, 'the answer', 2000);
  assert.equal(line.refused, 503);
});

// --- without http ------------------------------------------------------------------------------------

function setupDesk(t, options) {
  const files = makeOffice(t);
  const [s, a, b] = ['One', 'Two', 'Three'].map((title) => files.addSession({ alive: false, title }));
  return { s, a, b, desk: openDesk(t, files, options) };
}

test('an empty inbox is answered after a while, and a chat that does not ask again is gone', async (t) => {
  const { s, desk } = setupDesk(t, { hold: 40, gap: 60 });
  const viewer = new PretendResponse();
  desk.live.watch(s.id, viewer);
  const inbox = desk.ask(s, { watching: true });
  desk.live.add(s.id, { step: 't.1', parts: [{ i: 0, kind: 'text', text: 'Half a wo' }], over: false });
  await until(() => inbox.writableEnded);
  assert.deepEqual([inbox.status, inbox.json], [200, { watch: true, jobs: [] }]);
  assert.equal(desk.agent(s).canReply, 'live', 'it asks again in a moment');
  await until(() => desk.agent(s).canReply === 'open');
  assert.match(viewer.written.trim().split('\n').at(-1), /"text":"Half a wo".*"over":true/, 'nothing more comes, so what is there is all');

  const cut = desk.ask(s);
  cut.destroy();
  assert.equal(desk.agent(s).canReply, 'live');
  await until(() => desk.agent(s).canReply === 'open');
});

test('an inbox is answered at once when someone starts or stops looking', (t) => {
  const { s, a, desk } = setupDesk(t);
  const [inbox, others] = [desk.ask(s), desk.ask(a)];
  const viewer = new PretendResponse();
  desk.live.watch(`sub:${s.id}:abc`, viewer);
  assert.deepEqual([inbox.json, others.jobs()], [{ watch: true, jobs: [] }, null]);
  const next = desk.ask(s, { watching: true });
  assert.equal(next.jobs(), null);
  viewer.destroy();
  assert.deepEqual(next.json, { watch: false, jobs: [] });
});

test('a chat that runs twice does not take the line back and forth', async (t) => {
  const { s, desk } = setupDesk(t, { gap: 40 });
  const [app, terminal] = [desk.ask(s), desk.ask(s)];
  assert.deepEqual([app.status, terminal.jobs()], [409, null]);
  assert.equal(desk.ask(s, { taken: true }).status, 409);
  assert.equal(terminal.jobs(), null);
  terminal.destroy();
  await until(() => desk.agent(s).canReply === 'open');
  assert.equal(desk.ask(s, { taken: true }).jobs(), null, 'the other one is gone, so it has the line again');
});

test('one step holds only so much', (t) => {
  const { s, desk } = setupDesk(t);
  const viewer = new PretendResponse();
  desk.live.watch(s.id, viewer);
  const last = () => JSON.parse(viewer.written.trim().split('\n').at(-1).slice('data: '.length));
  for (let n = 0; n < 5; n++) {
    desk.live.add(s.id, { step: 't.1', over: false, parts: [
      { i: 0, kind: 'text', text: `${n}`.repeat(50_000) },
      { i: 1, kind: 'tool', tool: 'Write', text: n ? 'x'.repeat(50_000) : '{"file_path":"/a/b.js","content":"' },
    ] });
  }
  let [text, tool] = last().blocks;
  assert.equal(text.text.length, 60_000);
  assert.ok(text.text.endsWith('4'), 'the newest part of a text');
  assert.equal(tool.text.length, 20_000);
  assert.equal(tool.line, 'Writing b.js', 'the beginning of an input');
  desk.live.add(s.id, { step: 't.2', over: false, parts: [...Array(500).keys()].map((i) => ({ i, kind: 'text', text: 'x' })) });
  assert.equal(last().blocks.length, 100);
  for (const parts of [null, 'x', [null], [{ i: 'a', kind: 'text', text: 'x' }], [{ i: 1, kind: 'html', text: 'x' }], [{ i: 1, kind: 'text' }]]) desk.live.add(s.id, { step: 't.3', parts, over: false });
  assert.equal(last().step, 't.2', 'nonsense is not shown');

  // What the conversation leaves out is not shown here first.
  desk.live.add(s.id, { step: 't.4', over: false, parts: [{ i: 0, kind: 'text', text: 'Next.' }, { i: 1, kind: 'tool', tool: 'mcp__ccd_turn__update_plan', text: '' }] });
  desk.live.add(s.id, { step: 't.4', over: true, parts: [{ i: 1, kind: 'tool', tool: 'mcp__ccd_turn__update_plan', text: '{"advance":true}' }] });
  assert.deepEqual(last(), { step: 't.4', blocks: [{ i: 0, kind: 'text', text: 'Next.' }], over: true });
});

test('the beginning of a JSON object can be read', () => {
  const whole = '{ "command": "npm test \\"a\\" \\\\", "timeout": 1200, "background": true, "note": null, "list": [1], "after": "x" }';
  assert.deepEqual(readBeginning(whole), { command: 'npm test "a" \\', timeout: 1200, background: true, note: null });
  assert.deepEqual(readBeginning('{"command":"npm te'), {});
  assert.deepEqual(readBeginning('{"a":"x","b":12'), { a: 'x' }, 'more digits may follow');
  assert.deepEqual(readBeginning('{"a":"x\\'), {});
  for (const nothing of ['', '{', '{"', '[1,2]', 'x', '{"a":"\\q","b":1}']) assert.deepEqual(readBeginning(nothing), {}, nothing);
});
