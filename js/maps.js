// maps.js — doğa bölümleri ve Neon Şehir: arazi, renkler, ışık ve yerleşim. Gerçek şehirler cities.js içinde.
import { THREE, noise, fbm, ridge, sstep, lerp, clamp, rng } from './core.js';
import { STAGES, LENGTH } from './flight.js';
import { CITIES } from './cities.js';
import { erode } from './erosion.js';

const dir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };
const abs = Math.abs, sin = Math.sin;

/* Fırlatma tepesi ve bitiş pisti her haritada araziye işlenir */
function shape(m, x, d, h) {
  const wx = 1 - sstep(26, 150, abs(x) + noise(d * 0.02, x * 0.01) * 18);
  const wd = d < 0 ? 1 - sstep(60, 190, -d) : 1 - sstep(9, 105, d + noise(x * 0.03, 4) * 14);
  h = lerp(h, m.H0, wx * wd);
  const L = LENGTH[m.i], rd = Math.max(L - 90 - d, d - L - 620, 0), rx = Math.max(abs(x) - 62, 0);
  const w = 1 - sstep(0, 130, Math.hypot(rd, rx));
  return w > 0 ? lerp(h, m.runY, w) : h;
}

/* kar parıltısı: güneşle göz arasına denk gelen buz tanecikleri */
const SNOW = `{ vec3 p=vW; vec2 q=floor(p.xz*5.); float gl=step(.985,h21(q+floor(p.y*3.)))*pow(max(0.,dot(normalize(vec3(h21(q)-.5,.8,h21(q.yx+7.)-.5)),normalize(normalize(cameraPosition-p)+uSunDir))),40.); totalEmissiveRadiance+=vec3(1.,.93,.9)*gl*5.*wA.w*(1.-smoothstep(12.,90.,gD)); }`;

const DEFS = [
  {
    id: 'vadi', name: 'Yeşil Vadi', when: 'Sabah', runY: 7, ero: { a: 25, f: 165, m: (x, d, h) => sstep(230, 430, abs(x)) * sstep(16, 60, h) }, eroG: 'mix(.35,1.,smoothstep(26.,75.,p0.y))*smoothstep(9.,24.,p0.y)', autumn: 1, extra: ['turbT', 'turbR'], rock: 0x8d8a80, dust: [0.62, 0.52, 0.36], dense: 170, cell: 8,
    sun: dir(52, 31), sunCol: 0xfff0d2, sunI: 3.7, sky: 0xbfdcff, gnd: 0x6b7a3a, hemiI: 1.25, envI: 0.8,
    fog: 0xb9d3ea, fogDen: 0.00052, fogH: 0.0035, fogSun: 0xffe6b8,
    zen: 0x1f5fb8, mid: 0x6fb0ea, hor: 0xcfe3f2, cloud: 0.52, cloudLit: 0xffffff, cloudDark: 0x9fb4cf, stars: 0, aurora: 0, sunSize: 1, puff: 26,
    water: { deep: 0x0d4a55, shal: 0x3f9a86, foam: 0.5, ref: 0.75, wave: 0.5 },
    height(x, d) {
      const cx = 70 * sin(d * 0.0021 + 0.6) + 38 * sin(d * 0.0053), ax = abs(x - cx);
      let h = 10 + fbm(x * 0.0042, d * 0.0042, 4) * 27 + sstep(170, 640, ax) * 30;
      if (ax > 300) h += ridge(x * 0.0016 + 3, d * 0.0016, 5) * 300 * sstep(300, 1050, ax);
      const rv = abs(x - cx - 62 * sin(d * 0.0041 + 2));
      return rv < 64 ? lerp(-5.5, h, sstep(13, 60, rv)) : h;
    },
    aux(x, d, h) {
      const f = sstep(0.04, 0.2, fbm(x * 0.0062 + 100, d * 0.0062, 3)) * sstep(3, 6, h);
      return [f, sstep(-0.1, 0.02, fbm(x * 0.0031 - 40, d * 0.0031, 2)) * (1 - f) * sstep(4, 7, h) * (1 - sstep(34, 52, h))];
    },
    kinds: { leaf: 95, poplar: 26, bush: 60, house: 9, bale: 14, rock: 16 },
    place(c, R) {
      for (let i = 0; i < 190; i++) {
        const x = (R() * 2 - 1) * (R() < 0.6 ? 330 : 950), d = c.d0 + R() * c.len, h = c.H(x, d); if (h < 3 || h > 150) continue;
        const [f] = this.aux(x, d, h); if (R() > f * 0.95 + 0.035) continue; if (c.busy(x, d)) continue;
        c.tree(R() < 0.8 ? 'leaf' : 'poplar', x, h, d, 0.8 + R() * 0.75, R);
      }
      for (let i = 0; i < 60; i++) { const x = (R() * 2 - 1) * 260, d = c.d0 + R() * c.len, h = c.H(x, d); if (h > 1.5 && !c.busy(x, d)) c.put('bush', x, h - 0.3, d, 0.7 + R() * 1.3, R() * 6, 0.85 + R() * 0.3); }
      if (R() < 0.6) { // köy
        const vx = (R() < 0.5 ? -1 : 1) * (70 + R() * 130), vd = c.d0 + c.len * 0.5, n = 3 + R() * 6;
        for (let i = 0; i < n; i++) { const x = vx + (R() - 0.5) * 95, d = vd + (R() - 0.5) * 110, h = c.H(x, d); if (h < 4 || h > 60 || c.busy(x, d)) continue; const s = 0.95 + R() * 0.5; c.put('house', x, h - 0.6, d, s, Math.floor(R() * 4) * 1.57 + R() * 0.4, 0.9 + R() * 0.2); c.cyl(x, d, 6 * s, h, h + 10.5 * s); }
      }
      for (let i = 0; i < 14; i++) { const x = (R() * 2 - 1) * 300, d = c.d0 + R() * c.len, h = c.H(x, d), a = this.aux(x, d, h); if (a[1] > 0.7 && !c.busy(x, d)) c.put('bale', x, h, d, 1, R() * 6, 0.9 + R() * 0.2); }
      for (let i = 0; i < 9; i++) { const x = (R() * 2 - 1) * 420, d = c.d0 + R() * c.len, h = c.H(x, d); if (h > -2 && !c.busy(x, d)) c.put('rock', x, h - 0.4, d, 0.6 + R() * 1.6, R() * 6, 0.8 + R() * 0.3); }
      if (c.d0 > 260 && R() < 0.42) c.turbine((R() < 0.5 ? -1 : 1) * (55 + R() * 150), c.d0 + R() * c.len, R);
      if (c.d0 > 300 && R() < 0.38) c.balloon((R() * 2 - 1) * 150, c.d0 + R() * c.len, 42 + R() * 62, R);
    },
    albedo: `
      vec4 n1=texture2D(tN,p.xz*.0032), n2=texture2D(tN,p.xz*.019), n3=texture2D(tN,p.xz*.11), n4=texture2D(tN,p.xz*.47);
      vec3 c=mix(vec3(.105,.235,.035),vec3(.235,.38,.07),n2.r); c=mix(c,vec3(.42,.42,.13),smoothstep(.52,.8,n1.r)*.55);
      c*=.62+.42*n3.g+.4*n4.g*near;
      float fm=smoothstep(.35,.6,a.y);
      if(fm>.0){ vec2 q=mat2(.94,.342,-.342,.94)*p.xz; float row=floor(q.y/74.); q.x+=h21(vec2(row,3.))*170.; vec2 id=vec2(floor(q.x/118.),row);
        vec2 f=vec2(mod(q.x,118.),mod(q.y,74.)); float e=min(min(f.x,118.-f.x),min(f.y,74.-f.y)); float h=h21(id+.5);
        vec3 k=h<.24?vec3(.62,.47,.13):h<.42?vec3(.30,.44,.07):h<.6?vec3(.16,.33,.05):h<.74?vec3(.33,.21,.11):h<.86?vec3(.55,.55,.14):vec3(.36,.22,.42);
        float s=h21(id+9.)<.5?f.x:f.y; float ln=sin(s*2.1)*.5+.5; k*=mix(.93,.66+.5*ln,near2)*(.8+.4*n3.g);
        k=mix(vec3(.10,.20,.03)*(.7+.6*n3.g),k,smoothstep(1.2,2.6,e)); c=mix(c,k,fm); }
      c=mix(c,vec3(.07,.13,.025)*(.7+.7*n3.g),a.x*.75);
      float rx=70.*sin(-p.z*.0021+.6)+38.*sin(-p.z*.0053)-78.; float rd=abs(p.x-rx+n2.r*3.); float onR=smoothstep(4.2,3.2,rd)*step(3.,p.y);
      c=mix(c,vec3(.46,.37,.25)*(.75+.5*n3.g),onR);
      float rk=smoothstep(.30,.46,sl+(n2.a-.5)*.22); vec4 r1=mix(texture2D(tN,vec2(p.x+p.z,p.y*1.6)*.03*.21),texture2D(tN,vec2(p.x+p.z,p.y*1.6)*.03),.18+.7*near2);
      c=mix(c,mix(vec3(.27,.25,.22),vec3(.44,.41,.36),r1.a)*(.7+.6*n3.g),rk);
      c=mix(c,vec3(.80,.85,.92),smoothstep(165.,215.,p.y+(n2.r-.5)*70.)*smoothstep(.62,.3,sl));
      c=mix(vec3(.40,.34,.22)*(.8+.4*n3.g),c,smoothstep(.2,2.6,p.y+(n2.r-.5)*1.6));
      float sn=smoothstep(165.,215.,p.y+(n2.r-.5)*70.)*smoothstep(.62,.3,sl), so=1.-smoothstep(.2,2.6,p.y+(n2.r-.5)*1.6);
      wA=vec4((1.-rk)*(1.-.75*fm),rk,0.,0.); wB.x=.75*fm*(1.-rk)+onR*2.; wA=mix(wA,vec4(0.,0.,0.,1.),sn); wA=mix(wA,vec4(0.,0.,1.,0.),so); wB*=(1.-sn)*(1.-so);
      bump=(vec3(n3.g,0.,n4.g)-.5)*(.16*near+.3*rk);`,
  },
  {
    id: 'ada', name: 'Turkuaz Adalar', when: 'Öğle', runY: 5, ero: { a: 15, f: 88, m: (x, d, h) => sstep(12, 38, h) }, eroG: 'smoothstep(7.,24.,p0.y)', extra: ['arch'], rock: 0x8f897c, dust: [0.95, 0.88, 0.7], dense: 200, cell: 8,
    sun: dir(-58, 46), sunCol: 0xfff6e2, sunI: 4.0, sky: 0xa8e0ff, gnd: 0x7fc7b4, hemiI: 1.35, envI: 0.9,
    fog: 0xaedcee, fogDen: 0.00046, fogH: 0.003, fogSun: 0xfff3d0,
    zen: 0x0e57b5, mid: 0x4fb2ee, hor: 0xc4e9f3, cloud: 0.44, cloudLit: 0xffffff, cloudDark: 0xa9c6dd, stars: 0, aurora: 0, sunSize: 1, puff: 22,
    water: { deep: 0x04486f, shal: 0x2fd3c4, foam: 1, ref: 0.6 },
    height(x, d) {
      const n = fbm(x * 0.0031 + 9, d * 0.0031, 5) + 0.10 * sstep(260, 700, abs(x));
      let h = (n - 0.075) * 150;
      if (h > 0) { h = h < 7 ? h * 0.36 : 2.5 + (h - 7) * 1.05; if (h > 14) h += ridge(x * 0.006, d * 0.006, 3) * 26 * sstep(14, 40, h); if (abs(x) > 300) h *= 1 + sstep(300, 900, abs(x)) * 1.6; } else h = Math.max(h * 0.75, -24);
      return h;
    },
    aux(x, d, h) { return [sstep(3.2, 6, h) * sstep(-0.16, 0.05, fbm(x * 0.012 + 60, d * 0.012, 2)), 0]; },
    kinds: { palm: 70, jungle: 60, rock: 22, stack: 4, boat: 5, hut: 8 },
    place(c, R) {
      for (let i = 0; i < 230; i++) {
        const x = (R() * 2 - 1) * (R() < 0.6 ? 330 : 900), d = c.d0 + R() * c.len, h = c.H(x, d); if (h < 1.6 || h > 120 || c.busy(x, d)) continue;
        const [f] = this.aux(x, d, h); if (h < 5 ? R() < 0.45 : R() < 0.15 + f * 0.8) { if (h < 9 || R() < 0.25) c.tree('palm', x, h, d, 0.8 + R() * 0.6, R); else c.tree('jungle', x, h, d, 0.8 + R() * 0.7, R); }
      }
      for (let i = 0; i < 20; i++) { const x = (R() * 2 - 1) * 400, d = c.d0 + R() * c.len, h = c.H(x, d); if (h > -5 && h < 6 && !c.busy(x, d)) c.put('rock', x, h - 0.5, d, 0.8 + R() * 2.4, R() * 6, 0.75 + R() * 0.3); }
      if (c.d0 > 260) for (let i = 0; i < 3; i++) { const x = (R() * 2 - 1) * 320, d = c.d0 + R() * c.len, h = c.H(x, d); if (h < -3 && R() < 0.6) { const s = 0.8 + R() * 0.9; c.put('stack', x, -4, d, s, R() * 6, 0.9 + R() * 0.2); c.cyl(x, d, 9.5 * s, -5, 48 * s); } }
      for (let i = 0; i < 4; i++) { const x = (R() * 2 - 1) * 320, d = c.d0 + R() * c.len, h = c.H(x, d); if (h < -3.5) c.put('boat', x, 0, d, 0.9 + R() * 0.8, R() * 6, 1); }
      for (let i = 0; i < 12; i++) { const x = (R() * 2 - 1) * 260, d = c.d0 + R() * c.len, h = c.H(x, d); if (h > 1.6 && h < 5 && R() < 0.5 && !c.busy(x, d)) { c.put('hut', x, h - 0.3, d, 1 + R() * 0.3, R() * 6, 0.9 + R() * 0.2); c.cyl(x, d, 5, h, h + 9); } }
      if (c.d0 > 500 && R() < 0.3) c.arch((R() * 2 - 1) * 120, c.d0 + R() * c.len, 30 + R() * 10, R);
      if (c.d0 > 300 && R() < 0.25) c.balloon((R() * 2 - 1) * 150, c.d0 + R() * c.len, 45 + R() * 70, R);
    },
    albedo: `
      vec4 n2=texture2D(tN,p.xz*.021), n3=texture2D(tN,p.xz*.12), n4=texture2D(tN,p.xz*.5);
      vec3 c=mix(vec3(.07,.22,.035),vec3(.20,.38,.06),n2.r)*(.62+.42*n3.g+.4*n4.g*near);
      c=mix(c,vec3(.05,.12,.022)*(.7+.7*n3.g),a.x*.7);
      vec3 sand=mix(vec3(.80,.68,.46),vec3(.93,.84,.64),n2.r)*(.86+.22*n3.g);
      c=mix(sand,c,smoothstep(2.6,4.2,p.y+(n2.r-.5)*2.4));
      c=mix(c,vec3(.55,.62,.5),smoothstep(-.4,-9.,p.y)*.8); c*=mix(.72,1.,smoothstep(-.1,.7,p.y));
      float rk=smoothstep(.32,.5,sl+(n2.a-.5)*.22)*smoothstep(1.,5.,p.y); vec4 r1=mix(texture2D(tN,vec2(p.x+p.z,p.y*1.6)*.03*.21),texture2D(tN,vec2(p.x+p.z,p.y*1.6)*.03),.18+.7*near2);
      c=mix(c,mix(vec3(.25,.22,.19),vec3(.47,.42,.34),r1.a)*(.7+.6*n3.g),rk);
      float so=1.-smoothstep(2.6,4.2,p.y+(n2.r-.5)*2.4); wA=mix(vec4(1.-rk,rk,0.,0.),vec4(0.,0.,1.,0.),so*(1.-rk));
      bump=(vec3(n3.g,0.,n4.g)-.5)*(.14*near+.3*rk);`,
  },
  {
    id: 'kanyon', name: 'Kızıl Kanyon', when: 'Gün batımı', runY: 9, ero: { a: 24, f: 74, m: (x, d, h) => sstep(16, 52, h) }, eroG: 'smoothstep(12.,34.,p0.y)*.9', extra: ['arch'], rock: 0xa75a36, dust: [0.85, 0.52, 0.32], wlit: 0.8, dense: 330, cell: 11,
    sun: dir(38, 14), sunCol: 0xffc592, sunI: 3.9, sky: 0xd9a8b4, gnd: 0x8a5240, hemiI: 1.35, envI: 0.9,
    fog: 0xdfa68f, fogDen: 0.00046, fogH: 0.0028, fogSun: 0xffc37a,
    zen: 0x35478f, mid: 0xd98a7a, hor: 0xffc58a, cloud: 0.55, cloudLit: 0xffc491, cloudDark: 0x8d5f82, stars: 0.15, aurora: 0, sunSize: 1.7, puff: 12,
    water: { deep: 0x3d4a44, shal: 0x9a7a55, foam: 0.35, ref: 0.85 },
    height(x, d) {
      const cx = 105 * sin(d * 0.0013) + 48 * sin(d * 0.0037 + 1), q = abs(x - cx) + fbm(x * 0.006, d * 0.006, 4) * 120;
      const wall = sstep(150, 262, q);
      let h = 7 + fbm(x * 0.012, d * 0.012, 3) * 9 + wall * (108 + fbm(x * 0.0021, d * 0.0021, 3) * 90);
      if (wall < 0.98) { const b = noise(x * 0.0082 + 50, d * 0.0082); h += sstep(0.41, 0.54, b) * (42 + 40 * noise(x * 0.002, d * 0.002 + 8)) * (1 - wall); }
      if (h > 14) { const t = (h - 14) / 21, k = Math.floor(t); h = 14 + (k + sstep(0.3, 0.8, t - k)) * 21 + noise(x * 0.03, d * 0.03) * 2; }
      const rv = abs(x - cx + 40 * sin(d * 0.006)); return rv < 30 && wall < 0.1 ? lerp(-3, h, sstep(8, 30, rv)) : h;
    },
    aux(x, d, h) { return [0, 0]; },
    kinds: { cactus: 44, scrub: 90, rock: 60, spire: 5 },
    place(c, R) {
      for (let i = 0; i < 120; i++) { const x = (R() * 2 - 1) * (R() < 0.7 ? 220 : 700), d = c.d0 + R() * c.len, h = c.H(x, d); if (h < 1.5 || c.slope(x, d) > 0.45 || c.busy(x, d)) continue; if (R() < 0.38) c.tree('cactus', x, h, d, 0.8 + R() * 0.8, R); else c.put('scrub', x, h - 0.2, d, 0.6 + R() * 1.1, R() * 6, 0.8 + R() * 0.4); }
      for (let i = 0; i < 60; i++) { const x = (R() * 2 - 1) * 420, d = c.d0 + R() * c.len, h = c.H(x, d); if (!c.busy(x, d)) c.put('rock', x, h - 0.6, d, 0.5 + R() * R() * 4, R() * 6, 0.8 + R() * 0.3); }
      if (c.d0 > 260) for (let i = 0; i < 3; i++) { const x = (R() * 2 - 1) * 150, d = c.d0 + R() * c.len, h = c.H(x, d); if (h > 1 && h < 24 && R() < 0.42) { const s = 0.75 + R() * 0.8; c.put('spire', x, h - 3, d, s, R() * 6, 0.9 + R() * 0.2); c.cyl(x, d, 7.5 * s, h - 3, h + 57 * s); } }
      if (c.d0 > 400 && R() < 0.42) c.arch((R() * 2 - 1) * 70, c.d0 + R() * c.len, 32 + R() * 12, R);
      if (c.d0 > 300 && R() < 0.3) c.balloon((R() * 2 - 1) * 110, c.d0 + R() * c.len, 70 + R() * 80, R);
    },
    albedo: `
      vec4 n1=texture2D(tN,p.xz*.004), n2=texture2D(tN,p.xz*.022), n3=texture2D(tN,p.xz*.12), n4=texture2D(tN,p.xz*.5);
      vec3 c=mix(vec3(.55,.27,.12),vec3(.72,.42,.21),n2.r)*(.72+.36*n3.g+.26*n4.g*near); c=mix(c,vec3(.36,.30,.12),smoothstep(.55,.8,n1.r)*.35);
      vec4 r1=mix(texture2D(tN,vec2(p.x+p.z,p.y*.8)*.021*.21),texture2D(tN,vec2(p.x+p.z,p.y*.8)*.021),.18+.7*near2); float y=p.y+(texture2D(tN,vec2(p.x+p.z,p.y*.8)*.006).r-.5)*7.+(n1.r-.5)*9.;
      float s1=sin(y*.52)*.5+.5, s2=sin(y*1.33+2.)*.5+.5, s3=sin(y*.145+1.)*.5+.5;
      vec3 k=mix(vec3(.52,.18,.085),vec3(.78,.40,.19),s1); k=mix(k,vec3(.88,.62,.40),smoothstep(.72,.95,s2)*.55); k=mix(k,vec3(.36,.11,.075),smoothstep(.7,1.,s3)*.6);
      k*=.62+.55*r1.a*.9+.3*n3.g; float rk=smoothstep(.12,.3,sl); c=mix(c,k,rk);
      float hx=105.*sin(-p.z*.0013)+48.*sin(-p.z*.0037+1.)+62.; float hd=abs(p.x-hx), rm=step(1.5,p.y)*smoothstep(27.,24.,p.y)*step(sl,.32);
      c=mix(c,vec3(.085,.08,.085)*(.8+.4*n3.g),smoothstep(5.4,5.,hd)*rm); c=mix(c,vec3(.85,.6,.12),smoothstep(.34,.2,hd)*step(.45,fract(p.z/14.))*rm);
      c=mix(vec3(.34,.20,.12),c,smoothstep(-.2,1.8,p.y+(n2.r-.5)*1.4));
      wA=vec4(0.,rk,(1.-rk)*.45,0.); wB=vec2((1.-rk)*.55,smoothstep(5.4,5.,hd)*rm*4.);
      bump=vec3(n3.g-.5,(s1-.5)*.7*rk,n4.g-.5)*(.18*near+.4*rk);`,
  },
  {
    id: 'buzul', name: 'Buzul Geçidi', when: 'Kutup şafağı', runY: 8, glow: SNOW, ero: { a: 40, f: 175, m: (x, d, h) => sstep(24, 90, h) }, eroG: 'mix(.3,1.,smoothstep(24.,80.,p0.y))*smoothstep(8.,24.,p0.y)', extra: ['turbT', 'turbR'], rock: 0x5a616e, dust: [1, 1, 1], dense: 200, cell: 9,
    sun: dir(-34, 13), sunCol: 0xffc9ae, sunI: 3.3, sky: 0x8fb2ea, gnd: 0x7f93c4, hemiI: 1.55, envI: 1,
    fog: 0x9fb3dc, fogDen: 0.00048, fogH: 0.003, fogSun: 0xffc4a6,
    zen: 0x0d1c4e, mid: 0x4a63ad, hor: 0xe9b7b4, cloud: 0.36, cloudLit: 0xffd3c4, cloudDark: 0x5b6aa6, stars: 0.8, aurora: 1, sunSize: 1.3, puff: 14,
    water: { deep: 0x1b5a86, shal: 0x8fd0e4, foam: 0, ref: 0.55, ice: 1 },
    height(x, d) {
      const cx = 80 * sin(d * 0.0016 + 2) + 28 * sin(d * 0.0045), ax = abs(x - cx);
      let h = 7 + fbm(x * 0.0045 + 7, d * 0.0045, 4) * 28;
      h += ridge(x * 0.0021 + 11, d * 0.0021, 5) * 430 * sstep(170, 760, ax) + sstep(140, 420, ax) * 34;
      return Math.max(h, -4);
    },
    aux(x, d, h) { return [sstep(-0.05, 0.14, fbm(x * 0.0058 + 30, d * 0.0058, 3)) * sstep(2, 5, h) * (1 - sstep(95, 140, h)), 0]; },
    kinds: { pine: 170, rock: 34, cabin: 7, berg: 8 },
    place(c, R) {
      for (let i = 0; i < 260; i++) { const x = (R() * 2 - 1) * (R() < 0.62 ? 340 : 850), d = c.d0 + R() * c.len, h = c.H(x, d); if (h < 1.5 || h > 140) continue; const [f] = this.aux(x, d, h); if (R() > (f * 0.95 + 0.06) * (abs(x) < 100 ? 0.5 : 1) || c.busy(x, d)) continue; c.tree('pine', x, h, d, 0.8 + R() * 0.8, R); }
      for (let i = 0; i < 26; i++) { const x = (R() * 2 - 1) * 420, d = c.d0 + R() * c.len, h = c.H(x, d); if (h > 0 && !c.busy(x, d)) c.put('rock', x, h - 0.6, d, 0.6 + R() * 2.4, R() * 6, 0.8 + R() * 0.3); }
      for (let i = 0; i < 7; i++) { const x = (R() * 2 - 1) * 230, d = c.d0 + R() * c.len, h = c.H(x, d); if (h > 2 && h < 40 && R() < 0.35 && c.slope(x, d) < 0.25 && !c.busy(x, d)) { c.put('cabin', x, h - 0.5, d, 1 + R() * 0.3, R() * 6, 1); c.cyl(x, d, 6.5, h, h + 10); } }
      if (c.d0 > 260) for (let i = 0; i < 5; i++) { const x = (R() * 2 - 1) * 260, d = c.d0 + R() * c.len, h = c.H(x, d); if (h < -1) { const s = 0.7 + R(); c.put('berg', x, -1.5, d, s, R() * 6, 1); c.cyl(x, d, 7 * s, -2, 25 * s); } }
      if (c.d0 > 400 && R() < 0.3) c.turbine((R() * 2 - 1) * 190, c.d0 + R() * c.len, R);
      if (c.d0 > 300 && R() < 0.36) c.balloon((R() * 2 - 1) * 150, c.d0 + R() * c.len, 60 + R() * 90, R);
    },
    albedo: `
      vec4 n2=texture2D(tN,p.xz*.018), n3=texture2D(tN,p.xz*.1), n4=texture2D(tN,p.xz*.45);
      vec3 c=mix(vec3(.72,.79,.92),vec3(.93,.95,1.),n2.r)*(.9+.12*n3.g+.08*n4.g*near); c=mix(c,vec3(.42,.52,.66)*(.8+.3*n3.g),a.x*.42);
      vec4 r1=mix(texture2D(tN,vec2(p.x+p.z,p.y*1.5)*.022*.21),texture2D(tN,vec2(p.x+p.z,p.y*1.5)*.022),.18+.7*near2); float rk=smoothstep(.34,.52,sl+(n2.a-.5)*.3+(r1.r-.5)*.22);
      c=mix(c,mix(vec3(.10,.12,.17),vec3(.30,.32,.39),r1.a)*(.7+.6*n3.g),rk);
      c=mix(vec3(.50,.68,.80),c,smoothstep(-.4,1.4,p.y));
      bump=(vec3(n3.g,0.,n4.g)-.5)*(.14*near+.55*rk); bump+=vec3(n2.r-.5,0.,n2.a-.5)*.16; wA=vec4(0.,rk,0.,1.-rk);`,
  },
  {
    id: 'neon', name: 'Neon Şehir', when: 'Gece', runY: 6, ero: { a: 26, f: 160, m: (x) => sstep(650, 780, abs(x)) }, eroG: '(1.-vAux.y)*smoothstep(12.,40.,p0.y)', dust: [0.5, 0.5, 0.6], dense: 200, cell: 16, night: 1,
    sun: dir(-40, 30), sunCol: 0x9fb8ff, sunI: 1.15, sky: 0x4a4fa8, gnd: 0x7a3f78, hemiI: 1.05, envI: 1.1,
    fog: 0x2a2458, fogDen: 0.00058, fogH: 0.0048, fogSun: 0x6a5cc0,
    zen: 0x060818, mid: 0x1c1a4e, hor: 0x7a3a86, cloud: 0.45, cloudLit: 0x8a68c0, cloudDark: 0x231f4c, stars: 1, aurora: 0, sunSize: 0.8, moon: 1, puff: 10,
    water: { deep: 0x070b24, shal: 0x1a2350, foam: 0.15, ref: 1 },
    height(x, d) {
      const cx = 60 * sin(d * 0.0011 + 1), rv = abs(x - cx);
      let h = 5.5; if (rv < 74) h = lerp(-6, 5.5, sstep(56, 62, rv));
      const a = abs(x); if (a > 620) h += ridge(x * 0.0019, d * 0.0019, 4) * 230 * sstep(620, 1200, a);
      return h;
    },
    aux(x, d, h) { return [0, 1 - sstep(600, 680, abs(x))]; },
    kinds: { tower: 70, tower2: 34, tower3: 24, lamp: 1, palm: 26 },
    place(c, R) {
      const B = 72;
      for (let gz = Math.ceil(c.d0 / B); gz * B < c.d0 + c.len; gz++) for (let gx = -9; gx <= 9; gx++) {
        const x0 = gx * B + 36, d0 = gz * B + 36; if (d0 > c.d0 + c.len + 36) continue;
        for (let q = 0; q < 2; q++) {
          const x = x0 + (q ? 15 : -15), d = d0 + (R() - 0.5) * 8, h = c.H(x, d); if (h < 4 || h > 12 || c.busy(x, d, 30)) continue;
          if (abs(c.H(x + 16, d) - h) > 2 || abs(c.H(x - 16, d) - h) > 2) continue; if (R() < 0.12) { c.put('palm', x, h, d, 0.8 + R() * 0.4, R() * 6, 0.8); continue; }
          const ax = abs(x), tall = sstep(60, 340, ax), H = (18 + R() * 34) * (1 + tall * 1.6) * (R() < 0.12 ? 2.1 : 1), w = 20 + R() * 8, l = 24 + R() * 24, k = R();
          const HH = d < 330 ? Math.min(H, 44) : H, kind = k < 0.58 ? 'tower' : k < 0.84 ? 'tower2' : 'tower3', ww = kind === 'tower3' ? Math.min(w, l) : w, ll = kind === 'tower3' ? ww : l;
          c.box(kind, x, h - 0.5, d, ww, HH, ll, R());
        }
      }
      if (c.d0 > 500 && R() < 0.34) c.balloon((R() * 2 - 1) * 150, c.d0 + R() * c.len, 80 + R() * 120, R);
    },
    albedo: `
      vec4 n2=texture2D(tN,p.xz*.02), n3=texture2D(tN,p.xz*.13);
      vec3 c=vec3(.05,.05,.075)*(.7+.6*n3.g); vec2 b=vec2(mod(p.x,72.),mod(-p.z,72.)); vec2 rr=min(b,72.-b);
      if(a.y>.02&&p.y>3.&&p.y<9.){ float rd=min(rr.x,rr.y); float road=smoothstep(7.4,6.8,rd); vec3 pav=vec3(.13,.13,.17)*(.8+.4*n3.g); c=mix(pav,vec3(.035,.035,.05),road);
        bool nx=rr.x<rr.y; float al=nx?-p.z:p.x; float off=nx?(b.x>36.?b.x-72.:b.x):(b.y>36.?b.y-72.:b.y); float ln=floor(nx?p.x/72.+.5:-p.z/72.+.5);
        float dr=sign(off); float sp=(14.+6.*h21(vec2(ln,dr)))*dr; float u=(al+uTime*sp)/26.; float id=floor(u); float fr=fract(u); float on=step(.42,h21(vec2(id,ln*3.+dr)));
        float car=smoothstep(.16,.0,abs(fr-.5))*smoothstep(1.5,.2,abs(abs(off)-3.2))*on*step(1.2,max(rr.x,rr.y)/6.);
        emis+=(dr>0.?vec3(1.,.12,.08):vec3(1.,.86,.6))*car*2.6*a.y; emis+=vec3(1.,.55,.22)*smoothstep(1.,.0,abs(rd-7.6))*.16*a.y*(step(.9,sin(al*.35)*.5+.5)*7.+.25);
      } else c=mix(c,vec3(.03,.05,.04),.5);
      float hw=smoothstep(12.,40.,p.y); c=mix(c,vec3(.028,.03,.055)*(.6+.8*n2.a),hw); vec2 g=floor(p.xz/9.); float lt=step(.965,h21(g))*step(a.y,.3)*smoothstep(150.,30.,p.y)*hw; vec2 gf=fract(p.xz/9.)-.5;
      emis+=mix(vec3(1.,.62,.28),vec3(.6,.8,1.),h21(g+3.))*lt*smoothstep(.16,.02,dot(gf,gf))*3.; bump=(vec3(n3.g,0.,n3.r)-.5)*.1; wA=vec4(0.,hw,0.,0.); wB.y=1.-hw; wWet=.55*(1.-hw)*smoothstep(.42,.6,n2.r);`,
  },
];
/* Sıra ve sayılar flight.js içindeki STAGES tablosundan gelir */
export const MAPS = STAGES.map((st, i) => { const { len, ...n } = st; const m = { ...[...DEFS, ...CITIES].find((q) => q.id === st.id), ...n, len, i }; if (m.init) m.init(rng(i * 97 + 11)); const raw = (x, d) => m.height(x, d); m.H = m.ero ? (x, d) => { const h = raw(x, d); return shape(m, x, d, erode(raw, h, x, d, m.ero)); } : (x, d) => shape(m, x, d, raw(x, d)); if (m.eroG) m.eroG = m.eroG.replaceAll('p0', 'vW'); return m; });
