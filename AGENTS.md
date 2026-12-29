# Working on Ana Kata

A web game: Vite, strict TypeScript and raw WebGL2 on one page. `README.md` says what it is.

## Layout
- `src/main.ts`: page loop, save, and `window.__ak` for driving it from scripts.
- `src/engine/`: renderer, 4D maths, input, audio, haptics, UI. `src/plates/`: one file per plate, plus shared `lib-*.ts`.
- `test/`: vitest. `tools/`: headless screenshots (`shoot.cjs`), scripted playthroughs (`drive/`), artwork and audio checks.
- `steamos/`: launcher and installer for SteamOS.
- `docs/`: `design.md` is the contract, `engine.md` the API and URL parameters, `script.md` the narration and controls.
  Keep `script.md` equal to the plates.

## Commands
- `pnpm dev | build | typecheck | test`
- `pnpm drive` plays every plate through. It needs a build and a GPU.
- `node tools/shoot.cjs "<url-params>" out.png [waitMs]` takes a 1920×1200 screenshot and fails on console errors.

## Rules
- Original work. No third-party assets except the bundled OFL fonts.
- No network at runtime and no runtime dependencies.
