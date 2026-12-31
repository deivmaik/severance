// Your own settings: .env.local beside package.json, if there is one (.env.example says what can go in it).
// What is already set in the terminal wins. A file that is there but cannot be read stops the start: it may say whose
// chats to show, and without it those of another account could be shown.
import fs from 'node:fs';
import path from 'node:path';
import { parseEnv } from 'node:util';

export function loadEnv(file = path.join(import.meta.dirname, '..', '.env.local')) {
  if (!fs.lstatSync(file, { throwIfNoEntry: false })) return;
  let text;
  try { text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (e) { throw new Error(`${file} is there, but it cannot be read (${e.code}).`); }
  if (/[\0\uFFFD]/.test(text)) throw new Error(`${file} cannot be read. Save it as plain text in UTF-8.`);
  for (const [name, value] of Object.entries(parseEnv(text))) process.env[name] ??= value;
}

/** The port to start with. PORT may be left out, but a wrong one is not guessed at. */
export function portIn(value, normal) {
  const text = value?.trim();
  if (!text) return normal;
  if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > 65_535) throw new Error(`PORT is ${text}, but it must be a whole number from 1 to 65535.`);
  return Number(text);
}
