# Orbit auto-upgrade log

Newest first. Each entry is one daily upgrade; the overlay always holds every change since the user's saved skill.

## v1 - 2026-12-29 08:18 UTC

New element: station (ISS-style space station, 2D and 3D). Why: the three ISS videos of 25-28 Dec (the 9-min 3D long video of 27 Dec, the 3D Short of 28 Dec) never showed the station itself: their world was a bare Earth (36 planet elements in the long video), with YOU floating over it for whole minutes; the station only appeared in NASA photos. The new element has a lattice truss, eight copper solar wings that rock to track the Sun, white radiators, the module stack, blinking position lights and an optional ammonia leak (`leak`: shot seconds) for cooling-loop stories; it is pointable (`id`), framed as hardware by `cam.on` and auto cuts, counts as a place for the character rule in qa.py, and long_to_short keeps it. Docs: elements.md (station row with placement and framing), SKILL.md house rule "Show the station", style.md. Tests: smoke PASS; Venus example 2D, 13 mid-shot stills pixel-identical to the saved skill; 3D test scene (planet, surface + probe, descent, asteroid, strike, astronaut) pixel-identical on every shot without a station; qa.py on the Venus example and src/2026-12-27-iss-spacewalk gives the same verdicts as before (example: the same pre-existing sources.md FAIL; ISS long video: PASS 0 fail 7 warn); a station scene passes render.mjs --audit (0 fail). Speed: a 4 s 3D stretch with render_parts.py took 100 s with the saved skill, 100 s with today's work and 100 s with the station in it: 0 % today, 0 % in total since the saved skill.

Files changed vs the saved skill: SKILL.md, engine/engine.js, engine/gl3d.js, references/elements.md, references/style.md, scripts/long_to_short.py, scripts/qa.py

