// ORBIT: a space explainer engine. Canvas 2D and deterministic: window.render(t) draws the frame at t seconds.
// The scene comes from window.SCENE (injected by render.mjs) = { width, height, fps, shots:[{start,end,cam,bg,els:[...]}] }.
// World elements are drawn inside the camera (zoom/pan); overlays are fixed on screen. Every element's t0 is relative to its shot.
(() => {
const S = window.SCENE, W = S.width || 1080, H = S.height || 1920, PORTRAIT = H > W;
// design space: portrait (Shorts) = 1080x1920 units, landscape = 1920x1080 units; K turns design units into pixels
const K0 = PORTRAIT ? Math.min(W / 1080, H / 1920) : Math.min(W / 1920, H / 1080), DW = W / K0, DH = H / K0;
// overlays (text, panels, props) are drawn 30% bigger on a phone-sized 9:16 frame; world things keep K0
const UI = PORTRAIT ? (S.uiScale ?? 1.3) : (S.uiScale ?? 1); let K = K0;
// style: 'real' (default since 10 Dec 2026: photoreal lighting, realistic astronaut, cinematic finish) or 'cartoon' (the original Orbit look)
const REAL = ((S.look && S.look.style) || S.style || 'real') !== 'cartoon';
const LOOK = Object.assign({ bloom: REAL ? .2 : .14, grade: REAL ? .12 : .1, dust: true, drift: 1, punch: true, captions: true }, S.look || {});
const MODE3D = S.render === '3d' || S.render === 'mixed';   // "mixed" (27 Dec 2026): only shots with "r3d": true render in 3D, the rest in 2D
const is3dShot = sh => S.render === '3d' || (S.render === 'mixed' && !!sh.r3d);
const cv = document.getElementById('c'); cv.width = W; cv.height = H;
let c = cv.getContext('2d');
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const eo = t => 1 - Math.pow(1 - clamp(t), 3);
const eio = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const back = t => { t = clamp(t) - 1; return 1 + t * t * (2.7 * t + 1.7); };
// damped spring: 0 → 1 with a natural overshoot and settle. t in seconds, w = stiffness (angular frequency, rad/s), d = damping ratio (0-1; lower = bouncier)
const spring = (t, w = 18, d = .45) => { if (t <= 0) return 0; d = clamp(d, .05, .999); const wd = w * Math.sqrt(1 - d * d);
  return 1 - Math.exp(-d * w * t) * (Math.cos(wd * t) + d / Math.sqrt(1 - d * d) * Math.sin(wd * t)); };
// spring-driven scale with subtle squash-and-stretch: returns [sx, sy]. Past rest it squashes (wider, shorter); on the way in it stretches.
const squash = (t, from, w, d, amt = .3) => { const p = spring(t, w, d), s = lerp(from, 1, p), dv = clamp(p - 1, -.5, .5) * amt * 2; return [s * (1 + dv), s * (1 - dv)]; };
const hash = n => { n = Math.sin(n * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
const rng = s => { s = Math.floor(s * 9973 + 1) % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const T = Object.assign({ y: '#FFC93C', r: '#FF3B30', ink: '#F3F5FA', sub: '#8E97B0', panel: 'rgba(10,14,28,.80)', line: 'rgba(255,255,255,.14)', cyan: '#6FE3FF', green: '#4CFF8A' }, S.tokens || {});
const F = (w, s) => `${w} ${s * K}px InterE`;
const A = s => `${s * K}px Anton`;
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
const mk = (w, h) => { const o = document.createElement('canvas'); o.width = Math.max(1, Math.ceil(w)); o.height = Math.max(1, Math.ceil(h)); return o; };
const IMG = {}, VID = {}; for (const sh of S.shots) for (const e of sh.els) if (e.src) {
  if (/\.(jpe?g|png|webp)$/i.test(e.src)) { const im = new Image(); im.src = e.src; IMG[e.src] = im; }
  else if (/\.(webm|mp4|mov)$/i.test(e.src)) { const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = e.src; VID[e.src] = v; } }

// ───────── real maps (assets/maps, downloaded by scripts/textures.py; listed by render.mjs in S.mapFiles) ─────────
// Equirectangular images: <kind>.jpg (venus = cloud tops), <kind>_surface.jpg, earth_clouds.jpg, stars.jpg (Milky Way).
// Missing files fall back to the drawn textures, so a scene renders the same on a computer without the maps.
const MAPIMG = {}, MAPDATA = {};
if (S.maps !== false) {
  const want = new Set(Object.keys(PRESET_KINDS()).concat(['earth_clouds', 'stars']).map(k => [k, k + '_surface']).flat());
  for (const m of S.mapFiles || []) { if (want.has(m.k)) { const im = new Image(); im.src = m.url; MAPIMG[m.k] = im; } }
  for (const sh of S.shots) for (const e of sh.els) if (typeof e.map === 'string' && /[./]/.test(e.map)) { const im = new Image(); im.src = e.map; MAPIMG[e.map] = im; }
}
function PRESET_KINDS() { return { venus: 1, mars: 1, jupiter: 1, saturn: 1, neptune: 1, uranus: 1, earth: 1, moon: 1, mercury: 1, io: 1, sun: 1 }; }
const mapKey = e => { if (e.map === false || S.maps === false) return null; const k = typeof e.map === 'string' ? (/[./]/.test(e.map) ? e.map : `${e.kind || 'venus'}_${e.map}`) : (e.kind || 'venus');
  return MAPIMG[k] && MAPIMG[k].naturalWidth ? k : null; };
function mapData(k) {   // pixels of a map, at most 4096 wide, read once
  if (MAPDATA[k]) return MAPDATA[k]; const im = MAPIMG[k], w = Math.min(4096, im.naturalWidth), h = Math.round(w * im.naturalHeight / im.naturalWidth);
  const o = mk(w, h), x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h);
  return (MAPDATA[k] = { w, h, px: new Uint32Array(x.getImageData(0, 0, w, h).data.buffer) }); }
const LUT = {};
function sphereLUT(n) {   // orthographic globe: for each pixel of an n×n disc, where it lands on the map (u = longitude, v = latitude)
  if (LUT[n]) return LUT[n]; const U = new Float32Array(n * n), V = new Float32Array(n * n), IN = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = (i + .5) / n * 2 - 1, Y = (j + .5) / n * 2 - 1, d = X * X + Y * Y, q = j * n + i; if (d > 1) continue;
    IN[q] = 1; U[q] = Math.atan2(X, Math.sqrt(1 - d)) / TAU; V[q] = .5 + Math.asin(Y) / Math.PI; }
  return (LUT[n] = { U, V, IN }); }
const SPH = {};
function sphere(k, n, rot, asAlpha) {   // the map wrapped on a ball, turned by `rot` (turns); asAlpha: a grey map becomes white with that alpha (clouds)
  const M = mapData(k), L = sphereLUT(n), key = `${k}|${n}|${asAlpha ? 1 : 0}`, cv2 = SPH[key] || (SPH[key] = mk(n, n)), x = cv2.getContext('2d');
  const img = x.createImageData(n, n), out = new Uint32Array(img.data.buffer), { w, h, px } = M;
  for (let q = 0; q < n * n; q++) { if (!L.IN[q]) continue; let u = L.U[q] + .5 + rot; u -= Math.floor(u);
    const p = px[Math.min(h - 1, (L.V[q] * h) | 0) * w + Math.min(w - 1, (u * w) | 0)];
    out[q] = asAlpha ? (((p & 255) << 24) | 0xffffff) : p; }
  x.putImageData(img, 0, 0); return cv2; }

// ───────── space backdrop ─────────
const STARS = [0, 1, 2].map(L => { const R = rng(11 + L * 7); return [...Array(280 - L * 70)].map(() => ({ x: R(), y: R(), r: (.45 + R() * (.9 + L * .8)) * K, a: .25 + R() * .7, p: R() * TAU, warm: R() < .15 })); });
function space(t, cam, o = {}) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, o.top || '#04050c'); g.addColorStop(1, o.bottom || '#0a0e20'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  for (const [x, y, r, col, a] of (o.nebula || (REAL ? [[.78, .28, .55, '#2a1c40', .14], [.12, .82, .5, '#0f2a40', .12]] : [[.78, .28, .55, '#3b1f5e', .32], [.12, .82, .5, '#123a5c', .28]]))) {
    const gr = c.createRadialGradient(x * W, y * H, 0, x * W, y * H, r * W); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0)); c.fillStyle = gr; c.fillRect(0, 0, W, H);
  }
  const mw = o.milky ?? LOOK.milky ?? (REAL ? .8 : .55);
  if (mw > 0 && MAPIMG.stars && MAPIMG.stars.naturalWidth) {   // the real sky behind the drawn stars, barely moving (it is very far away)
    const im = MAPIMG.stars, sc = Math.max(W * 1.6 / im.naturalWidth, H * 1.2 / im.naturalHeight), iw = im.naturalWidth * sc, ih = im.naturalHeight * sc, ox = (o.skyX ?? .62) * iw;
    c.save(); c.globalAlpha = mw; c.globalCompositeOperation = 'screen'; const x0 = ((-ox - cam.px * .04) % iw + iw) % iw - iw;
    for (let xx = x0; xx < W; xx += iw) c.drawImage(im, xx, H / 2 - ih / 2 - cam.py * .04, iw, ih); c.restore(); }
  STARS.forEach((layer, L) => { const par = .12 + L * .22;
    for (const s of layer) { const x = ((s.x * W - cam.px * par) % W + W) % W, y = ((s.y * H - cam.py * par) % H + H) % H;
      c.globalAlpha = s.a * (REAL ? .9 + .1 * Math.sin(t * 1.3 + s.p) : .7 + .3 * Math.sin(t * 2.2 + s.p)) * (o.stars ?? 1); c.fillStyle = s.warm ? '#ffe2b8' : REAL && s.p > 5.4 ? '#cfe0ff' : '#fff'; c.beginPath(); c.arc(x, y, s.r, 0, TAU); c.fill();
      if (REAL && s.r > 1.7 * K && s.p > 4.6) { c.globalAlpha *= .5; c.strokeStyle = c.fillStyle; c.lineWidth = .8 * K; const q = s.r * 5; c.beginPath(); c.moveTo(x - q, y); c.lineTo(x + q, y); c.moveTo(x, y - q); c.lineTo(x, y + q); c.stroke(); } } });   // diffraction spikes on the brightest stars
  c.globalAlpha = 1;
}
function vignette(a = .6) { const v = c.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * .98); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${a})`); c.fillStyle = v; c.fillRect(0, 0, W, H); }
const GRAIN = (() => { const g = mk(256, 256), x = g.getContext('2d'), d = x.createImageData(256, 256), R = rng(5); for (let i = 0; i < d.data.length; i += 4) { const v = R() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 8; } x.putImageData(d, 0, 0); return g; })();
function grain(t) { c.save(); c.globalCompositeOperation = 'overlay'; c.translate(-(t * 977 % 256), -(t * 613 % 256)); c.fillStyle = c.createPattern(GRAIN, 'repeat'); c.fillRect(0, 0, W + 512, H + 512);
  if (REAL) { c.setTransform(1, 0, 0, 1, 0, 0); c.translate(-(t * 431 % 256), -(t * 787 % 256)); c.fillRect(0, 0, W + 512, H + 512); }   // a finer second layer: real film grain
  c.restore(); }

// ───────── planet textures (equirectangular strips, generated once per kind+seed) ─────────
const PRESET = {
  venus:  { base: '#e8c98c', pal: ['#f6e3b6', '#dcb576', '#cfa264', '#f9ecd0'], atmo: '#ffd68a', style: 'venus' },
  mars:   { base: '#c1562c', pal: ['#d8743f', '#9c3f1f', '#e2925a', '#7a2c16'], atmo: '#ff9a6a', style: 'mars' },
  jupiter:{ base: '#d9b48a', pal: ['#f2dcbc', '#c08a5c', '#a86a44', '#e9cfa8', '#8c5634'], atmo: '#f5d8ae', style: 'bands', spot: '#c4552e' },
  saturn: { base: '#e2c992', pal: ['#f0dcae', '#cfb07a', '#bb9a64', '#e8d29e'], atmo: '#f3e0b0', style: 'bands', rings: true },
  neptune:{ base: '#3f66d9', pal: ['#5b82ee', '#2f4fbf', '#7aa0ff', '#2a44a8'], atmo: '#8ab4ff', style: 'bands', spot: '#1d2f80' },
  uranus: { base: '#9fdde3', pal: ['#b4e8ec', '#8fd0d8', '#a9e2e6', '#86c6cf'], atmo: '#c8f4f6', style: 'bands' },
  earth:  { base: '#1f5fae', pal: ['#2f8a4a', '#c9a96a', '#ffffff'], atmo: '#7fc4ff', style: 'earth' },
  moon:   { base: '#9a9a96', pal: ['#bdbdb8', '#7d7d79', '#cfcfca'], atmo: '#ffffff', style: 'cratered', glow: 1.15 },
  mercury:{ base: '#8f877e', pal: ['#ada59b', '#6f6860', '#c2bab0'], atmo: '#ffffff', style: 'cratered', glow: 1.1 },
  io:     { base: '#e3cf5a', pal: ['#f4e58a', '#c9862e', '#8a3a1a', '#fff3b0'], atmo: '#fff2a0', style: 'cratered' },
};
const TEX = {};
function texture(kind, seed, pal, base, style, spotCol) {
  const key = `${kind}|${seed}|${pal.join()}`; if (TEX[key]) return TEX[key];
  const tw = 1024, th = 512, o = mk(tw, th), x = o.getContext('2d'), R = rng(seed + 1);
  x.fillStyle = base; x.fillRect(0, 0, tw, th);
  const wrapBlob = (cx, cy, rx, ry, col, a, rot = 0) => { for (const dx of [-tw, 0, tw]) { x.save(); x.globalAlpha = a; x.fillStyle = col; x.translate(cx + dx, cy); x.rotate(rot); x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, TAU); x.fill(); x.restore(); } };
  if (style === 'bands' || style === 'venus') {
    const n = style === 'venus' ? 14 : 22;
    for (let i = 0; i < n; i++) { const y0 = (i / n) * th, h = th / n * (0.6 + R() * 1.2), col = pal[i % pal.length];
      x.globalAlpha = style === 'venus' ? .35 : .85; x.fillStyle = col; x.beginPath(); x.moveTo(0, y0);
      for (let u = 0; u <= tw; u += 8) x.lineTo(u, y0 + Math.sin(u / tw * TAU * (2 + i % 3) + i) * h * .25);
      for (let u = tw; u >= 0; u -= 8) x.lineTo(u, y0 + h + Math.sin(u / tw * TAU * (3 + i % 2) + i * 1.7) * h * .25); x.closePath(); x.fill(); }
    x.globalAlpha = 1;
    if (style === 'venus') {  // the sideways "Y" cloud chevrons Venus shows in ultraviolet, softened
      for (let k = 0; k < 3; k++) { const cx = (k / 3) * tw + R() * 80; x.strokeStyle = rgba(pal[1], .5); x.lineCap = 'round';
        for (let j = -5; j <= 5; j++) { x.lineWidth = 18 + R() * 16; x.beginPath(); x.moveTo(cx - 180, th / 2 + j * 22); x.quadraticCurveTo(cx, th / 2 + j * 22 + (j < 0 ? -1 : 1) * 70, cx + 200, th / 2 + j * 36 + (j < 0 ? -1 : 1) * 150); x.stroke(); } }
      for (let i = 0; i < 160; i++) wrapBlob(R() * tw, R() * th, 20 + R() * 70, 6 + R() * 14, pal[3], .12 + R() * .12);
    } else {
      for (let i = 0; i < 90; i++) wrapBlob(R() * tw, R() * th, 10 + R() * 40, 3 + R() * 8, pal[(i % 2) ? 0 : 3], .25, (R() - .5) * .2);
      if (spotCol) { wrapBlob(tw * .62, th * .64, 64, 34, spotCol, .9); wrapBlob(tw * .62, th * .64, 44, 22, '#e07a50', .6); }
    }
  } else if (style === 'mars') {
    for (let i = 0; i < 40; i++) wrapBlob(R() * tw, th * .2 + R() * th * .6, 30 + R() * 110, 12 + R() * 40, pal[1], .35 + R() * .3, (R() - .5) * .6);
    for (let i = 0; i < 70; i++) wrapBlob(R() * tw, R() * th, 8 + R() * 30, 6 + R() * 20, pal[2], .25);
    x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(0, 0, tw, th * .05); x.fillRect(0, th * .96, tw, th * .04);
    for (let i = 0; i < 60; i++) { const cx = R() * tw, cy = R() * th, r = 3 + R() * 12; x.strokeStyle = 'rgba(60,20,8,.35)'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke(); }
  } else if (style === 'earth') {
    for (let i = 0; i < 9; i++) { const cx = R() * tw, cy = th * .2 + R() * th * .6; for (let k = 0; k < 9; k++) wrapBlob(cx + (R() - .5) * 140, cy + (R() - .5) * 90, 30 + R() * 60, 20 + R() * 50, k % 3 ? pal[0] : pal[1], .95); }
    x.fillStyle = 'rgba(255,255,255,.92)'; x.fillRect(0, 0, tw, th * .06); x.fillRect(0, th * .94, tw, th * .06);
    for (let i = 0; i < 120; i++) wrapBlob(R() * tw, R() * th, 20 + R() * 60, 4 + R() * 10, '#ffffff', .35 + R() * .3, (R() - .5) * .5);
  } else if (style === 'cratered') {
    for (let i = 0; i < 30; i++) wrapBlob(R() * tw, R() * th, 30 + R() * 80, 20 + R() * 60, pal[1], .35);
    for (let i = 0; i < 220; i++) { const cx = R() * tw, cy = R() * th, r = 2 + Math.pow(R(), 3) * 30;
      x.fillStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.arc(cx + r * .2, cy + r * .2, r, 0, TAU); x.fill(); x.fillStyle = rgba(pal[2], .5); x.beginPath(); x.arc(cx - r * .15, cy - r * .15, r * .8, 0, TAU); x.fill(); }
  }
  return (TEX[key] = o);
}
// a sphere: texture scrolls horizontally (spin), lit from angle `light`; optional rings
E_planet = (e, t) => {
  const P = Object.assign({}, PRESET[e.kind || 'venus'] || PRESET.venus, e), { x, y, r } = e;
  const glowK = P.glow ?? 1.45, la = P.light ?? -2.4, real = REAL && e.real !== false, airless = /moon|mercury|io|europa|asteroid|callisto|ganymede|pluto|ceres/.test(e.kind || '') && !e.atmo;
  if (!real) { const gl = c.createRadialGradient(x, y, r * .92, x, y, r * glowK); gl.addColorStop(0, rgba(P.atmo, .42)); gl.addColorStop(1, rgba(P.atmo, 0)); c.fillStyle = gl; c.beginPath(); c.arc(x, y, r * glowK, 0, TAU); c.fill(); }
  else if (!airless) {   // a real atmosphere is a thin bright shell, brightest on the sunlit limb
    const gl = c.createRadialGradient(x, y, r * .985, x, y, r * 1.07); gl.addColorStop(0, rgba(P.atmo, .55)); gl.addColorStop(.35, rgba(P.atmo, .18)); gl.addColorStop(1, rgba(P.atmo, 0));
    c.save(); c.fillStyle = gl; c.beginPath(); c.arc(x, y, r * 1.07, 0, TAU); c.fill(); c.globalCompositeOperation = 'destination-out';   // fade the shell on the night side
    const nx = x - Math.cos(la) * r * .9, ny = y - Math.sin(la) * r * .9, ng = c.createRadialGradient(nx, ny, 0, nx, ny, r * 1.5); ng.addColorStop(0, 'rgba(0,0,0,.95)'); ng.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = ng; c.beginPath(); c.arc(x, y, r * 1.08, 0, TAU); c.arc(x, y, r * .98, 0, TAU, true); c.fill(); c.restore(); }
  if (P.rings) ring(x, y, r, P, -1);
  const tex = texture(P.kind || 'venus', P.seed || 3, P.pal, P.base, P.style, P.spot);
  c.save(); c.beginPath(); { const tz = Math.hypot(c.getTransform().a, c.getTransform().b); if (tz > 1.6) { const N = Math.min(4096, Math.ceil(r * tz * .8)); for (let i = 0; i <= N; i++) { const a = i / N * TAU; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } } else c.arc(x, y, r, 0, TAU); } c.clip();   // up close, a fine polygon: the browser's own arc shows facets when magnified
  const sp = ((P.spin ?? .02) * t % 1 + 1) % 1, tw = r * 4, ox = x - r * 2 - sp * tw;   // texture covers 2 diameters (half the strip visible)
  const AX = axisSpec(e), axA = AX ? axisAngle(AX, t) : 0; if (axA) { c.translate(x, y); c.rotate(axA); c.translate(-x, -y); }   // (auto-upgrade 2027-01-02) a tilted axis tips the globe itself; the light stays put
  const mk_ = mapKey(e);
  if (mk_) {   // a real map, wrapped on a true sphere (edges squeeze like a real globe)
    const tz = Math.hypot(c.getTransform().a, c.getTransform().b), n = Math.max(16, Math.min(1400, Math.ceil(r * 2 * Math.min(2, Math.max(1, tz))))), rot = sp + (P.lon ?? 0) / 360, SPH = sphere(mk_, n, rot);
    c.drawImage(SPH, x - r * 1.04, y - r * 1.04, r * 2.08, r * 2.08);   // a slightly larger copy under it: the clip, not the map's pixel edge, makes the limb (no stair-steps up close)
    c.drawImage(SPH, x - r, y - r, r * 2, r * 2);
    if ((e.kind === 'earth') && MAPIMG.earth_clouds && MAPIMG.earth_clouds.naturalWidth && e.clouds !== false) {
      c.globalAlpha = .85; c.drawImage(sphere('earth_clouds', n, rot * 1.15 + .03, true), x - r, y - r, r * 2, r * 2); c.globalAlpha = 1; }
  } else { c.drawImage(tex, ox, y - r, tw, r * 2); c.drawImage(tex, ox + tw, y - r, tw, r * 2); }
  if (axA) { c.translate(x, y); c.rotate(-axA); c.translate(-x, -y); }
  if (real) {   // physically lit sphere: Lambert light with a soft terminator, a dark night side, atmospheric scattering at the lit limb, ocean glint
    const sw = P.phaseTo != null || P.lightTo != null ? eio(clamp(t / (P.sweep ?? 3))) : 0, ph = Math.round(lerp(P.phase ?? 1.05, P.phaseTo ?? P.phase ?? 1.05, sw) * 50) / 50, la2 = Math.round(lerp(la, P.lightTo ?? la, sw) * 50) / 50;
    const tsc = Math.hypot(c.getTransform().a, c.getTransform().b), n = Math.max(32, Math.min(1024, Math.ceil(r * Math.max(1, tsc) / 32) * 32)), L = shadeMasks(n, la2, ph, airless ? null : P.atmo);
    c.drawImage(L.dark, x - r, y - r, r * 2, r * 2);
    if (L.rim && tsc <= 2.2) { c.save(); c.globalCompositeOperation = 'screen'; c.drawImage(L.rim, x - r, y - r, r * 2, r * 2); c.restore(); }
    else if (L.rim) {   // up close the rim image would show its pixels: draw the lit-limb glow as a smooth line instead
      const lg = c.createLinearGradient(x + Math.cos(la2) * r, y + Math.sin(la2) * r, x - Math.cos(la2) * r, y - Math.sin(la2) * r); lg.addColorStop(0, rgba(P.atmo, .7)); lg.addColorStop(.55, rgba(P.atmo, .12)); lg.addColorStop(.75, rgba(P.atmo, 0));
      c.save(); c.globalCompositeOperation = 'screen'; c.strokeStyle = lg; for (const [lw, al] of [[60, .1], [30, .16], [14, .28], [5, .6]]) { c.globalAlpha = al; c.lineWidth = lw * K / tsc; c.beginPath(); const N = Math.min(4096, Math.ceil(r * tsc * .8)); for (let i = 0; i <= N; i++) { const a2 = i / N * TAU; c.lineTo(x + Math.cos(a2) * r, y + Math.sin(a2) * r); } c.stroke(); } c.restore(); }
    if (e.kind === 'earth' || P.glint) { const gx = x + L.gx * r, gy = y + L.gy * r, gg = c.createRadialGradient(gx, gy, 0, gx, gy, r * .16); gg.addColorStop(0, 'rgba(255,250,235,.32)'); gg.addColorStop(1, 'rgba(255,250,235,0)');
      c.save(); c.globalCompositeOperation = 'screen'; c.fillStyle = gg; c.fillRect(gx - r * .2, gy - r * .2, r * .4, r * .4); c.restore(); }
    c.restore(); if (P.rings) ring(x, y, r, P, 1);
    if (AX) AXQ.push({ m: c.getTransform(), x, y, r, A: AX, t, ang: axA, ref: 0 });
    if (P.label) { c.font = F(800, 26); c.fillStyle = T.ink; c.textAlign = 'center'; c.fillText(P.label, x, y + r + 46 * K); c.textAlign = 'left'; }
    return; }
  // limb darkening + day/night terminator
  const lx = x + Math.cos(la) * r * .6, ly = y + Math.sin(la) * r * .6;
  const sh = c.createRadialGradient(lx, ly, r * .05, lx, ly, r * 2.05); sh.addColorStop(0, 'rgba(255,250,235,.20)'); sh.addColorStop(.42, 'rgba(0,0,0,0)'); sh.addColorStop(.7, 'rgba(0,0,8,.62)'); sh.addColorStop(1, 'rgba(0,0,8,.95)');
  c.fillStyle = sh; c.fillRect(x - r, y - r, r * 2, r * 2);
  const limb = c.createRadialGradient(x, y, r * .7, x, y, r); limb.addColorStop(0, 'rgba(0,0,0,0)'); limb.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = limb; c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
  c.strokeStyle = rgba(P.atmo, .7); c.lineWidth = Math.max(2, r * .02); c.beginPath(); c.arc(x, y, r * .996, la - 1.15, la + 1.15); c.stroke();
  if (P.rings) ring(x, y, r, P, 1);
  if (AX) AXQ.push({ m: c.getTransform(), x, y, r, A: AX, t, ang: axA, ref: 0 });
  if (P.label) { c.font = F(800, 26); c.fillStyle = T.ink; c.textAlign = 'center'; c.fillText(P.label, x, y + r + 46 * K); c.textAlign = 'left'; }
};
// (auto-upgrade 2027-01-02) TILTED AXIS: planet `axis` = true (Earth's 23.4 degrees) | degrees | {tilt, from, at, dur, arc, label, ref, poles, col}.
// The globe itself leans (+ = north pole to the right), a glowing rod sticks out of both poles, a dashed upright line marks
// "no tilt" and an arc with the angle sweeps between them. `from` tips the globe over from that angle to `tilt` (the
// "Earth is tilted" moment). Seasons, Uranus on its side, Mars' wobble: show the lean on the planet, not a loose line.
function axisSpec(e) { const a = e.axis; if (a == null || a === false) return null; const o = typeof a === 'object' ? a : { tilt: a === true ? 23.4 : +a };
  return { tilt: o.tilt ?? 23.4, from: o.from, at: o.at ?? .2, dur: o.dur ?? 1.2, arc: o.arc !== false, ref: o.ref ?? (o.arc !== false), poles: !!o.poles, label: o.label, col: o.col || T.cyan }; }
function axisAngle(A, t) { const k = A.from != null ? eio(clamp((t - A.at) / A.dur)) : 1; return lerp(A.from ?? A.tilt, A.tilt, k) * Math.PI / 180; }
function axisProg(A, t) { return { rod: eo(clamp((t - A.at) / (A.dur * .6))), arc: eio(clamp((t - A.at - A.dur * .45) / A.dur)) }; }
// drawn after the lens pass (flushAxes), so the light rays never smear the rod and the label into ghost copies; in 3D the
// globe tilts in 3D and gl3d.js reports the projected centre, radius, pole and upright directions here
const AXQ = [];
function flushAxes() { for (const q of AXQ.splice(0)) { c.save(); c.setTransform(q.m); drawAxis(q.x, q.y, q.r, q.A, q.t, q.ang, q.ref); c.restore(); } }
function drawAxis(x, y, r, A, t, ang, ref0 = 0) { const pr = axisProg(A, t); if (!(pr.rod > 0)) return;
  const ux = Math.sin(ang), uy = -Math.cos(ang), L = r * .42 * pr.rod;
  c.save(); c.lineCap = 'round';
  for (const s of [1, -1]) { const x0 = x + ux * r * .985 * s, y0 = y + uy * r * .985 * s, x1 = x + ux * (r + L) * s, y1 = y + uy * (r + L) * s;
    for (const [lw, col, al] of [[18, A.col, .18], [8, A.col, .55], [3.2, '#ffffff', .95]]) { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = lw * K; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
    c.globalAlpha = pr.rod; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x1, y1, 5 * K, 0, TAU); c.fill();
    if (A.poles && pr.rod > .9) { c.font = F(800, 30); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = T.ink; c.fillText(s > 0 ? 'N' : 'S', x1 + ux * 30 * K * s, y1 + uy * 30 * K * s); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; } }
  const da = ang - ref0;
  if (pr.arc > 0 && Math.abs(da) > .01) { const rr = r * 1.24, a0 = -Math.PI / 2 + ref0, a1 = a0 + da * pr.arc, rx = Math.sin(ref0), ry = -Math.cos(ref0);
    if (A.ref) { c.globalAlpha = .75 * pr.arc; c.strokeStyle = '#ffffff'; c.lineWidth = 3 * K; c.setLineDash([12 * K, 10 * K]); c.beginPath(); c.moveTo(x + rx * r, y + ry * r); c.lineTo(x + rx * r * 1.5, y + ry * r * 1.5); c.stroke(); c.setLineDash([]); }
    if (A.arc) { c.globalAlpha = pr.arc; c.strokeStyle = T.y; c.lineWidth = 5 * K; c.beginPath(); c.arc(x, y, rr, a0, a1, da < 0); c.stroke();
      const am = a0 + da * pr.arc * .5, lr = rr + 62 * K, lx = x + Math.cos(am) * lr, ly = y + Math.sin(am) * lr, txt = A.label ?? `${Math.abs(A.tilt).toFixed(Math.abs(A.tilt) % 1 ? 1 : 0)}°`;
      c.font = F(900, 40); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 7 * K; c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineJoin = 'round'; c.strokeText(txt, lx, ly); c.fillStyle = T.y; c.fillText(txt, lx, ly); c.textBaseline = 'alphabetic'; c.textAlign = 'left'; } }
  c.restore(); }
// per-pixel sphere lighting, cached per size / light angle / phase: `dark` = the night side and limb darkening as black alpha,
// `rim` = atmospheric scattering (the blue edge you see in real photos of Earth), gx/gy = where the sun glints off the ocean.
// light: angle in the picture (where the sun is); phase: how far the sun is behind the planet (0 = full, 1.57 = half lit, 2.4 = crescent)
const SHADE = {};
function shadeMasks(n, la, phase, atmo) {
  const key = `${n}|${la.toFixed(2)}|${phase.toFixed(2)}|${atmo}`; if (SHADE[key]) return SHADE[key];
  const sp = Math.sin(phase), Lx = Math.cos(la) * sp, Ly = Math.sin(la) * sp, Lz = Math.cos(phase);
  const D = mk(n, n), dx = D.getContext('2d'), dd = dx.createImageData(n, n); let R = null, rx = null, rd = null, ac = [0, 0, 0];
  if (atmo) { R = mk(n, n); rx = R.getContext('2d'); rd = rx.createImageData(n, n); const h = atmo.replace('#', ''); ac = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i + .5) / n * 2 - 1, v = (j + .5) / n * 2 - 1, q = u * u + v * v; if (q > 1) continue;
    const z = Math.sqrt(1 - q), d = u * Lx + v * Ly + z * Lz, lit = Math.min(1, Math.max(0, (d + .06) / .32)), lam = Math.max(0, d), sh = .04 + .96 * Math.min(1, lit * (.55 + .45 * Math.sqrt(lam)));
    const limb = .82 + .18 * Math.pow(z, .5), dark = 1 - sh * limb, o = (j * n + i) * 4; dd.data[o + 3] = Math.round(Math.min(.97, dark) * 255);
    if (rd) { const rim = Math.pow(1 - z, 2.6) * Math.min(1, Math.max(0, d + .25) * 1.6); rd.data[o] = ac[0]; rd.data[o + 1] = ac[1]; rd.data[o + 2] = ac[2]; rd.data[o + 3] = Math.round(Math.min(1, rim * 1.5) * 255); } }
  dx.putImageData(dd, 0, 0); if (rd) rx.putImageData(rd, 0, 0);
  const hx = Lx, hy = Ly, hz = Lz + 1, hl = Math.hypot(hx, hy, hz) || 1;   // half-vector between sun and camera: the glint point
  return (SHADE[key] = { dark: D, rim: R, gx: hx / hl, gy: hy / hl }); }
function ring(x, y, r, P, side) {
  c.save(); c.translate(x, y); c.rotate(-.35); c.scale(1, .28);
  c.beginPath(); if (side < 0) c.rect(-r * 3, -r * 3, r * 6, r * 3); else c.rect(-r * 3, 0, r * 6, r * 3); c.clip();
  if (REAL) {   // real ring structure: faint C ring, bright B ring, the dark Cassini division, the A ring with the Encke gap; the planet's shadow across them
    const g = c.createRadialGradient(0, 0, r * 1.2, 0, 0, r * 2.3), B = [[0, 'rgba(0,0,0,0)'], [.02, 'rgba(150,135,110,.25)'], [.2, 'rgba(170,150,120,.35)'], [.24, 'rgba(232,214,176,.9)'], [.5, 'rgba(240,224,188,.95)'],
      [.53, 'rgba(30,25,20,.15)'], [.6, 'rgba(30,25,20,.12)'], [.63, 'rgba(210,192,156,.8)'], [.86, 'rgba(200,182,146,.75)'], [.875, 'rgba(40,35,30,.2)'], [.89, 'rgba(196,178,142,.7)'], [.98, 'rgba(180,162,130,.5)'], [1, 'rgba(0,0,0,0)']];
    for (const [o, col] of B) g.addColorStop(o, col);
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 2.3, 0, TAU); c.arc(0, 0, r * 1.2, 0, TAU, true); c.fill('evenodd');
    if (side < 0) { const la = (P.light ?? -2.4) + .35, sx = -Math.cos(la), sy = -Math.sin(la) / .28, sg = Math.hypot(sx, sy) || 1;   // the planet's shadow falls on the far half of the rings, away from the sun
      c.save(); c.globalCompositeOperation = 'source-atop'; c.translate(sx / sg * r * .9, sy / sg * r * .9); c.fillStyle = 'rgba(0,0,0,.75)'; c.beginPath(); c.ellipse(0, 0, r * 1.05, r * 3.6, Math.atan2(sy, sx), 0, TAU); c.fill(); c.restore(); }
    c.restore(); return; }
  for (let i = 0; i < 7; i++) { c.strokeStyle = rgba(i % 2 ? P.pal[0] : P.pal[2], .55); c.lineWidth = r * (.05 + (i % 3) * .03); c.beginPath(); c.arc(0, 0, r * (1.35 + i * .12), 0, TAU); c.stroke(); }
  c.restore();
}
var E_planet;

// ───────── world elements ─────────
const E = {};
E.planet = (e, t) => E_planet(e, t);
E.sun = (e, t) => { const { x, y, r } = e;
  for (const [k, a] of [[10, .07], [5, .15], [2.4, .35]]) { const g = c.createRadialGradient(x, y, 0, x, y, r * k); g.addColorStop(0, `rgba(255,236,190,${a})`); g.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * k, 0, TAU); c.fill(); }
  if (e.surface) { c.save(); c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip(); const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, '#fff3c4'); g.addColorStop(.7, '#ffb347'); g.addColorStop(1, '#ff7a1a'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    for (let i = 0; i < 300; i++) { const a = hash(i) * TAU, d = Math.sqrt(hash(i * 3.3)) * r, s = r * .03 * (1 + hash(i * 7)); c.fillStyle = `rgba(255,${180 + 60 * Math.sin(t * 2 + i)},90,.35)`; c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, TAU); c.fill(); }
    c.restore(); } else { c.fillStyle = '#fff6df'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,230,180,.10)'; c.lineWidth = 3 * K;
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + t * .04; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r * 16, y + Math.sin(a) * r * 16); c.stroke(); } c.restore(); light(x, y, e.flare ?? 1); };
E.blackhole = (e, t) => { const { x, y, r } = e;
  const g = c.createRadialGradient(x, y, r, x, y, r * 4); g.addColorStop(0, 'rgba(255,170,80,.5)'); g.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 4, 0, TAU); c.fill();
  c.save(); c.translate(x, y); c.scale(1, .3); for (let i = 0; i < 40; i++) { const rr = r * (1.3 + i * .05); c.strokeStyle = `rgba(255,${150 + i * 2},${60 + i},${.25 - i * .005})`; c.lineWidth = r * .06; c.beginPath(); c.arc(0, 0, rr, t * .6 + i, t * .6 + i + 4.5); c.stroke(); } c.restore();
  c.strokeStyle = 'rgba(255,210,150,.85)'; c.lineWidth = r * .08; c.beginPath(); c.arc(x, y, r * 1.12, 0, TAU); c.stroke();
  c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.save(); c.beginPath(); c.rect(x - r * 4, y, r * 8, r * 4); c.clip(); c.translate(x, y); c.scale(1, .3); c.strokeStyle = 'rgba(255,200,120,.6)'; c.lineWidth = r * .25; c.beginPath(); c.arc(0, 0, r * 1.6, 0, Math.PI); c.stroke(); c.restore(); };
// particles: procedural weather in the world (moves with the camera). kind: acid (sulfuric rain streaks), ice (drifting
// glinting crystals), ember (glowing sparks that rise), dust (wind-blown grit). Deterministic: each particle's place is a
// function of its index and t, wrapped inside a w×h box around x,y (default: a bit bigger than the frame, so camera moves never show an edge).
const PKIND = {
  acid:  { n: 140, vx: -.18, vy: 1, sp: 900, len: 46, sz: [1.6, 3.2], col: '#d4ff3a', a: .55, add: false },
  ice:   { n: 90,  vx: .25, vy: .5, sp: 70, len: 0, sz: [2.5, 8], col: '#dff6ff', a: .8, add: true, wob: 26, glint: true },
  ember: { n: 70,  vx: .15, vy: -1, sp: 130, len: 0, sz: [2, 6], col: '#ff8a2a', a: .9, add: true, wob: 34, flick: true },
  dust:  { n: 220, vx: 1, vy: .08, sp: 260, len: 14, sz: [1.8, 5.5], col: '#d2ab80', a: .5, add: false, wob: 12 },
  glass: { n: 130, vx: 1, vy: .14, sp: 1500, len: 80, sz: [1.2, 2.6], col: '#d8f4ff', a: .8, add: true, glint: true },   // glass rain blown sideways
  snow:  { n: 160, vx: .2, vy: 1, sp: 120, len: 0, sz: [2, 5], col: '#f2f8ff', a: .85, add: false, wob: 30 } };
E.particles = (e, t) => { const P = Object.assign({}, PKIND[e.kind] || PKIND.dust), d = e.dur ?? 1e9;
  const al = (e.alpha ?? 1) * P.a * seg(t, 0, e.fade ?? .4) * (1 - seg(t, d - .4, d)); if (al <= 0) return;
  const bw = (e.w ?? DW * 1.5) * K, bh = (e.h ?? DH * 1.5) * K, x0 = e.x - bw / 2, y0 = e.y - bh / 2, n = Math.round((e.count ?? P.n) * (e.density ?? 1));
  const ang = e.dir != null ? e.dir : Math.atan2(P.vy, P.vx), sp = P.sp * (e.speed ?? 1) * K, ux = Math.cos(ang), uy = Math.sin(ang), sd = (e.seed ?? 1) * 17.3;
  const col = e.color || P.col, szK = (e.size ?? 1) * K;
  c.save(); if (P.add) c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  for (let i = 0; i < n; i++) { const h1 = hash(i * 1.37 + sd), h2 = hash(i * 2.71 + sd + 3), z = .45 + .85 * hash(i * 4.13 + sd + 7), ph = hash(i * 5.9 + sd) * TAU;
    const wob = (P.wob || 0) * K * z, wx = Math.sin(t * 1.3 + ph) * wob, wy = Math.cos(t * 1.1 + ph * 1.3) * wob * .5;
    let px = (h1 * bw + ux * sp * z * t + wx) % bw, py = (h2 * bh + uy * sp * z * t + wy) % bh; if (px < 0) px += bw; if (py < 0) py += bh;
    const X = x0 + px, Y = y0 + py, r = lerp(P.sz[0], P.sz[1], hash(i * 7.7 + sd)) * szK * z;
    let a = al * (.45 + .55 * z); if (P.flick) a *= .55 + .45 * Math.sin(t * 9 + ph * 3); if (a <= .01) continue;
    c.globalAlpha = clamp(a);
    if (P.len) { const L = P.len * K * z * (e.size ?? 1); c.strokeStyle = col; c.lineWidth = r; c.beginPath(); c.moveTo(X - ux * L, Y - uy * L); c.lineTo(X, Y); c.stroke(); }
    else if (P.add) { const g = c.createRadialGradient(X, Y, 0, X, Y, r * 2.6); g.addColorStop(0, col); g.addColorStop(.35, rgba(col.length === 7 ? col : '#ffffff', .5)); g.addColorStop(1, rgba(col.length === 7 ? col : '#ffffff', 0)); c.fillStyle = g; c.beginPath(); c.arc(X, Y, r * 2.6, 0, TAU); c.fill(); }
    else { c.fillStyle = col; c.beginPath(); c.arc(X, Y, r, 0, TAU); c.fill(); }
    if (P.glint) { const gl = Math.pow(Math.max(0, Math.sin(t * 2.4 + ph * 2)), 12); if (gl > .05) { c.globalAlpha = clamp(a * gl); c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1, r * .25);
      const q = r * 3.2; c.beginPath(); c.moveTo(X - q, Y); c.lineTo(X + q, Y); c.moveTo(X, Y - q); c.lineTo(X, Y + q); c.stroke(); } } }
  c.restore(); };
// astronaut v3 ("Zack D" look): chunky toy proportions, soft 3D shading with a rim light, a clear visor with a face
// that shows a mood (or the classic gold visor), poses, and an x-ray mode that shows the skeleton and glowing organs.
// s = height in px. o = { lamp, flip, pose: float|panic|wave|reach|tumble, mood: calm|shock|scared|happy|dead, face, xray (0-1), organ }
const XR = mk(8, 8), xc = XR.getContext('2d');
function astroPose(pose, t) {   // radians; 0 = limb hanging straight down, + swings toward the back (left)
  const s = Math.sin, P = {
    float:  { aN: -.55 + .22 * s(t * 1.1), aF: .5 + .2 * s(t * 1.3 + 1), lN: -.18 + .1 * s(t * 1.2 + 2), lF: .22 + .1 * s(t * 1.2) },
    panic:  { aN: -2.5 + .45 * s(t * 15), aF: 2.5 + .45 * s(t * 15 + 1.6), lN: -.45 + .35 * s(t * 12), lF: .45 + .35 * s(t * 12 + 2) },
    wave:   { aN: -2.6 + .35 * s(t * 8), aF: .45, lN: -.12, lF: .18 },
    reach:  { aN: -1.65 + .06 * s(t * 2), aF: .55, lN: -.25, lF: .3 },
    tumble: { aN: -1.2 + .5 * s(t * 4), aF: 1.3 + .5 * s(t * 4 + 1), lN: -.6 + .3 * s(t * 3), lF: .7 + .3 * s(t * 3 + 1) } };
  return P[pose] || P.float;
}
function drawAstro(g, k, t, o) {   // draws around (0,0) into context g; returns the pose so x-ray can reuse it
  const P = astroPose(o.pose, t), lit = (x0, y0, x1, y1, hi, lo) => { const q = g.createLinearGradient(x0 * k, y0 * k, x1 * k, y1 * k); q.addColorStop(0, hi); q.addColorStop(1, lo); return q; };
  const limb = (px, py, ang, len, wd, col, end) => { g.save(); g.translate(px * k, py * k); g.rotate(ang);
    g.fillStyle = lit(-wd / 2, 0, wd / 2, 0, '#ffffff', '#aab2c4'); g.beginPath(); g.roundRect(-wd / 2 * k, -wd / 2 * k, wd * k, (len + wd / 2) * k, wd / 2 * k); g.fill();
    g.fillStyle = 'rgba(80,90,110,.35)'; g.fillRect(-wd / 2 * k, len * .45 * k, wd * k, 2.2 * k);   // knee / elbow ring
    g.fillStyle = lit(-wd / 2, len, wd / 2, len + wd, end === 'boot' ? '#7d8698' : '#ff7a4a', end === 'boot' ? '#3d4454' : '#c23a1e');
    g.beginPath(); end === 'boot' ? g.roundRect(-wd * .62 * k, (len - 3) * k, wd * 1.5 * k, wd * .95 * k, 4 * k) : g.arc(0, (len + 1) * k, wd * .62 * k, 0, TAU); g.fill(); g.restore(); };
  if (o.lamp > 0) { g.save(); g.globalCompositeOperation = 'lighter'; const q = g.createLinearGradient(26 * k, -48 * k, 360 * k, -60 * k); q.addColorStop(0, `rgba(255,240,200,${.34 * o.lamp})`); q.addColorStop(1, 'rgba(255,240,200,0)');
    g.fillStyle = q; g.beginPath(); g.moveTo(26 * k, -50 * k); g.lineTo(380 * k, -150 * k); g.lineTo(380 * k, 40 * k); g.closePath(); g.fill(); g.restore(); }
  // backpack
  g.fillStyle = lit(-34, -30, -14, 14, '#e9edf4', '#8b94a8'); g.beginPath(); g.roundRect(-34 * k, -30 * k, 22 * k, 44 * k, 8 * k); g.fill();
  g.fillStyle = 'rgba(60,70,90,.45)'; g.fillRect(-30 * k, -22 * k, 13 * k, 3 * k); g.fillRect(-30 * k, -14 * k, 13 * k, 3 * k);
  limb(-11, -16, P.aF, 25, 11, null, 'glove'); limb(-7, 14, P.lF, 26, 13, null, 'boot');
  // torso
  g.fillStyle = lit(-18, -26, 18, 22, '#ffffff', '#a7afc1'); g.beginPath(); g.roundRect(-19 * k, -27 * k, 38 * k, 46 * k, 15 * k); g.fill();
  g.fillStyle = 'rgba(70,80,100,.25)'; g.fillRect(-19 * k, 9 * k, 38 * k, 4 * k);                                   // belt
  g.fillStyle = '#2b3242'; g.beginPath(); g.roundRect(-9 * k, -17 * k, 18 * k, 13 * k, 3 * k); g.fill();          // chest box
  for (const [cx, col] of [[-4, '#ff4d3a'], [1, '#ffd23c'], [6, '#45d0ff']]) { g.fillStyle = col; g.beginPath(); g.arc(cx * k, -10.5 * k, 2 * k, 0, TAU); g.fill(); }
  g.fillStyle = '#ff5a3c'; g.fillRect(10 * k, -24 * k, 6 * k, 4 * k);                                                // flag patch
  limb(7, 14, P.lN, 26, 13, null, 'boot'); limb(12, -16, P.aN, 25, 11, null, 'glove');
  // helmet: a shaded sphere with a rim light
  const hx = 2 * k, hy = -48 * k, hr = 25 * k;
  let q = g.createRadialGradient(hx - hr * .4, hy - hr * .45, hr * .1, hx, hy, hr); q.addColorStop(0, '#ffffff'); q.addColorStop(.7, '#dde3ee'); q.addColorStop(1, '#9099ad');
  g.fillStyle = q; g.beginPath(); g.arc(hx, hy, hr, 0, TAU); g.fill();
  g.fillStyle = lit(-14, -24, 14, -18, '#c9d0de', '#7e879b'); g.beginPath(); g.roundRect(-15 * k, -27 * k, 32 * k, 7 * k, 3 * k); g.fill();   // neck ring
  // visor
  const vx = 9 * k, vy = -48 * k, vrx = 16.5 * k, vry = 15 * k;
  g.save(); g.beginPath(); g.ellipse(vx, vy, vrx, vry, 0, 0, TAU); g.clip();
  if (o.face) {
    q = g.createRadialGradient(vx - 4 * k, vy - 6 * k, 2 * k, vx, vy, vrx * 1.1); q.addColorStop(0, '#ffd9bf'); q.addColorStop(1, '#d99a78'); g.fillStyle = q; g.fillRect(vx - vrx, vy - vry, vrx * 2, vry * 2);
    const m = o.mood || 'calm', ex = [vx - 5 * k, vx + 6.5 * k], ey = vy - 2 * k, big = m === 'shock' || m === 'scared', blink = m !== 'dead' && (t % 3.7) < .12;
    for (const x of ex) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, ey, (big ? 3.4 : 2.8) * k, (blink ? .4 : big ? 4.2 : 3.4) * k, 0, 0, TAU); g.fill();
      if (!blink && m !== 'dead') { g.fillStyle = '#1d2230'; g.beginPath(); g.arc(x + .9 * k, ey + .3 * k, (big ? 1.4 : 1.9) * k, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 1.4 * k, ey - .5 * k, .6 * k, 0, TAU); g.fill(); }
      if (m === 'dead') { g.strokeStyle = '#1d2230'; g.lineWidth = 1.2 * k; g.beginPath(); g.moveTo(x - 2 * k, ey - 2 * k); g.lineTo(x + 2 * k, ey + 2 * k); g.moveTo(x + 2 * k, ey - 2 * k); g.lineTo(x - 2 * k, ey + 2 * k); g.stroke(); } }
    g.strokeStyle = '#5a3424'; g.lineWidth = 1.4 * k; g.lineCap = 'round'; const br = m === 'shock' ? -3.5 : m === 'scared' ? -2.5 : m === 'happy' ? -1.5 : -1;
    g.beginPath(); g.moveTo(ex[0] - 3 * k, ey - 5 * k + (m === 'scared' ? -1 : 0) * k + br * k * .3); g.lineTo(ex[0] + 2.5 * k, ey - 5.5 * k + br * k * .6 + (m === 'scared' ? -1.5 : 0) * k);
    g.moveTo(ex[1] - 2.5 * k, ey - 5.5 * k + br * k * .6 + (m === 'scared' ? -1.5 : 0) * k); g.lineTo(ex[1] + 3 * k, ey - 5 * k + br * k * .3); g.stroke();
    g.fillStyle = '#6a2a22'; const my = vy + 7 * k;
    if (m === 'shock') { g.beginPath(); g.ellipse(vx + 1 * k, my, 2.6 * k, 3.4 * k, 0, 0, TAU); g.fill(); }
    else if (m === 'scared') { g.beginPath(); g.moveTo(vx - 3.5 * k, my); for (let i = 0; i <= 6; i++) g.lineTo(vx - 3.5 * k + i * 1.3 * k, my + (i % 2 ? -1 : 1) * .9 * k); g.stroke(); }
    else if (m === 'happy') { g.beginPath(); g.arc(vx + 1 * k, my - 1.5 * k, 3.5 * k, .2, Math.PI - .2); g.fill(); }
    else { g.beginPath(); g.moveTo(vx - 2 * k, my); g.quadraticCurveTo(vx + 1 * k, my + (m === 'dead' ? -1 : 1.2) * k, vx + 4 * k, my); g.stroke(); }
    g.fillStyle = 'rgba(120,190,255,.16)'; g.fillRect(vx - vrx, vy - vry, vrx * 2, vry * 2);   // glass tint
  } else { q = g.createLinearGradient(vx - vrx, vy - vry, vx + vrx, vy + vry); q.addColorStop(0, '#ffe08a'); q.addColorStop(.45, '#d18a2a'); q.addColorStop(1, '#4a2606'); g.fillStyle = q; g.fillRect(vx - vrx, vy - vry, vrx * 2, vry * 2); }
  q = g.createLinearGradient(vx, vy - vry, vx, vy + vry); q.addColorStop(0, 'rgba(255,255,255,.55)'); q.addColorStop(.4, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(vx - vrx, vy - vry, vrx * 2, vry * 2);
  g.restore();
  g.strokeStyle = '#6d7689'; g.lineWidth = 2.2 * k; g.beginPath(); g.ellipse(vx, vy, vrx, vry, 0, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(vx + 7 * k, vy - 8 * k, 2.2 * k, 4 * k, .5, 0, TAU); g.fill();       // specular
  g.fillStyle = '#fff6d6'; g.beginPath(); g.arc(hx + 18 * k, hy - 15 * k, 3.2 * k, 0, TAU); g.fill();                                   // lamp
  // rim light (cool, from behind) for the 3D look
  g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(120,200,255,.45)'; g.lineWidth = 2.5 * k; g.beginPath(); g.arc(hx, hy, hr - 1 * k, .2, 1.4); g.stroke();
  g.beginPath(); g.arc(hx, hy, hr - 1 * k, 3.6, 4.4); g.strokeStyle = 'rgba(255,190,130,.3)'; g.stroke(); g.restore();
  return P;
}
const RIG_TOON = { skull: [4, -51, 12], eyes: [[0, -48, 2], [9, -50, 2.4], [1, -50, 2.4]], spine: [-36, 5, 10], ribs: [1, -21, 13, 4.5], pelvis: [0, 12, 11, 5], lungs: [[-5, -12], [7, -12]], heart: [2, -7], brain: [4, -52],
  limbs: [[-11, -16, 'aF', 24], [-7, 14, 'lF', 25], [7, 14, 'lN', 25], [12, -16, 'aN', 24]] };
const RIG_REAL = { skull: [3, -57, 10], eyes: [[0, -55, 1.6], [7, -57, 2], [0.5, -57, 2]], spine: [-46, 5, 11], ribs: [2, -36, 14, 5], pelvis: [1, 8, 12, 5], lungs: [[-4, -30], [8, -30]], heart: [3, -25], brain: [3, -58],
  limbs: [[-9, -36, 'aF', 42], [-6, 8, 'lF', 50], [7, 8, 'lN', 50], [12, -36, 'aN', 42]] };
function drawSkeleton(g, k, t, P, organ, J = RIG_TOON) {   // x-ray insides, same pose as the suit (J: where the bones sit in this body)
  if (J !== RIG_TOON) return drawSkeletonRig(g, k, t, P, organ, J);
  const bone = 'rgba(235,250,255,.95)'; g.strokeStyle = bone; g.fillStyle = bone; g.lineCap = 'round'; g.shadowColor = '#7fe8ff'; g.shadowBlur = 8 * k;
  const glow = (x, y, r, col, on) => { const q = g.createRadialGradient(x * k, y * k, 0, x * k, y * k, r * k * (on ? 1.9 : 1.2)); q.addColorStop(0, rgba(col, on ? .95 : .45)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.beginPath(); g.arc(x * k, y * k, r * k * (on ? 1.9 : 1.2), 0, TAU); g.fill(); };
  const pulse = .5 + .5 * Math.sin(t * 7);
  glow(-5, -12, 8, '#ff8fa0', organ === 'lungs'); glow(7, -12, 8, '#ff8fa0', organ === 'lungs'); glow(2, -7, 4.5 + (organ === 'heart' ? pulse * 1.5 : 0), '#ff3b4a', organ === 'heart');
  glow(4, -52, 10, '#ffb0e0', organ === 'brain'); if (organ === 'blood') for (let i = 0; i < 6; i++) glow(-12 + i * 5, -20 + (i % 3) * 14, 4, '#ff3b4a', true);
  g.fillStyle = bone; g.lineWidth = 2.4 * k; g.beginPath(); g.arc(4 * k, -51 * k, 12 * k, 0, TAU); g.stroke();                       // skull
  g.beginPath(); g.ellipse(0, -48 * k, 2 * k, 2 * k, 0, 0, TAU); g.arc(9 * k, -50 * k, 2.4 * k, 0, TAU); g.arc(1 * k, -50 * k, 2.4 * k, 0, TAU); g.fill();
  for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(0, (-36 + i * 5) * k, 1.6 * k, 0, TAU); g.fill(); }                        // spine
  g.lineWidth = 1.8 * k; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(1 * k, (-21 + i * 4.5) * k, (13 - i) * k, 3 * k, 0, Math.PI * .05, Math.PI * .95); g.stroke(); }
  g.lineWidth = 2.4 * k; g.beginPath(); g.ellipse(0, 12 * k, 11 * k, 5 * k, 0, 0, TAU); g.stroke();                               // pelvis
  const bones = (px, py, a, len) => { g.save(); g.translate(px * k, py * k); g.rotate(a); g.lineWidth = 2.6 * k; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, len * .48 * k); g.moveTo(0, len * .52 * k); g.lineTo(0, len * k); g.stroke(); g.restore(); };
  bones(-11, -16, P.aF, 24); bones(-7, 14, P.lF, 25); bones(7, 14, P.lN, 25); bones(12, -16, P.aN, 24); g.shadowBlur = 0;
}
function drawSkeletonRig(g, k, t, P, organ, J) {
  const bone = 'rgba(235,250,255,.95)'; g.strokeStyle = bone; g.fillStyle = bone; g.lineCap = 'round'; g.shadowColor = '#7fe8ff'; g.shadowBlur = 8 * k;
  const glow = (x, y, r, col, on) => { const q = g.createRadialGradient(x * k, y * k, 0, x * k, y * k, r * k * (on ? 1.9 : 1.2)); q.addColorStop(0, rgba(col, on ? .95 : .45)); q.addColorStop(1, rgba(col, 0)); g.fillStyle = q; g.beginPath(); g.arc(x * k, y * k, r * k * (on ? 1.9 : 1.2), 0, TAU); g.fill(); };
  const pulse = .5 + .5 * Math.sin(t * 7);
  for (const [x, y] of J.lungs) glow(x, y, 8, '#ff8fa0', organ === 'lungs'); glow(J.heart[0], J.heart[1], 4.5 + (organ === 'heart' ? pulse * 1.5 : 0), '#ff3b4a', organ === 'heart');
  glow(J.brain[0], J.brain[1], 9, '#ffb0e0', organ === 'brain'); if (organ === 'blood') for (let i = 0; i < 6; i++) glow(-10 + i * 4.5, -40 + (i % 3) * 22, 4, '#ff3b4a', true);
  g.fillStyle = bone; g.lineWidth = 2.2 * k; g.beginPath(); g.arc(J.skull[0] * k, J.skull[1] * k, J.skull[2] * k, 0, TAU); g.stroke();
  g.beginPath(); for (const [x, y, r] of J.eyes) { g.moveTo((x + r) * k, y * k); g.arc(x * k, y * k, r * k, 0, TAU); } g.fill();
  const [s0, s1, n] = J.spine; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(0, (s0 + (s1 - s0) * i / (n - 1)) * k, 1.5 * k, 0, TAU); g.fill(); }
  g.lineWidth = 1.8 * k; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(J.ribs[0] * k, (J.ribs[1] + i * J.ribs[3]) * k, (J.ribs[2] - i) * k, 3 * k, 0, Math.PI * .05, Math.PI * .95); g.stroke(); }
  g.lineWidth = 2.4 * k; g.beginPath(); g.ellipse(J.pelvis[0] * k, J.pelvis[1] * k, J.pelvis[2] * k, J.pelvis[3] * k, 0, 0, TAU); g.stroke();
  const B = P.bend || {}, bones = (px, py, a, len, bend) => { g.save(); g.translate(px * k, py * k); g.rotate(a); g.lineWidth = 2.6 * k; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, len * .48 * k); g.stroke();
    g.translate(0, len * .5 * k); g.rotate(bend || 0); g.beginPath(); g.moveTo(0, len * .02 * k); g.lineTo(0, len * .5 * k); g.stroke(); g.restore(); };
  for (const [x, y, key, len] of J.limbs) bones(x, y, P[key], len, B[key]); g.shadowBlur = 0;
}
// realistic astronaut (style 'real'): a spacewalk suit in true proportions: soft white fabric with folds and shading, metal
// bearing rings, a life-support backpack, the chest control box, bending elbows and knees, gloves, boots, and a helmet with a
// gold reflective visor (it mirrors the sky and the planet's glow), helmet lights and a camera. Same poses and x-ray as the cartoon.
function bendsFor(pose, t) { const s = Math.sin;
  return { float: { aN: -.55 + .12 * s(t * 1.2), aF: -.45, lN: .35 + .08 * s(t * 1.1), lF: .5 }, panic: { aN: -.3 + .4 * s(t * 13), aF: -.3 + .4 * s(t * 13 + 1.5), lN: .5 + .3 * s(t * 11), lF: .7 + .3 * s(t * 11 + 2) },
    wave: { aN: -1.2 + .25 * s(t * 8), aF: -.4, lN: .3, lF: .45 }, reach: { aN: -.15, aF: -.5, lN: .3, lF: .45 }, tumble: { aN: -.9, aF: -.8, lN: .9, lF: 1.1 } }[pose] || { aN: -.5, aF: -.45, lN: .35, lF: .5 }; }
function drawAstroReal(g, k, t, o) {
  const P = { ...astroPose(o.pose, t) }; P.bend = bendsFor(o.pose, t);
  const W_ = '#f2f0eb', M_ = '#cfccc5', D_ = '#8a8781';
  const fab = (x0, x1, y = 0) => { const q = g.createLinearGradient(x0 * k, y, x1 * k, y); q.addColorStop(0, W_); q.addColorStop(.55, M_); q.addColorStop(1, D_); return q; };
  const folds = (x, y0, y1, n) => { n = Math.max(1, n - 1); g.strokeStyle = 'rgba(90,88,84,.2)'; g.lineWidth = .7 * k; for (let i = 1; i <= n; i++) { const yy = y0 + (y1 - y0) * i / (n + 1); g.beginPath(); g.moveTo(-x * k, yy * k); g.quadraticCurveTo(0, (yy + 1.6) * k, x * k, yy * k); g.stroke(); } };
  const ringM = (x, y, w, h) => { const q = g.createLinearGradient(x * k, 0, (x + w) * k, 0); q.addColorStop(0, '#d9dde3'); q.addColorStop(.5, '#8e959f'); q.addColorStop(1, '#5d636c'); g.fillStyle = q; g.beginPath(); g.roundRect(x * k, y * k, w * k, h * k, 1.5 * k); g.fill(); };
  const limb = (px, py, ang, len, wd, bend, end) => { g.save(); g.translate(px * k, py * k); g.rotate(ang);
    const a = len * .5;   // upper segment
    if (end === 'glove') ringM(-wd * .62, -2.5, wd * 1.24, 4);
    g.fillStyle = fab(-wd / 2, wd / 2); g.beginPath(); g.roundRect(-wd / 2 * k, -1 * k, wd * k, (a + 2) * k, wd * .45 * k); g.fill(); g.save(); folds(wd / 2 - .5, 2, a - 1, 2); g.restore();
    g.translate(0, a * k); g.rotate(bend || 0);
    g.fillStyle = 'rgba(60,58,54,.35)'; g.beginPath(); g.ellipse(0, 0, wd * .5 * k, wd * .28 * k, 0, 0, TAU); g.fill();   // joint crease
    const w2 = wd * .92; g.fillStyle = fab(-w2 / 2, w2 / 2); g.beginPath(); g.roundRect(-w2 / 2 * k, -1.5 * k, w2 * k, (len - a + 1.5) * k, w2 * .45 * k); g.fill(); g.save(); folds(w2 / 2 - .5, 2, len - a - 2, 2); g.restore();
    if (end === 'glove') { ringM(-w2 * .6, len - a - 2, w2 * 1.2, 3.5); const q = g.createLinearGradient(-w2 * .6 * k, 0, w2 * .6 * k, 0); q.addColorStop(0, '#e9e6df'); q.addColorStop(1, '#8d8a83'); g.fillStyle = q;
      g.beginPath(); g.ellipse(0, (len - a + 4) * k, w2 * .62 * k, w2 * .8 * k, 0, 0, TAU); g.fill(); g.fillStyle = '#4b4f57'; g.beginPath(); g.ellipse(-.5 * k, (len - a + 8) * k, w2 * .45 * k, w2 * .3 * k, 0, 0, Math.PI); g.fill(); }
    else { const q = g.createLinearGradient(0, (len - a - 2) * k, 0, (len - a + 7) * k); q.addColorStop(0, '#f4f2ee'); q.addColorStop(1, '#9c9992'); g.fillStyle = q;
      g.beginPath(); g.roundRect(-w2 * .65 * k, (len - a - 3) * k, w2 * 1.55 * k, 9 * k, 3.5 * k); g.fill(); g.fillStyle = '#55595f'; g.fillRect(-w2 * .65 * k, (len - a + 4.5) * k, w2 * 1.55 * k, 1.8 * k); }
    g.restore(); };
  // headlamp: a soft warm beam, not a solid wedge
  // (the lamp beam is drawn by astroWith: in vacuum a beam is invisible, so only the lamps glare unless the shot has air)
  // life-support backpack (PLSS)
  let q = g.createLinearGradient(-32 * k, 0, -14 * k, 0); q.addColorStop(0, '#d8d5ce'); q.addColorStop(1, '#a29f98'); g.fillStyle = q; g.beginPath(); g.roundRect(-33 * k, -48 * k, 20 * k, 52 * k, 4 * k); g.fill();
  g.strokeStyle = 'rgba(70,68,64,.45)'; g.lineWidth = 1 * k; for (const yy of [-40, -24, -8]) { g.beginPath(); g.moveTo(-31 * k, yy * k); g.lineTo(-16 * k, yy * k); g.stroke(); }
  limb(-9, -36, P.aF, 42, 10.5, P.bend.aF, 'glove'); limb(-6, 8, P.lF, 50, 12.5, P.bend.lF, 'boot');
  // torso: hard upper torso, soft lower torso with a waist bearing
  q = g.createLinearGradient(-20 * k, 0, 22 * k, 0); q.addColorStop(0, W_); q.addColorStop(.6, M_); q.addColorStop(1, D_); g.fillStyle = q;
  g.beginPath(); g.moveTo(-17 * k, -44 * k); g.quadraticCurveTo(2 * k, -49 * k, 21 * k, -44 * k); g.lineTo(18 * k, -8 * k); g.quadraticCurveTo(2 * k, -4 * k, -14 * k, -8 * k); g.closePath(); g.fill();
  g.fillStyle = fab(-14, 16); g.beginPath(); g.roundRect(-14 * k, -10 * k, 30 * k, 22 * k, 6 * k); g.fill(); g.save(); folds(14, -8, 10, 3); g.restore();
  ringM(-15, -11, 32, 3);                                                                                      // waist bearing
  q = g.createLinearGradient(0, -34 * k, 0, -20 * k); q.addColorStop(0, '#6f747c'); q.addColorStop(1, '#3d4148'); g.fillStyle = q; g.beginPath(); g.roundRect(-6 * k, -35 * k, 20 * k, 13 * k, 2 * k); g.fill();   // chest control box
  for (const [cx, col] of [[-2, '#c8ccd2'], [3, '#c8ccd2'], [8, '#d64a3a']]) { g.fillStyle = col; g.beginPath(); g.arc(cx * k, -30 * k, 1.5 * k, 0, TAU); g.fill(); }
  g.fillStyle = '#9fb3c8'; g.fillRect(-4 * k, -26 * k, 14 * k, 2.5 * k);
  g.fillStyle = '#b8322c'; g.fillRect(14 * k, -42 * k, 6 * k, 4 * k); g.fillStyle = '#f4f2ee'; g.fillRect(14 * k, -41 * k, 6 * k, .8 * k); g.fillStyle = '#2b3b6b'; g.fillRect(14 * k, -42 * k, 2.6 * k, 2 * k);   // flag patch
  limb(7, 8, P.lN, 50, 12.5, P.bend.lN, 'boot'); limb(12, -36, P.aN, 42, 10.5, P.bend.aN, 'glove');
  // helmet
  const hx = 2 * k, hy = -57 * k, hr = 15 * k;
  ringM(-10, -47, 24, 4);                                                                                       // neck ring
  q = g.createRadialGradient(hx - hr * .45, hy - hr * .5, hr * .1, hx, hy, hr * 1.05); q.addColorStop(0, '#ffffff'); q.addColorStop(.65, '#dcd9d2'); q.addColorStop(1, '#8c8983'); g.fillStyle = q; g.beginPath(); g.arc(hx, hy, hr, 0, TAU); g.fill();
  // gold visor: mirrors a dark sky, a bright horizon/planet band, and the sun
  const vx = 6 * k, vy = -57 * k, vrx = 11 * k, vry = 10.5 * k;
  g.save(); g.beginPath(); g.ellipse(vx, vy, vrx, vry, 0, 0, TAU); g.clip();
  q = g.createLinearGradient(vx, vy - vry, vx, vy + vry); q.addColorStop(0, '#3a2408'); q.addColorStop(.38, '#a8721e'); q.addColorStop(.5, '#ffd980'); q.addColorStop(.62, '#b07a22'); q.addColorStop(1, '#2a1806');
  g.fillStyle = q; g.fillRect(vx - vrx, vy - vry, vrx * 2, vry * 2);
  g.strokeStyle = 'rgba(255,240,200,.55)'; g.lineWidth = 1.2 * k; g.beginPath(); g.ellipse(vx + 1 * k, vy + 2 * k, vrx * .95, vry * .45, -.15, Math.PI * 1.1, Math.PI * 1.9); g.stroke();   // curved horizon reflection
  const sg = g.createRadialGradient(vx - 4 * k, vy - 4 * k, 0, vx - 4 * k, vy - 4 * k, 6 * k); sg.addColorStop(0, 'rgba(255,255,245,.95)'); sg.addColorStop(1, 'rgba(255,255,245,0)'); g.fillStyle = sg; g.fillRect(vx - vrx, vy - vry, vrx * 2, vry * 2);
  if (o.mood === 'dead') { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = .8 * k; g.beginPath(); g.moveTo(vx + 2 * k, vy - 2 * k); g.lineTo(vx + 7 * k, vy - 8 * k); g.moveTo(vx + 2 * k, vy - 2 * k); g.lineTo(vx - 5 * k, vy + 3 * k); g.moveTo(vx + 2 * k, vy - 2 * k); g.lineTo(vx + 8 * k, vy + 5 * k); g.stroke(); }   // cracked visor
  g.restore();
  g.strokeStyle = '#7f7c76'; g.lineWidth = 1.6 * k; g.beginPath(); g.ellipse(vx, vy, vrx, vry, 0, 0, TAU); g.stroke();
  for (const [lx, ly] of [[-6, -68], [12, -68]]) { g.fillStyle = '#5d6168'; g.beginPath(); g.roundRect((lx - 2.5) * k, (ly - 1.6) * k, 5 * k, 3.2 * k, 1 * k); g.fill(); g.fillStyle = '#fff6d6'; g.beginPath(); g.arc((lx + 1.5) * k, ly * k, 1.1 * k, 0, TAU); g.fill(); }   // helmet lights + camera
  g.save(); g.globalCompositeOperation = 'screen'; g.strokeStyle = 'rgba(140,200,255,.35)'; g.lineWidth = 1.6 * k; g.beginPath(); g.arc(hx, hy, hr - .5 * k, 3.5, 4.6); g.stroke(); g.restore();   // cool rim light
  return P;
}
function astro(x, y, s, rot, t, lamp = 1, flip = false, o = {}) {
  if (REAL && o.style !== 'cartoon') return astroWith(drawAstroReal, RIG_REAL, x, y, s, rot, t, lamp, flip, o);
  return astroWith(drawAstro, RIG_TOON, x, y, s, rot, t, lamp, flip, o); }
const AB = mk(8, 8), abx = AB.getContext('2d');
function astroWith(drawFn, J, x, y, s, rot, t, lamp = 1, flip = false, o = {}) {
  const k = s / 100, xr = clamp(o.xray ?? 0); o = { lamp, face: true, ...o };
  if (drawFn === drawAstroReal) {   // photoreal pass: one light (the sun, from o.light like the planets) shades the whole suit
    const R = Math.ceil(s * 1.9); if (AB.width !== R * 2) AB.width = AB.height = R * 2;
    abx.setTransform(1, 0, 0, 1, 0, 0); abx.clearRect(0, 0, R * 2, R * 2); abx.translate(R, R * 1.05); const P = drawFn(abx, k, t, { ...o, lamp: 0 });
    const la = (o.light ?? -2.4) - rot * (flip ? -1 : 1), fx = flip ? -1 : 1, dx = Math.cos(la) * fx, dy = Math.sin(la);
    abx.setTransform(1, 0, 0, 1, 0, 0); abx.globalCompositeOperation = 'source-atop';
    let g = abx.createLinearGradient(R + dx * R * .45, R + dy * R * .45, R - dx * R * .45, R - dy * R * .45); g.addColorStop(0, 'rgba(255,244,225,.16)'); g.addColorStop(.45, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(8,10,22,.58)');
    abx.fillStyle = g; abx.fillRect(0, 0, R * 2, R * 2);
    g = abx.createLinearGradient(R - dx * R * .5, R - dy * R * .5, R - dx * R * .3, R - dy * R * .3); g.addColorStop(0, 'rgba(120,180,255,.28)'); g.addColorStop(1, 'rgba(120,180,255,0)');   // cool bounce light from space / the planet on the shadow edge
    abx.fillStyle = g; abx.fillRect(0, 0, R * 2, R * 2); abx.globalCompositeOperation = 'source-over';
    if (xr > 0) { abx.globalCompositeOperation = 'source-atop'; abx.fillStyle = `rgba(40,170,210,${.78 * xr})`; abx.fillRect(0, 0, R * 2, R * 2); abx.globalCompositeOperation = 'source-over'; }
    c.save(); c.translate(x, y); c.rotate(rot); if (flip) c.scale(-1, 1); c.globalAlpha = 1 - .45 * xr; c.drawImage(AB, -R, -R * 1.05); c.globalAlpha = 1;
    if (xr > 0) { c.globalAlpha = xr; drawSkeleton(c, k, t, P, o.organ, J); c.globalAlpha = 1; }
    if (o.lamp > 0 && xr < .5) { c.globalCompositeOperation = 'lighter';   // lamp glare (and a beam only where there is air to light up)
      for (const [lx, ly] of [[-4.5, -68], [13.5, -68]]) { const q = c.createRadialGradient(lx * k, ly * k, 0, lx * k, ly * k, 9 * k); q.addColorStop(0, `rgba(255,246,220,${.9 * o.lamp})`); q.addColorStop(1, 'rgba(255,246,220,0)'); c.fillStyle = q; c.fillRect((lx - 9) * k, (ly - 9) * k, 18 * k, 18 * k); }
      if (o.air) { const q = c.createLinearGradient(14 * k, -66 * k, 300 * k, -80 * k); q.addColorStop(0, `rgba(255,236,200,${.16 * o.lamp})`); q.addColorStop(1, 'rgba(255,236,200,0)'); c.fillStyle = q; c.beginPath(); c.moveTo(14 * k, -68 * k); c.lineTo(320 * k, -150 * k); c.lineTo(320 * k, 20 * k); c.closePath(); c.fill(); } }
    c.restore(); return; }
  if (xr <= 0) { c.save(); c.translate(x, y); c.rotate(rot); if (flip) c.scale(-1, 1); drawFn(c, k, t, o); c.restore(); return; }
  const R = Math.ceil(s * 1.9); if (XR.width !== R * 2) { XR.width = XR.height = R * 2; }
  xc.setTransform(1, 0, 0, 1, 0, 0); xc.clearRect(0, 0, R * 2, R * 2); xc.translate(R, R * 1.05); const P = drawFn(xc, k, t, { ...o, lamp: 0 });
  xc.globalCompositeOperation = 'source-atop'; xc.fillStyle = `rgba(40,170,210,${.78 * xr})`; xc.fillRect(-R, -R, R * 2, R * 2); xc.globalCompositeOperation = 'source-over';
  c.save(); c.translate(x, y); c.rotate(rot); if (flip) c.scale(-1, 1); c.globalAlpha = 1 - .45 * xr; c.drawImage(XR, -R, -R * 1.05); c.globalAlpha = xr; drawSkeleton(c, k, t, P, o.organ, J); c.restore();
}
E.astronaut = (e, t) => { const xr = e.xray === true ? 1 : typeof e.xray === 'number' ? e.xray : e.xrayAt != null ? eo(seg(t, e.xrayAt, e.xrayAt + .5)) * (e.xrayOut != null ? 1 - seg(t, e.xrayOut, e.xrayOut + .4) : 1) : 0;
  const pose = e.pose || 'float', wob = pose === 'panic' ? 3 : 1;
  astro(e.x + (e.vx || 0) * t + Math.sin(t * .8) * 6 * K * wob, e.y + (e.vy || 0) * t + Math.sin(t * 1.1) * 5 * K * wob, e.s * K, (e.rot || 0) + (e.spin || 0) * t + .08 * Math.sin(t * .7),
    t, e.lamp ?? .5, e.flip, { pose, mood: e.mood, face: e.face ?? true, xray: xr, organ: e.organ, style: e.style, light: e.light, air: e.air }); };
// cloud decks rushing upward (a descent), with optional acid rain and lightning
const E_descentToon = (e, t) => {
  const v = e.speed || 600, g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, e.sky[0]); g.addColorStop(1, e.sky[1]); c.fillStyle = g; c.fillRect(-W, -H, W * 3, H * 3);
  const bolt = (e.bolts || []).find(b => t >= b && t < b + .35);
  if (bolt != null) { const k = 1 - (t - bolt) / .35; c.fillStyle = `rgba(255,250,230,${.55 * k})`; c.fillRect(-W, -H, W * 3, H * 3);
    const R = rng(bolt * 13); let px = W * (.3 + R() * .4), py = -50; c.strokeStyle = `rgba(255,255,240,${k})`; c.lineWidth = 6 * K; c.shadowColor = '#fff6c0'; c.shadowBlur = 30 * K; c.beginPath(); c.moveTo(px, py);
    while (py < H * .8) { px += (R() - .5) * 140 * K; py += 60 * K + R() * 70 * K; c.lineTo(px, py); } c.stroke(); c.shadowBlur = 0; }
  e.cols.forEach((col, i) => { const par = .35 + i * .35, step = 260 * K * (1 + i * .5), off = (t * v * K * par) % (step * 3);
    for (let b = -1; b < 7; b++) { const by = H + step * 1.5 - b * step * 1.5 - off * 1.5; if (by < -step * 1.5 || by > H + step * 2) continue;
      c.fillStyle = col; c.globalAlpha = e.alpha ?? .92; c.beginPath();
      for (let k = -2; k < 13; k++) { const cx = k * 210 * K + hash(b * 9 + i + k) * 120 * K, rr = (90 + hash(k * 3 + b + i * 5) * 120) * K * (1 + i * .3); c.moveTo(cx + rr, by); c.arc(cx, by, rr, 0, TAU); }
      c.fill(); c.fillRect(-W, by, W * 3, step * .3); } });
  c.globalAlpha = 1;
  if (e.rain) { c.strokeStyle = rgba(e.rain, .5); c.lineWidth = 2 * K; const R = rng(9);
    for (let i = 0; i < 110; i++) { const x = R() * W, y = ((R() * H - t * 1500 * K) % H + H) % H; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 7 * K, y + 44 * K); c.stroke(); } }
};
// a planet's ground: layered ridges, heat shimmer; kind venus | mars | moon
const GROUND = { venus: ['#5a2a0e', '#c86a1e', '#f2a248', '#a24e18', '#7a3410', '#4a1d08'], mars: ['#3a1a10', '#b5653a', '#e0a070', '#9a4a26', '#73331a', '#45200f'], moon: ['#000000', '#05060c', '#0a0c16', '#6e6e6a', '#4f4f4c', '#2c2c2a'] };
const E_surfaceToon = (e, t) => {
  const G = e.cols || GROUND[e.kind || 'venus']; const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, G[0]); g.addColorStop(.55, G[1]); g.addColorStop(1, G[2]); c.fillStyle = g; c.fillRect(-W, -H, W * 3, H * 3);
  if (e.kind === 'moon') space(t, { px: 0, py: 0 }, { stars: .8 });
  const ridge = (yb, amp, col, seed, f) => { c.fillStyle = col; c.beginPath(); c.moveTo(-W, H * 2);
    for (let x = -W; x <= W * 2; x += 10 * K) { const n = Math.sin(x * f / K + seed) * .5 + Math.sin(x * f * 2.7 / K + seed * 2) * .3 + Math.sin(x * f * 6.1 / K + seed) * .12; c.lineTo(x, yb + n * amp + Math.sin(t * 7 + x * .012) * (e.heat ?? 0) * K); }
    c.lineTo(W * 2, H * 2); c.closePath(); c.fill(); };
  if (e.volcano) { c.fillStyle = G[3]; c.beginPath(); const vx = e.volcano * W; c.moveTo(vx - 520 * K, H * .66); c.lineTo(vx - 70 * K, H * .3); c.lineTo(vx + 60 * K, H * .3); c.lineTo(vx + 560 * K, H * .66); c.fill();
    const gl = c.createRadialGradient(vx, H * .29, 0, vx, H * .29, 160 * K); gl.addColorStop(0, `rgba(255,150,60,${.55 + .15 * Math.sin(t * 3)})`); gl.addColorStop(1, 'rgba(255,90,30,0)'); c.fillStyle = gl; c.fillRect(vx - 200 * K, H * .1, 400 * K, 400 * K); }
  ridge(H * .62, 70 * K, G[3], 1, .004); ridge(H * .73, 60 * K, G[4], 3, .006); ridge(H * .85, 40 * K, G[5], 5, .009);
  if (e.kind !== 'moon') { c.fillStyle = 'rgba(255,190,110,.16)'; c.fillRect(-W, H * .5, W * 3, H * .12); }
  if (e.rocks) { const R = rng(4); c.fillStyle = G[5]; for (let i = 0; i < 26; i++) { const rx = R() * W, ry = H * (.9 + R() * .08), rw = (20 + R() * 70) * K; c.beginPath(); c.ellipse(rx, ry, rw, rw * .35, 0, Math.PI, TAU); c.fill(); } }
};
// ── realistic ground and clouds (REAL look): shaded noise terrain with aerial haze, and lit cloud decks. Built once, cached.
const vnh = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const vnoise = (x, y, px = 0, py = 0) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const w = (a, b) => vnh(px ? ((a % px) + px) % px : a, py ? ((b % py) + py) % py : b);
  const a = w(xi, yi), b = w(xi + 1, yi), cc = w(xi, yi + 1), d = w(xi + 1, yi + 1); return a + (b - a) * u + (cc - a) * v + (a - b - cc + d) * u * v; };
const fbm = (x, y, oct = 5, px = 0, py = 0) => { let s = 0, a = .5, n = 0; for (let o = 0; o < oct; o++) { s += a * vnoise(x, y, px, py); n += a; a *= .5; x *= 2; y *= 2; px *= 2; py *= 2; } return s / n; };
const hex3 = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const RPAL = {
  venus: { sky: ['#4a2408', '#e09a4a'], lit: '#c9803a', dark: '#2e1406', haze: '#dc9550', sun: null, glow: 'rgba(255,190,110,.18)' },
  mars: { sky: ['#8a6a58', '#e2bc98'], lit: '#c27a4c', dark: '#3c1a0e', haze: '#d8aa86', sun: [.78, .2], glow: 'rgba(255,240,220,.12)' },
  moon: { sky: ['#000000', '#05060a'], lit: '#b4b2ac', dark: '#0e0e0e', haze: '#000000', sun: null, glow: null, airless: true },
  mercury: { sky: ['#000000', '#06070b'], lit: '#a89c8c', dark: '#120f0c', haze: '#000000', sun: [.8, .13], glow: null, airless: true, sunK: 1.3 },
  io: { sky: ['#000000', '#0a0804'], lit: '#e0c45a', dark: '#3a2a08', haze: '#000000', sun: [.2, .16], glow: null, airless: true },
  europa: { sky: ['#000000', '#04060c'], lit: '#e6eef4', dark: '#2a3440', haze: '#000000', sun: [.82, .18], glow: null, airless: true },
  titan: { sky: ['#3a2a10', '#b0782e'], lit: '#8a5a26', dark: '#24160a', haze: '#c08640', sun: null, glow: 'rgba(230,160,80,.16)' } };
const RT = {};
function realTerrain(e) {
  const kind = e.kind || 'venus', key = [kind, e.seed || 1, e.volcano || 0, !!e.rocks, W, H].join('|'); if (RT[key]) return RT[key];
  const P = RPAL[kind] || RPAL.venus, sc = .5, TW = Math.ceil(W * 1.4 * sc), TH = Math.ceil(H * sc), seed = (e.seed || 1) * 7.31;
  const LIT = hex3(P.lit), DARK = hex3(P.dark), HAZE = hex3(P.haze), moon = !!P.airless;
  const defs = [{ base: .5, amp: .1, f: 2.2, haze: moon ? 0 : .72 }, { base: .6, amp: .065, f: 3.6, haze: moon ? 0 : .42 }, { base: .73, amp: .035, f: 6.5, haze: moon ? 0 : .1, near: true }];
  const out = { TW, TH, sc, P, layers: [] };
  defs.forEach((L, li) => {
    const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH; const g = cv.getContext('2d'), img = g.createImageData(TW, TH), D = img.data;
    const ridge = new Float32Array(TW);
    for (let x = 0; x < TW; x++) { const X = x / TW; const n = fbm(X * L.f * 1.6 + seed + li * 17, li * 5.3, 5); let r = L.base - L.amp * (n - .35) * 2.2;
      if (e.volcano && li === 1) { const cx = (e.volcano * W + .2 * W) / (1.4 * W), q = Math.abs(X - cx) / .26, cone = q < 1 ? Math.pow(1 - q, 1.8) : 0; r = Math.min(r, L.base + .01 - .17 * Math.min(cone, .94) / .94); }
      ridge[x] = r; }
    out.layers.push({ cv, ridge });
    let rmin = 1; for (let x = 0; x < TW; x++) rmin = Math.min(rmin, ridge[x]); const hf = new Float32Array(TW * TH);
    for (let y = 0; y < TH; y++) { const Y = y / TH; for (let x = 0; x < TW; x++) { const d = Y - ridge[x]; if (d < -.002) continue; const per = 1 + d * 9;
      const z = 1 / (Math.max(0, Y - rmin) + .03); hf[y * TW + x] = fbm((x / TW - .5) * z * 1.1 + seed + li * 7, z * .9 + li * 3.1, 5) * (.6 + .4 * Math.min(1, d * 5)); } }
    const lx = -.7, ly = -.55, gain = moon ? 9 : 6;
    for (let y = 1; y < TH - 1; y++) { const Y = y / TH; for (let x = 1; x < TW - 1; x++) { const d = Y - ridge[x]; if (d < -.002) continue; const i = y * TW + x;
      const dx = hf[i + 1] - hf[i - 1], dy = hf[i + TW] - hf[i - TW]; let sh = .55 + (-dx * lx - dy * ly) * gain + (hf[i] - .5) * .5;
      sh += .25 * Math.max(0, 1 - d / .005); if (moon) sh = sh > .5 ? .5 + (sh - .5) * 1.2 : sh * .75;
      if (L.near) sh *= 1 - .35 * Math.min(1, (Y - .8) / .2 > 0 ? (Y - .8) / .2 : 0);
      sh = Math.max(0, Math.min(1.25, sh)); const hz = L.haze * (1 - .55 * Math.min(1, d * 7)), a = Math.max(0, Math.min(1, (d + .002) * TH)), o = i * 4;
      for (let k = 0; k < 3; k++) { const col = DARK[k] + (LIT[k] - DARK[k]) * sh; D[o + k] = col + (HAZE[k] - col) * hz; } D[o + 3] = 255 * a; } }
    g.putImageData(img, 0, 0);
    if (L.near && e.rocks) { const R = rng(4 + (e.seed || 0)); for (let i = 0; i < 46; i++) { const ry = TH * (.8 + R() * .19), rs = (6 + R() * 26) * (ry / TH - .7) * 4.5 * sc * K, rx = R() * TW;
      g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(rx + rs * .5, ry + rs * .15, rs * 1.3, rs * .35, 0, 0, TAU); g.fill();
      const rg = g.createRadialGradient(rx - rs * .4, ry - rs * .5, rs * .1, rx, ry - rs * .2, rs * 1.2); rg.addColorStop(0, P.lit); rg.addColorStop(1, P.dark); g.fillStyle = rg; g.beginPath(); const nv = 7; for (let k = 0; k <= nv; k++) { const an = Math.PI + Math.PI * k / nv, rr = rs * (.7 + R() * .45); g.lineTo(rx + Math.cos(an) * rr * 1.1, ry + Math.sin(an) * rr * (.45 + R() * .3)); } g.closePath(); g.fill(); } }
    if (moon && li > 0) { const R = rng(11 + li); for (let i = 0; i < 18 * li; i++) { const x = R() * TW, rr = Math.floor(ridge[Math.min(TW - 1, Math.floor(x))] * TH), y = rr + R() * (TH - rr), w = (4 + R() * 30) * (y / TH) * 2 * sc * K, h = w * .3 * (y / TH);
      g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(230,230,225,.35)'; g.lineWidth = Math.max(1, h * .25); g.beginPath(); g.ellipse(x, y + h * .15, w, h, 0, .1 * Math.PI, .9 * Math.PI); g.stroke(); } }
  });
  return (RT[key] = out);
}
const E_surfaceReal = (e, t) => {
  const T = realTerrain(e), P = T.P, g = c.createLinearGradient(0, 0, 0, H * .62); g.addColorStop(0, P.sky[0]); g.addColorStop(1, P.sky[1]); c.fillStyle = g; c.fillRect(-W, -H, W * 3, H * 3);
  if (P.airless) { const Rn = rng(31); for (let i = 0; i < 420; i++) { const x = (Rn() * 1.4 - .2) * W, y = (Rn() * 1.7 - 1) * H, r = (.5 + Rn() * 1.4) * K; c.fillStyle = `rgba(235,240,255,${(.25 + .6 * Rn()) * (.8 + .2 * Math.sin(t * 2 + i))})`; c.fillRect(x, y, r, r); } }
  if (P.sun) { const [sx, sy] = P.sun, sg = c.createRadialGradient(sx * W, sy * H, 0, sx * W, sy * H, 260 * K); sg.addColorStop(0, 'rgba(255,250,235,.9)'); sg.addColorStop(.06, 'rgba(255,240,220,.5)'); sg.addColorStop(1, 'rgba(255,230,200,0)'); c.fillStyle = sg; c.fillRect(-W, -H, W * 3, H * 3); if (P.airless) { c.fillStyle = '#fffdf6'; c.beginPath(); c.arc(sx * W, sy * H, 34 * K * (P.sunK || 1), 0, TAU); c.fill(); } light(sx * W, sy * H, .7 * (P.sunK || 1)); }
  const heat = e.heat ?? 0, drift = e.drift ?? 6; c.fillStyle = P.dark; c.fillRect(-W, H * .97, W * 3, H * 2);   // ground below the frame edge, for camera sway
  T.layers.forEach((L, li) => { const off = -.2 * W - t * drift * K * (li + 1) * .5, sw = T.TW / T.sc;
    if (e.volcano && li === 1) { const vx = e.volcano * W, cx = Math.floor((vx + .2 * W) * T.sc), top = T.layers[1].ridge[Math.min(T.TW - 1, Math.max(0, cx))] * H;
      const gl = c.createRadialGradient(vx + off + .2 * W, top, 0, vx + off + .2 * W, top, 220 * K); gl.addColorStop(0, `rgba(255,150,60,${.5 + .15 * Math.sin(t * 3)})`); gl.addColorStop(1, 'rgba(255,90,30,0)'); c.fillStyle = gl; c.fillRect(vx + off + .2 * W - 300 * K, top - 300 * K, 600 * K, 500 * K); light(vx + off + .2 * W, top, .45 + .1 * Math.sin(t * 3), [255, 140, 60], false);
      for (let k = 0; k < 7; k++) { const pu = (t * .12 + k / 7) % 1, px = vx + off + .2 * W + Math.sin(k * 2 + t * .3) * 50 * K * pu, py = top - pu * 420 * K, pr = (40 + 140 * pu) * K, pg = c.createRadialGradient(px, py, 0, px, py, pr);
        pg.addColorStop(0, `rgba(70,52,42,${.32 * (1 - pu)})`); pg.addColorStop(1, 'rgba(70,52,42,0)'); c.fillStyle = pg; c.fillRect(px - pr, py - pr, pr * 2, pr * 2); } }
    if (heat > 0 && li > 0) { const st = 4, amp = heat * K * (li === 2 ? .35 : .2); for (let sy = 0; sy < T.TH; sy += st) c.drawImage(L.cv, 0, sy, T.TW, st, off + Math.sin(t * 5 + sy * .06) * amp, sy / T.sc, sw, st / T.sc + .5); }
    else c.drawImage(L.cv, off, 0, sw, T.TH / T.sc); });
  if (P.glow) { const hg = c.createLinearGradient(0, H * .42, 0, H * .66); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(.5, P.glow); hg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = hg; c.globalAlpha = .8 + .2 * Math.sin(t * 1.3); c.fillRect(-W, H * .42, W * 3, H * .24); c.globalAlpha = 1; }
};
const CT = {};
function realClouds(e) { const key = (e.cols || []).join() + W + 'x' + H; if (CT[key]) return CT[key];
  const sc = .5, TW = Math.ceil(W * sc), TH = Math.ceil(H * .9 * sc), out = { TW, TH, sc, layers: [] }, sky1 = hex3(e.sky[1]);
  (e.cols || ['#e9c060']).forEach((col, li) => { const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH; const g = cv.getContext('2d'), img = g.createImageData(TW, TH), D = img.data;
    const LIT = hex3(col), DK = LIT.map((v, k) => v * .42 + sky1[k] * .18), bx = 3 + li, by = 5 + li, d = new Float32Array(TW * TH);
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) d[y * TW + x] = fbm(x / TW * bx + li * 9.1, y / TH * by + li * 4.7, 6, bx, by);
    const lo = .44 + li * .02, hi = .66;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { const i = y * TW + x, v = d[i], a = Math.max(0, Math.min(1, (v - lo) / (hi - lo))); if (a <= 0) continue;
      const up = d[((y - 4 + TH) % TH) * TW + x], sh = Math.max(0, Math.min(1.15, .5 + (v - up) * 9 - (v - .6) * .7)), o = i * 4, aa = a * a * (3 - 2 * a);
      for (let k = 0; k < 3; k++) D[o + k] = DK[k] + (LIT[k] - DK[k]) * sh; D[o + 3] = 255 * aa * (e.alpha ?? .95); }
    g.putImageData(img, 0, 0); const cb = document.createElement('canvas'); cb.width = TW; cb.height = TH; const gb = cb.getContext('2d'); gb.filter = 'blur(1.6px)'; gb.drawImage(cv, 0, 0); out.layers.push(cb); });
  return (CT[key] = out); }
const E_descentReal = (e, t) => {
  const v = e.speed || 600, C = realClouds(e), g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, e.sky[0]); g.addColorStop(1, e.sky[1]); c.fillStyle = g; c.fillRect(-W, -H, W * 3, H * 3);
  const bolt = (e.bolts || []).find(b => t >= b && t < b + .35), sky1 = e.sky[1];
  C.layers.forEach((cv, i) => { const par = .35 + i * .35, s = 1 + i * .35, tw = C.TW / C.sc * s, th = C.TH / C.sc * s, x0 = (W - tw) / 2, off = ((t * v * K * par) % th + th) % th;
    for (let y = H - off + th * .1; y > -th; y -= th) c.drawImage(cv, x0, y - th, tw, th + 1);
    for (let y = H - off + th * .1 + th; y < H + th; y += th) c.drawImage(cv, x0, y - th, tw, th + 1);
    if (i < C.layers.length - 1) { c.fillStyle = sky1; c.globalAlpha = .14; c.fillRect(-W, -H, W * 3, H * 3); c.globalAlpha = 1; } });
  if (bolt != null) { const k = 1 - (t - bolt) / .35, R = rng(bolt * 13); let px = W * (.3 + R() * .4), py = -50, bx = px, byy = H * .4;
    c.save(); c.globalCompositeOperation = 'screen'; const gl = c.createRadialGradient(bx, byy, 0, bx, byy, W * .8); gl.addColorStop(0, `rgba(255,250,230,${.7 * k})`); gl.addColorStop(1, 'rgba(255,240,200,0)'); c.fillStyle = gl; c.fillRect(-W, -H, W * 3, H * 3); light(bx, byy, 1.3 * k, [225, 235, 255], true);
    c.strokeStyle = `rgba(255,255,240,${k})`; c.lineWidth = 5 * K; c.shadowColor = '#fff6c0'; c.shadowBlur = 30 * K; c.beginPath(); c.moveTo(px, py);
    while (py < H * .8) { px += (R() - .5) * 140 * K; py += 60 * K + R() * 70 * K; c.lineTo(px, py); } c.stroke(); c.restore(); }
  if (e.rain) { c.strokeStyle = rgba(e.rain, .45); c.lineWidth = 2 * K; const R = rng(9);
    for (let i = 0; i < 140; i++) { const x = R() * W, y = ((R() * H - t * 1500 * K) % H + H) % H, l = (24 + R() * 30) * K; c.beginPath(); c.moveTo(x, y); c.lineTo(x - l * .15, y + l); c.stroke(); } }
};
const realOn = e => REAL && e.real !== false && e.style !== 'cartoon';
E.descent = (e, t) => realOn(e) ? E_descentReal(e, t) : E_descentToon(e, t);
E.city = (e, t) => { const R = rng(e.seed || 7), gy = H * .8, sk = c.createLinearGradient(0, 0, 0, gy); sk.addColorStop(0, '#1b2a4a'); sk.addColorStop(1, '#f0a165'); c.fillStyle = sk; c.fillRect(-W, -H, W * 3, gy + H);
  const sun = c.createRadialGradient(W * .45, gy - H * .06, 0, W * .45, gy - H * .06, W * .5); sun.addColorStop(0, 'rgba(255,220,160,.95)'); sun.addColorStop(1, 'rgba(255,150,80,0)'); c.fillStyle = sun; c.fillRect(-W, -H, W * 3, H * 3);
  const dir = e.wind ?? 1; for (let layer = 0; layer < 3; layer++) { c.fillStyle = ['#7a5a58', '#4a3a40', '#262028'][layer]; for (let x = -W * .2; x < W * 1.2;) { const w = (40 + R() * 90) * K * (1 + layer * .5), h = (120 + R() * R() * 900) * K * (1 + layer * .4);
      const tt = e.collapseAt == null ? 1e9 : e.collapseAt + (x / W) * .4 * dir + R() * .3, a = eo(seg(t, tt, tt + .9)) ** 2 * 1.45 * dir;
      c.save(); c.translate(dir > 0 ? x + w : x, gy); c.rotate(a); c.fillRect(dir > 0 ? -w : 0, -h, w, h); c.restore(); x += w + R() * 30 * K; } }
  c.fillStyle = '#1a1716'; c.fillRect(-W, gy, W * 3, H); };
E.surface = (e, t) => realOn(e) && (e.kind || 'venus') in RPAL && !e.cols ? E_surfaceReal(e, t) : E_surfaceToon(e, t);
// a Venera-style lander: sphere hull, landing ring, antenna dish; `dead` = t when its light stops
const E_probeToon = (e, t) => { const { x, y } = e, k = (e.s || 100) * K / 100; c.save(); c.translate(x, y);
  c.fillStyle = 'rgba(30,12,4,.55)'; c.beginPath(); c.ellipse(0, 8 * k, 95 * k, 14 * k, 0, 0, TAU); c.fill();
  c.fillStyle = '#c9c3b6'; c.beginPath(); c.ellipse(0, 0, 80 * k, 15 * k, 0, 0, TAU); c.fill(); c.fillStyle = '#a49e92'; c.fillRect(-80 * k, -6 * k, 160 * k, 6 * k);
  for (const sx of [-1, 1]) { c.strokeStyle = '#8f897e'; c.lineWidth = 6 * k; c.beginPath(); c.moveTo(sx * 70 * k, -4 * k); c.lineTo(sx * 30 * k, -40 * k); c.stroke(); }
  const hg = c.createRadialGradient(-12 * k, -64 * k, 4 * k, 0, -50 * k, 44 * k); hg.addColorStop(0, '#f2eee6'); hg.addColorStop(1, '#8c867a'); c.fillStyle = hg; c.beginPath(); c.arc(0, -50 * k, 40 * k, 0, TAU); c.fill();
  c.fillStyle = '#d8d2c6'; c.fillRect(-7 * k, -118 * k, 14 * k, 34 * k); c.beginPath(); c.ellipse(0, -122 * k, 30 * k, 9 * k, 0, 0, TAU); c.fill();
  c.strokeStyle = '#6e685e'; c.lineWidth = 3 * k; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(-34 * k, -50 * k + i * 10 * k); c.lineTo(34 * k, -50 * k + i * 10 * k); c.globalAlpha = .25; c.stroke(); } c.globalAlpha = 1;
  const alive = !(e.dead != null && t > e.dead); c.fillStyle = alive && Math.sin(t * 6) > 0 ? '#7dffa8' : 'rgba(120,255,160,.15)'; c.beginPath(); c.arc(22 * k, -60 * k, 6 * k, 0, TAU); c.fill();
  if (e.cook && t > 0) { const h = clamp(t / e.cook); c.fillStyle = `rgba(255,90,30,${.35 * h})`; c.beginPath(); c.arc(0, -50 * k, 40 * k, 0, TAU); c.fill(); }
  c.restore(); };
// airship: a floating habitat above the clouds (NASA has studied the idea)
const E_airshipToon = (e, t) => { const k = (e.s || 100) * K / 100; c.save(); c.translate(e.x + Math.sin(t * .6) * 8 * K, e.y + Math.sin(t * .9) * 6 * K); c.rotate(Math.sin(t * .5) * .02);
  const g = c.createLinearGradient(0, -60 * k, 0, 60 * k); g.addColorStop(0, '#f4f6fb'); g.addColorStop(1, '#a9b2c6'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 190 * k, 58 * k, 0, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(80,90,120,.25)'; c.lineWidth = 2 * k; for (let i = -3; i <= 3; i++) { c.beginPath(); c.ellipse(0, 0, 190 * k * Math.cos(i * .4), 58 * k, 0, -Math.PI / 2, Math.PI / 2); c.stroke(); }
  c.fillStyle = '#8f98ad'; c.beginPath(); c.moveTo(-170 * k, -10 * k); c.lineTo(-230 * k, -50 * k); c.lineTo(-215 * k, 0); c.lineTo(-230 * k, 50 * k); c.lineTo(-170 * k, 10 * k); c.fill();
  c.strokeStyle = '#6d7488'; c.lineWidth = 3 * k; for (const sx of [-50, 50]) { c.beginPath(); c.moveTo(sx * k, 50 * k); c.lineTo(sx * .6 * k, 92 * k); c.stroke(); }
  c.fillStyle = '#e1e5ee'; c.beginPath(); c.roundRect(-60 * k, 88 * k, 120 * k, 34 * k, 10 * k); c.fill();
  c.fillStyle = '#ffd27a'; for (let i = 0; i < 5; i++) { c.beginPath(); c.roundRect(-48 * k + i * 22 * k, 96 * k, 12 * k, 12 * k, 3 * k); c.fill(); }
  c.restore(); };
const E_rocketToon = (e, t) => { const k = (e.s || 100) * K / 100; c.save(); c.translate(e.x + (e.vx || 0) * t, e.y + (e.vy || 0) * t); c.rotate(e.rot || 0);
  const fl = 1 + .2 * Math.sin(t * 40); light(0, 80 * k, .55, [255, 170, 90], false); c.fillStyle = '#ffb347'; c.beginPath(); c.moveTo(-14 * k, 60 * k); c.lineTo(0, (60 + 70 * fl) * k); c.lineTo(14 * k, 60 * k); c.fill();
  c.fillStyle = '#e9edf5'; c.beginPath(); c.moveTo(0, -80 * k); c.quadraticCurveTo(26 * k, -40 * k, 22 * k, 60 * k); c.lineTo(-22 * k, 60 * k); c.quadraticCurveTo(-26 * k, -40 * k, 0, -80 * k); c.fill();
  c.fillStyle = T.r; c.beginPath(); c.moveTo(-22 * k, 30 * k); c.lineTo(-40 * k, 64 * k); c.lineTo(-22 * k, 60 * k); c.fill(); c.beginPath(); c.moveTo(22 * k, 30 * k); c.lineTo(40 * k, 64 * k); c.lineTo(22 * k, 60 * k); c.fill();
  c.fillStyle = '#6fb6ff'; c.beginPath(); c.arc(0, -20 * k, 9 * k, 0, TAU); c.fill(); c.restore(); };

// impact: a meteor streaks in (for `fall` s, default .6) and hits the ground at (x, y): flash, dust ring, flying rocks, a glowing
// crater that cools, and a camera jolt. Cue it `fall` seconds before the spoken word so the hit lands on it.
E.impact = (e, t) => { const fall = e.fall ?? .6, sz = (e.s ?? 100) * K / 100, [dx, dy] = e.from || [-.55, -1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, x = e.x, y = e.y;
  if (t < fall) { const u = eio(t / fall), D = 1400 * K * (1 - u), hx = x + ux * D, hy = y + uy * D, tl = 520 * K * Math.min(1, u * 3);
    const g = c.createLinearGradient(hx, hy, hx + ux * tl, hy + uy * tl); g.addColorStop(0, 'rgba(255,245,220,.95)'); g.addColorStop(.2, 'rgba(255,170,80,.6)'); g.addColorStop(1, 'rgba(255,120,40,0)');
    c.strokeStyle = g; c.lineCap = 'round'; c.lineWidth = 22 * sz; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + ux * tl, hy + uy * tl); c.stroke();
    c.fillStyle = '#fff6dc'; c.beginPath(); c.arc(hx, hy, 12 * sz, 0, TAU); c.fill(); light(hx, hy, .5 + u, [255, 200, 140], u > .6); return; }
  const q = t - fall, R0 = 260 * sz;
  const cr = c.createRadialGradient(x, y, 0, x, y, R0 * .55); cr.addColorStop(0, `rgba(255,${120 + 80 * Math.exp(-q)},40,${.9 * Math.exp(-q * .5)})`); cr.addColorStop(.6, `rgba(40,20,10,.8)`); cr.addColorStop(1, 'rgba(20,10,5,0)');
  c.save(); c.translate(x, y); c.scale(1, .32); c.translate(-x, -y); c.fillStyle = cr; c.beginPath(); c.arc(x, y, R0 * .55, 0, TAU); c.fill();
  const ring = eo(clamp(q / 1.4)); c.strokeStyle = `rgba(210,180,150,${.6 * (1 - ring)})`; c.lineWidth = 40 * sz * (1 - ring); c.beginPath(); c.arc(x, y, R0 * (.3 + 2.2 * ring), 0, TAU); c.stroke(); c.restore();
  const Rn = rng(e.seed || 5); for (let i = 0; i < 40; i++) { const a = -Math.PI * (.08 + .84 * Rn()), v = (500 + 900 * Rn()) * sz, px = x + Math.cos(a) * v * q, py = y + Math.sin(a) * v * q + 900 * sz * q * q;
    if (py > y + 30 * sz) continue; c.fillStyle = Rn() > .5 ? `rgba(255,150,60,${Math.exp(-q * 2)})` : 'rgba(60,45,35,.9)'; c.beginPath(); c.arc(px, py, (3 + 7 * Rn()) * sz, 0, TAU); c.fill(); }
  for (let k = 0; k < 6; k++) { const pu = clamp(q / 2.5), px = x + (k - 2.5) * 50 * sz * (1 + pu), py = y - pu * (140 + k * 30) * sz, pr = (60 + 160 * pu) * sz, pg = c.createRadialGradient(px, py, 0, px, py, pr);
    pg.addColorStop(0, `rgba(120,100,85,${.45 * (1 - pu)})`); pg.addColorStop(1, 'rgba(120,100,85,0)'); c.fillStyle = pg; c.fillRect(px - pr, py - pr, pr * 2, pr * 2); }
  if (q < .35) { const fl = 1 - q / .35; light(x, y - 20 * sz, 1.6 * fl, [255, 230, 190], true); c.fillStyle = `rgba(255,240,220,${.55 * fl})`; c.fillRect(-W, -H, W * 3, H * 3); } };
// strike (23 Dec 2026): an asteroid hits a planet SEEN FROM SPACE. Set it on top of the `planet` it hits (same `x y r`). The rock
// streams in on a burning trail, hits at `at` (shot seconds) on the point `ix iy` (fractions of the radius from the centre, on the
// visible disc), then: a white flash, a fireball dome rising off the limb, a shock ring racing across the globe, ejecta arcing out
// into space, debris raining back as sparks all over the planet, and a dust pall darkening it (`dust` 0-1). `s` rock size (1).
E.strike = (e, t) => { const { x, y, r } = e, at = e.at ?? 1, ix = e.ix ?? .3, iy = e.iy ?? -.35, px = x + ix * r, py = y + iy * r, dir = e.dir ?? .75, ux = Math.cos(dir), uy = Math.sin(dir), rr = r * .075 * (e.s ?? 1);
  if (t < at) { const fly = e.fly ?? 1.4, u = clamp(1 - (at - t) / fly), d = (1 - eio(u)) * r * 2.6, ax = px - ux * d, ay = py - uy * d, entry = clamp(1.4 - d / (r * 1.1));
    if (u > 0) E.asteroid({ x: ax, y: ay, r: rr * (1 + (1 - u) * 1.5), seed: e.seed || 4, dir, burn: entry, spin: .4, light: e.light }, t); return; }
  const q = t - at, n = Math.hypot(ix, iy) || 1, nx = ix / n, ny = iy / n;
  c.save(); c.beginPath(); c.arc(x, y, r * 1.002, 0, TAU); c.clip();
  // dust pall spreading from the impact
  const dp = eo(clamp(q / (e.spread ?? 6))) * (e.dust ?? .65), dg = c.createRadialGradient(px, py, 0, px, py, r * (.25 + 2.2 * eo(clamp(q / (e.spread ?? 6)))));
  dg.addColorStop(0, `rgba(40,22,12,${.85 * dp})`); dg.addColorStop(.6, `rgba(60,36,22,${.55 * dp})`); dg.addColorStop(1, 'rgba(60,36,22,0)'); c.fillStyle = dg; c.fillRect(x - r, y - r, r * 2, r * 2);
  // shock ring racing across the surface (an ellipse squashed toward the limb)
  for (const [lag, w, col] of [[0, 1, '255,190,110'], [.25, .6, '255,120,60']]) { const rq = Math.max(0, q - lag), R2 = r * 1.9 * eo(clamp(rq / 3.2)), al = (1 - clamp(rq / 3.2)) * .9; if (R2 <= 0 || al <= 0) continue;
    c.save(); c.translate(px, py); c.rotate(Math.atan2(ny, nx)); c.scale(Math.max(.25, 1 - n * .7), 1); c.strokeStyle = `rgba(${col},${al})`; c.lineWidth = r * .025 * w; c.shadowColor = `rgb(${col})`; c.shadowBlur = r * .04; c.beginPath(); c.arc(0, 0, R2, 0, TAU); c.stroke(); c.restore(); }
  // molten glow at the crater
  const mg = c.createRadialGradient(px, py, 0, px, py, r * .22); mg.addColorStop(0, `rgba(255,${200 - 120 * clamp(q / 6)},90,${.95 * Math.exp(-q * .25)})`); mg.addColorStop(1, 'rgba(255,80,20,0)'); c.fillStyle = mg; c.beginPath(); c.arc(px, py, r * .22, 0, TAU); c.fill();
  // heat pulse: the re-entering debris heats the whole sky; the globe glows orange for a while (`heat` 0-1)
  const hp = (e.heat ?? 1) * clamp((q - 2.5) / 2) * clamp((16 - q) / 4); if (hp > 0) { const hg = c.createRadialGradient(x - r * .2, y - r * .2, r * .2, x, y, r); hg.addColorStop(0, `rgba(255,140,50,${.18 * hp})`); hg.addColorStop(1, `rgba(255,90,30,${.45 * hp})`); c.fillStyle = hg; c.fillRect(x - r, y - r, r * 2, r * 2); }
  // debris raining back down as sparks over the whole globe
  if (q > 1.2) { const Rn = rng(e.seed || 9); for (let i = 0; i < 90; i++) { const a = Rn() * TAU, d = Math.sqrt(Rn()) * r * .97, st = 1.2 + Rn() * 4, ph = (q - st) % 1.6; if (q < st || ph > .5) continue; const sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d * .98;
      c.strokeStyle = `rgba(255,${150 + 80 * Rn()},80,${.9 * (1 - ph / .5)})`; c.lineWidth = r * .008; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx - r * .035, sy - r * .05); c.stroke(); } }
  c.restore();
  // fireball dome and ejecta arcing out past the limb (outside the clip)
  c.save(); c.globalCompositeOperation = 'lighter'; const fb = r * .32 * eo(clamp(q / 1.2)), fa = Math.exp(-q * .45), fx = px + nx * fb * .5, fy = py + ny * fb * .5, fg = c.createRadialGradient(fx, fy, 0, fx, fy, fb);
  fg.addColorStop(0, `rgba(255,245,220,${.9 * fa})`); fg.addColorStop(.4, `rgba(255,150,60,${.6 * fa})`); fg.addColorStop(1, 'rgba(255,80,20,0)'); c.fillStyle = fg; c.beginPath(); c.arc(fx, fy, fb, 0, TAU); c.fill();
  const Re = rng((e.seed || 9) + 3); for (let i = 0; i < 40; i++) { const sp = (.6 + Re()) * r * .5, ang = Math.atan2(ny, nx) + (Re() - .5) * 2.2, v = clamp(q / 2.4); if (v >= 1) continue;
    for (let k = 0; k < 6; k++) { const s2 = v * (1 - k * .05); const ex = px + Math.cos(ang) * sp * s2 * 2, ey = py + Math.sin(ang) * sp * s2 * 2 + r * .35 * s2 * s2 * (ny < 0 ? 1 : -1) * .3;
      c.fillStyle = `rgba(255,${170 + 60 * Re()},90,${(1 - v) * (1 - k / 6) * .5})`; c.beginPath(); c.arc(ex, ey, r * .006 * (1 - k / 7), 0, TAU); c.fill(); } }
  if (q < .45) { const fl = 1 - q / .45; light(px, py, 1.8 * fl, [255, 240, 220], true); const g2 = c.createRadialGradient(px, py, 0, px, py, r * 1.6); g2.addColorStop(0, `rgba(255,250,235,${fl})`); g2.addColorStop(1, 'rgba(255,220,180,0)'); c.fillStyle = g2; c.fillRect(px - r * 1.6, py - r * 1.6, r * 3.2, r * 3.2); }
  else light(px, py, .5 * Math.exp(-q * .3), [255, 150, 70], false);
  c.restore(); };
// reentry (23 Dec 2026): a spacecraft (or meteor, `body: false`) burning through an atmosphere: a glowing plasma bow shock on the
// leading face, a long flickering trail, sparks peeling off. `x y s` · `ang` (radians it travels, default down-left) · `k` (0-1 heat)
// or `heatAt` + `heatT` to ramp it · `vx vy` (px/s drift) · `body`: capsule (default), ship (a long Starship-like hull), false.
E.reentry = (e, t) => { const s = (e.s ?? 100) * K / 100, ang = e.ang ?? 2.4, k = e.heatAt != null ? eio(seg(t, e.heatAt, e.heatAt + (e.heatT ?? 1.2))) * (e.k ?? 1) : (e.k ?? 1);
  const x = e.x + (e.vx || 0) * t, y = e.y + (e.vy || 0) * t, fl = 1 + .12 * Math.sin(t * 37) + .07 * Math.sin(t * 61); c.save(); c.translate(x, y); c.rotate(ang);
  // trail (behind = -x)
  c.save(); c.globalCompositeOperation = 'lighter'; const L = 900 * s * k * fl; for (let i = 0; i < 28; i++) { const u = i / 28, w = 70 * s * (1 - u * .7) * (1 + .1 * Math.sin(t * 20 + i)), g = c.createRadialGradient(-u * L, 0, 0, -u * L, 0, w);
    g.addColorStop(0, `rgba(255,${200 - 120 * u},${150 - 120 * u},${.45 * k * (1 - u)})`); g.addColorStop(1, 'rgba(255,90,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(-u * L, Math.sin(i + t * 8) * 6 * s * u, w, 0, TAU); c.fill(); }
  for (let i = 0; i < 26; i++) { const u = (hash(i) + t * 1.6) % 1, d = u * L * .9, j = (hash(i * 3.3) - .5) * 120 * s * u; c.fillStyle = `rgba(255,${170 + 70 * hash(i)},90,${(1 - u) * .9 * k})`; c.beginPath(); c.arc(-d, j, 4 * s * (1 - u * .5), 0, TAU); c.fill(); }
  // bow shock on the leading face (+x)
  const bs = c.createRadialGradient(70 * s, 0, 10 * s, 40 * s, 0, 190 * s * fl); bs.addColorStop(0, `rgba(255,250,240,${.95 * k})`); bs.addColorStop(.35, `rgba(255,140,200,${.55 * k})`); bs.addColorStop(.7, `rgba(255,110,60,${.3 * k})`); bs.addColorStop(1, 'rgba(255,90,40,0)');
  c.fillStyle = bs; c.beginPath(); c.ellipse(40 * s, 0, 190 * s * fl, 170 * s, 0, -Math.PI / 2, Math.PI / 2); c.fill();
  const env = c.createRadialGradient(-60 * s, 0, 20 * s, -60 * s, 0, 420 * s); env.addColorStop(0, `rgba(255,120,170,${.35 * k})`); env.addColorStop(1, 'rgba(255,90,60,0)'); c.fillStyle = env; c.beginPath(); c.ellipse(-120 * s, 0, 460 * s, 160 * s, 0, 0, TAU); c.fill(); c.restore();
  if (e.body !== false) { if (e.body === 'ship') { const hl = c.createLinearGradient(0, -34 * s, 0, 34 * s); hl.addColorStop(0, '#c9ced6'); hl.addColorStop(.5, '#7c828c'); hl.addColorStop(1, '#2c2f36'); c.fillStyle = hl; c.beginPath(); c.roundRect(-330 * s, -34 * s, 390 * s, 68 * s, 34 * s); c.fill();
      c.fillStyle = '#16181c'; c.beginPath(); c.roundRect(-330 * s, 4 * s, 390 * s, 30 * s, 16 * s); c.fill(); for (const fx of [-300, 20]) { c.fillStyle = '#5a5f68'; c.fillRect(fx * s, -54 * s, 40 * s, 20 * s); c.fillRect(fx * s, 34 * s, 40 * s, 20 * s); } }
    else { const cg = c.createLinearGradient(-60 * s, 0, 60 * s, 0); cg.addColorStop(0, '#d8dbe0'); cg.addColorStop(.6, '#8d929b'); cg.addColorStop(1, '#3a2a22'); c.fillStyle = cg; c.beginPath(); c.moveTo(-70 * s, -28 * s); c.lineTo(40 * s, -62 * s); c.quadraticCurveTo(70 * s, 0, 40 * s, 62 * s); c.lineTo(-70 * s, 28 * s); c.closePath(); c.fill(); }
    const hs = c.createLinearGradient(30 * s, 0, 75 * s, 0); hs.addColorStop(0, 'rgba(255,120,40,0)'); hs.addColorStop(1, `rgba(255,${190 + 50 * k},${120 + 80 * k},${.9 * k})`); c.fillStyle = hs; c.beginPath(); c.ellipse(52 * s, 0, 24 * s, e.body === 'ship' ? 40 * s : 64 * s, 0, 0, TAU); c.fill(); }
  c.restore(); light(x + Math.cos(ang) * 60 * s, y + Math.sin(ang) * 60 * s, .9 * k, [255, 200, 170], k > .5); };
// asteroid (added 20 Dec 2026, Space Live run): a lumpy, cratered space rock that tumbles. `x y r` · `spin` (rad/s, .15) · `rot` · `seed`
// · `light` (radians the sunlight comes from, -2.4 = top-left) · `burn` (0-1: atmospheric entry, a glowing plasma front and a fiery
// trail) or `burnAt` (shot seconds the burn ramps up over `burnT`, 1.2 s) · `dir` (radians of travel, for the trail; default .6 = down-right).
E.asteroid = (e, t) => { const { x, y, r } = e, R = rng(e.seed || 3), N = 30, rot = (e.rot || 0) + (e.spin ?? .15) * t, la = e.light ?? -2.4;
  const bu = e.burnAt != null ? eio(seg(t, e.burnAt, e.burnAt + (e.burnT ?? 1.2))) * (e.burn ?? 1) : (e.burn || 0), dir = e.dir ?? .6, ux = Math.cos(dir), uy = Math.sin(dir);
  const rad = []; const ph = [R() * TAU, R() * TAU, R() * TAU]; for (let i = 0; i < N; i++) { const a = i / N * TAU; rad.push(1 + .16 * Math.sin(2 * a + ph[0]) + .09 * Math.sin(3 * a + ph[1]) + .05 * Math.sin(5 * a + ph[2]) + .04 * (R() - .5)); }
  const pts = rad.map((q, i) => { const a = i / N * TAU + rot; return [x + Math.cos(a) * r * q * 1.08, y + Math.sin(a) * r * q * .86]; });
  const path = () => { c.beginPath(); pts.forEach(([px, py], i) => { const [nx, ny] = pts[(i + 1) % N], mx = (px + nx) / 2, my = (py + ny) / 2; i ? c.quadraticCurveTo(px, py, mx, my) : c.moveTo(mx, my); }); c.closePath(); };
  if (bu > 0) { c.save(); c.globalCompositeOperation = 'lighter'; const L = r * (3 + 9 * bu), nx = -uy, ny = ux;
    for (let i = 0; i < 46; i++) { const u = i / 46, d = u * L, j = Math.sin(i * 1.7 + t * 9) * r * .12 * u, pr = r * (1.05 - .55 * u) * (1 + .08 * Math.sin(t * 20 + i)), px = x - ux * d + nx * j, py = y - uy * d + ny * j;
      const g = c.createRadialGradient(px, py, 0, px, py, pr); const hot = 1 - u; g.addColorStop(0, `rgba(255,${190 + 60 * hot},${120 + 110 * hot},${.22 * bu * (1 - u * .8)})`); g.addColorStop(.5, `rgba(255,${110 + 60 * hot},40,${.1 * bu * (1 - u)})`); g.addColorStop(1, 'rgba(255,90,20,0)');
      c.fillStyle = g; c.beginPath(); c.arc(px, py, pr, 0, TAU); c.fill(); }
    for (let i = 0; i < 30; i++) { const u = (i / 30 + t * 1.3 + hash(i)) % 1, d = u * L * 1.1, j = (hash(i * 5.1) - .5) * r * 1.6 * (.4 + u); c.fillStyle = `rgba(255,${160 + 80 * hash(i)},80,${(1 - u) * .8 * bu})`; c.beginPath(); c.arc(x - ux * d + nx * j, y - uy * d + ny * j, r * .035 * (1 - u * .6), 0, TAU); c.fill(); }
    const fg = c.createRadialGradient(x + ux * r * .4, y + uy * r * .4, 0, x, y, r * 2.2); fg.addColorStop(0, `rgba(255,245,220,${.75 * bu})`); fg.addColorStop(.45, `rgba(255,150,60,${.4 * bu})`); fg.addColorStop(1, 'rgba(255,100,30,0)'); c.fillStyle = fg; c.beginPath(); c.arc(x, y, r * 2.2, 0, TAU); c.fill(); c.restore(); }
  c.save(); path(); c.clip(); const lx = Math.cos(la), ly = Math.sin(la);
  const g = c.createRadialGradient(x + lx * r * .5, y + ly * r * .5, r * .1, x, y, r * 1.5); g.addColorStop(0, '#a59a8b'); g.addColorStop(.5, '#6b625a'); g.addColorStop(1, '#1d1a18'); c.fillStyle = g; c.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
  const Rc = rng((e.seed || 3) * 7 + 1); for (let i = 0; i < 11; i++) { const a = Rc() * TAU + rot, d = Math.sqrt(Rc()) * r * .8, cr = r * (.04 + .13 * Rc() * Rc()), cx = x + Math.cos(a) * d, cy = y + Math.sin(a) * d * .8;
    c.fillStyle = 'rgba(25,20,18,.28)'; c.beginPath(); c.ellipse(cx, cy, cr, cr * .8, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(200,190,175,.18)'; c.lineWidth = cr * .22; c.beginPath(); c.ellipse(cx + lx * cr * .1, cy + ly * cr * .1, cr, cr * .8, 0, la + Math.PI * .6, la + Math.PI * 1.4, true); c.stroke(); }
  for (let i = 0; i < 260; i++) { const a = Rc() * TAU, d = Math.sqrt(Rc()) * r, bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d; c.fillStyle = Rc() > .5 ? 'rgba(220,210,195,.25)' : 'rgba(15,12,10,.35)'; c.beginPath(); c.arc(bx, by, r * .007 * (1 + 2 * Rc()), 0, TAU); c.fill(); }
  const sh = c.createLinearGradient(x + lx * r, y + ly * r, x - lx * r, y - ly * r); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(.55, 'rgba(0,0,0,.25)'); sh.addColorStop(1, 'rgba(0,0,0,.7)'); c.fillStyle = sh; c.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
  if (bu > 0) { const hg = c.createLinearGradient(x + ux * r, y + uy * r, x - ux * r, y - uy * r); hg.addColorStop(0, `rgba(255,170,80,${.85 * bu})`); hg.addColorStop(.5, `rgba(255,90,30,${.3 * bu})`); hg.addColorStop(1, 'rgba(255,90,30,0)'); c.fillStyle = hg; c.fillRect(x - r * 2, y - r * 2, r * 4, r * 4); }
  c.restore(); c.save(); path(); c.strokeStyle = 'rgba(235,225,210,.32)'; c.lineWidth = r * .025; c.stroke(); c.restore(); if (bu > .05) light(x + ux * r * .5, y + uy * r * .5, 1.2 * bu, [255, 190, 120], bu > .5); };
// beam: light or radiation pouring from a source (x0, y0) onto a target (x1, y1): a widening shaft, particles streaming along it, and
// a hot spot where it lands. `kind`: light (warm white), radiation (green-yellow, sparkling), heat (orange, shimmering). `w` = width at the target.
E.beam = (e, t) => { const a = fadeIO(e, t, .4); if (a <= 0) return; const K2 = { light: ['255,240,200', '255,250,235'], radiation: ['170,255,90', '230,255,150'], heat: ['255,140,50', '255,200,120'] }[e.kind || 'light'];
  const x0 = e.x0, y0 = e.y0, x1 = e.x1, y1 = e.y1, gr = eo(clamp(t / .5)), ex = lerp(x0, x1, gr), ey = lerp(y0, y1, gr), w1 = (e.w ?? 260) * K, nx = -(ey - y0), ny = ex - x0, nl = Math.hypot(nx, ny) || 1;
  c.save(); c.globalAlpha = a; c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(x0, y0, ex, ey); g.addColorStop(0, `rgba(${K2[0]},.05)`); g.addColorStop(1, `rgba(${K2[0]},.32)`);
  c.fillStyle = g; c.beginPath(); c.moveTo(x0 + nx / nl * 10 * K, y0 + ny / nl * 10 * K); c.lineTo(ex + nx / nl * w1 / 2 * gr, ey + ny / nl * w1 / 2 * gr); c.lineTo(ex - nx / nl * w1 / 2 * gr, ey - ny / nl * w1 / 2 * gr); c.lineTo(x0 - nx / nl * 10 * K, y0 - ny / nl * 10 * K); c.fill();
  for (let i = 0; i < 46; i++) { const h = hash(i * 3.1 + 1), f = ((h + t * (.6 + .5 * hash(i * 1.7))) % 1) * gr, off = (hash(i * 5.3) - .5) * w1 * f, px = lerp(x0, x1, f) + nx / nl * off, py = lerp(y0, y1, f) + ny / nl * off;
    c.fillStyle = `rgba(${K2[1]},${.7 * (e.kind === 'radiation' ? (Math.sin(t * 20 + i) > 0 ? 1 : .3) : 1)})`; c.beginPath(); c.arc(px, py, (1.5 + 2.5 * hash(i * 7.9)) * K, 0, TAU); c.fill(); }
  if (gr >= 1) { const pr = (w1 * .7) * (1 + .08 * Math.sin(t * 6)), sp = c.createRadialGradient(x1, y1, 0, x1, y1, pr); sp.addColorStop(0, `rgba(${K2[1]},.7)`); sp.addColorStop(1, `rgba(${K2[0]},0)`);
    c.fillStyle = sp; c.save(); c.translate(x1, y1); c.scale(1, .45); c.translate(-x1, -y1); c.beginPath(); c.arc(x1, y1, pr, 0, TAU); c.fill(); c.restore(); light(x1, y1, .5, K2[1].split(',').map(Number), false); }
  c.restore(); };
// ───────── macro: Zack D.-style close-ups INSIDE the body, filling the frame ─────────
// `kind`: vessel (a blood vessel with red cells flowing), skin (a cut-away block of skin: epidermis, dermis, fat, hair, a vessel),
// alveoli (the lungs' air sacs on their branches, breathing), bone (a cross-section of spongy bone). `effect` starts at `at` (shot
// seconds) and takes `t1` (1.6): vessel: bubbles, boil, freeze, crush, radiation · skin: burn, freeze, acid, radiation ·
// alveoli: crush, rupture, fluid · bone: loss, fracture. Lit like a 3D render: wet specular highlights, depth haze, soft background cells.
const MAC = { bg0: '#2a0508', bg1: '#5c0f16' };
function macroBg(t, S, tint) { const g = c.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .5, Math.max(W, H) * .8); g.addColorStop(0, tint ? tint[0] : MAC.bg1); g.addColorStop(1, tint ? tint[1] : MAC.bg0); c.fillStyle = g; c.fillRect(-W, -H, W * 3, H * 3);
  const Rn = rng(19); for (let i = 0; i < 26; i++) { const x = (Rn() * 1.4 - .2) * W + Math.sin(t * .3 + i) * 30 * S, y = (Rn() * 1.2 - .1) * H + Math.cos(t * .25 + i * 2) * 30 * S, r = (40 + 120 * Rn()) * S, a = .05 + .08 * Rn(), gg = c.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, `rgba(255,120,120,${a})`); gg.addColorStop(.8, `rgba(220,60,70,${a * .7})`); gg.addColorStop(1, 'rgba(200,40,50,0)'); c.fillStyle = gg; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); } }
const wetSpec = (x, y, rx, ry, a = .55) => { const g = c.createRadialGradient(x, y, 0, x, y, rx); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.save(); c.translate(x, y); c.scale(1, ry / rx); c.translate(-x, -y); c.fillStyle = g; c.beginPath(); c.arc(x, y, rx, 0, TAU); c.fill(); c.restore(); };
function rbc(x, y, sz, tumble, col = '#c8222a', a = 1) { c.save(); c.globalAlpha *= a; c.translate(x, y); c.rotate(tumble); const ry = sz * (.35 + .65 * Math.abs(Math.cos(tumble * 1.7)));
  const g = c.createRadialGradient(-sz * .3, -ry * .3, sz * .1, 0, 0, sz); g.addColorStop(0, '#ff6a6a'); g.addColorStop(.55, col); g.addColorStop(1, '#5a0408'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, sz, ry, 0, 0, TAU); c.fill();
  c.fillStyle = 'rgba(90,4,10,.35)'; c.beginPath(); c.ellipse(0, 0, sz * .45, ry * .45, 0, 0, TAU); c.fill(); wetSpec(-sz * .35, -ry * .4, sz * .35, ry * .18, .45); c.restore(); }
function bubble(x, y, r, a = 1) { if (r <= .5) return; const g = c.createRadialGradient(x - r * .3, y - r * .35, r * .05, x, y, r); g.addColorStop(0, `rgba(255,255,255,${.5 * a})`); g.addColorStop(.6, `rgba(255,230,230,${.12 * a})`); g.addColorStop(.92, `rgba(255,240,240,${.55 * a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
// Realistic frost (auto-upgrade 2027-01-01): fern / dendrite crystals like frost on a window: a slightly wandering stem
// with side branches at 60° that shorten toward its tip, small twigs on them, grown in order (stem first, branches behind
// it), drawn as a soft blue glow pass plus a crisp white core so they read as ice, not sticks. The shape is built once per
// seed (cached, unit length) so it never flickers as it grows. `"crystals": "classic"` (frost / macro element) or
// `"frostLook": "classic"` (scene) brings back the old straight-line crystals.
const FROST_CLASSIC = e => (e && e.crystals === 'classic') || S.frostLook === 'classic';
const FERN = new Map();
function fernGeo(seed) { let g = FERN.get(seed); if (g) return g; const Rn = rng(seed * 1.37 + 11); g = [[], [], []];
  const grow = (x, y, a, len, t0, t1, d, n) => { const step = len / n, dt = (t1 - t0) / n; let cx = x, cy = y;
    for (let i = 0; i < n; i++) { a += (Rn() - .5) * (d ? .2 : .24); const nx = cx + Math.cos(a) * step, ny = cy + Math.sin(a) * step, ts = t0 + dt * i; g[d].push(cx, cy, nx, ny, ts, ts + dt);
      if (d < 2) for (const sd of [-1, 1]) { const r1 = Rn(), r2 = Rn(), r3 = Rn(); if (d === 1 && r1 < .4) continue; if (d === 0 && i === 0) continue;
        const bl = len * (d ? .26 : .34) * (1 - .8 * i / n) * (.65 + .6 * r2), bt0 = ts + dt * (.6 + .6 * r3), bt1 = Math.min(1, bt0 + (t1 - t0) * (d ? .35 : .5) * (bl / len) * 2.2);
        grow(nx, ny, a + sd * (Math.PI / 3 + (r2 - .5) * .2), bl, bt0, bt1, d + 1, d ? 3 : 4); }
      cx = nx; cy = ny; } };
  grow(0, 0, 0, 1, 0, .62, 0, 8); FERN.set(seed, g); return g; }
// adds one crystal (root x,y, direction ang, length len, growth u 0-1) to the per-depth paths P[0..2]
function fernAdd(P, x, y, ang, len, u, seed) { if (u <= 0) return; const g = fernGeo(seed), ca = Math.cos(ang) * len, sa = Math.sin(ang) * len;
  for (let d = 0; d < 3; d++) { const a = g[d], p = P[d]; for (let i = 0; i < a.length; i += 6) { const ts = a[i + 4], te = a[i + 5]; if (u <= ts) continue; const f = Math.min(1, (u - ts) / (te - ts));
    const x1 = a[i], y1 = a[i + 1], x2 = x1 + (a[i + 2] - x1) * f, y2 = y1 + (a[i + 3] - y1) * f;
    p.moveTo(x + x1 * ca - y1 * sa, y + x1 * sa + y1 * ca); p.lineTo(x + x2 * ca - y2 * sa, y + x2 * sa + y2 * ca); } } }
// strokes the collected crystals: glow, then core. `w` = stem width in px, `a` = opacity
function fernDraw(P, w, a = 1, core = 'rgba(245,252,255,.92)') { c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  for (let d = 0; d < 3; d++) { c.strokeStyle = `rgba(170,220,255,${.2 * a})`; c.lineWidth = w * (2.8 - d * .55); c.stroke(P[d]); }
  c.globalAlpha *= a; c.strokeStyle = core; for (let d = 0; d < 3; d++) { c.lineWidth = w * [1, .62, .4][d]; c.stroke(P[d]); } c.restore(); }
const fernPaths = () => [new Path2D(), new Path2D(), new Path2D()];
function iceGrow(x, y, ang, len, u, seed, w, real) { if (real) { const P = fernPaths(); fernAdd(P, x, y, ang, len * 1.15, u, seed); fernDraw(P, w * .8); return; } const Rn = rng(seed); const br = (x, y, a, l, d, g) => { if (d > 3 || g <= 0) return; const L2 = l * Math.min(1, g), x2 = x + Math.cos(a) * L2, y2 = y + Math.sin(a) * L2; c.lineWidth = w * (1 - d * .22); c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
    if (g > 1) for (const s of [-1, 1]) br(x + Math.cos(a) * L2 * .5, y + Math.sin(a) * L2 * .5, a + s * 1.05, l * .5, d + 1, (g - 1) * 1.5); }; br(x, y, ang, len, 0, u * 3); }
E.macro = (e, t) => { const S = Math.min(W, H) / 1080, kind = e.kind || 'vessel', fx = e.effect, u = fx ? eio(clamp((t - (e.at ?? .5)) / (e.t1 ?? 1.6))) : 0, cx = W / 2, cy = H / 2, Rn = rng(e.seed || 7);
  if (kind === 'vessel') { macroBg(t, S, fx === 'freeze' ? ['#2a3a58', '#0a1020'] : null);
    const R = 250 * S * (fx === 'boil' ? 1 + .12 * u : 1) * (fx === 'crush' ? 1 - .55 * u : 1), Lh = Math.hypot(W, H) * .8, slow = fx === 'bubbles' || fx === 'freeze' || fx === 'crush' ? 1 - .92 * u : 1;
    c.save(); c.translate(cx, cy); c.rotate(e.ang ?? -.42);
    const lum = c.createLinearGradient(0, -R, 0, R); lum.addColorStop(0, '#5a0c12'); lum.addColorStop(.5, '#9a2028'); lum.addColorStop(1, '#3a0609'); c.fillStyle = lum; c.fillRect(-Lh, -R, Lh * 2, R * 2);
    const flow = (t * 240 * S) * (fx ? lerp(1, slow, 1) : 1) - (fx ? (t - (e.at ?? .5)) * 240 * S * (1 - slow) * (t > (e.at ?? .5) ? 1 : 0) : 0);
    for (let i = 0; i < 70; i++) { const h1 = hash(i + 1), h2 = hash(i * 3.3 + 2), h3 = hash(i * 7.7 + 5), sz = (26 + 22 * h3) * S, y = (h1 - .5) * 1.7 * (R - sz), x = ((h2 * 2 * Lh + flow * (.7 + .5 * h3)) % (2 * Lh)) - Lh;
      const jit = fx === 'boil' ? (Math.sin(t * 40 + i) * 6 * S * u) : 0; let col = '#c8222a';
      if (fx === 'freeze') col = u > h1 ? '#8a5a8a' : col;
      if (fx === 'radiation' && u > h2 && i % 3 === 0) { for (let k = 0; k < 3; k++) rbc(x + (k - 1) * sz * .7 * u, y + Math.sin(k * 2) * sz * .5 * u, sz * .45, t + k, '#a01820', .9); continue; }
      rbc(x + jit, y + jit * .6, sz, t * (.8 + h3) + i, col); }
    if (fx === 'bubbles' || fx === 'boil') for (let i = 0; i < 14; i++) { const st = hash(i * 9.1) * .6, g = clamp((u - st) / (1 - st)), bx = (hash(i * 4.4) - .5) * Lh * 1.2, by = (hash(i * 6.6) - .5) * 1.4 * R, br = g * (35 + 70 * hash(i * 2.2)) * S * (fx === 'boil' ? 1 + .1 * Math.sin(t * 9 + i) : 1);
      bubble(bx + (fx === 'boil' ? 0 : 0), by - (fx === 'boil' ? g * 60 * S : 0), Math.min(br, R * .95)); }
    if (fx === 'freeze') { c.strokeStyle = 'rgba(230,245,255,.85)'; for (let i = 0; i < 12; i++) iceGrow((hash(i) - .5) * Lh * 1.6, i % 2 ? -R : R, i % 2 ? Math.PI / 2 : -Math.PI / 2, R * 1.1, u, i + 3, 4 * S, !FROST_CLASSIC(e)); c.fillStyle = `rgba(160,210,255,${.28 * u})`; c.fillRect(-Lh, -R, Lh * 2, R * 2); }
    if (fx === 'radiation') { c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const p = (t * .9 + hash(i * 5)) % 1, x = (hash(i * 3) - .5) * Lh * 1.5; c.strokeStyle = `rgba(170,255,90,${.75 * u * (1 - p)})`; c.lineWidth = 4 * S; c.beginPath(); c.moveTo(x - 300 * S + p * 600 * S, -R * 1.6 + p * R * 3.2); c.lineTo(x - 300 * S + p * 600 * S - 40 * S, -R * 1.6 + p * R * 3.2 - 80 * S); c.stroke(); } c.restore(); }
    for (const sg of [-1, 1]) { const wy = sg * R, wg = c.createLinearGradient(0, wy - sg * 10 * S, 0, wy + sg * 60 * S); wg.addColorStop(0, '#f09a9a'); wg.addColorStop(.4, '#c4505a'); wg.addColorStop(1, '#6a141c');
      c.fillStyle = wg; c.beginPath(); c.moveTo(-Lh, wy); for (let x = -Lh; x <= Lh; x += 40 * S) c.lineTo(x, wy + Math.sin(x / (90 * S) + t * 1.5) * 6 * S); c.lineTo(Lh, wy + sg * 70 * S); c.lineTo(-Lh, wy + sg * 70 * S); c.fill();
      c.strokeStyle = 'rgba(255,230,230,.45)'; c.lineWidth = 3 * S; c.beginPath(); for (let x = -Lh; x <= Lh; x += 40 * S) c.lineTo(x, wy + sg * 8 * S + Math.sin(x / (90 * S) + t * 1.5) * 6 * S); c.stroke(); }
    if (fx === 'crush') { c.fillStyle = `rgba(255,80,70,${.85 * Math.min(1, u * 2)})`; for (let i = -3; i <= 3; i++) for (const sg of [-1, 1]) { const ax = i * 240 * S, ay = sg * (R + 140 * S - 40 * S * Math.sin(t * 9)); c.save(); c.translate(ax, ay); c.rotate(sg > 0 ? -Math.PI / 2 : Math.PI / 2); c.beginPath(); c.moveTo(18 * S, 0); c.lineTo(-10 * S, -16 * S); c.lineTo(-10 * S, 16 * S); c.fill(); c.fillRect(-60 * S, -5 * S, 52 * S, 10 * S); c.restore(); } }
    c.restore();
    // depth of field: big out-of-focus cells drifting right in front of the lens
    for (let i = 0; i < 5; i++) { const sz = (110 + 80 * hash(i * 2.9)) * S, x = ((hash(i * 4.1) * 1.6 * W + t * 120 * S * slow * (1 + i * .2)) % (1.6 * W)) - .3 * W, y = H * (.12 + .78 * hash(i * 8.3));
      c.save(); c.filter = `blur(${Math.round(14 * S)}px)`; rbc(x, y, sz, t * .4 + i, '#b01c24', .85); c.restore(); }
    return; }
  if (kind === 'skin') { macroBg(t, S, ['#1a1416', '#050304']); const bw = W * .82, x0 = cx - bw / 2, top = cy - 420 * S, ep = 70 * S, de = 380 * S, fa = 300 * S, mu = 220 * S, sk = 110 * S;
    const fz = fx === 'freeze' ? u : 0, burn = fx === 'burn' ? u : 0;
    // top face (seen from above, in perspective)
    const tf = c.createLinearGradient(0, top - sk, 0, top); tf.addColorStop(0, burn ? `rgb(${lerp(230, 70, burn)},${lerp(180, 45, burn)},${lerp(150, 30, burn)})` : '#efc2a4'); tf.addColorStop(1, '#d99a7c'); c.fillStyle = tf;
    c.beginPath(); c.moveTo(x0, top); c.lineTo(x0 + 90 * S, top - sk); c.lineTo(x0 + bw + 90 * S, top - sk); c.lineTo(x0 + bw, top); c.fill();
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.moveTo(x0 + bw, top); c.lineTo(x0 + bw + 90 * S, top - sk); c.lineTo(x0 + bw + 90 * S, top - sk + ep + de + fa + mu); c.lineTo(x0 + bw, top + ep + de + fa + mu); c.fill();
    const band = (y, h, c0, c1) => { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, c0); g.addColorStop(1, c1); c.fillStyle = g; c.fillRect(x0, y, bw, h); };
    band(top, ep, '#f0c0a0', '#d8957a'); const dy = top + ep; band(dy, de, '#e2878e', '#b95a66'); const fy = dy + de; band(fy, fa, '#f3d27e', '#d9a94e'); band(fy + fa, mu, '#9a2a30', '#5a1016');
    c.save(); c.beginPath(); c.rect(x0, fy, bw, fa); c.clip(); for (let i = 0; i < 40; i++) { const x = x0 + hash(i * 2.1) * bw, y = fy + hash(i * 3.7) * fa, r = (30 + 30 * hash(i)) * S; const g = c.createRadialGradient(x - r * .3, y - r * .3, r * .1, x, y, r); g.addColorStop(0, '#fff0b0'); g.addColorStop(1, '#d09a40'); c.fillStyle = g; c.strokeStyle = 'rgba(150,100,30,.6)'; c.lineWidth = 2 * S; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke(); } c.restore();
    c.strokeStyle = '#c03040'; c.lineWidth = 10 * S; c.beginPath(); c.moveTo(x0, dy + de * .7); c.bezierCurveTo(x0 + bw * .3, dy + de * .2, x0 + bw * .6, dy + de * 1.0, x0 + bw, dy + de * .55); c.stroke();
    c.strokeStyle = '#4060c0'; c.lineWidth = 8 * S; c.beginPath(); c.moveTo(x0, dy + de * .82); c.bezierCurveTo(x0 + bw * .35, dy + de * .4, x0 + bw * .62, dy + de * 1.08, x0 + bw, dy + de * .7); c.stroke();
    for (let i = 0; i < 3; i++) { const hx = x0 + bw * (.22 + i * .28); c.fillStyle = '#b8707a'; c.beginPath(); c.ellipse(hx + 40 * S, dy + de * .55, 26 * S, 70 * S, -.35, 0, TAU); c.fill(); c.strokeStyle = burn > .4 ? 'rgba(40,20,10,.9)' : '#3a2418'; c.lineWidth = 6 * S;
      c.beginPath(); c.moveTo(hx + 40 * S, dy + de * .5); c.quadraticCurveTo(hx, top - 40 * S, hx - 50 * S + Math.sin(t * 2 + i) * 10 * S, top - 240 * S * (1 - burn * .8)); c.stroke(); }
    // epidermis line wave
    c.strokeStyle = 'rgba(160,70,70,.5)'; c.lineWidth = 3 * S; c.beginPath(); for (let x = x0; x <= x0 + bw; x += 20 * S) c.lineTo(x, dy + Math.sin(x / (40 * S)) * 10 * S); c.stroke();
    if (burn) { const depth = burn * (ep + de * .8), g = c.createLinearGradient(0, top, 0, top + depth); g.addColorStop(0, 'rgba(25,12,6,.95)'); g.addColorStop(.6, 'rgba(90,30,10,.75)'); g.addColorStop(1, 'rgba(160,60,20,0)'); c.fillStyle = g; c.fillRect(x0, top, bw, depth);
      for (let i = 0; i < 6; i++) { const g2 = clamp((burn - hash(i) * .4) * 2), bx = x0 + bw * (.1 + .16 * i), br = g2 * (40 + 30 * hash(i * 3)) * S; if (br > 1) { c.fillStyle = 'rgba(255,230,190,.55)'; c.beginPath(); c.ellipse(bx, top - sk * .3, br, br * .7, 0, Math.PI, TAU); c.fill(); wetSpec(bx - br * .3, top - sk * .3 - br * .45, br * .3, br * .15, .7); } }
      for (let k = 0; k < 8; k++) { const pu = (t * .4 + k / 8) % 1, px = x0 + bw * hash(k * 5) + Math.sin(t + k) * 30 * S, py = top - sk - pu * 500 * S, pr = (40 + 120 * pu) * S, pg = c.createRadialGradient(px, py, 0, px, py, pr); pg.addColorStop(0, `rgba(80,70,70,${.4 * burn * (1 - pu)})`); pg.addColorStop(1, 'rgba(80,70,70,0)'); c.fillStyle = pg; c.fillRect(px - pr, py - pr, pr * 2, pr * 2); }
      light(cx, top, .3 * burn, [255, 150, 70], false); }
    if (fz) { c.fillStyle = `rgba(170,215,255,${.45 * fz})`; c.fillRect(x0, top, bw, fz * (ep + de + fa * .5)); c.strokeStyle = 'rgba(240,250,255,.9)'; for (let i = 0; i < 14; i++) iceGrow(x0 + bw * hash(i * 1.3), top, Math.PI / 2 + (hash(i) - .5) * .8, (ep + de) * .6, fz, i + 9, 4 * S, !FROST_CLASSIC(e));
      c.fillStyle = `rgba(240,250,255,${.85 * fz})`; c.beginPath(); c.moveTo(x0, top); c.lineTo(x0 + 90 * S, top - sk); c.lineTo(x0 + bw + 90 * S, top - sk); c.lineTo(x0 + bw, top); c.fill(); }
    if (fx === 'acid') { for (let i = 0; i < 7; i++) { const st = hash(i * 3.1) * .5, g = clamp((u - st) / (1 - st)), px = x0 + bw * (.1 + .13 * i), fall = clamp(((t - (e.at ?? .5)) - st * (e.t1 ?? 1.6)) / .35);
        if (fall < 1) { c.fillStyle = '#b6ff3a'; c.beginPath(); c.ellipse(px, lerp(top - 600 * S, top - sk * .4, fall), 12 * S, 18 * S, 0, 0, TAU); c.fill(); continue; }
        const dpt = g * (ep + de * .9), pw = (30 + 20 * hash(i)) * S; c.fillStyle = 'rgba(30,60,10,.9)'; c.beginPath(); c.moveTo(px - pw, top); c.quadraticCurveTo(px - pw * .6, top + dpt, px, top + dpt); c.quadraticCurveTo(px + pw * .6, top + dpt, px + pw, top); c.fill();
        c.fillStyle = 'rgba(180,255,60,.5)'; c.beginPath(); c.ellipse(px, top + dpt * .9, pw * .5, 8 * S, 0, 0, TAU); c.fill();
        for (let k = 0; k < 4; k++) { const bp = (t * 1.5 + k / 4 + i) % 1; bubble(px + (hash(k + i) - .5) * pw, top + dpt - bp * dpt - 10 * S, (5 + 6 * hash(k)) * S, 1 - bp); } } }
    if (fx === 'radiation') { c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 14; i++) { const p = (t * .8 + hash(i * 5)) % 1, x = x0 + bw * hash(i * 3); c.strokeStyle = `rgba(170,255,90,${.8 * u * (1 - p)})`; c.lineWidth = 4 * S; c.beginPath(); c.moveTo(x, top - 300 * S + p * 1500 * S); c.lineTo(x - 20 * S, top - 380 * S + p * 1500 * S); c.stroke();
        c.fillStyle = `rgba(200,255,140,${.5 * u * (1 - p)})`; c.beginPath(); c.arc(x, top - 300 * S + p * 1500 * S, 9 * S, 0, TAU); c.fill(); } c.restore(); }
    wetSpec(x0 + bw * .35, top - sk * .55, bw * .3, sk * .12, burn ? .1 : .35); return; }
  if (kind === 'alveoli') { macroBg(t, S, ['#3a0c14', '#12030a']); const br = 1 + .05 * Math.sin(t * 2.2), cr = fx === 'crush' ? u : 0, fl = fx === 'fluid' ? u : 0;
    const tree = [[cx, cy - 700 * S, cx, cy - 300 * S, 70]], tips = []; const grow = (x, y, a, l, w, d) => { const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; tree.push([x, y, x2, y2, w]); if (d >= 3) { tips.push([x2, y2]); return; } const sp = .62 * Math.pow(.62, d); grow(x2, y2, a - sp, l * .8, w * .7, d + 1); grow(x2, y2, a + sp, l * .8, w * .7, d + 1); };
    grow(cx, cy - 300 * S, Math.PI / 2 - 1.0, 300 * S, 48 * S, 0); grow(cx, cy - 300 * S, Math.PI / 2 + 1.0, 300 * S, 48 * S, 0);
    for (const [x1, y1, x2, y2, w] of tree) { const ww = typeof w === 'number' && w > 60 ? w * S : w; const g = c.createLinearGradient(x1 - ww, y1, x1 + ww, y1); g.addColorStop(0, '#7a2834'); g.addColorStop(.45, '#e88a96'); g.addColorStop(1, '#6a1e2a'); c.strokeStyle = g; c.lineCap = 'round'; c.lineWidth = ww; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
    tips.forEach(([tx, ty], j) => { for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + j, d = (55 + 25 * hash(j * 7 + k)) * S, x = tx + Math.cos(a) * d, y = ty + Math.sin(a) * d, r = (48 + 18 * hash(j + k * 3)) * S * br, pop = fx === 'rupture' && hash(j * 11 + k) < u * .6;
      if (pop) { c.strokeStyle = 'rgba(230,140,150,.8)'; c.lineWidth = 4 * S; for (let q = 0; q < 5; q++) { const qa = q / 5 * TAU; c.beginPath(); c.moveTo(x + Math.cos(qa) * r * .4, y + Math.sin(qa) * r * .4); c.lineTo(x + Math.cos(qa + .3) * r * 1.1, y + Math.sin(qa + .3) * r * 1.1); c.stroke(); } continue; }
      c.save(); c.translate(x, y); c.scale(1 + .25 * cr, 1 - .6 * cr); const g = c.createRadialGradient(-r * .35, -r * .35, r * .1, 0, 0, r); g.addColorStop(0, cr ? '#e07a86' : '#ffc4cc'); g.addColorStop(.6, cr ? '#a03a4a' : '#ee8a98'); g.addColorStop(1, '#8a2a3a'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
      if (fl) { c.save(); c.beginPath(); c.arc(0, 0, r * .96, 0, TAU); c.clip(); c.fillStyle = 'rgba(120,170,230,.65)'; c.fillRect(-r, r - fl * 2 * r + Math.sin(t * 3 + k) * 4 * S, r * 2, r * 2); c.restore(); }
      c.strokeStyle = 'rgba(200,30,40,.55)'; c.lineWidth = 2.5 * S; c.beginPath(); for (let q = 0; q <= 12; q++) { const qa = q / 12 * Math.PI * 1.6 + k; c.lineTo(Math.cos(qa) * r * (.4 + .5 * hash(q + k)), Math.sin(qa) * r * (.4 + .5 * hash(q * 2 + k))); } c.stroke();
      wetSpec(-r * .35, -r * .4, r * .35, r * .2, .6); c.restore(); } });
    if (cr) { c.fillStyle = `rgba(255,80,70,${.85 * Math.min(1, u * 2)})`; for (const [ax, ang] of [[cx - W * .42, 0], [cx + W * .42, Math.PI]]) for (let i = -2; i <= 2; i++) { c.save(); c.translate(ax + Math.cos(ang) * 20 * S * Math.sin(t * 9), cy + i * 200 * S); c.rotate(ang); c.beginPath(); c.moveTo(18 * S, 0); c.lineTo(-10 * S, -16 * S); c.lineTo(-10 * S, 16 * S); c.fill(); c.fillRect(-60 * S, -5 * S, 52 * S, 10 * S); c.restore(); } }
    return; }
  if (kind === 'bone') { macroBg(t, S, ['#3a1a10', '#0c0504']); const R = 420 * S, loss = fx === 'loss' ? u : 0, fr = fx === 'fracture' ? u : 0; c.save(); c.translate(cx, cy);
    if (fr) c.translate(0, 0); const half = sgn => { c.save(); if (fr) c.translate(sgn * fr * 40 * S, sgn * fr * 18 * S);
      c.beginPath(); c.rect(sgn < 0 ? -R * 1.3 : 0 - (fr ? 0 : R * 1.3), -R * 1.3, fr ? R * 1.3 : R * 2.6, R * 2.6); if (fr) c.clip();
      const mg = c.createRadialGradient(0, 0, 0, 0, 0, R); mg.addColorStop(0, '#b0402a'); mg.addColorStop(1, '#6a1a10'); c.fillStyle = mg; c.beginPath(); c.arc(0, 0, R * .82, 0, TAU); c.fill();
      const pts = []; const Rr = rng(5); for (let i = 0; i < 130; i++) { const a = Rr() * TAU, d = Math.sqrt(Rr()) * R * .78; pts.push([Math.cos(a) * d, Math.sin(a) * d, Rr()]); }
      c.strokeStyle = '#f2e6c8'; c.lineCap = 'round'; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) { const [x1, y1, h1] = pts[i], [x2, y2, h2] = pts[j], dd = Math.hypot(x2 - x1, y2 - y1); if (dd > 110 * S) continue; const keep = (h1 + h2) / 2; if (keep < loss * .6) continue;
        c.lineWidth = (10 - 7 * loss) * S * (.6 + .6 * keep); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
      const cg = c.createRadialGradient(0, 0, R * .8, 0, 0, R); cg.addColorStop(0, '#fff6e0'); cg.addColorStop(.5, '#e8d8b0'); cg.addColorStop(1, '#a89060'); c.strokeStyle = cg; c.lineWidth = R * (.2 - .08 * loss); c.beginPath(); c.arc(0, 0, R * .9, 0, TAU); c.stroke();
      wetSpec(-R * .35, -R * .7, R * .35, R * .08, .5); c.restore(); };
    if (fr) { half(-1); half(1); c.strokeStyle = `rgba(20,8,4,${fr})`; c.lineWidth = 6 * S; c.beginPath(); for (let y = -R; y <= R; y += 40 * S) c.lineTo(Math.sin(y * .05) * 18 * S, y); c.stroke(); } else half(0);
    c.restore(); }
};
// realistic hardware (REAL look): cylinder/sphere shading, a hot rim from the planet's glow, specular highlights, glowing ports.
const metal = (x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
const E_airshipReal = (e, t) => { const k = (e.s || 100) * K / 100, rim = e.rim || '255,170,90'; c.save(); c.translate(e.x + Math.sin(t * .6) * 8 * K, e.y + Math.sin(t * .9) * 6 * K); c.rotate(Math.sin(t * .5) * .02);
  // cables and gondola first (behind the envelope's belly)
  c.strokeStyle = '#2e3138'; c.lineWidth = 2.2 * k; for (const sx of [-70, -25, 25, 70]) { c.beginPath(); c.moveTo(sx * k, 48 * k); c.lineTo(sx * .55 * k, 94 * k); c.stroke(); }
  c.fillStyle = metal(0, 88 * k, 0, 126 * k, [[0, '#cfd3da'], [.45, '#8d939e'], [1, '#3a3e46']]); c.beginPath(); c.roundRect(-64 * k, 88 * k, 128 * k, 38 * k, 12 * k); c.fill();
  c.fillStyle = `rgba(${rim},.55)`; c.fillRect(-60 * k, 122 * k, 120 * k, 3 * k);
  for (let i = 0; i < 6; i++) { const wx = -52 * k + i * 19 * k; c.fillStyle = '#ffd48a'; c.shadowColor = '#ffb347'; c.shadowBlur = 12 * k; c.beginPath(); c.roundRect(wx, 99 * k, 11 * k, 12 * k, 2 * k); c.fill(); } c.shadowBlur = 0;
  light(0, 105 * k, .22, [255, 200, 120], false);
  // fins
  for (const sy of [-1, 1]) { c.fillStyle = metal(-230 * k, 0, -170 * k, 0, [[0, '#5b6070'], [1, '#a8aebc']]); c.beginPath(); c.moveTo(-160 * k, sy * 12 * k); c.lineTo(-232 * k, sy * 56 * k); c.lineTo(-222 * k, sy * 6 * k); c.closePath(); c.fill(); }
  // envelope: a lit cylinder seen side-on, dark belly lit warm by the clouds below, cool sky on top
  c.save(); c.beginPath(); c.ellipse(0, 0, 195 * k, 60 * k, 0, 0, TAU); c.clip();
  c.fillStyle = metal(0, -60 * k, 0, 60 * k, [[0, '#9aa4b8'], [.18, '#eef1f6'], [.32, '#d9dde6'], [.7, '#8e96a6'], [.92, '#5c5f66'], [1, `rgb(${rim})`]]); c.fillRect(-200 * k, -62 * k, 400 * k, 124 * k);
  const ends = c.createRadialGradient(0, 0, 120 * k, 0, 0, 200 * k); ends.addColorStop(0, 'rgba(0,0,0,0)'); ends.addColorStop(1, 'rgba(10,12,20,.5)'); c.save(); c.scale(1, .31); c.fillStyle = ends; c.fillRect(-200 * k, -200 * k, 400 * k, 400 * k); c.restore();
  c.strokeStyle = 'rgba(40,46,60,.18)'; c.lineWidth = 1.5 * k; for (let i = -5; i <= 5; i++) { c.beginPath(); c.ellipse(0, 0, 195 * k * Math.cos(i * .27), 60 * k, 0, -Math.PI / 2, Math.PI / 2); c.stroke(); }
  for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(-195 * k, i * 15 * k); c.quadraticCurveTo(0, i * 17 * k, 195 * k, i * 15 * k); c.globalAlpha = .35; c.stroke(); } c.globalAlpha = 1;
  const sp = c.createLinearGradient(-120 * k, 0, 140 * k, 0); sp.addColorStop(0, 'rgba(255,255,255,0)'); sp.addColorStop(.55, 'rgba(255,255,255,.55)'); sp.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = sp; c.beginPath(); c.ellipse(20 * k, -36 * k, 150 * k, 7 * k, 0, 0, TAU); c.fill(); c.restore();
  c.strokeStyle = `rgba(${rim},.5)`; c.lineWidth = 2 * k; c.beginPath(); c.ellipse(0, 0, 195 * k, 60 * k, 0, .15 * Math.PI, .85 * Math.PI); c.stroke();
  const nav = Math.sin(t * 5) > .6; if (nav) { c.fillStyle = '#ff4646'; c.beginPath(); c.arc(-232 * k, -56 * k, 3.5 * k, 0, TAU); c.fill(); light(-232 * k, -56 * k, .18, [255, 80, 70], false); }
  c.restore(); };
const E_probeReal = (e, t) => { const { x, y } = e, k = (e.s || 100) * K / 100, rim = e.rim || '255,150,70'; c.save(); c.translate(x, y);
  const sh = c.createRadialGradient(0, 10 * k, 10 * k, 0, 10 * k, 110 * k); sh.addColorStop(0, 'rgba(10,4,0,.7)'); sh.addColorStop(1, 'rgba(10,4,0,0)'); c.save(); c.scale(1, .16); c.fillStyle = sh; c.beginPath(); c.arc(0, 60 * k, 110 * k, 0, TAU); c.fill(); c.restore();
  // landing ring: a crushed metal torus
  c.fillStyle = metal(0, -12 * k, 0, 16 * k, [[0, '#d8d2c4'], [.35, '#8e877a'], [.8, '#3b362f'], [1, `rgb(${rim})`]]); c.beginPath(); c.ellipse(0, 2 * k, 82 * k, 16 * k, 0, 0, TAU); c.fill();
  c.fillStyle = '#2a2620'; c.beginPath(); c.ellipse(0, -2 * k, 60 * k, 8 * k, 0, 0, TAU); c.fill();
  c.strokeStyle = metal(-70 * k, 0, 70 * k, 0, [[0, '#4a453d'], [.5, '#bdb6a8'], [1, '#4a453d']]); c.lineWidth = 6 * k; for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 68 * k, -4 * k); c.lineTo(sx * 30 * k, -40 * k); c.stroke(); }
  // pressure sphere: hard light from upper left, hot glow from the ground on its lower right
  const hg = c.createRadialGradient(-16 * k, -66 * k, 3 * k, 0, -50 * k, 44 * k); hg.addColorStop(0, '#fbf8f0'); hg.addColorStop(.25, '#cfc8b8'); hg.addColorStop(.75, '#6d665a'); hg.addColorStop(1, '#2c2822'); c.fillStyle = hg; c.beginPath(); c.arc(0, -50 * k, 40 * k, 0, TAU); c.fill();
  const rg = c.createRadialGradient(18 * k, -30 * k, 10 * k, 10 * k, -40 * k, 44 * k); rg.addColorStop(.6, `rgba(${rim},0)`); rg.addColorStop(1, `rgba(${rim},.6)`); c.fillStyle = rg; c.beginPath(); c.arc(0, -50 * k, 40 * k, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(30,26,20,.45)'; c.lineWidth = 1.6 * k; for (const yy of [-64, -50, -36]) { const hw = Math.sqrt(Math.max(0, 1600 - (yy + 50) ** 2)) * k; c.beginPath(); c.ellipse(0, yy * k, hw, hw * .18, 0, 0, Math.PI); c.stroke(); }
  // antenna mast and dish
  c.fillStyle = metal(-7 * k, 0, 7 * k, 0, [[0, '#6e685e'], [.5, '#e6e0d4'], [1, '#5a554c']]); c.fillRect(-6 * k, -118 * k, 12 * k, 30 * k);
  c.fillStyle = metal(-32 * k, 0, 32 * k, 0, [[0, '#7c766b'], [.4, '#f2ece0'], [1, '#625c52']]); c.beginPath(); c.ellipse(0, -122 * k, 32 * k, 9 * k, 0, 0, TAU); c.fill();
  const alive = !(e.dead != null && t > e.dead), on = alive && Math.sin(t * 6) > 0; c.fillStyle = on ? '#9dffbe' : 'rgba(120,255,160,.12)'; if (on) { c.shadowColor = '#7dffa8'; c.shadowBlur = 14 * k; } c.beginPath(); c.arc(22 * k, -60 * k, 5 * k, 0, TAU); c.fill(); c.shadowBlur = 0; if (on) light(22 * k, -60 * k, .16, [120, 255, 170], false);
  if (e.cook && t > 0) { const h = clamp(t / e.cook), cg = c.createRadialGradient(0, -40 * k, 0, 0, -50 * k, 46 * k); cg.addColorStop(0, `rgba(255,120,40,${.15 * h})`); cg.addColorStop(1, `rgba(255,70,20,${.55 * h})`); c.fillStyle = cg; c.beginPath(); c.arc(0, -50 * k, 40 * k, 0, TAU); c.fill(); }
  c.restore(); };
const E_rocketReal = (e, t) => { const k = (e.s || 100) * K / 100; c.save(); c.translate(e.x + (e.vx || 0) * t, e.y + (e.vy || 0) * t); c.rotate(e.rot || 0);
  const fl = 1 + .18 * Math.sin(t * 40) + .08 * Math.sin(t * 73); light(0, 90 * k, .7, [255, 180, 100], false);
  const pl = c.createLinearGradient(0, 60 * k, 0, (60 + 150 * fl) * k); pl.addColorStop(0, 'rgba(255,250,235,.95)'); pl.addColorStop(.25, 'rgba(255,190,90,.8)'); pl.addColorStop(1, 'rgba(255,90,30,0)');
  c.fillStyle = pl; c.beginPath(); c.moveTo(-18 * k, 60 * k); c.quadraticCurveTo(-30 * k * fl, 120 * k, 0, (60 + 150 * fl) * k); c.quadraticCurveTo(30 * k * fl, 120 * k, 18 * k, 60 * k); c.fill();
  for (const sx of [-1, 1]) { c.fillStyle = metal(sx * 22 * k, 0, sx * 44 * k, 0, [[0, '#9a9fa8'], [1, '#2c2f36']]); c.beginPath(); c.moveTo(sx * 22 * k, 26 * k); c.lineTo(sx * 42 * k, 66 * k); c.lineTo(sx * 22 * k, 60 * k); c.fill(); }
  c.fillStyle = metal(-24 * k, 0, 24 * k, 0, [[0, '#3a3e46'], [.3, '#f4f6fa'], [.45, '#dfe3ea'], [1, '#4a4f59']]); c.beginPath(); c.moveTo(0, -84 * k); c.quadraticCurveTo(26 * k, -44 * k, 22 * k, 60 * k); c.lineTo(-22 * k, 60 * k); c.quadraticCurveTo(-26 * k, -44 * k, 0, -84 * k); c.fill();
  c.fillStyle = 'rgba(20,22,28,.55)'; c.fillRect(-23 * k, 18 * k, 46 * k, 4 * k); c.fillRect(-21 * k, -30 * k, 42 * k, 3 * k);
  c.fillStyle = metal(-14 * k, 54 * k, 14 * k, 54 * k, [[0, '#2a2a2e'], [.5, '#7a7d85'], [1, '#2a2a2e']]); c.fillRect(-14 * k, 58 * k, 28 * k, 8 * k);
  c.restore(); };
// space station (auto-upgrade 2026-12-29), the 2D version of the 3D B.station: truss, 8 copper solar wings that turn with the
// Sun, white radiators, the module stack seen at an angle, blinking position lights and an optional ammonia `leak`
E.station = (e, t) => { const q = (e.s || 600) * K / 4.2, tl = e.tilt ?? .42, cy = Math.cos(tl), sy2 = Math.sin(tl), yw = e.yaw ?? -.55, cx = Math.cos(yw), sxw = Math.sin(yw);
  const P = (x, y, z) => [(x * cx + z * sxw) * q, (-y * cy + (-x * sxw + z * cx) * sy2 * .9) * q];
  c.save(); c.translate(e.x, e.y); c.rotate(e.rot || 0); const poly = (pts, fill, stroke) => { c.beginPath(); pts.forEach(([x, y, z], i) => { const [X, Y] = P(x, y, z); i ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = Math.max(1, q * .006); c.stroke(); } };
  const a = -(e.tilt ?? .42) * .7 + .35 * Math.sin((e.track ?? .08) * t * TAU), ca = Math.cos(a), sa = Math.sin(a);
  for (const sx of [-1, 1]) for (const ox of [-.3, .3]) for (const s2 of [-1, 1]) { const x0 = sx * 1.78 + ox - .21, x1 = x0 + .42, y0 = s2 * .1, y1 = s2 * 1.65;
    const pts = [[x0, y0 * ca, y0 * sa], [x1, y0 * ca, y0 * sa], [x1, y1 * ca, y1 * sa], [x0, y1 * ca, y1 * sa]], sh = .55 + .45 * Math.abs(ca);
    const [X0, Y0] = P(x0, y0 * ca, y0 * sa), [X1, Y1] = P(x0, y1 * ca, y1 * sa), gr = c.createLinearGradient(X0, Y0, X1, Y1);
    gr.addColorStop(0, `rgb(${120 * sh | 0},${66 * sh | 0},${26 * sh | 0})`); gr.addColorStop(.5, `rgb(${190 * sh | 0},${118 * sh | 0},${52 * sh | 0})`); gr.addColorStop(1, `rgb(${110 * sh | 0},${60 * sh | 0},${24 * sh | 0})`); poly(pts, gr, 'rgba(30,14,4,.8)'); c.strokeStyle = 'rgba(30,14,4,.45)'; c.lineWidth = Math.max(1, q * .004); for (let g2 = 1; g2 < 16; g2++) { const yy = y0 + (y1 - y0) * g2 / 16, [A1, A2] = P(x0, yy * ca, yy * sa), [B1, B2] = P(x1, yy * ca, yy * sa); c.beginPath(); c.moveTo(A1, A2); c.lineTo(B1, B2); c.stroke(); } }
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const a0 = .03 + k * .43, a1 = a0 + .42, cs = Math.cos(.9), sn = Math.sin(.9); poly([[sx * .78 - .13, -.07 - a0 * cs, -a0 * sn], [sx * .78 + .13, -.07 - a0 * cs, -a0 * sn], [sx * .78 + .13, -.07 - a1 * cs, -a1 * sn], [sx * .78 - .13, -.07 - a1 * cs, -a1 * sn]], '#e9e7e1', 'rgba(60,60,60,.5)'); }
  const tube = (z0, z1, col, xo = 0, r = .12) => { const [X0, Y0] = P(xo, .02, z0), [X1, Y1] = P(xo, .02, z1), ang = Math.atan2(Y1 - Y0, X1 - X0), nx = -Math.sin(ang), ny = Math.cos(ang), w = r * q;
    const gr = c.createLinearGradient(X0 - nx * w, Y0 - ny * w, X0 + nx * w, Y0 + ny * w); gr.addColorStop(0, '#5d5a55'); gr.addColorStop(.35, col); gr.addColorStop(.55, '#ffffff'); gr.addColorStop(1, '#6e6a63');
    c.strokeStyle = gr; c.lineCap = 'butt'; c.lineWidth = 2 * w; c.beginPath(); c.moveTo(X0, Y0); c.lineTo(X1, Y1); c.stroke(); c.fillStyle = '#d8d5ce'; c.beginPath(); c.ellipse(X1, Y1, w * .35, w, ang, 0, TAU); c.fill(); };
  poly([[-2.1, .065, 0], [2.1, .065, 0], [2.1, -.065, 0], [-2.1, -.065, 0]], '#8a8e94', '#2b2e33');
  c.strokeStyle = 'rgba(30,32,36,.8)'; c.lineWidth = Math.max(1, q * .008); for (let i = 0; i <= 28; i++) { const x = -2.1 + i * 4.2 / 28, [X0, Y0] = P(x, .065, 0), [X1, Y1] = P(x + 4.2 / 28, -.065, 0); c.beginPath(); c.moveTo(X0, Y0); c.lineTo(X1, Y1); c.stroke(); }
  const mods = [[-1.95, -1.5, '#e6e3dc', 0, .1], [-1.5, -1.0, '#ecebe6', 0, .11], [-1.0, -.7, '#d6cbb0', 0, .12], [-.7, -.14, '#efede8', 0, .125], [-.14, .3, '#d9cfb6', 0, .12], [.3, .65, '#d6cbb0', 0, .12], [.65, 1.18, '#ecebe6', 0, .1], [-.08, .28, '#ecebe6', .3, .1], [-.08, .28, '#ecebe6', -.3, .1]];
  for (const m of mods) tube(...m);
  if (e.lights !== false) [[2.1, 0, 0, '255,60,60'], [-2.1, 0, 0, '60,255,110'], [0, .14, -1.95, '255,255,255']].forEach(([x, y, z, col], i) => { if (((t * 1.1 + i * .37) % 1) < .12) { const [X, Y] = P(x, y, z), gg = c.createRadialGradient(X, Y, 0, X, Y, q * .08); gg.addColorStop(0, `rgba(${col},1)`); gg.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gg; c.fillRect(X - q * .08, Y - q * .08, q * .16, q * .16); } });
  if (e.leak != null && t > e.leak) { const on = t - e.leak, R = rng(e.seed || 11); c.fillStyle = 'rgba(235,245,255,.85)';
    for (let i = 0; i < 160; i++) { const vx = R() * 2 - 1, vy = R() * 2 - 1, ph = R(), u = (on * .6 + ph) % 1, d = u * 1.8 * Math.min(1, on * 1.5), [X, Y] = P(.78 + vx * .2 * d + .8 * d, -.6 + vy * .2 * d + .38 * d, .35 + .3 * d);
      c.globalAlpha = .85 * (1 - u) * Math.min(1, on * 2); c.beginPath(); c.arc(X, Y, q * .012 * (1 + u), 0, TAU); c.fill(); } c.globalAlpha = 1; }
  c.restore(); };
E.probe = (e, t) => realOn(e) ? E_probeReal(e, t) : E_probeToon(e, t);
E.airship = (e, t) => realOn(e) ? E_airshipReal(e, t) : E_airshipToon(e, t);
E.rocket = (e, t) => realOn(e) ? E_rocketReal(e, t) : E_rocketToon(e, t);

// ───────── overlays (screen space) ─────────
function rich(txt, x, y, size, align = 'center') {   // *word* = yellow, !word! = red
  const parts = txt.split(/(\*[^*]+\*|![^!]+!)/).filter(Boolean).map(p => p[0] === '*' ? [p.slice(1, -1), T.y] : p[0] === '!' ? [p.slice(1, -1), T.r] : [p, T.ink]);
  c.font = A(size); const w = parts.reduce((s, [p]) => s + c.measureText(p).width, 0);
  let cx = align === 'center' ? x - w / 2 : x; c.textBaseline = 'middle';
  for (const [p, col] of parts) { c.fillStyle = 'rgba(0,0,0,.6)'; c.fillText(p, cx + 3 * K, y + 4 * K); c.fillStyle = col; c.fillText(p, cx, y); cx += c.measureText(p).width; }
  return w;
}
const O = {};
// shrink a font size until the text fits maxW pixels (portrait frames are narrow)
const fitA = (txt, size, maxW = W * .9, font = A) => { c.font = font(size); const w = c.measureText(txt).width; return w > maxW ? size * maxW / w : size; };
O.caption = (e, t) => { const d = e.dur ?? 2, a = seg(t, 0, .15) * (1 - seg(t, d - .18, d)); if (a <= 0) return; c.globalAlpha = a; c.save();
  const y = (e.y ?? (PORTRAIT ? .24 : .87)) * H, s = .86 + .14 * back(seg(t, 0, .28)); c.translate(W / 2, y); c.scale(s, s); const ct = e.text.toUpperCase(); rich(ct, 0, 0, fitA(ct.replace(/[*!]/g, ''), e.size || (PORTRAIT ? 92 : 74))); c.restore(); c.globalAlpha = 1; };
O.title = (e, t) => { const d = e.dur ?? 3, a = eo(seg(t, 0, .4)) * (1 - seg(t, d - .3, d)); if (a <= 0) return; c.globalAlpha = a;
  const x = (PORTRAIT ? 70 : 90) * K + (1 - a) * -40 * K, y = (PORTRAIT ? 240 : 120) * K; c.font = A(fitA(e.text, PORTRAIT ? 150 : 120, W - 2 * x)); c.fillStyle = T.ink; c.textBaseline = 'alphabetic'; c.fillText(e.text, x, y + 50 * K);
  c.fillStyle = T.y; c.fillRect(x, y + 70 * K, 120 * K * a, 6 * K); c.font = F(700, 26); c.fillStyle = T.sub; c.fillText(e.sub || '', x, y + 112 * K); c.globalAlpha = 1; };
O.tag = (e, t) => { const a = eo(seg(t, 0, .3)); if (a <= 0) return; c.globalAlpha = a; c.font = F(800, 22); const w = c.measureText(e.text).width + 40 * K;
  const x = (e.x ?? .03) * W, y = (e.y ?? .04) * H; c.fillStyle = T.panel; c.beginPath(); c.roundRect(x, y, w, 46 * K, 23 * K); c.fill(); c.fillStyle = T.y; c.beginPath(); c.arc(x + 20 * K, y + 23 * K, 6 * K, 0, TAU); c.fill();
  c.fillStyle = T.ink; c.textBaseline = 'middle'; c.fillText(e.text, x + 34 * K, y + 24 * K); c.globalAlpha = 1; };
// you: the red "YOU" label with an arrow. The arrow follows its target live (default: the astronaut in the shot) and stops at
// the helmet's edge, so it keeps pointing at YOU through camera pushes, drift, hops and tumbles. track: false = the old fixed point x, y.
O.you = (e, t) => { const p = eo(seg(t, 0, .5)); if (p <= 0) return; const d = e.dur ?? 99, out = 1 - seg(t, d - .25, d); c.globalAlpha = out; let x = e.x * K0, y = e.y * K0; const lx = (e.lx ?? e.x - 260) * K0, ly = (e.ly ?? e.y - 230) * K0;
  const tq = e.track === false ? null : tgtHead(tgt(e.target ?? 'you')); if (tq) { const an = Math.atan2(ly - tq[1], lx - tq[0]); x = tq[0] + Math.cos(an) * tq[2] + 18 * K; y = tq[1] + Math.sin(an) * tq[2] + 18 * K; }
  if (AUD && AUD.cur) AUD.cur.tip = [Math.round(x - 6 * K), Math.round(y - 6 * K), tq ? 1 : 0];
  c.strokeStyle = T.r; c.lineWidth = 9 * K; c.lineCap = 'round'; c.beginPath();
  const cx = lx + 40 * K, cy = (ly + y) / 2 + 40 * K, N = 30; for (let i = 0; i <= N * p; i++) { const u = i / N, px = (1 - u) ** 2 * lx + 2 * (1 - u) * u * cx + u * u * (x - 18 * K), py = (1 - u) ** 2 * (ly + 30 * K) + 2 * (1 - u) * u * cy + u * u * (y - 18 * K); i ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke();
  if (p > .95) { const a = Math.atan2(y - cy, x - cx); c.fillStyle = T.r; c.beginPath(); c.moveTo(x - 6 * K, y - 6 * K); c.lineTo(x - 6 * K - Math.cos(a - .5) * 34 * K, y - 6 * K - Math.sin(a - .5) * 34 * K); c.lineTo(x - 6 * K - Math.cos(a + .5) * 34 * K, y - 6 * K - Math.sin(a + .5) * 34 * K); c.closePath(); c.fill(); }
  c.save(); c.translate(lx, ly); const s = back(seg(t, 0, .35)); c.scale(s, s); c.font = A(96); c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = 'rgba(0,0,0,.5)'; c.fillText(e.text || 'YOU', 4 * K, 5 * K); c.fillStyle = T.r; c.fillText(e.text || 'YOU', 0, 0); c.textAlign = 'left'; c.restore(); c.globalAlpha = 1; };
O.pill = (e, t) => { const p = eo(seg(t, 0, .35)); if (p <= 0) return; const out = e.dur ? 1 - seg(t, e.dur - .25, e.dur) : 1; c.globalAlpha = Math.min(p, out);
  c.font = F(800, e.size || 30); const tw = c.measureText(e.text).width, w = tw + 56 * K, h = 64 * K, x = e.x * W - (e.align === 'right' ? w : 0) + (1 - p) * 60 * K, y = e.y * H;
  const red = e.tone === 'red'; c.fillStyle = red ? 'rgba(170,22,18,.94)' : T.panel; c.beginPath(); c.roundRect(x, y, w, h, 14 * K); c.fill(); c.strokeStyle = red ? '#ff6a5e' : T.line; c.lineWidth = 2 * K; c.stroke();
  c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(e.text, x + 28 * K, y + h / 2 + 1); c.globalAlpha = 1; };
// stamp slams in on a damped spring with a little squash on impact (spring: false = the old ease-out slam)
O.stamp = (e, t) => { const d = e.dur ?? 99; const [sx, sy] = e.spring === false ? [lerp(2.4, 1, eo(seg(t, 0, .22))), lerp(2.4, 1, eo(seg(t, 0, .22)))] : squash(t, 2.4, e.stiff ?? 26, e.damp ?? .6, e.squash ?? .3), a = seg(t, 0, .1) * (1 - seg(t, d - .2, d)); c.save(); c.globalAlpha = a; c.translate(e.x * W, e.y * H); c.rotate(e.rot ?? -.12); c.scale(sx, sy);
  c.font = A(fitA(e.text, e.size || 92, W * .72)); const w = c.measureText(e.text).width, col = e.tone === 'yellow' ? T.y : e.tone === 'green' ? T.green : T.r; c.strokeStyle = col; c.lineWidth = 8 * K; c.strokeRect(-w / 2 - 30 * K, -62 * K, w + 60 * K, 124 * K);
  c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e.text, 0, 6 * K); c.textAlign = 'left'; c.restore(); };
O.big = (e, t) => { const d = e.dur ?? 99, a = seg(t, 0, .12) * (1 - seg(t, d - .2, d)); if (a <= 0) return; c.save(); c.globalAlpha = a; c.translate((e.x ?? .5) * W, (e.y ?? .45) * H); const [sx, sy] = e.spring === false ? [.7 + .3 * back(seg(t, 0, .3)), .7 + .3 * back(seg(t, 0, .3))] : squash(t, .7, e.stiff ?? 16, e.damp ?? .42, e.squash ?? .12); c.scale(sx, sy);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = A(fitA(e.text, e.size || 260, W * .92)); c.fillStyle = 'rgba(0,0,0,.5)'; c.fillText(e.text, 6 * K, 8 * K); c.fillStyle = e.tone === 'red' ? T.r : e.tone === 'yellow' ? T.y : T.ink; c.fillText(e.text, 0, 0);
  if (e.sub) { c.font = F(800, 32); const sw = c.measureText(e.sub).width, sy = (e.size || 260) * .64 * K; c.fillStyle = 'rgba(6,8,16,.72)'; c.beginPath(); c.roundRect(-sw / 2 - 22 * K, sy - 28 * K, sw + 44 * K, 56 * K, 12 * K); c.fill(); c.fillStyle = T.ink; c.fillText(e.sub, 0, sy + 1); } c.restore(); };
// numbers on screen: decimals 'auto' (the default when from/to aren't whole numbers) keeps 3 significant figures without noise:
// 70,000 · 812 · 81.4 · 8.14 · 0.7. A fixed number of decimals still works.
function fmtNum(v, dec, from, to) { if (dec == null && (!Number.isInteger(+from || 0) || !Number.isInteger(+to || 0))) dec = 'auto';
  if (dec === 'auto') { const a = Math.abs(v); const dd = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : a >= .1 ? 2 : 3; const s = v.toFixed(dd); return (dd ? s.replace(/\.?0+$/, '') : Math.round(v).toLocaleString('en-US')) || '0'; }
  return dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-US'); }
// log: true counts on a log scale (each step ×10 takes the same time), so 70,000 g → 0.7 g reads as 70,000 · 7,000 · 700 · 70 · 7 · 0.7
const countTo = (from, to, u, log) => log && from > 0 && to > 0 ? Math.exp(lerp(Math.log(from), Math.log(to), u)) : lerp(from, to, u);
function panel(x, y, w, h, red) { c.fillStyle = T.panel; c.beginPath(); c.roundRect(x, y, w, h, 18 * K); c.fill(); c.strokeStyle = red ? T.r : T.line; c.lineWidth = 2 * K; c.stroke(); }
O.counter = (e, t) => { const a = seg(t, 0, .3); if (a <= 0) return; const v = countTo(e.from, e.to, eio(seg(t, e.t1a ?? 0, e.t1 ?? 2)), e.log); c.globalAlpha = a;
  const x = e.x * W, y = e.y * H; panel(x, y, 330 * K, 150 * K); c.font = F(700, 20); c.fillStyle = T.sub; c.textBaseline = 'top'; c.fillText(e.label, x + 26 * K, y + 22 * K);
  const txt = fmtNum(v, e.decimals, e.from, e.to); c.font = A(72); c.fillStyle = e.col || T.ink; c.fillText(txt, x + 26 * K, y + 52 * K); const nw = c.measureText(txt).width;
  c.font = F(800, 30); c.fillStyle = T.sub; c.fillText(e.unit || '', x + 40 * K + nw, y + 88 * K); c.globalAlpha = 1; };
// gauge: a half-dial from min (left) to max (right) that always sweeps clockwise over the top. decimals ('auto' by default for
// non-whole values), mark: {v, label} draws a red tick (e.g. the escape speed) so the needle visibly passes or stops short of it.
O.gauge = (e, t) => { const a = eo(seg(t, 0, .35)); if (a <= 0) return; const d = e.dur ?? 99, out = 1 - seg(t, d - .25, d); const x = e.x * W, y = e.y * H, r = (e.r || 170) * K, mn = e.min ?? 0, mx = e.max ?? 1,
    p = eo(seg(t, e.t1a ?? .2, e.t1 ?? 1.4)), v = lerp(e.from ?? mn, e.to, p), u = clamp((v - mn) / ((mx - mn) || 1));
  c.globalAlpha = a * out; panel(x - r - 40 * K, y - r - 50 * K, r * 2 + 80 * K, r + 170 * K);
  c.lineWidth = 22 * K; c.lineCap = 'butt'; c.strokeStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.arc(x, y, r, Math.PI, TAU); c.stroke();
  const gg = c.createLinearGradient(x - r, 0, x + r, 0); gg.addColorStop(0, T.cyan); gg.addColorStop(.6, T.y); gg.addColorStop(1, T.r); c.strokeStyle = gg; if (u > .001) { c.beginPath(); c.arc(x, y, r, Math.PI, Math.PI + Math.PI * u); c.stroke(); }
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3 * K; for (let i = 0; i <= 10; i++) { const ta = Math.PI + Math.PI * i / 10, l = i % 5 ? 10 : 18; c.beginPath(); c.moveTo(x + Math.cos(ta) * (r - 16 * K), y + Math.sin(ta) * (r - 16 * K)); c.lineTo(x + Math.cos(ta) * (r - (16 + l) * K), y + Math.sin(ta) * (r - (16 + l) * K)); c.stroke(); }
  if (e.mark) { const mu = clamp((e.mark.v - mn) / ((mx - mn) || 1)), ma = Math.PI + Math.PI * mu; c.strokeStyle = T.r; c.lineWidth = 6 * K; c.beginPath(); c.moveTo(x + Math.cos(ma) * (r - 14 * K), y + Math.sin(ma) * (r - 14 * K)); c.lineTo(x + Math.cos(ma) * (r + 18 * K), y + Math.sin(ma) * (r + 18 * K)); c.stroke();
    if (e.mark.label) xText(e.mark.label.toUpperCase(), x + Math.cos(ma) * (r - 62 * K), y + Math.sin(ma) * (r - 62 * K), F(900, 20), T.r, 'center', 6); }
  const settle = p < 1 ? 0 : Math.sin(t * 30) * .006, na = Math.PI + Math.PI * clamp(u + settle);   // a tiny live tremble once it lands, never below the dial
  c.strokeStyle = T.ink; c.lineWidth = 6 * K; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(na) * r * .82, y + Math.sin(na) * r * .82); c.stroke(); c.fillStyle = T.ink; c.beginPath(); c.arc(x, y, 12 * K, 0, TAU); c.fill();
  c.textAlign = 'center'; c.font = A(70); c.fillStyle = u > .8 ? T.r : T.ink; c.textBaseline = 'top'; c.fillText(`${fmtNum(v, e.decimals, e.from ?? mn, e.to)}${e.unit || ''}`, x, y + 22 * K);
  c.font = F(700, 20); c.fillStyle = T.sub; c.fillText(e.label || '', x, y - r - 34 * K); c.textAlign = 'left'; c.globalAlpha = 1; };
O.depth = (e, t) => { const a = eo(seg(t, 0, .35)); if (a <= 0) return; const dd = e.dur ?? 99; c.globalAlpha = a * (1 - seg(t, dd - .25, dd)); const x = e.x * W, y = e.y * H, w = 300 * K, h = 520 * K, max = e.max || 900, d = eio(seg(t, .2, 1.8)) * (e.to ?? max) / max;
  c.save(); c.beginPath(); c.roundRect(x, y, w, h, 20 * K); c.clip();
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#2a7fb8'); g.addColorStop(.4, '#0b3a66'); g.addColorStop(1, '#020a18'); c.fillStyle = g; c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(255,255,255,.55)'; c.font = F(700, 18); c.textBaseline = 'middle'; for (let m = 0; m <= max; m += max / 3) { const yy = y + 40 * K + (m / max) * (h - 90 * K); c.fillRect(x, yy, 22 * K, 2 * K); c.fillText(`${Math.round(m)} m`, x + 30 * K, yy); }
  const dy = y + 40 * K + d * (h - 90 * K); c.save(); c.translate(x + w * .66, dy); c.fillStyle = '#05080f'; c.beginPath(); c.ellipse(0, 0, 34 * K, 9 * K, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(30 * K, -2 * K, 9 * K, 0, TAU); c.fill(); c.fillRect(-60 * K, -4 * K, 30 * K, 7 * K); c.restore();
  c.restore(); c.strokeStyle = T.line; c.lineWidth = 2 * K; c.beginPath(); c.roundRect(x, y, w, h, 20 * K); c.stroke();
  c.font = F(800, 24); c.fillStyle = T.ink; c.textBaseline = 'alphabetic'; c.fillText(e.label || 'SAME PRESSURE AS', x, y - 18 * K); c.globalAlpha = 1; };
O.thermo = (e, t) => { const a = eo(seg(t, 0, .3)); if (a <= 0) return; const dd = e.dur ?? 99; const x = e.x * W, y = e.y * H, h = 460 * K, v = lerp(e.from ?? 0, e.to, eo(seg(t, e.t1a ?? .2, e.t1 ?? 1.2))), u = clamp((v - (e.min ?? 0)) / (e.max - (e.min ?? 0)));
  c.globalAlpha = a * (1 - seg(t, dd - .25, dd)); const cold = e.to < 0; const col = cold ? T.cyan : T.r;
  c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.roundRect(x - 22 * K, y - h, 44 * K, h, 22 * K); c.fill(); c.beginPath(); c.arc(x, y + 20 * K, 46 * K, 0, TAU); c.fill();
  const gl = c.createRadialGradient(x, y, 0, x, y, 220 * K); gl.addColorStop(0, rgba(col, .45 * (cold ? 1 - u : u))); gl.addColorStop(1, rgba(col, 0)); c.fillStyle = gl; c.fillRect(x - 240 * K, y - 240 * K, 480 * K, 480 * K);
  c.fillStyle = col; c.beginPath(); c.arc(x, y + 20 * K, 34 * K, 0, TAU); c.fill(); c.beginPath(); c.roundRect(x - 13 * K, y - h * u + 10 * K, 26 * K, h * u, 13 * K); c.fill();
  c.font = A(150); c.fillStyle = T.ink; c.textBaseline = 'middle'; c.fillText(`${Math.round(v)}°C`, x + 90 * K, y - h * .55);
  c.font = F(700, 26); c.fillStyle = T.sub; c.fillText(e.label || '', x + 96 * K, y - h * .55 + 100 * K); c.globalAlpha = 1; };
O.melt = (e, t) => { const a = seg(t, 0, .25); if (a <= 0) return; const dd = e.dur ?? 99; const x = e.x * W, y = e.y * H, m = eio(seg(t, .4, 2.0)); c.globalAlpha = a * (1 - seg(t, dd - .25, dd));
  const glow = c.createRadialGradient(x, y, 0, x, y, 220 * K); glow.addColorStop(0, `rgba(255,120,40,${.25 + .4 * m})`); glow.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = glow; c.fillRect(x - 240 * K, y - 240 * K, 480 * K, 480 * K);
  const bh = 120 * K * (1 - m * .88), bw = 230 * K * (1 + m * .9); const mg = c.createLinearGradient(0, y - bh, 0, y); mg.addColorStop(0, m > .3 ? '#ffe2c0' : '#b8bec9'); mg.addColorStop(1, m > .3 ? '#d9a074' : '#7e8594'); c.fillStyle = mg;
  c.beginPath(); c.moveTo(x - bw / 2, y); c.lineTo(x - bw / 2 + 22 * K * (1 - m), y - bh); c.quadraticCurveTo(x, y - bh - 14 * K * (1 - m), x + bw / 2 - 22 * K * (1 - m), y - bh); c.lineTo(x + bw / 2, y);
  for (let i = 0; i <= 8; i++) { const px = x + bw / 2 - i * bw / 8; c.lineTo(px, y + (Math.sin(i * 2.3) * .5 + .5) * 18 * K * m); } c.closePath(); c.fill();
  for (let i = 0; i < 4; i++) { const dx = x + (i - 1.5) * bw * .22, dl = 50 * K * m * (0.5 + hash(i)); c.beginPath(); c.ellipse(dx, y + dl * .5, 8 * K * m, dl * .5 + 1, 0, 0, TAU); c.fill(); }
  c.font = A(44); c.fillStyle = '#2a2f3a'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.globalAlpha = a * (1 - m); c.fillText('Pb', x, y - bh / 2); c.textAlign = 'left'; c.globalAlpha = 1; };
O.timer = (e, t) => { const a = eo(seg(t, 0, .3)); if (a <= 0) return; const sec = lerp(e.from || 0, e.to, eio(seg(t, .1, e.t1 ?? 3))), dead = e.dead != null && t > e.dead;
  const x = e.x * W, y = e.y * H; c.globalAlpha = a; panel(x, y, 430 * K, 170 * K, dead); c.font = F(700, 20); c.fillStyle = T.sub; c.textBaseline = 'top'; c.fillText(e.label, x + 28 * K, y + 22 * K);
  const hh = Math.floor(sec / 3600), mm = Math.floor(sec / 60) % 60, s2 = Math.floor(sec % 60); c.font = A(88); c.fillStyle = dead ? T.r : T.ink; c.fillText(`${hh}:${String(mm).padStart(2, '0')}:${String(s2).padStart(2, '0')}`, x + 28 * K, y + 54 * K); c.globalAlpha = 1; };
// lineup: planets side by side on a baseline, growing in one by one. items: [{kind, r (px), label, sun?}]
O.lineup = (e, t) => { const items = e.items, gap = (e.gap ?? 60) * K, base = (e.y ?? .62) * H; let tot = items.reduce((s, i) => s + i.r * 2 * K, 0) + gap * (items.length - 1); const fs = Math.min(1, W * .92 / tot); tot *= fs; let x = (W - tot) / 2;
  items.forEach((it, i) => { const p = eo(seg(t, (it.at ?? i * .5), (it.at ?? i * .5) + .5)); const r = it.r * K * fs; if (p > 0) { c.save(); c.globalAlpha = p;
      if (it.kind === 'sun') E.sun({ x: x + r, y: base - r, r, surface: true }, t); else E_planet({ ...it, x: x + r, y: base - r, r: r * (.8 + .2 * p), light: -2.3, glow: 1.2, label: null }, t);
      c.font = F(800, 24); c.fillStyle = T.ink; c.textAlign = 'center'; c.fillText(it.label || '', x + r, base + 40 * K); if (it.note) { c.font = F(700, 20); c.fillStyle = T.sub; c.fillText(it.note, x + r, base + 72 * K); } c.textAlign = 'left'; c.restore(); }
    x += r * 2 + gap * fs; }); };
// fit: "N small bodies fit inside a big one": dots fill the big disc, counter counts up
O.fit = (e, t) => { const x = (e.x ?? .5) * W, y = (e.y ?? .5) * H, R = (e.r || 380) * K, n = e.show || 300, p = eio(seg(t, .3, e.t1 ?? 3));
  E_planet({ kind: e.big || 'jupiter', x, y, r: R, light: -2.4, glow: 1.25 }, t); c.save(); c.beginPath(); c.arc(x, y, R * .97, 0, TAU); c.clip();
  const rs = R * Math.sqrt(.82 / n), Rg = rng(3); let k = 0;
  for (let gy = -R; gy < R; gy += rs * 1.75) for (let gx = -R + ((gy / (rs * 1.75)) & 1) * rs; gx < R; gx += rs * 2) { if (gx * gx + gy * gy > (R - rs) ** 2) continue; if (k++ > n * p) break;
    c.fillStyle = '#2f7fd6'; c.beginPath(); c.arc(x + gx, y + gy, rs * .92, 0, TAU); c.fill(); c.fillStyle = 'rgba(80,190,110,.9)'; c.beginPath(); c.arc(x + gx - rs * .25, y + gy - rs * .1, rs * .4, 0, TAU); c.fill(); }
  c.restore(); c.font = A(110); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillText(`${Math.round(lerp(0, e.count, p)).toLocaleString('en-US')}`, x + 4 * K, y + 6 * K); c.fillStyle = T.ink; c.fillText(`${Math.round(lerp(0, e.count, p)).toLocaleString('en-US')}`, x, y);
  c.font = F(800, 30); c.fillText(e.label || 'EARTHS FIT INSIDE', x, y + 86 * K); c.textAlign = 'left'; };
// radar: sweeping scope with labelled blips
O.radar = (e, t) => { const a = eo(seg(t, 0, .35)); if (a <= 0) return; const x = (e.x ?? .5) * W, y = (e.y ?? .5) * H, R = (e.r || 300) * K; c.globalAlpha = a;
  c.fillStyle = 'rgba(2,14,8,.88)'; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); c.strokeStyle = 'rgba(76,255,138,.35)'; c.lineWidth = 2 * K; for (let i = 1; i <= 4; i++) { c.beginPath(); c.arc(x, y, R * i / 4, 0, TAU); c.stroke(); }
  c.beginPath(); c.moveTo(x - R, y); c.lineTo(x + R, y); c.moveTo(x, y - R); c.lineTo(x, y + R); c.stroke();
  const sw = t * 1.6; const g = c.createConicGradient ? c.createConicGradient(sw - .9, x, y) : null; if (g) { g.addColorStop(0, 'rgba(76,255,138,0)'); g.addColorStop(.14, 'rgba(76,255,138,.35)'); g.addColorStop(.145, 'rgba(76,255,138,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, R, 0, TAU); c.fill(); }
  for (const b of e.blips || []) { const bx = x + b.x * R, by = y + b.y * R, ang = (Math.atan2(by - y, bx - x) + TAU) % TAU, since = ((sw % TAU) - ang + TAU) % TAU, k = Math.max(.25, 1 - since / 3);
    c.fillStyle = rgba(b.red ? T.r : T.green, k); c.beginPath(); c.arc(bx, by, 9 * K, 0, TAU); c.fill(); c.font = F(800, 20); c.fillText(b.label || '', bx + 16 * K, by + 6 * K); }
  c.font = F(800, 22); c.fillStyle = T.green; c.textAlign = 'center'; c.fillText(e.label || '', x, y - R - 24 * K); c.textAlign = 'left'; c.globalAlpha = 1; };
// evidence: a real image (or video frame) in a white frame with a tag and credit; slow push-in
O.evidence = (e, t) => { const d = e.dur ?? 99, p = eo(seg(t, 0, .35)) * (1 - seg(t, d - .25, d)); if (p <= 0) return; const im = IMG[e.src]; c.save(); c.globalAlpha = p;
  const fitW = Math.min(1, W * .88 / ((e.w || (PORTRAIT ? 920 : 900)) * K)), w = (e.w || (PORTRAIT ? 920 : 900)) * K * fitW, h = (e.h || (PORTRAIT ? 920 : 560)) * K * fitW, x = (e.x ?? .5) * W, y = (e.y ?? (PORTRAIT ? .42 : .47)) * H; c.translate(x, y); c.rotate(e.rot ?? -.015); c.scale(.92 + .08 * p, .92 + .08 * p);
  c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 40 * K; c.fillStyle = '#f4f2ec'; c.fillRect(-w / 2 - 12 * K, -h / 2 - 12 * K, w + 24 * K, h + 24 * K); c.shadowBlur = 0;
  c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip(); c.fillStyle = '#111'; c.fillRect(-w / 2, -h / 2, w, h);
  if (im && im.complete && im.naturalWidth) { const z = 1 + (e.zoom ?? .08) * seg(t, 0, d === 99 ? 6 : d), sc = Math.max(w / im.naturalWidth, h / im.naturalHeight) * z, iw = im.naturalWidth * sc, ih = im.naturalHeight * sc;
    const fx = (e.fx ?? .5), fy = (e.fy ?? .5); c.drawImage(im, -iw * fx + (fx - .5) * 0, -ih * fy, iw, ih); }
  c.restore(); c.save(); c.globalAlpha = p; c.translate(x, y);
  c.font = F(900, 22); const tg = e.tag || 'REAL IMAGE'; const tw = c.measureText(tg).width + 36 * K; c.fillStyle = T.r; c.fillRect(-w / 2 - 12 * K, -h / 2 - 58 * K, tw, 40 * K); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(tg, -w / 2 + 6 * K, -h / 2 - 37 * K);
  c.font = F(700, 18); c.fillStyle = 'rgba(255,255,255,.75)'; c.fillText(e.credit || '', -w / 2, h / 2 + 34 * K); c.restore(); };
// chapter: full-screen number + title, yellow circle wipe
// chapter card: a yellow card that wipes in diagonally, with moving stripes, the number sliding in, the title springing in and
// slowly pushing, then wiping out upward. Nothing on it is ever still.
O.chapter = (e, t) => { const d = e.dur ?? 1.4; if (t > d + .35) return; const inn = eio(seg(t, 0, .28)), out = eio(seg(t, d, d + .35));
  c.save(); c.beginPath(); const sk = .35 * W;
  if (out > 0) c.rect(0, 0, W, H * (1 - out));
  else { const ex = lerp(W + sk, -sk, inn); c.moveTo(ex, 0); c.lineTo(W + sk, 0); c.lineTo(W + sk, H); c.lineTo(ex - sk, H); c.closePath(); }
  c.clip(); c.fillStyle = T.y; c.fillRect(0, 0, W, H);
  c.save(); c.globalAlpha = .1; c.strokeStyle = '#0b0d14'; c.lineWidth = 26 * K; const off = (t * 90 * K) % (90 * K); for (let i = -2; i < (W + H) / (90 * K) + 2; i++) { const q = i * 90 * K + off; c.beginPath(); c.moveTo(q, 0); c.lineTo(q - H * .5, H); c.stroke(); } c.restore();
  const tp = spring(t - .1, 15, .5), push = 1 + .05 * seg(t, .3, d), num = eo(seg(t, .05, .4));
  c.fillStyle = '#0b0d14'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.globalAlpha = num; c.font = F(800, 30); c.fillText(e.n || '', W / 2 - (1 - num) * 120 * K, H / 2 - 120 * K);
  c.globalAlpha = clamp(tp * 3); c.translate(W / 2, H / 2 + 20 * K); c.scale(push * lerp(.6, 1, tp), push * lerp(.6, 1, tp)); c.font = A(fitA(e.text, PORTRAIT ? 190 : 170, W * .88)); c.fillText(e.text, 0, 0);
  c.restore(); c.textAlign = 'left'; c.globalAlpha = 1; };
const PX = e => [(e.x ?? .5) * W, (e.y ?? .5) * H];
const fadeIO = (e, t, d = .3) => { const dd = e.dur ?? 999; return eo(seg(t, 0, d)) * (1 - seg(t, dd - .25, dd)); };
// label: small bold uppercase text, one at a time; underline:true draws a red rule under it
O.label = (e, t) => { const a = fadeIO(e, t, .25); if (a <= 0) return; const [x, y] = PX(e); c.save(); c.globalAlpha = a; c.font = F(900, e.size || 30); c.textAlign = e.align || 'center'; c.textBaseline = 'middle';
  const txt = (e.text || '').toUpperCase(), w = c.measureText(txt).width; c.fillStyle = 'rgba(0,0,0,.55)'; c.fillText(txt, x + 2 * K, y + 3 * K); c.fillStyle = e.tone === 'red' ? T.r : e.tone === 'yellow' ? T.y : e.tone === 'green' ? T.green : T.ink; c.fillText(txt, x, y);
  if (e.underline) { const x0 = e.align === 'left' ? x : x - w / 2; c.fillStyle = T.r; c.fillRect(x0, y + (e.size || 30) * .62 * K, w * eo(seg(t, .1, .45)), 4 * K); }
  if (e.sub) { c.font = F(700, (e.size || 30) * .55); c.fillStyle = T.sub; c.fillText(e.sub, x, y + (e.size || 30) * 1.1 * K); } c.restore(); };
// receipt: a long till receipt that scrolls up; items:[text,...]; title; total
O.receipt = (e, t) => { const a = fadeIO(e, t); if (a <= 0) return; const [x, y] = PX(e), w = (e.w || 330) * K, items = e.items || [], lh = 34 * K, h = (110 + items.length * 34 + 70) * K, rise = (1 - eo(seg(t, 0, 1.2))) * H * .6;
  c.save(); c.globalAlpha = a; c.translate(x, y + rise); c.rotate(e.rot ?? -.02); c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 30 * K; c.fillStyle = '#f6f3ea'; c.beginPath(); c.moveTo(-w / 2, -h / 2);
  for (let i = 0; i <= 20; i++) c.lineTo(-w / 2 + i * w / 20, -h / 2 + (i % 2 ? 8 : 0) * K); for (let i = 20; i >= 0; i--) c.lineTo(-w / 2 + i * w / 20, h / 2 - (i % 2 ? 8 : 0) * K); c.closePath(); c.fill(); c.shadowBlur = 0;
  c.fillStyle = '#1b1b1b'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.font = F(900, 24); c.fillText((e.title || 'RECEIPT').toUpperCase(), 0, -h / 2 + 48 * K); c.fillRect(-w / 2 + 24 * K, -h / 2 + 74 * K, w - 48 * K, 2 * K);
  c.font = F(700, 20); items.forEach((it, i) => { const iy = -h / 2 + 106 * K + i * lh; if (t < .3 + i * .08) return; const [l, r] = Array.isArray(it) ? it : [it, '×1']; c.textAlign = 'left'; c.fillText(l, -w / 2 + 28 * K, iy); c.textAlign = 'right'; c.fillText(r, w / 2 - 28 * K, iy); });
  if (e.total) { c.fillRect(-w / 2 + 24 * K, h / 2 - 66 * K, w - 48 * K, 2 * K); c.font = F(900, 24); c.textAlign = 'left'; c.fillText('TOTAL', -w / 2 + 28 * K, h / 2 - 38 * K); c.textAlign = 'right'; c.fillStyle = T.r; c.fillText(e.total, w / 2 - 28 * K, h / 2 - 38 * K); }
  c.restore(); };
// doc: an official-looking paper with a title, field rows and an optional stamp. fields:[[label, value], ...]
O.doc = (e, t) => { const a = fadeIO(e, t); if (a <= 0) return; const [x, y] = PX(e), w = (e.w || 640) * K, rows = e.fields || [], h = (e.h || (190 + rows.length * 62)) * K;
  c.save(); c.globalAlpha = a; c.translate(x, y + (1 - eo(seg(t, 0, .5))) * 60 * K); c.rotate(e.rot ?? .03); c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 40 * K; c.fillStyle = '#f4f1e8'; c.fillRect(-w / 2, -h / 2, w, h); c.shadowBlur = 0;
  c.fillStyle = '#7c7768'; c.font = F(700, 16); c.textAlign = 'center'; c.textBaseline = 'middle'; if (e.org) c.fillText(e.org.toUpperCase(), 0, -h / 2 + 40 * K);
  c.fillStyle = '#1b1b1b'; c.font = F(900, 34); c.fillText((e.title || '').toUpperCase(), 0, -h / 2 + (e.org ? 86 : 64) * K);
  rows.forEach(([l, v], i) => { const ry = -h / 2 + (e.org ? 150 : 128) * K + i * 62 * K; if (t < .35 + i * .25) return; c.textAlign = 'left'; c.font = F(900, 18); c.fillStyle = '#4a463c'; c.fillText(l.toUpperCase(), -w / 2 + 40 * K, ry); c.font = F(500, 21); c.fillStyle = '#1b1b1b'; c.fillText(v, -w / 2 + 210 * K, ry); c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(-w / 2 + 210 * K, ry + 18 * K, w - 250 * K, 1.5 * K); });
  if (!rows.length) { c.fillStyle = 'rgba(0,0,0,.14)'; for (let i = 0; i < 6; i++) c.fillRect(-w / 2 + 60 * K, -h / 2 + 150 * K + i * 34 * K, (w - 120 * K) * (i === 5 ? .6 : 1), 10 * K); }
  if (e.stamp && t >= (e.stampAt ?? 1.2)) { const st = t - (e.stampAt ?? 1.2), s = lerp(2.2, 1, eo(seg(st, 0, .2))); c.save(); c.translate(w * .18, h * .32); c.rotate(-.14); c.scale(s, s); c.globalAlpha = a * seg(st, 0, .08);
    c.font = A(56); const sw = c.measureText(e.stamp).width, col = e.stampTone === 'green' ? '#1f9d4c' : T.r; c.strokeStyle = col; c.lineWidth = 6 * K; c.strokeRect(-sw / 2 - 18 * K, -40 * K, sw + 36 * K, 80 * K); c.fillStyle = col; c.textAlign = 'center'; c.fillText(e.stamp, 0, 4 * K); c.restore(); }
  c.restore(); };
// loading: a progress box ("TRANSLATING…") that fills to `to` (0-1) then can freeze
O.loading = (e, t) => { const a = fadeIO(e, t, .2); if (a <= 0) return; const [x, y] = PX(e), w = 460 * K, h = 120 * K, p = lerp(0, e.to ?? .4, eio(seg(t, .2, e.t1 ?? 1.8)));
  c.save(); c.globalAlpha = a; panel(x - w / 2, y - h / 2, w, h); c.font = F(900, 22); c.fillStyle = T.ink; c.textBaseline = 'middle'; c.fillText((e.text || 'LOADING…').toUpperCase(), x - w / 2 + 30 * K, y - 18 * K);
  c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.roundRect(x - w / 2 + 30 * K, y + 14 * K, w - 60 * K, 14 * K, 7 * K); c.fill(); c.fillStyle = e.tone === 'red' ? T.r : T.cyan; c.beginPath(); c.roundRect(x - w / 2 + 30 * K, y + 14 * K, (w - 60 * K) * p, 14 * K, 7 * K); c.fill(); c.restore(); };
// options: the survival-game list. items:[{text, at, out}] — the item lights up at `at` and is struck through at `out`
O.options = (e, t) => { const a = fadeIO(e, t); if (a <= 0) return; const [x, y] = PX(e), items = e.items || []; c.save(); c.globalAlpha = a;
  c.font = F(900, 30); c.fillStyle = T.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText((e.title || 'YOUR OPTIONS').toUpperCase(), x, y);
  items.forEach((it, i) => { const iy = y + (64 + i * 58) * K, on = t >= (it.at ?? i), out = it.out != null && t >= it.out, act = on && !out; if (t < (it.at ?? i) - .6 && !e.showAll) return;
    c.font = F(800, 28); const txt = `${i + 1}. ${it.text.toUpperCase()}`, tw = c.measureText(txt).width;
    if (act) { c.strokeStyle = T.r; c.lineWidth = 3 * K; c.beginPath(); c.roundRect(x - 18 * K, iy - 26 * K, tw + 36 * K, 52 * K, 10 * K); c.stroke(); c.fillStyle = 'rgba(255,59,48,.14)'; c.fill(); }
    c.fillStyle = out ? 'rgba(243,245,250,.35)' : on ? T.ink : 'rgba(243,245,250,.45)'; c.fillText(txt, x, iy);
    if (out) { const p = eo(seg(t, it.out, it.out + .3)); c.fillStyle = T.r; c.fillRect(x - 6 * K, iy - 2 * K, (tw + 12 * K) * p, 4 * K); } });
  if (e.verdict && t >= e.verdict.at) { const p = eo(seg(t, e.verdict.at, e.verdict.at + .3)); c.globalAlpha = a * p; c.font = A(64); c.fillStyle = T.r; c.fillText(e.verdict.text.toUpperCase(), x, y + (90 + items.length * 58) * K); }
  c.restore(); };
// panels: split screen frames with titles; put other elements inside each panel
O.panels = (e, t) => { const a = fadeIO(e, t, .2); if (a <= 0) return; const n = (e.titles || []).length || 2, pw = W / n; c.save(); c.globalAlpha = a;
  const ph = H / n; for (let i = 0; i < n; i++) { const p = eo(seg(t, i * (e.stagger ?? .25), i * (e.stagger ?? .25) + .35)); if (p <= 0) continue; c.fillStyle = (e.bg || [])[i] || (i % 2 ? '#0b1430' : '#120c22'); c.globalAlpha = a * p;
    if (PORTRAIT) { c.fillRect(0, i * ph, W, ph); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, (i + 1) * ph - 2 * K, W, 4 * K); c.font = F(900, 34); c.fillStyle = T.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(((e.titles || [])[i] || '').toUpperCase(), W / 2, i * ph + 70 * K); continue; }
    c.fillRect(i * pw, 0, pw, H);
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect((i + 1) * pw - 2 * K, 0, 4 * K, H); c.font = F(900, 30); c.fillStyle = T.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(((e.titles || [])[i] || '').toUpperCase(), i * pw + pw / 2, 70 * K); }
  c.restore(); };
// stick: a stick-figure "YOU" for relatable gags. pose: stand | wave | panic | sit
function stick(x, y, s, pose, t, col) { const k = s / 100; c.save(); c.translate(x, y); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 7 * k; c.lineCap = 'round';
  c.beginPath(); c.arc(0, -82 * k, 15 * k, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(0, -66 * k); c.lineTo(0, -10 * k); c.stroke();
  const arm = pose === 'panic' ? [[-34, -96 + 8 * Math.sin(t * 20)], [34, -96 - 8 * Math.sin(t * 20)]] : pose === 'wave' ? [[-26, -26], [34, -92 + 10 * Math.sin(t * 8)]] : [[-24, -24], [24, -24]];
  for (const [ax, ay] of arm) { c.beginPath(); c.moveTo(0, -56 * k); c.lineTo(ax * k, ay * k); c.stroke(); }
  if (pose === 'sit') { c.beginPath(); c.moveTo(0, -10 * k); c.lineTo(30 * k, -10 * k); c.lineTo(30 * k, 30 * k); c.stroke(); } else { c.beginPath(); c.moveTo(0, -10 * k); c.lineTo(-18 * k, 34 * k); c.moveTo(0, -10 * k); c.lineTo(18 * k, 34 * k); c.stroke(); }
  c.restore(); }
O.stick = (e, t) => { const a = fadeIO(e, t, .2); if (a <= 0) return; const [x, y] = PX(e); c.save(); c.globalAlpha = a; stick(x, y, (e.s || 160) * K, e.pose || 'stand', t, e.col || '#f3f5fa');
  if (e.label) { c.font = F(900, 26); c.fillStyle = T.r; c.textAlign = 'center'; c.fillText(e.label.toUpperCase(), x, y - (e.s || 160) * 1.25 * K); } c.restore(); };
// eyes: a dark room full of eyes looking at `you` (x,y = where they look)
O.eyes = (e, t) => { const a = fadeIO(e, t, .4); if (a <= 0) return; const R = rng(21), lx = (e.lookX ?? .7) * W, ly = (e.lookY ?? .7) * H; c.save(); c.globalAlpha = a; c.fillStyle = '#1a1a26'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < (e.n || 60); i++) { const ex = R() * W, ey = R() * H * .9, r = (16 + R() * 18) * K, open = Math.min(1, (t - R() * 1.2) * 4); if (open <= 0) continue;
    c.fillStyle = '#f6f6f2'; c.beginPath(); c.ellipse(ex, ey, r, r * .75 * open, 0, 0, TAU); c.fill(); const ang = Math.atan2(ly - ey, lx - ex); c.fillStyle = '#111'; c.beginPath(); c.arc(ex + Math.cos(ang) * r * .4, ey + Math.sin(ang) * r * .3, r * .42 * open, 0, TAU); c.fill(); }
  stick(lx, ly, 150 * K, 'panic', t, '#f3f5fa'); c.restore(); };
// balance: a scale weighing two things. left/right labels, tilt (+ = right side heavier)
// balance: heavy: 'left' | 'right' says which pan goes DOWN (the stronger pull / the heavier side). tilt (radians, the old field) still works:
// positive tilt lifts the left pan. Labels stay inside the frame.
O.balance = (e, t) => { const a = fadeIO(e, t); if (a <= 0) return; const [x, y] = PX(e), r = (e.r ?? 260) * K, amt = Math.abs(e.tilt ?? .25), sgn = e.heavy === 'left' ? -1 : e.heavy === 'right' ? 1 : Math.sign(e.tilt ?? .25) || 1, tilt = sgn * amt * eio(seg(t, e.tiltAt ?? .4, (e.tiltAt ?? .4) + 1)); c.save(); c.globalAlpha = a; c.strokeStyle = '#c9ccd6'; c.fillStyle = '#c9ccd6'; c.lineWidth = 8 * K; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y + 220 * K); c.lineTo(x, y); c.stroke(); c.fillRect(x - 90 * K, y + 214 * K, 180 * K, 12 * K);
  const lx = x - Math.cos(tilt) * r, ly = y - Math.sin(tilt) * r, rx = x + Math.cos(tilt) * r, ry = y + Math.sin(tilt) * r; c.beginPath(); c.moveTo(lx, ly); c.lineTo(rx, ry); c.stroke(); c.beginPath(); c.arc(x, y, 12 * K, 0, TAU); c.fill();
  for (const [px, py, lab] of [[lx, ly, e.left], [rx, ry, e.right]]) { c.lineWidth = 3 * K; c.beginPath(); c.moveTo(px, py); c.lineTo(px - 60 * K, py + 110 * K); c.moveTo(px, py); c.lineTo(px + 60 * K, py + 110 * K); c.stroke();
    c.beginPath(); c.ellipse(px, py + 112 * K, 80 * K, 14 * K, 0, 0, Math.PI); c.fill(); c.font = F(900, 26); c.textAlign = 'center'; c.fillStyle = T.ink; const L = (lab || '').toUpperCase(), lw = c.measureText(L).width / 2 + 16 * K; c.fillText(L, clamp(px, lw, W - lw), py + 160 * K); }
  c.restore(); };
// pie: slices:[{v, label, col}]; a side stat box via `stat` {big, small}
O.pie = (e, t) => { const a = fadeIO(e, t); if (a <= 0) return; const [x, y] = PX(e), r = (e.r || 240) * K, sl = e.slices || [], tot = sl.reduce((s, q) => s + q.v, 0), p = eio(seg(t, .2, 1.2)); c.save(); c.globalAlpha = a; let ang = -Math.PI / 2;
  sl.forEach((q, i) => { const sw = q.v / tot * TAU * p; c.fillStyle = q.col || [T.r, '#3b6fb6', T.y, T.green][i % 4]; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r, ang, ang + sw); c.closePath(); c.fill();
    if (p > .9) { const m = ang + sw / 2; c.font = F(900, 20); c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText((q.label || '').toUpperCase(), x + Math.cos(m) * r * .58, y + Math.sin(m) * r * .58); } ang += sw; });
  if (e.title) { c.font = F(900, 28); c.fillStyle = T.ink; c.textAlign = 'center'; c.fillText(e.title.toUpperCase(), x, y - r - 40 * K); }
  if (e.stat && t > 1.2) { const sx = x + r + 90 * K; panel(sx, y - 90 * K, 300 * K, 180 * K); c.textAlign = 'center'; c.font = F(900, 26); c.fillStyle = T.ink; c.fillText(e.stat.label.toUpperCase(), sx + 150 * K, y - 40 * K); c.font = A(76); c.fillStyle = T.r; c.fillText(e.stat.big, sx + 150 * K, y + 24 * K); c.font = F(700, 16); c.fillStyle = T.sub; c.fillText((e.stat.small || '').toUpperCase(), sx + 150 * K, y + 66 * K); }
  c.restore(); };
// icons: an isotype grid. count icons, `from`→`to` lit (the rest fade to red ghosts); icon: dot | planet | astronaut | rocket | person
O.icons = (e, t) => { const a = fadeIO(e, t); if (a <= 0) return; const n = e.count || 100, cols = e.cols || 20, gs = (e.size || 56) * K, x0 = (e.x ?? .5) * W - cols * gs / 2, y0 = (e.y ?? .3) * H, lit = Math.round(lerp(e.from ?? n, e.to ?? n, eio(seg(t, e.t1a ?? .8, e.t1 ?? 2))));
  c.save(); c.globalAlpha = a; for (let i = 0; i < n; i++) { const ix = x0 + (i % cols) * gs + gs / 2, iy = y0 + Math.floor(i / cols) * gs + gs / 2, on = i < lit, appear = seg(t, i * .006, i * .006 + .2); if (appear <= 0) continue; c.globalAlpha = a * appear * (on ? 1 : .35);
    const col = on ? (e.col || T.ink) : T.r; c.fillStyle = col; c.strokeStyle = col;
    if (e.icon === 'astronaut') astro(ix, iy + gs * .25, gs * .7, 0, 0, 0); else if (e.icon === 'person') stick(ix, iy + gs * .35, gs * .55, 'stand', 0, col); else if (e.icon === 'rocket') { c.beginPath(); c.moveTo(ix, iy - gs * .35); c.lineTo(ix + gs * .14, iy + gs * .3); c.lineTo(ix - gs * .14, iy + gs * .3); c.fill(); } else { c.beginPath(); c.arc(ix, iy, gs * .32, 0, TAU); c.fill(); } }
  c.globalAlpha = a; if (e.label) { c.font = F(900, 26); c.fillStyle = T.ink; c.textAlign = 'center'; c.fillText(e.label.toUpperCase(), (e.x ?? .5) * W, y0 - 40 * K); }
  if (e.caption) { c.font = F(700, 16); c.fillStyle = T.sub; c.textAlign = 'left'; c.fillText(e.caption.toUpperCase(), x0, y0 + Math.ceil(n / cols) * gs + 26 * K); }
  if (e.big) { c.font = A(72); c.fillStyle = lit < n ? T.r : T.ink; c.textAlign = 'left'; c.fillText(typeof e.big === 'string' ? e.big : lit.toLocaleString('en-US'), x0 + cols * gs + 40 * K, y0 + 60 * K); } c.restore(); };
// xray: a body outline with a glowing highlight and a pointer label
O.xray = (e, t) => { const a = fadeIO(e, t); if (a <= 0) return; const [x, y] = PX(e), k = (e.s || 100) * K / 100; c.save(); c.globalAlpha = a; c.strokeStyle = 'rgba(76,255,138,.25)'; c.lineWidth = 1; for (let gx = 0; gx < W; gx += 60 * K) { c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, H); c.stroke(); } for (let gy = 0; gy < H; gy += 60 * K) { c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke(); }
  c.strokeStyle = T.green; c.lineWidth = 5 * k; c.beginPath(); c.arc(x, y - 250 * k, 60 * k, 0, TAU); c.stroke(); c.beginPath(); c.roundRect(x - 110 * k, y - 175 * k, 220 * k, 300 * k, 30 * k); c.stroke();
  const hl = e.part === 'heart' ? [[x - 10 * k, y - 80 * k, 40 * k]] : e.part === 'brain' ? [[x, y - 255 * k, 40 * k]] : e.part === 'blood' ? [[x - 40 * k, y - 60 * k, 50 * k], [x + 40 * k, y - 60 * k, 50 * k], [x, y + 40 * k, 50 * k]] : [[x - 45 * k, y - 90 * k, 52 * k], [x + 45 * k, y - 90 * k, 52 * k]];
  const gl = .55 + .35 * Math.sin(t * 5); for (const [hx, hy, hr] of hl) { const g = c.createRadialGradient(hx, hy, 0, hx, hy, hr); g.addColorStop(0, `rgba(190,255,210,${gl})`); g.addColorStop(1, 'rgba(76,255,138,0)'); c.fillStyle = g; c.beginPath(); c.arc(hx, hy, hr, 0, TAU); c.fill(); }
  if (e.label && t > .5) { const [hx, hy] = hl[0]; c.strokeStyle = T.r; c.lineWidth = 3 * K; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx - 260 * K, hy - 70 * K); c.stroke(); panel(hx - 520 * K, hy - 100 * K, 260 * K, 56 * K); c.font = F(900, 20); c.fillStyle = T.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e.label.toUpperCase(), hx - 390 * K, hy - 72 * K); }
  if (e.title) { c.font = F(900, 32); c.fillStyle = T.ink; c.textAlign = 'center'; c.fillText(e.title.toUpperCase(), x, 80 * K); } c.restore(); };
// meters: two level meters side by side ("volume contest"); bars:[{label, level 0-1, note}]
O.meters = (e, t) => { const a = fadeIO(e, t); if (a <= 0) return; const bars = e.bars || [], [x, y] = PX(e), bw = 90 * K, bh = 420 * K, gap = Math.min(260 * K, W * .8 / Math.max(1, bars.length - 1)), x0 = x - (bars.length - 1) * gap / 2; c.save(); c.globalAlpha = a;
  if (e.title) { c.font = F(900, 34); c.fillStyle = T.ink; c.textAlign = 'center'; c.fillText(e.title.toUpperCase(), x, y - bh / 2 - 70 * K); }
  bars.forEach((b, i) => { const bx = x0 + i * gap - bw / 2, by = y - bh / 2, lv = (b.level ?? .5) * eio(seg(t, b.at ?? (.3 + i * .8), (b.at ?? (.3 + i * .8)) + .7)); c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(bx, by, bw, bh);
    const segs = 16; for (let s = 0; s < segs; s++) { if (s / segs >= lv) break; const sy = by + bh - (s + 1) * bh / segs; c.fillStyle = s > segs * .8 ? T.r : s > segs * .6 ? T.y : T.green; c.fillRect(bx + 6 * K, sy + 3 * K, bw - 12 * K, bh / segs - 6 * K); }
    c.font = F(900, 20); c.fillStyle = T.ink; c.textAlign = 'center'; c.fillText((b.label || '').toUpperCase(), bx + bw / 2, by + bh + 40 * K); if (b.note && lv > .05) { c.font = F(700, 18); c.fillStyle = T.sub; c.fillText(b.note, bx + bw / 2 + 110 * K, by + bh * (1 - lv)); } });
  c.restore(); };
// orbitmap: a solar-system diagram (sun + orbit rings), highlighting one planet; the space version of a map inset
// MAP EXPLAINER (cosmic maps, Dec 2026): a flat map of a planet (real equirectangular map) or of the whole sky (the Milky Way
// map, kind "stars") that explains WHERE and HOW MUCH: it scrolls to show spin, latitude bands light up, a value profile grows
// as bars at each latitude (e.g. spin speed falling from the equator to the poles), pins pop in, paths trace across it, wind or
// currents stream over it, and night sweeps across it. Works the same in 2D and 3D (overlay).
let SKYB = null;   // the Milky Way map is very dark (99 % of pixels under 16/255); stretch it once like an astro photo for the sky mapview
const skyBright = im => { if (SKYB) return SKYB; const w = 2048, h = 1024, o = mk(w, h), x = o.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h), a = d.data; for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) a[i + k] = Math.min(255, 255 * Math.pow(Math.max(0, a[i + k] - 3) / 48, .6));
  x.putImageData(d, 0, 0); return (SKYB = o); };
O.mapview = (e, t) => { const a = fadeIO(e, t, .35); if (a <= 0) return;
  const tone = (v, al) => v === 'red' ? rgba(T.r, al) : v === 'cyan' ? rgba(T.cyan, al) : v === 'green' ? rgba(T.green, al) : v === 'white' ? `rgba(255,255,255,${al})` : rgba(T.y, al);
  const mw = W * (e.w ?? (PORTRAIT ? .9 : .6)), mh = mw / 2, [cx, cy] = PX(e), x0 = cx - mw / 2, y0 = cy - mh / 2, pop = 1 - (1 - eo(seg(t, 0, .45))) * .08;
  c.save(); c.globalAlpha = a; c.translate(cx, cy); c.scale(pop, pop); c.translate(-cx, -cy);
  c.fillStyle = 'rgba(6,10,20,.86)'; c.beginPath(); c.roundRect(x0 - 10 * K, y0 - 10 * K, mw + 20 * K, mh + 20 * K, 16 * K); c.fill(); c.strokeStyle = T.line; c.lineWidth = 2 * K; c.stroke();
  c.save(); c.beginPath(); c.rect(x0, y0, mw, mh); c.clip();
  const kind = e.kind || 'earth', key = kind === 'stars' ? (MAPIMG.stars && MAPIMG.stars.naturalWidth ? 'stars' : null) : mapKey({ kind, map: e.map }), im = key ? MAPIMG[key] : null;
  const off = (((e.scroll || 0) * t + (e.lon0 || 0)) / 360 % 1 + 1) % 1;   // scroll: degrees per second (Earth turning eastward = positive)
  if (im) { const ox = -off * mw; if (kind !== 'stars') for (const k of [0, 1]) c.drawImage(im, x0 + ox + k * mw, y0, mw, mh); if (kind === 'stars') { const sb = skyBright(im); for (const k of [0, 1]) c.drawImage(sb, x0 + ox + k * mw, y0, mw, mh); } }
  else { const g = c.createLinearGradient(0, y0, 0, y0 + mh); g.addColorStop(0, '#1d2b48'); g.addColorStop(.5, '#24456b'); g.addColorStop(1, '#1d2b48'); c.fillStyle = g; c.fillRect(x0, y0, mw, mh); }
  const LX = lon => x0 + ((((lon + 180) / 360 - off) % 1) + 1) % 1 * mw, LY = lat => y0 + (90 - lat) / 180 * mh;
  if (e.night) { const n = e.night, p = eo(seg(t, n.at ?? 0, (n.at ?? 0) + (n.t1 ?? 2.5))), nx = x0 + mw * (1 - p) - mw * .1, g = c.createLinearGradient(nx, 0, nx + mw * .2, 0);
    g.addColorStop(0, 'rgba(0,4,16,0)'); g.addColorStop(1, 'rgba(0,4,16,.72)'); c.fillStyle = g; c.fillRect(nx, y0, mw * 1.3, mh); }
  c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = 1.2 * K; c.beginPath(); for (let la = -60; la <= 60; la += 30) { c.moveTo(x0, LY(la)); c.lineTo(x0 + mw, LY(la)); }
  for (let lo = -180; lo < 180; lo += 30) { const x = LX(lo); c.moveTo(x, y0); c.lineTo(x, y0 + mh); } c.stroke();
  if (e.equator && kind !== 'stars') { c.save(); c.setLineDash([12 * K, 8 * K]); c.strokeStyle = T.y; c.lineWidth = 3 * K; c.beginPath(); c.moveTo(x0, LY(0)); c.lineTo(x0 + mw, LY(0)); c.stroke(); c.restore(); }
  for (const b of e.bands || []) { const p = eo(seg(t, b.at ?? 0, (b.at ?? 0) + .5)); if (p <= 0) continue; const ya = LY(Math.max(b.lat0, b.lat1)), yb = LY(Math.min(b.lat0, b.lat1));
    c.fillStyle = tone(b.tone, .3); c.fillRect(x0, ya, mw * p, yb - ya); c.fillStyle = tone(b.tone, .9); c.fillRect(x0, ya, mw * p, 2 * K); c.fillRect(x0, yb - 2 * K, mw * p, 2 * K); }
  if (e.flow) { const f = e.flow, p = seg(t, f.at ?? 0, (f.at ?? 0) + .4); if (p > 0) { const R = rng(17), n = Math.round((f.density ?? 1) * 46), dir = f.dir === 'west' ? -1 : 1, sp = (f.speed ?? 1) * mw * .45;
      c.lineCap = 'round'; for (let i = 0; i < n; i++) { const lat = (f.lat0 ?? -70) + R() * ((f.lat1 ?? 70) - (f.lat0 ?? -70)), y = LY(lat), v = .55 + .45 * Math.cos(lat * Math.PI / 180) * (f.byLat ? 1 : 0) + (f.byLat ? 0 : .45);
        const x = x0 + ((((R() + dir * t * sp * v / mw) % 1) + 1) % 1) * mw, L = 40 * K * v; const g = c.createLinearGradient(x - dir * L, y, x, y); g.addColorStop(0, tone(f.tone || 'cyan', 0)); g.addColorStop(1, tone(f.tone || 'cyan', .85 * p));
        c.strokeStyle = g; c.lineWidth = 3 * K; c.beginPath(); c.moveTo(x - dir * L, y); c.lineTo(x, y); c.stroke(); } } }
  if (e.profile) { const pr = e.profile, p = eo(seg(t, pr.at ?? 0, (pr.at ?? 0) + (pr.t1 ?? 1.4))), lats = pr.lats || [60, 30, 0, -30, -60], mx = pr.max ?? 1;
    for (const la of lats) { const v = pr.fn === 'cos' ? mx * Math.cos(la * Math.PI / 180) : (pr.values || {})[la] ?? 0, bw = (mw * .62) * (v / mx) * p, y = LY(la);
      c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(x0, y - 11 * K, bw + 4 * K, 22 * K); c.fillStyle = tone(la === 0 ? 'yellow' : (pr.tone || 'white'), .95); c.fillRect(x0, y - 8 * K, bw, 16 * K); } }
  for (const pa of e.paths || []) { const p = eo(seg(t, pa.at ?? 0, (pa.at ?? 0) + (pa.t1 ?? 1.2))); if (p <= 0) continue; const [la0, lo0] = pa.from, [la1, lo1] = pa.to;
    const xa = x0 + (lo0 + 180) / 360 * mw, ya = LY(la0), xb = x0 + (lo1 + 180) / 360 * mw, yb = LY(la1), xe = xa + (xb - xa) * p, ye = ya + (yb - ya) * p;
    c.strokeStyle = tone(pa.tone || 'red', .95); c.lineWidth = 5 * K; c.lineCap = 'round'; c.beginPath(); c.moveTo(xa, ya); c.lineTo(xe, ye); c.stroke(); if (p > .08) xArrow(xe - (xb - xa) * .02, ye - (yb - ya) * .02, xe, ye, tone(pa.tone || 'red', 1), 5); }
  c.restore();   // end of the map clip; labels may overhang the frame a little
  if (e.profile) { const pr = e.profile, p = seg(t, (pr.at ?? 0) + .3, (pr.at ?? 0) + (pr.t1 ?? 1.4)), lats = pr.lats || [60, 30, 0, -30, -60], mx = pr.max ?? 1;
    if (p > 0) for (const la of lats) { const v = pr.fn === 'cos' ? mx * Math.cos(la * Math.PI / 180) : (pr.values || {})[la] ?? 0, bw = (mw * .62) * (v / mx) * eo(p);
      xText(`${Math.round(v * eo(p)).toLocaleString('en-US')}${pr.unit ? ' ' + pr.unit : ''}`, x0 + bw + 12 * K, LY(la), F(900, 20), la === 0 ? T.y : T.ink, 'left', 6); } }
  for (const m of e.marks || []) { const p = seg(t, m.at ?? 0, (m.at ?? 0) + .35); if (p <= 0) continue; const x = LX(m.lon ?? 0), y = LY(m.lat ?? 0), sp = 1 + .35 * Math.sin(p * Math.PI);
    if (m.pulse !== false) { const q = ((t - (m.at ?? 0)) % 1.2) / 1.2; c.strokeStyle = tone(m.tone || 'red', .8 * (1 - q)); c.lineWidth = 3 * K; c.beginPath(); c.arc(x, y, (10 + 30 * q) * K, 0, TAU); c.stroke(); }
    c.fillStyle = tone(m.tone || 'red', 1); c.beginPath(); c.arc(x, y, 9 * K * sp, 0, TAU); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2.5 * K; c.stroke();
    if (m.label) xText(m.label.toUpperCase(), Math.min(x0 + mw - 70 * K, Math.max(x0 + 70 * K, x)), y - 30 * K, F(900, 20), m.tone === 'yellow' ? T.y : T.ink, 'center', 6); }
  if (e.equator && kind !== 'stars') xText('EQUATOR', x0 + 14 * K, LY(0) - 16 * K, F(900, 17), T.y, 'left', 5);
  for (const b of e.bands || []) if (b.label && t >= (b.at ?? 0) + .3) xText(b.label.toUpperCase(), x0 + mw - 14 * K, LY((b.lat0 + b.lat1) / 2), F(900, 18), b.tone === 'red' ? T.r : T.ink, 'right', 6);
  if (e.flow && e.flow.label && t >= (e.flow.at ?? 0) + .3) xText(e.flow.label.toUpperCase(), cx, y0 + mh - 22 * K, F(900, 20), T.cyan, 'center', 6);
  for (const pa of e.paths || []) if (pa.label && t >= (pa.at ?? 0) + (pa.t1 ?? 1.2) * .6) xText(pa.label.toUpperCase(), x0 + ((pa.from[1] + pa.to[1]) / 2 + 180) / 360 * mw, LY((pa.from[0] + pa.to[0]) / 2) - 26 * K, F(900, 20), T.ink, 'center', 6);
  if (e.title) xText(e.title.toUpperCase(), cx, y0 - 38 * K, F(900, 28), T.ink, 'center', 7);
  if (e.profile && e.profile.label) xText(e.profile.label.toUpperCase(), cx, y0 + mh + 34 * K, F(800, 20), T.sub, 'center', 5);
  c.restore(); };
O.orbitmap = (e, t) => { const a = fadeIO(e, t); if (a <= 0) return; const [x, y] = PX(e), ring = (e.ring || 70) * K, n = e.n || 4, hl = e.highlight ?? 1; c.save(); c.globalAlpha = a;
  const g = c.createRadialGradient(x, y, 0, x, y, ring * .6); g.addColorStop(0, '#fff2c4'); g.addColorStop(1, 'rgba(255,190,80,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, ring * .6, 0, TAU); c.fill();
  for (let i = 0; i < n; i++) { const r = ring * (i + 1) * .9 + ring * .4; c.strokeStyle = i === hl ? rgba(T.y, .7) : 'rgba(255,255,255,.18)'; c.lineWidth = (i === hl ? 3 : 1.5) * K; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    const an = (e.angles || [])[i] ?? (i * 1.7 + t * .2 / (i + 1)), px = x + Math.cos(an) * r, py = y + Math.sin(an) * r; c.fillStyle = i === hl ? T.y : '#8e97b0'; c.beginPath(); c.arc(px, py, (i === hl ? 12 : 7) * K, 0, TAU); c.fill();
    if (i === hl && e.label) { c.font = F(900, 22); c.fillStyle = T.y; c.textAlign = 'left'; c.fillText(e.label.toUpperCase(), px + 22 * K, py + 6 * K); } }
  c.restore(); };
// endcard: thanks + a comment bubble + a "watch next" box
O.endcard = (e, t) => { const a = fadeIO(e, t, .4); if (a <= 0) return; c.save(); c.globalAlpha = a;
  if (PORTRAIT) {   // Shorts: no end screen, just the comment question in a bubble (the video loops)
    const q = (e.ask || 'Which planet should we survive next?'); c.font = F(800, 40); const words = q.split(' '), lines = ['']; for (const w of words) { const tl = (lines[lines.length - 1] + ' ' + w).trim(); if (c.measureText(tl).width > W * .7) lines.push(w); else lines[lines.length - 1] = tl; }
    const bw = Math.max(...lines.map(l => c.measureText(l).width)) + 80 * K, bh = lines.length * 54 * K + 50 * K, bx = (W - bw) / 2, by = (e.y ?? .3) * H, s = back(seg(t, 0, .35));
    c.translate(W / 2, by + bh / 2); c.scale(s, s); c.translate(-W / 2, -by - bh / 2); c.fillStyle = '#fff'; c.beginPath(); c.roundRect(bx, by, bw, bh, 30 * K); c.fill(); c.beginPath(); c.moveTo(W / 2 - 30 * K, by + bh - 2); c.lineTo(W / 2 - 50 * K, by + bh + 40 * K); c.lineTo(W / 2 + 10 * K, by + bh - 2); c.fill();
    c.fillStyle = '#10131c'; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, W / 2, by + 52 * K + i * 54 * K)); c.restore(); return; } c.font = F(900, 46); c.fillStyle = T.ink; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText((e.text || 'THANKS FOR WATCHING').toUpperCase(), 130 * K, 330 * K);
  if (t > .6) { c.font = F(700, 24); const q = e.ask || 'Which planet should we survive next?', qw = c.measureText(q).width; panel(130 * K, 390 * K, qw + 50 * K, 70 * K); c.beginPath(); c.moveTo(170 * K, 460 * K); c.lineTo(190 * K, 490 * K); c.lineTo(205 * K, 460 * K); c.fillStyle = T.panel; c.fill(); c.fillStyle = T.ink; c.fillText(q, 155 * K, 426 * K); }
  if (t > 1.0) { c.setLineDash([10 * K, 8 * K]); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2 * K; c.strokeRect(1120 * K, 250 * K, 660 * K, 372 * K); c.setLineDash([]); c.font = F(900, 26); c.fillStyle = T.r; c.textAlign = 'center'; c.fillText('WATCH NEXT', 1450 * K, 670 * K); }
  c.restore(); };
// flash (added 20 Dec 2026, Space Live run; documented in elements.md but missing): a white flash. `dur` (.4) · `a` (peak alpha, 1)
O.flash = (e, t) => { const d = e.dur ?? .4, a = (e.a ?? 1) * (1 - seg(t, d * .15, d)) * seg(t, 0, .04); if (a <= 0) return; c.save(); c.globalAlpha = a; c.fillStyle = '#fff8ea'; c.fillRect(0, 0, W, H); c.restore(); };
// clip: a short real video (converted to WebM by render.mjs), framed like evidence
O.clip = (e, t) => { const d = e.dur ?? 99, p = eo(seg(t, 0, .3)) * (1 - seg(t, d - .25, d)); if (p <= 0) return; const v = VID[e.src]; c.save(); c.globalAlpha = p;
  const full = e.full, cw = Math.min(1, W * .88 / ((e.w || (PORTRAIT ? 920 : 1000)) * K)), w = full ? W : (e.w || (PORTRAIT ? 920 : 1000)) * K * cw, h = full ? H : (e.h || (PORTRAIT ? 518 : 562)) * K * cw, x = full ? W / 2 : (e.x ?? .5) * W, y = full ? H / 2 : (e.y ?? .47) * H; c.translate(x, y); if (!full) { c.rotate(e.rot ?? -.012); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = 40 * K; c.fillStyle = '#f4f2ec'; c.fillRect(-w / 2 - 12 * K, -h / 2 - 12 * K, w + 24 * K, h + 24 * K); c.shadowBlur = 0; }
  c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.clip(); c.fillStyle = '#000'; c.fillRect(-w / 2, -h / 2, w, h);
  if (v && v.videoWidth) { const sc = Math.max(w / v.videoWidth, h / v.videoHeight) * (1 + (e.zoom ?? .05) * seg(t, 0, Math.min(d, 8))); c.drawImage(v, -v.videoWidth * sc / 2, -v.videoHeight * sc / 2, v.videoWidth * sc, v.videoHeight * sc); }
  c.restore(); c.save(); c.globalAlpha = p; c.translate(x, y); if (!full) { c.font = F(900, 22); const tg = e.tag || 'REAL FOOTAGE', tw = c.measureText(tg).width + 36 * K; c.fillStyle = T.r; c.fillRect(-w / 2 - 12 * K, -h / 2 - 58 * K, tw, 40 * K); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(tg, -w / 2 + 6 * K, -h / 2 - 37 * K); }
  c.font = F(700, 18); c.fillStyle = 'rgba(255,255,255,.8)'; c.textBaseline = 'middle'; c.fillText(e.credit || '', -w / 2 + (full ? 30 * K : 0), h / 2 + (full ? -30 : 34) * K); c.restore(); };
// scanline: the "you're being scanned" effect — a green sweep and tint over the world
O.scan = (e, t) => { const a = fadeIO(e, t, .2); if (a <= 0) return; c.save(); c.globalAlpha = a * .35; c.fillStyle = '#0f3a1e'; c.globalCompositeOperation = 'color'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.globalAlpha = a;
  const sy = ((t * .6) % 1) * H; const g = c.createLinearGradient(0, sy - 80 * K, 0, sy + 10 * K); g.addColorStop(0, 'rgba(76,255,138,0)'); g.addColorStop(1, 'rgba(76,255,138,.6)'); c.fillStyle = g; c.fillRect(0, sy - 80 * K, W, 90 * K);
  if (e.text) { c.font = F(900, 40); c.fillStyle = T.r; c.textAlign = 'center'; c.fillText(e.text.toUpperCase(), W / 2, H * .86); } c.restore(); };

// ───────── cosmic scale + explainer animations (all overlays, so they work in the 2D and 3D looks) ─────────
// scale: zoom10, galaxy, lightbeam, logscale, scalebar · explain: orbit, gravwell, cutaway, chain, callout
const uMin = () => Math.min(W, H);
const xText = (s, x, y, fnt, col, al = 'center', lw = 8, maxW = 0) => { c.save(); if (maxW) { c.font = fnt; const w0 = c.measureText(s).width; if (w0 > maxW) fnt = fnt.replace(/(\d+(\.\d+)?)px/, (m, n) => (n * maxW / w0) + 'px'); } c.font = fnt; c.textAlign = al; c.textBaseline = 'middle'; c.lineJoin = 'round'; if (lw > 0) { c.lineWidth = lw * K; c.strokeStyle = 'rgba(0,0,0,.8)'; c.strokeText(s, x, y); } c.fillStyle = col; c.fillText(s, x, y); c.restore(); };
function xArrow(x0, y0, x1, y1, col, w = 5) { const an = Math.atan2(y1 - y0, x1 - x0), h = 20 * K; c.save(); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = w * K; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1 - Math.cos(an) * h * .6, y1 - Math.sin(an) * h * .6); c.stroke();
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - Math.cos(an - .45) * h, y1 - Math.sin(an - .45) * h); c.lineTo(x1 - Math.cos(an + .45) * h, y1 - Math.sin(an + .45) * h); c.closePath(); c.fill(); c.restore(); }
const xFmtT = s => s < 60 ? `${s.toFixed(1)} s` : s < 3600 ? `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s` : s < 172800 ? `${(s / 3600).toFixed(1)} hours`
  : s < 86400 * 730 ? `${Math.round(s / 86400).toLocaleString('en-US')} days` : (() => { const y = s / 31557600; return `${y < 100 ? y.toFixed(1) : Math.round(y).toLocaleString('en-US')} years`; })();

// spiral galaxy: stars on logarithmic arms, a bright bulge, slow differential rotation
const XGS = {};
function xGalStars(seed, n, arms) { const key = seed + ':' + n + ':' + arms; if (XGS[key]) return XGS[key]; const R = rng(seed), out = [];
  for (let i = 0; i < n; i++) { const rad = Math.pow(R(), 1.5), arm = Math.floor(R() * arms), th = arm * TAU / arms + rad * 5.4 + (R() - .5) * (.6 - rad * .3);
    out.push({ rad, th, r: .6 + R() * 1.5, a: .25 + R() * .75, w: R() < .2, ph: R() * TAU }); }
  for (let i = 0; i < n * .22; i++) out.push({ rad: Math.pow(R(), 2.4) * .26, th: R() * TAU, r: .7 + R() * 1.6, a: .4 + R() * .6, w: true, ph: R() * TAU });
  return XGS[key] = out; }
function xGalaxy(x, y, R, t, o = {}) { if (R < 3) return; const tilt = o.tilt ?? .42, rot = (o.spin ?? .06) * t + (o.phase || 0), pa = o.angle ?? -.35, a = o.a ?? 1, st = xGalStars(o.seed ?? 7, o.n ?? 1100, o.arms ?? 2);
  c.save(); c.translate(x, y); c.rotate(pa);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, rgba('#ffe9b8', .6 * a)); g.addColorStop(.22, rgba('#c79bff', .2 * a)); g.addColorStop(.7, rgba('#4a6bff', .07 * a)); g.addColorStop(1, 'rgba(40,60,160,0)');
  c.save(); c.scale(1, tilt); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.restore();
  const sz = Math.max(.6, Math.min(3.6, .6 + R / uMin() * 1.9)) * K0;
  for (const s of st) { const th = s.th + rot * (1.15 - s.rad * .6); c.globalAlpha = s.a * a * (.75 + .25 * Math.sin(t * 2 + s.ph)); c.fillStyle = s.w ? '#fff3d6' : s.rad > .5 ? '#9fc2ff' : '#d8e2ff';
    c.beginPath(); c.arc(Math.cos(th) * s.rad * R, Math.sin(th) * s.rad * R * tilt, s.r * sz, 0, TAU); c.fill(); }
  c.globalAlpha = 1; c.restore(); }
// galaxy: a spiral galaxy that blooms in, a size ruler, and a pulsing "YOU ARE HERE" pin on one arm
O.galaxy = (e, t) => { const a = fadeIO(e, t, .5); if (a <= 0) return; const [x, y] = PX(e), grow = eo(seg(t, 0, e.grow ?? 1.2)), R = (e.r ?? .46) * uMin() * (.35 + .65 * grow), tilt = e.tilt ?? .42, pa = e.angle ?? -.35, spin = e.spin ?? .06;
  c.save(); c.globalAlpha = a; xGalaxy(x, y, R, t, { tilt, spin, seed: e.seed, n: e.n, arms: e.arms, angle: pa, a: grow, phase: e.phase });
  if (e.size) { const hb = R * Math.hypot(Math.sin(pa), tilt * Math.cos(pa)) + 60 * K, p = eo(seg(t, e.rulerAt ?? .9, (e.rulerAt ?? .9) + .9)), yy = y + hb;
    c.strokeStyle = T.ink; c.lineWidth = 4 * K; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - R * p, yy); c.lineTo(x + R * p, yy); c.moveTo(x - R * p, yy - 14 * K); c.lineTo(x - R * p, yy + 14 * K); c.moveTo(x + R * p, yy - 14 * K); c.lineTo(x + R * p, yy + 14 * K); c.stroke();
    c.globalAlpha = a * p; xText(e.size, x, yy + 44 * K, F(900, 30), T.y); c.globalAlpha = a; }
  const pin = e.pin; if (pin) { const pp = back(seg(t, pin.at ?? 1.8, (pin.at ?? 1.8) + .45)); if (pp > 0) { const rad = pin.rad ?? .62, th = (pin.th ?? 1.3) + t * spin * (1.15 - rad * .6) + (e.phase || 0) * (1.15 - rad * .6), px = Math.cos(th) * rad * R, py = Math.sin(th) * rad * R * tilt;
      const X = x + px * Math.cos(pa) - py * Math.sin(pa), Y = y + px * Math.sin(pa) + py * Math.cos(pa), dx = X - x, dy = Y - y, dl = Math.hypot(dx, dy) || 1;
      const lx = Math.max(W * .22, Math.min(W * .78, X + dx / dl * 130 * K)), ly = Y + dy / dl * 130 * K + (dy / dl > -.2 ? 20 * K : -20 * K);
      c.save(); c.globalAlpha = a * Math.min(1, pp); c.strokeStyle = T.r; c.lineWidth = 4 * K; c.beginPath(); c.moveTo(X + dx / dl * 14 * K, Y + dy / dl * 14 * K); c.lineTo(lx, ly - (dy / dl > -.2 ? 28 : -28) * K); c.stroke();
      c.fillStyle = T.r; c.beginPath(); c.arc(X, Y, 6 * K, 0, TAU); c.fill(); const ps = (t * 1.4) % 1; c.strokeStyle = rgba(T.r, 1 - ps); c.lineWidth = 3 * K; c.beginPath(); c.arc(X, Y, (10 + ps * 34) * K, 0, TAU); c.stroke(); c.restore();
      xText((pin.label || 'YOU ARE HERE').toUpperCase(), lx, ly, A(54), T.r); if (pin.sub) xText(pin.sub.toUpperCase(), lx, ly + 44 * K, F(800, 24), T.ink, 'center', 6); } }
  c.restore(); };

// zoom10: a powers-of-ten zoom-out. stages: [{kind, label, size, jump}] kinds: you, any planet kind (earth, moon, jupiter...), sun, solar, stars, galaxy, cluster, web.
// Each stage is drawn bigger than the next; the camera falls out through them and a red dot keeps marking YOU at the centre.
const XWEB = {};
function xWeb(seed) { if (XWEB[seed]) return XWEB[seed]; const R = rng(seed), nodes = []; for (let i = 0; i < 90; i++) { const a = R() * TAU, d = Math.pow(R(), .7); nodes.push([Math.cos(a) * d, Math.sin(a) * d, .6 + R() * 1.6]); }
  const ed = []; nodes.forEach((n, i) => { const near = nodes.map((m, j) => [Math.hypot(n[0] - m[0], n[1] - m[1]), j]).filter(q => q[1] !== i).sort((p, q) => p[0] - q[0]).slice(0, 2); near.forEach(q => { if (q[0] < .32) ed.push([i, q[1]]); }); }); return XWEB[seed] = { nodes, ed }; }
function xStage(kind, x, y, R, t, al, id) { if (R < 2 || al <= 0) return; c.save(); c.globalAlpha *= al;
  if (kind === 'you') { c.fillStyle = '#f3f5fa'; c.beginPath(); c.arc(x, y, R * .5, 0, TAU); c.fill(); c.fillStyle = '#1a2340'; c.beginPath(); c.ellipse(x, y - R * .02, R * .35, R * .28, 0, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.ellipse(x - R * .12, y - R * .1, R * .1, R * .055, -.5, 0, TAU); c.fill(); }
  else if (kind === 'sun') E.sun({ x, y, r: R, surface: true }, t);
  else if (kind === 'solar') { const cols = ['#b5aca1', '#e8c98c', '#4f9bd6', '#c1562c', '#d9b48a', '#e2c992', '#7fd1d9', '#3f66d9'], g = c.createRadialGradient(x, y, 0, x, y, R * .12); g.addColorStop(0, '#fff4c8'); g.addColorStop(1, 'rgba(255,190,80,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, R * .12, 0, TAU); c.fill();
    c.fillStyle = '#ffd36b'; c.beginPath(); c.arc(x, y, Math.max(2, R * .035), 0, TAU); c.fill();
    for (let i = 0; i < 8; i++) { const rr = R * (.14 + i * .118), an = i * 1.9 + t * .5 / (1 + i * .6); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = Math.max(1, 1.6 * K0); c.beginPath(); c.arc(x, y, rr, 0, TAU); c.stroke(); c.fillStyle = cols[i]; c.beginPath(); c.arc(x + Math.cos(an) * rr, y + Math.sin(an) * rr, Math.max(2, R * (i > 3 && i < 6 ? .03 : .018)), 0, TAU); c.fill(); } }
  else if (kind === 'stars') { const Rg = rng(41); for (let i = 0; i < 190; i++) { const a = Rg() * TAU, d = Math.sqrt(Rg()) * R, s = (.9 + Rg() * 2.2) * K0 * Math.max(1, R / 260); c.fillStyle = Rg() < .2 ? '#ffe2b8' : Rg() < .3 ? '#9fc2ff' : '#fff'; c.globalAlpha = al * (.55 + Rg() * .45); c.beginPath(); c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, TAU); c.fill(); }
    c.globalAlpha = al; const nx = x + R * .56, ny = y - R * .34, g = c.createRadialGradient(nx, ny, 0, nx, ny, R * .1); g.addColorStop(0, 'rgba(255,190,120,1)'); g.addColorStop(1, 'rgba(255,150,80,0)'); c.fillStyle = g; c.beginPath(); c.arc(nx, ny, R * .1, 0, TAU); c.fill(); c.fillStyle = '#ffd9a8'; c.beginPath(); c.arc(nx, ny, Math.max(2, R * .022), 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = Math.max(1, 2 * K0); c.setLineDash([8 * K0, 10 * K0]); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); c.setLineDash([]); if (R > 120) xText('NEAREST STAR', nx, ny - R * .13, F(900, 22), T.ink, 'center', 6);
    c.fillStyle = '#ffd36b'; c.beginPath(); c.arc(x, y, Math.max(2, R * .03), 0, TAU); c.fill(); }
  else if (kind === 'galaxy') xGalaxy(x, y, R, t, { tilt: .5, angle: -.3, spin: .05, seed: 9 });
  else if (kind === 'cluster') { const Rg = rng(17); for (let i = 0; i < 70; i++) { const a = Rg() * TAU, d = Math.pow(Rg(), .8) * R, s = (.012 + Rg() * .03) * R; c.save(); c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d); c.rotate(Rg() * TAU); c.fillStyle = Rg() < .5 ? 'rgba(255,226,170,.9)' : 'rgba(170,200,255,.9)'; c.beginPath(); c.ellipse(0, 0, s * 1.6, s * .8, 0, 0, TAU); c.fill(); c.restore(); } }
  else if (kind === 'web') { const w = xWeb(id || 3); c.strokeStyle = 'rgba(140,170,255,.35)'; c.lineWidth = Math.max(1, 1.4 * K0); for (const [i, j] of w.ed) { c.beginPath(); c.moveTo(x + w.nodes[i][0] * R, y + w.nodes[i][1] * R); c.lineTo(x + w.nodes[j][0] * R, y + w.nodes[j][1] * R); c.stroke(); }
    for (const n of w.nodes) { const g = c.createRadialGradient(x + n[0] * R, y + n[1] * R, 0, x + n[0] * R, y + n[1] * R, R * .032 * n[2]); g.addColorStop(0, 'rgba(255,236,200,.95)'); g.addColorStop(1, 'rgba(255,200,140,0)'); c.fillStyle = g; c.beginPath(); c.arc(x + n[0] * R, y + n[1] * R, R * .032 * n[2], 0, TAU); c.fill(); } }
  else if (PRESET[kind]) E_planet({ kind, x, y, r: R, light: -2.4, glow: 1.2 }, t);
  c.restore(); }
O.zoom10 = (e, t) => { const a = fadeIO(e, t, .3); if (a <= 0) return; const st = e.stages || [], n = st.length; if (!n) return; const [x, y] = PX(e), base = (e.base ?? .27) * uMin(), ratio = e.ratio ?? 9, step = e.step ?? 2.2;
  const s = (e.from ?? 0) + Math.max(0, t - (e.delay ?? 0)) / step, i0 = Math.min(Math.floor(s), n - 1), p = Math.min(e.to ?? n - 1, i0 >= n - 1 ? n - 1 : i0 + eio(seg(s - i0, e.hold ?? .4, 1)));
  c.save(); c.globalAlpha = a;
  for (let i = n - 1; i >= 0; i--) { const u = p - i; if (u < -1) continue; const al = seg(u, -.8, -.35) * (1 - seg(u, 1.25, 2.1)); xStage(st[i].kind, x, y, base * Math.pow(ratio, -u), t, al, i + 3); }
  if (p > .25 && st[0].kind === 'you') { const m = seg(p, .25, .8), ps = (t * 1.3) % 1; c.fillStyle = T.r; c.globalAlpha = a * m; c.beginPath(); c.arc(x, y, 5 * K, 0, TAU); c.fill(); c.strokeStyle = rgba(T.r, 1 - ps); c.lineWidth = 3 * K; c.beginPath(); c.arc(x, y, (8 + ps * 30) * K, 0, TAU); c.stroke(); c.globalAlpha = a; }
  const ly = (e.ly ?? .15) * H; st.forEach((q, i) => { const la = 1 - seg(Math.abs(p - i), .12, .55); if (la <= 0) return; c.globalAlpha = a * la; xText((q.label || '').toUpperCase(), x, ly, A(e.size || 84), T.ink, 'center', 12); if (q.size) xText(q.size.toUpperCase(), x, ly + 62 * K, F(900, 32), T.y, 'center', 8); });
  for (let i = 1; i < n; i++) { const q = st[i].jump; if (!q) continue; const f = seg(p, i - .85, i - .1), ja = Math.sin(Math.PI * f) * a; if (ja > .02) { c.globalAlpha = ja; xText(q, x, (e.jy ?? .34) * H, A(120), T.y, 'center', 14); } }
  c.restore(); };

// lightbeam: a pulse of light crosses a distance while a clock counts how long it takes ("light takes 8 minutes to reach us")
O.lightbeam = (e, t) => { const a = fadeIO(e, t, .35); if (a <= 0) return; const vert = e.dir ? e.dir === 'v' : PORTRAIT, cx = (e.x ?? .5) * W, cy = (e.y ?? (vert ? .58 : .56)) * H, len = e.len ?? (vert ? .5 * H : .62 * W);
  const ax = vert ? cx : cx - len / 2, ay = vert ? cy - len / 2 : cy, bx = vert ? cx : cx + len / 2, by = vert ? cy + len / 2 : cy, A0 = e.from || { kind: 'sun', r: 90, label: 'SUN' }, B0 = e.to || { kind: 'earth', r: 34, label: 'EARTH' };
  const p = eio(seg(t, e.t0a ?? .5, e.t1 ?? 3.5)), px = lerp(ax, bx, p), py = lerp(ay, by, p), dx = vert ? 0 : 1, dy = vert ? 1 : 0;
  c.save(); c.globalAlpha = a;
  const body = (b, X, Y) => { const r = (b.r ?? 40) * K; if (b.kind === 'sun') E.sun({ x: X, y: Y, r, surface: true }, t); else if (b.kind === 'you') xStage('you', X, Y, r * 1.6, t, 1); else E_planet({ kind: b.kind || 'earth', x: X, y: Y, r, light: -2.4, glow: 1.2 }, t);
    xText((b.label || '').toUpperCase(), X + (vert ? r + 20 * K : 0), Y + (vert ? 0 : r + 36 * K), F(900, 26), T.ink, vert ? 'left' : 'center', 7); };
  const ra = (A0.r ?? 40) * K, rb = (B0.r ?? 40) * K; c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 2 * K; c.setLineDash([10 * K, 12 * K]); c.beginPath(); c.moveTo(ax + dx * ra, ay + dy * ra); c.lineTo(bx - dx * rb, by - dy * rb); c.stroke(); c.setLineDash([]);
  body(A0, ax, ay); body(B0, bx, by);
  for (const m of e.marks || []) { const mx = lerp(ax, bx, m.at), my = lerp(ay, by, m.at), mp = back(seg(p, m.at - .01, m.at + .08)); if (mp <= 0) continue; c.fillStyle = T.y; c.beginPath(); c.arc(mx, my, 7 * K, 0, TAU); c.fill();
    xText((m.label || '').toUpperCase(), mx + (vert ? 26 * K : 0), my + (vert ? 0 : -34 * K), F(800, 24), T.y, vert ? 'left' : 'center', 7); }
  const tl = Math.max(0, p - .2), tx = lerp(ax, bx, tl), ty = lerp(ay, by, tl), gr = c.createLinearGradient(tx, ty, px, py); gr.addColorStop(0, 'rgba(255,240,170,0)'); gr.addColorStop(1, 'rgba(255,248,210,.95)');
  c.strokeStyle = gr; c.lineWidth = 9 * K; c.lineCap = 'round'; c.beginPath(); c.moveTo(tx, ty); c.lineTo(px, py); c.stroke(); const hg = c.createRadialGradient(px, py, 0, px, py, 34 * K); hg.addColorStop(0, '#fff'); hg.addColorStop(.3, 'rgba(255,240,170,.9)'); hg.addColorStop(1, 'rgba(255,200,80,0)'); c.fillStyle = hg; c.beginPath(); c.arc(px, py, 34 * K, 0, TAU); c.fill();
  const pw = 600 * K, ph = 150 * K, qx = (e.px ?? .5) * W - pw / 2, qy = (e.pyy ?? (vert ? .05 : .04)) * H; panel(qx, qy, pw, ph, false); xText((e.label || 'LIGHT TRAVEL TIME').toUpperCase(), qx + pw / 2, qy + 34 * K, F(800, 22), T.sub, 'center', 0);
  xText(xFmtT((e.secs ?? 500) * p), qx + pw / 2, qy + 98 * K, A(80), p >= 1 ? T.y : T.ink, 'center', 0);
  if (e.note && p > .92) { c.globalAlpha = a * eo(seg(p, .92, 1)) * eo(seg(t, (e.t1 ?? 3.5), (e.t1 ?? 3.5) + .4)); xText(e.note.toUpperCase(), (e.px ?? .5) * W, qy + ph + 56 * K, F(900, 30), T.r); }
  c.restore(); };

// logscale: one ruler from atoms to the universe. items: [{exp (log10 metres), label, size, you?}] and a marker that rides up it.
O.logscale = (e, t) => { const a = fadeIO(e, t, .3); if (a <= 0) return; const items = [...(e.items || [])].sort((p, q) => p.exp - q.exp); if (items.length < 2) return; const vert = e.dir ? e.dir === 'v' : PORTRAIT, lo = e.min ?? items[0].exp - .8, hi = e.max ?? items[items.length - 1].exp + .8;
  const s0 = vert ? (e.y0 ?? .62) * H : (e.x0 ?? .08) * W, s1 = vert ? (e.y1 ?? .1) * H : (e.x1 ?? .92) * W, ax = vert ? (e.x ?? .16) * W : 0, ay = vert ? 0 : (e.y ?? .62) * H, pos = ex => lerp(s0, s1, (ex - lo) / (hi - lo)), pt = ex => vert ? [ax, pos(ex)] : [pos(ex), ay];
  const prog = eio(seg(t, e.t0a ?? .4, e.t1 ?? 5)), mexp = lerp(lo, e.to ?? hi, prog); c.save(); c.globalAlpha = a;
  c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 3 * K; c.beginPath(); c.moveTo(...pt(lo)); c.lineTo(...pt(hi)); c.stroke();
  for (let ex = Math.ceil(lo); ex <= hi; ex++) { const [X, Y] = pt(ex); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 2 * K; c.beginPath(); c.moveTo(X, Y); c.lineTo(X + (vert ? 14 : 0) * K, Y + (vert ? 0 : 14) * K); c.stroke(); }
  c.strokeStyle = T.y; c.lineWidth = 6 * K; c.lineCap = 'round'; c.beginPath(); c.moveTo(...pt(lo)); c.lineTo(...pt(mexp)); c.stroke();
  const mg = (vert ? 78 : 0) * K, lab = items.map(it => pt(it.exp)[vert ? 1 : 0]); if (vert) { for (let i = 1; i < items.length; i++) lab[i] = Math.min(lab[i], lab[i - 1] - mg); const top = Math.min(s1, s0) + 20 * K; if (lab[items.length - 1] < top) { lab[items.length - 1] = top; for (let i = items.length - 2; i >= 0; i--) lab[i] = Math.max(lab[i], lab[i + 1] + mg); } }
  items.forEach((it, i) => { const [X, Y] = pt(it.exp), lit = mexp >= it.exp - .02, near = 1 - seg(Math.abs(mexp - it.exp), .1, .9), pop = back(seg(mexp, it.exp - .05, it.exp + .25)), col = it.you ? T.r : T.y; if (!lit) { c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.arc(X, Y, 6 * K, 0, TAU); c.fill(); return; }
    c.fillStyle = col; c.beginPath(); c.arc(X, Y, (9 + near * 7) * K * Math.min(1, pop), 0, TAU); c.fill(); const al = .8 + .2 * near, ox = vert ? 40 * K : 0, oy = vert ? lab[i] - Y : (i % 2 ? 64 : -64) * K; c.globalAlpha = a * al;
    if (vert && Math.abs(oy) > 4 * K) { c.strokeStyle = rgba(col, .6); c.lineWidth = 2 * K; c.beginPath(); c.moveTo(X + 10 * K, Y); c.lineTo(X + ox - 6 * K, Y + oy); c.stroke(); }
    const lxp = vert ? X + ox : Math.max(W * .14, Math.min(W * .86, X)); xText((it.label || '').toUpperCase(), lxp, Y + oy - (vert ? 14 : 0) * K, F(900, 30 + near * 6), it.you ? T.r : T.ink, vert ? 'left' : 'center', 7); if (it.size) xText(it.size.toUpperCase(), lxp, Y + oy + (vert ? 22 : 30) * K, F(700, 22), T.sub, vert ? 'left' : 'center', 6); c.globalAlpha = a; });
  const [mx, my] = pt(mexp); xArrow(mx - (vert ? 70 : 0) * K, my + (vert ? 0 : 70) * K, mx - (vert ? 14 : 0) * K, my + (vert ? 0 : 14) * K, T.y, 6);
  if (e.title) xText(e.title.toUpperCase(), W / 2, (e.ty ?? .05) * H, F(900, 34), T.ink); c.restore(); };

// scalebar: a ruler that grounds a size. Counts from `from` to `to` (or shows `text`). x y = centre of the bar.
O.scalebar = (e, t) => { const a = fadeIO(e, t, .3); if (a <= 0) return; const [x, y] = PX(e), vert = e.dir === 'v', w = (e.w ?? 300) * K * eo(seg(t, 0, .5)), v = lerp(e.from ?? 0, e.to ?? e.from ?? 0, eio(seg(t, e.t0a ?? .2, e.t1 ?? 2)));
  c.save(); c.globalAlpha = a; c.strokeStyle = T.ink; c.lineWidth = 6 * K; c.lineCap = 'round'; c.beginPath();
  if (vert) { c.moveTo(x, y - w / 2); c.lineTo(x, y + w / 2); c.moveTo(x - 16 * K, y - w / 2); c.lineTo(x + 16 * K, y - w / 2); c.moveTo(x - 16 * K, y + w / 2); c.lineTo(x + 16 * K, y + w / 2); }
  else { c.moveTo(x - w / 2, y); c.lineTo(x + w / 2, y); c.moveTo(x - w / 2, y - 16 * K); c.lineTo(x - w / 2, y + 16 * K); c.moveTo(x + w / 2, y - 16 * K); c.lineTo(x + w / 2, y + 16 * K); } c.stroke();
  const txt = e.text || `${Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : v.toFixed(e.decimals ?? 0)} ${e.unit || ''}`, col = e.tone === 'red' ? T.r : T.y;
  if (vert) xText(txt.toUpperCase(), x + 36 * K, y, F(900, 36), col, 'left'); else xText(txt.toUpperCase(), x, y - 40 * K, F(900, 32), col); c.restore(); };

// orbit: explains an orbit as "falling sideways". Circular or elliptical (ecc) orbits seen at an angle (tilt), trails, and optional SPEED and GRAVITY arrows on one body.
// bodies: [{label, a (0-1 of r), period (s), ecc, phase, r (dot px), col}]  star: {kind: 'sun'|'blackhole', r}  vectors: true  focus: body index
O.orbit = (e, t) => { const a = fadeIO(e, t, .4); if (a <= 0) return; const bodies = e.bodies || [{ a: 1, period: 6, r: 16, col: '#6FE3FF' }], R = (e.r ?? .34) * uMin(), emax = Math.max(0, ...bodies.map(b => (b.ecc || 0) * (b.a ?? 1))), [x0, y] = PX(e), x = x0 + emax * R * .5, tilt = e.tilt ?? .55, star = e.star || { kind: 'sun' }, sr = (star.r ?? 46) * K;
  const pos = (b, tt) => { const rr = R * (b.a ?? 1), ecc = b.ecc || 0, M = TAU * tt / (b.period || 6) + (b.phase || 0); let Ea = M; for (let k = 0; k < 6; k++) Ea = M + ecc * Math.sin(Ea); return [x + rr * (Math.cos(Ea) - ecc), y + rr * Math.sqrt(1 - ecc * ecc) * Math.sin(Ea) * tilt]; };
  c.save(); c.globalAlpha = a;
  for (const b of bodies) { const rr = R * (b.a ?? 1), ecc = b.ecc || 0; c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 2 * K; c.beginPath(); for (let k = 0; k <= 90; k++) { const E1 = k / 90 * TAU, X = x + rr * (Math.cos(E1) - ecc), Y = y + rr * Math.sqrt(1 - ecc * ecc) * Math.sin(E1) * tilt; k ? c.lineTo(X, Y) : c.moveTo(X, Y); } c.stroke(); }
  if (star.kind === 'blackhole') { const g = c.createRadialGradient(x, y, sr * .9, x, y, sr * 2.6); g.addColorStop(0, 'rgba(255,170,70,.9)'); g.addColorStop(.35, 'rgba(255,120,40,.35)'); g.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, sr * 2.6, 0, TAU); c.fill(); c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, sr, 0, TAU); c.fill(); }
  else { const g = c.createRadialGradient(x, y, 0, x, y, sr * 2.8); g.addColorStop(0, 'rgba(255,230,150,.95)'); g.addColorStop(.3, 'rgba(255,190,80,.4)'); g.addColorStop(1, 'rgba(255,170,60,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, sr * 2.8, 0, TAU); c.fill(); c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(x, y, sr, 0, TAU); c.fill(); }
  bodies.forEach((b, i) => { const col = b.col || '#6FE3FF', [X, Y] = pos(b, t), per = b.period || 6;
    for (let k = 28; k >= 1; k--) { const [tx, ty] = pos(b, t - k * per * .011); c.globalAlpha = a * (1 - k / 28) * .55; c.fillStyle = col; c.beginPath(); c.arc(tx, ty, (b.r ?? 14) * K * (1 - k / 40), 0, TAU); c.fill(); } c.globalAlpha = a;
    const bg = c.createRadialGradient(X - 4 * K, Y - 4 * K, 1, X, Y, (b.r ?? 14) * K); bg.addColorStop(0, '#fff'); bg.addColorStop(.35, col); bg.addColorStop(1, rgba(col.length === 7 ? col : '#6FE3FF', .85)); c.fillStyle = bg; c.beginPath(); c.arc(X, Y, (b.r ?? 14) * K, 0, TAU); c.fill();
    if (b.label) xText(b.label.toUpperCase(), X, Y - ((b.r ?? 14) + 26) * K, F(900, 24), T.ink, 'center', 7);
    if (e.vectors && i === (e.focus ?? 0)) { const va = eo(seg(t, e.vAt ?? 1, (e.vAt ?? 1) + .5)); if (va > 0) { const [X2, Y2] = pos(b, t + .02), vx = X2 - X, vy = Y2 - Y, vl = Math.hypot(vx, vy) || 1, sp = Math.min(1.9, Math.max(.5, vl / (TAU * R * (b.a ?? 1) / per * .02 * (1 + tilt) / 2))), gx = x - X, gy = y - Y, gl = Math.hypot(gx, gy) || 1, gs = Math.min(1.8, Math.max(.6, (R * (b.a ?? 1) / gl) ** 2));
        c.globalAlpha = a * va; xArrow(X, Y, X + vx / vl * 120 * K * sp * va, Y + vy / vl * 120 * K * sp * va, T.cyan, 6); xArrow(X, Y, X + gx / gl * 90 * K * gs * va, Y + gy / gl * 90 * K * gs * va, T.r, 6);
        xText('SPEED', X + vx / vl * 150 * K * sp, Y + vy / vl * 150 * K * sp - 24 * K, F(900, 24), T.cyan); xText('GRAVITY', X + gx / gl * 120 * K * gs, Y + gy / gl * 120 * K * gs + 26 * K, F(900, 24), T.r); c.globalAlpha = a; } } });
  c.restore(); };

// gravwell: a stretched-grid gravity well with a heavy mass at the bottom and balls spiralling in. mass: 'star' | 'blackhole'. wave: true adds ripples.
// balls: [{r0 (start radius 0-1), spin, decay, col, label}]
O.gravwell = (e, t) => { const a = fadeIO(e, t, .4); if (a <= 0) return; const cx = (e.x ?? .5) * W, cy = (e.y ?? .46) * H, R = (e.r ?? .46) * Math.min(W, H * 1.5), grow = eo(seg(t, .2, e.grow ?? 1.6)), soft = e.mass === 'blackhole' ? .02 : .08, dp = (e.depth ?? .22) * grow;
  const hgt = (gx, gz) => { const rad = Math.hypot(gx, gz); let h = -dp / Math.sqrt(rad * rad * 6 + soft); if (e.wave) h += .035 * Math.sin(rad * 14 - t * 6) * Math.exp(-rad * 2.2) * grow; return h; };
  const pr = (gx, gz, h) => { const d = 1 + gz * .28; return [cx + gx * R / d, cy + (-gz * .5 * R - h * R * .75) / d]; };
  c.save(); c.globalAlpha = a; c.lineWidth = 2 * K; const N = 15, S2 = 36;
  for (let dir = 0; dir < 2; dir++) for (let i = 0; i < N; i++) { const g0 = -1 + 2 * i / (N - 1); let prev = null; for (let k = 0; k <= S2; k++) { const g1 = -1 + 2 * k / S2, gx = dir ? g1 : g0, gz = dir ? g0 : g1, h = hgt(gx, gz), q = pr(gx, gz, h); if (prev) { c.strokeStyle = `rgba(111,227,255,${.18 + Math.min(.6, -h * .55)})`; c.beginPath(); c.moveTo(prev[0], prev[1]); c.lineTo(q[0], q[1]); c.stroke(); } prev = q; } }
  const [mx, my] = pr(0, 0, hgt(0, 0)), mr = (e.mass === 'blackhole' ? 34 : 44) * K * (.4 + .6 * grow);
  if (e.mass === 'blackhole') { const g = c.createRadialGradient(mx, my, mr * .9, mx, my, mr * 2.4); g.addColorStop(0, 'rgba(255,160,60,.85)'); g.addColorStop(1, 'rgba(255,120,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(mx, my, mr * 2.4, 0, TAU); c.fill(); c.fillStyle = '#000'; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill(); }
  else { const g = c.createRadialGradient(mx, my, 0, mx, my, mr * 2.4); g.addColorStop(0, 'rgba(255,235,160,.95)'); g.addColorStop(.35, 'rgba(255,190,80,.4)'); g.addColorStop(1, 'rgba(255,170,60,0)'); c.fillStyle = g; c.beginPath(); c.arc(mx, my, mr * 2.4, 0, TAU); c.fill(); c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(mx, my, mr, 0, TAU); c.fill(); }
  const ball = (b, tt) => { const t0 = e.fallAt ?? .8, rho = Math.max(.1, (b.r0 ?? .85) - (b.decay ?? .09) * Math.max(0, tt - t0)), th = (b.phase || 0) + (b.spin ?? 1.1) * tt * (1 + ((b.r0 ?? .85) - rho) * 3); return [rho * Math.cos(th), rho * Math.sin(th)]; };
  (e.balls || [{ r0: .85, spin: 1.1, decay: .09, col: '#6FE3FF' }]).forEach(b => { const bp = seg(t, .6, 1.1); if (bp <= 0) return; for (let k = 26; k >= 0; k--) { const [gx, gz] = ball(b, t - k * .045), [X, Y] = pr(gx, gz, hgt(gx, gz)), d = 1 + gz * .28; c.globalAlpha = a * bp * (1 - k / 27) * .6; c.fillStyle = b.col || '#6FE3FF'; c.beginPath(); c.arc(X, Y - 10 * K, 13 * K / d * (k ? 1 - k / 40 : 1), 0, TAU); c.fill(); }
    c.globalAlpha = a * bp; const [gx, gz] = ball(b, t), [X, Y] = pr(gx, gz, hgt(gx, gz)), d = 1 + gz * .28, r = 16 * K / d, gg = c.createRadialGradient(X - r * .3, Y - 10 * K - r * .3, 1, X, Y - 10 * K, r); gg.addColorStop(0, '#fff'); gg.addColorStop(.4, b.col || '#6FE3FF'); gg.addColorStop(1, 'rgba(20,40,90,.9)'); c.fillStyle = gg; c.beginPath(); c.arc(X, Y - 10 * K, r, 0, TAU); c.fill();
    if (b.label) xText(b.label.toUpperCase(), X, Y - 10 * K - r - 22 * K, F(900, 24), T.ink, 'center', 7); c.globalAlpha = a; });
  if (e.label) xText(e.label.toUpperCase(), cx, (e.ly ?? .12) * H, F(900, 34), T.ink); c.restore(); };

// cutaway: a planet with a wedge cut out, its layers revealed one by one with leader lines. layers go outer to inner, each with its OUTER radius r (0-1).
const XEARTH = [{ label: 'Crust', note: '5-70 km thick', col: '#8b6b4a', r: 1 }, { label: 'Mantle', note: '~2,900 km thick', col: '#d9622b', r: .994 }, { label: 'Outer core', note: 'liquid, ~2,300 km thick', col: '#f0a23a', r: .546 }, { label: 'Inner core', note: 'solid, ~1,220 km radius', col: '#ffe08a', r: .191 }];
O.cutaway = (e, t) => { const a = fadeIO(e, t, .4); if (a <= 0) return; const L = e.layers || XEARTH, n = L.length, R = (e.r ?? (PORTRAIT ? .25 : .36)) * (PORTRAIT ? W : H), cx = (e.x ?? (PORTRAIT ? .31 : .34)) * W, cy = (e.y ?? .44) * H;
  const open = eo(seg(t, .3, 1.1)), half = (e.wedge ?? .5) * open, ang0 = -half, ang1 = half;
  c.save(); c.globalAlpha = a;
  c.save(); c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.moveTo(cx, cy); c.arc(cx, cy, R * 1.01, ang0, ang1); c.closePath(); c.clip('evenodd'); E_planet({ kind: e.kind || 'earth', x: cx, y: cy, r: R, light: -2.4, glow: 1.1 }, t); c.restore();
  c.save(); c.beginPath(); c.moveTo(cx, cy); c.arc(cx, cy, R, ang0, ang1); c.closePath(); c.clip(); c.fillStyle = '#161a2a'; c.fillRect(cx - R, cy - R, R * 2, R * 2);
  L.forEach((q, i) => { const at = q.at ?? 1 + i * .6, p = eo(seg(t, at, at + .35)); if (p <= 0) return; c.globalAlpha = a * p; c.fillStyle = q.col || '#999'; c.beginPath(); c.arc(cx, cy, R * q.r, 0, TAU); c.fill(); c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 2 * K; c.stroke(); }); c.restore();
  c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 3 * K; c.beginPath(); c.moveTo(cx + Math.cos(ang0) * R, cy + Math.sin(ang0) * R); c.lineTo(cx, cy); c.lineTo(cx + Math.cos(ang1) * R, cy + Math.sin(ang1) * R); c.stroke();
  const gap = (e.gap ?? 86) * K, lx = cx + R * 1.2;
  L.forEach((q, i) => { const at = q.at ?? 1 + i * .6, p = eo(seg(t, at + .15, at + .55)); if (p <= 0) return; const inner = i + 1 < n ? L[i + 1].r : 0, mid = (q.r + inner) / 2 * R, sx = cx + mid, sy = cy, ly = cy - (n - 1) / 2 * gap + i * gap;
    c.globalAlpha = a * p; c.strokeStyle = q.col || '#ccc'; c.lineWidth = 3 * K; c.beginPath(); c.moveTo(sx, sy); c.lineTo(lx - 14 * K, ly); c.stroke(); c.fillStyle = q.col || '#ccc'; c.beginPath(); c.arc(sx, sy, 6 * K, 0, TAU); c.fill();
    const mw = W - lx - 28 * K0; xText((q.label || '').toUpperCase(), lx + (1 - p) * 20 * K, ly - 12 * K, F(900, 30), T.ink, 'left', 7, mw); if (q.note) xText(q.note.toUpperCase(), lx + (1 - p) * 20 * K, ly + 20 * K, F(700, 20), T.y, 'left', 6, mw); });
  c.restore(); };

// chain: an animated cause-and-effect flow. steps: [{text, sub, at, tone}] light up one at a time with an arrow pulse between them; loop: true draws the feedback arrow back to step 1.
O.chain = (e, t) => { const a = fadeIO(e, t, .3); if (a <= 0) return; const st = e.steps || [], n = st.length; if (!n) return; const vert = e.dir ? e.dir === 'v' : PORTRAIT, cx = (e.x ?? .5) * W - (e.loop && vert ? 44 * K : 0), cy = (e.y ?? .46) * H;
  let bw = (e.w ?? (vert ? 640 : 400)) * K, bh = (e.h ?? (vert ? 120 : 150)) * K, gap = (e.gap ?? (vert ? 74 : 100)) * K; const tot = n * (vert ? bh : bw) + (n - 1) * gap, fs = Math.min(1, (vert ? H * .66 : W * .9) / tot); bw *= fs; bh *= fs; gap *= fs; const t0 = (vert ? cy - tot * fs / 2 : cx - tot * fs / 2);
  const at = i => st[i].at ?? i * (e.every ?? 1.1), center = i => vert ? [cx, t0 + i * (bh + gap) + bh / 2] : [t0 + i * (bw + gap) + bw / 2, cy]; let newest = -1; for (let i = 0; i < n; i++) if (t >= at(i)) newest = i;
  c.save(); c.globalAlpha = a;
  for (let i = 0; i < n - 1; i++) { const q = seg(t, at(i + 1) - .45, at(i + 1) - .05); if (q <= 0) continue; const [X, Y] = center(i), [X2, Y2] = center(i + 1), sx = vert ? X : X + bw / 2, sy = vert ? Y + bh / 2 : Y, ex = vert ? X2 : X2 - bw / 2, ey = vert ? Y2 - bh / 2 : Y2; xArrow(sx, sy, lerp(sx, ex, q), lerp(sy, ey, q), T.y, 6); }
  st.forEach((s, i) => { const p = back(seg(t, at(i), at(i) + .4)); if (p <= 0) return; const [X, Y] = center(i), tone = s.tone === 'red' ? T.r : s.tone === 'green' ? T.green : i === newest ? T.y : T.line; c.save(); c.globalAlpha = a * (i === newest ? 1 : .68) * Math.min(1, p); c.translate(X, Y); c.scale(.85 + .15 * Math.min(1.1, p), .85 + .15 * Math.min(1.1, p)); c.translate(-X, -Y);
    c.fillStyle = T.panel; c.beginPath(); c.roundRect(X - bw / 2, Y - bh / 2, bw, bh, 18 * K); c.fill(); c.strokeStyle = tone; c.lineWidth = (i === newest ? 5 : 3) * K; c.stroke();
    c.fillStyle = tone === T.line ? T.sub : tone; c.beginPath(); c.arc(X - bw / 2 + 36 * K * fs, Y - bh / 2 + 36 * K * fs, 22 * K * fs, 0, TAU); c.fill(); xText(String(i + 1), X - bw / 2 + 36 * K * fs, Y - bh / 2 + 37 * K * fs, A(26 * fs), '#0b0f1d', 'center', 0);
    const lines = String(s.text || '').split('\n'); lines.forEach((ln, k) => xText(ln.toUpperCase(), X + 18 * K * fs, Y + (k - (lines.length - 1) / 2) * 38 * K * fs - (s.sub ? 14 : 0) * K * fs, F(900, 34 * fs), T.ink, 'center', 0)); if (s.sub) xText(s.sub.toUpperCase(), X + 18 * K * fs, Y + (lines.length * 19 + 8) * K * fs, F(700, 21 * fs), T.sub, 'center', 0); c.restore(); });
  if (e.loop && t >= at(n - 1) + .5) { const q = eo(seg(t, at(n - 1) + .5, at(n - 1) + 1.2)), [X, Y] = center(0), [X2, Y2] = center(n - 1); c.strokeStyle = T.r; c.lineWidth = 5 * K; c.setLineDash([16 * K, 12 * K]); c.lineDashOffset = -t * 50 * K; c.beginPath();
    if (vert) { const ox = cx + bw / 2 + 56 * K; c.moveTo(X2 + bw / 2, Y2); c.lineTo(ox, Y2); c.lineTo(ox, lerp(Y2, Y, q)); } else { const oy = cy + bh / 2 + 70 * K; c.moveTo(X2, Y2 + bh / 2); c.lineTo(X2, oy); c.lineTo(lerp(X2, X, q), oy); if (q >= 1) c.lineTo(X, Y + bh / 2 + 6 * K); } c.stroke(); c.setLineDash([]);
    if (q >= 1) { if (vert) { xArrow(cx + bw / 2 + 56 * K, Y, cx + bw / 2 + 6 * K, Y, T.r, 5); c.save(); c.translate(cx + bw / 2 + 92 * K, cy); c.rotate(Math.PI / 2); xText((e.loopLabel || 'AND AGAIN').toUpperCase(), 0, 0, F(900, 28), T.r); c.restore(); } else { xArrow(X, cy + bh / 2 + 70 * K, X, Y + bh / 2 + 6 * K, T.r, 5); xText((e.loopLabel || 'AND AGAIN').toUpperCase(), cx, cy + bh / 2 + 120 * K, F(900, 28), T.r); } } }
  c.restore(); };

// callout: dim the picture except a ring around (x, y) and point at it with a label ("look here"). x y = the point; lx ly = the label (screen fractions).
O.callout = (e, t) => { const a = fadeIO(e, t, .3); if (a <= 0) return; const tq = tgt(e.target), th = tgtHead(tq), [x, y] = th && e.on !== 'body' ? [th[0], th[1]] : tq ? [tq.x, tq.y] : PX(e), r = e.r != null ? e.r * K : th ? th[2] * 1.5 : 120 * K, op = eo(seg(t, 0, .4)), rr = r * (1.6 - .6 * op), dim = (e.dim ?? .5) * a * op;
  c.save(); c.fillStyle = `rgba(2,4,12,${dim})`; c.beginPath(); c.rect(0, 0, W, H); c.arc(x, y, rr, 0, TAU); c.fill('evenodd');
  c.globalAlpha = a * op; c.strokeStyle = T.y; c.lineWidth = 5 * K; c.setLineDash([22 * K, 14 * K]); c.lineDashOffset = -t * 60 * K; c.beginPath(); c.arc(x, y, rr * (1 + .04 * Math.sin(t * 5)), 0, TAU); c.stroke(); c.setLineDash([]);
  if (e.text) { const up = y > H * .5, lx = (e.lx ?? Math.max(.28, Math.min(.72, x / W + (x < W / 2 ? .18 : -.18)))) * W, ly = (e.ly ?? (y / H + (up ? -.2 : .2))) * H, lp = eo(seg(t, .25, .65)); c.globalAlpha = a * lp;
    c.strokeStyle = T.y; c.lineWidth = 4 * K; const an = Math.atan2(ly - y, lx - x); c.beginPath(); c.moveTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); c.lineTo(lx - Math.cos(an) * 10 * K, ly - Math.sin(an) * 10 * K - (up ? -40 : 40) * K * 0); c.stroke();
    xText(e.text.toUpperCase(), lx, ly, A(58), T.y, 'center', 12); if (e.sub) xText(e.sub.toUpperCase(), lx, ly + 54 * K, F(900, 28), T.ink, 'center', 8); }
  c.restore(); };

// vector: an animated arrow for a force, a speed or a direction, tied to what it acts on. from: a target ("you", a world element's
// id, or its type like "planet") or x, y (screen fractions). Direction: toward / away (a target or {x, y}; it re-aims every frame, so it
// stays right while things move) or dir: 'up' | 'down' | 'left' | 'right' or degrees (0 = right, 90 = down: clockwise on screen).
// len (design px, default 220; arrows that compare forces should use lengths in proportion), w (thickness 9), tone, label, head: true
// (start from YOU's helmet), gap (px from the target's centre; default its edge), pulse: true (breathes while held).
const TONE = { red: '#ff5a4e', cyan: '#6FE3FF', yellow: '#FFD23F', green: '#5BE38A', white: '#f3f5fa' };
function vecFrom(e) { const src = tgt(e.from); if (src) { const h = e.head ? tgtHead(src) : null; return { x: h ? h[0] : src.x, y: h ? h[1] : src.y, r: h ? h[2] : src.r }; } const [x, y] = PX(e); return { x, y, r: 0 }; }
function vecAngle(e, x0, y0) { const aim = e.toward ?? e.away; if (aim != null) { const q = typeof aim === 'object' ? null : tgt(aim), tx = q ? q.x : ((aim.x ?? .5) * W), ty = q ? q.y : ((aim.y ?? .5) * H);
    return Math.atan2(ty - y0, tx - x0) + (e.away != null ? Math.PI : 0); }
  const D = { right: 0, down: 90, left: 180, up: 270 }; return ((typeof e.dir === 'string' ? D[e.dir] : (e.dir ?? 0)) || 0) * Math.PI / 180; }
O.vector = (e, t) => { const a = fadeIO(e, t, .12); if (a <= 0) return; const o = vecFrom(e), an = vecAngle(e, o.x, o.y), gap = e.gap != null ? e.gap * K : o.r * .95;
  const g = spring(t, e.stiff ?? 16, e.damp ?? .55), L = Math.max(0, (e.len ?? 220) * K * g * (e.pulse ? 1 + .06 * Math.sin(t * 6) : 1)), col = TONE[e.tone] || e.tone || TONE.red;
  const cs = Math.cos(an), sn = Math.sin(an), sx = o.x + cs * gap, sy = o.y + sn * gap, ex = sx + cs * L, ey = sy + sn * L;
  c.save(); c.globalAlpha = a; c.shadowColor = col; c.shadowBlur = 16 * K; xArrow(sx, sy, ex, ey, col, e.w ?? 9); c.shadowBlur = 0;
  if (e.label && g > .6) { const lp = eo(seg(t, .25, .55)); c.globalAlpha = a * lp; const side = e.labelSide === 'left' ? -1 : 1, px = -sn * side, py = cs * side, mxp = (sx + ex) / 2, myp = (sy + ey) / 2;   // beside the arrow's middle, never on what it points at
    c.font = F(900, e.size || 28); const tw = c.measureText(e.label.toUpperCase()).width, al = Math.abs(px) < .35 ? 'center' : px > 0 ? 'left' : 'right', lx = mxp + px * 26 * K, ly = myp + py * 26 * K;
    xText(e.label.toUpperCase(), clamp(lx, (al === 'left' ? 0 : al === 'right' ? tw : tw / 2) + 24 * K, W - (al === 'right' ? 0 : al === 'left' ? tw : tw / 2) - 24 * K), clamp(ly, 40 * K, H - 40 * K), F(900, e.size || 28), col, al, 8); }
  c.restore(); };

// tidal: explains tidal stretching (spaghettification) in three beats on one picture. 1) pull: the mass pulls the near side, the
// centre and the far side of a body, with arrows sized by 1/distance² (near longest). 2) diff: the same pulls seen from the body's
// centre: the near side is pulled in, the far side is left behind (its arrow turns to point AWAY), and the middle one fades. 3) stretch:
// the body stretches along the line to the mass (and with rip: true breaks into a stream that spirals in).
// side: 'top' | 'left' | 'right' (where the mass is; default top in 9:16, left in 16:9) · mass: 'blackhole' | a planet kind · body: a
// planet kind ('earth', 'moon', 'mars'…) · at: {pull, diff, stretch, rip} seconds inside the element (defaults .5, 2.4, 3.6, none)
// · amount (stretch, .7) · x y r (body centre and radius, screen fractions) · dist (mass distance in body radii, 3.2) · labels: false hides them.
O.tidal = (e, t) => { const a = fadeIO(e, t, .35); if (a <= 0) return; const side = e.side || (PORTRAIT ? 'top' : 'left'), dv = { top: [0, -1], left: [-1, 0], right: [1, 0], bottom: [0, 1] }[side] || [0, -1];
  const at = { pull: .5, diff: 2.4, stretch: 3.6, ...(e.at || {}) }, cx = (e.x ?? .5) * W, cy = (e.y ?? (PORTRAIT ? .56 : .52)) * H, R = (e.r ?? (PORTRAIT ? .17 : .17)) * (PORTRAIT ? W : H);
  const D = R * (e.dist ?? 3.2), mx = cx + dv[0] * D, my = cy + dv[1] * D, mr = R * .62, ang = Math.atan2(dv[1], dv[0]);
  const st = 1 + (e.amount ?? .7) * eio(seg(t, at.stretch, at.stretch + 1.6)) + (t > at.stretch ? .015 * Math.sin(t * 9) * seg(t, at.stretch, at.stretch + .4) : 0);
  c.save(); c.globalAlpha = a;
  if ((e.mass || 'blackhole') === 'blackhole') E.blackhole({ x: mx, y: my, r: mr }, t); else E_planet({ kind: e.mass, x: mx, y: my, r: mr, light: ang + Math.PI, glow: 1.1 }, t);
  // the body (a shaded 3D-looking sphere) stretched along the axis; with rip, the near end sheds a stream that spirals in
  const rip = at.rip != null ? seg(t, at.rip, at.rip + 2.5) : 0;
  c.save(); c.translate(cx, cy); c.rotate(ang); c.scale(st, 1 / Math.sqrt(st)); c.rotate(-ang); c.globalAlpha = a * (1 - .5 * rip); E_planet({ kind: e.body || 'earth', x: 0, y: 0, r: R, light: ang, glow: 1.1 }, t); c.restore();
  if (rip > 0) { for (let i = 0; i < 70; i++) { const u = ((i / 70) + t * .25) % 1, pr = u * rip; if (pr <= 0) continue; const th = pr * 3.2, rad = lerp(D, mr * 1.05, pr), ox = cx + dv[0] * R * st, oy = cy + dv[1] * R * st;
      const bx = lerp(ox, mx + Math.cos(ang + Math.PI + th) * rad * .3, pr), by = lerp(oy, my + Math.sin(ang + Math.PI + th) * rad * .3, pr); c.globalAlpha = a * (1 - pr) * .9; c.fillStyle = i % 3 ? '#ffb15c' : '#7fb6ff'; c.beginPath(); c.arc(bx, by, (7 - 4 * pr) * K, 0, TAU); c.fill(); } c.globalAlpha = a; }
  // the three pull arrows, then the same pulls relative to the centre
  const pts = [[1, 'near'], [0, 'mid'], [-1, 'far']], p1 = spring(t - at.pull, 15, .55), q = eio(seg(t, at.diff, at.diff + .9)), Lc = R * .95, lab = e.labels !== false;
  if (t >= at.pull && rip < .3) for (const [sgn, nm] of pts) { const d = D - sgn * R, m = (D / d) ** 2, rel = m - 1, len = lerp(m, rel, q) * Lc * p1 * (1 - rip * 3);
    const px = cx + dv[0] * R * st * sgn, py = cy + dv[1] * R * st * sgn, col = nm === 'near' ? TONE.red : nm === 'far' ? TONE.cyan : TONE.yellow;
    if (nm === 'mid' && q >= .99) continue; c.globalAlpha = a * (nm === 'mid' ? 1 - q : 1);
    if (Math.abs(len) > 6 * K) { c.shadowColor = col; c.shadowBlur = 14 * K; xArrow(px, py, px + dv[0] * len, py + dv[1] * len, col, 10); c.shadowBlur = 0; }
    if (lab && p1 > .5) { const perp = [-dv[1], dv[0]], off = (PORTRAIT ? 1 : 1) * R * .55, tx = px + perp[0] * off * (side === 'top' ? 1.9 : 0) + dv[0] * (len / 2), ty = py + perp[1] * off * (side === 'top' ? 0 : 1.15) + dv[1] * (len / 2) + (side === 'top' ? 0 : (sgn > 0 ? -1 : 1) * 0);
      const txt = q < .5 ? (nm === 'near' ? 'PULLED HARDER' : nm === 'far' ? 'PULLED LESS' : 'CENTRE') : (nm === 'near' ? 'PULLED IN' : nm === 'far' ? 'LEFT BEHIND' : '');
      if (txt) { c.globalAlpha = a * (nm === 'mid' ? 1 - q : 1) * eo(seg(t, at.pull + .3, at.pull + .6)); xText(txt, clamp(tx, 130 * K, W - 130 * K), ty, F(900, 26), col, 'center', 8); } } }
  if (lab && t >= at.stretch) { c.globalAlpha = a * eo(seg(t, at.stretch + .2, at.stretch + .7)) * (1 - rip); const perp = [-dv[1], dv[0]], ox = cx + perp[0] * R * 1.35, oy = cy + perp[1] * R * 1.35, L2 = R * st * .9;
    xArrow(ox, oy, ox + dv[0] * L2, oy + dv[1] * L2, TONE.yellow, 6); xArrow(ox, oy, ox - dv[0] * L2, oy - dv[1] * L2, TONE.yellow, 6); xText(e.stretchLabel || 'STRETCH', ox + perp[0] * 56 * K, oy + perp[1] * 56 * K, A(54), TONE.yellow, 'center', 10); }
  c.restore(); };

// trajectory: why a small hop can be forever. A side view of a body's surface with launches at different speeds, with real
// (Newtonian) paths: below escape speed the path arcs and falls back, at or above it the path never comes back. shots: [{v (×escape
// speed: 0.5 arcs and lands, 1.1 escapes), angle (degrees from straight up, default 15), label, at (s), tone, you: true (rides a tiny YOU)}]
// · kind: 'comet' | 'moon' | 'earth' | 'mars' | 'asteroid' (the ground) · ground (y of the surface top, .80) · escape: label for the escape
// speed line, e.g. "ESCAPE SPEED 0.9 m/s" · fly (seconds a launch takes on screen, 2.6) · scale (how many body radii the frame shows, 1).
const TRAJ = new WeakMap();
function trajPath(sh) { let path = TRAJ.get(sh); if (path) return path; path = []; const v = sh.v * Math.SQRT2, an = (sh.angle ?? 15) * Math.PI / 180; let x = 0, y = 1, vx = Math.sin(an) * v, vy = Math.cos(an) * v, tt = 0; const dt = .002;
  for (let k = 0; k < 60000; k++) { const r = Math.hypot(x, y), acc = 1 / (r * r * r); vx -= x * acc * dt; vy -= y * acc * dt; x += vx * dt; y += vy * dt; tt += dt; if (k % 10 === 0) path.push([x, y, tt]);
    if (Math.hypot(x, y) < 1 && k > 50) { const h = Math.hypot(x, y); path.push([x / h, y / h, tt]); path.landed = true; break; } if (Math.hypot(x, y) > 6) break; }
  TRAJ.set(sh, path); return path; }
O.trajectory = (e, t) => { const a = fadeIO(e, t, .35); if (a <= 0) return; const shots = e.shots || [{ v: .6, label: 'SLOW HOP' }, { v: 1.15, label: 'TOO FAST', at: 3.2 }], paths = shots.map(trajPath), gy = (e.ground ?? .8) * H, kind = e.kind || 'comet';
  // fit: the highest and widest LANDING path fills about 60% of the sky and 80% of the width (escaping paths simply leave the frame)
  let hMax = .05, xMax = .05; paths.forEach(p => { if (!p.landed) return; for (const [x, y] of p) { hMax = Math.max(hMax, y - 1 + x * x / 2); xMax = Math.max(xMax, Math.abs(x)); } });
  const Rb = Math.min((PORTRAIT ? H * .9 : W * .9) / (e.scale ?? 1), (gy - (e.ly ?? .16) * H - 120 * K) / hMax, W * .4 / xMax), bx = W * .5, by = gy + Rb;
  c.save(); c.globalAlpha = a;
  if (kind === 'comet' || kind === 'asteroid') { const gr = c.createRadialGradient(bx, gy, Rb * .02, bx, by, Rb); gr.addColorStop(0, kind === 'comet' ? '#8f8577' : '#8a7f72'); gr.addColorStop(.25, kind === 'comet' ? '#5d564d' : '#5a5148'); gr.addColorStop(1, '#2a2723'); c.fillStyle = gr; c.beginPath(); c.arc(bx, by, Rb, 0, TAU); c.fill();
    const Rg = rng(kind === 'comet' ? 67 : 433); c.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 26; i++) { const th = -Math.PI / 2 + (Rg() - .5) * Math.min(1.3, W / Rb), dd = Rb * (.97 - Rg() * .08), r = (8 + Rg() * 30) * K; c.beginPath(); c.ellipse(bx + Math.cos(th) * dd, by + Math.sin(th) * dd, r, r * .4, th + Math.PI / 2, 0, TAU); c.fill(); }
    c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 3 * K; c.beginPath(); c.arc(bx, by, Rb, Math.PI * 1.02, Math.PI * 1.98); c.stroke(); }
  else E_planet({ kind, x: bx, y: by, r: Rb, light: -Math.PI / 2, glow: 1 }, t);
  if (e.escape) { const ep = eo(seg(t, .3, .7)); c.globalAlpha = a * ep; xText(e.escape.toUpperCase(), W / 2, (e.ly ?? .16) * H, F(900, 32), TONE.yellow, 'center', 8, W * .9); c.globalAlpha = a; }
  const P = ([x, y]) => [bx + x * Rb, by - y * Rb], onScreen = ([X, Y]) => X > 60 * K && X < W - 60 * K && Y > (e.ly ?? .16) * H + 70 * K && Y < gy - 20 * K;
  shots.forEach((sh, i) => { const path = paths[i], t0 = sh.at ?? (.8 + i * 3), fly = e.fly ?? 2.6; if (t < t0) return; const col = TONE[sh.tone] || sh.tone || (sh.v >= 1 ? TONE.red : TONE.cyan);
    const u = path.landed ? eio(seg(t, t0, t0 + fly)) : eo(seg(t, t0, t0 + fly)), n = Math.max(1, Math.floor(u * (path.length - 1)));
    c.strokeStyle = col; c.lineWidth = 5 * K; c.setLineDash([18 * K, 12 * K]); c.lineDashOffset = -t * 40 * K; c.beginPath(); for (let k = 0; k <= n; k++) { const [X, Y] = P(path[k]); k ? c.lineTo(X, Y) : c.moveTo(X, Y); } c.stroke(); c.setLineDash([]);
    const [HX, HY] = P(path[n]), done = u >= 1;
    if (sh.you) { const [PX2, PY2] = P(path[Math.max(0, n - 3)]); astro(HX, HY - 40 * K, 110 * K, done ? 0 : clamp((HX - PX2) / (Math.abs(HY - PY2) + 4 * K) * .25, -.5, .5), t, 0, false, { pose: done && path.landed ? 'float' : 'panic', mood: path.landed ? 'happy' : 'scared' }); }
    else { c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 18 * K; c.beginPath(); c.arc(HX, HY, 14 * K, 0, TAU); c.fill(); c.shadowBlur = 0; }
    if (done && path.landed) { const ring = seg(t, t0 + fly, t0 + fly + .6); c.globalAlpha = a * (1 - ring); c.strokeStyle = col; c.lineWidth = 4 * K; c.beginPath(); c.ellipse(HX, HY, 60 * K * ring + 10 * K, 18 * K * ring + 4 * K, 0, 0, TAU); c.stroke(); c.globalAlpha = a; }
    if (sh.label) { const lab = sh.label.toUpperCase() + (done ? (path.landed ? ' · LANDS' : ' · GONE') : '');
      let li = Math.floor(path.length * .5); if (!path.landed) { li = 0; for (let k = 0; k < path.length; k++) if (onScreen(P(path[k]))) li = k; li = Math.floor(li * .6); }   // escaping paths: label the part still on screen
      const [LX, LY] = P(path[li]); c.font = F(900, 28); const tw = c.measureText(lab).width / 2 + 30 * K; xText(lab, clamp(LX + (LX < W / 2 ? 1 : -1) * 30 * K + (LX < W / 2 ? tw : -tw), tw, W - tw), clamp(LY - 30 * K, (e.ly ?? .16) * H + 70 * K, gy - 40 * K), F(900, 28), col, 'center', 8); } });
  c.restore(); };

// dual: two synchronized panels that run the SAME screen time at different rates, so the difference is felt, not read.
// Side by side in 16:9, top and bottom in 9:16. a, b: {label, sub, col, kind: 'clock' (to: seconds reached, shown as a clock + "1 hour"/
// "7.0 years") | 'fall' (g in m/s², h drop height in m: a ball falls in true proportion; the slower panel takes t1 seconds)}.
// t1 (seconds the comparison runs, 3) · t1a (start, .4) · vs (the middle badge, "VS") · title
const clockFace = (x, y, r, frac, col) => { c.save(); c.fillStyle = 'rgba(6,9,20,.75)'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.strokeStyle = col; c.lineWidth = 6 * K; c.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; c.lineWidth = 3 * K; c.beginPath(); c.moveTo(x + Math.cos(a) * r * .82, y + Math.sin(a) * r * .82); c.lineTo(x + Math.cos(a) * r * .94, y + Math.sin(a) * r * .94); c.stroke(); }
  const hand = (a, l, w) => { c.lineWidth = w * K; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a - Math.PI / 2) * r * l, y + Math.sin(a - Math.PI / 2) * r * l); c.stroke(); };
  c.strokeStyle = T.ink; hand(frac * TAU / 12, .5, 8); c.strokeStyle = col; hand(frac * TAU, .78, 5); c.fillStyle = col; c.beginPath(); c.arc(x, y, 8 * K, 0, TAU); c.fill(); c.restore(); };
O.dual = (e, t) => { const a = fadeIO(e, t, .35); if (a <= 0) return; const vert = e.dir ? e.dir === 'v' : PORTRAIT, t1a = e.t1a ?? .4, t1 = e.t1 ?? 3, sides = [e.a || {}, e.b || {}];
  const pw = vert ? W * .88 : W * .43, ph = vert ? H * .3 : H * .62, cx = W / 2, cy = (e.y ?? (PORTRAIT ? .45 : .52)) * H, gap = (vert ? 40 : 60) * K;
  const falls = sides.filter(q => q.kind === 'fall'), Tmax = Math.max(.001, ...falls.map(q => Math.sqrt(2 * (q.h ?? 2) / (q.g ?? 9.8))));
  c.save(); c.globalAlpha = a; if (e.title) xText(e.title.toUpperCase(), cx, cy - (vert ? ph + gap / 2 + 60 * K : ph / 2 + 70 * K), F(900, 34), T.y, 'center', 8, W * .9);
  sides.forEach((q, i) => { const px = vert ? cx : cx + (i ? 1 : -1) * (pw / 2 + gap / 2), py = vert ? cy + (i ? 1 : -1) * (ph / 2 + gap / 2) : cy, col = TONE[q.col] || q.col || (i ? TONE.cyan : TONE.yellow), en = eo(seg(t, i * .15, i * .15 + .4));
    c.save(); c.globalAlpha = a * en; c.translate(0, (1 - en) * 40 * K); panel(px - pw / 2, py - ph / 2, pw, ph); c.strokeStyle = col; c.lineWidth = 3 * K; c.beginPath(); c.roundRect(px - pw / 2, py - ph / 2, pw, ph, 18 * K); c.stroke();
    xText((q.label || '').toUpperCase(), px, py - ph / 2 + 40 * K, F(900, 30), col, 'center', 6, pw * .9); if (q.sub) xText(q.sub.toUpperCase(), px, py - ph / 2 + 76 * K, F(700, 20), T.sub, 'center', 0, pw * .9);
    const u = eio(seg(t, t1a, t1a + t1));
    if (q.kind === 'fall') { const T0 = Math.sqrt(2 * (q.h ?? 2) / (q.g ?? 9.8)), st = clamp(u * Tmax / T0), y0 = py - ph / 2 + 120 * K, y1 = py + ph / 2 - 50 * K, by = y0 + (y1 - y0) * st * st;
      c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 3 * K; c.beginPath(); c.moveTo(px - pw * .3, y1 + 22 * K); c.lineTo(px + pw * .3, y1 + 22 * K); c.stroke();
      for (let k = 1; k <= 5; k++) { const sk = clamp(st - k * .06); c.globalAlpha = a * en * (.25 - k * .04); c.fillStyle = col; c.beginPath(); c.arc(px, y0 + (y1 - y0) * sk * sk, 20 * K, 0, TAU); c.fill(); } c.globalAlpha = a * en;
      const gr = c.createRadialGradient(px - 6 * K, by - 6 * K, 2, px, by, 22 * K); gr.addColorStop(0, '#fff'); gr.addColorStop(1, col); c.fillStyle = gr; c.beginPath(); c.arc(px, by, 22 * K, 0, TAU); c.fill();
      const lt = Math.min(T0, u * Tmax); xText(`${lt.toFixed(lt < 10 ? 2 : 1)} s`, px + pw * .3, py, A(48), T.ink, 'center', 8); if (st >= 1) xText('LANDED', px + pw * .3, py + 46 * K, F(900, 22), col, 'center', 6);
      xText(`g = ${q.g ?? 9.8} m/s²`, px - pw * .3, py, F(900, 24), T.sub, 'center', 6); }
    else { const to = q.to ?? 3600, sec = to * u, r = Math.min(pw, ph) * .26, ccx = vert ? px - pw * .26 : px, ccy = vert ? py + 20 * K : py - 10 * K;
      clockFace(ccx, ccy, r, sec / 3600 % 12 + (to > 86400 * 30 ? u * 40 : 0), col);   // years spin the hands as a blur
      xText(xFmtT(sec).toUpperCase(), vert ? px + pw * .16 : px, vert ? py + 20 * K : py + ph / 2 - 56 * K, A(vert ? 64 : 58), T.ink, 'center', 8, vert ? pw * .5 : pw * .9); }
    c.restore(); });
  const vs = spring(t - .5, 16, .5); if (vs > 0) { c.save(); c.translate(cx, cy); c.scale(vs, vs); c.fillStyle = T.r; c.beginPath(); c.arc(0, 0, 46 * K, 0, TAU); c.fill(); xText(e.vs || 'VS', 0, 2 * K, A(40), '#fff', 'center', 0); c.restore(); }
  c.restore(); };

// shockwave: an expanding blast ring (impact, supernova, solar flare) with a bright core flash, a soft trailing ring, flying debris,
// and the picture under the ring briefly bent outward (radial distortion). x y (centre, screen fractions; or from: a target) ·
// r (final radius as a fraction of the screen's long side, .7) · speed (seconds to expand, 1.2) · tone (yellow/red/cyan/white) ·
// shake (camera jolt, e.g. 18, decays by itself) · rings (1-3) · flash (true) · label
O.shockwave = (e, t) => { const dd = e.dur ?? (e.speed ?? 1.2) + .6; if (t > dd) return; const src = tgt(e.from), x = src ? src.x : (e.x ?? .5) * W, y = src ? src.y : (e.y ?? .5) * H, Rm = (e.r ?? .7) * Math.max(W, H), sp = e.speed ?? 1.2, col = TONE[e.tone] || e.tone || '#ffe2a6';
  c.save();
  for (let k = 0; k < (e.rings ?? 2); k++) { const tk = t - k * .14, u = seg(tk, 0, sp); if (u <= 0 || u >= 1) continue; const R = Rm * eo(u), fade = (1 - u) ** 1.4, w = (40 - k * 12) * K * (1 - u * .6);
    if (k === 0) { const band = 26 * K; c.save(); c.beginPath(); c.arc(x, y, R + band, 0, TAU); c.arc(x, y, Math.max(0, R - band), 0, TAU, true); c.clip(); const sc = 1 + .045 * fade; c.globalAlpha = .9;   // bend the picture under the ring outward
      c.translate(x, y); c.scale(sc, sc); c.translate(-x, -y); c.drawImage(cv, 0, 0); c.restore(); }
    const g = c.createRadialGradient(x, y, Math.max(0, R - w), x, y, R + w * .4); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.7, col); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.globalAlpha = fade * (k ? .5 : .95); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath(); c.arc(x, y, R + w, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; }
  if (e.flash !== false) { const f = 1 - seg(t, 0, .45); if (f > 0) { const g = c.createRadialGradient(x, y, 0, x, y, Rm * .35); g.addColorStop(0, `rgba(255,255,255,${f})`); g.addColorStop(.3, rgba(col.length === 7 ? col : '#ffe2a6', f * .6)); g.addColorStop(1, 'rgba(255,255,255,0)'); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; } }
  const Rg = rng(e.seed ?? 5); for (let i = 0; i < (e.debris ?? 40); i++) { const an = Rg() * TAU, v = .4 + Rg() * .7, u = seg(t, .03, sp * 1.3), d = Rm * eo(u) * v; if (u <= 0 || u >= 1) continue; c.globalAlpha = (1 - u) * .9; c.fillStyle = i % 4 ? col : '#ffffff';
    c.beginPath(); c.arc(x + Math.cos(an) * d, y + Math.sin(an) * d, (2 + Rg() * 5) * K * (1 - u * .5), 0, TAU); c.fill(); }
  c.globalAlpha = 1; if (e.label) { const lp = eo(seg(t, .2, .5)) * (1 - seg(t, dd - .3, dd)); c.globalAlpha = lp; xText(e.label.toUpperCase(), x, y - Rm * .16 - 30 * K, A(58), col, 'center', 10, W * .9); }
  c.restore(); };

// timeline: a mission or cosmic timeline. A track with milestones; a glowing scrubber slides (on a spring) to each milestone as its
// moment arrives, which pops and lights up; earlier ones stay lit, later ones wait dimmed. items: [{v (position: a year, or seconds
// after the Big Bang…), label, sub, at (when it lights, seconds in the element), tone}] · range [min, max] (default: the items' span) ·
// log: true (cosmic spans: 1 s → 13.8 billion years) · fmt: 'year' | 'none' | 'ago' · x y w (track; vertical in 9:16 unless dir: 'h')
// compare: "Earth vs there" side by side, row by row: two bars per row grow to their true proportion (log scale when the gap is huge),
// the numbers count up, and a "92x" badge pops on the bigger one. Turns a number nobody can feel into a difference anyone can see.
O.compare = (e, t) => { const a = fadeIO(e, t, .35); if (a <= 0) return; const rows = e.rows || [], n = rows.length; if (!n) return;
  const w = (e.w ?? .84) * W, x0 = (e.x ?? .5) * W - w / 2, rowH = (e.rowH ?? (PORTRAIT ? 150 : 120)) * K, top = (e.y ?? (PORTRAIT ? .2 : .2)) * H, ca = TONE[e.toneA] || T.cyan, cb = TONE[e.toneB] || '#FF8A3D';
  const at = i => rows[i].at ?? .5 + i * (e.every ?? 1.2); c.save(); c.globalAlpha = a;
  panel(x0 - 24 * K, top - 70 * K, w + 48 * K, rowH * n + 90 * K);
  c.textBaseline = 'middle'; c.font = F(900, 30); c.textAlign = 'left'; c.fillStyle = ca; c.fillText(String(e.a || 'EARTH').toUpperCase(), x0, top - 36 * K); audText(c, String(e.a || 'EARTH').toUpperCase(), x0, top - 36 * K);
  c.textAlign = 'right'; c.fillStyle = cb; c.fillText(String(e.b || 'THERE').toUpperCase(), x0 + w, top - 36 * K); audText(c, String(e.b || 'THERE').toUpperCase(), x0 + w, top - 36 * K);
  rows.forEach((r, i) => { const ti = t - at(i); if (ti < -.05 && !e.preview) return; const A = +r.a, B = +r.b, mx = Math.max(Math.abs(A), Math.abs(B)) || 1, mn = Math.max(1e-9, Math.min(Math.abs(A), Math.abs(B)));
    const deg = /°|deg|kelvin|°F|°C/i.test(r.unit || ''), L = r.log ?? (!deg && mx / mn > 25), f = v => L ? clamp(Math.log10(1 + Math.abs(v)) / Math.log10(1 + mx)) : clamp(Math.abs(v) / mx), g = eio(seg(ti, 0, r.t1 ?? .9)), y = top + i * rowH, ra = fadeIO({ t0: 0 }, ti, .25);
    c.globalAlpha = a * ra; c.textAlign = 'left'; c.font = F(800, 26); c.fillStyle = T.ink; const lab = String(r.label || '').toUpperCase(); c.fillText(lab, x0, y + 4 * K); audText(c, lab, x0, y + 4 * K);
    if (L) { const lw = c.measureText(lab).width; c.font = F(700, 16); c.fillStyle = T.sub; c.fillText('LOG SCALE', x0 + lw + 14 * K, y + 6 * K); audText(c, 'LOG SCALE', x0 + lw + 14 * K, y + 6 * K); }
    const bw = w * .78, bh = 30 * K; [[A, ca, 0], [B, cb, 1]].forEach(([v, col, k]) => { const by = y + 34 * K + k * (bh + 10 * K), len = Math.max(4 * K, bw * f(v) * g);
      c.fillStyle = 'rgba(255,255,255,.07)'; c.beginPath(); c.roundRect(x0, by, bw, bh, bh / 2); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(x0, by, len, bh, bh / 2); c.fill();
      c.font = F(900, 24); c.textAlign = 'left'; c.fillStyle = col; const txt = fmtNum(Math.abs(v) < 10 ? v : v * g, r.dec, 0, v) + (r.unit ? ' ' + r.unit : ''); c.fillText(txt, x0 + Math.max(len, bw * 0) + 14 * K, by + bh / 2); audText(c, txt, x0 + len + 14 * K, by + bh / 2); });
    if (r.badge !== false && (r.badge || !deg) && mn > 0 && mx / mn >= 1.5 && ti > (r.t1 ?? .9)) { const ratio = mx / mn, p = spring(ti - (r.t1 ?? .9), 16, .45), txt = (r.badge || (ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)) + '×'), bx = x0 + w, by = y + 4 * K;
      c.save(); c.translate(bx, by); c.scale(p, p); c.font = F(900, 30); c.textAlign = 'right'; c.fillStyle = T.y; c.fillText(txt, 0, 0); audText(c, txt, 0, 0); c.restore(); } });
  c.restore(); };
// frost: ice crystals grow in from the frame's edges and corners (screen space), with a cold blue tint. `at`, `t1` (seconds to cover), `amount` (0-1)
O.frost = (e, t) => { const a = fadeIO(e, t, .3); if (a <= 0) return; const u = eio(clamp((t - (e.at ?? 0)) / (e.t1 ?? 1.6))) * (e.amount ?? 1); if (u <= 0) return;
  if (!FROST_CLASSIC(e)) { frostReal(e, t, a, u); return; }
  c.save(); c.globalAlpha = a; const vg = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (.75 - .35 * u), W / 2, H / 2, Math.max(W, H) * .75); vg.addColorStop(0, 'rgba(160,210,255,0)'); vg.addColorStop(1, `rgba(190,225,255,${.55 * u})`); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  c.strokeStyle = `rgba(235,248,255,${.75})`; c.lineCap = 'round'; const Rn = rng(e.seed || 3);
  const branch = (x, y, ang, len, depth, grow) => { if (depth > 4 || grow <= 0) return; const l = len * Math.min(1, grow), x2 = x + Math.cos(ang) * l, y2 = y + Math.sin(ang) * l; c.lineWidth = (3.2 - depth * .6) * K; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
    if (grow > 1) for (const s of [-1, 1]) branch(x + Math.cos(ang) * l * (.35 + .3 * Rn()), y + Math.sin(ang) * l * (.35 + .3 * Rn()), ang + s * (.5 + .4 * Rn()), len * .55, depth + 1, (grow - 1) * 1.6); };
  for (let i = 0; i < 26; i++) { const side = i % 4, f = Rn(), x = side === 0 ? f * W : side === 1 ? W : side === 2 ? f * W : 0, y = side === 0 ? 0 : side === 1 ? f * H : side === 2 ? H : f * H, ang = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][side] + (Rn() - .5) * .9;
    branch(x, y, ang, (120 + 200 * Rn()) * K, 0, u * 3.2 * (.6 + .5 * Rn())); }
  c.restore(); };
// realistic frost overlay (auto-upgrade 2027-01-01): a frosted-glass rim (cold tint + fine rime speckle, thickest in the
// corners) with fern crystals growing in from the edges and corners, and a few glints that twinkle
function frostReal(e, t, a, u) { const Rn = rng(e.seed || 3), D = Math.max(W, H), md = Math.min(W, H);
  c.save(); c.globalAlpha = a;
  const vg = c.createRadialGradient(W / 2, H / 2, md * (.78 - .38 * u), W / 2, H / 2, D * .78); vg.addColorStop(0, 'rgba(150,200,245,0)'); vg.addColorStop(.55, `rgba(175,215,250,${.22 * u})`); vg.addColorStop(1, `rgba(225,240,255,${.62 * u})`); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  // rime: fine frozen speckle hugging the edges (fixed positions, revealed as it spreads)
  const Rr = rng((e.seed || 3) + 91); c.fillStyle = 'rgba(240,250,255,.55)';
  for (let i = 0; i < 700; i++) { const side = i % 4, f = Rr(), dd = Math.pow(Rr(), 2.2) * md * .32 * (1 + 1.2 * Math.pow(Math.abs(f - .5) * 2, 3)), r = (.8 + 2.2 * Rr()) * K, show = Rr();
    if (show > u * (1.25 - dd / (md * .32) * .5)) continue; const x = side === 0 ? f * W : side === 1 ? W - dd : side === 2 ? f * W : dd, y = side === 0 ? dd : side === 1 ? f * H : side === 2 ? H - dd : f * H; c.fillRect(x - r / 2, y - r / 2, r, r); }
  // crystals: 4 big ones from the corners, the rest along the edges, pointing inward
  const P = fernPaths(), Pf = fernPaths();
  for (let i = 0; i < 44; i++) { let x, y, ang, L; const r1 = Rn(), r2 = Rn(), r3 = Rn(), r4 = Rn();
    if (i < 8) { const k = i >> 1; x = k % 2 ? W : 0; y = k < 2 ? 0 : H; ang = Math.atan2(H / 2 - y, W / 2 - x) + (i % 2 ? .42 : -.42) + (r2 - .5) * .3; L = (170 + 100 * r3) * K; }
    else { const side = i % 4, f = r1; x = side === 0 ? f * W : side === 1 ? W : side === 2 ? f * W : 0; y = side === 0 ? 0 : side === 1 ? f * H : side === 2 ? H : f * H; ang = [Math.PI / 2, Math.PI, -Math.PI / 2, 0][side] + (r2 - .5) * 1.2; L = (80 + 130 * r3) * K; }
    fernAdd(i % 3 === 2 ? Pf : P, x, y, ang, L, clamp(u * (1.15 + .35 * r4) - .12 * r4), (e.seed || 3) * 31 + i); }
  fernDraw(Pf, 1.5 * K, .6); fernDraw(P, 2.2 * K, .95);
  // glints
  for (let i = 0; i < 12; i++) { const side = i % 4, f = hash(i * 7.3 + (e.seed || 3)), dd = (20 + 160 * hash(i * 3.1)) * K * u, x = side === 0 ? f * W : side === 1 ? W - dd : side === 2 ? f * W : dd, y = side === 0 ? dd : side === 1 ? f * H : side === 2 ? H - dd : f * H;
    const tw = Math.max(0, Math.sin(t * (2.2 + hash(i) * 2) + i * 1.7)) * u, s = (10 + 14 * hash(i * 5.5)) * K * tw; if (s < 1) continue;
    const gl = c.createRadialGradient(x, y, 0, x, y, s * 1.6); gl.addColorStop(0, `rgba(255,255,255,${.9 * tw})`); gl.addColorStop(1, 'rgba(200,235,255,0)'); c.fillStyle = gl; c.fillRect(x - s * 1.6, y - s * 1.6, s * 3.2, s * 3.2);
    c.strokeStyle = `rgba(255,255,255,${.85 * tw})`; c.lineWidth = 1.4 * K; c.beginPath(); c.moveTo(x - s, y); c.lineTo(x + s, y); c.moveTo(x, y - s); c.lineTo(x, y + s); c.stroke(); }
  c.restore(); }
O.timeline = (e, t) => { const a = fadeIO(e, t, .35); if (a <= 0) return; const it = e.items || [], n = it.length; if (!n) return; const vert = e.dir ? e.dir === 'v' : PORTRAIT;
  const vals = it.map(q => +q.v), lo = e.range ? e.range[0] : Math.min(...vals), hi = e.range ? e.range[1] : Math.max(...vals), L = e.log && lo > 0;
  const f = v => clamp(L ? (Math.log(v) - Math.log(lo)) / (Math.log(hi) - Math.log(lo) || 1) : (v - lo) / ((hi - lo) || 1));
  const len = (e.w ?? (vert ? .62 : .84)) * (vert ? H : W), cx = (e.x ?? (vert ? .3 : .5)) * W, cy = (e.y ?? (vert ? .47 : .55)) * H, P = u => vert ? [cx, cy - len / 2 + u * len] : [cx - len / 2 + u * len, cy];
  const at = i => it[i].at ?? .6 + i * (e.every ?? 1.1); let cur = -1; for (let i = 0; i < n; i++) if (t >= at(i)) cur = i;
  const grow = eio(seg(t, 0, .6)); c.save(); c.globalAlpha = a;
  const [x0, y0] = P(0), [x1, y1] = P(grow); c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 8 * K; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  // scrubber position: springs from the previous milestone to the current one
  let su = 0; if (cur >= 0) { const prevU = cur ? f(vals[cur - 1]) : 0, sp = spring(t - at(cur), 12, .62); su = lerp(prevU, f(vals[cur]), sp); }
  const [sx, sy] = P(su); c.strokeStyle = TONE.yellow; c.lineWidth = 8 * K; c.beginPath(); c.moveTo(x0, y0); c.lineTo(sx, sy); c.stroke();
  // label slots: in order along the track, at least gapL apart (a short leader line joins a pushed label to its dot)
  const gapL = (vert ? 92 : 210) * K, slot = []; it.forEach((q, i) => { const [X, Y] = P(f(vals[i])), v = vert ? Y : X, prev = slot.length ? slot[slot.length - 1] : -1e9; slot.push(Math.max(v, prev + gapL)); });
  { const over = slot[slot.length - 1] - (vert ? cy + len / 2 + 40 * K : cx + len / 2 + 60 * K); if (over > 0) for (let i = slot.length - 1; i >= 0; i--) { slot[i] -= over; if (i && slot[i - 1] > slot[i] - gapL) slot[i - 1] = slot[i] - gapL; else break; } }
  it.forEach((q, i) => { const u = f(vals[i]), [X, Y] = P(u), lit = i <= cur, now = i === cur, col = TONE[q.tone] || (lit ? TONE.yellow : 'rgba(255,255,255,.4)'), pop = now ? spring(t - at(i), 18, .45) : lit ? 1 : 0;
    c.fillStyle = col; c.beginPath(); c.arc(X, Y, (lit ? 12 + 6 * pop : 9) * K, 0, TAU); c.fill(); if (now) { c.strokeStyle = col; c.lineWidth = 3 * K; c.globalAlpha = a * (1 - seg(t, at(i), at(i) + .8)); c.beginPath(); c.arc(X, Y, (16 + 40 * seg(t, at(i), at(i) + .8)) * K, 0, TAU); c.stroke(); c.globalAlpha = a; }
    if (t >= at(i) - .05 || e.preview) { const side = vert ? 1 : (i % 2 ? 1 : -1), lx = vert ? X + 60 * K : slot[i], ly = vert ? slot[i] : Y + side * 70 * K, al = vert ? 'left' : 'center', mw = vert ? W - lx - 40 * K : gapL * .95;
      c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 2 * K; c.beginPath(); c.moveTo(X, Y); if (vert) c.lineTo(lx - 10 * K, ly); else c.lineTo(lx, ly - side * 40 * K); c.stroke();
      c.globalAlpha = a * (now ? 1 : lit ? .75 : .45) * Math.min(1, pop * 1.4 + (lit && !now ? 1 : 0));
      const yr = q.date ?? (e.fmt === 'none' ? '' : e.fmt === 'ago' ? `${vals[i].toLocaleString('en-US')} years ago` : e.fmt === 'year' ? String(vals[i]) : '');
      xText((q.label || '').toUpperCase(), lx, ly - (yr ? 14 : 0) * K, F(900, now ? 32 : 26), now ? T.ink : T.sub, al, 7, mw); if (yr) xText(String(yr).toUpperCase(), lx, ly + 20 * K, F(800, 22), col, al, 6, mw);
      if (q.sub && now) xText(q.sub.toUpperCase(), lx, ly + (yr ? 48 : 28) * K, F(700, 20), T.sub, al, 6, mw); c.globalAlpha = a; } });
  if (cur >= 0) { const g = c.createRadialGradient(sx, sy, 0, sx, sy, 34 * K); g.addColorStop(0, 'rgba(255,240,180,1)'); g.addColorStop(1, 'rgba(255,210,63,0)'); c.fillStyle = g; c.beginPath(); c.arc(sx, sy, 34 * K, 0, TAU); c.fill(); }
  if (e.label) xText(e.label.toUpperCase(), W / 2, e.ly != null ? e.ly * H : (vert ? cy - len / 2 - 110 * K : cy - 200 * K), F(900, 34), T.y, 'center', 8, W * .9);
  c.restore(); };

// spectrum: the electromagnetic spectrum as a bar (gamma → X-ray → UV → visible → infrared → radio) with a live wave above it whose
// wavelength stretches left to right. highlight: ['infrared'] lights bands (what JWST sees); marks: [{band or pos (0-1), to (band
// or pos: it slides there = redshift), at, t1, label, tone}] · x y w · title
const BANDS = [['gamma', 'GAMMA'], ['xray', 'X-RAY'], ['uv', 'UV'], ['visible', 'VISIBLE'], ['infrared', 'INFRARED'], ['radio', 'RADIO']];
const BAND_POS = { gamma: .08, xray: .24, uv: .39, visible: .5, infrared: .66, radio: .9 };
O.spectrum = (e, t) => { const a = fadeIO(e, t, .35); if (a <= 0) return; const w = (e.w ?? .9) * W, h = 70 * K, x0 = W / 2 - w / 2, y = (e.y ?? (PORTRAIT ? .5 : .56)) * H, grow = eio(seg(t, 0, .7));
  const pos = v => typeof v === 'string' ? (BAND_POS[v.toLowerCase().replace(/[^a-z]/g, '')] ?? .5) : +v; c.save(); c.globalAlpha = a;
  c.save(); c.beginPath(); c.roundRect(x0, y - h / 2, w * grow, h, 14 * K); c.clip();
  const g = c.createLinearGradient(x0, 0, x0 + w, 0); g.addColorStop(0, '#6b2dbd'); g.addColorStop(.3, '#3d5bd6'); g.addColorStop(.43, '#7a4dff');
  ['#8a2be2', '#3060ff', '#18c0ff', '#3ce070', '#ffe23c', '#ff9a2a', '#ff3030'].forEach((cc, i) => g.addColorStop(.445 + i * .018, cc)); g.addColorStop(.6, '#a2301e'); g.addColorStop(.75, '#5c1d14'); g.addColorStop(1, '#2a2a3a');
  c.fillStyle = g; c.fillRect(x0, y - h / 2, w, h); c.restore();
  const hl = (e.highlight || []).map(b => b.toLowerCase().replace(/[^a-z]/g, ''));
  BANDS.forEach(([k, lab], i) => { const u = BAND_POS[k], X = x0 + u * w, on = hl.includes(k), lp = eo(seg(t, .3 + i * .08, .6 + i * .08)); if (lp <= 0) return; c.globalAlpha = a * lp * (hl.length && !on ? .5 : 1);
    xText(lab, X, y + h / 2 + 34 * K, F(900, PORTRAIT ? 22 : 24), on ? T.y : T.ink, 'center', 6); if (on) { c.strokeStyle = T.y; c.lineWidth = 4 * K; c.strokeRect(X - w * .075, y - h / 2 - 6 * K, w * .15, h + 12 * K); } });
  c.globalAlpha = a;
  // the wave: short wavelengths on the left, long on the right
  c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3 * K; c.beginPath(); const amp = 34 * K, wy = y - h / 2 - 70 * K;
  for (let i = 0; i <= 600 * grow; i++) { const u = i / 600, X = x0 + u * w, ph = 2 * Math.PI * (20 * (1 - Math.exp(-3 * u)) - t * 2.2);   /* local frequency falls 20x from gamma to radio: waves get LONGER to the right */ const Y = wy + Math.sin(ph) * amp; i ? c.lineTo(X, Y) : c.moveTo(X, Y); } c.stroke();
  xText(e.shortLabel || 'SHORT WAVES', x0 + 10 * K, wy - amp - 26 * K, F(800, 20), T.sub, 'left', 0); xText(e.longLabel || 'LONG WAVES', x0 + w - 10 * K, wy - amp - 26 * K, F(800, 20), T.sub, 'right', 0);
  (e.marks || []).forEach((m, i) => { const at = m.at ?? .9 + i * .5; if (t < at) return; const u = lerp(pos(m.band ?? m.pos ?? .5), pos(m.to ?? m.band ?? m.pos ?? .5), eio(seg(t, at + .3, at + .3 + (m.t1 ?? 1.6)))), X = x0 + u * w, col = TONE[m.tone] || T.y, pp = spring(t - at, 18, .5);
    c.save(); c.translate(X, y - h / 2 - 14 * K); c.scale(pp, pp); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.lineTo(-16 * K, -26 * K); c.lineTo(16 * K, -26 * K); c.closePath(); c.fill(); c.restore();
    c.strokeStyle = col; c.lineWidth = 4 * K; c.beginPath(); c.moveTo(X, y - h / 2 - 8 * K); c.lineTo(X, y + h / 2 + 8 * K); c.stroke();
    if (m.label) xText(m.label.toUpperCase(), clamp(X, 140 * K, W - 140 * K), y + h / 2 + 80 * K + i * 40 * K, F(900, 28), col, 'center', 8);
    if (m.to != null && t > at + .4) { const X0 = x0 + pos(m.band ?? m.pos ?? .5) * w; c.globalAlpha = a * .7; xArrow(X0, y + h / 2 + 120 * K + i * 40 * K, Math.max(X0 + 20 * K, X - 10 * K), y + h / 2 + 120 * K + i * 40 * K, col, 4); c.globalAlpha = a; } });
  if (e.title) xText(e.title.toUpperCase(), W / 2, (e.ly ?? (PORTRAIT ? .3 : .2)) * H, F(900, 36), T.y, 'center', 8, W * .9);
  c.restore(); };

// body: explains what space does to a human body WITHOUT a character: a medical-hologram figure (front view) with a skeleton,
// organs that light up, and an animated effect. organ: 'brain' | 'eyes' | 'lungs' | 'heart' | 'blood' | 'bones' | 'muscles' | 'skin'
// (or a list) · effect: 'fluid' (fluids rise to the head, the face puffs) | 'bone' (bone fades: density loss) | 'radiation' (particles
// streak through and hit cells) | 'bubbles' (ebullism: gas bubbles form and the body swells) | 'heat' | 'cold' | 'stretch' (spaghettification)
// | 'none' · at (s, when the effect starts; cue it on its word) · t1 (how long it builds, 2.5) · label (title above) · note (a short line
// under it, e.g. "-1.5% bone a month") · x y (centre) · h (height as a share of the screen, .55 in 9:16, .72 in 16:9) · tone
const BODY_ORG = { brain: [[0, -89, 8, 6.5]], eyes: [[-4, -90, 1.8, 1.8], [4, -90, 1.8, 1.8]], lungs: [[-9, -49, 7.5, 13], [9, -49, 7.5, 13]], heart: [[3.5, -44, 5.5, 5.5]],
  muscles: [[-10, 48, 6, 22], [10, 48, 6, 22], [-30, -30, 4, 14], [30, -30, 4, 14]], skin: [[0, -30, 24, 40]] };
function bodyPath(g, sy = 1) {   // a neutral human outline in local units (head top -102, feet +100)
  g.beginPath(); g.ellipse(0, -89, 11, 13.5, 0, 0, TAU);
  g.moveTo(-5, -76); g.lineTo(-5, -70); g.quadraticCurveTo(-24, -69, -27, -62); g.lineTo(-33, -20); g.lineTo(-38, 18); g.quadraticCurveTo(-39, 24, -35, 25); g.lineTo(-31, 18);
  g.lineTo(-26, -18); g.lineTo(-23, -40); g.lineTo(-19, -4); g.quadraticCurveTo(-22, 6, -20, 14); g.lineTo(-16, 95); g.quadraticCurveTo(-15, 101, -7, 100); g.lineTo(-4, 22);
  g.lineTo(0, 16); g.lineTo(4, 22); g.lineTo(7, 100); g.quadraticCurveTo(15, 101, 16, 95); g.lineTo(20, 14); g.quadraticCurveTo(22, 6, 19, -4); g.lineTo(23, -40);
  g.lineTo(26, -18); g.lineTo(31, 18); g.lineTo(35, 25); g.quadraticCurveTo(39, 24, 38, 18); g.lineTo(33, -20); g.lineTo(27, -62); g.quadraticCurveTo(24, -69, 5, -70); g.lineTo(5, -76); g.closePath(); }
O.body = (e, t) => { const a = fadeIO(e, t, .35); if (a <= 0) return; const at = e.at ?? .4, u = eio(seg(t, at, at + (e.t1 ?? 2.5))), fx = e.effect || 'none', org = [].concat(e.organ || []);
  const H0 = (e.h ?? (PORTRAIT ? .55 : .72)) * H, sc = H0 / 205, cx = (e.x ?? .5) * W, cy = (e.y ?? (PORTRAIT ? .44 : .52)) * H, col = TONE[e.tone] || '#6FE3FF';
  const sy = fx === 'stretch' ? 1 + .7 * u : 1, sx = fx === 'stretch' ? 1 / Math.sqrt(sy) : fx === 'bubbles' ? 1 + .14 * u : fx === 'crush' ? 1 - .16 * u : 1, swell = fx === 'bubbles' ? 1 + .1 * u : 1;
  const fit = fx === 'stretch' ? 1 / Math.sqrt(sy) : 1;   // a stretched body still fits the frame
  c.save(); c.globalAlpha = a; c.translate(cx, cy); c.scale(sc * sx * fit, sc * sy * swell * fit); audBox(c, -42, -104, 42, 100, 'subject');
  // hologram base: a floor ring and a soft column of light
  c.save(); c.globalAlpha = a * .5; const fl = c.createRadialGradient(0, 104, 0, 0, 104, 60); fl.addColorStop(0, rgba(col, .5)); fl.addColorStop(1, rgba(col, 0)); c.fillStyle = fl; c.beginPath(); c.ellipse(0, 104, 60, 12, 0, 0, TAU); c.fill(); c.restore();
  // body: translucent fill, glowing outline, scanlines sliding down
  bodyPath(c); const tint = fx === 'heat' ? `rgba(255,${Math.round(150 - 90 * u)},60,${.12 + .25 * u})` : fx === 'cold' ? `rgba(200,235,255,${.12 + .3 * u})` : rgba(col, .1);
  c.fillStyle = tint; c.fill(); c.save(); c.clip();
  c.strokeStyle = rgba(col, .12); c.lineWidth = 1.2 / sc; const off = (t * 40) % 6; for (let yy = -110 + off; yy < 110; yy += 6) { c.beginPath(); c.moveTo(-45, yy); c.lineTo(45, yy); c.stroke(); }
  const scan = -110 + ((t * 70) % 230); const sg = c.createLinearGradient(0, scan - 14, 0, scan + 2); sg.addColorStop(0, rgba(col, 0)); sg.addColorStop(1, rgba(col, .35)); c.fillStyle = sg; c.fillRect(-45, scan - 14, 90, 16);
  // skeleton (always faint; bright for bones)
  const boneA = org.includes('bones') || fx === 'bone' ? (fx === 'bone' ? 1 - .7 * u : 1) : .28; c.strokeStyle = `rgba(235,250,255,${boneA})`; c.lineCap = 'round';
  c.lineWidth = 2.4; c.beginPath(); c.moveTo(0, -74); c.lineTo(0, 10); for (const [x0, y0, x1, y1] of [[-24, -60, -32, -18], [24, -60, 32, -18], [-32, -18, -36, 20], [32, -18, 36, 20], [-12, 18, -11, 58], [12, 18, 11, 58], [-11, 58, -10, 96], [11, 58, 10, 96]]) { c.moveTo(x0, y0); c.lineTo(x1, y1); } c.stroke();
  c.lineWidth = 1.4; for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(0, -58 + i * 6, 15 - i, 3, 0, Math.PI * .05, Math.PI * .95); c.stroke(); } c.beginPath(); c.ellipse(0, 12, 14, 6, 0, 0, TAU); c.stroke();
  if (fx === 'bone') { const Rg = rng(7); c.fillStyle = 'rgba(10,20,30,.9)'; for (let i = 0; i < 120 * u; i++) { const k2 = Math.floor(Rg() * 4), [x0, y0, x1, y1] = [[-12, 18, -11, 58], [12, 18, 11, 58], [-11, 58, -10, 96], [11, 58, 10, 96]][k2], q = Rg(); c.beginPath(); c.arc(lerp(x0, x1, q) + (Rg() - .5) * 2, lerp(y0, y1, q), .7 + Rg() * .8, 0, TAU); c.fill(); } }   // holes appear in the bone
  // organs
  const pulse = .5 + .5 * Math.sin(t * 7), on = n => org.includes(n);
  for (const [n, list] of Object.entries(BODY_ORG)) { const lit = on(n); if (!lit && n !== 'heart' && n !== 'lungs' && n !== 'brain') continue; for (const [ox, oy, rx, ry] of list) {
    const k = (lit ? 1 + (n === 'heart' ? .15 * pulse : .05 * pulse) : 1) * (fx === 'crush' && n === 'lungs' ? 1 - .5 * u : 1), gg = c.createRadialGradient(ox, oy, 0, ox, oy, Math.max(rx, ry) * 1.6 * k); const oc = n === 'brain' ? '#ffb0e0' : n === 'lungs' ? '#ff8fa0' : n === 'eyes' ? '#9fe8ff' : n === 'muscles' ? '#ff6b5a' : n === 'skin' ? (fx === 'cold' ? '#d8f3ff' : '#ffc9a8') : '#ff3b4a';
    gg.addColorStop(0, rgba(oc, lit ? .95 : .3)); gg.addColorStop(1, rgba(oc, 0)); c.fillStyle = gg; c.beginPath(); c.ellipse(ox, oy, rx * 1.6 * k, ry * 1.6 * k, 0, 0, TAU); c.fill(); } }
  if (on('blood') || fx === 'fluid') { c.strokeStyle = 'rgba(255,70,80,.55)'; c.lineWidth = 1.2; for (const xx of [-11, 11, -31, 31]) { c.beginPath(); c.moveTo(xx * .4, -40); c.lineTo(xx, xx > 20 || xx < -20 ? 10 : 90); c.stroke(); } }
  // effects
  const Rg = rng(e.seed ?? 3);
  if (fx === 'fluid') { for (let i = 0; i < 60; i++) { const lane = (Rg() - .5) * 26, sp = .25 + Rg() * .35, q = ((t * sp + Rg()) % 1), yy = lerp(95, lerp(40, -80, u), q); c.globalAlpha = a * (1 - q) * (.4 + .6 * u); c.fillStyle = '#5ab4ff'; c.beginPath(); c.arc(lane * (1 - q * .6), yy, 1.6, 0, TAU); c.fill(); } c.globalAlpha = a;
    c.fillStyle = `rgba(90,180,255,${.35 * u})`; c.beginPath(); c.ellipse(0, -89, 11 * (1 + .12 * u), 13.5 * (1 + .06 * u), 0, 0, TAU); c.fill(); }
  if (fx === 'bubbles') for (let i = 0; i < 70 * u; i++) { const bx = (Rg() - .5) * 50, by = -95 + Rg() * 190, br = (1 + Rg() * 3) * (.6 + .4 * Math.sin(t * 3 + i)); c.strokeStyle = 'rgba(230,250,255,.8)'; c.lineWidth = .8; c.beginPath(); c.arc(bx, by, br, 0, TAU); c.stroke(); }
  if (fx === 'cold') for (let i = 0; i < 90 * u; i++) { const bx = (Rg() - .5) * 70, by = -100 + Rg() * 200; c.strokeStyle = 'rgba(235,250,255,.75)'; c.lineWidth = .7; const q = 1.5 + Rg() * 2.5; c.beginPath(); for (let k = 0; k < 3; k++) { const an = k * Math.PI / 3; c.moveTo(bx - Math.cos(an) * q, by - Math.sin(an) * q); c.lineTo(bx + Math.cos(an) * q, by + Math.sin(an) * q); } c.stroke(); }
  c.restore();   // end of the body clip
  c.strokeStyle = rgba(col, .9); c.lineWidth = 2 / sc; c.shadowColor = col; c.shadowBlur = 10; bodyPath(c); c.stroke(); c.shadowBlur = 0;
  if (fx === 'crush' && u > 0) {   // pressure: arrows push in from every side, harder as it builds
    const pr = .5 + .5 * Math.sin(t * 9); c.fillStyle = `rgba(255,80,70,${.85 * Math.min(1, u * 2)})`; c.strokeStyle = c.fillStyle; c.lineWidth = 2.2;
    for (const [ax, ay, ang] of [[-1, -60, 0], [-1, -25, 0], [-1, 15, 0], [-1, 55, 0], [1, -60, Math.PI], [1, -25, Math.PI], [1, 15, Math.PI], [1, 55, Math.PI], [0, -1, Math.PI / 2]]) {
      const d0 = 78 - 16 * u - 4 * pr, x0 = ax ? ax * d0 : 0, y0 = ax ? ay : -100 - 22 + 8 * u - 3 * pr; c.save(); c.translate(x0, y0); c.rotate(ang); c.beginPath(); c.moveTo(-16, 0); c.lineTo(0, 0); c.stroke();
      c.beginPath(); c.moveTo(5, 0); c.lineTo(-3, -5); c.lineTo(-3, 5); c.closePath(); c.fill(); c.restore(); } }
  if (fx === 'radiation' && t > at) for (let i = 0; i < 26; i++) { const sp = 1.1 + Rg() * .8, ph = Rg(), q = ((t - at) * sp + ph) % 1, sx0 = 90 + Rg() * 60, sy0 = -140 + Rg() * 120, tx = (Rg() - .5) * 30, ty = -70 + Rg() * 150;
    const px = lerp(sx0, tx, q), py = lerp(sy0, ty, q); c.strokeStyle = `rgba(190,255,120,${.85 * (1 - q * .3)})`; c.lineWidth = 1.4 / sc * 2; c.beginPath(); c.moveTo(px + (sx0 - tx) * .08, py + (sy0 - ty) * .08); c.lineTo(px, py); c.stroke();
    if (q > .9) { c.fillStyle = 'rgba(220,255,150,.9)'; c.beginPath(); c.arc(tx, ty, 3 * (1 - (q - .9) * 10) + 1, 0, TAU); c.fill(); } }
  if (fx === 'heat') for (let i = 0; i < 30; i++) { const q = ((t * .6 + Rg()) % 1), hx = (Rg() - .5) * 60; c.globalAlpha = a * (1 - q) * u * .6; c.strokeStyle = '#ffb35a'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(hx, 100 - q * 220); c.quadraticCurveTo(hx + 4, 92 - q * 220, hx, 84 - q * 220); c.stroke(); }
  c.globalAlpha = a;
  if (fx === 'stretch') { c.strokeStyle = TONE.yellow; c.lineWidth = 2 / sc; xArrow(0, -112, 0, -112 - 30 * u, TONE.yellow, 6 / sc); xArrow(0, 108, 0, 108 + 30 * u, TONE.yellow, 6 / sc); }
  c.restore();
  // organ labels and title (screen space, so they stay crisp and readable)
  const lab = e.organLabel || (org[0] ? { brain: 'BRAIN', eyes: 'EYES', lungs: 'LUNGS', heart: 'HEART', blood: 'BLOOD', bones: 'BONES', muscles: 'MUSCLES', skin: 'SKIN' }[org[0]] : null);
  if (lab && t > at * .5) { const o0 = (BODY_ORG[org[0]] || [[0, 30, 0, 0]])[0], px = cx + o0[0] * sc * sx * fit, py = cy + o0[1] * sc * sy * swell * fit, lx = cx + (PORTRAIT ? .3 : .22) * W, lp = eo(seg(t, at * .5, at * .5 + .4));
    c.globalAlpha = a * lp; c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2 * K; c.beginPath(); c.moveTo(px, py); c.lineTo(lx - 12 * K, py - 30 * K); c.lineTo(lx, py - 30 * K); c.stroke(); xText(lab, lx + 8 * K, py - 30 * K, F(900, 30), T.ink, 'left', 8); c.globalAlpha = a; }
  if (e.label) xText(e.label.toUpperCase(), W / 2, cy - H0 / 2 - 50 * K, A(PORTRAIT ? 64 : 58), T.y, 'center', 10, W * .9);
  if (e.note && t > at) { c.globalAlpha = a * eo(seg(t, at, at + .4)); xText(e.note.toUpperCase(), W / 2, cy + H0 / 2 + 40 * K, F(900, 32), col, 'center', 8, W * .9); }
  c.globalAlpha = 1; };

// ───────── word captions (Shorts): 1-3 words at a time, white with a thick outline, the spoken word in yellow ─────────
const SUBS = (() => { const w = (S.subs || []).map(x => Array.isArray(x) ? { s: x[0], e: x[1], w: x[2] } : x).filter(x => x.w), G = []; let cur = [];
  for (let i = 0; i < w.length; i++) { const x = w[i], prev = cur[cur.length - 1];
    if (cur.length && (cur.length >= (S.captionWords || 3) || x.s - prev.e > .3 || /[.,!?;:]$/.test(prev.w))) { G.push(cur); cur = []; } cur.push(x); }
  if (cur.length) G.push(cur);
  return G.map((g, i) => ({ words: g, s: g[0].s, e: Math.min(G[i + 1] ? G[i + 1][0].s : g[g.length - 1].e + .5, g[g.length - 1].e + .6) })); })();
// captionStyle: "pop" (default: white words, the spoken one turns yellow and grows) or "pill" (a yellow pill slides behind the spoken word, which turns dark)
const CAPSTYLE = S.captionStyle || LOOK.captionStyle || 'pop';
function subs(t, hide) { K = K0;
  if (S.clean || !LOOK.captions || !SUBS.length || hide) return; const g = SUBS.find(q => t >= q.s && t < q.e); if (!g) return;
  const size = (S.captionSize || (PORTRAIT ? 96 : 80)), y = (S.captionY ?? (PORTRAIT ? .70 : .86)) * H, pop = .88 + .12 * back(seg(t, g.s, g.s + .16)), pill = CAPSTYLE === 'pill';
  const txt = g.words.map(x => x.w.replace(/[.,!?;:"]/g, '').toUpperCase()); c.save(); c.font = A(size);
  const sp = c.measureText(' ').width * (pill ? 1.35 : 1), ws = txt.map(w => c.measureText(w).width); let tw = ws.reduce((a, w) => a + w, 0) + sp * (txt.length - 1); const sc = Math.min(1, W * .88 / tw);
  if (AUD) AUD.caps = [Math.round(W / 2 - tw * sc / 2 - 10 * K), Math.round(y - size * K * .6), Math.round(W / 2 + tw * sc / 2 + 10 * K), Math.round(y + size * K * .6)];
  c.translate(W / 2, y); c.scale(pop * sc, pop * sc); c.textBaseline = 'middle'; c.lineJoin = 'round';
  const xs = []; { let x = -tw / 2; for (const w of ws) { xs.push(x + w / 2); x += w + sp; } }
  let act = -1; g.words.forEach((q, i) => { if (t >= q.s && (i === txt.length - 1 || t < g.words[i + 1].s)) act = i; });
  const arrive = act >= 0 ? (act === 0 ? 1 : eo(seg(t, g.words[act].s, g.words[act].s + .12))) : 0;   // how far the pill has slid onto the spoken word
  if (pill && act >= 0) {   // the pill slides from the last word to this one and pops in on the group's first word
    const from = act > 0 ? act - 1 : act, p = eo(seg(t, g.words[act].s, g.words[act].s + .12)), cx = lerp(xs[from], xs[act], p), pw = lerp(ws[from], ws[act], p) + size * .42 * K,
      ph = size * 1.08 * K, ps = act === 0 ? spring(t - g.words[0].s, 22, .5) : 1;
    c.save(); c.translate(cx, -size * .02 * K); c.scale(ps, ps); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 18 * K; c.shadowOffsetY = 6 * K;
    c.fillStyle = S.captionPill || T.y; c.beginPath(); c.roundRect(-pw / 2, -ph / 2, pw, ph, ph * .28); c.fill(); c.restore(); }
  txt.forEach((w, i) => { const on = i === act;
    c.save(); c.translate(xs[i], 0); if (on && !pill) c.scale(1.07, 1.07); c.textAlign = 'center';
    if (on && pill && arrive >= .99) { c.fillStyle = '#121218'; c.fillText(w, 0, 0); c.restore(); return; }
    if (on && pill) { c.globalAlpha = arrive; c.fillStyle = '#121218'; c.fillText(w, 0, 0); c.globalAlpha = 1 - arrive; }   // the dark word fades in only as the pill arrives under it; white until then
    c.lineWidth = 16 * K; c.strokeStyle = '#000'; c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 18 * K; c.shadowOffsetY = 6 * K; c.strokeText(w, 0, 0); c.shadowColor = 'transparent';
    c.fillStyle = on ? T.y : '#fff'; c.fillText(w, 0, 0); c.restore(); });
  c.restore(); }

// ───────── depth: floating dust in front of the camera (out of focus), bloom, colour grade ─────────
const DUST = (() => { const R = rng(77); return [...Array(18)].map(() => ({ x: R(), y: R(), r: 3 + R() * 16, z: 1.3 + R() * 1.2, a: .05 + R() * .16, p: R() * TAU })); })();
function dust(t, cam, amt) { if (!amt) return; c.save(); c.globalCompositeOperation = 'lighter';
  for (const d of DUST) { const x = ((d.x * W - cam.px * d.z * 1.6 + Math.sin(t * .2 + d.p) * 40 * K) % W + W) % W, y = ((d.y * H - cam.py * d.z * 1.6 - t * 14 * K * d.z) % H + H) % H, r = d.r * K * d.z * cam.z;
    const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(220,235,255,${d.a * amt})`); g.addColorStop(.6, `rgba(220,235,255,${d.a * amt * .5})`); g.addColorStop(1, 'rgba(220,235,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  c.restore(); }
const BL = mk(W / 4, H / 4), bc = BL.getContext('2d');
function bloom(a) { if (!(a > 0)) return; bc.globalCompositeOperation = 'copy'; bc.filter = 'brightness(.5) contrast(10) saturate(1.6)'; bc.drawImage(cv, 0, 0, BL.width, BL.height); bc.filter = 'none';
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; c.filter = `blur(${12 * K}px)`; c.drawImage(BL, 0, 0, W, H);
  if (REAL) { c.globalAlpha = a * .45; c.filter = `blur(${44 * K}px) sepia(.35)`; c.drawImage(BL, 0, 0, W, H); }   // halation: the wide, warm glow film gives bright light
  c.filter = 'none'; c.restore(); }
function grade(a) { if (!(a > 0)) return; c.save(); c.globalCompositeOperation = 'soft-light'; c.globalAlpha = a; const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#2a8fb0'); g.addColorStop(1, '#ff9a4a'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore(); }

// ───────── shots ─────────
const WORLD = new Set(['planet', 'sun', 'blackhole', 'astronaut', 'descent', 'surface', 'city', 'probe', 'rocket', 'airship', 'particles', 'impact', 'beam', 'macro', 'asteroid', 'strike', 'reentry', 'station']);
// The camera never stops (Zack D style): the planned push/pan, plus a slow handheld drift and roll, plus a quick punch-in on every stamp / big word.
// ───────── cinematic finish (realistic look; `look: {cine: false}` or a shot's `cine: false` turns it off) ─────────
// Real lenses add things viewers read as "filmed": a horizontal anamorphic streak and ghost rings from every bright light,
// light rays fanning out of it through haze, a red/cyan fringe toward the frame edges, big soft out-of-focus dust right in front
// of the lens, and a camera that is held by a person (a slow, small, never-repeating sway). Elements report their lights with light().
const CINE = REAL && LOOK.cine !== false;
const LIGHTS = [];
function light(x, y, k = 1, col = [255, 222, 180], rays = true) { if (!CINE || !(k > .02)) return; const m = c.getTransform(); LIGHTS.push({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f, k, col, rays }); }
const RB = [mk(W / 4, H / 4), mk(W / 4, H / 4)], rbx = RB.map(b => b.getContext('2d')), CB = mk(W, H), cbx = CB.getContext('2d');
function lensFX(sh, t, cam) {
  const Ls = LIGHTS.splice(0).filter(L => L.x > -W * .4 && L.x < W * 1.4 && L.y > -H * .4 && L.y < H * 1.4).sort((a, b) => b.k - a.k).slice(0, 3);
  if (!CINE || sh.cine === false) return;
  const fl = sh.flare ?? LOOK.flare ?? 1, ry = sh.rays ?? LOOK.rays ?? 1;
  // light rays: a radial (zoom) blur of the frame's bright parts, fanned out from the strongest light
  const L0 = Ls.find(L => L.rays && L.k > .25); if (L0 && ry > 0) { const bw = RB[0].width, bh = RB[0].height, lx = L0.x / 4, ly = L0.y / 4;
    rbx[0].globalCompositeOperation = 'copy'; rbx[0].filter = 'brightness(.55) contrast(3)'; rbx[0].drawImage(cv, 0, 0, bw, bh); rbx[0].filter = 'none';
    rbx[1].globalCompositeOperation = 'copy'; rbx[1].drawImage(RB[0], 0, 0); rbx[1].globalCompositeOperation = 'lighter';
    for (let i = 1; i <= 7; i++) { const s = 1 + i * .055; rbx[1].globalAlpha = .55 / i; rbx[1].drawImage(RB[0], lx - lx * s, ly - ly * s, bw * s, bh * s); } rbx[1].globalAlpha = 1;
    c.save(); c.globalCompositeOperation = 'screen'; c.globalAlpha = clamp(.42 * L0.k * ry); c.drawImage(RB[1], 0, 0, W, H); c.restore(); }
  // anamorphic flares: a thin blue streak, a warm core, and ghost rings mirrored through the frame centre
  if (fl > 0) { c.save(); c.globalCompositeOperation = 'lighter';
    for (const L of Ls) { const k = clamp(L.k * fl, 0, 1.6), [r, g, b] = L.col, sw = W * (.55 + .5 * k), hh = (3 + 4 * k) * K;
      for (const [hgt, al] of [[hh, .55], [hh * 5, .12]]) { const gr = c.createLinearGradient(L.x - sw, 0, L.x + sw, 0); gr.addColorStop(0, 'rgba(120,170,255,0)'); gr.addColorStop(.5, `rgba(${(r + 140) / 2 | 0},${(g + 190) / 2 | 0},255,${al * k})`); gr.addColorStop(1, 'rgba(120,170,255,0)');
        c.fillStyle = gr; c.fillRect(L.x - sw, L.y - hgt, sw * 2, hgt * 2); }
      const cr = 110 * K * (.5 + k), cg = c.createRadialGradient(L.x, L.y, 0, L.x, L.y, cr); cg.addColorStop(0, `rgba(${r},${g},${b},${.5 * k})`); cg.addColorStop(1, `rgba(${r},${g},${b},0)`); c.fillStyle = cg; c.fillRect(L.x - cr, L.y - cr, cr * 2, cr * 2);
      const vx = W / 2 - L.x, vy = H / 2 - L.y;
      for (const [f, rr, col, a] of [[.6, 26, [120, 255, 190], .08], [1.25, 60, [170, 120, 255], .06], [1.7, 34, [255, 200, 120], .09], [2.25, 95, [110, 200, 255], .045]]) {
        const gx = L.x + vx * f, gy = L.y + vy * f, R2 = rr * K * (.6 + .6 * k), gg = c.createRadialGradient(gx, gy, 0, gx, gy, R2);
        gg.addColorStop(0, `rgba(${col},${a * k * .4})`); gg.addColorStop(.78, `rgba(${col},${a * k})`); gg.addColorStop(.9, `rgba(${col},${a * k * 1.6})`); gg.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gg; c.beginPath(); c.arc(gx, gy, R2, 0, TAU); c.fill(); } }
    c.restore(); }
  // out-of-focus dust right in front of the lens (on the ground and in clouds; `bokeh: n` anywhere)
  const nb = sh.bokeh ?? (sh.els.some(e => e.type === 'surface' || e.type === 'descent') ? 7 : 0); if (nb > 0) { const Rn = rng(77 + Math.floor(sh.start)); c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < nb; i++) { const rad = (45 + Rn() * 95) * K, sp = 5 + Rn() * 12, x = ((Rn() * W * 1.4 - cam.px * 1.6 + Math.sin(t * .23 + i) * 40 * K) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * .2,
      y = ((Rn() * H - t * sp * K - cam.py * 1.6) % (H * 1.2) + H * 1.2) % (H * 1.2) - H * .1, a = .03 + .045 * Rn(), gg = c.createRadialGradient(x, y, 0, x, y, rad);
      gg.addColorStop(0, `rgba(255,236,210,${a * .6})`); gg.addColorStop(.8, `rgba(255,236,210,${a * .8})`); gg.addColorStop(.93, `rgba(255,240,220,${a * 1.6})`); gg.addColorStop(1, 'rgba(255,240,220,0)'); c.fillStyle = gg; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill(); }
    c.restore(); }
  // edge fringe: the red channel is drawn a hair larger than green and blue, so fringes grow toward the edges like a real lens
  const ca = sh.fringe ?? LOOK.fringe ?? .0035; if (ca > 0) { cbx.globalCompositeOperation = 'copy'; cbx.drawImage(cv, 0, 0); cbx.globalCompositeOperation = 'multiply'; cbx.fillStyle = '#ff0000'; cbx.fillRect(0, 0, W, H);
    c.save(); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#00ffff'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'lighter'; const s = 1 + ca; c.drawImage(CB, W / 2 - W * s / 2, H / 2 - H * s / 2, W * s, H * s); c.restore(); }
}
// ───────── shot vocabulary: `cam.shot` frames the shot around its subject like a camera operator would ─────────
// One name holds a framing, "a>b" moves between two (e.g. "wide>close" pushes in, "extreme>wide" pulls back to reveal), and a few
// names are moves of their own. The subject is `cam.on` (an element's id or index) or the shot's first planet, black hole, sun,
// probe, airship or rocket; ground and cloud shots frame the horizon instead. A video should never show the same backdrop in
// the same framing twice in a row: qa.py checks it.
const SUBJ = ['astronaut', 'reentry', 'planet', 'strike', 'blackhole', 'sun', 'probe', 'airship', 'rocket', 'comet', 'asteroid', 'macro', 'station'];
const FR = {   // r: subject radius on screen (fraction of the frame's short side); x, y: where its centre sits; roll in radians
  wide: { r: .12, x: .5, y: .34 }, medium: { r: .3, x: .5, y: .42 }, close: { r: .6, x: .66, y: .58 }, profile: { r: .45, x: .08, y: .46 },
  horizon: { r: 2.6, x: .5, limb: .74 }, looming: { r: 1.05, x: .78, y: .1 }, extreme: { r: 3.2, x: .3, y: .62 }, dutch: { r: .4, x: .46, y: .44, roll: .16 } };
const MOVES = { push: 'wide>close', reveal: 'extreme>wide', crash: 'medium>close', descend: 'medium>horizon', flyby: 'flyby', orbit: 'orbit' };
const GSHOT = { low: { hz: .74, z: 1.12 }, high: { hz: .3, z: 1.3 }, eye: { hz: .52, z: 1.05 }, 'tilt-up': ['high', 'low'], 'tilt-down': ['low', 'high'], track: 'track' };
// cuts: Zack D.-style editing, a new angle every ~1.5 s inside one shot (hard cuts, same scene). `cam.cuts: "auto"` (every
// `cam.every` s, 1.5) or a list [{at, shot, on}] in shot seconds. Auto picks angles that suit the subject and never repeats back to back.
const CUTSETS = { space: ['close', 'horizon', 'extreme', 'profile', 'dutch', 'looming', 'wide>close', 'medium', 'orbit'], ground: ['low', 'high', 'track', 'tilt-up', 'eye', 'tilt-down'],
  hw: ['medium', 'close', 'wide>medium', 'profile', 'dutch', 'orbit'], char: ['close', 'medium', 'dutch', 'wide>close', 'profile', 'orbit'], macro: ['close', 'extreme', 'medium', 'dutch', 'orbit', 'wide>close'] };
function cutList(sh, cm) { if (sh._cuts) return sh._cuts; const d = sh.end - sh.start; let L = cm.cuts;
  if (L === 'auto') { const ev = cm.every ?? 1.5, n = Math.max(1, Math.round(d / ev)), g = sh.els.some(e => e.type === 'surface' || e.type === 'descent' || e.type === 'city') && !cm.on ? 'ground' : sh.els.some(e => e.type === 'macro') ? 'macro' : sh.els.some(e => e.type === 'astronaut') ? 'char' : sh.els.some(e => ['probe', 'airship', 'rocket', 'station'].includes(e.type)) ? 'hw' : 'space';
    const set = CUTSETS[g], R0 = rng(Math.floor(sh.start * 7) + 3); let prev = cm.shot; L = [];
    for (let i = 0; i < n; i++) { let nm; do nm = set[Math.floor(R0() * set.length)]; while (nm === prev && set.length > 1); L.push({ at: i * d / n, shot: i === 0 && cm.shot ? cm.shot : nm }); prev = L[L.length - 1].shot; } }
  return (sh._cuts = (L || []).slice().sort((a, b) => a.at - b.at)); }
function shotCam(sh, tl, cm) { if (Array.isArray(cm.cuts) || cm.cuts === 'auto') { const L = cutList(sh, cm); let k = 0; for (let i = 0; i < L.length; i++) if (tl >= L[i].at) k = i;
    if (L.length) { const c0 = L[k], end = k + 1 < L.length ? L[k + 1].at : sh.end - sh.start; return shotCam({ ...sh, end: sh.start + (end - c0.at) }, tl - c0.at, { ...cm, cuts: null, shot: c0.shot, on: c0.on ?? cm.on }); } }
  const d = sh.end - sh.start, S0 = Math.min(W, H); let name = cm.shot; if (!name) return null; name = MOVES[name] || name;
  const ground = sh.els.find(e => e.type === 'surface' || e.type === 'descent' || e.type === 'city');
  if (GSHOT[name] || (ground && !cm.on)) { const g = GSHOT[name] || GSHOT.eye, mv = Array.isArray(g) ? g : null, u = eio(seg(tl, 0, d)), A = mv ? GSHOT[mv[0]] : g === "track" ? GSHOT.eye : g, B = mv ? GSHOT[mv[1]] : A;
    const z = lerp(A.z, B.z, u) * (g === 'track' ? 1.2 : 1), hz = lerp(A.hz, B.hz, u) * H, py = H * .5 - H / 2 - (hz - H / 2) / z, px = g === 'track' ? lerp(-120, 120, u) * K : 0; return { z, px, py, roll: 0 }; }
  const els = sh.els, sub = cm.on != null ? (typeof cm.on === 'number' ? els[cm.on] : els.find(e => e.id === cm.on)) : els.find(e => SUBJ.includes(e.type)); if (!sub) return null;
  const mfy = sub.type === 'macro' ? ({ alveoli: .7, skin: .42 }[sub.kind] ?? .5) : null, sx = (sub.x ?? DW / 2) * K, sy = sub.y != null ? sub.y * K : mfy != null ? H * mfy : DH / 2 * K, sr = sub.r != null ? sub.r * K : (sub.s || 100) * K * ({ airship: 1.95, probe: .95, rocket: .85, reentry: 2.4, macro: 3.2, astronaut: .55, station: .36 }[sub.type] ?? .6), at = (f, u) => { const F = FR[f] || FR.medium, rp = F.r * S0, ty = F.limb != null ? (F.under ? F.limb * H - rp : F.limb * H + rp) : F.y * H; return { rp, tx: F.x * W, ty, roll: F.roll || 0 }; };
  let a, b, u = eio(clamp(tl / d)), roll = 0;
  if (name === 'flyby') { a = { ...at('medium'), tx: -.15 * W }; b = { ...at('medium'), tx: 1.15 * W }; u = clamp(tl / d); }
  else if (name === 'orbit') { a = { ...at('close'), tx: .3 * W, roll: -.12 }; b = { ...at('close'), tx: .7 * W, roll: .12 }; }
  else if (name.includes('>')) { const [p, q] = name.split('>'); a = at(p); b = at(q); if (/crash/.test(cm.shot)) u = eo(clamp(tl / .45)); }
  else { a = at(name); b = { ...a, rp: a.rp * 1.06 }; }
  const rp = Math.exp(lerp(Math.log(a.rp), Math.log(b.rp), u)), tx = lerp(a.tx, b.tx, u), ty = lerp(a.ty, b.ty, u), z = ground ? Math.max(1.02, rp / sr) : rp / sr;   // on the ground never zoom out past the edge of the world
  let px = sx - W / 2 - (tx - W / 2) / z, py = sy - H / 2 - (ty - H / 2) / z;
  if (ground) { py = Math.min(py, H / 2 - H / (2 * z)); px = clamp(px, -.2 * W - W / 2 + W / (2 * z), .2 * W + W / 2 - W / (2 * z)); }   // keep the ground's edges out of the frame
  return { z, px, py, roll: lerp(a.roll, b.roll, u) }; }
function camera(sh, tl) { const d = sh.end - sh.start, u = eio(tl / d), cm = sh.cam || {}, SC = shotCam(sh, tl, cm); let z = SC ? SC.z : lerp(cm.zoomFrom ?? 1, cm.zoomTo ?? 1.1, u);
  const punches = [...(cm.punch || [])]; if (LOOK.punch && cm.autoPunch !== false) for (const e of sh.els) if (e.type === 'stamp' || e.type === 'big') punches.push(e.t0 || 0);
  for (const p of punches) { const q = tl - p; if (q >= 0 && q < 1.3) z *= 1 + (cm.punchAmt ?? .07) * (q < .09 ? eo(q / .09) : 1 - eio((q - .09) / 1.2)); }
  const dr = (cm.drift ?? LOOK.drift) * K, sd = hash(sh.start * 7.3 + 1) * TAU, shake = ((cm.shake || 0) + sh.els.reduce((acc, e) => e.type === 'shockwave' && e.shake && tl >= (e.t0 || 0) ? acc + e.shake * Math.exp(-(tl - (e.t0 || 0)) * 3.2) : e.type === 'impact' && tl >= (e.t0 || 0) + (e.fall ?? .6) ? acc + (e.shake ?? 16) * Math.exp(-(tl - (e.t0 || 0) - (e.fall ?? .6)) * 3) : e.type === 'strike' && tl >= (e.t0 || 0) + (e.at ?? 1) ? acc + (e.shake ?? 12) * Math.exp(-(tl - (e.t0 || 0) - (e.at ?? 1)) * 2.5) : acc, 0)) * (Math.sin(tl * 37) * Math.sin(tl * 23)) * K;
  const hd = CINE ? (cm.hand ?? LOOK.hand ?? .7) * K : 0, hx = hd * (Math.sin(tl * 1.7 + sd) * 4 + Math.sin(tl * 2.9 + sd * 2) * 2 + Math.sin(tl * 5.3 + sd) * .7), hy = hd * (Math.cos(tl * 1.43 + sd) * 3.5 + Math.sin(tl * 3.4 + sd * 1.7) * 1.6 + Math.cos(tl * 6.1) * .6);   // hand-held: a person holding the camera
  return { z, px: (SC ? SC.px : lerp(cm.panFrom ?? 0, cm.panTo ?? 0, u) * K) + Math.sin(tl * .45 + sd) * 20 * dr + shake + hx, py: (SC ? SC.py : lerp(cm.panYFrom ?? 0, cm.panYTo ?? 0, u) * K) + Math.cos(tl * .37 + sd) * 14 * dr + shake * .6 + hy,
    roll: (SC ? SC.roll : 0) + (cm.roll ?? .012) * (cm.drift ?? LOOK.drift) * Math.sin(tl * .31 + sd) + (CINE ? (cm.hand ?? LOOK.hand ?? .7) * .0022 * Math.sin(tl * 1.3 + sd * 3) : 0), fx: (cm.fx ?? .5) * W, fy: (cm.fy ?? .5) * H,
    focus: typeof cm.focus === 'object' ? lerp(cm.focus.from ?? 1, cm.focus.to ?? 1, eio(seg(tl, cm.focus.at ?? 0, (cm.focus.at ?? 0) + (cm.focus.dur ?? .8)))) : cm.focus ?? 1 }; }
// live screen positions of this frame's world elements (after the camera), so pointers, callouts and vectors can follow what
// they point at: POS = [{e, x, y, r, hx, hy, hr, rot}], hx/hy/hr = the astronaut's helmet. Filled before the overlays draw.
const POS = []; POS.byId = {};
function track(e, ex, ey, lt, zz) { const m = c.getTransform(), P = (x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f], sc = Math.hypot(m.a, m.b);
  let x = ex, y = ey, rot = 0, r = (e.r ?? 100) * K, head = null;
  if (e.type === 'astronaut') { const wob = (e.pose || 'float') === 'panic' ? 3 : 1, s = (e.s ?? 100) * K, k = s / 100; x += (e.vx || 0) * lt + Math.sin(lt * .8) * 6 * K * wob; y += (e.vy || 0) * lt + Math.sin(lt * 1.1) * 5 * K * wob;
    rot = (e.rot || 0) + (e.spin || 0) * lt + .08 * Math.sin(lt * .7); const real = REAL && e.style !== 'cartoon', f = e.flip ? -1 : 1, lx = (real ? 4 : 2) * k * f, ly = (real ? -57 : -48) * k;
    head = [x + Math.cos(rot) * lx - Math.sin(rot) * ly, y + Math.sin(rot) * lx + Math.cos(rot) * ly, (real ? 16 : 25) * k]; r = 70 * k; }
  else if (e.type === 'probe' || e.type === 'rocket' || e.type === 'airship') r = (e.s || 100) * K * .6;
  else if (e.type === 'station') r = (e.s || 600) * K * .45;
  const [X, Y] = P(x, y), q = { e, x: X, y: Y, r: r * sc, rot };
  if (head) { const [HX, HY] = P(head[0], head[1]); Object.assign(q, { hx: HX, hy: HY, hr: head[2] * sc }); }
  POS.push(q); if (e.id) POS.byId[e.id] = q; }
// target: "you" (the astronaut; "you2" = the second one), a world element's "id", its type ("planet", "blackhole"…), or an index into the shot's world elements
function tgt(spec) { if (spec == null || spec === false) return null; if (typeof spec === 'number') return POS[spec] || null; if (POS.byId[spec]) return POS.byId[spec];
  const m = /^you(\d*)$/.exec(spec); if (m) return POS.filter(q => q.e.type === 'astronaut')[(+m[1] || 1) - 1] || null; return POS.find(q => q.e.type === spec) || null; }
const tgtHead = q => q && q.hx != null ? [q.hx, q.hy, q.hr * 1.25] : q ? [q.x, q.y, q.r] : null;
// ───────── audit (render.mjs --audit): records, per frame, every overlay's text and image boxes, YOU's helmet, the word captions
// and where each pointer ends, so a script can find text on YOU's face, text cut off at the edge, overlays colliding with each
// other or the captions, and arrows pointing at nothing. Off (and free) in normal renders.
let AUD = null;
function audBox(ctx, x0, y0, x1, y1, kind, txt) { if (!AUD || !AUD.cur || ctx.globalAlpha < .2) return; const m = ctx.getTransform(), P = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]); AUD.cur.boxes.push({ kind, txt, b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(v => Math.round(v)) }); }
function audText(ctx, s, x, y) { if (!AUD || !AUD.cur || !s || !String(s).trim()) return; const w = ctx.measureText(s).width, fs = +((/(\d+(?:\.\d+)?)px/.exec(ctx.font) || [0, 20])[1]), al = ctx.textAlign, bl = ctx.textBaseline;
  const x0 = al === 'center' ? x - w / 2 : al === 'right' || al === 'end' ? x - w : x, y0 = bl === 'middle' ? y - fs * .5 : bl === 'top' ? y : bl === 'bottom' ? y - fs : y - fs * .78; audBox(ctx, x0, y0, x0 + w, y0 + fs, 'text', String(s)); }
{ const P = CanvasRenderingContext2D.prototype, ft = P.fillText, st = P.strokeText, di = P.drawImage;
  P.fillText = function (s, x, y, mw) { if (AUD && this === c) audText(this, s, x, y); return ft.apply(this, arguments); };
  P.strokeText = function (s, x, y, mw) { return st.apply(this, arguments); };
  P.drawImage = function (img, ...a) { if (AUD && this === c && AUD.cur && AUD.cur.photo && a.length >= 4) { const [dx, dy, dw, dh] = a.length >= 8 ? a.slice(4) : a; audBox(this, dx, dy, dx + dw, dy + dh, 'image'); } return di.apply(this, arguments); }; }
const PHOTO = new Set(['evidence', 'clip', 'scan']);
const active = (sh, tl, e) => tl >= (e.t0 || 0) && (e.dur == null || tl - (e.t0 || 0) <= e.dur);
function drawShot(sh, t) {
  const tl = t - sh.start, cam = camera(sh, tl), ground = sh.els.some(e => e.type === 'descent' || e.type === 'surface' || e.type === 'city');
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  const world = e => {
      const lt = tl - (e.t0 || 0), mv = e.type !== 'astronaut' && e.type !== 'rocket', dy = e.drop ? -(1 - eo(seg(lt, 0, e.drop))) * 800 : 0;
      const scr = e.type === 'particles' && e.z == null && cam.z > 1.6;   // weather stays lens-sized when a shot zooms far into a planet
      const zd = scr ? 0 : e.z ?? 1, zz = 1 + (cam.z - 1) * zd, bl = e.blur ?? (scr ? 0 : Math.abs(zd - (cam.focus ?? 1)) * 9);   // depth: far things move/zoom less and go soft, near things more
      const soft = bl > .4; let C0 = null;   // depth blur: draw the element on its own layer and blur that ONCE (a filter on every dot or stroke costs 100x more)
      if (soft) { if (DB.width !== W || DB.height !== H) { DB.width = W; DB.height = H; } dbx.setTransform(1, 0, 0, 1, 0, 0); dbx.clearRect(0, 0, W, H); C0 = c; c = dbx; }
      c.save(); c.translate(cam.fx, cam.fy); c.rotate(cam.roll * zd); c.scale(zz, zz); c.translate(-cam.fx - cam.px * zd, -cam.fy - cam.py * zd);
      const ex = ((e.x ?? DW / 2) + (mv ? (e.vx || 0) * lt : 0)) * K, ey = ((e.y ?? DH / 2) + (mv ? (e.vy || 0) * lt : 0) + dy) * K;
      track(e, ex, ey, lt, zz);
      E[e.type]({ ...e, x: ex, y: ey, r: (e.r ?? 100) * K }, lt); c.restore();
      if (soft) { c = C0; c.save(); c.filter = `blur(${bl * K}px)`; c.drawImage(DB, 0, 0); c.restore(); } };
  POS.length = 0; POS.byId = {}; LIGHTS.length = 0; AXQ.length = 0;
  if (MODE3D && window.GL3D && is3dShot(sh)) { window.GL3D.draw(sh, tl, cam, t); c.drawImage(window.GL3D.canvas, 0, 0, W, H);
    for (const e of sh.els) if (WORLD.has(e.type) && !window.GL3D.has(e.type) && active(sh, tl, e)) world(e); }   // anything the 3D layer has no model for (particles, impacts, beams, macro close-ups, strike, reentry, ...) is drawn in 2D over its frame (25 Dec 2026: strike/reentry used to vanish in 3D)
  else {
    if (!ground) space(t, cam, sh.bg || {});
    for (const e of sh.els) if (WORLD.has(e.type) && active(sh, tl, e)) world(e);
    dust(t, cam, sh.dust ?? (LOOK.dust ? (ground ? .5 : REAL ? .3 : 1) : 0));
    bloom(sh.bloom ?? LOOK.bloom); grade(LOOK.grade); lensFX(sh, t, cam);
  }
  if (MODE3D && REAL && is3dShot(sh)) { bloom((sh.bloom ?? LOOK.bloom) * .8); grade(LOOK.grade); lensFX(sh, t, cam); }   // the same cinematic finish on 3D frames
  if (AXQ.length) flushAxes();
  c.restore();
  vignette(sh.vig ?? .55);
  let hideSubs = false; K = K0 * UI;
  if (AUD) { AUD.shot = sh.start; AUD.tl = tl; AUD.els = []; AUD.you = POS.filter(q => q.hx != null).map(q => [Math.round(q.hx), Math.round(q.hy), Math.round(q.hr)]); }
  for (const e of sh.els) if (!WORLD.has(e.type)) { const lt = tl - (e.t0 || 0); if (lt >= 0) { if (!O[e.type]) throw new Error('unknown element ' + e.type);
    if (AUD) AUD.cur = { type: e.type, i: sh.els.indexOf(e), lt: +lt.toFixed(2), dur: e.dur ?? null, cue: e.cue || null, photo: PHOTO.has(e.type), boxes: [] };
    O[e.type](e, lt); if (AUD) { if (AUD.cur.boxes.length || AUD.cur.tip) AUD.els.push(AUD.cur); AUD.cur = null; }
    if ((e.type === 'chapter' && lt < (e.dur ?? 1.4) + .3) || ((e.type === 'caption' || e.type === 'endcard') && lt < (e.dur ?? 2))) hideSubs = true; } }
  K = K0; return hideSubs;
}
window.DUR = S.shots[S.shots.length - 1].end;
const prevBuf = mk(W, H), pc = prevBuf.getContext('2d');
const DB = mk(W, H), dbx = DB.getContext('2d');   // the depth-blur layer
// whip pan: a smooth directional motion-blur smear, built in passes on a quarter-size buffer. Each pass averages the
// buffer with itself shifted ± off, and off doubles every pass, so 4 passes give a 16-tap box blur along the whip direction.
// The smear slides in the travel direction and fades as the new shot lands (k: 1 → 0).
const WB = [mk(W / 4, H / 4), mk(W / 4, H / 4)], wbx = WB.map(b => b.getContext('2d'));
function whip(k) { if (k <= 0) return; const bw = WB[0].width, bh = WB[0].height, vert = PORTRAIT, len = (vert ? bh : bw) * .16 * k, e = eio(k);
  wbx[0].globalCompositeOperation = 'copy'; wbx[0].drawImage(cv, 0, 0, bw, bh); wbx[0].globalCompositeOperation = 'source-over';
  let a = 0;
  for (let pass = 0, off = len / 16; pass < 4; pass++, off *= 2) { const src = WB[a], dst = wbx[1 - a], ox = vert ? 0 : off, oy = vert ? off : 0;
    dst.globalCompositeOperation = 'copy'; dst.globalAlpha = 1; dst.drawImage(src, 0, 0); dst.globalCompositeOperation = 'source-over';
    dst.drawImage(src, -ox, -oy); dst.globalAlpha = .5; dst.drawImage(src, ox, oy); dst.globalAlpha = 1; a = 1 - a; }
  const slide = (vert ? H : W) * .06 * e;
  c.save(); c.imageSmoothingQuality = 'high'; c.globalAlpha = clamp(.35 + .65 * e);
  c.drawImage(WB[a], vert ? 0 : -slide, vert ? -slide : 0, W, H);
  c.globalAlpha = .35 * e; c.globalCompositeOperation = 'lighter'; c.drawImage(WB[a], vert ? 0 : -slide * 2, vert ? -slide * 2 : 0, W, H);   // a faint bright streak leads the smear
  c.restore(); }
async function seekClips(t) {   // move every visible clip to its frame before drawing
  const jobs = [];
  for (const sh of S.shots) { if (t < sh.start - .1 || t > sh.end + .1) continue;
    for (const e of sh.els) if (e.type === 'clip' && VID[e.src]) { const lt = t - sh.start - (e.t0 || 0), v = VID[e.src]; if (lt < 0 || lt > (e.dur ?? 99)) continue;
      const want = Math.min((v.duration || 1) - .05, (e.from || 0) + lt * (e.rate || 1)); if (Math.abs(v.currentTime - want) < .004) continue;
      jobs.push(new Promise(r => { v.onseeked = () => r(); v.currentTime = want; setTimeout(r, 3000); })); } }
  await Promise.all(jobs);
}
window.ORBIT_AUDIT = async t => { await seekClips(t); AUD = { caps: null }; try { draw(t); } finally { const r = AUD; AUD = null; return r; } };
window.render = async t => { await seekClips(t); if (MODE3D && window.GL3D && window.GL3D.prepare) await window.GL3D.prepare(t); draw(t); };
function draw(t) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.filter = 'none'; c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  let i = S.shots.findIndex(s => t >= s.start && t < s.end); if (i < 0) i = S.shots.length - 1; const sh = S.shots[i], prev = S.shots[i - 1], tl = t - sh.start;
  // transitions never show two YOUs at once: a crossfade between two shots that both have the astronaut (or into a chapter card)
  // becomes a dip (old shot darkens, new one rises out of the dark), and the zoom punch draws ONE soft copy of the old shot.
  const hasYou = q => q.els.some(e => e.type === 'astronaut'), opensCard = q => q.els.some(e => e.type === 'chapter' && (e.t0 || 0) < .3);
  let tr = sh.trans || S.trans || (PORTRAIT ? 'zoom' : 'whip'); let hide;
  if (prev && opensCard(sh) && (tr === 'zoom' || tr === 'fade')) tr = 'cut';   // the card wipes itself in
  if (prev && tr === 'fade' && hasYou(prev) && hasYou(sh)) tr = 'dip';
  const leak = prev && tr === 'leak' && tl < .7; if (leak) tr = 'fade';
  if (prev && tr === 'fade' && tl < .5) { drawShot(prev, t); pc.clearRect(0, 0, W, H); pc.drawImage(cv, 0, 0); hide = drawShot(sh, t); c.globalAlpha = 1 - tl / .5; c.drawImage(prevBuf, 0, 0); c.globalAlpha = 1; }
  else if (prev && tr === 'dip' && tl < .5) { const k = tl / .5;
    if (k < .5) { hide = drawShot(prev, t); c.fillStyle = `rgba(3,5,12,${.92 * eio(k * 2)})`; c.fillRect(0, 0, W, H); }
    else { hide = drawShot(sh, t); c.fillStyle = `rgba(3,5,12,${.92 * (1 - eio((k - .5) * 2))})`; c.fillRect(0, 0, W, H); } }
  else if (prev && tr === 'zoom' && tl < .2) {   // punch through: the old shot rushes toward the camera and fades while the new one settles in
    drawShot(prev, t); pc.clearRect(0, 0, W, H); pc.drawImage(cv, 0, 0); const k = tl / .2;
    c.save(); c.translate(W / 2, H / 2); c.scale(1.1 - .1 * eo(k), 1.1 - .1 * eo(k)); c.translate(-W / 2, -H / 2); hide = drawShot(sh, t); c.restore();
    c.save(); c.globalAlpha = (1 - eo(k)) * .6; c.filter = `blur(${10 * k * K}px)`; c.translate(W / 2, H / 2); c.scale(1 + .35 * eo(k), 1 + .35 * eo(k)); c.drawImage(prevBuf, -W / 2, -H / 2); c.restore();
  }
  else hide = drawShot(sh, t);
  if (prev && tr === 'whip' && tl < .18) whip(1 - tl / .18);
  if (leak) { const u = tl / .7, k = Math.sin(Math.PI * u), x = -W * .6 + u * W * 2.2; c.save(); c.globalCompositeOperation = 'screen';   // light leak: warm film light sweeping across the cut
    for (const [ox, oy, rr, col] of [[0, .3, 1.1, '255,120,40'], [.35, .72, .8, '255,200,90'], [-.2, .9, .6, '255,70,60']]) { const gx = x + ox * W, gy = oy * H, R2 = rr * W, g = c.createRadialGradient(gx, gy, 0, gx, gy, R2);
      g.addColorStop(0, `rgba(${col},${.6 * k})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(0, 0, W, H); } c.restore(); }
  if (prev && tr === 'flash' && tl < .3) { c.fillStyle = `rgba(255,255,255,${.85 * (1 - tl / .3)})`; c.fillRect(0, 0, W, H); }
  subs(t, hide);
  brand(t);
  grain(t);
  const fade = S.loop ? 1 : Math.min(seg(t, 0, .35), 1 - seg(t, window.DUR - .6, window.DUR)); if (fade < 1) { c.fillStyle = `rgba(0,0,0,${1 - fade})`; c.fillRect(0, 0, W, H); }
};
// ───────── series branding: "brand": { "series": "KILL YOU FIRST", "ep": 12, "handle": "@spacelive1" } ─────────
// A small badge that stays on for the whole video (viewers learn the series and the channel), and in long videos a
// 1-second title sting before the first shot settles. Shorts get no sting: any intro costs viewers in the first second.
function brand(t) { const B = S.brand; if (S.clean || !B || B.badge === false) return; K = K0 * UI;   // clean masters (S.clean) carry no badge or sting
  const txt = [B.series, B.ep != null ? '#' + B.ep : null].filter(Boolean).join(' '), h = B.handle || '';
  const x = (B.x ?? (PORTRAIT ? .06 : .03)) * W, y = (B.y ?? (PORTRAIT ? .062 : .055)) * H, a = (B.alpha ?? .9) * (S.loop ? 1 : seg(t, .2, .7));
  c.save(); c.globalAlpha = a; c.textBaseline = 'middle'; c.font = A(22); const w1 = txt ? c.measureText(txt.toUpperCase()).width : 0;
  c.font = F(700, 16); const w2 = h ? c.measureText(h).width : 0; const pad = 14 * K, gap = txt && h ? 12 * K : 0, bw = w1 + w2 + gap + pad * 2, bh = 40 * K;
  c.fillStyle = 'rgba(8,10,20,.55)'; c.beginPath(); c.roundRect(x, y - bh / 2, bw, bh, bh / 2); c.fill();
  c.fillStyle = T[B.tone || 'y'] || B.tone || T.y; c.beginPath(); c.arc(x + pad * .55, y, 4 * K, 0, TAU); c.fill();
  if (txt) { c.font = A(22); c.fillStyle = T.ink; c.fillText(txt.toUpperCase(), x + pad + 4 * K, y + 1 * K); }
  if (h) { c.font = F(700, 16); c.fillStyle = T.sub; c.fillText(h, x + pad + 4 * K + w1 + gap, y + 1 * K); }
  c.restore();
  if (!PORTRAIT && B.sting !== false && t < 1.4 && txt) {   // long videos: title sting
    const k = seg(t, 0, 1.4), al = k < .7 ? 1 : 1 - seg(k, .7, 1); c.save(); c.globalAlpha = al * .92; c.fillStyle = 'rgba(4,6,14,.7)'; c.fillRect(0, 0, W, H);
    c.globalAlpha = al; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = A(110 * (.92 + .08 * eo(k * 1.5))); c.fillStyle = T.ink; c.fillText((B.series || '').toUpperCase(), W / 2, H / 2 - 20 * K);
    c.font = F(800, 30); c.fillStyle = T.y; c.fillText([B.ep != null ? 'EPISODE ' + B.ep : '', h].filter(Boolean).join('  ·  '), W / 2, H / 2 + 70 * K);
    c.fillStyle = T.y; c.fillRect(W / 2 - 160 * K * eo(k * 2), H / 2 + 30 * K, 320 * K * eo(k * 2), 5 * K); c.restore(); }
  K = K0; }
window.READY = Promise.all([document.fonts.ready, ...['40px Anton', '900 10px InterE', '800 10px InterE', '700 10px InterE', '500 10px InterE'].map(f => document.fonts.load(f)),
  ...Object.values(IMG).concat(Object.values(MAPIMG)).map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })),
  ...Object.values(VID).map(v => v.readyState >= 2 ? 0 : new Promise(r => { v.onloadeddata = v.onerror = r; setTimeout(r, 8000); })),
  MODE3D ? new Promise(r => { const k = () => window.GL3D ? window.GL3D.ready.then(r) : setTimeout(k, 50); k(); }) : 0]);
// shared with the 3D layer (gl3d.js)
window.ORBIT = { texture, MAPIMG, mapKey, PRESET, GROUND, rng, hash, astroPose, K, DW, DH, W, H, PORTRAIT, T, LOOK, POS, LIGHTS, axis: { spec: axisSpec, angle: axisAngle, prog: axisProg, Q: AXQ } };
})();
