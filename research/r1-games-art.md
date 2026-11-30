# R1: prior games, art direction, sound (research for the ana-kata piece)

Researched 2026-11-30. Tags: **[V]** verified from a page I read or a search result that quoted it; **[R]** recalled from background knowledge, not checked this session (verify before relying on it); **[?]** I looked and could not find it.

Corrections to the brief, found while checking:
- "Tetraspace": I found no game by that name. The PC Gamer / Steam results for the query were about 4D Miner. Treat it as unknown. [?]
- Manfred Mohr's 1973-76 *Cubic Limit* series uses the 12 edges of the 3D cube as an alphabet, not a hypercube. Mohr says he turned to n-dimensional hypercubes from 1978, with 4D rotation as a sign generator in 1987 and 5D/6D cubes in 1989. [V, emohr.com timeline as quoted in search results]

---

## Part A: prior interactive work

### Miegakure and 4D Toys (Marc ten Bosch)
- **What it does.** Puzzle-platformer in a world with a true 4th spatial dimension; the screen shows a 3D slice. Each level centres on one "miraculous feat" (taking an object out of a locked safe, linking rings without breaking them). About 140 levels by 2015, still unreleased as of Jan 2026 (Wikipedia). [V]
- **How it teaches.** Slicing, not projection, so the 4D world "feel[s] like an extension of the 3D world we live in"; projecting to 2D would pile objects on top of each other. Rotation of the slice is the core mechanic; translation of the slice is unlocked later because "when you translate the slice you cannot see where you are going". Rotation is limited at first, to teach gradually and because many puzzles are better constrained. The site includes 2D and 3D versions of scenes as stepping stones. Extruded 3D trees come before true 4D trees because a slice of a 4D tree "might look very interesting but might be confusing for new players". They avoid a "hand-holding tutorial". Playtested with hundreds of players at PAX. [V: miegakure.com, SIGGRAPH blog]
- **Controls.** The page and articles I could read do not describe input. The one confirmed detail: a dimension-orientation switch, inspired by Ikaruga's polarity switch. [V partial] Exact stick/button mapping: [?].
- **Reception/critique.** Won IndieCade "Amazing" award 2010; xkcd covered it. Ten Bosch found fast-paced play does not work, since players need time to read each slice change. Praise centres on concept and "Zen" tone; the critique is mostly about the 15+ years of development. [V partial]
- **4D Toys (2017, iOS and SteamVR).** A toy, not puzzles: a tesseract, colliding tesseracts, hypersphere, 5-cell, then 4D bowling, dominoes, ball pit, abacus, Hopf fibration, a 4D city. Slice view with a side slider that moves the slice through W so shapes that left view can be found again. Ten Bosch: "At first I wanted to have the simplest possible system that gets the job done." Physics is deliberately constrained because 4D physics is unpredictable. Framing: a toddler fitting shapes through holes. [V: Game Developer]
- **Lesson to take.** Stage the objects (cube first, exotic late), gate the controls, one miracle per scene, slow pace.

### 4D Golf and Hyperbolica (CodeParade)
- **4D Golf** (Mar 2024, $19.99): 120+ levels in 7 worlds, level editor, marble mode, "tons of visualization options to master 4D space". Steam: 98% positive of 788 reviews at time of fetch. Starts with 2D and 3D golf and adds the extra dimension gradually. Intent: "true first-person experience of what it's like to be in a fully 4D world". [V]
- **Reception texture.** One Steam reviewer: "either becoming God or having a stroke"; another: it makes the 4th dimension "intuitive and accessible"; another said controller support was "half baked". Controller mapping details and what the visualization options are: [?] (I could not find a description). A third-party 4D project asked for "4D Golf's rotation system", so it is a reference point. [V weak]
- **Hyperbolica** (non-Euclidean, minigame collection: racing, platforming, flying, navigation, puzzles). Teaches "through fun minigames and interactions", not lectures; keeps straight lines straight in the view; levels are built from tiles to limit distortion; he prefers "immersive exploration, a narrative-driven adventure" to a roguelike. [V: Game Developer Q&A]

### 4D Miner
- Minecraft-like sandbox; defining feature is rotating your 3D slice with the **mouse wheel**, so blocks in front of you vanish and others appear. "4D glasses" show outlines of things hidden from the current slice. PC Gamer: unclear whether it can stand alone or stays "a curious tech demo too confusing for its own good". Steam page: not yet released at fetch time; developer's Kickstarter failed and moved to Patreon. [V via search snippets; full PC Gamer article not readable]
- **Lesson:** single-axis rotation on one control (wheel) is learnable; a sandbox with no designed "miracles" leaves the player alone with the confusion.

### Moena (Medenacci) and other "4D maze" style games
- Moena stages the 4D image in a rotatable cube. Eight movement directions including two on the 4th axis, named "on" and "again"; six named rotations (roll, pitch, yaw, reel, twirl, tumble). Gamepad recommended; Tab or a pad button toggles frontal vs horizontal views; right-drag rotates the 4D volume. Objects are point clouds (more dots add detail but too many gets muddy). Comments: appealing concept and distinctive look, but some early controls and the contracts UI confusing. [V: itch.io page]
- Wikipedia's list of 4D games shows the common approaches: 2D/3D cross-sections, perspective/orthographic projection, ray marching, point clouds, "W-wireframe" colour projection, and a "3D + color" maze (Jeff Weeks' 4D Maze). Colour-for-W is a known technique. [V]
- A small 4D rotation-puzzle project (Joe Subbiani) mapped rotation planes to colours (red/green/blue for X/Y/Z, white for W), offered a W slider, made rotation a difficulty setting, and used an interactive opening tutorial; he flagged the rotation UI as needing refinement. Another project added an "absolute rotation" mode because relative 4D camera rotation could flip into states "hard to undo". [V]

### "Hypercube" screensavers and viewers
- XScreenSaver's `polytopes` rotates any of the six regular 4D polytopes; Pardesco's Blender add-on exposes six rotation planes (XY, XZ, XW, YZ, YW, ZW) with separate speeds; `mwalczyk/four` slices polytopes on the GPU. These are good reference for the maths and show how little is needed: six angles. [V via search results]
- Common failing: a single endlessly-rotating wireframe is hypnotic but teaches nothing; the viewer cannot tell what is "inside out" vs "ana" vs "kata" without a depth cue.

### HyperRogue
- Roguelike on the hyperbolic plane (order-7 truncated triangular tiling), inspired by Escher and Deadly Rooms of Death. Geometry is the gameplay: returning to a visited place is nearly impossible because space expands exponentially; parallel lines diverge; circles are far larger than expected. Grew experimental modes (racing, shmup, Thurston 3D geometries in v11.2). [V]
- **Lesson:** make the geometry change the *rules the player already feels* (getting lost, distance), not merely the picture. For us: "you cannot reach it by walking but you can by turning" is a feeling, not a fact to read.

### Manifold Garden and Antichamber (impossible-space art direction)
- **Manifold Garden** (William Chyr): world-wrapping, infinite architecture (500x the geometry of a typical 3D engine); six gravity directions, each with its own tint (the world's tone shifts to one of six colours depending on gravity), and objects keyed to that colour. Palette described as purples, blues and white; influences Escher's *Relativity*, Frank Lloyd Wright, Tadao Ando. Critics: "beautifully hypnotic" (RPS), "surreal masterpiece" (Polygon); Polygon's reviewer often had no idea what she was doing but was never "despondent". Playtesters did get disoriented under gravity shifts, which was fixed through level design. [V]
- **Antichamber** (Alexander Bruce): deliberately plain visual style; teaching through lateral opening puzzles, a wall that collects pictographs, signs after puzzles with hint text and adages; "breaking down all those expectations and then remaking them is essentially the core mechanic". Metacritic 82; praised pacing and level design; criticised as "frustrating and confusing almost by design", "too clever for its own good", and having little personality. [V]
- **Lesson:** colour as a *direction code* works (Manifold Garden); minimal style can feel cold (Antichamber), so give the piece a point of view.

### Explorable explanations and film
- **Nicky Case / Bret Victor.** Explorable = teaches something and is more interactive than a quiz with one right answer. Patterns: embed "homework problems" in the text, end with a sandbox, withhold an explanation as a "cognitive gate". [V]
- **Bartosz Ciechanowski.** Long single-topic essays built from sliders and live graphics (gears, bicycles, curves and surfaces, lights and shadows). I could not find his own account of method; the lesson is observed, not sourced: every claim is something you can drag. [V weak]
- **3Blue1Brown and Ben Eater, "Visualizing quaternions"** (Oct 2018; Eater built the web interactives; hosts include 3imaginary1real.com). Video plus explorables; Hackaday commenter found the visuals "too busy". Takeaway: stereographic projection of the 3-sphere carries a lot, but only if you slow down. [V]
- **Dimensions** (Leys, Ghys, Alvarez): about two hours, 9 chapters, Creative Commons; regular 4D polytopes projected stereographically (ch. 3-4), Hopf fibration (ch. 7-8); "mathematical vertigo guaranteed". [V] Independent reception data: [?].
- **Jeff Weeks** (geometrygames.org): Curved Spaces (flight simulator for multi-connected universes), Torus Games (tic-tac-toe, maze, chess, pool on a torus, then 3D), 4D Maze with W shown as colour. Free, direct, no ornament. [V]

### Ten design lessons for a newcomer in 20-30 minutes
1. **One object for the first third.** Use a plain cube, then its 4D cousin, not a zoo. Show 600-cell-class objects only as a closing flourish.
2. **Teach by analogy in one lower step.** A 2D being sees a 1D slice of a square; then you are that being. Do it as a 60-second playable scene (Miegakure ships 2D/3D versions), not as narration.
3. **Shadow first, slice second.** The wireframe shadow of a rotating cube is familiar and cheap; the slice then answers "why did it appear?". Link them so a gesture changes both.
4. **One new control at a time.** Left stick = ordinary 3D look/turn (already known). Triggers = the only new axis (kata/ana). Add a second 4D rotation plane only after the first is mastered (Miegakure gates rotation, then translation).
5. **Constrain, snap, and give an undo.** Free six-plane rotation causes unrecoverable tilts. Use detents at aligned poses and one "reset orientation" button that is always visible.
6. **Encode the 4th axis redundantly.** Colour pair, line style (solid vs dashed), line weight and a sound cue all say the same thing, so it works with any one removed (Part B).
7. **One "miracle" per scene, about every 3 minutes.** Pass through a wall, retrieve from a sealed box, turn a left glove into a right glove (Jouffret and Duchamp used the enantiomorph tetrahedra). Each is a feeling, not a lecture.
8. **Withhold, then reveal.** Let the player fail once and see the shape do something unexpected before the caption appears (cognitive gate); finish with a sandbox where nothing is scored.
9. **Slow, untimed, interruptible.** Ten Bosch found fast pacing fails because slice changes need time to read; the handheld may be set down at any moment, so save state silently.
10. **Show a direction gizmo, not text.** A small four-arm axis tripod that rotates with the object (W arm in accent colour) is the persistent feedback. Explain with at most one short sentence at a time, placed near the thing it names (Antichamber's signs come *after* the puzzle).

---

## Part B: art direction

### How artists drew the 4th dimension (and what makes each look)
- **Charles Howard Hinton** coined *ana* ("up toward") and *kata* ("down from") for the two directions along W, and "tesseract", in *A New Era of Thought* (1888). His method used 81 coloured cubes for a 3x3x3x3 block, each with a Latin name. [V] The widely reproduced coloured plate is the frontispiece of *The Fourth Dimension* (1904 per Britannica, 1906 per another source). Look: flat, saturated blocks of colour in grid arrangements; a diagram for memorising, not for admiring. Exact hues: [?]
- **Alicia Boole Stott** built cardboard models of the 3D sections of regular 4D polytopes by cutting with parallel 3D "planes" and fully worked out the six regular polytopes without formal training; 120-cell and 600-cell sets are kept at Groningen and Cambridge's Faulkes Institute; her 1900 paper is *On Certain Series of Sections of the Regular Four-Dimensional Hypersolids*. Look: matte paper facets, pale tints, visible folds and seams; sections as series. [V]
- **Esprit Jouffret**, *Traité élémentaire de géométrie à quatre dimensions* (1903): projections onto the page, described as "jagged hyper-octagon projections and exploded hypercube faces". Duchamp read it while writing the *Large Glass* notes; it reached Picasso via Princet. Look: dense thin-line orthographic webs, rectilinear and hard. [V partial; plate-by-plate description: [?]]
- **Henry Parker Manning**, *Geometry of Four Dimensions* (Macmillan 1914), a mathematical text; his *Fourth Dimension Simply Explained* (1910) collected prize essays. I could not verify the character of his diagrams. [?]
- **Claude Bragdon**: *A Primer of Higher Space* (1913) uses plates to show motion and sectioning; *Projective Ornament* (1915) proposes architectural ornament derived from 2D projections of 4D forms, "lines of beauty" made by shadows of hypercubes. Look: black ink on cream, symmetrical Art-Nouveau/theosophical lace; ornament, not diagram. [V partial]
- **Marcel Duchamp**: per Henderson (*The Fourth Dimension and Non-Euclidean Geometry in Modern Art*, 1983, rev. 2013), interested in Poincare and Jouffret; his *Large Glass* notes use the idea that a 3D object is a shadow of a 4D one. Look: mechanical drawing, transparent glass layers, cast shadows. [V]
- **Salvador Dali**, *Crucifixion (Corpus Hypercubus)*, 1954, Met 55.5: figure on the unfolded cross-shaped net of a tesseract (eight cubes), based on Juan de Herrera's treatise on cubic form; Met: "nuclear mysticism". Look: heavy chiaroscuro, polished hard-edged cubes, calm figure (no wounds). [V]
- **Tony Robbin**: *Fourfield* (1980-81, 8.5 x 27 ft; book 1992): computer-rotated hypercubes with a joystick; steel rods attached to canvas whose shifting relation as you walk past builds the form; coloured shadows (red and blue light) fused by glasses. "complex spaces, multiple spaces, paradoxical spaces." Look: layered, interwoven, ambiguous overlapping patterns. [V]
- **Manfred Mohr**: plotter drawings with algorithmic rule sets on cube edges (concentration, complementary pairs, logic ops, rotation); from 1978 hypercubes. Look: black ink on white, thin lines, rhythmic, sparse, with rotating-cube sequences. P-155 Cubic Limit (1974) is a 60 cm plotter drawing per his site. [V]
- **Bathsheba Grossman**: 120-cell and 600-cell projections as steel direct-metal prints and sub-surface laser etchings in solid glass crystal. Look: crystalline, glinting, dense cells, light caught inside glass. [V]
- **Contemporary generative work.** I found tools (XScreenSaver polytopes, mwalczyk/four, Pardesco Blender add-on, R/SVG H4 projections of the 600-cell), but no named generative artists whose body of work centres on polytopes. [?] Jos Leys' *Dimensions* imagery (stereographic polytopes and Hopf fibres on a dark ground, smooth shaded) is the de facto contemporary look. [R]

### Colour for the 4th axis
- Use an orange/blue (warm/cool) pair, the Okabe-Ito pair family: vermillion #D55E00, orange #E69F00, sky blue #56B4E9, blue #0072B2 (hex values match multiple sources). Do not use red/green. [V]
- Per Okabe-Ito guidance (jfly.uni-koeln.de): do not convey information in colour alone; use line type, shapes and direct labels; avoid red on dark ground; use thick lines; alternate warm and cool; vary brightness when hues are similar. [V]
- Design rule: ana and kata must differ in **lightness** as well as hue, and in **line style** (ana solid, kata dashed with round dots), and in **sound**. Test with a CVD simulator (simulators are aids, not proof). Check contrast numerically before shipping; my contrast figures below are estimates. [R]

### Three directions

#### A. "Plate" (printed plates, Hinton / Jouffret / Bragdon)
Mood: a hand-pulled scientific plate found in a library, where the diagram is also the ornament. Quiet, patient, a little devout. The viewer is reading, not playing.
- **Palette**
  - ground (paper) `#F1E9D8`
  - ground-deep (vignette, panels) `#E3D8C0`
  - ink `#1C1A17`
  - ink-soft (secondary lines, captions) `#5B5448`
  - ana (vermillion) `#D55E00`
  - kata (blue) `#0072B2`
  - highlight / glow (gold leaf, used sparingly) `#C99A2E`
  - shadow wash (multiply) `#8A7D63` at 25%
- **Line and surface.** Hairline engraving ink: 1.5 px at rest, 3 px for the object being held; ana lines solid, kata lines dashed (6 on / 4 off). Surfaces are never filled, only hatched (45 degree lines whose spacing reflects depth along W). Paper grain overlay at 6% and a faint halftone on the vignette. No bloom; one soft multiply shadow. Fade, do not glow.
- **Typography** (OFL, Google Fonts) [R: confirm licence on the font pages]
  - Display and caption: **Newsreader** (italic for notes), body 28 px minimum.
  - Labels and numbers: **IBM Plex Mono**.
  - Alternative pairing: EB Garamond + Spline Sans Mono.
- **Motion.** Eased, slightly mechanical (like a plotter or orrery); 0.6-1.2 s transitions; rotation damped with momentum; page-turn dissolves between scenes. No shake, no flashes.

#### B. "Plotter Night" (Mohr / Dimensions film / pen plotter on a dark ground)
Mood: a night observatory where light is drawn in lines; cooler, more abstract, more modern. The viewer is an operator.
- **Palette**
  - ground `#0A0E14`
  - ground-lift (panels) `#141B26`
  - ink (lines) `#E8EDF2`
  - ink-dim `#6F7B8C`
  - ana (amber) `#F2A33A`
  - kata (sky blue) `#56B4E9`
  - glow (bloom tint) `#9FD3F5`
  - alert/neutral accent `#CC79A7` (reddish purple, used for UI focus only)
- **Line and surface.** 2 px emissive lines with 8-12 px gaussian bloom at 35% strength, additive blending; kata dashed, ana solid; very faint 40-cell grid. Translucent faces at 6% alpha only for the held object. Film grain at 4%; no scanlines.
- **Typography** [R]: **Space Grotesk** for headings, **JetBrains Mono** or **IBM Plex Mono** for data; or Instrument Sans + DM Mono.
- **Motion.** Smooth, slightly floaty; continuous slow idle rotation in W (never still); transitions as line-draw (stroke-dashoffset).
- **Cost.** Bloom and additive blending cost battery on a handheld; keep it to one pass at half resolution.

#### C. "Paper Model" (Boole Stott's card sections / Manifold Garden daylight / Miegakure's Zen)
Mood: a bright studio table of cut card sections, folded, lit by a window; calm, tactile, domestic. 4D arrives as paper you can hold.
- **Palette**
  - ground (studio wall) `#E9E4DA`
  - table (secondary ground) `#C9C1B2`
  - ink (outline and text) `#2A2D34`
  - card neutral `#F7F4EE`
  - ana (orange) `#E69F00` with fold shade `#B27700`
  - kata (blue) `#0072B2` with fold shade `#004E7A`
  - glow (window light, subtle gradient) `#FFF3D6`
- **Line and surface.** Opaque flat faces with a 1 px darker edge, paper texture, soft ambient occlusion and one directional soft shadow; sections shown as stacks of cards that slide along W. No wireframes. Faces take ana/kata tint by W position, with a printed arrow pattern as non-colour redundancy.
- **Typography** [R]: **Fraunces** (soft serif display) + **Inter** or **Public Sans**; numerals in **Spline Sans Mono**.
- **Motion.** Fold, slide and settle with small overshoot, like card; rotation resolves in 0.4 s steps.
- **Risk.** Hardest to render honestly: solid faces hide the interior and bring back the occlusion problem Miegakure solved with slicing. Needs cut-away views.

### Recommendation: **A "Plate"**, borrowing B's dashed-line redundancy and a restrained version of its dark mode at the end
Reasons:
1. It ties the piece to its true history (Hinton's ana/kata, Jouffret, Bragdon) so the narrative has a visual home.
2. Wireframe on cream is the most legible form on a 1920x1200 handheld in daylight, and the contrast hierarchy (ink for 3D, colour only for W) means colour-blind players lose nothing: ana is solid, kata is dashed.
3. It is the cheapest to render (no bloom, no translucency passes), which matters on battery.
4. It avoids the Antichamber critique (cold) with paper grain, serif captions and the gold leaf glow.
5. Vermillion #D55E00 vs blue #0072B2 are an Okabe-Ito pair; against `#F1E9D8` they are darker than their sky-blue/orange cousins, giving about 3.5:1 and 4.5:1 estimated, so use 3 px lines for ana and verify the numbers [R].

Plan to end on a "night plate" inversion (ground `#0A0E14`, ink `#F1E9D8`, ana `#F2A33A`, kata `#56B4E9`) for the final polytope; this is the only moment where we use glow.

---

## Part C: sound

### What others did
- **Eno's tape-loop method.** *Music for Airports* uses loops of different lengths so the piece never repeats the same alignment; Tero Parviainen's "JavaScript Systems Music" rebuilds it in Web Audio (with ISC-licensed code, sampled instruments and convolution reverb); Mathieu Henri's WebAudio talk fits hours of ambient music in 256 bytes. A ChucK port assigns each voice its own loop (e.g. 20.1, 16.2 and 19.6 seconds). [V]
- **Sonification research.** Mapping choice is the central design decision; frequency is the most-used dimension, but others suit some data better (Walker); Hermann's "Principles for Shape Sonification" (Empirical Musicology Review, 2013) gives conditions for supporting shape perception. I found nothing specific on listener fatigue. [V; fatigue [?]]
- **What the games do.** I could not verify sound design for Miegakure, 4D Golf or Hyperbolica. Manifold Garden's soundtrack (Martin Kvale, Laryssa Okada) earned an IGF Honorable Mention for Audio Design, but I found no write-up of how. [V partial] The brief's question about their use of sound for geometry is therefore only partly answered.

### Proposed procedural Web Audio approach (no audio files)
- **Tuning.** Just intonation on a drone fundamental around D2-D3 (73.4-146.8 Hz) using the 5-limit set 1/1, 9/8, 5/4, 3/2, 5/3 (a major pentatonic). Pure ratios give clean beating-free consonance; no equal temperament.
- **Four voices for four axes.** x, y, z, w each own a voice: sine plus a quiet triangle an octave up, through a lowpass (cutoff 1.2-3 kHz). Voices sit on ratios 1/1, 3/2, 2/1 and 5/2 above the drone.
- **Rotation = beating.** A rotation in plane (i,j) pulls voice i and voice j into or out of tune: detune = alignment error x up to 6 cents, so beating runs 0 to about 0.4 Hz. Aligned = pure, still; mid-rotation = a slow shimmer. The player *hears* alignment, which is the actual teaching feedback.
- **W as a stereo and timbre axis.** ana opens the lowpass and moves the 5/2 voice up a pure fifth (3/2); kata closes it and drops the voice down a fifth. Direction also crosses a slow pan, so sound agrees with colour and dash without being the only cue.
- **Discrete events.** A snap to an aligned pose or a "miracle" triggers a single soft plucked/glass tone (two sine partials, 1:2.76 ratio for a bell-like inharmonic ring, 1.5 s decay), pitched from the pentatonic set and never repeated twice in a row. Max 1 event per 4 s.
- **Long-form variation (Eno-style).** Three slow generators (gain LFOs with incommensurate periods of 23, 31 and 47 s) and a chord-shift every 90-180 s that moves the drone by a ratio of 9/8 or 3/2. The alignment never repeats within 30 minutes.
- **Space.** One procedural reverb: a 2.5 s impulse response built from decaying filtered noise at load time (no files), 25% wet. Avoid big impulse responses; they cost CPU.

### Keeping it calm and unobtrusive over 30 minutes
1. Attack at least 1.5 s on sustained voices; no sudden onsets. Master gain around -24 dBFS peak with a gentle limiter (DynamicsCompressor).
2. Band-limit: nothing above about 3 kHz, nothing below 50 Hz (small speakers, handheld). Keep out of 2-4 kHz where hearing is most sensitive.
3. Silence is a feature: let gaps of 20+ s occur; fade the pad to a floor during dialog or reading moments.
4. No repeated melodic motif; no rhythm; no tempo. Never use alarm-like timbres; failure cues are the same sound, softer, never a buzz.
5. Keep voice count low (about 12 oscillators): battery matters, and `AudioContext` must be created or resumed after a user gesture; start from a title-screen "begin" press (browsers' autoplay rules; whether a gamepad press counts as activation varies, so add a touch/click fallback). [R]
6. Every cue has a visual twin and a captioned option; mute, volume and a "silence" toggle live in the pause menu.
7. Duck the pad by 6 dB during scripted moments and ramp it back over 8 s.

---

## Sources
- Miegakure site: http://miegakure.com/ ; Wikipedia: https://en.wikipedia.org/wiki/Miegakure ; SIGGRAPH blog: https://blog.siggraph.org/?p=19413 ; Road to the IGF: https://www.gamedeveloper.com/game-platforms/road-to-the-igf-i-miegakure-i-s-marc-ten-bosch
- 4D Toys: https://gamedeveloper.com/design/marc-ten-bosch-created-an-extradimensional-game-engine-for-i-4d-toys-i-
- 4D Golf Steam: https://store.steampowered.com/app/2147950 ; 80.lv: https://80.lv/articles/get-the-hang-of-4d-easily-in-this-unique-casual-golfing-game
- Hyperbolica Q&A: https://www.gamedeveloper.com/design/q-a-the-mind-bending-geometry-of-non-euclidean-experiment-hyperbolica-
- 4D Miner: https://www.pcgamer.com/trying-to-understand-four-dimensional-minecraft-broke-my-brain ; https://store.steampowered.com/app/1941640
- Moena: https://medenacci.itch.io/moena ; 4D games list: https://en.wikipedia.org/wiki/4D_Miner (list page)
- 4D Simulation absolute rotation: https://itch.io/devlog/1007298/a220-feature-absolute-rotation-system.amp ; Subbiani: https://joesubbi.github.io/2022/12/18/4D-Games3
- Polytope tools: https://github.com/mwalczyk/four ; https://mankier.com/6/polytopes
- HyperRogue: https://en.wikipedia.org/wiki/HyperRogue ; paper: https://www.researchgate.net/profile/Dorota-Celinska-Kopczynska/publication/336702574_HyperRogue_Playing_with_Hyperbolic_Geometry
- Manifold Garden: https://en.wikipedia.org/wiki/Manifold_Garden ; Antichamber: https://en.wikipedia.org/wiki/Antichamber
- Nicky Case: https://blog.ncase.me/explorable-explanations ; patterns: https://blog.ncase.me/explorable-explanations-4-more-design-patterns/
- Quaternions: https://www.3blue1brown.com/lessons/quaternions
- Dimensions: https://dimensions-math.org/Dim_E.htm ; Jeff Weeks: https://geometrygames.org
- Hinton: https://en.wikipedia.org/wiki/A_New_Era_of_Thought ; https://en.wikipedia.org/wiki/Ana_and_kata ; https://publicdomainreview.org/essay/notes-on-the-fourth-dimension
- Boole Stott: https://en.wikipedia.org/wiki/Alicia_Boole_Stott ; https://math.stonybrook.edu/~tony/whatsnew/oct06/boole.html
- Jouffret: https://www.lindahall.org/about/news/scientist-of-the-day/esprit-jouffret ; Manning: https://archive.org/download/geometryoffourdi00mannuoft/geometryoffourdi00mannuoft.pdf
- Bragdon: https://placesjournal.org/article/crystal-and-arabesque/ ; https://www.gutenberg.org/cache/epub/11906/pg11906.html
- Henderson: https://muse.jhu.edu/journals/leonardo/v047/47.1.harle.pdf
- Dali: https://metmuseum.org/art/collection/search/488880
- Robbin: https://www.sciencenews.org/article/shadows-fourth-dimension
- Mohr: https://emohr.com/cubic_limit_1.html ; https://history.siggraph.org/artwork/manfred-mohr-p-161-cubic-limit/
- Grossman: https://bathsheba.com/math/600cell ; https://www.bathsheba.com/math/120cell
- Colour-blind guidance: https://jfly.uni-koeln.de/color/ ; Okabe-Ito hex reference: https://conceptviz.app/blog/okabe-ito-palette-hex-codes-complete-reference
- Sound: https://teropa.info/blog/2016/07/28/javascript-systems-music ; https://webaudioconf.github.io/presentations/ambient-html5-music-for-tiny-airports-in-256-bytes ; Walker et al.: https://wirelessrerc.gatech.edu/sites/default/files/publications/walker_et_al_-_a_comparison_of_sonification_mappings.pdf

## Open items worth a follow-up
- Miegakure, 4D Golf and Hyperbolica controller mappings (play them or watch the devlogs).
- Hinton's actual plate colours (read the Gutenberg/Internet Archive scan), Jouffret and Manning plate styles.
- Font licence confirmation and weights on Google Fonts; contrast ratios computed numerically.
- Sound design of the 4D games (soundtrack credits and interviews).
