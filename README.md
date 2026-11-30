# Ana Kata

Ana Kata is a game built with TypeScript and raw WebGL2, with no runtime dependencies and no network
access. It is a single page that fills the screen and plays with a gamepad.

It targets a handheld running SteamOS: `steamos/install.sh` copies the build to `~/Applications/ana-kata`
and adds a Steam shortcut that opens it in Chrome kiosk mode. Build with `pnpm install && pnpm build`.
