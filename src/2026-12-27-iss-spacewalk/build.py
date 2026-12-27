"""ISS Spacewalk: 5 Things That Would Kill You First. 16:9 long video, photoreal 3D, built line by line (Sync pattern).
usage: python3 build.py lines.json scene.json"""
import json, sys, os
sys.path.insert(0, os.path.expanduser('~/orbit-engine/scripts'))
from sync import Sync
S = Sync(sys.argv[1]); OUT = sys.argv[2]
shots = []
E = {"kind": "earth"}


def shot(lines, els, cam=None, **kw):
    i, j = (lines, lines) if isinstance(lines, int) else lines
    a, b = S.span(i, j)
    d = {"start": a, "end": b, "els": els, "cam": dict(cam or {})}
    d.update({"line": i} if i == j else {"lines": [i, j]})
    if d["cam"].pop("comp", False):   # composed shot: keep the layout (no per-subject framing), a slow push in ~4.5 s segments
        n = max(1, round((b - a) / 4.5)); d["cam"]["cuts"] = [{"at": round((b - a) * k / n, 2), "shot": d["cam"].get("shot", "push"), "on": "_comp"} for k in range(n)]
        d["cam"].setdefault("zoomFrom", 1.0); d["cam"].setdefault("zoomTo", 1.12)
    d["cam"].setdefault("cuts", "auto"); d["cam"].setdefault("every", 2.6)
    d.update(kw); shots.append(d); return a


def cue(word, line, n=1, shift=0.0):
    return {"cue": word, **({"cueN": n} if n > 1 else {}), "_at": round(S.word(word, line, n) + shift, 2)}


def W(word, line, n=1): return S.word(word, line, n)
def dur(w1, l1, w2, l2, pad=0.3): return round(W(w2, l2) - W(w1, l1) + pad, 2)


def real(src, credit, tag, word, line, **kw):
    d = {"type": "evidence", "src": src, "credit": credit, "tag": tag, **cue(word, line), "x": .5, "y": .34, "w": 760, "h": 470}
    d.update(kw); return d


def you(**kw):
    d = {"type": "astronaut", "id": "you", "x": 960, "y": 560, "s": 420, "mood": "calm", "pose": "float"}; d.update(kw); return d


def horizon(**kw):
    d = {"type": "planet", **E, "x": 960, "y": 2350, "r": 1500, "light": -2.2, "z": .8, "spin": .004}; d.update(kw); return d


def finish():
    for s in shots:
        ys = [e for e in s["els"] if e["type"] == "astronaut"]; ps = [e for e in s["els"] if e["type"] == "planet" and e.get("y", 0) > 1080]
        for p in ps:
            for a in ys:   # Earth as a backdrop beside and behind YOU (big in the foreground), so it stays in his framing
                side = 1 if a["x"] < 960 else -1
                p.update(x=round(a["x"] + side * 620), y=round(a["y"] + 380), r=560, z=.8)
        for e in s["els"]:
            if "_at" in e: e["t0"] = round(e.pop("_at") - s["start"], 2)
        rng = s.get("lines") or [s.get("line"), s.get("line")]
        starts = sorted(e.get("t0", 0) for e in s["els"]); pts = list(s["cam"].get("punch", []))
        for li in range(rng[0], rng[1] + 1):
            ws = S.L[li]["words"]
            for k in range(0, len(ws), 6):
                t = round(ws[k][0] - s["start"], 2)
                if t < 1.0 or t > s["end"] - s["start"] - .5 or any(abs(t - x) < 1.3 for x in starts + pts): continue
                pts.append(t)
        if pts: s["cam"]["punch"] = sorted(pts); s["cam"].setdefault("punchAmt", .04)
        if s["cam"].get("cuts") is None: s["cam"].pop("cuts", None); s["cam"].pop("every", None)


# ── COLD OPEN ──────────────────────────────────────────────────────────────
shot((0, 3), [
  horizon(),
  you(x=1480, y=560, s=420, mood="shock", pose="reach", rot=.15),
  {"type": "particles", "kind": "ice", "density": .5, "z": 1.35, **cue('drown', 1)},
  {"type": "big", "text": "YOU COULD DROWN", "size": 110, "x": .3, "y": .16, "tone": "red", "dur": round(W('kill', 3) - W('drown', 1) - .3, 2), **cue('drown', 1)},
  {"type": "label", "text": "SPACEWALK · JULY 2013", "x": .3, "y": .27, "dur": round(W('kill', 3) - W('2013', 2) - .3, 2), "size": 34, "tone": "yellow", **cue('2013', 2)},
  {"type": "big", "text": "WHAT KILLS YOU FIRST?", "size": 100, "x": .33, "y": .16, "tone": "yellow", **cue('kill', 3)}],
  {"shot": "wide>medium", "on": "you", "comp": True})
shot((4, 6), [
  horizon(y=2100, r=1300, lon=40),
  real("media/iss066e080382.jpg", "NASA/JSC · Thomas Pesquet", "REAL IMAGE · NASA ISS, 2021", 'station', 5, y=.36),
  {"type": "tag", "text": "21 DEC 2026 · ISS COOLING PUMP", "x": .56, "y": .05, **cue('twenty-first', 5)},
  {"type": "stamp", "text": "PUMP DOWN", "x": .78, "y": .2, **cue('died', 5)},
  {"type": "label", "text": "SPACEWALK 2: SCHEDULED TODAY", "x": .5, "y": .72, "size": 36, "tone": "yellow", **cue('today', 6)}],
  {"shot": "horizon"})
shot((7, 9), [
  horizon(y=2400, r=1550, lon=-60, light=-2.6),
  you(x=1400, y=560, s=400, mood="happy", pose="wave", rot=-.1),
  {"type": "big", "text": "5 KILLERS", "size": 130, "x": .24, "y": .5, "tone": "yellow", **cue('five', 8)},
  {"type": "pill", "text": "THE WORST: THE JOB THEY'RE DOING RIGHT NOW", "x": .05, "y": .08, "tone": "red", **cue('dangerous', 9)}],
  {"shot": "medium", "on": "you", "comp": True})

# ── KILLER 1: THE BENDS ────────────────────────────────────────────────────
shot((10, 13), [
  {"type": "planet", **E, "x": 1400, "y": 1450, "r": 900, "light": -2.4, "z": .85, "spin": .01, "lon": 80},
  {"type": "chapter", "n": "KILLER #1", "text": "BEFORE THE HATCH", "dur": 1.3},
  {"type": "compare", "a": "Inside the station", "b": "Inside your suit", "y": .2, "x": .4, "w": .7, "rowH": 120, "toneA": "cyan",
   "rows": [{"label": "Pressure (psi)", "a": 14.7, "b": 4.3, "unit": "psi", "dec": 1, "badge": False, "at": round(W('fourteen', 11) - W('station', 11), 2), "t1": 1.0}],
   **cue('station', 11)},
  {"type": "label", "text": "LESS THAN 1/3", "x": .4, "y": .6, "size": 54, "tone": "red", **cue('third', 13)}],
  {"shot": "orbit", "comp": True})
shot((14, 17), [
  {"type": "macro", "kind": "vessel", "effect": "bubbles", "at": round(W('bubbles', 15) - S.span(14)[0] - .3, 2), "t1": 1.8},
  {"type": "label", "text": "DISSOLVED NITROGEN", "x": .5, "y": .1, "size": 40, "tone": "yellow", **cue('nitrogen', 14)},
  {"type": "stamp", "text": "THE BENDS", "x": .5, "y": .22, **cue('bends', 16)}],
  {"shot": "close"}, trans="cut")
shot((18, 20), [
  horizon(y=2300, r=1450, lon=120, light=-1.8),
  you(x=760, y=560, s=430, mood="calm", pose="float", rot=.05),
  {"type": "timer", "label": "PREBREATHE (ONE METHOD)", "from": 0, "to": 14400, "x": .74, "y": .14, "t1": 1.6, **cue('four', 19)},
  {"type": "label", "text": "PURE OXYGEN", "x": .74, "y": .32, "size": 40, "tone": "yellow", **cue('oxygen', 18)},
  {"type": "label", "text": "OR: CAMP OUT OVERNIGHT IN THE AIRLOCK", "x": .5, "y": .72, "size": 34, **cue('overnight', 20)}],
  {"shot": "push", "on": "you"})
shot((21, 23), [
  {"type": "planet", **E, "x": 960, "y": 1900, "r": 1150, "light": -2.0, "z": .8, "lon": 150},
  {"type": "chain", "y": .3, "steps": [
     {"text": "SHORT, HARD\nEXERCISE", "at": 0},
     {"text": "PURE\nOXYGEN", "at": round(W('oxygen', 21) - W('exercise', 21), 2)},
     {"text": "NITROGEN\nOUT", "at": round(W('nitrogen', 21) - W('exercise', 21), 2), "tone": "green"}], **cue('exercise', 21)},
  {"type": "gauge", "label": "BENDS RISK LIMIT", "from": 0, "to": 4, "min": 0, "max": 10, "unit": "%", "x": .5, "y": .62, "r": 150,
   "mark": {"v": 4, "label": "4%"}, "t1": 1.0, **cue('four', 22)},
  {"type": "stamp", "text": "LONGEST WAIT FOR A DOOR", "tone": "yellow", "x": .5, "y": .2, "size": 80, **cue('door', 23)}],
  {"shot": "looming"})
shot((24, 26), [
  horizon(y=2350, r=1500, lon=200, light=-2.4),
  you(x=1150, y=540, s=420, mood="happy", pose="reach", rot=-.2, flip=True),
  {"type": "pill", "text": "NASA: NO CASE OF THE MOST SERIOUS BENDS IN SPACEFLIGHT", "x": .04, "y": .08, "tone": "green", **cue('never', 24)},
  {"type": "stamp", "text": "HATCH OPEN", "tone": "green", "x": .3, "y": .3, **cue('hatch', 26)}],
  {"shot": "wide", "on": "you"})

# ── KILLER 2: HEAT AND COLD ────────────────────────────────────────────────
shot((27, 30), [
  {"type": "sun", "x": 1700, "y": 200, "r": 60, "z": .7},
  {"type": "planet", **E, "x": 700, "y": 1500, "r": 900, "light": -.6, "z": .85, "lon": 10},
  {"type": "chapter", "n": "KILLER #2", "text": "HEAT AND COLD", "dur": 1.3},
  {"type": "thermo", "label": "IN SUNLIGHT", "from": 0, "to": 121, "min": -200, "max": 200, "x": .25, "y": .42, "t1": dur('two', 29, 'Fahrenheit', 29), **cue('two', 29, shift=-.2), "cueN": 2},
  {"type": "label", "text": "+250 °F", "x": .25, "y": .64, "size": 48, "tone": "red", **cue('Fahrenheit', 29)},
  {"type": "thermo", "label": "IN SHADOW", "from": 0, "to": -157, "min": -200, "max": 200, "x": .52, "y": .42, "t1": dur('minus', 30, 'fifty', 30), **cue('minus', 30, shift=-.2)},
  {"type": "label", "text": "-250 °F", "x": .52, "y": .64, "size": 48, "tone": "yellow", **cue('fifty', 30), "cueN": 2}],
  {"shot": "flyby", "on": 1})
shot((31, 34), [
  {"type": "planet", **E, "x": 960, "y": 540, "r": 640, "light": -2.4, "z": .8, "spin": .02},
  {"type": "mapview", "title": "ONE ORBIT ≈ 90 MINUTES", "w": .6, "y": .42, "scroll": 6, "night": {"at": round(W('around', 32) - S.span(31)[0], 2), "t1": 3},
   **cue('station', 32)},
  {"type": "counter", "label": "SUNRISES PER DAY", "from": 0, "to": 16, "x": .84, "y": .14, "t1": .9, **cue('sixteen', 33)},
  {"type": "label", "text": "EVERY ~45 MIN: OVEN ↔ FREEZER", "x": .5, "y": .74, "size": 36, "tone": "yellow", **cue('forty-five', 34)}],
  {"shot": "extreme"})
shot((35, 38), [
  horizon(y=2200, r=1400, lon=260, light=-2.0),
  you(x=760, y=560, s=470, mood="happy", pose="float", rot=.1),
  {"type": "stamp", "text": "UNDERWEAR", "tone": "yellow", "x": .74, "y": .2, **cue('underwear', 35)},
  {"type": "scalebar", "x": .74, "y": .44, "w": 420, "text": "≈ 300 FT OF COOLING TUBES", "tone": "cyan", **cue('three', 37)},
  {"type": "label", "text": "UP TO 16 LAYERS", "x": .74, "y": .58, "size": 40, **cue('sixteen', 38)}],
  {"shot": "close", "on": "you"})
shot((39, 42), [
  {"type": "planet", **E, "x": 960, "y": 2000, "r": 1200, "light": -2.2, "z": .8, "lon": 300},
  real("media/iss065e129879.jpg", "NASA/JSC", "REAL IMAGE · NASA ISS SPACEWALK, 2021", 'backpack', 39, x=.36, y=.34, w=620, h=380),
  {"type": "counter", "label": "OLD SUIT ON EARTH", "from": 0, "to": 113, "unit": "kg", "x": .8, "y": .14, "t1": dur('one', 40, 'kilograms', 40), **cue('one', 40, shift=-.15)},
  {"type": "stamp", "text": "0 kg UP HERE", "tone": "green", "x": .78, "y": .44, **cue('nothing', 41)},
  {"type": "label", "text": "a refrigerator you wear", "x": .78, "y": .6, "size": 34, **cue('refrigerator', 42)}],
  {"shot": "high"})
shot(43, [
  {"type": "macro", "kind": "skin", "effect": "burn", "at": round(W('cook', 43) - S.span(43)[0] - .3, 2), "t1": 1.2},
  {"type": "frost", "amount": .7, "t1": 1.2, **cue('froze', 43)},
  {"type": "label", "text": "SUN SIDE: COOKS · SHADE SIDE: FREEZES", "x": .5, "y": .1, "size": 36, "tone": "red", **cue('sunny', 43)}],
  {"shot": "extreme"}, trans="cut")

# ── KILLER 3: DROWNING ─────────────────────────────────────────────────────
shot((44, 47), [
  {"type": "planet", **E, "x": 960, "y": 2300, "r": 1450, "light": -2.2, "z": .85, "lon": 20},
  {"type": "chapter", "n": "KILLER #3", "text": "DROWNING", "dur": 1.3},
  {"type": "tag", "text": "EVA 23 · 16 JULY 2013 · LUCA PARMITANO", "x": .56, "y": .05, **cue('sixteenth', 46)},
  {"type": "timer", "label": "INTO THE SPACEWALK", "from": 0, "to": 2640, "x": .3, "y": .14, "t1": 1.2, **cue('forty-four', 46)},
  {"type": "label", "text": "\u201cA LOT OF WATER ON THE BACK OF MY HEAD\u201d", "x": .5, "y": .4, "size": 40, "tone": "yellow", **cue('water', 47), "cueN": 2}],
  {"shot": "horizon"})
shot((48, 51), [
  horizon(y=2400, r=1550, lon=60, light=1.0, phase=2.0),
  you(x=960, y=520, s=460, mood="scared", pose="panic"),
  {"type": "particles", "kind": "ice", "density": .9, "speed": .4, "z": 1.3, **cue('drip', 49)},
  {"type": "label", "text": "IN ZERO G, WATER CLINGS", "x": .5, "y": .1, "size": 42, "tone": "yellow", **cue('clings', 50)},
  {"type": "callout", "target": "you", "text": "EARS · EYES · NOSE", "lx": .22, "ly": .3, **cue('ears', 51)}],
  {"shot": "medium", "on": "you"})
shot((52, 54), [
  {"type": "planet", **E, "x": 1500, "y": 700, "r": 420, "light": 1.2, "phase": 1.8, "z": .8, "lon": 40},
  {"type": "body", "organ": "lungs", "effect": "fluid", "at": round(W('mouth', 52) - S.span(52)[0], 2), "t1": 2, "x": .32, "y": .55},
  {"type": "label", "text": "BREATHING THROUGH HIS MOUTH", "x": .5, "y": .1, "size": 40, **cue('mouth', 52)},
  {"type": "label", "text": "RADIO CUTTING OUT", "x": .5, "y": .17, "size": 34, "tone": "red", **cue('radio', 53)}],
  {"shot": "close", "cuts": None}, trans="cut")
shot((55, 58), [
  {"type": "planet", **E, "x": 960, "y": 2000, "r": 1250, "light": -2.2, "z": .85, "spin": .01, "lon": 70},
  {"type": "timeline", "label": "EVA 23 · MINUTES INTO THE SPACEWALK", "fmt": "none", "range": [40, 105], "y": .4, "w": .82,
   "items": [{"v": 44, "label": "44 MIN", "sub": "water reported", "at": 0},
             {"v": 67, "label": "67 MIN", "sub": "ordered back", "at": round(W('sixty-seven', 55) - W('order', 55), 2), "tone": "red"},
             {"v": 72, "label": "72 MIN", "sub": "at the airlock", "at": round(W('seventy-two', 56) - W('order', 55), 2)}], **cue('order', 55)},
  {"type": "label", "text": "COLD + METALLIC = COOLING WATER", "x": .5, "y": .7, "size": 38, "tone": "yellow", **cue('metal', 57)}],
  {"shot": "tilt-up", "comp": True})
shot((59, 61), [
  {"type": "planet", **E, "x": 960, "y": 2000, "r": 1200, "light": 1.4, "phase": 1.9, "z": .8, "lon": 100},
  real("media/iss036e019660.jpg", "NASA/JSC", "REAL IMAGE · NASA EVA 23, 2013", 'NASA', 59, x=.3, y=.36, w=420, h=560),
  {"type": "counter", "label": "WATER IN HIS HELMET", "from": 0, "to": 1.5, "unit": "liters", "decimals": 1, "x": .72, "y": .14, "t1": dur('one', 59, 'liters', 59), **cue('one', 59, shift=-.15)},
  {"type": "label", "text": "MORE THAN 3 SODA CANS", "x": .72, "y": .32, "size": 38, "tone": "yellow", **cue('cans', 60)},
  {"type": "timer", "label": "HELMET OFF AT", "from": 0, "to": 6000, "x": .72, "y": .48, "t1": 1.2, **cue('hundred', 61)}],
  {"shot": "low"})
shot((62, 63), [
  {"type": "planet", **E, "x": 960, "y": 540, "r": 600, "light": -2.2, "z": .8, "lon": 140, "spin": .02},
  {"type": "chain", "y": .32, "steps": [
     {"text": "DRAIN HOLES\nBLOCKED", "at": 0, "tone": "red"},
     {"text": "COOLING\nWATER", "at": round(W('water', 63) - W('Inorganic', 63), 2)},
     {"text": "INTO HIS\nAIR SUPPLY", "at": round(W('air', 63) - W('Inorganic', 63), 2), "tone": "red"}], **cue('Inorganic', 63)},
  {"type": "big", "text": "THE CAUSE?", "size": 110, "y": .7, "tone": "yellow", **cue('cause', 62)}],
  {"shot": "crash"})
shot((64, 66), [
  horizon(y=2300, r=1450, lon=180, light=-2.2),
  you(x=1150, y=560, s=430, mood="calm", pose="float", rot=-.15),
  {"type": "pill", "text": "PURE OXYGEN", "x": .05, "y": .1, **cue('oxygen', 65)},
  {"type": "pill", "text": "HEAT + COLD", "x": .05, "y": .18, **cue('heat', 65)},
  {"type": "pill", "text": "ONE CLOGGED PART", "x": .05, "y": .26, "tone": "red", **cue('clogged', 65)},
  {"type": "stamp", "text": "BULLETS?", "tone": "yellow", "x": .3, "y": .5, **cue('bullets', 66)}],
  {"shot": "wide", "on": "you"}, trans="leak")

# ── KILLER 4: SPACE BULLETS ────────────────────────────────────────────────
shot((67, 69), [
  {"type": "planet", **E, "x": 960, "y": 2150, "r": 1350, "light": -2.0, "z": .85, "lon": 220},
  {"type": "chapter", "n": "KILLER #4", "text": "SPACE BULLETS", "dur": 1.3},
  {"type": "counter", "label": "ORBIT SPEED", "from": 0, "to": 8, "unit": "km/s", "x": .2, "y": .14, "t1": dur('eight', 67, 'second', 67, .1), **cue('eight', 67, shift=-.15)},
  {"type": "label", "text": "THE STATION: ~5 MILES EVERY SECOND", "x": .62, "y": .14, "size": 34, **cue('five', 68)},
  {"type": "scalebar", "x": .5, "y": .4, "w": 600, "text": "109 m END TO END · LONGER THAN A FOOTBALL FIELD", "tone": "yellow", **cue('one', 69)},
  {"type": "counter", "label": "MASS", "from": 0, "to": 420000, "unit": "kg", "x": .5, "y": .56, "t1": dur('four', 69, 'kilograms', 69), **cue('four', 69, shift=-.15), "cueN": 2}],
  {"shot": "descend"})
shot((70, 73), [
  {"type": "planet", **E, "x": 960, "y": 1900, "r": 1150, "light": -2.4, "z": .8, "lon": 250},
  {"type": "asteroid", "x": 560, "y": 420, "r": 70, "vx": 60, "vy": 10, "seed": 3, "spin": 1.5, "light": -2.4},
  {"type": "asteroid", "x": 1350, "y": 470, "r": 50, "vx": -50, "vy": 10, "seed": 8, "spin": 2, "light": -2.4},
  {"type": "asteroid", "x": 960, "y": 300, "r": 36, "vx": 40, "vy": 15, "seed": 11, "spin": 2, "light": -2.4},
  {"type": "particles", "kind": "dust", "density": 1.2, "speed": 3.5, "z": 1.35, **cue('junk', 70)},
  {"type": "label", "text": "SATELLITES · ROCKET PARTS · PAINT · ROCK", "x": .5, "y": .62, "size": 36, **cue('satellites', 71)},
  {"type": "counter", "label": "AVERAGE CRASH SPEED", "from": 0, "to": 10, "unit": "km/s", "x": .5, "y": .2, "t1": dur('ten', 72, 'second', 72, .1), **cue('ten', 72, shift=-.15)},
  {"type": "shockwave", "x": .62, "y": .45, "r": .3, "shake": 10, **cue('bullet', 73)},
  {"type": "stamp", "text": "LIKE A BULLET", "x": .7, "y": .3, **cue('bullet', 73)}],
  {"shot": "track", "comp": True})
shot((74, 75), [
  {"type": "planet", **E, "x": 1350, "y": 1500, "r": 800, "light": -2.6, "z": .85, "spin": .01, "lon": 280},
  {"type": "counter", "label": "LARGE TRACKED OBJECTS", "from": 0, "to": 50000, "x": .25, "y": .12, "t1": dur('fifty', 74, 'objects', 74), **cue('fifty', 74, shift=-.15)},
  {"type": "counter", "label": "MILLIMETER-SIZED PIECES (EST.)", "from": 1, "to": 100000000, "log": True, "x": .25, "y": .3, "t1": dur('hundred', 74, 'pieces', 74), **cue('hundred', 74, shift=-.15)},
  {"type": "label", "text": "STATION ARMOR STOPS UP TO 1 cm", "x": .3, "y": .5, "size": 38, "tone": "yellow", **cue('centimeter', 75)}],
  {"shot": "profile", "comp": True})
shot((76, 77), [
  {"type": "planet", **E, "x": 960, "y": 2300, "r": 1450, "light": -2.0, "z": .85, "lon": 300},
  {"type": "asteroid", "id": "junk", "x": 1450, "y": 300, "r": 90, "vx": -60, "seed": 21, "spin": .8, "light": -2.6},
  {"type": "vector", "x": .5, "y": .5, "dir": "up", "len": 220, "tone": "cyan", "label": "STATION MOVES ASIDE", **cue('way', 76)},
  {"type": "counter", "label": "DODGES SINCE 1999", "from": 0, "to": 41, "x": .25, "y": .14, "t1": .9, **cue('forty-one', 77)}],
  {"shot": "looming", "comp": True})
shot((78, 81), [
  horizon(y=2250, r=1420, lon=310, light=-2.2),
  you(x=900, y=560, s=480, mood="scared", pose="reach", rot=.2),
  {"type": "asteroid", "x": 200, "y": 260, "r": 10, "vx": 600, "vy": 50, "seed": 5, "spin": 3, **cue('armor', 78)},
  {"type": "stamp", "text": "FABRIC + LUCK", "tone": "yellow", "x": .2, "y": .5, **cue('luck', 79)},
  {"type": "pill", "text": "THE WORST: INSIDE THE PIPES", "x": .6, "y": .08, "tone": "red", **cue('pipes', 81)}],
  {"shot": "close", "on": "you"})

# ── KILLER 5: AMMONIA ──────────────────────────────────────────────────────
shot((82, 83), [
  {"type": "sun", "x": 220, "y": 180, "r": 50, "z": .7},
  {"type": "planet", **E, "x": 960, "y": 2100, "r": 1300, "light": -2.2, "z": .85, "lon": 330},
  {"type": "chapter", "n": "KILLER #5", "text": "AMMONIA", "dur": 1.3},
  {"type": "chain", "y": .3, "steps": [
     {"text": "STATION\nHEAT", "at": 0}, {"text": "AMMONIA\nLOOPS", "at": round(W('loops', 83) - W('heat', 83), 2)},
     {"text": "OUT TO\nSPACE", "at": round(W('space', 83) - W('heat', 83), 2)}], **cue('heat', 83)},
  {"type": "stamp", "text": "TOXIC", "x": .5, "y": .62, **cue('toxic', 83)}],
  {"shot": "reveal", "comp": True})
shot((84, 85), [
  {"type": "planet", **E, "x": 960, "y": 540, "r": 620, "light": -2.0, "z": .8, "lon": 0, "spin": .02},
  {"type": "tag", "text": "21 DEC 2026 · LOOP B", "x": .56, "y": .05, **cue('twenty-first', 84)},
  {"type": "chain", "y": .32, "steps": [
     {"text": "VOLTAGE\nSPIKE", "at": 0, "tone": "red"}, {"text": "BREAKER\nTRIPS", "at": round(W('tripped', 84) - W('circuit', 84), 2), "tone": "red"},
     {"text": "PUMP WON'T\nRESTART", "at": round(W('restart', 84) - W('circuit', 84), 2), "tone": "red"}], **cue('circuit', 84)},
  {"type": "label", "text": "3 MODULES POWERED DOWN · LOAD MOVED TO LOOP A", "x": .5, "y": .7, "size": 34, "tone": "yellow", **cue('three', 85)}],
  {"shot": "orbit", "comp": True})
shot((86, 89), [
  {"type": "planet", **E, "x": 1500, "y": 2000, "r": 1100, "light": -2.2, "z": .85, "lon": 30},
  {"type": "meters", "title": "COOLING LOOPS", "x": .3, "y": .5, "bars": [
     {"label": "LOOP A", "level": .95, "note": "RUNNING", "at": 0}, {"label": "LOOP B", "level": .04, "note": "DOWN", "at": .4}], **cue('safe', 86)},
  {"type": "timeline", "label": "AMMONIA PUMP SWAPS", "fmt": "none", "range": [2008, 2028], "x": .66, "y": .3, "w": .55,
   "items": [{"v": 2010, "label": "2010", "sub": "3 spacewalks", "at": 0},
             {"v": 2013, "label": "2013", "sub": "2 spacewalks", "at": round(W('two', 89) - W('third', 88), 2)},
             {"v": 2026, "label": "2026", "sub": "this week", "at": round(W('two', 89) - W('third', 88) + .9, 2), "tone": "red"}], **cue('third', 88)}],
  {"shot": "dutch"})
shot((90, 91), [
  {"type": "planet", **E, "x": 960, "y": 2050, "r": 1300, "light": -2.0, "z": .8, "lon": 60},
  real("media/iss065e129879.jpg", "NASA/JSC", "REAL IMAGE · NASA ISS SPACEWALK, 2021", 'Christmas', 90, x=.34, y=.36, w=620, h=380, zoom=1.6, fx=.55, fy=.45),
  {"type": "timer", "label": "24 DEC SPACEWALK", "from": 0, "to": 22800, "x": .78, "y": .14, "t1": dur('six', 90, 'minutes', 90), **cue('six', 90, shift=-.15)},
  {"type": "counter", "label": "ISS SPACEWALK NO. (CBS)", "from": 0, "to": 287, "x": .78, "y": .36, "t1": dur('two', 91, 'spacewalk', 91), **cue('two', 91, shift=-.15)}],
  {"shot": "low"})
shot((92, 93), [
  {"type": "planet", **E, "x": 960, "y": 1950, "r": 1250, "light": -2.4, "z": .8, "lon": 90, "spin": .01},
  {"type": "counter", "label": "PUMP WEIGHT ON EARTH", "from": 0, "to": 780, "unit": "lb", "x": .25, "y": .14, "t1": dur('seven', 92, 'pounds', 92), **cue('seven', 92, shift=-.15)},
  {"type": "loading", "text": "AMMONIA LINES FREED", "to": .5, "x": .5, "y": .42, "t1": 1.0, **cue('freed', 93)},
  {"type": "stamp", "text": "CLAMP STUCK", "x": .72, "y": .22, **cue('clamp', 93)}],
  {"shot": "push", "comp": True})
shot((94, 97), [
  horizon(y=2300, r=1450, lon=120, light=-2.2),
  you(x=900, y=560, s=450, mood="shock", pose="panic"),
  {"type": "particles", "kind": "ice", "density": 1.4, "speed": 1.4, "color": "#f4ffb0", "z": 1.3, **cue('sprays', 94)},
  {"type": "stamp", "text": "POISON", "x": .76, "y": .24, **cue('poison', 95)},
  {"type": "label", "text": "BAKE THE AMMONIA OFF BEFORE YOU GO IN", "x": .5, "y": .1, "size": 36, "tone": "yellow", **cue('bake', 96)},
  {"type": "label", "text": "SPACEWALK 2: SCHEDULED THIS MORNING", "x": .7, "y": .62, "size": 32, **cue('morning', 97)}],
  {"shot": "medium", "on": "you"})

# ── THE SURVIVAL GAME ──────────────────────────────────────────────────────
opts = [("Let go and drift", 'drifting', 100, None, None), ("Tethers fail: SAFER jetpack", 'tethers', 102, None, None),
        ("Oxygen runs low", 'oxygen', 105, None, None), ("Hit by debris", 'debris', 107, 'small', 109)]
def options(s0, verdict=None):
    it = []
    for txt, w, l, wo, lo in opts:
        d = {"text": txt, "at": round(W(w, l) - s0, 2)}
        if wo: d["out"] = round(W(wo, lo) - s0, 2)
        it.append(d)
    o = {"type": "options", "title": "THE SURVIVAL GAME", "x": .05, "y": .14, "items": it, "t0": 0}
    if verdict: o["verdict"] = verdict
    return o
a = shot((98, 104), [
  horizon(y=2350, r=1500, lon=150, light=-2.2),
  you(x=1200, y=520, s=380, mood="scared", pose="tumble", vx=15, spin=.25),
  {"type": "chapter", "n": "SURVIVAL", "text": "COULD YOU SURVIVE IT?", "dur": 1.3},
  options(S.span(98)[0]),
  {"type": "stamp", "text": "CAUGHT", "tone": "green", "x": .74, "y": .24, **cue('catch', 101)},
  {"type": "label", "text": "A LIFEBOAT THE SIZE OF A BACKPACK", "x": .7, "y": .66, "size": 32, "tone": "yellow", **cue('lifeboat', 104)}],
  {"shot": "wide", "on": "you"})
a = shot((105, 109), [
  {"type": "planet", **E, "x": 1400, "y": 1400, "r": 850, "light": -2.0, "z": .85, "lon": 180},
  options(S.span(105)[0]),
  {"type": "timer", "label": "MAIN OXYGEN (OLDER SUITS)", "from": 0, "to": 25200, "x": .74, "y": .14, "t1": 1.2, **cue('seven-hour', 106)},
  {"type": "label", "text": "+ 30-MINUTE BACKUP", "x": .74, "y": .32, "size": 38, "tone": "green", **cue('thirty-minute', 106)},
  {"type": "asteroid", "x": 1700, "y": 120, "r": 14, "vx": -500, "vy": 120, "seed": 9, "spin": 3, **cue('hit', 107)},
  {"type": "stamp", "text": "NO PLAN FOUR", "x": .74, "y": .5, **cue('plan', 108), "cueN": 3}],
  {"shot": "dutch"})
shot((110, 115), [
  {"type": "planet", **E, "x": 960, "y": 2300, "r": 1450, "light": -2.2, "z": .8, "lon": 210},
  {"type": "chain", "y": .3, "steps": [
     {"text": "THE BENDS", "sub": "at the door", "at": round(W('bends', 111) - W('answer', 110), 2)},
     {"text": "HEAT + COLD", "sub": "every 45 min", "at": round(W('Heat', 112) - W('answer', 110), 2)},
     {"text": "WATER", "sub": "can drown you", "at": round(W('Water', 113) - W('answer', 110), 2)},
     {"text": "DEBRIS", "sub": "can shoot you", "at": round(W('Debris', 114) - W('answer', 110), 2)},
     {"text": "AMMONIA", "sub": "this week", "at": round(W('ammonia', 115) - W('answer', 110), 2), "tone": "red"}], **cue('answer', 110)}],
  {"shot": "horizon"})

# ── THE REVERSAL ───────────────────────────────────────────────────────────
shot((116, 120), [
  horizon(y=2350, r=1500, lon=240, light=-2.6),
  you(x=1000, y=540, s=440, mood="happy", pose="wave", rot=.1),
  {"type": "label", "text": "EVERY KILLER HAS AN ANSWER", "x": .5, "y": .1, "size": 40, "tone": "yellow", **cue('answer', 118)},
  {"type": "stamp", "text": "A SPACECRAFT SHAPED LIKE YOU", "tone": "green", "x": .72, "y": .55, "size": 66, **cue('spacecraft', 120)}],
  {"shot": "push", "on": "you"}, trans="leak", calm=True)
shot((121, 124), [
  {"type": "planet", **E, "x": 960, "y": 2000, "r": 1200, "light": -2.0, "z": .8, "lon": 270},
  real("media/iss023e057948.jpg", "NASA/JSC", "REAL IMAGE · NASA ISS, 2010", 'close', 121, x=.5, y=.36, w=820, h=460),
  {"type": "counter", "label": "BOARD RECOMMENDATIONS", "from": 0, "to": 49, "x": .72, "y": .66, "t1": .9, **cue('forty-nine', 121)},
  {"type": "stamp", "text": "THE SUIT GOT THERE FIRST", "tone": "green", "x": .5, "y": .2, "size": 80, **cue('suit', 124)}],
  {"shot": "high"}, calm=True)
shot((125, 126), [
  {"type": "planet", **E, "x": 960, "y": 2150, "r": 1250, "light": -2.0, "z": .8, "lon": 300},
  {"type": "lineup", "y": .5, "gap": 40, "items": [
     {"kind": k, "r": r, "label": k.upper(), "at": i * .35} for i, (k, r) in enumerate([("mercury", 40), ("venus", 70), ("earth", 72), ("mars", 50), ("jupiter", 150), ("saturn", 130), ("uranus", 95), ("neptune", 92)])], **cue('If', 125)},
  {"type": "label", "text": "WATCH NEXT: HOW LONG COULD YOU SURVIVE ON ALL 8 PLANETS?", "x": .5, "y": .14, "size": 36, "tone": "yellow", **cue('watch', 125)}],
  {"shot": "wide", "comp": True}, calm=True)
finish()
end0 = shots[-1]["end"]
shots.append({"start": end0, "end": round(end0 + 20, 2), "line": len(S.L) - 1, "trans": "leak", "calm": True,
  "els": [{"type": "planet", **E, "x": 960, "y": 1350, "r": 650, "light": -2.4, "z": .8, "spin": .01},
          {"type": "endcard", "text": "THANKS FOR WATCHING", "ask": "Which killer would get you first?"},
          {"type": "label", "text": "HOW LONG COULD YOU SURVIVE ON ALL 8 PLANETS?", "x": .755, "y": .66, "size": 22}],
  "cam": {"zoomFrom": 1.0, "zoomTo": 1.08}})
brand = json.loads(os.popen('cd ~/orbit-engine && ORBIT_HOME=/home/claude/spacelive-videos/data ORBIT_SERIES=/home/claude/spacelive-videos/data/_series.json python3 scripts/series.py brand "Kill You First"').read())
scene = {"width": 1920, "height": 1080, "render": "3d", "fps": 24, "character": True, "title": "ISS Spacewalk: 5 Things That Would Kill You First",
         "mood": "tense", "captions": "words.json", "captionSize": 64, "lines": "lines.json", "brand": brand, "shots": shots}
json.dump(scene, open(OUT, 'w'), indent=1); print(f'{OUT}: {len(shots)} shots, {shots[-1]["end"]:.1f}s, brand {brand}')
