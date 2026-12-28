// atmo.js — atmosferik saçılım: Rayleigh (hava molekülleri), Mie (toz ve nem) ve ozon soğurması
// Gökyüzü gölgelendiricisi bu integrali bir kez pişirir. Aynı hesap burada JS ile de yapılır ki uzaklık pusunun rengi gökle birebir otursun.
import { THREE, U, INSCAT, clamp } from './core.js';

/* Bölüm başına hava. w: fiziksel göğün payı (kalanı bölümün kendi paleti), turb: toz/nem, g: Mie yönlülüğü */
const AIR = {
  vadi: { w: 0.6, turb: 1.3 }, ada: { w: 0.55, turb: 0.9 }, istanbul: { w: 0.5, turb: 2.6 }, kanyon: { w: 0.34, turb: 5 }, kahire: { w: 0.62, turb: 5.5 }, buzul: { w: 0.34, turb: 1.2 },
  paris: { w: 0.55, turb: 2 }, tokyo: { w: 0.28, turb: 3 }, newyork: { w: 0.6, turb: 1.2 }, dubai: { w: 0.4, turb: 6 }, neon: { w: 0, turb: 1 },
};
export const airOf = (m) => AIR[m.id] || { w: 0.6, turb: 2 };

/* km ve km⁻¹ birimleri; değerler Bruneton 2017 atmosfer modelindendir */
const RG = 6360, RA = 6440, BR = [5.802e-3, 13.558e-3, 33.1e-3], BM = 3.996e-3, BO = [0.65e-3, 1.881e-3, 0.085e-3];
export const SCATTER = `
const float Rg=6360., Ra=6440.; const vec3 bR=vec3(5.802e-3,13.558e-3,33.1e-3), bO=vec3(.65e-3,1.881e-3,.085e-3); const float bM=3.996e-3;
float rs(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, q=b*b-c; return q<0.?-1.:-b+sqrt(q); }
vec3 airD(float h){ return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.)); }
vec3 airT(vec3 od, float tb){ return exp(-(bR*od.x+bM*1.11*tb*od.y+bO*od.z)); }
vec3 airSun(vec3 p, vec3 s, float tb){ float L=rs(p,s,Ra)/8.; vec3 od=vec3(0.); for(int i=0;i<8;i++) od+=airD(length(p+s*L*(float(i)+.5))-Rg)*L; return airT(od,tb); }
/* bakış yönünde biriken ışık (tek saçılım + çoklu saçılım yaklaşığı) */
vec3 atmo(vec3 d, vec3 s, float tb){ d.y=max(d.y,.002); d=normalize(d); vec3 o=vec3(0.,Rg+.08,0.); float L=rs(o,d,Ra), c=dot(d,s); vec3 od=vec3(0.), R=vec3(0.), M=vec3(0.), A=vec3(0.); float t0=0.;
  for(int i=0;i<24;i++){ float q=(float(i)+1.)/24.; float t1=L*q*q, dt=t1-t0; vec3 p=o+d*(t0+dt*.5); vec3 a=airD(length(p)-Rg)*dt; od+=a; vec3 T=airT(od,tb)*airSun(p,s,tb); R+=T*a.x; M+=T*a.y; A+=airT(od*.6,tb)*(bR*a.x+bM*tb*a.y); t0=t1; }
  float g=.78, pr=.0597*(1.+c*c), pm=.1194*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));
  return R*bR*pr+M*bM*tb*pm+A*airSun(o,vec3(s.x,max(s.y,.2),s.z),tb)*.030; }`;

const rs = (o, d, r) => { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], q = b * b - (o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - r * r); return q < 0 ? -1 : -b + Math.sqrt(q); };
const airD = (h) => [Math.exp(-h / 8), Math.exp(-h / 1.2), Math.max(0, 1 - Math.abs(h - 25) / 15)];
const airT = (od, tb, k = 1) => [0, 1, 2].map((i) => Math.exp(-(BR[i] * od[0] + BM * 1.11 * tb * od[1] + BO[i] * od[2]) * k));
const at = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], alt = (p) => Math.hypot(...p) - RG;
function sunT(p, s, tb) { const L = rs(p, s, RA) / 8, od = [0, 0, 0]; for (let i = 0; i < 8; i++) { const a = airD(alt(at(p, s, L * (i + 0.5)))); for (let k = 0; k < 3; k++) od[k] += a[k] * L; } return airT(od, tb); }
export function atmoJS(d, s, tb) {
  const n = Math.hypot(d[0], Math.max(d[1], 0.002), d[2]); d = [d[0] / n, Math.max(d[1], 0.002) / n, d[2] / n]; const o = [0, RG + 0.08, 0], L = rs(o, d, RA), c = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], od = [0, 0, 0], R = [0, 0, 0], M = [0, 0, 0], A = [0, 0, 0]; let t0 = 0;
  for (let i = 0; i < 24; i++) { const q = (i + 1) / 24, t1 = L * q * q, dt = t1 - t0, p = at(o, d, t0 + dt / 2), a = airD(alt(p)).map((v) => v * dt); for (let k = 0; k < 3; k++) od[k] += a[k]; const T = airT(od, tb), S = sunT(p, s, tb), Q = airT(od, tb, 0.6); for (let k = 0; k < 3; k++) { R[k] += T[k] * S[k] * a[0]; M[k] += T[k] * S[k] * a[1]; A[k] += Q[k] * (BR[k] * a[0] + BM * tb * a[1]); } t0 = t1; }
  const g = 0.78, pr = 0.0597 * (1 + c * c), pm = (0.1194 * (1 - g * g) * (1 + c * c)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * c, 1.5)), S = sunT(o, [s[0], Math.max(s[1], 0.2), s[2]], tb);
  return [0, 1, 2].map((k) => R[k] * BR[k] * pr + M[k] * BM * tb * pm + A[k] * S[k] * 0.03);
}

const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
/* Bölümün pus ve saçılım değerlerini hesaplar, ortak uniform'lara yazar. sk: fiziksel göğü paletin parlaklığına getiren çarpan */
export function setAir(m, fog) {
  const a = airOf(m), s = m.sun.toArray(), h = Math.hypot(s[0], s[2]) || 1, side = [s[2] / h, 0.06, -s[0] / h], to = [s[0] / h, 0.05, s[2] / h], up = [0, 1, 0];
  const P = (d) => atmoJS(d, s, a.turb), hor = new THREE.Color(m.hor), zen = new THREE.Color(m.zen), pS = P(side), pU = P(up), sk = Math.sqrt((lum(hor.toArray()) / lum(pS)) * (lum(zen.toArray()) * 1.15 / lum(pU)));
  const mixC = (hex, p, w, cap) => { const c = new THREE.Color(hex), k = Math.min(1, (cap * lum(c.toArray())) / Math.max(lum(p) * sk, 1e-6)); return c.lerp(new THREE.Color(p[0] * sk * k, p[1] * sk * k, p[2] * sk * k), w); };
  m.fogC = mixC(m.fog, pS, a.w * 0.7, 1.1); m.fogS = mixC(m.fogSun, P(to), a.w * 0.6, 1.2); m.horC = m.fogC.clone().lerp(hor, 0.5);
  fog.color.copy(m.fogC); fog.density = m.fogDen; U.uFogSun.value.copy(m.fogS); U.uFogH.value = m.fogH;
  const d = clamp(a.turb / 6, 0, 1), n = m.night ? 0.4 : 1; // tozlu havada sönüm renksizleşir
  U.uFogX.value.set(1 - 0.2 * (1 - d) * n, 1 - 0.03 * n, 1 + 0.26 * (1 - d * 0.7) * n); U.uFogR.value.set(1 - 0.3 * (1 - d * 0.75) * n, 1 - 0.1 * (1 - d * 0.6) * n, 1 + 0.2 * (1 - d) * n);
  return { ...a, sk };
}
export { INSCAT };
