"""Asteroid Impact: What Would Kill You First at 3 Sizes?  16:9 long video, built line by line from lines.json (Sync pattern).
usage: python3 build.py lines.json scene.json"""
import json, sys, os
sys.path.insert(0, os.path.expanduser('~/orbit-engine/scripts'))
from sync import Sync
S = Sync(sys.argv[1]); OUT = sys.argv[2]
shots = []
EARTH = {"kind": "earth"}
YUC = ["#1d2a14", "#5d6b33", "#9a9a5a", "#46552a", "#33401f", "#1a2210"]   # Yucatan scrub (surface cols)
DARKG = ["#2a1408", "#7a3a18", "#c0642a", "#5a2a10", "#40200c", "#200e06"]


def shot(lines, els, cam=None, punch=(), **kw):
    i, j = (lines, lines) if isinstance(lines, int) else lines
    a, b = S.span(i, j)
    cam = dict(cam or {})
    ground = any(e["type"] in ("city", "surface", "descent") for e in els)
    macro = any(e["type"] == "macro" for e in els)
    if cam.get("cuts", "x") is None: cam.pop("cuts")
    if macro: cam.setdefault("cuts", "auto"); cam.setdefault("every", 2.0)
    elif ground: cam.pop("on", None); cam.setdefault("cuts", "auto"); cam.setdefault("every", 3.0)
    else:
        # composed shot: keep the layout, push in slowly; split into ~4.5 s segments so the punch/push restarts
        d = b - a; n = max(1, round(d / 4.5)); cam["cuts"] = [{"at": round(d * k / n, 2), "shot": cam.get("shot", "push"), "on": "_comp"} for k in range(n)]
        cam.pop("every", None); cam.setdefault("zoomFrom", 1.0); cam.setdefault("zoomTo", 1.12)
    if punch: cam["punch"] = [S.rel(a, S.word(w, l)) for w, l in punch]
    d = {"start": a, "end": b, "els": els}
    d.update({"line": i} if i == j else {"lines": [i, j]})
    d["cam"] = cam; d.update(kw); shots.append(d)
    return a


def cue(word, line, n=1, shift=0.0):
    return {"cue": word, **({"cueN": n} if n > 1 else {}), "_at": round(S.word(word, line, n) + shift, 2)}


def rel(word, line, a, shift=0.0, n=1):
    return round(S.word(word, line, n) - a + shift, 2)


def dur(w1, l1, w2, l2, pad=0.3):
    return round(S.word(w2, l2) - S.word(w1, l1) + pad, 2)


def finish():
    for s in shots:
        for e in s["els"]:
            if "_at" in e: e["t0"] = round(e.pop("_at") - s["start"], 2)
        rng = s.get("lines") or [s.get("line"), s.get("line")]
        if rng[0] is None: continue
        starts = sorted(e.get("t0", 0) for e in s["els"])
        pts = list(s["cam"].get("punch", []))
        for li in range(rng[0], rng[1] + 1):
            ws = S.L[li]["words"]
            for k in range(0, len(ws), 6):
                t = round(ws[k][0] - s["start"], 2)
                if t < 1.0 or t > s["end"] - s["start"] - .5: continue
                if any(abs(t - x) < 1.3 for x in starts + pts): continue
                pts.append(t)
        if pts: s["cam"]["punch"] = sorted(pts); s["cam"].setdefault("punchAmt", .04)


def real(src, credit, tag, word, line, **kw):
    d = {"type": "evidence", "src": src, "credit": credit, "tag": tag, **cue(word, line)}
    d.update({"x": .5, "y": .32, "w": 760, "h": 470}); d.update(kw); return d


# ── COLD OPEN ─────────────────────────────────────────────────────────────────────────
# L0-2 hook: Earth below, the real asteroid of tomorrow drifting by, YOU floating; question on "kill"
shot((0, 2), [
  {"type": "planet", **EARTH, "x": 960, "y": 2350, "r": 1500, "light": -2.2, "z": .8, "spin": .004},
  {"type": "asteroid", "id": "rock", "x": 760, "y": 380, "r": 95, "vx": 22, "spin": .25, "seed": 4},
  {"type": "astronaut", "id": "you", "x": 1450, "y": 560, "s": 230, "mood": "calm", "rot": .2},
  {"type": "you", "lx": 1680, "ly": 300, "t0": .3},
  {"type": "label", "text": "2026 YV · up to 90 m wide", "x": .3, "y": .12, "size": 34, "tone": "yellow", **cue('asteroid', 1)},
  {"type": "big", "text": "WHAT KILLS YOU FIRST?", "size": 120, "y": .5, "tone": "yellow", **cue('kill', 2)}],
  {"shot": "wide>medium", "on": "rock", "cuts": None})
# L3-4 the miss distance (live JPL number) and the Tunguska size class
a = shot((3, 4), [
  {"type": "planet", "id": "earth", **EARTH, "x": 420, "y": 560, "r": 190, "light": -2.6, "spin": .02},
  {"type": "planet", "kind": "moon", "x": 980, "y": 470, "r": 52, "light": -2.6, "z": .9},
  {"type": "asteroid", "x": 1650, "y": 160, "r": 34, "vy": 70, "vx": -10, "spin": .4, "seed": 9},
  {"type": "astronaut", "id": "you", "x": 1250, "y": 760, "s": 180, "mood": "happy", "pose": "wave"},
  {"type": "label", "text": "MOON", "x": .51, "y": .33, "size": 26},
  {"type": "label", "text": "1,021,314 km · 2.66× the Moon's distance", "x": .5, "y": .74, "size": 34, "tone": "yellow", **cue('million', 3)},
  {"type": "tag", "text": "NASA/JPL DATA · CLOSEST APPROACH 21 DEC 2026", "x": .56, "y": .05, **cue('miss', 3)},
  {"type": "stamp", "text": "RELAX", "tone": "green", "x": .84, "y": .3, "size": 90, **cue('relax', 3)},
  {"type": "pill", "text": "SAME SIZE CLASS AS TUNGUSKA, 1908", "x": .05, "y": .16, "tone": "red", **cue('forest', 4)}],
  {"shot": "wide", "on": "earth"})
# L5-9 let one hit, then a bigger one, then the biggest
a = shot((5, 9), [
  {"type": "planet", **EARTH, "x": 960, "y": 1900, "r": 1150, "light": -1.9, "z": .8},
  {"type": "asteroid", "x": 420, "y": 330, "r": 34, "seed": 2, "burnAt": 0, "dir": .9, **cue('one', 6)},
  {"type": "asteroid", "x": 900, "y": 300, "r": 80, "seed": 5, "burnAt": 0, "dir": .9, **cue('bigger', 7)},
  {"type": "asteroid", "x": 1480, "y": 280, "r": 170, "seed": 7, "burnAt": 0, "dir": .9, **cue('biggest', 8)},
  {"type": "astronaut", "id": "you", "x": 1700, "y": 640, "s": 180, "mood": "scared", "pose": "panic"},
  {"type": "label", "text": "SMALL", "x": .22, "y": .5, "size": 30, **cue('one', 6)},
  {"type": "label", "text": "BIGGER", "x": .47, "y": .55, "size": 30, **cue('bigger', 7)},
  {"type": "label", "text": "THE BIGGEST", "x": .77, "y": .6, "size": 30, "tone": "red", **cue('biggest', 8)},
  {"type": "big", "text": "AT EVERY SIZE", "size": 110, "y": .14, "tone": "yellow", **cue('every', 9)}],
  {"shot": "horizon"})
# L10-12 the strange part: it is almost never the rock; tease DART
a = shot((10, 12), [
  {"type": "astronaut", "id": "you", "x": 760, "y": 560, "s": 520, "mood": "shock", "pose": "reach", "rot": -.1},
  {"type": "asteroid", "x": 1500, "y": 330, "r": 120, "seed": 4, "z": .8, "spin": .2},
  {"type": "stamp", "text": "NOT THE ROCK", "x": .7, "y": .25, "size": 90, **cue('never', 11)},
  real("media/PIA25329.jpg", "NASA/Johns Hopkins APL", "ILLUSTRATION · NASA DART, 2022", 'spacecraft', 12, x=.72, y=.34, w=620, h=380)],
  {"shot": "close", "on": "you"}, trans="leak")
# L13 the ladder: from a pebble to a mountain
a = shot(13, [
  {"type": "planet", **EARTH, "x": 960, "y": 2250, "r": 1400, "light": -2.0, "z": .8},
  {"type": "logscale", "title": "THE ASTEROID LADDER", "items": [
     {"exp": -1, "label": "FIST", "size": "10 cm"}, {"exp": 1.3, "label": "HOUSE", "size": "20 m"},
     {"exp": 1.8, "label": "TUNGUSKA", "size": "50-80 m"}, {"exp": 4, "label": "MOUNTAIN", "size": "10 km"}],
   "to": 4, "t0a": .3, "t1": round(S.word('mountain', 13) - S.word('ladder', 13) + .3, 2), **cue('ladder', 13)}],
  {"shot": "push", "cuts": None})

# ── CHAPTER 1: HOW SMALL IS SAFE? ─────────────────────────────────────────────────────
a = shot((14, 16), [
  {"type": "planet", "id": "earth", **EARTH, "x": 960, "y": 1700, "r": 1100, "light": -1.7, "phase": 1.6, "z": .85},
  {"type": "asteroid", "id": "pebble", "x": 700, "y": 250, "r": 22, "vx": 160, "vy": 110, "seed": 11, "dir": .6, "burnAt": rel('glows', 16, 0) - S.span(14)[0], "burnT": .8},
  {"type": "astronaut", "id": "you", "x": 1600, "y": 420, "s": 200, "mood": "calm", "pose": "float"},
  {"type": "chapter", "n": "CHAPTER 1", "text": "HOW SMALL IS SAFE?", "dur": 1.3},
  {"type": "label", "text": "FIST-SIZED ROCK", "x": .3, "y": .12, "size": 34, **cue('fist', 15)},
  {"type": "label", "text": "TENS OF km PER SECOND", "x": .3, "y": .18, "size": 30, "tone": "yellow", **cue('tens', 15)},
  {"type": "pill", "text": "SHOOTING STAR", "x": .62, "y": .1, **cue('shooting', 16)}],
  {"shot": "descend", "on": "earth"})
# L17-20 you've seen one: real fireball photo; no damage, just a wish
a = shot((17, 20), [
  {"type": "city", "sun": .03, "lights": 1, "seed": 3},
  {"type": "particles", "kind": "ember", "density": .25, "z": .7},
  real("media/PIA22825.jpg", "NASA/JPL-Caltech · Terra MISR", "REAL IMAGE · NASA TERRA, 2018 FIREBALL", 'seen', 17, x=.5, y=.3, w=640, h=480),
  {"type": "stamp", "text": "NO DAMAGE", "tone": "green", "x": .8, "y": .22, **cue('damage', 19)},
  {"type": "label", "text": "a piece of space rock, burning away", "x": .5, "y": .74, "size": 32, **cue('piece', 20)}],
  {"shot": "low"})

# ── CHAPTER 2: THE HOUSE-SIZED ROCK (Chelyabinsk) ─────────────────────────────────────
a = shot((21, 23), [
  {"type": "asteroid", "id": "house", "x": 1180, "y": 470, "r": 230, "seed": 6, "spin": .12},
  {"type": "stick", "x": .28, "y": .55, "s": 140, "pose": "stand", "label": "YOU (1.8 m)", **cue('problem', 21)},
  {"type": "chapter", "n": "CHAPTER 2", "text": "THE HOUSE-SIZED ROCK", "dur": 1.3},
  {"type": "scalebar", "x": .62, "y": .74, "w": 460, "text": "≈ 20 m · A HOUSE", "tone": "yellow", **cue('house', 22)}],
  {"shot": "reveal", "on": "house"})
a = shot(24, [
  {"type": "planet", **EARTH, "x": 960, "y": 540, "r": 600, "lon": 60, "z": .8},
  {"type": "mapview", "title": "WHERE IT HIT", "w": .58, "y": .42, "marks": [{"lat": 55.15, "lon": 61.4, "label": "CHELYABINSK", "tone": "red", "pulse": True, "at": rel('Chelyabinsk', 24, S.span(24)[0]) - .2}], **cue('February', 24, shift=-.3)},
  {"type": "tag", "text": "CHELYABINSK, RUSSIA · 15 FEB 2013 · 9:20 AM", "x": .56, "y": .05, **cue('fifteenth', 24)},
  {"type": "label", "text": "ABOUT 20 m WIDE", "x": .5, "y": .74, "size": 34, "tone": "yellow", **cue('meters', 24)}],
  {"shot": "orbit"})
a = shot(25, [
  {"type": "planet", **EARTH, "x": 960, "y": 2000, "r": 1300, "light": -2.0, "z": .8, "lon": 60},
  {"type": "asteroid", "x": 300, "y": 200, "r": 60, "vx": 260, "vy": 90, "seed": 6, "burn": .8, "dir": .33},
  {"type": "counter", "label": "SPEED", "from": 0, "to": 19, "unit": "km/s", "x": .5, "y": .1, "t1": dur('nineteen', 25, 'second', 25, .2), **cue('nineteen', 25, shift=-.15)}],
  {"shot": "flyby", "on": "earth"})
a = shot(26, [
  {"type": "mapview", "title": "AT 19 km/s", "w": .6, "y": .42, "lon0": -95,
   "paths": [{"from": [34.05, -118.24], "to": [40.71, -74.0], "label": "LOS ANGELES → NEW YORK", "tone": "yellow", "at": rel('coast', 26, S.span(26)[0]), "t1": 1.4}], **cue('speed', 26, shift=-.3)},
  {"type": "label", "text": "UNDER 4 MINUTES", "x": .5, "y": .74, "size": 44, "tone": "red", **cue('minutes', 26)}],
  {"shot": "push", "cuts": None})
a = shot((27, 28), [
  {"type": "city", "sun": .1, "lights": .6, "seed": 5},
  {"type": "asteroid", "id": "ch", "x": 200, "y": 120, "r": 40, "vx": 380, "vy": 60, "seed": 6, "burn": 1, "dir": .16, "dur": rel('exploded', 27, 0) - S.span(27)[0]},
  {"type": "label", "text": "≈ 30 km UP", "x": .5, "y": .1, "size": 40, "tone": "yellow", **cue('thirty', 27)},
  {"type": "flash", "dur": .5, **cue('exploded', 27)},
  {"type": "shockwave", "x": .55, "y": .18, "r": .5, "shake": 10, **cue('exploded', 27)},
  {"type": "flash", "dur": .8, "a": .8, **cue('brighter', 28)},
  {"type": "pill", "text": "BRIGHTER THAN THE SUN", "x": .62, "y": .74, "tone": "red", **cue('brighter', 28)}],
  {"shot": "tilt-up"})
a = shot(29, [
  {"type": "city", "sun": .12, "lights": .5, "seed": 5},
  {"type": "icons", "count": 30, "cols": 10, "icon": "dot", "from": 0, "to": 30, "label": "≈ 30 HIROSHIMA BOMBS", "big": "500 kt", "y": .22, "size": 70, "t1a": .1, "t1": dur('around', 29, 'Hiroshima', 29), **cue('around', 29)},
  {"type": "counter", "label": "ENERGY", "from": 0, "to": 500, "unit": "kilotons", "x": .5, "y": .1, "t1": dur('five', 29, 'kilotons', 29, .3), **cue('five', 29, shift=-.15)}],
  {"shot": "extreme"})
a = shot((30, 32), [
  {"type": "city", "sun": .07, "lights": 1, "seed": 9},
  {"type": "astronaut", "id": "you", "x": 1250, "y": 640, "s": 420, "mood": "calm", "pose": "reach", "flip": True},
  {"type": "callout", "target": "you", "text": "YOU, AT THE WINDOW", "lx": .3, "ly": .2, **cue('window', 32)},
  {"type": "label", "text": "the flash", "x": .25, "y": .14, "size": 36, "tone": "yellow", **cue('flash', 31)}],
  {"shot": "track"})
a = shot((33, 35), [
  {"type": "city", "sun": .07, "lights": 1, "seed": 9},
  {"type": "chain", "y": .3, "steps": [
     {"text": "FLASH", "sub": "speed of light", "at": rel('flash', 33, S.span(33)[0])},
     {"text": "SHOCK WAVE", "sub": "takes its time", "at": rel('shock', 34, S.span(33)[0]), "tone": "red"},
     {"text": "WINDOWS", "sub": "come in", "at": rel('windows', 35, S.span(33)[0]), "tone": "red"}], **cue('flash', 33, shift=-.2)},
  {"type": "shockwave", "x": .5, "y": .5, "r": .7, "shake": 18, **cue('windows', 35)},
  {"type": "particles", "kind": "ice", "density": 2.2, "speed": 3, "z": 1.35, **cue('windows', 35)},
  {"type": "particles", "kind": "ice", "density": 1.2, "speed": 2, "z": .7, **cue('windows', 35)}],
  {"shot": "eye"})
a = shot((36, 37), [
  {"type": "macro", "kind": "skin", "effect": "burn", "at": rel('flying', 36, S.span(36)[0]), "t1": 1.4},
  {"type": "counter", "label": "INJURED", "from": 0, "to": 1500, "unit": "people", "x": .25, "y": .1, "t1": dur('fifteen', 36, 'people', 36, .3), **cue('fifteen', 36, shift=-.15)},
  {"type": "pill", "text": "MOSTLY FLYING GLASS", "x": .62, "y": .08, "tone": "red", **cue('glass', 36)},
  {"type": "counter", "label": "BUILDINGS DAMAGED", "from": 0, "to": 7200, "x": .72, "y": .74, "t1": dur('Seven', 37, 'buildings', 37, .3), **cue('Seven', 37, shift=-.15)}],
  {"shot": "close"}, trans="cut")
a = shot((38, 41), [
  {"type": "astronaut", "id": "you", "x": 1250, "y": 720, "s": 520, "mood": "scared", "pose": "panic"},
  {"type": "particles", "kind": "ice", "density": .8, "speed": 1.5, "z": 1.35},
  {"type": "stamp", "text": "YOUR OWN WINDOW", "x": .3, "y": .3, "size": 100, **cue('window', 39)},
  {"type": "pill", "text": "SKY FLASHES? MOVE AWAY FROM THE GLASS", "x": .05, "y": .74, "tone": "green", **cue('away', 41)}],
  {"shot": "medium", "on": "you"})
a = shot((42, 44), [
  {"type": "planet", **EARTH, "x": 960, "y": 2300, "r": 1450, "light": -2.0, "z": .8},
  {"type": "asteroid", "x": 640, "y": 640, "r": 24, "seed": 6, "spin": .3, **cue('small', 42)},
  {"type": "asteroid", "x": 1240, "y": 600, "r": 108, "seed": 4, "spin": .2, **cue('tomorrow', 43)},
  {"type": "compare", "a": "Chelyabinsk, 2013", "b": "2026 YV, tomorrow", "y": .2, "rowH": 120,
   "rows": [{"label": "Width (metres, up to)", "a": 20, "b": 90, "unit": "m", "badge": "UP TO 4×", "at": rel('four', 43, S.span(42)[0]) - rel('small', 42, S.span(42)[0])}], **cue('small', 42)},
  {"type": "big", "text": "WHAT IF IT CAME DOWN?", "size": 110, "y": .58, "tone": "yellow", **cue('happens', 44)}],
  {"shot": "push", "cuts": None}, bg={"top": "#05060e", "bottom": "#1a0d10"})

# ── CHAPTER 3: TOMORROW'S SIZE (Tunguska) ────────────────────────────────────────────
a = shot(45, [
  {"type": "planet", **EARTH, "x": 960, "y": 540, "r": 520, "lon": 100, "z": .8, "spin": .01},
  {"type": "chapter", "n": "CHAPTER 3", "text": "TOMORROW'S SIZE", "dur": 1.3},
  {"type": "mapview", "title": "TUNGUSKA, SIBERIA", "w": .58, "y": .42, "lon0": 100, "marks": [{"lat": 60.9, "lon": 101.9, "label": "TUNGUSKA", "tone": "red", "pulse": True, "at": rel('Tunguska', 45, S.span(45)[0]) - .2}], **cue('June', 45, shift=-.2)},
  {"type": "tag", "text": "TUNGUSKA RIVER · 30 JUNE 1908", "x": .56, "y": .05, **cue('thirtieth', 45)}],
  {"shot": "wide"})
a = shot(46, [
  {"type": "planet", "id": "earth", **EARTH, "x": 960, "y": 2050, "r": 1350, "light": -2.4, "lon": 100, "z": .85},
  {"type": "asteroid", "x": 520, "y": 160, "r": 110, "vx": 70, "vy": 60, "seed": 8, "dir": .7, "burnAt": 1.5, "burnT": 2},
  {"type": "label", "text": "STONY · 50-80 m WIDE", "x": .7, "y": .12, "size": 34, **cue('stony', 46)},
  {"type": "counter", "label": "SPEED", "from": 0, "to": 55000, "unit": "km/h", "x": .72, "y": .74, "t1": dur('fifty-five', 46, 'hour', 46, .2), **cue('fifty-five', 46, shift=-.15)}],
  {"shot": "looming", "on": "earth"})
a = shot((47, 49), [
  {"type": "planet", **EARTH, "x": 960, "y": 2600, "r": 2000, "light": -1.8, "lon": 100, "z": .8},
  {"type": "asteroid", "x": 960, "y": 330, "r": 70, "seed": 8, "burn": 1, "dir": 1.3, "vy": 20, "dur": rel('apart', 48, 0) - S.span(47)[0]},
  {"type": "flash", "dur": .5, **cue('apart', 48)},
  {"type": "shockwave", "x": .5, "y": .33, "r": .8, "shake": 16, **cue('apart', 48)},
  {"type": "label", "text": "10-15 km UP · NEVER HIT THE GROUND", "x": .5, "y": .1, "size": 34, "tone": "yellow", **cue('ten', 48)},
  {"type": "counter", "label": "AT LEAST", "from": 0, "to": 600, "unit": "× HIROSHIMA", "x": .8, "y": .45, "t1": dur('six', 49, 'Hiroshima', 49, .3), **cue('six', 49, shift=-.15)},
  {"type": "pill", "text": "10-30 MEGATONS", "x": .05, "y": .2, "tone": "red", **cue('megatons', 49)}],
  {"shot": "horizon"})
a = shot((50, 53), [
  {"type": "city", "id": "city", "sun": .09, "lights": .3, "seed": 12, "wind": 1, "collapseAt": rel('lying', 53, S.span(50)[0])},
  {"type": "shockwave", "x": .1, "y": .35, "r": .9, "shake": 12, **cue('blast', 50)},
  {"type": "label", "text": "≈ 2,000 km² FLATTENED", "x": .5, "y": .1, "size": 44, "tone": "red", **cue('flattened', 50)},
  {"type": "label", "text": "BIGGER THAN A LARGE CITY", "x": .5, "y": .17, "size": 30, **cue('city', 51)},
  {"type": "particles", "kind": "dust", "density": 1.4, "speed": 2.4, "z": 1.35, **cue('lying', 53)}],
  {"shot": "high"})
a = shot(54, [
  {"type": "particles", "kind": "dust", "density": 2, "speed": 3, "z": .7},
  {"type": "astronaut", "id": "you", "x": 700, "y": 540, "s": 380, "mood": "scared", "pose": "tumble", "vx": 120, "spin": 1.4},
  {"type": "vector", "x": .12, "y": .45, "dir": "right", "len": 420, "tone": "red", "label": "BLAST WIND", **cue('wind', 54)},
  {"type": "particles", "kind": "dust", "density": 1.6, "speed": 3.5, "z": 1.4}],
  {"shot": "profile", "on": "you"}, bg={"top": "#2a1d14", "bottom": "#7a5a3c"})
a = shot((55, 56), [
  {"type": "macro", "kind": "bone", "effect": "fracture", "at": rel('throws', 55, S.span(55)[0]), "t1": 1.0},
  {"type": "stamp", "text": "THE BLAST WAVE", "x": .5, "y": .2, "size": 100, **cue('blast', 56)}],
  {"shot": "close"}, trans="cut")
a = shot((57, 59), [
  {"type": "planet", **EARTH, "x": 1500, "y": 620, "r": 330, "light": -2.6, "z": .8, "spin": .02},
  {"type": "stamp", "text": "GOOD NEWS", "tone": "green", "x": .25, "y": .16, **cue('good', 57)},
  {"type": "astronaut", "id": "you", "x": 1500, "y": 260, "s": 170, "mood": "happy", "pose": "wave"},
  {"type": "timeline", "label": "HOW OFTEN, ON AVERAGE", "log": True, "fmt": "none", "range": [1, 10000], "y": .6, "x": .45, "w": .8,
   "items": [{"v": 30, "label": "CHELYABINSK-SIZED", "sub": "every 10-100 years", "at": rel('Chelyabinsk-sized', 59, S.span(57)[0]) - rel("NASA's", 58, S.span(57)[0])},
             {"v": 3000, "label": "TUNGUSKA-SIZED", "sub": "every few thousand years", "at": rel('Tunguska', 58, S.span(57)[0]) - rel("NASA's", 58, S.span(57)[0]), "tone": "red"}], **cue("NASA's", 58)}],
  {"shot": "dutch"})
a = shot((60, 62), [
  {"type": "planet", **EARTH, "x": 960, "y": 540, "r": 700, "lon": -111, "z": .8},
  {"type": "stamp", "text": "NO CRATER", "x": .5, "y": .2, **cue('hole', 61)},
  real("media/meteor_crater.jpg", "NASA/JSC · ISS Expedition 74", "REAL IMAGE · NASA ISS, 2026 · METEOR CRATER, ARIZONA", 'crater', 62, x=.5, y=.36, w=700, h=470)],
  {"shot": "extreme"})

# ── CHAPTER 4: WHEN THE BIG ONE LANDS (Chicxulub) ────────────────────────────────────
a = shot((63, 65), [
  {"type": "planet", "id": "earth", **EARTH, "x": 1300, "y": 700, "r": 520, "light": -2.4, "lon": -89, "z": .85},
  {"type": "asteroid", "id": "big", "x": 520, "y": 380, "r": 260, "seed": 13, "spin": .08, "vx": 25},
  {"type": "chapter", "n": "CHAPTER 4", "text": "WHEN THE BIG ONE LANDS", "dur": 1.3},
  {"type": "label", "text": "66 MILLION YEARS AGO", "x": .27, "y": .12, "size": 38, "tone": "yellow", **cue('sixty-six', 64)},
  {"type": "pill", "text": "NOW: YUCATAN, MEXICO", "x": .62, "y": .1, **cue('Mexico', 64)},
  {"type": "big", "text": "10 km", "size": 220, "x": .27, "y": .8, "tone": "red", **cue('Ten', 65), "cueN": 2}],
  {"shot": "wide>medium", "on": "big"})
a = shot(66, [
  {"type": "meters", "title": "HOW TALL, STANDING ON THE GROUND", "y": .5, "bars": [
     {"label": "MOUNT EVEREST", "level": .885, "note": "8.8 km", "at": rel('Everest', 66, S.span(66)[0]) - rel('bottom', 66, S.span(66)[0]) - .4},
     {"label": "THE ROCK", "level": 1, "note": "10 km", "at": 0}], **cue('bottom', 66)},
  {"type": "stick", "x": .12, "y": .8, "s": 50, "pose": "panic", "label": "you", **cue('top', 66)},
  {"type": "astronaut", "id": "you", "x": 1700, "y": 760, "s": 160, "mood": "shock", "pose": "panic"}],
  {"shot": "tilt-up", "cuts": None}, bg={"top": "#0b1020", "bottom": "#2a3a5a"})
a = shot((67, 68), [
  {"type": "asteroid", "x": 960, "y": 520, "r": 300, "seed": 13, "burn": .9, "dir": .7, "spin": .1},
  {"type": "counter", "label": "IMPACT SPEED", "from": 0, "to": 20, "unit": "km/s", "x": .2, "y": .1, "t1": dur('twenty', 67, 'second', 67, .2), **cue('twenty', 67, shift=-.15)},
  {"type": "counter", "label": "ENERGY", "from": 1, "to": 100, "unit": "teratons of TNT", "x": .75, "y": .1, "t1": dur('hundred', 67, 'TNT', 67, .3), **cue('hundred', 67, shift=-.15)},
  {"type": "big", "text": "100,000,000 MEGATONS", "size": 110, "y": .74, "tone": "yellow", **cue('hundred', 68), "cueN": 2}],
  {"shot": "crash"})
a = shot(69, [
  {"type": "planet", "id": "earth", **EARTH, "x": 960, "y": 2300, "r": 1600, "light": -2.0, "lon": -89, "z": .85},
  {"type": "asteroid", "x": 520, "y": 160, "r": 120, "seed": 13, "burn": 1, "dir": .87, "vx": 110, "vy": 150},
  {"type": "vector", "x": .3, "y": .18, "dir": 50, "len": 380, "tone": "yellow", "label": "45-60° ANGLE", **cue('angle', 69)},
  {"type": "label", "text": "58× THE SPEED OF SOUND", "x": .72, "y": .12, "size": 38, "tone": "red", **cue('fifty-eight', 69)}],
  {"shot": "descend", "on": "earth"})
a = shot(70, [
  {"type": "surface", "kind": "mars", "cols": YUC, "rocks": True, "seed": 4},
  {"type": "impact", "x": 960, "y": 760, "s": 340, "fall": .7, "shake": 26, "_at": round(S.word('punched', 70) - .7, 2)},
  {"type": "shockwave", "x": .5, "y": .7, "r": .9, "shake": 20, **cue('punched', 70)},
  {"type": "label", "text": "HOLE: 100 km WIDE · 30 km DEEP", "x": .5, "y": .1, "size": 40, "tone": "yellow", **cue('wide', 70)}],
  {"shot": "low"})
a = shot(71, [
  {"type": "planet", **EARTH, "x": 960, "y": 540, "r": 620, "lon": -89, "z": .8},
  real("media/PIA03381.jpg", "NASA/JPL-Caltech · SRTM", "REAL DATA · NASA SHUTTLE RADAR, 2003 · YUCATAN", 'buried', 71, x=.5, y=.34, w=740, h=470),
  {"type": "label", "text": "CRATER TODAY: ≈ 180 km WIDE", "x": .5, "y": .74, "size": 40, "tone": "yellow", **cue('eighty', 71)}],
  {"shot": "orbit"})
a = shot((72, 74), [
  {"type": "surface", "kind": "mars", "cols": YUC, "seed": 9, "heat": 2},
  {"type": "astronaut", "id": "you", "x": 1200, "y": 620, "s": 380, "mood": "calm", "pose": "float"},
  {"type": "you", "lx": 1500, "ly": 260, **cue('standing', 73)},
  {"type": "big", "text": "WHERE ARE YOU STANDING?", "size": 100, "y": .16, "tone": "yellow", **cue('depends', 74)}],
  {"shot": "eye"}, trans="leak")
a = shot((75, 77), [
  {"type": "planet", **EARTH, "x": 960, "y": 540, "r": 640, "lon": -89, "z": .8},
  {"type": "mapview", "title": "WHAT KILLS YOU FIRST, BY DISTANCE", "w": .6, "y": .42, "lon0": -60,
   "marks": [{"lat": 21.3, "lon": -89.5, "label": "IMPACT", "tone": "red", "pulse": True, "at": 0}],
   "flow": {"dir": "east", "at": rel('winds', 77, S.span(75)[0]), "lat0": 5, "lat1": 40, "tone": "red", "label": "SUPERHEATED WINDS"}, **cue('impact', 75)},
  {"type": "pill", "text": "NEAR THE IMPACT: GONE INSTANTLY", "x": .05, "y": .74, "tone": "red", **cue('gone', 76)},
  {"type": "label", "text": "OVER 1,000 km/h · OUT TO ~1,000 km", "x": .68, "y": .74, "size": 30, "tone": "yellow", **cue('faster', 77)}],
  {"shot": "push", "every": 4})
a = shot((78, 79), [
  {"type": "planet", **EARTH, "x": 960, "y": 1900, "r": 1300, "light": -2.2, "lon": -80, "z": .8},
  {"type": "scalebar", "dir": "v", "x": .22, "y": .5, "w": 380, "from": 0, "to": 1.5, "unit": "km", "decimals": 1, "t1": 1, **cue('tsunami', 78)},
  {"type": "label", "text": "TSUNAMI", "x": .22, "y": .15, "size": 40, "tone": "red", **cue('tsunami', 78)},
  {"type": "gauge", "label": "EARTHQUAKE", "from": 0, "to": 11, "min": 0, "max": 12, "x": .72, "y": .5, "r": 170, "mark": {"v": 9, "label": "9"}, "t1": dur('nine', 79, 'eleven', 79, .3), **cue('nine', 79, shift=-.2)}],
  {"shot": "looming"})
a = shot((80, 82), [
  {"type": "surface", "kind": "mars", "cols": DARKG, "seed": 2, "heat": 3},
  {"type": "astronaut", "id": "you", "x": 760, "y": 640, "s": 360, "mood": "calm", "pose": "float", "rot": -.1},
  {"type": "label", "text": "THE OTHER SIDE OF THE WORLD", "x": .5, "y": .1, "size": 34, **cue('far', 80)},
  {"type": "particles", "kind": "ember", "density": 1.4, "speed": 1.6, "dir": 1.4, "z": .7, **cue('look', 81)},
  {"type": "particles", "kind": "ember", "density": 1, "speed": 2.2, "dir": 1.4, "z": 1.35, **cue('rained', 82)},
  {"type": "counter", "label": "MOLTEN ROCK THROWN UP", "from": 0, "to": 25, "unit": "trillion tons", "x": .72, "y": .1, "t1": dur('twenty-five', 82, 'tons', 82, .3), **cue('twenty-five', 82, shift=-.15)}],
  {"shot": "tilt-up", "on": "you"})
a = shot(83, [
  {"type": "surface", "kind": "mars", "cols": DARKG, "seed": 7, "heat": 6, "volcano": .7},
  {"type": "particles", "kind": "ember", "density": 1.8, "speed": 1.4, "z": .7},
  {"type": "pie", "title": "WORLD'S FORESTS", "x": .5, "y": .38, "r": 200, "slices": [{"v": 70, "label": "MAY HAVE BURNED", "col": "#FF3B30"}, {"v": 30, "label": "", "col": "#3a5a2a"}], **cue('fire', 83)},
  {"type": "particles", "kind": "ember", "density": 1, "speed": 2, "z": 1.35}],
  {"shot": "high"})
a = shot(84, [
  {"type": "macro", "kind": "skin", "effect": "burn", "at": rel('heat', 84, S.span(84)[0]), "t1": 1.8},
  {"type": "label", "text": "THE SKY BECOMES THE HEATER", "x": .5, "y": .1, "size": 40, "tone": "red", **cue('sky', 84)}],
  {"shot": "extreme"}, trans="cut")
a = shot((85, 87), [
  {"type": "planet", **EARTH, "x": 960, "y": 540, "r": 380, "light": -2.2, "phase": .9, "phaseTo": 2.3, "sweep": 3, "z": .9, "t0": 0},
  {"type": "particles", "kind": "ember", "density": 1.2, "z": .7},
  {"type": "particles", "kind": "acid", "density": 1, "z": 1.35, **cue('acid', 86)},
  {"type": "frost", "amount": .55, "t1": 1.6, **cue('temperatures', 86)},
  {"type": "icons", "count": 100, "cols": 20, "from": 100, "to": 30, "icon": "dot", "label": "SPECIES", "caption": "~70% DIED OUT", "y": .12, "size": 30, "t1a": round(S.word('seventy', 87) - S.span(85)[0], 2), "t1": round(S.word('seventy', 87) - S.span(85)[0] + 1.6, 2), "t0": 0}],
  {"shot": "reveal"})

# ── CHAPTER 5: THE SURVIVAL GAME ─────────────────────────────────────────────────────
A5 = S.span(88)[0]
opt_all = [("Run", 'run', 90, 'out', 92), ("Stay indoors, away from windows", 'stay', 93, None, None), ("Get on a boat", 'boat', 95, 'toy', 96),
           ("Duck under a desk", 'desk', 97, 'gesture', 98), ("Go to the far side", 'far', 99, 'everyone', 100)]
def options(shot_start, verdict=None):
    it = []
    for txt, w, l, wo, lo in opt_all:
        d = {"text": txt, "at": round(S.word(w, l) - shot_start, 2)}
        if wo: d["out"] = round(S.word(wo, lo) - shot_start, 2)
        it.append(d)
    o = {"type": "options", "title": "THE SURVIVAL GAME", "x": .06, "y": .14, "items": it, "t0": 0}
    if verdict: o["verdict"] = verdict
    return o
a = shot((88, 92), [
  {"type": "city", "sun": .08, "lights": .4, "seed": 21},
  {"type": "asteroid", "x": 1300, "y": 120, "r": 70, "vx": 160, "vy": 70, "seed": 13, "burn": 1, "dir": .4},
  {"type": "astronaut", "id": "you", "x": 1380, "y": 640, "s": 360, "mood": "scared", "pose": "panic", "vx": -40},
  {"type": "chapter", "n": "CHAPTER 5", "text": "THE SURVIVAL GAME", "dur": 1.3},
  options(A5), {"type": "stamp", "text": "TOO FAST", "x": .72, "y": .3, **cue('seconds', 91)}],
  {"shot": "track", "on": "you"})
a = shot((93, 96), [
  {"type": "planet", **EARTH, "x": 1450, "y": 1400, "r": 900, "light": -2.0, "lon": -40, "z": .8},
  options(S.span(93)[0]),
  {"type": "stamp", "text": "BEST PLAN", "tone": "green", "x": .75, "y": .22, **cue('best', 94)},
  {"type": "stamp", "text": "BATH TOY", "tone": "yellow", "x": .75, "y": .5, **cue('toy', 96)}],
  {"shot": "dutch"})
a = shot((97, 100), [
  {"type": "astronaut", "id": "you", "x": 1400, "y": 560, "s": 440, "mood": "dead", "pose": "float", "rot": -.9},
  {"type": "particles", "kind": "ember", "density": .9, "z": .7},
  options(S.span(97)[0], {"text": "Nothing works on the big one", "at": rel('everyone', 100, S.span(97)[0], .3)}),
  {"type": "stamp", "text": "NICE GESTURE", "tone": "yellow", "x": .74, "y": .2, **cue('gesture', 98)}],
  {"shot": "medium", "on": "you"}, bg={"top": "#120604", "bottom": "#3a1408"})
a = shot((101, 104), [
  {"type": "planet", **EARTH, "x": 960, "y": 2000, "r": 1200, "light": -2.0, "z": .8},
  {"type": "asteroid", "x": 330, "y": 470, "r": 55, "seed": 2, "spin": .3, **cue('answer', 101)},
  {"type": "asteroid", "x": 960, "y": 470, "r": 105, "seed": 8, "spin": .2, **cue('city-sized', 103)},
  {"type": "asteroid", "x": 1580, "y": 470, "r": 170, "seed": 13, "spin": .1, **cue('giant', 104)},
  {"type": "label", "text": "SMALL ROCK", "x": .17, "y": .2, "size": 34, **cue('small', 102)},
  {"type": "label", "text": "THE GLASS", "x": .17, "y": .68, "size": 54, "tone": "red", **cue('glass', 102)},
  {"type": "label", "text": "CITY-SIZED", "x": .5, "y": .2, "size": 34, **cue('city-sized', 103)},
  {"type": "label", "text": "THE BLAST", "x": .5, "y": .68, "size": 54, "tone": "red", **cue('blast', 103)},
  {"type": "label", "text": "THE GIANT", "x": .82, "y": .2, "size": 34, **cue('giant', 104)},
  {"type": "label", "text": "HEAT, THEN DARK", "x": .82, "y": .68, "size": 54, "tone": "red", **cue('heat', 104)}],
  {"shot": "dutch"})

# ── CHAPTER 6: WE HIT BACK (DART + Hera) ─────────────────────────────────────────────
a = shot((105, 106), [
  {"type": "asteroid", "id": "didy", "x": 1250, "y": 560, "r": 240, "seed": 17, "spin": .1, "light": -2.8},
  {"type": "asteroid", "id": "dimo", "x": 700, "y": 380, "r": 70, "seed": 23, "spin": .2, "light": -2.8},
  {"type": "astronaut", "id": "you", "x": 380, "y": 700, "s": 300, "mood": "happy", "pose": "wave"},
  {"type": "chapter", "n": "CHAPTER 6", "text": "WE HIT BACK", "dur": 1.3},
  {"type": "stamp", "text": "WE HIT BACK", "tone": "green", "x": .5, "y": .18, **cue('back', 106)}],
  {"shot": "wide", "on": "didy"}, trans="leak", calm=True)
a = shot((107, 108), [
  {"type": "asteroid", "id": "didy", "x": 1400, "y": 640, "r": 260, "seed": 17, "spin": .1, "light": -2.8, "z": .85},
  {"type": "asteroid", "id": "dimo", "x": 880, "y": 420, "r": 80, "seed": 23, "spin": .2, "light": -2.8},
  {"type": "tag", "text": "DART · 26 SEPT 2022", "x": .56, "y": .05, **cue('twenty-sixth', 107)},
  {"type": "label", "text": "570 kg SPACECRAFT", "x": .3, "y": .14, "size": 34, **cue('kilogram', 107)},
  {"type": "rocket", "x": 200, "y": 150, "s": 60, "rot": 2.0, "vx": 120, "vy": 48, **cue('DART', 107)},
  {"type": "counter", "label": "IMPACT SPEED", "from": 0, "to": 22000, "unit": "km/h", "x": .2, "y": .5, "t1": dur('twenty-two', 108, 'hour', 108, .2), **cue('twenty-two', 108, shift=-.15), "cueN": 2},
  {"type": "flash", "dur": .4, **cue('hit', 108)},
  {"type": "shockwave", "from": "dimo", "r": .3, "shake": 10, **cue('hit', 108)}],
  {"shot": "flyby", "on": "dimo"})
a = shot((109, 112), [
  {"type": "asteroid", "x": 1450, "y": 560, "r": 200, "seed": 17, "spin": .1, "light": -2.8, "z": .85},
  {"type": "astronaut", "id": "you", "x": 1250, "y": 250, "s": 170, "mood": "shock", "pose": "reach"},
  {"type": "label", "text": "BEFORE: 11 h 55 min PER ORBIT", "x": .3, "y": .12, "size": 34, **cue('eleven', 109)},
  {"type": "gauge", "label": "ORBIT CHANGE (SECONDS)", "from": 0, "to": 1920, "min": 0, "max": 2100, "x": .3, "y": .55, "r": 190,
   "mark": {"v": 73, "label": "GOAL 73 s"}, "t1": 1.2, **cue('changed', 111)},
  {"type": "label", "text": "GOAL: 73 SECONDS", "x": .3, "y": .2, "size": 30, "tone": "yellow", **cue('seventy-three', 110)},
  {"type": "label", "text": "RESULT: 32 MINUTES", "x": .3, "y": .74, "size": 40, "tone": "green", **cue('thirty-two', 111)},
  {"type": "stamp", "text": "25× THE GOAL", "tone": "green", "x": .72, "y": .22, **cue('twenty-five', 112)}],
  {"shot": "profile"})
a = shot((113, 115), [
  {"type": "asteroid", "id": "dimo", "x": 960, "y": 560, "r": 300, "seed": 23, "light": -2.8, "spin": .05},
  {"type": "tag", "text": "HERA (ESA) · RESULTS 25 NOV 2026", "x": .56, "y": .05, **cue('Hera', 113)},
  {"type": "callout", "target": "dimo", "text": "CRATER THE SIZE OF A STADIUM", "sub": "across the whole width", "lx": .25, "ly": .15, **cue('crater', 114)},
  {"type": "label", "text": "STILL TUMBLING", "x": .8, "y": .14, "size": 36, "tone": "yellow", **cue('tumbling', 115)},
  {"type": "particles", "kind": "dust", "density": .6, "speed": .3, "size": 2.2, "z": .7, **cue('boulders', 115)},
  {"type": "label", "text": "HUNDREDS OF BOULDERS IN ORBIT", "x": .78, "y": .74, "size": 30, **cue('hundreds', 115)}],
  {"shot": "orbit", "on": "dimo"})
a = shot(116, [
  {"type": "asteroid", "x": 1700, "y": 230, "r": 100, "seed": 23, "light": -2.8, "spin": .4, "z": .8},
  {"type": "asteroid", "x": 260, "y": 860, "r": 170, "seed": 17, "light": -2.8, "spin": .05, "z": .85},
  {"type": "timeline", "label": "HERA AT THE ASTEROIDS", "fmt": "none", "range": [0, 3], "y": .45, "w": .8,
   "items": [{"v": 0, "label": "NOV 2026", "sub": "arrives, 25-30 km out", "at": 0},
             {"v": 1, "label": "DEC 2026", "sub": "moves in to ~13 km", "at": rel('thirteen', 116, S.span(116)[0]) - rel('month', 116, S.span(116)[0])},
             {"v": 2.4, "label": "JAN 2027", "sub": "Juventas + Milani released", "at": rel('Juventas', 116, S.span(116)[0]) - rel('month', 116, S.span(116)[0]), "tone": "green"}], **cue('month', 116)}],
  {"shot": "push", "every": 4})
a = shot((117, 118), [
  {"type": "planet", **EARTH, "x": 960, "y": 1900, "r": 1200, "light": -2.0, "z": .8},
  {"type": "astronaut", "id": "you", "x": 960, "y": 360, "s": 300, "mood": "happy", "pose": "wave"},
  {"type": "pill", "text": "NEVER A DANGER TO EARTH", "x": .05, "y": .1, "tone": "green", **cue('danger', 117)},
  {"type": "stamp", "text": "TEST PASSED", "tone": "green", "x": .75, "y": .22, **cue('passed', 118)}],
  {"shot": "low", "on": "you"})
a = shot((119, 120), [
  {"type": "planet", **EARTH, "x": 960, "y": 2100, "r": 1250, "light": -2.0, "z": .8},
  real("media/PIA24565.jpg", "NASA/JPL-Caltech", "DIAGRAM · NASA/JPL · ORBITS OF NEAR-EARTH ASTEROIDS", 'passes', 119, x=.5, y=.4, w=820, h=560),
  {"type": "counter", "label": "PASSED WITHIN 7.5 MILLION km, DEC 18-19", "from": 0, "to": 5, "unit": "asteroids", "x": .7, "y": .62, "t1": .8, **cue('five', 120)}],
  {"shot": "reveal", "every": 4}, bg={"top": "#030510", "bottom": "#0b1530"})
a = shot(121, [
  {"type": "planet", "id": "earth", **EARTH, "x": 520, "y": 560, "r": 160, "light": -2.6, "spin": .02},
  {"type": "planet", "kind": "moon", "x": 1480, "y": 520, "r": 44, "light": -2.6, "z": .9},
  {"type": "asteroid", "x": 1000, "y": 120, "r": 22, "vy": 60, "seed": 31, "spin": .5},
  {"type": "astronaut", "id": "you", "x": 980, "y": 640, "s": 160, "mood": "calm", "pose": "float"},
  {"type": "label", "text": "2026 YP · 27 DEC · 1.41× THE MOON'S DISTANCE", "x": .5, "y": .74, "size": 32, "tone": "yellow", **cue('twenty-seventh', 121)}],
  {"shot": "medium", "on": "earth"})
a = shot((122, 123), [
  {"type": "planet", **EARTH, "x": 960, "y": 2350, "r": 1500, "light": -2.2, "z": .8, "spin": .004},
  {"type": "asteroid", "id": "rock", "x": 700, "y": 360, "r": 95, "vx": 40, "spin": .25, "seed": 4},
  {"type": "label", "text": "2026 YV · 21 DEC · 1,021,314 km", "x": .5, "y": .1, "size": 36, "tone": "yellow", **cue('visitor', 122)},
  {"type": "stamp", "text": "SAFE", "tone": "green", "x": .75, "y": .3, **cue('safe', 123)}],
  {"shot": "flyby", "on": "rock"})
a = shot((124, 126), [
  {"type": "astronaut", "id": "you", "x": 640, "y": 520, "s": 440, "mood": "happy", "pose": "float", "rot": .15},
  {"type": "asteroid", "x": 1450, "y": 470, "r": 150, "seed": 4, "spin": .3},
  {"type": "label", "text": "THE WINDOW", "x": .7, "y": .12, "size": 38, **cue('window', 125)},
  {"type": "label", "text": "THE WIND", "x": .7, "y": .19, "size": 38, **cue('wind', 125)},
  {"type": "label", "text": "THE SKY", "x": .7, "y": .26, "size": 38, **cue('sky', 125)},
  {"type": "stamp", "text": "WORRIED?", "tone": "yellow", "x": .75, "y": .74, "size": 80, **cue('worried', 126)}],
  {"shot": "wide>medium", "on": "you"}, trans="leak", calm=True)
a = shot((127, 128), [
  {"type": "planet", **EARTH, "x": 960, "y": 2150, "r": 1250, "light": -2.0, "z": .8},
  {"type": "sun", "x": 1750, "y": 120, "r": 40, "z": .7},
  {"type": "lineup", "y": .5, "gap": 40, "items": [
     {"kind": k, "r": r, "label": k.upper(), "at": i * .35} for i, (k, r) in enumerate([("mercury", 40), ("venus", 70), ("earth", 72), ("mars", 50), ("jupiter", 150), ("saturn", 130), ("uranus", 95), ("neptune", 92)])], **cue('surviving', 127)},
  {"type": "label", "text": "WATCH NEXT: HOW LONG COULD YOU SURVIVE ON ALL 8 PLANETS?", "x": .5, "y": .14, "size": 36, "tone": "yellow", **cue('wait', 127)}],
  {"shot": "orbit", "every": 4})
finish()
# End screen: 20 s clean (YouTube end-screen boxes go in the WATCH NEXT box and on the right)
end0 = shots[-1]["end"]
shots.append({"start": end0, "end": round(end0 + 20, 2), "line": 128, "trans": "fade", "calm": True,
  "els": [{"type": "planet", **EARTH, "x": 960, "y": 1500, "r": 560, "light": -2.4, "z": .8, "spin": .01},
          {"type": "endcard", "text": "THANKS FOR WATCHING", "ask": "Which asteroid size scares you most?"},
          {"type": "label", "text": "HOW LONG COULD YOU SURVIVE ON ALL 8 PLANETS?", "x": .755, "y": .66, "size": 22}],
  "cam": {"shot": "wide", "zoomFrom": 1.0, "zoomTo": 1.08, "cuts": [{"at": 0, "shot": "wide", "on": "_comp"}, {"at": 7, "shot": "wide", "on": "_comp"}, {"at": 14, "shot": "wide", "on": "_comp"}]}})

brand = json.loads(os.popen('cd ~/orbit-engine && ORBIT_HOME=/home/claude/spacelive-videos/data ORBIT_SERIES=/home/claude/spacelive-videos/data/_series.json python3 scripts/series.py brand "Kill You First"').read())
scene = {"width": 1920, "height": 1080, "fps": 30, "title": "Asteroid Impact: What Would Kill You First at 3 Sizes?", "mood": "dread",
         "captions": "words.json", "captionSize": 64, "lines": "lines.json", "brand": brand, "shots": shots}
json.dump(scene, open(OUT, 'w'), indent=1); print(f'{OUT}: {len(shots)} shots, {shots[-1]["end"]:.1f}s')
