# R3: sound and haptics for Ana Kata

Scope: small-speaker handheld, procedural Web Audio, Gamepad haptics. Read against `src/engine/audio.ts` as built
(2026-11-30). Evidence labels: **[src]** found online (URL listed at the end), **[calc]** computed from the code,
**[prior]** standard acoustics / Web Audio practice from my own knowledge, not re-verified online,
**[unverified]** must be tested on Set. Web searches found no published frequency sweeps for the Steam Deck or
Legion Go speakers, so every Hz figure for them is an estimate.

## 0. Findings that matter most

1. **Kata is nearly silent on small speakers [calc].** `cutoff()` = 500 + 1300*bright + 1100*anaV. With the default
   bright 0.4 and anaV = -1 this is -80 Hz. A negative target clamps to 0 Hz, so the lowpass passes nothing at all.
   Even at anaV = -0.8 it is 140 Hz, which leaves only the 73 and 110 Hz sines. A user who goes "kata" hears the
   piece vanish. The mapping must be exponential and floored (see 3.1).
2. **The register is too low.** The drone is 73/110/147 Hz and the voices are 147/220/294/367 Hz, with triangle
   octaves above those. Most of the energy is below where the speakers are strong (section 1).
3. `ana()`/`axis()` run every frame and call `setTargetAtTime` on about 12 params each time [calc]. Automation events
   pile up (60 per second per param). Throttle it (3.4).
4. Voices 1 (y, 220 Hz) and 3 (w, 367 Hz) have no beating partner [calc]. See 3.6.
5. The launcher already passes `--autoplay-policy=no-user-gesture-required` (`steamos/ana-kata.sh:78`), so autoplay is
   solved in production. `main.ts:35` calls `audio.start()` from `input.onFirst`.

## 1. Small-speaker reality

**Range [prior, no published sweep found].** Handheld PC speakers (Steam Deck, Legion Go) are roughly 2 W class
stereo drivers in a very small cabinet. Expect usable output from about 200-250 Hz up to 15 kHz, with -10 dB near
150 Hz, and almost nothing below 100 Hz. Steam community reports describe "zero bass" on the Deck's speakers;
the Legion Go is described as "2 W stereo, adequate", and one reviewer calls the Go S "weedy". Rtings defines
low-frequency extension at -3 dB or -6 dB, and none of the pages found measures either handheld. Plan for
**fundamentals below ~150 Hz being effectively absent**, and for a presence peak around 2-5 kHz, as on every
tiny driver.

**Is a D drone at 73-147 Hz audible? Only through its overtones.**
- 73.4 Hz (D2) and 110 Hz sine fundamentals: effectively inaudible on the speakers, and audible only on headphones
  or a dock. They still load the amplifier and the compressor, and they eat headroom for nothing.
- 147 Hz (D3): barely there, roughly -15 dB or more.
- The **missing fundamental** effect (virtual pitch) is real: harmonics 2, 3, 4 and 5 of a 73 Hz tone (147, 220, 294,
  367 Hz) are heard as pitch D2, provided at least 2-3 consecutive harmonics are present and they are in the
  200-1000 Hz zone, where pitch is dominant. [prior; psychoacoustics, Plomp / Schouten]. So the drone should be
  written as harmonics 2-6 of D2, not the fundamental. The code partly does this with the voices, but at low gain.

**Where to put the energy.**
- Drone "body": D3-D4 (147-294 Hz) as the lowest felt note, with a lot of energy at 220-880 Hz.
- Keep D2 only as a very quiet sine (<= 0.02 linear) for headphone and dock users. The pitch is then carried by 3f, 4f, 5f.
- Make the main voice register **D3-D5 (147-587 Hz)**, with chimes at D5-D6 (587-1175 Hz) and partials up to ~3.5 kHz.
  Cut the lowpass floor to 700-900 Hz, never below. A closed filter should mean "dimmer", not "gone".
- Avoid sub-bass beating: a 0.5 Hz beat at 73 Hz is a level change of a tone nobody can hear.

**What sounds harsh on them [prior].**
- Energy at 2-5 kHz above about -20 dBFS: small drivers peak here, which gives a "tinny" shrill.
- Sawtooth or square oscillators, un-lowpassed triangles above 1 kHz, and FM with high index.
- Resonant filter sweeps (Q > 2) through 1-3 kHz.
- Short, hard transients (< 5 ms attack): the cone clicks, and the reverb emphasises them.
- Large level changes at 100-200 Hz: the driver bottoms out and distorts. High-passing the master at ~80-100 Hz
  (a biquad highpass, Q 0.7) protects the speakers and removes inaudible power. Gain staging: aim for
  an RMS of -26 to -20 dBFS and a peak under -6 dBFS, and check it on the device. The speakers are loud
  enough that -20 dBFS RMS at system volume 50% is normal listening.

## 2. Web Audio craft for calm generative sound

**Clicks.**
- Never set `.value` while a signal is non-zero. Use `setTargetAtTime(target, t, tau)`: 95% of the move takes 3*tau,
  99% takes 4.6*tau. Gain tau 0.05-0.1 s for "instant but soft", 0.3-0.6 s for fades.
- A linear/exponential ramp needs an anchor: `cancelScheduledValues(t); setValueAtTime(cur, t); linearRampToValueAtTime(...)`.
  Exponential ramps can't reach 0, so ramp to 0.0001 and then stop.
- Start and stop every note at zero gain. Stop the oscillator only after the gain has decayed to < 0.0005
  (-66 dB). `stop(now + 5)` in `chime()` follows a tau 0.9 decay from 0.25 s, so the level is ~0.5% of 0.09 at that
  point: harmless, but fine to lengthen to 6 s [calc].
- Frequency changes: `setTargetAtTime` on `frequency` is click-free with sine; tau 0.2-0.5 for a drift.

**Gain staging and limiter.**
- Fixed headroom: master <= 0.5 (as built), sources sum to < 0.4 peak. A hard limiter is only a net: a
  `DynamicsCompressor` with threshold -3 (or -6), knee 0, ratio 20, attack 0.003, release 0.1. Put it last. The
  current compressor (threshold -18, ratio 3, default knee 30) is a gentle leveller, not a limiter, and it works as
  makeup-free ducking of the drone when a chime lands. Keep it if the ducking is liked, and add the limiter after it.
- Worst case sum in the current code [calc]: drone 0.16*0.7*(0.6+0.3+0.3) = 0.134, voices 4*0.049*1.12 = 0.22,
  chime 0.09*1.28 = 0.115, times dry 0.75 plus reverb. The peak is about 0.4 before the master gain 0.5, so about
  -14 dBFS. It will not blast.

**Reverb without samples.**
- Generated-IR `ConvolverNode` (as built): 2.5 s stereo at 48 kHz is 120k samples per channel, and Chrome uses
  partitioned FFT convolution. CPU is small (well under 1% of one core on a Zen 5 part) [prior]. Cost matters more
  at 6+ s. The IR is built once, so there is no runtime cost beyond the convolver.
- Improve the IR: add a 15-25 ms pre-delay (leading zeros), a smoother tail (`(1-x)^2.6` is fine), a gentle highpass
  at 150 Hz (so the reverb doesn't fill the sub-bass the speakers can't play), and a lowpass that darkens with time
  (a one-pole whose coefficient falls from 0.5 to 0.08 along the buffer). Decorrelate the two channels (already done).
- Alternative: a feedback delay network (4-8 delay lines of mutually-prime lengths, e.g. 29.7, 37.1, 41.1, 43.7 ms,
  a Hadamard/Householder mix, per-line lowpass and feedback gain g = 10^(-3*d/RT60) per line) gives a free, modulated
  tail. In Web Audio it needs `DelayNode` min delay 128 samples in a feedback loop (Web Audio gives a one-quantum
  minimum, so delays below 2.7 ms don't work), so a JS loop is not needed. It costs 8 DelayNodes and 8 filters, which
  is more than the convolver, and gains only a modulated tail. **Keep the convolver.**
- Wet levels: 0.25 wet / 0.75 dry (as built) is right for a small speaker. Above ~0.35 the result is mush.

**Detune beating.**
- Pleasant beat rates are about 0.1-1.5 Hz (slow breathing). Above ~2 Hz it turns to flutter and ~15-30 Hz to roughness.
  Rate = f * (2^(cents/1200) - 1): 6 cents at 147 Hz is 0.51 Hz, at 294 Hz is 1.02 Hz, at 367 Hz is 1.27 Hz. All are in
  the nice range, so ±6 cents is a good limit, and the beating is audible only where two partials are within a few
  Hz of each other. The beating of a low voice is inaudible on the speakers, so detune the voices above 200 Hz.
- "Seasick" comes from a low-frequency pitch wobble (vibrato of 4-7 Hz at more than 10 cents) or from beats slower than
  0.1 Hz paired with a big level change. Keep detune static or slowly drifting (0.05-0.2 Hz LFO, ±1-3 cents).

**Bell / glass chime recipes [prior].**
- Struck glass (a wine glass): near-sine fundamental with a quick, very small noise-burst transient, and partials at
  ratios ~1, 2.32, 4.25, 6.63 (an ideal free-bar/glass-like set). Decay: fundamental 3-4 s (tau 1.2), 2nd partial
  2 s, 3rd 1 s, each higher partial about half. Amplitudes 1, 0.5, 0.25, 0.12.
- Small bell (modal, after Fletcher/Rossing): ratios 0.5 (hum), 1, 1.19 (minor third), 1.56, 2.0, 2.51, 2.66, 3.01, 4.07.
  Use 4-5 of them: 1, 1.19... for a minor-third bell, or use 1, 2.0, 2.76, 5.4 for a bar/chime.
  The current 1 and 2.76 (amplitude 0.28) is the right idea (2.76 is the free-bar ratio) but a single envelope for
  both partials makes it sound like a "beep with a harmonic". Give the upper partial its own envelope with half the
  decay time.
- FM bell (Chowning): carrier : modulator = 1 : 1.4 (inharmonic), index starts at 5-8 and decays to 0 over ~1 s,
  amplitude decays over 2-3 s. Soft versions use an index of 1-2.
- The attack matters most. Attack of 5-10 ms plus a 3-8 ms noise or high-partial burst reads as "struck". The current
  attack (tau 0.06 s, so ~180 ms to full) is a swell, which is a pad, not a bell. Use tau 0.003-0.008 s for a struck
  glass and keep the long swell for the "soft" variant.
- Detune the partials by a few cents and pan them slightly differently, so a chime blooms.

**Wall "thud" [prior].** A sine at 90-110 Hz is inaudible on the speakers, so make the thud audible through its
overtones: a 160-220 Hz sine (or triangle) with a pitch drop (start 1.4x, glide to 1x over 60-80 ms), gain
attack 3 ms, decay tau 60-90 ms, plus 20-30 ms of lowpassed noise at 400-800 Hz at ~30% level. Total length 250 ms,
peak 0.15. It reads as a felt "pat", not a boom.

**Paper / ink sound [prior].** Bandpassed noise: white noise through a bandpass at 2.5-4 kHz (Q 0.8), amplitude shaped
with 3-6 random micro-bursts over 120-250 ms (each 8-20 ms), and a low 700 Hz bandpass layer at half level for the
"pressing" feel. Peak 0.05-0.08, because noise at 3 kHz is the loudest thing on a small speaker. Highpass at 800 Hz
and lowpass at 6 kHz. For ink, add a 120 ms downward lowpass sweep (4 kHz to 1.2 kHz).

**How long before it annoys, and keeping it fresh [prior and practice].**
- Loops under ~30 s of constant texture start to be heard as "a loop" within a minute or two. Brian Eno's *Music for
  Airports* uses tape loops of incommensurate lengths (e.g. 17.8, 19.4, 20.9...), so the full pattern repeats only
  after hours. The code already uses 23/31/47 s LFOs on the drone: lcm(23,31,47) = 33,511 s (~9.3 h), which is good.
- Constant dense drones tire the ear (adaptation) after a few minutes; the cure is *change in level and
  density*, not variety of timbre: let the piece go quiet (drone down 6-10 dB for 20-40 s), and leave silence between
  events. The 4 s minimum chime gap should rise to a 10-25 s average in free play, and chimes should be rare, tied to events.
- Slow harmonic moves every 90-180 s (as built, `nextShift`) are about right; the next move should avoid repeating the
  last one (currently `root === 1 ? random : 1` returns to 1 after every shift: a 2-chord piece). Add a third
  centre (e.g. 4/3 or 5/4) and a random walk over centres, never the same twice running.
- Fade-in over 20-60 s of everything high (the upper partials) with the lowpass, as in "wake up slowly". Per-session
  seed: choose the shift order and LFO phases with the seeded random at start.
- A sane listening target: nothing that demands attention for 30 minutes. Level changes below 3 dB per 10 s, no new
  sound class more than once per minute.

## 3. Review of `audio.ts`: risks and changes (priority order)

| # | Risk | Where | Change |
|---|---|---|---|
| 3.1 | Filter cutoff goes to <= 0 Hz and mutes the piece at kata. Also keeps energy below speaker range | `cutoff()` l.119 | `Math.min(5000, 900 * 2 ** (bright*1.2 + 1.3*anaV))`, i.e. 900 Hz at neutral, ~370 Hz at kata=-1, ~2.2 kHz at ana=+1 (check that the floor ~370 Hz still passes the 2nd-5th harmonics; raise the base to 1200 if it is too dark). Also clamp with `Math.max(300, ...)`. |
| 3.2 | Drone and voices sit below the speaker range | l.8, 88-95, 97-109 | Move the voice bases up one octave (VOICE_RATIOS [4,6,8,10] gives 294/440/587/734 Hz, with a pure 4:6:8:10 harmonic series), keep D2 at 0.02 as a headphone sub, add harmonics 2-5 of D2 to the drone (73 x 2,3,4,5) with gains 0.5, 0.35, 0.25, 0.15, and gain-compensate the voices by ~+3 dB. |
| 3.3 | No true limiter; no highpass | l.62-64 | Chain `master -> hp(80 Hz, Q 0.7) -> comp (as built) -> limiter (thr -3, knee 0, ratio 20, atk 0.003, rel 0.1) -> destination`. |
| 3.4 | `ana()`, `axis()` and `retune()` are called every frame and add automation events every frame | l.148-163 (called from every plate's update) | Skip when the value changed by < 0.002 (or < 0.05 cents), and use `cancelAndHoldAtTime`/`cancelScheduledValues(t)` before `setTargetAtTime`. Or do the smoothing in JS and set `.value` at ~30 Hz. Beyond saving CPU on battery, this prevents the event list from growing during long sessions. |
| 3.5 | Chime is a swell (tau 0.06 s attack), one envelope for both partials, one pitch for ~5 s tails | l.166-184 | Attack tau 0.004 (soft: 0.015), partial 2 with half decay (tau 0.45 vs 0.9), add a third partial 5.4 at 0.08 and decay tau 0.25, per-partial cents offset (0, +4, -3), clamp to 3.5 kHz, `stop(now+6)`. Chime peak 0.09 could rise to 0.12 since the speakers lose the lows anyway. |
| 3.6 | Beating has no partner for y and w voices | VOICE_RATIOS | With the ratios [4,6,8,10] x D2 as 4:6:8:10, add a tiny quiet sine reference (the "ground") at each voice's pure pitch (gain 0.15 of the voice) so that any detune beats against it. Voice 1 at 220 and 3 at 367 currently have no partner at all [calc], and so are inaudible as "misalignment". |
| 3.7 | Resume handling | `start()` l.48-54 | Resume is tried once. Add `ctx.addEventListener('statechange')`, and retry `resume()` on every input until `state==='running'`. Also create the context with `{ latencyHint: 'playback' }`: a bigger buffer, so fewer underruns while WebGL renders on the same handheld (the default is `'interactive'`). |
| 3.8 | Shimmer is not "high" (587 and 881 Hz) and bypasses the filter | l.112-116 | Move to D2*8*2 = 1175 Hz and 1762 Hz, with gain 0.012 raised to ~0.02, as the speakers are good at it. |
| 3.9 | Root changes always return to 1 | l.210 | A random walk over [1, 9/8, 3/4, 4/3, 5/4], never repeating. |
| 3.10 | Voice gain 0.07*level is small compared to the drone and has no effect below 150 Hz | l.124 | See 3.2: rebalance to voices 0.09, drone 0.12 and measure. |
| 3.11 | No sounds for the wall "thud" or the paper/ink print (`chime` is used for prints, `p4-unfolding.ts:195`) | new | Add `thud(intensity)` and `paper()` per section 2; rate-limit to 1 per 150 ms. |
| 3.12 | `mute()`/background | l.195-199 | Also `ctx.suspend()` on `visibilitychange` hidden, to save battery when Steam's overlay is open; resume with a 0.3 s fade. |

Clicks: I found none likely in the as-built code. Every gain starts at 0 and moves by `setTargetAtTime`. The
`lfo -> g.gain` modulation is additive on 0.6/0.3 with ±0.18, so it never goes negative. The `chime` oscillators
stop at ~-67 dB, which is inaudible. The master fade-in has tau 0.53 s, fine. The only potential click is a retune
during `ana()` on the w voice (tau 0.4 s), which is a smooth glide.

## 4. Mapping geometry to sound for learning (sonification) [prior, general literature]

- **Pitch** is the best single channel for a *scalar* (Walker 2002; Nees and Walker's reviews: pitch is the most
  accurate "magnitude estimation" mapping, positive polarity (higher = more) is preferred for most variables).
  For w position, a *small* pitch bend of a drone voice (as built: up to a pure fifth) is tracked well by relative
  pitch listening, but the absolute value is not remembered. Use scale degrees, not continuous glides, for "which cell".
- **Brightness** (filter cutoff, spectral centroid) is read intuitively as "near/far, open/closed", and is hard to
  judge as a number. Good for a hidden *direction* ("towards ana opens") and bad for precision. On small speakers,
  brightness is the most audible dimension, as the lows are lost, so it deserves the main role. The current mapping
  does this, but see 3.1.
- **Pan** is precise (a few degrees) with headphones, but weak on a handheld 15-20 cm speaker pair, where the stereo
  base is tiny. Use it as a *secondary* redundant cue only (as built, ±0.6 for w). It is reliably heard as left/right,
  so "ana right, kata left" is learnable, but do not rely on it.
- **Beating / roughness** is an excellent "distance from alignment" signal (zero beat = exact), because the ear is
  extremely sensitive to a mistuning of 1-6 cents *when both partials are clear*. It is a null-seeking cue, which
  people find satisfying: "make it still". Pitfall: beating doesn't tell you the direction (sign) of the error,
  so use it for "how far", and pair it with a second cue for "which way".
- **Fatigue and pitfalls.**
  - A continuous sound mapped to a continuous variable is more tiring than event-based sound. Let the sound sleep when the
    variable is not changing (fade the beating voices down after ~3 s of no input), and let the player's action
    wake it, as with a "listening" instrument.
  - Don't map two variables to the same dimension (e.g. pitch for both w position and rotation). Position gets
    brightness plus pan, rotation gets beating, which is orthogonal.
  - Redundancy with vision (the "visual twin" in the design) helps learning, but audio must stay *optional*:
    all cues must work with the sound off.
  - Sudden mappings (an abrupt change when a wall is touched) feel like errors; use a thud event for the
    discrete event and a smooth map for the continuous variable.
  - Learning needs a stable mapping: never re-key the root while the player is tracking w (the 90-180 s shifts change
    the *absolute* pitch of the w voice, but the interval is preserved, which is OK as the w mapping is relative to the root; keep the shift transitions
    long, tau 3 s, as built).
  - Polarity: ana = brighter/higher/right. Keep it everywhere.
  Sonification-for-learning literature to look up if more depth is wanted: Walker and Nees, "Theory of
  Sonification" (Sonification Handbook, ch. 2); Hermann and Hunt on model-based sonification; Neuhoff (2004) on
  interaction of pitch and loudness. I did not fetch these, so treat them as pointers.

## 5. Haptics and autoplay

### 5.1 Gamepad haptics through Steam Input in Chrome on Linux

- API: `gamepad.vibrationActuator.playEffect('dual-rumble', {startDelay, duration, weakMagnitude, strongMagnitude})`;
  magnitudes 0..1. Chrome 68+ [src: caniuse, web.dev]. `'trigger-rumble'` (leftTrigger/rightTrigger) was added later
  in Chromium for Xbox controllers on Windows [src: blink-dev intent to prototype]; I know of no Linux path for it, and
  Steam's virtual Xbox 360 pad has no impulse triggers. **Use only `dual-rumble`.** `reset()` cancels.
- Chromium on Linux reads gamepads through udev/evdev/hidraw, and implements dual-rumble via the kernel's
  force-feedback (`FF_RUMBLE`) [prior; I could not confirm the Linux haptics source online]. Steam's virtual Xbox
  360 pad is a uinput device that does advertise FF_RUMBLE [prior]. Steam forwards rumble to the real device and
  applies its own "haptics strength" setting. So the chain should work.
- Evidence it can work in a browser with Steam hardware: a web app was reported driving the new Steam Controller's rumble
  motors [src: Tom's Hardware]. A troubleshooting guide says to check Steam Input on/off per game, with a browser
  vibration test to isolate [src]. Reports of Chrome haptics failing exist for Bluetooth pads on other platforms
  [src: itch.io thread, snippet only].
- The launcher already passes `--filesystem=/run/udev:ro` to the Flatpak, which is what Chrome needs to enumerate
  pads. **Whether rumble reaches the Legion Go 2's own motors from Flatpak Chrome is [unverified]; the hardware path
  (Lenovo HID, InputPlumber, Steam) is not documented anywhere I found.** The Go 2 controllers do have rumble motors
  (listed in reviews as "rumble"), and Steam Input drives them for native games.
- Verdict: **probably works, but not proven. Build it as a progressive enhancement that is off by default until
  tested on Set.** Test with a 20-line page: `for each getGamepads(): console.log(g.id, g.vibrationActuator?.effects)`
  then `playEffect('dual-rumble', {duration: 300, strongMagnitude: 1, weakMagnitude: 1})` after a button press. Do
  the test through the real shortcut (Steam Input on, Gamepad template), via `ANA_KATA_DEBUG=9222`.

**Parameters (starting values; hardware dependent) [prior].** The strong motor is the large low-frequency
one, the weak the small high-frequency one. ERM motors have a spin-up of about 20-40 ms, so effects under ~25 ms are
barely felt. Keep magnitudes low: battery, and the handheld is held against the body, so a magnitude 0.3 is already
strong.
- Wall thud: `{duration: 90, strongMagnitude: 0.35, weakMagnitude: 0.08}`. Optionally follow with 120 ms at 0.12 strong
  for a "decay" (a second call after 90 ms; a new `playEffect` preempts the old one).
- Quarter-turn tick: `{duration: 30, strongMagnitude: 0, weakMagnitude: 0.45}`. If you can't feel it, go to 40 ms.
- Gentle swell: playEffect cannot ramp inside one effect. Chain 6 effects of 70 ms each (`weakMagnitude` 0.04, 0.08,
  0.12, 0.16, 0.2, 0.14), each started from a timer, or a single 400 ms constant `{strongMagnitude: 0.12, weakMagnitude: 0.05}`.
  Skip the swell if the thud and tick feel the same.
- Rate-limit: no more than one effect per 120 ms, and never during a continuous effect.

**Feature detection and failing silently.**
```js
const act = (pads) => { for (const g of pads) if (g?.vibrationActuator?.playEffect) return g.vibrationActuator; };
function rumble(p) {
  try {
    const a = act(navigator.getGamepads());
    if (!a || (a.effects && !a.effects.includes('dual-rumble'))) return;
    a.playEffect('dual-rumble', { startDelay: 0, ...p })?.catch(() => {});   // promise: 'complete' | 'preempted' | 'invalid-parameter' | 'not-allowed'
  } catch { /* never throw into the render loop */ }
}
```
Count rejections and turn haptics off after ~3 in a row. Gate on a user setting and on `document.visibilityState === 'visible'`.

### 5.2 Autoplay and gamepad gestures

- Chrome's policy (Chrome 71+): an `AudioContext` stays suspended until the user has interacted with the page, and it
  then resumes when a source node's `start()` is called, or on an explicit `resume()` [src: Chrome blog]. The blog's
  compatibility snippet lists click/keydown/pointerup/touchend and so on, **and does not mention gamepads**.
- Does a gamepad button count? **Probably yes in current Chromium, with caveats.** Chromium calls
  `LocalFrame::NotifyUserActivation` from `NavigatorGamepad::Gamepads()` when a qualifying button or axis transition is
  detected on a visible page [src: a 2026 W3C gamepad spec PR, via search summary]. The older design is also
  described as "`getGamepads()` call with at least one button pushed more than 50%" counting as a gesture [src:
  WebKit bug 217675, citing Chromium bug 381596 c13]; thresholds quoted elsewhere (0.5 axes, 75% buttons) differ,
  and I did not verify the current source. A Construct forum thread reports that gamepad input did *not* unlock audio
  in its engine [src; anecdotal, older, and may reflect polling the pad without calling `getGamepads()`].
  Consequences: (a) the activation fires inside `getGamepads()`, so the game must poll it (the engine does every frame);
  (b) only a real button/axis transition counts, not mere connection; (c) the activation is sticky, so a later
  `resume()` succeeds even if it is not in the same task.
- Workarounds if a gamepad press does not unlock it: (1) the flag **`--autoplay-policy=no-user-gesture-required`**,
  already in `steamos/ana-kata.sh:78`, which removes the problem for the kiosk shortcut; (2) the touchscreen or a
  Steam Input mouse click also unlocks; (3) retry `resume()` on each input and on `statechange` (3.7); (4) show a
  "press any button" line while `ctx.state !== 'running'`. The remaining risk is a build of the launcher without
  the flag, e.g. running the dist in a normal Chrome, where the first gamepad press may or may not work.

## Sources

- Chrome autoplay and Web Audio: https://developer.chrome.com/blog/web-audio-autoplay
- WebKit bug on gamepad user gestures (Chrome behaviour quoted): https://bugs.webkit.org/show_bug.cgi?id=217675
- Chromium gamepad user gesture code (old tag): https://chromium.googlesource.com/chromium/src/+/69.0.3497.67/device/gamepad/gamepad_user_gesture.cc
- Chromium user activation consistency: https://developer.chrome.com/blog/user-activation
- Construct forum, gamepad does not unlock audio: https://www.construct.net/en/forum/construct-3/general-discussion-7/gamepad-input-not-unlock-audio-187396
- Gamepad haptics support: https://caniuse.com/mdn-api_gamepadhapticactuator_playeffect and https://developer.mozilla.org/docs/Web/API/Gamepad/vibrationActuator
- web.dev gamepad guide: https://web.dev/gamepad
- Trigger-rumble intent: https://groups.google.com/a/chromium.org/g/blink-dev/c/ncvmDRl0AzM/m/z4v34arEAQAJ
- Web app driving Steam Controller rumble: https://tomshardware.com/peripherals/controllers-gamepads/web-app-drives-valves-new-steam-controller-across-the-floor-using-its-rumble-motors
- Steam Deck speaker forum thread: https://steamcommunity.com/app/1675200/discussions/0/4330853446696696827
- Legion Go speaker overview: https://evezone.evetech.co.za/deep-dives/legion-go-audio-quality-headphones-vs-speakers
- Steam Deck Chrome and Steam Input mode: https://www.gamingonlinux.com/2022/03/chrome-on-steam-deck-now-supports-the-deck-controller-with-geforce-now-working/page=1/
- Rtings low-frequency extension method: https://www.rtings.com/speaker/tests/sound/frequency-response-accuracy
