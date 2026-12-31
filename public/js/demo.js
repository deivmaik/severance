// Made-up agents, for looking at the office without a server (?demo=1&n=24).
// Same shapes as api.js. They work, ask, finish and start again, and whoever you look at writes it out as Claude
// would. Nothing here is real.

const rnd = (() => { // seeded, so two screenshots of the same moment look alike
  let s = 20261;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
})();
const pick = (list) => list[Math.floor(rnd() * list.length)];
const clip = (text) => (text.length > 160 ? `${text.slice(0, 157)}...` : text);
const later = (ms) => new Promise((r) => setTimeout(r, ms));

const DEPARTMENTS = {
  storefront: 'Storefront',
  mobile: 'Mobile app',
  data: 'Data platform',
  kit: 'Interface kit',
  release: 'Release desk',
};
const MODELS = [['claude-opus', 'Opus', 'high'], ['claude-sonnet', 'Sonnet', 'medium'], ['claude-haiku', 'Haiku', null]];

const PLANS = [
  ['Read the current code', 'Write a failing test', 'Fix the rounding', 'Run the full test suite', 'Write up what changed'],
  ['Map every place it is used', 'Agree on the new shape', 'Move the first screen', 'Move the other screens', 'Remove the old version', 'Check it on a small phone', 'Clean up'],
  ['Collect last week of logs', 'Group the errors', 'Find the first bad change', 'Propose a fix'],
  ['Draft the outline', 'Fill in the examples', 'Check the links'],
];
const TOOLS = [
  ['Read', 'Reading cart/total.ts', 'src/cart/total.ts\nlines 1 to 180'],
  ['Edit', 'Editing cart/total.ts', '- const total = items.reduce((sum, i) => sum + i.price, 0);\n+ const total = roundMoney(items.reduce((sum, i) => sum + i.price * i.count, 0));'],
  ['Bash', 'Running the tests', 'npm test -- cart\n\n  cart total\n    ok  adds two items\n    ok  rounds half cents to even\n    ok  ignores an empty cart\n\n3 passed in 1.2 s'],
  ['Grep', 'Searching for formatPrice', 'formatPrice\n\nsrc/cart/row.tsx:14\nsrc/cart/total.tsx:31\nsrc/orders/receipt.tsx:77'],
  ['Read', 'Reading docs/release-notes.md', 'docs/release-notes.md\nlines 1 to 64'],
  ['Bash', 'Checking types', 'npx tsc --noEmit\n\nNo errors.'],
  ['Write', 'Writing button.stories.tsx', 'export const Quiet = () => <Button tone="quiet">Cancel</Button>;\nexport const Loud = () => <Button tone="loud">Delete everything</Button>;\nexport const Busy = () => <Button isBusy>Saving</Button>;\nexport const Long = () => <Button>Save and go back to the list of open orders</Button>;'],
];
const THOUGHTS = [
  'The test fails only for carts with three or more rows, so it is not the discount. Let me follow one price from the row to the total. The row rounds to two digits, and the sum rounds again. That would explain exactly one cent.',
  'There are two ways to do this. I could change the shared helper, but nine other places use it and I would have to check them all. A small wrapper in this folder is safer, and it is easy to take out again later.',
  'The names in the file do not match the ones in the plan. Before I rename anything I should look at who imports them, and whether the old name is part of a saved format.',
];
const LINES = [
  'The total is rounded twice, once per row and once at the end. I will round only at the end and keep a test for it.',
  'All 214 tests pass. Next I will look at the empty state.',
  'Found it. The list asks for a new page **before** the first one has arrived, so the first page is shown twice.',
  'Two places still use the old name:\n\n- `src/orders/receipt.tsx`\n- `src/orders/email.tsx`\n\nI will change both and run the checks again.',
  'The log shows 38 errors since Tuesday. 31 of them have the same cause, a missing time zone on imported rows.',
  'This is ready to look at. The new spacing follows the 8 point grid, and nothing moves when the text gets longer.',
  'I timed the three slowest screens before and after:\n\n| Screen | Before | After | What helped |\n|---|---:|---:|---|\n| Order list | 1,240 ms | 310 ms | One request instead of `n + 1` |\n| Receipt | 480 ms | 450 ms | Nothing yet, the time goes into the logo |\n| **Search** | 900 ms | 120 ms | The index was missing |\n\nThe receipt is the next one to look at.',
  '### What I will change\n\n1. The row stops rounding and hands on the exact price.\n2. The total rounds once, at the end.\n3. A test keeps three carts that were wrong before.\n\n```\nroundMoney(items.reduce((sum, i) => sum + i.price * i.count, 0))\n```\n\nNothing changes for carts with one row.',
];
const TASK = '# Task\n\nMove the notification rows over to the new list row. Work only in `settings/`.\n\n- Keep the texts as they are.\n- Use the `trailing` slot for the switch.\n- Take pictures at the smallest and the largest text size.\n\n## When you are done\n\nReport which files changed and what you could not check. **Do not** start on the other screens.';
const ASKS = [
  'Can you check why the total is one cent off for some carts?',
  'Move the settings screens over to the new list row.',
  'Look into the import errors from this week.',
  'Please tidy the release notes before Thursday.',
];

const QUESTION = {
  kind: 'question', answerable: true,
  questions: [{
    question: 'Which carts should get the new rounding?', header: 'Rounding', multiSelect: false,
    options: [
      { label: 'Only new carts', description: 'Open carts keep the old total, so nobody sees a price change halfway through.' },
      { label: 'All carts', description: 'Simpler, but about 2% of open carts change by one cent.' },
      { label: 'Behind a switch', description: 'Ship it turned off and turn it on after the weekend.' },
    ],
  }, {
    question: 'What should I check before I open the pull request?', header: 'Checks', multiSelect: true,
    options: [
      { label: 'Unit tests', description: 'About 20 seconds.' },
      { label: 'Screenshot tests', description: 'About 6 minutes.' },
      { label: 'Old browsers', description: 'Runs the cart in two older versions.' },
      { label: 'Printed receipts', description: 'Compares ten sample receipts by hand.' },
    ],
  }],
};
const PERMISSION = {
  kind: 'permission', answerable: true, tool: 'Bash',
  summary: 'Delete the old build folders and build the app again',
  detail: 'rm -rf build/ .cache/bundles \\\n  && npm run build -- --mode staging --sourcemap \\\n  && node scripts/upload.mjs --target staging --keep 5 --notes "Rounding fix, second try"',
};
const PLAN = {
  kind: 'plan', answerable: true,
  plan: '## Move the settings screens to the new list row\n\nThe old row has its own padding and its own divider. The new one takes both from the list, so every screen gets shorter.\n\n1. Add a `trailing` slot to the new row, because three screens show a switch there.\n2. Move **Notifications** first. It is the smallest and has screenshot tests.\n3. Move Account, Privacy and Help in one go.\n4. Delete the old row and its styles.\n\n### Not included\n\n- The search field on top stays as it is.\n- No text changes.\n\n```\nsettings/\n  notifications.tsx   first\n  account.tsx         then these three\n  privacy.tsx\n  help.tsx\n```\n\n### Risk\n\nThe Help screen has rows with two lines. I will check those by eye at the largest text size.',
};
const ASK = {
  kind: 'ask', answerable: true,
  ask: 'The release notes are ready and all links work. Should I post them to the team page?',
  actions: ['Post them', 'Show me first', 'Not today'],
};
const CUT = {
  ...PERMISSION, cut: true, tool: 'Write', summary: 'src/checkout/countries.json',
  detail: `file_path: src/checkout/countries.json\ncontent: \n${Array.from({ length: 400 }, (_, i) => `  { "code": ${100 + i}, "form": ["name", "street", "city"], "hasStates": ${i % 7 === 0} },`).join('\n')}`,
};
const ELSEWHERE = {
  ...PERMISSION, answerable: false, tool: 'WebFetch', summary: 'Open a page on the public documentation site',
  detail: 'https://docs.example.com/imports/time-zones',
};

// The order matters: a small floor (n = 6) should still show something of everything.
// reach: how a message gets there, when it is not what their status says. outbox: what was sent and not read yet.
const CAST = [
  { title: 'Move every settings screen to the new list row', dept: 'kit', boss: true },
  { title: 'Fix the one cent rounding error in the cart', dept: 'storefront', pending: QUESTION },
  { title: 'Rebuild the staging bundle', dept: 'release', pending: PERMISSION },
  { title: 'Find out why imports fail since Tuesday', dept: 'data', outbox: ['queued', 'Please look at the imports from Sunday too.'] },
  { title: 'Make the order list load faster', dept: 'mobile' },
  { title: 'Write the release notes for version 8.2', dept: 'release', pending: ASK },
  { title: 'Settings rows, second pass', dept: 'kit', pending: PLAN },
  { title: 'Upgrade the test runner', dept: 'storefront', status: 'failed', outbox: ['lost', 'Go on with the old setting for now, and write down what is missing.'] },
  { title: 'Add a dark theme to the receipt', dept: 'storefront', status: 'done' },
  { title: 'Read the time zone docs and fix imported rows', dept: 'data', pending: ELSEWHERE },
  { title: 'Clean up unused icons', dept: 'kit', status: 'idle' },
  { title: 'Offline mode for the order screen, including what happens when two phones edit the same order', dept: 'mobile' },
  { title: 'Check color contrast on every button', dept: 'kit', reach: 'app' },
  { title: 'Nightly copy of the sales table', dept: 'data', status: 'done', reach: 'open' },
  { title: 'Shorter checkout form', dept: 'storefront', pending: CUT },
  { title: 'Crash when rotating the photo viewer', dept: 'mobile' },
  { title: 'Signing keys reminder', dept: 'release', status: 'idle' },
  { title: 'Rename the price helpers', dept: 'storefront', status: 'done' },
  { title: 'Compare two chart libraries', dept: 'data', calls: 95 },
  { title: 'Push message settings', dept: 'mobile' },
  { title: 'Weekly dependency check', dept: 'release' },
  { title: 'Search box on the help page', dept: 'storefront' },
  { title: 'Smaller app download', dept: 'mobile' },
  { title: 'Duplicate rows in the customer export', dept: 'data' },
  { title: 'Tooltip that follows the pointer', dept: 'kit' },
  { title: 'Gift cards, first sketch', dept: 'storefront' },
];
const HELPERS = ['Move the notification rows', 'Move the account rows', 'Check rows at large text sizes', 'Compare before and after pictures', 'Remove the old row styles', 'Update the examples page'];
const HELPER_SHARE = 4; // how many of the n people are helpers at most

const REACH = { working: 'queued', needs_you: 'queued', done: 'live', failed: 'live', idle: 'wake' };
const FIRST_STATE = { live: 'sent', queued: 'queued', wake: 'waking', open: 'open' };

const store = new Map(); // id -> { agent, items, nextAt, watch, isWriting, readAt }
let itemId = 0;
let stepId = 0;
let helperId = 0;

function addItem(rec, kind, text, extra = {}, at = Date.now()) {
  rec.items.push({ id: `i${++itemId}`, at, kind, text, ...extra });
  if (kind === 'note') return;
  rec.agent.preview = [...rec.agent.preview, { kind, text: clip(text) }].slice(-8);
  rec.agent.lastActivityAt = at;
}
function addTool(rec, at, [tool, text, detail] = pick(TOOLS), ok = rnd() > 0.06) {
  addItem(rec, 'tool', text, { tool, detail, ok }, at);
  return text;
}
const setStatus = (rec, status, statusText) => {
  if (rec.agent.status !== status) rec.agent.statusSince = Date.now();
  Object.assign(rec.agent, { status, statusText });
};
const freshPlan = (done = 0) => pick(PLANS).map((text, i) => ({
  text, status: i < done ? 'completed' : i === done ? 'in_progress' : 'pending',
}));
const finishPlan = (plan) => plan.map((p) => ({ ...p, status: 'completed' }));
const pendingText = (p) => ({ question: 'Has a question', permission: `Asks to use ${p.tool}`, plan: 'Has a plan to approve', ask: 'Finished, with a question' })[p.kind];

function makeAgent(id, cast, { parentId = null, index = 0 } = {}) {
  const now = Date.now();
  const [model, modelLabel, effort] = MODELS[index % MODELS.length];
  const status = cast.pending ? 'needs_you' : cast.status || 'working';
  const age = (2 + rnd() * 50) * 60000;
  const rec = {
    nextAt: now + rnd() * 6000,
    items: [],
    watch: null, // gets every piece of what they write, while someone looks
    isWriting: false,
    readAt: new Map(), // id of a waiting message -> when they read it
    agent: {
      id, parentId, title: cast.title, departmentId: cast.dept, department: DEPARTMENTS[cast.dept],
      model, modelLabel, effort, status, statusText: '', statusSince: now - age * 0.3, lastActivityAt: now,
      isOrchestrator: !!cast.boss, childIds: [], running: 0,
      plan: status === 'idle' ? [] : freshPlan(1 + Math.floor(rnd() * 3)), preview: [], pending: null,
      canReply: parentId ? 'app' : cast.reach ?? (cast.pending === ASK ? 'live' : REACH[status]),
      outbox: cast.outbox ? [{ id: `m${++itemId}`, state: cast.outbox[0], text: cast.outbox[1], at: now - 60000 }] : [],
      branch: parentId || status === 'idle' ? null : `work/${cast.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`,
      cwdName: `${cast.dept}-repo`, tokens: Math.round(20000 + rnd() * 160000),
    },
  };
  // Enough history that scrolling up has something to load.
  const turns = parentId ? 1 : index % 3 === 1 ? 24 : 3;
  for (let t = 0; t < turns; t++) {
    const at = now - age - (turns - t) * 400000;
    addItem(rec, parentId ? 'note' : 'you', parentId ? TASK : pick(ASKS), {}, at);
    addItem(rec, 'agent', pick(LINES), {}, at + 20000);
    const calls = t === turns - 1 && cast.calls || 2 + Math.floor(rnd() * 6);
    for (let c = 0; c < calls; c++) addTool(rec, at + 30000 + c * 8000);
    if (!cast.calls) addItem(rec, 'agent', pick(LINES), {}, at + 90000);
    if (t === turns - 2) addItem(rec, 'note', 'Earlier messages were summarized to save space', {}, at + 95000);
  }
  rec.agent.statusText = rec.agent.preview.at(-2)?.text ?? '';
  if (status === 'done') { rec.agent.statusText = 'Finished'; rec.agent.plan = finishPlan(rec.agent.plan); }
  if (status === 'idle') rec.agent.statusText = 'Nothing to do right now';
  if (status === 'failed') {
    rec.agent.statusText = 'Stopped: the test runner could not start';
    addItem(rec, 'tool', 'Running the tests', { tool: 'Bash', ok: false, detail: 'npm test\n\nError: Cannot find module "runner/config"\n    at load (runner/index.js:12:9)' });
    addItem(rec, 'agent', 'I could not get the new runner to start. It needs a setting that this project does not have yet.');
  }
  if (cast.pending) ask(rec, cast.pending);
  store.set(id, rec);
  return rec;
}
function ask(rec, pending) {
  rec.agent.pending = { ...pending, id: `p${++itemId}`, since: Date.now() - Math.round((pending.answerable ? 200000 : 0) + rnd() * 200000) }; // N goes to one you can answer first
  rec.agent.statusSince = rec.agent.pending.since;
  Object.assign(rec.agent, { status: 'needs_you', statusText: pendingText(pending) });
  if (pending.kind === 'ask') rec.agent.plan = finishPlan(rec.agent.plan);
}

/** handlers as in api.js. n defaults to ?n= in the address, then 24. */
export function connectDemo(handlers, { n = Number(new URLSearchParams(location.search).get('n') ?? 24) } = {}) {
  store.clear();
  const helpers = n > 5 ? Math.min(HELPER_SHARE, n - 5) : 0;
  for (let i = 0; i < n - helpers; i++) {
    const cast = CAST[i % CAST.length];
    makeAgent(`local_demo-${i}`, i < CAST.length ? cast : { title: `${cast.title}, part ${1 + Math.floor(i / CAST.length)}`, dept: cast.dept }, { index: i });
  }
  const boss = store.get('local_demo-0');
  const hire = () => {
    const id = `sub:local_demo-0:h${++helperId}`;
    const rec = makeAgent(id, { title: HELPERS[helperId % HELPERS.length], dept: boss.agent.departmentId }, { parentId: boss.agent.id, index: 3 * helperId + 2 });
    boss.agent.childIds = [...boss.agent.childIds, id];
    return rec;
  };
  for (let i = 0; i < helpers; i++) hire();

  const send = (rec) => handlers.agent?.(structuredClone(rec.agent));

  /** One step of someone who works. While you look at them it takes as long as Claude would. */
  async function work(rec) {
    const { agent } = rec;
    const dice = rnd();
    const tool = dice < (rec.watch ? 0.8 : 0.68) ? pick(TOOLS) : null;
    const text = !tool || (rec.watch && dice < 0.35) ? pick(LINES) : '';
    const thought = rec.watch && rnd() < 0.7 ? THOUGHTS[rec.thoughts = ((rec.thoughts ?? -1) + 1) % THOUGHTS.length] : '';
    let item = null;
    if (rec.watch) {
      rec.isWriting = true;
      await writeOut(rec, [
        thought && { kind: 'thinking', text: thought },
        text && { kind: 'text', text, isClosing: !tool },
        tool && { kind: 'tool', tool: tool[0], line: tool[1], text: JSON.stringify({ [tool[0] === 'Bash' ? 'command' : 'content']: tool[2] }) },
      ].filter(Boolean));
    }
    if (thought) addItem(rec, 'thought', thought);
    if (text) addItem(rec, 'agent', text);
    if (tool) {
      setStatus(rec, 'working', addTool(rec, Date.now(), tool, rec.watch ? null : undefined));
      item = rec.items.at(-1);
      if (item.ok === null) agent.running = 1;
    }
    agent.tokens += Math.round(rnd() * 1800);
    if (!store.has(agent.id)) return;
    send(rec);
    if (item?.ok === null) {
      await later(1200 + rnd() * 3500);
      item.ok = rnd() > 0.06;
      agent.running = 0;
      send(rec);
    }
    rec.isWriting = false;
    if (rec.watch) rec.nextAt = Date.now() + 300;
  }

  function step(rec) {
    const { agent } = rec;
    rec.nextAt = Date.now() + 3000 + rnd() * 9000;
    if (agent.status === 'done') {
      if (agent.parentId) { // a finished helper goes home, and the manager may hire another
        store.delete(agent.id);
        boss.agent.childIds = boss.agent.childIds.filter((c) => c !== agent.id);
        handlers.remove?.(agent.id);
        send(boss);
        if (boss.agent.childIds.length < helpers) { send(hire()); send(boss); }
        return;
      }
      if (rec.watch || rnd() < 0.8) return; // nobody else gives them work while you are there
      addItem(rec, 'you', pick(ASKS));
      agent.plan = freshPlan();
      agent.canReply = 'queued';
      setStatus(rec, 'working', 'Reading your message');
    } else if (agent.status === 'working') {
      const now = agent.plan.findIndex((p) => p.status === 'in_progress');
      if (rnd() < 0.84 || now < 0) { work(rec); return; }
      else {
        agent.plan = agent.plan.map((p, i) => ({ ...p, status: i <= now ? 'completed' : i === now + 1 ? 'in_progress' : 'pending' }));
        if (now === agent.plan.length - 1 && !agent.isOrchestrator) {
          addItem(rec, 'agent', pick(LINES));
          if (agent.canReply === 'queued') agent.canReply = 'live';
          setStatus(rec, 'done', 'Finished');
        } else if (now === agent.plan.length - 1) agent.plan = freshPlan();
      }
    } else return; // people who wait for you, failed or are idle stay as they are
    send(rec);
  }

  const timers = [
    setTimeout(() => {
      handlers.online?.(true);
      handlers.snapshot?.({ agents: [...store.values()].map((r) => structuredClone(r.agent)), connected: true, account: 'worker@example.com' });
    }, 60),
    setInterval(() => {
      const now = Date.now();
      for (const rec of [...store.values()]) {
        if (rec.isWriting) continue;
        const waiting = rec.agent.outbox.find((m) => m.state === 'queued' && rec.readAt.get(m.id) < now);
        if (waiting) read(rec, waiting); else if (rec.nextAt < now) step(rec);
      }
    }, 300),
  ];
  demoApi.changed = (id) => { if (store.has(id)) send(store.get(id)); };
  return { close() { clearTimeout(timers[0]); clearInterval(timers[1]); } };
}

/** The pieces of one step, a few words at a time. They hurry up when nobody looks any more. A closing answer comes in one piece. */
async function writeOut(rec, pieces) {
  const step = `step ${++stepId}`;
  const blocks = [];
  const tell = (over) => rec.watch?.({ step, blocks: structuredClone(blocks), over });
  for (const { text, isClosing, ...piece } of pieces) {
    if (isClosing && rec.watch) await later(3000);
    const block = { i: blocks.length, ...piece, text: '' };
    blocks.push(block);
    while (rec.watch && block.text.length < text.length) {
      block.text = isClosing ? text : text.slice(0, block.text.length + 10 + Math.floor(rnd() * 26));
      tell(false);
      await later(120);
    }
  }
  tell(true);
  if (rec.watch) await later(500); // the conversation is a moment behind
}

/** A message arrives: it leaves the outbox, shows up in the conversation, and they start on it. */
function read(rec, message) {
  const { agent } = rec;
  if (!agent.outbox.includes(message)) return; // taken back
  agent.outbox = agent.outbox.filter((m) => m !== message);
  addItem(rec, 'you', message.text);
  if (agent.status !== 'working') agent.plan = freshPlan();
  if (agent.canReply !== 'app') agent.canReply = 'queued';
  setStatus(rec, 'working', 'Reading your message');
  rec.nextAt = Date.now() + 1200;
  demoApi.changed(agent.id);
}
/** Claude has it, and starts on it a moment later. */
async function hand(rec, message, after) {
  await later(after);
  message.state = 'sent';
  demoApi.changed(rec.agent.id);
  await later(1500);
  read(rec, message);
}
function post(rec, text) {
  const { agent } = rec;
  const delivery = agent.canReply;
  if (delivery === 'app') throw new Error('This chat cannot be reached from here. Open it in Claude to write to it.');
  const message = { id: `m${++itemId}`, text, at: Date.now(), state: FIRST_STATE[delivery] };
  agent.outbox = [...agent.outbox, message];
  if (delivery === 'queued') rec.readAt.set(message.id, Date.now() + 7000);
  if (delivery === 'live') hand(rec, message, 0);
  if (delivery === 'wake') hand(rec, message, 3000);
  demoApi.changed(agent.id);
  return { delivery };
}

const need = (id) => {
  const rec = store.get(id);
  if (!rec) throw new Error('This agent has already left.');
  return rec;
};

const tooLate = (text) => Object.assign(new Error(text), { status: 409 }); // as the server says it

let sending = 0;
const counted = (fn) => async (...args) => {
  sending++;
  try { return await fn(...args); } finally { sending--; }
};

export const demoApi = {
  changed() {}, // replaced by connectDemo, so an answer shows up on the floor
  get isSending() { return sending > 0; },
  async items(id, { limit = 80, before } = {}) {
    await later(90);
    const { items } = need(id);
    const end = before ? items.findIndex((i) => i.id === before) : items.length;
    const start = Math.max(0, end - limit);
    return { items: structuredClone(items.slice(start, end)), more: start > 0 };
  },
  live(id, onStep) {
    const rec = store.get(id);
    if (!rec) return { close() {} };
    rec.watch = onStep;
    if (rec.agent.status === 'working') rec.nextAt = Math.min(rec.nextAt, Date.now() + 600);
    for (const m of rec.agent.outbox) if (!rec.readAt.has(m.id)) rec.readAt.set(m.id, Date.now() + 20000); // it was there before you came
    return { close() { if (rec.watch === onStep) rec.watch = null; } };
  },
  answer: counted(async (id, body) => {
    await later(500);
    const rec = need(id);
    const { pending } = rec.agent;
    if (pending?.id !== body.pendingId) throw tooLate('This was already answered.');
    rec.agent.pending = null;
    if (pending.kind === 'ask') {
      setStatus(rec, 'done', 'Finished');
      return post(rec, body.message);
    }
    const said = body.answers ? Object.values(body.answers).flat().join(', ') : body.message;
    if (said) addItem(rec, 'you', said);
    setStatus(rec, 'working', 'Reading your answer');
    rec.nextAt = Date.now() + 2500;
    demoApi.changed(id);
    return { delivery: 'live' };
  }),
  message: counted(async (id, text) => {
    await later(400);
    return post(need(id), text);
  }),
  forget: counted(async (id, messageId) => {
    await later(150);
    const { agent } = need(id);
    const message = agent.outbox.find((m) => m.id === messageId);
    if (!message) throw tooLate('This message is no longer waiting.');
    if (message.state === 'sent' || message.state === 'waking') throw tooLate('Claude already has this message.');
    agent.outbox = agent.outbox.filter((m) => m !== message);
    demoApi.changed(id);
    return { text: message.text };
  }),
  open: counted(async (id) => {
    await later(200);
    const rec = need(id);
    for (const m of rec.agent.outbox) if (m.state === 'open') hand(rec, m, 2500);
    return { opened: true };
  }),
};
