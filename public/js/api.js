// The only file that talks to the server. Everything else gets plain objects and callbacks.

const GRACE_MS = 1500; // a quick reconnect should not flash the "offline" banner
const TIMEOUT_MS = 20000;
const DIALOG_MS = 70000; // the macOS dialog gives up after 60 s
const KEY = 'floor-key';

/** A line to the server that comes back by itself. The browser does that after a drop, but gives up for good on an HTTP error. */
function openLine(path, { on, onopen, onerror }) {
  let source = null;
  let retry = 0;
  let retryTimer = 0;
  const start = () => {
    source = new EventSource(path);
    source.onopen = () => { retry = 0; onopen?.(); };
    source.onerror = () => {
      onerror?.();
      if (source.readyState !== EventSource.CLOSED) return;
      clearTimeout(retryTimer);
      retryTimer = setTimeout(start, Math.min(10000, 1000 * 2 ** retry++));
    };
    for (const [name, handle] of Object.entries(on)) source.addEventListener(name, (e) => handle(JSON.parse(e.data || '{}')));
  };
  start();
  return { close() { clearTimeout(retryTimer); source.close(); } };
}

/**
 * Listen to the server. Every handler is optional:
 * snapshot({ agents, connected, account }), agent(agent), remove(id), connected(bool), reload(), online(bool)
 */
export function connect(handlers) {
  let graceTimer = 0;
  let isOnline = null;

  const setOnline = (value) => {
    clearTimeout(graceTimer);
    graceTimer = 0;
    if (isOnline === value) return;
    isOnline = value;
    handlers.online?.(value);
  };

  const line = openLine('/api/events', {
    onopen: () => setOnline(true),
    onerror: () => { graceTimer ||= setTimeout(() => setOnline(false), GRACE_MS); },
    on: {
      snapshot: (d) => handlers.snapshot?.(d),
      agent: (d) => handlers.agent?.(d.agent),
      remove: (d) => handlers.remove?.(d.id),
      connected: (d) => handlers.connected?.(d.connected),
      reload: () => handlers.reload?.(),
    },
  });
  return { close() { clearTimeout(graceTimer); line.close(); } };
}

async function call(path, { timeout = TIMEOUT_MS, ...options } = {}) {
  let res;
  try {
    res = await fetch(path, { ...options, signal: AbortSignal.timeout(timeout) });
  } catch (e) {
    if (e.name !== 'TimeoutError' && e.name !== 'AbortError') throw new Error('The office is not running.'); // some browsers call it an abort
    throw Object.assign(new Error('The office did not answer in time, so this may not have arrived.'), { unsure: true });
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(body?.error || `Something went wrong in the office (${res.status}).`), { status: res.status });
  return body;
}

let sending = 0; // requests that change something and are on their way

async function send(path, body, timeout) {
  sending++;
  try {
    return await call(path, {
      method: 'POST',
      timeout,
      headers: {
        'content-type': 'application/json',
        'x-floor-token': document.querySelector('meta[name="floor-token"]')?.content ?? '',
        'x-floor-key': localStorage.getItem(KEY) ?? '',
      },
      body: JSON.stringify(body),
    });
  } finally { sending--; }
}

const post = (id, action, body = {}) => send(`/api/agents/${encodeURIComponent(id)}/${action}`, body);

/** Answering needs a key. The first time, a dialog on this Mac asks the person, then the answer goes out. */
async function postWithKey(id, action, body) {
  try {
    if (localStorage.getItem(KEY)) return await post(id, action, body); // without one it is refused, and the console shows an error
  } catch (e) {
    if (e.status !== 401) throw e;
  }
  api.onPairing?.(true);
  try {
    localStorage.setItem(KEY, (await send('/api/pair', {}, DIALOG_MS)).key);
  } finally { api.onPairing?.(false); }
  return post(id, action, body);
}

/** Every function rejects with an Error whose message can be shown to the person as it is. */
export const api = {
  items(id, { limit = 80, before } = {}) {
    const query = new URLSearchParams({ limit });
    if (before) query.set('before', before);
    return call(`/api/agents/${encodeURIComponent(id)}/items?${query}`);
  },
  /**
   * What this agent is writing right now, until close(). onStep({ step, blocks, over }) gets all of the current step
   * each time it grows, and null when the line is gone. Nobody looks at a hidden tab, so it has no line: the chat
   * then has nothing to send, and the few lines a browser allows per server stay free for the other tabs.
   */
  live(id, onStep) {
    let line = null;
    const hang = () => { line?.close(); line = null; };
    const look = () => {
      if (document.hidden) { hang(); onStep(null); return; }
      line ??= openLine(`/api/agents/${encodeURIComponent(id)}/live`, { on: { live: onStep }, onerror: () => onStep(null) });
    };
    document.addEventListener('visibilitychange', look);
    look();
    return { close() { document.removeEventListener('visibilitychange', look); hang(); } };
  },
  answer: (id, body) => postWithKey(id, 'answer', body),
  message: (id, text) => postWithKey(id, 'message', { text }),
  forget: (id, messageId) => postWithKey(id, 'forget', { messageId }),
  open: (id) => post(id, 'open'),
  /** True while any of these is on its way, the dialog on this Mac included. A reload would lose it. */
  get isSending() { return sending > 0; },
  onPairing: null, // (waiting: boolean) => void, while the dialog is up
};
