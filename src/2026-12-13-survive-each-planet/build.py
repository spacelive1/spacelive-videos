"""How Long Could You Survive on All 8 Planets? 16:9 long video, Orbit 2D realistic look, built line by line with Sync.
usage: python3 build.py lines.json scene.json
Beat sheet: each shot() names the lines it covers (found by a phrase from the line) and every element that lands on a word
gets cue('word', line). No character (house rule): places, NASA photos, explainers, number-objects, the body hologram."""
import json, sys, os
sys.path.insert(0, os.path.expanduser('~/orbit-engine/scripts'))
from sync import Sync
S = Sync(sys.argv[1]); OUT = sys.argv[2]
N = len(S.L)
shots = []


def L(phrase):
    if isinstance(phrase, int): return phrase
    hits = [i for i in range(N) if phrase.lower() in S.text(i).lower()]
    if len(hits) != 1: raise SystemExit(f'phrase {phrase!r} matched lines {hits}')
    return hits[0]


def shot(first, last, els, cam=None, punch=(), **kw):
    i, j = L(first), L(last) if last else L(first)
    a, b = S.span(i, j)
    cam = dict(cam or {})
    if punch: cam['punch'] = [S.rel(a, S.word(w, L(p))) for w, p in punch]
    d = {"start": a, "end": b, "els": els}
    d.update({"line": i} if i == j else {"lines": [i, j]})
    d['cam'] = cam; d.update(kw); shots.append(d)


def cue(word, phrase, n=1, shift=0.0):
    return {"cue": word, **({"cueN": n} if n > 1 else {}), "_at": round(S.word(word, L(phrase), n) + shift, 2)}


def at(word, phrase, n=1, shift=0.0):
    return round(S.word(word, L(phrase), n) + shift, 2)


def finish():
    for s in shots:
        for e in s["els"]:
            if "_at" in e: e["t0"] = round(e.pop("_at") - s["start"], 2)
            for k in ("_t1abs",):
                if k in e: e["t1"] = round(e.pop(k) - (s["start"] + e["t0"]), 2)
            if "_durabs" in e: e["dur"] = round(e.pop("_durabs") - (s["start"] + e.get("t0", 0)), 2)
            for k in list(e):
                if k.startswith('_rel_'):     # absolute time -> seconds after the element starts
                    e[k[5:]] = round(e.pop(k) - (s["start"] + e.get("t0", 0)), 2)


def rel_in(word, phrase, n=1, shift=0.0):
    """absolute time of a word, converted later to element-relative (for at / dead / stampAt fields)."""
    return round(S.word(word, L(phrase), n) + shift, 2)


SUN_L = -2.6
board_rows = []   # survival board grows chapter by chapter


def board(bars, **kw):
    return {"type": "meters", "title": "SURVIVAL BOARD · NO SUIT", "bars": bars, "x": .5, "y": .38, **kw}


# ───────────────────────────── COLD OPEN ─────────────────────────────
# L "You'd black out..." Mars close, a frame-1 yellow hook, the blackout timer runs to 15 on "seconds"
shot("You'd black out", None, [
    {"type": "planet", "id": "mars", "kind": "mars", "x": 1250, "y": 560, "r": 430, "light": SUN_L, "spin": .02},
    {"type": "particles", "kind": "dust", "density": .5, "z": 1.35},
    {"type": "big", "text": "15 SECONDS", "sub": "ON MARS, WITHOUT A SUIT", "x": .28, "y": .3, "size": 150, "tone": "yellow", "t0": -0.25},
    {"type": "timer", "label": "UNTIL YOU BLACK OUT", "to": 15, "x": .2, "y": .5, **cue('black', "You'd black out"),
     "_t1abs": at('seconds', "You'd black out")},
    {"type": "stamp", "text": "LIGHTS OUT", "x": .72, "y": .2, "size": 80, **cue('dead', "You'd black out")}],
    {"shot": "crash", "on": "mars"})
# L "hottest and coldest": Venus burns left, Uranus freezes right, same red question mark between them
shot("hottest and coldest", None, [
    {"type": "planet", "id": "ven", "kind": "venus", "x": 520, "y": 540, "r": 300, "light": SUN_L, "spin": .02, "z": .9},
    {"type": "planet", "id": "ura", "kind": "uranus", "x": 1420, "y": 540, "r": 270, "light": SUN_L, "spin": .02, "z": .9},
    {"type": "particles", "kind": "ember", "x": 520, "y": 560, "w": 900, "h": 900, "density": .6, **cue('hottest', "hottest and coldest")},
    {"type": "particles", "kind": "ice", "x": 1420, "y": 560, "w": 900, "h": 900, "density": .6, **cue('coldest', "hottest and coldest")},
    {"type": "label", "text": "HOTTEST", "x": .27, "y": .12, "size": 40, "tone": "red", **cue('hottest', "hottest and coldest")},
    {"type": "label", "text": "COLDEST", "x": .74, "y": .12, "size": 40, **cue('coldest', "hottest and coldest")},
    {"type": "stamp", "text": "SAME KILLER?", "x": .5, "y": .48, "size": 76, "tone": "yellow", **cue('same', "hottest and coldest")}],
    {"shot": "wide>medium", "on": "ven"})
# L "Eight planets." .. "survive on each one?": the lineup of all 8 builds, then NO SUIT / ONE BREATH, then the question
shot("Eight planets.", "survive on each one", [
    {"type": "lineup", "y": .46, "gap": 46, "items": [
        {"kind": "mercury", "r": 22, "label": "MERCURY", "at": 0.1}, {"kind": "venus", "r": 40, "label": "VENUS", "at": 0.25},
        {"kind": "earth", "r": 42, "label": "EARTH", "at": 0.4}, {"kind": "mars", "r": 30, "label": "MARS", "at": 0.55},
        {"kind": "jupiter", "r": 120, "label": "JUPITER", "at": 0.7}, {"kind": "saturn", "r": 100, "label": "SATURN", "at": 0.85},
        {"kind": "uranus", "r": 62, "label": "URANUS", "at": 1.0}, {"kind": "neptune", "r": 60, "label": "NEPTUNE", "at": 1.15}],
     **cue('Eight', "Eight planets.")},
    {"type": "stamp", "text": "NO SPACESUIT", "x": .22, "y": .14, "size": 64, "rot": -.08, **cue('spacesuit', "No spacesuit.")},
    {"type": "stamp", "text": "ONE BREATH", "x": .78, "y": .14, "size": 64, "rot": .07, "tone": "yellow", **cue('breath', "One breath.")},
    {"type": "big", "text": "HOW LONG DO YOU LAST?", "x": .5, "y": .26, "size": 76, "tone": "yellow", **cue('long', "survive on each one")}],
    {"zoomFrom": 1.0, "zoomTo": 1.12})
# L "wouldn't even get fifteen" Venus looms (the fastest) / L "sink forever" Saturn flyby / L "by the end" a red question chain
shot("wouldn't even get", None, [
    {"type": "planet", "id": "ven2", "kind": "venus", "x": 960, "y": 1500, "r": 1100, "light": -1.6, "spin": .015},
    {"type": "particles", "kind": "ember", "density": .9, "z": 1.3},
    {"type": "timer", "label": "YOUR TIME ON ONE PLANET", "to": 3, "x": .5, "y": .25, "dead": 0.9, **cue('one', "wouldn't even get")},
    {"type": "label", "text": "less than 15 seconds", "x": .5, "y": .42, "size": 40, "tone": "red", "underline": True, **cue('fifteen', "wouldn't even get")}],
    {"shot": "horizon", "on": "ven2"})
shot("sink forever into", None, [
    {"type": "planet", "id": "sat", "kind": "saturn", "x": 960, "y": 430, "r": 300, "light": SUN_L, "spin": .02},
    {"type": "label", "text": "A PLANET THAT COULD FLOAT", "x": .5, "y": .12, "size": 44, "tone": "yellow", **cue('float', "sink forever into", shift=-.3)},
    {"type": "vector", "from": "sat", "dir": "down", "len": 140, "tone": "red", "label": "YOU SINK", **cue('sink', "sink forever into")}],
    {"shot": "flyby", "on": "sat"})
shot("by the end, you'll know", None, [
    {"type": "planet", "kind": "earth", "x": 1650, "y": 620, "r": 360, "light": SUN_L, "spin": .02, "z": .8},
    {"type": "chain", "x": .34, "y": .42, "w": 300, "h": 110, "gap": 60, "steps": [
        {"text": "HEAT?", "at": 0, "tone": "red"}, {"text": "COLD?", "at": .6, "tone": "red"},
        {"text": "THE REAL\nKILLER", "at": 1.2}], **cue('know', "by the end, you'll know")},
    {"type": "stamp", "text": "NOT HEAT. NOT COLD.", "x": .4, "y": .18, "size": 58, **cue('heat', "by the end, you'll know")}],
    {"shot": "profile"})
# L "Here's the plan" .. "stay alive": Sun on the left, the route flies outward, a clock starts, STAY ALIVE
shot("Here's the plan.", "stay alive", [
    {"type": "sun", "x": 120, "y": 540, "r": 210},
    {"type": "orbit", "x": .55, "y": .46, "r": .36, "tilt": .5, "star": {"kind": "sun", "r": 16}, "bodies": [
        {"label": "MERCURY", "a": .2, "period": 6, "r": 6, "phase": 0}, {"label": "VENUS", "a": .38, "period": 9, "r": 9, "phase": 3},
        {"label": "MARS", "a": .56, "period": 14, "r": 8, "col": "#d9714a"}, {"label": "JUPITER", "a": .76, "period": 24, "r": 16},
        {"label": "NEPTUNE", "a": .98, "period": 40, "r": 12, "col": "#4a6ff0"}], **cue('Sun', "We start next to the Sun")},
    {"type": "vector", "x": .3, "y": .2, "dir": "right", "len": 700, "tone": "yellow", "label": "OUTWARD", **cue('outward', "We start next to the Sun")},
    {"type": "timer", "label": "THE CLOCK", "to": 15, "x": .85, "y": .2, "t1": 3, **cue('clock', "At every stop")},
    {"type": "stamp", "text": "STAY ALIVE", "x": .5, "y": .5, "size": 90, "tone": "green", **cue('alive', "stay alive")}],
    {"shot": "wide", "on": 0}, trans="flash")

# ───────────────────────────── STOP 1 · MERCURY ─────────────────────────────
shot("First stop, Mercury", "seven times brighter", [
    {"type": "planet", "id": "mer", "kind": "mercury", "x": 1420, "y": 600, "r": 330, "light": SUN_L, "spin": .02},
    {"type": "sun", "x": -60, "y": 200, "r": 240, "z": .8},
    {"type": "chapter", "n": "STOP 1 · MERCURY", "text": "WHAT KILLS YOU FIRST?", "dur": 1.3},
    {"type": "beam", "kind": "light", "x0": 0, "y0": 200, "x1": 1050, "y1": 520, "w": 260, **cue('closest', "First stop, Mercury")},
    {"type": "compare", "a": "From Earth", "b": "From Mercury", "x": .24, "y": .22, "w": .4, "rowH": 100,
     "rows": [{"label": "Size of the Sun", "a": 1, "b": 3, "unit": "×", "at": 0, "t1": .7},
              {"label": "Sunlight", "a": 1, "b": 7, "unit": "×", "at": round(at('seven', "seven times brighter") - at('three', "seven times brighter"), 2), "t1": .7}],
     **cue('three', "seven times brighter")}],
    {"zoomFrom": 1.0, "zoomTo": 1.14, "fx": .7})
shot("In daylight, the ground", "melt lead", [
    {"type": "surface", "kind": "mercury", "heat": 8, "rocks": True},
    {"type": "particles", "kind": "ember", "density": .5, "z": 1.35},
    {"type": "thermo", "from": 20, "to": 430, "min": -200, "max": 500, "label": "GROUND, DAYTIME", "x": .2, "y": .54,
     **cue('four', "In daylight, the ground", shift=-.15), "_t1abs": at('Celsius', "In daylight, the ground")},
    {"type": "melt", "x": .62, "y": .32, **cue('melt', "melt lead")},
    {"type": "label", "text": "lead melts at 327°C", "x": .62, "y": .45, "size": 32, **cue('lead', "melt lead")}],
    {"shot": "low"}, punch=[('Celsius', "In daylight, the ground")])
shot("So you'd guess the heat", "Something else gets you first", [
    {"type": "surface", "kind": "mercury", "heat": 10, "seed": 3},
    {"type": "beam", "kind": "heat", "x0": 300, "y0": -100, "x1": 1000, "y1": 760, "w": 300, **cue('heat', "So you'd guess the heat")},
    {"type": "thermo", "from": 20, "to": 430, "min": -200, "max": 500, "label": "THE HEAT", "x": .18, "y": .54, "t1": .9, **cue('heat', "So you'd guess the heat")},
    {"type": "stamp", "text": "WRONG", "x": .55, "y": .28, "size": 110, **cue("doesn't", "It doesn't.")},
    {"type": "chain", "x": .6, "y": .46, "w": 420, "h": 130, "steps": [
        {"text": "THE HEAT\nIS SLOWER", "at": 0}, {"text": "SOMETHING ELSE\nIS FASTER", "at": .6, "tone": "red"}],
     **cue('else', "Something else gets you first")}],
    {"shot": "high"})
shot("Mercury has almost no air", None, [
    {"type": "planet", "id": "mer2", "kind": "mercury", "x": 1150, "y": 560, "r": 330, "light": SUN_L, "spin": .03, "lon": 90},
    {"type": "sun", "x": -80, "y": 300, "r": 200, "z": .8},
    {"type": "beam", "kind": "radiation", "x0": 0, "y0": 300, "x1": 1000, "y1": 500, "w": 380, **cue('solar', "Mercury has almost no air")},
    {"type": "evidence", "src": "media/mercury.jpg", "credit": "NASA/JPL · MESSENGER", "tag": "REAL IMAGE · NASA MESSENGER, 2011",
     "x": .27, "y": .3, "w": 620, "h": 350, "rot": -.02, **cue('Mercury', "Mercury has almost no air"),
     "_durabs": at('blasted', "Mercury has almost no air")},
    {"type": "label", "text": "ALMOST NO AIR", "x": .66, "y": .12, "size": 44, "tone": "red", "underline": True, **cue('air', "Mercury has almost no air")},
    {"type": "label", "text": "atoms blasted off by the solar wind", "x": .66, "y": .2, "size": 28, **cue('blasted', "Mercury has almost no air")}],
    {"shot": "close", "on": "mer2"})
shot("The moment you step out", "the clock starts", [
    {"type": "planet", "kind": "mercury", "x": 1500, "y": 1300, "r": 900, "light": SUN_L, "z": .75},
    {"type": "body", "organ": "lungs", "effect": "none", "label": "YOUR LUNGS", "x": .3, "y": .42, "h": .6,
     "_rel_at": at('lungs', "The moment you step out"), **cue('lungs', "The moment you step out")},
    {"type": "vector", "x": .46, "y": .34, "dir": "up", "len": 150, "tone": "cyan", "label": "AIR RUSHES OUT", **cue('out', "The moment you step out", n=2)},
    {"type": "stamp", "text": "DON'T HOLD IT", "x": .7, "y": .25, "size": 70, **cue('tear', "Hold your breath")},
    {"type": "timer", "label": "THE CLOCK STARTS", "to": 4, "x": .7, "y": .5, "t1": 4, **cue('clock', "the clock starts")}],
    {"shot": "wide", "focus": {"from": 1.6, "to": 1, "at": 1.0, "dur": .8}})
shot("With no oxygen reaching", None, [
    {"type": "planet", "kind": "mercury", "x": 400, "y": 1250, "r": 800, "light": SUN_L, "z": .75},
    {"type": "body", "organ": "brain", "effect": "none", "label": "YOUR BRAIN", "note": "no oxygen arriving", "x": .3, "y": .4, "h": .6,
     "_rel_at": at('brain', "With no oxygen reaching"), **cue('brain', "With no oxygen reaching")},
    {"type": "timer", "label": "UNTIL BLACKOUT", "to": 15, "x": .7, "y": .25, **cue('ten', "With no oxygen reaching"),
     "_t1abs": at('seconds', "With no oxygen reaching")},
    {"type": "stamp", "text": "BLACKOUT", "x": .7, "y": .52, "size": 90, **cue('seconds', "With no oxygen reaching")}],
    {"shot": "close"})
shot("Meanwhile, the water", "hold you together", [
    {"type": "surface", "kind": "mercury", "heat": 4, "seed": 5},
    {"type": "body", "organ": ["skin", "blood"], "effect": "bubbles", "label": "WATER TURNS TO VAPOR", "x": .3, "y": .4, "h": .62,
     "_rel_at": at('vapor', "Meanwhile, the water"), "t1": 2.2, **cue('vapor', "Meanwhile, the water")},
    {"type": "label", "text": "you swell up", "x": .7, "y": .2, "size": 44, "tone": "yellow", **cue('swell', "Meanwhile, the water")},
    {"type": "stamp", "text": "NO EXPLOSION", "x": .7, "y": .36, "size": 70, "tone": "green", **cue('explode', "You don't explode")},
    {"type": "label", "text": "your skin holds you together", "x": .7, "y": .5, "size": 32, **cue('skin', "hold you together")}],
    {"shot": "eye"})
shot("How long until it can't", "many died", [
    {"type": "planet", "kind": "mercury", "x": 1600, "y": 300, "r": 260, "light": SUN_L, "z": .8},
    {"type": "tag", "text": "BROOKS AIR FORCE BASE STUDY · 1965", "x": .05, "y": .06, **cue('animals', "Tests on animals")},
    {"type": "timeline", "x": .5, "y": .42, "w": .8, "label": "TIME IN A NEAR VACUUM", "range": [0, 150], "fmt": "none", "items": [
        {"v": 15, "label": "BLACKOUT", "sub": "~15 s", "_rel_at": at('Tests', "Tests on animals")},
        {"v": 90, "label": "ALWAYS SURVIVED", "sub": "up to 90 s", "tone": "green", "_rel_at": at('ninety', "Dogs exposed")},
        {"v": 120, "label": "MANY DIED", "sub": "2 min +", "tone": "red", "_rel_at": at('died', "many died")}],
     **cue('long', "How long until it can't")},
    {"type": "stamp", "text": "ROUGH ANSWER", "x": .78, "y": .18, "size": 56, "tone": "yellow", "rot": .06, **cue('rough', "Tests on animals")}],
    {"shot": "wide"})
shot("So that's your Mercury time", "maybe ninety", [
    {"type": "planet", "id": "merb", "kind": "mercury", "x": 1800, "y": 900, "r": 260, "light": SUN_L, "z": .8, "spin": .03},
    board([{"label": "Mercury", "level": .18, "note": "~15 s awake · ~90 s"}], **cue('Mercury', "So that's your Mercury time")),
    {"type": "timer", "label": "AWAKE", "to": 15, "x": .82, "y": .2, "t1": 1, **cue('fifteen', "maybe ninety")},
    {"type": "timer", "label": "BEFORE IT'S OVER", "to": 90, "x": .82, "y": .42, "t1": 1.2, **cue('ninety', "maybe ninety")}],
    {"zoomFrom": 1.0, "zoomTo": 1.1})
shot("first rule of this video", "The missing one is", [
    {"type": "planet", "id": "mer3", "kind": "mercury", "x": 960, "y": 560, "r": 340, "light": -1.2, "spin": .03, "phase": .9, "phaseTo": 2.2, "sweep": 6},
    {"type": "big", "text": "RULE #1", "x": .5, "y": .16, "size": 120, "tone": "yellow", **cue('rule', "first rule of this video")},
    {"type": "thermo", "from": 20, "to": 430, "min": -200, "max": 500, "label": "THE SCARY NUMBER", "x": .16, "y": .54, "t1": .8, **cue('scary', "The scary number")},
    {"type": "loading", "text": "AIR", "to": .01, "t1": 1.2, "x": .78, "y": .4, "tone": "red", **cue('missing', "The missing one is")},
    {"type": "label", "text": "THE AIR THAT ISN'T THERE", "x": .5, "y": .5, "size": 46, "tone": "red", "underline": True, **cue('missing', "The missing one is")}],
    {"shot": "orbit", "on": "mer3"}, trans="leak")

# ───────────────────────────── STOP 2 · VENUS ─────────────────────────────
shot("faster than empty space", "far too much air", [
    {"type": "planet", "id": "v1", "kind": "venus", "x": 960, "y": 560, "r": 360, "light": SUN_L, "spin": .02},
    {"type": "chapter", "n": "STOP 2 · VENUS", "text": "FASTER THAN A VACUUM?", "dur": 1.3},
    {"type": "evidence", "src": "media/venus.jpg", "credit": "NASA/JPL · Mariner 10", "tag": "REAL IMAGE · NASA MARINER 10, 1974",
     "x": .2, "y": .3, "w": 420, "h": 420, **cue('Venus', "Next stop, Venus"), "_durabs": at('opposite', "the opposite problem")},
    {"type": "label", "text": "THE OPPOSITE PROBLEM", "x": .72, "y": .14, "size": 44, "tone": "yellow", **cue('opposite', "the opposite problem")},
    {"type": "particles", "kind": "acid", "density": .7, "z": 1.35, **cue('much', "far too much air")},
    {"type": "stamp", "text": "TOO MUCH AIR", "x": .72, "y": .3, "size": 76, **cue('much', "far too much air")}],
    {"shot": "looming", "on": "v1"})
shot("ninety-three times thicker", "under the sea", [
    {"type": "surface", "kind": "venus", "heat": 6, "rocks": True},
    {"type": "particles", "kind": "acid", "density": .5, "z": .7},
    {"type": "compare", "a": "Earth", "b": "Venus", "x": .3, "y": .16, "w": .44, "rowH": 110,
     "rows": [{"label": "Thickness of the air", "a": 1, "b": 93, "unit": "×", "badge": "93×", "at": 0, "t1": .9}],
     **cue('ninety-three', "ninety-three times thicker", shift=-.1)},
    {"type": "depth", "label": "SAME AS BEING", "max": 1000, "to": 1000, "x": .84, "y": .18, **cue('kilometer', "under the sea", shift=-.3)},
    {"type": "body", "organ": "lungs", "effect": "crush", "label": "YOUR LUNGS", "x": .62, "y": .44, "h": .46,
     "_rel_at": at('sea', "under the sea"), **cue('sea', "under the sea")}],
    {"shot": "low"}, punch=[('thicker', "ninety-three times thicker")])
shot("The surface sits at around", "twice as far from the Sun", [
    {"type": "surface", "kind": "venus", "heat": 12, "volcano": .75, "seed": 2},
    {"type": "particles", "kind": "ember", "density": 1, "z": 1.35},
    {"type": "thermo", "from": 20, "to": 460, "min": -200, "max": 500, "label": "VENUS GROUND", "x": .1, "y": .54,
     **cue('four', "The surface sits at around", shift=-.15), "_t1abs": at('degrees', "The surface sits at around")},
    {"type": "thermo", "from": 20, "to": 430, "min": -200, "max": 500, "label": "MERCURY, DAY", "x": .34, "y": .54, "t1": .8,
     **cue('Mercury', "twice as far from the Sun")},
    {"type": "label", "text": "MERCURY · 58 MILLION KM FROM THE SUN", "x": .79, "y": .2, "size": 28, **cue('Mercury', "twice as far from the Sun")},
    {"type": "label", "text": "VENUS · 108 MILLION KM", "x": .79, "y": .28, "size": 34, "tone": "yellow", "underline": True, **cue('twice', "twice as far from the Sun")}],
    {"shot": "tilt-up"})
shot("the clouds are made of sulfuric", None, [
    {"type": "descent", "sky": ["#3a2208", "#c98a2f"], "cols": ["#e9c060", "#d49a48", "#f4dc9a"], "speed": 420, "rain": "#d8ff6a",
     "bolts": [1.2, 3.4]},
    {"type": "particles", "kind": "acid", "density": 1.2, "speed": 1.2, "z": 1.4},
    {"type": "pill", "text": "SULFURIC ACID CLOUDS", "x": .08, "y": .14, "tone": "red", **cue('sulfuric', "the clouds are made of sulfuric")},
    {"type": "loading", "text": "YOUR SKIN", "to": .3, "t1": 2, "x": .76, "y": .2, "tone": "red", **cue('acid', "the clouds are made of sulfuric")}],
    {"shot": "high", "shake": 5})
shot("So how long would you last", "happened to the machines", [
    {"type": "surface", "kind": "venus", "heat": 6, "seed": 7},
    {"type": "loading", "text": "MEASURING HUMAN ON VENUS…", "to": .12, "t1": 2.5, "x": .5, "y": .12, **cue('long', "So how long would you last")},
    {"type": "stamp", "text": "NEVER MEASURED", "x": .5, "y": .34, "size": 80, **cue('measured', "nobody has measured")},
    {"type": "probe", "id": "pv", "x": 1400, "y": 700, "s": 200, "drop": .9, **cue('machines', "happened to the machines")},
    {"type": "label", "text": "but the machines left a record", "x": .5, "y": .48, "size": 38, "tone": "yellow", **cue('machines', "happened to the machines")}],
    {"shot": "eye"})
_ve = "The Soviet Union landed"
shot(_ve, "The longest, about two hours", [
    {"type": "surface", "kind": "venus", "heat": 6, "rocks": True, "seed": 9},
    {"type": "probe", "id": "lander", "x": 1150, "y": 700, "s": 260, "drop": 1.0, **cue('probes', _ve),
     "_rel_cook": at('hours', "The longest, about two hours")},
    {"type": "tag", "text": "SOVIET VENERA LANDERS · VENUS", "x": .05, "y": .06, **cue('Soviet', _ve)},
    {"type": "label", "text": "built like steel diving bells", "x": .25, "y": .14, "size": 30, **cue('steel', _ve)},
    {"type": "timer", "label": "SHORTEST", "to": 1380, "x": .2, "y": .26, "t1": 1.2, **cue('shortest', "The shortest lasted")},
    {"type": "timer", "label": "LONGEST", "to": 7200, "x": .2, "y": .48, "t1": 1.4, **cue('longest', "The longest, about two hours")}],
    {"shot": "wide>medium", "on": "lander", "focus": {"from": 1.0, "to": 1.0}})
shot("They were built for this", "tiny fraction", [
    {"type": "surface", "kind": "venus", "heat": 10, "volcano": .3, "seed": 4},
    {"type": "particles", "kind": "ember", "density": .8, "z": 1.3},
    {"type": "body", "organ": ["lungs", "skin"], "effect": "crush", "label": "YOU, NO SUIT", "x": .3, "y": .4, "h": .62,
     "_rel_at": at('Crushed', "tiny fraction"), **cue('Crushed', "tiny fraction")},
    {"type": "stamp", "text": "YOU AREN'T", "x": .7, "y": .2, "size": 80, **cue("aren't", "You aren't")},
    {"type": "label", "text": "CRUSHED · COOKED · NO OXYGEN", "x": .7, "y": .38, "size": 34, "tone": "red", **cue('cooked', "tiny fraction")},
    {"type": "label", "text": "a tiny fraction of 23 minutes", "x": .7, "y": .47, "size": 32, **cue('fraction', "tiny fraction")}],
    {"shot": "high"})
shot("fastest spot on our board", None, [
    {"type": "planet", "kind": "venus", "x": 120, "y": 900, "r": 260, "light": SUN_L, "z": .8},
    board([{"label": "Mercury", "level": .18, "note": "~15 s", "at": 0},
           {"label": "Venus", "level": .04, "note": "fastest", "at": .5}], **cue('fastest', "fastest spot on our board")),
    {"type": "stamp", "text": "#1 FASTEST", "x": .78, "y": .2, "size": 60, **cue('board', "fastest spot on our board")}],
    {"zoomFrom": 1.0, "zoomTo": 1.1, "fx": .3})
shot("here's the strange part", "eight months", [
    {"type": "surface", "kind": "venus", "heat": 8, "volcano": .55, "seed": 11},
    {"type": "particles", "kind": "ember", "density": .7, "z": .7},
    {"type": "label", "text": "STILL ERUPTING?", "x": .74, "y": .12, "size": 46, "tone": "yellow", **cue('erupting', "Venus may still be")},
    {"type": "evidence", "src": "media/maatmons.jpg", "credit": "NASA/JPL · Magellan radar", "tag": "REAL RADAR IMAGE · NASA MAGELLAN, 1991",
     "x": .3, "y": .36, "w": 640, "h": 512, "rot": -.02, **cue('radar', "scientists went back")},
    {"type": "tag", "text": "MAAT MONS · FOUND 2023", "x": .46, "y": .06, **cue('Maat', "volcano called")},
    {"type": "timeline", "x": .74, "y": .36, "w": .36, "label": "ONE VENT, 1991", "range": [0, 9], "fmt": "none", "items": [
        {"v": 0, "label": "FEBRUARY", "sub": "round vent", "_rel_at": at('vent', "volcano called")},
        {"v": 8, "label": "OCTOBER", "sub": "2× bigger", "tone": "red", "_rel_at": at('doubled', "volcano called")}],
     **cue('vent', "volcano called")},
    {"type": "stamp", "text": "8 MONTHS", "x": .74, "y": .54, "size": 64, **cue('months', "volcano called")}],
    {"shot": "tilt-down"}, trans="leak")
shot("So you'd be standing on a planet", "Rude.", [
    {"type": "surface", "kind": "venus", "heat": 10, "volcano": .45, "seed": 12},
    {"type": "particles", "kind": "ember", "density": 1.2, "z": 1.35},
    {"type": "receipt", "title": "VENUS · YOUR VISIT", "items": [["COOKED", "×1"], ["CRUSHED", "×1"], ["ERUPTION", "MAYBE"]], "total": "ALL OF YOU",
     "x": .25, **cue('cooks', "So you'd be standing on a planet")},
    {"type": "shockwave", "x": .7, "y": .55, "r": .5, "shake": 14, "label": "", **cue('erupt', "So you'd be standing on a planet")},
    {"type": "stamp", "text": "RUDE", "x": .66, "y": .3, "size": 110, "tone": "yellow", **cue('Rude', "Rude.")}],
    {"shot": "low"})

# ───────────────────────────── STOP 3 · MARS ─────────────────────────────
shot("everyone wants to live on", "Is Mars the safe one", [
    {"type": "planet", "id": "m1", "kind": "mars", "x": 960, "y": 560, "r": 380, "light": SUN_L, "spin": .02},
    {"type": "chapter", "n": "STOP 3 · MARS", "text": "IS MARS THE SAFE ONE?", "dur": 1.3},
    {"type": "label", "text": "EVERYONE'S DREAM HOME", "x": .5, "y": .1, "size": 44, "tone": "yellow", **cue('live', "everyone wants to live on")},
    {"type": "orbitmap", "x": .14, "y": .72, "n": 4, "highlight": 3, "label": "4TH FROM THE SUN", **cue('Mars', "Is Mars the safe one")}],
    {"shot": "reveal", "on": "m1"})
shot("It looks friendly", "T-shirt weather", [
    {"type": "surface", "kind": "mars", "rocks": True, "heat": 2},
    {"type": "particles", "kind": "dust", "density": .5, "z": 1.35},
    {"type": "evidence", "src": "media/mars.jpg", "credit": "NASA/JPL-Caltech/MSSS · Curiosity", "tag": "REAL IMAGE · NASA CURIOSITY, 2012",
     "x": .32, "y": .3, "w": 720, "h": 270, "rot": -.015, **cue('rocky', "Sunny, rocky"), "_durabs": at('twenty', "Sunny, rocky")},
    {"type": "thermo", "from": -60, "to": 20, "min": -160, "max": 40, "label": "SUMMER, EQUATOR", "x": .78, "y": .54,
     **cue('twenty', "Sunny, rocky", shift=-.1), "_t1abs": at('Celsius', "Sunny, rocky")},
    {"type": "stamp", "text": "T-SHIRT WEATHER?", "x": .4, "y": .5, "size": 70, "tone": "yellow", "rot": -.05, **cue('T-shirt', "T-shirt weather")}],
    {"shot": "eye"})
shot("less than one percent of Earth's", "ninety-five percent of that thin air", [
    {"type": "planet", "id": "m2", "kind": "mars", "x": 1500, "y": 600, "r": 330, "light": SUN_L, "spin": .03, "z": .85},
    {"type": "compare", "a": "Earth", "b": "Mars", "x": .3, "y": .2, "w": .46, "rowH": 110,
     "rows": [{"label": "Air pressure (% of Earth)", "a": 100, "b": 1, "unit": "%", "badge": "< 1%", "at": 0, "t1": .9}],
     **cue('pressure', "less than one percent of Earth's")},
    {"type": "pie", "x": .2, "y": .46, "r": 120, "title": "WHAT'S IN THE AIR", "slices": [
        {"v": 95, "label": "CO₂ 95%", "col": "#d9714a"}, {"v": 5, "label": "other", "col": "#6b7a90"}],
     **cue('ninety-five', "ninety-five percent of that thin air")}],
    {"shot": "close", "on": "m2"})
shot("almost the same as nothing", "Mars sits far below", [
    {"type": "planet", "id": "m3", "kind": "mars", "x": 960, "y": 1700, "r": 1300, "light": -1.6, "spin": .01},
    {"type": "particles", "kind": "dust", "density": .6, "z": 1.35},
    {"type": "label", "text": "< 1% ≈ NOTHING", "x": .5, "y": .12, "size": 50, "tone": "red", **cue('nothing', "almost the same as nothing")},
    {"type": "chain", "x": .5, "y": .34, "w": 480, "h": 140, "gap": 80, "steps": [
        {"text": "BELOW THE\nARMSTRONG LIMIT", "_rel_at": at('Armstrong', "Armstrong limit")},
        {"text": "WATER BOILS\nAT 37°C", "tone": "red", "_rel_at": at('boils', "Armstrong limit")},
        {"text": "MARS IS\nFAR BELOW", "tone": "red", "_rel_at": at('below', "Mars sits far below")}],
     **cue('Armstrong', "Armstrong limit")}],
    {"shot": "horizon", "on": "m3"})
shot("while you're still warm", None, [
    {"type": "surface", "kind": "mars", "rocks": True, "seed": 6},
    {"type": "particles", "kind": "dust", "density": .7, "z": 1.35},
    {"type": "body", "organ": ["eyes", "skin"], "effect": "bubbles", "label": "YOUR WATER BOILS", "x": .35, "y": .4, "h": .6,
     "_rel_at": at('tongue', "while you're still warm"), **cue('tongue', "while you're still warm")},
    {"type": "stamp", "text": "BOILING", "x": .62, "y": .22, "size": 86, **cue('boil', "while you're still warm")},
    {"type": "thermo", "from": 37, "to": 37, "min": 0, "max": 100, "label": "YOU: STILL 37°C", "x": .78, "y": .54, "t1": .5, **cue('warm', "while you're still warm")}],
    {"shot": "low"})
shot("same clock as Mercury", "damage can't be undone", [
    {"type": "planet", "kind": "mars", "x": 1700, "y": 900, "r": 420, "light": SUN_L, "z": .75},
    {"type": "dual", "title": "SAME CLOCK", "t1": 3,
     "a": {"label": "MERCURY", "sub": "no air", "kind": "clock", "to": 15},
     "b": {"label": "MARS", "sub": "< 1% air", "kind": "clock", "to": 15, "col": "#d9714a"}, **cue('clock', "same clock as Mercury")},
    {"type": "label", "text": "~15 s awake  ·  ~90 s before it's permanent", "x": .5, "y": .1, "size": 32, "tone": "yellow",
     **cue('fifteen', "damage can't be undone")}],
    {"zoomFrom": 1.0, "zoomTo": 1.1})
shot("The cold, an average", "before the freezer did anything", [
    {"type": "surface", "kind": "mars", "rocks": True, "seed": 13},
    {"type": "frost", "amount": .6, "t1": 2.4, **cue('cold', "The cold, an average")},
    {"type": "thermo", "from": 20, "to": -53, "min": -160, "max": 40, "label": "MARS AVERAGE", "x": .18, "y": .54,
     **cue('minus', "The cold, an average", shift=-.1), "_t1abs": at('degrees', "The cold, an average")},
    {"type": "loading", "text": "FREEZING YOU…", "to": .08, "t1": 3, "x": .62, "y": .25, **cue('longer', "The cold, an average")},
    {"type": "stamp", "text": "TOO SLOW", "x": .62, "y": .4, "size": 80, "tone": "yellow", **cue('freezer', "before the freezer did anything", n=2)}],
    {"shot": "tilt-down"})
shot("So picture it again", "Venus, even less", [
    {"type": "lineup", "y": .36, "gap": 80, "items": [
        {"kind": "mercury", "r": 70, "label": "MERCURY", "note": "~15 s", "_rel_at": at('Mercury', "Mercury, about fifteen")},
        {"kind": "mars", "r": 80, "label": "MARS", "note": "~15 s", "_rel_at": at('Mars', "Mars, about fifteen")},
        {"kind": "venus", "r": 110, "label": "VENUS", "note": "even less", "_rel_at": at('Venus', "Venus, even less")}],
     **cue('rocky', "Three rocky worlds")},
    {"type": "label", "text": "PICTURE IT AGAIN", "x": .5, "y": .1, "size": 40, **cue('picture', "So picture it again")},
    {"type": "label", "text": "3 WORLDS · 3 DANGERS · 1 CLOCK", "x": .5, "y": .17, "size": 44, "tone": "yellow", **cue('clock', "the clock barely moved")},
    {"type": "timer", "label": "THE CLOCK", "to": 15, "x": .78, "y": .5, "t1": 2.5, **cue('moved', "the clock barely moved")}],
    {"zoomFrom": 1.0, "zoomTo": 1.15}, trans="leak")
shot("Hold on to that", None, [
    {"type": "planet", "id": "jr", "kind": "jupiter", "x": 960, "y": 1500, "r": 1000, "light": -1.6, "spin": .015},
    {"type": "label", "text": "THE GIANTS", "x": .5, "y": .14, "size": 50, "tone": "yellow", **cue('giant', "Hold on to that")},
    {"type": "stamp", "text": "NEW GAME", "x": .5, "y": .3, "size": 90, **cue('game', "Hold on to that")}],
    {"shot": "horizon>looming", "on": "jr"})

# ───────────────────────────── STOP 4 · JUPITER & SATURN ─────────────────────────────
shot("no ground at all", "You don't.", [
    {"type": "planet", "id": "j1", "kind": "jupiter", "x": 1300, "y": 560, "r": 420, "light": SUN_L, "spin": .02},
    {"type": "chapter", "n": "STOP 4 · JUPITER", "text": "WHAT IF THERE'S NO GROUND?", "dur": 1.3},
    {"type": "cutaway", "kind": "jupiter", "x": .26, "y": .45, "r": .26, "layers": [
        {"label": "GAS", "note": "swirling clouds", "col": "#d8b890", "r": 1, "_rel_at": at('gas', "swirling gas")},
        {"label": "LIQUID", "note": "deeper down", "col": "#8a6a50", "r": .8, "_rel_at": at('liquid', "swirling gas")}],
     **cue('surface', "true surface")},
    {"type": "big", "text": "WHERE DO YOU STAND?", "x": .66, "y": .14, "size": 60, "tone": "yellow", **cue('stand', "So where do you stand")},
    {"type": "stamp", "text": "NO GROUND", "x": .72, "y": .3, "size": 84, **cue("don't", "You don't.")}],
    {"shot": "looming", "on": "j1"})
shot("air pressure matches Earth's", "pressure is finally fine", [
    {"type": "descent", "sky": ["#2a1d14", "#b98a5c"], "cols": ["#d9b98c", "#b98a5c", "#f1dcb8"], "speed": 600},
    {"type": "particles", "kind": "dust", "density": .6, "color": "#e8d2b0", "z": 1.35},
    {"type": "label", "text": "1 BAR · SAME PRESSURE AS HOME", "x": .5, "y": .1, "size": 40, "tone": "green", **cue('matches', "air pressure matches Earth's")},
    {"type": "vector", "x": .5, "y": .28, "dir": "down", "len": 260, "tone": "red", "label": "YOU FALL", **cue('fall', "air pressure matches Earth's")},
    {"type": "stamp", "text": "PRESSURE: FINE", "x": .5, "y": .55, "size": 70, "tone": "green", **cue('fine', "pressure is finally fine")}],
    {"shot": "tilt-down", "shake": 3})
shot("The temperature is minus", "full of sand", [
    {"type": "descent", "sky": ["#261a12", "#a87c52"], "cols": ["#cfae80", "#a87c52", "#ead2aa"], "speed": 750},
    {"type": "particles", "kind": "dust", "density": .8, "color": "#e8d2b0", "z": 1.4},
    {"type": "thermo", "from": 20, "to": -108, "min": -200, "max": 40, "label": "AT 1 BAR", "x": .14, "y": .54,
     **cue('minus', "The temperature is minus", shift=-.1), "_t1abs": at('eight', "The temperature is minus")},
    {"type": "compare", "a": "Earth", "b": "Jupiter", "x": .8, "y": .2, "w": .34, "rowH": 100,
     "rows": [{"label": "Gravity", "a": 9.8, "b": 25.9, "unit": "m/s²", "badge": "2.6×", "at": 0, "t1": .8, "dec": 1}],
     **cue('gravity', "full of sand")},
    {"type": "body", "organ": "muscles", "effect": "none", "label": "ARMS FULL OF SAND", "x": .5, "y": .42, "h": .5,
     "_rel_at": at('arms', "full of sand"), **cue('arms', "full of sand")}],
    {"shot": "eye", "shake": 4})
shot("almost all hydrogen and helium", "that's your time", [
    {"type": "descent", "sky": ["#1e140e", "#9b7048"], "cols": ["#c9a477", "#a5784e", "#e8cfa5"], "speed": 700},
    {"type": "label", "text": "HYDROGEN + HELIUM", "x": .72, "y": .1, "size": 44, **cue('hydrogen', "almost all hydrogen and helium")},
    {"type": "stamp", "text": "NO OXYGEN", "x": .74, "y": .22, "size": 76, **cue('oxygen', "There's no oxygen in it")},
    {"type": "body", "organ": "lungs", "effect": "none", "label": "YOUR CLOCK = YOUR BREATH", "x": .3, "y": .42, "h": .58,
     "_rel_at": at('breath', "your clock is your own breath"), **cue('breath', "your clock is your own breath")},
    {"type": "loading", "text": "BREATH LEFT", "to": .05, "t1": 4, "x": .7, "y": .45, "tone": "red", **cue('hold', "that's your time")}],
    {"shot": "low"})
shot("past winds of up to", None, [
    {"type": "descent", "sky": ["#1a120c", "#8a6040"], "cols": ["#b98f62", "#94683f", "#dcbf92"], "speed": 1100},
    {"type": "particles", "kind": "dust", "density": 1.3, "speed": 2.2, "color": "#e8d2b0", "z": 1.4},
    {"type": "counter", "label": "WIND", "from": 0, "to": 539, "unit": "km/h", "x": .5, "y": .3,
     **cue('five', "past winds of up to", shift=-.1), "_t1abs": at('hour', "past winds of up to")},
    {"type": "vector", "x": .3, "y": .5, "dir": "right", "len": 500, "tone": "cyan", "label": "WIND", **cue('winds', "past winds of up to")}],
    {"shot": "track", "shake": 9})
_gal = "On December seventh"
shot("We actually sent something down", _gal, [
    {"type": "descent", "sky": ["#140d08", "#704a2c"], "cols": ["#a07a52", "#7c5534", "#c9a477"], "speed": 500, "bolts": [2.0]},
    {"type": "probe", "id": "gal", "x": 960, "y": 520, "s": 200, "drop": 1.2, **cue('sent', "We actually sent something down")},
    {"type": "tag", "text": "GALILEO PROBE · 7 DEC 1995 · JUPITER", "x": .05, "y": .06, **cue('Galileo', _gal)},
    {"type": "evidence", "src": "media/galileo.jpg", "credit": "NASA/JPL · Hubble", "tag": "REAL IMAGE · NASA HUBBLE, 1995 · THE ENTRY SITE",
     "x": .74, "y": .3, "w": 560, "h": 323, "rot": .02, **cue("Jupiter's", _gal)},
    {"type": "counter", "label": "ENTRY SPEED", "from": 0, "to": 170000, "unit": "km/h", "x": .22, "y": .24,
     **cue('hundred', _gal), "_t1abs": at('hour', _gal)}],
    {"shot": "push", "on": "gal"})
shot("It sent back data", "transmitter went silent", [
    {"type": "descent", "sky": ["#0e0805", "#5a3a22"], "cols": ["#8a6440", "#68452a", "#a8835a"], "speed": 350, "bolts": [1.0, 5.0]},
    {"type": "probe", "id": "gal2", "x": 960, "y": 560, "s": 230, "cook": 2, "_rel_dead": at('silent', "transmitter went silent")},
    {"type": "timer", "label": "DATA SENT", "to": 3480, "x": .2, "y": .22, "t1": 1.4, **cue('fifty-eight', "It sent back data"),
     "_rel_dead": at('silent', "transmitter went silent")},
    {"type": "counter", "label": "PRESSURE", "from": 1, "to": 22.7, "unit": "× EARTH", "decimals": 1, "x": .8, "y": .22,
     **cue('pressure', "transmitter went silent"), "_t1abs": at('point', "transmitter went silent", shift=.8)},
    {"type": "label", "text": "~180 KM DOWN", "x": .8, "y": .42, "size": 34, "tone": "red", "underline": True, **cue('kilometers', "transmitter went silent")},
    {"type": "stamp", "text": "SILENT", "x": .5, "y": .3, "size": 90, **cue('silent', "transmitter went silent")}],
    {"shot": "high", "on": "gal2"})
shot("Saturn is the same story", "less dense than water", [
    {"type": "planet", "id": "s1", "kind": "saturn", "x": 1250, "y": 560, "r": 340, "light": SUN_L, "spin": .02},
    {"type": "evidence", "src": "media/saturn.jpg", "credit": "NASA/JPL-Caltech/Space Science Institute · Cassini", "tag": "REAL IMAGE · NASA CASSINI, 2012",
     "x": .22, "y": .32, "w": 460, "h": 430, "rot": -.02, **cue('Saturn', "Saturn is the same story"), "_durabs": at('eighteen', "winds of eighteen")},
    {"type": "counter", "label": "WIND", "from": 0, "to": 1800, "unit": "km/h", "x": .72, "y": .14,
     **cue('eighteen', "winds of eighteen", shift=-.1), "_t1abs": at('hour', "winds of eighteen")},
    {"type": "compare", "a": "Water", "b": "Saturn", "x": .26, "y": .22, "w": .42, "rowH": 100,
     "rows": [{"label": "Density (kg/m³)", "a": 1000, "b": 687, "unit": "", "badge": False, "at": 0, "t1": .8}],
     **cue('dense', "less dense than water")}],
    {"shot": "orbit", "on": "s1"})
shot("Find a bathtub", "a planet that floats", [
    {"type": "planet", "id": "s2", "kind": "saturn", "x": 960, "y": 1450, "r": 950, "light": -1.6, "spin": .015},
    {"type": "balance", "left": "WATER", "right": "SATURN", "heavy": "left", "x": .25, "y": .3, "r": 150, **cue('bathtub', "Find a bathtub")},
    {"type": "stamp", "text": "IT FLOATS", "x": .7, "y": .16, "size": 76, "tone": "green", **cue('float', "Find a bathtub")},
    {"type": "stamp", "text": "YOU DON'T", "x": .7, "y": .32, "size": 76, **cue('not', "sadly, would not")},
    {"type": "vector", "x": .7, "y": .45, "dir": "down", "len": 220, "tone": "red", "label": "YOU SINK FOREVER", **cue('sink', "a planet that floats")}],
    {"shot": "horizon", "on": "s2"})

# ───────────────────────────── STOP 5 · URANUS & NEPTUNE ─────────────────────────────
shot("How cold can a planet get", "rolls around the Sun", [
    {"type": "planet", "id": "u1", "kind": "uranus", "x": 1200, "y": 560, "r": 320, "light": SUN_L, "spin": .03},
    {"type": "chapter", "n": "STOP 5 · URANUS", "text": "HOW COLD CAN IT GET?", "dur": 1.3},
    {"type": "sun", "x": 140, "y": 160, "r": 14, **cue('star', "the Sun shrinks")},
    {"type": "label", "text": "THE SUN, FROM HERE", "x": .12, "y": .22, "size": 26, **cue('star', "the Sun shrinks")},
    {"type": "evidence", "src": "media/uranus.jpg", "credit": "NASA/JPL · Voyager 2", "tag": "REAL IMAGE · NASA VOYAGER 2, 1986",
     "x": .26, "y": .44, "w": 380, "h": 380, **cue('Uranus', "This is Uranus"), "_durabs": at('tipped', "tipped on its side")},
    {"type": "vector", "from": "u1", "dir": 8, "len": 300, "tone": "cyan", "label": "TILTED 98°", **cue('tilted', "tipped on its side")},
    {"type": "label", "text": "it rolls around the Sun like a ball", "x": .3, "y": .52, "size": 32, "tone": "yellow", **cue('rolls', "rolls around the Sun")}],
    {"shot": "close", "on": "u1"})
shot("it holds a record", "Neptune is farther out", [
    {"type": "descent", "sky": ["#0b1d24", "#6fb7c2"], "cols": ["#a7dde2", "#7cc3cc", "#d6f1f2"], "speed": 300},
    {"type": "particles", "kind": "ice", "density": 1.2, "z": 1.4},
    {"type": "frost", "amount": .8, "t1": 2, **cue('cold', "measured as cold as")},
    {"type": "big", "text": "RECORD", "x": .5, "y": .16, "size": 110, "tone": "yellow", **cue('record', "it holds a record")},
    {"type": "thermo", "from": 0, "to": -224, "min": -240, "max": 40, "label": "URANUS AIR", "x": .18, "y": .54,
     **cue('minus', "measured as cold as", shift=-.1), "_t1abs": at('Celsius', "measured as cold as")},
    {"type": "lineup", "x": .66, "y": .4, "gap": 120, "items": [
        {"kind": "uranus", "r": 80, "label": "URANUS", "note": "colder", "at": 0},
        {"kind": "neptune", "r": 78, "label": "NEPTUNE", "note": "farther out", "at": .6}], **cue('Neptune', "Neptune is farther out")}],
    {"shot": "low"})
shot("Then comes Neptune itself", "three times stronger", [
    {"type": "planet", "id": "n1", "kind": "neptune", "x": 1250, "y": 560, "r": 360, "light": SUN_L, "spin": .05},
    {"type": "particles", "kind": "ice", "density": 1.4, "speed": 2.5, "dir": 0.2, "z": 1.4, **cue('winds', "Its winds blow")},
    {"type": "counter", "label": "NEPTUNE WIND", "from": 0, "to": 2000, "unit": "km/h", "x": .22, "y": .22,
     **cue('two', "Its winds blow", shift=-.1), "_t1abs": at('hour', "Its winds blow")},
    {"type": "meters", "title": "WIND", "x": .22, "y": .6, "bars": [
        {"label": "Jupiter", "level": .25, "note": "", "_rel_at": at("Jupiter's", "three times stronger")},
        {"label": "Neptune", "level": .78, "note": "3×", "_rel_at": at('three', "three times stronger")}], **cue('three', "three times stronger")}],
    {"shot": "flyby", "on": "n1"})
shot("Same rules as the other giants", "take their time", [
    {"type": "descent", "sky": ["#071233", "#3a63c9"], "cols": ["#5d86e0", "#3a63c9", "#9db8f2"], "speed": 650},
    {"type": "particles", "kind": "ice", "density": 1.5, "speed": 2.2, "dir": 0.3, "z": 1.4},
    {"type": "label", "text": "NO GROUND · NO OXYGEN", "x": .5, "y": .12, "size": 46, "tone": "red", **cue('ground', "take their time")},
    {"type": "loading", "text": "BREATH LEFT", "to": .05, "t1": 3.5, "x": .5, "y": .3, "tone": "red", **cue('breath', "take their time")},
    {"type": "frost", "amount": .5, "t1": 2.5, **cue('cold', "take their time")}],
    {"shot": "tilt-down", "shake": 5})
shot("Only one spacecraft", "Voyager two, at Uranus", [
    {"type": "planet", "kind": "neptune", "x": 1650, "y": 330, "r": 220, "light": SUN_L, "z": .8},
    {"type": "evidence", "src": "media/neptune.jpg", "credit": "NASA/JPL · Voyager 2", "tag": "REAL IMAGE · NASA VOYAGER 2, 1989",
     "x": .24, "y": .36, "w": 440, "h": 440, "rot": -.02, **cue('Voyager', "Voyager two, at Uranus")},
    {"type": "big", "text": "ONLY ONE", "x": .66, "y": .16, "size": 90, "tone": "yellow", **cue('one', "Only one spacecraft")},
    {"type": "timeline", "x": .66, "y": .42, "w": .55, "label": "VOYAGER 2", "range": [1985, 1990], "fmt": "year", "items": [
        {"v": 1986, "label": "URANUS", "_rel_at": at('Uranus', "Voyager two, at Uranus")},
        {"v": 1989, "label": "NEPTUNE", "_rel_at": at('Neptune', "Voyager two, at Uranus")}], **cue('Voyager', "Voyager two, at Uranus")}],
    {"shot": "wide"})
shot("And right now", "twenty hours to reach us", [
    {"type": "lightbeam", "from": {"kind": "earth", "r": 40, "label": "EARTH"}, "to": {"kind": "you", "r": 10, "label": "VOYAGER 2"},
     "secs": 72720, "label": "ONE RADIO MESSAGE", "dir": "h", "x": .5, "y": .55, "len": .8,
     **cue('signal', "twenty hours to reach us"), "_t1abs": at('us', "twenty hours to reach us", shift=.6)},
    {"type": "tag", "text": "RIGHT NOW · 13 DEC 2026 · NASA/JPL", "x": .05, "y": .06, **cue('now', "And right now")},
    {"type": "counter", "label": "VOYAGER 2 FROM EARTH", "from": 0, "to": 21.7, "unit": "billion km", "decimals": 1, "x": .5, "y": .2,
     **cue('twenty-one', "And right now", shift=-.1), "_t1abs": at('kilometers', "And right now")}],
    {"zoomFrom": 1.0, "zoomTo": 1.12})

# ───────────────────────────── TRUE STORY ─────────────────────────────
_lb = "In nineteen sixty-six"
shot("ever felt that fifteen-second clock", "One man has", [
    {"type": "planet", "id": "e0", "kind": "earth", "x": 1300, "y": 600, "r": 380, "light": SUN_L, "spin": .02, "lon": -95},
    {"type": "chapter", "n": "TRUE STORY", "text": "HAS ANYONE FELT IT?", "dur": 1.3},
    {"type": "callout", "target": "e0", "r": 60, "text": "HOUSTON", "lx": .3, "ly": .5, "dim": .4, **cue('man', "One man has")},
    {"type": "stamp", "text": "ONE MAN HAS", "x": .3, "y": .3, "size": 84, "tone": "yellow", **cue('man', "One man has")}],
    {"shot": "close", "on": "e0"})
shot(_lb, None, [
    {"type": "planet", "kind": "earth", "x": 1600, "y": 900, "r": 500, "light": SUN_L, "z": .75, "lon": -95},
    {"type": "tag", "text": "JIM LEBLANC · 1966 · NASA, HOUSTON", "x": .05, "y": .06, **cue('nineteen', _lb)},
    {"type": "doc", "org": "NASA · Houston", "title": "Vacuum chamber test", "fields": [["Tester", "Jim LeBlanc"], ["Job", "suit technician"], ["Chamber", "near vacuum"]],
     "x": .3, "y": .42, "w": .34, "h": .5, "rot": -.03, **cue('technician', _lb)},
    {"type": "gauge", "label": "CHAMBER AIR", "from": 0, "to": 98, "unit": "% GONE", "x": .74, "y": .36, "r": 150, "t1": 2.5, **cue('vacuum', _lb)}],
    {"shot": "push"})
shot("Suddenly, his suit", "he blacked out", [
    {"type": "planet", "kind": "earth", "x": 300, "y": 1300, "r": 800, "light": SUN_L, "z": .75, "lon": -95},
    {"type": "loading", "text": "SUIT PRESSURE", "to": .02, "t1": 1.2, "x": .76, "y": .1, "tone": "red", **cue('pressure', "Suddenly, his suit")},
    {"type": "body", "organ": ["brain", "skin"], "effect": "bubbles", "label": "SALIVA BUBBLING", "x": .35, "y": .42, "h": .6,
     "_rel_at": at('bubble', "saliva on his tongue"), **cue('saliva', "saliva on his tongue")},
    {"type": "timer", "label": "UNTIL BLACKOUT", "to": 14, "x": .72, "y": .36, **cue('After', "he blacked out"),
     "_t1abs": at('seconds', "he blacked out")},
    {"type": "stamp", "text": "BLACKOUT", "x": .72, "y": .56, "size": 80, **cue('blacked', "he blacked out")}],
    {"shot": "wide", "focus": {"from": 1.6, "to": 1, "at": .6, "dur": .8}})
shot("pumping air back in", "Fourteen seconds.", [
    {"type": "planet", "kind": "earth", "x": 960, "y": 1400, "r": 1100, "light": -1.5, "spin": .01, "lon": -95},
    {"type": "loading", "text": "REPRESSURIZING", "to": 1, "t1": 2, "x": .5, "y": .16, "tone": "green", **cue('pumping', "pumping air back in")},
    {"type": "stamp", "text": "HE WAS FINE", "x": .5, "y": .32, "size": 90, "tone": "green", **cue('fine', "he was fine"), "_durabs": at('Fourteen', "Fourteen seconds.") - .1},
    {"type": "label", "text": "the Mercury & Mars clock, on a real person", "x": .5, "y": .46, "size": 34, "tone": "yellow", **cue('real', "timed on a real human"), "_durabs": at('Fourteen', "Fourteen seconds.") - .1},
    {"type": "big", "text": "14 SECONDS", "x": .5, "y": .3, "size": 170, "tone": "yellow", **cue('Fourteen', "Fourteen seconds.")}],
    {"shot": "horizon"}, trans="leak", calm=True)

# ───────────────────────────── THE GAME ─────────────────────────────
OPT_ITEMS = [("Venus", ('Venus', "Venus?"), ('fastest', "fastest death on the list")),
             ("Mercury's night side", ('night', "night side"), ('air', "still no air")),
             ("Mars in summer", ('summer', "Mars, on a summer"), ('clock', "same vacuum clock")),
             ("A giant, holding your breath", ('giant', "A giant planet, holding"), None)]


def opts(first):
    a = S.span(L(first))[0]
    items = []
    for txt, on, out in OPT_ITEMS:
        it = {"text": txt, "at": round(at(*on) - a, 2)}
        if out: it["out"] = round(at(*out) - a, 2)
        items.append(it)
    return {"type": "options", "x": .06, "y": .14, "title": "PICK YOUR PLANET", "showAll": False, "items": items,
            "verdict": {"text": "SECONDS, NOT HOURS", "at": round(at('hours', "Never hours") - a, 2)}, "t0": 0}


shot("keeps you alive the longest", "fastest death on the list", [
    {"type": "planet", "id": "gj", "kind": "jupiter", "x": 1550, "y": 560, "r": 380, "light": SUN_L, "spin": .02, "z": .85},
    {"type": "chapter", "n": "THE GAME", "text": "WHICH PLANET WINS?", "dur": 1.3},
    opts("keeps you alive the longest"),
    {"type": "planet", "kind": "venus", "x": 1300, "y": 760, "r": 120, "light": SUN_L, **cue('Venus', "Venus?")},
    {"type": "stamp", "text": "NOPE", "x": .68, "y": .5, "size": 90, **cue('fastest', "fastest death on the list")}],
    {"shot": "wide", "on": "gj"})
shot("night side", L("still no air") + 1, [
    {"type": "planet", "id": "gm", "kind": "mercury", "x": 1350, "y": 560, "r": 380, "light": SUN_L, "phase": 2.4, "spin": .02},
    opts("night side"),
    {"type": "frost", "amount": .5, "t1": 2, **cue('minus', "drops to minus")},
    {"type": "thermo", "from": 20, "to": -180, "min": -200, "max": 40, "label": "MERCURY NIGHT", "x": .7, "y": .54,
     **cue('minus', "drops to minus", shift=-.1), "_t1abs": at('degrees', "drops to minus")},
    {"type": "stamp", "text": "15 SECONDS", "x": .45, "y": .3, "size": 70, **cue('Fifteen', L("still no air") + 1)}],
    {"shot": "extreme", "on": "gm"})
shot("Mars, on a summer", L("same vacuum clock") + 1, [
    {"type": "surface", "kind": "mars", "rocks": True, "seed": 21},
    {"type": "particles", "kind": "dust", "density": .6, "z": 1.35},
    opts("Mars, on a summer"),
    {"type": "thermo", "from": -60, "to": 20, "min": -160, "max": 40, "label": "WARM GROUND", "x": .72, "y": .54, "t1": .8, **cue('Warm', "same vacuum clock")},
    {"type": "stamp", "text": "SAME CLOCK", "x": .45, "y": .3, "size": 70, **cue('clock', "same vacuum clock")}],
    {"shot": "high"})
shot("A giant planet, holding", "Never hours", [
    {"type": "descent", "sky": ["#1e140e", "#9b7048"], "cols": ["#c9a477", "#a5784e", "#e8cfa5"], "speed": 500},
    opts("A giant planet, holding"),
    {"type": "stamp", "text": "BEST SHOT", "x": .7, "y": .2, "size": 76, "tone": "green", **cue('best', "your best shot")},
    {"type": "loading", "text": "AS LONG AS YOUR LUNGS LAST", "to": .1, "t1": 4, "x": .7, "y": .38, "tone": "red", **cue('lungs', "as long as your lungs")},
    {"type": "big", "text": "7 OF 8 PLANETS", "x": .7, "y": .55, "size": 76, "tone": "yellow", **cue('seven', "On seven of the eight")}],
    {"shot": "eye", "shake": 3})

# ───────────────────────────── THE PAYOFF ─────────────────────────────
shot("the answer I promised", "It's the air.", [
    {"type": "planet", "id": "pe", "kind": "earth", "x": 1500, "y": 620, "r": 330, "light": SUN_L, "spin": .02, "z": .85},
    {"type": "label", "text": "THE ANSWER", "x": .3, "y": .14, "size": 50, "tone": "yellow", **cue('answer', "the answer I promised")},
    {"type": "chain", "dir": "v", "x": .2, "y": .42, "w": 440, "h": 100, "gap": 40, "steps": [
        {"text": "NOT THE HEAT", "_rel_at": at('heat', "almost everywhere isn't the heat"), "tone": "red"},
        {"text": "NOT THE COLD", "_rel_at": at('cold', "almost everywhere isn't the heat"), "tone": "red"},
        {"text": "NOT THE ACID", "_rel_at": at('acid', "almost everywhere isn't the heat"), "tone": "red"}],
     **cue('heat', "almost everywhere isn't the heat")},
    {"type": "big", "text": "IT'S THE AIR", "x": .6, "y": .36, "size": 120, "tone": "yellow", **cue('air', "It's the air.")}],
    {"shot": "profile", "on": "pe"})
shot("Too little of it", None, [
    {"type": "panels", "titles": ["TOO LITTLE", "FAR TOO MUCH", "THE WRONG KIND"], "bg": ["rgba(40,40,52,.25)", "rgba(90,50,10,.25)", "rgba(70,45,25,.25)"], "stagger": .7,
     **cue('Too', "Too little of it")},
    {"type": "planet", "kind": "mercury", "x": 320, "y": 600, "r": 170, "light": SUN_L, **cue('Too', "Too little of it")},
    {"type": "planet", "kind": "venus", "x": 960, "y": 600, "r": 170, "light": SUN_L, **cue('much', "Too little of it")},
    {"type": "planet", "kind": "jupiter", "x": 1600, "y": 600, "r": 170, "light": SUN_L, **cue('wrong', "Too little of it")},
    {"type": "pill", "text": "NO AIR", "x": .1, "y": .16, "tone": "red", **cue('little', "Too little of it")},
    {"type": "pill", "text": "93× EARTH", "x": .43, "y": .16, "tone": "red", **cue('much', "Too little of it")},
    {"type": "pill", "text": "NO OXYGEN", "x": .76, "y": .16, "tone": "red", **cue('kind', "Too little of it")}],
    {"zoomFrom": 1.0, "zoomTo": 1.1})
shot("flips the whole question", "they're normal", [
    {"type": "lineup", "y": .4, "gap": 40, "items": [
        {"kind": "mercury", "r": 40, "label": "MERCURY", "at": 0}, {"kind": "venus", "r": 60, "label": "VENUS", "at": .15},
        {"kind": "mars", "r": 45, "label": "MARS", "at": .3}, {"kind": "jupiter", "r": 120, "label": "JUPITER", "at": .45},
        {"kind": "saturn", "r": 100, "label": "SATURN", "at": .6}, {"kind": "uranus", "r": 70, "label": "URANUS", "at": .75},
        {"kind": "neptune", "r": 68, "label": "NEPTUNE", "at": .9}], **cue('flips', "flips the whole question")},
    {"type": "label", "text": "MONSTERS?", "x": .5, "y": .12, "size": 50, "tone": "red", **cue('monsters', "as monsters")},
    {"type": "stamp", "text": "NORMAL", "x": .5, "y": .7, "size": 90, "tone": "yellow", **cue('normal', "they're normal")}],
    {"zoomFrom": 1.12, "zoomTo": 1.0}, trans="leak")
shot("Earth is the strange one", "never even starts", [
    {"type": "planet", "id": "e1", "kind": "earth", "x": 1150, "y": 560, "r": 400, "light": SUN_L, "spin": .03},
    {"type": "stamp", "text": "THE STRANGE ONE", "x": .3, "y": .14, "size": 66, "tone": "green", **cue('strange', "Earth is the strange one")},
    {"type": "pie", "x": .22, "y": .46, "r": 110, "title": "EARTH'S AIR", "slices": [
        {"v": 21, "label": "OXYGEN 21%", "col": "#4fd18b"}, {"v": 79, "label": "mostly nitrogen", "col": "#4a6ff0"}],
     **cue('oxygen', "a fifth of it is oxygen")},
    {"type": "callout", "target": "e1", "r": 410, "text": "JUST THICK ENOUGH", "lx": .78, "ly": .12, "dim": .25, **cue('thick', "a fifth of it is oxygen")},
    {"type": "stamp", "text": "CLOCK: NEVER STARTS", "x": .5, "y": .56, "size": 64, "tone": "green", **cue('starts', "never even starts")}],
    {"shot": "orbit", "on": "e1"}, calm=True)
a_end, _ = S.span(L("watch Falling Into Jupiter"), L("layer by layer"))
end_t = S.end + 20.0
shots.append({"start": a_end, "end": round(end_t, 2), "lines": [L("watch Falling Into Jupiter"), L("layer by layer")],
    "cam": {"zoomFrom": 1.0, "zoomTo": 1.08}, "calm": True, "trans": "fade",
    "els": [
        {"type": "planet", "kind": "jupiter", "x": 1450, "y": 470, "r": 300, "light": SUN_L, "spin": .02, "z": .85},
        {"type": "label", "text": "WATCH NEXT: FALLING INTO JUPITER", "x": .5, "y": .12, "size": 44, "tone": "yellow",
         **cue('Falling', "watch Falling Into Jupiter"), "_durabs": S.end},
        {"type": "endcard", "text": "Thanks for watching", "ask": "Which planet would you pick?", "t0": round(S.end - a_end, 2)},
        {"type": "label", "text": "FALLING INTO JUPITER", "x": .755, "y": .66, "size": 30, "tone": "yellow", "t0": round(S.end - a_end + 1.2, 2)},
        {"type": "label", "text": "your body vs 45 million bars", "x": .755, "y": .71, "size": 22, "t0": round(S.end - a_end + 1.4, 2)}]})

# fix-ups: options/timeline/lineup/meters items and other nested _rel_ fields relative to their element
for s in shots:
    for e in s["els"]:
        t0abs = None
        if "_at" in e: t0abs = e["_at"]
        elif "t0" in e: t0abs = s["start"] + e["t0"]
        else: t0abs = s["start"]
        for key in ("items", "bars", "layers", "steps"):
            for it in e.get(key, []) or []:
                for k in list(it):
                    if k.startswith('_rel_'): it[k[5:]] = round(max(0, it.pop(k) - t0abs), 2)
        if isinstance(e.get("verdict"), dict):
            v = e["verdict"]
            for k in list(v):
                if k.startswith('_rel_'): v[k[5:]] = round(v.pop(k) - t0abs, 2)
finish()
title = "How Long Could You Survive on All 8 Planets?"
brand = json.load(open(os.path.join(os.path.dirname(os.path.abspath(OUT)), 'brand.json')))
scene = {"width": 1920, "height": 1080, "fps": 30, "title": title, "mood": "dread", "captions": "words.json", "captionSize": 64,
         "lines": "lines.json", "brand": brand, "shots": shots}
json.dump(scene, open(OUT, 'w'), indent=1)
print(f'{OUT}: {len(shots)} shots, {end_t:.1f}s')
