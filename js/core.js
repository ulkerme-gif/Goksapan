// core.js — ortak araçlar: gürültü, rastgelelik, geometri birleştirme, malzeme yardımcıları
import * as THREE from '../vendor/three.min.js';
export { THREE };

/* ---------- paylaşılan uniform'lar (tüm malzemeler aynı nesneyi kullanır) ---------- */
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
  uFogSun: { value: new THREE.Color(1, 0.8, 0.6) },
  uFogH: { value: 0.004 },          // sisin yükseklikle azalması
  tN: { value: null },              // döşenebilir gürültü dokusu
  tSky: { value: null },            // pişirilmiş gökyüzü küpü
  uWind: { value: 1 },
  uLit: { value: 0 },               // şehir ışıkları: 0 gündüz, 1 gece
  uFogX: { value: new THREE.Vector3(0.84, 0.98, 1.2) },   // renk başına sönüm: mavi ışık daha çabuk dağılır (Rayleigh)
  uFogR: { value: new THREE.Vector3(0.74, 0.92, 1.16) },  // yakın pusun rengi: tek saçılım mavisi
  tP: { value: null },              // PBR doku dizisi (pbr.js)
  uCS: { value: new THREE.Vector4(200, 360, 0.5, 0) },    // bulut katı: alt, üst, örtü eşiği, gölge gücü
  uCW: { value: new THREE.Vector2() },                    // bulutların rüzgârla kayması
  uWave: { value: 1 },              // dalga boyu çarpanı (yükseklik)
};
/* Grafik kademesi: 0 düşük, 1 orta, 2 yüksek. Gölgelendiricilere GSQ olarak geçer. */
export const GFX = { q: 2 };

/* ---------- uzaklık pusu (aerial perspective) ----------
   Işık yol boyunca hem söner hem saçılır: sönüm her renkte ayrı (uFogX), saçılan ışık Rayleigh mavisi ile
   güneş yönündeki Mie parlamasının toplamı. Yoğunluk yükseklikle üstel azalır ve integrali tam alınır. */
export const INSCAT = `
float gsMie(float s){ return pow(.16/(1.36-1.2*s),1.5)*.8; }`; // Henyey–Greenstein, g = 0.6
THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
varying vec3 vFogW;
#endif
`;
THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
vFogW = mvPosition.xyz * mat3(viewMatrix);
#endif
`;
THREE.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
varying vec3 vFogW;
uniform vec3 fogColor; uniform float fogDensity;
uniform vec3 uSunDir; uniform vec3 uFogSun, uFogX, uFogR; uniform float uFogH;
${INSCAT}
vec3 gsFogV(vec3 col, vec3 v){
  float d = length(v); vec3 dir = v / max(d, .001);
  float a = max(cameraPosition.y, 0.) * uFogH, b = max(cameraPosition.y + v.y, 0.) * uFogH, k = b - a;
  float hi = abs(k) < .002 ? exp(-a) : (exp(-a) - exp(-b)) / k;
  float od = pow(d * fogDensity * hi, 1.6) + 5. * smoothstep(2650., 3300., d);
  vec3 T = exp(-od * uFogX);
  vec3 fc = mix(fogColor, uFogSun, gsMie(dot(dir, uSunDir)));
  fc *= mix(uFogR, vec3(1.), clamp(od * 1.1, 0., 1.));
  return col * T + fc * (1. - T);
}
vec3 gsFog(vec3 col){ return gsFogV(col, vFogW); }
#endif
`;
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
gl_FragColor.rgb = gsFog(gl_FragColor.rgb);
#endif
`;

/* Malzemeye ortak uniform'ları + isteğe bağlı GLSL yaması ekler */
export function fx(mat, patch, key = '') {
  mat.onBeforeCompile = (s) => {
    for (const k in U) s.uniforms[k] = U[k];
    if (patch) patch(s);
    s.fragmentShader = `#define GSQ ${GFX.q}\n` + s.fragmentShader;
  };
  mat.customProgramCacheKey = () => key + (patch ? patch.toString().length : '') + '|' + GFX.q;
  return mat;
}

/* Bulutların yere düşen gölgesi: bulut katıyla aynı örtü haritasından okunur, yalnız güneş ışığını keser */
export const COVER = `
uniform vec4 uCS; uniform vec2 uCW;
float gsCover(vec2 q){ q += uCW; return smoothstep(uCS.z, uCS.z + .15, texture2D(tN, q * .00023).r * .66 + texture2D(tN, q * .00091 + .37).r * .34); }`;
export function cloudShade(s) {
  s.fragmentShader = s.fragmentShader.replace('void main() {', `${COVER}\nvoid main() {`)
    .replace('#include <lights_fragment_maps>', `
#ifdef USE_FOG
  if (uCS.w > .01) { vec3 gP = vFogW + cameraPosition; float gS = 1. - uCS.w * gsCover(gP.xz + uSunDir.xz / max(uSunDir.y, .12) * (uCS.x + 40. - gP.y)); reflectedLight.directDiffuse *= gS; reflectedLight.directSpecular *= gS; }
#endif
#include <lights_fragment_maps>`);
}

/* ---------- rastgelelik ---------- */
export function rng(seed) {
  let a = (seed * 2654435761) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));

/* ---------- Perlin gürültüsü ---------- */
const PERM = new Uint8Array(512);
{ const r = rng(77), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const GX = new Float32Array(256), GY = new Float32Array(256);
for (let i = 0; i < 256; i++) { const a = (i / 256) * Math.PI * 2 * 7.13; GX[i] = Math.cos(a) * 1.5; GY[i] = Math.sin(a) * 1.5; }
export function noise(x, y, per = 256) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const m = (v) => ((v % per) + per) % per & 255;
  const x0 = m(xi), x1 = m(xi + 1), y0 = m(yi), y1 = m(yi + 1);
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = PERM[PERM[x0] + y0], b = PERM[PERM[x1] + y0], c = PERM[PERM[x0] + y1], d = PERM[PERM[x1] + y1];
  const n00 = GX[a] * fx + GY[a] * fy, n10 = GX[b] * (fx - 1) + GY[b] * fy;
  const n01 = GX[c] * fx + GY[c] * (fy - 1), n11 = GX[d] * (fx - 1) + GY[d] * (fy - 1);
  const p = n00 + (n10 - n00) * u, q = n01 + (n11 - n01) * u;
  return p + (q - p) * v;
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; a *= 0.5; }
  return s;
}
export function ridge(x, y, oct = 4) {
  let s = 0, a = 0.5, w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(noise(x, y)) * 1.7; n = n < 0 ? 0 : n * n;
    s += n * a * w; w = clamp(n * 1.6, 0, 1); x = x * 2.1 + 31.4; y = y * 2.1 + 11.8; a *= 0.5;
  }
  return s;
}

/* ---------- döşenebilir RGBA gürültü dokusu: R fbm, G tane, B hücre, A sırt ---------- */
export function makeNoiseTex(N = 256) {
  const d = new Uint8Array(N * N * 4), r = rng(5);
  const C = 14, pts = [];
  for (let i = 0; i < C * C; i++) pts.push(r(), r());
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    let f = 0, a = 0.5, p = 4, rd = 0;
    for (let o = 0; o < 5; o++) { const n = noise(u * p + o * 7, v * p + o * 3, p); f += n * a; rd += (1 - Math.abs(n) * 1.8) * a; p *= 2; a *= 0.5; }
    let best = 9; const cx = Math.floor(u * C), cy = Math.floor(v * C);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const gx = (cx + ox + C) % C, gy = (cy + oy + C) % C, k = (gy * C + gx) * 2;
      const dx = cx + ox + pts[k] - u * C, dy = cy + oy + pts[k + 1] - v * C; best = Math.min(best, dx * dx + dy * dy);
    }
    d[i] = clamp(f * 0.62 + 0.5, 0, 1) * 255;
    d[i + 1] = clamp(0.5 + noise(u * 64, v * 64, 64) * 0.35 + (r() - 0.5) * 0.45, 0, 1) * 255;
    d[i + 2] = clamp(Math.sqrt(best), 0, 1) * 255;
    d[i + 3] = clamp(rd, 0, 1) * 255;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/* ---------- geometri: köşe renkli parçaları tek geometride birleştir ---------- */
const _c = new THREE.Color();
export function tint(geo, col, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo, n = g.attributes.position.count, a = new Float32Array(n * 3), p = g.attributes.position;
  for (let i = 0; i < n; i++) {
    _c.set(col); if (fn) fn(_c, p.getX(i), p.getY(i), p.getZ(i), i);
    a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export function merge(list) {
  let n = 0; list = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), T = new Float32Array(n * 2);
  let o = 0;
  for (const g of list) {
    const a = g.attributes, k = a.position.count;
    P.set(a.position.array.subarray(0, k * 3), o * 3); if (a.normal) N.set(a.normal.array.subarray(0, k * 3), o * 3);
    if (a.color) C.set(a.color.array.subarray(0, k * 3), o * 3); else C.fill(1, o * 3, (o + k) * 3);
    if (a.uv) T.set(a.uv.array.subarray(0, k * 2), o * 2);
    o += k;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2));
  return g;
}
export const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
export const cyl = (r0, r1, h, s = 8, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(r0, r1, h, s, 1).translate(x, y, z);

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
