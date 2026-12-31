// Turns raw names and tool calls into short, plain words for the page.
import fs from 'node:fs';
import path from 'node:path';

/** Cut to a length without keeping the long original alive in memory, which a plain slice would do. */
export function clip(text, max) {
  if (text.length <= max) return text;
  return `${Buffer.from(text.slice(0, max - 1)).toString().replace(/\uFFFD$/, '').trimEnd()}…`;
}
export const oneLine = (text, max = 160) => clip(clip(String(text ?? ''), max * 4).replace(/\s+/g, ' ').trim(), max);

const upperFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// --- names ---------------------------------------------------------------------------------------

const SPELLING = { __proto__: null, ios: 'iOS', macos: 'macOS', api: 'API', ui: 'UI', ux: 'UX', qa: 'QA', ai: 'AI', sdk: 'SDK', cli: 'CLI', github: 'GitHub', mcp: 'MCP' };

/** 'ios-photo-kit' -> 'iOS Photo Kit', 'PhotoDiary' -> 'Photo Diary' */
export const niceName = (folder) => folder.split(/[-_\s]+/).filter(Boolean)
  .map((w) => SPELLING[w.toLowerCase()] ?? upperFirst(w).replace(/([a-z]{2})([A-Z])/g, '$1 $2')).join(' ');

export const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'other';

export const isScratch = (cwd) => cwd.includes('scratch-workspaces');

/** The folder that owns a working directory: for a worktree that is the main repository, not the worktree. */
function repoFolder(cwd) {
  for (let dir = cwd; dir !== path.dirname(dir); dir = path.dirname(dir)) {
    const git = path.join(dir, '.git');
    let stat;
    try { stat = fs.statSync(git); } catch { continue; }
    if (stat.isDirectory()) return dir;
    const link = /^gitdir: (.+?)\/\.git\/worktrees\//.exec(fs.readFileSync(git, 'utf8'));
    return link ? link[1] : dir;
  }
  const inside = /^(.+?)\/\.claude\/worktrees\//.exec(cwd); // a worktree that was already deleted
  return inside ? inside[1] : cwd;
}

/** { departmentId, department } for a session's folder. */
export function departmentOf(cwd, home) {
  let name = 'Special Projects';
  if (cwd && !isScratch(cwd)) {
    const repo = repoFolder(cwd);
    // A repository at the home folder says nothing about the work, so use the folder itself.
    const folder = repo === home ? cwd : repo;
    name = folder === home ? 'Front Desk' : niceName(path.basename(folder)) || 'Front Desk';
  }
  return { departmentId: slug(name), department: name };
}

/** 'claude-opus-5-6' -> 'Opus 5.6' */
export function modelLabel(model) {
  const m = /claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/.exec(model ?? '');
  if (!m) return model ? upperFirst(model.replace(/^claude-/, '')) : 'Claude';
  return `${upperFirst(m[1])} ${m[2]}${m[3] ? `.${m[3]}` : ''}`;
}

// --- tool calls ----------------------------------------------------------------------------------

// "Run the tests" reads better as "Running the tests" on a status line. Only words we know are verbs change.
const DOUBLED = new Set('run rerun get stop set cut scan grep map put plan ship swap trim unzip'.split(' '));
const VERBS = new Set(`add adjust apply ask build call change check clean clear clone close collect compare compile confirm convert copy
  count create debug delete diff download draw edit export extract fetch find fix format generate inspect install kill launch
  learn list load locate look make match measure merge move open parse pick preview print probe pull polish push query read rebuild recheck record refine remove
  rename render replace reset restart restore resolve retry review sample save search see send serve show sort start summarize switch take
  tap test tighten trace try tune update upload use validate verify view wait watch write`.split(/\s+/));

function asOngoing(sentence) {
  const [first, ...rest] = sentence.split(' ');
  const w = first.toLowerCase();
  let ing = null;
  if (DOUBLED.has(w)) ing = `${w}${w.at(-1)}ing`;
  else if (VERBS.has(w)) ing = `${/[^e]e$/.test(w) ? w.slice(0, -1) : w}ing`;
  return ing ? [upperFirst(ing), ...rest].join(' ') : upperFirst(sentence);
}

const file = (input) => path.basename(input.file_path ?? input.notebook_path ?? input.path ?? '') || 'a file';
const host = (url) => { try { return new URL(url).host; } catch { return 'a web page'; } };

const PLAIN = {
  __proto__: null, cat: 'Reading a file', head: 'Reading a file', tail: 'Reading a file', sed: 'Reading a file', less: 'Reading a file',
  grep: 'Searching the code', rg: 'Searching the code', ls: 'Looking for files', find: 'Looking for files',
};

function commandLine(command = '') {
  if (/\b(test|jest|vitest|pytest|xctest|swift test)\b/.test(command)) return 'Running tests';
  if (/\b(xcodebuild|swift build|npm run build|make)\b/.test(command)) return 'Building';
  // Past what only sets the stage: `P="$PWD"; cd "$P" && node x.mjs` runs node.
  const word = /(?:^|&&|;|\||\n)\s*(?:\w+=(?:"[^"]*"|'[^']*'|\S*?)[;\s]+)*(?!cd\b|sleep\b|export\b|\w+=)([\w./-]+)/.exec(command)?.[1];
  const name = word && path.basename(word);
  return PLAIN[name] ?? (name ? `Running ${name}` : 'Running a command');
}

const LINES = {
  __proto__: null, // tool names come from transcripts, so 'constructor' must not find anything
  Bash: (i) => (i.description ? asOngoing(i.description) : commandLine(i.command)),
  Read: (i) => `Reading ${file(i)}`,
  Edit: (i) => `Editing ${file(i)}`,
  MultiEdit: (i) => `Editing ${file(i)}`,
  NotebookEdit: (i) => `Editing ${file(i)}`,
  Write: (i) => `Writing ${file(i)}`,
  Grep: (i) => (i.pattern ? `Searching for “${oneLine(i.pattern, 40)}”` : 'Searching the code'),
  Glob: () => 'Looking for files',
  LS: () => 'Looking at a folder',
  WebSearch: () => 'Searching the web',
  WebFetch: (i) => `Reading ${host(i.url)}`,
  Agent: (i) => (i.description ? `Starting a helper: ${i.description}` : 'Starting a helper'),
  Workflow: () => 'Starting a team of helpers',
  Skill: (i) => `Using the ${niceName(String(i.skill ?? '').split(':').at(-1)) || 'right'} skill`,
  ToolSearch: () => 'Looking for the right tool',
  AskUserQuestion: () => 'Asking you a question',
  ExitPlanMode: () => 'Showing you a plan',
  EnterPlanMode: () => 'Starting to plan',
  TodoWrite: () => 'Updating the plan',
  SendMessage: () => 'Writing to a helper',
  SendUserFile: () => 'Sending you a file',
  Artifact: () => 'Publishing a page',
  ScheduleWakeup: () => 'Waiting before the next check',
  Monitor: () => 'Watching a background task',
  TaskOutput: () => 'Waiting for a background task',
  BashOutput: () => 'Checking a background task',
  TaskStop: () => 'Stopping a background task',
  KillShell: () => 'Stopping a background task',
};
LINES.Task = LINES.Agent;

// Connectors by a word in their server or tool name: some servers are only a uuid.
const APPS = [
  [/figma/i, 'Figma'], [/claude_browser/i, 'the browser'], [/chrome/i, 'Chrome'], [/ios_simulator__build/i, null, 'Building the iOS app'],
  [/ios_simulator/i, 'the iOS Simulator'], [/linear/i, 'Linear'], [/notion/i, 'Notion'], [/github/i, 'GitHub'], [/sentry/i, 'Sentry'],
  [/ccd_turn__update_plan/, null, 'Updating the plan'], [/ccd_turn__wrap_up/, null, 'Wrapping up'],
  [/ccd_session|ccd_sidebar/, null, 'Managing sessions'], [/artifact/i, 'artifacts'], [/terminal/i, 'the terminal'], [/slack/i, 'Slack'], [/gmail/i, 'Gmail'],
];

/** One short line for a tool call: "Reading layout.js". */
export function toolLine(name, input) {
  const known = LINES[name];
  if (known) return oneLine(known(input ?? {}), 90);
  for (const [word, app, line] of APPS) if (word.test(name)) return line ?? `Using ${app}`;
  const mcp = /^mcp__(.+?)__(.+)$/.exec(name);
  if (!mcp) return `Using ${niceName(name)}`;
  const server = /^[0-9a-f-]{36}$/.test(mcp[1]) ? mcp[2] : mcp[1].replace(/^plugin_/, '');
  return `Using ${niceName(server)}`;
}

/** The part of a call that matters when someone has to say yes to it. */
export function toolSummary(name, input) {
  const i = input ?? {};
  return oneLine(i.command ?? i.file_path ?? i.notebook_path ?? i.url ?? i.query ?? i.pattern ?? toolLine(name, i));
}

/** The whole input as readable text. */
export function toolDetail(input, max = 5000) {
  if (input === null || typeof input !== 'object') return clip(String(input ?? ''), max);
  return clip(Object.entries(input)
    .map(([k, v]) => { const t = typeof v === 'string' ? v : JSON.stringify(v, null, 2); return `${k}: ${t?.includes('\n') ? '\n' : ''}${t}`; })
    .join('\n'), max);
}

/** A request that waits for a yes, under its key. A person may only allow what they could read, so say when it was cut. */
const MAX_SHOWN = 100_000;
export const toRead = (key, text) => ({ [key]: clip(text, MAX_SHOWN), ...(text.length > MAX_SHOWN && { cut: true }) });

const ACTION_WORDS = { __proto__: null, create_pr: 'Create a PR', open_pr: 'Open the PR', commit: 'Commit', commit_and_push: 'Commit and push', push: 'Push', merge: 'Merge', archive: 'Archive this session' };

/** Button text for a wrap-up action. Some have only a code such as create_pr. */
export function actionLabel(action) {
  if (typeof action === 'string') return action;
  if (action?.label) return action.label;
  const code = action?.action ?? action?.type ?? action?.kind;
  if (!code) return null;
  return ACTION_WORDS[code] ?? upperFirst(String(code).replace(/[_-]+/g, ' '));
}
