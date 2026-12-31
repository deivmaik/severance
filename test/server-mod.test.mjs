// The real line, mod/hooks/register.ts, on a made-up engine, against the real server. Node reads the TypeScript as it is.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { withOurs } from '../server/connect.mjs';
import { agent, makeOffice, until, you } from './fixtures/office.mjs';
import { listen, openOffice } from './fixtures/server.mjs';

const CARRY = 'mcp__ccd_session_mgmt__send_message';
let instances = 0;

/**
 * One running chat. entered: the prompts that reached Claude. sendMessage(to, text) plays the Claude app.
 * id: its session id. on(path) can stand in for the office: it returns an answer, or a promise to slow the request down.
 */
async function startChat(t, files, session, sendMessage) {
  const root = path.join(files.root, `mod ${instances}`);
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, 'state-dir'), files.stateDir);
  const { register } = await import(`../mod/hooks/register.ts?${instances++}`); // each chat has its own copy
  const hooks = {};
  const chat = { id: session.cliId, entered: [], posts: [], closed: false, on: () => null };
  const never = new Promise(() => {});
  register((name, hook) => { hooks[name] = hook; return { catch() {} }; });
  const $ = {
    plugin: { root },
    session: { id: async () => chat.id },
    fs: { read: (file) => fs.promises.readFile(file, 'utf8') },
    clock: { sleep: (ms) => new Promise((r) => setTimeout(r, ms).unref()), after: (ms, run) => setTimeout(run, ms).unref() },
    http: {
      async fetch(url, { method, headers, body, timeoutMs }) {
        if (chat.closed) return never;
        if (body) chat.posts.push(JSON.parse(body));
        const answer = await chat.on(new URL(url).pathname);
        if (answer) return answer;
        const res = await fetch(url, { method, headers, body, signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), chat.end.signal]) });
        return { ok: res.ok, status: res.status, text: await res.text() };
      },
    },
    tool: {
      list: async () => [{ name: 'Bash' }, { name: CARRY }],
      call: async ({ session_id: to, message }) => sendMessage(to, message),
    },
    prompt: { submit: ({ text, asUser }) => chat.submit({ text, origin: { kind: 'plugin', name: 'severed-floor', asUser } }) },
  };
  Object.assign(chat, {
    end: new AbortController(),
    async submit(e) {
      return hooks['prompt.submit']($, e, async (input) => { chat.entered.push(input); return { text: input.text }; });
    },
    state: (status) => hooks['session.state']($, { status }, (e) => e),
    /** One answer of the model. pause() between its pieces gives the line time to send. */
    async step(index, chunks, agentId) {
      const stream = hooks['turn.step']($, { turnId: 'turn', index, agentId }, async function* () { for (const c of chunks) { if (typeof c === 'number') await new Promise((r) => setTimeout(r, c)); else yield c; } return 'whole'; });
      for (;;) { const { done, value } = await stream.next(); if (done) return value; }
    },
  });
  t.after(() => { chat.closed = true; chat.end.abort(); });
  await hooks['session.start']($, {}, async () => ({ cwd: '/' }));
  return chat;
}

async function setup(t) {
  const files = makeOffice(t);
  fs.writeFileSync(files.settings, JSON.stringify(withOurs({})));
  const s = files.addSession({ records: [you('Go'), agent('Done.')] });
  const asleep = files.addSession({ alive: false, records: [you('Go'), agent('Good night.')] });
  const office = await openOffice(t, files);
  return { files, s, asleep, office, reaches: (x, way) => until(() => office.sessions.agent(x.id).canReply === way, `${way}`) };
}

test('the real line: a message, then what Claude writes', async (t) => {
  const { files, s, office, reaches } = await setup(t);
  const chat = await startChat(t, files, s);
  await reaches(s, 'live');
  await office.call(s.id, 'message', { text: 'Paint it' });
  await until(() => chat.entered.length);
  assert.deepEqual([chat.entered[0].text, chat.entered[0].origin.asUser], ['Paint it', true]);
  await chat.state('busy');
  await reaches(s, 'queued');

  const viewer = listen(office, {}, `/api/agents/${s.id}/live`);
  t.after(viewer.close);
  const last = () => viewer.events.at(-1)?.data;
  const whole = await chat.step(0, [
    { kind: 'text', index: 0, text: 'Hel' }, 300, { kind: 'text', index: 0, text: 'lo' }, 200,
    { kind: 'tool', index: 1, name: 'Edit' }, { kind: 'input', index: 1, json: '{"file_path":"/x/lay' }, 200,
    { kind: 'input', index: 1, json: 'out.js"}' }, { kind: 'stop' },
  ]);
  assert.equal(whole, 'whole', 'the model answer passes through');
  await until(() => last()?.over);
  assert.deepEqual(last(), { step: 'turn.0', over: true, blocks: [{ i: 0, kind: 'text', text: 'Hello' }, { i: 1, kind: 'tool', text: '{"file_path":"/x/layout.js"}', tool: 'Edit', line: 'Editing layout.js' }] });
  await chat.state('idle');
  await reaches(s, 'live');
});

test('the real line: a sleeping chat wakes up with the person\'s own words', async (t) => {
  const { files, s, asleep, office, reaches } = await setup(t);
  let woken = null;
  await startChat(t, files, s, async (to, message) => {
    assert.equal(to, asleep.id);
    woken = await startChat(t, files, asleep);
    const { drop } = await woken.submit({ text: `Another Claude session sent a message:\n<cross-session-message from-session="x">\n${message}\n</cross-session-message>`, origin: { kind: 'peer' } });
    return drop ? { isError: true, text: 'The message was dropped.' } : { text: 'delivered' };
  });
  await reaches(asleep, 'wake');
  assert.deepEqual((await office.call(asleep.id, 'message', { text: 'Good morning' })).json, { delivery: 'wake' });
  await until(() => woken?.entered.length, 'the words');
  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual(woken.entered.map((e) => [e.text, e.origin.kind]), [['Good morning', 'plugin']], 'once, and not as somebody else');
  assert.deepEqual(office.sessions.agent(asleep.id).outbox.map((m) => m.state), ['sent']);
  asleep.say(you('Good morning', { origin: { kind: 'plugin', name: 'severed-floor', asUser: true } }));
  await until(() => !office.sessions.agent(asleep.id).outbox.length);
});

test('the real line: quick steps on a slow office arrive whole and in order', async (t) => {
  const { files, s, office, reaches } = await setup(t);
  const chat = await startChat(t, files, s);
  await reaches(s, 'live');
  const viewer = listen(office, {}, `/api/agents/${s.id}/live`);
  t.after(viewer.close);
  await until(() => chat.posts.some((p) => p.watching));
  let lost = false;
  chat.on = async (path) => {
    if (path !== '/mod/live') return null;
    await new Promise((r) => setTimeout(r, 60));
    if (!lost && viewer.events.length) { lost = true; throw new Error('timed out'); }
    return null;
  };
  const words = (n) => [{ kind: 'text', index: 0, text: `${n} one ` }, 20, { kind: 'text', index: 0, text: 'two ' }, 20, { kind: 'text', index: 0, text: 'three' }, { kind: 'stop' }];
  for (let n = 0; n < 6; n++) await chat.step(n, words(n));
  await until(() => viewer.events.at(-1)?.data.step === 'turn.5' && viewer.events.at(-1).data.over);
  assert.ok(lost);
  const seen = viewer.events.map((e) => e.data);
  for (let n = 0; n < 6; n++) assert.equal(seen.filter((x) => x.step === `turn.${n}` && x.over).at(-1)?.blocks[0].text, `${n} one two three`);
  assert.ok(seen.every((x) => `${x.step.slice(5)} one two three`.startsWith(x.blocks[0].text)), 'no hole, and nothing twice');
  assert.deepEqual(seen.map((x) => x.step), seen.map((x) => x.step).sort());
});

test('the real line: after /clear a message goes into the same chat, but never into one the office does not know', async (t) => {
  const { files, s, office, reaches } = await setup(t);
  const chat = await startChat(t, files, s);
  await reaches(s, 'live');
  chat.id = 'the-next-one';
  s.set({ cliSessionId: chat.id }); // the app goes on with the same chat
  await until(() => office.sessions.session(s.id).record.cliSessionId === chat.id);
  await office.call(s.id, 'message', { text: 'One' });
  await until(() => chat.entered.length);
  await chat.state('busy');
  await chat.state('idle');
  await reaches(s, 'live');

  chat.id = 'a-stranger'; // and in a terminal it is another one
  const before = chat.posts.length;
  await chat.state('busy');
  await chat.step(0, [{ kind: 'text', index: 0, text: 'Not for the office' }, 200]);
  await office.call(s.id, 'message', { text: 'Two' });
  await until(() => office.sessions.agent(s.id).outbox.at(-1)?.state === 'lost');
  assert.deepEqual(chat.entered.map((e) => e.text), ['One']);
  assert.deepEqual(chat.posts.slice(before).filter((p) => p.session === chat.id), []);
});

test('the real line: an answer that makes no sense does not end it', async (t) => {
  const { files, s, office, reaches } = await setup(t);
  const chat = await startChat(t, files, s);
  await reaches(s, 'live');
  const answers = ['{"watch":false,"jobs":[]}', '{"watch":false,"jobs":[null]}', '{"watch":false,"jobs":[]}'];
  chat.on = (path) => (path === '/mod/inbox' && answers.length ? { ok: true, status: 200, text: answers.shift() } : null);
  await office.call(s.id, 'message', { text: 'One' });
  await until(() => chat.entered.length === 1 && !answers.length);
  await chat.state('busy');
  await chat.state('idle');
  await reaches(s, 'live');
  await office.call(s.id, 'message', { text: 'Two' });
  await until(() => chat.entered.length === 2);
});

test('the real line: the closing message after a step nobody sees arrives while it is written', async (t) => {
  const { files, s, office, reaches } = await setup(t);
  const chat = await startChat(t, files, s);
  await reaches(s, 'live');
  await chat.state('busy');
  const viewer = listen(office, {}, `/api/agents/${s.id}/live`);
  t.after(viewer.close);
  await until(() => chat.posts.some((p) => p.watching), 'someone looks');
  // Every turn in the Claude app ends like this: the wrap-up, then at once the answer. Each request takes a moment.
  chat.on = async (url) => { if (url === '/mod/live') await new Promise((r) => setTimeout(r, 60)); return null; };
  await chat.step(0, [{ kind: 'tool', index: 0, name: 'mcp__ccd_turn__wrap_up' }, { kind: 'input', index: 0, json: '{"recap":"Done."}' }, { kind: 'stop' }]);
  await new Promise((r) => setTimeout(r, 140)); // the end of the wrap-up is on its way
  const words = Array.from({ length: 20 }, (_, i) => `word ${i} `);
  await chat.step(1, [...words.flatMap((text) => [{ kind: 'text', index: 0, text }, 30]), { kind: 'stop' }]);
  await until(() => viewer.events.at(-1)?.data.over, 'the end');
  const { step, blocks } = viewer.events.at(-1).data;
  assert.deepEqual([step, blocks.map((b) => b.text)], ['turn.1', [words.join('')]]);
  assert.ok(viewer.events.length > 3, `it grew on the screen, in ${viewer.events.length} pieces`);
});
