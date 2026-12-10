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

| Script | What it does |
|---|---|
| `npm run check` | Type check, lint and unit tests |
| `npm test` | Unit and component tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright): starts or reuses the server on port 3100 and uses Chrome's fake camera and microphone |
| `npm run build` | Production build |

## Layout

```
src/
  app/                   routes: Home at /, a meeting at /m/[code]
  components/            Wordmark, NameTag, ToggleButton, icons
  features/call/         camera and mic, the moving frame, the point, motion values, tile layout
  features/home/         start a meeting, join with a code, clock
  features/meeting/      lobby and room
  lib/                   meeting codes, name splitting, time formatting
e2e/                     browser tests
```

The camera frame and the point live in the root layout (`CallProvider`), so they survive the move from Home to the meeting page. The lobby and the room share one route, so the frame can travel between them without a page change.

## Status

Works now, on one machine: starting a meeting, opening one by code or link, the camera check, mic and camera toggles with Ctrl D and Ctrl E, the room, and leaving. Any well-formed code opens a lobby, because there is no meetings store to check it against yet.

Next: sign-in (Better Auth), meetings and rooms in Postgres (Neon), calls between people (LiveKit), and recording in the browser to Cloudflare R2. Until calls are wired, the room holds only you.
