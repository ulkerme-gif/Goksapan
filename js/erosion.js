// erosion.js — erozyon gürültüsü: yamaçtan aşağı akan suyun oyduğu, dallanan oluklar
// Yöntem: her oktavda o noktadaki eğim bulunur, eğime dik yönde dalgalanan şeritler hücre hücre yerleştirilip harmanlanır.
// Şeritler böylece hep yokuş aşağı uzanır. Oluğun kendi eğimi bir sonraki oktavın yönüne eklendiği için kollar ana oluğa bağlanır.
// Büyük oluklar arazinin kendisine (JS), küçükleri piksel başına (GLSL) işlenir; ikisi aynı işlevdir.
import { sstep } from './core.js';

const TAU = Math.PI * 2, G = [0, 0, 0];
const hash = (x, y, k) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(k, 2147483647 / 7 | 0) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/* tek oktav: değer (-1 oluk dibi … 1 sırt) ve türevi. (gx,gz) o noktadaki eğim */
function gully(x, z, gx, gz) {
  const l = Math.hypot(gx, gz) || 1, sx = (-gz / l) * TAU, sz = (gx / l) * TAU, ix = Math.floor(x), iz = Math.floor(z); let c = 0, s = 0, w = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const X = ix + i, Z = iz + j, vx = x - X - 0.15 - 0.7 * hash(X, Z, 1), vz = z - Z - 0.15 - 0.7 * hash(X, Z, 2), r = vx * vx + vz * vz; if (r > 2.2) continue;
    const e = Math.exp(-r * 2.4), p = vx * sx + vz * sz; c += Math.cos(p) * e; s += Math.sin(p) * e; w += e;
  }
  w = 1 / Math.max(w, 1e-4); G[0] = c * w; G[1] = -s * w * sx; G[2] = -s * w * sz;
}

/* h: ham yükseklik işlevi, o: { a: derinlik (m), f: ilk oluk genişliği (m), n: oktav, m(x,d,h): 0..1 maske }.
   Yalnız oyar, hiç yükseltmez; uçuş koridoruna yeni engel çıkarmaz. */
export function erode(H, h, x, d, o) {
  const k = o.m(x, d, h); if (k < 0.01) return h;
  const e = 7; let gx = (H(x + e, d) - h) / e, gz = (H(x, d + e) - h) / e; const s = sstep(0.1, 0.55, Math.hypot(gx, gz)) * k; if (s < 0.01) return h;
  let f = 1 / o.f, a = o.a, cut = 0;
  for (let i = 0; i < (o.n || 2); i++) { gully(x * f + i * 7.3, d * f - i * 3.1, gx, gz); cut += a * (0.5 - 0.5 * G[0]); gx += G[1] * f * a * 0.5; gz += G[2] * f * a * 0.5; f *= 2.1; a *= 0.48; }
  return h - cut * s;
}

/* Aynı işlevin piksel sürümü. gsErode → x: sırt/oluk (-1..1), yz: yükseklik türevi, w: etki */
export const EROSION = `
vec2 eh(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
vec3 gully(vec2 p, vec2 g){ vec2 sd=vec2(-g.y,g.x)/max(length(g),1e-4)*6.2832; vec2 ip=floor(p); vec3 a=vec3(0.);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 c=ip+vec2(float(i),float(j)); vec2 v=p-c-.15-.7*eh(c); float r=dot(v,v); float e=exp(-r*2.4), ph=dot(v,sd); a+=vec3(cos(ph),sin(ph),1.)*e; }
  a.xy/=a.z; return vec3(a.x,-a.y*sd); }
vec4 gsErode(vec3 p, vec3 n, float k, float px){
  vec2 g=-n.xz/max(n.y,.12); float s=smoothstep(.13,.5,length(g))*k; if(s<.01) return vec4(0.);
  float f=1./44., a=6.4, h=0., m=0.; vec2 dv=vec2(0.);
  for(int i=0;i<(GSQ+1);i++){ float fd=1.-smoothstep(.16,.42,px*f); if(fd<.01) break; vec3 q=gully(p.xz*f+float(i)*11.7,g); vec2 dq=q.yz*f*a; float w=fd*(i==0?1.:i==1?.62:.4);
    h+=q.x*w; m+=w; dv+=dq*fd; g+=dq*.5; f*=2.15; a*=.46; }
  return vec4(m>0.?h/m:0.,dv*s,s); }`;
