// Adds the office's two hooks and its line (mod/) to Claude Code's settings, or takes them out again.
//   node server/connect.mjs            shows what would be added, changes nothing
//   node server/connect.mjs --yes      adds what is missing (a backup is made first)
//   node server/connect.mjs --remove   takes out only what --yes added
// FLOOR_SETTINGS points it at another settings file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadEnv } from './env.mjs';

const SCRIPT = path.join(import.meta.dirname, '..', 'hooks', 'floor-hook.sh');
const MOD = path.join(import.meta.dirname, '..', 'mod');
const MODS = 'CLAUDE_CODE_PLUGIN_DIRS'; // absolute folders with ':' between them. Others may have put theirs there
const DAY = 86_400; // seconds: a question may wait overnight

export const settingsPath = () => process.env.FLOOR_SETTINGS?.replace(/^~(?=\/)/, os.homedir()) || path.join(os.homedir(), '.claude', 'settings.json');

const quote = (s) => `'${s.replaceAll("'", `'\\''`)}'`;
// If this project is moved or deleted, the hook finds no script and does nothing.
const run = (kind) => `[ ! -r ${quote(SCRIPT)} ] || /bin/sh ${quote(SCRIPT)} ${kind}`;
const OURS = {
  PermissionRequest: { type: 'command', command: run('permission'), timeout: DAY },
  Stop: { type: 'command', command: run('stop'), asyncRewake: true, timeout: DAY },
};
const isOurs = (hook) => typeof hook?.command === 'string' && /floor-hook\.sh'? (permission|stop)$/.test(hook.command);
const hasOurHooks = (settings) => Object.values(settings.hooks ?? {}).flat().some((g) => g?.hooks?.some?.(isOurs));
const modsIn = (settings) => (settings.env?.[MODS] ?? '').split(':').filter(Boolean);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function read(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    if (fs.lstatSync(file, { throwIfNoEntry: false })) throw new Error(`${file} is a link to a file that is not there, so nothing was changed.`);
    return { text: null, settings: {} };
  }
  let settings;
  try { settings = JSON.parse(text); } catch { throw new Error(`${file} is not valid JSON, so nothing was changed.`); }
  const hooks = settings?.hooks ?? {};
  const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const shapeOk = isObject(settings) && isObject(hooks) && Object.values(hooks).every(Array.isArray)
    && isObject(settings.env ?? {}) && typeof (settings.env?.[MODS] ?? '') === 'string';
  if (!shapeOk) throw new Error(`${file} does not look like Claude Code settings, so nothing was changed.`);
  return { text, settings };
}

/** The settings without our hooks and our line. What only held ours goes too, everything else stays as it was. */
export const without = (settings) => withoutHooks(withoutLine(settings));

/** Before the hooks go: they name the folder of an older copy of the project, and with it that copy's line. */
function withoutLine(settings) {
  const commands = Object.values(settings.hooks ?? {}).flat().flatMap((g) => (Array.isArray(g?.hooks) ? g.hooks : [])).filter(isOurs).map((h) => h.command);
  const older = commands.map((c) => /(\/[^']*)\/hooks\/floor-hook\.sh/.exec(c)?.[1]).filter(Boolean).map((root) => path.join(root, 'mod'));
  const mods = modsIn(settings);
  const kept = mods.filter((dir) => dir !== MOD && !older.includes(dir));
  if (kept.length === mods.length) return settings;
  const { [MODS]: _, ...others } = settings.env;
  if (kept.length) return { ...settings, env: { ...settings.env, [MODS]: kept.join(':') } };
  if (Object.keys(others).length) return { ...settings, env: others };
  const { env, ...rest } = settings;
  return rest;
}

function withoutHooks(settings) {
  if (!hasOurHooks(settings)) return settings;
  const hooks = {};
  for (const [event, groups] of Object.entries(settings.hooks)) {
    const kept = groups.flatMap((g) => {
      if (!Array.isArray(g?.hooks) || !g.hooks.some(isOurs)) return [g];
      const rest = g.hooks.filter((h) => !isOurs(h));
      return rest.length ? [{ ...g, hooks: rest }] : [];
    });
    if (kept.length || !groups.length) hooks[event] = kept;
  }
  const { hooks: _, ...others } = settings;
  return Object.keys(hooks).length ? { ...settings, hooks } : others;
}

export function withOurs(settings) {
  if (hasHooks(settings)) return withLine(settings);
  const clean = without(settings); // an older copy of the project may have left its own entries
  const hooks = { ...clean.hooks };
  for (const [event, hook] of Object.entries(OURS)) hooks[event] = [...hooks[event] ?? [], { hooks: [hook] }];
  return withLine({ ...clean, hooks });
}

const hasLine = (settings) => modsIn(settings).includes(MOD);
const withLine = (settings) => (hasLine(settings) ? settings : { ...settings, env: { ...settings.env, [MODS]: [...modsIn(settings), MOD].join(':') } });

const hasHooks = (settings) => Object.entries(OURS).every(([event, hook]) => {
  const found = (settings.hooks?.[event] ?? []).flatMap((g) => g?.hooks ?? []).filter(isOurs);
  return found.length === 1 && same(found[0], hook);
});

/** Are this project's hooks in the settings file right now? They alone are enough to answer from the page. */
export function hooksInstalled(file = settingsPath()) {
  try { return hasHooks(read(file).settings); } catch { return false; }
}

/** And its line? Without it nobody can be watched while they write, and nobody who sleeps can be woken. */
export function lineInstalled(file = settingsPath()) {
  try { return hasLine(read(file).settings); } catch { return false; }
}

function write(file, text, settings) {
  const target = text === null ? file : fs.realpathSync(file); // keep a link a link
  const mode = text === null ? 0o600 : fs.statSync(target).mode & 0o777;
  let backup = null;
  if (text !== null) {
    backup = `${target}.before-floor-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    fs.writeFileSync(backup, text, { mode, flag: 'wx' });
  }
  const indent = /^\{\r?\n([ \t]+)/.exec(text ?? '')?.[1] ?? 2;
  const draft = `${target}.floor-${process.pid}`;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(draft, `${JSON.stringify(settings, null, indent)}\n`, { mode });
  fs.renameSync(draft, target);
  return backup;
}

function main(args) {
  const file = settingsPath();
  const unknown = args.find((a) => a !== '--yes' && a !== '--remove');
  if (unknown || args.length > 1) throw new Error('Use no flag to look, --yes to connect, or --remove to disconnect.');
  const { text, settings } = read(file);

  if (args[0] === '--remove') {
    const next = without(settings);
    if (same(next, settings)) { console.log(`Nothing of the office is in ${file}. Nothing to do.`); return; }
    const backup = write(file, text, next);
    console.log(`Took the office's hooks and its line out of ${file}.\nThe file as it was: ${backup}`);
    return;
  }
  const needsHooks = !hasHooks(settings);
  if (!needsHooks && hasLine(settings)) { console.log(`Already connected: both hooks and the line are in ${file}. Nothing to do.`); return; }
  if (args[0] === '--yes') {
    const backup = write(file, text, withOurs(settings));
    console.log(`Added ${needsHooks ? 'two hooks and the line' : 'the line'} to ${file}.${backup ? `\nThe file as it was: ${backup}` : ''}
A chat that is already running has the line after its next start.\nTo undo: npm run disconnect`);
    return;
  }
  const hooks = Object.fromEntries(Object.entries(OURS).map(([event, hook]) => [event, [{ hooks: [hook] }]]));
  const others = modsIn(settings).filter((dir) => dir !== MOD);
  console.log(`This would add ${needsHooks ? 'three things' : 'one thing, the line,'} to ${file} and keep everything else in it:\n
${JSON.stringify({ ...(needsHooks && { hooks }), env: { [MODS]: MOD } }, null, 2)}
${others.length ? `\nThe folders that are already in ${MODS} stay there: ${others.join(', ')}\n` : ''}
${needsHooks ? `- PermissionRequest is a hook. It brings an agent's question to the office and your answer back.
- Stop is a hook. It waits after a turn for a message from the office.
` : ''}- ${MODS} adds the line. It shows the office what Claude is writing, passes on what you type there,
  and wakes chats that sleep.

${needsHooks ? 'All three run' : 'It runs'} in every Claude Code session on this Mac, ${needsHooks ? 'talk' : 'talks'} to 127.0.0.1 only and never ${needsHooks ? 'call' : 'calls'} a model. When the
office is closed, or the session belongs to another account, nothing is passed on but the session id.

Nothing was changed. To add them: npm run connect -- --yes`);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) {
  try { loadEnv(); main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
