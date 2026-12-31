// Which browsers may answer agents.
//
// Anyone on this Mac can load the page, and that includes an agent that runs curl. So the page alone is not
// enough to approve anything: the first answer from a browser brings up a macOS dialog that a person has to
// click. The browser then keeps a key, and only the key's hash is stored here.
import { execFile } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Refusal } from './refusal.mjs';

const MAX_BROWSERS = 10;
const PAUSE_AFTER_NO = 20_000; // so that nothing can nag you into clicking yes
const hash = (key) => createHash('sha256').update(key).digest();

const DIALOG = `display dialog "A browser wants to answer your Claude agents from the office." & return & return & ¬
  "Allow this only if you just tried to answer or write to an agent there. You are asked once per browser." ¬
  with title "The Severed Floor" buttons {"Don't allow", "Allow"} default button "Don't allow" cancel button "Don't allow" with icon caution giving up after 60`;

/** True only when a person clicked Allow. Closing it, waiting or any error means no. */
const askOnScreen = () => new Promise((done) => {
  execFile('/usr/bin/osascript', ['-e', DIALOG], (e, out) => done(!e && out.trim() === 'button returned:Allow, gave up:false'));
});

export class Pairing {
  #hashes = [];
  #asking = false;
  #refusedAt = -Infinity;

  constructor({ stateDir, askPerson = askOnScreen, now = Date.now }) {
    this.file = path.join(stateDir, 'browsers.json');
    this.askPerson = askPerson;
    this.now = now;
    try { this.#hashes = JSON.parse(fs.readFileSync(this.file, 'utf8')).filter((h) => /^[0-9a-f]{64}$/.test(h)); } catch { /* none yet */ }
  }

  knows(key) {
    if (typeof key !== 'string' || !/^[0-9a-f]{64}$/.test(key)) return false;
    const given = hash(key);
    return this.#hashes.some((h) => timingSafeEqual(given, Buffer.from(h, 'hex')));
  }

  async pair() {
    if (this.#asking) throw new Refusal(409, 'A dialog on this Mac is already waiting for your answer.');
    if (this.now() - this.#refusedAt < PAUSE_AFTER_NO) throw new Refusal(403, 'You just said no to this browser. Try again in a moment.');
    this.#asking = true;
    try {
      if (!await this.askPerson()) {
        this.#refusedAt = this.now();
        throw new Refusal(403, 'This browser may only watch until you allow it in the dialog.');
      }
    } finally { this.#asking = false; }
    const key = randomBytes(32).toString('hex');
    this.#hashes = [...this.#hashes, hash(key).toString('hex')].slice(-MAX_BROWSERS);
    const draft = `${this.file}.new`;
    fs.writeFileSync(draft, JSON.stringify(this.#hashes), { mode: 0o600 });
    fs.renameSync(draft, this.file);
    return { key };
  }
}
