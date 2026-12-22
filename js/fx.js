// fx.js — parçacıklar, kanat ucu izleri, hız çizgileri, altın/halka/termik ve son görüntü işleme
import { THREE, U, fx, canvasTex, rng, clamp, lerp, tint, merge, cyl, box } from './core.js';

/* ==================== parçacık havuzu ==================== */
export class Particles {
  constructor(scene, N = 520) {
    this.N = N; this.p = []; for (let i = 0; i < N; i++) this.p.push({ l: 0 }); this.i = 0;
    const at = canvasTex(256, 64, (c) => { let g = c.createRadialGradient(32, 32, 0, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.62)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); c.fillStyle = '#fff'; c.fillRect(64 + 10, 14, 44, 36); g = c.createRadialGradient(160, 32, 0, 160, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(128, 0, 64, 64); c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, r = i % 2 ? 4 : 30; c.lineTo(160 + Math.cos(a) * r, 32 + Math.sin(a) * r); } c.fill(); const r = rng(4); for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = r() * 17; g = c.createRadialGradient(224 + Math.cos(a) * q, 32 + Math.sin(a) * q, 0, 224 + Math.cos(a) * q, 32 + Math.sin(a) * q, 5 + r() * 9); g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(192, 0, 64, 64); } }, false);
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.t = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); for (const k of [this.a, this.c, this.t]) k.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('a', this.a); g.setAttribute('c', this.c); g.setAttribute('t', this.t);
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { m: { value: at } }, vertexShader: 'attribute vec4 a,c; attribute vec3 t; varying vec2 vUv; varying vec4 vC; varying float vA; void main(){ vC=c; vA=t.z; vec4 p=viewMatrix*vec4(a.xyz,1.); float s=sin(t.x),k=cos(t.x); vec2 q=position.xy*a.w; p.xy+=mat2(k,s,-s,k)*q; vUv=vec2((uv.x+t.y)*.25,uv.y); gl_Position=projectionMatrix*p; }', fragmentShader: 'uniform sampler2D m; varying vec2 vUv; varying vec4 vC; varying float vA; void main(){ float a=texture2D(m,vUv).a*vC.a; if(a<.003)discard; gl_FragColor=vec4(vC.rgb*a,a*vA); }' }));
    this.m.frustumCulled = false; this.m.renderOrder = 8; scene.add(this.m);
  }
  /* tip: 0 yumuşak, 1 konfeti, 2 yıldız, 3 duman. add: 1 = ışıyan */
  emit(x, y, z, o) { const p = this.p[this.i]; this.i = (this.i + 1) % this.N; p.x = x; p.y = y; p.z = z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.l = p.L = o.life || 1; p.s0 = o.s0 ?? 1; p.s1 = o.s1 ?? 0; p.g = o.g || 0; p.d = o.drag || 0; p.k = o.type || 0; p.c = o.col || [1, 1, 1]; p.al = o.a ?? 1; p.r = Math.random() * 6.28; p.vr = o.vr ?? (Math.random() - 0.5) * 3; p.add = o.add ? 1 : 0; }
  burst(x, y, z, n, f) { for (let i = 0; i < n; i++) this.emit(x, y, z, f(i / n)); }
  tick(dt) {
    let n = 0; const A = this.a.array, C = this.c.array, T = this.t.array;
    for (const p of this.p) { if (p.l <= 0) continue; p.l -= dt; if (p.l <= 0) continue; const k = Math.exp(-p.d * dt); p.vx *= k; p.vy = p.vy * k - p.g * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.vr * dt; const t = 1 - p.l / p.L, o = n * 4; A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = lerp(p.s0, p.s1, Math.sqrt(t)); C[o] = p.c[0]; C[o + 1] = p.c[1]; C[o + 2] = p.c[2]; C[o + 3] = p.al * Math.min(1, (1 - t) * 1.8) * Math.min(1, t * 14 + 0.3); T[n * 3] = p.r; T[n * 3 + 1] = p.k; T[n * 3 + 2] = p.add ? 0 : 1; n++; }
    this.m.geometry.instanceCount = n; this.m.visible = n > 0; this.a.needsUpdate = this.c.needsUpdate = this.t.needsUpdate = true;
  }
}

/* ==================== kanat ucu izi ==================== */
export class Trail {
  constructor(scene, N = 70) { this.N = N; this.pts = []; const g = (this.g = new THREE.BufferGeometry()); this.P = new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage); this.A = new THREE.BufferAttribute(new Float32Array(N * 2), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.P); g.setAttribute('al', this.A); const I = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(I);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(1, 1, 1) } }, vertexShader: 'attribute float al; varying float v; void main(){ v=al; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; uniform vec3 c; void main(){ gl_FragColor=vec4(c,v); }' }); this.m = new THREE.Mesh(g, this.mat); this.m.frustumCulled = false; this.m.renderOrder = 7; scene.add(this.m); }
  clear() { this.pts.length = 0; this.m.visible = false; }
  push(p, a, w) { const L = this.pts[0]; if (L && L.p.distanceToSquared(p) < 1.2) { L.p.copy(p); L.a = a; return; } this.pts.unshift({ p: p.clone(), a, w }); if (this.pts.length > this.N) this.pts.pop(); }
  tick(dt, cam) { const n = this.pts.length; this.m.visible = n > 2; if (n < 3) return; const d = new THREE.Vector3(), v = new THREE.Vector3(), P = this.P.array, A = this.A.array; for (let i = 0; i < n; i++) { const q = this.pts[i]; q.a -= dt * 0.55; const a = this.pts[Math.max(i - 1, 0)].p, b = this.pts[Math.min(i + 1, n - 1)].p; d.subVectors(a, b); v.subVectors(cam.position, q.p); d.cross(v).normalize().multiplyScalar(q.w * (1 + i * 0.02)); P[i * 6] = q.p.x + d.x; P[i * 6 + 1] = q.p.y + d.y; P[i * 6 + 2] = q.p.z + d.z; P[i * 6 + 3] = q.p.x - d.x; P[i * 6 + 4] = q.p.y - d.y; P[i * 6 + 5] = q.p.z - d.z; A[i * 2] = A[i * 2 + 1] = Math.max(0, q.a) * (1 - i / this.N) * clamp((v.length() - 7) / 9, 0, 1); } this.g.setDrawRange(0, (n - 1) * 6); this.P.needsUpdate = this.A.needsUpdate = true; }
}

/* ==================== hız çizgileri (kamera uzayı) ==================== */
export class SpeedLines {
  constructor(cam) { const N = 90, r = rng(3), P = [], D = [], I = []; for (let i = 0; i < N; i++) { const a = r() * 6.283, R = 7 + r() * 16, z = r() * 120, w = 0.02 + r() * 0.03; for (const [e, s] of [[0, -1], [0, 1], [1, -1], [1, 1]]) { P.push(Math.cos(a) * R - Math.sin(a) * w * s, Math.sin(a) * R + Math.cos(a) * w * s, z); D.push(e); } const o = i * 4; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('e', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I); this.u = { tr: { value: 0 }, s: { value: 0 } };
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'attribute float e; uniform float tr,s; varying float v; void main(){ float z=mod(position.z+tr,120.); v=smoothstep(0.,25.,z)*smoothstep(120.,80.,z)*(1.-e*.9); vec3 p=vec3(position.xy,-(120.-z)-e*(2.+s*13.)); gl_Position=projectionMatrix*vec4(p,1.); }', fragmentShader: 'varying float v; uniform float s; void main(){ gl_FragColor=vec4(vec3(1.),v*s*.5); }' })); this.m.frustumCulled = false; this.m.renderOrder = 9; cam.add(this.m); }
  tick(dt, v, s) { this.u.tr.value = (this.u.tr.value + v * dt * 1.4) % 120; this.u.s.value = s; this.m.visible = s > 0.02; }
}

/* ==================== toplanabilirler ==================== */
export class Course {
  constructor(scene, world) {
    this.w = world; this.scene = scene; this.N = 150; const M = (o) => fx(new THREE.MeshStandardMaterial(o), null, 'std');
    const coin = merge([new THREE.CylinderGeometry(1.15, 1.15, 0.2, 26).rotateX(Math.PI / 2), new THREE.TorusGeometry(1.15, 0.17, 8, 28), (() => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832 + Math.PI / 2, r = i % 2 ? 0.32 : 0.74; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: false }).translate(0, 0, -0.17); })()]);
    this.cm = fx(new THREE.MeshStandardMaterial({ color: 0xffb21a, metalness: 0.92, roughness: 0.22, emissive: 0xff9000, emissiveIntensity: 0.42 }), (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n float ca=uTime*3.4+instanceMatrix[3].z*.09; mat2 cr=mat2(cos(ca),sin(ca),-sin(ca),cos(ca)); objectNormal.xz=cr*objectNormal.xz;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.xz=cr*transformed.xz;'); }, 'coin');
    this.coins = new THREE.InstancedMesh(coin, this.cm, this.N); this.coins.frustumCulled = false; this.coins.castShadow = true; scene.add(this.coins); this.cl = [];
    // hız halkası
    const ringG = new THREE.TorusGeometry(7, 0.62, 14, 64), glow = (r, g, b) => fx(new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) }), null, 'gl');
    this.rings = []; for (let i = 0; i < 6; i++) { const g = new THREE.Group(); const a = new THREE.Mesh(ringG, M({ color: 0x12c8ff, emissive: 0x08a8ff, emissiveIntensity: 1.5, roughness: 0.25 })), b = new THREE.Mesh(new THREE.TorusGeometry(7.75, 0.16, 8, 64), glow(0.4, 2.2, 3.4)); g.add(a, b); const ch = []; for (let k = 0; k < 8; k++) { const q = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.4, 4).rotateX(-Math.PI / 2), glow(2.6, 2.4, 0.9)); const an = (k / 8) * 6.283; q.position.set(Math.cos(an) * 5.6, Math.sin(an) * 5.6, 0); g.add(q); ch.push(q); } g.visible = false; scene.add(g); this.rings.push({ g, on: 0, x: 0, y: 0, d: 0, ch, s: 1 }); }
    // yakıt bidonu
    this.cans = []; for (let i = 0; i < 4; i++) { const g = new THREE.Group(), red = M({ color: 0xe8291f, roughness: 0.3 }), w = M({ color: 0xffffff, roughness: 0.4 }), k = M({ color: 0x222831, roughness: 0.5 }); const a = (q, m) => { const o = new THREE.Mesh(q, m); o.castShadow = true; g.add(o); }; a(new THREE.BoxGeometry(2.6, 3.3, 1.2), red); a(new THREE.BoxGeometry(2.0, 0.34, 0.8).translate(-0.1, 2.0, 0), red); a(new THREE.CylinderGeometry(0.3, 0.3, 0.75, 12).rotateZ(-0.6).translate(1.1, 1.9, 0), k); for (const s of [-1, 1]) { a(new THREE.BoxGeometry(0.34, 2.9, 0.08).rotateZ(0.66).translate(0, 0, 0.63 * s), w); a(new THREE.BoxGeometry(0.34, 2.9, 0.08).rotateZ(-0.66).translate(0, 0, 0.63 * s), w); } const h = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.12, 8, 40), glow(3.2, 1.5, 0.4)); g.add(h); g.visible = false; scene.add(g); this.cans.push({ g, on: 0 }); }
    // termik (yükselen hava)
    this.therm = []; const tm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, tN: U.tN }, vertexShader: 'varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 m=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-m.xyz))); gl_Position=projectionMatrix*m; }', fragmentShader: 'varying vec2 vUv; varying float vF; uniform float uTime; uniform sampler2D tN; void main(){ float s=texture2D(tN,vec2(vUv.x*3.+vUv.y*.35,vUv.y*.5-uTime*.32)).a; float l=smoothstep(.62,.9,s); float h=smoothstep(0.,.18,vUv.y)*smoothstep(1.,.55,vUv.y); float a=(l*.8+.10)*h*smoothstep(.0,.6,vF); gl_FragColor=vec4(vec3(1.,.93,.72)*a*.85,a); }' });
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(15, 10, 1, 28, 1, true).translate(0, 0.5, 0), tm); m.renderOrder = 4; m.visible = false; scene.add(m); this.therm.push({ m, on: 0 }); }
    this.dm = new THREE.Object3D();
  }
  reset(seed, map, L, hasFuel) { this.R = rng(seed); this.next = 62; this.first = 1; this.cl.length = 0; this.map = map; this.L = L; this.hasFuel = hasFuel; this.nr = 170; this.nt = 330; this.nf = 420; for (const o of [...this.rings, ...this.cans]) { o.on = 0; o.g.visible = false; } for (const t of this.therm) { t.on = 0; t.m.visible = false; } this.coins.count = 0; }
  free(x, y, d, r = 5) { return y > this.w.H(x, d) + 11 && !this.w.hit(x, y, d, r); }
  spawn(f) {
    const R = this.R, H = (x, d) => this.w.H(x, d), look = 420 + f.v * 3.2; if (this.next < f.d + look && this.next < this.L - 60) {
      const F1 = this.first; this.first = 0; const n = F1 ? 8 : 8 + ((R() * 7) | 0), sp = 6.5 + f.v * 0.055, k = F1 ? 3 : (R() * 4) | 0; let x = F1 ? f.x + f.yaw * 60 + (R() - 0.5) * 18 : clamp(f.x + (R() - 0.5) * 130, -this.map.half * 0.8, this.map.half * 0.8), y0 = F1 ? this.map.H0 + 7 + f.v * 0.12 : clamp(f.y * 0.75 + (R() - 0.65) * 45, 0, this.map.ceil - 35); const ph = R() * 6;
      if (this.cl.length + n <= this.N) for (let i = 0; i < n; i++) { const t = i / (n - 1), d = this.next + i * sp; let cx = x, y = y0; if (k === 0) y += Math.sin(t * 3.14) * 13; else if (k === 1) cx += Math.sin(t * 6.28 + ph) * 13; else if (k === 2) { cx += Math.cos(t * 9 + ph) * 6.5; y += Math.sin(t * 9 + ph) * 6.5; } else y -= t * 14; y = Math.max(y, H(cx, d) + 16); if (this.free(cx, y, d, 3)) this.cl.push({ x: cx, y, d, g: 0 }); }
      this.next += n * sp + 45 + R() * 70 + f.v * 0.5;
    }
    if (this.nr < f.d + look && this.nr < this.L - 120) { const o = this.rings.find((q) => !q.on); if (o) { let x = clamp(f.x + (R() - 0.5) * 120, -130, 130), y = clamp(f.y * 0.8 + (R() - 0.55) * 40, 0, this.map.ceil - 30); for (let i = 0; i < 6; i++) { y = Math.max(y, H(x, this.nr) + 24); if (this.free(x, y, this.nr, 9)) { o.on = 1; o.x = x; o.y = y; o.d = this.nr; o.s = 1; o.g.position.set(x, y, -this.nr); o.g.scale.setScalar(1); o.g.visible = true; break; } x = clamp(x + (R() - 0.5) * 100, -140, 140); y += 10; } } this.nr += 190 + R() * 170 + f.v * 1.1; }
    if (this.nt < f.d + look && this.nt < this.L - 200) { const t = this.therm.find((q) => !q.on); if (t) { const x = clamp(f.x + (R() - 0.5) * 150, -130, 130), h = Math.max(H(x, this.nt), 0); t.on = 1; t.x = x; t.d = this.nt; t.y0 = h; t.y1 = Math.min(h + 120, this.map.ceil); t.m.position.set(x, h, -this.nt); t.m.scale.set(1, t.y1 - h, 1); t.m.visible = true; } this.nt += 420 + R() * 380 + f.v * 1.6; }
    if (this.hasFuel && this.nf < f.d + look && this.nf < this.L - 200) { const c = this.cans.find((q) => !q.on); if (c) { let x = clamp(f.x + (R() - 0.5) * 110, -120, 120), y = Math.max(clamp(f.y * 0.7 + (R() - 0.5) * 30, 0, this.map.ceil - 40), H(x, this.nf) + 20); if (this.free(x, y, this.nf, 6)) { c.on = 1; c.x = x; c.y = y; c.d = this.nf; c.g.visible = true; } } this.nf += 720 + R() * 620 + f.v * 3; }
  }
  /* cb: {coin, ring, can, therm} */
  tick(f, dt, cb) {
    this.spawn(f); const D = this.dm, t = U.uTime.value; let n = 0;
    for (let i = this.cl.length - 1; i >= 0; i--) { const c = this.cl[i], dx = f.x - c.x, dy = f.y - c.y, dd = f.d - c.d, q = dx * dx + dy * dy + dd * dd; if (q < 130 || c.g) { c.g = Math.min(1, c.g + dt * 5); const k = 1 - Math.exp(-dt * (6 + c.g * 26)); c.x += dx * k; c.y += dy * k; c.d += (dd + f.v * dt) * k; } if (q < 13 || (c.g >= 1 && q < 60)) { cb.coin(c); this.cl.splice(i, 1); } else if (dd > 26) this.cl.splice(i, 1); }
    for (const c of this.cl) { D.position.set(c.x, c.y + Math.sin(t * 2 + c.d * 0.1) * 0.35, -c.d); D.scale.setScalar(1 - c.g * 0.35); D.updateMatrix(); this.coins.setMatrixAt(n++, D.matrix); } this.coins.count = n; this.coins.visible = n > 0; this.coins.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) { if (!r.on) continue; r.g.rotation.z += dt * 0.9; r.ch.forEach((q, i) => { q.position.z = -((t * 5 + i * 0.4) % 2.4) + 1; }); if (r.on === 2) { r.s += dt * 5; r.g.scale.setScalar(r.s); if (r.s > 2.6) { r.on = 0; r.g.visible = false; } continue; } const dd = f.d - r.d; if (dd > -f.v * dt * 1.2 - 1.5 && dd < 6 && Math.hypot(f.x - r.x, f.y - r.y) < 8.4) { r.on = 2; cb.ring(r); } else if (dd > 30) { r.on = 0; r.g.visible = false; } }
    for (const c of this.cans) { if (!c.on) continue; c.g.position.set(c.x, c.y + Math.sin(t * 2.2) * 0.6, -c.d); c.g.rotation.y = t * 1.8; const dd = f.d - c.d; if (Math.abs(dd) < 6 + f.v * dt && Math.hypot(f.x - c.x, f.y - c.y) < 7) { c.on = 0; c.g.visible = false; cb.can(c); } else if (dd > 30) { c.on = 0; c.g.visible = false; } }
    for (const q of this.therm) { if (!q.on) continue; const dd = f.d - q.d; if (Math.hypot(f.x - q.x, dd) < 17 && f.y < q.y1) { f.lift += (26 - f.lift) * (1 - Math.exp(-dt * 7)); cb.therm(q); } if (dd > 60) { q.on = 0; q.m.visible = false; } }
  }
}

/* ==================== son işleme: HDR + parlama + renk ==================== */
export class Post {
  constructor(r) {
    this.r = r; this.s = new THREE.Scene(); this.c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s.add(this.q);
    const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', mk = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } }, 'uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c=(texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px).rgb)*.25; if(th>0.){ c=min(c,vec3(12.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th*2.2,l); } gl_FragColor=vec4(c,1.); }');
    this.up = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, 'uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,vUv).rgb*.25; c+=(texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv-px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb+texture2D(t,vUv-px*vec2(0.,1.)).rgb)*.125; c+=(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv-px*vec2(1.,-1.)).rgb)*.0625; gl_FragColor=vec4(c*k,1.); }'); this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.fin = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, b: { value: null }, bl: { value: 0.5 }, rad: { value: 0 }, vig: { value: 1 }, fl: { value: 0 }, sat: { value: 1.12 }, asp: { value: 1 } }, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vUv; uniform sampler2D t,b; uniform float bl,rad,vig,fl,sat,asp;
      void main(){ vec2 d=vUv-vec2(.5,.52); vec3 c; if(rad>.004){ c=vec3(0.); float m=dot(d,d)*rad; for(int i=0;i<7;i++) c+=texture2D(t,vUv-d*m*float(i)*.055).rgb; c/=7.; } else c=texture2D(t,vUv).rgb;
        c+=texture2D(b,vUv).rgb*bl; float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,sat),vec3(0.)); vec2 v=d*vec2(min(asp,1.4),1.); c*=1.-vig*smoothstep(.18,.95,dot(v,v)*1.7)*.42; c=mix(c,vec3(3.),fl);
        gl_FragColor=vec4(c,1.); #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }`.replace('#include <tonemapping', '\n#include <tonemapping') });
    this.mips = [];
  }
  size(w, h, samples, bloom) {
    if (this.rt) this.rt.dispose(); for (const m of this.mips) m.dispose(); this.mips = []; this.bloom = bloom; this.w = w; this.h = h;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: true, stencilBuffer: false }); this.fin.uniforms.asp.value = w / h;
    if (bloom) { let a = w >> 1, b = h >> 1; for (let i = 0; i < 5; i++) { a = Math.max(a >> 1, 4); b = Math.max(b >> 1, 4); this.mips.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })); } } else { this.mips.push(new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false })); }
  }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.s, this.c); }
  render(scene, cam) {
    const r = this.r, ac = r.autoClear; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); r.autoClear = false;
    if (this.bloom) { let src = this.rt, w = this.w, h = this.h; const d = this.down.uniforms, u = this.up.uniforms; this.mips.forEach((m, i) => { d.t.value = src.texture; d.px.value.set(1 / w, 1 / h); d.th.value = i ? 0 : 0.95; this.pass(this.down, m); src = m; w = m.width; h = m.height; }); for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; u.t.value = m.texture; u.px.value.set(1 / m.width, 1 / m.height); u.k.value = 0.85; this.pass(this.up, this.mips[i - 1]); } }
    const f = this.fin.uniforms; f.t.value = this.rt.texture; f.b.value = this.mips[0].texture; this.pass(this.fin, null); r.autoClear = ac;
  }
}
