// craft.js — kurulan uçağın sahnedeki hâli: parçaları çizer, pervaneleri döndürür, alevleri yakar, kopan parçaları savurur
import { THREE, clamp } from './core.js';
import { std, prop, flame, pilot } from './planekit.js';
import { def, PAINT } from './parts.js';
import { center, analyze, loose } from './ship.js';
import { geo, partMat, quat } from './partgeo.js';

const V3 = THREE.Vector3, M4 = THREE.Matrix4, ONE = new V3(1, 1, 1), ZERO = new M4().makeScale(0, 0, 0), tC = new THREE.Color(), NAT = new THREE.Color(-1, -1, -1);
const kindOf = (p) => p.k + (p.k.endsWith('.uc') && p.x < 0 ? '<' : '');
export const matrixOf = (p, out = new M4()) => out.compose(new V3(...center(p)), quat(p.k, p.r), ONE);
const paint = (c) => (PAINT[c || 0] == null ? NAT : tC.setHex(PAINT[c]));
const wood = std({ color: 0xc08a4e, roughness: 0.55 }), steel = std({ color: 0x2a2d34, roughness: 0.4, metalness: 0.4 }), tipM = std({ color: 0xffc02e, roughness: 0.5 }), canopy = new THREE.MeshPhysicalMaterial({ color: 0xbfe2ff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.28, envMapIntensity: 1.8, depthWrite: false, side: THREE.DoubleSide });
for (const m of [wood, steel, tipM, canopy]) m.userData.keep = 1;

export class Craft {
  constructor(ship, up) { this.root = new THREE.Group(); this.g = new THREE.Group(); this.root.add(this.g); this.root.userData = this; this.root.rotation.order = 'YXZ'; this.build(ship, up); }
  build(ship, up) {
    this.clear(); this.ship = ship; this.up = up; this.alive = ship.map(() => true); this.hp = ship.map((p) => def(p.k).hp); this.spec = analyze(ship, up); this.im = new Map(); this.at = []; this.extra = ship.map(() => []); this.props = []; this.jets = []; this.fire = new Map(); this.rate = 0;
    const by = new Map(); ship.forEach((p, i) => { const k = kindOf(p); if (!by.has(k)) by.set(k, []); by.get(k).push(i); });
    for (const [k, L] of by) { const m = new THREE.InstancedMesh(geo(k.replace('<', ''), k.endsWith('<')), partMat, L.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; L.forEach((i, n) => { m.setMatrixAt(n, matrixOf(ship[i])); m.setColorAt(n, paint(ship[i].c)); this.at[i] = [m, n]; }); this.g.add(m); this.im.set(k, m); }
    ship.forEach((p, i) => {
      const d = def(p.k), [x, y, z] = center(p), own = (o) => this.extra[i].push(o), B = { g: this.g, props: this.props };
      if (d.prop) { const s = p.r === 1 ? 1 : -1, g = prop(B, z + s * (p.k === 'e2' ? 0.62 : 0.56), y, d.prop, p.k === 'e3' ? 3 : 2, p.k === 'e1' ? wood : steel, { tip: p.k === 'e1' ? null : tipM, dir: x < 0 ? -1 : 1, w: p.k === 'e1' ? 0.2 : 0.17, x }); this.props[this.props.length - 1].i = i; own(g); }
      if (d.jet) { const rk = p.k === 'e6', io = p.k === 'e7', f = flame(B, x, y, z + (io ? 0.72 : 0.92), rk ? 0.38 : io ? 0.4 : 0.24, rk ? 5.2 : io ? 5.5 : 3.4, io ? 0x2aa8ff : rk ? 0xff8a2a : 0xff7a22, io ? 0xdff6ff : 0xfff0c8); f.userData.i = i; f.visible = false; this.jets.push(f); own(f); }
      if (d.J) { const f = flame(B, x, y + (p.k === 'b1' ? 0.1 : 0), z + d.size[2] / 2 - (p.k === 'b1' ? 0.06 : 0.05), p.k === 'b3' ? 0.34 : p.k === 'b2' ? 0.24 : 0.13, p.k === 'b3' ? 6 : p.k === 'b2' ? 4 : 2.2, 0xff8a1e, 0xfff4d0); f.visible = false; this.fire.set(i, f); own(f); }
      if (d.cat === 'kokpit') { const s = 0.78, c = pilot({ g: this.g }, y + (p.k === 'c1' ? 0.24 : 0.12), z + 0.06, s, p.k === 'c1' || p.k === 'c2'); own(c); c.traverse((o) => { if (o.isMesh) o.castShadow = true; }); if (p.k === 'c2') { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.34, 18, 1, true, Math.PI * 0.62, Math.PI * 0.76).translate(0, 0.33, 0), canopy); w.renderOrder = 6; this.g.add(w); own(w); } if (p.k === 'c3' || p.k === 'c4') { const w = new THREE.Mesh(p.k === 'c3' ? new THREE.SphereGeometry(0.46, 24, 14, 0, 6.3, 0, 1.75).scale(0.86, 1.32, 1.06).translate(0, 0.32, 0.02) : new THREE.SphereGeometry(0.4, 24, 16, 0, 6.3, 0, 1.9).scale(1, 1.35, 1).translate(0, 0.38, 0.05), canopy); w.renderOrder = 6; this.g.add(w); own(w); } }
    });
    this.measure();
  }
  /* parça değişince ölçüler: kamera uzaklığı, rampadaki yükseklik, kanat uçları */
  measure() {
    const s = this.spec; this.r = clamp(s.R / 4.4, 0.8, 2.3); this.bot = 0.5; this.lo = []; let a = [0.5, 0, 0], b = [-0.5, 0, 0], t = 0.5;
    this.ship.forEach((p, i) => { if (!this.alive[i]) return; const c = center(p), d = def(p.k); this.bot = Math.max(this.bot, 0.5 - p.y - (d.wheel ? 0.04 : 0)); t = Math.max(t, p.z + d.size[2] - 0.5); if (d.S || d.solid) { if (c[0] > a[0] || (d.S && c[0] === a[0])) a = [c[0], c[1], c[2] + 0.7]; if (c[0] < b[0] || (d.S && c[0] === b[0])) b = [c[0], c[1], c[2] + 0.7]; } });
    this.tips = [new V3(a[0] + 0.5, a[1], a[2]), new V3(b[0] - 0.5, b[1], b[2])]; this.tail = new V3(0, 0.05, t); this.lift = this.bot - 1.32; this.smoke = s.smoke.length ? s.smoke.map((h) => { tC.setHex(h); return [tC.r * 1.1, tC.g * 1.1, tC.b * 1.1]; }) : null;
  }
  /* L: kopan sıralar. Bağlantısı kesilenler de gider. Dönen: bu çağrıda ayrılan bütün sıralar */
  drop(L) {
    const out = new Set(L.filter((i) => this.alive[i])); if (!out.size) return []; for (const i of out) this.alive[i] = false;
    if (this.alive[0]) { const idx = this.ship.map((_, i) => i).filter((i) => this.alive[i]), lo = loose(idx.map((i) => this.ship[i])); for (const j of lo) { this.alive[idx[j]] = false; out.add(idx[j]); } }
    for (const i of out) { const [m, n] = this.at[i]; m.setMatrixAt(n, ZERO); m.instanceMatrix.needsUpdate = true; for (const o of this.extra[i]) o.visible = false; }
    this.props = this.props.filter((p) => this.alive[p.i]); this.jets = this.jets.filter((f) => this.alive[f.userData.i]);
    if (this.alive[0]) { this.map = this.ship.map((_, i) => i).filter((i) => this.alive[i]); this.spec = analyze(this.map.map((i) => this.ship[i]), this.up); for (const b of this.spec.boosts) b.i = b.i.map((j) => this.map[j]); this.measure(); }
    return [...out];
  }
  /* parçanın dünyadaki yeri */
  world(i, out = new M4()) { this.root.updateMatrixWorld(); return out.multiplyMatrices(this.g.matrixWorld, matrixOf(this.ship[i])); }
  tick(dt, thr, tur, v = 0) {
    void v; this.rate += (thr * 42 - this.rate) * (1 - Math.exp(-dt * 2.5)); const f = this.rate > 16;
    for (const p of this.props) { p.bl.rotation.z += this.rate * dt * p.dir; p.disc.rotation.z += this.rate * 0.27 * dt * p.dir; p.disc.visible = f; p.disc.material.opacity = clamp((this.rate - 16) / 16, 0, 1); for (const q of p.bl.children) q.visible = this.rate < 30; }
    for (const j of this.jets) { const u = j.material.uniforms.p; u.value += (thr * 0.62 + tur * 0.4 - u.value) * (1 - Math.exp(-dt * 8)); j.visible = u.value > 0.02; }
    for (const [i, j] of this.fire) { if (!this.alive[i]) continue; const on = tur && this.firing && this.firing.includes(i) ? 1 : 0, u = j.material.uniforms.p; u.value += (on - u.value) * (1 - Math.exp(-dt * 12)); j.visible = u.value > 0.02; }
  }
  clear() { if (!this.g) return; for (const o of [...this.g.children]) { this.g.remove(o); if (o.isInstancedMesh) { o.dispose(); continue; } o.traverse((q) => { if (!q.isMesh) return; q.geometry.dispose(); for (const m of [].concat(q.material)) if (!m.userData.keep) m.dispose(); }); } }
}

/* ==================== kopan parçalar ==================== */
export class Debris {
  constructor(scene, H) { this.s = scene; this.H = H; this.L = []; }
  add(craft, i, vel, spin = 9) {
    if (this.L.length > 70) this.kill(this.L.shift()); const p = craft.ship[i], M = craft.world(i), m = new THREE.InstancedMesh(geo(p.k, p.x < 0), partMat, 1); m.setMatrixAt(0, M); m.setColorAt(0, paint(p.c)); m.castShadow = true; m.frustumCulled = false; this.s.add(m);
    const o = { m, p: new V3(), q: new THREE.Quaternion(), s: new V3(), v: vel.clone(), w: new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spin), t: 0 }; M.decompose(o.p, o.q, o.s); this.L.push(o);
  }
  kill(o) { this.s.remove(o.m); o.m.dispose(); }
  clear() { for (const o of this.L) this.kill(o); this.L.length = 0; }
  tick(dt) {
    if (!this.L.length) return; const q = new THREE.Quaternion(), a = new V3(), M = new M4();
    for (let i = this.L.length - 1; i >= 0; i--) {
      const o = this.L[i]; o.t += dt; if (o.t > 9) { this.kill(o); this.L.splice(i, 1); continue; } o.v.y -= 20 * dt; o.v.multiplyScalar(1 - 0.25 * dt); o.p.addScaledVector(o.v, dt); const h = this.H(o.p.x, -o.p.z), g = Math.max(h, 0) + 0.35;
      if (o.p.y < g) { if (h < 0) { o.v.multiplyScalar(0.86); o.v.y = Math.max(o.v.y, -1.2); if (o.p.y < g - 2) { this.kill(o); this.L.splice(i, 1); continue; } } else { o.p.y = g; if (o.v.y < 0) o.v.y *= -0.36; o.v.x *= 0.74; o.v.z *= 0.74; o.w.multiplyScalar(0.62); } }
      const w = o.w.length(); if (w > 0.05) { q.setFromAxisAngle(a.copy(o.w).normalize(), w * dt); o.q.premultiply(q); } M.compose(o.p, o.q, o.s); o.m.setMatrixAt(0, M); o.m.instanceMatrix.needsUpdate = true;
    }
  }
}
