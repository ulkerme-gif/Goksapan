// world.js — arazi parçaları (chunk), su, bitki örtüsü yerleşimi, çarpışma ve bitiş pisti
import { THREE, U, fx, rng, clamp, lerp, sstep, tint, merge, box, cyl, canvasTex } from './core.js';
import { kind, matSolid } from './props.js';
import { matCity } from './city.js';
import { LENGTH } from './flight.js';

const LEN = 240, ROWS = 20, AHEAD = 14, BEHIND = 2, EDGE = 2500;

function columns(m) {
  const a = [0]; let x = 0, s = m.cell; while (x < m.dense) { x += s; a.push(x); } while (x < EDGE) { s = Math.min(s * 1.13, 74); x += s; a.push(x); }
  return new Float32Array([...a.slice(1).reverse().map((v) => -v), ...a]);
}

function terrainMat(m) {
  return fx(new THREE.MeshLambertMaterial(), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aux; varying vec2 vAux; varying vec3 vW; varying vec3 vNw;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vAux=aux; vW=(modelMatrix*vec4(position,1.)).xyz; vNw=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vAux; varying vec3 vW; varying vec3 vNw; uniform sampler2D tN; uniform float uTime, uCloud, uLit; vec3 bump; vec3 emis;
      float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
      ${m.glsl || ''}
      vec3 albedo(vec3 p, vec3 n, vec2 a, float dist){ float near=1.-smoothstep(60.,420.,dist), near2=1.-smoothstep(120.,620.,dist); float sl=1.-n.y; bump=vec3(0.); emis=vec3(0.);
        ${m.albedo}
        if(uCloud>.0){ float cs=smoothstep(.47,.66,texture2D(tN,(p.xz+uTime*vec2(5.,2.5))*.00062).r+.16*(texture2D(tN,(p.xz+uTime*vec2(6.,3.))*.0031).r-.5)); c*=1.-uCloud*cs; }
        return max(c,vec3(0.)); }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb=albedo(vW,normalize(vNw),vAux,length(vW-cameraPosition));')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal=normalize(normal+(viewMatrix*vec4(bump,0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=emis;');
  }, 'terrain' + m.id);
}

function waterMat(m, lit) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U, deep: { value: new THREE.Color(m.water.deep) }, shal: { value: new THREE.Color(m.water.shal) }, foam: { value: m.water.foam }, refl: { value: m.water.ref }, ice: { value: m.water.ice || 0 }, sunC: { value: new THREE.Color(m.sunCol) }, lit: { value: lit }, night: { value: m.night || 0 }, calm: { value: m.water.calm ?? 1 } },
    vertexShader: `attribute float depth; varying float vD; varying vec3 vW; ${THREE.ShaderChunk.fog_pars_vertex}
      void main(){ vD=depth; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition; ${THREE.ShaderChunk.fog_vertex} }`,
    fragmentShader: `varying float vD; varying vec3 vW; uniform sampler2D tN; uniform samplerCube tSky; uniform float uTime, foam, refl, ice, lit, night, calm; uniform vec3 deep, shal, sunC; ${THREE.ShaderChunk.fog_pars_fragment}
      void main(){ if(vD<-.6)discard; vec2 p=vW.xz; vec3 V=normalize(vFogW); float dist=length(vFogW);
        float t=uTime*(1.-ice); vec4 a=texture2D(tN,p*.011+t*vec2(.010,.006)), b=texture2D(tN,p*.037-t*vec2(.015,.010)), c=mix(vec4(.5),texture2D(tN,mat2(.8,.6,-.6,.8)*p*.067+t*vec2(.022,.017)),1.-.75*smoothstep(60.,420.,dist));
        float k=mix(.34,.07,smoothstep(80.,1400.,dist))*(1.-ice*.75)*calm; vec3 N=normalize(vec3((a.r-b.r)+(c.r-.5)*.5,1./k,(a.a-b.a)+(c.a-.5)*.4)*vec3(1.,1.,1.)); 
        vec3 R=reflect(V,N); R.y=abs(R.y); float fr=.03+.97*pow(1.-clamp(dot(-V,normalize(mix(N,vec3(0.,1.,0.),calm<.99?.62:0.))),0.,1.),5.); fr*=refl;
        if(calm<.99) R=normalize(vec3(R.x,max(R.y,.0)*.75+.16,R.z)); vec3 sky=textureCube(tSky,R,calm<.99?3.5:0.).rgb; sky=min(sky,vec3(5.));
        float dp=max(vD,0.); vec3 col=mix(shal,deep,1.-exp(-dp*.24))*lit*(.8+.4*a.r); 
        col+=shal*lit*.35*pow(max(0.,c.r-.35),2.)*(1.-ice);
        if(ice>.5){ float cr=smoothstep(.80,.93,b.a)+.6*smoothstep(.82,.95,c.a); vec3 sn=vec3(.78,.86,.96)*lit; col=mix(col,sn*1.1,clamp(cr*.5+smoothstep(.48,.62,a.r)*.75,0.,1.)); fr*=.55; }
        float sp=pow(max(dot(R,uSunDir),0.),mix(520.,140.,smoothstep(100.,1200.,dist)))*(night>.5?1.2:5.)*(1.-ice*.7); 
        vec3 o=mix(col,sky,clamp(fr,0.,1.))+sunC*sp;
        if(night>.5){ float hu=texture2D(tN,vec2(p.x*.0075,p.y*.0009)).r; vec3 nc=mix(vec3(1.,.12,.5),vec3(.08,.65,1.),smoothstep(.40,.60,hu)); nc=mix(nc,vec3(1.,.55,.16),smoothstep(.56,.70,texture2D(tN,vec2(p.x*.013+.4,p.y*.0013)).r)); float gl=smoothstep(.46,.74,texture2D(tN,vec2(p.x*.031+(b.r-.5)*.05,p.y*.0021)).r)*(.25+.95*smoothstep(.40,.66,a.r*.4+b.r*.35+c.r*.25)); o+=nc*gl*.85*(.3+.7*smoothstep(12.,2.,vD)); }
        float w=sin(dp*2.2-uTime*1.3+a.r*9.)*.5+.5; float fo=foam*(smoothstep(1.5,.1,dp)*(.35+.65*w)+smoothstep(.45,.0,dp))*smoothstep(.36,.62,c.g*.5+b.a*.5); o=mix(o,vec3(.95)*lit*1.35,clamp(fo,0.,1.)*(1.-ice));
        float al=clamp(1.-exp(-dp*mix(.55,3.,ice))+fr*.8+fo,0.,1.)*smoothstep(-.6,.05,vD);
        gl_FragColor=vec4(gsFog(o),al); }`,
  });
}

class Chunk {
  constructor(w) {
    this.w = w; const m = w.map, nx = w.cols.length, nr = ROWS + 1; this.len = LEN; this.cols = []; this.idx = -999;
    const g = (this.geo = new THREE.BufferGeometry()); const mk = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(nx * nr * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.pos = mk('position', 3); this.nor = mk('normal', 3); this.aux = mk('aux', 2); this.dep = mk('depth', 1); g.setIndex(w.index);
    this.mesh = new THREE.Mesh(g, w.mat); this.mesh.receiveShadow = true;
    const wg = (this.wgeo = new THREE.BufferGeometry()); this.wpos = new THREE.BufferAttribute(new Float32Array(nx * nr * 3), 3); wg.setAttribute('position', this.wpos); wg.setAttribute('depth', this.dep); wg.setIndex(w.index);
    this.water = new THREE.Mesh(wg, w.wmat); this.water.renderOrder = 2;
    this.group = new THREE.Group(); this.group.add(this.mesh, this.water); w.group.add(this.group);
    this.inst = {};
    for (const k in w.kinds) {
      const K = w.kinds[k], n = K.max, c = new THREE.Color(1, 1, 1), hi = new THREE.InstancedMesh(K.hi, K.mat, n); hi.setColorAt(0, c); hi.castShadow = true; hi.receiveShadow = true;
      let lo = null; if (K.lo) { lo = new THREE.InstancedMesh(K.lo, K.mat, n); lo.instanceMatrix = hi.instanceMatrix; lo.instanceColor = hi.instanceColor; this.group.add(lo); }
      this.group.add(hi); this.inst[k] = { hi, lo, n: 0, K };
    }
    this.sph = new THREE.Sphere(new THREE.Vector3(), 10); this._h = new Float32Array(nx * (nr + 2));
  }
  H(x, d) { return this.w.map.H(x, d); }
  slope(x, d) { const h = this.H(x, d); return Math.max(Math.abs(this.H(x + 5, d) - h), Math.abs(this.H(x, d + 5) - h)) / 5; }
  busy(x, d, p = 0) { const m = this.w.map, L = LENGTH[m.i]; if ((d > -90 && d < 135 && Math.abs(x) < 36 + p) || (d > L - 110 && d < L + 660 && Math.abs(x) < 66 + p)) return true; if (m.lm) for (const o of m.lm) if (Math.abs(d - o.d) < o.rd + p * 0.5 && Math.abs(x - o.x) < o.rx + p * 0.5) return true; return false; }
  /* simge yapılar: listedeki yapıyı koyar, çarpışma kutularını ve içinden geçiş kapılarını ekler */
  landmark(o) {
    const h = o.y ?? this.H(o.x, o.d), s = o.s || 1; if (!this.put(o.k, o.x, h, o.d, s, o.rot || 0, this.w.kinds[o.k].mat === matCity ? [o.seed || 0.3, o.st ?? 5, o.tn ?? 0.2] : 1)) return;
    const rc = Math.cos(o.rot || 0), rs = Math.sin(o.rot || 0), sw = Math.abs(rs) > 0.7;
    for (let b of o.hit || []) { if (sw && b.hx) b = { ...b, hx: b.hd, hd: b.hx }; const bx = b.x || 0, bz = b.z || 0, x = o.x + (rc * bx + rs * bz) * s, d = o.d - (rc * bz - rs * bx) * s, y0 = h + (b.y0 ?? -50) * s, y1 = h + b.y1 * s;
      if (b.r) this.cols.push({ t: 0, x, d, r: b.r * s, y0, y1, far: 45 + b.r * s }); else if (b.pyr) this.cols.push({ t: 6, x, d, w: b.pyr * s, y0: h, H: b.y1 * s, far: 20 + b.pyr * s }); else if (b.wheel) this.cols.push({ t: 7, x, d, y: h + b.y * s, r: b.wheel * s });
      else if (b.gate) this.cols.push({ t: 5, x, d, hx: b.gate * s, y0, y1, msg: b.msg, done: 0 }); else this.cols.push({ t: 4, x, d, hx: b.hx * s, hd: b.hd * s, y0, y1, far: 20 + b.hd * s }); }
  }
  cyl(x, d, r, y0, y1) { this.cols.push({ t: 0, x, d, r, y0, y1 }); }
  put(k, x, y, d, s, rot, col = 1, sy = s, sz = s) {
    const I = this.inst[k]; if (!I || I.n >= I.K.max) return false;
    const e = I.hi.instanceMatrix.array, o = I.n * 16, c = Math.cos(rot), n = Math.sin(rot);
    e[o] = c * s; e[o + 1] = 0; e[o + 2] = -n * s; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = sy; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = n * sz; e[o + 9] = 0; e[o + 10] = c * sz; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = -d; e[o + 15] = 1;
    const q = I.hi.instanceColor.array, v = I.n * 3; if (Array.isArray(col)) { q[v] = col[0]; q[v + 1] = col[1]; q[v + 2] = col[2]; } else q[v] = q[v + 1] = q[v + 2] = col; I.n++; return true;
  }
  tree(k, x, h, d, s, R) {
    const w = 0.82 + R() * 0.36, au = this.w.map.autumn && R() < 0.06; const col = au ? [2.0 * w, 1.05 * w, 0.8 * w] : [w * (0.9 + R() * 0.25), w, w * (0.85 + R() * 0.2)];
    if (this.put(k, x, h - 0.4, d, s, R() * 6.28, col, s * (0.9 + R() * 0.25))) { const K = this.inst[k].K; if (Math.abs(x) < 320) this.cyl(x, d, K.r * s, h, h + K.h * s); }
  }
  turbine(x, d, R) { const h = this.H(x, d); if (h < 1.5 || this.busy(x, d) || this.slope(x, d) > 0.5) return; if (this.put('turbT', x, h - 1, d, 1, 0)) { this.put('turbR', x, h + 45.6, d - 3.4, 1, 0); this.cyl(x, d, 1.8, h, h + 47); this.cols.push({ t: 3, x, d: d - 3.4, y: h + 45.6 }); } }
  balloon(x, d, y, R) { if (this.busy(x, d, 12)) return; y = Math.max(y, this.H(x, d) + 30); const s = 0.9 + R() * 0.5, h = R(); if (this.put('balloon', x, y, d, s, R() * 6, h < 0.4 ? 1 : h < 0.7 ? [0.35, 0.75, 1.5] : [0.75, 1.3, 0.6])) this.cols.push({ t: 1, x, d, y: y + 5 * s, r: 9 * s }); }
  arch(x, d, r, R) { const h = this.H(x, d), s = r / 24; if (this.busy(x, d)) return; const y = Math.max(Math.min(h, 26), -2) - 3; if (this.put('arch', x, y, d, s, 0)) this.cols.push({ t: 2, x, d, y, R: 19 * s, r: 5.6 * s, done: 0 }); }
  /* şehir binası: stil ve renkle; çatı payı çarpışmaya eklenir */
  bld(k, x, y, d, w, h, l, rot, seed, st, tn) { if (!this.put(k, x, y, d, w, rot, [seed, st, tn], h, l)) return false; if (Math.abs(x) < 340) { const c = Math.abs(Math.cos(rot)), s = Math.abs(Math.sin(rot)); this.cols.push({ t: 4, x, d, hx: (w * c + l * s) / 2, hd: (w * s + l * c) / 2, y1: y + h + (k === 'bMans' ? 5 : k === 'bHip' ? 2.4 : 1) }); } return true; }
  box(k, x, y, d, w, h, l, seed) { if (this.put(k, x, y, d, w, 0, [seed, 1, 1], h, l)) { const q = k === 'tower2' ? 0.56 : 1; this.cols.push({ t: 4, x, d, hx: w / 2, hd: l / 2, y1: y + h * q }); if (k === 'tower2') this.cols.push({ t: 4, x, d, hx: w * 0.37, hd: l * 0.37, y1: y + h * 0.85 }, { t: 4, x, d, hx: w * 0.22, hd: l * 0.22, y1: y + h }); if (h > 62) this.put('lamp', x, y + h, d, 1, 0); } }
  build(idx) {
    const w = this.w, m = w.map, X = w.cols, nx = X.length, nr = ROWS + 1, dz = LEN / ROWS, hh = this._h; this.idx = idx; this.d0 = idx * LEN; this.cols.length = 0;
    for (let j = -1; j <= nr; j++) for (let i = 0; i < nx; i++) hh[(j + 1) * nx + i] = m.H(X[i], this.d0 + j * dz);
    const P = this.pos.array, N = this.nor.array, A = this.aux.array, D = this.dep.array, W = this.wpos.array; let lo = 1e9, hi = -1e9;
    for (let j = 0; j < nr; j++) for (let i = 0; i < nx; i++) {
      const v = j * nx + i, q = (j + 1) * nx + i, h = hh[q], z = -j * dz; P[v * 3] = X[i]; P[v * 3 + 1] = h; P[v * 3 + 2] = z; W[v * 3] = X[i]; W[v * 3 + 1] = 0; W[v * 3 + 2] = z; D[v] = -h; if (h < lo) lo = h; if (h > hi) hi = h;
      const a = i ? i - 1 : i, b = i < nx - 1 ? i + 1 : i, gx = (hh[(j + 1) * nx + b] - hh[(j + 1) * nx + a]) / (X[b] - X[a]), gz = -(hh[q + nx] - hh[q - nx]) / (2 * dz), l = 1 / Math.hypot(gx, 1, gz);
      N[v * 3] = -gx * l; N[v * 3 + 1] = l; N[v * 3 + 2] = -gz * l;
      const u = m.aux(X[i], this.d0 + j * dz, h); A[v * 2] = u[0]; A[v * 2 + 1] = u[1];
    }
    this.pos.needsUpdate = this.nor.needsUpdate = this.aux.needsUpdate = this.dep.needsUpdate = this.wpos.needsUpdate = true;
    this.mesh.position.z = this.water.position.z = -this.d0; this.water.visible = lo < 0.5;
    const s = new THREE.Sphere(new THREE.Vector3(0, (lo + hi) / 2, -LEN / 2), EDGE + 200); this.geo.boundingSphere = s; this.wgeo.boundingSphere = s;
    for (const k in this.inst) this.inst[k].n = 0;
    m.place(this, rng(idx * 7919 + m.i * 104729 + 13)); if (m.lm) for (const o of m.lm) if (o.d >= this.d0 && o.d < this.d0 + LEN) this.landmark(o);
    const c = this.sph; c.center.set(0, 40, -(this.d0 + LEN / 2)); c.radius = 1000;
    for (const k in this.inst) { const I = this.inst[k], n = Math.ceil(I.n * (I.K.mat === matSolid || w.dens >= 1 || !I.K.r && !I.K.near ? 1 : w.dens)); I.vis = n; for (const M of [I.hi, I.lo]) if (M) { M.count = n; M.boundingSphere = c; } I.hi.instanceMatrix.needsUpdate = true; I.hi.instanceColor.needsUpdate = true; if (I.lo) { I.lo.instanceMatrix.needsUpdate = true; } }
  }
  lod(d) {
    const q = Math.max(this.d0 - d, d - this.d0 - LEN, 0), nearS = q < 160;
    for (const k in this.inst) { const I = this.inst[k], on = I.vis > 0 && q < (I.K.near || 3000) * (this.w.dens < 1 ? 0.75 : 1), hiOn = !I.lo || q < this.w.lodD * (I.K.lod || 1); I.hi.visible = on && hiOn; I.hi.castShadow = nearS; if (I.lo) I.lo.visible = on && !hiOn; }
  }
  dispose() { this.geo.dispose(); this.wgeo.dispose(); for (const k in this.inst) { this.inst[k].hi.dispose(); if (this.inst[k].lo) this.inst[k].lo.dispose(); } this.w.group.remove(this.group); }
}

export class World {
  constructor(scene) { this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.chunks = []; this.dens = 1; this.lodD = 520; }
  load(map) {
    for (const c of this.chunks) c.dispose(); this.chunks = []; if (this.mat) { this.mat.dispose(); this.wmat.dispose(); } if (this.fin) { this.group.remove(this.fin); }
    this.map = map; this.cols = columns(map); const nx = this.cols.length, I = new Uint32Array((nx - 1) * ROWS * 6); let o = 0;
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, e = c + 1; I.set((i + j) & 1 ? [a, b, c, b, e, c] : [a, b, e, a, e, c], o); o += 6; }
    this.index = new THREE.BufferAttribute(I, 1); this.mat = terrainMat(map); this.wmat = waterMat(map, map.night ? 0.5 : map.wlit ?? 1);
    this.kinds = {}; for (const k in map.kinds) this.kinds[k] = { ...kind(k, map), max: k === 'lamp' ? 90 : map.kinds[k] * 1 + (kind(k, map).r ? 20 : 0) };
    if (map.lm) { const per = {}; for (const o of map.lm) { const q = o.k + '|' + Math.floor(o.d / LEN); per[q] = (per[q] || 0) + 1; } for (const q in per) { const k = q.split('|')[0]; this.kinds[k] = { ...kind(k, map), max: Math.max(per[q], this.kinds[k] ? this.kinds[k].max : 0) }; } }
    for (const k of ['balloon', ...(map.extra || [])]) this.kinds[k] = { ...kind(k, map), max: 3 };
    for (let i = 0; i < AHEAD + BEHIND + 1; i++) this.chunks.push(new Chunk(this));
    this.finish(); 
  }
  H(x, d) { return this.map.H(x, d); }
  /* oyuncu ilerledikçe arkada kalan parçayı öne taşı (kare başına en çok bir tane) */
  update(d, all) {
    const i0 = Math.floor(d / LEN) - BEHIND, i1 = i0 + AHEAD + BEHIND; const have = new Set(); const free = [];
    for (const c of this.chunks) if (c.idx >= i0 && c.idx <= i1) have.add(c.idx); else free.push(c);
    for (let i = i0; i <= i1 && free.length; i++) if (!have.has(i)) { free.pop().build(i); if (!all) break; }
    for (const c of this.chunks) if (c.idx > -999) c.lod(d);
  }
  at(d) { const i = Math.floor(d / LEN); return this.chunks.filter((c) => Math.abs(c.idx - i) <= 1); }
  /* çarpışma: null | 'obj' ; kemer geçişi arch() ile bildirilir */
  hit(x, y, d, r, onArch) {
    const i = Math.floor(d / LEN);
    for (const c of this.chunks) {
      if (Math.abs(c.idx - i) > 1) continue;
      for (const o of c.cols) {
        const dd = d - o.d, dx = x - o.x; const far = o.far || 45; if (dd > far || dd < -far) continue;
        if (o.t === 0) { if (y > o.y0 - r && y < o.y1 + r * 0.4 && dx * dx + dd * dd < (o.r + r * 0.55) ** 2) return o; }
        else if (o.t === 1) { const dy = (y - o.y) * 0.85; if (dx * dx + dd * dd + dy * dy < (o.r + r * 0.4) ** 2) return o; }
        else if (o.t === 2) { const dy = y - o.y, q = Math.hypot(dx, dy); if (dy > -4 && Math.hypot(q - o.R, dd) < o.r + r * 0.3) return o; if (onArch && !o.done && dd > 0 && dd < 12 && q < o.R) { o.done = 1; onArch(o); } /* altın yerleştirme denemeleri geçiş sayılmaz */ }
        else if (o.t === 3) { const dy = y - o.y; if (Math.abs(dd) < 1.6 && dx * dx + dy * dy < 400) { const a = Math.atan2(dy, dx) - (U.uTime.value * 1.5 + o.x) - Math.PI / 2, m = ((a % 2.0944) + 2.0944) % 2.0944; if (Math.min(m, 2.0944 - m) * Math.hypot(dx, dy) < 1.4 + r * 0.45) return o; } }
        else if (o.t === 5) { if (onArch && !o.done && dd > 0 && dd < 14 && Math.abs(dx) < o.hx && y > o.y0 && y < o.y1) { o.done = 1; onArch(o); } }
        else if (o.t === 6) { const w = o.w * (1 - (y - r * 0.4 - o.y0) / o.H); if (w > 0 && Math.max(Math.abs(dx), Math.abs(dd)) < w + r * 0.3) return o; }
        else if (o.t === 7) { if (Math.abs(dd) < 6 && Math.hypot(dx, y - o.y) < o.r + 5 + r * 0.4) return o; }
        else if (Math.abs(dx) < o.hx + r * 0.6 && Math.abs(dd) < o.hd + r * 0.5 && y < o.y1 + r * 0.25 && (o.y0 === undefined || y > o.y0 - r * 0.25)) return o;
      }
    }
    return null;
  }
  /* bitiş pisti ve kemeri */
  finish() {
    const m = this.map, L = LENGTH[m.i], g = (this.fin = new THREE.Group()), y = m.runY; g.position.set(0, y, -L); this.group.add(g);
    const tex = canvasTex(256, 2048, (c, w, h) => {
      c.fillStyle = '#3a3c42'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.07})`; c.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
      c.fillStyle = '#f4f4f0'; c.fillRect(8, 0, 5, h); c.fillRect(w - 13, 0, 5, h); for (let i = 0; i < h; i += 90) c.fillRect(w / 2 - 3, i, 6, 52);
      for (let i = 0; i < 10; i++) c.fillRect(24 + i * 22, h - 150, 11, 96); for (let j = 0; j < 2; j++) for (let i = 0; i < 16; i++) { c.fillStyle = (i + j) % 2 ? '#15161a' : '#ffffff'; c.fillRect(i * 16, h - 40 + j * 16, 16, 16); }
    });
    const run = new THREE.Mesh(new THREE.PlaneGeometry(46, 600).rotateX(-Math.PI / 2).translate(0, 0.12, -290), fx(new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); run.receiveShadow = true; g.add(run);
    const P = []; const E = (r, gg, b) => (c) => c.setRGB(r, gg, b);
    const seg = 26, R = 44; for (let i = 0; i < seg; i++) { const a = (i + 0.5) / seg * Math.PI; P.push(tint(new THREE.CylinderGeometry(2.7, 2.7, R * Math.PI / seg * 1.04, 12).rotateZ(a).translate(Math.cos(a) * R, Math.sin(a) * R * 0.92, 0), i % 2 ? 0xffffff : 0xe8392c)); }
    for (let i = 0; i < 20; i++) for (const s of [-1, 1]) P.push(tint(box(0.7, 0.5, 0.7, s * 24.5, 0.35, -i * 30 + 6), 0xffffff, s > 0 ? E(3.5, 1.4, 0.4) : E(0.5, 1.6, 3.5)));
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -20 - i * 26, x = s * 36; P.push(tint(cyl(0.16, 0.16, 12, 5, x, 6, z), 0xdfe3e8)); P.push(tint(box(4.2, 2.6, 0.1, x + 2.1, 10.6, z), [0xe8392c, 0xffb31a, 0x1e7be0][i % 3])); }
    P.push(tint(box(30, 9, 22, 58, 4.5, -190), 0xd7dde4), tint(new THREE.CylinderGeometry(15, 15, 22.4, 20, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).scale(1, 0.42, 1).translate(58, 9, -190), 0x3673b8), tint(box(18, 7.4, 0.3, 58, 3.7, -178.8), 0x5d6872));
    P.push(tint(cyl(2.2, 3, 22, 10, -56, 11, -150), 0xeef0f3), tint(cyl(4.6, 3.4, 4.4, 10, -56, 24, -150), 0x27506e), tint(cyl(4.9, 4.9, 0.7, 10, -56, 26.6, -150), 0xe8392c));
    const M = new THREE.Mesh(merge(P), matSolid); M.castShadow = true; g.add(M);
    const bn = canvasTex(1024, 160, (c, w, h) => { c.fillStyle = '#14233f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) { c.fillStyle = i % 2 ? '#fff' : '#111'; c.fillRect(i * 32, 0, 32, 16); c.fillStyle = i % 2 ? '#111' : '#fff'; c.fillRect(i * 32, h - 16, 32, 16); } c.fillStyle = '#ffc72e'; c.font = '900 104px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('VARIŞ', w / 2, h / 2 + 4); });
    const b = new THREE.Mesh(new THREE.PlaneGeometry(44, 6.9).translate(0, 32, 0.4), fx(new THREE.MeshBasicMaterial({ map: bn, side: THREE.DoubleSide }))); g.add(b);
    // uzaktan görünen ışık sütunları
    const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, c: { value: new THREE.Color(m.night ? 0x59c8ff : 0xffd76a) } }, vertexShader: 'varying vec2 vUv; varying vec3 vN2; void main(){ vUv=uv; vec4 p=modelViewMatrix*vec4(position,1.); vN2=vec3(dot(normalize(normalMatrix*normal),normalize(-p.xyz))); gl_Position=projectionMatrix*p; }', fragmentShader: 'varying vec2 vUv; varying vec3 vN2; uniform vec3 c; uniform float uTime; void main(){ float a=pow(clamp(1.-vUv.y,0.,1.),1.6)*vN2.x*vN2.x*.5; gl_FragColor=vec4(c*a,a); }' });
    for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(13, 3.4, 420, 20, 1, true).translate(0, 210, 0), bm); k.position.set(s * 50, 0, 0); k.rotation.z = -s * 0.09; g.add(k); }
  }
}
