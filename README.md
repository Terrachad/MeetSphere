# MeetSphere

Video meetings that open with your camera. Live at **[meetsphere.vo.digital](https://meetsphere.vo.digital)**.

You start a meeting and the blue point in the wordmark opens into your own camera. When you join, that same frame moves into its place in the room, and the point leaves the wordmark to sit after your name: you are live. When you leave, it goes home.

## Design system

Everything comes from the wordmark: white extended capitals, a vertical bar, one blue point.

- **The point means live.** In Focus it is the only colour on screen (`--blue`, #3372ff). It never decorates anything.
- **Focus switches colour off.** Focus is on by default: black and white. Off, a warm light (#673d30 to #5c2c48 to #4e1863) sits behind every page and behind anyone whose camera is off, while the room itself stays black so video is seen in true colour. The choice is kept in a cookie, so the server draws the right one and nothing flashes.
- **The bar means voice.** Every name is set like the wordmark, two lines of wide capitals with the bar on the left, and the bar fills with that person's voice level.
- **Icons are drawn from the letters.** Square-cut ends and mitred corners, stems about 0.3 of the cap height, and bars with the wordmark bar's proportions. There is no icon library.
- **Type:** Archivo, 125% wide for names and headings and normal width for everything else. Cyrillic comes from Roboto Flex, which has the same width axis, so Cyrillic names are set as wide as Latin ones.
- **Motion:** every duration and curve is named and set by eye at 1891 × 884. Moves driven from script live in `src/features/call/motion.ts`; CSS transitions use the `--t-*` and `--ease-*` properties in `src/app/globals.css`. Reduced motion turns moves into cuts.

## Running it

Requires Node 22 or later.

```sh
npm install
npm run dev        # http://localhost:3100
```

With nothing configured, the app keeps its data in a Postgres file under `.data/` (PGlite) and signs people in with email and password. To use the hosted services, copy `.env.example` to `.env.local` and fill it in:

| Variable | What it turns on |
|---|---|
| `DATABASE_URL` | Neon instead of the local file. Run `npm run db:migrate` once against it. |
| `BETTER_AUTH_SECRET` | Required for `npm run build && npm start`. Development uses a built-in one. |
| `BETTER_AUTH_URL` | The site's public address, once it is deployed. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | "Continue with Google" on the sign-in page. |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Calls between people. Empty: the room holds only you. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Recordings kept in your bucket. Run `npm run r2:setup` once after filling them in. Empty: recordings are saved to your computer. |

| Script | What it does |
|---|---|
| `npm run check` | Type check, lint and unit tests |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright) on their own server (port 3101) with calls switched off, using Chrome's fake camera and microphone |
| `npm run test:calls` | Two-person call tests against the LiveKit project in `.env` (port 3102, local database), with a stand-in for xDocs' board (port 3108); each run uses a few minutes of its free plan |
| `npm run db:generate` | A new migration after a schema change |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run r2:setup` | Tell the R2 bucket to delete recordings after 30 days and to accept uploads from the app |
| `npm run build` | Production build |

## Deploying

The live site runs on Vercel in Frankfurt (`fra1`, set in `vercel.json`), next to the Neon database. Deploys are made from this folder with the Vercel CLI rather than on every push:

```sh
vercel deploy --prod
```

`.vercelignore` keeps `.env` and local data out of the upload. The project's production variables are the ones in the table above, with three differences:

- `DATABASE_URL` is Neon's pooled address (the endpoint ID ends in `-pooler`), because Vercel runs many short-lived servers.
- `BETTER_AUTH_URL` is `https://meetsphere.vo.digital`, and `BETTER_AUTH_SECRET` is a long random string kept only in Vercel.
- The R2 bucket's CORS policy lists the live address; `npm run r2:setup` prints the policy to paste.

The domain is a CNAME at the registrar to the target Vercel gives for it (`vercel domains inspect meetsphere.vo.digital`).

## Layout

```
src/
  app/                   routes: Home, /sign-in, /schedule, /room, a meeting at /m/[code], /api/auth
  components/            Wordmark, NameTag, ToggleButton, icons
  features/auth/         the sign-in and create-account form
  features/call/         camera and mic, the moving frame, the point, motion values, tile layout
  features/home/         start a meeting, join with a code, clock
  features/meeting/      lobby, room and recording
  features/schedule/     the schedule form
  lib/                   meeting codes, name splitting, time, sign-in rules
  server/                database, sessions, meetings
drizzle/                 SQL migrations
e2e/                     browser tests
```

The camera frame and the point live in the root layout (`CallProvider`), so they survive the move from Home to the meeting page. The lobby and the room share one route, so the frame can travel between them without a page change.

Starting a meeting creates it on the server while the camera prompt is still open, so the opening never waits on the network.

Calls go through LiveKit. The server hands out a one-hour pass for one meeting when someone joins; the client publishes the camera and mic the lobby already opened, so the same picture continues into the call. The point leaves the wordmark only once the connection is up.

Cloudflare R2 has no spending cap, so the app keeps recordings inside its free plan. The limits live in `src/lib/recording-rules.ts`: 8 GB stored in all, 1 GB and one hour per recording, six uploads an hour per person, and deletion after 30 days. Room is reserved in the database before an upload starts, and the upload link is signed for that exact size.

The room is set on one system, kept as custom properties in `src/app/globals.css`, and it starts from Home's: the same margins (48px at the sides, the wordmark 40px from the top, Leave's line 56px from the foot, where Home's join line is; 20px on a phone, as on Home's phone), and the same top band, where Home's links stand centred on the wordmark. In the room that band holds what you can do (Host, Layout, Full screen, People, Copy link), then a hairline and the meeting's name and time where Home shows your name, all in Home's links' size. The people sit a stage gap below it and above the controls, tiles a gutter apart, and the chat or people list a column a stage gap away, its head drawn like Home's list head and its message field like Home's join field. Inside a tile, the name and the top corner keep one inset, and the name one size, set in steps by the tile's size (`tile-scale.ts`), so every tile of a size reads the same. The layout code reads the gutter from the same custom property. Every other page is Home's page too: its title 172px down (120 on a phone), the line under it in Home's sub size, its sections 44px apart, its foot on Home's foot line, and Home's account band beside the wordmark. Every panel opened over the room (the menus, the board picker, someone asking to join, the reactions) keeps one thin inset and one row padding, so its words start at the same distance from its edge; the ask-to-join and board panels open on the room's lines.

Auto picks the layout as the call changes (`autoPick` in `room-layout.ts`): a shared screen or a board takes the big frame, then whoever you pinned; alone, you have the room; with one other person, they take it and you float over their corner; with more, everyone gets the same tile while tiles stay at least 320 by 180 (200 by 112 in a window under 400px tall, 140 square on a phone held upright, so two columns fit a 360px phone), and past that whoever is talking takes the big frame. It goes back to tiles only with room to spare, so one person joining at the edge doesn't flip the room. The Layout menu says what Auto is showing.

The room's top bar and its controls are each one row that can't overlap: a long title is cut before it reaches the actions, and Leave keeps its own column. Below a laptop's width the controls keep their marks and give up their words; on a tablet, or any window under 520px tall such as a phone on its side, the bars get thin and More takes everything but the call's own controls.

When a call has more people than tiles at least 150px wide can hold, the last tile counts the rest and opens the People list. Everyone keeps their tile; someone off screen who speaks takes the tile of whoever on screen spoke longest ago, so the room never reshuffles, and everyone is heard either way.

On a phone held upright, tiles take the shape of the space they get (from 16:9 down to 1:2), so one person fills the screen and a few people reach its edges instead of a letterboxed strip. The page resizes to the space above the on-screen keyboard (`interactive-widget=resizes-content`), and the lobby keeps your name and Join on screen together while you type. These were checked on a Redmi Note 9S.

People in a call tell each other small things over LiveKit's data channel: whether they are recording or have a hand up (one state per person, sent whole on every change and again to anyone who joins later), and reactions. Everyone can send data, so every message is checked against its format in `src/features/call/signals.ts`, and only the five offered reactions are shown.

Recording happens in the browser: the whole room, every tile in the same layout as on screen and any shared screen, is drawn into a canvas at 30 frames a second, paced by a worker so a hidden tab keeps recording. Every voice is mixed in, and everyone in the call is told who is recording. The file is saved with `MediaRecorder` as MP4 where the browser supports it, WebM otherwise.

## Status

Works now:

- Accounts with email and password, and guests who join a meeting with just a name. Anyone can start a meeting to try MeetSphere, no account asked: they give a name and host it like anyone else. An account is asked for only to keep things: scheduled meetings, your own room, recordings kept online. Making an account (or signing in) after trying keeps the meetings started while trying
- Calls between people through LiveKit: tiles with names and voice bars, camera and mic state, joining and leaving. Tiles take the shape of the space, from 16:9 down to 4:3 on a computer, so a few people fill the screen's height
- Screen sharing, shown whole at its own shape with everyone else in a column beside it, which takes the room the screen leaves. The screen can go full screen on its own, from its corner or with a double click; on Android a wide screen turns the phone on its side, and on an iPhone it opens in the phone's own player
- Full screen for the whole call, from the top bar, More or the F key, with your own frame and the point still on it
- Big calls stay readable: past what fits, one tile counts the rest, and whoever speaks comes on screen
- A board from xDocs in the same big frame, when `XDOCS_URL` and `CALL_BOARD_SECRET` are set. Board opens the meeting's own board, owned in xDocs by whoever first opens it (that takes an xDocs account), or any page or board pasted as a link; an xDocs link sent in the chat can be opened for everyone too. A share link opens with the rights it gives; a surface's own address only for its owner, who lets everyone in the call edit it. Everyone in the call works on it, a guest under their call name. Each person's pointer on the board carries their voice bar, and the board hears who is speaking, so it can follow them. The frame gets its pass by message, never in its address, and only people the call let in get one. A call can start from a board too: `/new?board=<an xDocs link>` makes you a meeting (signing in first if needed) and opens that board for everyone once you join; any other link starts nothing. Afterwards, Home's Earlier list links each meeting where a board opened for you to `<xDocs>/meeting/<code>`, where xDocs opens the board last shown in that call to the people it let in. A board that stays theirs (the meeting's own, or one they already had) keeps its link; one xDocs opens to them for the call only, a page or board pasted as a link, keeps it until the time xDocs gives as it opens (12 hours after it last opened for them, at most a month). A meeting that goes (cancelled, its host's account deleted, or swept with an old guest account) is reported to xDocs server to server with a short signed note, and xDocs ends the access its calls gave anyone to boards there; whoever made a board, and anyone it was shared with, keeps it. A recording shows the tiles, not the board
- Reactions that rise from the sender's tile on every screen, and a raised hand shown on your tile until you lower it
- Pinning someone to the big frame, on your screen only (or double-clicking their tile), and a speaker view that gives it to whoever is talking
- Chat in the call, with unread counts and links, sent over the call's data channel and gone when it ends
- Pop out: in Chrome and Edge on a computer, the call floats in a small always-on-top window with your mic and camera switches (Document Picture-in-Picture), and Chrome can open it by itself when you switch tabs
- Host controls: mute someone or everyone, remove someone (who then can't come straight back, unless the host lets them back in from the card it leaves or from People), lower every raised hand, and end the meeting for everyone (with a second click; the host then leaves, and everyone else gets a page saying the meeting ended, their camera off). Cancelling a scheduled meeting, or deleting the account that hosts it, ends a call running in it the same way. Being removed, refused, locked out or taken over by another window ends on such a page too, with the reason. On a computer they sit in the Host menu; on a phone, under More with recording and blur
- Raised hands numbered in the order they went up, once more than one is up
- A People list beside the tiles, in the chat's place: everyone's name with its voice bar, who is muted, whose hand is up and whose connection is weak, with mute and remove for the host. On a phone it is under More
- Connection trouble said plainly: Reconnecting cut into the corner of your own tile while the call rejoins by itself, a note when your connection is weak, and Weak connection on someone else's tile
- Ask to join, where everyone but the host waits in the room until the host lets them in or refuses, and a lock that keeps everyone new out. Both are decided on the server, where the call pass is given, and a lock or refusal lasts only for the call it was made in
- Limits per address on sign-ups, guest visits and sign-in attempts, and per person on call passes
- Starting a meeting, scheduling one with a title and time (changed or cancelled later by its host, under the same link), and lists on Home of what's coming up and the meetings you were in, with copyable links
- Adding a scheduled meeting to a calendar: Google Calendar filled in, or a calendar file (`/m/<code>/invite`) for Apple Calendar, Outlook and the rest
- Your own room, with a link that never changes
- Link previews: a meeting's link, pasted anywhere, shows its title set as its lobby sets it, drawn on the server (`opengraph-image.tsx`) in the page's own type
- The camera check, a choice of camera and microphone when there is more than one, mic and camera toggles (Ctrl D, Ctrl E), and leaving. Mid-call, More switches the camera, the mic and, where the browser allows, the speaker, without leaving the call
- A phone held upright as someone's camera shows whole in a wide tile, rather than cut to a strip across their face
- Background blur, worked out on your own device and remembered for next time. It can be switched in the lobby, or mid-call on a computer, and what others see and what you record are blurred too. The code that does it loads only when blur is first switched on: its runtime from jsDelivr, and the file that tells a person from a room from Google's storage
- Recording the whole call (the host, or anyone alone in the room, whose recording stops when someone joins; a host without an account saves it to their computer), with a notice to everyone: kept in your recordings on R2 within the free plan, or saved to your computer
- A Recordings page to play and delete them
- Your account: your name as calls show it, your password, signing out elsewhere or here, and deleting the account with everything in it
- Phones: full-height tiles, forms that stay above the keyboard

Home carries none of the call's code: LiveKit's client loads while the camera prompt is up, so Join never waits for it.

Deployed on Vercel, with Neon, LiveKit Cloud and Cloudflare R2, all on their free plans.
