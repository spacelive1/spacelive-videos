#!/usr/bin/env python3
"""Orbit auto-upgrade overlay (set up 27 Dec 2026).

The weekly "Orbit auto-upgrade" scheduled task improves the Orbit video skill and stores the result
here, as the files it changed relative to the user's saved skill. Every video run applies it on top of
its copy of the skill, so upgrades go live without waiting for the user to save a new skill file.

  python3 orbit-overlay/apply.py apply ENGINE_DIR       apply the overlay to a copy of the skill (run setup.sh first)
  python3 orbit-overlay/apply.py smoke ENGINE_DIR       quick test: syntax checks + one 2D and one 3D still must render
  python3 orbit-overlay/apply.py revert ENGINE_DIR      undo `apply` (restores the files it replaced)
  python3 orbit-overlay/apply.py build BASE_SKILL UPGRADED_DIR "summary of this upgrade"
                                                        (upgrade task only) store UPGRADED_DIR's changes vs the saved skill
  python3 orbit-overlay/apply.py pack SKILL_DIR OUT.skill   zip a full skill folder for the user to save

Safety rules built in:
- An overlay is applied only if every file it touches is still exactly the version it was built on (or
  already equals the upgraded version). If the user has saved a newer skill since, the whole overlay is
  skipped (never half-applied) and the next upgrade run rebuilds it on the new skill.
- `smoke` failing means: run `revert` and make the video with the saved skill.
- Secrets and bulky/generated files are never stored here (this repository is public): nasa_key.txt,
  node_modules, bin, __pycache__, caches, qa output, renders, downloaded planet maps.
"""
import hashlib, json, os, shutil, subprocess, sys, tempfile, time, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
FILES, MANIFEST, LOG = os.path.join(HERE, 'files'), os.path.join(HERE, 'manifest.json'), os.path.join(HERE, 'OVERLAY.md')
SKIP_DIRS = {'node_modules', 'bin', '__pycache__', '.orbit-cache', 'qa', 'renders', 'stills', '.git', 'evals', '.overlay_backup'}
SKIP_FILES = {'nasa_key.txt', 'audit.json', '.DS_Store'}
MAX_BYTES = 8 * 1024 * 1024

def sha(p):
    if not os.path.isfile(p): return None
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''): h.update(b)
    return h.hexdigest()

def walk(root, limit=True):
    out = {}
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS]
        rel_d = os.path.relpath(d, root)
        if rel_d.startswith('assets' + os.sep + 'maps'):   # downloaded maps: only the bundled ones are part of the skill
            files = [f for f in files if f in ('jupiter.jpg', 'CREDITS.txt')]
        for f in files:
            if f in SKIP_FILES or f.endswith('.pyc') or f.endswith('.skill'): continue
            p = os.path.join(d, f); rel = os.path.relpath(p, root)
            if not limit or os.path.getsize(p) <= MAX_BYTES: out[rel] = p
    return out

def load():
    return json.load(open(MANIFEST)) if os.path.exists(MANIFEST) else {'version': 0, 'files': {}}

def cmd_apply(eng):
    m = load()
    if not m['files']: print('overlay: empty, nothing to apply'); return 0
    todo, same, stale = [], [], []
    for rel, info in m['files'].items():
        cur = sha(os.path.join(eng, rel))
        if cur == info['sha']: same.append(rel)
        elif cur == info['base']: todo.append(rel)
        else: stale.append(rel)
    if stale:
        print(f'overlay v{m["version"]}: SKIPPED - the saved skill changed since this overlay was built ({", ".join(stale[:6])}); the next upgrade run rebuilds it')
        return 0
    if not todo: print(f'overlay v{m["version"]}: already applied, or already in the saved skill (nothing to do)'); return 0
    bk = os.path.join(eng, '.overlay_backup'); os.makedirs(bk, exist_ok=True)
    for rel in todo:
        dst = os.path.join(eng, rel)
        if os.path.exists(dst): os.makedirs(os.path.dirname(os.path.join(bk, rel)), exist_ok=True); shutil.copy2(dst, os.path.join(bk, rel))
        else: open(os.path.join(bk, rel.replace(os.sep, '__') + '.new'), 'w').write(rel)
        os.makedirs(os.path.dirname(dst) or '.', exist_ok=True); shutil.copy2(os.path.join(FILES, rel), dst)
    print(f'overlay v{m["version"]}: APPLIED {len(todo)} file(s) ({", ".join(todo[:8])}{"..." if len(todo) > 8 else ""}); see orbit-overlay/OVERLAY.md')
    return 0

def cmd_revert(eng):
    bk = os.path.join(eng, '.overlay_backup')
    if not os.path.isdir(bk): print('nothing to revert'); return 0
    for d, _, files in os.walk(bk):
        for f in files:
            p = os.path.join(d, f)
            if f.endswith('.new'):
                rel = open(p).read().strip(); t = os.path.join(eng, rel)
                if os.path.exists(t): os.remove(t)
            else: shutil.copy2(p, os.path.join(eng, os.path.relpath(p, bk)))
    shutil.rmtree(bk); print('overlay reverted: the saved skill is back'); return 0

SMOKE = lambda r: {"width": 540, "height": 960, "title": "smoke", **({"render": "3d"} if r else {}),
                   "shots": [{"start": 0, "end": 1.2, "cam": {"shot": "push"}, "els": [{"type": "planet", "kind": "earth", "x": 540, "y": 900, "r": 380}]},
                             {"start": 1.2, "end": 2.4, "cam": {"shot": "eye"}, "els": [{"type": "surface", "kind": "mars"}, {"type": "probe", "x": 540, "y": 1300, "s": 400}]}]}

def cmd_smoke(eng):
    bad = []
    for d, dirs, files in os.walk(eng):
        dirs[:] = [x for x in dirs if x not in SKIP_DIRS and x != 'vendor']
        for f in files:
            p = os.path.join(d, f)
            if f.endswith(('.js', '.mjs')) and subprocess.run(['node', '--check', p], capture_output=True).returncode: bad.append(p)
            if f.endswith('.py') and subprocess.run([sys.executable, '-m', 'py_compile', p], capture_output=True).returncode: bad.append(p)
    if bad: print('SMOKE FAIL: syntax errors in', bad); return 1
    tmp = tempfile.mkdtemp(prefix='orbit_smoke_')
    try:
        import cv2  # noqa
        have_cv = True
    except Exception: have_cv = False
    for r3 in (False, True):
        sp = os.path.join(tmp, f's{int(r3)}.json'); json.dump(SMOKE(r3), open(sp, 'w'))
        t0 = time.time(); p = subprocess.run(['node', os.path.join(eng, 'scripts', 'render.mjs'), sp, os.path.join(tmp, 'x.mp4'), '--stills', '0.6,1.8', '--dir', os.path.join(tmp, f'st{int(r3)}')], capture_output=True, text=True, timeout=900)
        shots = sorted(os.listdir(os.path.join(tmp, f'st{int(r3)}'))) if os.path.isdir(os.path.join(tmp, f'st{int(r3)}')) else []
        if p.returncode or len(shots) < 2: print(f'SMOKE FAIL: {"3D" if r3 else "2D"} stills did not render\n', (p.stdout + p.stderr)[-1500:]); return 1
        if have_cv:
            import cv2
            for s in shots:
                im = cv2.imread(os.path.join(tmp, f'st{int(r3)}', s))
                if im is None or im.mean() < 4 or im.std() < 3: print(f'SMOKE FAIL: {"3D" if r3 else "2D"} still {s} is blank'); return 1
        print(f'smoke {"3D" if r3 else "2D"}: ok ({time.time() - t0:.0f} s)')
    shutil.rmtree(tmp, ignore_errors=True); print('SMOKE PASS'); return 0

def cmd_build(base, up, summary):
    B, U, m = walk(base), walk(up), load()
    files = {}
    for rel, p in U.items():
        bs = sha(B[rel]) if rel in B else None
        us = sha(p)
        if us != bs: files[rel] = {'base': bs, 'sha': us}
    if os.path.isdir(FILES): shutil.rmtree(FILES)
    for rel in files:
        dst = os.path.join(FILES, rel); os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copy2(U[rel], dst)
    m = {'version': m.get('version', 0) + 1, 'built': time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime()), 'files': files}
    json.dump(m, open(MANIFEST, 'w'), indent=1)
    head = '# Orbit auto-upgrade log\n\nNewest first. Each entry is one weekly upgrade; the overlay always holds every change since the user\'s saved skill.\n\n'
    old = open(LOG).read().split('\n\n', 2)[2] if os.path.exists(LOG) and open(LOG).read().count('\n\n') >= 2 else ''
    open(LOG, 'w').write(head + f'## v{m["version"]} - {m["built"]}\n\n{summary.strip()}\n\nFiles changed vs the saved skill: {", ".join(sorted(files)) or "none"}\n\n' + old)
    print(f'overlay v{m["version"]} built: {len(files)} file(s) differ from the saved skill'); return 0

def cmd_pack(src, out):
    name = 'orbit-space-videos'
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for rel, p in sorted(walk(src, limit=False).items()):
            z.write(p, os.path.join(name, rel))
        kp = os.path.join(src, 'nasa_key.txt')          # the key belongs in the user's own skill file, never in this repository
        if os.path.isfile(kp): z.write(kp, os.path.join(name, 'nasa_key.txt'))
    print('packed', out); return 0

if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: sys.exit(__doc__)
    c = a[0]
    sys.exit({'apply': lambda: cmd_apply(a[1]), 'revert': lambda: cmd_revert(a[1]), 'smoke': lambda: cmd_smoke(a[1]),
              'build': lambda: cmd_build(a[1], a[2], a[3] if len(a) > 3 else ''), 'pack': lambda: cmd_pack(a[1], a[2])}[c]())
