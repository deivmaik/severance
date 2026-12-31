// The office's line into a running chat. It runs inside every chat on this Mac and does three things:
//   1. while someone looks at this chat's laptop, it sends what Claude is writing to the office, piece by piece
//   2. it submits what the person typed in the office, as their own words
//   3. it can hand such a text to a chat that is asleep, through the Claude app
//
// None of this calls a model, and nothing here can approve anything. It talks to 127.0.0.1 only, and says nothing but
// the session id until the office answers that the chat is one of its own.
import type { EngineInterface, Register, TurnStepChunk } from 'claude-code'

type Line = { session: string; url: string; headers: Record<string, string> }
type Job = { id: string; do: 'say'; session: string; text: string } | { id: string; do: 'carry'; to: string; text: string }
type Inbox = { watch: boolean; jobs: Job[] }
type Part = { i: number; kind: 'text' | 'thinking' | 'tool'; text: string; tool?: string }
type Step = { key: string; agentId?: string; blocks: Map<number, Part & { sent: number }>; over: boolean; again: boolean }

const CARRY = 'mcp__ccd_session_mgmt__send_message'
const CARRIED = 'The user wrote this from the office page:'
const HOLD_MS = 60_000 // the office answers an empty inbox after 45 s
const AGAIN_MS = 10_000 // how often to look for an office that is closed
const PAUSE_MS = 250 // an answer without news is followed by a new request, but not at once
const FLUSH_MS = 120

// The engine only lets `$` into functions that are declared at the top of the file, so everything lives here.
let line: Line | null = null
let watching = false
let started = false
let status = 'idle'
let telling = false
let flushing = false
let timer = false
const steps = new Set<Step>() // one per loop (the main one and each helper), and those before it that are not sent yet

// --- the line ------------------------------------------------------------------------------------------

/** The office, when it is open and this chat is one of its own. The files are gone when it is closed. */
async function findOffice($: EngineInterface): Promise<Line | null> {
  const read = async (file: string) => String(await $.fs.read(file)).trim()
  const elsewhere = await read(`${$.plugin.root}/state-dir`).catch(() => '')
  const state = elsewhere || `${$.plugin.root}/../.state`
  const port = await read(`${state}/port`).catch(() => '')
  const header = (await read(`${state}/hook-header`).catch(() => '')).split(': ')
  if (!/^\d+$/.test(port) || !header[0] || !header[1]) return null
  const found = { session: await $.session.id(), url: `http://127.0.0.1:${port}`, headers: { [header[0]]: header[1], 'content-type': 'application/json' } }
  // A chat of another account says nothing more than its id.
  const mine = await $.http.fetch(`${found.url}/hook/mine?session=${found.session}`, { headers: found.headers, timeoutMs: 5_000, redirect: 'manual' })
  return mine.ok && mine.text === 'yes' ? found : null
}

async function send($: EngineInterface, to: Line, path: string, body: object, timeoutMs = 5_000) {
  return $.http.fetch(`${to.url}${path}`, {
    method: 'POST', headers: to.headers, timeoutMs, redirect: 'manual', body: JSON.stringify({ session: to.session, ...body }),
  })
}

/** For the conversation that is open now. After /clear it is another one, and the office may not know that one. */
async function post($: EngineInterface, path: string, body: object, timeoutMs?: number) {
  if (line && line.session !== await $.session.id()) line = await findOffice($)
  return line && send($, line, path, body, timeoutMs)
}

/** What the chat is doing. One request at a time, because two can overtake each other, and then the office believes the older one. */
async function tell($: EngineInterface) {
  if (telling || !line) return
  telling = true
  for (let told = ''; told !== status;) {
    told = status
    await post($, '/mod/state', { status: told }).catch(() => null)
  }
  telling = false
}

/** Ask for work, do it, ask again. An open request is how the office knows this chat can be reached. */
async function listen($: EngineInterface) {
  let taken = false // the same chat also runs in another window, and that one has the line
  while (true) {
    let inbox: Inbox | null = null
    let from: Line | null = null
    try {
      if (line?.session !== await $.session.id()) line = await findOffice($)
      from = line
      if (from) {
        const canCarry = (await $.tool.list()).some((t) => t.name === CARRY)
        const res = await send($, from, '/mod/inbox', { status, watching, canCarry, taken }, HOLD_MS)
        taken = res.status === 409
        const said = res.ok ? (JSON.parse(res.text) as Inbox | null) : null
        if (Array.isArray(said?.jobs)) inbox = said
      }
    } catch { /* the office closed, or it restarted with a new header */ }
    if (!inbox || !from) {
      line = null
      watch(false)
      await $.clock.sleep(AGAIN_MS)
      continue
    }
    if (!inbox.jobs.length && !!inbox.watch === watching) await $.clock.sleep(PAUSE_MS)
    watch(!!inbox.watch)
    if (watching) flushSoon($)
    for (const job of inbox.jobs) void work($, from, job).catch(() => null)
  }
}

async function work($: EngineInterface, from: Line, job: Job) {
  let ok = false
  let said = ''
  try {
    if (job.do === 'say') {
      // After /clear this process is another conversation, and the person did not write to that one.
      if (job.session !== await $.session.id()) throw new Error('Another conversation is open here now.')
      // Resolves when the turn starts. The person typed this in the office, so it goes in as their words.
      const entered = await $.prompt.submit({ text: job.text, asUser: true })
      ok = entered.drop === undefined
      said = entered.drop ?? ''
    } else {
      const sent = await $.tool.call({ tool: CARRY, session_id: job.to, message: job.text } as Parameters<typeof $.tool.call>[0])
      ok = sent.deny === undefined && !sent.isError
      said = sent.deny ?? sent.text ?? ''
    }
  } catch (error) { said = String(error) }
  await send($, job.do === 'say' ? { ...from, session: job.session } : from, '/mod/done', { id: job.id, ok, said: said.slice(0, 500) })
}

/**
 * A message that woke this chat came in through another one, so Claude would read it as somebody else's words.
 * The office knows what the person typed for this chat. Only when it says so, that takes the place of the carried copy.
 */
async function claim($: EngineInterface, carried: string): Promise<boolean> {
  line ??= await findOffice($)
  const res = await post($, '/mod/claim', { text: carried })
  const job = res?.ok ? (JSON.parse(res.text) as { id?: string; text?: string }) : null
  if (!line || !job?.id || !job.text || !carried.includes(job.text)) return false
  void work($, line, { id: job.id, do: 'say', session: line.session, text: job.text }).catch(() => null)
  return true
}

// --- what Claude is writing ----------------------------------------------------------------------------

function note(step: Step, chunk: TurnStepChunk) {
  if (chunk.kind === 'text' || chunk.kind === 'thinking') {
    const b = step.blocks.get(chunk.index) ?? { i: chunk.index, kind: chunk.kind, text: '', sent: 0 }
    b.text += chunk.text
    step.blocks.set(chunk.index, b)
  } else if (chunk.kind === 'tool') {
    step.blocks.set(chunk.index, { i: chunk.index, kind: 'tool', tool: chunk.name, text: '', sent: -1 }) // -1: the name is news
  } else if (chunk.kind === 'input') {
    const b = step.blocks.get(chunk.index)
    if (b) b.text += chunk.json
  } else if (chunk.kind === 'stop') step.over = true
}

/** Someone starts or stops looking. Whoever comes next sees a step from its beginning, and what is over in the conversation. */
function watch(now: boolean) {
  if (now === watching) return
  watching = now
  for (const step of steps) if (step.over) steps.delete(step); else rewind(step)
}

function rewind(step: Step) {
  for (const b of step.blocks.values()) b.sent = b.tool ? -1 : 0
}

function flushSoon($: EngineInterface) {
  if (timer || !watching) return
  timer = true
  $.clock.after(FLUSH_MS, () => { timer = false; if (watching) void flush($) })
}

/** Send only what is new, one request at a time, so the pieces arrive in order. */
async function flush($: EngineInterface) {
  if (flushing) { flushSoon($); return }
  flushing = true
  for (const step of steps) {
    // The office keeps one step per loop, so the last pieces of the one before go first. They come with the next flush.
    if ([...steps].find((x) => x.agentId === step.agentId) !== step) continue
    const about = { agentId: step.agentId, step: step.key }
    const { over } = step // it can end while the request below is on its way, and then the end still has to go out
    try {
      if (step.again) await post($, '/mod/live', { ...about, parts: [], over: true })
      step.again = false
      const parts: Part[] = []
      for (const b of step.blocks.values()) {
        if (b.sent >= b.text.length) continue
        parts.push({ i: b.i, kind: b.kind, text: b.text.slice(Math.max(0, b.sent)), ...(b.tool && { tool: b.tool }) })
        b.sent = b.text.length
      }
      if (parts.length || over) await post($, '/mod/live', { ...about, parts, over })
      if (over) steps.delete(step)
    } catch {
      // Nobody knows if it arrived. The office forgets this step and gets it again, so that no words are missing or twice.
      step.again = true
      rewind(step)
      flushSoon($)
    }
  }
  flushing = false
}

export const register: Register = (on) => {
  on('turn.step', async function* ($, e, next) {
    const step: Step = { key: `${e.turnId}.${e.index}`, ...(e.agentId && { agentId: e.agentId }), blocks: new Map(), over: false, again: false }
    // The engine can walk away from a step without a word. When the next one starts, it is over all the same.
    for (const old of steps) if (old.agentId === step.agentId) { old.over = true; if (!watching) steps.delete(old) }
    steps.add(step)
    const stream = next(e)
    let isWhole = false
    try {
      while (true) {
        const chunk = await stream.next()
        if (chunk.done) { isWhole = true; return chunk.value }
        note(step, chunk.value)
        if (watching) flushSoon($)
        yield chunk.value
      }
    } finally {
      if (!isWhole) void stream.return(undefined as never).catch(() => null) // whoever reads this left early, so what is below can stop too
      step.over = true
      if (watching) flushSoon($); else steps.delete(step)
    }
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.origin.kind === 'composer' || e.origin.kind === 'plugin' || !e.text.includes(CARRIED)) return next(e)
    if (!await claim($, e.text).catch(() => false)) return next(e) // the carried copy says the same, only less directly
    return { drop: 'Your own message from the office takes its place.' }
  }).catch(($, e, next) => next(e))

  on('session.state', ($, e, next) => {
    status = e.status
    void tell($)
    return next(e)
  })

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    if (!started) { started = true; void listen($) } // it fires again after /clear
    return result
  })
}
