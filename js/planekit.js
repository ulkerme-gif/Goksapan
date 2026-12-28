// planekit.js — uçak modelleme araçları: gövde, kanat, pervane, alev, tekerlek, kedi pilot. Burun -Z yönüne bakar.
import { THREE, U, fx, canvasTex, rng, clamp, noise } from './core.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/* Uçak ve platform malzemesi: PBR + ince kullanım izi (pürüzlülük ve normal oynaması). Parlak boyada vernik katmanı (clearcoat) vardır. */
const WEAR = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vOb=position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb; uniform sampler2D tN; float gw;')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n gw=texture2D(tN,vOb.xz*.23+vOb.y*.11).a*.55+texture2D(tN,vOb.zy*.9+vOb.x*.31).g*.45; roughnessFactor=clamp(roughnessFactor*(.80+.42*gw),.04,1.);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+(texture2D(tN,vOb.xz*1.7+vOb.y).rga-.5)*.10*roughnessFactor);');
};
const std = (o, key = 'std', patch) => {
  const q = { roughness: 0.45, metalness: 0, ...o }, gloss = q.roughness > 0.06 && q.roughness <= 0.5 && q.metalness < 0.7 && !q.transparent;
  const M = gloss ? new THREE.MeshPhysicalMaterial({ ...q, clearcoat: 0.38, clearcoatRoughness: 0.17 }) : new THREE.MeshStandardMaterial(q);
  return fx(M, (s) => { WEAR(s); if (patch) patch(s); }, key + (gloss ? 'cc' : 'w'));
};

/* ---------- geometri kurucuları ---------- */
function finishGeo(P, T, I) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  let vol = 0; const a = V(), b = V(), c = V(); for (let i = 0; i < I.length; i += 3) { a.fromArray(P, I[i] * 3); b.fromArray(P, I[i + 1] * 3); c.fromArray(P, I[i + 2] * 3); vol += a.dot(b.cross(c)); }
  if (vol < 0) for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; }
  g.setIndex(I); g.computeVertexNormals(); return g;
}
/* kesitler arası gövde: [z, merkezY, yarıGenişlik, üstYükseklik, altYükseklik, kare(2=elips)] */
function loft(S, seg = 28, sub = 5) {
  const P = [], T = [], I = [], rows = [], n = S.length, cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sub + (i === n - 2 ? 1 : 0); k++) { const t = k / sub, a = S[Math.max(i - 1, 0)], b = S[i], c = S[i + 1], d = S[Math.min(i + 2, n - 1)]; rows.push(b.map((_, j) => (j === 0 ? b[0] + (c[0] - b[0]) * t : j >= 2 && j <= 4 ? Math.max(0.004, cr(a[j], b[j], c[j], d[j], t)) : cr(a[j], b[j], c[j], d[j], t)))); }
  const z0 = S[0][0], z1 = S[n - 1][0];
  rows.forEach((r, j) => { for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), e = 2 / (r[5] || 2); P.push(r[2] * Math.sign(c) * Math.pow(Math.abs(c), e), r[1] + (s > 0 ? r[3] : r[4]) * Math.sign(s) * Math.pow(Math.abs(s), e), r[0]); T.push(i / seg, (r[0] - z0) / (z1 - z0)); if (j && i < seg) { const q = j * (seg + 1) + i, w = q - seg - 1; I.push(w, q, q + 1, w, q + 1, w + 1); } } });
  for (const [j, r] of [[0, rows[0]], [rows.length - 1, rows[rows.length - 1]]]) { const c = P.length / 3; P.push(0, r[1], r[0]); T.push(0.5, j ? 1 : 0); for (let i = 0; i < seg; i++) { const q = j * (seg + 1) + i; j ? I.push(c, q + 1, q) : I.push(c, q, q + 1); } }
  const g = finishGeo(P, T, I), N = g.attributes.normal; for (let j = 0; j < rows.length; j++) { const a = j * (seg + 1), b = a + seg, v = V(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } return g;
}
/* kanat: istasyonlar {s:açıklık, y, z:hücum kenarı, c:veter, t:kalınlık oranı}. up=true → dikey yüzey */
function wing(S, { up = false, mirror = !up, x = 0, camber = 0.02 } = {}) {
  const prof = [], n = 9; for (let i = 0; i <= n; i++) { const u = 0.5 + 0.5 * Math.cos((i / n) * Math.PI); prof.push([u, 1]); } for (let i = 1; i <= n; i++) { const u = 0.5 - 0.5 * Math.cos((i / n) * Math.PI); prof.push([u, -1]); }
  const th = (u) => 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1015 * u ** 4), out = [];
  for (const side of mirror ? [1, -1] : [1]) {
    const P = [], T = [], I = [], m = prof.length;
    S.forEach((s, j) => { prof.forEach(([u, d], i) => { const h = th(u) * s.t * s.c * d + (up ? 0 : camber * s.c * 4 * u * (1 - u)); if (up) P.push(x + (s.y || 0) + h, s.s, s.z + u * s.c); else P.push(side * s.s, s.y + h, s.z + u * s.c); T.push(u, j / (S.length - 1)); if (j && i < m - 1) { const q = j * m + i, w = q - m; I.push(w, q, q + 1, w, q + 1, w + 1); } }); });
    for (const j of [0, S.length - 1]) for (let i = 0; i < n; i++) { const a = j * m + i, b = j * m + i + 1, c = j * m + m - 1 - i, d = c - 1; j ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); }
    out.push(finishGeo(P, T, I));
  }
  return out;
}
const taper = (g, f) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const [x, y, z] = f(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, x, y, z); } g.computeVertexNormals(); return g; };
const slab = (z0, w0, b0, t0, z1, w1, b1, t1) => taper(new THREE.BoxGeometry(1, 1, 1), (x, y, z) => { const k = z + 0.5; return [x * (w0 + (w1 - w0) * k), (y + 0.5) * ((t0 - b0) + ((t1 - b1) - (t0 - b0)) * k) + b0 + (b1 - b0) * k, z0 + (z1 - z0) * k]; });
const rod = (a, b, r = 0.04, s = 6) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r, r, d.length(), s); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g; };
const lathe = (pts, s = 24) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), s).rotateX(Math.PI / 2); // eksen +Z

/* ---------- boya dokuları ---------- */
function skin(draw, W = 1024, H = 1024) { const t = canvasTex(W, H, draw); t.flipY = false; t.needsUpdate = true; return t; }
const grime = (c, W, H, n = 2600, a = 0.05) => { const r = rng(W + n); for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${r() < 0.55 ? '20,20,30' : '255,255,255'},${r() * a})`; const s = 1 + r() * 5; c.fillRect(r() * W, r() * H, s, s * (1 + r() * 4)); } };
const panel = (c, W, H, vs, us, col = 'rgba(10,14,24,.34)') => { c.strokeStyle = col; c.lineWidth = 2; for (const v of vs) { c.beginPath(); c.moveTo(0, v * H); c.lineTo(W, v * H); c.stroke(); } for (const [u, a, b] of us) { c.beginPath(); c.moveTo(u * W, a * H); c.lineTo(u * W, b * H); c.stroke(); } c.fillStyle = col; for (const v of vs) for (let i = 0; i < 90; i++) { c.fillRect((i / 90) * W, v * H + 5, 2, 2); c.fillRect((i / 90) * W, v * H - 7, 2, 2); } };
const cardTex = (print) => canvasTex(512, 512, (c, W, H) => {
  c.fillStyle = '#c4935a'; c.fillRect(0, 0, W, H); const r = rng(3); for (let i = 0; i < 5200; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '90,55,20' : '255,225,170'},${r() * 0.13})`; c.fillRect(r() * W, r() * H, 1 + r() * 14, 1.4); }
  for (let y = 0; y < H; y += 9) { c.fillStyle = 'rgba(80,45,10,.05)'; c.fillRect(0, y, W, 3); }
  if (print) { c.fillStyle = '#4a2c12'; c.strokeStyle = '#4a2c12'; c.lineWidth = 9; c.font = '900 62px "Baloo 2",sans-serif'; c.textAlign = 'center'; c.fillText('DİKKAT', 256, 300); c.font = '900 40px "Baloo 2",sans-serif'; c.fillText('UÇAR', 256, 348); for (const x of [90, 420]) { c.beginPath(); c.moveTo(x, 420); c.lineTo(x, 350); c.moveTo(x - 24, 376); c.lineTo(x, 346); c.lineTo(x + 24, 376); c.stroke(); } }
  c.fillStyle = 'rgba(232,212,164,.62)'; c.fillRect(0, 34, W, 58); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(0, 36, W, 8);
});

/* ---------- ortak parçalar ---------- */
const FLAME = (col, core) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, p: { value: 0 }, c: { value: new THREE.Color(col) }, k: { value: new THREE.Color(core) }, tN: U.tN },
  vertexShader: 'varying vec2 vUv; varying float vF; uniform float p,uTime; void main(){ vUv=uv; vec3 q=position; q.z*=(.25+p)*(1.+.08*sin(uTime*70.)); vec4 m=modelViewMatrix*vec4(q,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz))); gl_Position=projectionMatrix*m; }',
  fragmentShader: 'varying vec2 vUv; varying float vF; uniform float p,uTime; uniform vec3 c,k; uniform sampler2D tN; void main(){ float l=clamp(vUv.y,0.,1.); float n=texture2D(tN,vec2(vUv.x*.5,l*.3-uTime*1.6)).r; float a=pow(1.-l,1.4)*(.35+1.1*n)*pow(clamp(vF,0.,1.),.8)*min(p*1.6,1.); float d=.6+.4*sin(l*38.-uTime*6.); vec3 o=mix(c,k,pow(1.-l,3.)*.9)*d; gl_FragColor=vec4(o*a*2.3,a); }',
});
function flame(b, x, y, z, r, len, col = 0xff7a22, core = 0xfff0c8) { const g = new THREE.CylinderGeometry(r, r * 0.12, len, 14, 6, true); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); g.rotateX(-Math.PI / 2).translate(0, 0, len / 2); const m = new THREE.Mesh(g, FLAME(col, core)); m.position.set(x, y, z); m.renderOrder = 6; b.g.add(m); return m; }
let blurT; const blurTex = () => (blurT ||= canvasTex(256, 256, (c, W) => { for (let i = 0; i < 120; i++) { const a = (i / 120) * 6.2832, k = Math.pow(0.5 + 0.5 * Math.cos(a * 4), 2); c.fillStyle = `rgba(255,255,255,${0.06 + k * 0.42})`; c.beginPath(); c.moveTo(W / 2, W / 2); c.arc(W / 2, W / 2, W / 2 - 2, a, a + 0.0535); c.fill(); } c.globalCompositeOperation = 'destination-out'; const q = c.createRadialGradient(W / 2, W / 2, 10, W / 2, W / 2, W / 2); q.addColorStop(0, 'rgba(0,0,0,.7)'); q.addColorStop(0.3, 'rgba(0,0,0,.1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(0, 0, W, W); }));
function prop(b, z, y, r, n, mat, { tip, dir = 1, w = 0.24, x = 0 } = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); const bl = new THREE.Group();
  for (let i = 0; i < n; i++) { const q = taper(new THREE.BoxGeometry(1, 1, 1, 2, 8, 1), (a, bb, c) => { const t = bb + 0.5, ch = w * r * (0.55 + 1.6 * t * (1 - t * 0.72)), tw = (0.95 - t * 0.72) * dir, X = a * ch, Z = c * 0.05 * r * (1 - t * 0.6); return [X * Math.cos(tw) - Z * Math.sin(tw), t * r, X * Math.sin(tw) + Z * Math.cos(tw)]; }); const m = new THREE.Mesh(q, mat); m.rotation.z = (i / n) * Math.PI * 2; m.castShadow = true; bl.add(m); if (tip) { const u = new THREE.Mesh(new THREE.BoxGeometry(w * r * 0.62, r * 0.13, 0.05), tip); u.position.y = r * 0.93; u.rotation.y = 0.25 * dir; m.add(u); } }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r * 1.01, 40), new THREE.MeshBasicMaterial({ map: blurTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0xd8dde6 })); disc.renderOrder = 6; disc.visible = false; g.add(bl, disc); b.g.add(g); b.props.push({ g, bl, disc, dir }); return g;
}
const glass = () => std({ color: 0x0b1a2c, roughness: 0.04, metalness: 0.35, envMapIntensity: 1.6 });
const rubber = () => std({ color: 0x17181b, roughness: 0.85 });
function wheel(b, x, y, z, r, w = 0.24, hub = 0xdfe3e8) { b.add(new THREE.TorusGeometry(r * 0.72, r * 0.3, 10, 22).rotateY(Math.PI / 2).translate(x, y, z), rubber()); b.add(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w, 16).rotateZ(Math.PI / 2).translate(x, y, z), std({ color: hub, roughness: 0.35, metalness: 0.5 })); }

/* Pilot: gözlüklü turuncu kedi */
function pilot(b, y, z, s = 1, scarf = true) {
  const g = new THREE.Group(); g.position.set(0, y, z); g.scale.setScalar(s); const fur = std({ color: 0xf0913a, roughness: 0.8 }), cream = std({ color: 0xffe7c9, roughness: 0.85 }), hat = std({ color: 0x5b3420, roughness: 0.6 }), red = std({ color: 0xe5322b, roughness: 0.75, side: THREE.DoubleSide }, 'scarf', (q) => { q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n float k=max(position.z-.1,0.); transformed.y+=sin(position.z*4.-uTime*15.)*.16*k; transformed.x+=sin(position.z*3.-uTime*11.)*.13*k;'); });
  const add = (geo, m) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; g.add(q); return q; };
  add(new THREE.SphereGeometry(0.4, 20, 16).scale(1, 0.92, 0.95).translate(0, 0.42, 0), fur); add(new THREE.SphereGeometry(0.42, 20, 12, 0, 6.3, 0, 1.45).scale(1, 0.98, 1.02).translate(0, 0.44, 0.02), hat);
  for (const x of [-1, 1]) { add(new THREE.ConeGeometry(0.15, 0.28, 4).rotateZ(-x * 0.3).translate(x * 0.24, 0.86, 0.02), fur); add(new THREE.TorusGeometry(0.135, 0.04, 8, 18).translate(x * 0.155, 0.48, -0.37), std({ color: 0xc9a24a, metalness: 0.9, roughness: 0.25 })); add(new THREE.CircleGeometry(0.13, 18).rotateY(Math.PI).translate(x * 0.155, 0.48, -0.385), glass()); }
  add(new THREE.SphereGeometry(0.17, 14, 10).scale(1.1, 0.75, 0.7).translate(0, 0.3, -0.33), cream); add(new THREE.SphereGeometry(0.045, 8, 6).translate(0, 0.36, -0.46), std({ color: 0xd8566a }));
  add(new THREE.CapsuleGeometry(0.3, 0.3, 4, 12).translate(0, -0.12, 0.04), std({ color: 0x6e4527, roughness: 0.7 }));
  add(new THREE.TorusGeometry(0.27, 0.09, 8, 18).rotateX(Math.PI / 2).translate(0, 0.08, 0), red); if (scarf) { const r = new THREE.PlaneGeometry(0.24, 1.7, 1, 12).rotateX(-Math.PI / 2).translate(0.12, 0.14, 1.05); add(r, red); add(r.clone().scale(1, 1, 0.75).translate(-0.24, 0.02, 0), red); }
  b.g.add(g); return g;
}

class Build {
  constructor() { this.g = new THREE.Group(); this.props = []; this.flames = []; this.tips = [V(4, 0, 1)]; this.boost = V(1.8, -0.3, 0.4); this.tank = null; this.tail = V(0, 0, 3); this.r = 1; }
  add(geo, mat, sh = true) { for (const q of Array.isArray(geo) ? geo : [geo]) { const m = new THREE.Mesh(q, mat); m.castShadow = sh; m.receiveShadow = sh; this.g.add(m); } return this; }
}

export { THREE, U, fx, canvasTex, rng, clamp, noise, V, std, finishGeo, loft, wing, taper, slab, rod, lathe, skin, grime, panel, cardTex, FLAME, flame, prop, glass, rubber, wheel, pilot, Build, blurTex };
