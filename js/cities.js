// cities.js — gerçek şehirler: İstanbul, Kahire, Paris, Tokyo, New York, Dubai
// Her şehir: ışık, arazi, yerleşim (blocks), simge yapı listesi (init → lm) ve zemin gölgelendiricisi (albedo)
import { THREE, noise, fbm, ridge, sstep, lerp, clamp } from './core.js';
import { TORII, TRIUMPH, FRAME } from './city.js';

const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
const { abs, sin, min, max, exp, hypot, floor, PI } = Math, B = 72;

/* ---------- sokaklar, kaldırımlar, şeritler, hareketli arabalar (72 m ızgara) ---------- */
const STREET = `
vec3 cityG(vec3 p, float near2, vec3 pave, vec3 inner, float taxi, inout vec3 em){
  vec4 n3=texture2D(tN,p.xz*.13); vec2 b=vec2(mod(p.x,72.),mod(-p.z,72.)); vec2 rr=min(b,72.-b); float rd=min(rr.x,rr.y), ro=max(rr.x,rr.y);
  vec3 pv=pave*(.70+.5*n3.g); pv*=1.-.16*near2*step(.92,max(fract(p.x*.5),fract(p.z*.5)));
  vec3 c=mix(inner*(.7+.6*n3.g)*.86,pv,smoothstep(12.8,12.3,rd));
  bool nx=rr.x<rr.y; float al=nx?-p.z:p.x; float off=nx?(b.x>36.?b.x-72.:b.x):(b.y>36.?b.y-72.:b.y); float ln=floor(nx?p.x/72.+.5:-p.z/72.+.5)+(nx?0.:57.);
  float so=smoothstep(7.4,8.2,ro); vec3 as=vec3(.058,.060,.068)*(.7+.65*n3.g);
  as=mix(as,vec3(.50),step(abs(off),.13)*step(.45,fract(al/6.))*so*near2);
  as=mix(as,vec3(.42),step(abs(abs(off)-6.3),.09)*so*near2*.8);
  as=mix(as,vec3(.54),step(8.4,ro)*step(ro,11.6)*step(.48,fract(off*.62+.25))*near2);
  float dr=off>0.?1.:-1.; float sp=(8.+6.*h21(vec2(ln,dr)))*dr; float u=(al+uTime*sp)/15.; float id=floor(u); float fr=(fract(u)-.5)*15.*dr; float la=abs(off)-3.2;
  float on=step(.48,h21(vec2(id,ln*3.+dr))); float hc=h21(vec2(id+3.,ln));
  as*=1.-.62*smoothstep(3.2,2.0,abs(fr))*smoothstep(1.8,.8,abs(la+.3))*on;
  vec3 cc=hc<taxi?vec3(.86,.50,.03):hc<taxi+.22?vec3(.74):hc<taxi+.38?vec3(.045):hc<taxi+.5?vec3(.52,.035,.03):hc<taxi+.62?vec3(.05,.13,.36):vec3(.27,.29,.31);
  float bd=step(abs(fr),2.2)*step(abs(la),.94)*on; cc*=.8+.5*smoothstep(.9,.0,abs(la)); cc=mix(cc,vec3(.03,.04,.055),step(abs(fr-.1),1.35)*step(abs(la),.80)*(1.-step(abs(fr-.15),.75)*step(abs(la),.68)));
  as=mix(as,cc,bd*near2); em+=(vec3(1.,.88,.66)*smoothstep(.9,.0,length(vec2(fr+2.6,abs(la)-.6)))+vec3(1.,.05,.02)*smoothstep(.7,.0,length(vec2(fr-2.3,abs(la)-.6))))*on*uLit*2.6;
  em+=vec3(1.,.62,.28)*uLit*smoothstep(5.5,.0,abs(rd-8.6))*.13*(step(.86,sin(al*.42)*.5+.5)*6.+.35);
  c=mix(c,as,smoothstep(7.1,6.9,rd)); c*=1.-.45*smoothstep(.35,.0,abs(rd-7.3)); return c; }
vec3 rockC(vec3 p, float near2, vec3 a, vec3 b, float g){ vec2 q=vec2(p.x+p.z,p.y*1.6)*.03; vec4 r1=mix(texture2D(tN,q*.21),texture2D(tN,q),.18+.7*near2); return mix(a,b,r1.a)*(.7+.6*g); }
`;

/* ---------- blok yerleşimi: her blokta nx×nz parsel; f(x,d,w,l,zemin,eğim,|x|) bina koyar ---------- */
function blocks(c, R, o, f) {
  const m = c.w.map;
  for (let gz = Math.ceil((c.d0 - 36) / B); gz * B + 36 < c.d0 + c.len; gz++) for (let gx = -o.n; gx < o.n; gx++) {
    const x0 = gx * B + 36, d0 = gz * B + 36, ax = abs(x0), far = ax > (o.far || 420), nx = far ? 2 : o.nx, nz = far ? (o.farZ || 1) : o.nz, S = 50;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const w = S / nx, l = S / nz, x = x0 - S / 2 + w * (i + 0.5), d = d0 - S / 2 + l * (j + 0.5), r = R(), h = c.H(x, d); if (h < 2.4 || c.busy(x, d, 14)) continue; if (m.aux(x, d, h)[1] < 0.55) continue;
      const a = c.H(x - w / 2, d - l / 2), b = c.H(x + w / 2, d - l / 2), e = c.H(x - w / 2, d + l / 2), g = c.H(x + w / 2, d + l / 2), lo = min(a, b, e, g, h), hi = max(a, b, e, g, h); if (lo < 1.6 || hi - lo > (o.slope || 9)) continue;
      f(x, d, w, l, lo, hi - lo, abs(x), r);
    }
  }
}
/* sokak ağaçları */
function streetTrees(c, R, k, X, p) { for (let gz = Math.ceil((c.d0 - 36) / B); gz * B + 36 < c.d0 + c.len; gz++) for (let gx = Math.floor(-X / B); gx < X / B; gx++) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const q = R(); if (q > p) continue; const x = gx * B + 36 + s * 26.6, d = gz * B + 14 + i * 14.5 + R() * 3, h = c.H(x, d); if (h > 2.6 && !c.busy(x, d) && c.w.map.aux(x, d, h)[1] > 0.55) c.tree(k, x, h, d, 0.5 + R() * 0.16, R); } }
/* arazi üstüne rastgele ağaç: g(x,d,h) olasılık */
function scatter(c, R, k, n, X, g, s0 = 0.75, s1 = 0.6) { for (let i = 0; i < n; i++) { const x = (R() * 2 - 1) * (R() < 0.6 ? X * 0.45 : X), d = c.d0 + R() * c.len, h = c.H(x, d), kk = typeof k === 'function' ? k(R(), x, d, h) : k; if (h < 2.2 || R() > g(x, d, h) || c.busy(x, d)) continue; c.tree(kk, x, h, d, s0 + R() * s1, R); } }
const boats = (c, R, list, m, w) => { for (const [k, n, s] of list) for (let i = 0; i < n; i++) { const d = c.d0 + R() * c.len, q = (R() * 2 - 1) * (w(d) - 14), x = m.cx(d) + q; if (c.H(x, d) < -3 && !c.busy(x, d, 8)) c.put(k, x, 0, d, s * (0.9 + R() * 0.25), (R() < 0.5 ? 0 : PI) + (R() - 0.5) * 0.5, 0.92 + R() * 0.1); } };

/* ---------- simge yapı kayıtları: çarpışma kutuları ve geçiş kapıları ---------- */
const span = (k, W, H, deck, msg) => ({ k, y: 0, rx: 20, rd: 20, hit: [{ hx: W / 2 + 118, hd: 8, y0: deck - 2.4, y1: deck + 1.6 }, { x: -W / 2, hx: 3, hd: 11, y1: H }, { x: W / 2, hx: 3, hd: 11, y1: H }, { gate: W / 2 - 4, y0: 0, y1: deck - 2, msg }] });
const LM = {
  cami: { k: 'cami', rx: 40, rd: 66, hit: [{ hx: 26, hd: 26, y1: 17 }, { r: 15, y1: 38 }, { z: 44, hx: 25, hd: 19, y1: 9 }, ...[-1, 1].flatMap((x) => [-26, 27].map((z) => ({ r: 2.6, x: x * 27, z, y1: 67 })))] },
  camiS: { k: 'camiS', rx: 20, rd: 22, hit: [{ hx: 10, hd: 12, y1: 11 }, { r: 7.5, y1: 19 }, { r: 1.8, x: 11, z: 6, y1: 37 }] },
  camiK: { k: 'camiK', rx: 22, rd: 22, hit: [{ hx: 11, hd: 12, y1: 14 }, { r: 6.5, z: -2, y1: 27 }, { r: 3.2, x: 12, z: 8, y1: 43 }] },
  kule: { k: 'kule', rx: 20, rd: 20, hit: [{ r: 11, y1: 52 }, { r: 6, y1: 70 }] },
  adacik: { k: 'adacik', y: 0, rx: 26, rd: 26, hit: [{ hx: 13, hd: 7, y1: 9 }, { r: 6, x: -4, y1: 28 }] },
  kopruIst: span('kopruIst', 250, 97, 40, 'KÖPRÜ ALTI'), kopruTok: span('kopruTok', 240, 89, 36, 'KÖPRÜ ALTI'), kopruNy: span('kopruNy', 230, 89, 38, 'KÖPRÜ ALTI'),
  tasKopru: { k: 'tasKopru', y: 0, rx: 12, rd: 12, hit: [{ hx: 85, hd: 8, y0: -9, y1: 12 }] },
  piramit: { k: 'piramit', rx: 100, rd: 100, hit: [{ pyr: 92, y1: 118 }] }, piramitK: { k: 'piramitK', rx: 56, rd: 56, hit: [{ pyr: 50, y1: 64 }] },
  sfenks: { k: 'sfenks', rx: 32, rd: 48, hit: [{ hx: 9, hd: 38, y1: 12 }, { r: 8, z: 13, y1: 30 }] }, dikilitas: { k: 'dikilitas', rx: 8, rd: 8, hit: [{ r: 2.6, y1: 32 }] },
  demirKule: { k: 'demirKule', rx: 64, rd: 64, hit: [...[-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [{ x: x * 32, z: z * 32, hx: 9.5, hd: 9.5, y1: 20 }, { x: x * 23, z: z * 23, hx: 8, hd: 8, y0: 20, y1: 37 }])), { hx: 25, hd: 25, y0: 36, y1: 41 }, { hx: 18, hd: 18, y0: 41, y1: 60 }, { hx: 13, hd: 13, y0: 60, y1: 98 }, { r: 6, y0: 98, y1: 174 }, { gate: 21, y0: -4, y1: 31, msg: 'KULENİN ALTINDAN' }] },
  zafer: { k: 'zafer', rx: 44, rd: 26, hit: [{ x: -23, hx: 9.6, hd: 16, y1: 62 }, { x: 23, hx: 9.6, hd: 16, y1: 62 }, { hx: 32, hd: 16, y0: TRIUMPH.y1 + 1, y1: 63 }, { gate: TRIUMPH.hw, y0: -5, y1: TRIUMPH.y1 + 2, msg: 'ZAFER KEMERİ' }] },
  katedral: { k: 'katedral', rx: 30, rd: 70, hit: [{ hx: 18, hd: 8, y1: 48 }, { z: -30, hx: 16, hd: 32, y1: 34 }, { r: 2, z: -34, y1: 64 }] }, bazilika: { k: 'bazilika', rx: 28, rd: 40, hit: [{ hx: 18, hd: 24, y1: 20 }, { r: 10, y1: 54 }, { hx: 16, hd: 17, y1: 34 }] },
  yayinKule: { k: 'yayinKule', rx: 46, rd: 46, hit: [{ hx: 27, hd: 27, y1: 20 }, { hx: 19, hd: 19, y0: 20, y1: 46 }, { hx: 11, hd: 11, y0: 46, y1: 78 }, { r: 6, y0: 78, y1: 127 }, { r: 2.4, y0: 127, y1: 186 }] },
  pagoda: { k: 'pagoda', rx: 24, rd: 24, hit: [{ r: 11, y1: 30 }, { r: 8.5, y0: 30, y1: 46 }, { r: 1.6, y1: 58 }] }, kale: { k: 'kale', rx: 40, rd: 40, hit: [{ hx: 19, hd: 19, y1: 18 }, { hx: 14, hd: 13, y1: 32 }, { hx: 9, hd: 8, y1: 46 }] },
  torii: { k: 'torii', y: 0, rx: 36, rd: 14, hit: [{ r: 3.6, x: -29.6, y1: 48 }, { r: 3.6, x: 29.6, y1: 48 }, { hx: 41, hd: 3.4, y0: TORII.y1, y1: 53 }, { gate: TORII.hw, y0: 0, y1: TORII.y1, msg: 'TORİİ GEÇİŞİ' }] },
  heykel: { k: 'heykel', y: 0, rx: 34, rd: 34, hit: [{ hx: 13, hd: 13, y1: 41 }, { r: 7, y0: 41, y1: 82 }, { r: 2.4, x: -6.6, y0: 80, y1: 95 }] },
  deko: { k: 'deko', st: 4, tn: 0.6, rx: 38, rd: 32, hit: [{ hx: 30, hd: 22, y1: 22 }, { hx: 24, hd: 17, y1: 74 }, { hx: 19, hd: 13.5, y1: 150 }, { hx: 15, hd: 11, y1: 178 }, { r: 6, y1: 214 }, { r: 1.6, y1: 246 }] },
  deko2: { k: 'deko2', st: 4, tn: 0.92, rx: 32, rd: 32, hit: [{ hx: 22, hd: 22, y1: 40 }, { hx: 16, hd: 16, y1: 150 }, { hx: 13, hd: 13, y1: 176 }, { r: 7, y1: 200 }, { r: 1.6, y1: 247 }] },
  superKule: { k: 'superKule', st: 5, tn: 0.1, rx: 46, rd: 46, hit: [{ r: 29, y1: 85 }, { r: 23, y1: 133 }, { r: 17, y1: 183 }, { r: 12, y1: 240 }, { r: 5, y1: 288 }, { r: 2.4, y1: 349 }] },
  burgu: { k: 'burgu', st: 5, tn: 0.45, rx: 24, rd: 24, hit: [{ r: 17, y1: 177 }] }, yelken: { k: 'yelken', st: 5, tn: 0.3, y: 1, rx: 50, rd: 44, hit: [{ z: 4, hx: 27, hd: 13, y1: 78 }, { z: 0, hx: 20, hd: 10, y1: 118 }, { hx: 9, hd: 8, y1: 150 }] },
  cerceve: { k: 'cerceve', y: 0, rx: 62, rd: 24, hit: [{ x: -40.5, hx: 4.6, hd: 6, y1: 126 }, { x: 40.5, hx: 4.6, hd: 6, y1: 126 }, { hx: 45, hd: 6, y0: FRAME.y1 + 13, y1: 127 }, { gate: FRAME.hw, y0: 0, y1: FRAME.y1 + 12, msg: 'ÇERÇEVEDEN GEÇTİN' }] },
  dolapA: { k: 'dolapA', rx: 46, rd: 24, hit: [{ hx: 26, hd: 13, y1: 30 }] }, dolapC: { k: 'dolapC', rx: 0, rd: 0, hit: [{ wheel: 54, y: 0, y1: 0 }] },
};
const put = (m, k, x, d, o = {}) => m.lm.push({ ...LM[k], x, d, ...o });
const gauss = (x, d, x0, d0, r) => { const q = ((x - x0) ** 2 + (d - d0) ** 2) / (r * r); return q > 9 ? 0 : exp(-q); };

export const CITIES = [
  /* ============================ İSTANBUL ============================ */
  {
    id: 'istanbul', name: 'İstanbul', ero: { a: 14, f: 130, m: (x) => sstep(660, 820, abs(x)) }, eroG: '(1.-vAux.y)*smoothstep(40.,90.,vW.y)', when: 'Altın saat', runY: 5, dense: 200, cell: 9, rock: 0x8d8674, dust: [0.7, 0.62, 0.48], birds: 1, lit: 0.12, shade: 0.3, grade: [1.03, 1.0, 0.97],
    sun: dir(-40, 17), sunCol: 0xffcf96, sunI: 4.1, sky: 0xb4c6f0, gnd: 0x9a8468, hemiI: 1.3, envI: 0.95,
    fog: 0xe3c4a6, fogDen: 0.00042, fogH: 0.0034, fogSun: 0xffd796, zen: 0x2a5fb4, mid: 0x86aede, hor: 0xf8d7ac, cloud: 0.5, cloudLit: 0xffe6c6, cloudDark: 0x9c98ba, stars: 0, aurora: 0, sunSize: 1.4, puff: 20,
    water: { deep: 0x0a3a56, shal: 0x2f8f96, foam: 0.55, ref: 0.85, calm: 0.42 },
    cx: (d) => 48 * sin(d * 0.0016 + 0.4) + 20 * sin(d * 0.0043), w: (d) => 116 + 14 * sin(d * 0.0027),
    height(x, d) {
      const rv = abs(x - this.cx(d)), w = this.w(d); if (rv < w) return lerp(-10, 3.6, sstep(w - 13, w - 5, rv));
      const t = rv - w; let h = 3.6 + sstep(26, 250, t) * (34 + 34 * noise(x * 0.0042 + 3, d * 0.0042)) + sstep(200, 700, t) * 40 * (0.6 + noise(x * 0.002, d * 0.002 + 5)); if (abs(x) > 700) h += ridge(x * 0.0015, d * 0.0015, 4) * 90 * sstep(700, 1300, abs(x));
      return max(h, 3.4);
    },
    aux(x, d, h) { const t = abs(x - this.cx(d)) - this.w(d), g = sstep(0.05, 0.17, fbm(x * 0.0056 + 20, d * 0.0056, 3)) * sstep(20, 60, t); return [g, t > 6 ? 1 - g : 0]; },
    kinds: { bHip: 330, bFlat: 60, camiS: 3, erguvan: 34, selvi: 46, leaf: 60, vapur: 3, boat: 7, bush: 30 },
    init(R) {
      this.lm = []; const L = this.len, c = this.cx, w = this.w, side = (d, s, t) => c(d) + s * (w(d) + t);
      put(this, 'adacik', c(620) - 34, 620); put(this, 'kopruIst', c(1250), 1250); put(this, 'kopruIst', c(3150), 3150); put(this, 'kule', side(820, 1, 62), 820, { s: 1.15 });
      put(this, 'cami', side(1000, -1, 72), 1000, { rot: PI }); put(this, 'cami', side(1900, 1, 78), 1900, { s: 1.12 }); put(this, 'cami', side(2700, -1, 84), 2700, { rot: PI / 2 }); put(this, 'cami', side(3700, 1, 70), 3700, { s: 0.95, rot: PI });
      put(this, 'adacik', c(2300) + 40, 2300, { s: 0.9, rot: PI }); put(this, 'kule', side(3450, -1, 90), 3450, { s: 1.0 }); void R; void L;
    },
    place(c, R) {
      blocks(c, R, { n: 9, nx: 3, nz: 3, slope: 15, farZ: 2 }, (x, d, w, l, y, dh, ax, r) => { if (r < 0.06) return; const H = 8.5 + R() * 9 + (R() < 0.12 ? 6 : 0), k = R() < 0.84 ? 'bHip' : 'bFlat'; c.bld(k, x + (R() - 0.5) * 2, y - 1, d + (R() - 0.5) * 2, w * (0.84 + R() * 0.12), H + dh + 1, l * (0.84 + R() * 0.12), 0, R(), 0, R()); });
      for (let i = 0; i < 2; i++) { const s = R() < 0.5 ? -1 : 1, d = c.d0 + 30 + R() * 180, x = this.cx(d) + s * (this.w(d) + 60 + R() * 230), h = c.H(x, d); if (h > 5 && c.slope(x, d) < 0.5 && !c.busy(x, d, 30)) { c.put('camiS', x, h - 0.6, d, 1, floor(R() * 4) * PI / 2, 1); c.cyl(x, d, 9, h, h + 18); } }
      scatter(c, R, (r) => (r < 0.32 ? 'erguvan' : r < 0.62 ? 'selvi' : 'leaf'), 210, 800, (x, d, h) => 0.05 + 0.95 * this.aux(x, d, h)[0]);
      boats(c, R, [['vapur', 2, 1.15], ['boat', 4, 1]], this, this.w); if (c.d0 > 400 && R() < 0.3) c.balloon((R() * 2 - 1) * 110, c.d0 + R() * c.len, 84 + R() * 70, R);
    },
    glsl: STREET,
    albedo: `
      vec4 n2=texture2D(tN,p.xz*.021), n3=texture2D(tN,p.xz*.12), n4=texture2D(tN,p.xz*.5);
      vec3 g=mix(vec3(.085,.17,.035),vec3(.20,.29,.07),n2.r)*(.6+.45*n3.g+.4*n4.g*near); vec3 c=mix(g,vec3(.05,.10,.025)*(.7+.7*n3.g),a.x*.6);
      vec3 e2=vec3(0.); vec3 ct=cityG(p,near2,vec3(.36,.33,.29),mix(vec3(.30,.27,.21),vec3(.14,.20,.06),step(.6,h21(floor(p.xz/72.)))),.12,e2); float cm=smoothstep(.45,.6,a.y)*smoothstep(.55,.30,sl); c=mix(c,ct,cm); emis+=e2*cm;
      c=mix(c,rockC(p,near2,vec3(.24,.21,.17),vec3(.44,.40,.32),n3.g),smoothstep(.3,.48,sl)*step(8.,p.y));
      float qy=smoothstep(3.4,2.9,p.y)*step(-1.,p.y); c=mix(c,vec3(.46,.42,.36)*(.6+.6*n3.g)*(1.-.3*step(.9,fract(p.y*1.1))),qy); c=mix(c,vec3(.10,.14,.09),smoothstep(.5,-.4,p.y));
      float rq=smoothstep(.3,.48,sl)*step(8.,p.y); wA=vec4(1.-rq,rq,0.,0.); wB.y=max(cm,qy)*3.; 
      bump=(vec3(n3.g,0.,n4.g)-.5)*.16*near*(1.-cm);`,
  },
  /* ============================ KAHİRE ============================ */
  {
    id: 'kahire', name: 'Kahire', ero: { a: 22, f: 120, m: (x) => sstep(660, 800, abs(x)) }, eroG: '(1.-vAux.y)*smoothstep(26.,60.,vW.y)', when: 'Sıcak ikindi', runY: 6, dense: 220, cell: 10, rock: 0xb99660, dust: [0.92, 0.78, 0.52], birds: 1, lit: 0, shade: 0.12, grade: [1.05, 1.0, 0.92],
    sun: dir(56, 29), sunCol: 0xffe9bf, sunI: 4.3, sky: 0xd9dfe4, gnd: 0xb08c58, hemiI: 1.25, envI: 0.85,
    fog: 0xe6cfa4, fogDen: 0.00047, fogH: 0.003, fogSun: 0xffe8b4, zen: 0x3a7cc2, mid: 0x9cc2de, hor: 0xf0dfba, cloud: 0.26, cloudLit: 0xfff4de, cloudDark: 0xc3b49e, stars: 0, aurora: 0, sunSize: 1.4, puff: 5,
    water: { deep: 0x12484c, shal: 0x5c9070, foam: 0.25, ref: 0.8, calm: 0.3 },
    cx: (d) => 112 + 40 * sin(d * 0.0015 + 0.5) + 16 * sin(d * 0.0041), w: () => 64,
    /* 1: piramit düzlüğü (çöl), 0: şehir */
    zone: (d) => max(sstep(760, 980, d) * (1 - sstep(2620, 2840, d)), sstep(4500, 4720, d) * (1 - sstep(6350, 6550, d))),
    height(x, d) {
      const q = x - this.cx(d), rv = abs(q); if (rv < 64) return lerp(-7, 4, sstep(48, 63, rv));
      let h = 4.4; if (q < 0) { const z = this.zone(d), t = -q - 64; h += sstep(60, 200, t) * 7 * z + z * sstep(230, 520, t) * (16 + 34 * abs(noise(x * 0.004, d * 0.005 + 3)) + 5 * noise(x * 0.017, d * 0.021)); }
      const a = abs(x); if (a > 650) h += sstep(650, 1100, a) * (60 + 130 * ridge(x * 0.0016, d * 0.0016, 4)); return h;
    },
    aux(x, d, h) { const q = x - this.cx(d), rv = abs(q) - 64, z = q < 0 ? this.zone(d) : 0, green = sstep(4, 12, rv) * (1 - sstep(48 + 16 * z, 66 + 26 * z, rv)); const a = abs(x); return [green, rv > 60 ? (1 - z) * (1 - sstep(600, 700, a)) : 0]; },
    kinds: { bFlat: 230, bFlat2: 130, camiK: 3, palm: 78, bush: 40, feluka: 6, rock: 22, hut: 5 },
    init() {
      this.lm = []; const c = this.cx; const giza = (d) => { put(this, 'sfenks', -52, d + 300, { rot: 0, s: 1.15 }); put(this, 'piramit', -205, d + 560, { s: 1.12 }); put(this, 'piramit', -70, d + 900, { s: 0.98 }); put(this, 'piramit', -260, d + 1080, { s: 0.8 }); put(this, 'piramitK', -28, d + 1190); put(this, 'piramitK', -120, d + 1330, { s: 0.8 }); put(this, 'piramitK', -330, d + 1290, { s: 0.9 }); for (const s of [-1, 1]) put(this, 'dikilitas', -52 + s * 26, d + 190, { s: 1.2 }); };
      giza(900); giza(4650); for (const d of [520, 3300, 3900, 6900]) put(this, 'camiK', c(d) - 118, d, { s: 1.45 }); for (const d of [1500, 2500, 3600, 5200, 6300]) put(this, 'camiK', c(d) + 126, d, { s: 1.35, rot: PI });
    },
    place(c, R) {
      blocks(c, R, { n: 9, nx: 3, nz: 3 }, (x, d, w, l, y, dh, ax, r) => { if (r < 0.07) return; const near = sstep(40, 260, ax), H = (8 + R() * 15) * (0.75 + 0.55 * near) * (R() < 0.06 ? 1.7 : 1); c.bld(R() < 0.6 ? 'bFlat' : 'bFlat2', x, y - 1, d, w * (0.86 + R() * 0.12), H + 1, l * (0.86 + R() * 0.12), 0, R(), 1, R()); });
      for (let i = 0; i < 2; i++) { const d = c.d0 + 30 + R() * 180, x = this.cx(d) + (R() < 0.5 ? -1 : 1) * (150 + R() * 300), h = c.H(x, d); if (this.aux(x, d, h)[1] > 0.6 && !c.busy(x, d, 30)) { c.put('camiK', x, h - 0.4, d, 1.1, floor(R() * 4) * PI / 2, 1); c.cyl(x, d, 11, h, h + 26); } }
      scatter(c, R, 'palm', 190, 480, (x, d, h) => this.aux(x, d, h)[0] * 0.9 + 0.02, 0.85, 0.6);
      for (let i = 0; i < 40; i++) { const d = c.d0 + R() * c.len, x = this.cx(d) + (R() < 0.5 ? -1 : 1) * (62 + R() * 40), h = c.H(x, d); if (h > 2 && !c.busy(x, d)) c.put('bush', x, h - 0.3, d, 0.7 + R(), R() * 6, 0.9); }
      for (let i = 0; i < 20; i++) { const d = c.d0 + R() * c.len, x = -R() * 460, h = c.H(x, d); if (this.zone(d) > 0.5 && this.cx(d) - x > 160 && !c.busy(x, d)) c.put('rock', x, h - 0.5, d, 0.6 + R() * R() * 3, R() * 6, 0.9 + R() * 0.2); }
      boats(c, R, [['feluka', 5, 1.1]], this, this.w); if (c.d0 > 300 && R() < 0.42) c.balloon((R() * 2 - 1) * 140, c.d0 + R() * c.len, 60 + R() * 90, R);
    },
    glsl: STREET,
    albedo: `
      vec4 n1=texture2D(tN,p.xz*.004), n2=texture2D(tN,p.xz*.02), n3=texture2D(tN,p.xz*.12), n4=texture2D(tN,p.xz*.5);
      vec3 c=mix(vec3(.52,.36,.19),vec3(.66,.49,.28),n2.r*.6+n1.r*.5)*(.78+.24*n3.g+.18*n4.g*near); float rp=sin(p.x*.9+p.z*.45+n2.r*26.)*.5+.5; c*=mix(1.,.90+.16*rp,near);
      vec2 q=p.xz*mat2(.966,.259,-.259,.966); vec2 id=floor(q/vec2(46.,30.)); vec2 f=fract(q/vec2(46.,30.)); float h=h21(id); vec3 fl=h<.35?vec3(.10,.17,.035):h<.65?vec3(.17,.23,.05):h<.85?vec3(.27,.26,.08):vec3(.26,.17,.09); fl*=(.75+.4*n3.g)*(.84+.16*sin(q.y*2.4)*near2); fl=mix(vec3(.33,.27,.15),fl,step(.035,min(min(f.x,1.-f.x),min(f.y,1.-f.y)))); c=mix(c,fl,a.x);
      vec3 e2=vec3(0.); vec3 ct=cityG(p,near2,vec3(.52,.43,.31),vec3(.50,.40,.27),.14,e2); float cm=smoothstep(.45,.6,a.y)*smoothstep(.4,.2,sl); c=mix(c,mix(ct,c,.22),cm);
      c=mix(c,rockC(p,near2,vec3(.48,.34,.20),vec3(.74,.58,.36),n3.g),smoothstep(.22,.42,sl)*step(9.,p.y));
      c=mix(c,vec3(.27,.22,.13)*(.7+.5*n3.g),smoothstep(3.6,2.,p.y)); 
      float rq=smoothstep(.22,.42,sl)*step(9.,p.y); wA=vec4(a.x*1.5,rq*1.5,(1.-rq)*(1.-min(a.x*1.4,1.)),0.); wB=vec2(cm*.5,cm*2.);
      bump=(vec3(n3.g+rp*.2,0.,n4.g)-.5)*.2*near*(1.-cm);`,
  },
  /* ============================ PARİS ============================ */
  {
    id: 'paris', name: 'Paris', ero: { a: 10, f: 140, m: (x) => sstep(700, 900, abs(x)) }, eroG: '(1.-vAux.y)*smoothstep(40.,80.,vW.y)', when: 'Pastel sabah', runY: 6, dense: 200, cell: 9, rock: 0xb3a88f, dust: [0.8, 0.76, 0.66], birds: 1, lit: 0.1, shade: 0.32, grade: [1.02, 1.0, 1.0],
    sun: dir(36, 21), sunCol: 0xffe2bd, sunI: 3.9, sky: 0xc3d4f6, gnd: 0xa39a84, hemiI: 1.35, envI: 0.95,
    fog: 0xd2d3e0, fogDen: 0.00044, fogH: 0.0034, fogSun: 0xffe3c0, zen: 0x3f76c8, mid: 0x9cc0ec, hor: 0xf6dfd2, cloud: 0.57, cloudLit: 0xfff2e6, cloudDark: 0xa9b0ce, stars: 0, aurora: 0, sunSize: 1.2, puff: 26,
    water: { deep: 0x1d4a4c, shal: 0x5f8f80, foam: 0.2, ref: 0.9, calm: 0.3 },
    cx: (d) => 42 * sin(d * 0.0013) + 18 * sin(d * 0.0034 + 1), w: () => 56,
    hills: [[330, 4700, 150, 62], [-420, 7400, 190, 40], [360, 9900, 170, 48]],
    height(x, d) {
      const rv = abs(x - this.cx(d)); if (rv < 56) return lerp(-6, 5.6, sstep(47, 53, rv)); let h = 5.6; for (const [a, b, r, k] of this.hills) h += k * gauss(x, d, a, b, r); const a = abs(x); if (a > 650) h += sstep(650, 1200, a) * (30 + 80 * (0.5 + noise(x * 0.002, d * 0.002))); return h;
    },
    aux(x, d, h) { const rv = abs(x - this.cx(d)) - 56, g = max(sstep(0.10, 0.17, fbm(x * 0.0044 + 70, d * 0.0044, 2)), sstep(560, 660, abs(x))) * sstep(10, 20, rv); let q = 0; for (const o of this.lm || []) if (o.park && abs(d - o.d) < o.park && abs(x - o.x) < o.park * 0.62) q = 1; return [max(g, q), rv > 3 ? 1 - max(g, q) : 0]; },
    kinds: { bMans: 250, bFlat: 14, kestane: 120, bush: 34, mavna: 3, bazilika: 1 },
    init() {
      this.lm = []; const c = this.cx, S = (k, d, s, t, o) => put(this, k, c(d) + s * (56 + t), d, o);
      S('demirKule', 1500, -1, 62, { park: 175 }); S('demirKule', 7900, 1, 64, { park: 175 }); S('zafer', 2700, 1, 56, { park: 135 }); S('zafer', 6300, -1, 54, { park: 135 }); S('zafer', 9500, 1, 56, { park: 135 }); S('katedral', 3500, -1, 58, { rot: 0, s: 1.1 }); S('katedral', 8900, -1, 60, { s: 1.05 }); put(this, 'bazilika', 330, 4700, { s: 1.5 }); put(this, 'bazilika', 360, 9900, { s: 1.4 });
      for (let d = 700; d < this.len - 400; d += 620) if (!this.lm.some((o) => o.k !== 'bazilika' && abs(o.d - d) < 40)) put(this, 'tasKopru', c(d), d);
    },
    place(c, R) {
      blocks(c, R, { n: 9, nx: 2, nz: 2, slope: 13 }, (x, d, w, l, y, dh, ax, r) => { if (r < 0.03) return; const H = 17.5 + R() * 4.5; c.bld('bMans', x, y - 0.6, d, w * 0.995, H + dh, l * 0.995, 0, R(), 2, R()); });
      streetTrees(c, R, 'kestane', 230, 0.42); scatter(c, R, 'kestane', 150, 620, (x, d, h) => this.aux(x, d, h)[0] * 0.85, 0.7, 0.5);
      for (let i = 0; i < 46; i++) { const d = c.d0 + i * 5.2, s = i % 2 ? 1 : -1, x = this.cx(d) + s * 60.5, h = c.H(x, d); if (h > 4 && !c.busy(x, d)) c.tree('kestane', x, h, d, 0.52 + R() * 0.12, R); }
      boats(c, R, [['mavna', 2, 1.1]], this, this.w); if (c.d0 > 300 && R() < 0.42) c.balloon((R() * 2 - 1) * 140, c.d0 + R() * c.len, 66 + R() * 110, R);
    },
    glsl: STREET,
    albedo: `
      vec4 n2=texture2D(tN,p.xz*.021), n3=texture2D(tN,p.xz*.12), n4=texture2D(tN,p.xz*.5);
      vec3 g=mix(vec3(.10,.22,.04),vec3(.21,.34,.075),n2.r)*(.62+.42*n3.g+.4*n4.g*near); g*=.9+.2*step(.5,fract((p.x+p.z)/11.))*near2; vec2 pq=abs(fract(p.xz/72.)-.5); g=mix(g,vec3(.62,.54,.40)*(.8+.35*n3.g),max(smoothstep(.028,.022,min(pq.x,pq.y)),smoothstep(.028,.022,abs(pq.x-pq.y)))*smoothstep(13.,9.,p.y)*near2); vec3 c=g;
      vec3 e2=vec3(0.); vec3 ct=cityG(p,near2,vec3(.46,.43,.38),vec3(.40,.38,.33),.05,e2); float cm=smoothstep(.45,.6,a.y)*smoothstep(.5,.3,sl); c=mix(c,ct,cm); emis+=e2*cm;
      float qy=smoothstep(5.4,4.8,p.y)*step(-1.5,p.y); c=mix(c,vec3(.55,.50,.40)*(.6+.55*n3.g)*(1.-.28*step(.88,fract(p.y*.9))),qy); c=mix(c,vec3(.13,.16,.10),smoothstep(.8,-.4,p.y));
      float rq=smoothstep(.3,.48,sl)*step(8.,p.y); wA=vec4(1.-rq,rq,0.,0.); wB.y=max(cm,qy)*3.; 
      bump=(vec3(n3.g,0.,n4.g)-.5)*.14*near*(1.-cm);`,
  },
  /* ============================ TOKYO ============================ */
  {
    id: 'tokyo', name: 'Tokyo', ero: { a: 24, f: 150, m: (x) => sstep(700, 860, abs(x)) }, eroG: '(1.-vAux.y)*smoothstep(24.,60.,vW.y)', when: 'Kiraz akşamı', runY: 6, dense: 200, cell: 9, rock: 0x77727a, dust: [0.8, 0.7, 0.78], birds: 0, lit: 0.8, shade: 0, grade: [1.03, 0.98, 1.04], back: 'fuji', train: -216,
    sun: dir(-26, 9), sunCol: 0xff9f7e, sunI: 2.7, sky: 0xa79be8, gnd: 0x86648c, hemiI: 1.5, envI: 1.05,
    fog: 0xc295b4, fogDen: 0.00042, fogH: 0.0034, fogSun: 0xffae8c, zen: 0x202a78, mid: 0x7d6cc4, hor: 0xffb59e, cloud: 0.46, cloudLit: 0xffc0b4, cloudDark: 0x62549a, stars: 0.35, aurora: 0, sunSize: 1.8, puff: 14,
    water: { deep: 0x1d2c60, shal: 0x5f74aa, foam: 0.2, ref: 1, calm: 0.32 }, wlit: 0.75,
    cx: (d) => 46 * sin(d * 0.0012 + 2) + 18 * sin(d * 0.0037), w: () => 78,
    height(x, d) { const rv = abs(x - this.cx(d)); if (rv < 78) return lerp(-7, 5.6, sstep(69, 76, rv)); let h = 5.6; for (const o of this.lm || []) if (o.mound) h += o.mound * gauss(x, d, o.x, o.d, 95); const a = abs(x); if (a > 680) h += ridge(x * 0.0018, d * 0.0018, 4) * 170 * sstep(680, 1250, a); return h; },
    aux(x, d, h) { const rv = abs(x - this.cx(d)) - 78; let q = 0; for (const o of this.lm || []) if (o.park && abs(d - o.d) < o.park && abs(x - o.x) < o.park) q = 1; const g = max(q, sstep(0.13, 0.19, fbm(x * 0.0046 + 33, d * 0.0046, 2)) * sstep(14, 24, rv)); return [max(g, rv > 0 && rv < 13 ? 1 : 0), rv > 13 && abs(x) < 680 ? 1 - g : 0]; },
    kinds: { bFlat: 120, bFlat2: 90, bGlass: 34, sakura: 130, pine: 0, vapur: 2, ray: 6, bush: 24, lamp: 1 },
    init() {
      this.lm = []; const c = this.cx, S = (k, d, s, t, o) => put(this, k, c(d) + s * (78 + t), d, o);
      for (const d of [900, 4700, 8300, 11300]) put(this, 'torii', c(d), d, { s: 1.12 }); for (const d of [2900, 6700, 10100]) put(this, 'kopruTok', c(d), d); S('yayinKule', 2000, 1, 74, { park: 60, s: 1.12 }); S('yayinKule', 7600, 1, 78, { park: 60, s: 1.12 });
      for (const [d, s] of [[1400, -1], [3700, 1], [5600, -1], [9200, 1], [11000, -1]]) S('pagoda', d, s, 58, { park: 62, s: 1.15 }); S('kale', 4200, -1, 76, { park: 80, mound: 16, s: 1.2 }); S('kale', 8900, -1, 78, { park: 80, mound: 16, s: 1.2 });
    },
    place(c, R) {
      const rx = this.train; blocks(c, R, { n: 9, nx: 2, nz: 2 }, (x, d, w, l, y, dh, ax, r) => { if (r < 0.04 || abs(x - rx) < 20) return; const tall = sstep(90, 360, ax), H = (13 + R() * 24) * (1 + tall * 1.5) * (R() < 0.1 ? 1.8 : 1), g = H > 48 && R() < 0.6; c.bld(g ? 'bGlass' : R() < 0.55 ? 'bFlat' : 'bFlat2', x, y - 0.6, d, w * (0.8 + R() * 0.15), H, l * (0.8 + R() * 0.15), 0, R(), g ? 5 : 3, R()); if (H > 74) c.put('lamp', x, y + H + 9, d, 0.8, 0); });
      for (let i = 0; i < 68; i++) { const d = c.d0 + i * 3.5, s = i % 2 ? 1 : -1, x = this.cx(d) + s * (81 + R() * 8), h = c.H(x, d); if (h > 4 && !c.busy(x, d)) c.tree('sakura', x, h, d, 0.72 + R() * 0.3, R); }
      scatter(c, R, 'sakura', 110, 420, (x, d, h) => this.aux(x, d, h)[0] * 0.9, 0.75, 0.5); streetTrees(c, R, 'sakura', 220, 0.12);
      for (let i = 0; i < 5; i++) { const d = c.d0 + 24 + i * 48; if (d > 260 && d < this.len + 900) c.put('ray', rx, c.H(rx, d) - 0.6, d, 1, 0, 1); }
      boats(c, R, [['vapur', 2, 0.95]], this, this.w); if (c.d0 > 300 && R() < 0.36) c.balloon((R() * 2 - 1) * 140, c.d0 + R() * c.len, 80 + R() * 110, R);
    },
    glsl: STREET,
    albedo: `
      vec4 n2=texture2D(tN,p.xz*.021), n3=texture2D(tN,p.xz*.12), n4=texture2D(tN,p.xz*.5);
      vec3 g=mix(vec3(.11,.20,.06),vec3(.22,.31,.10),n2.r)*(.62+.42*n3.g+.4*n4.g*near); g=mix(g,vec3(.95,.58,.70),smoothstep(.56,.72,texture2D(tN,p.xz*.29).g*.6+n2.g*.5)*.75); vec3 c=g;
      vec3 e2=vec3(0.); vec3 ct=cityG(p,near2,vec3(.34,.33,.35),vec3(.27,.26,.28),.16,e2); float cm=smoothstep(.45,.6,a.y)*smoothstep(.4,.2,sl); c=mix(c,ct,cm); emis+=e2*cm;
      c=mix(c,rockC(p,near2,vec3(.15,.15,.19),vec3(.32,.30,.35),n3.g),smoothstep(.3,.5,sl)*step(14.,p.y)); c=mix(c,vec3(.10,.17,.08)*(.7+.6*n3.g),smoothstep(26.,60.,p.y)*(1.-smoothstep(.3,.5,sl)));
      float qy=smoothstep(5.4,4.9,p.y)*step(-1.5,p.y); c=mix(c,vec3(.33,.32,.34)*(.6+.55*n3.g)*(1.-.28*step(.88,fract(p.y*.9))),qy); c=mix(c,vec3(.09,.10,.13),smoothstep(.8,-.4,p.y));
      float rq=smoothstep(.3,.48,sl)*step(8.,p.y); wA=vec4(1.-rq,rq,0.,0.); wB.y=max(cm,qy)*3.; 
      bump=(vec3(n3.g,0.,n4.g)-.5)*.14*near*(1.-cm);`,
  },
  /* ============================ NEW YORK ============================ */
  {
    id: 'newyork', name: 'New York', when: 'Sonbahar öğleni', runY: 5, dense: 210, cell: 10, rock: 0x7b7c80, dust: [0.66, 0.62, 0.56], birds: 1, lit: 0.06, shade: 0.34, grade: [1.0, 1.0, 1.02],
    sun: dir(-50, 30), sunCol: 0xffeccb, sunI: 4.2, sky: 0xb4d2fb, gnd: 0x8c8474, hemiI: 1.3, envI: 1.0,
    fog: 0xb4cbe4, fogDen: 0.00042, fogH: 0.003, fogSun: 0xffeccd, zen: 0x1850ac, mid: 0x68a4e4, hor: 0xd9e8f2, cloud: 0.48, cloudLit: 0xffffff, cloudDark: 0x9fb2cf, stars: 0, aurora: 0, sunSize: 1, puff: 22,
    water: { deep: 0x0c3650, shal: 0x3a7c88, foam: 0.4, ref: 0.8, calm: 0.45 },
    cx: (d) => 40 * sin(d * 0.0011 + 0.3) + 16 * sin(d * 0.0031 + 2), w: (d) => 98 + 150 * (1 - sstep(1000, 1750, d)),
    park: (x, d) => (x < -132 && x > -500 && ((d > 3300 && d < 5400) || (d > 9100 && d < 10700)) ? 1 : 0),
    height(x, d) {
      const rv = abs(x - this.cx(d)), w = this.w(d); if (rv < w) return lerp(-9, 4.2, sstep(w - 9, w - 3, rv)); let h = 4.6; if (this.park(x, d)) { const n = fbm(x * 0.009, d * 0.009, 3); h += 2 + n * 11; if (n < -0.17) h = -2.2; } const a = abs(x); if (a > 760) h += sstep(760, 1300, a) * (20 + 60 * (0.5 + noise(x * 0.002, d * 0.002))); return h;
    },
    aux(x, d, h) { const t = abs(x - this.cx(d)) - this.w(d), p = this.park(x, d); return [max(p, sstep(740, 800, abs(x))), t > 4 && abs(x) < 740 ? 1 - p : 0]; },
    kinds: { bFlat: 150, bFlat2: 80, bStep: 60, bSpire: 14, bGlass: 60, bRound: 12, depo: 34, sonbahar: 130, feribot: 3, boat: 4, bush: 20 },
    init() {
      this.lm = []; const c = this.cx, w = this.w, S = (k, d, s, t, o) => put(this, k, c(d) + s * (w(d) + t), d, o);
      put(this, 'heykel', c(760) - 62, 760, { rot: 0 }); for (const d of [2050, 6300, 8300, 12300]) put(this, 'kopruNy', c(d), d);
      S('deko', 2700, 1, 66, { seed: 0.31 }); S('deko2', 3150, 1, 60, { seed: 0.6 }); S('deko', 5900, -1, 70, { seed: 0.2, tn: 0.3 }); S('deko2', 7300, -1, 62, { seed: 0.7 }); S('deko', 8800, 1, 66, { seed: 0.4, tn: 0.9 }); S('deko2', 11100, 1, 60, { seed: 0.55 }); S('deko', 11500, -1, 72, { seed: 0.65 }); S('deko2', 13100, -1, 60, { seed: 0.8 });
    },
    place(c, R) {
      blocks(c, R, { n: 10, nx: 2, nz: 2, far: 500 }, (x, d, w, l, y, dh, ax, r) => {
        if (r < 0.03) return; const t = ax - 110, tall = sstep(0, 260, t) * (1 - 0.5 * sstep(420, 740, ax)) * (d < 1500 ? 0.75 : 1), big = R(); let H = (16 + R() * 26) * (1 + tall * 2.6) * (big < 0.12 ? 1.75 : 1); if (d < 420) H = min(H, 48); H = min(H, 225);
        const q = R(); let k, st; if (H < 58) { k = q < 0.6 ? 'bFlat' : 'bFlat2'; st = 4; } else if (q < 0.36) { k = 'bGlass'; st = 5; } else if (q < 0.42) { k = 'bRound'; st = 5; } else if (q < 0.86) { k = H > 120 && R() < 0.45 ? 'bSpire' : 'bStep'; st = 4; } else { k = 'bFlat'; st = R() < 0.5 ? 4 : 5; }
        let ww = w * (0.86 + R() * 0.1), ll = l * (0.86 + R() * 0.1); if (k === 'bRound') ll = ww; if (!c.bld(k, x, y - 0.6, d, ww, H, ll, 0, R(), st, R()) && k !== 'bFlat') c.bld('bFlat', x, y - 0.6, d, ww, H, ll, 0, R(), st, R()); if (k[1] === 'F' && H < 70 && ax < 420 && R() < 0.5) c.put('depo', x + (R() - 0.5) * 8, y + H - 0.4, d + (R() - 0.5) * 8, 1, R() * 6, 0.9 + R() * 0.2);
      });
      const FALL = [[1.15, 0.34, 0.06], [1.2, 0.62, 0.08], [0.85, 0.16, 0.05], [0.5, 0.46, 0.10], [1.05, 0.48, 0.05]], tr = (x, d, s) => { const h = c.H(x, d); if (h < 2.6 || c.busy(x, d)) return; const f = FALL[(R() * 5) | 0], v = 0.36 + R() * 0.2; if (c.put('sonbahar', x, h - 0.4, d, s, R() * 6.28, [f[0] * v, f[1] * v, f[2] * v], s * (0.9 + R() * 0.25)) && abs(x) < 320) c.cyl(x, d, 3 * s, h, h + 10 * s); };
      for (let i = 0; i < 150; i++) { const x = -132 - R() * 368, d = c.d0 + R() * c.len; if (this.park(x, d)) tr(x, d, 0.75 + R() * 0.55); } for (let i = 0; i < 26; i++) { const gx = floor(R() * 8) - 4, x = gx * B + 36 + (R() < 0.5 ? -26.6 : 26.6), d = c.d0 + R() * c.len; if (this.aux(x, d, 5)[1] > 0.6 && abs(((d % B) + B) % B - 36) < 25) tr(x, d, 0.55); }
      boats(c, R, [['feribot', 2, 1.1], ['boat', 3, 1]], this, this.w); if (c.d0 > 300 && R() < 0.36) c.balloon((R() * 2 - 1) * 120, c.d0 + R() * c.len, 90 + R() * 120, R);
    },
    glsl: STREET,
    albedo: `
      vec4 n2=texture2D(tN,p.xz*.021), n3=texture2D(tN,p.xz*.12), n4=texture2D(tN,p.xz*.5);
      vec3 g=mix(vec3(.13,.21,.045),vec3(.26,.31,.08),n2.r)*(.62+.42*n3.g+.4*n4.g*near); g=mix(g,vec3(.52,.24,.05)*(.7+.6*n4.g),smoothstep(.50,.72,n3.r*.5+n2.a*.55)*.7); float pth=abs(texture2D(tN,p.xz*.0031).r-.5); g=mix(g,vec3(.46,.42,.35)*(.8+.35*n3.g),smoothstep(.010,.006,pth)); vec3 c=g;
      vec3 e2=vec3(0.); vec3 ct=cityG(p,near2,vec3(.37,.37,.37),vec3(.27,.27,.28),.42,e2); float cm=smoothstep(.45,.6,a.y)*smoothstep(.4,.2,sl); c=mix(c,ct,cm); emis+=e2*cm;
      float qy=smoothstep(4.1,3.6,p.y)*step(-1.5,p.y)*step(.5,1.-a.x); c=mix(c,vec3(.36,.33,.29)*(.6+.55*n3.g)*(1.-.28*step(.88,fract(p.y*.9))),qy); c=mix(c,vec3(.10,.12,.11),smoothstep(.8,-.4,p.y));
      float rq=smoothstep(.3,.48,sl)*step(8.,p.y); wA=vec4(1.-rq,rq,0.,0.); wB.y=max(cm,qy)*3.; 
      bump=(vec3(n3.g,0.,n4.g)-.5)*.14*near*(1.-cm);`,
  },
  /* ============================ DUBAİ ============================ */
  {
    id: 'dubai', name: 'Dubai', ero: { a: 5, f: 90, m: (x) => sstep(600, 800, x) }, eroG: 'smoothstep(590.,760.,vW.x)*.35', when: 'Sisli gün doğumu', runY: 5, dense: 210, cell: 10, rock: 0xc7a274, dust: [0.95, 0.8, 0.6], birds: 1, lit: 0.34, shade: 0, grade: [1.04, 0.99, 0.98],
    sun: dir(28, 10), sunCol: 0xffc192, sunI: 3.7, sky: 0xcdbfe8, gnd: 0xc09a78, hemiI: 1.4, envI: 1.05,
    fog: 0xf0c4ac, fogDen: 0.0013, fogH: 0.0112, fogSun: 0xffd6a2, zen: 0x3562b4, mid: 0xa39bd0, hor: 0xffc9a6, cloud: 0.36, cloudLit: 0xffdcc6, cloudDark: 0xa58cb4, stars: 0.12, aurora: 0, sunSize: 1.7, puff: 10,
    water: { deep: 0x0d5872, shal: 0x54c0b8, foam: 0.5, ref: 0.85, calm: 0.4 },
    cx: (d) => 30 * sin(d * 0.0012) + 14 * sin(d * 0.0034 + 1), w: () => 66,
    coast: (d) => -285 + 60 * sin(d * 0.0009 + 1),
    height(x, d) {
      const rv = abs(x - this.cx(d)); if (rv < 66) return lerp(-7, 4.6, sstep(55, 63, rv)); const q = x - this.coast(d); if (q < 0) return max(lerp(3.4, -9, sstep(0, 46, -q)), -9);
      let h = 4.6 - 1.2 * (1 - sstep(0, 40, q)); if (x > 560) h += sstep(560, 820, x) * (14 + 40 * abs(noise(x * 0.0042, d * 0.0052)) + 8 * noise(x * 0.014, d * 0.02)); return h;
    },
    aux(x, d, h) { const rv = abs(x - this.cx(d)) - 66, q = x - this.coast(d), g = sstep(0.15, 0.21, fbm(x * 0.0046 + 90, d * 0.0046, 2)) * sstep(14, 22, rv); return [q > 46 && x < 560 ? g : 0, rv > 5 && q > 50 && x < 570 ? 1 - g : 0]; },
    kinds: { bGlass: 110, bRound: 34, bFlat: 60, bStep: 16, palm: 90, yat: 9, bush: 24, burgu: 2, lamp: 1 },
    init() {
      this.lm = []; const c = this.cx, S = (k, d, s, t, o) => put(this, k, c(d) + s * (66 + t), d, o);
      for (const d of [1500, 6100, 10200, 14300]) put(this, 'cerceve', c(d), d); for (const d of [3000, 9000, 15200]) S('superKule', d, 1, 92, {}); for (const [d, s] of [[2200, -1], [2350, 1], [4900, 1], [7600, -1], [7750, 1], [11600, 1], [12700, -1], [13400, 1]]) S('burgu', d, s, 74, { seed: 0.2 + (d % 700) / 1000, tn: (d % 900) / 900, s: 0.92 + (d % 300) / 1400 });
      for (const d of [900, 5400, 12000]) put(this, 'yelken', this.coast(d) + 34, d, { s: 1.08, y: 3 }); for (const d of [3900, 8300, 13000]) { S('dolapA', d, -1, 62, {}); const h = 66; const o = this.lm[this.lm.length - 1]; put(this, 'dolapC', o.x, d, { y: h }); }
    },
    place(c, R) {
      blocks(c, R, { n: 8, nx: 2, nz: 2, far: 460 }, (x, d, w, l, y, dh, ax, r) => {
        if (r < 0.10) return; const t = abs(x - this.cx(d)) - 66, tall = sstep(20, 170, t) * (1 - 0.5 * sstep(330, 560, x)), big = R(); let H = (14 + R() * 22) * (1 + tall * 3.4) * (big < 0.14 ? 1.7 : big > 0.7 ? 0.5 : 1); if (d < 420) H = min(H, 46); H = clamp(H, 9, 250); const q = R();
        const k = H < 34 ? 'bFlat' : q < 0.7 ? 'bGlass' : q < 0.9 ? 'bRound' : 'bStep', ww = w * (0.66 + R() * 0.22), ll = k === 'bRound' ? ww : l * (0.66 + R() * 0.22); c.bld(k, x, y - 0.6, d, ww, H, ll, 0, R(), k === 'bFlat' ? 3 : 5, k === 'bFlat' ? 0.1 + R() * 0.2 : R()); if (H > 90) c.put('lamp', x, y + H + (k === 'bGlass' ? 6 : 0), d, 0.8, 0);
      });
      for (let i = 0; i < 40; i++) { const d = c.d0 + i * 6, s = i % 2 ? 1 : -1, x = this.cx(d) + s * 70, h = c.H(x, d); if (h > 3.5 && !c.busy(x, d)) c.tree('palm', x, h, d, 0.72 + R() * 0.2, R); }
      scatter(c, R, 'palm', 70, 420, (x, d, h) => this.aux(x, d, h)[0] * 0.8 + (h < 4 ? 0.3 : 0.02), 0.75, 0.4); boats(c, R, [['yat', 4, 0.95]], this, this.w); for (let i = 0; i < 5; i++) { const d = c.d0 + R() * c.len, x = this.coast(d) - 70 - R() * 420; if (!c.busy(x, d, 10)) c.put('yat', x, 0, d, 1 + R() * 0.4, R() * 6, 1); }
      if (c.d0 > 300 && R() < 0.4) c.balloon((R() * 2 - 1) * 140, c.d0 + R() * c.len, 110 + R() * 120, R);
    },
    glsl: STREET,
    albedo: `
      vec4 n1=texture2D(tN,p.xz*.004), n2=texture2D(tN,p.xz*.02), n3=texture2D(tN,p.xz*.12), n4=texture2D(tN,p.xz*.5);
      vec3 c=mix(vec3(.80,.58,.38),vec3(.93,.76,.54),n2.r*.6+n1.r*.5)*(.80+.22*n3.g+.18*n4.g*near); float rp=sin(p.x*.9+p.z*.45+n2.r*26.)*.5+.5; c*=mix(1.,.90+.16*rp,near); vec3 g=mix(vec3(.10,.25,.05),vec3(.19,.36,.08),n2.r)*(.7+.5*n3.g); c=mix(c,g,a.x);
      vec3 e2=vec3(0.); vec3 ct=cityG(p,near2,vec3(.55,.49,.42),mix(vec3(.60,.50,.38),vec3(.10,.42,.44),step(.86,h21(floor(p.xz/18.)))),.10,e2); float cm=smoothstep(.45,.6,a.y)*smoothstep(.4,.2,sl); c=mix(c,ct,cm); emis+=e2*cm;
      float qy=smoothstep(4.4,3.9,p.y)*step(-1.5,p.y)*step(.24,sl); c=mix(c,vec3(.62,.55,.46)*(.7+.45*n3.g),qy); c=mix(c,vec3(.52,.62,.52),smoothstep(-.2,-7.,p.y)*.8); c*=mix(.74,1.,smoothstep(-.1,.7,p.y));
      wA=vec4(a.x*2.,0.,1.-min(a.x*1.4,1.),0.); wB.y=max(cm,qy)*3.;
      bump=(vec3(n3.g+rp*.2,0.,n4.g)-.5)*.18*near*(1.-cm);`,
  },
];
