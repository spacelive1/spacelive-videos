# 2026-12-20 LONG: Asteroid Impact: What Would Kill You First at 3 Sizes?
Bundle for the daily Short task (Orbit section 8). Paths match the project folder.

IMPORTANT: this scene uses two elements that are not in the stock Orbit engine yet:
- `asteroid` (new world element: lumpy cratered rock, `burn`/`burnAt` entry glow and trail, `spin`, `dir`, `light`, `seed`)
- `flash` (documented in elements.md but missing from engine.js)
Before rendering a Short from this scene, copy `engine/engine.js` from this folder over `~/orbit-engine/engine/engine.js`
(or apply `engine/engine.patch.diff`). Without it the render stops with "unknown element asteroid".
