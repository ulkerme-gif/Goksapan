// pad.js — fırlatma tepesi: ahşap platform, evrimleşen dev sapan ve esneyen lastikler
import { THREE, U, fx, canvasTex, rng, tint, merge, box, cyl, clamp, lerp } from './core.js';
import { matSolid } from './props.js';
import { std } from './planekit.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const plank = () => canvasTex(512, 512, (c, W, H) => { const r = rng(21); for (let i = 0; i < 8; i++) { const s = 0.82 + r() * 0.3; c.fillStyle = `rgb(${168 * s},${116 * s},${70 * s})`; c.fillRect(0, i * 64, W, 64); for (let k = 0; k < 46; k++) { c.strokeStyle = `rgba(60,32,12,${r() * 0.28})`; c.lineWidth = 0.6 + r() * 1.8; const y = i * 64 + r() * 64; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(170, y + r() * 8 - 4, 340, y + r() * 8 - 4, W, y); c.stroke(); } c.fillStyle = 'rgba(20,10,4,.75)'; c.fillRect(0, i * 64, W, 3); for (const x of [18, W - 24]) { c.beginPath(); c.arc(x, i * 64 + 18, 4, 0, 7); c.arc(x, i * 64 + 46, 4, 0, 7); c.fill(); } } });
const bark = () => canvasTex(256, 512, (c, W, H) => { c.fillStyle = '#7a5231'; c.fillRect(0, 0, W, H); const r = rng(6); for (let i = 0; i < 420; i++) { c.strokeStyle = `rgba(${r() < 0.6 ? '45,26,12' : '176,128,82'},${0.1 + r() * 0.35})`; c.lineWidth = 1 + r() * 4; const x = r() * W, y = r() * H; c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 6 - r() * 12, y + 30, x + 6 - r() * 12, y + 70, x, y + 60 + r() * 70); c.stroke(); } });
const carbon = () => canvasTex(64, 64, (c) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? '#1b1e25' : '#2b303a'; c.fillRect(x * 8, y * 8, 8, 8); } });

export const STYLES = ['Dal Sapan', 'Demir Kuşaklı Sapan', 'Çelik Sapan', 'Karbon Sapan'];
export const styleOf = (lvl) => (lvl >= 21 ? 3 : lvl >= 13 ? 2 : lvl >= 6 ? 1 : 0);
const ARM = V(7.4, 9.2, -5.2);

export class Pad {
  constructor(scene) {
    this.g = new THREE.Group(); scene.add(this.g); this.style = -1; this.rest = V(0, 5.4, -1.2); this.back = V(0, -0.34, 0.94).normalize();
    this.std = std;
    const w = std({ map: plank(), roughness: 0.78 }), wd = std({ color: 0x5d3f27, roughness: 0.85 }), st = std({ color: 0x9aa3af, metalness: 0.95, roughness: 0.32 });
    const add = (g, m, p = this.g) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; p.add(q); return q; };
    const deck = new THREE.BoxGeometry(17, 0.5, 26); { const u = deck.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 2, u.getY(i) * 3.2); } add(deck.translate(0, 0.75, 6), w);
    const P = []; for (const x of [-7.6, 0, 7.6]) for (const z of [-6, 2, 10, 18]) P.push(tint(cyl(0.34, 0.42, 9, 8, x, -3.7, z), 0x5d3f27)); for (const z of [-6, 18]) P.push(tint(box(17, 0.5, 0.5, 0, 0.35, z), 0x4b321f));
    // korkuluk + bayraklar + malzemeler
    for (const s of [-1, 1]) { for (let i = 0; i < 6; i++) P.push(tint(box(0.28, 1.7, 0.28, s * 8.2, 1.8, -2 + i * 4), 0x7a5636)); P.push(tint(box(0.2, 0.2, 21, s * 8.2, 2.6, 8), 0x8d6540)); P.push(tint(cyl(0.09, 0.12, 9, 6, s * 8.2, 5, 18.6), 0xdfe3e8)); }
    for (const [x, z, c] of [[-6.6, 15.5, 0xd6362b], [-5.3, 16.4, 0x2b6fc2], [6.7, 16.2, 0xe5a81f]]) { P.push(tint(cyl(0.6, 0.6, 1.7, 14, x, 1.85, z), c)); for (const y of [1.35, 2.35]) P.push(tint(cyl(0.64, 0.64, 0.09, 14, x, y, z), 0xf1f1f1)); }
    P.push(tint(box(1.9, 1.3, 1.3, 6.3, 1.65, 12.2), 0xa87945), tint(box(1.4, 1.1, 1.1, 6.5, 2.85, 12.1), 0xb98a55), tint(box(1.2, 0.8, 0.7, -6.7, 1.4, 11), 0xd6362b), tint(box(0.6, 0.1, 0.1, -6.7, 1.95, 11), 0x222222));
    add(merge(P), matSolid);
    // eğimli raylar
    const L = 17, ry = Math.asin(-this.back.y); for (const x of [-0.85, 0.85]) { const r = add(new THREE.BoxGeometry(0.2, 0.26, L), st); r.position.set(x, 0, 0); this.rail(r, L); } for (let i = 0; i < 9; i++) { const r = add(new THREE.BoxGeometry(2.4, 0.16, 0.34), wd); const t = i / 8; r.position.copy(this.rest).addScaledVector(this.back, -3 + t * 15).add(V(0, -2.3, 0)); r.rotation.x = ry; if (r.position.y < 1.1) r.visible = false; const h = r.position.y - 1; if (h > 0.4) { const k = add(new THREE.BoxGeometry(0.2, h, 0.2).translate(-0.85, -h / 2, 0), wd); k.position.copy(r.position); const k2 = add(new THREE.BoxGeometry(0.2, h, 0.2).translate(0.85, -h / 2, 0), wd); k2.position.copy(r.position); } }
    const i0 = this.g.children.length; // kızak
    this.cart = new THREE.Group(); add(new THREE.BoxGeometry(2.3, 0.26, 2.0), std({ color: 0xd6362b, roughness: 0.35 }), this.cart); for (const x of [-0.95, 0.95]) for (const z of [-0.7, 0.7]) { add(new THREE.CylinderGeometry(0.24, 0.24, 0.2, 14).rotateZ(Math.PI / 2).translate(x, -0.18, z), st, this.cart); } for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.16, 1.1, 1.2).rotateZ(-s * 0.5).translate(s * 0.55, 0.5, 0), wd, this.cart); this.cart.rotation.x = ry; this.g.add(this.cart);
    // rüzgâr tulumu
    this.sock = new THREE.Group(); this.sock.position.set(-8.2, 9.2, 18.6); for (let i = 0; i < 5; i++) { const m = add(new THREE.CylinderGeometry(0.5 - i * 0.07, 0.43 - i * 0.07, 0.85, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.45 + i * 0.85), std({ color: i % 2 ? 0xffffff : 0xff5a26, roughness: 0.8, side: THREE.DoubleSide }), this.sock); } this.sock.rotation.y = 0.8; this.g.add(this.sock);
    // lastikler
    this.bandMat = std({ color: 0xc23a22, roughness: 0.42 }); this.bands = []; const bg = new THREE.CylinderGeometry(1, 1, 1, 10, 1).translate(0, 0.5, 0); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(bg, this.bandMat); m.castShadow = true; m.frustumCulled = false; this.g.add(m); this.bands.push(m); }
    this.pouch = add(new THREE.BoxGeometry(2.4, 0.85, 0.2), std({ color: 0x5a3520, roughness: 0.7 }));
    this.move = this.g.children.slice(2, i0); this.wob = 0; this.wobV = 0; this.setPull(0, 0);
  }
  rail(r, L) { const c = this.rest.clone().addScaledVector(this.back, 4.4).add(V(0, -2.1, 0)); r.position.set(r.position.x, c.y, c.z); r.rotation.x = Math.asin(-this.back.y); }
  setLevel(lvl) {
    const s = styleOf(lvl); if (s === this.style) return; this.style = s; if (this.sling) this.g.remove(this.sling); const g = (this.sling = new THREE.Group()); this.g.add(g); const std = this.std;
    const add = (ge, m) => { const q = new THREE.Mesh(ge, m); q.castShadow = q.receiveShadow = true; g.add(q); };
    const M = [std({ map: bark(), roughness: 0.9 }), std({ map: bark(), roughness: 0.6, color: 0xffd9b0 }), std({ color: 0xc92a20, roughness: 0.28, metalness: 0.35 }), std({ map: carbon(), roughness: 0.25, metalness: 0.5 })][s];
    if (M.map && s < 2) M.map.repeat.set(1.5, 3); if (s === 3) M.map.repeat.set(10, 60);
    const steel = std({ color: 0xaab2bd, metalness: 1, roughness: 0.25 }), glow = fx(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.2, 3.6) }), null, 'gl');
    const tube = (pts, r0, r1, seg = 40) => { const c = new THREE.CatmullRomCurve3(pts), ge = new THREE.TubeGeometry(c, seg, 1, 14), p = ge.attributes.position, u = ge.attributes.uv, q = V(0, 0, 0); for (let i = 0; i < p.count; i++) { const t = u.getX(i); c.getPointAt(t, q); let r = lerp(r0, r1, t); if (s === 0) r *= 1 + 0.12 * Math.sin(t * 19 + 1) + 0.06 * Math.sin(u.getY(i) * 12.6 + t * 9); p.setXYZ(i, q.x + (p.getX(i) - q.x) * r, q.y + (p.getY(i) - q.y) * r, q.z + (p.getZ(i) - q.z) * r); } ge.computeVertexNormals(); return ge; };
    add(tube([V(0, -5, -5.4), V(0, 0, -5.4), V(0, 2.2, -5.3)], 1.25, 1.12, 16), M);
    for (const k of [-1, 1]) { add(tube([V(0, 1.3, -5.3), V(k * 1.5, 2.7, -5.3), V(k * 5.6, 4.0, -5.25), V(k * 7.3, 6.4, -5.2), V(k * ARM.x, ARM.y + 0.9, ARM.z)], 1.08, 0.62), M); add(new THREE.SphereGeometry(0.72, 16, 12).scale(1, 0.6, 1).translate(k * ARM.x, ARM.y + 0.9, ARM.z), s === 2 ? steel : M);
      if (s >= 1) { for (const [x, y, r] of [[k * 7.36, 7.6, 0.86], [k * 7.0, 5.7, 0.93], [k * 3.2, 3.15, 1.06]]) add(new THREE.CylinderGeometry(r, r, 0.42, 20).rotateZ(Math.abs(x) < 4 ? -k * 1.2 : -k * 0.25).translate(x, y, -5.24), steel); }
      if (s === 3) for (const y of [6.6, 7.0, 8.3]) add(new THREE.TorusGeometry(0.88, 0.06, 8, 28).rotateX(Math.PI / 2).translate(k * 7.34, y, -5.2), glow);
      add(new THREE.CylinderGeometry(0.82, 0.82, 0.62, 18).translate(k * ARM.x, ARM.y, ARM.z), s === 3 ? glow : std({ color: s ? 0x2a2d34 : 0xc9a46a, roughness: 0.7 })); }
    if (s >= 2) { add(new THREE.CylinderGeometry(2.0, 2.4, 1.2, 24).translate(0, 1.4, -5.4), steel); for (const k of [-1, 1]) add(tube([V(k * 7.2, 5.9, -5.2), V(k * 6.4, 3, -2.5), V(k * 5.2, 1, 0)], 0.26, 0.3, 14), steel); }
    this.bandMat.color.set([0xc23a22, 0x1f2126, 0xffb81c, 0x0b6fd6][s]); this.bandMat.emissive.set(s === 3 ? 0x1aa0ff : 0); this.bandMat.emissiveIntensity = s === 3 ? 1.6 : 0;
  }
  /* çekilmiş konumda uçağın yeri */
  seat(pull, out) { return out.copy(this.rest).addScaledVector(this.back, pull * 11.5); }
  setPull(pull, yaw, free) {
    const p = this.seat(pull, V(0, 0, 0)); this.cart.position.copy(p).add(V(0, -1.55, 0)); if (this.cart.position.y < 1.35) this.cart.position.y = 1.35;
    const c = free != null ? this.rest.clone().addScaledVector(this.back, free) : p.clone(); c.x += yaw * -2.2 * pull; if (free != null) c.y -= 0.35; else { c.addScaledVector(this.back, (this.tail || 1.1) + 0.12); c.y += this.high || 0; } this.pouch.position.copy(c); this.pouch.visible = true;
    const q = new THREE.Quaternion(), up = V(0, 1, 0);
    this.bands.forEach((m, i) => { const s = i < 2 ? -1 : 1, dy = i % 2 ? 0.2 : -0.2; const a = V(s * ARM.x, ARM.y + dy, ARM.z), b = V(c.x + s * 1.15, c.y + dy * 1.1, c.z), d = b.sub(a), l = d.length(); m.position.copy(a); m.quaternion.copy(q.setFromUnitVectors(up, d.normalize())); const r = clamp(0.24 * Math.sqrt(9 / l), 0.09, 0.26); m.scale.set(r, l, r); });
  }
  snap() { this.wob = 0; this.wobV = -150; this.free = true; }
  tick(dt) { this.sock.rotation.x = -0.12 + Math.sin(U.uTime.value * 1.7) * 0.08; this.sock.rotation.y = 0.8 + Math.sin(U.uTime.value * 0.6) * 0.2; if (this.free) { const n = 4; for (let i = 0; i < n; i++) { const h = dt / n; this.wobV += (-this.wob * 520 - this.wobV * 5) * h; this.wob += this.wobV * h; } this.setPull(0, 0, clamp(this.wob, -6, 6)); this.cart.position.copy(this.rest).add(V(0, -1.55, -0.5)); if (Math.abs(this.wobV) < 0.2 && Math.abs(this.wob) < 0.02) this.free = false; } }
}
