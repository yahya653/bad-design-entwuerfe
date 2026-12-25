// Fotolicht: Sobald das Bild ruht, werden viele Einzelbilder mit wechselnden Lichtquellen gemittelt.
// Ergebnis: weiche Schatten, indirektes Licht und saubere Kanten, auch ohne Raytracing-Hardware.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Im Fotolicht kommt das indirekte Licht aus den Stichproben, die Umgebungskarte liefert dann fast nur noch Spiegelungen.
const C = THREE.ShaderChunk;
C.lights_fragment_maps = C.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '\n#if NUM_SPOT_LIGHT_SHADOWS > 0\niblIrradiance += getIBLIrradiance( geometryNormal ) * .16;\n#elif NUM_DIR_LIGHT_SHADOWS > 1\niblIrradiance += getIBLIrradiance( geometryNormal ) * .3;\n#else\niblIrradiance += getIBLIrradiance( geometryNormal );\n#endif\n');
C.lights_pars_begin = C.lights_pars_begin.replace('max( pow( lightDistance, decayExponent ), 0.01 )', 'max( pow( lightDistance, decayExponent ), 0.16 )');

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export class Sammler {
  constructor(r, N = 96) {
    this.r = r; this.N = N; this.n = 0;
    const type = r.extensions.has('EXT_color_buffer_float') && r.extensions.has('OES_texture_float_linear') ? THREE.FloatType : THREE.HalfFloatType, o = { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.roh = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o); this.start0 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    const vs = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
    this.mix = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { alt: { value: null }, neu: { value: null }, k: { value: 1 } }, vertexShader: vs, fragmentShader: 'varying vec2 vUv;uniform sampler2D alt,neu;uniform float k;void main(){vec4 c=min(texture2D(neu,vUv),vec4(24.));gl_FragColor=mix(texture2D(alt,vUv),c,k);}', depthTest: false, depthWrite: false, toneMapped: false }));
    this.out = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { von: { value: null }, bild: { value: null }, k: { value: 1 } }, vertexShader: vs, fragmentShader: 'varying vec2 vUv;uniform sampler2D von,bild;uniform float k;void main(){vec4 c=mix(texture2D(von,vUv),texture2D(bild,vUv),k);float a=max(c.a,1e-4);gl_FragColor=vec4(c.rgb/a,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor=vec4(gl_FragColor.rgb*c.a,c.a);}', depthTest: false, depthWrite: false, blending: THREE.NoBlending }));
  }
  // zeichne(): rendert die Szene im normalen Echtzeitlicht als Startbild für die Überblendung
  start(zeichne) {
    const v = this.r.getDrawingBufferSize(new THREE.Vector2()); [this.roh, this.a, this.b, this.start0].forEach(t => t.setSize(v.x, v.y)); this.w = v.x; this.h = v.y; this.n = 0;
    this.r.setRenderTarget(this.start0); this.r.clear(); zeichne(); this.r.setRenderTarget(null);
  }
  // Versatz unter Pixelgröße für glatte Kanten
  zittern(cam) {
    const i = this.n + 1, e = cam.projectionMatrix.elements, x = (halton(i, 2) - .5) * 2 / this.w, y = (halton(i, 3) - .5) * 2 / this.h;
    if (cam.isOrthographicCamera) { e[12] += x; e[13] += y; } else { e[8] += x; e[9] += y; }
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  sample(zeichne) {
    const r = this.r; r.setRenderTarget(this.roh); r.clear(); zeichne();
    const u = this.mix.material.uniforms; u.alt.value = this.a.texture; u.neu.value = this.roh.texture; u.k.value = 1 / ++this.n; r.setRenderTarget(this.b); this.mix.render(r); [this.a, this.b] = [this.b, this.a]; r.setRenderTarget(null);
  }
  zeig() { const u = this.out.material.uniforms, t = Math.min(1, Math.max(0, (this.n - 6) / 26)); u.von.value = this.start0.texture; u.bild.value = this.a.texture; u.k.value = t * t * (3 - 2 * t); this.r.setRenderTarget(null); this.out.render(this.r); }
  get fertig() { return this.n >= this.N; }
}

const spot = () => { const l = new THREE.SpotLight('#fff', 0, 0, 1.36, 1, 2); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = .04; l.shadow.camera.far = 12; l.shadow.bias = -.003; l.shadow.normalBias = .025; l.shadow.radius = 2; l.visible = false; return l; };

// Innenraum: Fensterfläche und Deckenlicht als Flächenlicht, dazu Lichtabpraller von Wänden, Boden und Möbeln
export function raumLicht(b) {
  const L = b.lights, A = spot(), B = spot(), R = b.R, G = b.group; G.add(A, A.target, B, B.target);
  const V = (...a) => new THREE.Vector3(...a), rnd = Math.random, ray = new THREE.Raycaster(), W = { y: 1.6, h: 1.36, z: 0, d: 1.9 }, FL = W.h * W.d, sunP = V();
  let an = false, ziel = [];
  const kugel = () => { const z = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - z * z); return V(q * Math.cos(a), z, q * Math.sin(a)); };
  const halb = n => { const d = kugel().multiplyScalar(.999).add(n); return d.normalize(); }; // cosinusverteilt
  const wp = () => V(-R.W + .03, W.y + (rnd() - .5) * W.h, W.z + (rnd() - .5) * W.d), cp = () => V(.3 + (rnd() - .5) * 2.4, R.H - .04, .5 + (rnd() - .5) * 1.6);
  const zieh = l => { const S = l.reduce((a, q) => a + q[0], 0); let t = rnd() * S; for (const q of l) if ((t -= q[0]) <= 0) return [q, S]; return [l[0], S]; };
  const setze = (l, p, d, c, i) => { l.position.copy(p); l.target.position.copy(p).add(d); l.target.updateMatrixWorld(); l.color.copy(c); l.intensity = i; };
  return {
    get an() { return an; },
    modus(x) {
      if (x === an) return; an = x; A.visible = B.visible = x; L.area.visible = L.cei.visible = L.l4.visible = !x;
      if (x) { sunP.copy(L.sun.position); ziel = []; G.traverseVisible(o => { if (o.isMesh && o.material !== b.M.glass && o.material !== b.M.leaf && o.material !== b.M.stem && o.material !== b.M.sky && o.material !== b.M.metal && o.material !== b.M.glow) ziel.push(o); }); } else L.sun.position.copy(sunP);
    },
    stichprobe() {
      // Sonne: Scheibe statt Punkt
      L.sun.position.copy(sunP).add(kugel().multiplyScalar(.11));
      const lw = L.area.intensity, pw = Math.PI * lw * FL, pc = Math.PI * L.cei.intensity * 3.84, p4 = L.l4.intensity * 5;
      { const [q, S] = zieh([[pw, 0], [pc, 1], [p4, 2]]), g = S / q[0]; if (q[1] === 0) setze(A, wp(), V(1, -.12, 0), L.area.color, lw * FL * g); else if (q[1] === 1) setze(A, cp(), V(.001, -1, 0), L.cei.color, L.cei.intensity * 3.84 * g); else setze(A, L.l4.position.clone().add(V((rnd() - .5) * .08, .14, (rnd() - .5) * .08)), V(.001, -1, 0), L.l4.color, L.l4.intensity * g); }
      // Lichtpfad mit ein bis drei Abprallern
      const sd = L.sun.target.position.clone().sub(sunP).normalize(), ps = L.sun.intensity * FL * Math.max(0, sd.x), pk = l => 12.57 * l.intensity * .5;
      const [q, S] = zieh([[ps, 0], [pw, 1], [pc, 2], [pk(L.l1), 3], [pk(L.l2), 4], [pk(L.l3), 5], [p4, 6]]); let p, d, w;
      if (q[1] === 0) { p = wp(); d = sd.clone(); w = L.sun.color.clone(); } else if (q[1] === 1) { p = wp(); d = halb(V(1, 0, 0)); if (rnd() < .5) d.y = -Math.abs(d.y); w = L.area.color.clone(); } else if (q[1] === 2) { p = cp(); d = halb(V(0, -1, 0)); w = L.cei.color.clone(); } else if (q[1] === 6) { p = L.l4.position.clone(); d = halb(V(0, -1, 0)); w = L.l4.color.clone(); } else { const l = [L.l1, L.l2, L.l3][q[1] - 3]; p = l.position.clone(); d = kugel(); if (q[1] > 3) d.z = Math.abs(d.z); p.addScaledVector(d, .1); w = l.color.clone(); }
      w.multiplyScalar(S); const u = rnd(), tief = u < .5 ? 1 : u < .82 ? 2 : 3, pt = [.5, .32, .18][tief - 1]; B.intensity = 0;
      for (let i = 1; i <= tief; i++) {
        ray.set(p, d); ray.near = .02; const h = ray.intersectObjects(ziel, false)[0]; if (!h || h.point.x < -R.W - .3) return;
        const m = h.object.material, n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(d) > 0) n.negate();
        if (m === b.M.mirror || !m.color) { d.reflect(n); p = h.point.clone(); continue; }
        w.multiply(m.color).multiplyScalar(m.map ? .82 : .95); p = h.point.clone().addScaledVector(n, .02);
        if (i === tief) setze(B, p.clone().addScaledVector(n, .1), n.lengthSq() ? n.clone().add(V(.0005, .0003, .0007)) : V(0, 1, 0), w, 1 / Math.PI / pt); else d = halb(n);
      }
    }
  };
}

// Freistehendes Modell: weiche Sonne und Himmelskuppel mit echten Schatten
export function modellLicht(s, sun, himmel) {
  const K = new THREE.DirectionalLight('#fff', 0); K.castShadow = true; K.shadow.mapSize.set(1024, 1024); Object.assign(K.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .1, far: 18 }); K.shadow.bias = -.001; K.shadow.normalBias = .03; K.visible = false; s.add(K);
  const p0 = sun.position.clone(); let an = false;
  return {
    get an() { return an; }, modus(x) { if (x === an) return; an = x; K.visible = x; himmel.visible = !x; if (!x) sun.position.copy(p0); },
    stichprobe() {
      const j = () => (Math.random() - .5) * .75; sun.position.set(p0.x + j(), p0.y + j(), p0.z + j());
      const a = Math.random() * 6.283, u = Math.random(), q = Math.sqrt(u); K.position.set(q * Math.cos(a), Math.sqrt(1 - u) + .06, q * Math.sin(a)).multiplyScalar(8); K.color.set(K.position.x > 0 ? '#fff6ea' : '#e6f6ff'); K.intensity = 1.6;
    }
  };
}
