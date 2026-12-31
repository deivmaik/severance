// The two ways to say no: to the page, with a sentence, and to a waiting hook, with nothing at all.

/** An error whose message can be shown to the person as it is. */
export class Refusal extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** 410 makes the hook's curl fail quietly, so the script prints nothing and exits 0. */
export function noAnswer(res) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(410).end();
}
