# The Severed Floor

An office you can walk through in your browser. Every person at a desk is one of your Claude agents, and every project has
its own room. When an agent needs you it raises its hand, and you can answer right at its laptop.

![Your office upstairs, with a camera screen for every agent](docs/office.jpg)

| | |
|---|---|
| ![A room with agents at work](docs/floor.jpg) | ![Answering an agent on its laptop](docs/laptop.jpg) |

It runs on your own computer and reads what the Claude app already writes there. Watching costs no tokens. A message
costs what it costs in the app, because it is the same message in the same chat.

## Try it with made-up agents

You need [Node](https://nodejs.org) 22 or newer. No Claude account, no key.

    git clone https://github.com/deivmaik/sims.git
    cd sims
    npm install
    npm start

Then open <http://localhost:4777/?demo=1>. If the terminal shows another number than 4777, use that one. Add `&n=7` for a
small office or `&at=desk` to start in your own office upstairs.

## Use it with your own agents

You need a Mac with the [Claude app](https://claude.ai/download), and agents in its Code tab. Chats that only run in a
terminal do not show up.

1. `npm start`, then open <http://localhost:4777>. Your agents are at their desks. Leave the terminal and the tab open, the
   page updates by itself.
2. To answer from the office too, open a second terminal in this folder and run `npm run connect`. It shows what it would add
   to `~/.claude/settings.json` and changes nothing yet. `npm run connect -- --yes` adds it and keeps a backup of the file.
   `npm run disconnect` takes it out again.

Every chat you have not archived has a desk. Archive a chat in the Claude app and its person leaves.

A chat that was already running when you connected needs one new start before you can watch it write. The first time a browser
answers, macOS asks you to allow it. After moving this folder, run `npm run connect -- --yes` again.

### Settings

There is nothing you have to set. If you want to, copy `.env.example` to `.env.local`:

| | |
|---|---|
| `FLOOR_ACCOUNT` | Only show this account, for example your work one. The chats of all others on this Mac are then never opened or shown. |
| `FLOOR_PROFILE` | The Claude Code profile folder to find that account in, if you have more than one. |
| `PORT` | Where the office opens. 4777 if you leave it out. When it is taken, it tries the next ones. |
| `FLOOR_SETTINGS` | The Claude Code settings file that `npm run connect` changes. |

The rooms are named after your project folders, so there is nothing to set up for them.

## What stays private

- The server listens on 127.0.0.1 only, so nobody else on your network can open it. It talks to no other computer.
- Nothing is uploaded, and there is no tracking. The page loads nothing from the internet.
- `.env.local` and `.state/` (the keys of your browser and of the connection) are in `.gitignore`. Your chats are never
  copied into this folder, apart from messages you wrote in the office that have not arrived yet. Those wait in `.state/`.
- Seeing the page is not enough to answer an agent. That also takes a click in a macOS dialog, once per browser.

The page shows your real chats, so take pictures for others with `?demo=1`.

## Move

| | |
|---|---|
| W A S D or arrows | walk and turn |
| Shift | run, arms in the air |
| Drag, wheel | look around, zoom |
| V | through your own eyes |
| Click a laptop or a person | walk there and open the screen |
| E | open the screen in front of you |
| N | go to the next agent who needs you |
| P | your phone |
| Tab | directory |
| Esc | step away from a screen |

You start in the elevator. E takes you up to your own office and back down, and every ride asks you first whether you are a
human. Everybody's desk is on a camera screen up there. Click one to open it, or press E for the one you look at. The big
screen on your desk lists who needs you, and the laptop keeps the last chat you had open. E at the chair sits you down, and WASD
gets you up. Sitting there you do what everybody does: scroll. Drag to look at yourself from all sides, scroll to come closer, V for
other angles, E to see only the feed, the down key for the next video. The line at the bottom says what the keys do in each
angle. Whoever needs you is on that screen too.

A raised hand and an amber light mean the agent needs you. A red light means it stopped with an error. Someone with helpers
is a manager: they have a wooden desk and walk around to check on them.

## Answer from the office

Type on an agent's laptop and it lands in that agent's chat, as your own words. While it writes, you see its words and steps
as they come. When an agent needs you, the phone in your pocket buzzes, and P takes it out. If the agent gave you options, pick one
there. If not, the phone tells you who to go and see. A few requests can only be answered in the Claude app. The laptop then has
a button that opens the chat there.

A chat that sleeps is woken through another chat of yours that is awake. When none is, your message waits for ten
minutes, and its screen has a button that opens the chat in the Claude app.

## Change it

`CONTRACT.md` says how the parts fit. There is no build step: change a file in `public/` and the page reloads.

- **Other agents than Claude's:** `server/sessions.mjs` is what finds and reads the chats. The page only knows the `Agent`
  type in `CONTRACT.md`, so anything that can fill it in can sit at a desk.
- **Other videos upstairs:** each one is a file in `public/js/reels/clips/`, and its name is in the list in
  `public/js/reels/clips.js`. To see one on its own, run `node tools/static.mjs 4650` and open
  <http://127.0.0.1:4650/dev/reels.html?clip=fingers>.
- **Other shapes upstairs:** after changing one, run `node tools/bake-upstairs.mjs`. It works out the light again.

`npm test` runs the tests. `node tools/static.mjs 4650` serves the pages in `dev/`, which show one part at a time:
<http://127.0.0.1:4650/dev/> lists them. `tools/shot.mjs` takes pictures of a page. That one and the light need Google Chrome
on a Mac.

The Claude app's files are not a public interface, so an update of the app can break this. It was built in December 2026.

## License

[MIT](LICENSE). Use it, change it and share it, as long as the license text stays with it.

---

Inspired by the look of the TV show Severance. A fan project, not affiliated with its makers, with Apple or with Anthropic.
