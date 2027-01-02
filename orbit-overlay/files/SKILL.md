---
name: "orbit-space-videos"
description: "Makes faceless space videos: vertical YouTube Shorts (9:16) and long videos (16:9, 8-12 min) in the \"What Would Kill You First On ___\" format, with Zack D. Films-style animation (expressive astronaut YOU with an x-ray body, constant camera motion, word-by-word captions, 2D or 3D). Also builds cosmic-scale videos (powers-of-ten zoom-outs, how big / how far, light-travel time, a \"you are here\" galaxy pin) and animated explainers (orbits, gravity wells, planet layers, cause-and-effect chains) that keep viewers watching. Researches 10 topic ideas, fact-checks the script, makes a free voiceover, adds real NASA images, scores calm music and renders the MP4. Use for any space, planet, moon, star or black hole Short or long video, \"space short\", \"Orbit\", \"what would kill you first on\", \"how big is\", \"how far is\", \"zoom out\", gravity or how-it-works space explainers, or a Zack D. Films-, Kurzgesagt- or Astrum-style space video."
---

# Orbit: space Shorts and long videos

Orbit turns a space topic into a narrated **9:16 Short** (1080×1920, 30–42 s) or a **16:9 long video** (1920×1080,
8–12 min). Every picture is drawn in code (planets,
the astronaut, clouds, ground, gauges, captions), so there is no stock footage to license. Real NASA images can be
dropped in as proof shots.

**Scale and explanation (added).** Every video should make the viewer *feel* the size and *see* why it works. Orbit has
elements for both: a powers-of-ten zoom (`zoom10`), light-travel clock (`lightbeam`), log ruler (`logscale`), `galaxy` with a
"YOU ARE HERE" pin and `scalebar` for scale; `orbit` (speed and gravity arrows), `gravwell`, `cutaway`, `chain` and `callout` for
animated explanations. **Read `references/scale-and-explain.md` when planning any video, and always for size, distance,
gravity or "how does it work" topics.**

**The format.** The viewer is a chunky little astronaut, marked with a red "YOU" arrow, with a face that reacts. They
drop into a deadly place and the dangers arrive in order, each worse than the last: a chapter card, YOU reacting, a
number turned into an object, an x-ray of YOUR body when it gets hurt, a stamp. Then a true story, a twist, and a last
line that loops back into the first. Titles use "What Would Kill You First On ___?".

**Formats.** Shorts follow `references/script.md` and the Zack D. Films motion rules in `references/style.md`. Long
videos follow `references/script_long.md` and the long-video section of `style.md` (hold the stage 8–15 s, chapters as
stops on a journey, more NASA proof, an endcard). `references/channels.md` has the reference channels' techniques and a
recipe for each format: **read it when planning any video.**

**Two looks, same scene file** (details in `references/style.md`):
- **2D** (default): fast, about 4 minutes to render a 45 s Short. Soft-shaded cartoon, glow, depth blur, dust.
- **3D** (add `"render": "3d"` to the scene): real 3D with three.js. Since 17 Dec 2026 YOU is NASA's own EVA spacesuit model
  (rigged in code, every pose works), lit like an EVA photo (hard Sun, earthshine, a gold visor that reflects the shot), Earth
  with a moving cloud deck and ocean glint, and a golden-hour `city` that a blast can flatten. About 1.8–2 s per frame on a
  computer without a graphics card (35–45 min for a 40 s Short at 30 fps), much faster with one. A framing guard keeps YOU in
  frame and planets on screen automatically (see "3D notes" below).
  **Photoreal 3D (25 Dec 2026):** planets light themselves from the shot's Sun (soft day/night line, black night side, limb
  darkening, a thin warm band at the terminator, sun glint on Earth's oceans, an atmosphere that glows on the sunlit limb and
  blazes when the Sun is behind it, drifting cloud decks on Earth and Venus, banded flow on gas giants, airless worlds with no
  glow); `asteroid` is a real cratered 3D rock that tumbles, heats on its leading face and streams plasma; `surface` is a noise
  terrain with far ridged mountains, rock grain, slab cracks, real half-buried boulders, a sky dome with the Sun (black sky on
  the Moon) and exponential haze, lit low from behind so rocks are rim-lit and shadows run toward the lens; `descent` decks are
  lit, self-shadowed cloud; the lander is a Venera silhouette (crush ring, pressure sphere with camera ports, drag disc, helical
  antenna), the airship an aerobot with fins, solar panels and turning props, the rocket a lathed launcher with an engine bell
  and a white-hot plume with Mach diamonds. The Sun, the sky's Sun disc, engine plumes and burning rocks now feed the lens pass
  (light rays, anamorphic flares) in 3D too, and any world element without a 3D model (`strike`, `reentry`, `impact`, `beam`,
  `particles`, `macro`) is drawn in 2D over the 3D frame instead of vanishing. `"look3d": "classic"` (scene or element)
  restores the Dec 17 builders.
- **Mixed** (`"render": "mixed"`, 27 Dec 2026): one video, two looks. Shots with `"r3d": true` render in photoreal 3D, every
  other shot in 2D, cut together frame-exactly. Use it for long videos on a machine without a graphics card: 3D on the hero
  shots (planets, ground, cloud dives, spacecraft, asteroids, about 60-90 s in all), 2D for explainers, numbers, real photos,
  chapter cards and the end card. Overlays (captions, explainers, labels, stamps) draw the same in both. Mixed scenes run at
  30 fps; full 3D defaults to 24.
- **Rendering 3D in the cloud:** always `python3 scripts/render_parts.py scene.json renders/out.mp4 --audio mix.wav` instead of
  `render.mjs` for a 3D or mixed scene. It renders one part per CPU core at once (cuts balanced so each part gets the same
  share of 3D frames), joins them without re-encoding and adds the audio: about half the time. Rough cloud times with it:
  a 30-35 s 3D Short at 24 fps ~20-25 min; 90 s of 3D shots inside a 9-minute mixed long video ~60-80 min in all.
  Check 3D stills first (`render.mjs --stills`), since a full 3D render is expensive to redo.

Folder map:
- `engine/`: the 2D renderer (`engine.js`), the 3D layer (`gl3d.js` + `vendor/` three.js, MIT, with its glTF loader) and its page. `engine/vendor/Astronaut.glb` + `suit_albedo.png`: NASA's EVA suit model (NASA 3D Resources, public domain; Draco removed, NASA insignia painted out of the texture). Fonts in `assets/fonts` (Anton, Inter, OFL).
- `scripts/render.mjs`: scene JSON → MP4 (or stills for checking). `scripts/voice.py`: free offline voiceover (Kokoro).
  `scripts/timestamps.py`: word timings (Whisper). `scripts/sync.py`: locks the picture to the voice (script + word timings → `lines.json`, one entry per spoken line; also the `Sync` helper every build script uses). `scripts/music.py`: a new cinematic score for each video.
  `scripts/sound.py`: voice + music + sound effects, mixed (calm by default). `scripts/nasa.py`: NASA image search and download.
  `scripts/qa.py`: the quality gate (plan + finished MP4 → PASS/FAIL report and a contact sheet; `--platform youtube|tiktok|reels|universal` picks the safe zone). Run it before every delivery or upload.
  `scripts/textures.py`: real planet maps + Milky Way into `assets/maps/` (run once by setup). `scripts/thumbnail.py`: three 1280×720 thumbnails.
  `scripts/live.py`: today's numbers from NASA JPL (probe distances, asteroid passes) for "right now" hooks, plus `jwst` (newest Webb science images in NASA's library) and `apod` (Astronomy Picture of the Day, using the channel's key in `nasa_key.txt`; never copy that file into the public GitHub repo).
  `scripts/scriptmark.py`: the narration markup (`[pause 0.4]`, `{shown|spoken}`) used by voice.py, align_estimate.py and sync.py.
  `scripts/hook_ab.py`: 2–3 versions of a finished video with different opening hooks, spliced onto one rendered body.
  `scripts/dub.py`: dubs a finished video into es / pt / hi / fr / it (your translation, a new voice, re-timed picture, translated text).
  `scripts/long_to_short.py`: re-lays a stretch of a long video as a 9:16 Short. `scripts/series.py`: series episode numbers.
  `scripts/learnings.py`: the channel's log of what worked; writes `~/Orbit/learnings.md`, read before every video.
- `references/style.md`: the look, YOU's moods and poses, the motion rules, the Short's story grammar. **Read before planning.**
- `references/script.md` (Shorts) / `references/script_long.md` (long videos): the script formulas. **Read the right one before writing.**
- `references/channels.md`: what to borrow from each reference channel, and the recipe for each format.
- `references/elements.md`: every element and field. **Read before writing scene JSON.**
- `references/scale-and-explain.md`: cosmic-scale rules, the scale ladder, the explain loop, a retention checklist, and which element explains which idea. **Read before planning.**
- `examples/build_venus_short.py` + `venus_short_*`: a complete 43 s Short built line by line with `Sync` (the pattern to copy). `examples/build_venus_long.py` + `venus_long.json` + `venus_long_script.txt`: a 16:9 long-form example (2 min 18 s), and `props_long.json` (gag props). `examples/scale_explain_demo.json`: one scene using every scale and explainer element (renders without a voice). `examples/build_zoom_short.py` + `zoom_short_script.txt` + `zoom_short_words.json` + `zoom_short_sources.md`: a complete 50 s scale Short ("Zoom Out From You To Everything"): one `zoom10` per step so each zoom lands on its word, `from`/`to` to pick the step, `trans: "fade"` to keep it continuous, and a cut inside a line with `S.cut_at`. Copy their patterns. (`build_venus_long.py` still uses fixed times from an old voice; for a new long video use the `Sync` pattern instead.)

## Space Live (@spacelive1) house rules
- **Realistic look (set 10 Dec 2026):** everything renders photoreal by default (real maps lit like photographs, film finish;
  the astronaut, when a scene opts in, is a realistic suit with a gold visor). Never set `"style": "cartoon"` for the channel.
- **Zack D. Films pace and close-ups (set 17 Dec 2026):** cut to a new angle every ~1.5 s (`cam.cuts: "auto"` or a list
  landing on key words; QA fails any angle held over 3.5 s), and show what happens to YOU as a `macro` close-up inside the
  body: skin burning or eaten by acid, blood boiling or bubbling, lungs crushed, bones thinning. Every killer gets its
  WHAT → HOW → `macro` beat. The `body` hologram is for the whole-body view; `macro` is the money shot.
- **Variety: never the same picture twice (set 12 Dec 2026):** give every shot a `cam.shot` (wide, medium, close, profile,
  horizon, looming, extreme, dutch, push, reveal, crash, flyby, orbit; on the ground eye, low, high, tilt-up, tilt-down, track)
  and change it every shot: the same backdrop in the same framing twice in a row fails QA, and so does a framing used 4+ times.
  A Short uses 5+ different shots, a long video 8+. Show things happening in the world (`impact`, `beam`, `particles` glass/snow,
  `frost`, a planet's `phaseTo` day/night sweep, the `body` effects, `descent`, hardware) more than info panels; QA warns when
  panels outnumber them. Switch backdrops too: space → clouds → ground → photo → hardware, not one planet behind everything.
- **Explain with cosmic maps (set 17 Dec 2026):** every video gets at least one map or scale explainer that shows WHERE and
  HOW MUCH, animated on its words: `mapview` (a real flat map of Earth, any planet, or the whole sky: latitude bands, a value
  profile such as spin speed by latitude, pins, paths, wind/current flow, a night sweep, scrolling to show spin), or `orbitmap`,
  `galaxy` with a pin, `zoom10`. Put it on the line that says where something happens or how it changes from place to place.
- **3D notes (set 17 Dec 2026, after the first 3D Short):** keep YOU clear of a planet's edge: either well above it (gap of 15 %+
  of the radius) or big in the foreground, never a small figure standing on the limb (it reads as a giant on a globe; QA warns).
  Avoid `cam.shot: "profile"` and `"reveal"` on YOU in 3D (they push the lens into him); prefer close, medium, wide, push,
  `wide>close`. The framing guard eases the camera back when his body would overflow the frame, keeps his helmet inside it,
  never lets the lens go inside a planet, and keeps a planet reaching into the frame; `cam.free: true` turns it off for a shot.
  Arrows, callouts and the audit now follow the real 3D YOU. Render 3D Shorts at 30 fps unless on a GPU.
- **Cinematic (set 11 Dec 2026):** the realistic look is shot like a film: lens flares, light rays, out-of-focus dust, edge
  fringing and a hand-held camera are automatic; add a rack focus (`cam.focus`) on a shot where the line moves from a near
  thing to the subject, and use `trans: "leak"` for the twist or a mood change. Never turn these off to save time: they add
  only about 3 % to the render. sound.py adds a tonal swell into each reveal and a sub-drop under it (`--cine off` = dry).
- **Explain, don't decorate (set 10 Dec 2026):** every line shows HOW or HOW MUCH on screen, never just a backdrop and words.
  Tell each danger in three beats, each on its own words: **WHAT** (the number as an object: `compare` against Earth, `depth`,
  `thermo`, `gauge`, `counter`…) → **HOW** (the mechanism moving: `vector`, `tidal`, `chain`, `cutaway`, `shockwave`,
  `particles`…) → **WHAT IT DOES TO YOU** (the `body` hologram with its effect: `crush`, `heat`, `cold`, `bubbles`, `fluid`,
  `radiation`, `bone`, `stretch`). Real places use the realistic `surface` and `descent` (lit terrain, haze, volumetric
  clouds). QA warns on any shot of 2 s+ with nothing that explains, and fails a video where that is over 25 % of the runtime;
  the frame audit fails any text written across the body figure.
- **YOU only where you are (set 23 Dec 2026, replacing the 17 Dec "40 % of shots" quota, which put the astronaut into stories
  he had no part in):** the astronaut YOU is the person things happen to, so he appears only when the story puts the viewer
  somewhere: standing on the planet, floating in the vacuum, inside the ship, falling through the clouds. Then set
  `"character": true`, and give him only those lines, inside the place (never on an empty background), with a new mood and pose
  each time, in at most half the shots. Topics told from outside (an asteroid hitting Earth, a launch or a landing, sizes and
  distances, news) have no character: tell them with the world itself (`strike`, `reentry`, `impact`, `asteroid`, planets,
  `mapview`, photos, explainers). `macro` close-ups only on lines about the body. qa.py enforces all of it.
- **Show the station (auto-upgrade 2026-12-29):** ISS and spacewalk videos showed the astronaut over a bare Earth for whole
  minutes (27 and 28 Dec). Every line set on or near the space station now puts the `station` element in the shot (behind YOU
  on a spacewalk, alone for the station's own news, with `leak` for a cooling-loop / ammonia line), and changes its `yaw` and
  framing from shot to shot. Fields and placement in `elements.md` (`station`).
- **Asteroid close-ups (auto-upgrade 2026-12-30):** the 3D `asteroid` is now a smooth, high-detail cratered rock (the old one
  showed flat triangles when it filled the frame, Quadrantid Short 30 Dec 0:06-0:12). Use it big: a `close` or `push` with
  `r` 300-400 on the line that names the rock, lit from the side the camera sees (`light`), with Earth or the Sun in the frame
  so the shot is never an empty black frame. `"mesh": "low"` restores the old rock.
- **Clean 3D ground (auto-upgrade 2026-12-31):** the 3D `surface` no longer shimmers into crinkly white "wireframe" lines on
  far slopes and mountains (Proxima c Short 31 Dec, 0:00-0:30, the hook frame): the fine rock grain now fades where it is
  smaller than a pixel and a coarser grain of lumps and small pits takes over, so ground reads like an Apollo photo at every
  distance. Nothing to add to scenes; `"grain": "classic"` (element) or `"groundGrain": "classic"` (scene) brings back the old
  shading. Frame the ground `eye`/`low` with YOU large, so the far ridges sit behind him, not across his helmet.
- **Real frost (auto-upgrade 2027-01-01):** `frost` and the `macro` `freeze` effects no longer draw straight white sticks
  (Proxima c Short 31 Dec 0:02 and 0:14, Titan Short 1 Jan 0:18): they grow feathery fern crystals (60° side branches, fine
  twigs, a soft blue glow under a crisp white core) with a frosted-glass rim, fine rime and twinkling glints, and keep the
  middle of the frame clear. Use `frost` on every "you freeze" / "-XXX °C" line (cue `at` on the number word, `t1` 1.2-1.8),
  over a surface shot with YOU large; put the temperature (`big`/`thermo`) in the middle, never in a corner, where the ice
  is thickest. `"crystals": "classic"` (element) or `"frostLook": "classic"` (scene) brings back the old look.
- **Show the tilt on the planet (auto-upgrade 2027-01-02):** the Perihelion Short (2 Jan) said "Earth is tilted" at 0:16
  over an upright globe with a loose "AXIS" line coming in from the frame corner, and "the north leans away" at 0:18 with no
  lean at all. Every line about axial tilt, seasons, a planet on its side (Uranus 98°), a wobble or "the Sun stays low"
  now uses `planet` `axis`: the globe itself leans, a glowing rod sticks out of both poles, a dashed upright line and an arc
  with the angle sweep in. Tip it over on the "is tilted" word (`"axis": {"tilt": 23.4, "from": 0, "at": <word s>}`), keep
  it (`"axis": true`) on the next shots about that lean, `r` 240-320 in 9:16 so the rod and the label stay in frame, the Sun
  (`sun` or `light`) on the side the story needs (north pole leaning away from the Sun = northern winter). Works in 2D and 3D.
  The rod and the angle stand ~0.5 × `r` above the globe: keep the planet's centre at `y` 1100-1200 in 9:16 (a plain
  `zoomFrom/zoomTo` push, not `cam.shot` `medium`, which lifts the globe into the title band) so they clear a top title.
The channel's standing rules, on top of everything below (set by the user on 10 Dec 2026):
- **Shorts: 30–42 s (about 70–88 words with am_michael at 1.0), never past 45 s.** The seconds win over any word count: check vo.wav's length right after voicing and cut words until it fits. Shock in the first 0–2.5 s (no "picture this" warm-up), and a readable
  yellow hook on screen in frame 1 for muted viewers: a `big` (or `title`) with `"t0": -0.25` so it is already fully drawn at 0:00.
- **The loop:** `"loop": true`, the last line flows back into shot 1's picture. Never end a Short on a spoken question or a
  call to action; put the comment prompt in the pinned comment (or an `endcard` bubble on long videos).
- **Rotate pillars:** never the same pillar twice in a row (Your Body in Space · Cosmic Scale / Weird Physics · Extreme Disaster /
  What If · Up There This Week / NASA news). Check the last row of the published log before picking.
- **Shorts render at `"fps": 60` with `"captionStyle": "pill"`.** (60 fps doubles the frames and the render time: still about
  10 minutes for a Short. Long videos stay at 30 fps.) Check motion first with `--preview`, which is 12 fps whatever the scene says.
- **Depth on every shot:** background planets and moons `z` 0.75–0.85 (they drift less and go slightly soft), the main subject at `z` 1.0,
  and for weather a foreground `particles` layer at `z` 1.3–1.4 (plus one behind at 0.7 when it helps).
- **Explain with motion, not text:** gravity, tides, escape speed, radiation, time dilation, redshift and impacts get their
  explainer (`vector`, `tidal`, `trajectory`, `particles`, `dual`, `spectrum`, `shockwave`, `timeline`, `orbit`, `gravwell`).
- **Shorts stay inside the universal safe zone** (y 0.13–0.74, x ≤ 0.82) so one file works on Shorts, TikTok and Reels:
  `python3 scripts/qa.py scene.json --platform universal`. Fix every FAIL, and every WARN you can (name any you leave in the summary).
- **Pronunciation:** when the voice gets a word wrong, mark it in script.txt as `{sieverts|see-verts}` (shown | spoken), never
  as a phonetic spelling alone: `sync.py --captions` writes the captions in the script's spelling, so "see-verts" alone would
  appear on screen. `[pause 0.4]` adds a beat before a twist.
- **Before the final render:** `--preview`, `render.mjs --audit`, then look at `qa/sync_sheet.jpg` after the full QA.
- **Long videos (16:9):** each stage holds 8–15 s and builds inside the scene step by step; a visual re-hook (chapter card,
  `big`, a gag prop, a `shockwave`) every 60–90 s.

## 0. Setup (do this yourself; the user should not have to)
Before you start, tell the user in one line: "Setting Orbit up now. The first time takes a few minutes while it installs." Then run `bash setup.sh` (macOS/Linux) or `powershell -ExecutionPolicy Bypass -File setup.ps1` (Windows) from this folder. It installs whatever is missing (Node packages, Chromium for Playwright, Python packages, ffmpeg) and renders a 3-second test.
- If Node or Python is missing, tell the user the one link printed by the script, wait, then run it again.
- The free voice is not installed here. It installs itself the first time `voice.py` runs, and only if the user picks it.
- If word timing still fails to install (very new Python versions), install Python 3.12 from python.org for the user's account and rerun setup with it, or tell the user that one link.
- If Playwright's Chromium can't download, `render.mjs` uses the Google Chrome already installed.
- Setup also downloads the real planet maps (`scripts/textures.py`, about 15 MB). If that fails, everything still works with
  the drawn planets (Jupiter's real map is bundled); run `python3 scripts/textures.py` again later.
- Don't ask the user to create folders or type commands. Make a project folder yourself, for example `~/Orbit/<topic>/`.

## 1. Ten topic ideas
**Read `~/Orbit/learnings.md` first** if it exists (made by `scripts/learnings.py`, section 9): it lists the hook types,
lengths and series that are winning on this channel, the quality warnings that keep coming back, and the topics already made.
Let it shape the ideas: lean toward what wins, never repeat a topic, and fix recurring warnings in the plan.
Unless the user already named a topic, research before suggesting anything:
- Search the web for what people currently ask about space: recent NASA/ESA news, missions in the news, and "what would happen if" questions. Prefer topics with built-in danger and a number you can turn into an object (temperature, pressure, gravity, radiation, speed, time survived).
- Mix the ideas: mostly "What Would Kill You First On ___?", plus **2–3 scale or explainer ideas** ("Zoom Out From You To Everything", "How Far Is the Sun, Really?", "Why Doesn't the Moon Fall Down?") when the news or the topic fits. See `scale-and-explain.md`, section 2 for title patterns.
- Give **10 ideas**, numbered. For each: a "What Would Kill You First On ___?" title, a one-line YOU hook, the 2–3 killers in order with their numbers, the twist, and why people would click now (news hook, or "evergreen").
- **Live hooks:** run `python3 scripts/live.py craft` and `python3 scripts/live.py asteroids` and turn anything striking into
  1–2 "right now" ideas ("Voyager 1 is twenty-five billion kilometres away right now", "an asteroid the size of a bus passes
  closer than the Moon on Friday"). Put the date of the number in `sources.md`; a "right now" video must go up within a day or
  two of the number. If the script can't reach JPL, skip live ideas: never fill a "right now" number from memory.
- Give every idea a **series** (`scripts/series.py`): "Kill You First" (danger), "How Big Really" (scale), "Why Space Does
  That" (explainers), "Space News" (live hooks). Series make viewers binge and recognise the channel.
- Never invent trend data.
- Ask the user to pick one, and in the same question ask for the **format** (Short 9:16 or long 16:9) and the **look** (2D fast, or 3D more real and slower). Default to a Short in 2D if they don't say. For long videos, recommend 2D unless they have a graphics card.

## 2. Script
- Shorts: follow `references/script.md`: 30–42 seconds, about 70–88 words (never past 45 s; the seconds win), ending on a line that loops back into the first.
  **Run the hook lab first** (`script.md`): three hooks of different types, scored, the winner used, all three shown to the user.
- Long videos: follow `references/script_long.md`: 8–12 minutes (about 1,200–1,800 words at 150 a minute), chapters, a true story,
  the survival game, the reversal, and **a re-hook every 60–90 seconds** (its "Re-hooks" section). Three hooks for the cold open too.
- Both: second person, the three-column layout (narration | Orbit elements | source), and the key visual named first (`channels.md`).
- **Fact-check every number** against NASA, ESA, JPL or another primary source and write the sources into `sources.md` in the project folder (not in the narration). If sources disagree, use the safer round number and say "about". Say "may" for hypotheses.
- Run it through the humanizer skill if one is available. Write numbers as words the way they're spoken.
- **Scale and explain beats:** if the topic is about size, distance, time or "how does it work", add the beats from `scale-and-explain.md` (one scale object, one moving mechanism, one `callout`, each distance given as a time, the biggest thing last) and run its retention checklist on the script.
- Under the script, list the planned shots (where YOU is, YOU's mood, the number-object, the stamp word, the x-ray line).
- Show the script and wait for the user's OK.

## 3. Voice
When the script is approved, ask once with two options: **"Use the free voice"** or **"I'll attach my own MP3"**. Don't word it as "Approve, free voice"; the user should see both choices at the same time.
- **Free voice:** `python3 scripts/voice.py script.txt vo.wav --voice am_michael` (speed 1.05 by default, right for Shorts). The first run downloads the voice model (~350 MB). Other good voices: `am_fenrir`, `bm_george` (British), `af_heart`, `bf_emma`. `--list` shows all. If it exits saying the voice can't be installed on this computer, tell the user plainly and ask for their own MP3 instead.
- **Pacing and pronunciation:** `[pause 0.4]` in script.txt adds a beat (before a twist, after a shock number); `{shown|spoken}`
  fixes a word the voice says wrong without changing the captions. voice.py, align_estimate.py and sync.py all read the markup,
  so pauses never break the line alignment. Check a script with `python3 scripts/scriptmark.py script.txt` (shows what is said vs shown).
- **Their own voice file** (ElevenLabs gives the most natural results): ask them to export the script as MP3 and attach it. Use it as `vo.mp3`.

Then run `python3 scripts/timestamps.py vo.wav words.json`. It prints every word with its start time. **If the Whisper model can't be downloaded** (no access to huggingface.co), use `python3 scripts/align_estimate.py script.txt vo.wav words.json --voice am_michael` instead: it re-speaks the script sentence by sentence with the same voice, so sentence times are exact and words inside a sentence are spread by syllable (about 0.1–0.15 s off per word). It only works with the free voice; tell the user the timings are estimated. Every cut and cue comes from these times, and the same file drives the word-by-word captions.

**Then lock the lines:** `python3 scripts/sync.py script.txt words.json lines.json --captions`. Whisper does not always write
what the script says (digits for numbers, a dropped "the", "isnt"), so searching `words.json` for "the third *and*" can land a
shot on the wrong sentence: the picture shows one topic while the voice talks about the next. `sync.py` aligns the voice to the
**script's** words, gives every line (sentence) a start and an end, prints a numbered line table, and (with `--captions`)
rewrites the captions in the script's spelling. If it warns that the voice doesn't match the script (below 85 %), the voiceover
says something else: put what is actually said into `script.txt` and run it again. Never build shots before this table exists.

## 4. NASA images (one or two per Short)
- Pick 1–2 proof moments for a real image (`evidence`, about 1.5–2 s on screen) or a short `clip`. Search with `python3 scripts/nasa.py search "venus magellan"` (add `--video` for clips) and download with `python3 scripts/nasa.py get <nasa_id> media/`. The credit line is saved next to each file. Never use a result flagged THIRD-PARTY.
- If the network blocks NASA, give the user the links and the exact file names, and ask them to save the files into the project's `media/` folder.
- Rules (NASA media guidelines): always show the credit, never imply NASA made or endorses the video, keep the NASA logo off thumbnails, and skip images of identifiable astronauts in promotional use. Soviet, ESA and JAXA images are **not** NASA's: skip them unless their own licence allows it.

## 5. Scene JSON
Read `references/style.md` and `references/elements.md` first.

**5a. Beat sheet first (one row per spoken line).** Before any JSON, write the line table from `sync.py` out as a beat sheet:
`line # | the words | what is on screen | the steps, each with the word it lands on`. The rule is **show what you say, when you
say it**: the picture for a line shows the thing that line names (acid clouds while the voice says acid, the thermometer while it
says the temperature), never the previous or next topic. If a line has no picture yet, it gets one before building. Show the beat
sheet with the planned shots in step 2's shot list when the user is present.

**5b. Build from lines, not from loose words.** Write a small Python build script with the `Sync` helper (copy
`examples/build_venus_short.py`):
- Every shot comes from `S.span(line)` or `S.span(first, last)`; a cut inside a line uses `S.cut_at('word', line)`. Shots are
  tagged `"line": i` or `"lines": [i, j]`. Never take a cut from a word searched across the whole video (`at('the', 3)`):
  that is what put the wrong picture under the voice before.
- Every element that appears on a word gets its time from `S.word('word', line)` (searched only inside that line) and a
  `"cue": "word"` tag (plus `"cueKey"` when `delay`, `t0a` or `t1` is the field that lands on the word). The example's `cue()`
  helper does both. `S.word` stops the build with a clear error if the word is not in that line, which is the point.

**5c. Animate step by step.** Inside a shot, things arrive one at a time in the order the voice says them, each on its word:
1. **Place** (0 s): the setting is already there when the line starts (surface, clouds, planet).
2. **Subject** on its noun: the pill, probe, organ or object the line names.
3. **Number** on the number word: a counter, thermometer or timer starts on the first number word and *finishes* on the unit
   ("four hundred and sixty-five **degrees**"), so the count and the voice end together.
4. **Stamp or punch** on the stressed word (`cam.punch` with `S.word`).
5. **Reaction**: YOU's mood or x-ray (`xrayAt` on the organ word) after the hit, not before it.
Never show a step before its word is spoken (no spoilers), and keep a new step every 1-2 s; a chapter card holds about 1.2 s
(longer freezes the picture).

Scene fields:
- Top level for a Short: `"width": 1080, "height": 1920, "loop": true, "captions": "words.json", "lines": "lines.json", "mood"`, a `"title"`, and `"render": "3d"` if the user chose 3D.
- Both formats: `"brand"` from `python3 scripts/series.py brand "<series>"` (a small series + episode + @handle badge for the
  whole video; long videos also get a 1 s title sting; Shorts never get an intro).
- **Real planets:** when `assets/maps/` has maps (setup downloads them), every `planet` is drawn from real NASA-based maps on a true
  globe (2D and 3D), Earth gets moving clouds, and space shots get a faint real Milky Way. Nothing to add to the scene; turn the
  look up with `"lon"` (which side of the planet faces you, degrees) and `"spin"`. Use `"map": "surface"` on Venus for the radar
  surface under the clouds. Missing maps fall back to the drawn planets.
- Top level for a long video: `"width": 1920, "height": 1080, "mood"`, a `"title"`, optional `"captions": "words.json"` with `"captionSize": 64`, and `"lines": "lines.json"`; shots hold 8–15 s (long-video section of `style.md`) and are built from `S.span(first, last)` like a Short, with the same step-by-step reveals; end on an `endcard`.
- Shorts: **one shot per sentence** (2–6 s), something new on screen every 1–2 s, cut on the line. Long videos: one shot per place or idea (8–15 s), something new every 1.5–3 s. The camera moves by itself; still give every shot a push (`zoomFrom` 1.0 → `zoomTo` 1.08–1.18).
- **YOU, then inside YOU** (when the scene has a character, see "YOU only where you are"): YOU reacts on screen (mood + pose on
  the line), then the camera cuts inside him: the `macro` close-up (skin, blood, lungs, bone) shows what happens, and the place, the mechanism
  (`tidal`, `trajectory`, `vector`, `orbit`, `gravwell`, `chain`, `cutaway`, `dual`, `shockwave`, `spectrum`, `timeline`, `zoom10`)
  and the number as an object (`depth`, `thermo`, `timer`, `counter`, `gauge`) explain the rest.
- Each killer opens with a `chapter` card. Turn every number into an object (`depth`, `thermo`, `timer`, `counter`, `melt`, `lineup`, `loading`). Put a `stamp` on the strongest word (it punches the camera in by itself).
- **Scale and explainer shots:** `zoom10` for a climb (one stage every 2–2.5 s), `lightbeam` for distance as time, `logscale`/`scalebar` for size, `galaxy` with `pin` for "you are here", `orbit` with `vectors`, `gravwell`, `cutaway`, `chain` for a mechanism, `callout` to point at it, `mapview` for where/how much by place. Set their `at`/`t1`/`step` times from `words.json`, and give them room: they are full-screen overlays, so don't stack other big elements on them. Fields are in `elements.md` ("Cosmic scale and explainer animations").
- **Weather makes a world feel deadly:** add a `particles` element (`acid` on Venus, `ice` on the ice giants, `ember` near the Sun or Io, `dust` on Mars) to the shots where that killer is on screen, one layer behind (`z: 0.7`) and, for a big moment, one in front (`z: 1.4`).
- The word captions are automatic: don't add `caption` elements for spoken words. Keep labels and props out of the caption band (y 0.62–0.78).
- The twist shot uses `"trans": "leak"` (realistic look; `"fade"` in cartoon) and `"calm": true`. The last shot repeats the first frame and ends 0.8 s after the last word.

## 5b. Getting the animation right (lessons from the first scheduled Shorts)
The Shorts of 9-10 Dec 2026 had arrows pointing where YOU used to be, a gauge needle swinging backwards, a "GONE FOREVER"
stamp a line early, a photo over YOU's face, near-black "proof" photos and a photo of the wrong comet. Each now has a fix:
- **Arrows point at things, not at coordinates.** `you` follows the astronaut by itself. A `callout` or `vector` that is about
  an object gets `target` / `from` / `toward` (the astronaut is `"you"`; give other world elements an `"id"`). Never hand-place
  an arrow tip at a world position: the camera push, drift and the object's own motion move it away within a second.
- **Directions come from the physics, not a guess.** Gravity: `vector` with `toward` the mass. Speed: `vector` along the motion
  (`dir`, or `away` from what it left). Stretch: `tidal`. Falling back vs escaping: `trajectory` (real paths). Balance: `heavy`
  names the side that goes down. Dials: `gauge` always sweeps clockwise from `min` to `max`.
- **Every key moment carries its word.** `stamp`, `big`, `vector`, `callout`, `tidal` and `trajectory` need `cue` (QA fails
  without it in Shorts), with `t0 = S.rel(a, S.word(cue, line))` searched only in its own line.
- **Proof photos show the SAME object the line names** (67P for 67P, not Tempel 1) and must read on a phone: QA fails
  near-black images. If NASA has no good photo of it, use an explainer animation instead of a weak photo.
- **Explain, don't just label.** When a line says why or how, show the mechanism moving: `tidal` for tides and
  spaghettification, `trajectory` for hops, jumps, escape speed and orbits that fall back, `vector` for any force or speed,
  `orbit`, `gravwell`, `chain`, `cutaway`, `zoom10`. A label alone is not an explanation.
- **Don't change built-in elements during a run.** If one lacks something (decimals, a marker, a direction), use its fields
  (`decimals`, `mark`, `heavy`, `target`…). A NEW element is fine (see Extending), but it must pass `--audit` and stills before
  use, and the run summary names it so it can be added to the skill properly.

## 6. Check, then render
0. Plan check: `python3 scripts/qa.py scene.json` (takes a second, no render). It fails on things viewers notice
   (labels under the word captions while words are spoken, the voice cut off at the end, gaps between shots, a NASA image
   without a credit, a missing `sources.md`) and warns on weaker spots (nothing new on screen for too long, YOU missing
   from too many shots, numbers written as digits, text where YouTube's buttons cover it, a small YOU standing on a planet's edge). It also runs the **sync check**: every
   line must be heard over its own shot (FAIL if a line starts more than 0.25 s before its picture or is still spoken over the
   next topic), shots must follow the line order, and every `cue` element must appear within 0.35 s of its word and only in a
   shot where that word is spoken. The message names the line and the fix. Fix every FAIL, and the warnings you can, before
   spending time on the render.
   **Posting beyond YouTube?** Add `--platform tiktok`, `--platform reels` or `--platform universal` (one video for all three).
   Those use the tighter 9:16 safe zone that clears every app's buttons and caption text: overlays between y 0.13 and 0.74 and
   x ≤ 0.82, and the series badge below y 0.13 (set `brand.y`), and out-of-zone text FAILs instead of warning. The default,
   `youtube`, keeps the looser Shorts limits, so existing scenes give the same result as before.
1. Stills first: `node scripts/render.mjs scene.json x.mp4 --stills 1.5,4,9,... --dir stills` (one still in the middle of every shot), then look at them. Then run `python3 scripts/qa.py scene.json --stills stills`: it measures every still the way the final video check does and FAILS any that is 95.5 %+ dark (WARN from 90 %), so a near-black shot is fixed now instead of after the full render (long videos: an hour lost per round). Long videos also need stills over every chapter card, transition and space shot with a dark subject (asteroid, night side, black hole), since those are the frames that go dark. To fix one: light the subject from the camera side (`light`), frame it closer (`medium`/`close`, not `wide`), put something bright in the frame (Earth, the Sun, a burn, a label), or use a lighter backdrop. Check that text is readable, nothing sits on the astronaut's face or in the caption band, numbers are right, and every shot has YOU doing something. For scale and explainer shots also check: labels are not clipped at the screen edge, the mechanism is moving in a mid-shot still (arrows, trails, a lit step), the red YOU dot is visible in scale shots, and the final stage is the biggest. Fix and check again. In 3D, stills take a few seconds each; add `--draft` for a quick half-resolution look.
   **On-screen audit (required):** `node scripts/render.mjs scene.json --audit` steps through every frame (no video, about a
   minute) and FAILS on what a viewer would call a mistake: text or a photo on YOU's face, text cut off at the screen edge,
   two overlays on top of each other, an overlay on the word captions, a YOU arrow pointing at empty space. It writes
   `audit.json`, which `qa.py` reads: the final quality gate fails without a fresh, passing audit. Fix the scene, not the audit.
   Motion check: `node scripts/render.mjs scene.json preview.mp4 --preview` renders the whole video at half size and 12 fps in a fraction of the time. Watch it for pacing, transitions and the spring on stamps; it is never the upload.
2. Sound: `python3 scripts/sound.py scene.json vo.wav mix.wav`. The default feel is **calm**: a quiet score under the voice (about 16 dB lower, dipping further while words are spoken) and **sparse, soft effects**. There is no whoosh or swish on ordinary cuts, no noise risers, no sharp zaps and no hi-hats; effects are rounded off above 4.5 kHz and kept for the moments that matter (a soft hit on each chapter card, the stamps, the x-ray, NASA proof shots). The score (`music.py`) is generated per video (key, tempo and chords from the video's own seed): warm pads, a few rounded plucks, a low pulse only at the last killer, a one-beat drop-out before each chapter and a calm twist. It also uses the Creator Edit Kit's softer effects when that skill is installed.
   - **If the user says the sound is annoying, "slashing", too busy or too loud:** it is already calm by default, so go further instead of switching back: `--sfx none` (no effects at all), `--music-gain 0.5` (music quieter), or `--music none`. Ask what they hear, re-mix (this takes seconds, no re-render of the picture is needed for the mix itself), and let them listen before the final render.
   - `--feel classic` brings back the old busy mix (a whoosh on every cut, risers, zaps, bright 8th/16th plucks, hats, music about 11 dB under the voice). Use it only if the user asks for a punchier, more "hyped" sound.
   - `--music kit` uses the user's Creator Edit Kit music instead (Launch Day with its drop lined up on the last killer, or Late Night Build for wonder topics); `--music late-night` / `--music launch-day` pick one; `--music their_track.mp3` uses their own royalty-free track; `--music none`.
   - `--mood dread | tense | wonder` (or `"mood"` in the scene) changes the score's character; `--seed N` gives a different track for the same video; `--sfx-gain 0.5` halves the effects.
3. Render: `node scripts/render.mjs scene.json final.mp4 --audio mix.wav`. **If a single command is limited to a few minutes** (cloud sandboxes), render in parts of about 17 s with `--from 0 --to 17`, `--from 17 --to 34`, ... (each part is silent), then join and add the sound: `ffmpeg -f concat -safe 0 -i list.txt -c copy joined.mp4` and `ffmpeg -i joined.mp4 -i mix.wav -map 0:v -map 1:a -c:v copy -c:a aac -shortest final.mp4`. 2D: about 4 minutes for a 45 s Short, roughly an hour for a 10-minute long video (run it in the background). 3D: tell the user it takes about 20–30 minutes on a computer without a graphics card, and run it in the background.
   **3D on your own computer:** `node scripts/render.mjs scene.json out.mp4 --gpu --quality max` uses the graphics card (it prints
   which one; a "software renderer" warning means the driver isn't being used) and renders 3D at maximum quality. In the cloud there
   is no GPU: 3D takes ~2.5 min per 3 s there, so scheduled runs stay 2D.
   Render options: `--fps 60` (smoother master; doubles the frames and the render time versus 30), `--clean` (a clean master
   with no word captions, badge or sting, for re-editing or apps that add their own captions), `--srt captions.srt` (writes the
   spoken words as an .srt file of up to two 42-character rows per cue; upload it as closed captions, which helps search and
   viewers with the sound off). The scene can also set `"captionStyle": "pill"` for the sliding-pill caption look.
4. **Quality gate:** `python3 scripts/qa.py scene.json --video final.mp4`. On top of the plan checks it reads the MP4:
   size and length match the scene, no black frames, no nearly empty picture (95.5 %+ dark for 0.4 s: a 3D camera framed empty space), no frozen picture (Orbit's camera always moves, so a freeze means a
   render part stalled), a sound track at about -14 LUFS with no clipping, no dead air. In a long video the end card (the last ~20 s, calm and clear for YouTube's end-screen boxes) is exempt from the motion, pace, explain and ending checks; the gate instead warns if the end card holds under 15 s. It writes `qa/qa_report.md` and
   `qa/contact_sheet.jpg` (one frame from the middle of every shot) and `qa/sync_sheet.jpg` (one frame per spoken line, with
   the line printed under it). **Read the sync sheet like a storyboard: does every picture show what its words say?** A frame
   whose picture belongs to the line before or after is a sync bug even when the numbers pass; fix the beat sheet and rebuild.
   The contact sheet catches what a script can't (a face covered, an ugly frame, a wrong planet). Only deliver or upload on **PASS**. If it fails, fix the scene or
   the mix (a mix fix needs no re-render of the picture; only re-run the last `ffmpeg` join), and run it again.
   Exit codes: 0 PASS, 1 FAIL, 2 could not run.

## 7. Package: thumbnail, title, description, chapters
- **Thumbnail:** `python3 scripts/thumbnail.py --kind <planet> --words "LINE ONE|LINE TWO" --out thumbs/` (add `--vertical` for
  Shorts) makes three layouts and `thumbs_compare.jpg` at phone size. 2–4 words that add to the title instead of repeating it;
  the red line is the shock. Look at the comparison and pick one; for long videos suggest uploading two to YouTube's
  "Test & compare". Note the layout letter for `learnings.py --thumb`.
- **Title:** if the `youtube-agent:yt-package` skill is installed, run it on the title + chosen thumbnail together (it checks
  truncation and vagueness). Otherwise give 3 titles under 60 characters and pick the one that pairs best with the thumbnail.
- **Description:** two lines that restate the hook, then sources, then credits (NASA image credits; and when `assets/maps` was
  used: "Planet textures: Solar System Scope (solarsystemscope.com), CC BY 4.0"; for live numbers: "Data: NASA/JPL"), then
  hashtags. Long videos: chapter timestamps from the `chapter` cards (`youtube-agent:yt-chapters` if installed; first one 0:00).

Deliver the MP4, `qa/qa_report.md`, `sources.md`, the thumbnails, the title and the description.

## 8. Shorts from a long video
Every long video should give 2–3 extra Shorts. `python3 scripts/long_to_short.py long/scene.json --suggest` lists stretches of
30–58 s that start and end on a sentence (or use the `youtube-agent:yt-shorts` skill on the script to pick the moments). A
stretch from the middle never opens with a hook, so write a new 1–2 s spoken hook (hook lab), voice it with the same voice,
time it (`timestamps.py`), and build:
`python3 scripts/long_to_short.py long/scene.json --from A --to B --voice long/vo.wav --hook-audio hook.wav --hook-words hook_words.json --out short1/`
It re-lays the scene for a phone (bigger YOU kept clear of the captions, pills that grow inward, gauges above the captions,
long shots split on sentences) and re-renders it. Do not crop the 16:9 video. Then `sound.py` (a new score), `qa.py`, stills
(fix by hand anything cut off at the sides), render, and package like any Short.

## 8b. Hook tests and other languages
- **Hook A/B:** after a video is final, `python3 scripts/hook_ab.py scene.json final.mp4 --hooks hooks.json --out ab/` makes one
  version per hook (each hook voiced, timed, drawn and mixed, then spliced onto the same rendered body). Write the 2–3 hooks with
  the hook lab (script.md). YouTube only A/B tests titles and thumbnails, and near-identical Shorts on one channel can read as
  repetitive, so test hooks across platforms or days apart and log the winner in `learnings.py`.
- **Dubbing:** `python3 scripts/dub.py scene.json --lang es --export`, then YOU translate `script_en.txt` and `texts_en.json`
  (one sentence per sentence, numbers spelled the way they're spoken, on-screen text as short as the English), then
  `python3 scripts/dub.py scene.json --lang es --render`. It voices, times and syncs the translation, re-times every shot through
  the line timings, swaps the on-screen text, and renders the dubbed MP4 + .srt. Hindi renders a clean master + .srt (the caption
  font has no Devanagari). Run `render.mjs --audit` on the dubbed scene: translations run longer and can overflow.

## 9. Learn from every upload (the channel gets better by itself)
- **After each successful upload:** `python3 scripts/learnings.py add --id <videoId> --title ... --format short|long --topic ... --hook-type ... --hook "..." --series ... --ep N --seconds S --qa qa/qa.json --mood ... --thumb A --alt-hooks "..." "..."`
  and `python3 scripts/series.py commit "<series>" N "<title>"`.
- **Weekly review (about 3–7 days after upload):** add YouTube's numbers with `learnings.py stats --id ... --stayed ... --avg-pct ... --ctr ...`
  (from YouTube Studio, the `youtube-agent:yt-retention` skill, or a table the user pastes). If the user or a connected tool
  can't supply numbers, leave them out: never guess.
- When `learnings.md` shows a clear winner (3+ videos on each side), write it down as a rule: `learnings.py rule "..."`. Rules
  are read before every video in step 1. When a quality warning keeps coming back, change how the plan is written, not just
  that one video.

## Running without the user (scheduled runs)
Don't ask questions: pick the strongest evergreen or news topic, use 2D, the free voice, `--music auto` (calm feel), and log the
topic so it's never repeated. Say which choices were made at the top of the run summary.

At the start of the run, `python3 scripts/textures.py` (a second when the maps are already there; it saves to `~/.orbit/maps`
if the skill folder is read-only). If the sandbox blocks the download, carry on: Jupiter's real map is bundled and the other
planets fall back to the drawn look. Say in the run summary which maps were missing, once, so the user can allow
`www.solarsystemscope.com` (and `ssd.jpl.nasa.gov`, `ssd-api.jpl.nasa.gov` for live hooks) in their claude.ai allowed domains.
Before planning, read `~/Orbit/learnings.md` and check `live.py` for a news hook. Use the hook lab winner, the series
badge, real maps if installed, and thumbnail layout A unless `learnings.md` says another wins. After a successful upload, run
the two commands in section 9 (log + series commit). On the weekly long-video day, also make 2 Shorts from it (section 8)
for the following days if the schedule allows.

The quality gate (`scripts/qa.py`, section 6) decides whether the video is uploaded. Nobody watches a scheduled run, so it
replaces the user's eyes:
- Run the plan check and `render.mjs --audit` before rendering and fix every FAIL first. A `sync` or `audit` FAIL is never waived: a video whose picture and voice
  disagree does not get uploaded.
- After rendering, run the full check. On FAIL, fix and re-check, at most twice. If it still fails, **do not upload**:
  keep the MP4, `qa_report.md` and the contact sheet, and notify the user with the failures so they can decide.
- On PASS, upload, and put the one-line verdict (`PASS: 0 fail, N warn`) and any warnings in the run summary, so the
  weekly review can see which warnings keep coming back and fix them at the source.

## Extending
- New real map: drop an equirectangular (2:1) image into `assets/maps/` named `<kind>.jpg` (or `<kind>_surface.jpg`), and credit its source.
- New planet look: add an entry to `PRESET` in `engine.js` (base colour, palette, atmosphere colour, style: `bands`, `venus`, `mars`, `earth` or `cratered`). The 3D layer uses the same textures.
- New overlay (the easiest kind, works in 2D and 3D): add `O.name = (e, t) => {...}` in `engine.js` next to the scale elements, using the helpers `xText`, `xArrow`, `uMin`, `fadeIO`, `PX` and `panel` (and `tgt(spec)` / `tgtHead(q)` to follow a world element on screen), then document it in `references/elements.md`. Check it with stills in 9:16 and 16:9 AND `--audit` before using it. Never edit an existing element in a run; add a field or a new element.
- In 3D renders the 3D layer reports YOU (and any world element with an `id`) to the 2D overlays every frame (`OR.POS`), so pointer targets (`target`, `from: "you"`, `toward`) follow the real 3D body. A new 3D world builder that should be pointable returns `points()` (world positions: head, top, center, all) or has an `id`.
- New world element: add `E.name` (world, moves with the camera; also add a builder `B.name` in `gl3d.js` for 3D) or `O.name` (fixed on screen) and document it in `references/elements.md`.
