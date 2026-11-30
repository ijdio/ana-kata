# Ana Kata

Ana Kata is a quiet game in seven plates about the fourth dimension. Each plate takes one idea (a slice,
a shadow, the eight cubes of a tesseract, an unfolding, a sealed box, a glove, the six regular shapes of four
dimensions) and plays it one dimension down first, then again one up, with the same controls doing the same job.
*Ana* and *kata* are Hinton's words for the two directions of the fourth axis. It is TypeScript and raw
WebGL2, one page, no runtime dependencies, no network, with bundled OFL fonts and generated sound.

## How to play
Start on the title (A), pick a plate from the contents, and follow the line of text at the foot of the screen;
each beat finishes when you have done what it asks. Plates can be left and re-entered from the contents (Start),
and the game resumes where you stopped. It is made for a gamepad; a keyboard also works.

## Controls (the same in every plate)
| Input | Does |
|---|---|
| Left stick | Look (orbit the ordinary view) |
| Triggers | Move the thing along the hidden direction: RT ana, LT kata (in a flat warm-up: up off the page, down) |
| Right stick | Turn the thing through the hidden direction |
| A | Act (confirm, roll, turn) |
| B | Undo or go back |
| Y | Put the thing at rest |
| X | The plate's one special action |
| LB / RB | Previous / next |
| Start | Contents |

## Install
`pnpm install && pnpm build`, then on SteamOS `bash steamos/install.sh` copies the build to
`~/Applications/ana-kata` and adds or updates an "Ana Kata" non-Steam shortcut that opens it in Flatpak Chrome
kiosk mode. To try it elsewhere, `pnpm dev`. Device notes and measurements: `steamos/README.md`.
