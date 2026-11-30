# Ana Kata (`ana-kata`)

A web game: Vite + TypeScript (strict) + raw WebGL2, one page, shown full screen in Steam Game Mode on
Set (Legion Go 2) through Flatpak Google Chrome in kiosk mode, as a non-Steam shortcut.

## Layout
- `src/` game code (`main.ts` is a placeholder tesseract). `test/` vitest.
- `steamos/` launcher `ana-kata.sh`, `serve.py`, `install.sh` (installs to `~/Applications/ana-kata`).
- `tools/shoot.cjs` headless screenshots, `tools/package-steamos.sh` tarball. `research/` is notes; leave it alone unless asked.

## Commands (pnpm via mise)
- `pnpm dev | build | typecheck | test`
- `node tools/shoot.cjs "<url-params>" out.png [waitMs]` 1920x1200 shot, exits 1 on console errors. `GPU=1` for the real GPU.
- `pnpm build && bash steamos/install.sh [dir]` install (default `dist/`; or `ANA_KATA_SRC=<dir>`) and add/update the "Ana Kata" Steam shortcut (idempotent). `bash steamos/set-art.sh` sets library art; `node tools/art.cjs` regenerates it. Appid/gameid and device numbers: `steamos/README.md`.
- Debug the launcher: `ANA_KATA_DEBUG=9222 ~/Applications/ana-kata/ana-kata.sh` (CDP on 127.0.0.1:9222),
  `ANA_KATA_PARAMS="k=v"` for URL params, log at `~/.local/state/ana-kata/launch.log`.

## Rules
- Original, clean-room work. No third-party assets except OFL fonts bundled locally.
- No network at runtime. No AI attribution in commits, files or PRs.
- Battery etiquette: serial builds/tests, stop dev servers and browsers you start.
- See `~/CLAUDE.md` and `~/Dev/CLAUDE.md` for machine and git rules.
