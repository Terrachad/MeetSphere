# MeetSphere

Video meetings that open with your camera.

You start a meeting and the blue point in the wordmark opens into your own camera. When you join, that same frame moves into its place in the room, and the point leaves the wordmark to sit after your name: you are live. When you leave, it goes home.

## Design system

Everything comes from the wordmark: white extended capitals, a vertical bar, one blue point.

- **The point means live.** It is the only colour on screen (`--blue`, #3372ff). It never decorates anything.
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
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Calls between people, once they are wired. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Uploading recordings, once it is wired. Until then they are saved to your computer. |

| Script | What it does |
|---|---|
| `npm run check` | Type check, lint and unit tests |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright) against the dev server on port 3100, with Chrome's fake camera and microphone |
| `npm run db:generate` | A new migration after a schema change |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run build` | Production build |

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

Recording happens in the browser: the room is drawn into a canvas at 30 frames a second, paced by a worker so a hidden tab keeps recording, and saved with `MediaRecorder` as MP4 where the browser supports it, WebM otherwise.

## Status

Works now, on one machine:

- Accounts with email and password, and guests who join a meeting with just a name
- Starting a meeting, scheduling one with a title and time, and a list of what's coming up on Home with copyable links
- Your own room, with a link that never changes
- Opening a meeting by code or link; unknown codes are refused
- The camera check, mic and camera toggles (Ctrl D, Ctrl E), the room, and leaving
- Recording the room to a video file on your computer

Next: calls between people (LiveKit), then uploading recordings to Cloudflare R2. Until calls are wired, the room holds only you.
