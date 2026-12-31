# The Severed Floor: how the pieces fit

A walkable 3D office on localhost. Every person is one live Claude agent from ONE account (server/account.mjs decides which).
Inspired by the look of the TV show Severance: a huge, too-empty, low white room, green carpet, one island of desks, long
white corridors. Use our own names and signs. Never use the show's company name, logo or character names.

Hard rules
- Reading is free: no module may ever call a model, the `claude` CLI, or any network host except 127.0.0.1.
- No build step, no framework, no new dependency. Browser ES modules. `three` 0.188 is imported as 'three' and
  'three/addons/...' through an import map (/vendor/three/build/three.module.js, /vendor/three/examples/jsm/).
- It runs next to heavy work on the same laptop. Budget for the whole scene at 1440x900: under 120 draw calls,
  under 350k triangles, under 4 ms of JS per frame with 24 people. Merge or instance static geometry. No per-frame allocation.
- No downloaded models, textures or fonts. Everything is procedural (geometry, canvas textures). System fonts only.
- All text from transcripts is untrusted: textContent only, never innerHTML.
- Plain, short UI words, sentence case. No em dashes in UI text. American English.
- Units are metres, y up. Heading `ry` faces (sin ry, 0, cos ry). Read public/js/layout.js first: it is the floor plan and
  is finished. Do not edit it; report problems instead.

## Agent (server -> browser)
```ts
type Agent = {
  id: string            // 'local_<uuid>' for a session, 'sub:<sessionId>:<agentId>' for a helper
  parentId: string|null // helpers point at their session
  title: string
  departmentId: string, department: string
  model: string, modelLabel: string, effort: string|null
  status: 'working'|'needs_you'|'done'|'idle'|'failed'
  statusText: string    // one short line, e.g. "Editing layout.js"
  statusSince: number   // ms
  lastActivityAt: number
  isOrchestrator: boolean // a session that has helpers now, or had one in the last 10 min
  childIds: string[]
  plan: { text: string, status: 'pending'|'in_progress'|'completed' }[]
  preview: { kind: 'you'|'agent'|'thought'|'tool', text: string }[] // last 8, each text <= 160 chars, for the 3D screen
  running: number       // tool calls that have not finished. When it changes, the conversation did too
  pending: Pending|null
  canReply: 'live'|'queued'|'wake'|'open'|'app' // see Reaching a chat
  branch: string|null, cwdName: string, tokens: number|null
  outbox: Sent[]        // what was sent from the office and is not in the conversation yet, oldest first
}
type Sent = {
  id: string, text: string, at: number
  state: 'queued'       // waits for this turn to end
       | 'waking'       // the Claude app was asked to start this chat with it
       | 'open'         // goes as soon as this chat is opened in Claude
       | 'sent'         // handed to Claude, which has not shown it yet
       | 'lost'         // nobody will read it: the turn ended without taking it, or Claude did not start on it
}
type Pending = {
  id: string, kind: 'question'|'permission'|'plan'|'ask'
  questions?: { question: string, header: string, multiSelect: boolean, options: { label: string, description: string }[] }[]
  tool?: string, summary?: string, detail?: string // permission: tool name, one line, full input as text
  plan?: string          // plan: markdown text
  ask?: string, actions?: string[] // ask: the wrap_up question of a finished turn and its button labels
  answerable: boolean    // true when the page can answer it; false means "open in Claude"
  cut?: true             // detail or plan was too long to show in full: it can be denied here, but only allowed in Claude
  since: number
}
// thought: a short note Claude made while it worked, such as "The test fails, so I look at the date first"
type Item = { id: string, at: number, kind: 'you'|'agent'|'thought'|'tool'|'note', text: string, tool?: string, ok?: boolean|null, detail?: string }
```
## HTTP (127.0.0.1 only)
- GET  /                      the game. Static files from public/, three from /vendor/three/.
- GET  /api/events            SSE. `snapshot` {agents, connected, account, error} on connect, then `agent` {agent}, `remove` {id},
                              `connected` {connected}, `reload` {} when a file in public/ changes. Comment ping every 20 s.
- GET  /api/agents/:id/items?limit=80&before=<itemId>   {items: Item[], more: boolean} oldest first
- GET  /api/agents/:id/live  SSE, open while someone looks at this laptop. `live` {step, blocks: Block[], over} is all of what Claude is
                              writing right now, sent again whenever it grows. A new `step` replaces the old one. `over`: that step is
                              finished and the transcript shows it within a second. No event at all when the chat has no line.
                              Block = {i: number, kind: 'text'|'thinking'|'tool', text: string, tool?: string, line?: string}
                              line: for a tool, one plain line such as "Editing layout.js"
- POST /api/agents/:id/answer {pendingId, answers?: {[question]: string|string[]}, decision?: 'allow'|'deny', message?: string}
- POST /api/agents/:id/message {text}   -> {delivery: 'live'|'queued'|'wake'|'open'}
- POST /api/agents/:id/forget {messageId}   takes back a queued or lost message -> {text}
- POST /api/agents/:id/open             opens the session in the Claude app
- POST /api/pair                        shows a macOS dialog; a click on Allow returns {key} for this browser
- Every POST needs header `x-floor-token` (from <meta name="floor-token">, injected into index.html) and a same-origin Origin.
  answer, message and forget also need `x-floor-key`, the key from /api/pair, or they get a 401. An agent can load the page with
  curl, so the page token alone must never be enough to approve something.
  Errors are {error: "plain sentence"} with a 4xx or 5xx.

## Reaching a chat
Two ways lead into a running chat, both put in by `npm run connect`:
- hooks (hooks/floor-hook.sh): PermissionRequest carries a question to the page and back, Stop waits after a turn for a message.
- the line (mod/, a Claude Code mod): one held request per running chat, `POST /mod/inbox`. It streams what Claude writes, submits
  a message as the person's own words, and can hand a message to a sleeping chat through the Claude app. It never calls a model.
A message, or the answer to an `ask`, takes the first way that is open:
1. `live`    the line, when the chat is idle. Else a waiting Stop hook.
2. `queued`  a turn is running: kept, and given to the line once the chat is idle, or to the Stop hook at the turn's end.
3. `wake`    nothing listens (the process of a chat ends about 30 minutes after you leave it), but the line of another chat can
             carry the message. It arrives marked as sent from that chat, with the words "The user wrote this from the office page".
4. `open`    nothing listens and no other chat can carry it. Kept, and sent when this chat's line opens within 10 minutes.
5. `app`     nothing reaches it from here: a helper, or the line is not installed.
A message is given out once. If it is not known to have arrived it becomes `lost`, and only the person sends it again.

Mod endpoints, all with header `x-floor-hook` and no Origin. `session` is the Claude Code session id.
- POST /mod/inbox {session, status: 'busy'|'waiting'|'idle', watching: boolean, canCarry: boolean, taken: boolean}
       -> {watch: boolean, jobs: Job[]}. 403 when the chat is not one of this account's. 409 when the same chat has a line in a newer
       window; that window keeps it, and this one asks with `taken` until the other is gone. Held up to 45 s, answered at once when
       there is a job or when `watch` should differ from `watching`. Job = {id, do: 'say', session, text} | {id, do: 'carry', to, text}
       session: the conversation the text is for. After /clear another one is open in the same window, and then the job is refused
- POST /mod/state {session, status}      the chat became busy, idle, or waits for the person
- POST /mod/live  {session, agentId?, step, parts: {i, kind, text, tool?}[], over}   new pieces only; for a tool, text is JSON input
- POST /mod/claim {session, text}        text: the message as it arrived, which must contain the entry's words. A chat that was just woken asks for the message that woke it: {id, text} of its entry that is being carried
                                         right now (state `waking`, or handed over by a carry in the last 2 minutes), else {}. Each entry can be claimed once. The
                                         chat then submits the text itself, as the person's own words, and reports it with /mod/done like a `say`
- POST /mod/done  {session, id, ok, said}   what became of a job

## The phone (public/js/phone.js)
Buzzes when an agent starts to need the person, and says who and for what. When the request has a short list of options, one can be
picked right there. When it needs reading or writing, the phone only says who it is and offers to walk there.

## Browser modules (public/js)
- main.js      player, camera, input, frame rate, and which of the two floors you are on. `window.floor` is a handle for checks from the
               console: `await floor.go('office')` or `floor.go('severed')` takes you there without the ride and the check, `floor.name()`,
               `floor.scene()`, `floor.office()` and `floor.upstairs()` give what is there, `floor.frame(dt)` draws one frame, and
               `floor.feed` takes the same calls as the live stream (`?demo=1&n=24` runs on made-up agents).
- severed.js, office.js   the two floors. Both answer the same questions, so main.js never asks which one it is on (see Two floors).
- elevator.js  the button panel in the car, the ride, its light and its sounds. Pure and tested, apart from the panel.
- human.js     the check: `createHumanCheck({ root }) -> { ask(floor): Promise<boolean>, close(), isOpen }`. Every ride asks, with another kind of old captcha each time: bent letters, a street in squares, two words, nine photos (`human/letters.js`, `human/street.js`; all of them at `/dev/captchas.html`).
- director.js  where every agent is and what their body does: seats, walking, manager rounds, lids, screens.
- layout.js    the floor plan as data: rooms, seats, walls, collisions, paths.
- world.js     `setLayout, setLaptopOpen, setSeatLight, setRoomBoard, setElevatorOpen, screen(seatId), pickables,
               isRoomVisible(roomId), update`. Everything that does not walk.
- smooth.js    `Spring` (camera), `room(clear, vx, vz)` (how far the camera may be, felt out before a wall is there), `Pace` (every picture of the
  screen while you move, every second one or fewer pixels when the laptop is busy). main.js uses them; nothing else decides about time.
- people.js    `add(id, { seed, role }) -> { root, hitbox, setPose, setSpeed, lookAt, setVisible }, remove, update`. `createPeople({ scene, layers,
               material })`: a second one for another scene shares the painted clothes and can bring its own material.
- post.js      the picture's last steps: `render(scene, look)`. `prepare(scene, camera)` builds the shaders ahead of time, on the driver's own
               time, and `rehearse(scene, camera)` draws once where nobody sees it.
- panel.js     the laptop screen up close: `open, close, update(agent), remove(id), setOnline, keep, restore, isSending, on('close'|'go')`.
- phone.js     the phone in your pocket: `setAgents, setOpenAgent, setOnline, setPairing, toggle, lower, on('go')`.
- hud.js       directory, map, hints: `setAgents, setSeats, setPlayer, setHint, setRoom, setOnline, on('go'|'open')`. `setPlayer(null)` hides the map.
- screens.js   the small picture of a session on the 3D laptop.
- api.js       the only file that talks to the server.

## Two floors
`floor` in main.js is the one you are on. Each is `{ name, scene, me, panel, seat?, tilt }` plus these:
- `draw(dt, now, often)`  the picture. often: frames a second at the moment.
- `settle(x, z)`, `isInside(x, z)`, `isTaken(goal)`  where feet can be. `clear(a, b, pad)`  how far (0..1) the way from a to b is free for a camera.
  `ceiling(player, eye)`  how high it can go.
- `under(ray, head)`, `ahead(player, head)`  the thing under the cursor and the thing E means, or null: `{ kind: 'agent', id }`, `{ kind: 'seat' }`
  or `{ kind: 'nobody' }`, upstairs also `{ kind: 'reels', on }`. main.js adds `{ kind: 'lift', to }`. `act(thing)` does it and `hintOf(thing)` says it.
- `screenOf(id, now, on)`  `{ center, normal, width, height }` of the screen to fly to. `roomName(x, z)`, `setDoors(0..1)`.
- Upstairs also `sync(layout, agents)`, `arrive(now)`, `setLast(id)` and `point(id)`.

The office is loaded and built when somebody presses the button, or before that, three seconds after the start and only while you stand still
(`pause`). It takes about 0.95 s in one go, else pieces of at most 0.15 s. When that fails, the car brings you back and the next ride tries again.
Nothing is thrown away when you leave a floor. The director runs on both, so the people downstairs live on and the camera screens show it.
Everything that walks to a desk downstairs opens that person's screen upstairs: the directory, N, the phone, the links in a laptop page.
A reload brings you back to the same floor, place, chair and screen, with what you had typed and without a new check (`sessionStorage`, `place`).
With a laptop page open, or in a hidden tab, nothing is drawn.

## Upstairs (public/js/upstairs.js and public/js/upstairs/*)
The person's own office, one floor up. Only the elevator goes there, and only after "Are you a human?". It has a scene of its own, so the
severed floor is not drawn while they are up there, except as pictures on the camera screens. The elevator car stands at the same place in
both scenes, so the ride is: doors close, the lights go down for a moment, the scene changes, doors open.

- plan.js       all measures, the walkable area, and VIEWS for pictures. Plain data, tested in Node. Everybody builds to it.
                `solids`: what stands in the way (`tall`: also in the way of a camera). `hangScreens(places)`: low screens are a wall too.
- sun.js        the sun: a very narrow spot light, very far away, aimed through the opening. Its shadow map is only drawn after `sun.refresh()`.
                Also sky light, reflections, and LOOK for post.js.
- surface.js    `surface({ map, normalMap, normalScale, through, sheen, side, alphaTest, env })`: the material for everything solid. Color, roughness
                and metalness come from `finish()` in world/geo.js. A vertex color above 1.3 glows: that is how lamps are made.
- hall.js       floor, walls, roof with its round opening, passage, elevator car, sunbeams. `{ group, setDoors(0..1), ready, update }`.
- view.js       the city above the clouds behind the window. `{ group, update }`.
- garden.js     the garden inside. `{ group, isMirroring, leaveOutOfWater(), update }`. isMirroring: the mirror took a picture in this frame, so
                nobody else should.
- mirror.js     one mirror picture for the water, the hall floor and the passage floor, taken whenever ground is in view.
                `userData.small`: left out of the mirror. `userData.aside`: throws no baked shadow.
- furniture.js  desk, chair, MacBook, ultrawide, lounge, shelves. `{ group, chair, update, ultrawide: mesh, macbook: mesh }`: the two screens are
                meshes with uv 0..1 (left to right, bottom to top), a `.material.map` others may set, and `userData.screen = 'ultrawide' | 'macbook'`.
- cameras.js    one screen per person: `{ group, setPeople(list), film(shot), place(id), point(id), pickables, update }`.
                list: `[{ agent, seat, texture }]` in the order of the desks (cameras/order.js), hung by cameras/places.js; seat is null for someone without a desk. `film` takes
                `{ scene, world, people, director, hall, time }`, renders at most one small picture per call, of the floor downstairs or of you, and
                must leave the renderer as it found it. `place(id)` returns `{ center, normal, width, height }` of that person's screen, `point(id)`
                lights up its frame. pickables carry `userData.agentId`.
- overview.js   what the ultrawide shows: `createOverview() -> { texture, draw(agents, now), at(u, v) -> agentId | null }`.
- figure.js     you, in the light up here: as bright as the floor where you stand, with a shadow in the sun.
- sitting.js    the chair turns to you, you sit, it turns back. `wayToChair(x, z)` leads there from anywhere.
- seatview.js   the camera while you sit, on a string around you: `turn`, `zoom`, `next()` for V, `update(dt, head, ...)` fills `eye` and `look`.
                Never inside the wide screen or the desk. Plain data, tested. 'wide' and 'eyes' are main.js's own camera.
- ../reels/     what you do when you sit. office.js `scroll(dt)` starts it when you are seated and stops it when you get up; it also darkens the
                room and lights your face. Built after the office, in quiet moments, and only drawn while it plays.
                feed.js: when he goes on (tested). app.js: the page on the ultrawide. projector.js: draws a video on a texture.
                clips.js: the list, and the one that comes in between. clips/*.js: one video each, `{ id, user, caption, sound, likes, comments,
                seconds, words, glsl }`, where glsl has `vec3 film(vec2 p, float t)` and the helpers of lens.js. Nobody real in them, no brands.
                `/dev/reels.html?clip=<id>&n=8` shows one. In main.js, mode 'watch' is the close-up.

Rules up there
- `mesh.userData.still = true` on everything that never moves: its bounced light is baked and it throws a shadow in the sun. Moving things throw
  none, except the person.
- Bounced light is baked per vertex into `lit` (four floats) and lives in public/assets/upstairs-light.bin. A mesh is found again by its shape and
  place, so after a change to any still shape run `node tools/bake-upstairs.mjs` (about 150 s). Until then the console says what is missing.
  `material.userData.bake = { color, glow }` tells the baker what a material of its own kind looks like.
- Budgets for the whole floor at 1440x900: 100 draw calls, 4 ms of script and 7 ms in all per frame, and 330k triangles for what you see.
  The extra pictures come on top while you move, and at most one of them is taken per frame: the mirror of the water (200k, every second
  frame), the camera screens (150k) and the shadow of the sun (130k, only while you walk in it). Standing still, 12 camera pictures a second.
- `?demo=1` shows all of it on made-up agents, `?demo=1&at=desk` starts at the desk. `/dev/upstairs.html` (tools/static.mjs) shows it without the game around it.
