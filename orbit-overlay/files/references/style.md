# Orbit style guide

Two formats: **Shorts 9:16** (1080×1920, 30–55 s, Zack D. Films-style motion, most of this file) and **long videos 16:9**
(1920×1080, 8–12 min, see "Long videos" at the end). `channels.md` says what each reference channel contributes.

## Shorts (9:16, Zack D. Films-style motion)

Orbit makes vertical Shorts (1080×1920) that look and move like a Zack D. Films explainer: one chunky, expressive
character ("YOU", the astronaut) dropped into a deadly place, a camera that never stops moving, a punch-in on every
shock, an x-ray of your body at the moment it gets hurt, and big word-by-word captions. Read this before planning.

## Two looks, one scene file
| | **2D** (default) | **3D** (`"render": "3d"` in the scene) |
|---|---|---|
| What it is | Flat-shaded cartoon drawn in code, soft 3D shading, glow and depth blur | Real 3D (three.js): NASA's EVA spacesuit as YOU (rigged, gold visor), EVA-photo lighting, real-map planets with clouds and ocean glint, a golden-hour city, depth of field, bloom, a framing guard that keeps YOU in frame |
| Speed | Fast: a 45 s Short renders in about 4 minutes | Slow without a graphics card: about 1.8–2 s a frame (a 40 s Short at 30 fps is 35–45 min; render in 5 s parts). Fast on a computer with a GPU |
| Use it for | Daily Shorts, quick turnarounds, anything with lots of props | Hero Shorts, when the user asks for 3D or "more real", topics where depth sells it (falling into clouds, standing on a surface) |
The scene JSON is the same. All overlays (captions, stamps, counters, props) are 2D on top in both looks. Only world
elements (planet, sun, blackhole, astronaut, descent, surface, probe, rocket, airship, station (auto-upgrade 2026-12-29)) change between 2D and 3D.

## The look
- Deep space: near-black navy with a faint purple/teal nebula, three layers of stars, floating dust in front of the lens
  (out of focus), film grain, a vignette, a light teal-to-warm grade and a soft glow on bright things.
- Places get their own palette (Venus: amber and rust; Mars: rust and butterscotch; the Moon: grey on black).
- Shot list like a film: plan each shot's `cam.shot` before building. A good Short runs something like close → horizon →
  crash → track (clouds) → high (ground) → low → tilt-up → push (hardware) → flyby → close (loop). Never two shots of the same
  backdrop in the same framing back to back; a planet seen five times must be seen five different ways.
- Cinematic (realistic look): shoot it like a film, not a slideshow. Lens flares and light rays from the bright light in a
  shot, out-of-focus dust in front of the lens on the ground and in clouds, a hand-held sway, and a rack focus (`cam.focus`)
  where a line moves the eye from a near thing to the subject. Hardware (`airship`, `probe`, `rocket`) is shaded metal and
  fabric with a hot rim from the planet below. Use `trans: "leak"` for a mood change or the twist. Sound: a low swell builds
  into every reveal and a sub-drop lands under it (sound.py's cinematic layer, on by default).
- The only loud colours on screen: yellow `#FFC93C` (highlight, the spoken caption word), red `#FF3B30` (danger), green (safe).
- Text: Anton for captions, big words, stamps and numbers; Inter for labels.

## The character: YOU (only where you are, since 23 Dec 2026)
The realistic astronaut is the viewer, the person things happen to. He appears only when the story puts the viewer somewhere (on the planet, in the vacuum, in the ship), the scene opts in with `"character": true`, and he is always inside the place. Stories told from outside (an asteroid hitting Earth, a launch, sizes, news) have no character. Cut from his reaction to the `macro` close-up of what happens inside him. Give it a feeling in every shot, the way Zack D. Films characters react:
- `mood`: calm (hook), happy (before the twist hits, or the twist), shock (the reveal), scared (the danger arriving), dead (the verdict, X eyes).
- `pose`: float (default), panic (arms flailing), wave, reach, tumble (falling).
- `xrayAt` + `organ`: switch the suit to x-ray at the moment the narration says what happens inside you (lungs, heart, brain, blood). This is the signature shot of the format: use it once or twice per Short.
- Size it big. Shorts are watched on phones: the astronaut is usually 300–700 units tall, not a speck. Use a tiny astronaut only for scale shots (the hook, "you vs the planet").

## Motion (what makes it feel like Zack D. Films)
1. **The camera never stops.** Every shot has a slow push (`zoomFrom` 1.0 → `zoomTo` 1.08–1.18) and the engine adds a handheld drift and a slight roll on top. In 3D it also orbits a few degrees so you see round things turn.
2. **Punch in on every shock.** Each `stamp` and `big` gets an automatic 7 % punch-in (`cam.punch` adds more at any word, `cam.autoPunch: false` turns it off).
3. **Cut on the line, hold inside it.** Shorts: a new shot every 2–6 s (one per sentence or idea), and something new appears every 1–2 s inside it.
4. **Cuts punch through** (`trans: "zoom"`, the default in 9:16): the old shot rushes at the camera and the new one settles in. Use `fade` only for the calm twist and the loop; `flash` for a big reveal.
5. **Depth.** Put the planet a little behind (`z: 0.8`) and YOU in front; far things move less and go soft. Dust drifts in front of the lens.
6. **Numbers count on the word.** A counter, timer or thermometer finishes exactly as the narrator says the number.

## Captions
- Word-by-word captions come from the voiceover's word times (`"captions": "words.json"`): 1–3 words at a time,
  uppercase Anton, white with a thick black outline, the spoken word yellow and a little bigger. They sit at 70 % height.
- They hide automatically during a chapter card or a `caption`, so the screen never has two captions.
- Keep labels, pills and props out of the caption band (y 0.62–0.78) and keep the top 6 % and bottom 12 % clear for
  the YouTube interface.

## The story grammar of a Short (30–55 s)
1. **Hook (0–3 s):** the planet with the tiny astronaut and the red YOU arrow, a yellow question at the top ("what kills you first on venus?"). The first frame must already be interesting.
2. **The flip (3–6 s):** "It looks calm. It isn't." with a stamp. Then the question, big and yellow, astronaut in shock.
3. **Killers, in the order you'd meet them, each worse than the last** (2–3 of them, 6–8 s each): `chapter` card → the place (descent, surface) → YOU reacting → one number turned into an object (depth bar, thermometer, timer, melting lead) → a stamp on the strongest word. One killer gets the x-ray.
4. **Proof (optional, 2 s):** one real NASA image (`evidence`) when the narration says "we know because".
5. **True story (5–7 s):** a real mission with a `tag` (name · date · place) and a `timer` or `probe`.
6. **Twist (5–6 s):** the calm reversal, crossfade, a brighter palette, a green stamp.
7. **Loop:** the last line leads straight back into the first line over the first frame (same planet, same astronaut), so the Short replays seamlessly. Set `"loop": true` so the video doesn't fade to black.

## Titles that fit
- What Would Kill You First On Venus / Mars / Jupiter / the Moon / Titan / Io?
- What Would Kill You First Inside A Black Hole / On The Sun / Near A Neutron Star?
- How Long Would You Survive On ___? (use `timer`)
- Thumbnail frame: the tiny YOU astronaut against the huge planet, 2–3 Anton words (white + red), a red arrow. No NASA logo.


## Cosmic scale and animated explanations (use in every video)
Retention comes from two things: the viewer *feels* the size, and *sees* why it works. Read `scale-and-explain.md`.
- Put one **scale object** in every video: a `zoom10` climb, a `lightbeam`, a `logscale` ruler, a `galaxy` pin, or a `lineup`/`fit` with YOU for scale.
- Put one **moving mechanism** behind every "why": `orbit` with arrows, `gravwell`, `cutaway`, `chain`. Never explain a mechanism over a still.
- Use `callout` to dim the shot and point at the part the narration is about.
- Each step up in scale must be bigger than the last; end on the biggest, or loop to tiny YOU.

## Long videos (16:9)
- `"width": 1920, "height": 1080`. Design units are 1920×1080; overlay text is drawn at its normal size; cuts default to `whip`.
- Pace like Astrum / Kosmo / Kurzgesagt, not like a Short: hold each stage 8–15 s and build inside it; chapters are stops on a journey.
- Word captions are optional in long videos (`captionSize: 64`, or `"look": {"captions": false}`); use `label` for on-screen words.
- Use `endcard` at the end (thanks + comment question + WATCH NEXT box), not a loop.
- 2D is the practical look for long videos (a 10-minute video is roughly an hour to render). 3D long videos need a computer with a graphics card.

## Editing lessons from a 7.5M-view explainer (apply these)
1. **Hold the stage, build inside it.** About 40 hard cuts in 10 minutes; a shot usually lasts 8–15 s. Keep one scene up (a planet, a cloud deck, the ground) and add things to it one at a time: a ruler, then a label, then a comparison object, then a stamp. Cut only when the place or the idea changes. When writing scene JSON, prefer fewer, longer shots with several timed elements.
2. **Every joke gets its own gag visual.** The joke line is illustrated literally with a prop: a `receipt`, a `doc` with a stamp, a `loading` bar plus a CANCEL stamp, a `stick` figure, the `eyes` room, `meters`, or a planet in a silly costume. Never let a joke play over a plain shot.
3. **YOU appears throughout, not only in the hook.** Use the astronaut or a `stick` figure for "you'd struggle to…" lines (`xray` for your body). Pay off the hook's planted mystery with `scan` or a red label on YOU.
4. **Numbers become objects.** Use `lineup`, `fit`, `icons`, `pie`, `balance`, `depth`, or a `label` next to a thing of known size. A number never appears alone.
5. **Quiet text.** Use `label` (small, bold, uppercase, one at a time, red underline for the key one) for most on-screen words. Save `caption`/`big` for 3–5 key moments.
6. **Props carry history.** A `tag` with name · date · place on every historical scene ("VENERA 13 · MARCH 1982 · VENUS"), plus a `doc` for agreements, bans and reports.
7. **On-screen honesty.** Label uncertain claims ("THEORY (1980s)", "ONE WIDELY CITED ESTIMATE") and stamp the unproven ones ("NEVER PROVEN").
8. **Split screens for comparisons** (`panels`): Earth vs Venus, you vs the planet, three dangers side by side.
9. **The survival game is the `options` list:** each option lights up, gets knocked down by a fact and a gag, and is struck through; then the red verdict.
10. **A little real footage at the proof moments only:** 3–6 short NASA `clip`s or `evidence` images per video, each with a tag and a credit.
11. **Mirror the opening at the end:** the last shot repeats the first frame (same planet, same astronaut pose), then an `endcard`.
