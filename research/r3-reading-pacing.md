# R3: legibility, contrast, reading time, hints, endings

Scope: Legion Go 2 panel, 8.8 in, 1920x1200, about 257 ppi (1 CSS px = 0.099 mm at DPR 1), held at 30-40 cm.
Built values come from `src/style.css`, `src/engine/ui.ts` and `src/engine/plate.ts`. Contrast numbers were computed with a
throwaway python3 script (WCAG 2.x relative luminance; CVD by Machado 2009 matrices at severity 1.0).

Source confidence: items marked (web) were found in this session. Items marked (memory) are from my own knowledge and were
not re-fetched, so verify them before quoting them in the colophon or a commit message.

---------------------------------------------------------------------------------------------------------------------
## 1. Legibility on the handheld

### What the guidance says
- Steam Deck Verified: Valve's criterion is only qualitative ("text must be legible at the default 1280x800"). The 9 px at 1280x800
  figure circulates in a Steam community thread, and another developer post says "about 12 px". Neither links to a Valve page, so
  treat 9 px as a hard floor and not a target. (web)
  https://steamcommunity.com/discussions/forum/10/4551533524172175076/ , https://blendogames.com/news/post/2026-02-19-steamdeckverification/ ,
  https://www.gamingonlinux.com/2026/01/steam-machine-verification-will-have-fewer-constraints-than-steam-deck-but-text-sizing-worries-me
- Deck panel is 7 in at about 216 ppi, so Set's panel is 1.19x denser. 9 px on Deck is 10.7 px here at the same physical size. 9 px is
  about 1 mm of cap height, which is about 9 arcmin at 40 cm. That is a bare-legibility floor and not comfortable reading.
- Xbox Accessibility Guideline 101: minimum text "body height" (ascender + x-height + descender) is 26 px on console at 1080p, 18 px for PC/VR
  at 1080p, 14 px for handheld PC at 1080p (handheld guidelines page). Text inside glyphs (the "X" in a button icon) must meet the same
  minimum. Players must be able to enlarge text. (web)
  https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101 ,
  https://learn.microsoft.com/en-us/gaming/gdk/docs/gdk-dev/pc-dev/handheld/handheld-guidelines-and-testcases
  Body height is roughly 1.0 to 1.1 em for text fonts, so these read as em of about 13 px (handheld floor) and 17 px (PC floor) at
  1080p. Our panel is 1200 tall but 1920 wide, so px size equals the 1080p case.
- Angular-size rule of thumb (memory; ISO 9241-3 and the general HCI figure of about 16-20 arcmin for comfortable character height):
  minimum about 16 arcmin of cap height, comfortable about 20-24 arcmin.

### Converted for Set (cap height shown; em = cap height / about 0.68 for both Newsreader and Plex Mono, approximate)
| Distance | 16 arcmin cap | 20 arcmin cap | 24 arcmin cap |
|---|---|---|---|
| 30 cm | 14 px (em 21) | 18 px (em 26) | 21 px (em 31) |
| 35 cm | 16.5 px (em 24) | 20.6 px (em 30) | 25 px (em 36) |
| 40 cm | 19 px (em 28) | 24 px (em 35) | 28 px (em 41) |

Practical tiers at DPR 1 (all in design px, i.e. `calc(N * var(--u))`):
- **Narration** (read continuously, divided attention): em 32-36. Keep 34.
- **Secondary reading text** (margin notes, captions, epigraph credits): em >= 24, italic serif. Italic x-height is small, so do not go below 24.
- **Short caps labels and hints** (mono, uppercase, tracked): em >= 20 (cap about 14 px = 14 arcmin at 35 cm). Treat this as the absolute floor and
  prefer 22. These are glanced at, are high contrast and are never needed to progress, so the floor can be slightly lower than for prose.
- **Small caps** (`font-variant-caps: all-small-caps`) render at about 0.7-0.8 of the nominal size, so set nominal size 1.3x the target.
- Nothing visible should be below em 18, with one exception: decorative micro-text (none exists today).
- **Scaling caveat:** `--u = min(1px, 100vw/1920, 100vh/1200)` never grows. If Chrome in Game Mode ever renders at 1280x800 (gamescope
  downscale, a Steam "Resolution" override), every size shrinks to 0.67. Test the launcher for `window.innerWidth` of 1920 once, and consider
  a floor, e.g. `--u: max(min(...), 0.8px)`, only if that case is real.

### Line length and x-height (memory, standard typography sources)
- Bringhurst, *Elements of Typographic Style*: 45-75 characters per line, 66 ideal for single column. Dyson/Kolers and later screen studies: 55-100
  characters read equally well, but short lines suit centred, balanced, one-glance text.
- Narration: 1040 px wide at 34 px gives about 68 characters per line, and `text-wrap: balance` makes it 2-3 balanced lines. Fine. The longest
  line (33 words, plate 7) wraps to 3-4 lines (about 4 x 46 px = 180 px tall), which is acceptable but is the reason to cap lines at about 28 words.
- Margin note: 290 px wide at 21 px gives about 33 characters per line, which is too narrow for italic (below 40 hurts rhythm and creates ragged
  runs). At 24 px the same column drops to about 29. Widen to 340-360 px (about 36-38 chars) or accept that notes must be short. The Zoellner
  note (about 55 words) would run about 15 lines at that width, about 520 px tall from 30% down; check it clears the bottom narration (currently
  it should: 360 + 520 = 880 of 1200, narration starts about 1000).
- x-height: Newsreader has a moderate x-height (about 0.45 em, approximate) and is slightly condensed at low optical sizes. The variable optical-size
  axis is on (`font-optical-sizing: auto`), which is right. IBM Plex Mono has a larger x-height (about 0.52 em) so mono tolerates 2-3 px less than
  serif at the same legibility, but uppercase tracked mono wastes that advantage because caps only use cap height (about 0.70 em).

### Audit of `style.css` as built (design px = CSS px at 1920x1200)
| Element | Built | Effective | Verdict | Recommend |
|---|---|---|---|---|
| `.say p` narration | 34 serif | x-height about 15 px | OK | keep 34 (30 minimum) |
| `.margin p` note | 21 italic, soft | x-height about 9.5 px | **too small** | 24, width 340 |
| `.margin cite` | 16, all-small-caps | small-cap height about 8-9 px | **too small** | 21 nominal small caps, or 20 plain italic, no small caps |
| `.corner` running head | 19 italic | | **too small** | 22 |
| `.corner .sc` | 13 mono caps | cap about 9 px | **too small** | 17 |
| `.hints` text | 13 mono caps, tracking .14em | cap 9 px = about 9 arcmin | **too small, the worst offender** | 20, tracking .1em |
| `.glyph` | 28 px tall, letters inside at SVG 9-12 units (so 9-12 px) | | **too small**: inner letters (LB, RB, LT, L, R) are 9-10 px | glyph height 36, inner letters >= 14 px (SVG font-size 11-12 on a 28 viewBox scaled 1.3x) |
| `.label` (object labels) | 14 mono | cap 10 px | **too small** | 19-20 |
| `.frame span` (inset caption) | 18 italic | x-height 8 px | marginal | 22 |
| `.card .numeral` | 15 mono caps | | **too small** | 19 |
| `.card cite` | 19 small caps | | **too small** (about 14 px effective) | 24 nominal |
| `.card blockquote p` | 28 italic | | OK | 28-30 |
| `.contents-page .idea` | 19 italic soft | | **too small** | 23 |
| `.contents-page h2` | 24 small caps | effective about 18 | marginal | 28 |
| `.contents-page .t` / `.num` | 36 / 30 | | OK | keep |
| `.colophon-page p` | 26, 2 columns of 610 px | about 52 chars/line | OK; slightly small for a long text read | 28, fine to lose a few lines |
| `.page footer` | 13 mono caps | | **too small** | 20 |
| `.title-page .sub` | 30 italic soft | | OK | keep |
| `.title-page .press` | inherits 13 | | **too small** | 22 |
| `.ana` / `.kata` underline | 1 px solid / 2 px dotted | | The 1 px underline at 55% alpha vanishes at 35 cm | 2 px both, 70-80% alpha |

Hairline frames at 1 px with 25-45% alpha are decoration only and are fine at 257 ppi (a 1 px line is 0.1 mm, and fades are intended).

---------------------------------------------------------------------------------------------------------------------
## 2. Contrast

### WCAG 2.x ratios (computed)
Text needs 4.5:1; large text (>= 24 px regular, or >= 18.7 px bold) and graphics need 3:1. WCAG is used here only as a measuring stick (it is not
perfect for light-on-dark; see APCA note below).

On paper `#F1E9D8` (and the vignette edge `#E3D8C0`, which the radial vignette reaches in the corners):
| Colour | on paper | on paper-deep | 4.5 text | 3:1 graphics / large text |
|---|---|---|---|---|
| ink `#1C1A17` | 14.38 | 12.28 | pass | pass |
| soft `#5B5448` | 6.20 | 5.29 | pass | pass |
| ana `#D55E00` | **3.20** | **2.73** | **fail** | pass on paper, **fail in the vignette** |
| kata `#0072B2` | **4.29** | 3.67 | **fail (just)** | pass |
| gold `#C99A2E` | **2.13** | **1.82** | **fail** | **fail** |

On night ground `#14161C`:
| Colour | on night | notes |
|---|---|---|
| cream `#F1E9D8` | 14.97 | pass |
| soft-night `#ABA391` (CSS `#ui.night`) | 7.22 | pass. The original soft `#5B5448` would be 2.42, so the override is needed and is there. |
| ana `#D55E00` (original) | 4.68 | passes text. The UI overrides it with `#F2A33A` (8.68). |
| kata `#0072B2` (original) | **3.49** | graphics pass, text fails. UI override `#56B4E9` = 7.84. |
| gold `#C99A2E` | 7.01 | pass |

### Who actually shows what (affects what matters)
- `.ana` / `.kata` words in narration are 34 px, so they are "large text" and only need 3:1: ana passes on paper (3.20), kata passes (4.29).
  But ana in the vignette corners (2.73) fails 3:1. Narration sits bottom centre where the vignette is nearly paper, so it is low risk.
- Small text in ana / kata / gold (`.label[data-tone]`, 14 px as built; `.glyph .ana/.kata` strokes) fails 4.5. Labels fall to 3:1 only if they
  are large text, which at 19 px they are not.
- Gold as text (`.label[data-tone='gold']`, "swatch asked for glows gold") is 2.13: unreadable as text.
- Gold lines (margin rule, diamonds, the outlined gold face/cell on the plates) at 2.13 are weak against paper. They carry meaning ("follow
  this one"), so they need 3:1.

### Nearest adjusted hexes (same hue, only lightness lowered; computed by HLS lightness search)
Keep the **line colours** in the renderer as designed where they pass 3:1 and add **text variants** only for small text:
| Role | Current | Adjust | Result on paper | Note |
|---|---|---|---|---|
| ana text (labels, <24 px) | `#D55E00` | `#AD4D00` | 4.53 | reads as burnt sienna; still orange-red |
| ana line (and its vignette safety) | `#D55E00` | `#C45500` | 3.74 (3.20 on paper-deep) | 3:1 everywhere, closer to the original than the text variant |
| kata text | `#0072B2` | `#006EAC` | 4.54 | imperceptible shift |
| kata line | `#0072B2` | keep | 4.29 (3.67 on paper-deep) | |
| gold text | `#C99A2E` | `#83651E` | 4.52 | very dark; avoid gold text, use ink + a gold rule instead |
| gold line (needs 3:1) | `#C99A2E` | `#A78026` | 3.02 (2.58 on paper-deep) | slightly muted; use `#9C7620` (3.46, 2.95 deep) for the gold face outline |
| gold decoration (rule, diamond) | `#C99A2E` | keep | 2.13 | decorative, WCAG exempt; fine because it is never the only carrier |
| night ana text | `#F2A33A` | `#F07F2E` | 6.70 on night | moves it away from gold (`#C99A2E` on night is almost the same amber as `#F2A33A`); needs a separate decision since design.md says ana is "kept" on night |
| night kata | `#56B4E9` | keep | 7.84 | |

APCA note (memory): WCAG ratio over-credits dark text on mid-tones and under-credits light-on-dark; for the night plate cream on `#14161C` is
comfortably strong (Lc > 90) so no change needed. A final check is to stand 35 cm away from the real panel in a bright room: OLED/LCD glare
costs more than any 0.3 ratio difference.

### Vermilion vs blue under colour-vision deficiency (computed, Machado 2009, severity 1.0)
Simulated colours of `#D55E00` / `#0072B2`: protanopia `#817100` / `#5375B5`, deuteranopia `#9E8C00` / `#3B67B1`, tritanopia `#EB4050` / `#008289`.
| Type | Luminance ratio ana:kata | Hue |
|---|---|---|
| Protan | 1.07 | olive-yellow vs periwinkle: distinct |
| Deutan | 1.65 | olive-yellow vs mid-blue: distinct |
| Tritan | 1.18 | red-pink vs teal: distinct |
Night pair (`#F2A33A` / `#56B4E9`): luminance ratios 1.14 (protan), 1.28 (deutan), 1.01 (tritan); the hues stay apart on the yellow/blue (protan,
deutan) or red/teal (tritan) axis.

Conclusion: the pair is a good CVD choice because it lies on the blue-yellow axis (this is the Okabe-Ito vermilion/blue; the palette's source).
But **lightness does not separate them**, in particular for protans (1.07), so a thin line can only be told by hue, which is weak for thin strokes
(small-field tritanopia makes it worse). The solid/dashed redundancy fixes this provided:
1. **Dash is long enough**: dash >= 3x line width and gap about 2x width; at 1.5 px lines a dash of 6 px with 4 px gap survives antialiasing at
   257 ppi; 2.2/2 (the SVG glyph, in a 28-unit box) is too short at 1.3 px stroke (it looks dotted, which is fine for glyphs but must not be mixed
   with the "dotted" kata underline meaning). Keep one convention: kata = dashes in 3D lines and glyph outlines, dotted underline in text.
2. **Every colour-coded statement also appears as a word**: the legend `(vermilion, solid: ... Blue, dashed: ...)` in plate II beat 4 does this. Add
   the words "ana" / "kata" next to the legend swatches rather than only colour names ("vermilion/blue" are meaningless to a protan).
3. **Labels never rely on hue**: object labels tone `ana`/`kata` should also carry a solid or dashed underline or a leading mark.
4. Where a line crosses a hatched or washed region, make sure the dash pattern is not hidden.
So the redundancy is sufficient for lines, and not yet verified for filled areas: plate III/IV swatches (Hinton's eight colours) are colour-only
by design (they have names), which is acceptable because the names are printed beside them.

---------------------------------------------------------------------------------------------------------------------
## 3. Reading time and pacing

### Evidence
- Silent reading of English non-fiction averages about 238 wpm (fiction 260), meta-analysis of 190 studies, Brysbaert 2019, J. Memory & Language. (memory)
- Subtitle research (web): Szarkowska & Gerber-Moron eye-tracking at 12, 20 and 28 characters per second: comprehension and complete reading fall as
  speed rises, and **slow** subtitles cause re-reading and frustration. L2 readers suffer more from speed. The "six-second rule" does not allow
  viewers to follow both subtitles and the picture. https://pmc.ncbi.nlm.nih.gov/articles/PMC6007935 ,
  https://www.cambridge.org/core/journals/applied-psycholinguistics/article/abs/why-subtitle-speed-matters-evidence-from-word-skipping-and-rereading/A7DB0CBF5910353143738CF9C1721317
- Netflix timed-text guides (web): minimum duration of an event is 5/6 s (20 frames at 24 fps), maximum 7 s; adult reading speeds
  are per language (e.g. Slovak 17 cps, Hindi 22). The English figure (20 cps adult, I believe; memory) was not in the pages I could fetch.
  https://backlothelp.netflix.com/hc/en-us/articles/215758617 , https://backlothelp.netflix.com/hc/en-us/articles/360051554394
- BBC subtitle guidelines (memory): about 160-180 wpm for pre-recorded subtitles.
- No game-specific timing standard exists in the guides I found. The Game Accessibility Guidelines and Xbox XAG 101 cover size and contrast but not
  durations. Games solve it by making text **wait for the player** (no timed disappearance) instead of timing it.

### Model for a quiet piece (derived; the constants are my choice and should be tuned by playtest)
- Subtitles at 12-15 cps are the comfortable end with moving pictures, about 2.0-2.5 words/s, which is 120-150 wpm: **about half the free-reading speed**,
  because eyes are on the action.
- Our text is also not a transient subtitle: it sits at the bottom until the next beat, so only the first read has to complete before it is replaced.
- Hold time before the line may be replaced: **hold = 1.0 s + 0.45 s x words**, capped at 14 s. (0.45 s/word is about 133 wpm; the 1.0 s is the saccade
  from the action plus the fade-in.) Sample as written: 8 words = 4.6 s, 16 words (median) = 8.2 s, 22 words = 10.9 s, 33 words = 15.8 s -> cap 14 s.
- Minimum before `done()` is honoured (`minTime`): the player may be acting while reading, so use full-attention speed: `minTime = 1.5 + 0.25 x words`
  seconds (about 240 wpm): 8 words = 3.5 s, 16 = 5.5 s, 33 = 9.8 s. The current default (2.5 s for everyone) is shorter than one-line reading time for
  any line over 4 words.

### The 40 narration lines as built (extracted from `src/plates/p1..p7`)
40 lines, 640 words total, median 16 words, max 33 (plate 7), 29 (plate 2 beat 6) and 32 (plate 3 beat 1). Reading all of them at 238 wpm takes 2.7 min, so the
essay is mostly play, as intended. Lines over about 25 words are: p2 b4 (25), p2 b6 (29), p3 b1 (32), p7 b1 (28), p7 b5 (33). Recommend splitting each
into two beats or moving the second sentence to the margin or the following beat's pre-roll.

### Built timings (from `plate.ts` and `ui.ts`) against this
| Item | Built | Issue | Recommend |
|---|---|---|---|
| Narration crossfade | opacity 650 ms, move 900 ms, in-delay 380 ms | Fine. Old and new overlap about 270 ms; works. | Keep. Slow to 800 ms in/out for the first line of a plate and for the final plate. |
| `NEXT_DELAY` | 1.4 s after the chime, then the next line replaces the current one | The next line can arrive **less than 2.5 s after the previous line appeared** (min 2.5 s, done instantly) and about 1.4 s after the goal while the eyes are still on the action | Replace with: swap at `max(doneAt + 1.8, shownAt + hold)` where hold is above. Keep the chime at `done` time (the visual twin stays immediate: draw a brief gold underline under the current line or let the gold rule in the margin light up) |
| `minTime` | 2.5 s default; 3 s in p3/p4 | Too short for any line > 4 words | `1.5 + 0.25 x words` (above), capped 9 s |
| `CARD_TIME` | 4.2 s | Plate card has an epigraph of 8-20 words (Hinton, Abbott); 4.2 s is less than reading time of the long epigraphs (e.g. Hinton 1904 shadow quotation is 19 words, about 9 s) and A skips only after 0.6 s | `max(4, 1.5 + 0.35 x epigraph words)` capped 9 s. 3 s for no-epigraph plate IV and VII. |
| `NUDGE` | 45 s, pulse hints once | Reasonable. Contemplative games rarely nudge at all; better to nudge the *specific* control. | 35 s, pulse the one hint relevant to the goal (the existing pulse affects all hints). Keep a single pulse. |
| `GO_ON` | 90 s, "A: go on" appears | Good (a safety valve, not pressure). Wording "go on" is okay. | Keep 90 s. Add a middle step at 60 s: the italic margin quietly rewrites the goal ("A little further, and the ball meets the page.") so the player who simply misread gets a second phrasing before being offered skip. 120 s for beats whose `done` needs more than 60 s of play (orbit 90 degrees is quick; the 261 nets are long). |
| `.hints` fade | 400 ms in; 260 ms swap | OK | Keep |
| Margin note | 900 ms in, 450 ms swap | Fine. Notes have no hold issue because they stay for the whole beat. | Keep; but delay a note by 1.5 s after the narration so the eye reads narration first (two things appearing at once splits attention). |

### When the narration changes while the player watches the action
1. Replace text only after the hold time, never faster. The goal (chime, ink, motion) is the player's reward, the text change is the *next* idea.
2. Prefer **additive** to **replacement**: the previous line stays dimmed (40%) for 3-4 s above the new one, or the margin keeps the previous
   idea's note. Eye movement to the bottom can then find either.
3. Make the change visible in peripheral vision: new line fades in with a slight rise (already there, 6 px) plus a tiny soft sound (the chime already
   does this). Add a 600 ms gold hairline sweep under the line.
4. Never put required information only in the line that replaces the old one; the action should be understandable with the line off.
5. Idle hold: when the player is mid-gesture (stick deflection > 0.3), delay the swap up to 2 s so text does not change under the thumb that is
   looking elsewhere. Beyond that, swap anyway.
6. Place text where the eye already rests: bottom centre (as built) puts it about 600 px, about 10 degrees, below the middle of the screen at 35 cm
   (still one saccade). Keep action inside the upper two thirds; the plates' `viewport` fractions should leave the bottom 22% (about 260 px) clear
   of lines and insets. Keep margin notes in the right column away from the action's centre.

### How contemplative games do it (memory, not re-verified; claims kept deliberately general)
- **Monument Valley**: almost no text; chapter titles and a few short lines between levels; the tutorial is the geometry and a glowing path; nothing
  disappears under a timer. Ending: a quiet reprise of the first chapter's shape, Ida's hat returned, credits over the spire.
- **Gorogoa**: wordless; no hints at all; stuck players are rescued by a hint system accessed by a deliberate gesture. Ends by returning to the opening image
  (the boy at the window), a ring structure.
- **Kentucky Route Zero**: text-driven; the player advances lines, so reading time is player-owned; interludes (text with music) are separate,
  non-interactive, and given as full pages rather than text over action. Ending: the road dissolves into a quieter, smaller scene.
- **Journey**: no words; control hints are the only text, shown as button glyphs when first relevant and faded after use; story is carried by cave-wall
  glyph murals that fill the screen between segments (the "turn the page" moments); the final walk is slow, movement-only and the credits replay your path.
- **Manifold Garden**: no text; environmental teaching; the player rotates gravity; the first minutes act as the tutorial without prompts.
- **Thomas Was Alone**: narrator lines timed to position and event, shown as subtitles while you play, with no text needed to progress; text is
  deliberately small in number. It sometimes holds a level until you have moved far enough, so the narrator is rarely left behind.
Take-aways for Ana Kata: (a) text that waits for the player rather than a timer; (b) no text during the interesting action (the plate II "text-free
minute" in script.md is right); (c) between-plate transitions are their own full pages (the existing title card and contents do that); (d) the hint
glyph appears at the moment of first need and fades after use.

---------------------------------------------------------------------------------------------------------------------
## 4. Controller hints and glyphs

### Conventions (web + memory)
- Xbox layout (Legion Go 2 reports XInput through Steam Input; the labels A, B, X, Y are in the layout of the Xbox pad: A bottom, B right, X left, Y top).
  Xbox XAG 101 treats text inside glyphs as text: same minimum size. https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101
- Face buttons: circle with a single letter; fill or colour is optional and should never be the only mark (colour on Xbox pads is a brand habit and
  not needed here). Ours are circles with letters at 12 SVG px: fine once scaled up (see audit).
- Bumpers: a short, wide rounded bar on the *top edge* of the controller, labelled LB/RB. Triggers: a taller, curved wedge below/behind the bumper,
  LT/RT. Our bumper is a flat trapezoid and the trigger is a bulb; both are legible, and the trigger uses ana/kata strokes (solid/dashed), which
  doubles as the colour code. Keep.
- Sticks: circle with an inner circle (the cap), "L"/"R", and the direction arrows. A press (L3/R3) is the same glyph with a filled dot.
- D-pad: a plus-shaped cross.
- Start/Menu: the small "hamburger" (three lines) button; Select/View: two overlapping squares. The built `startG` is the right design for Menu.

### Readable without clutter
1. **One new control at a time** (already the rule). Show 1-3 hints, never more than four glyphs; labels of 1-3 words, a verb ("raise", "turn",
   "choose"), in lower case or caps (current caps with tracking are fine at >= 20 px).
2. **Fade after use.** A hint that the player has *used* three times in distinct gestures drops to 35% opacity after 4 s and returns to full if the
   beat is idle for 20 s or the control changes. Today they are full strength for the entire beat. Journey-style: appear at first need, then recede.
3. **Hide whole bar** when the beat is "text-free" (plate II minute; plate V beat 4) and when a full page is up (title and contents have their own footers).
4. **Do not repeat a glyph in the text and in the bar.** If the narration says "Lower it", the bar says "LT lower / RT raise"; avoid "press LT" in prose.
5. **Contrast**: the hints are soft ink on paper at 6.2:1, fine; keep. On the night plate, soft-night 7.2:1, fine.

### "Push the stick this way"
- Use the stick glyph with a **displaced thumb dot** toward the desired direction and a small arrowhead on that side (the glyph already has four tick
  arrows; light only the active one and draw it at stroke 1.8 instead of .9). Animate it as a slow 1.4 s loop: dot out and back.
- For rotation (right stick turns the thing): a curved arc with two arrowheads around the stick; for "point at a face" (plate III/IV): the dot sits
  on an 8-way compass tick.
- For triggers (ana/kata) use a short vertical bar fill (pull amount) beside the glyph while held: shows analogue depth.
- For two-axis tasks (look): the ring with all four ticks lit; don't animate.
- Always accompany with a verb: "look", "choose", "turn".

### Before any input device is detected (current bug)
- Chrome's Gamepad API hides gamepads until the **first button press** while the page is focused, so `navigator.getGamepads()` is empty on load, even though
  the Legion Go 2's controller is attached. The game therefore has no signal and shows keyboard glyphs, which is wrong for the only target device.
  (memory of the Gamepad API privacy behaviour; confirm on Set with `navigator.getGamepads()` in the CDP debug port.)
- Recommendation: **default `input.device = 'pad'`** and switch to `'keys'` only on a real keydown (not on mouse movement; the cursor is hidden anyway).
  For development in a desktop browser use a URL parameter (`?keys=1`) or `ANA_KATA_PARAMS` instead of the default. Switch back to `pad` on any gamepad
  input. Debounce so a stray key (Steam overlay key, a keyboard Steam Input emits for a shortcut) does not flip glyphs: require two distinct keydowns within 3 s.
- Check that the Steam shortcut's controller layout is "gamepad", not "keyboard and mouse"; if Steam Input maps the pad to keys, you will see keydown events
  from the pad and the glyphs should still be pad glyphs. A launch parameter (`?device=pad`) set by `ana-kata.sh` removes the whole question.
- Title page: show `A  begin` as the first and only hint with a pad glyph.

---------------------------------------------------------------------------------------------------------------------
## 5. Endings and length

### What makes 20-30 minutes feel complete
- **Peak-end** (Kahneman, Fredrickson 1993; memory): the remembered quality of an experience is dominated by its most intense moment and its end.
  The peak is plate IV's cross / plate VI's left becoming right; the end is plate VII + colophon. Spend design effort at these two points.
- **Closure** (Zeigarnik, and narrative-closure literature): an essay feels finished when the opening question is answered or knowingly transformed.
  Plate I's epigraph "Upward, not Northward" should return at the end, now with the answer in the player's hands.
- **Ring structure** (Gorogoa, Monument Valley, Journey; memory): return to the first image under a changed condition. Here: the first picture was a
  cream page with a ball hanging above it; the last could be the same page, night, with one gesture left to the player.
- **Pacing at the right scale**: 7 plates x about 3.5 min = 25 min; 40 beats at about 37 s average; plate cards 4 s each. That fits, with room for 20 s of
  free play at each plate end.
- **A last action instead of a last paragraph**: contemplative games finish on motion (walking into the light, a door closing), not a lecture.
- **Quiet**: the final plate should have fewer words per minute than the first: it has 5 beats and 2 of them are long (28 and 33 words); shorten both.

### Ideas for the final plate (VII, The Six) and the colophon
1. After the Noll quotation (beat 5) the line "But he was only watching" is the strongest sentence in the piece and ends on a verb of passivity; follow it
   not with more text but with **a verb the player can do**: the 120-cell turns under the player's thumb; the text fades after the hold time and does not
   return. Let the double rotation and the slice run on their own for 20 s of free play with only a single, tiny `A  close the book` hint.
2. **Dawn reversal.** The night plate faded from paper to night at the start of VII. At the end, as A closes the book, fade night back to paper over about
   6-8 s with the 120-cell becoming the title-page tesseract (or the title page's `ANA KATA` engraved lines) and the sound resolving to the bare D drone.
3. **Colophon as a printed page, not a credits scroll**: two columns of dated sources (as built), plus one closing italic line in the right margin and a
   gold diamond. No "thanks for playing"; the sources are the thank-you. Consider setting the colophon on paper (not night) so the essay ends in the
   same room it began.
4. **Return to the contents** with all seven plates inked and the small gold dot (`.fin`), which is already built; add a quiet last item "Begin again" below
   Colophon so the piece closes in a loop rather than a menu.
5. **A closing sentence that reuses the title.** Candidates (not facts, just voice; check against `docs/script.md` rules): "Ana, kata. Up, and down. You
   have been looking at both." or "Nothing here was ever flat. It was only looked at that way." Keep to one sentence, 12 words or fewer.
6. **Hold time**: when the colophon appears, no hint for 6 s (let it be read), then the A hint (20 px).
7. Add a quiet progress cue so 25 minutes feels complete: the corner running head can show a pip row of seven small diamonds, inked as plates complete
   (the contents already do this).

---------------------------------------------------------------------------------------------------------------------
## Summary of recommended values (priority order)

1. Sizes (design px): hints 13 -> 20, labels 14 -> 19, glyph height 28 -> 36 with inner letters >= 14, margin note 21 -> 24 (width 290 -> 340),
   margin cite 16 small caps -> 21 plain, corner 19 -> 22 (`.sc` 13 -> 17), frame caption 18 -> 22, card numeral 15 -> 19, card cite 19 -> 24,
   idea 19 -> 23, page footer 13 -> 20, colophon 26 -> 28, narration keep 34.
2. Colours: ana text `#AD4D00`, ana line `#C45500`, kata text `#006EAC`, gold line `#A78026` (face outline `#9C7620`), gold text avoid or `#83651E`,
   night ana `#F07F2E`; keep ink, soft, paper, kata line.
3. Timings: swap narration at `max(doneAt + 1.8 s, shownAt + (1.0 + 0.45 x words) s capped 14 s)`; `minTime = 1.5 + 0.25 x words` (cap 9 s);
   `CARD_TIME = max(4, 1.5 + 0.35 x epigraph words)` capped 9 s; nudge 35 s (targeted pulse); margin 1.5 s after narration; rewrite margin hint at 60 s;
   go-on 90 s (120 s for long beats). Crossfade 650/900 ms keep; 800 ms on plate openings and the end.
4. Default `input.device = 'pad'` and switch to keys only after two real keydowns.
5. Split the five narration lines over 25 words; keep the ending as an action, a night to paper reversal, a sources page and "begin again".
