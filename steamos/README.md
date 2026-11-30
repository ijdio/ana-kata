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
(placeholder: to be written when the plates are final.) Title: A begins. Start opens the contents.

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
