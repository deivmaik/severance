import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { agent, call, makeOffice, result, you } from './fixtures/office.mjs';
import { openDesk } from './fixtures/server.mjs';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const FROM = 'The user wrote this from the office page:\n\n';
const said = (res) => (res.writableEnded ? [res.status, res.written] : null);

function setup(t, options, records = [you('Go'), agent('Done.')]) {
  const files = makeOffice(t);
  const s = files.addSession({ alive: false, records, lastTurnEdgeAt: Date.now() - MINUTE });
  const [a, b] = [1, 2].map((n) => files.addSession({ alive: false, title: `Other ${n}`, records: [you('Go')] }));
  return { files, s, a, b, desk: openDesk(t, files, options) };
}
const send = (desk, s, text) => desk.answers.message(s.id, text).delivery;

test('the first way that is open', (t) => {
  const ways = (options) => { const all = setup(t, options); return { ...all, reach: () => all.desk.agent(all.s).canReply }; };
  const none = ways({ hooks: false, line: false });
  assert.equal(none.reach(), 'app');
  assert.throws(() => send(none.desk, none.s, 'Hi'), /Open it in Claude/);
  assert.deepEqual(none.desk.agent(none.s).outbox, []);

  const hooks = ways({ line: false });
  assert.equal(hooks.reach(), 'app', 'its turn is over, so no hook will come');
  hooks.s.openTurn();
  hooks.desk.look();
  assert.equal(hooks.reach(), 'queued');
  hooks.desk.stop(hooks.s);
  assert.equal(hooks.reach(), 'live');

  const { desk, s, a, reach } = ways();
  assert.equal(reach(), 'open');
  desk.ask(a, { canCarry: false });
  assert.equal(reach(), 'open', 'that chat cannot carry anything');
  desk.ask(a);
  assert.equal(reach(), 'wake');
  assert.equal(desk.agent(a).canReply, 'live');
  desk.ask(s, { status: 'busy' });
  assert.equal(reach(), 'queued');
  desk.line.state(s.id, { status: 'waiting' });
  assert.equal(reach(), 'queued');
  desk.line.state(s.id, { status: 'idle' });
  assert.equal(reach(), 'live');
});

test('a chat that calls itself idle gets the message at once, as it was typed', (t) => {
  const { s, desk } = setup(t);
  const inbox = desk.ask(s);
  assert.equal(inbox.jobs(), null, 'it waits');
  assert.equal(send(desk, s, '  Paint "it"\nred '), 'live');
  const [job] = inbox.jobs();
  assert.deepEqual([job.do, job.text], ['say', 'Paint "it"\nred']);
  let now = desk.agent(s);
  assert.deepEqual([now.status, now.statusText, now.pending, desk.states(s)], ['working', 'Reading your message', null, 'sent']);
  assert.ok(desk.now() - now.statusSince < SECOND);

  // The turn has not started, so the chat still says idle. A second message must wait for its turn.
  const next = desk.ask(s);
  assert.equal(send(desk, s, 'And blue'), 'queued');
  desk.line.done(s.id, { id: job.id, ok: true, said: '' });
  desk.line.state(s.id, { status: 'busy' });
  s.say(you('Paint "it"\nred', { origin: { kind: 'plugin', name: 'severed-floor', asUser: true } }));
  desk.look();
  now = desk.agent(s);
  assert.deepEqual(now.preview.at(-1), { kind: 'you', text: 'Paint "it" red' });
  assert.deepEqual(now.outbox.map((m) => m.text), ['And blue'], 'the conversation shows the first one');
  assert.equal(next.jobs(), null);
  desk.line.state(s.id, { status: 'idle' });
  assert.equal(next.jobs()[0].text, 'And blue');
});

test('a chat between two requests gets it with the next one', (t) => {
  const { s, desk } = setup(t);
  desk.ask(s);
  desk.live.watch(s.id, desk.ask(s)); // any answer ends the open request
  send(desk, s, 'Hi');
  assert.equal(desk.states(s), 'queued');
  assert.equal(desk.ask(s, { watching: true }).jobs()[0].text, 'Hi');
  assert.equal(desk.states(s), 'sent');
});

test('a message the chat refused is lost, and one that started nothing is too', (t) => {
  const { s, desk } = setup(t);
  const first = desk.ask(s);
  send(desk, s, 'One');
  desk.line.done(s.id, { id: 'not-this-job', ok: false, said: '' });
  assert.equal(desk.states(s), 'sent');
  desk.line.done(s.id, { id: first.jobs()[0].id, ok: false, said: 'A hook said no' });
  assert.equal(desk.states(s), 'lost');
  assert.equal(desk.agent(s).status, 'done', 'it is not at work');

  desk.ask(s);
  send(desk, s, 'Two');
  desk.later(59 * SECOND);
  assert.equal(desk.states(s), 'lost sent');
  desk.later(2 * SECOND);
  assert.equal(desk.states(s), 'lost lost');
  assert.equal(desk.ask(s).jobs(), null, 'and nothing is sent twice');
  desk.later(24 * 60 * MINUTE);
  assert.equal(desk.states(s), '', 'a day later they go');
});

test('at the end of a turn the line comes before the Stop hook, but not forever', (t) => {
  const { s, desk } = setup(t);
  desk.ask(s, { status: 'busy' });
  send(desk, s, 'One');
  send(desk, s, 'Two');
  const stop = desk.stop(s);
  assert.equal(said(stop), null);
  const inbox = desk.ask(s, { status: 'idle' });
  assert.equal(inbox.jobs()[0].text, 'One\n\nTwo');
  assert.equal(said(stop), null);
  s.say(you('One\n\nTwo'));
  desk.look();
  assert.equal(desk.states(s), '', 'both are in the conversation');

  s.openTurn(desk.now());
  desk.look();
  desk.ask(s, { status: 'busy' });
  const early = desk.stop(s);
  send(desk, s, 'Three');
  desk.later(3 * SECOND);
  assert.deepEqual([said(early), desk.agent(s).canReply], [null, 'queued'], 'the hook of the turn before, which came late');
  s.closeTurn(desk.now());
  desk.look();
  assert.deepEqual(said(early), [200, `${FROM}Three\n`], 'its helpers are at work, so it does not call itself idle');
});

test('a turn that never asks for its message loses it, and no later turn gets it', (t) => {
  const { s, desk } = setup(t, { line: false });
  s.openTurn();
  desk.look();
  assert.equal(send(desk, s, 'Then push it'), 'queued');
  desk.later(60 * MINUTE);
  assert.equal(desk.states(s), 'queued', 'a turn may take as long as it likes');
  s.closeTurn(desk.now()); // stopped by the person: no Stop hook
  desk.later(14 * SECOND);
  assert.equal(desk.states(s), 'queued');
  desk.later(2 * SECOND);
  assert.equal(desk.states(s), 'lost');
  assert.equal(said(desk.stop(s)), null, 'the hook of another turn');

  s.openTurn(desk.now() + 1);
  desk.look();
  send(desk, s, 'And this');
  s.closeTurn(desk.now() + 2);
  desk.later(2 * SECOND);
  assert.deepEqual(said(desk.stop(s)), [200, `${FROM}And this\n`], 'a hook that comes two seconds late is fine');
});

test('a second message right after the first waits for the turn that the first one starts', (t) => {
  const { s, desk } = setup(t, { line: false });
  s.closeTurn();
  desk.look();
  const stop = desk.stop(s);
  assert.equal(send(desk, s, 'One'), 'live');
  assert.equal(stop.status, 200);
  assert.equal(send(desk, s, 'Two'), 'queued');
  desk.later(2 * SECOND);
  s.openTurn(desk.now());
  desk.later(5 * MINUTE);
  assert.match(desk.states(s), /queued$/);
  s.closeTurn(desk.now());
  desk.look();
  assert.deepEqual(said(desk.stop(s)), [200, `${FROM}Two\n`]);
});

test('a sleeping chat is woken through another one, an idle one if there is', (t) => {
  const { s, a, b, desk } = setup(t);
  const [busy, idle] = [desk.ask(a, { status: 'busy' }), desk.ask(b)];
  assert.equal(send(desk, s, 'Wake up'), 'wake');
  assert.equal(busy.jobs(), null);
  const [job] = idle.jobs();
  assert.deepEqual([job.do, job.to, job.text], ['carry', s.id, `${FROM}Wake up\n`]);
  assert.equal(desk.states(s), 'waking');
  assert.throws(() => desk.answers.forget(s.id, desk.agent(s).outbox[0].id), /already has/);
  desk.line.done(b.id, { id: job.id, ok: true, said: 'Sent (delivery: delivered; message_id: 1)' });
  assert.deepEqual([desk.states(s), desk.agent(s).status], ['sent', 'working']);
  assert.equal(desk.ask(s).jobs(), null, 'its own line opens now, and must not get it again');
  s.openTurn(desk.now() + 1);
  desk.later(2 * MINUTE);
  assert.equal(desk.states(s), 'sent', 'a turn opened, so it was not lost');
  s.say({ ...agent('On it.'), timestamp: new Date(desk.now()).toISOString() });
  desk.look();
  assert.equal(desk.states(s), '', 'and Claude went on');
});

test('when a chat cannot carry it, one other tries, and then it waits for the chat to be opened', (t) => {
  const { files, s, a, b, desk } = setup(t);
  const c = files.addSession({ alive: false });
  desk.look();
  const inboxes = [a, b, c].map((x) => desk.ask(x));
  send(desk, s, 'Hello');
  for (const [i, x] of [a, b].entries()) {
    assert.equal(desk.states(s), 'waking');
    desk.line.done(x.id, { id: inboxes[i].jobs()[0].id, ok: false, said: 'No such session' });
  }
  assert.equal(desk.states(s), 'open');
  assert.equal(inboxes[2].jobs(), null, 'two tries are enough');
  desk.later(9 * MINUTE);
  assert.equal(desk.ask(s, { status: 'busy' }).jobs(), null);
  assert.equal(desk.states(s), 'queued');
  assert.equal(desk.ask(s).jobs()[0].text, 'Hello');
});

test('what may have worked is never given to a second one', (t) => {
  const { s, a, b, desk } = setup(t);
  const [first, second] = [desk.ask(a), desk.ask(b)];
  send(desk, s, 'Hello');
  desk.line.done(a.id, { id: first.jobs()[0].id, ok: false, said: 'Not confirmed (delivery: unconfirmed; message_id: 1)' });
  assert.equal(desk.states(s), 'sent');
  desk.later(61 * SECOND);
  assert.equal(desk.states(s), 'lost');

  desk.ask(a); // and one that never says what became of it
  send(desk, s, 'Anyone?');
  desk.later(61 * SECOND);
  assert.equal(desk.states(s), 'lost sent');
  desk.later(61 * SECOND);
  assert.equal(desk.states(s), 'lost lost');
  assert.equal(second.jobs(), null);
  assert.equal(desk.ask(s).jobs(), null);
});

test('without anyone to carry it, a message waits ten minutes for its chat', (t) => {
  const { s, desk } = setup(t);
  assert.equal(send(desk, s, 'Early'), 'open');
  desk.later(11 * MINUTE);
  assert.equal(desk.states(s), 'lost');
  assert.equal(send(desk, s, 'In time'), 'open');
  assert.equal(desk.ask(s).jobs()[0].text, 'In time');
});

test('a woken chat claims the message that woke it, once', (t) => {
  const { s, a, b, desk } = setup(t);
  const claim = (x, words = 'One') => desk.outbox.claim(desk.sessions.session(x.id), `${FROM}${words}\n`);
  assert.deepEqual(claim(s), {});
  const [first, second] = [desk.ask(a), desk.ask(b)];
  send(desk, s, 'One');
  send(desk, s, 'Two');
  assert.equal(second.jobs(), null, 'the first one opens the line, and the second goes in there');
  assert.deepEqual(claim(b), {}, 'it is for somebody else');
  const { id, text } = claim(s);
  assert.equal(text, 'One');
  assert.deepEqual(claim(s), {});
  desk.line.done(a.id, { id: first.jobs()[0].id, ok: false, said: 'It was dropped' });
  assert.equal(desk.states(s), 'sent waking', 'the chat itself has it, whatever became of the carried copy');
  desk.line.done(s.id, { id, ok: true, said: '' });
  s.say(you('One'));
  desk.ask(s, { status: 'busy' });
  desk.look();
  assert.equal(desk.states(s), 'queued');
  assert.equal(desk.ask(s).jobs()[0].text, 'Two');

  send(desk, a, 'Not carried');
  assert.deepEqual(claim(a), {});
});

test('taking back', (t) => {
  const { s, desk } = setup(t);
  desk.ask(s, { status: 'busy' });
  send(desk, s, 'Oops');
  const [{ id }] = desk.agent(s).outbox;
  assert.deepEqual(desk.answers.forget(s.id, id), { text: 'Oops' });
  assert.equal(desk.states(s), '');
  assert.throws(() => desk.answers.forget(s.id, id), /no longer waiting/);
  assert.equal(desk.ask(s).jobs(), null);
});

test('the outbox survives a restart, and an old file is read', (t) => {
  const { files, s, a, b, desk } = setup(t);
  const file = path.join(files.stateDir, 'queue.json');
  desk.ask(s, { status: 'busy' });
  send(desk, s, 'Later');
  const inbox = desk.ask(a);
  send(desk, b, 'Wake up');
  assert.equal(inbox.jobs().length, 1);
  const again = openDesk(t, files);
  assert.deepEqual(again.agent(s).outbox, desk.agent(s).outbox);
  assert.equal(again.states(b), 'sent', 'the chat that carries it is not on the line, and it may have worked');
  assert.equal(again.ask(b).jobs(), null);
  assert.equal(again.ask(s).jobs()[0].text, 'Later');

  fs.writeFileSync(file, JSON.stringify({ [s.id]: [{ text: 'From before', at: Date.now() }, { text: 'Too old', at: 1 }, { at: 5 }], [a.id]: 'x' }));
  const old = openDesk(t, files);
  const [m, ...rest] = old.agent(s).outbox;
  assert.deepEqual([m.text, m.state, typeof m.id, rest], ['From before', 'queued', 'string', []]);
  fs.writeFileSync(file, 'null');
  assert.equal(openDesk(t, files).states(s), '');
});

test('the question of a finished turn: answered like a message, gone while the answer is under way', (t) => {
  const wrap = call('w', 'mcp__ccd_turn__wrap_up', { recap: 'Done.', ask: 'Ship it?', actions: [{ label: 'Yes', message: 'Yes, ship it to main' }] });
  const records = [you('Go'), wrap, result('w'), agent('Done.')];
  const app = setup(t, { line: false }, records);
  assert.equal(app.desk.agent(app.s).pending.answerable, false);

  const { s, desk } = setup(t, {}, records);
  const { pending, status } = desk.agent(s);
  assert.deepEqual([pending.answerable, status], [true, 'needs_you']);
  assert.deepEqual(desk.answers.answer(s.id, { pendingId: pending.id, message: 'Yes' }), { delivery: 'open' });
  assert.deepEqual([desk.agent(s).pending, desk.agent(s).status], [null, 'done']);
  desk.later(11 * MINUTE);
  assert.equal(desk.agent(s).pending.id, pending.id, 'nobody read the answer, so the question is back');
  const inbox = desk.ask(s);
  desk.answers.answer(s.id, { pendingId: pending.id, message: 'Yes' });
  assert.equal(inbox.jobs()[0].text, 'Yes, ship it to main');
  assert.equal(desk.agent(s).status, 'working');
});

test('another turn proves nothing about a message that was handed to a chat', (t) => {
  const { s, desk } = setup(t);
  desk.ask(s);
  send(desk, s, 'One');
  desk.line.state(s.id, { status: 'busy' }); // you typed something there at the same moment, so it waits inside Claude
  s.openTurn(desk.now() + 1);
  s.say({ ...agent('About something else'), timestamp: new Date(desk.now() + 2).toISOString() });
  desk.ask(s, { status: 'busy' });
  desk.later(5 * MINUTE);
  assert.equal(desk.states(s), 'sent');
  desk.line.state(s.id, { status: 'idle' });
  desk.look();
  assert.equal(desk.states(s), 'lost', 'its turn never came');
});

test('nor about one that another chat may have delivered', (t) => {
  const { a, b, desk } = setup(t);
  const inbox = desk.ask(b);
  send(desk, a, 'Wake up');
  desk.line.done(b.id, { id: inbox.jobs()[0].id, ok: true, said: 'Not started yet (delivery: unconfirmed; message_id: 1)' });
  a.openTurn(desk.now() + 1);
  a.say({ ...agent('About something else'), timestamp: new Date(desk.now() + 2).toISOString() });
  desk.later(61 * SECOND);
  assert.equal(desk.states(a), 'lost');
});

test('a message that was given up is not mistaken for the one that wakes the chat', (t) => {
  const { s, a, b, desk } = setup(t);
  desk.ask(a);
  send(desk, s, 'Yes');
  desk.later(61 * SECOND);
  desk.line.stop();
  desk.later(61 * SECOND);
  assert.equal(desk.states(s), 'lost');
  desk.outbox.claim(desk.sessions.session(s.id), `${FROM}Yes, but wait\n`);
  assert.equal(desk.states(s), 'lost');
});

test('what waited for a turn last night does not go out in the morning', (t) => {
  const { files, s } = setup(t);
  const night = Date.now() - 12 * 60 * MINUTE;
  const queue = (more) => fs.writeFileSync(path.join(files.stateDir, 'queue.json'), JSON.stringify({ [s.id]: [{ id: 'x', text: 'Then push it', at: night, state: 'queued', ...more }] }));
  s.set({ turnOpenAt: night - MINUTE, lastTurnEdgeAt: night - MINUTE, lastActivityAt: night }); // the Mac was shut down
  fs.writeFileSync(s.transcript, '');
  queue();
  const morning = openDesk(t, files);
  assert.equal(morning.states(s), 'lost');
  assert.equal(morning.ask(s).jobs(), null);

  queue({ turn: night - MINUTE });
  s.process('busy', night - MINUTE); // that very turn still runs
  const still = openDesk(t, files);
  assert.equal(still.states(s), 'queued');
  assert.equal(still.ask(s).jobs()[0].text, 'Then push it');
});
