"""Turn a stretch of a long 16:9 Orbit video into a 9:16 Short scene: re-laid for a phone and re-rendered, not cropped.

usage:
  python3 scripts/long_to_short.py long/scene.json --suggest                 -> candidate stretches (30-58 s, starting on a sentence)
  python3 scripts/long_to_short.py long/scene.json --from 52.6 --to 97.8 --voice long/vo.wav --out short1/
      [--words long/words.json]  (default: the scene's "captions")
      [--hook-audio hook.wav --hook-words hook_words.json]   a new 2-3 s spoken hook put in front (strongly recommended:
                                  a stretch cut from the middle of a long video almost never opens with a hook)
      [--title "..."]

Writes <out>/scene.json, <out>/words.json and <out>/vo.wav (the voice for that stretch, hook first). Then carry on as
for any Short: `sound.py` (a new score), `qa.py`, stills, render. Look at the stills: wide 16:9 layouts sometimes need a
hand fix (a planet cut off at the side, two panels side by side that are too wide for a phone).

How it re-lays: world things (planets, YOU, ground, probes) are scaled by 1.15 around the centre, so the middle of the
16:9 frame fills the phone; overlays keep their screen fractions; anything that would sit under the word captions is
moved above them; keyword `caption` elements are dropped (the Short has word-by-word captions); every timing field is
shifted to the new start; the last shot ends 0.8 s after the last word, and the Short loops.
"""
import argparse, copy, json, os, re, subprocess, sys

WORLD = {'planet', 'sun', 'blackhole', 'astronaut', 'probe', 'rocket', 'airship', 'station'}
FULL = {'descent', 'surface'}
TIME_KEYS = ('t0', 'at', 't1', 'xrayAt', 'xrayOut', 'drop', 'dead', 'vAt', 'cook')
K = 1.15          # world scale from the 1920x1080 design to the 1080x1920 one (around the centre)
CAP = (0.60, 0.80)


def load_words(p):
    w = json.load(open(p, encoding='utf-8'))
    if isinstance(w, dict): w = w.get('words', [])
    return [[x[0], x[1], x[2]] if isinstance(x, (list, tuple)) else [x['start'], x['end'], x.get('word', x.get('text', ''))] for x in w]


def suggest(scene, words):
    shots = scene['shots']; out = []
    starts = sorted({s['start'] for s in shots} | {w[0] for i, w in enumerate(words) if i == 0 or re.search(r'[.!?]$', words[i - 1][2])})
    for a in starts:
        for length in (55, 45, 35):
            ends = [w[1] for i, w in enumerate(words) if w[1] > a + length - 6 and w[1] <= a + length + 3 and re.search(r'[.!?]$', w[2])]
            if ends:
                b = ends[-1]; text = ' '.join(w[2] for w in words if a <= w[0] < b)
                chap = any(e.get('type') == 'chapter' for s in shots if a <= s['start'] < b for e in s['els'])
                out.append((a, b, chap, text)); break
    out.sort(key=lambda x: (not x[2], x[0]))
    seen = []
    for a, b, chap, text in out:
        if any(abs(a - s) < 20 for s in seen): continue
        seen.append(a); print(f'--from {a:.2f} --to {b + 0.8:.2f}   ({b - a:.0f} s{", has a chapter" if chap else ""})  "{text[:110]}..."')
        if len(seen) >= 8: break


def shift(e, d):
    """move an element's timing fields back by d seconds; return None if it is already over before the new start"""
    e = copy.deepcopy(e)
    t0 = float(e.get('t0', 0))
    if e.get('dur') is not None and t0 + float(e['dur']) <= d: return None
    if e.get('type') == 'chapter' and t0 + float(e.get('dur', .9)) <= d: return None
    for k in TIME_KEYS:
        if isinstance(e.get(k), (int, float)): e[k] = round(max(0.0, e[k] - d), 3)
    if e.get('dur') is not None and t0 < d: e['dur'] = round(float(e['dur']) - (d - t0), 3)
    for lst in ('stages', 'steps', 'items', 'balls', 'bodies'):
        for it in e.get(lst, []) or []:
            if isinstance(it, dict) and isinstance(it.get('at'), (int, float)): it['at'] = round(max(0.0, it['at'] - d), 3)
    if isinstance(e.get('bolts'), list): e['bolts'] = [round(b - d, 3) for b in e['bolts'] if b >= d]
    return e


def relay(e):
    t = e.get('type')
    if t == 'caption': return None
    if t in WORLD:
        if 'x' in e: e['x'] = round((e['x'] - 960) * K + 540, 1)
        if 'y' in e: e['y'] = round((e['y'] - 540) * K + 960, 1)
        for k in ('r', 's'):
            if isinstance(e.get(k), (int, float)): e[k] = round(e[k] * K, 1)
        for k in ('vx', 'vy'):
            if isinstance(e.get(k), (int, float)): e[k] = round(e[k] * K, 1)
        if t == 'astronaut' and isinstance(e.get('s'), (int, float)): e['s'] = max(e['s'], 320)   # YOU reads big on a phone
        if t == 'astronaut' and 0.56 * 1920 < e.get('y', 0) < 0.84 * 1920: e['y'] = 0.47 * 1920   # keep YOU's face out of the caption band
    elif t == 'you':
        for k, c in (('x', 960), ('lx', 960)):
            if k in e: e[k] = round((e[k] - c) * K + 540, 1)
        for k, c in (('y', 540), ('ly', 540)):
            if k in e: e[k] = round((e[k] - c) * K + 960, 1)
    elif t not in FULL:
        y = e.get('y')
        if isinstance(y, (int, float)) and y <= 1:
            if t in ('thermo', 'depth') and y > 0.58: e['y'] = 0.55          # drawn upward from y: keep the whole bar above the captions
            elif t in ('gauge', 'timer', 'counter') and y > 0.55: e['y'] = 0.5
            elif CAP[0] <= y <= CAP[1]: e['y'] = 0.55 if y < 0.7 else 0.84
        x = e.get('x')
        if isinstance(x, (int, float)) and x <= 1:
            if t in ('pill', 'tag') and (x > 0.5 or e.get('align') == 'right'): e['x'], e['align'] = 0.94, 'right'   # grows leftward: never off the edge
            else: e['x'] = round(min(max(x, 0.06), 0.84 if t in ('stamp', 'label', 'big') else 0.9), 3)
    return e


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('scene'); ap.add_argument('--suggest', action='store_true'); ap.add_argument('--from', dest='a', type=float); ap.add_argument('--to', dest='b', type=float)
    ap.add_argument('--words'); ap.add_argument('--voice'); ap.add_argument('--out', default='short')
    ap.add_argument('--hook-audio'); ap.add_argument('--hook-words'); ap.add_argument('--title')
    o = ap.parse_args()
    sp = os.path.abspath(o.scene); sdir = os.path.dirname(sp); L = json.load(open(sp, encoding='utf-8'))
    wpath = o.words or (os.path.join(sdir, L['captions']) if isinstance(L.get('captions'), str) else None)
    if not wpath or not os.path.exists(wpath): print('word timings are needed (--words words.json from timestamps.py)'); sys.exit(2)
    words = load_words(wpath)
    if o.suggest: suggest(L, words); return
    if o.a is None or o.b is None: print('give --from and --to (or --suggest)'); sys.exit(2)
    a, b = o.a, o.b
    seg = [w for w in words if w[0] >= a - 0.05 and w[1] <= b + 0.05]
    if not seg: print('no words in that stretch'); sys.exit(2)
    end_local = seg[-1][1] + 0.8 - a      # the Short ends 0.8 s after its last word, so it loops cleanly

    # hook in front
    H, hook_words = 0.0, []
    if o.hook_audio:
        if not o.hook_words: print('--hook-words is needed with --hook-audio (run timestamps.py on the hook)'); sys.exit(2)
        hook_words = load_words(o.hook_words); H = round(hook_words[-1][1] + 0.15, 2)

    shots = []
    for s in L['shots']:
        if s['end'] <= a or s['start'] >= a + end_local: continue
        d = max(0.0, a - s['start']); n = copy.deepcopy(s); n['els'] = []
        for e in s['els']:
            e2 = shift(e, d)
            if e2 is not None: e2 = relay(e2)
            if e2 is not None: n['els'].append(e2)
        n['start'] = round(max(s['start'], a) - a + H, 3); n['end'] = round(min(s['end'], a + end_local) - a + H, 3)
        cam = n.get('cam') or {}
        for k in ('panFrom', 'panTo', 'panYFrom', 'panYTo'):
            if isinstance(cam.get(k), (int, float)): cam[k] = round(cam[k] * K, 1)
        if isinstance(cam.get('punch'), list): cam['punch'] = [round(p - d, 3) for p in cam['punch'] if p >= d]
        n.pop('trans', None) if not shots else None
        if n['end'] - n['start'] > 0.05: shots.append(n)
    # YOU and a big gauge in the same shot: put YOU on the other side of the phone screen so they don't overlap
    WIDGET = ('thermo', 'gauge', 'timer', 'counter', 'depth', 'big', 'fit', 'melt')
    for sh in shots:
        wx = [e['x'] for e in sh['els'] if e.get('type') in WIDGET and isinstance(e.get('x'), (int, float)) and e['x'] <= 1]
        if wx:
            for e in sh['els']:
                if e.get('type') == 'astronaut': e['x'] = 790 if sum(wx) / len(wx) < 0.5 else 290
    if H:
        first_world = [copy.deepcopy(e) for e in shots[0]['els'] if e.get('type') in WORLD | FULL]
        shots.insert(0, {'start': 0, 'end': H, 'cam': {'zoomFrom': 1.0, 'zoomTo': 1.16}, 'els': first_world +
                         [{'type': 'label', 'text': ' '.join(w[2] for w in hook_words).lower().rstrip('.'), 'y': 0.09, 'size': 40, 'tone': 'yellow', 't0': 0.1}]})
    # Shorts pace: split shots longer than 6.5 s on sentence ends inside them (same picture, new punch-in)
    allw = [[round(w[0], 3), round(w[1], 3), w[2]] for w in hook_words] + [[round(w[0] - a + H, 3), round(w[1] - a + H, 3), w[2]] for w in seg]
    paced = []
    for s in shots:
        cuts = [w[1] + .05 for w in allw if s['start'] + 2 < w[1] < s['end'] - 2 and re.search(r'[.!?,;:]$', w[2])]
        inner = [w[1] + .05 for w in allw if s['start'] + 2 < w[1] < s['end'] - 2]   # plus word ends nearest every ~4 s
        if inner: cuts = sorted(set(cuts) | {min(inner, key=lambda x: abs(x - (s['start'] + k * 4))) for k in range(1, int((s['end'] - s['start']) // 4) + 1)})
        if s['end'] - s['start'] <= 6.5 or not cuts: paced.append(s); continue
        marks = [s['start']] + [c for c in cuts] + [s['end']]; keep = [marks[0]]
        for m in marks[1:-1]:
            if m - keep[-1] >= 2.5: keep.append(m)
        keep.append(marks[-1])
        for i in range(len(keep) - 1):
            p = copy.deepcopy(s); d = keep[i] - s['start']; p['start'], p['end'] = round(keep[i], 3), round(keep[i + 1], 3)
            if i: p['els'] = [x for x in (shift(e, d) for e in s['els']) if x is not None and x.get('type') != 'chapter']; p['trans'] = 'zoom'
            p['cam'] = dict(p.get('cam') or {}, zoomFrom=1.0 + .04 * (i % 2), zoomTo=1.12 + .04 * (i % 2))
            paced.append(p)
    shots = paced
    shots[-1]['end'] = round(H + end_local, 3)
    if len(shots) > 1 and shots[-1]['end'] - shots[-1]['start'] < 1.5:   # a sliver at the end: fold it into the shot before
        shots[-2]['end'] = shots[-1]['end']; shots.pop()

    os.makedirs(o.out, exist_ok=True)
    out_scene = {'width': 1080, 'height': 1920, 'fps': L.get('fps', 30), 'title': o.title or L.get('title', ''), 'mood': L.get('mood', 'dread'),
                 'loop': True, 'captions': 'words.json', 'shots': shots}
    for k in ('render', 'brand', 'tokens', 'look'):
        if k in L: out_scene[k] = copy.deepcopy(L[k])
    if isinstance(out_scene.get('look'), dict): out_scene['look'].pop('captions', None)
    # media paths are relative to the long video's folder: make them absolute so the Short finds them
    for s in shots:
        for e in s['els']:
            for k in ('src', 'map'):
                if isinstance(e.get(k), str) and re.search(r'[./]', e[k]) and not os.path.isabs(e[k]) and not e[k].startswith('http'):
                    e[k] = os.path.normpath(os.path.join(sdir, e[k]))
    json.dump(out_scene, open(os.path.join(o.out, 'scene.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    json.dump(allw, open(os.path.join(o.out, 'words.json'), 'w', encoding='utf-8'))
    if o.voice:
        vo = os.path.join(o.out, 'vo.wav'); body = os.path.join(o.out, '_body.wav')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{a:.3f}', '-t', f'{end_local:.3f}', '-i', o.voice, '-ac', '1', '-ar', '24000', body], check=True)
        if o.hook_audio:
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', o.hook_audio, '-i', body, '-filter_complex',
                            f'[0:a]aresample=24000,aformat=channel_layouts=mono,apad=whole_dur={H}[h];[1:a]aformat=channel_layouts=mono[b];[h][b]concat=n=2:v=0:a=1', vo], check=True)
            os.remove(body)
        else:
            os.replace(body, vo)
    print(f'wrote {o.out}/scene.json ({len(shots)} shots, {H + end_local:.1f} s){" + vo.wav" if o.voice else ""} + words.json')
    print(f'next: python3 scripts/qa.py {o.out}/scene.json  (then sound.py, stills, render)')


if __name__ == '__main__':
    main()
