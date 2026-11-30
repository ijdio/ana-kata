# Ana Kata on SteamOS

Runs as a non-Steam shortcut in Game Mode: `ana-kata.sh` serves the build on a private loopback port
(`serve.py`) and shows it in kiosk Chrome (Flatpak, own profile), holding an idle/sleep inhibitor.

## Install
```
pnpm build && bash steamos/install.sh           # installs dist/
bash steamos/install.sh <dir>                   # or ANA_KATA_SRC=<dir>: install another build (e.g. a scratch --outDir)
bash steamos/set-art.sh                         # library artwork from steamos/art/ (one-off; install.sh sets the icon)
node tools/art.cjs [outdir] [builddir]          # regenerate the artwork (headless, real GPU)
```
Files go to `~/Applications/ana-kata`. The shortcut "Ana Kata" is added through `steamui`
(`SteamClient.Apps.AddShortcut`) and found by name on reruns, so it is never duplicated.
On Set: **appid 4071108337**, **gameid 17485277165921501184** (shortcut, app_type 1073741824).
Launch from a shell: `steamui eval 'SteamClient.Apps.RunGame("17485277165921501184","",-1,100)'`
(`steamui run` does not start shortcuts); stop with `SteamClient.Apps.TerminateApp(gameid,false)`.
If the screensaver is up the game stays behind it: `gamemode wake` first.

## Controls
Title: A begins. Start opens the contents. In a plate: left stick looks, triggers move along the hidden direction
(RT ana, LT kata), right stick turns through it, A acts, B undoes, Y rests, X is the plate's special action,
LB/RB previous/next. Full table: `README.md`. Button glyphs on screen are pad glyphs. Via Steam Input the pad shows up as
a standard-mapping Xbox 360 pad; InputPlumber's North/West names are swapped (`gamemode pad North` is X, `West` is Y).

## Debug
Steam launch options `ANA_KATA_DEBUG=9222 %command%` open CDP on 127.0.0.1:9222; `ANA_KATA_PARAMS="plate=7" %command%`
sets URL params. Remove them afterwards. Log: `~/.local/state/ana-kata/launch.log`. `window.__ak` has
`state()`, `goto(plate)`, `step(s)`. The gamepad only shows in `navigator.getGamepads()` after a first button press.

## Measured on Set, 2026-11-30 (build of that day, on AC, Game Mode, 1920x1200 at 144 Hz)
- WebGL2: `ANGLE (AMD, AMD Radeon 890M Graphics (radeonsi gfx1150 LLVM 21.1.8), OpenGL 4.6)`; no console errors.
- Frame rate over 10 s: title 141.9 fps, plate 0 141.1, plate 7 (120-cell) 143.6 (max frame 14.9 to 20.7 ms).
- Pad: Xbox-360-style standard mapping; `gamemode pad South` reaches the page and moves title to contents.
- `systemd-inhibit` shows "ana-kata ... sleep:idle block" while running; after Steam's TerminateApp, Chrome, launcher and server
  are gone and nothing listens. Screenshot: `docs/shots/on-set-title.jpg`.

## Measured on Set, 2026-11-30, final build (b27366f + docs), on AC, Game Mode, 1920x1200 at 144 Hz
Through the Steam shortcut with `ANA_KATA_DEBUG=9222`, requestAnimationFrame deltas over 8 s of injected input per plate.
Renderer `ANGLE (AMD, AMD Radeon 890M Graphics (radeonsi gfx1150 LLVM 21.1.8), OpenGL 4.6)`; no console or page errors.
| Plate | Avg frame (ms) | Worst (ms) |
|---|---|---|
| I The Flat Country | 6.94 | 7.1 |
| II The Shadow | 6.94 | 7.1 |
| III Hinton's Cubes | 6.94 | 7.1 |
| IV The Unfolding | 6.95 | 13.9 (one dropped frame) |
| V The Sealed Box | 6.94 | 7.1 |
| VI The Glove | 6.94 | 7.1 |
| VII The Six | 6.94 | 7.3 |
Real-pad checks: `gamemode pad South` on the title opens the contents; `RightBumper` presses step the shapes in plate VII.
A brief `gamemode pad RightTrigger` chord did not move plate V's bead (too short to see); analog sticks and held triggers
were not driven from the real pad (InputPlumber `SendEvent` timed out). The AudioContext is `running` after the first press.
Screenshots: `docs/shots/final-sheet.jpg`, `docs/shots/on-set/`.
