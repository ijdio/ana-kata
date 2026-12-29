# Ana Kata

**A quiet game in seven plates about seeing the fourth dimension.**

[**Play it in your browser**](https://ijdio.github.io/ana-kata/) with a gamepad or a keyboard.

![The title, the seven plates and the colophon: ink wireframes on cream paper, and a last plate drawn in light on black](docs/shots/final-sheet.jpg)

You can't look along a fourth direction, but you can learn what its shadows and slices do. Ana Kata is drawn as
an engraved Victorian treatise that has come alive. Each plate takes one idea and plays it twice: first one
dimension down, where you can see everything, then one dimension up, with the same controls doing the same job.

*Ana* and *kata* are Charles Howard Hinton's words for the two directions of the fourth axis, as *up* and *down*
are for the third.

| Plate | The idea |
|---|---|
| I. The Flat Country | A solid passing through a page is a slice that grows, changes and vanishes |
| II. The Shadow | The small cube inside a tesseract isn't smaller. It is farther away |
| III. Hinton's Cubes | The eight cubes that bound a tesseract, in Hinton's own colours and names |
| IV. The Unfolding | A cube unfolds into six squares, and a tesseract into eight cubes |
| V. The Sealed Box | Leaving a closed room without touching its walls |
| VI. The Glove | Turning a left hand into a right one |
| VII. The Six | The six regular shapes of four dimensions, up to the 120-cell and the 600-cell |

It takes about 20 to 30 minutes, and it remembers where you stopped.

## Controls

They mean the same thing in every plate. The line at the foot of the screen says what to do next.

| Does | Gamepad | Keyboard |
|---|---|---|
| Look around | Left stick | `W` `A` `S` `D` |
| Move along the hidden direction (kata / ana) | LT / RT | `Q` / `E` |
| Turn through the hidden direction | Right stick | Arrow keys |
| Act | A | `Space` or `Enter` |
| Undo, go back | B | `Backspace` |
| The plate's special action | X | `X` |
| Put it back at rest | Y | `R` |
| Previous / next | LB / RB | `[` / `]` |
| Contents | Start | `Esc` |

On-screen hints start as gamepad buttons and switch to keys once you use the keyboard. There is no touch control.
You need a browser with WebGL2, which means any current desktop one.

## How it works

TypeScript and raw WebGL2, with no engine and no runtime libraries. One page, no network calls, no tracking.

- **4D maths** ([`math4.ts`](src/engine/math4.ts), [`polytopes.ts`](src/engine/polytopes.ts)): rotations in 4-space, and the six regular polychora, generated from coordinates.
- **Slices** ([`slice.ts`](src/engine/slice.ts)): the solid you get when a 4D shape crosses our space, cut and closed every frame.
- **Nets** ([`net.ts`](src/engine/net.ts)): rolling and folding, so the tesseract's net really hinges shut along the fourth axis.
- **Ink** ([`render.ts`](src/engine/render.ts)): lines that thin with distance, and hatching anchored to faces instead of smooth shading. Colour only ever means one thing: vermilion is ana, blue is kata.
- **Sound** ([`audio.ts`](src/engine/audio.ts)): synthesised as you play; there are no audio files.

The maths is covered by unit tests. On a Legion Go 2 handheld, every plate averaged 144 frames a second at 1920×1200.

More detail: [design](docs/design.md) · [maths](docs/maths.md) · [engine](docs/engine.md) · [script](docs/script.md) ·
[research notes](research/), including the history of the idea and a fact-check of the script.

## Run it

You need Node 24 and pnpm.

```sh
pnpm install
pnpm dev        # play it locally
pnpm test       # unit tests
pnpm build      # static site in dist/
```

It was made for a handheld. To install it as a non-Steam game on SteamOS, see [`steamos/`](steamos/README.md).

## Sources and licence

The colophon at the end of the game credits the books and papers it draws on, from Abbott's *Flatland* and Hinton's
*The Fourth Dimension* to Coxeter's *Regular Polytopes*.

The code, text and artwork are under the [MIT licence](LICENSE). The bundled fonts, Newsreader and IBM Plex Mono, keep
their own SIL Open Font License: see [`public/licenses/`](public/licenses/).
