// ORBIT 3D layer (scene "render": "3d"). Since 25 Dec 2026 the planets, ground, sky, asteroids and spacecraft are photoreal (see
// "REALISTIC 3D" below); "look3d": "classic" on the scene or an element restores the earlier builders.
// ORBIT 3D layer (scene "render": "3d"). Draws the WORLD elements (planets, sun, black hole, astronaut, ground, clouds,
// probe, rocket, airship) as real 3D with three.js: soft light, a glossy clay-toy astronaut with a face, depth of field,
// bloom and a camera that orbits a little so you feel the depth. The 2D engine draws this canvas, then every overlay on top.
// Same scene JSON as 2D: x / y / r / s are the same design units, so a 2D scene switches to 3D by adding "render": "3d".
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const S = window.SCENE, OR = window.ORBIT, { W, H, K, DW, DH } = OR;
const RES = S.draft ? .5 : (S.res3d || 1), U = 100, FOV = 35, TAN = Math.tan(FOV / 2 * Math.PI / 180), D0 = (DH / 2 / U) / TAN;
const TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), seg = (t, a, b) => clamp((t - a) / (b - a)), eo = t => 1 - Math.pow(1 - clamp(t), 3);
const wx = x => (x - DW / 2) / U, wy = y => -(y - DH / 2) / U;
const canvas = document.createElement('canvas'); canvas.width = Math.round(W * RES); canvas.height = Math.round(H * RES);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(canvas.width, canvas.height, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = !S.draft; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.outputColorSpace = THREE.SRGBColorSpace;
const ENV = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
const cam = new THREE.PerspectiveCamera(FOV, W / H, .05, 400);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(canvas.width, canvas.height, { type: THREE.HalfFloatType, samples: S.draft ? 0 : (S.msaa || 4) }));
const rp = new RenderPass(new THREE.Scene(), cam); composer.addPass(rp);
const bokeh = new BokehPass(rp.scene, cam, { focus: D0, aperture: .0006, maxblur: .006 }); composer.addPass(bokeh);
// guard: one bad pixel (NaN / Inf) would smear into black blocks through the bloom blur, so clean them first
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.0, 0.0, 0.0, 1.0); gl_FragColor = vec4(min(c.rgb, vec3(12.0)), c.a); }' }));
const bloom = new UnrealBloomPass(new THREE.Vector2(canvas.width, canvas.height), .35, .5, .86); composer.addPass(bloom);
composer.addPass(new OutputPass());

// ───────── materials & textures ─────────
const ctex = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const radial = (col, a = 1) => ctex(256, 256, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(0, 0, w, w); });
const glowSprite = (col, size, a = 1) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial(col, a), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.set(size, size, 1); return s; };
const suit = () => new THREE.MeshPhysicalMaterial({ color: '#f4f6fa', roughness: .5, clearcoat: .5, clearcoatRoughness: .3, envMap: ENV, envMapIntensity: .6 });
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .55, envMap: ENV, envMapIntensity: .5, ...o });
const fresnel = (color, power = 2.2, strength = 1) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  uniforms: { c: { value: new THREE.Color(color) }, p: { value: power }, s: { value: strength }, o: { value: 1 } },
  vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix * normal); v = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 c; uniform float p, s, o; varying vec3 n; varying vec3 v; void main(){ float f = pow(1. - max(dot(n, v), 0.), p) * s; gl_FragColor = vec4(c * f, f * o); }' });
const atmoMat = (color) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
  uniforms: { c: { value: new THREE.Color(color) } },
  vertexShader: 'varying vec3 n; varying vec3 v; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); n = normalize(normalMatrix * normal); v = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
  fragmentShader: 'uniform vec3 c; varying vec3 n; varying vec3 v; void main(){ float f = pow(clamp(1.0 + dot(n, v) * 1.25, 0., 1.), 2.5); gl_FragColor = vec4(c * f * 1.4, f); }' });
// a rim glow that is brightest on the sunlit limb (real atmospheres scatter light where the sun grazes them) and fades on the night side
const litRim = (color, la, strength = 1.1) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  uniforms: { c: { value: new THREE.Color(color) }, L: { value: new THREE.Vector3(Math.cos(la) * 10, -Math.sin(la) * 10, 3.5).normalize() }, s: { value: strength } },
  vertexShader: 'varying vec3 n; varying vec3 wp; void main(){ vec4 w = modelMatrix * vec4(position,1.); wp = w.xyz; n = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'uniform vec3 c; uniform vec3 L; uniform float s; varying vec3 n; varying vec3 wp; void main(){ vec3 v = normalize(cameraPosition - wp); float fr = pow(1. - max(dot(n, v), 0.), 3.2); float day = pow(clamp(dot(n, L) * .6 + .55, 0., 1.), 1.6); vec3 col = mix(c, vec3(1.), .25 * day); float f = fr * (.18 + .95 * day) * s; gl_FragColor = vec4(col * f, f); }' });
// accretion disk: a hot spiral that really swirls (time), white-hot inside to red outside, and Doppler beamed (the side turning
// toward the camera is brighter and bluer, the receding side dimmer and redder), like the EHT / Interstellar look
const diskMat = (inner, outer, tilt = 0) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  uniforms: { time: { value: 0 }, ri: { value: inner }, ro: { value: outer }, beam: { value: .65 } },
  vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  fragmentShader: `uniform float time, ri, ro, beam; varying vec2 p;
    float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
    float nz(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main(){ float r = length(p), u = clamp((r - ri) / (ro - ri), 0., 1.); if (r < ri || r > ro) discard; float a = atan(p.y, p.x);
      float sw = a + 9. * log(r / ri) * .35 - time * (1.6 / (.35 + u));                      /* inner parts orbit faster: Keplerian shear */
      float streaks = .55 + .45 * nz(vec2(sw * 2.2, u * 9.)) * (.6 + .4 * sin(sw * 3.));
      float fall = pow(1. - u, 1.7) * smoothstep(0., .06, u);                                 /* hottest at the inner edge, a soft lip */
      float dop = 1. + beam * cos(a);                                                         /* the side moving toward us (+x) is beamed */
      vec3 hot = mix(vec3(1.0, .42, .12), vec3(1.0, .86, .55), pow(1. - u, 2.)); hot = mix(hot, vec3(.75, .85, 1.), clamp((dop - 1.2) * .6, 0., .35));
      float I = fall * streaks * dop * 1.9; gl_FragColor = vec4(hot * I, clamp(I, 0., 1.)); }` });
const TEXC = {};
const realTex = k => { if (!TEXC['map|' + k]) { const t = new THREE.Texture(OR.MAPIMG[k]); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; TEXC['map|' + k] = t; } return TEXC['map|' + k]; };
const planetTex = (P, seed) => { const mk_ = OR.mapKey(P); if (mk_) return realTex(mk_);
  return planetTexDrawn(P, seed); };
const planetTexDrawn = (P, seed) => { const k = `${P.kind}|${seed}`; if (!TEXC[k]) { const t = new THREE.CanvasTexture(OR.texture(P.kind || 'venus', seed, P.pal, P.base, P.style, P.spot)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; TEXC[k] = t; } return TEXC[k]; };
const cloudTex = (cols, seed) => ctex(512, 512, (g, w) => { const R = OR.rng(seed); for (let i = 0; i < 70; i++) { const x = R() * w, y = w * .25 + R() * w * .5, r = 40 + R() * 120, q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, cols[i % cols.length]); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = .35; g.fillStyle = q; g.fillRect(0, 0, w, w); } });
const skyTex = (top, bottom) => ctex(4, 256, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, top); q.addColorStop(1, bottom); g.fillStyle = q; g.fillRect(0, 0, w, h); });

// ───────── builders: each returns { obj, update(e, lt, x, y) } ─────────
const B = {}, LEGACY = {};
const radiusFix = r => { const R = r / U; return R * D0 / Math.sqrt(D0 * D0 + R * R); };   // same apparent size as the 2D disc
LEGACY.planet = (e) => { const P = Object.assign({}, OR.PRESET[e.kind || 'venus'] || OR.PRESET.venus, e), R = radiusFix(e.r ?? 100), g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 96, 64), new THREE.MeshStandardMaterial({ map: planetTex(P, P.seed || 3), roughness: .92, metalness: 0, envMap: ENV, envMapIntensity: .15 }));
  m.rotation.z = .12; g.add(m); let clouds = null;
  if (P.kind === 'earth' && OR.mapKey(P)) {   // Earth: ocean sun-glint (water glossy, land matte) and a real cloud deck drifting a little faster
    const im = OR.MAPIMG[OR.mapKey(P)]; if (im && im.naturalWidth) { const rough = ctex(1024, 512, (c, w, h) => { c.drawImage(im, 0, 0, w, h); const d = c.getImageData(0, 0, w, h), a = d.data;
      for (let i = 0; i < a.length; i += 4) { const water = a[i + 2] > a[i] * 1.25 && a[i + 2] > a[i + 1] * 1.05; const v = water ? 70 : 235; a[i] = a[i + 1] = a[i + 2] = v; } c.putImageData(d, 0, 0); });
      rough.colorSpace = THREE.NoColorSpace; m.material.roughnessMap = rough; m.material.roughness = 1; m.material.metalness = .0; m.material.envMapIntensity = .35; m.material.needsUpdate = true; }
    const ci = OR.MAPIMG.earth_clouds; if (ci && ci.naturalWidth && e.clouds !== false) { const ct = new THREE.Texture(ci); ct.needsUpdate = true; ct.wrapS = THREE.RepeatWrapping;
      clouds = new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, 96, 64), new THREE.MeshStandardMaterial({ color: '#ffffff', alphaMap: ct, transparent: true, depthWrite: false, roughness: 1 }));
      clouds.rotation.z = .12; g.add(clouds); } }
  const at = new THREE.Mesh(new THREE.SphereGeometry(R * 1.06, 64, 48), atmoMat(P.atmo)); g.add(at);
  const rim = new THREE.Mesh(new THREE.SphereGeometry(R * 1.002, 64, 48), e.rim === false ? fresnel(P.atmo, 3, .9) : litRim(P.atmo, e.light ?? -2.4, e.rimGlow ?? 1.1)); g.add(rim);
  if (P.rings) { const rt = ctex(512, 8, (c, w, h) => { for (let i = 0; i < w; i++) { const u = i / w; c.fillStyle = `rgba(${200 + 40 * Math.sin(u * 40)},${180 + 30 * Math.sin(u * 23)},${130},${(.25 + .5 * Math.abs(Math.sin(u * 17))) * (u > .1 ? 1 : u * 10)})`; c.fillRect(i, 0, 1, h); } });
    const rg = new THREE.RingGeometry(R * 1.35, R * 2.3, 128, 1), pos = rg.attributes.position, uv = rg.attributes.uv; for (let i = 0; i < pos.count; i++) { const d = Math.hypot(pos.getX(i), pos.getY(i)); uv.setXY(i, (d - R * 1.35) / (R * .95), .5); }
    const ring = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: rt, transparent: true, side: THREE.DoubleSide, roughness: .8 })); ring.rotation.x = -Math.PI / 2 + .32; ring.rotation.y = -.35; g.add(ring); }
  return { obj: g, R, update(e, lt) { m.rotation.y = (e.spin ?? .02) * lt * TAU + (e.seed || 0); if (clouds) clouds.material.opacity = .82, clouds.rotation.y = m.rotation.y * 1.15 + .3; } };
};
B.sun = (e) => { const R = radiusFix(e.r ?? 100), g = new THREE.Group();
  const tex = ctex(512, 256, (c, w, h) => { c.fillStyle = '#ffb347'; c.fillRect(0, 0, w, h); const R2 = OR.rng(9); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(255,${200 + R2() * 55},${120 + R2() * 80},.5)`; c.beginPath(); c.arc(R2() * w, R2() * h, 2 + R2() * 7, 0, TAU); c.fill(); } });
  const m = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 48), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(2.2, 1.7, 1.1) })); g.add(m);
  g.add(glowSprite('rgba(255,210,140,1)', R * 7, .9), glowSprite('rgba(255,240,200,1)', R * 3.2));
  const L = new THREE.PointLight('#ffe2b0', 60, 0, 1.2); g.add(L);
  return { obj: g, update(e, lt) { m.rotation.y = lt * .05; } };
};
B.blackhole = (e) => { const R = radiusFix(e.r ?? 100), g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(R, 64, 48), new THREE.MeshBasicMaterial({ color: '#000' })));
  const ring = (a, b, m) => new THREE.Mesh(new THREE.RingGeometry(R * a, R * b, 256, 8), m);
  const dm = diskMat(R * 1.4, R * 4.2), disk = ring(1.4, 4.2, dm); disk.rotation.x = -Math.PI / 2 + (e.tilt ?? .18); g.add(disk);
  const hm = diskMat(R * 1.05, R * 1.75), halo = ring(1.05, 1.75, hm); hm.uniforms.beam.value = .35; g.add(halo);   // the far side of the disk, bent over the top and under the bottom (lensing)
  const pr = new THREE.Mesh(new THREE.RingGeometry(R * 1.0, R * 1.06, 160, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 1.2), transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); g.add(pr);   // photon ring
  g.add(glowSprite('rgba(255,170,90,1)', R * 6, .5));
  return { obj: g, update(e, lt) { dm.uniforms.time.value = lt * (e.swirl ?? 1); hm.uniforms.time.value = lt * (e.swirl ?? 1); }, post() { halo.lookAt(cam.position); pr.lookAt(cam.position); } };   // post: after the camera moves, so the lensed halo never shows edge-on on a shot's first frame
};

// ───────── the realistic astronaut: NASA's EVA suit model (NASA 3D Resources, public domain) with a skeleton computed here ─────────
// The model is one T-posed mesh with no rig, so every vertex gets weights to 12 bones by where it sits (shoulder, elbow, hip,
// knee zones blend smoothly), which keeps all of Orbit's poses (float, panic, wave, reach, tumble). The NASA insignia is painted
// out of the texture (NASA media rules: never imply endorsement); (A normal map was tried: the software renderer's per-pixel tangents turned it into stripe noise, so the folds come from the texture.)
let SUIT = null;
// the model was exported with hard edges everywhere; average the normals of faces that meet at a point unless the angle between
// them is sharp (dot < crease), so fabric reads soft while the backpack keeps its edges
function smoothNormals(g, crease) { const pos = g.attributes.position, idx = g.index ? g.index.array : null, nTri = idx ? idx.length / 3 : pos.count / 3;
  const fn = new Float32Array(nTri * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), key = i => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const corners = new Map(), V = t => idx ? idx[t] : t;
  for (let f = 0; f < nTri; f++) { a.fromBufferAttribute(pos, V(f * 3)); b.fromBufferAttribute(pos, V(f * 3 + 1)); c.fromBufferAttribute(pos, V(f * 3 + 2));
    const n = c.clone().sub(b).cross(a.clone().sub(b)); const area = n.length(); n.normalize(); fn.set([n.x, n.y, n.z], f * 3);
    for (let k = 0; k < 3; k++) { const kk = key(V(f * 3 + k)); if (!corners.has(kk)) corners.set(kk, []); corners.get(kk).push([f, area]); } }
  const out = new Float32Array(pos.count * 3), cnt = new Float32Array(pos.count);
  for (let f = 0; f < nTri; f++) for (let k = 0; k < 3; k++) { const v = V(f * 3 + k), list = corners.get(key(v)); let x = 0, y = 0, z = 0;
    for (const [g2, ar] of list) { const d = fn[f * 3] * fn[g2 * 3] + fn[f * 3 + 1] * fn[g2 * 3 + 1] + fn[f * 3 + 2] * fn[g2 * 3 + 2]; if (d >= crease) { x += fn[g2 * 3] * ar; y += fn[g2 * 3 + 1] * ar; z += fn[g2 * 3 + 2] * ar; } }
    const L = Math.hypot(x, y, z) || 1; out[v * 3] += x / L; out[v * 3 + 1] += y / L; out[v * 3 + 2] += z / L; cnt[v]++; }
  for (let v = 0; v < pos.count; v++) { const L = Math.hypot(out[v * 3], out[v * 3 + 1], out[v * 3 + 2]) || 1; out[v * 3] /= L; out[v * 3 + 1] /= L; out[v * 3 + 2] /= L; }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); }
const texLoad = (u, srgb) => new Promise(r => new THREE.TextureLoader().load(u, t => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; r(t); }, undefined, () => r(null)));
const suitReady = (async () => { try {
  const [gl, alb, nrm] = await Promise.all([new GLTFLoader().loadAsync('vendor/Astronaut.glb'), texLoad('vendor/suit_albedo.png', true), null]);
  const parts = []; gl.scene.updateMatrixWorld(true);
  gl.scene.traverse(o => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); parts.push({ g, visor: /_2$/.test(o.material.name || '') }); } });
  const bb = new THREE.Box3(); parts.forEach(p => { p.g.computeBoundingBox(); bb.union(p.g.boundingBox); });
  const MU = 1 / (bb.max.y - bb.min.y) * 74.26, cy = (bb.max.y + bb.min.y) / 2, sc = 2.6 / (bb.max.y - bb.min.y);
  // joints in the model's own units (height 74.3, y up, facing +z)
  const J = { root: [0, 0, 0], pelvis: [0, -5, 0], chest: [0, 10, 0], head: [0, 23.5, 0], shR: [12.5, 18, 0], elR: [22.5, 17.6, 0], shL: [-12.5, 18, 0], elL: [-22.5, 17.6, 0],
    hipR: [6.2, -6, 0], knR: [6.2, -20.5, 0], hipL: [-6.2, -6, 0], knL: [-6.2, -20.5, 0] };
  const NAMES = Object.keys(J), PARENT = { pelvis: 'root', chest: 'root', head: 'chest', shR: 'chest', elR: 'shR', shL: 'chest', elL: 'shL', hipR: 'pelvis', knR: 'hipR', hipL: 'pelvis', knL: 'hipL' };
  const cl = x => Math.max(0, Math.min(1, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, I = n => NAMES.indexOf(n);
  for (const p of parts) { const pos = p.g.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { const x = pos.getX(i) * MU, y = (pos.getY(i) - cy) * MU, ax = Math.abs(x), R = x >= 0; let w = [];
      if (y > 9 && ax > 10.5) { const a = sm(10.5, 15, ax), e = sm(20.5, 24.5, ax); w = [[I('chest'), 1 - a], [I(R ? 'shR' : 'shL'), a * (1 - e)], [I(R ? 'elR' : 'elL'), a * e]]; }
      else if (y < -2) { const l = sm(-2, -9, y) * sm(0, 2.5, ax), k = sm(-17.5, -22.5, y); w = [[I('pelvis'), 1 - l], [I(R ? 'hipR' : 'hipL'), l * (1 - k)], [I(R ? 'knR' : 'knL'), l * k]]; }
      else { const h = sm(22, 25, y), c = sm(-3, 6, y); w = [[I('pelvis'), (1 - c) * (1 - h)], [I('chest'), c * (1 - h)], [I('head'), h]]; }
      if (p.visor) w = [[I('head'), 1]];
      w.sort((a, b) => b[1] - a[1]); const tot = w.reduce((s, q) => s + q[1], 0) || 1; for (let k = 0; k < 4; k++) { si[i * 4 + k] = w[k] ? w[k][0] : 0; sw[i * 4 + k] = w[k] ? w[k][1] / tot : 0; } }
    p.g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); p.g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    p.g.translate(0, -cy, 0); p.g.scale(sc, sc, sc); smoothNormals(p.g, .55); }
  SUIT = { parts, alb, nrm, J, NAMES, PARENT, k: 2.6 / 74.26 };
} catch (err) { console.log('suit model failed, using the built-in astronaut', err && err.message); } })();
function nasaSuit(e) {
  const g = new THREE.Group(), bones = {}, k = SUIT.k;
  for (const n of SUIT.NAMES) { const b = new THREE.Bone(); b.name = n; bones[n] = b; }
  for (const n of SUIT.NAMES) { const j = SUIT.J[n], p = SUIT.PARENT[n], pj = p ? SUIT.J[p] : [0, 0, 0]; bones[n].position.set((j[0] - pj[0]) * k, (j[1] - pj[1]) * k, (j[2] - pj[2]) * k); if (p) bones[p].add(bones[n]); }
  const skel = new THREE.Skeleton(SUIT.NAMES.map(n => bones[n])); g.add(bones.root);
  const cloth = new THREE.MeshPhysicalMaterial({ map: SUIT.alb, color: '#f3f1ec', roughness: .8, metalness: 0,
    sheen: .7, sheenRoughness: .45, sheenColor: new THREE.Color('#ffffff'), envMapIntensity: .75 });
  const gold = new THREE.MeshPhysicalMaterial({ color: '#e8b45c', metalness: 1, roughness: .22, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 3.4, emissive: new THREE.Color('#6a4212'), emissiveIntensity: .75 });
  const ghost = new THREE.MeshBasicMaterial({ color: new THREE.Color(.3, .85, 1), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const meshes = SUIT.parts.map(p => { const m = new THREE.SkinnedMesh(p.g, p.visor ? gold : cloth); m.castShadow = true; m.receiveShadow = false; m.frustumCulled = false; m.bind(skel); g.add(m); return m; });
  bones.root.updateMatrixWorld(true); meshes.forEach(m => m.bind(skel));
  // YOU is the foreground subject: draw the suit after everything else with a fresh depth buffer, so a huge planet sphere that
  // bulges toward the camera never cuts through the body (the suit still self-occludes correctly)
  cloth.transparent = gold.transparent = ghost.transparent = true; meshes.forEach(m => { m.renderOrder = 10; }); meshes[0].onBeforeRender = (r) => r.clearDepth();   // transparent + renderOrder: drawn after the clouds and atmosphere too
  // helmet lamps: two small warm lights on the helmet sides, like the EMU's EVA lights
  for (const sx of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3, 2.4) })); l.position.set(sx * .23, .27, -.02); l.scale.setScalar(.7); bones.head.add(l); }
  const _v = new THREE.Vector3(), at = (b, x, y, z) => b.localToWorld(_v.set(x, y, z)).clone();
  return { g, meshes, points() { g.updateMatrixWorld(true); const K2 = k;   // world positions of the body's extremities, for framing and arrows
      const head = at(bones.head, 0, 5 * K2, 0), top = at(bones.head, 0, 13 * K2, 0);
      const all = [top, head, at(bones.elR, 7.5 * K2, 0, 0), at(bones.elL, -7.5 * K2, 0, 0), at(bones.knR, 0, -16 * K2, 0), at(bones.knL, 0, -16 * K2, 0), at(bones.chest, 0, 0, 0), at(bones.pelvis, 0, 0, 0)];
      return { head, top, center: at(bones.chest, 0, -2 * K2, 0), all, headR: 7 * K2 * g.getWorldScale(_v).x }; },
    update(e, lt) {
    const P = OR.astroPose(e.pose || 'float', lt), m = e.mood || 'calm', tense = m === 'shock' || m === 'scared' || e.pose === 'panic';
    bones.shR.rotation.set(0, 0, -P.aN - Math.PI / 2); bones.shL.rotation.set(0, 0, -P.aF + Math.PI / 2);
    bones.elR.rotation.set(0, -(tense ? .75 : .4), 0); bones.elL.rotation.set(0, tense ? .75 : .4, 0);
    bones.hipR.rotation.set(-.12, 0, -P.lN * .9); bones.hipL.rotation.set(-.08, 0, -P.lF * .9);
    bones.knR.rotation.set(.22 + .1 * Math.sin(lt * 1.3), 0, 0); bones.knL.rotation.set(.3 + .1 * Math.sin(lt * 1.1 + 1), 0, 0);
    bones.head.rotation.set(.06 * Math.sin(lt * .7) + (m === 'dead' ? .35 : 0), .1 * Math.sin(lt * .4), 0); bones.chest.rotation.set(.04 * Math.sin(lt * .9), 0, 0);
    const x = e.xray === true ? 1 : typeof e.xray === 'number' ? e.xray : e.xrayAt != null ? eo(seg(lt, e.xrayAt, e.xrayAt + .5)) * (e.xrayOut != null ? 1 - seg(lt, e.xrayOut, e.xrayOut + .4) : 1) : 0;
    ghost.opacity = .55 * x; meshes.forEach((ms, i) => { ms.material = x > .01 ? ghost : (SUIT.parts[i].visor ? gold : cloth); });
  } };
}
// the astronaut: chunky toy proportions, glossy suit, a face behind the visor (or a gold visor), x-ray skeleton + glowing organs
function astronautModel(e) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); let S2 = suit(), dark = mat('#2b3242'), acc = mat('#ff5a3c', { roughness: .4 });
  const cap = (r, l, m) => new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 8, 20), m);
  const torso = cap(.42, .5, S2); torso.position.y = .1; torso.scale.set(1, 1, .82); body.add(torso);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(.8, .95, .38), mat('#e6eaf2', { roughness: .6 })); pack.position.set(0, .2, -.42); body.add(pack);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(.38, .26, .08), dark); chest.position.set(0, .28, .36); body.add(chest);
  ['#ff4d3a', '#ffd23c', '#45d0ff'].forEach((c, i) => { const b = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2) })); b.position.set(-.1 + i * .1, .28, .41); body.add(b); });
  const patch = new THREE.Mesh(new THREE.BoxGeometry(.14, .09, .02), acc); patch.position.set(.3, .45, .26); patch.rotation.y = .7; body.add(patch);
  const limbs = {}; const mkLimb = (name, x, y, r, len, end) => { const p = new THREE.Group(); p.position.set(x, y, 0); const l = cap(r, len, S2); l.position.y = -len / 2 - r * .3; p.add(l);
    const tip = end === 'boot' ? new THREE.Mesh(new THREE.BoxGeometry(r * 2.4, r * 1.5, r * 3), mat('#4a5263')) : new THREE.Mesh(new THREE.SphereGeometry(r * 1.25, 16, 12), acc);
    tip.position.set(0, -len - r * .9, end === 'boot' ? r * .5 : 0); p.add(tip); body.add(p); limbs[name] = p; };
  mkLimb('aN', .52, .45, .15, .5, 'glove'); mkLimb('aF', -.52, .45, .15, .5, 'glove'); mkLimb('lN', .2, -.4, .18, .5, 'boot'); mkLimb('lF', -.2, -.4, .18, .5, 'boot');
  // helmet + visor + face
  const head = new THREE.Group(); head.position.y = 1.05; body.add(head);
  // helmet shell with the face opening cut out (opening = phi .12π..0.88π, theta .22π..0.72π), the visor glass fills it
  const VP0 = Math.PI * .12, VPL = Math.PI * .76, VT0 = Math.PI * .22, VTL = Math.PI * .5;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(.56, 48, 32, VP0 + VPL, TAU - VPL), S2); head.add(helmet); const shells = [];
  for (const [t0, tl] of [[0, VT0], [VT0 + VTL, Math.PI - VT0 - VTL]]) { const sh = new THREE.Mesh(new THREE.SphereGeometry(.56, 24, 12, VP0, VPL, t0, tl), S2); head.add(sh); shells.push(sh); }
  const inner = new THREE.Mesh(new THREE.SphereGeometry(.55, 32, 24), new THREE.MeshStandardMaterial({ color: '#1a1f2b', side: THREE.BackSide, roughness: 1 })); head.add(inner);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.4, .07, 12, 32), mat('#aeb6c6', { metalness: .3 })); ring.rotation.x = Math.PI / 2; ring.position.y = -.48; head.add(ring);
  let faceOn = e.face ?? true; const face = new THREE.Group(); head.add(face);
  const skin = new THREE.Mesh(new THREE.SphereGeometry(.4, 32, 24), mat('#f2b48f', { roughness: .7 })); skin.position.z = .02; skin.scale.set(1, 1.02, .95); face.add(skin);
  const eyes = [], pupils = [], brows = [];
  for (const sx of [-1, 1]) { const ew = new THREE.Mesh(new THREE.SphereGeometry(.085, 16, 12), mat('#ffffff', { roughness: .2 })); ew.position.set(sx * .14, .05, .38); ew.scale.z = .5; face.add(ew); eyes.push(ew);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(.045, 12, 10), mat('#141822', { roughness: .1 })); pu.position.set(sx * .14 + .015, .04, .42); face.add(pu); pupils.push(pu);
    const br = new THREE.Mesh(new THREE.BoxGeometry(.13, .025, .03), mat('#5a3424')); br.position.set(sx * .14, .19, .37); face.add(br); brows.push(br); }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(.05, .016, 8, 20), mat('#6a2a22')); mouth.position.set(.01, -.15, .38); face.add(mouth);
  face.visible = faceOn;
  const visorMat = faceOn ? new THREE.MeshPhysicalMaterial({ color: '#bfe2ff', transparent: true, opacity: .22, roughness: .02, metalness: .1, envMap: ENV, envMapIntensity: 1.4, clearcoat: 1 })
    : new THREE.MeshPhysicalMaterial({ color: '#e0a54a', metalness: 1, roughness: .12, envMap: ENV, envMapIntensity: 1.6, clearcoat: 1 });
  const visor = new THREE.Mesh(new THREE.SphereGeometry(.565, 48, 32, VP0, VPL, VT0, VTL), visorMat); head.add(visor);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.2) })); lamp.position.set(.32, .38, .36); head.add(lamp);
  const spot = new THREE.SpotLight('#fff0d0', 0, 30, .35, .6); spot.position.copy(lamp.position); spot.target.position.set(.6, .2, 6); head.add(spot, spot.target);
  // x-ray insides
  const xr = new THREE.Group(); body.add(xr); const boneM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.5, 1.6), transparent: true });
  const organM = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c), transparent: true });
  const skull = new THREE.Mesh(new THREE.TorusGeometry(.27, .035, 8, 32), boneM); skull.position.y = 1.05; xr.add(skull);
  for (let i = 0; i < 9; i++) { const v = new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), boneM); v.position.set(0, .7 - i * .1, -.15); xr.add(v); }
  for (let i = 0; i < 5; i++) { const rib = new THREE.Mesh(new THREE.TorusGeometry(.3 - i * .02, .018, 6, 24, Math.PI * 1.4), boneM); rib.rotation.set(Math.PI / 2, 0, Math.PI * .8); rib.position.y = .55 - i * .09; xr.add(rib); }
  const pelvis = new THREE.Mesh(new THREE.TorusGeometry(.22, .03, 6, 20), boneM); pelvis.rotation.x = Math.PI / 2; pelvis.position.y = -.3; xr.add(pelvis);
  const lungs = [-1, 1].map(sx => { const l = new THREE.Mesh(new THREE.SphereGeometry(.15, 16, 12), organM('#ff8fa0')); l.scale.set(1, 1.6, .9); l.position.set(sx * .15, .38, .05); xr.add(l); return l; });
  const heart = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 12), organM('#ff3b4a')); heart.position.set(.06, .28, .12); xr.add(heart);
  const brain = new THREE.Mesh(new THREE.SphereGeometry(.22, 16, 12), organM('#ffb0e0')); brain.position.set(0, 1.12, 0); xr.add(brain);
  const limbBones = {}; for (const n of ['aN', 'aF', 'lN', 'lF']) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .62, 8), boneM); b.position.y = -.36; limbs[n].add(b); limbBones[n] = b; }
  const suitParts = [torso, pack, helmet, ...shells, ...Object.values(limbs).map(p => p.children[0])];
  body.scale.setScalar(1); body.position.y = -.25;
  // realistic suit (style 'real', the default): true proportions, cloth instead of glossy plastic, white gloves and boots,
  // gold sun visor (no cartoon face), dimmer chest lights. style: 'cartoon' keeps the toy look.
  const REAL3 = ((S.look && S.look.style) || S.style || 'real') !== 'cartoon' && e.style !== 'cartoon';
  if (REAL3) {
    const cloth = new THREE.MeshPhysicalMaterial({ color: '#ece9e2', roughness: .88, sheen: 1, sheenRoughness: .6, sheenColor: new THREE.Color('#ffffff'), envMap: ENV, envMapIntensity: .45 });
    S2 = cloth; faceOn = false; for (const m of suitParts) m.material = cloth; for (const sh of shells) sh.material = cloth;
    torso.scale.set(1.02, 1.22, .86); torso.position.y = .18; pack.scale.set(1.05, 1.25, 1.1); pack.position.y = .3;
    head.scale.setScalar(.66); head.position.y = .98; face.visible = false;
    visor.material = new THREE.MeshPhysicalMaterial({ color: '#d9a24a', metalness: 1, roughness: .08, envMap: ENV, envMapIntensity: 2, clearcoat: 1, clearcoatRoughness: .05 });
    for (const n of ['aN', 'aF']) { limbs[n].scale.set(.9, 1.3, .9); limbs[n].position.y = .55; }
    for (const n of ['lN', 'lF']) { limbs[n].scale.set(.95, 1.45, .95); limbs[n].position.y = -.45; }
    const glove = mat('#dedad3', { roughness: .8 }), boot = mat('#d6d2ca', { roughness: .85 });
    for (const n of ['aN', 'aF']) limbs[n].children[1].material = glove; for (const n of ['lN', 'lF']) limbs[n].children[1].material = boot;
    patch.material = mat('#b8322c', { roughness: .6 });
  }
  return { g, update(e, lt, sc) {
    const P = OR.astroPose(e.pose || 'float', lt); for (const n of ['aN', 'aF', 'lN', 'lF']) limbs[n].rotation.z = -P[n] * (n[0] === 'a' ? 1 : .9);
    limbs.aN.rotation.x = .15; limbs.aF.rotation.x = -.15;
    const m = e.mood || 'calm', big = m === 'shock' || m === 'scared', blink = m !== 'dead' && (lt % 3.7) < .12;
    eyes.forEach(ew => ew.scale.set(big ? 1.2 : 1, blink ? .1 : big ? 1.35 : 1, .5)); pupils.forEach(p => { p.visible = !blink && m !== 'dead'; p.scale.setScalar(big ? .75 : 1); });
    brows.forEach((b, i) => { const sx = i ? 1 : -1; b.position.y = .19 + (big ? .06 : m === 'happy' ? .03 : 0); b.rotation.z = m === 'scared' ? sx * .35 : m === 'shock' ? 0 : sx * -.08; });
    mouth.scale.set(m === 'shock' ? 1.3 : m === 'happy' ? 1.6 : 1, m === 'shock' ? 1.9 : m === 'happy' ? .7 : .45, 1);
    spot.intensity = (e.lamp ?? 1) * 25;
    const x = e.xray === true ? 1 : typeof e.xray === 'number' ? e.xray : e.xrayAt != null ? eo(seg(lt, e.xrayAt, e.xrayAt + .5)) * (e.xrayOut != null ? 1 - seg(lt, e.xrayOut, e.xrayOut + .4) : 1) : 0;
    xr.visible = x > .01; for (const b of Object.values(limbBones)) b.visible = x > .01;
    for (const p of suitParts) { p.material = x > .01 ? XMAT : S2; } XMAT.uniforms.o.value = x;
    if (x > .01) { const pulse = .5 + .5 * Math.sin(lt * 7), on = n => e.organ === n;
      boneM.opacity = x; lungs.forEach(l => { l.material.opacity = x * (on('lungs') ? .95 : .45); l.material.color.setRGB(on('lungs') ? 2.6 : 1.2, on('lungs') ? .9 : .5, on('lungs') ? 1 : .6); });
      heart.material.opacity = x; heart.material.color.setRGB(on('heart') ? 3 + pulse : 1.4, .3, .35); heart.scale.setScalar(1 + (on('heart') ? pulse * .25 : 0));
      brain.material.opacity = x * (on('brain') ? .9 : .35); brain.material.color.setRGB(on('brain') ? 2.6 : 1.2, on('brain') ? 1.2 : .7, 1.8);
      visor.visible = x < .5; face.visible = faceOn && x < .5; inner.visible = x < .5; }
    else { visor.visible = true; face.visible = faceOn; inner.visible = true; }
  } };
}
const XMAT = fresnel('#4FD1E8', 1.6, 1.6);
B.astronaut = (e) => { const REAL = ((S.look && S.look.style) || S.style || 'real') !== 'cartoon' && e.style !== 'cartoon' && e.model !== 'toy';
  const a = REAL && SUIT ? nasaSuit(e) : astronautModel(e);
  const pts = a.points ? () => a.points() : () => { const o = a.g, sc = o.scale.x, c0 = o.position.clone(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(o.quaternion);
    const top = c0.clone().addScaledVector(up, 1.3 * sc), head = c0.clone().addScaledVector(up, 1.0 * sc); return { head, top, center: c0, all: [top, head, c0.clone().addScaledVector(up, -1.3 * sc)], headR: .35 * sc }; }; return { obj: a.g, base: 2.6, points: pts, update(e, lt) { a.update(e, lt); } }; };
LEGACY.probe = (e) => { const g = new THREE.Group(), m = mat('#c9ccd4', { metalness: .6, roughness: .35 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.42, 32, 24), m); ball.position.y = .55; g.add(ball);
  const dish = new THREE.Mesh(new THREE.SphereGeometry(.35, 24, 12, 0, TAU, 0, Math.PI * .3), mat('#d9dce3', { side: THREE.DoubleSide, metalness: .4 })); dish.position.set(0, 1.75, 0); dish.rotation.x = Math.PI; g.add(dish);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(.9, .9, .12, 40), mat('#8a8f99', { metalness: .5 })); ring.position.y = .15; g.add(ring);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.06, .12, .8, 12), m); top.position.y = 1.3; g.add(top);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(.08, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 3, .8) })); glow.position.set(.3, .95, .3); g.add(glow);
  return { obj: g, base: 1.6, update(e, lt) { glow.visible = e.dead == null || lt < e.dead; const ck = e.cook ? clamp(lt / e.cook) : 0; m.emissive = new THREE.Color(ck * .9, ck * .25, 0); g.rotation.y = lt * .2; } };
};
LEGACY.rocket = (e) => { const g = new THREE.Group(), w = mat('#f2f4f8', { roughness: .4 }), r = mat('#e8442e', { roughness: .4 });
  const b = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, 2, 32), w); g.add(b); const n = new THREE.Mesh(new THREE.ConeGeometry(.35, .8, 32), r); n.position.y = 1.4; g.add(n);
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.05, .6, .5), r); f.position.set(Math.cos(i * TAU / 3) * .38, -.8, Math.sin(i * TAU / 3) * .38); f.rotation.y = -i * TAU / 3; g.add(f); }
  const fl = glowSprite('rgba(255,180,90,1)', 1.6); fl.position.y = -1.5; g.add(fl);
  g.rotation.z = -Math.PI / 2;   // 2D rocket points right
  return { obj: g, base: 3.6, update(e, lt) { fl.scale.setScalar(1.3 + .3 * Math.sin(lt * 40)); } };
};
LEGACY.airship = (e) => { const g = new THREE.Group(); const env = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), mat('#cfc8bb', { roughness: .7 })); env.scale.set(2.2, .8, .8); g.add(env);
  const gon = new THREE.Mesh(new THREE.BoxGeometry(1.1, .35, .45), mat('#3a4150')); gon.position.y = -.95; g.add(gon);
  for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 1.5) })); w.position.set(-.35 + i * .23, -.93, .24); g.add(w); }
  return { obj: g, base: 2.2, update(e, lt) { g.rotation.z = Math.sin(lt * .5) * .03; g.position.y += Math.sin(lt * .9) * .03; } };
};
// ground you stand on: a displaced, vertex-coloured terrain running to a hazy horizon
LEGACY.surface = (e) => { const G = e.cols || OR.GROUND[e.kind || 'venus'], g = new THREE.Group(), R = OR.rng(5);
  const geo = new THREE.PlaneGeometry(160, 160, 160, 160), pos = geo.attributes.position, col = [], c1 = new THREE.Color(G[3]), c2 = new THREE.Color(G[2]), c3 = new THREE.Color(G[5]);
  const n2 = (x, y) => Math.sin(x * .21) * Math.cos(y * .17) + .5 * Math.sin(x * .53 + 1.3) * Math.sin(y * .47) + .25 * Math.sin(x * 1.3 + y * 1.1);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), far = clamp((y + 10) / 80), h = n2(x, y) * (.6 + far * 4); pos.setZ(i, h); const c = c1.clone().lerp(h > .5 ? c2 : c3, clamp(Math.abs(h) / 2)); col.push(c.r, c.g, c.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: false })); const GY = wy(DH * .8); ground.rotation.x = -Math.PI / 2; ground.position.set(0, GY, -60); g.add(ground);
  if (e.rocks) for (let i = 0; i < 40; i++) { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(.15 + R() * .5, 0), new THREE.MeshStandardMaterial({ color: G[5], roughness: 1, flatShading: true })); r.position.set((R() - .5) * 26, GY + .1, -R() * 30 + 2); r.rotation.set(R() * 3, R() * 3, R() * 3); g.add(r); }
  if (e.volcano != null) { const v = new THREE.Mesh(new THREE.ConeGeometry(14, 9, 48, 1, true), new THREE.MeshStandardMaterial({ color: G[3], roughness: 1 })); v.position.set((e.volcano - .5) * 40, 0, -60); g.add(v);
    const lava = glowSprite('rgba(255,120,40,1)', 10); lava.position.set(v.position.x, 4.6, -60); g.add(lava); }
  g.userData.sky = [G[0], G[1]]; g.userData.fog = G[1];
  return { obj: g, ground: true, update() {} };
};
// falling through cloud decks: layers rush up past the camera, rain streaks, lightning
LEGACY.descent = (e) => { const g = new THREE.Group(), cols = e.cols || ['#e9b860', '#d49a48', '#f4d49a'], layers = [];
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshBasicMaterial({ map: cloudTex(cols, i + 3), transparent: true, depthWrite: false, opacity: (e.alpha ?? 1) * .9, color: new THREE.Color(cols[i % 3]).multiplyScalar(1.4) }));
    m.rotation.x = -Math.PI / 2 + .25; g.add(m); layers.push(m); }
  let rain = null; if (e.rain) { const p = [], R = OR.rng(3); for (let i = 0; i < 500; i++) { const x = (R() - .5) * 24, y = (R() - .5) * 40, z = (R() - .5) * 20; p.push(x, y, z, x - .1, y - .9, z); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: e.rain, transparent: true, opacity: .55 })); g.add(rain); }
  const flash = new THREE.AmbientLight('#fff8e0', 0); g.add(flash);
  g.userData.sky = e.sky || ['#3a1d08', '#c9822f']; g.userData.fog = (e.sky || [])[1] || '#c9822f';
  return { obj: g, ground: true, update(e, lt) { const v = (e.speed || 600) / 100;
      layers.forEach((m, i) => { const span = 54, y = ((i * span / layers.length + lt * v) % span) - span / 2; m.position.set(Math.sin(i * 2.1) * 6, y - 6, -8 - (i % 3) * 6); });
      if (rain) { rain.position.y = -((lt * 30) % 20) + 10; }
      const bolt = (e.bolts || []).find(b => lt >= b && lt < b + .35); flash.intensity = bolt != null ? 6 * (1 - (lt - bolt) / .35) : 0; } };
};


// a city street at golden hour (new, Dec 2026): two rows of towers along a street running to a low sun, long shadows toward the
// camera, lit windows, haze. `collapseAt` (s): a wall of wind topples the towers one after another, `wind` 1 = blowing to the
// right (east), -1 to the left; `sun` (0-1, height of the sun, .1 = golden hour); `lights` (0-1 windows lit); `seed`.
const facade = (seed, lit) => { const R = OR.rng(seed); const base = ctex(256, 512, (g, w, h) => { const tone = 150 + R() * 60, tint = R();
    g.fillStyle = `rgb(${tone + 10 * tint},${tone},${tone - 15 * tint})`; g.fillRect(0, 0, w, h);
    for (let y = 8; y < h - 8; y += 32) for (let x = 10; x < w - 10; x += 30) { g.fillStyle = R() < .5 ? '#2a3442' : '#3b4656'; g.fillRect(x, y, 20, 22); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, y, 20, 3); }
    g.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < h; y += 32) g.fillRect(0, y + 30, w, 2); });
  const em = ctex(256, 512, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const R2 = OR.rng(seed + 9);
    for (let y = 8; y < h - 8; y += 32) for (let x = 10; x < w - 10; x += 30) if (R2() < lit) { g.fillStyle = R2() < .7 ? '#ffb45a' : '#ffe7b8'; g.fillRect(x, y, 20, 22); } });
  return { base, em }; };
B.city = (e) => { const g = new THREE.Group(), R = OR.rng(e.seed || 7), GY = wy(DH * .8), lit = e.lights ?? .35;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#5a5550', roughness: .9 })); ground.rotation.x = -Math.PI / 2; ground.position.set(0, GY, -120); ground.receiveShadow = true; g.add(ground);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(9, 400), new THREE.MeshStandardMaterial({ color: '#232427', roughness: .55, metalness: .1 })); road.rotation.x = -Math.PI / 2; road.position.set(0, GY + .01, -120); road.receiveShadow = true; g.add(road);
  for (let z = 10; z > -300; z -= 6) { const d = new THREE.Mesh(new THREE.PlaneGeometry(.18, 2.4), new THREE.MeshBasicMaterial({ color: '#d8c79a' })); d.rotation.x = -Math.PI / 2; d.position.set(0, GY + .02, z); g.add(d); }
  const looks = [0, 1, 2, 3].map(i => facade((e.seed || 7) * 10 + i, lit)), towers = [];
  const mats = looks.map(l => new THREE.MeshStandardMaterial({ map: l.base, emissiveMap: l.em, emissive: new THREE.Color('#ffffff'), emissiveIntensity: .85, roughness: .6, metalness: .25 }));
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, .5, 0);
  for (const side of [-1, 1]) for (let z = 8; z > -260; z -= 7 + R() * 4) { const w = 4 + R() * 5, dpt = 4 + R() * 5, h = 4 + R() * R() * 22 * (z < -40 ? 1.4 : 1), x = side * (6.5 + w / 2 + R() * 2);
    const m = new THREE.Mesh(geo, mats[Math.floor(R() * mats.length)]); m.scale.set(w, h, dpt); m.position.set(x, GY, z); m.castShadow = m.receiveShadow = true; g.add(m);
    towers.push({ m, x, z, w, h, side, d: (R() * .5) }); }
  // the low sun at the end of the street, and its glow in the haze
  const sunY = GY + 2 + (e.sun ?? .1) * 40, sun = glowSprite('rgba(255,214,150,1)', 18, 1); sun.position.set(-4, sunY, -280); g.add(sun); const halo = glowSprite('rgba(255,150,70,1)', 120, .55); halo.position.set(-4, sunY, -290); g.add(halo);
  g.userData.sky = e.sky || ['#1b2a4a', '#f0a165']; g.userData.fog = e.fog || '#e7a072'; g.userData.fogNear = 30; g.userData.fogFar = 260;
  g.userData.key = { pos: [-12, 12 + (e.sun ?? .1) * 40, -90], col: '#ffc58e', I: 3.4, box: 45, far: 260 };
  return { obj: g, ground: true, update(e, lt) { const at = e.collapseAt; if (at == null) return; const dir = e.wind ?? 1;
    for (const T of towers) { const tt = at + T.d + (T.x * dir + 30) * .004, k = eo(seg(lt, tt, tt + .9)), a = k * k * Math.PI * .47 * -dir;
      // topple about the downwind bottom edge
      const ex = T.x + dir * T.w / 2; T.m.rotation.z = a; T.m.position.x = ex + (T.x - ex) * Math.cos(a); T.m.position.y = GY + (T.x - ex) * Math.sin(a); } } };
};

// ═════════ REALISTIC 3D (25 Dec 2026) ═════════
// Photoreal planets (own lighting: soft terminator, black night side, limb darkening, a warm sunset band, sun glint on oceans,
// a scattering atmosphere that glows on the sunlit limb and when the Sun is behind the planet, drifting cloud decks), real
// cratered 3D asteroids that tumble and burn, ground with noise terrain, distant ridges, fine rock detail, real boulders and a
// sky dome with the Sun and a hazy horizon, and spacecraft built from real silhouettes (Venera-style lander, aerobot, rocket
// with an exhaust plume). Scene "look3d": "classic" (or the same field on one element) brings back the Dec 17 builders.
// Everything heavy is baked once per shot on the CPU (noise into textures and geometry); the shaders stay cheap, because cloud
// runs render 3D on a software GPU.
const NZ = (() => { const P = new Uint8Array(512), R = OR.rng(1337), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  const hv = (x, y, z) => P[(P[(P[x & 255] + (y & 255)) & 511] + (z & 255)) & 511] / 255, L = (a, b, t) => a + (b - a) * t;
  const n3 = (x, y, z) => { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    return L(L(L(hv(xi, yi, zi), hv(xi + 1, yi, zi), u), L(hv(xi, yi + 1, zi), hv(xi + 1, yi + 1, zi), u), v), L(L(hv(xi, yi, zi + 1), hv(xi + 1, yi, zi + 1), u), L(hv(xi, yi + 1, zi + 1), hv(xi + 1, yi + 1, zi + 1), u), v), w); };
  const fbm = (x, y, z, o = 5) => { let a = .5, s = 0, f = 1; for (let i = 0; i < o; i++) { s += a * n3(x * f, y * f, z * f); f *= 2.03; a *= .5; x += 1.7; } return s / (1 - Math.pow(.5, o)); };   // 0..1
  const ridge = (x, y, z, o = 5) => { let a = .5, s = 0, f = 1; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(n3(x * f, y * f, z * f) * 2 - 1); s += a * n * n; f *= 2.07; a *= .5; } return s / (1 - Math.pow(.5, o)); };
  // periodic 2D value noise (tileable textures): lattice wraps every `per` cells
  const p2 = (x, y, per, sd) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), m = q => ((q % per) + per) % per;
    const h = (a, b) => hv(m(a), m(b), sd); return L(L(h(xi, yi), h(xi + 1, yi), u), L(h(xi, yi + 1), h(xi + 1, yi + 1), u), v); };
  const pfbm = (x, y, per, sd, o = 5) => { let a = .5, s = 0, f = 1; for (let i = 0; i < o; i++) { s += a * p2(x * f, y * f, per * f, sd + i * 7); f *= 2; a *= .5; } return s / (1 - Math.pow(.5, o)); };
  return { hv, n3, fbm, ridge, p2, pfbm }; })();
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const CLASSIC = e => (e && e.look3d === 'classic') || S.look3d === 'classic';
const VERT_W = 'varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }';
const SUN0 = new THREE.Vector3(-.6, .55, .45).normalize();

// ── planet textures: the drawn (or real) map, upsampled to 2048 with fine detail baked in on the sphere (no seam, no pole pinch)
const detailTex = (P, seed) => { const real = !!OR.mapKey(P), k = 'det|' + P.kind + '|' + seed + '|' + real; if (TEXC[k]) return TEXC[k];
  const src = planetTex(P, seed).image, w = 2048, h = 1024, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.drawImage(src, 0, 0, w, h);
  const st = P.style || '', amp = real ? .05 : st === 'bands' ? .09 : st === 'venus' ? .12 : st === 'cratered' ? .3 : .2, d = g.getImageData(0, 0, w, h), a = d.data, sd = (seed || 3) * 3.7;
  for (let j = 0; j < h; j++) { const th = (j + .5) / h * Math.PI, sy = Math.cos(th), sr = Math.sin(th);
    for (let i = 0; i < w; i++) { const ph = i / w * TAU, x = Math.cos(ph) * sr, z = Math.sin(ph) * sr;
      const n = st === 'bands' ? NZ.fbm(x * 2.5 + sd, sy * 34, z * 2.5, 4) : st === 'venus' ? NZ.fbm(x * 3 + sd, sy * 9, z * 3, 5) : NZ.fbm(x * 7 + sd, sy * 7, z * 7, 5);
      let m = 1 + amp * (n - .5) * 2.2; if (st === 'cratered') m *= .9 + .2 * NZ.fbm(x * 40, sy * 40, z * 40, 2);
      const o = (j * w + i) * 4; a[o] = Math.min(255, a[o] * m); a[o + 1] = Math.min(255, a[o + 1] * m); a[o + 2] = Math.min(255, a[o + 2] * m); } }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return TEXC[k] = t; };
// a cloud deck as an alpha texture: domain-warped noise (Earth: weather systems; Venus: long sheared streaks)
const cloudDeckTex = (kind, seed) => { const k = 'cld|' + kind + '|' + seed; if (TEXC[k]) return TEXC[k]; const w = 1024, h = 512, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), d = g.createImageData(w, h), a = d.data, ven = kind === 'venus', sd = seed * 5.3;
  for (let j = 0; j < h; j++) { const th = (j + .5) / h * Math.PI, sy = Math.cos(th), sr = Math.sin(th);
    for (let i = 0; i < w; i++) { const ph = i / w * TAU, x = Math.cos(ph) * sr, z = Math.sin(ph) * sr;
      let v; if (ven) { const q = NZ.fbm(x * 2 + sd, sy * 3, z * 2, 3); v = NZ.fbm(x * 2.2 + q * 1.5, sy * 16 + q * 3, z * 2.2, 5); v = sstep(.42, .78, v) * .75; }
      else { const q = NZ.fbm(x * 2 + sd, sy * 2, z * 2, 3), q2 = NZ.fbm(x * 2 + 5.2, sy * 2 + 1.3, z * 2, 3); v = NZ.fbm(x * 4 + q * 2.2, sy * 4 + q2 * 2.2, z * 4, 6); v = sstep(.5, .72, v) * (.75 + .25 * Math.abs(sy) ** .5); }
      const o = (j * w + i) * 4; a[o] = a[o + 1] = a[o + 2] = 255; a[o + 3] = v * 255; } }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = THREE.RepeatWrapping; return TEXC[k] = t; };
const planetMat = (map, o) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map }, L: { value: SUN0.clone() }, glint: { value: o.glint || 0 }, limbK: { value: o.limb ?? .42 }, sunI: { value: o.sunI ?? 1.35 }, amb: { value: o.amb ?? .018 }, band: { value: o.band ?? .3 }, time: { value: 0 }, shear: { value: o.shear || 0 } },
  vertexShader: VERT_W,
  fragmentShader: `uniform sampler2D map; uniform vec3 L; uniform float glint, limbK, sunI, amb, band, time, shear; varying vec2 vUv; varying vec3 vN, vW;
    void main(){ vec2 uv = vUv; uv.x += shear * time * (.5 + .5 * sin(uv.y * 47.)) * .004;   /* gas giants: neighbouring bands drift past each other */
      vec3 alb = texture2D(map, uv).rgb, N = normalize(vN), V = normalize(cameraPosition - vW); float nl = dot(N, L);
      float lam = max(nl, 0.), day = smoothstep(-.06, .22, nl), mu = max(dot(N, V), 0.), limb = mix(1. - limbK, 1., pow(mu, .45));
      vec3 col = alb * (lam * sunI + amb) * limb;
      col += alb * vec3(1., .42, .16) * exp(-pow((nl - .03) / .1, 2.)) * band;     /* the warm band along the terminator */
      if (glint > 0.) { float water = clamp((alb.b - max(alb.r, alb.g) * 1.04) * 9., 0., 1.); vec3 H = normalize(L + V);
        col += vec3(1., .9, .75) * (pow(max(dot(N, H), 0.), 260.) * 2.2 + pow(max(dot(N, H), 0.), 14.) * .06) * water * glint * day + vec3(.25, .45, .8) * water * .015 * day; }
      gl_FragColor = vec4(col, 1.); }` });
const cloudMat = (alpha, o) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
  uniforms: { amap: { value: alpha }, L: { value: SUN0.clone() }, tint: { value: new THREE.Color(o.tint || '#ffffff') }, op: { value: o.op ?? .9 }, sunI: { value: o.sunI ?? 1.45 } },
  vertexShader: VERT_W,
  fragmentShader: `uniform sampler2D amap; uniform vec3 L, tint; uniform float op, sunI; varying vec2 vUv; varying vec3 vN, vW;
    void main(){ float a = texture2D(amap, vUv).a * op; vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float nl = dot(N, L), mu = max(dot(N, V), 0.);
      float lam = max(nl * .9 + .1, 0.); vec3 col = tint * (lam * sunI + .012) + vec3(1., .5, .2) * exp(-pow((nl - .02) / .09, 2.)) * .35;
      gl_FragColor = vec4(col, a * (.35 + .65 * smoothstep(0., .35, mu))); }` });
// atmosphere: an outer halo past the limb + a thin haze over the disc, brightest where sunlight grazes it, orange at the
// terminator, and blazing when the camera looks toward the Sun through it (forward scattering: the "eclipse ring")
const skyShell = (color, back, s = 1) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: back ? THREE.BackSide : THREE.FrontSide,
  uniforms: { c: { value: new THREE.Color(color) }, L: { value: SUN0.clone() }, s: { value: s } },
  vertexShader: VERT_W,
  fragmentShader: `uniform vec3 c, L; uniform float s; varying vec3 vN, vW;
    void main(){ vec3 N = normalize(vN), V = normalize(cameraPosition - vW); float mu = dot(N, V), nl = dot(N, L);
      float f = ${back ? 'pow(clamp(1. + mu * 1.3, 0., 1.), 3.)' : 'pow(1. - max(mu, 0.), 3.)'};
      float day = clamp(nl * .85 + .4, 0., 1.), fwd = pow(clamp(dot(-V, L), 0., 1.), 8.) * 1.6;
      vec3 col = mix(vec3(1., .45, .18), c, smoothstep(-.15, .35, nl)) * 1.25 + vec3(1., .85, .6) * fwd * .5;
      float I = f * (day * day + fwd) * s; gl_FragColor = vec4(col * I, I); }` });
B.planet = (e) => { if (CLASSIC(e)) return LEGACY.planet(e);
  const P = Object.assign({}, OR.PRESET[e.kind || 'venus'] || OR.PRESET.venus, e), R = radiusFix(e.r ?? 100), g = new THREE.Group(), st = P.style || '', earth = P.kind === 'earth' || st === 'earth', seed = P.seed || 3, air = !!P.atmo && st !== 'cratered' && e.atmo !== false;   // airless worlds (Moon, Mercury, Io) get no glowing atmosphere
  const mats = [], m = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), planetMat(detailTex(P, seed), { glint: earth ? (e.glint ?? 1) : 0, shear: st === 'bands' ? 1 : 0, limb: st === 'bands' || st === 'venus' ? .55 : .35, band: air ? .13 : 0 }));
  m.rotation.z = .12; g.add(m); mats.push(m.material); let clouds = null, cl2 = null;
  const realC = earth && OR.MAPIMG.earth_clouds && OR.MAPIMG.earth_clouds.naturalWidth;
  if (e.clouds !== false && (earth || st === 'venus')) { let ct;
    if (realC) { ct = new THREE.Texture(OR.MAPIMG.earth_clouds); ct.needsUpdate = true; ct.wrapS = THREE.RepeatWrapping; ct.format = THREE.RGBAFormat;
      clouds = new THREE.Mesh(new THREE.SphereGeometry(R * 1.008, 128, 96), new THREE.MeshBasicMaterial({ color: '#fff', alphaMap: ct, transparent: true, depthWrite: false })); clouds.material.color = new THREE.Color(1, 1, 1); }
    else { clouds = new THREE.Mesh(new THREE.SphereGeometry(R * (st === 'venus' ? 1.004 : 1.008), 128, 96), cloudMat(cloudDeckTex(st === 'venus' ? 'venus' : 'earth', seed), { tint: st === 'venus' ? '#fff3d6' : '#ffffff', op: st === 'venus' ? .55 : .92 })); mats.push(clouds.material); }
    clouds.rotation.z = .12; g.add(clouds);
    if (realC) { clouds.visible = false; cl2 = new THREE.Mesh(clouds.geometry, cloudMat(ct, { op: .9 })); cl2.material.uniforms.amap.value = ct; cl2.material.fragmentShader = cl2.material.fragmentShader.replace('texture2D(amap, vUv).a', 'texture2D(amap, vUv).r'); cl2.rotation.z = .12; g.add(cl2); mats.push(cl2.material); } }
  const halo = new THREE.Mesh(new THREE.SphereGeometry(R * (air ? 1.07 : 1.02), 96, 64), skyShell(P.atmo || '#8899aa', true, air ? (e.rimGlow ?? 1.1) : .0)); g.add(halo); mats.push(halo.material);
  const haze = new THREE.Mesh(new THREE.SphereGeometry(R * 1.003, 96, 64), skyShell(P.atmo || '#8899aa', false, air ? (e.rimGlow ?? 1.1) * .9 : .0)); g.add(haze); mats.push(haze.material);
  if (P.rings) { const rt = ctex(1024, 8, (c, w, h) => { const Rr = OR.rng(seed); for (let i = 0; i < w; i++) { const u = i / w, gap = (u > .62 && u < .66) ? .08 : 1, n = .55 + .45 * NZ.fbm(u * 60, 0, seed, 4);
      const b = .82 + .18 * Math.sin(u * 37) * n; c.fillStyle = `rgba(${226 * b},${206 * b},${170 * b},${(.2 + .7 * n) * gap * (u > .06 ? 1 : u / .06)})`; c.fillRect(i, 0, 1, h); } });
    const rg = new THREE.RingGeometry(R * 1.3, R * 2.35, 256, 1), pos = rg.attributes.position, uv = rg.attributes.uv; for (let i = 0; i < pos.count; i++) { const d = Math.hypot(pos.getX(i), pos.getY(i)); uv.setXY(i, (d - R * 1.3) / (R * 1.05), .5); }
    const ring = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: rt, transparent: true, side: THREE.DoubleSide, roughness: .9, depthWrite: false })); ring.rotation.x = -Math.PI / 2 + .32; ring.rotation.y = -.35; g.add(ring); }
  const AX = OR.axis && OR.axis.spec(e), ax = AX ? axis3d(g, R, [m, clouds, cl2], AX) : null;
  return { obj: g, R, setL(v) { for (const q of mats) q.uniforms.L.value.copy(v); },
    update(e, lt) { m.rotation.y = (e.spin ?? .02) * lt * TAU + (e.seed || 0); m.material.uniforms.time.value = lt;
      const cr = m.rotation.y * (st === 'venus' ? 1.6 : 1.15) + .3; if (clouds) clouds.rotation.y = cr; if (cl2) cl2.rotation.y = cr; if (ax) ax(lt); }, axis: ax };
};
// (auto-upgrade 2027-01-02) TILTED AXIS in 3D (planet `axis`, see engine.js axisSpec): the globe and its clouds spin about a
// tilted axis (+ = north pole leans right), a glowing rod comes out of both poles,
// and a dashed upright line + an arc with the angle label sweep in beside the north pole: drawn in 2D by engine.js after the
// lens pass from the projected poles (3D meshes there got smeared into ghost copies by the light-ray pass). Cheap.
const axis3d = (g, R, meshes, A) => { const tg = new THREE.Group(); g.add(tg); for (const q of meshes) if (q) { g.remove(q); q.rotation.z = 0; tg.add(q); }
  const c0 = new THREE.Vector3(), pN = new THREE.Vector3(), pU = new THREE.Vector3(), pE = new THREE.Vector3();
  const f = (lt) => { f.ang = OR.axis.angle(A, lt); f.lt = lt; tg.rotation.z = -f.ang; };
  // after the camera is placed: project the centre, the north pole and the upright direction, and queue the 2D overlay
  f.report = (cam) => { g.updateMatrixWorld(true); const P = v => { const q = v.clone().project(cam); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H, q.z]; };
    g.getWorldPosition(c0); tg.localToWorld(pN.set(0, R, 0)); g.localToWorld(pU.set(0, R, 0)); const [cx, cy, cz] = P(c0), [nx, ny] = P(pN), [ux, uy] = P(pU);
    const cr = cam.matrixWorld.elements, rgt = new THREE.Vector3(cr[0], cr[1], cr[2]).normalize(); pE.copy(c0).addScaledVector(rgt, R); const [ex, ey] = P(pE);
    if (!(cz < 1 && cz > -1)) return; const r = Math.hypot(ex - cx, ey - cy);
    OR.axis.Q.push({ m: new DOMMatrix(), x: cx, y: cy, r, A, t: f.lt, ang: Math.atan2(nx - cx, -(ny - cy)), ref: Math.atan2(ux - cx, -(uy - cy)) }); };
  return f; };


// ── asteroid: a cratered, lumpy rock (noise + real crater bowls with raised rims baked into the mesh), tumbling, lit by the
// shot's Sun; `burn`/`burnAt` heat its leading face white-orange and stream a plasma trail behind it along `dir`
const ASTG = {};
const asteroidGeo = (seed) => { if (ASTG[seed]) return ASTG[seed]; const geo = new THREE.IcosahedronGeometry(1, 6), pos = geo.attributes.position, R = OR.rng(seed * 13 + 1), cols = [];
  const cr = []; for (let i = 0; i < 26; i++) { const u = R() * 2 - 1, t = R() * TAU, s = Math.sqrt(1 - u * u); cr.push([Math.cos(t) * s, u, Math.sin(t) * s, .06 + .3 * R() * R(), .4 + .6 * R()]); }
  const v = new THREE.Vector3(), sd = seed * 2.1;
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).normalize(); let r = 1 + .28 * (NZ.fbm(v.x * 1.3 + sd, v.y * 1.3, v.z * 1.3, 3) - .5) * 2 + .06 * (NZ.fbm(v.x * 6, v.y * 6 + sd, v.z * 6, 4) - .5) * 2, shade = 0;
    for (const [cx, cy, cz, rad, dep] of cr) { const d = Math.acos(clamp(v.x * cx + v.y * cy + v.z * cz, -1, 1)) / rad; if (d < 1.35) { const bowl = d < 1 ? -(1 - d * d) * .55 : 0, rim = Math.exp(-Math.pow((d - 1) / .18, 2)) * .22; r += (bowl + rim) * rad * dep * .7; shade += (d < 1 ? -.25 * (1 - d) : .18 * rim / .22) * dep; } }
    v.multiplyScalar(r); v.x *= 1.18; v.z *= .86; pos.setXYZ(i, v.x, v.y, v.z);
    const n = NZ.fbm(v.x * 3 + 9, v.y * 3, v.z * 3, 3), b = clamp(.42 + .3 * (n - .5) + shade * .5, .12, .9); cols.push(b * 1.05, b, b * .93); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals(); return ASTG[seed] = geo; };
// (auto-upgrade 2026-12-30) the 25 Dec mesh above was a non-indexed icosahedron of detail 6 (~980 faces), so its normals came
// out per face and close-ups read as a faceted low-poly rock (Quadrantid Short, 30 Dec, 0:06-0:12). asteroidGeoHD keeps the same
// shape (same noise, same big craters, same seed) on ~34k faces, adds a field of small craters and fine grit, and averages the
// normals over each shared corner, so the rock shades smoothly. `"mesh": "low"` (element) or `"asteroidMesh": "low"` (scene)
// brings back the old mesh.
const ASTH = {};
const asteroidGeoHD = (seed) => { if (ASTH[seed]) return ASTH[seed]; const geo = new THREE.IcosahedronGeometry(1, 40), pos = geo.attributes.position, R = OR.rng(seed * 13 + 1), cols = new Float32Array(pos.count * 3);
  const cr = []; for (let i = 0; i < 26; i++) { const u = R() * 2 - 1, t = R() * TAU, s = Math.sqrt(1 - u * u); cr.push([Math.cos(t) * s, u, Math.sin(t) * s, .06 + .3 * R() * R(), .4 + .6 * R()]); }
  const R2 = OR.rng(seed * 31 + 7); for (let i = 0; i < 60; i++) { const u = R2() * 2 - 1, t = R2() * TAU, s = Math.sqrt(1 - u * u); cr.push([Math.cos(t) * s, u, Math.sin(t) * s, .035 + .085 * R2() * R2(), .5 + .5 * R2()]); }
  const v = new THREE.Vector3(), sd = seed * 2.1, cache = new Map(), keyOf = (x, y, z) => Math.round(x * 2e4) + ',' + Math.round(y * 2e4) + ',' + Math.round(z * 2e4), keys = new Array(pos.count);
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).normalize(); const k = keyOf(v.x, v.y, v.z); keys[i] = k; let c = cache.get(k);
    if (!c) { let r = 1 + .28 * (NZ.fbm(v.x * 1.3 + sd, v.y * 1.3, v.z * 1.3, 3) - .5) * 2 + .06 * (NZ.fbm(v.x * 6, v.y * 6 + sd, v.z * 6, 4) - .5) * 2 + .03 * (NZ.fbm(v.x * 22 + sd, v.y * 22, v.z * 22, 3) - .5) * 2, shade = 0;
      for (const [cx, cy, cz, rad, dep] of cr) { const dt = v.x * cx + v.y * cy + v.z * cz; if (dt < Math.cos(Math.min(rad * 1.35, 3.1))) continue; const d = Math.acos(clamp(dt, -1, 1)) / rad; if (d < 1.35) { const bowl = d < 1 ? -(1 - d * d) * .55 : 0, rim = Math.exp(-Math.pow((d - 1) / .18, 2)) * .22; r += (bowl + rim) * rad * dep * .7; shade += (d < 1 ? -.25 * (1 - d) : .18 * rim / .22) * dep; } }
      const x = v.x * r * 1.18, y = v.y * r, z = v.z * r * .86, n = NZ.fbm(x * 3 + 9, y * 3, z * 3, 3), b = clamp(.42 + .3 * (n - .5) + shade * .5, .12, .9);
      c = [x, y, z, b, new THREE.Vector3()]; cache.set(k, c); }
    pos.setXYZ(i, c[0], c[1], c[2]); cols[i * 3] = c[3] * 1.05; cols[i * 3 + 1] = c[3]; cols[i * 3 + 2] = c[3] * .93; }
  // smooth normals: area-weighted face normals summed per shared corner (the geometry stays non-indexed, so its UVs keep working)
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c3 = new THREE.Vector3(), fn = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) { a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c3.fromBufferAttribute(pos, i + 2); fn.crossVectors(b.sub(a), c3.sub(a));
    for (let j = 0; j < 3; j++) cache.get(keys[i + j])[4].add(fn); }
  const nr = new Float32Array(pos.count * 3); for (let i = 0; i < pos.count; i++) { const q = cache.get(keys[i])[4]; const L = q.length() || 1; nr[i * 3] = q.x / L; nr[i * 3 + 1] = q.y / L; nr[i * 3 + 2] = q.z / L; }
  geo.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); return ASTH[seed] = geo; };
const rockTex = (() => { let t = null; return () => t || (t = (() => { const w = 512, cv = document.createElement('canvas'); cv.width = cv.height = w; const g = cv.getContext('2d'), d = g.createImageData(w, w), a = d.data;
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const n = NZ.pfbm(i / w * 8, j / w * 8, 8, 3, 5) * .7 + NZ.pfbm(i / w * 64, j / w * 64, 64, 9, 3) * .3, o = (j * w + i) * 4, v = 120 + 135 * n; a[o] = a[o + 1] = a[o + 2] = v; a[o + 3] = 255; }
  g.putImageData(d, 0, 0); const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.anisotropy = 8; return tx; })()); })();
B.asteroid = (e) => { const R = radiusFix(e.r ?? 100), g = new THREE.Group(), seed = e.seed || 3;
  const heat = { value: 0 }, dirW = { value: new THREE.Vector3(1, 0, 0) };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, color: '#8f857a', roughness: .96, metalness: 0, bumpMap: rockTex(), bumpScale: 2.2, envMapIntensity: .25 });
  m.onBeforeCompile = sh => { sh.uniforms.heat = heat; sh.uniforms.dirW = dirW;
    sh.fragmentShader = 'uniform float heat; uniform vec3 dirW;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 nw = normalize((vec4(normal, 0.) * viewMatrix).xyz); float lead = pow(max(dot(nw, dirW), 0.), 1.6); totalEmissiveRadiance += mix(vec3(1., .3, .06), vec3(1., .85, .55), lead) * heat * (lead * 4. + .25); }`); };
  const lowMesh = e.mesh === 'low' || S.asteroidMesh === 'low' || CLASSIC(e), rock = new THREE.Mesh(lowMesh ? asteroidGeo(seed) : asteroidGeoHD(seed), m); rock.scale.setScalar(R * .9); rock.castShadow = true; g.add(rock);
  // plasma: a bow-shock shell squashed against the leading face, and a trail of glowing puffs + sparks streaming back
  const bow = new THREE.Mesh(new THREE.SphereGeometry(R * 1.35, 48, 32), fresnel('#ffb070', 1.4, 1.2)); g.add(bow);
  const trail = []; for (let i = 0; i < 40; i++) { const s = glowSprite(i < 8 ? 'rgba(255,236,200,1)' : 'rgba(255,140,60,1)', 1, 1); s.material.opacity = 0; g.add(s); trail.push(s); }
  const core = glowSprite('rgba(255,240,210,1)', R * 5, 1); core.material.opacity = 0; g.add(core);
  return { obj: g, R, points() { g.updateMatrixWorld(true); const c = g.getWorldPosition(new THREE.Vector3()); return { head: c, top: c, center: c, all: [c], headR: R }; },
    update(e, lt) { const bu = e.burnAt != null ? eo(seg(lt, e.burnAt, e.burnAt + (e.burnT ?? 1.2))) * (e.burn ?? 1) : (e.burn || 0), dir = e.dir ?? .6, dx = Math.cos(dir), dy = -Math.sin(dir);
      g.rotation.set(0, 0, 0); rock.rotation.set(.4 + lt * (e.spin ?? .15) * .7, (e.rot || 0) + lt * (e.spin ?? .15), .2 + lt * (e.spin ?? .15) * .35);
      heat.value = bu * 1.4; dirW.value.set(dx, dy, .25).normalize();
      bow.visible = bu > .02; bow.material.uniforms.s.value = 1.4 * bu; bow.scale.set(1, 1, 1); bow.position.set(dx * R * .35, dy * R * .35, 0);
      const Lt = R * (3 + 10 * bu); trail.forEach((s, i) => { const u = i / trail.length, j = Math.sin(i * 1.7 + lt * 9) * R * .12 * u, d = u * Lt + (i >= 30 ? ((lt * 2.3 + i * .37) % 1) * Lt * .4 : 0);
        s.position.set(-dx * d - dy * j, -dy * d + dx * j, -.05); const sz = i >= 30 ? R * .12 * (1 - u) : R * (2.3 - 1.3 * u) * (1 + .08 * Math.sin(lt * 20 + i)); s.scale.set(sz, sz, 1); s.material.opacity = bu * (i >= 30 ? .9 : .32 * (1 - u * .85)); });
      core.material.opacity = .85 * bu; core.position.set(dx * R * .5, dy * R * .5, .1); g.userData.glow = bu; } };
};

// ── ground: a noise terrain (gentle near the camera, ridged mountains far off), fine rock grain from a tiled bump texture,
// real boulders sitting in the ground, a sky dome with the Sun and a glowing horizon, and exponential haze
const groundTex = (G, seed) => { const k = 'gnd|' + G.join() + seed; if (TEXC[k]) return TEXC[k]; const w = 1024, cv = document.createElement('canvas'), cb = document.createElement('canvas'); cv.width = cv.height = cb.width = cb.height = w;
  const ga = cv.getContext('2d'), gb = cb.getContext('2d'), da = ga.createImageData(w, w), db = gb.createImageData(w, w), a = da.data, b = db.data, R = OR.rng(seed);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const u = i / w, v = j / w;
    const big = NZ.pfbm(u * 4, v * 4, 4, seed, 4), mid = NZ.pfbm(u * 16, v * 16, 16, seed + 3, 4), fine = NZ.pfbm(u * 96, v * 96, 96, seed + 5, 2);
    const plates = Math.abs(NZ.pfbm(u * 6, v * 6, 6, seed + 11, 3) - .5) < .018 ? -.35 : 0;   // thin cracks between slabs
    const h = clamp(.5 * big + .32 * mid + .18 * fine + plates), o = (j * w + i) * 4, alb = 150 + 105 * clamp(.55 + (big - .5) * .9 + (fine - .5) * .5 + plates * .6);
    a[o] = alb; a[o + 1] = alb * .985; a[o + 2] = alb * .96; a[o + 3] = 255; b[o] = b[o + 1] = b[o + 2] = h * 255; b[o + 3] = 255; }
  for (let i = 0; i < 2600; i++) { const x = R() * w, y = R() * w, r = .8 + R() * R() * 4; ga.fillStyle = R() < .5 ? 'rgba(40,30,25,.5)' : 'rgba(255,245,230,.35)'; ga.beginPath(); ga.arc(x, y, r, 0, TAU); ga.fill(); }
  ga.putImageData(da, 0, 0); gb.putImageData(db, 0, 0);
  for (let i = 0; i < 2600; i++) { const x = R() * w, y = R() * w, r = .8 + R() * R() * 4; ga.fillStyle = R() < .5 ? 'rgba(40,30,25,.45)' : 'rgba(255,245,230,.3)'; ga.beginPath(); ga.arc(x, y, r, 0, TAU); ga.fill(); gb.fillStyle = 'rgba(255,255,255,.6)'; gb.beginPath(); gb.arc(x, y, r, 0, TAU); gb.fill(); }
  const mk = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t; };
  return TEXC[k] = { map: mk(cv, true), bump: mk(cb, false) }; };
const skyDome = (top, hor, sunCol, disc, air = 1) => new THREE.Mesh(new THREE.SphereGeometry(330, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color(top) }, hor: { value: new THREE.Color(hor) }, sc: { value: new THREE.Color(sunCol) }, L: { value: SUN0.clone() }, disc: { value: disc }, air: { value: air } },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform vec3 top, hor, sc, L; uniform float disc, air; varying vec3 vW;
    void main(){ vec3 d = normalize(vW - cameraPosition); float h = d.y, s = max(dot(d, L), 0.);
      vec3 col = mix(hor, top, pow(clamp(h * 1.6, 0., 1.), .6)); col = mix(col, hor * .55, smoothstep(0., -.08, h));
      col += hor * exp(-abs(h) * 14.) * .35;                                        /* the bright band of haze along the horizon */
      col += sc * (pow(s, 2600.) * 40. * disc + (pow(s, 90.) * 1.1 * disc + pow(s, 8.) * .3 + pow(s, 2.) * .08) * air);   /* Sun disc, its glare and the wide Mie glow (no glow without air: the Moon's sky stays black) */
      gl_FragColor = vec4(col, 1.); }` }));
const SKYLOOK = { venus: { top: '#4a1c06', hor: '#c26a26', sun: '#ffb466', disc: 0, haze: .016 }, mars: { top: '#5e3a2a', hor: '#c08868', sun: '#dfe8ff', disc: .55, haze: .011 },
  moon: { top: '#000000', hor: '#020204', sun: '#ffffff', disc: 1, haze: .0004, air: 0 }, earth: { top: '#3d6fb8', hor: '#cfe0f2', sun: '#fff2d8', disc: 1, haze: .007 } };
// (auto-upgrade 2026-12-31) ground grain without shimmer: three.js bumps a surface by differencing the bump texture one screen
// pixel apart, so where the tiled grain (70 repeats) is smaller than a pixel, on far slopes and the mountains, that difference
// turns into bright crinkly "worm" lines that read as a wireframe mesh (Proxima c Short, 31 Dec, 0:00-0:30, the hook frame).
// grainAA fades the grain out where one pixel covers more than ~1.5 texels (it would average away in a real photo anyway) and
// keeps it at full strength near the camera. `"grain": "classic"` (surface element) or `"groundGrain": "classic"` (scene)
// brings back the old shading.
// Where the fine grain fades, the same texture at 1/8 scale (coarse lumps and slab cracks, still bigger than a pixel) takes
// over, faded the same way, so the middle distance keeps its texture instead of turning to smooth clay.
const GRAIN_FN = `vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv ), dSTdy = dFdy( vBumpMapUv );
		float tpp = max( length( dSTdx ), length( dSTdy ) ) * 1024., gAA = 1. - smoothstep( .8, 2.6, tpp ), cAA = ( 1. - gAA ) * ( 1. - smoothstep( 6.4, 20.8, tpp ) ) * 3.;
		vec2 d = vec2( 0. );
		if ( gAA > 0. ) { float h = textureGrad( bumpMap, vBumpMapUv, dSTdx, dSTdy ).x; d += bumpScale * gAA * vec2( textureGrad( bumpMap, vBumpMapUv + dSTdx, dSTdx, dSTdy ).x - h, textureGrad( bumpMap, vBumpMapUv + dSTdy, dSTdx, dSTdy ).x - h ); }
		if ( cAA > 0. ) { vec2 cuv = vBumpMapUv * .125, gx = dSTdx * .7071, gy = dSTdy * .7071; float h = textureGrad( bumpMap, cuv, gx, gy ).x; d += bumpScale * cAA * vec2( textureGrad( bumpMap, cuv + dSTdx * .125, gx, gy ).x - h, textureGrad( bumpMap, cuv + dSTdy * .125, gx, gy ).x - h ); }
		return d;
	}`;
const grainAA = (m) => { m.onBeforeCompile = sh => { const ch = THREE.ShaderChunk.bumpmap_pars_fragment, a = ch.indexOf('vec2 dHdxy_fwd()'), b = ch.indexOf('vec3 perturbNormalArb');
    if (a < 0 || b < 0) return; sh.fragmentShader = sh.fragmentShader.replace('#include <bumpmap_pars_fragment>', ch.slice(0, a) + GRAIN_FN + '\n\t' + ch.slice(b)); };
  m.customProgramCacheKey = () => 'grainAA'; return m; };
B.surface = (e) => { if (CLASSIC(e)) return LEGACY.surface(e);
  const kind = e.kind || 'venus', G = e.cols || OR.GROUND[kind] || OR.GROUND.venus, g = new THREE.Group(), R = OR.rng(e.seed || 5), GY = wy(DH * .8), sd = (e.seed || 5) * 1.3;
  const H = (x, z) => { const far = sstep(-15, -95, z), mtn = sstep(-55, -120, z);
    return (NZ.fbm(x * .06 + sd, 0, z * .06, 4) - .5) * (1.2 + far * 6) + (NZ.fbm(x * .5, 3, z * .5, 3) - .5) * .35 * (1 - far) + NZ.ridge(x * .022 + 7, 1, z * .022, 5) * mtn * (e.mountains ?? 16) - .2; };
  const geo = new THREE.PlaneGeometry(320, 320, 220, 220); geo.rotateX(-Math.PI / 2); const pos = geo.attributes.position, col = [], c1 = new THREE.Color(G[3]), c2 = new THREE.Color(G[2]), c3 = new THREE.Color(G[5]), cc = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i) - 100; pos.setZ(i, z); const h = H(x, z); pos.setY(i, h);
    const n = NZ.fbm(x * .12, 5, z * .12, 3); cc.copy(c1).lerp(c2, sstep(.45, .75, n) * .6).lerp(c3, sstep(.5, .25, n) * .55); col.push(cc.r, cc.g, cc.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const T = groundTex(G, (e.seed || 5)); T.map.repeat.set(70, 70); T.bump.repeat.set(70, 70);
  const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: T.map, bumpMap: T.bump, bumpScale: 3.5, roughness: .97, metalness: 0, envMapIntensity: .3 }));
  if (e.grain !== 'classic' && S.groundGrain !== 'classic') grainAA(ground.material);
  ground.position.y = GY; ground.receiveShadow = true; g.add(ground);
  // boulders: a few noise-shaped rock meshes, instanced, half-buried, many small and a few big (a power law, like real fields)
  if (e.rocks !== false) { const shapes = [0, 1, 2, 3].map(k => { const gg = new THREE.IcosahedronGeometry(1, 3), p = gg.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const r = 1 + .35 * (NZ.fbm(v.x * 1.6 + k * 3, v.y * 1.6, v.z * 1.6, 4) - .5) * 2; v.multiplyScalar(r); v.y *= .62 + .1 * k; if (v.y < -.25) v.y = -.25 + (v.y + .25) * .3; p.setXYZ(i, v.x, v.y, v.z); }
      gg.computeVertexNormals(); return gg; });
    const rm = new THREE.MeshStandardMaterial({ color: new THREE.Color(G[4]).lerp(new THREE.Color('#6b6560'), .35), map: rockTex(), bumpMap: rockTex(), bumpScale: 2.5, roughness: .93, envMapIntensity: .3 });
    const N = e.rocks === true || e.rocks == null ? 70 : e.rocks, M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
    shapes.forEach((gg, k) => { const im = new THREE.InstancedMesh(gg, rm, Math.ceil(N / 4)); im.castShadow = im.receiveShadow = true;
      for (let i = 0; i < im.count; i++) { const z = 6 - Math.pow(R(), 1.6) * 60, x = (R() - .5) * (14 + (6 - z) * 1.1), s = (.12 + 1.1 * Math.pow(R(), 3.2)) * (1 + (6 - z) * .02);
        eu.set((R() - .5) * .4, R() * TAU, (R() - .5) * .4); q.setFromEuler(eu); sc.set(s * (1 + R() * .5), s, s * (1 + R() * .4)); ps.set(x, GY + H(x, z) - s * .12, z); M4.compose(ps, q, sc); im.setMatrixAt(i, M4); }
      g.add(im); }); }
  if (e.volcano != null) { const vg = new THREE.ConeGeometry(16, 10, 96, 12, true), vp = vg.attributes.position; for (let i = 0; i < vp.count; i++) { const x = vp.getX(i), y = vp.getY(i), z = vp.getZ(i), n = NZ.fbm(x * .2, y * .2, z * .2, 4); vp.setXYZ(i, x * (1 + (n - .5) * .3), y, z * (1 + (n - .5) * .3)); } vg.computeVertexNormals();
    const v = new THREE.Mesh(vg, new THREE.MeshStandardMaterial({ color: G[3], roughness: 1, map: T.map })); v.position.set((e.volcano - .5) * 50, GY + 5 + H((e.volcano - .5) * 50, -75), -75); g.add(v);
    const lava = glowSprite('rgba(255,120,40,1)', 12); lava.position.set(v.position.x, v.position.y + 5, -75); g.add(lava); }
  const sk = Object.assign({}, SKYLOOK[kind] || { top: G[0], hor: G[1], sun: '#ffe2b8', disc: .4, haze: .013 }, e.sky ? { top: e.sky[0], hor: e.sky[1] } : {});
  g.userData.sky = [sk.top, sk.hor]; g.userData.fog = sk.hor; g.userData.fogExp = e.haze ?? sk.haze; g.userData.dome = sk;
  // the Sun low and behind the scene (backlight: rim-lit rocks, long shadows toward the lens), unless the scene sets `sun`
  const sa = e.sunAz ?? -.55, sh = e.sun ?? .16; g.userData.key = { pos: [Math.sin(sa) * 40, 4 + sh * 60, -Math.cos(sa) * 40], col: sk.sun, I: kind === 'moon' ? 4.2 : kind === 'venus' ? 2.2 : 3.2, box: 16, far: 120, fill: kind === 'moon' ? .08 : .55 };
  return { obj: g, ground: true, update() {} };
};

// ── spacecraft: shared worn-metal / paint materials (a baked grime + scratch texture as roughness and bump)
const grime = (() => { let t = null; return () => t || (t = (() => { const w = 512, cv = document.createElement('canvas'); cv.width = cv.height = w; const g = cv.getContext('2d'), d = g.createImageData(w, w), a = d.data, R = OR.rng(77);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const n = NZ.pfbm(i / w * 6, j / w * 6, 6, 21, 5), o = (j * w + i) * 4, v = 150 + 90 * n; a[o] = a[o + 1] = a[o + 2] = v; a[o + 3] = 255; }
  g.putImageData(d, 0, 0); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; for (let i = 0; i < 160; i++) { const x = R() * w, y = R() * w, a2 = R() * TAU, l = 6 + R() * 40; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a2) * l, y + Math.sin(a2) * l); g.stroke(); }
  const tx = new THREE.CanvasTexture(cv); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; return tx; })()); })();
const paint = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .5, metalness: .15, roughnessMap: grime(), bumpMap: grime(), bumpScale: .4, envMapIntensity: .8, ...o });
const panelTex = (base, lines, n = 8, m = 4) => ctex(512, 512, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.strokeStyle = lines; g.lineWidth = 2; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * w / n, 0); g.lineTo(i * w / n, h); g.stroke(); } for (let j = 0; j <= m; j++) { g.beginPath(); g.moveTo(0, j * h / m); g.lineTo(w, j * h / m); g.stroke(); }
  g.fillStyle = lines; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (const [px, py] of [[.12, .12], [.88, .12], [.12, .88], [.88, .88]]) { g.beginPath(); g.arc((i + px) * w / n, (j + py) * h / m, 1.6, 0, TAU); g.fill(); } });
const lathe = (pts, seg = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
// Venera-style lander: a crushable landing ring on struts, the white pressure sphere with camera ports, the round drag-brake
// disc, and the helical antenna on top (Venera 9-14 silhouette)
B.probe = (e) => { if (CLASSIC(e)) return LEGACY.probe(e);
  const g = new THREE.Group(), white = paint('#e4e2dc', { map: panelTex('#e8e6e0', 'rgba(60,60,60,.45)', 12, 6) }), metal = paint('#a9adb3', { metalness: .75, roughness: .38 }), dark = paint('#2e3136', { roughness: .6 });
  const ring = new THREE.Mesh(lathe([[.5, 0], [.82, .02], [.86, .12], [.8, .22], [.56, .24], [.5, .16]], 72), metal); g.add(ring);
  for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, h = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .02, 10), dark); h.position.set(Math.cos(a) * .835, .12, Math.sin(a) * .835); h.rotation.set(0, -a, Math.PI / 2); g.add(h); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + .3, st2 = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, .5, 8), metal); st2.position.set(Math.cos(a) * .48, .42, Math.sin(a) * .48); st2.lookAt(0, .7, 0); st2.rotateX(Math.PI / 2); g.add(st2); }
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.45, 64, 48), white); ball.position.y = .72; ball.castShadow = true; g.add(ball);
  for (const [a, y] of [[.5, .66], [2.6, .66]]) { const port = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, .1, 20), dark); port.position.set(Math.cos(a) * .44, y, Math.sin(a) * .44); port.lookAt(0, y, 0); port.rotateX(Math.PI / 2); g.add(port);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), new THREE.MeshPhysicalMaterial({ color: '#0b1220', roughness: .05, metalness: .2, clearcoat: 1 })); lens.position.set(Math.cos(a) * .5, y, Math.sin(a) * .5); g.add(lens); }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.16, .2, .22, 32), metal); neck.position.y = 1.2; g.add(neck);
  const disc = new THREE.Mesh(lathe([[0, 0], [.95, -.03], [1.0, 0], [.98, .03], [.2, .06], [0, .06]], 96), paint('#d8d6d0', { side: THREE.DoubleSide })); disc.position.y = 1.32; disc.castShadow = true; g.add(disc);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.06, .09, .5, 16), white); mast.position.y = 1.62; g.add(mast);
  const hel = new THREE.Curve(); hel.getPoint = (t, v = new THREE.Vector3()) => v.set(Math.cos(t * TAU * 6) * .1, 1.6 + t * .5, Math.sin(t * TAU * 6) * .1);
  const helix = new THREE.Mesh(new THREE.TubeGeometry(hel, 240, .012, 6), metal); g.add(helix);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.07, 16, 12), white); cap.position.y = 2.12; g.add(cap);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(.5, 3, .8) })); glow.position.set(.3, .95, .3); g.add(glow);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { obj: g, base: 1.9, update(e, lt) { glow.visible = e.dead == null || lt < e.dead; const ck = e.cook ? clamp(lt / e.cook) : 0; for (const q of [white, metal]) { q.emissive = new THREE.Color(ck * .9, ck * .25, 0); q.emissiveIntensity = 1; } g.rotation.y = lt * .12; } };
};
// aerobot (a Venus balloon airship): a gored Mylar envelope, tail fins, a gondola with solar panels and turning propellers
B.airship = (e) => { if (CLASSIC(e)) return LEGACY.airship(e);
  const g = new THREE.Group(), prof = []; for (let i = 0; i <= 40; i++) { const u = i / 40, y = -2.3 + u * 4.6, r = Math.pow(Math.sin(Math.PI * Math.pow(u, .85)), .8) * .85; prof.push([Math.max(r, .001), y]); }
  const env = new THREE.Mesh(lathe(prof, 48), new THREE.MeshPhysicalMaterial({ map: panelTex('#d8d4cc', 'rgba(120,115,105,.55)', 16, 1), color: '#f0ece4', roughness: .32, metalness: .35, clearcoat: .6, clearcoatRoughness: .25, bumpMap: grime(), bumpScale: .3, envMapIntensity: 1 }));
  env.rotation.z = -Math.PI / 2; env.castShadow = true; g.add(env);
  const finS = new THREE.Shape(); finS.moveTo(0, 0); finS.lineTo(.9, 0); finS.lineTo(.3, .75); finS.lineTo(0, .75); finS.lineTo(0, 0);
  const finG = new THREE.ExtrudeGeometry(finS, { depth: .03, bevelEnabled: true, bevelSize: .01, bevelThickness: .01 }), finM = paint('#c9c5bd');
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(finG, finM), a = i * Math.PI / 2 + Math.PI / 4; f.scale.setScalar(.55); f.position.set(-2.05, 0, 0); f.rotation.set(a, 0, 0); f.translateY(.22); g.add(f); }
  const gon = new THREE.Mesh(new THREE.BoxGeometry(1.1, .28, .42), paint('#3a4150', { metalness: .4 })); gon.position.y = -1.08; gon.castShadow = true; g.add(gon);
  const solar = new THREE.MeshStandardMaterial({ map: panelTex('#13254a', 'rgba(160,190,230,.5)', 10, 3), roughness: .25, metalness: .6, envMapIntensity: 1.2 });
  for (const sz of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(.95, .02, .5), solar); p.position.set(0, -.92, sz * .48); p.rotation.x = sz * .15; g.add(p); }
  const cab = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([[-.45, -.94, .18], [-.6, -.62, .3], [.45, -.94, .18], [.6, -.62, .3], [-.45, -.94, -.18], [-.6, -.62, -.3], [.45, -.94, -.18], [.6, -.62, -.3]].map(p => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: '#555' })); g.add(cab);
  const props = [-1, 1].map(sz => { const hub = new THREE.Group(); hub.position.set(-.62, -1.08, sz * .33); for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.02, .32, .05), paint('#222')); b.rotation.x = k * TAU / 3; b.translateY(.15); hub.add(b); } g.add(hub); return hub; });
  for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.5, 1.5) })); w.position.set(-.35 + i * .23, -1.06, .215); g.add(w); }
  return { obj: g, base: 2.3, update(e, lt) { g.rotation.z = Math.sin(lt * .5) * .03; g.rotation.y = .5 + Math.sin(lt * .3) * .06; g.position.y += Math.sin(lt * .9) * .03; props.forEach(p => p.rotation.x = lt * 18); } };
};
// rocket: a lathed launcher (white stage, black interstage, ogive fairing), grid fins, an engine bell, and a real exhaust plume:
// a white-hot core with Mach diamonds inside a flickering orange flame and a glow (all additive, never lit)
const plumeMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, k: { value: 1 } },
  vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform float time, k; varying vec2 vUv; varying vec3 vN, vW;
    float h(float x){ return fract(sin(x * 91.7) * 43758.5); }
    void main(){ float u = 1. - vUv.y; vec3 V = normalize(cameraPosition - vW); float edge = pow(abs(dot(normalize(vN), V)), 1.2);
      float fl = .75 + .25 * sin(u * 30. - time * 60. + h(floor(time * 24.)) * 6.);
      float diamonds = .5 + .5 * pow(max(sin(u * 34. - 1.), 0.), 6.) * smoothstep(.45, .0, u);
      float I = edge * pow(1. - u, 1.6) * fl * k * (1. + diamonds * 1.2);
      vec3 col = mix(vec3(1., .35, .08), vec3(1., .95, .8), smoothstep(.35, .0, u) * edge); gl_FragColor = vec4(col * I * 2.2, I); }` });
B.rocket = (e) => { if (CLASSIC(e)) return LEGACY.rocket(e);
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const white = paint('#f3f4f6', { map: panelTex('#f4f5f7', 'rgba(90,95,105,.35)', 8, 10) }), black = paint('#1b1c1f', { roughness: .6 }), metal = paint('#6e6a66', { metalness: .9, roughness: .3 });
  const st1 = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, 2.2, 48), white); st1.position.y = -.4; body.add(st1);
  const inter = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .3, 48), black); inter.position.y = .85; body.add(inter);
  const st2 = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .55, 48), white); st2.position.y = 1.28; body.add(st2);
  const fair = new THREE.Mesh(lathe([[.3, 0], [.31, .25], [.29, .5], [.22, .75], [.12, .92], [.02, 1.0], [0, 1.0]], 48), white); fair.position.y = 1.55; body.add(fair);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78, f = new THREE.Mesh(new THREE.BoxGeometry(.2, .02, .16), metal); f.position.set(Math.cos(a) * .36, .62, Math.sin(a) * .36); f.rotation.y = -a; body.add(f);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(.05, .7, .03), black); leg.position.set(Math.cos(a) * .31, -1.2, Math.sin(a) * .31); leg.rotation.y = -a; body.add(leg); }
  const bell = new THREE.Mesh(lathe([[.1, 0], [.12, -.06], [.2, -.2], [.26, -.32], [.25, -.32], [.18, -.2], [.1, -.05]], 40), metal); bell.position.y = -1.5; body.add(bell);
  const pm = plumeMat(), plume = new THREE.Mesh(new THREE.CylinderGeometry(.24, .7, 5.2, 40, 1, true), pm); plume.position.y = -4.42; body.add(plume);
  const core2 = new THREE.Mesh(new THREE.CylinderGeometry(.14, .3, 1.6, 32, 1, true), plumeMat()); core2.position.y = -2.62; body.add(core2);
  const fl = glowSprite('rgba(255,200,120,1)', 2.2, .9); fl.position.y = -2.0; body.add(fl);
  body.traverse(o => { if (o.isMesh && o !== plume && o !== core2) o.castShadow = true; });
  g.rotation.z = -Math.PI / 2;
  return { obj: g, base: 3.6, update(e, lt) { const on = e.engine !== false; pm.uniforms.time.value = lt; core2.material.uniforms.time.value = lt * 1.3; plume.visible = core2.visible = fl.visible = on;
    const k = on ? 1 : 0; pm.uniforms.k.value = k; fl.scale.setScalar(2 + .3 * Math.sin(lt * 40)); body.rotation.y = lt * .3;
  } };
};

// space station (auto-upgrade 2026-12-29): an ISS-style outpost so spacewalk / ISS lines show the place instead of an empty
// sky: a lattice truss, four solar-array wing pairs on rotary joints that turn to track the Sun (copper cells with a blanket
// grid and a bright mast), white radiator panels, the pressurized module stack across the truss (foil-wrapped nodes, a
// lab, the Russian segment with its own small arrays). Fields: x y s (span in design px, default 600) · tilt (pitch toward
// the lens, .42) · yaw (-.55) · rot · spin (turns/s of slow drift) · track (how fast the wings rock to follow the Sun, .08) · leak (shot seconds: an
// ammonia leak sprays white flakes from the starboard radiator, like the 2026 cooling-loop failure) · lights (true: blinking
// position lights). "look3d": "classic" has no station (it is new), so classic scenes simply never use it.
const latticeTex = () => TEXC.lattice || (TEXC.lattice = ctex(512, 64, (g, w, h) => { g.fillStyle = '#a2a7ad'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a3d42'; g.lineWidth = 3;
  for (let i = 0; i <= 32; i++) { const x = i * w / 32; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + w / 32, h); g.stroke(); }
  g.fillStyle = 'rgba(220,225,230,.35)'; g.fillRect(0, 2, w, 5); g.fillRect(0, h - 7, w, 5); }));
const cellTex = () => TEXC.cells || (TEXC.cells = ctex(256, 1024, (g, w, h) => { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, '#6b3a17'); q.addColorStop(.5, '#b2702e'); q.addColorStop(1, '#6b3a17'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(30,14,4,.75)'; g.lineWidth = 2; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * w / 8, 0); g.lineTo(i * w / 8, h); g.stroke(); } for (let j = 0; j <= 64; j++) { g.beginPath(); g.moveTo(0, j * h / 64); g.lineTo(w, j * h / 64); g.stroke(); }
  g.fillStyle = 'rgba(255,220,170,.10)'; for (let j = 0; j < 64; j += 4) g.fillRect(0, j * h / 64, w, h / 64); }));
B.station = (e) => { const g = new THREE.Group(), R = OR.rng(e.seed || 11);
  const truss = paint('#b4b8be', { map: latticeTex(), metalness: .35, roughness: .5 }), white = paint('#eceae4', { map: panelTex('#efede7', 'rgba(70,70,70,.35)', 10, 3) }), foil = paint('#d9cfb6', { metalness: .35, roughness: .48 }), dark = paint('#2a2d33', { metalness: .6, roughness: .5 });
  const cells = new THREE.MeshStandardMaterial({ map: cellTex(), roughness: .3, metalness: .55, envMapIntensity: 1.3, side: THREE.DoubleSide });
  const main = new THREE.Mesh(new THREE.BoxGeometry(4.2, .13, .13), truss); g.add(main);
  for (const sx of [-1, 1]) for (const xx of [.5, 1.05]) { const seg2 = new THREE.Mesh(new THREE.BoxGeometry(.07, .17, .17), dark); seg2.position.x = sx * xx; g.add(seg2); }
  const joints = []; for (const sx of [-1, 1]) { const jt = new THREE.Group(); jt.position.x = sx * 1.78; g.add(jt); joints.push(jt);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .14, 24), metalOf()); drum.rotation.z = Math.PI / 2; jt.add(drum);
    for (const ox of [-.3, .3]) for (const sy of [-1, 1]) { const wing = new THREE.Group(); wing.position.set(ox, 0, 0); jt.add(wing);
      const blanket = new THREE.Mesh(new THREE.BoxGeometry(.42, 1.55, .008), cells); blanket.position.y = sy * .88; wing.add(blanket);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1.6, 6), paint('#dcdfe4', { metalness: .6 })); mast.position.y = sy * .88; mast.position.z = .012; wing.add(mast);
      const box = new THREE.Mesh(new THREE.BoxGeometry(.44, .05, .05), dark); box.position.y = sy * .08; wing.add(box); } }
  const rads = []; for (const sx of [-1, 1]) { const rg = new THREE.Group(); rg.position.set(sx * .78, -.07, 0); g.add(rg); rads.push(rg);
    for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(new THREE.BoxGeometry(.26, .42, .01), white); p.position.set(0, -.24 - k * .43, 0); rg.add(p); } rg.rotation.x = .9; }
  const mod = (len, r, z, m, x = 0, y = 0) => { const c2 = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 32), m); c2.rotation.x = Math.PI / 2; c2.position.set(x, y, z); g.add(c2);
    for (const s2 of [-1, 1]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.01, .008, 6, 32), dark); ring.position.set(x, y, z + s2 * len / 2); g.add(ring); } return c2; };
  mod(.42, .12, .1, foil); mod(.56, .125, -.42, white); mod(.3, .12, -.86, foil); mod(.5, .11, -1.25, white); mod(.42, .1, -1.71, white); mod(.34, .12, .48, foil); mod(.55, .1, .9, white);
  mod(.36, .1, .1, white, .3); mod(.36, .1, .1, white, -.3);   // side modules on the forward node (Kibo / Columbus)
  for (const sx of [-1, 1]) { const ra = new THREE.Mesh(new THREE.BoxGeometry(.75, .2, .006), cells); ra.position.set(sx * .48, 0, -1.71); ra.rotation.x = -.2; g.add(ra); }
  const lamps = [[2.1, 0, 0, '#ff3030'], [-2.1, 0, 0, '#30ff60'], [0, .14, -1.95, '#ffffff']].map(([x, y, z, col]) => { const sp = glowSprite(col, .14, 1); sp.position.set(x, y, z); g.add(sp); return sp; });
  let leak = null, LN = 420; if (e.leak != null) { const pos = new Float32Array(LN * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    leak = new THREE.Points(geo, new THREE.PointsMaterial({ size: .2, color: '#f2f8ff', map: radial('rgba(255,255,255,1)'), transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending }));
    leak.userData.v = Array.from({ length: LN }, () => [R() * 2 - 1, R() * 2 - 1, R() * 2 - 1, R()]); g.add(leak); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { obj: g, base: 4.2, R: 2.1, update(e, lt) {
      g.rotation.set(e.tilt ?? .42, (e.yaw ?? -.55) + (e.spin || 0) * lt * TAU, -(e.rot || 0));
      const a = -(e.tilt ?? .42) * .7 + .35 * Math.sin((e.track ?? .08) * lt * TAU); joints.forEach(j => j.rotation.x = a);   // the wings rock to track the Sun but stay mostly toward the lens (edge-on wings read as thin lines)
      lamps.forEach((l, i) => l.visible = e.lights !== false && ((lt * 1.1 + i * .37) % 1) < .12);
      if (leak) { const on = lt - e.leak, P = leak.geometry.attributes.position; leak.visible = on > 0;
        if (on > 0) { leak.material.size = .2 * g.scale.x; const ox = .78, oy = -.6, oz = .35; leak.userData.v.forEach(([vx, vy, vz, ph], i) => { const u = ((on * .6 + ph) % 1), d = u * 1.8 * Math.min(1, on * 1.5);
            P.setXYZ(i, ox + vx * .2 * d + .8 * d, oy + vy * .2 * d + .38 * d, oz + .3 * d + vz * .2 * d); }); P.needsUpdate = true; leak.material.opacity = .85 * Math.min(1, on * 2); } } } };
};
function metalOf() { return paint('#9aa0a8', { metalness: .85, roughness: .32 }); }

// ── cloud dive: decks of real-looking cloud (tileable noise, lit from above so every billow has a bright top and a shaded
// underside), rushing up past the lens at different depths, with small wisps whipping by close to the camera
const cloudSheet = (cols, seed) => { const k = 'sheet|' + cols.join() + seed; if (TEXC[k]) return TEXC[k]; const w = 768, cv = document.createElement('canvas'); cv.width = cv.height = w;
  const g = cv.getContext('2d'), d = g.createImageData(w, w), a = d.data, lit = new THREE.Color(cols[2] || '#f4dc9a'), mid = new THREE.Color(cols[0] || '#e9c060'), dk = new THREE.Color(cols[1] || '#d49a48').multiplyScalar(.55), c = new THREE.Color();
  const D = (u, v) => { const q = NZ.pfbm(u * 2, v * 2, 2, seed + 4, 3); return sstep(.4, .72, NZ.pfbm(u * 3 + q * .6, v * 3 + q * .6, 3, seed, 6)); };
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) { const u = i / w, v = j / w, dd = D(u, v), up = D(u + .006, v - .012), sh = clamp(1 - (up - dd) * 4.5 - (1 - dd) * .15);
    c.copy(dk).lerp(mid, clamp(sh * 1.2)).lerp(lit, sstep(.6, 1, sh)); const o = (j * w + i) * 4; a[o] = c.r * 255; a[o + 1] = c.g * 255; a[o + 2] = c.b * 255; a[o + 3] = dd * 235; }
  g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return TEXC[k] = t; };
B.descent = (e) => { if (CLASSIC(e)) return LEGACY.descent(e);
  const g = new THREE.Group(), cols = e.cols || ['#e9b860', '#d49a48', '#f4d49a'], layers = [];
  for (let i = 0; i < 10; i++) { const t = cloudSheet(cols, (i % 3) + 3).clone(); t.needsUpdate = true; t.repeat.set(6, 6); t.offset.set(i * .37, i * .21);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: (e.alpha ?? 1) * (.75 + .25 * (i % 2)), fog: true }));
    m.rotation.x = -Math.PI / 2 + .22; g.add(m); layers.push(m); }
  const wisps = []; for (let i = 0; i < 7; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudSheet(cols, 9), transparent: true, depthWrite: false, opacity: .55, color: new THREE.Color(cols[2]).multiplyScalar(1.1) })); s.scale.set(9, 9, 1); g.add(s); wisps.push(s); }
  let rain = null; if (e.rain) { const p = [], R = OR.rng(3); for (let i = 0; i < 600; i++) { const x = (R() - .5) * 24, y = (R() - .5) * 40, z = (R() - .5) * 20; p.push(x, y, z, x - .08, y - 1.1, z); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: e.rain, transparent: true, opacity: .5 })); g.add(rain); }
  const flash = new THREE.AmbientLight('#fff8e0', 0); g.add(flash); const bolt3 = glowSprite('rgba(255,250,235,1)', 40, 1); bolt3.material.opacity = 0; bolt3.position.set(6, 2, -30); g.add(bolt3);
  g.userData.sky = e.sky || ['#3a1d08', '#c9822f']; g.userData.fog = (e.sky || [])[1] || '#c9822f'; g.userData.fogNear = 10; g.userData.fogFar = 70;
  return { obj: g, ground: true, update(e, lt) { const v = (e.speed || 600) / 100;
      layers.forEach((m, i) => { const span = 60, y = ((i * span / layers.length + lt * v) % span) - span / 2; m.position.set(Math.sin(i * 2.1) * 6, y - 6, -6 - (i % 4) * 7); m.material.map.offset.x = i * .37 + lt * .004 * (i % 3 - 1); });
      wisps.forEach((s, i) => { const span = 36, y = ((i * span / wisps.length + lt * v * 1.7) % span) - span / 2; s.position.set((i % 2 ? 1 : -1) * (2 + (i * 1.3) % 4), y, D0 - 5 - (i % 3) * 2); s.material.rotation = i + lt * .1; });
      if (rain) { rain.position.y = -((lt * 34) % 20) + 10; }
      const bolt = (e.bolts || []).find(b => lt >= b && lt < b + .35), fk = bolt != null ? (1 - (lt - bolt) / .35) * (.6 + .4 * Math.sin(lt * 90)) : 0; flash.intensity = 6 * fk; bolt3.material.opacity = fk; } };
};

// ───────── per-shot worlds (built once, then posed by time) ─────────
const SHOTS = new Map();
const starField = (() => { const p = [], c = [], R = OR.rng(31); for (let i = 0; i < 4000; i++) { const u = R() * 2 - 1, th = R() * TAU, r = 150 + R() * 60, s = Math.sqrt(1 - u * u); p.push(Math.cos(th) * s * r, u * r, Math.sin(th) * s * r - 40);
    const w = R() < .15, b = .5 + R() * .5; c.push(b, w ? b * .88 : b, w ? b * .7 : b); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return () => new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.1, vertexColors: true, sizeAttenuation: true, depthWrite: false, map: radial('rgba(255,255,255,1)'), transparent: true, blending: THREE.AdditiveBlending })   /* round stars (squares before 25 Dec 2026) */); })();
const dustField = () => { const p = [], R = OR.rng(8); for (let i = 0; i < 60; i++) p.push((R() - .5) * 14, (R() - .5) * 24, D0 - 6 - R() * 14); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: .09, color: '#cfe0ff', map: radial('rgba(255,255,255,1)'), transparent: true, opacity: .5, depthWrite: false, blending: THREE.AdditiveBlending })   /* round specks, not squares */); };
function build(sh) {
  const scene = new THREE.Scene(), items = [], bg = sh.bg || {};
  const WORLD = ['planet', 'sun', 'blackhole', 'astronaut', 'descent', 'surface', 'city', 'probe', 'rocket', 'airship', 'asteroid', 'station'];
  const els = sh.els.filter(e => WORLD.includes(e.type)), ground = els.find(e => e.type === 'surface' || e.type === 'descent' || e.type === 'city');
  for (const e of els) { const b = B[e.type](e); scene.add(b.obj); items.push({ e, b }); }
  let dome = null;
  if (ground) { const it = items.find(i => i.e === ground), [top, bot] = it.b.obj.userData.sky; const ud = it.b.obj.userData;
    if (ud.dome) { dome = skyDome(ud.dome.top, ud.dome.hor, ud.dome.sun, ud.dome.disc, ud.dome.air ?? 1); dome.renderOrder = -1; scene.add(dome); scene.background = new THREE.Color(ud.dome.hor); scene.fog = new THREE.FogExp2(ud.fog, ud.fogExp); }
    else { scene.background = skyTex(top, bot); scene.fog = new THREE.Fog(ud.fog, ud.fogNear ?? 18, ud.fogFar ?? (ground.type === 'surface' ? 110 : 60)); } }
  else { scene.background = skyTex(bg.top || '#04050c', bg.bottom || '#0a0e20'); scene.add(starField());
    for (const [x, y, r, col, a] of (bg.nebula || [[.78, .28, .55, '#3b1f5e', .32], [.12, .82, .5, '#123a5c', .28]])) { const s = glowSprite(col, r * DW / U * 3.2, Math.min(1, a * 2.2)); s.position.set(wx(x * DW) * 2.6, wy(y * DH) * 2.6, -60); scene.add(s); } }
  if ((sh.dust ?? OR.LOOK.dust) && !ground) scene.add(dustField());
  if (!ground && OR.MAPIMG.stars && OR.MAPIMG.stars.naturalWidth) { const sk = new THREE.Mesh(new THREE.SphereGeometry(320, 64, 32), new THREE.MeshBasicMaterial({ map: realTex('stars'), side: THREE.BackSide, color: new THREE.Color(.55, .55, .6), depthWrite: false, fog: false }));
    sk.rotation.set(.4, (bg.skyX ?? .62) * TAU, .2); scene.add(sk); }
  // light: a warm key from the first planet's `light` angle (2D screen angle), a cool rim, soft fill
  // light like an EVA photo: one hard Sun (warm-white key, deep shadows), blue earthshine bouncing up from the planet below,
  // a thin cool rim to cut the figure out of the dark. On the ground: a low golden-hour sun and sky fill, still contrasty.
  const la = (els.find(e => e.type === 'planet') || {}).light ?? -2.4, earthBelow = els.some(e => e.type === 'planet' && (e.kind === 'earth' || !e.kind));
  const key = new THREE.DirectionalLight(ground ? '#ffe2b8' : '#fff4e6', ground ? 3.0 : 3.3); key.position.set(Math.cos(la) * 10, ground ? 7 : -Math.sin(la) * 10, ground ? 6 : 3.5); scene.add(key); scene.add(key.target);
  const rim = new THREE.DirectionalLight('#9fd0ff', ground ? .7 : 1.1); rim.position.set(-Math.cos(la) * 8, Math.sin(la) * 6, -6); scene.add(rim);
  const bounce = new THREE.DirectionalLight(earthBelow ? '#7d9cc8' : '#8a6a50', ground ? .3 : .55); bounce.position.set(0, -10, 4); scene.add(bounce);
  scene.add(new THREE.HemisphereLight(ground ? '#cfe0ff' : '#203050', ground ? '#4a3a2a' : '#0a0c14', ground ? .55 : .3));
  const kd = ground && items.find(i => i.e === ground).b.obj.userData.key; if (kd) { key.position.set(...kd.pos); key.color.set(kd.col); key.intensity = kd.I; if (kd.fill != null) scene.children.forEach(o => { if (o.isHemisphereLight) o.intensity *= kd.fill; }); }
  const Lw = key.position.clone().normalize(); for (const { b } of items) if (b.setL) b.setL(Lw); if (dome) dome.material.uniforms.L.value.copy(Lw);
  key.castShadow = !S.draft; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0015; key.shadow.normalBias = .09; key.shadow.radius = 4;
  const sb = kd ? kd.box : 12; Object.assign(key.shadow.camera, { left: -sb, right: sb, top: sb * 1.33, bottom: -sb * 1.33, near: .5, far: kd ? kd.far : 60 }); key.shadow.camera.updateProjectionMatrix();
  for (const { b } of items) b.obj.traverse(o => { if (o.isMesh && b.ground) o.receiveShadow = true; });
  // image-based light from THIS shot (sky, planet, Sun, stars), captured from where YOU floats, so the visor reflects the real
  // Earth in frame and the suit picks up its blue fill; YOU is hidden while it is captured
  const you = items.filter(i => i.e.type === 'astronaut'); you.forEach(i => i.b.obj.visible = false);
  const ay = you.length ? wy(you[0].e.y ?? DH / 2) : 0, ax = you.length ? wx(you[0].e.x ?? DW / 2) : 0;
  try { const pm = new THREE.PMREMGenerator(renderer); scene.position.set(-ax, -ay, -2.5); scene.updateMatrixWorld(true); const rt = pm.fromScene(scene, .02, .1, 400); scene.position.set(0, 0, 0); scene.updateMatrixWorld(true); scene.environment = rt.texture; pm.dispose(); } catch (err) { scene.environment = ENV; }
  you.forEach(i => i.b.obj.visible = true);
  return { scene, items, ground, Lw, dome };
}
const v3 = new THREE.Vector3();
window.GL3D = {
  canvas, ready: suitReady, has: t => !!B[t] && !(t === 'strike' || t === 'reentry'),
  draw(sh, tl, c2) {
    let st = SHOTS.get(sh); if (!st) { st = build(sh); SHOTS.set(sh, st); if (SHOTS.size > 4) SHOTS.delete(SHOTS.keys().next().value); }
    let focus = null;
    for (const { e, b } of st.items) {
      const on = tl >= (e.t0 || 0) && (e.dur == null || tl - (e.t0 || 0) <= e.dur); b.obj.visible = on; if (!on) continue; const lt = tl - (e.t0 || 0);
      if (b.ground) { b.update(e, lt); continue; }
      const mv = e.type !== 'astronaut' && e.type !== 'rocket', dy = e.drop ? -(1 - eo(seg(lt, 0, e.drop))) * 800 : 0, bob = e.type === 'astronaut' ? 1 : 0;
      const x = (e.x ?? DW / 2) + (e.vx || 0) * lt + bob * Math.sin(lt * .8) * 6, y = (e.y ?? DH / 2) + (e.vy || 0) * lt + dy + bob * Math.sin(lt * 1.1) * 5;
      const z = ((e.z ?? 1) - 1) * 10 + (e.type === 'astronaut' ? 1.5 : 0);
      b.obj.position.set(wx(x), wy(y), z);
      if (b.base) { const sc = (e.s ?? 100) / U / b.base; b.obj.scale.setScalar(sc); b.obj.rotation.set(0, e.type === 'astronaut' ? (e.flip ? -.55 : .55) + .12 * Math.sin(lt * .5) : 0, -((e.rot || 0) + (e.spin || 0) * lt + .08 * Math.sin(lt * .7)));
        if (e.type === 'rocket') b.obj.rotation.z = -(e.rot || 0) - Math.PI / 2; }
      b.update(e, lt);
      if (e.type === 'astronaut' && !focus) focus = b.obj.position;
    }
    // camera: the planned zoom/pan mapped to a dolly, plus a slow orbit so the 3D shows
    const z = c2.z, ox = c2.px / K / U, oy = -c2.py / K / U, fx = wx(c2.fx / K), fy = wy(c2.fy / K), k = 1 - 1 / z;
    const tx = ox + fx * k, ty = oy + fy * k, sd = (sh.start * 7.3) % TAU, dr = (sh.cam || {}).drift ?? OR.LOOK.drift ?? 1;
    const yaw = (sh.cam?.yaw ?? .05) * dr * Math.sin(tl * .28 + sd) + (sh.cam?.orbit ?? 0) * tl, pitch = .03 * dr * Math.cos(tl * .23 + sd), d = D0 / z;
    cam.position.set(tx + Math.sin(yaw) * d, ty + (st.ground ? 1.2 : 0) + Math.sin(pitch) * d, Math.cos(yaw) * d); cam.up.set(Math.sin(c2.roll), Math.cos(c2.roll), 0);
    cam.lookAt(tx, ty + (st.ground ? .4 : 0), 0); cam.updateMatrixWorld();
    // FRAMING GUARD (Dec 2026): the 2D framer can't see the 3D body, so a shot "on YOU" could crop him to a headless torso or
    // leave a planet fully off-screen (black frames). Measure the real projection and ease the camera back / across until YOU's
    // helmet is in frame and his body is at most ~85 % of the frame height, or the planet still reaches well into the frame.
    // Continuous (no pops). cam.free: true turns it off for a deliberate extreme close-up.
    const NDC = v => v.clone().project(cam), fwd = new THREE.Vector3(), rgt = new THREE.Vector3(), upv = new THREE.Vector3();
    let look = new THREE.Vector3(tx, ty + (st.ground ? .4 : 0), 0);
    const you3 = st.items.find(i => i.e.type === 'astronaut' && i.b.obj.visible && i.b.points), pl3 = st.items.find(i => i.e.type === 'planet' && i.b.obj.visible);
    if (!(sh.cam && sh.cam.free)) for (let it = 0; it < 3; it++) {
      cam.getWorldDirection(fwd); rgt.crossVectors(fwd, cam.up).normalize(); upv.crossVectors(rgt, fwd).normalize();
      let back = 1, dx = 0, dy = 0, dist = 0;
      if (you3) { const P = you3.b.points(), ps = P.all.map(NDC), hd = NDC(P.head), ys = ps.map(q => q.y), xs = ps.map(q => q.x), hgt = Math.max(...ys) - Math.min(...ys), wid = Math.max(...xs) - Math.min(...xs);
        dist = cam.position.distanceTo(P.center); back = Math.max(1, hgt / 1.55, wid / 1.35);
        const MX = .74, TOP = .78, BOT = -.7; if (hd.x > MX) dx = hd.x - MX; else if (hd.x < -MX) dx = hd.x + MX; if (hd.y > TOP) dy = hd.y - TOP; else if (hd.y < BOT) dy = hd.y - BOT; }
      else if (pl3) { const c0 = pl3.b.obj.position, cn = NDC(c0), R = pl3.b.R || 1, ed = NDC(c0.clone().addScaledVector(upv, R)), r = Math.abs(ed.y - cn.y), rx = r * H / W;
        dist = cam.position.distanceTo(c0); const IN = .45;   // the disc must reach at least this far into the frame (NDC units)
        if (cn.x - rx > 1 - IN) dx = cn.x - rx - (1 - IN); else if (cn.x + rx < -1 + IN) dx = cn.x + rx - (-1 + IN);
        if (cn.y - r > 1 - IN) dy = cn.y - r - (1 - IN); else if (cn.y + r < -1 + IN) dy = cn.y + r - (-1 + IN); }
      // never put the lens inside a planet (a sphere seen from inside is culled: the frame goes black)
      for (const i of st.items) if (i.e.type === 'planet' && i.b.obj.visible && i.b.R) { const dc = cam.position.distanceTo(i.b.obj.position), need = i.b.R * 1.3;
        if (dc < need) { const dd = cam.position.distanceTo(look) || 1; back = Math.max(back, 1 + (need - dc) / dd + .02); if (!dist) dist = dd; } }
      if (back <= 1.001 && Math.abs(dx) < .002 && Math.abs(dy) < .002) break;
      const half = dist * TAN, sx = dx * half * (W / H), sy = dy * half;
      const mv = rgt.clone().multiplyScalar(sx).addScaledVector(upv, sy); cam.position.add(mv); look.add(mv);
      if (back > 1) cam.position.addScaledVector(fwd, -(back - 1) * dist);
      cam.lookAt(look); cam.updateMatrixWorld(); }
    // tell the 2D overlays where YOU (and any element with an id) really is, so arrows, callouts and the audit follow him in 3D
    const POS = OR.POS, toPx = v => { const q = NDC(v); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H, q.z]; };
    if (POS) for (const { e, b } of st.items) { if (!b.obj.visible) continue;
      if (b.points) { const P = b.points(), [x, y] = toPx(P.center), [hx, hy] = toPx(P.head), [tx2, ty2] = toPx(P.top), hr = Math.max(8, Math.hypot(tx2 - hx, ty2 - hy) * 1.1);
        const all = P.all.map(toPx), r = (Math.max(...all.map(q => q[1])) - Math.min(...all.map(q => q[1]))) / 2;
        const q = { e, x, y, r, rot: 0, hx, hy, hr }; POS.push(q); if (e.id) POS.byId[e.id] = q; }
      else if (e.id) { const [x, y] = toPx(b.obj.position), R = b.R || 1, [ex2, ey2] = toPx(b.obj.position.clone().add(new THREE.Vector3(R * b.obj.scale.x, 0, 0)));
        const q = { e, x, y, r: Math.hypot(ex2 - x, ey2 - y), rot: 0 }; POS.push(q); POS.byId[e.id] = q; } }
    for (const { b } of st.items) if (b.post && b.obj.visible) b.post();
    for (const { b } of st.items) if (b.axis && b.obj.visible) b.axis.report(cam);   // (auto-upgrade 2027-01-02) tilted-axis overlay, drawn in 2D after the lens pass
    // bright 3D sources feed the 2D lens pass (light rays, anamorphic flares): the Sun, the sky's Sun disc, engine plumes, a burning rock
    const LG = OR.LIGHTS; if (LG) { const push = (v, k, col) => { const q = v.clone().project(cam); if (q.z < 1 && q.z > -1) LG.push({ x: (q.x + 1) / 2 * W, y: (1 - q.y) / 2 * H, k, col, rays: true }); };
      for (const { e, b } of st.items) { if (!b.obj.visible) continue; const wp = b.obj.getWorldPosition(new THREE.Vector3());
        if (e.type === 'sun') push(wp, 1.3, [255, 226, 180]); else if (e.type === 'rocket' && e.engine !== false) push(wp.clone().add(new THREE.Vector3(-1.9 * b.obj.scale.x, 0, 0)), .8, [255, 190, 120]);
        else if (e.type === 'asteroid' && b.obj.userData.glow > .1) push(wp, 1.1 * b.obj.userData.glow, [255, 190, 120]); }
      if (st.dome && st.dome.material.uniforms.disc.value > 0) push(cam.position.clone().addScaledVector(st.Lw, 300), st.dome.material.uniforms.disc.value, [255, 236, 205]); }
    rp.scene = st.scene; bokeh.scene = st.scene;
    const fd = focus ? cam.position.distanceTo(focus) : d; bokeh.uniforms.focus.value = fd; bokeh.uniforms.aperture.value = (sh.aperture ?? S.aperture ?? .00045) * (focus ? 1 : .3);
    bloom.strength = sh.bloom3d ?? .26; bloom.threshold = .92; renderer.toneMappingExposure = sh.exposure ?? .92;
    composer.render(); renderer.getContext().finish();
  },
};
