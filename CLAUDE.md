# CentoSync

Web app (static SvelteKit site) that keeps a local video in sync with a DAW over MIDI: MTC, or MIDI clock with Song Position Pointer. No server, no data leaves the browser.

## Commands

- `npm run dev`, `npm run build` (output in `build/`), `npm run check`, `npm run lint`, `npm run format`
- `npm run test:unit` (Vitest), `npm run test:integration` (Playwright, uses the installed Chrome and reuses a server on port 4173, or `TEST_PORT`: rebuild first if one is running)
- `npm run sender`: a page that simulates a DAW on a real MIDI port

## Map

- `src/lib/sync/`: the sync engine. Read `src/lib/sync/CLAUDE.md` before changing it
- `src/lib/stores.ts`: settings and the values shown by the widgets
- `src/routes/`: interface (`sidebar/`, `rightPane/`, `helpComponents/` = the manual)
- `tools/midi-sender/daw.ts`: simulated DAW, shared by the sender page and the tests in `tests/`

## Constraints

- Tailwind 3 and Skeleton 2 go together: Skeleton 3+ has other class names and themes.
- The player is Video.js 10 (`@videojs/html`) without skin: its elements are listed in `src/routes/rightPane/player.ts`. Add no `<media-hotkey>` (the skins bind L, which the app uses) and nothing that sets the speed or the position: only the sync engine moves the video.
- TypeScript stays on 6.0 until typescript-eslint supports 7.
- Code imports use `#lib/name.js` (package.json `imports`), also for `.ts` files.
- Everything that touches MIDI starts in `onMount`: the page is prerendered in Node.
- The version is only in `package.json`.
