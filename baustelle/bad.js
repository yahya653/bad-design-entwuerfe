// Prozedurales 3D-Bad: Geometrie, Materialien und Licht. Einheiten in Metern.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ---------- Rauschen und Texturen ---------- */
let seed = 7;
export const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const reseed = s => { seed = s; };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const mod = (a, b) => ((a % b) + b) % b;
function vnoise(x, y, p) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const h = (i, j) => hash(mod(i, p), mod(j, p));
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
const fbm = (x, y, p, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * vnoise(x, y, p); x *= 2; y *= 2; p *= 2; a *= .5; } return s; };
const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

function pack(N, fn, size, strength) {
  const H = new Float32Array(N * N), mk = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
  const cs = [mk(), mk(), mk()], xs = cs.map(c => c.getContext('2d')), ds = xs.map(x => x.createImageData(N, N));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, r = fn(x / N, y / N), c = r.c.length ? r.c : [r.c, r.c, r.c];
    H[i] = r.h;
    for (let k = 0; k < 3; k++) { ds[0].data[i * 4 + k] = c[k] * 255; ds[2].data[i * 4 + k] = r.r * 255; }
    ds[0].data[i * 4 + 3] = ds[1].data[i * 4 + 3] = ds[2].data[i * 4 + 3] = 255;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) * strength, dy = (H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x]) * strength;
    const l = Math.hypot(dx, dy, 1);
    ds[1].data[i * 4] = (-dx / l * .5 + .5) * 255; ds[1].data[i * 4 + 1] = (dy / l * .5 + .5) * 255; ds[1].data[i * 4 + 2] = (1 / l * .5 + .5) * 255;
  }
  const t = cs.map((c, k) => {
    xs[k].putImageData(ds[k], 0, 0);
    const q = new THREE.CanvasTexture(c); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.repeat.set(1 / size[0], 1 / size[1]); q.anisotropy = 8;
    if (!k) q.colorSpace = THREE.SRGBColorSpace; return q;
  });
  return { map: t[0], normalMap: t[1], roughnessMap: t[2] };
}

const TILES = {
  zellige: { n: [8, 8], s: [.8, .8], grout: .018, tilt: .5, vary: .2, rough: .1, wave: .5, str: 9 },
  stab: { n: [16, 4], s: [.64, .8], grout: .035, tilt: .12, vary: .1, rough: .2, wave: .12, str: 9, half: 1 },
  gross: { n: [2, 2], s: [2.4, 1.2], grout: .003, tilt: 0, vary: .02, rough: .24, wave: .03, str: 5, stone: .1 }
};
const cache = {};
export function tileMaps(kind) {
  if (cache[kind]) return cache[kind];
  const k = TILES[kind], N = kind === "gross" ? 2048 : 1024, asp = (k.s[0] / k.n[0]) / (k.s[1] / k.n[1]);
  return cache[kind] = pack(N, (u, v) => {
    let gx = u * k.n[0], gy = v * k.n[1]; const ix = Math.floor(gx);
    if (k.half && ix % 2) gy += .5;
    const iy = mod(Math.floor(gy), k.n[1]), fx = gx - ix, fy = gy - Math.floor(gy);
    const ex = Math.min(fx, 1 - fx) * Math.max(asp, 1), ey = Math.min(fy, 1 - fy) / Math.min(asp, 1);
    const w = fbm(u * 24, v * 24, 24, 3), d = Math.min(ex, ey) + (w - .45) * .012 * k.tilt * 4, a = smooth(k.grout, k.grout + (k.stone ? .004 : .05), d);
    const r1 = hash(ix + 3, iy + 11), r2 = hash(ix + 31, iy + 5), r3 = hash(ix + 17, iy + 71);
    const st = k.stone ? ((fbm(u * 5 + r1 * 40, v * 14, 5 * 64, 6) - .48) * 1.5 + (fbm(u * 60, v * 40, 60, 3) - .45) * .5) * k.stone * 2 : 0;
    const c = (.9 - k.vary * .5 + r1 * k.vary + st + (w - .45) * k.vary * .5) * a + .66 * (1 - a);
    return { c: Math.min(1, Math.max(0, c)), h: a * (1 + ((r2 - .5) * fx + (r3 - .5) * fy) * k.tilt * 1.6 + (w - .5) * k.wave * .8), r: a * (k.rough + w * .08 + Math.abs(st) * .5) + .85 * (1 - a) };
  }, k.s, k.str);
}
export function stoneMaps() {
  return cache.stone ||= pack(1024, (u, v) => {
    const g = 2, fx = (u * g) % 1, fy = (v * g) % 1, id = Math.floor(u * g) + 2 * Math.floor(v * g);
    const d = Math.min(fx, 1 - fx, fy, 1 - fy), a = smooth(.002, .005, d), o = id * .37;
    const n = fbm(u * 5 + Math.floor(o * 9), v * 5, 5, 5), m = fbm(u * 24, v * 48, 24, 3), t = .84 + (n - .47) * .16 + (m - .45) * .14 + (vnoise(u * 300, v * 300, 300) > .93 ? -.05 : 0) + (hash(id, 4) - .5) * .04;
    const k = t * a + .55 * (1 - a);
    return { c: [k, k * .965, k * .91].map(q => Math.min(1, q)), h: a + m * .03, r: a * (.34 + m * .22) + .9 * (1 - a) };
  }, [1.6, 1.6], 4);
}
export function woodMaps() {
  return cache.wood ||= pack(512, (u, v) => {
    const w = fbm(u * 3, v * 14, 3, 3), g = fbm(u * 4, v * 128, 4, 3), ring = .5 + .5 * Math.sin((v * 14 + w * 7) * 6.283);
    const t = .74 + ring * .1 + (g - .45) * .4;
    return { c: Math.min(1, Math.max(0, t)), h: g * .5, r: .45 + g * .2 };
  }, [1.1, .55], 2);
}
export function clothMaps() {
  return cache.cloth ||= pack(256, (u, v) => { const t = Math.abs(Math.sin(u * 201)) * Math.abs(Math.sin(v * 201)), n = fbm(u * 40, v * 40, 40, 2); return { c: .86 + t * .12, h: t + n, r: .95 }; }, [.2, .2], 1.5);
}

/* ---------- Formen ---------- */
export function shell(prof, a, b, n = 2, off = null, seg = 80, steps = 60) {
  const cv = new THREE.CatmullRomCurve3(prof.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal'), pts = cv.getSpacedPoints(steps), P = [], I = [], U = [];
  pts.forEach((q, i) => {
    for (let s = 0; s < seg; s++) {
      const t = s / seg * Math.PI * 2, c = Math.cos(t), d = Math.sin(t), r = Math.max(0, q.x), o = off ? off(q.y) : 0;
      P.push(Math.sign(c) * Math.abs(c) ** (2 / n) * a * r, q.y, Math.sign(d) * Math.abs(d) ** (2 / n) * b * r + o); U.push(s / seg, i / steps);
      if (i < pts.length - 1) { const A = i * seg + s, B = A + seg, C = i * seg + (s + 1) % seg, D = C + seg; I.push(A, B, C, C, B, D); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}
export function pipeGeo(pts, r, bend = .05, seg = 14) {
  const V = pts.map(p => new THREE.Vector3(...p)), out = [V[0]];
  for (let i = 1; i < V.length - 1; i++) {
    const a = V[i].clone().sub(V[i - 1]), b = V[i + 1].clone().sub(V[i]), k = Math.min(bend, a.length() / 2.01, b.length() / 2.01);
    const p = V[i].clone().sub(a.setLength(k)), q = V[i].clone().add(b.setLength(k));
    for (let j = 0; j <= 8; j++) { const t = j / 8; out.push(p.clone().multiplyScalar((1 - t) ** 2).addScaledVector(V[i], 2 * t * (1 - t)).addScaledVector(q, t * t)); }
  }
  out.push(V.at(-1));
  const path = new THREE.CurvePath(); for (let i = 1; i < out.length; i++) if (out[i].distanceTo(out[i - 1]) > 1e-5) path.add(new THREE.LineCurve3(out[i - 1], out[i]));
  return new THREE.TubeGeometry(path, Math.max(24, out.length * 3), r, seg);
}
export const box = (w, h, d, r = .006) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const cyl = (r, h, r2 = r, s = 48) => new THREE.CylinderGeometry(r2, r, h, s);
export function mesh(g, m, x = 0, y = 0, z = 0, o = {}) {
  const q = new THREE.Mesh(g, m); q.position.set(x, y, z); if (o.r) q.rotation.set(...o.r);
  q.castShadow = o.cast !== false; q.receiveShadow = true; if (o.name) q.name = o.name; return q;
}
export const group = (...c) => { const g = new THREE.Group(); g.add(...c); return g; };

/* ---------- Einrichtungsgegenstände ---------- */
export function tub(m) {
  return mesh(shell([[0, .005], [.66, .005], [.72, .02], [.79, .18], [.9, .42], [.985, .56], [1, .575], [.985, .59], [.955, .58], [.88, .42], [.78, .22], [.66, .14], [.4, .12], [0, .118]], .86, .4, 2.25, null, 96, 110), m);
}
export function vessel(m, s = 1) {
  return mesh(shell([[0, 0], [.55, 0], [.68, .012], [.86, .06], [.985, .128], [1, .136], [.985, .14], [.94, .125], [.8, .06], [.55, .025], [0, .02]].map(p => [p[0], p[1] * s]), .24, .18, 2.3), m);
}
export function toilet(m, metal) {
  const off = y => -.07 * smooth(.3, .02, y) * 1.4;
  const body = mesh(shell([[0, .03], [.5, .03], [.66, .06], [.84, .18], [.97, .3], [1, .345], [.97, .36], [0, .36]], .18, .27, 2.7, off), m, 0, .06, .27);
  const lid = mesh(shell([[0, 0], [.98, 0], [1.02, .008], [1.02, .03], [.98, .04], [0, .042]], .18, .265, 2.7), m, 0, .425, .275);
  const plate = mesh(box(.24, .16, .012), metal, 0, 1.0, .008), knob = [-.05, .055].map(x => mesh(box(x < 0 ? .1 : .06, .1, .008, .003), metal, x, 1.0, .017));
  return group(body, lid, plate, ...knob);
}
export function tallTap(m) { // freistehende Wannenarmatur
  return group(mesh(cyl(.05, .012), m, 0, .006, 0), mesh(pipeGeo([[0, 0, 0], [0, 1.0, 0], [.2, 1.0, 0], [.2, .93, 0]], .014, .09), m), mesh(cyl(.02, .09), m, 0, .74, .05, { r: [Math.PI / 2, 0, 0] }), mesh(cyl(.005, .07), m, 0, .775, .095),
    mesh(pipeGeo([[0, .62, 0], [-.055, .62, 0], [-.055, .78, 0]], .008, .02), m), mesh(cyl(.013, .2), m, -.055, .86, 0));
}
export function wallTap(m) { return group(mesh(pipeGeo([[0, 0, 0], [0, 0, .2], [0, -.03, .2]], .011, .025), m), mesh(cyl(.025, .01), m, 0, 0, .005, { r: [Math.PI / 2, 0, 0] }), mesh(cyl(.025, .01), m, .11, 0, .005, { r: [Math.PI / 2, 0, 0] }), mesh(cyl(.016, .05), m, .11, 0, .03, { r: [Math.PI / 2, 0, 0] }), mesh(box(.008, .07, .008, .002), m, .11, .03, .05)); }
export function rainShower(m) {
  return group(mesh(pipeGeo([[0, .95, .05], [0, 2.18, .05], [0, 2.18, .42], [0, 2.1, .42]], .011, .06), m), mesh(cyl(.15, .01), m, 0, 2.085, .42), mesh(cyl(.02, .03), m, 0, 2.1, .42),
    mesh(cyl(.02, .3), m, 0, 1.0, .06, { r: [0, 0, Math.PI / 2] }), mesh(cyl(.026, .05), m, -.16, 1.0, .06, { r: [0, 0, Math.PI / 2] }), mesh(cyl(.026, .05), m, .16, 1.0, .06, { r: [0, 0, Math.PI / 2] }),
    mesh(cyl(.012, .2), m, .0, 1.5, .1, { r: [.35, 0, 0] }), mesh(cyl(.04, .015), m, 0, 1.61, .14, { r: [1.2, 0, 0] }), mesh(pipeGeo([[0, 1.41, .068], [.1, 1.2, .09], [.13, .78, .09], [.05, .74, .08], [.02, .98, .07]], .006, .15), m));
}
export function plant(pot, leaf, stem, h = .9, n = 9, s = 1) {
  const L = [], S = [], base = new THREE.SphereGeometry(1, 8, 6); base.scale(.017 * s, .003, .05 * s); base.translate(0, 0, .05 * s);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.28 + rnd(), sp = .12 + rnd() * .22, H = h * (.65 + rnd() * .35), c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * sp * .3, H * .5, Math.sin(a) * sp * .3), new THREE.Vector3(Math.cos(a) * sp, H, Math.sin(a) * sp)]);
    S.push(new THREE.TubeGeometry(c, 14, .003, 5));
    for (let j = 0; j < 20; j++) { const g = base.clone(), t = .28 + j / 20 * .72, p = c.getPoint(t); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-.5 - rnd() * .7, j * 2.4 + rnd(), 0, 'YXZ'))); const k = .75 + rnd() * .5; g.scale(k, k, k); g.translate(p.x, p.y, p.z); L.push(g); }
  }
  return group(mesh(mergeGeometries(L), leaf, 0, pot ? .3 : 0, 0), mesh(mergeGeometries(S), stem, 0, pot ? .3 : 0, 0), ...(pot ? [mesh(shell([[0, 0], [.7, 0], [.8, .03], [1, .2], [.95, .33], [.85, .36], [.78, .34], [.7, .28], [0, .27]], .15, .15), pot)] : []));
}
export function towel(m) { // liegt über dem Wannenrand
  const g = new THREE.PlaneGeometry(1, 1, 60, 24), p = g.attributes.position;
  const c = new THREE.CatmullRomCurve3([[.345, .3], [.36, .43], [.392, .57], [.408, .6], [.424, .57], [.402, .5], [.379, .42], [.352, .28], [.34, .2]].map(q => new THREE.Vector3(q[0], q[1], 0)));
  for (let i = 0; i < p.count; i++) { const t = p.getX(i) + .5, w = p.getY(i), q = c.getPoint(t), k = smooth(.45, 1, t); p.setXYZ(i, q.x + (Math.sin(w * 21) * .008 + Math.sin(w * 9 + 1) * .008) * k, q.y, w * (.42 - k * .05)); }
  g.computeVertexNormals(); return mesh(g, m);
}

/* ---------- Das ganze Bad ---------- */
export const COLORS = {
  petrol: { name: 'Petrol', tile: '#37808f', plaster: '#e4ecec' }, aqua: { name: 'Aqua', tile: '#a9cdd0', plaster: '#eef3f2' }, tief: { name: 'Tiefblau', tile: '#1f4c74', plaster: '#dde6ea' },
  bronze: { name: 'Bronzebraun', tile: '#6b5a4c', plaster: '#ece6de', metal: .38 }, kreide: { name: 'Kreideweiß', tile: '#e9e8e3', plaster: '#f1f0ec' }
};
export const METALS = { messing: { name: 'Messing gebürstet', c: '#c79a52', r: .28 }, stahl: { name: 'Edelstahl', c: '#cfd2d4', r: .22 }, schwarz: { name: 'Schwarz matt', c: '#1b1b1c', r: .5, m: .3 } };
export const WOODS = { eiche: { name: 'Eiche hell', c: '#d3ab78' }, nuss: { name: 'Nussbaum', c: '#7c4f33' }, lack: { name: 'Lack weiß', c: '#f3f1ec', plain: 1 } };
export const FORMATS = { zellige: { name: 'Zellige 10 × 10' }, stab: { name: 'Stäbchen 4 × 20' }, gross: { name: 'Großformat 120 × 60' } };

export function createBath() {
  reseed(11);
  const R = { W: 2.1, B: -1.7, F: 3.1, H: 2.6 }, S = new THREE.Group(), P = THREE.MeshPhysicalMaterial, T = THREE.MeshStandardMaterial;
  const M = {
    ceramic: new P({ color: '#f6f5f1', roughness: .16, clearcoat: .6, clearcoatRoughness: .06 }), metal: new T({ metalness: 1 }), wood: new T({}), tile: new T({}), plaster: new T({ roughness: .92 }), ceiling: new T({ color: '#f4f2ec', roughness: .95 }),
    floor: new T({ ...stoneMaps(), color: '#dcd8d0' }), top: new T({ ...stoneMaps(), color: '#fffaf0' }), glass: new P({ color: '#e8f4f0', roughness: .02, transparent: true, opacity: .13, metalness: 0, side: THREE.DoubleSide, depthWrite: false }),
    mirror: new T({ color: '#f2f4f4', metalness: 1, roughness: .015 }), glow: new T({ color: '#000', emissive: '#ffe6c8', emissiveIntensity: 4 }), cloth: new T({ ...clothMaps(), color: '#efece3', side: THREE.DoubleSide }), lime: new T({ ...clothMaps(), color: '#acbd3f', side: THREE.DoubleSide }), leaf: new T({ color: '#56683c', roughness: .55, side: THREE.DoubleSide }), stem: new T({ color: '#5c4a35' }),
    pot: new T({ color: '#d8cfc0', roughness: .85 }), frame: new T({ color: '#2a2521', roughness: .5 }), amber: new P({ color: '#5a2f12', roughness: .08, clearcoat: 1 }), sky: new T({ color: '#000', emissive: '#fff', roughness: 1 }), door: new T({ color: '#efeae0', roughness: .6 })
  };
  const wall = (w, h, m, hole) => { const s = new THREE.Shape([[0, 0], [w, 0], [w, h], [0, h]].map(p => new THREE.Vector2(...p))); if (hole) s.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(...p)))); const q = mesh(new THREE.ShapeGeometry(s), m); return q; };
  const D = R.F - R.B, back = wall(R.W * 2, R.H, M.tile); back.position.set(-R.W, 0, R.B);
  const win = { z0: -.95, z1: .95, y0: .92, y1: 2.28 }, L = z => R.F - z;
  const left = wall(D, R.H, M.tile, [[L(win.z1), win.y0], [L(win.z1), win.y1], [L(win.z0), win.y1], [L(win.z0), win.y0]]); left.rotation.y = Math.PI / 2; left.position.set(-R.W, 0, R.F);
  const right = wall(D, R.H, M.plaster); right.rotation.y = -Math.PI / 2; right.position.set(R.W, 0, R.B);
  const front = wall(R.W * 2, R.H, M.plaster); front.rotation.y = Math.PI; front.position.set(R.W, 0, R.F);
  const shw = wall(1.34, R.H, M.tile); shw.rotation.y = -Math.PI / 2; shw.position.set(R.W - .006, 0, R.B);
  const floor = wall(R.W * 2, D, M.floor); floor.rotation.x = -Math.PI / 2; floor.position.set(-R.W, 0, R.F);
  const ceil = wall(R.W * 2, D, M.ceiling); ceil.rotation.x = Math.PI / 2; ceil.position.set(-R.W, R.H, R.B);
  S.add(back, left, right, front, shw, floor, ceil);
  back.name = left.name = shw.name = 'wand'; floor.name = 'boden';

  // Fenster mit Laibung und Ausblick
  const zc = 0, wh = win.y1 - win.y0, wd = win.z1 - win.z0, x0 = -R.W - .11;
  S.add(mesh(box(.24, .03, wd), M.top, x0, win.y0 - .014, zc), mesh(box(.24, .03, wd), M.ceiling, x0, win.y1 + .014, zc), mesh(box(.24, wh, .03), M.ceiling, x0, win.y0 + wh / 2, win.z0 - .014), mesh(box(.24, wh, .03), M.ceiling, x0, win.y0 + wh / 2, win.z1 + .014));
  [[.045, wh, win.z0 + .02], [.045, wh, win.z1 - .02], [.03, wh, .3]].forEach(([d, h, z]) => S.add(mesh(box(.04, h, d, .003), M.frame, -R.W - .17, win.y0 + h / 2, z)));
  [win.y0 + .02, win.y1 - .02].forEach(y => S.add(mesh(box(.04, .045, wd, .003), M.frame, -R.W - .17, y, 0)));
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const sky = new THREE.CanvasTexture(cv); sky.colorSpace = THREE.SRGBColorSpace; M.sky.emissiveMap = sky;
  const out = mesh(new THREE.PlaneGeometry(26, 7), M.sky, -6, 1.15, -4, { r: [0, Math.PI / 2, 0], cast: false }); S.add(out);

  // Waschplatz
  const van = new THREE.Group(); van.position.set(-.12, 0, R.B);
  const rods = []; for (let i = 0; i < 46; i++) { const g = new THREE.CylinderGeometry(.0145, .0145, .32, 10); g.translate(-.72 + i * .032, 0, 0); rods.push(g); }
  const wuv = g => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getY(i), p.getX(i) + p.getZ(i)); return g; };
  van.add(mesh(wuv(box(1.5, .36, .44, .004)), M.wood, 0, .62, .225), mesh(wuv(mergeGeometries(rods)), M.wood, 0, .62, .448), mesh(box(1.56, .035, .5, .004), M.top, 0, .818, .25));
  const bas = vessel(M.ceramic, 1.05); bas.position.set(0, .836, .27); const wt = wallTap(M.metal); wt.position.set(0, 1.1, .002); van.add(bas, wt);
  const bottle = (x, z, h, m, r = .028) => group(mesh(shell([[0, 0], [.95, 0], [1, .01], [1, h * .72], [.8, h * .8], [.35, h * .84], [.35, h], [0, h]], r, r), m, x, .836, z), mesh(cyl(.008, .03), M.metal, x, .836 + h + .012, z), mesh(box(.012, .008, .04, .003), M.metal, x, .836 + h + .03, z + .012));
  van.add(bottle(.33, .17, .15, M.amber), bottle(.4, .25, .12, M.amber, .032));
  const twigs = plant(null, M.leaf, M.stem, .42, 5, .75); twigs.position.set(-.55, .98, .2); van.add(twigs, mesh(shell([[0, 0], [.6, 0], [1, .05], [.95, .11], [.42, .17], [.4, .2], [.34, .2], [.3, .1], [0, .09]], .075, .075), M.pot, -.55, .836, .2));
  const mir = mesh(new THREE.CircleGeometry(.47, 96), M.mirror, 0, 1.62, .046, { name: 'spiegel' }), mb = mesh(cyl(.47, .02, .47, 96), M.frame, 0, 1.62, .034, { r: [Math.PI / 2, 0, 0] });
  const ring = mesh(new THREE.TorusGeometry(.445, .008, 10, 96), M.glow, 0, 1.62, .02, { cast: false }), strip = mesh(box(1.4, .008, .012, .003), M.glow, 0, .433, .1, { cast: false });
  van.add(mir, mb, ring, strip); S.add(van);

  // Wanne
  const bath = new THREE.Group(); bath.position.set(-1.3, 0, .1); const t1 = tub(M.ceramic); t1.rotation.y = Math.PI / 2;
  const tap = tallTap(M.metal); tap.position.set(.5, 0, -.38); tap.rotation.y = Math.PI; const tw = towel(M.lime); tw.position.set(0, 0, .28); bath.add(t1, tap, tw); bath.name = 'wanne'; S.add(bath);
  const stool = group(mesh(cyl(.16, .035), M.wood, 0, .43, 0), ...[0, 1, 2].map(i => mesh(cyl(.014, .42), M.wood, Math.cos(i * 2.1) * .11, .21, Math.sin(i * 2.1) * .11)), mesh(cyl(.035, .08), M.pot, .04, .487, .02), mesh(shell([[0, 0], [1, 0], [1.02, .03], [1, .06], [0, .06]], .07, .05, 4), M.cloth, -.05, .448, -.03)); stool.position.set(-.66, 0, 1.0); S.add(stool);

  // Dusche
  const sh = new THREE.Group(); sh.position.set(1.52, 0, R.B); const rs = rainShower(M.metal);
  const gl = mesh(box(.01, 2.1, 1.22, .002), M.glass, -.56, 1.06, .63, { cast: false }); gl.renderOrder = 3;
  sh.add(rs, gl, mesh(box(.02, .02, 1.22, .002), M.metal, -.56, .01, .63), mesh(cyl(.007, .58), M.metal, -.27, 2.1, 1.22, { r: [0, 0, Math.PI / 2] }), mesh(box(.7, .005, .06, .002), M.metal, .0, .004, .08), mesh(box(.42, .025, .11, .003), M.top, .345, 1.18, .058), mesh(shell([[0, 0], [1, 0], [1, .15], [.4, .18], [0, .18]], .03, .03), M.amber, .3, 1.193, .06), mesh(shell([[0, 0], [1, 0], [1, .12], [.4, .15], [0, .15]], .03, .03), M.pot, .4, 1.193, .06));
  sh.name = 'dusche'; S.add(sh);

  // WC, Pflanze, Handtuchhalter, Pendelleuchte
  const wc = toilet(M.ceramic, M.metal); wc.rotation.y = -Math.PI / 2; wc.position.set(R.W, 0, 1.2); S.add(wc);
  const pl = plant(M.pot, M.leaf, M.stem, 1.05, 12, 1.25); pl.position.set(-1.72, 0, -1.3); S.add(pl);
  const pen = group(mesh(cyl(.003, .95), M.frame, 0, -.475, 0, { cast: false }), mesh(new THREE.SphereGeometry(.085, 40, 24), M.glow, 0, -1.03, 0, { cast: false }), mesh(cyl(.007, .05), M.metal, 0, -.93, 0)); pen.position.set(-1.0, R.H, -1.32); S.add(pen);

  S.add(mesh(box(.95, 2.12, .05), M.door, .95, 1.06, R.F - .02), mesh(box(.75, 1.9, .02), M.ceiling, .95, 1.06, R.F - .05), mesh(cyl(.012, .14), M.metal, 1.32, 1.05, R.F - .1, { r: [0, 0, Math.PI / 2] }), mesh(box(.7, 1.0, .03), M.wood, -.75, 1.55, R.F - .02), mesh(box(.6, .9, .01), M.cloth, -.75, 1.55, R.F - .04));

  // Deckenspots, gefaltete Handtücher, Kerze, Handtuchring
  [[1.5, -.95], [.5, .2], [-.9, .2], [.5, 1.6], [-.9, 1.6]].forEach(([x, z]) => S.add(mesh(cyl(.052, .008), M.metal, x, R.H - .003, z, { cast: false }), mesh(cyl(.038, .01), M.glow, x, R.H - .005, z, { cast: false })));
  [['cloth', .845], ['lime', .885], ['cloth', .925]].forEach(([c, y], i) => van.add(mesh(box(.24 - i * .008, .036, .17, .017), M[c], .62, y + .012, .26, { r: [0, i * .05 - .04, 0] })));
  S.add(mesh(box(.86, .018, .55, .008), M.cloth, -.12, .01, R.B + .86));

  // Licht
  const sun = new THREE.DirectionalLight('#fff', 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: .5, far: 14 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 5;
  sun.target.position.set(-.4, .3, .1); const area = new THREE.RectAreaLight('#fff', 6, wd, wh); area.position.set(-R.W - .02, win.y0 + wh / 2, 0); area.lookAt(0, win.y0 + wh / 2 - .25, 0);
  const cei = new THREE.RectAreaLight('#fff1e0', 1, 2.4, 1.6); cei.position.set(.3, R.H - .03, .5); cei.lookAt(.3, 0, .5);
  const l1 = new THREE.PointLight('#ffe0bd', 1, 5, 2); l1.position.set(-1.0, R.H - 1.03, -1.3); const l2 = new THREE.PointLight('#ffe0bd', 1, 3, 2); l2.position.set(-.12, .4, R.B + .2); const l3 = new THREE.PointLight('#ffe0bd', 1, 3, 2); l3.position.set(-.12, 1.62, R.B + .22); const l4 = new THREE.PointLight('#ffead4', 1, 5, 2); l4.position.set(1.55, 2.4, -.95);
  S.add(sun, sun.target, area, cei, l1, l2, l3, l4);

  const cfg = { color: 'petrol', format: 'gross', metal: 'stahl', wood: 'eiche', setup: 'beides', time: .25 };
  const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
  function apply(c = {}) {
    Object.assign(cfg, c); const C = COLORS[cfg.color], m = METALS[cfg.metal], w = WOODS[cfg.wood];
    Object.assign(M.tile, tileMaps(cfg.format)); M.tile.color.set(C.tile); M.tile.color.multiplyScalar(1.12); M.tile.normalScale = new THREE.Vector2(1, 1); M.tile.metalness = C.metal || 0; M.tile.needsUpdate = true; M.plaster.color.set(C.plaster);
    M.metal.color.set(m.c); M.metal.roughness = m.r; M.metal.metalness = m.m ?? 1;
    const wm = woodMaps(); Object.assign(M.wood, w.plain ? { map: null, normalMap: null, roughnessMap: null, roughness: .35 } : { ...wm, roughness: 1 }); M.wood.color.set(w.c); M.wood.needsUpdate = true;
    bath.visible = stool.visible = cfg.setup !== 'dusche'; sh.visible = cfg.setup !== 'wanne'; shw.visible = true;
    const t = cfg.time, ev = smooth(.35, .75, t), ni = smooth(.72, 1, t);
    sun.color = mix(mix('#fff3df', '#ffb57c', ev), '#5c7fc0', ni); sun.intensity = 6.5 * (1 - ni * .93) * (1 - ev * .35);
    const el = .66 - ev * .32, az = -.5 + t * 1.0; sun.position.copy(sun.target.position).add(new THREE.Vector3(-Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).multiplyScalar(7));
    area.color = mix(mix('#e8f2ff', '#ffcfae', ev), '#33507f', ni); area.intensity = 7 * (1 - ev * .5) * (1 - ni * .85);
    const lamp = .25 + .75 * smooth(.3, .7, t); cei.intensity = 1.1 * lamp; l1.intensity = 2.6 * lamp; l2.intensity = 1.1 * lamp; l3.intensity = 1.7 * lamp; l4.intensity = 2.4 * lamp; M.glow.emissiveIntensity = 1.5 + 4 * lamp;
    const x = cv.getContext('2d'); x.setTransform(2, 0, 0, 2, 0, 0); const g = x.createLinearGradient(0, 0, 0, 256), h = q => '#' + q.getHexString();
    g.addColorStop(0, h(mix(mix('#8fc3ea', '#7a86b5', ev), '#0c1730', ni))); g.addColorStop(.72, h(mix(mix('#eef5f8', '#ffc08a', ev), '#24365c', ni))); x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    [['#b8c9c4', '#b08a80', '#1b2946', 150, 16], ['#93ad93', '#80695f', '#142038', 172, 12], ['#6f8d66', '#57503f', '#0e172a', 196, 9]].forEach(([a, b, d, y, am], i) => { x.fillStyle = h(mix(mix(a, b, ev), d, ni)); x.beginPath(); x.moveTo(0, 256); for (let k = 0; k <= 512; k += 4) x.lineTo(k, y + Math.sin(k * .012 + i * 2) * am + (i ? (hash(k, i) * 5) : 0) + Math.sin(k * .031 + i) * am * .4); x.lineTo(512, 256); x.fill(); });
    // unscharfer Garten vor dem Fenster
    const alt = seed; reseed(4242);
    for (let i = 0; i < 3200; i++) { const u = rnd() * 512, top = 58 + 40 * Math.sin(u * .021 + 1) + 26 * Math.sin(u * .053), v = top + (256 - top) * rnd() ** 1.1, r = 1.5 + rnd() * 4, l = rnd() * (1 - (v - top) / 220); x.globalAlpha = .55 - .25 * ev; x.fillStyle = h(mix(mix(mix('#35502c', '#a9c07c', l), mix('#36402c', '#94905f', l), ev), mix('#0b1424', '#142238', l), ni)); x.beginPath(); x.ellipse(u, v, r * .8, r, rnd() * 3, 0, 7); x.fill(); }
    x.globalAlpha = 1; reseed(alt); const wc2 = document.createElement('canvas'); wc2.width = 256; wc2.height = 128; const wx = wc2.getContext('2d'); wx.imageSmoothingQuality = 'high'; wx.drawImage(cv, 0, 0, 256, 128); x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingQuality = 'high'; x.filter = 'blur(4px)'; x.drawImage(wc2, -10, -5, 1044, 522); x.filter = 'none'; sky.needsUpdate = true; M.sky.emissiveIntensity = 1.7 - ni * .9 - ev * .3;
    return cfg;
  }
  apply();
  return { group: S, M, cfg, apply, parts: { van, bath, sh, mir, back, left, floor, right, wc }, lights: { sun, area, cei, l1, l2, l3, l4 }, R };
}
