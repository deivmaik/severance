// A made-up home folder with two accounts, for the server tests. Nothing in here comes from real sessions.
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const WORK = { email: 'worker@example.com', accountUuid: '11111111-1111-4111-8111-111111111111', organizationUuid: '22222222-2222-4222-8222-222222222222' };
export const PERSONAL = { accountUuid: '99999999-9999-4999-8999-999999999999', organizationUuid: '88888888-8888-4888-8888-888888888888' };

const STORE = 'Library/Application Support/Claude/claude-code-sessions';
export const until = async (check, what = 'it', ms = 5000) => {
  for (const end = Date.now() + ms; ;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Waited too long for ${what}`);
    await new Promise((r) => setTimeout(r, 20));
  }
};

const write = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data); };
const lines = (records) => records.map((r) => `${JSON.stringify(r)}\n`).join('');

/** t is the node:test context: the folder is deleted when the test ends. */
export function makeOffice(t) {
  // The space in the name is on purpose: folders can have them.
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'floor test ')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'home');
  const paths = {
    root, home, stateDir: path.join(root, 'state'), settings: path.join(root, 'settings.json'),
    publicDir: path.join(root, 'public'), threeDir: path.join(root, 'three'),
  };
  write(path.join(home, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: WORK.email, accountUuid: WORK.accountUuid, organizationUuid: WORK.organizationUuid } }));
  write(path.join(paths.publicDir, 'index.html'), '<!doctype html><meta name="floor-token" content="%FLOOR_TOKEN%"><script type="importmap">{"imports":{}}</script>');
  write(path.join(paths.publicDir, 'js/main.js'), 'export {};\n');
  write(path.join(paths.threeDir, 'build/three.module.js'), 'export {};\n');
  write(path.join(paths.threeDir, 'package.json'), '{}');
  fs.mkdirSync(paths.stateDir);
  fs.mkdirSync(path.join(home, '.claude/sessions'), { recursive: true });

  /** One session: its record, its transcript, and (when alive) its process file, which points at this test process. */
  function addSession({ account = WORK, alive = true, records = [], ...fields } = {}) {
    const id = `local_${randomUUID()}`;
    const cliId = randomUUID();
    const cwd = fields.cwd ?? path.join(root, 'work', 'web-shop');
    const recordFile = path.join(home, STORE, account.accountUuid, account.organizationUuid, `${id}.json`);
    const transcript = path.join(home, '.claude/projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'), `${cliId}.jsonl`);
    const processFile = path.join(home, '.claude/sessions', `${process.pid}.json`);
    let record = { sessionId: id, cliSessionId: cliId, title: 'Made-up session', cwd, originCwd: cwd, model: 'claude-opus-5-6', effort: 'high', isArchived: false, createdAt: Date.now() - 60_000, lastActivityAt: Date.now(), ...fields };
    write(transcript, lines(records));
    write(recordFile, JSON.stringify(record));
    const session = {
      id, cliId, recordFile, transcript, helpersDir: path.join(transcript.replace(/\.jsonl$/, ''), 'subagents'),
      set(change) { record = { ...record, ...change }; write(recordFile, JSON.stringify(record)); },
      openTurn(at = Date.now()) { this.set({ turnOpenAt: at, lastTurnEdgeAt: at }); this.process('busy', at); },
      closeTurn(at = Date.now()) { this.set({ turnOpenAt: null, lastTurnEdgeAt: at }); this.process('idle', at); },
      process(status, at = Date.now()) { write(processFile, JSON.stringify({ sessionId: cliId, hostSessionId: id, status, statusUpdatedAt: at })); },
      say(...more) { fs.appendFileSync(transcript, lines(more)); },
      addHelper(agentId, { meta = {}, records: said = [], workflow } = {}) {
        const dir = workflow ? path.join(this.helpersDir, 'workflows', workflow) : this.helpersDir;
        const base = path.join(dir, `agent-${agentId}`);
        write(`${base}.jsonl`, lines(said));
        write(`${base}.meta.json`, JSON.stringify({ agentType: 'general-purpose', description: 'Made-up helper', model: 'claude-haiku-5-5', ...meta }));
        return { file: `${base}.jsonl`, finish: () => write(`${base}.meta.json`, JSON.stringify({ description: 'Made-up helper', ...meta, finished: true })), journal: path.join(dir, 'journal.jsonl') };
      },
    };
    if (alive) session.process(record.turnOpenAt ? 'busy' : 'idle');
    return session;
  }
  return { ...paths, addSession };
}

// --- transcript records, in the shapes Claude Code writes ---------------------------------------------

const stamp = () => new Date().toISOString(); // never ahead of the clock, or an old reply looks like one that came after a message
const base = (type, message, more) => ({ parentUuid: null, isSidechain: false, type, message, uuid: randomUUID(), timestamp: stamp(), ...more });

export const you = (text, more) => base('user', { role: 'user', content: text }, { origin: { kind: 'human' }, ...more });
export const agent = (text, more = {}) => base('assistant', { role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'end_turn', content: [{ type: 'text', text }], usage: { input_tokens: 10, cache_read_input_tokens: 900, output_tokens: 90 } }, more);
export const call = (id, name, input) => base('assistant', { role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'tool_use', content: [{ type: 'tool_use', id, name, input }] });
export const started = (id, name, input) => ({ type: 'call-started', sessionId: 'x', timestamp: stamp(), toolUseId: id, name, input });
export const result = (id, text = 'ok', more = {}) => base('user', { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text, is_error: !!more.failed }] }, more);
export const noise = (size = 200) => ({ type: 'api-request-blob', sessionId: 'x', message: { content: 'n'.repeat(size) } });
export const QUESTION = { questions: [
  { question: 'Which color?', header: 'Color', multiSelect: false, options: [{ label: 'Green', description: 'Like the carpet' }, { label: 'White', description: 'Like the walls' }] },
  { question: 'Which rooms?', header: 'Rooms', multiSelect: true, options: [{ label: 'Lobby', description: '' }, { label: 'Hall', description: '' }] },
] };
