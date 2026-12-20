"""Chelyabinsk Short (cut from the 2026-12-20 long asteroid video, re-laid line by line with Sync).
usage: python3 build.py lines.json scene.json"""
import json, sys, os
sys.path.insert(0, os.path.expanduser('~/orbit-engine/scripts'))
from sync import Sync
S = Sync(sys.argv[1]); OUT = sys.argv[2]
shots = []


def shot(lines, els, cam=None, punch=(), **kw):
    i, j = (lines, lines) if isinstance(lines, int) else lines
    a, b = S.span(i, j)
    if punch: cam = dict(cam or {}, punch=[round(S.rel(a, S.word(w, l)), 2) for w, l in punch])
    d = {"start": a, "end": b, "els": els}
    d.update({"line": i} if i == j else {"lines": [i, j]})
    cam and d.update(cam=cam); d.update(kw); shots.append(d)


def cue(word, line, n=1, shift=0.0):
    return {"cue": word, **({"cueN": n} if n > 1 else {}), "_at": round(S.word(word, line, n) + shift, 2)}


def rel(word, line, first):
    return round(S.rel(S.span(first)[0], S.word(word, line)), 2)


def finish():
    for s in shots:
        for e in s["els"]:
            if "_at" in e: e["t0"] = round(max(0, e.pop("_at") - s["start"]), 2)


CITY = {"type": "city", "sun": .08, "lights": .8, "seed": 9}
ROCK = {"type": "asteroid", "id": "rock", "x": 220, "y": 330, "r": 46, "vx": 150, "vy": 40, "seed": 6, "burn": 1, "dir": .26, "spin": .4}
GLASS_F = {"type": "particles", "kind": "ice", "density": 2.0, "speed": 2.6, "size": 1.4, "z": 1.4}
GLASS_B = {"type": "particles", "kind": "ice", "density": 1.1, "speed": 1.8, "z": .7}

# L0-1 "Stop. The asteroid never hit you."  PAYOFF frame 0: the burning rock over the city, glass already flying, YOU flinching,
#      yellow hook on screen from 0:00 -> flash on "Stop" -> stamp NEVER HIT on "never"
shot((0, 1), [
  CITY, dict(ROCK, x=430, y=560, r=80), GLASS_B, GLASS_F,
  {"type": "astronaut", "id": "you", "x": 760, "y": 1130, "s": 560, "mood": "scared", "pose": "panic", "light": -2.6},
  {"type": "big", "text": "1,500 HURT", "sub": "THE ASTEROID NEVER HIT THE GROUND", "y": .2, "size": 150, "tone": "yellow", "t0": -0.25},
  {"type": "flash", "dur": .45, "a": .7, **cue('Stop.', 0)},
  {"type": "tag", "text": "CHELYABINSK, RUSSIA · 15 FEB 2013", "x": .06, "y": .36, **cue('asteroid', 1)},
  {"type": "pill", "text": "IT EXPLODED ~30 km UP", "x": .1, "y": .42, "tone": "red", **cue('never', 1)}],
  {"shot": "low", "cuts": [{"at": 0, "shot": "low"}, {"at": rel('asteroid', 1, 0), "shot": "eye"}], "shake": 6})
# L2-3 "But 1,500 bled. Why?"  YOU close + glass in front -> counter lands on "bled" -> WHY? stamp on "Why"
shot((2, 3), [
  CITY, GLASS_B, dict(GLASS_F, density=2.6),
  {"type": "astronaut", "id": "you", "x": 560, "y": 1150, "s": 700, "mood": "shock", "pose": "reach", "flip": True},
  {"type": "counter", "label": "INJURED", "from": 0, "to": 1500, "unit": "people", "x": .5, "y": .17,
   "t1": round(S.word('bled.', 2) - S.word('1,500', 2) + .2, 2), **cue('1,500', 2, shift=-.15)},
  {"type": "stamp", "text": "WHY?", "x": .5, "y": .38, "size": 130, "tone": "yellow", **cue('Why?', 3)}],
  {"shot": "track", "cuts": [{"at": 0, "shot": "track"}, {"at": rel('Why?', 3, 2), "shot": "eye"}]}, trans="cut")
# L4 "And here's where it gets human."  a real map: where it happened -> pin pulses on "human"
a4 = S.span(4)[0]
shot(4, [
  {"type": "planet", "kind": "earth", "x": 540, "y": 1300, "r": 760, "lon": 60, "z": .8, "spin": .01, "light": -2.4},
  {"type": "mapview", "title": "WHERE IT HAPPENED", "w": .86, "y": .36, "lon0": 60, "t0": 0,
   "marks": [{"lat": 55.15, "lon": 61.4, "label": "CHELYABINSK", "tone": "red", "pulse": True, "at": rel('human.', 4, 4) - .3}]},
  {"type": "pill", "text": "ABOUT 20 m WIDE · 19 km/s", "x": .12, "y": .5, "tone": "red", **cue('gets', 4)}],
  {"shot": "orbit"})
# L5 "People saw the flash, and they did what you would do."  city, the rock bursts on "flash" -> callout on YOU on "you"
a5 = S.span(5)[0]
shot(5, [
  CITY, dict(ROCK, x=180, y=260, r=40),
  {"type": "astronaut", "id": "you", "x": 800, "y": 1180, "s": 480, "mood": "calm", "pose": "float", "light": -2.6},
  {"type": "flash", "dur": .7, "a": .85, **cue('flash,', 5)},
  {"type": "shockwave", "x": .3, "y": .16, "r": .35, "shake": 0, "flash": False, **cue('flash,', 5)},
  {"type": "pill", "text": "BRIGHTER THAN THE SUN", "x": .06, "y": .3, "tone": "red", **cue('flash,', 5, shift=.2)},
  {"type": "callout", "target": "you", "text": "YOU", "lx": .3, "ly": .46, **cue('you', 5)}],
  {"shot": "high", "cuts": "auto", "every": 1.4})
# L6 "They walked to the window to look."  YOU walks up to the glass: window frame label on "window" -> YOU reaches
shot(6, [
  CITY,
  {"type": "astronaut", "id": "you", "x": 700, "y": 1120, "s": 620, "mood": "calm", "pose": "reach", "flip": True, "vx": -30},
  {"type": "label", "text": "TO THE WINDOW", "x": .5, "y": .2, "size": 54, "tone": "yellow", "underline": True, **cue('window', 6)},
  {"type": "label", "text": "to look", "x": .5, "y": .27, "size": 38, **cue('look.', 6)}],
  {"shot": "track", "cuts": [{"at": 0, "shot": "eye"}, {"at": rel('window', 6, 6), "shot": "low"}]}, trans="cut")
# L7-8 "The flash arrives at the speed of light. The shock wave takes its time."  the mechanism: FLASH -> SHOCK WAVE race
shot((7, 8), [
  CITY,
  {"type": "chain", "y": .34, "steps": [
     {"text": "FLASH", "sub": "speed of light", "at": 0},
     {"text": "SHOCK WAVE", "sub": "takes its time", "at": round(S.word('shock', 8) - S.word('flash', 7), 2), "tone": "red"},
     {"text": "WINDOWS", "sub": "still in one piece...", "at": round(S.word('time.', 8) - S.word('flash', 7), 2), "tone": "red"}], **cue('flash', 7)},
  {"type": "flash", "dur": .4, "a": .6, **cue('flash', 7, shift=.05)},
  {"type": "vector", "x": .2, "y": .52, "dir": "right", "len": 600, "tone": "yellow", "label": "LIGHT: INSTANT", **cue('light.', 7)},
  {"type": "vector", "x": .2, "y": .58, "dir": "right", "len": 180, "tone": "red", "label": "SHOCK WAVE: SLOW", **cue('shock', 8)}],
  {"shot": "tilt-down", "cuts": "auto", "every": 1.5})
# L9 "When it arrived, the windows came in."  shockwave on "arrived" -> glass bursts on "windows" -> YOU tumbles
shot(9, [
  CITY, GLASS_B,
  {"type": "astronaut", "id": "you", "x": 600, "y": 1100, "s": 560, "mood": "scared", "pose": "tumble", "spin": .9, "vx": 120},
  {"type": "shockwave", "x": .5, "y": .4, "r": .75, "shake": 20, **cue('arrived,', 9)},
  dict(GLASS_F, density=3.2, speed=4, **cue('windows', 9)),
  {"type": "stamp", "text": "GLASS", "x": .5, "y": .28, "size": 140, **cue('in.', 9)}],
  {"shot": "crash"}, trans="flash")
# L10 "Around fifteen hundred people needed a doctor, most of them cut by flying glass."  people grid lights up -> pill on "glass"
shot(10, [
  CITY, GLASS_B,
  {"type": "icons", "count": 30, "cols": 6, "icon": "person", "from": 0, "to": 30, "label": "1 ICON = 50 PEOPLE", "big": "1,500",
   "y": .22, "size": 60, "t1a": 0, "t1": round(S.word('doctor,', 10) - S.word('fifteen', 10) + .2, 2), **cue('fifteen', 10)},
  {"type": "pill", "text": "MOSTLY CUT BY FLYING GLASS", "x": .1, "y": .58, "tone": "red", **cue('glass.', 10, shift=-.2)},
  dict(GLASS_F, density=1.6, **cue('flying', 10))],
  {"shot": "eye", "cuts": "auto", "every": 1.6}, trans="cut")
# L11 "Seven thousand two hundred buildings were damaged, across six cities."  counter lands on "hundred" -> six-city map pins
shot(11, [
  CITY,
  {"type": "counter", "label": "BUILDINGS DAMAGED", "from": 0, "to": 7200, "x": .5, "y": .17,
   "t1": round(S.word('buildings', 11) - S.word('Seven', 11), 2), **cue('Seven', 11)},
  {"type": "label", "text": "ACROSS 6 CITIES", "x": .5, "y": .3, "size": 58, "tone": "red", "underline": True, **cue('six', 11)},
  {"type": "astronaut", "id": "you", "x": 760, "y": 1180, "s": 460, "mood": "shock", "pose": "float", "light": -2.6}],
  {"shot": "high", "cuts": [{"at": 0, "shot": "high"}, {"at": rel('damaged,', 11, 11), "shot": "tilt-up"}]})
# L12 "So at this size, the rock doesn't kill you."  the rock in space, size ruler on "size" -> NOT THE ROCK stamp on "doesn't"
shot(12, [
  {"type": "planet", "kind": "earth", "x": 700, "y": 1900, "r": 1100, "lon": 60, "z": .8, "light": -2.4},
  {"type": "asteroid", "id": "rock2", "x": 540, "y": 760, "r": 220, "seed": 6, "spin": .3, "burn": 0},
  {"type": "label", "text": "≈ 20 m · a house-sized rock", "x": .5, "y": .2, "size": 44, "tone": "yellow", **cue('size,', 12)},
  {"type": "scalebar", "x": .72, "y": .4, "w": .22, "dir": "v", "text": "20 m", "t1": .8, "tone": "yellow", **cue('rock', 12)},
  {"type": "stamp", "text": "NOT THE ROCK", "x": .5, "y": .52, "size": 110, "tone": "green", **cue("doesn't", 12)}],
  {"shot": "push", "on": "rock2", "cuts": [{"at": 0, "shot": "push", "on": "rock2"}, {"at": rel("doesn't", 12, 12), "shot": "close", "on": "rock2"}]}, trans="leak")
# L13 "Your own window does."  loop: the hook's picture again -> YOUR OWN WINDOW stamp on "window" -> flows into frame 0
shot(13, [
  CITY, dict(ROCK, x=260, y=340), GLASS_B, GLASS_F,
  {"type": "astronaut", "id": "you", "x": 760, "y": 1130, "s": 560, "mood": "scared", "pose": "panic", "light": -2.6},
  {"type": "stamp", "text": "YOUR OWN WINDOW", "x": .5, "y": .3, "size": 100, **cue('window', 13)}],
  {"shot": "low", "cuts": [{"at": 0, "shot": "eye"}, {"at": rel('window', 13, 13), "shot": "low"}]}, trans="cut", punch=[('own', 13)])

finish()
# the last shot ends 0.8 s after the last word
brand = dict(json.loads(open('brand.json').read()), y=.135)
scene = {"width": 1080, "height": 1920, "fps": 60, "captionStyle": "pill", "title": "Chelyabinsk 2013: What Would Hurt You First?",
         "mood": "tense", "loop": True, "captions": "words.json", "lines": "lines.json", "brand": brand, "shots": shots}
json.dump(scene, open(OUT, 'w'), indent=1); print(f'{OUT}: {len(shots)} shots, {shots[-1]["end"]:.1f}s')
