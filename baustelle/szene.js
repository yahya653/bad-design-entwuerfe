// Baustelle in acht Zuständen. setP(0..7) stellt jeden Zwischenstand exakt her (vorwärts wie rückwärts).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { box, cyl, mesh, group, pipeGeo, shell, tub, vessel, toilet, wallTap, rainShower, plant, towel, tileMaps, stoneMaps, woodMaps, clothMaps, reseed, rnd } from './bad.js';

const X = 1.6, Z = 1.3, H = 2.4, cl = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a))), io = t => t * t * (3 - 2 * t), out = t => 1 - (1 - t) ** 3;
const plumps = t => t < .6 ? (t / .6) ** 2 : 1 - .09 * Math.sin((t - .6) / .4 * Math.PI) * (1 - (t - .6) / .4);

export function baustelle(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = 1.15;
  const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 40), T = THREE.MeshStandardMaterial, pm = new THREE.PMREMGenerator(r);
  s.environment = pm.fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .55;
  const sun = new THREE.DirectionalLight('#fff4df', 2.6); sun.position.set(3.2, 6, 4.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, far: 16 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .02; sun.shadow.radius = 4; const himmel = new THREE.HemisphereLight('#fff', '#9fdbe4', .7); s.add(sun, himmel);
  reseed(5);
  const m = (c, ro = .7, o = {}) => new T({ color: c, roughness: ro, ...o });
  const M = { roh: m('#0a3444', .9), kante: m('#0f4a60', .9), weiss: m('#ffffff', .15), putz: m('#efeadf', .95), estrich: m('#b9b6ae', .95), dicht: m('#3f7fb5', .8), alt: m('#77854a', .3), altT: m('#c9a56c', .5), altB: m('#8a5a35', .6), tapete: m('#d9b98a', .95), blau: m('#1d6fe0', .4), rot: m('#e5352b', .4), grau: m('#8f979b', .5), kabel: m('#ff8a1f', .6), dose: m('#ffffff', .6), holz: m('#d8a468', .55), chrom: m('#e3e8ea', .18, { metalness: 1 }), blatt: m('#3d7d46', .6, { side: THREE.DoubleSide }), topf: m('#106c8a', .5), tuch: m('#acbd3f', .95, { side: THREE.DoubleSide }), glas: m('#bfeef0', .05, { transparent: true, opacity: .24, depthWrite: false }), lampe: m('#fff', .5, { emissive: '#ffe2a8', emissiveIntensity: 0 }), spiegel: m('#dff1f3', .06, { metalness: .9 }) };
  Object.assign(M.holz, woodMaps(), { roughness: 1 }); Object.assign(M.altB, { map: woodMaps().map }); Object.assign(M.tuch, clothMaps());
  // Ziegel
  const bc = document.createElement('canvas'); bc.width = 256; bc.height = 256; { const x = bc.getContext('2d'); x.fillStyle = '#d9cbb8'; x.fillRect(0, 0, 256, 256); for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) { x.fillStyle = ['#c4573c', '#b94d35', '#cf6547', '#bd5a42'][(rnd() * 4) | 0]; x.fillRect(i * 64 + (j % 2 ? 32 : 0) + 3, j * 32 + 3, 58, 26); } }
  const bt = new THREE.CanvasTexture(bc); bt.colorSpace = THREE.SRGBColorSpace; bt.wrapS = bt.wrapT = THREE.RepeatWrapping; bt.anisotropy = 8;
  const ziegel = (w, h) => { const t = bt.clone(); t.repeat.set(w / 1, h / .72); return new T({ map: t, roughness: .95 }); };
  const root = new THREE.Group(); root.position.y = -1.05; s.add(root); const add = (...a) => { root.add(...a); return a[0]; };
  const d = .14;
  add(mesh(new THREE.BoxGeometry(2 * X + d, .2, 2 * Z + d), M.roh, -d / 2, -.12, -d / 2));
  add(mesh(new THREE.BoxGeometry(2 * X + d, H, d), [M.kante, M.kante, M.kante, M.kante, ziegel(2 * X + d, H), M.kante], -d / 2, H / 2 - .02, -Z - d / 2));
  add(mesh(new THREE.BoxGeometry(d, H, 2 * Z), [ziegel(2 * Z, H), M.kante, M.kante, M.kante, M.kante, M.kante], -X - d / 2, H / 2 - .02, 0));
  const A = []; // Animationen: fn(p)

  /* 0 → 1  Abbruch */
  const fliesen = (list, size, dicke, mat, bew) => { const q = new THREE.InstancedMesh(box(size[0], size[1], dicke, .006), mat, list.length); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; add(q); const o = new THREE.Object3D(); A.push(p => { list.forEach((f, i) => { bew(f, i, p, o); o.updateMatrix(); q.setMatrixAt(i, o.matrix); }); q.instanceMatrix.needsUpdate = true; }); return q; };
  const wandRaster = (g, hmax, dx) => { const L = []; for (let y = g / 2; y < hmax; y += g) { for (let x = -X + g / 2; x < X; x += g) L.push({ x, y, z: -Z + dx, ry: 0, k: rnd(), c: rnd() }); for (let z = -Z + g / 2; z < Z; z += g) L.push({ x: -X + dx, y, z, ry: Math.PI / 2, k: rnd(), c: rnd() }); } return L; };
  const alt = wandRaster(.2, 1.41, .03);
  const qa = fliesen(alt, [.192, .192], .02, M.altT, (f, i, p, o) => { const t = cl(.12 + f.k * .3, .55 + f.k * .38, p), w = f.ry ? 1 : 0; o.position.set(f.x + (w ? t * (.5 + f.c) : (f.c - .5) * t), f.y - t * t * 5.5 + t * .9, f.z + (w ? (f.c - .5) * t : t * (.5 + f.c))); o.rotation.set(t * 5 * f.c, f.ry + t * 3, t * 4 * (f.k - .5)); o.scale.setScalar(t >= 1 ? 0 : 1 - t * .3); });
  alt.forEach((f, i) => qa.setColorAt(i, new THREE.Color(((i * 7) % 11) < 2 ? '#8a5a35' : '#d2b07a').offsetHSL(0, 0, (f.c - .5) * .06)));
  const tapR = add(mesh(new THREE.BoxGeometry(2 * X, 1, .012), M.tapete, 0, 1.89, -Z + .008)), tapL = add(mesh(new THREE.BoxGeometry(.012, 1, 2 * Z), M.tapete, -X + .008, 1.89, 0)), altBod = add(mesh(new THREE.BoxGeometry(2 * X, .02, 2 * Z), M.altB, 0, -.005, 0));
  A.push(p => { const t = io(cl(.2, .8, p)); for (const q of [tapR, tapL]) { q.scale.y = Math.max(.001, 1 - t); q.position.y = 1.4 + .49 * (1 - t); q.visible = t < 1; } altBod.scale.x = Math.max(.001, 1 - t); altBod.position.x = X * t; altBod.visible = t < 1; });
  const raus = (g, a, dir) => { add(g); const y0 = g.position.clone(); A.push(p => { const t = cl(a, a + .5, p), e = t * t; g.visible = t < 1; g.position.set(y0.x + dir[0] * e, y0.y + dir[1] * e + Math.sin(t * 3.1) * .25, y0.z + dir[2] * e); g.rotation.z = e * .7 * dir[3]; }); };
  const aw = group(mesh(box(1.6, .52, .72, .03), M.altT, 0, .26, 0), mesh(shell([[0, .1], [.8, .12], [.93, .4], [1, .56], [.98, .58], [.93, .56], [.8, .2], [0, .16]], .78, .34, 4), M.alt, 0, 0, 0)); aw.position.set(-.78, 0, -Z + .4);
  const as = group(mesh(cyl(.09, .7, .13), M.alt, 0, .35, 0), mesh(shell([[0, 0], [.6, .02], [1, .17], [.98, .19], [.9, .17], [.5, .06], [0, .05]], .3, .24, 3), M.alt, 0, .66, .03), mesh(box(.62, .55, .13), M.altB, 0, 1.6, -.17), mesh(box(.5, .43, .01), M.spiegel, 0, 1.6, -.1)); as.position.set(.75, 0, -Z + .27);
  const ac = group(mesh(shell([[0, 0], [.6, 0], [.55, .15], [.8, .32], [1, .39], [0, .41]], .19, .25, 2.6), M.alt, 0, 0, .3), mesh(box(.4, .34, .17, .03), M.alt, 0, .62, .1), mesh(shell([[0, 0], [1, 0], [1, .03], [0, .035]], .195, .25, 2.6), M.altB, 0, .41, .3)); ac.rotation.y = Math.PI / 2; ac.position.set(-X, 0, .65);
  raus(aw, .2, [1.8, 3.6, 3, -1]); raus(as, .05, [3.4, 2.6, 1.5, 1]); raus(ac, .32, [1, 3.8, 3.2, 1]);

  /* 1 → 2  Sanitär, 2 → 3 Elektro: Leitungen wachsen */
  const wachs = (pts, rad, mat, a, b, bend = .05) => { const g = pipeGeo(pts, rad, bend, 10), n = g.index.count, q = add(mesh(g, mat)); q.frustumCulled = false; A.push(p => { const t = io(cl(a, b, p)); q.visible = t > 0 && p < 5.02; g.setDrawRange(0, Math.ceil(n * t / 60) * 60); }); return q; };
  const zb = -Z + .04, xl = -X + .04;
  wachs([[X, .28, zb], [.95, .28, zb], [.95, .95, zb], [.95, .95, zb + .06]], .018, M.blau, 1.1, 1.6); wachs([[X, .38, zb], [.75, .38, zb], [.75, .95, zb], [.75, .95, zb + .06]], .018, M.rot, 1.15, 1.65);
  wachs([[.95, .28, zb], [-.62, .28, zb], [-.62, 1.05, zb], [-.62, 1.05, zb + .06]], .018, M.blau, 1.35, 1.85); wachs([[.75, .38, zb], [-.82, .38, zb], [-.82, 2.1, zb], [-.82, 2.1, zb + .08]], .018, M.rot, 1.4, 1.9);
  wachs([[-.62, .28, zb], [xl, .28, zb], [xl, .28, .65], [xl, .95, .65]], .018, M.blau, 1.5, 1.92);
  wachs([[.85, .6, zb + .03], [.85, .05, zb + .1], [.85, .05, .3], [-1.0, .05, .3], [-1.0, .05, -.6]], .042, M.grau, 1.2, 1.75, .09); wachs([[xl + .1, .3, .65], [xl + .1, .05, .65], [.2, .05, .65], [.2, .05, .3]], .05, M.grau, 1.3, 1.8, .09);
  const rahmen = add(group(mesh(box(.04, 1.1, .5, .004), M.grau, 0, .55, 0), mesh(box(.06, .42, .4, .02), M.dose, .02, .85, 0))); rahmen.position.set(xl, 0, .65); A.push(p => { const t = plumps(cl(1.55, 1.95, p)); rahmen.visible = t > 0 && p < 5.02; rahmen.scale.set(1, Math.max(.001, t), 1); });
  const dosen = [[1.35, 1.1, zb], [.35, 1.1, zb], [.85, 2.0, zb], [xl, 1.1, 1.05], [xl, 2.15, .3]];
  wachs([[X, 2.25, zb], [.85, 2.25, zb], [.85, 2.0, zb]], .01, M.kabel, 2.1, 2.5, .03); wachs([[.85, 2.25, zb], [1.35, 2.25, zb], [1.35, 1.1, zb]], .01, M.kabel, 2.2, 2.65, .03); wachs([[.85, 2.25, zb], [.35, 2.25, zb], [.35, 1.1, zb]], .01, M.kabel, 2.25, 2.7, .03); wachs([[.35, 2.25, zb], [xl, 2.25, zb], [xl, 2.25, 1.05], [xl, 1.1, 1.05]], .01, M.kabel, 2.35, 2.9, .03); wachs([[xl, 2.25, .3], [xl, 2.15, .3]], .01, M.kabel, 2.8, 2.9, .03);
  dosen.forEach((q, i) => { const b = add(mesh(box(q[0] === xl ? .03 : .09, .09, q[0] === xl ? .09 : .03, .01), M.dose, ...q)); A.push(p => { const t = plumps(cl(2.55 + i * .06, 2.75 + i * .06, p)); b.visible = t > 0 && p < 4.9; b.scale.setScalar(Math.max(.001, t)); }); });

  /* 3 → 4  Putz, Estrich, Abdichtung */
  const pB = add(mesh(new THREE.BoxGeometry(2 * X, H - .04, .07), M.putz, 0, 0, -Z + .035)), pL = add(mesh(new THREE.BoxGeometry(.07, H - .04, 2 * Z), M.putz, -X + .035, 0, 0)), es = add(mesh(new THREE.BoxGeometry(2 * X, .1, 2 * Z), M.estrich, 0, .05, 0)), ab = add(mesh(new THREE.BoxGeometry(1.2, 2.05, .006), M.dicht, -1.0, 0, -Z + .074)), ab2 = add(mesh(new THREE.BoxGeometry(.006, 2.05, 1.05), M.dicht, -X + .074, 0, -.76)), ab3 = add(mesh(new THREE.BoxGeometry(1.2, .006, 1.1), M.dicht, -1.0, .104, -.75));
  A.push(p => { const hoch = (q, a, b, h, y = 0) => { const t = io(cl(a, b, p)); q.visible = t > 0; q.scale.y = Math.max(.001, t); q.position.y = y + h * t / 2; }; hoch(pB, 3.1, 3.55, H - .04); hoch(pL, 3.2, 3.65, H - .04); hoch(ab, 3.65, 3.9, 2.05, .1); hoch(ab2, 3.7, 3.92, 2.05, .1); const t = io(cl(3.35, 3.7, p)); es.visible = t > 0; es.scale.x = Math.max(.001, t); es.position.x = -X * (1 - t); const u = io(cl(3.7, 3.92, p)); ab3.visible = u > 0; ab3.scale.z = Math.max(.001, u); });

  /* 4 → 5  Fliesen fliegen ein */
  const neu = wandRaster(.2, 2.3, .09).filter(f => f.y > .05), mt = m('#ffffff', .18);
  const qn = fliesen(neu, [.194, .194], .016, mt, (f, i, p, o) => { const a = 4.06 + (f.y / 2.4) * .42 + ((f.ry ? f.z + Z : f.x + X) / 3.2) * .22, t = out(cl(a, a + .24, p)), k = 1 - t; o.position.set(f.x + k * (f.ry ? 1.6 : (f.c - .5) * 1.5), f.y + k * (.8 + f.k), f.z + k * (f.ry ? (f.c - .5) * 1.5 : 1.6)); o.rotation.set(k * 2 * (f.c - .5), f.ry + k * 2, k * 3 * (f.k - .5)); o.scale.setScalar(t > 0 ? Math.min(1, .25 + t) : 0); });
  neu.forEach((f, i) => qn.setColorAt(i, new THREE.Color('#106380').offsetHSL((f.c - .5) * .02, 0, (f.k - .5) * .07)));
  const bod = []; for (let x = -X + .2; x < X; x += .4) for (let z = -Z + .2167; z < Z; z += .4333) bod.push({ x, z, c: rnd(), k: rnd() });
  const qb = fliesen(bod, [.394, .427], .02, m('#ffffff', 1, stoneMaps()), (f, i, p, o) => { const a = 4.5 + ((f.x + X) / 3.2 + (f.z + Z) / 2.6) * .13, t = out(cl(a, a + .22, p)), k = 1 - t; o.position.set(f.x, .118 + k * (1.2 + f.k), f.z); o.rotation.set(-Math.PI / 2 + k * (f.c - .5) * 2, 0, 0); o.scale.setScalar(t > 0 ? Math.min(1, .3 + t) : 0); });
  bod.forEach((f, i) => qb.setColorAt(i, new THREE.Color('#ddd8ce').offsetHSL(0, 0, (f.c - .5) * .04)));

  /* 5 → 6  Montage */
  const y = .128, rein = (g, a) => { add(g); const y0 = g.position.y; A.push(p => { const t = cl(a, a + .36, p); g.visible = t > 0; g.position.y = y0 + 3.2 * (1 - plumps(t)); }); return g; };
  const w = group(tub(M.weiss)); w.position.set(.62, y, .62); w.scale.setScalar(.92); rein(w, 5.05);
  const rods = [...Array(30)].map((_, i) => mesh(cyl(.0145, .3), M.holz, -.464 + i * .032, .62, .42)); const wt = wallTap(M.chrom); wt.position.set(0, 1.12, .01); const ve = vessel(M.weiss, 1.1); ve.position.set(0, .815, .25);
  const va = group(mesh(box(.98, .34, .41, .01), M.holz, 0, .62, .215), ...rods, mesh(box(1.02, .03, .47, .005), M.weiss, 0, .8, .235), ve, wt); va.position.set(.85, y - .1, -Z + .1); rein(va, 5.16);
  const sp = mesh(cyl(.36, .02, .36, 64), M.spiegel, .85, 1.68, -Z + .12, { r: [Math.PI / 2, 0, 0] }); rein(sp, 5.3);
  const wc = toilet(M.weiss, M.chrom); wc.rotation.y = Math.PI / 2; wc.position.set(-X + .1, y - .05, .65); rein(wc, 5.26);
  const du = rainShower(M.chrom); du.position.set(-1.0, y - .1, -Z + .1); rein(du, 5.38);
  const gl = mesh(box(.012, 1.95, 1.0, .003), M.glas, -.38, y + .98, -.78, { cast: false }); gl.renderOrder = 2; rein(gl, 5.5);

  /* 6 → 7  Licht an, einziehen */
  const pf = plant(M.topf, M.blatt, M.blatt, .8, 9, 1.4); pf.position.set(1.32, y, -.55); rein(pf, 6.1); const tu = towel(M.tuch); tu.position.set(0, 0, .28); tu.rotation.y = 0;
  const tg = group(tu); tg.rotation.y = -Math.PI / 2; tg.position.set(.75, y, .62); tg.scale.setScalar(.925); rein(tg, 6.2);
  const ho = group(mesh(cyl(.15, .03), M.holz, 0, .42, 0), ...[0, 1, 2].map(i => mesh(cyl(.013, .41), M.holz, Math.cos(i * 2.1) * .1, .205, Math.sin(i * 2.1) * .1)), mesh(cyl(.035, .1), M.topf, .02, .485, 0)); ho.position.set(-.45, y, .85); rein(ho, 6.28);
  const pe = [[.42, 1.55], [1.3, 1.55]].map(([x, h]) => { const g = group(mesh(cyl(.075, .15, .075, 32), M.lampe, 0, 0, 0)); g.position.set(x, h + .1, -Z + .18); return rein(g, 5.45); });
  const l1 = new THREE.PointLight('#ffc56e', 0, 4, 1.6), l2 = new THREE.PointLight('#ffd9a0', 0, 4, 1.6); l1.position.set(.86, 1.7, -.75); l2.position.set(-.9, 2.0, -.3); add(l1, l2);
  A.push(p => { const t = io(cl(6.35, 6.85, p)); M.lampe.emissiveIntensity = t * 2.2; l1.intensity = t * 3.2; l2.intensity = t * 2.4; sun.intensity = 2.6 - t * .5; });

  let P = -1; const st = { yaw: 0, p: 0 };
  return {
    r, s, cam, st, sun, himmel,
    render(p, R, W, Hh, vor, um) { // R = freie Fläche [x,y,w,h] in Pixeln
      if (Math.abs(p - P) > 1e-5) { A.forEach(f => f(p)); P = p; }
      const a = .72 + Math.sin(p * .9) * .1 + st.yaw, e = .56, D = 12; cam.position.set(Math.sin(a) * Math.cos(e) * D, Math.sin(e) * D, Math.cos(a) * Math.cos(e) * D); cam.lookAt(0, 0, 0);
      const u = Math.min(R[2] / 4.75, R[3] / 4.6), cx = R[0] + R[2] / 2, cy = R[1] + R[3] / 2; cam.left = -cx / u; cam.right = (W - cx) / u; cam.top = cy / u; cam.bottom = -(Hh - cy) / u; cam.updateProjectionMatrix(); vor?.(); if (um) um(() => r.render(s, cam)); else r.render(s, cam);
    }
  };
}
