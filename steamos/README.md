# Ana Kata on SteamOS

Runs as a non-Steam game in Game Mode. `ana-kata.sh` serves the build on a private localhost port (`serve.py`), opens it
full screen in Chrome with its own profile, and keeps the screen awake while you play.

## Install
In Desktop Mode, from a checkout:
```sh
pnpm install && pnpm build
bash steamos/install.sh
```
Files go to `~/Applications/ana-kata`. If Google Chrome's Flatpak is missing, the script installs it. It then adds "Ana Kata"
to Steam, or tells you which file to add under *Games > Add a Non-Steam Game*. It is safe to run again.

Library artwork (grid, hero, logo, wide) is in `~/Applications/ana-kata/art/`; set it from the game's page in Steam.
`pnpm package:steamos` makes a tarball to copy to another device.

## Debug
Steam launch options: `ANA_KATA_DEBUG=9222 %command%` opens Chrome's debugging port on 127.0.0.1, and
`ANA_KATA_PARAMS="plate=7" %command%` sets URL parameters. The log is `~/.local/state/ana-kata/launch.log`.

## Measured
On a Legion Go 2 (Radeon 890M, 1920×1200 at 144 Hz, on AC power) every plate averaged 6.94 to 6.95 ms a frame over
8 seconds of play. The worst frame was one dropped frame, 13.9 ms, in plate IV.
