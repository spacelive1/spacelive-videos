"""Quality gate for an Orbit video. Run it before every upload.

usage:
  python3 scripts/qa.py scene.json                     # check the plan only (fast, before rendering)
  python3 scripts/qa.py scene.json --video final.mp4   # plan + the finished MP4 (picture, sound, contact sheet)
  options: --sources sources.md (default: next to scene.json) · --out qa/ (report folder, default next to the video or scene)
           --strict (warnings also fail)
           --platform youtube|tiktok|reels|universal (default youtube). tiktok, reels and universal use the tighter
             vertical safe zone (top 0.13, bottom 0.74, right 0.82) that clears every app's UI; universal = safe everywhere

Writes <out>/qa_report.md, <out>/qa.json and, with --video, <out>/contact_sheet.jpg (one frame from the middle of every
shot) for a final look. Exit code 0 = PASS (safe to upload), 1 = FAIL (fix and run again), 2 = could not run.

FAIL means a viewer would notice (voice cut off, captions covered, no sound, black frames, missing credit). WARN means
"probably weaker than it could be" (a static stretch, YOU missing, a number written as digits); fix it when you can.
"""
import argparse, json, os, re, subprocess, sys

FULLSCREEN = {'chapter', 'zoom10', 'lightbeam', 'logscale', 'galaxy', 'orbit', 'gravwell', 'cutaway', 'chain',
              'flash', 'panels', 'descent', 'surface', 'city', 'endcard', 'scalebar', 'lineup', 'fit', 'radar'}
TEXTY = {'label', 'big', 'pill', 'tag', 'stamp', 'counter', 'gauge', 'thermo', 'timer', 'title', 'caption', 'callout',
         'depth', 'melt', 'icons', 'pie', 'balance', 'evidence', 'clip', 'loading'}
CAP_BAND = (0.62, 0.78)
# safe zones for 9:16 overlays (screen fractions). YouTube Shorts keeps the old, looser limits so existing scenes still pass;
# TikTok / Reels put the caption, username and the button column further in, so those (and "universal") use the tight zone.
SAFE = {
    'youtube':   {'top': 0.05, 'bottom': 0.86, 'right': 0.84, 'right_wide': 0.92, 'level': 'warn'},
    'tiktok':    {'top': 0.13, 'bottom': 0.74, 'right': 0.82, 'right_wide': 0.82, 'level': 'fail'},
    'reels':     {'top': 0.13, 'bottom': 0.74, 'right': 0.82, 'right_wide': 0.82, 'level': 'fail'},
    'universal': {'top': 0.13, 'bottom': 0.74, 'right': 0.82, 'right_wide': 0.82, 'level': 'fail'},
}
PLATFORM_NAME = {'youtube': 'YouTube', 'tiktok': 'TikTok', 'reels': 'Instagram Reels', 'universal': 'Shorts, TikTok and Reels'}


class Report:
    def __init__(self):
        self.items = []

    def add(self, level, check, msg, where=''):
        self.items.append({'level': level, 'check': check, 'msg': msg, 'where': where})

    def fail(self, *a): self.add('FAIL', *a)
    def warn(self, *a): self.add('WARN', *a)
    def ok(self, *a): self.add('OK', *a)

    def count(self, lvl): return sum(1 for i in self.items if i['level'] == lvl)


def fmt_t(s): return f'{int(s // 60)}:{s % 60:04.1f}'


# ───────────────────────── plan (scene.json) checks ─────────────────────────
def check_scene(scene, scene_dir, r, sources_path, platform='youtube'):
    W, H = scene.get('width', 1080), scene.get('height', 1920)
    short = H > W
    shots = scene.get('shots', [])
    kind = 'Short (9:16)' if short else 'long video (16:9)'
    if (W, H) not in [(1080, 1920), (1920, 1080)]:
        r.fail('format', f'size is {W}x{H}; Orbit makes 1080x1920 Shorts or 1920x1080 long videos')
    if not shots:
        r.fail('shots', 'the scene has no shots'); return {'short': short, 'end': 0}

    # timeline: starts at 0, no gaps, no overlaps
    if abs(shots[0].get('start', 0)) > 0.05:
        r.fail('timeline', f'first shot starts at {shots[0].get("start")} s instead of 0', 'shot 1')
    for i in range(1, len(shots)):
        gap = shots[i]['start'] - shots[i - 1]['end']
        if abs(gap) > 0.05:
            r.fail('timeline', f'{"gap" if gap > 0 else "overlap"} of {abs(gap):.2f} s between shots', f'shot {i}→{i + 1} at {fmt_t(shots[i]["start"])}')
    end = shots[-1]['end']
    # a long video's end card (the last 20 s are kept calm and clear for YouTube's end-screen boxes, script_long.md) is exempt
    # from the motion, pace, explain and ending checks: those rules are for the narrated part (fix 22 Dec 2026: both Orbit
    # long videos got 5 false warnings from their end card)
    ENDC = {i for i, s0 in enumerate(shots) if not short and any(e.get('type') == 'endcard' for e in s0.get('els', []))}

    # length
    if short:
        if end > 180: r.fail('length', f'{end:.1f} s is longer than a Short can be (3 min)')
        elif end > 45.5: r.warn('length', f'{end:.1f} s: past 45 s, viewers drop off; cut to 30-42 s (about 70-88 words)')
        elif end < 25: r.warn('length', f'{end:.1f} s; Orbit Shorts work best at 30-42 s')
        else: r.ok('length', f'{end:.1f} s')
    else:
        if not 6 * 60 <= end <= 14 * 60: r.warn('length', f'{end / 60:.1f} min; long videos are planned for 8-12 min')
        else: r.ok('length', f'{end / 60:.1f} min')

    # shot pace
    lo, hi = (1.2, 7.0) if short else (3.0, 22.0)
    slow = [(i, s) for i, s in enumerate(shots) if s['end'] - s['start'] > hi and i not in ENDC]
    for i, s in slow:
        r.warn('pace', f'shot holds {s["end"] - s["start"]:.1f} s (aim for under {hi:.0f} s)', f'shot {i + 1} at {fmt_t(s["start"])}')
    for i, s in enumerate(shots):
        if s['end'] - s['start'] < lo and not any(e.get('type') == 'chapter' for e in s.get('els', [])):
            r.warn('pace', f'shot is only {s["end"] - s["start"]:.2f} s; viewers may not read it', f'shot {i + 1} at {fmt_t(s["start"])}')

    # "something new on screen" every 2 s (Short) / 3.5 s (long)
    limit = 2.6 if short else 4.0
    static = 0
    for i, s in enumerate(shots):
        if i in ENDC: continue
        d = s['end'] - s['start']
        ev = {0.0, d}
        for e in s.get('els', []):
            ev.add(float(e.get('t0', 0)))
            for k in ('xrayAt', 'at', 't1', 'drop', 'dead', 'vAt'):
                if isinstance(e.get(k), (int, float)): ev.add(float(e[k]))
            for st in e.get('stages', []) + e.get('steps', []) + e.get('items', []):
                if isinstance(st, dict) and isinstance(st.get('at'), (int, float)): ev.add(float(st['at']))
            if e.get('type') == 'zoom10':
                n = len(e.get('stages', [])); step = float(e.get('step', 2.2))
                ev.update(float(e.get('t0', 0)) + k * step for k in range(n))
            for b in e.get('bolts', []) or []:
                if isinstance(b, (int, float)): ev.add(float(b))
        for p in (s.get('cam', {}) or {}).get('punch', []) or []:
            ev.add(float(p))
        ev = sorted(t for t in ev if 0 <= t <= d)
        worst = max((b - a for a, b in zip(ev, ev[1:])), default=d)
        if worst > limit:
            static += 1
            r.warn('motion', f'nothing new for {worst:.1f} s (aim for a new thing every {limit - 0.6:.0f} s): add a pill, punch, counter or callout',
                   f'shot {i + 1} at {fmt_t(s["start"])}')
    if not static: r.ok('motion', 'something new on screen in every stretch')

    # the character (house rule, 23 Dec 2026, replacing the 17 Dec 40 % quota): YOU only where you are. A scene opts in with
    # "character": true when the story puts the viewer somewhere (on the planet, in the vacuum, in the ship); then YOU appears only
    # on those lines, always inside a world (never on an empty background), never in the same pose twice in a row, at most half the shots.
    char_shots = [i for i, s in enumerate(shots) if any(e.get('type') in ('astronaut', 'you') for e in s.get('els', []))]
    WORLDBG = {'planet', 'surface', 'city', 'descent', 'blackhole', 'sun', 'strike', 'reentry', 'probe', 'airship', 'rocket', 'asteroid', 'evidence', 'station'}
    if not scene.get('character'):
        if char_shots: r.fail('character', f'the astronaut is in {len(char_shots)} shot(s) but the scene has no "character": true: use YOU only when the viewer is really there (on the planet, in the vacuum, in the ship), otherwise tell it with the world', ', '.join(f'shot {i + 1}' for i in char_shots[:6]))
        else: r.ok('character', 'no character: told with the world')
    else:
        share = len(char_shots) / len(shots); cap = .5 if short else .4
        if share > cap: r.fail('character', f'YOU is in {len(char_shots)} of {len(shots)} shots ({share:.0%}, limit {cap:.0%}): keep him for the lines where something happens to him')
        bare = [i for i in char_shots if not any(e.get('type') in WORLDBG for e in shots[i].get('els', []))]
        if bare: r.fail('character', 'YOU floats on an empty background: put him in the place (surface, descent, planet, ship…)', ', '.join(f'shot {i + 1}' for i in bare[:6]))
        poses = [(i, next((e.get('mood'), e.get('pose')) for e in shots[i].get('els', []) if e.get('type') == 'astronaut')) for i in char_shots if any(e.get('type') == 'astronaut' for e in shots[i].get('els', []))]
        for (i, p), (j, q) in zip(poses, poses[1:]):
            if p == q: r.warn('character', f'YOU in the same mood and pose ({p[0]}, {p[1]}) twice in a row: give him a new reaction', f'shots {i + 1} and {j + 1}')
        if share <= cap and not bare: r.ok('character', f'YOU in {len(char_shots)} of {len(shots)} shots, always inside the place')

    # variety (house rule, 12 Dec 2026): never the same backdrop in the same framing twice in a row, few repeats overall, many
    # different camera shots, and more things moving in the world than info panels on top of it
    BACK = ('planet', 'surface', 'city', 'descent', 'blackhole', 'sun', 'evidence', 'macro')
    def sig(s):
        b = next((e for e in s.get('els', []) if e.get('type') in BACK), None); cm = s.get('cam') or {}
        fr = cm.get('shot') or ('push' if abs((cm.get('zoomTo', 1.1) or 1.1) - (cm.get('zoomFrom', 1) or 1)) > .02 else 'static')
        return ((b.get('type'), b.get('kind') or b.get('src')) if b else ('none', None)), fr
    real = [(i, s) for i, s in enumerate(shots) if s['end'] - s['start'] >= 1.0 and not all(e.get('type') == 'chapter' for e in s.get('els', []))]
    sigs = [(i, s, sig(s)) for i, s in real]
    for (i, s, g), (j, s2, g2) in zip(sigs, sigs[1:]):
        if g == g2 and g[0][0] != 'none': r.fail('variety', f'same backdrop in the same framing ("{g[1]}") twice in a row: change the camera shot (cam.shot) or the backdrop', f'shots {i + 1}-{j + 1} at {fmt_t(s2["start"])}')
    from collections import Counter
    cnt = Counter(g for _, _, g in sigs)
    rw, rf = (2, 3) if short else (3, 5)   # long videos have ~50 shots: a backdrop may come back in the same framing 3 times
    for g, n in cnt.items():
        if g[0][0] == 'none': continue
        if n > rf: r.fail('variety', f'{g[0][0]} {g[0][1] or ""} framed "{g[1]}" {n} times: viewers see the same picture again; use other shots (wide, close, horizon, extreme, profile, orbit, flyby, low, high...)')
        elif n > rw: r.warn('variety', f'{g[0][0]} {g[0][1] or ""} framed "{g[1]}" {n} times: vary the camera shot')
    # pace (Zack D. style): a new angle every 1-2.5 s in a Short. Shot changes and `cam.cuts` both count; chapter cards count.
    holds = []
    for i, s0 in enumerate(shots):
        if i in ENDC: continue
        d = s0['end'] - s0['start']; cm = s0.get('cam') or {}; cu = cm.get('cuts')
        if cu == 'auto': n = max(1, round(d / cm.get('every', 1.5))); pts = [d * k / n for k in range(n)]
        elif isinstance(cu, list): pts = sorted([0] + [c.get('at', 0) for c in cu])
        else: pts = [0]
        pts = sorted(set(pts + [e.get('t0', 0) for e in s0.get('els', []) if e.get('type') == 'chapter'] + [e.get('t0', 0) + e.get('dur', 1.2) for e in s0.get('els', []) if e.get('type') == 'chapter']))
        pts = [p for p in pts if 0 <= p < d] + [d]
        holds += [(pts[k + 1] - pts[k], i, s0['start'] + pts[k]) for k in range(len(pts) - 1)]
    lim_w, lim_f = (6, 9) if W > H else (2.5, 3.5)
    worst = max(holds) if holds else (0, 0, 0)
    for h, i, t0 in holds:
        if h > lim_f: r.fail('pace', f'{h:.1f} s on one camera angle (limit {lim_f} s): add `cam.cuts: "auto"` or split the shot', f'shot {i + 1} at {fmt_t(t0)}')
        elif h > lim_w: r.warn('pace', f'{h:.1f} s on one camera angle: cut to a new angle every ~1.5 s (`cam.cuts`)', f'shot {i + 1} at {fmt_t(t0)}')
    if worst[0] <= lim_w: r.ok('pace', f'a new angle at least every {worst[0]:.1f} s ({len(holds)} angles)')
    nfr = len({g[1] for _, _, g in sigs} | {c.get('shot') for s0 in shots for c in (((s0.get('cam') or {}).get('cuts')) if isinstance((s0.get('cam') or {}).get('cuts'), list) else [])} | ({'cuts'} if any((s0.get('cam') or {}).get('cuts') == 'auto' for s0 in shots) else set())); need = 8 if W > H else 5
    if nfr < need: r.warn('variety', f'only {nfr} different camera shots (aim for {need}+): use cam.shot names from elements.md')
    else: r.ok('variety', f'{nfr} different camera shots, no framing repeated back to back')
    PANELS = {'compare', 'counter', 'timer', 'thermo', 'gauge', 'depth', 'pill', 'loading', 'lineup', 'timeline'}
    LIVE = {'strike', 'reentry', 'asteroid', 'macro', 'impact', 'beam', 'particles', 'frost', 'body', 'shockwave', 'trajectory', 'tidal', 'vector', 'orbit', 'gravwell', 'dual', 'melt', 'chain', 'cutaway', 'zoom10', 'descent', 'probe', 'airship', 'rocket', 'mapview', 'city', 'asteroid', 'station'}
    npn = sum(1 for s in shots for e in s.get('els', []) if e.get('type') in PANELS); nlv = sum(1 for s in shots for e in s.get('els', []) if e.get('type') in LIVE or (e.get('type') == 'planet' and (e.get('phaseTo') is not None or e.get('lightTo') is not None)))
    if npn > nlv: r.warn('variety', f'{npn} info panels vs {nlv} things moving in the world: show it happening (impact, beam, particles, frost, body, a day/night sweep...) more than you label it')

    # explanation: every shot shows HOW or HOW MUCH, not just a backdrop and words (house rule, 10 Dec 2026)
    EXPLAIN = {'tidal', 'trajectory', 'vector', 'orbit', 'gravwell', 'dual', 'shockwave', 'spectrum', 'timeline', 'chain', 'cutaway', 'zoom10',
               'body', 'compare', 'callout', 'depth', 'thermo', 'gauge', 'timer', 'counter', 'melt', 'lineup', 'loading', 'balance', 'lightbeam',
               'logscale', 'scalebar', 'galaxy', 'evidence', 'photo', 'probe', 'particles', 'descent', 'blackhole', 'cutout', 'xray', 'macro', 'impact', 'beam', 'frost', 'astronaut', 'mapview', 'city', 'asteroid', 'strike', 'reentry'}
    bare = [(i, s) for i, s in enumerate(shots) if i not in ENDC and s['end'] - s['start'] >= 2.0 and not any(e.get('type') in EXPLAIN for e in s.get('els', []))]
    bare_t = sum(s['end'] - s['start'] for _, s in bare); total = max(1e-6, shots[-1]['end'] - shots[0]['start'])
    for i, s in bare: r.warn('explain', f'{s["end"] - s["start"]:.1f} s with only a backdrop and words: show how or how much (an explainer, a number-object, the body or a photo)',
                             f'shot {i + 1} at {fmt_t(s["start"])}')
    # scale: a small YOU whose feet sit on a planet's limb reads as a giant standing on the globe (seen in the 17 Dec 3D Short)
    for i, s0 in enumerate(shots):
        els0 = s0.get('els', []); pls = [e for e in els0 if e.get('type') == 'planet']
        for a0 in [e for e in els0 if e.get('type') == 'astronaut']:
            for p0 in pls:
                pr = p0.get('r', 100); sz = a0.get('s', 100); fy = a0.get('y', 960) + .5 * sz
                gap = ((a0.get('x', 540) - p0.get('x', 540)) ** 2 + (fy - p0.get('y', 960)) ** 2) ** .5 - pr
                if a0.get('y', 960) < p0.get('y', 960) and abs(gap) < .12 * pr and sz < .5 * pr:
                    r.warn('scale', 'YOU stands on the planet\'s edge like a giant on a globe: lift him clear (gap of 15 %+ of the radius) or bring him big into the foreground',
                           f'shot {i + 1} at {fmt_t(s0["start"])}')
    if bare_t / total > .25: r.fail('explain', f'{bare_t / total:.0%} of the video explains nothing on screen (limit 25%): give those lines an explainer')
    elif not bare: r.ok('explain', 'every shot shows how or how much')

    # captions
    caps_on = bool(scene.get('captions')) and (scene.get('look', {}) or {}).get('captions', True) is not False
    words = []
    if scene.get('captions'):
        wp = os.path.join(scene_dir, scene['captions'])
        if not os.path.exists(wp):
            r.fail('captions', f'captions file {scene["captions"]} not found')
        else:
            words = json.load(open(wp, encoding='utf-8'))
            if isinstance(words, dict): words = words.get('words', [])
            # timestamps.py writes [start, end, word]; accept {start, end, word} too
            words = [{'start': w[0], 'end': w[1], 'word': w[2]} if isinstance(w, (list, tuple)) else w for w in words]
    elif short:
        r.fail('captions', 'a Short needs word captions ("captions": "words.json")')

    # voice must finish before the picture ends
    if words:
        last = max(float(w.get('end', w.get('start', 0))) for w in words)
        tail = end - last
        if not short:
            ec = shots[min(ENDC)]['start'] if ENDC else end
            if end - last < 0.25: r.fail('ending', f'video ends {end - last:+.2f} s after the last word; the voice gets cut off')
            elif ENDC and end - ec < 15: r.warn('ending', f'end card holds {end - ec:.1f} s; keep the last 20 s clean for YouTube\'s end screen')
            elif not ENDC: r.warn('ending', 'no `endcard`: end a long video on one (WATCH NEXT box, last 20 s)')
            else: r.ok('ending', f'end card holds {end - ec:.1f} s after the narration')
        elif tail < 0.25: r.fail('ending', f'video ends {tail:+.2f} s after the last word; the voice gets cut off. End the last shot about 0.8 s after it.')
        elif tail > 3.0: r.warn('ending', f'{tail:.1f} s of picture after the last word; Shorts should end about 0.8 s after it so they loop')
        else: r.ok('ending', f'ends {tail:.2f} s after the last word')
        first = min(float(w.get('start', 0)) for w in words)
        if short and first > 0.6: r.warn('hook', f'first word at {first:.2f} s; start talking within half a second')
        digits = sorted({w.get('word', w.get('text', '')) for w in words if re.search(r'\d', str(w.get('word', w.get('text', ''))))})
        if digits: r.warn('numbers', f'numbers read as digits: {", ".join(digits[:6])}. Write them as words so the voice says them right.')

    lines = check_sync(scene, scene_dir, shots, short, r)

    # overlay placement
    cap_y = float(scene.get('captionY', 0.70))
    band = (cap_y - 0.08, cap_y + 0.08) if 'captionY' in scene else CAP_BAND
    Z = SAFE[platform] if short else {'top': 0.05, 'bottom': 0.92, 'right': 0.92, 'right_wide': 0.92, 'level': 'warn'}
    safe_top, safe_bottom, safe_right = Z['top'], Z['bottom'], Z['right']
    flag_safe = r.fail if Z['level'] == 'fail' else r.warn
    pname = PLATFORM_NAME[platform] if short else 'YouTube'
    if short and platform != 'youtube':
        if caps_on and not scene.get('clean') and not (safe_top <= cap_y <= safe_bottom):
            r.fail('safe area', f'word captions at captionY={cap_y:.2f} sit under the app UI ({pname}); keep captionY between {safe_top} and {safe_bottom}')
        B = scene.get('brand') or {}
        if B and B.get('badge') is not False and not scene.get('clean'):
            by, bx = float(B.get('y', 0.062)), float(B.get('x', 0.06))
            if by < safe_top:
                r.fail('safe area', f'series badge at y={by:.2f} is under the top bar ({pname}); set brand.y >= {safe_top} (or render a --clean master)')
        r.ok('platform', f'safe zone for {pname}: top {safe_top}, bottom {safe_bottom}, right {safe_right}')
    for i, s in enumerate(shots):
        for e in s.get('els', []):
            t = e.get('type')
            if t in FULLSCREEN or t not in TEXTY: continue
            x, y = e.get('x'), e.get('y')
            if not isinstance(y, (int, float)) or y > 1.0001: continue   # world units, not an overlay position
            where = f'shot {i + 1} at {fmt_t(s["start"])}: {t} "{str(e.get("text", e.get("label", "")))[:24]}"'
            if caps_on and short and band[0] <= y <= band[1] and t != 'caption':
                a0 = s['start'] + float(e.get('t0', 0))
                a1 = min(s['end'], a0 + float(e['dur'])) if isinstance(e.get('dur'), (int, float)) else s['end']
                spoken = [w for w in words if w['start'] < a1 and w['end'] > a0] if words else [1]
                if spoken:
                    r.fail('caption band', f'{t} at y={y:.2f} is under the word captions ({band[0]:.2f}-{band[1]:.2f}) while words are spoken ({fmt_t(a0)}-{fmt_t(a1)}); move it to y<{band[0]:.2f} or y>{band[1]:.2f}', where)
            if y < safe_top or y > safe_bottom:
                flag_safe('safe area', f'{t} at y={y:.2f} is under the app UI ({pname}: buttons, title, caption) (keep y between {safe_top} and {safe_bottom})', where)
            if isinstance(x, (int, float)) and x <= 1.0001 and short:
                if x < 0.04: r.warn('safe area', f'{t} at x={x:.2f} may be clipped at the left edge', where)
                elif x > (safe_right if t in ('label', 'big', 'stamp', 'pill') else Z['right_wide']) and e.get('align') != 'right':
                    flag_safe('safe area', f'{t} at x={x:.2f} may be hidden by the like/share buttons on the right ({pname}) (keep x <= {safe_right})', where)

    # NASA and other real images
    for i, s in enumerate(shots):
        for e in s.get('els', []):
            if e.get('type') in ('evidence', 'clip'):
                src = e.get('src', '')
                where = f'shot {i + 1} at {fmt_t(s["start"])}'
                if not src or not os.path.exists(os.path.join(scene_dir, src)):
                    r.fail('media', f'image/clip "{src}" not found', where)
                if not str(e.get('credit', '')).strip():
                    r.fail('credit', f'"{src}" has no credit line (NASA guidelines require one)', where)
                if e.get('type') == 'evidence' and src and os.path.exists(os.path.join(scene_dir, src)):
                    look = photo_look(os.path.join(scene_dir, src))
                    if look:
                        mean, spread = look
                        if mean < 22 or spread < 45:
                            r.fail('media', f'"{src}" is almost black on a phone (brightness {mean:.0f}/255, contrast {spread:.0f}): viewers see an empty box. Pick a brighter photo of the SAME object', where)
                        elif mean < 38:
                            r.warn('media', f'"{src}" is dark (brightness {mean:.0f}/255); check it reads at phone size', where)

    # first frame: something readable within the first second (Shorts)
    if short:
        first = shots[0]
        readable = [e for e in first.get('els', []) if e.get('type') in ('label', 'big', 'stamp', 'counter', 'thermo', 'gauge', 'title', 'pill', 'zoom10', 'lightbeam', 'chapter', 'caption')
                    and float(e.get('t0', 0)) <= 1.0]
        (r.ok if readable else r.warn)('first frame', 'something to read on screen in the first second' if readable else
            'nothing to read on screen in the first second: add a yellow label question or a big number to shot 1')
    # long videos: a re-hook beat at least every 150 s
    if not short:
        beats = sorted(s['start'] + float(e.get('t0', 0)) for s in shots for e in s.get('els', []) if e.get('type') in ('chapter', 'big', 'stamp'))
        beats = [0.0] + beats + [end]; worst = max((b - a for a, b in zip(beats, beats[1:])), default=end)
        (r.ok if worst <= 150 else r.warn)('re-hooks', f'longest stretch without a chapter, big or stamp beat: {worst:.0f} s' +
            ('' if worst <= 150 else ' (add a re-hook every 60-90 s, see script_long.md)'))
    # Shorts loop
    if short and not scene.get('loop'):
        r.warn('loop', 'Shorts should set "loop": true so the end flows back into the start')
    if not scene.get('title'):
        r.warn('title', 'no "title" in the scene')

    # sources
    if not os.path.exists(sources_path) or os.path.getsize(sources_path) < 40:
        r.fail('sources', f'{os.path.basename(sources_path)} is missing or empty; every number needs a primary source')
    else:
        txt = open(sources_path, encoding='utf-8').read()
        n = len(re.findall(r'https?://', txt))
        (r.ok if n >= 2 else r.warn)('sources', f'{n} source link(s) in {os.path.basename(sources_path)}')
    return {'short': short, 'end': end, 'W': W, 'H': H, 'fps': scene.get('fps', 24 if scene.get('render') == '3d' else 30), 'shots': shots,
            'lines': lines}


# ───────────────────────── voice ↔ picture sync ─────────────────────────
def _norm(w): return re.sub(r'[^a-z0-9]', '', str(w).lower().replace('’', "'"))


def photo_look(path):
    """(mean brightness, contrast spread p95-p5) of an image, or None without Pillow"""
    try:
        from PIL import Image
        im = Image.open(path).convert('L'); im.thumbnail((256, 256)); h = im.histogram(); n = sum(h)
        mean = sum(i * c for i, c in enumerate(h)) / n; acc = 0; p5 = p95 = 0
        for i, c in enumerate(h):
            acc += c
            if acc <= n * .05: p5 = i
            if acc <= n * .95: p95 = i
        return mean, p95 - p5
    except Exception:
        return None


# moments that must land on their spoken word (a stamp a line early reads as a mistake); they need a "cue" so the timing is checked
KEY_MOMENTS = {'stamp', 'big', 'vector', 'callout', 'tidal', 'trajectory'}


def check_sync(scene, scene_dir, shots, short, r):
    """Every spoken line must play over the shot made for it, and every cued element must land on its word.
    Needs lines.json from scripts/sync.py, shots tagged "line": i / "lines": [i, j], elements tagged "cue": "word"."""
    lp = os.path.join(scene_dir, scene.get('lines', 'lines.json'))
    if not os.path.exists(lp):
        if scene.get('captions'):
            (r.fail if short else r.warn)('sync', 'no lines.json: run scripts/sync.py script.txt words.json lines.json and build the shots from it, '
                                          'otherwise nothing proves the picture matches what the voice is saying')
        return []
    L = json.load(open(lp, encoding='utf-8'))['lines']
    tag = lambda s: s.get('lines') or ([s['line']] if isinstance(s.get('line'), int) else None)
    untagged = [i for i, s in enumerate(shots) if not tag(s)]
    tagged = len(shots) - len(untagged)
    if untagged:
        (r.fail if short and tagged == 0 else r.warn)('sync', f'{len(untagged)} shot(s) have no "line" tag, so their sync can\'t be checked: '
            + ', '.join(f'shot {i + 1} at {fmt_t(shots[i]["start"])}' for i in untagged[:6]))
    if not tagged: return L
    owner = {}
    for k, s in enumerate(shots):
        rng = tag(s)
        for li in range(rng[0], rng[-1] + 1): owner.setdefault(li, []).append(k)
    bad = 0
    for li, l in enumerate(L):
        txt = l['text'][:48]
        if li not in owner:
            if tagged == len(shots):
                r.fail('sync', f'line {li} "{txt}" has no shot made for it'); bad += 1
            continue
        mine = [shots[k] for k in owner[li]]
        a0, a1 = min(s['start'] for s in mine), max(s['end'] for s in mine)
        early, late = a0 - l['start'], l['end'] - a1
        if early > 0.25:
            other = next((k for k, s in enumerate(shots) if s['start'] <= l['start'] < s['end']), None)
            r.fail('sync', f'line {li} "{txt}" starts {early:.2f} s before its picture: it is heard over shot {(other or 0) + 1}, '
                   f'made for line(s) {tag(shots[other]) if other is not None else "?"}. Start the shot at S.span({li})[0].', f'at {fmt_t(l["start"])}'); bad += 1
        if late > 0.25:
            r.fail('sync', f'line {li} "{txt}" is still being spoken {late:.2f} s after its shot ends, over the next topic. '
                   f'End the shot at S.span({li})[1].', f'at {fmt_t(a1)}'); bad += 1
    order = [tag(s)[0] for s in shots if tag(s)]
    if any(b < a for a, b in zip(order, order[1:])):
        r.fail('sync', f'shots are tagged out of order ({order}); the picture would jump back to an earlier line'); bad += 1
    # cued elements must appear within 0.35 s of their word, and the word must be spoken during that shot
    for k, s in enumerate(shots):
        rng = tag(s)
        if not rng: continue
        ws = [w for li in range(rng[0], rng[-1] + 1) if li < len(L) for w in L[li]['words']]
        for e in s.get('els', []):
            cue = e.get('cue')
            if not cue: continue
            n = int(e.get('cueN', 1)); hits = [w[0] for w in ws if _norm(w[2]) == _norm(cue)]
            where = f'shot {k + 1} at {fmt_t(s["start"])}: {e.get("type")} cued on "{cue}"'
            if len(hits) < n:
                r.fail('sync', f'"{cue}" is not spoken in this shot\'s line(s) {rng}: the element shows something the voice isn\'t saying here', where); bad += 1; continue
            appear = s['start'] + float(e.get(e.get('cueKey', 't0'), 0))
            d = appear - hits[n - 1]
            if k == 0 and float(e.get('t0', 0)) <= 0 and e.get('type') in ('big', 'title', 'stamp', 'caption', 'label', 'pill'):
                continue   # a frame-1 hook is on screen from 0:00 on purpose (house rule), ahead of the voice
            if abs(d) > 0.35:
                r.fail('sync', f'appears {abs(d):.2f} s {"after" if d > 0 else "before"} the word; set t0 = S.rel(a, S.word("{cue}", line))', where); bad += 1
    cued = sum(1 for s in shots for e in s.get('els', []) if e.get('cue'))
    if not bad:
        r.ok('sync', f'all {len(L)} lines play over their own shots; {cued} element(s) land on their words')
    for k, s in enumerate(shots):
        for e in s.get('els', []):
            if e.get('type') in KEY_MOMENTS and not e.get('cue') and not scene.get('dub') and not (k == 0 and float(e.get('t0', 0)) <= 0):   # a dub keeps the original's proven timing through its line map
                (r.fail if short else r.warn)('sync', f'{e["type"]} "{str(e.get("text") or e.get("label") or "")[:30]}" has no "cue" word, so nobody checked it lands on the right word; '
                    'give it cue and t0 = S.rel(a, S.word(cue, line))', f'shot {k + 1} at {fmt_t(s["start"])}')
    if short and cued < len(shots) // 2:
        r.warn('sync', f'only {cued} element(s) carry a "cue" word; give every pill, stamp, number and label the word it lands on')
    return L


# ───────────────────────── finished MP4 checks ─────────────────────────
HERE = os.path.dirname(os.path.abspath(__file__))


def find_ffmpeg():
    import shutil
    local = os.path.join(HERE, '..', 'bin', 'ffmpeg.exe' if os.name == 'nt' else 'ffmpeg')
    if os.path.exists(local): return os.path.abspath(local)
    if shutil.which('ffmpeg'): return 'ffmpeg'
    try:
        import imageio_ffmpeg; return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        return 'ffmpeg'


FFMPEG = find_ffmpeg()


def run(cmd):
    if cmd[0] == 'ffmpeg': cmd = [FFMPEG] + cmd[1:]
    return subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')


def probe(video):
    """ffprobe if it exists, otherwise read `ffmpeg -i` (setup may install ffmpeg alone)."""
    import shutil
    if shutil.which('ffprobe'):
        p = run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', video])
        if p.returncode == 0: return json.loads(p.stdout)
    e = run(['ffmpeg', '-hide_banner', '-i', video]).stderr
    if 'Duration:' not in e: raise RuntimeError(e.strip()[-200:])
    h, m, sec = re.search(r'Duration: (\d+):(\d+):([\d.]+)', e).groups()
    streams = []
    for line in e.splitlines():
        mv = re.search(r'Stream .*Video: (\w+)[^,]*, (\w+)[(,].*?, (\d{2,5})x(\d{2,5})', line)
        if mv: streams.append({'codec_type': 'video', 'codec_name': mv.group(1), 'pix_fmt': mv.group(2), 'width': int(mv.group(3)), 'height': int(mv.group(4))})
        if re.search(r'Stream .*Audio:', line): streams.append({'codec_type': 'audio'})
    return {'streams': streams, 'format': {'duration': int(h) * 3600 + int(m) * 60 + float(sec)}}


def check_video(video, info, r, out):
    if not os.path.exists(video):
        r.fail('video', f'{video} not found'); return
    try:
        meta = probe(video)
    except Exception as ex:
        r.fail('video', f'could not read the file: {ex}'); return
    vs = [s for s in meta['streams'] if s['codec_type'] == 'video']
    aus = [s for s in meta['streams'] if s['codec_type'] == 'audio']
    dur = float(meta['format'].get('duration', 0))
    if not vs:
        r.fail('video', 'no picture stream'); return
    v = vs[0]
    if (v['width'], v['height']) != (info['W'], info['H']):
        r.fail('video size', f'MP4 is {v["width"]}x{v["height"]}, scene is {info["W"]}x{info["H"]}')
    else:
        r.ok('video size', f'{v["width"]}x{v["height"]}, {v.get("codec_name")}, {v.get("pix_fmt")}')
    if v.get('pix_fmt') not in ('yuv420p', 'yuvj420p'):
        r.warn('video', f'pixel format {v.get("pix_fmt")}; yuv420p plays everywhere')
    if abs(dur - info['end']) > 0.6:
        r.fail('duration', f'MP4 is {dur:.2f} s, scene is {info["end"]:.2f} s (a part is missing or the sound is longer than the picture)')
    else:
        r.ok('duration', f'{dur:.2f} s')
    if info['short'] and dur > 180:
        r.fail('duration', 'over 3 minutes: YouTube will not treat it as a Short')

    # black frames
    p = run(['ffmpeg', '-hide_banner', '-nostats', '-i', video, '-vf', 'blackdetect=d=0.4:pix_th=0.06', '-an', '-f', 'null', '-'])
    blacks = [(float(a), float(b)) for a, b in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', p.stderr)]
    blacks = [(a, b) for a, b in blacks if not (not info['short'] and b >= dur - 0.1)]   # long videos may fade out
    for a, b in blacks:
        r.fail('black frames', f'{b - a:.1f} s of black', f'{fmt_t(a)}-{fmt_t(b)}')
    if not blacks: r.ok('black frames', 'none')
    # nearly empty picture: 95.5 %+ of the frame dark for 0.4 s (a wide shot with a small planet is ~93 %) (a 3D camera that framed empty space, a planet pushed off-screen)
    p = run(['ffmpeg', '-hide_banner', '-nostats', '-i', video, '-vf', 'scale=270:-2,blackdetect=d=0.4:pix_th=0.10:pic_th=0.955', '-an', '-f', 'null', '-'])
    empt = [(float(a), float(b)) for a, b in re.findall(r'black_start:([\d.]+) black_end:([\d.]+)', p.stderr)]
    empt = [(a, b) for a, b in empt if not any(a <= x0 and b >= x1 for x0, x1 in blacks)]
    for a, b in empt: r.fail('empty picture', f'{b - a:.1f} s where almost nothing is on screen: reframe the shot (in 3D check cam.shot / cuts)', f'{fmt_t(a)}-{fmt_t(b)}')
    if not empt: r.ok('empty picture', 'something to look at in every frame')

    # frozen picture (Orbit's camera always moves, so a freeze is a bug: a render part that stalled or a missing shot)
    fz = 2.0 if info['short'] else 4.0
    p = run(['ffmpeg', '-hide_banner', '-nostats', '-i', video, '-vf', f'scale=270:-2,freezedetect=n=0.0008:d={fz}', '-an', '-f', 'null', '-'])
    starts = [float(x) for x in re.findall(r'freeze_start: ([\d.]+)', p.stderr)]
    ends = [float(x) for x in re.findall(r'freeze_end: ([\d.]+)', p.stderr)] + [dur]
    for a, b in zip(starts, ends):
        r.warn('frozen picture', f'picture does not change for {b - a:.1f} s', f'{fmt_t(a)}-{fmt_t(b)}')
    if not starts: r.ok('frozen picture', 'none')

    # sound
    if not aus:
        r.fail('sound', 'the MP4 has no sound track (render with --audio mix.wav)')
    else:
        check_sound(video, r, dur)
    sheets(video, info, r, out)


def dark_share(path):
    """Share of a frame that blackdetect would call dark (luma <= 38 of 255 at 270 px wide, as pix_th 0.10 in check_video),
    and whether the whole frame is black (98 % at luma <= 29, as pix_th 0.06)."""
    from PIL import Image
    im = Image.open(path).convert('L'); w, h = im.size; im = im.resize((270, max(2, round(270 * h / w))))
    px = im.tobytes(); n = len(px)
    return sum(1 for v in px if v <= 38) / n, sum(1 for v in px if v <= 29) / n >= .98


def check_stills(folder, r):
    """Pre-render check on the stills (render.mjs --stills ... --dir): finds the near-black frames that otherwise only
    show up in the final video check, after an hour-long long-video render (added 22 Dec 2026: the Asteroid long video
    failed twice on near-black frames before passing)."""
    files = sorted((f for f in os.listdir(folder) if f.lower().endswith(('.jpg', '.png'))),
                   key=lambda f: float(re.sub(r'[^\d.]', '', f.rsplit('.', 1)[0].replace('t_', '')) or 0))
    if not files:
        r.warn('stills', f'no stills in {folder}'); return
    bad = 0
    for f in files:
        share, black = dark_share(os.path.join(folder, f))
        if black: r.fail('stills', f'{f} is black: something is missing or the camera framed nothing'); bad += 1
        elif share >= .955: r.fail('stills', f'{f} is {share:.0%} dark: the final check will fail it as an empty picture. Light the subject from the camera side, frame it closer (medium/close, not wide), add something bright (Earth, the Sun, a burn, a label) or a lighter backdrop', f); bad += 1
        elif share >= .90: r.warn('stills', f'{f} is {share:.0%} dark (the video check fails at 95.5 %, and a slightly different camera frame can tip it over): brighten or frame closer', f)
    if not bad: r.ok('stills', f'{len(files)} stills, none near-black')


def check_sound(video, r, dur):
    p = run(['ffmpeg', '-hide_banner', '-nostats', '-i', video, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'])
    summ = p.stderr[p.stderr.rfind('Summary:'):]
    m_i = re.search(r'I:\s+(-?[\d.]+) LUFS', summ)
    m_p = re.search(r'Peak:\s+(-?[\d.]+|-inf) dBFS', summ)
    if m_i:
        lufs = float(m_i.group(1))
        if lufs < -24: r.fail('loudness', f'{lufs:.1f} LUFS: far too quiet (YouTube plays at about -14)')
        elif lufs > -9: r.fail('loudness', f'{lufs:.1f} LUFS: too loud, it will distort')
        elif not -18 <= lufs <= -11: r.warn('loudness', f'{lufs:.1f} LUFS; aim for about -14')
        else: r.ok('loudness', f'{lufs:.1f} LUFS')
    if m_p and m_p.group(1) != '-inf':
        pk = float(m_p.group(1))
        (r.warn if pk > -0.5 else r.ok)('peaks', f'true peak {pk:.1f} dBTP' + (' (may clip; keep under -1)' if pk > -0.5 else ''))
    p = run(['ffmpeg', '-hide_banner', '-nostats', '-i', video, '-map', '0:a:0', '-af', 'silencedetect=n=-45dB:d=1.2', '-f', 'null', '-'])
    s_st = [float(x) for x in re.findall(r'silence_start: (-?[\d.]+)', p.stderr)]
    s_en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', p.stderr)] + [dur]
    sil = [(a, b) for a, b in zip(s_st, s_en) if b - a >= 1.2]
    for a, b in sil:
        (r.fail if b - a > 3 else r.warn)('silence', f'{b - a:.1f} s of silence', f'{fmt_t(max(a, 0))}-{fmt_t(b)}')
    if not sil: r.ok('silence', 'no dead air')


def sheets(video, info, r, out):
    # contact sheet: the middle of every shot (max 40)
    shots = info['shots']
    step = max(1, len(shots) // 40 + (len(shots) % 40 > 0))
    mids = [(s['start'] + s['end']) / 2 for s in shots][::step]
    os.makedirs(out, exist_ok=True)
    tmp = os.path.join(out, '_frames'); os.makedirs(tmp, exist_ok=True)
    for k, t in enumerate(mids):
        run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{t:.2f}', '-i', video, '-frames:v', '1', '-vf',
             f'scale={"270:480" if info["short"] else "480:270"}', os.path.join(tmp, f'f{k:03d}.jpg')])
    cols = 6 if info['short'] else 5
    rows = (len(mids) + cols - 1) // cols
    sheet = os.path.join(out, 'contact_sheet.jpg')
    p = run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', '1', '-i', os.path.join(tmp, 'f%03d.jpg'), '-vf',
             f'tile={cols}x{rows}:padding=6:color=white', '-frames:v', '1', sheet])
    for f in os.listdir(tmp): os.remove(os.path.join(tmp, f))
    os.rmdir(tmp)
    if os.path.exists(sheet): r.ok('contact sheet', f'{os.path.relpath(sheet)} ({len(mids)} frames): look at it before uploading')
    sync_sheet(video, info, r, out)


def sync_sheet(video, info, r, out):
    """One frame per spoken line, taken at its main word (the middle of the line), with the line printed under it.
    Read it like a storyboard: does each picture show what its words say?"""
    L = info.get('lines') or []
    if not L: return
    try:
        from PIL import Image, ImageDraw, ImageFont
    except Exception:
        r.warn('sync sheet', 'Pillow is not installed, so no sync sheet (pip install pillow)'); return
    tw, th = (240, 427) if info['short'] else (400, 225)
    cols = 6 if info['short'] else 4
    font_p = os.path.join(HERE, '..', 'assets', 'fonts', 'Anton-Regular.ttf')
    try: font = ImageFont.truetype(font_p, 17)
    except Exception: font = ImageFont.load_default()
    cells, tmp = [], os.path.join(out, '_sync.jpg')
    for l in L:
        t = (l['start'] + l['end']) / 2
        run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{t:.2f}', '-i', video, '-frames:v', '1', '-vf', f'scale={tw}:{th}', tmp])
        img = Image.open(tmp).convert('RGB') if os.path.exists(tmp) else Image.new('RGB', (tw, th))
        cap = Image.new('RGB', (tw, 96), 'white'); d = ImageDraw.Draw(cap)
        words, rows, cur = f'{l["i"]} · {fmt_t(t)}  {l["text"]}'.split(), [], ''
        for w in words:
            if d.textlength(cur + ' ' + w, font=font) > tw - 10 and cur: rows.append(cur); cur = w
            else: cur = (cur + ' ' + w).strip()
        rows.append(cur)
        for k, row in enumerate(rows[:4]): d.text((5, 3 + k * 22), row, fill='black', font=font)
        cell = Image.new('RGB', (tw, th + 96), 'white'); cell.paste(img, (0, 0)); cell.paste(cap, (0, th)); cells.append(cell)
    if os.path.exists(tmp): os.remove(tmp)
    rows_n = (len(cells) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * (tw + 6) + 6, rows_n * (th + 102) + 6), 'white')
    for k, c in enumerate(cells): sheet.paste(c, (6 + (k % cols) * (tw + 6), 6 + (k // cols) * (th + 102)))
    p = os.path.join(out, 'sync_sheet.jpg'); sheet.save(p, quality=85)
    r.ok('sync sheet', f'{os.path.relpath(p)} ({len(cells)} lines): check every picture shows what its line says')


# ───────────────────────── main ─────────────────────────
def check_audit(scene_path, sdir, r, required):
    """the on-screen audit from `node scripts/render.mjs scene.json --audit` (text on YOU's face, cut-off text, collisions, arrows at nothing)"""
    p = os.path.join(sdir, 'audit.json')
    if not os.path.exists(p):
        (r.fail if required else r.warn)('audit', 'no audit.json: run `node scripts/render.mjs scene.json --audit` (checks every frame for text on YOU\'s face, cut-off text, collisions and arrows pointing at nothing)')
        return
    try:
        A = json.load(open(p, encoding='utf-8'))
    except Exception as ex:
        r.fail('audit', f'audit.json unreadable: {ex}'); return
    if os.path.getmtime(p) + 1 < os.path.getmtime(scene_path):
        (r.fail if required else r.warn)('audit', 'audit.json is older than scene.json: re-run `node scripts/render.mjs scene.json --audit`'); return
    for x in A.get('fails', []):
        r.fail('audit', x['msg'], f'{fmt_t(x["from"])}-{fmt_t(x["to"])}')
    for x in A.get('warns', []):
        r.warn('audit', x['msg'], f'{fmt_t(x["from"])}-{fmt_t(x["to"])}')
    if not A.get('fails'):
        r.ok('audit', f'{A.get("frames") if isinstance(A.get("frames"), int) else len(A.get("frames") or [])} frames checked on screen: nothing covers YOU\'s face, no cut-off text, no collisions, every arrow on target')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('scene'); ap.add_argument('--video'); ap.add_argument('--sources'); ap.add_argument('--out')
    ap.add_argument('--strict', action='store_true')
    ap.add_argument('--stills', help='folder of stills from render.mjs --stills ... --dir: checks them for near-black frames before the full render')
    ap.add_argument('--platform', choices=sorted(SAFE), default='youtube',
                    help='where the Short will be posted: picks the safe zone (tiktok/reels/universal: top 0.13, bottom 0.74, right 0.82)')
    a = ap.parse_args()
    try:
        scene = json.load(open(a.scene, encoding='utf-8'))
    except Exception as ex:
        print(f'could not read {a.scene}: {ex}'); sys.exit(2)
    sdir = os.path.dirname(os.path.abspath(a.scene))
    out = a.out or os.path.join(os.path.dirname(os.path.abspath(a.video)) if a.video else sdir, 'qa')
    r = Report()
    info = check_scene(scene, sdir, r, a.sources or os.path.join(sdir, 'sources.md'), a.platform)
    check_audit(a.scene, sdir, r, required=bool(a.video))
    if a.stills:
        check_stills(a.stills, r)
    if a.video:
        if not info.get('W'):
            r.fail('video', 'skipped: the scene could not be read')
        else:
            check_video(a.video, info, r, out)

    nf, nw = r.count('FAIL'), r.count('WARN')
    verdict = 'FAIL' if nf or (a.strict and nw) else 'PASS'
    os.makedirs(out, exist_ok=True)
    lines = [f'# QA: {scene.get("title", os.path.basename(a.scene))}', '',
             f'**{verdict}** · {nf} fail · {nw} warn · {"plan + video" if a.video else "plan only"} · platform: {a.platform}', '']
    for lvl in ('FAIL', 'WARN', 'OK'):
        its = [i for i in r.items if i['level'] == lvl]
        if not its: continue
        lines.append(f'## {lvl}')
        lines += [f'- **{i["check"]}**: {i["msg"]}' + (f' _({i["where"]})_' if i['where'] else '') for i in its]
        lines.append('')
    open(os.path.join(out, 'qa_report.md'), 'w', encoding='utf-8').write('\n'.join(lines))
    json.dump({'verdict': verdict, 'fail': nf, 'warn': nw, 'items': r.items}, open(os.path.join(out, 'qa.json'), 'w'), indent=1)
    for i in r.items:
        if i['level'] != 'OK': print(f'{i["level"]:4}  {i["check"]}: {i["msg"]}' + (f'  [{i["where"]}]' if i['where'] else ''))
    print(f'\n{verdict}: {nf} fail, {nw} warn. Report: {os.path.join(out, "qa_report.md")}')
    sys.exit(0 if verdict == 'PASS' else 1)


if __name__ == '__main__':
    main()
