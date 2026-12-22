"""Dinosaur-asteroid far-side Short (cut from the 2026-12-20 long asteroid video, re-laid line by line with Sync).
usage: python3 build.py lines.json scene.json"""
import json, sys, os
sys.path.insert(0, os.path.expanduser('~/orbit-engine/scripts'))
from sync import Sync
S = Sync(sys.argv[1]); OUT = sys.argv[2]
shots = []


def shot(lines, els, cam=None, punch=(), a=None, b=None, **kw):
    i, j = (lines, lines) if isinstance(lines, int) else lines
    sa, sb = S.span(i, j)
    a = sa if a is None else a
    b = sb if b is None else b
    if punch: cam = dict(cam or {}, punch=[round(S.rel(a, S.word(w, l)), 2) for w, l in punch])
    d = {"start": a, "end": b, "els": els}
    d.update({"line": i} if i == j else {"lines": [i, j]})
    cam and d.update(cam=cam); d.update(kw); shots.append(d)
    return a


def cue(word, line, n=1, shift=0.0):
    return {"cue": word, **({"cueN": n} if n > 1 else {}), "_at": round(S.word(word, line, n) + shift, 2)}


def finish():
    for s in shots:
        for e in s["els"]:
            if "_at" in e: e["t0"] = round(max(0, e.pop("_at") - s["start"]), 2)


def r(a, word, line):  # shot-relative time of a word
    return round(S.word(word, line) - a, 2)


HELL = {"type": "surface", "kind": "venus", "heat": 4, "seed": 3, "cols": ["#1a0604", "#5a1408", "#a8300c", "#3a0c06", "#260804", "#120302"]}
ROCK = {"type": "asteroid", "id": "rock", "x": 800, "y": 430, "r": 60, "burn": 1, "dir": 2.2, "seed": 6, "spin": .4, "vx": -60, "vy": 70}
EMB_B = {"type": "particles", "kind": "ember", "density": 1.5, "speed": 1.4, "dir": 1.45, "z": .7}
EMB_F = {"type": "particles", "kind": "ember", "density": 1.1, "speed": 2.4, "size": 1.4, "dir": 1.45, "z": 1.4}
LT = -1.75  # the light comes from the burning sky above
YOU_BIG = {"type": "astronaut", "id": "you", "x": 600, "y": 1080, "s": 560, "mood": "scared", "pose": "panic", "light": LT}

# L0-2 "Stop. You're far away. 25 trillion tons?"  PAYOFF frame 0: YOU under a sky raining molten rock, yellow hook already on screen
#   -> flash on "Stop" -> impacts land around YOU -> counter lands on "tons"
a = S.span(0)[0]; c1 = S.cut_at('You', 3)
shot((0, 2), [
  HELL, dict(EMB_B, fade=0, density=2.2), ROCK, dict(ROCK, id="rock2", x=260, y=300, r=34, seed=3, vx=-40, vy=60),
  {"type": "impact", "x": 250, "y": 1250, "s": 120, "from": [-1, -2.2], "fall": .5, "seed": 2, **cue('Stop.', 0)},
  {"type": "impact", "x": 900, "y": 1320, "s": 150, "from": [1, -2], "fall": .5, "seed": 5, **cue('away.', 1)},
  dict(YOU_BIG),
  {"type": "you", "lx": 860, "ly": 760},
  dict(EMB_F, fade=0),
  {"type": "big", "text": "25 TRILLION TONS", "sub": "OF MOLTEN ROCK · A WORLD AWAY", "y": .19, "size": 120, "tone": "yellow", "t0": -0.25},
  {"type": "flash", "dur": .4, "a": .6, **cue('Stop.', 0)},
  {"type": "pill", "text": "FALLING ON YOU", "x": .3, "y": .315, "tone": "red", **cue('trillion', 2)}],
  {"shot": "low", "cuts": [{"at": 0, "shot": "low"}, {"at": r(a, 'far', 1), "shot": "eye"}, {"at": r(a, '25', 2), "shot": "track"}], "shake": 5},
  punch=[('away.', 1), ('25', 2)], b=c1)

# L3-4 "You die. Why?"  YOU close, scared -> WHY? stamp on "Why"
a = shot((3, 4), [
  HELL, dict(EMB_B, density=2),
  {"type": "astronaut", "id": "you", "x": 560, "y": 1000, "s": 760, "mood": "shock", "pose": "panic", "rot": -.08, "light": LT},
  dict(EMB_F, density=1.8),
  {"type": "stamp", "text": "WHY?", "x": .5, "y": .24, "size": 150, "tone": "yellow", **cue('Why?', 4)}],
  {"shot": "close", "on": "you", "cuts": [{"at": 0, "shot": "close", "on": "you"}, {"at": round(S.word('Why?', 4) - c1, 2), "shot": "medium", "on": "you"}]},
  a=c1, trans="cut")

# L5a "And far away, on the other side of the world,"  MAP: the impact pin in Mexico -> an arrow traces to the far side -> YOU pin
c5 = S.cut_at('you', 5)
a5 = S.span(5)[0]
shot(5, [
  {"type": "planet", "kind": "earth", "x": 540, "y": 960, "r": 700, "lon": 0, "light": -2.4, "z": .8, "spin": .01},
  {"type": "mapview", "kind": "earth", "x": .5, "y": .38, "w": .92, "title": "WHERE YOU STAND", "equator": True,
   "marks": [{"lat": 21.3, "lon": -89.5, "label": "IMPACT", "tone": "red", "at": 0, "pulse": True},
             {"lat": -21.3, "lon": 90.5, "label": "YOU", "tone": "yellow", "at": r(a5, 'world,', 5), "pulse": True}],
   "paths": [{"from": [21.3, -89.5], "to": [-21.3, 90.5], "at": r(a5, 'other', 5), "t1": 1.0, "label": "THE OTHER SIDE OF THE WORLD", "tone": "yellow"}],
   **cue('far', 5)}],
  {"shot": "wide", "cuts": [{"at": 0, "shot": "wide"}, {"at": r(a5, 'other', 5), "shot": "medium"}, {"at": r(a5, 'world,', 5), "shot": "close"}]},
  punch=[('side', 5)], b=c5)

# L5b "you might think you're safe."  YOU calm above a quiet night-side Earth -> SAFE? on "safe"
shot(5, [
  {"type": "planet", "kind": "earth", "x": 540, "y": 2300, "r": 1500, "lon": 100, "light": -.3, "phase": 2.2, "z": .8},
  {"type": "astronaut", "id": "you", "x": 560, "y": 1040, "s": 420, "mood": "happy", "pose": "wave", "light": -.3},
  {"type": "label", "text": "SAFE?", "x": .5, "y": .19, "size": 90, "tone": "green", **cue('safe.', 5)}],
  {"shot": "horizon", "cuts": [{"at": 0, "shot": "horizon"}, {"at": round(S.word('think', 5) - c5, 2), "shot": "wide", "on": "you"}]},
  a=c5, b=S.span(5)[1])

# L6 "Then you look up."  ground, tilt-up: YOU reaches up, the sky starts to glow, first embers on "up"
a = shot(6, [
  HELL,
  {"type": "astronaut", "id": "you", "x": 540, "y": 1180, "s": 520, "mood": "shock", "pose": "reach", "light": LT},
  dict(EMB_B, **cue('look', 6)), dict(ROCK, x=820, y=360, r=50, **cue('up.', 6)),
  {"type": "flash", "dur": .5, "a": .45, **cue('up.', 6)}],
  {"shot": "tilt-up"})

# L7a "The impact threw twenty-five trillion tons of molten rock into the sky,"  REAL crater photo on "impact" -> counter lands on "tons"
c7b = S.cut_at('and', 7)
a = shot(7, [
  {"type": "planet", "kind": "earth", "x": 540, "y": 2100, "r": 1400, "lon": -90, "light": -2.4, "z": .8},
  {"type": "evidence", "src": "media/PIA03381.jpg", "credit": "NASA/JPL · SRTM", "tag": "REAL IMAGE · NASA SRTM, 2003",
   "x": .5, "y": .33, "w": 560, "h": 360, "zoom": 1.9, "dur": 2.6, "fx": .55, "fy": .22, "rot": -.02, **cue('impact', 7)},
  {"type": "label", "text": "CHICXULUB CRATER RIM · YUCATÁN", "x": .5, "y": .475, "size": 34, "tone": "yellow", **cue('threw', 7)},
  {"type": "counter", "label": "MOLTEN ROCK THROWN UP", "from": 0, "to": 25, "unit": "trillion tons", "x": .5, "y": .555,
   "t1": round(S.word('tons', 7) - S.word('twenty-five', 7), 2), **cue('twenty-five', 7)}],
  {"shot": "horizon", "cuts": [{"at": 0, "shot": "horizon"}, {"at": r(S.span(7)[0], 'twenty-five', 7), "shot": "dutch"}, {"at": r(S.span(7)[0], 'molten', 7), "shot": "looming"}, {"at": r(S.span(7)[0], 'sky,', 7), "shot": "profile"}]},
  punch=[('rock', 7), ('sky,', 7)], b=c7b)

# L7b "and it rained back down all over the planet,"  the whole globe, sparks raining down on it from every side
c7c = S.cut_at('glowing', 7)
shot(7, [
  {"type": "planet", "kind": "earth", "id": "earth", "x": 540, "y": 900, "r": 420, "lon": -60, "light": -2.4, "spin": .03, "z": 1},
  {"type": "particles", "kind": "ember", "density": 2.2, "speed": 1.8, "dir": 1.57, "z": .9, **cue('rained', 7)},
  {"type": "shockwave", "from": "earth", "r": .45, "speed": 1.4, "rings": 2, "shake": 8, "debris": 30, **cue('planet,', 7)},
  {"type": "pill", "text": "IT FELL BACK EVERYWHERE", "x": .2, "y": .2, "tone": "red", **cue('all', 7)},
  dict(EMB_F, density=.8)],
  {"shot": "orbit", "on": "earth", "cuts": [{"at": 0, "shot": "orbit", "on": "earth"}, {"at": round(S.word('down', 7) - c7b, 2), "shot": "close", "on": "earth"}, {"at": round(S.word('planet,', 7) - c7b, 2), "shot": "wide", "on": "earth"}]},
  punch=[('back', 7)], a=c7b, b=c7c)

# L7c "glowing hot."  back on the ground: glowing rock lands around YOU
a = shot(7, [
  HELL, dict(EMB_B, density=2.2),
  {"type": "impact", "x": 300, "y": 1300, "s": 140, "from": [-1, -2], "fall": .4, "seed": 7, **cue('glowing', 7, shift=.1)},
  {"type": "impact", "x": 820, "y": 1250, "s": 120, "from": [1.2, -2], "fall": .4, "seed": 9, **cue('hot.', 7)},
  {"type": "astronaut", "id": "you", "x": 560, "y": 1060, "s": 600, "mood": "scared", "pose": "panic", "rot": .1, "light": LT},
  dict(EMB_F, density=1.8)],
  {"shot": "track", "shake": 6}, a=c7c, b=S.span(7)[1])

# L8a "Scientists think that falling debris may have"  looking down: debris hits the ground all around a small YOU
c8b = S.cut_at('set', 8)
a = shot(8, [
  HELL, EMB_B,
  {"type": "impact", "x": 240, "y": 1350, "s": 110, "from": [-.6, -2], "fall": .45, "seed": 3, **cue('falling', 8)},
  {"type": "impact", "x": 860, "y": 1420, "s": 130, "from": [.8, -2], "fall": .45, "seed": 4, **cue('debris', 8)},
  {"type": "astronaut", "id": "you", "x": 540, "y": 1150, "s": 330, "mood": "scared", "pose": "panic", "light": LT},
  {"type": "tag", "text": "WHAT SCIENTISTS THINK", "x": .06, "y": .2, **cue('Scientists', 8)},
  dict(EMB_F, density=.9)],
  {"shot": "high", "cuts": [{"at": 0, "shot": "high"}, {"at": r(S.span(8)[0], 'debris', 8), "shot": "low"}]}, b=c8b)

# L8b "set fire to about seventy percent of the world's forests."  REAL wildfire smoke from the ISS on "fire" -> 70 % pie on "seventy"
fire_t = S.word('fire', 8); sev_t = S.word('seventy', 8)
shot(8, [
  {"type": "planet", "kind": "earth", "x": 540, "y": 2200, "r": 1500, "lon": 30, "light": -2.0, "z": .8},
  dict(EMB_B, density=.8),
  {"type": "evidence", "src": "media/iss071e439719.jpg", "credit": "NASA/JSC · ISS071-E-439719", "tag": "REAL IMAGE · NASA ISS, 2024",
   "x": .45, "y": .37, "w": 540, "h": 440, "zoom": 1.3, "fx": .45, "fy": .6, "rot": .02, "dur": round(sev_t - fire_t + .1, 2), **cue('fire', 8)},
  {"type": "pie", "title": "WORLD'S FORESTS", "x": .5, "y": .36, "r": 210,
   "slices": [{"v": 70, "label": "MAY HAVE BURNED", "col": "#FF3B30"}, {"v": 30, "label": "", "col": "#3a6a2a"}], **cue('seventy', 8)}],
  {"shot": "profile", "cuts": [{"at": 0, "shot": "profile"}, {"at": round(sev_t - c8b, 2), "shot": "looming"}, {"at": round(S.word('world\'s', 8) - c8b, 2), "shot": "dutch"}]},
  punch=[('percent', 8), ('forests.', 8)], a=c8b, b=S.span(8)[1], trans="cut")

# L9a "So even a world away, the heat from the sky reaches your"  YOU under the glowing sky, a shaft of heat pours down on "heat"
c9b = S.cut_at('skin', 9)
a = shot(9, [
  HELL, dict(EMB_B, density=1.8),
  {"type": "astronaut", "id": "you", "x": 560, "y": 1100, "s": 620, "mood": "shock", "pose": "float", "light": LT},
  {"type": "beam", "kind": "heat", "x0": 540, "y0": -300, "x1": 560, "y1": 900, "w": 380, **cue('heat', 9)},
  {"type": "label", "text": "A WORLD AWAY", "x": .5, "y": .2, "size": 54, "tone": "yellow", **cue('world', 9)},
  dict(EMB_F, density=1.2)],
  {"shot": "medium", "on": "you", "cuts": [{"at": 0, "shot": "wide", "on": "you"}, {"at": r(S.span(9)[0], 'heat', 9), "shot": "close", "on": "you"}]},
  b=c9b)

# L9b "skin first."  macro: the skin chars from the top down -> stamp on "first"
shot(9, [
  {"type": "macro", "kind": "skin", "effect": "burn", "at": 0.05, "t1": 1.0},
  {"type": "stamp", "text": "SKIN FIRST", "x": .5, "y": .24, "size": 120, **cue('first.', 9)}],
  {"shot": "extreme", "cuts": [{"at": 0, "shot": "extreme"}, {"at": round(S.word('first.', 9) - c9b, 2), "shot": "close"}]},
  a=c9b, trans="cut")

finish()
shots[-1]["end"] = round(S.stop(9) + .8, 2)
brand = dict(json.loads(open('brand.json').read()), y=.135)
scene = {"width": 1080, "height": 1920, "fps": 60, "captionStyle": "pill", "title": "Dinosaur Asteroid: 25 Trillion Tons Hit You a World Away",
         "mood": "tense", "loop": True, "captions": "words.json", "lines": "lines.json", "brand": brand, "shots": shots}
json.dump(scene, open(OUT, 'w'), indent=1); print(f'{OUT}: {len(shots)} shots, {shots[-1]["end"]:.1f}s')
