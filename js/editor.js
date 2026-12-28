// editor.js — atölye: parça seçme, dokunarak koyma, silme, boyama, simetri, geri alma, planlar ve denge göstergesi
import { THREE, clamp, damp } from './core.js';
import { LABS, BODY, SHAPE, WING, WSHAPE, ITEM, CATS, PAINT, def, priceOf, lvlOf, nameOf } from './parts.js';
import { key, cells, center, occupy, why, loose, mirrorOf, count, analyze, advice, cleanShip } from './ship.js';
import { geo, partMat, quat } from './partgeo.js';
import { matrixOf } from './craft.js';
import { PLANS } from './plans.js';
import { discount } from './tycoon.js';

const $ = (i) => document.getElementById(i), V3 = THREE.Vector3, DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const ICO = 88, COLS = 9;

export class Editor {
  /* o: { scene, cam, R, canvas, save(), store(), rebuild(), sfx, nf, pop, onChange } */
  constructor(o) {
    Object.assign(this, o); this.tool = 'add'; this.cat = 'govde'; this.sel = 'kar.kup'; this.shape = { govde: 'kup', kanat: 'panel' }; this.sym = true; this.rot = 0; this.col = 1; this.undo = []; this.redo = []; this.yaw = 1.1; this.pit = 0.44; this.dist = 15; this.d1 = 15; this.on = false; this.showBal = true; this.pan = new V3(); this.ptr = new Map(); this.cand = [];
    const g = (this.g = new THREE.Group()); g.visible = false; this.scene.add(g);
    this.gm = new THREE.MeshBasicMaterial({ color: 0x3fe07a, transparent: true, opacity: 0.55, depthWrite: false, fog: false }); this.ghost = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(), this.gm); m.visible = false; m.renderOrder = 9; g.add(m); return m; });
    this.dots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.085), new THREE.MeshBasicMaterial({ color: 0x9fe9ff, transparent: true, opacity: 0.85, fog: false }), 600); this.dots.frustumCulled = false; this.dots.count = 0; this.dots.renderOrder = 4; g.add(this.dots);
    this.box = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xc8f1ff, transparent: true, opacity: 0.95, fog: false })); g.add(this.box); this.floor = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xb8ecff, transparent: true, opacity: 0.42, depthWrite: false, fog: false })); g.add(this.floor);
    const ball = (c, r) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), new THREE.MeshBasicMaterial({ color: c, depthTest: false, transparent: true, opacity: 0.95, fog: false })); m.renderOrder = 20; g.add(m); return m; };
    this.com = ball(0xffc02e, 0.2); this.colm = ball(0x1f9dff, 0.17); this.colm.add(new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 12).translate(0, 0.75, 0), this.colm.material), new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 8).translate(0, 0.36, 0), this.colm.material)); this.colm.children.forEach((q) => (q.renderOrder = 20));
    this.events(); this.ui();
  }
  get S() { return this.save(); }
  /* atölyenin sahnedeki yeri: platformun arka ucu */
  spot(pad, out) { return out.copy(pad).add(new V3(0, 2.6 - LABS[this.S.lab - 1].y[0], 9)); }
  open(pad) { this.on = true; this.g.visible = true; this.pos = this.spot(pad, new V3()); this.g.position.copy(this.pos); this.undo = []; this.redo = []; this.frame(); this.pan.set(0, 0, 0); this.d1 = this.dist = this.fitD(); this.pick(this.sel); this.setTool('add'); this.refresh(); }
  fitD() { const B = LABS[this.S.lab - 1]; return 8.5 + Math.max(B.W * 1.5, (B.z[1] - B.z[0]) * 0.72); }
  close() { this.on = false; this.g.visible = false; this.ptr.clear(); }
  frame() {
    const B = LABS[this.S.lab - 1], x0 = -B.W - 0.5, x1 = B.W + 0.5, y0 = B.y[0] - 0.5, y1 = B.y[1] + 0.5, z0 = B.z[0] - 0.5, z1 = B.z[1] + 0.5, P = [], F = [], c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) for (const t of [[0, 0.12], [0.88, 1]]) for (const k of t) P.push(...c[a].map((v, i) => v + (c[b][i] - v) * k)); // yalnız köşeler çizilir
    for (let x = x0; x <= x1 + 0.01; x++) F.push(x, y0, z0, x, y0, z1); for (let z = z0; z <= z1 + 0.01; z++) F.push(x0, y0, z, x1, y0, z); for (const k of [0, 0.7, 1.4]) for (const h of [0, 0.12]) P.push(-0.9, y0, z0 - 0.3 - k - h, 0, y0, z0 - 1.2 - k - h, 0, y0, z0 - 1.2 - k - h, 0.9, y0, z0 - 0.3 - k - h); // burun yönü okları
    this.box.geometry.dispose(); this.box.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); this.floor.geometry.dispose(); this.floor.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(F, 3));
  }
  camera(T, L, port) {
    const B = LABS[this.S.lab - 1], cy = (B.y[0] + B.y[1]) / 2 * 0.5, cz = (B.z[0] + B.z[1]) / 2; const d = this.dist * (port ? 1.5 : 1), c = Math.cos(this.pit); L.copy(this.pos).add(this.pan); L.y += cy - (port ? d * 0.10 : d * 0.09); L.z += cz; T.set(L.x + Math.sin(this.yaw) * c * d, L.y + Math.sin(this.pit) * d, L.z + Math.cos(this.yaw) * c * d);
  }
  tick(dt) { this.dist = damp(this.dist, this.d1, 9, dt); const t = performance.now() / 1000; this.gm.opacity = 0.45 + 0.14 * Math.sin(t * 6); const s = 1 + 0.12 * Math.sin(t * 4); this.com.scale.setScalar(s); }

  /* ---------- yerleştirme ---------- */
  auto(k, f) { const d = def(k), s = d.shape; let r = 0; if (s === 'kama' || s === 'burun') r = f === 4 ? 1 : 0; else if (s === 'kiris') r = f < 2 ? 1 : f < 4 ? 2 : 0; else if (s === 'dik') r = f === 3 ? 1 : 0; else if (d.prop) r = f === 4 ? 1 : 0; return (r + this.rot) % d.rot; }
  /* hedef hücreye (T) oturan ilk uygun konum. f: hangi yüze takılıyor */
  fit(k, T, f, occ) { const d = def(k), [, h, l] = d.size, r = this.auto(k, f); let zs = [...Array(l)].map((_, i) => i); if (f === 5) zs.reverse(); let ys = [...Array(h)].map((_, i) => i); if (f === 3) ys.reverse(); for (const j of ys) for (const i of zs) { const p = { k, x: T[0], y: T[1] - j, z: T[2] - i, r, c: 0 }; if (!why(this.S.ship, p, this.S.lab, occ)) return p; } return null; }
  /* bütün uygun yerler */
  scan() {
    this.cand = []; const S = this.S, d = def(this.sel); if (this.tool !== 'add' || !d || d.cat === 'kokpit' || S.ship.length >= LABS[S.lab - 1].max) { this.dots.count = 0; return; } const occ = occupy(S.ship), seen = new Set(), M = new THREE.Matrix4(), flat = d.cat === 'kanat' && !d.fin; let n = 0;
    S.ship.forEach((q) => { const qw = def(q.k).cat === 'kanat'; for (const [x, y, z] of cells(q)) DIRS.forEach(([a, b, c], f) => { if (flat && qw && b) return; const T = [x + a, y + b, z + c], id = key(...T); if (occ.has(id) || seen.has(id)) return; const p = this.fit(this.sel, T, f, occ); if (!p) return; seen.add(id); this.cand.push({ T, f, p }); }); });
    for (const c of this.cand) if (n < 600) { M.makeTranslation(...c.T); this.dots.setMatrixAt(n++, M); } this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true;
  }
  ray(x, y) { const n = new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), r = new THREE.Raycaster(); r.setFromCamera(n, this.cam); r.ray.origin.sub(this.pos); return r.ray; }
  /* ışının vurduğu ilk parça ve yüzü */
  hit(ray) {
    let best = null; const b = new THREE.Box3(), v = new V3(); this.S.ship.forEach((p, i) => { const [w, h, l] = def(p.k).size, thin = def(p.k).S ? 0.16 : 0.5; b.min.set(p.x - 0.5, p.y - thin, p.z - 0.5); b.max.set(p.x + w - 0.5, p.y + h - 1 + thin, p.z + l - 0.5); const q = ray.intersectBox(b, v); if (!q) return; const t = q.distanceTo(ray.origin); if (best && t >= best.t) return; const e = 0.004, f = Math.abs(q.x - b.max.x) < e ? 0 : Math.abs(q.x - b.min.x) < e ? 1 : Math.abs(q.y - b.max.y) < e ? 2 : Math.abs(q.y - b.min.y) < e ? 3 : Math.abs(q.z - b.max.z) < e ? 4 : 5; best = { i, t, f, at: q.clone() }; }); return best;
  }
  /* dokunulan yere en uygun konum: önce dokunulan yüz, olmazsa parmağın altındaki boş yer */
  aim(x, y) {
    const ray = this.ray(x, y), H = this.hit(ray), v = new V3(); let best = null, bs = 1e9;
    if (H) { const p = this.S.ship[H.i], c = [Math.round(clamp(H.at.x, p.x, p.x + def(p.k).size[0] - 1)), Math.round(clamp(H.at.y, p.y, p.y + def(p.k).size[1] - 1)), Math.round(clamp(H.at.z, p.z, p.z + def(p.k).size[2] - 1))], T = c.map((q, i) => q + DIRS[H.f][i]), id = key(...T); const m = this.cand.find((q) => key(...q.T) === id); if (m) return this.fit(this.sel, T, H.f, occupy(this.S.ship)) || m.p; }
    for (const q of this.cand) { v.set(...q.T); const t = v.clone().sub(ray.origin).dot(ray.direction); if (t < 0) continue; const off = ray.distanceToPoint(v); let s; if (H) { s = v.distanceTo(H.at); if (s > 1.7) continue; } else { if (off > 0.95) continue; s = off + t * 0.02; } if (s < bs) { bs = s; best = q.p; } } return best;
  }
  show(p) { const L = p ? [p] : []; if (p && this.sym) { const m = mirrorOf(p); if (m.x !== p.x && !why([...this.S.ship, p], m, this.S.lab)) L.push(m); } this.ghost.forEach((g, i) => { const q = L[i]; g.visible = !!q; if (!q) return; g.geometry = geo(q.k, q.x < 0); g.matrixAutoUpdate = false; g.matrix.copy(matrixOf(q)); g.matrixWorldNeedsUpdate = true; }); }
  price(inv, n = 1) { return Math.ceil(priceOf(inv) * discount(this.S.fac) * n); }
  free(inv) { return (this.S.inv[inv] || 0) - (count(this.S.ship)[inv] || 0); }
  /* n parça ayır; depoda yoksa satın al */
  take(inv, n) { const S = this.S, need = n - this.free(inv); if (need > 0) { const c = this.price(inv, need); if (S.money < c) { this.sfx.no(); this.toast(`${this.nf(c - S.money)} para daha lazım`, 1); return false; } S.money -= c; S.inv[inv] = (S.inv[inv] || 0) + need; this.spent = c; } return true; }
  push() { this.undo.push(JSON.stringify(this.S.ship)); if (this.undo.length > 80) this.undo.shift(); this.redo.length = 0; }
  put(p) {
    const S = this.S, inv = def(p.k).inv, L = [p]; if (this.sym) { const m = mirrorOf(p); if (m.x !== p.x && !why([...S.ship, p], m, S.lab) && S.ship.length + 2 <= LABS[S.lab - 1].max) L.push(m); } this.spent = 0; const had = this.free(inv);
    if (!this.take(inv, L.length)) { if (L.length > 1 && had >= 1) { L.pop(); if (!this.take(inv, 1)) return; } else return; } this.push(); if (this.painting && this.col) for (const q of L) q.c = this.col; S.ship.push(...L); this.sfx.place(def(p.k).cat); if (this.spent) this.toast('-' + this.nf(this.spent)); this.changed();
  }
  erase(i) {
    const S = this.S; if (!i) { this.sfx.no(); return this.toast('Kokpit sökülmez, başkasıyla değiştirilir', 1); } const p = S.ship[i], out = [i]; if (this.sym) { const m = mirrorOf(p), j = S.ship.findIndex((q) => q !== p && q.k === m.k && q.x === m.x && q.y === m.y && q.z === m.z); if (j > 0 && j !== i) out.push(j); }
    this.push(); let ship = S.ship.filter((_, k) => !out.includes(k)); const lo = new Set(loose(ship)); ship = ship.filter((_, k) => !lo.has(k)); const n = S.ship.length - ship.length; S.ship = ship; this.sfx.remove(); this.toast(`${n} parça depoya döndü`); this.changed();
  }
  brush(i) { const S = this.S, p = S.ship[i], L = [p]; if (this.sym) { const m = mirrorOf(p), q = S.ship.find((o) => o !== p && o.k === m.k && o.x === m.x && o.y === m.y && o.z === m.z); if (q) L.push(q); } if (L.every((q) => (q.c || 0) === this.col)) return; this.push(); for (const q of L) q.c = this.col; this.sfx.paint(); this.changed(true); }
  swap(k) { const S = this.S; if (S.ship[0].k === k) return; if (!this.take(k, 1)) return; this.push(); S.ship[0] = { ...S.ship[0], k }; this.sfx.buy(); this.changed(); }
  step(a, b) { if (!a.length) return this.sfx.no(); b.push(JSON.stringify(this.S.ship)); const s = JSON.parse(a.pop()), S = this.S, n = count(s); if (Object.keys(n).some((k) => (S.inv[k] || 0) < n[k])) { b.pop(); return this.toast('O parçalar satılmış', 1); } S.ship = s; this.sfx.click(); this.changed(); }
  apply(ship, name) { // hazır plan ya da kayıtlı tasarım
    const S = this.S, sh = cleanShip(ship, S.lab), n = count(sh); let c = 0; const buy = {}; for (const k in n) { const m = n[k] - (S.inv[k] || 0); if (m > 0) { buy[k] = m; c += this.price(k, m); } } if (S.money < c) { this.sfx.no(); this.toast(`${this.nf(c - S.money)} para daha lazım`, 1); return false; }
    this.push(); S.money -= c; for (const k in buy) S.inv[k] = (S.inv[k] || 0) + buy[k]; S.ship = sh; this.sfx.buy(); this.toast(name + ' kuruldu'); this.changed(); return true;
  }
  missing(ship) { const n = count(cleanShip(ship, this.S.lab)); let c = 0; for (const k in n) { const m = n[k] - (this.S.inv[k] || 0); if (m > 0) c += this.price(k, m); } return c; }
  sell() { const inv = def(this.sel).inv, f = this.free(inv); if (f <= 0 || !priceOf(inv)) return this.sfx.no(); const c = Math.floor(priceOf(inv) * 0.5 * f); this.S.inv[inv] -= f; this.S.money += c; this.sfx.coin(); this.toast(`${f} ${nameOf(inv)} satıldı: +${this.nf(c)}`); this.changed(true); }
  changed() { this.store(); this.rebuild(); this.refresh(); this.onChange(); }

  /* ---------- dokunma ---------- */
  events() {
    const c = this.canvas; let mode = null, x0 = 0, y0 = 0, pd = 0, mx = 0, my = 0;
    c.addEventListener('pointerdown', (e) => { if (!this.on) return; this.ptr.set(e.pointerId, [e.clientX, e.clientY]); try { c.setPointerCapture(e.pointerId); } catch (_) { /* yok say */ } if (this.ptr.size === 2) { mode = 'pinch'; this.show(null); const [a, b] = [...this.ptr.values()]; pd = Math.hypot(a[0] - b[0], a[1] - b[1]); mx = (a[0] + b[0]) / 2; my = (a[1] + b[1]) / 2; return; } mode = 'tap'; x0 = e.clientX; y0 = e.clientY; if (this.tool === 'add') this.show(this.aim(x0, y0)); });
    c.addEventListener('pointermove', (e) => {
      if (!this.on) return; if (!this.ptr.has(e.pointerId)) { if (e.pointerType === 'mouse' && this.tool === 'add') this.show(this.aim(e.clientX, e.clientY)); return; } const q = this.ptr.get(e.pointerId), dx = e.clientX - q[0], dy = e.clientY - q[1]; this.ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (mode === 'pinch' && this.ptr.size === 2) { const [a, b] = [...this.ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), X = (a[0] + b[0]) / 2, Y = (a[1] + b[1]) / 2; this.d1 = clamp((this.d1 * pd) / Math.max(d, 10), 5, 42); pd = d; const k = this.dist * 0.0016, r = new V3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); this.pan.addScaledVector(r, -(X - mx) * k); this.pan.y += (Y - my) * k; this.pan.clamp(new V3(-8, -5, -10), new V3(8, 6, 10)); mx = X; my = Y; return; }
      if (mode === 'tap' && Math.hypot(e.clientX - x0, e.clientY - y0) > 9) { mode = 'orbit'; this.show(null); } if (mode === 'orbit') { this.yaw -= dx * 0.0062; this.pit = clamp(this.pit + dy * 0.005, -0.75, 1.45); }
    });
    const up = (e) => { if (!this.on || !this.ptr.has(e.pointerId)) return; this.ptr.delete(e.pointerId); if (mode === 'tap' && e.type === 'pointerup') this.tap(e.clientX, e.clientY); if (e.pointerType !== 'mouse') this.show(null); if (!this.ptr.size) mode = null; else mode = 'wait'; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => { if (!this.on) return; e.preventDefault(); this.d1 = clamp(this.d1 * Math.exp(e.deltaY * 0.0012), 5, 42); }, { passive: false });
  }
  tap(x, y) {
    if (this.tool === 'add') { const d = def(this.sel), S = this.S; if (d.cat === 'kokpit') return this.toast('Kokpiti listeden seçmen yeterli'); if (S.ship.length >= LABS[S.lab - 1].max) { this.sfx.no(); return this.toast(`Bu atölye en çok ${LABS[S.lab - 1].max} parça alır`, 1); } const p = this.aim(x, y); if (p) this.put(p); else { const H = this.hit(this.ray(x, y)); if (H) { this.sfx.no(); this.toast('Bu parça oraya sığmıyor', 1); } } return; }
    const H = this.hit(this.ray(x, y)); if (!H) return; if (this.tool === 'del') this.erase(H.i); else this.brush(H.i);
  }

  /* ---------- arayüz ---------- */
  toast(t, bad, ms = 1700) { const e = $('edT'); e.textContent = t; e.className = 'on' + (bad ? ' bad' : ''); clearTimeout(this.tt); this.tt = setTimeout(() => (e.className = ''), ms); }
  setTool(t) { this.tool = t; document.body.dataset.tool = t; for (const b of $('tools').querySelectorAll('[data-t]')) b.classList.toggle('on', b.dataset.t === t); $('pals').hidden = t !== 'paint'; this.show(null); this.scan(); }
  pick(k) { this.sel = k; const d = def(k); this.cat = d.cat; if (d.shape) this.shape[d.cat] = d.shape; this.rot = 0; if (d.cat === 'kokpit') { if (d.lvl <= this.S.lab) this.swap(k); } this.scan(); this.palette(); }
  ico(k) { const i = this.idx && this.idx[k]; if (i === undefined) return ''; const n = this.rows; return `background-image:url(${this.sheet});background-size:${COLS * 100}% ${n * 100}%;background-position:${((i % COLS) / (COLS - 1)) * 100}% ${(((i / COLS) | 0) / (n - 1)) * 100}%`; }
  ui() {
    $('tools').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t; if (t) { this.sfx.click(); return this.setTool(t); } switch (b.id) { case 'tSym': this.sym = !this.sym; b.classList.toggle('on', this.sym); this.sfx.click(); this.toast(this.sym ? 'Simetri açık: iki yana birden' : 'Simetri kapalı'); break; case 'tRot': { const d = def(this.sel); if (d.rot < 2) { this.toast('Bu parça dönmez', 1); break; } this.rot = (this.rot + 1) % d.rot; this.sfx.click(); this.toast('Yön ' + (this.rot + 1) + '/' + d.rot); this.scan(); break; } case 'tUn': this.step(this.undo, this.redo); break; case 'tRe': this.step(this.redo, this.undo); break; case 'tBal': this.showBal = !this.showBal; b.classList.toggle('on', this.showBal); this.sfx.click(); this.refresh(); break; case 'tPlan': this.plans(); $('oPlan').classList.add('on'); this.sfx.click(); break; } });
    $('pals').innerHTML = PAINT.map((c, i) => `<button data-c="${i}" aria-label="Renk ${i}" style="background:${c == null ? 'repeating-linear-gradient(45deg,#c4935a 0 6px,#a87845 6px 12px)' : '#' + c.toString(16).padStart(6, '0')}"></button>`).join(''); $('pals').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; this.col = +b.dataset.c; this.sfx.click(); this.colors(); }); this.colors();
    $('tabs').innerHTML = CATS.map(([id, n]) => `<button data-cat="${id}">${n}</button>`).join(''); $('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; this.sfx.click(); this.goCat(b.dataset.cat); });
    $('shapes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; this.shape[this.cat] = b.dataset.s; this.sfx.click(); if (this.tool !== 'add') this.setTool('add'); this.pick(def(this.sel).inv + '.' + b.dataset.s); });
    $('list').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k, d = def(k); if (d.lvl > this.S.lab) { this.sfx.no(); return this.toast(`${LABS[d.lvl - 1].name} seviyesinde açılır`, 1); } this.sfx.click(); if (this.tool !== 'add') this.setTool('add'); this.pick(k); }); $('edSell').addEventListener('click', () => this.sell());
    addEventListener('keydown', (e) => { if (!this.on || document.querySelector('.ov.on')) return; const z = (e.ctrlKey || e.metaKey) && e.code === 'KeyZ'; if (z) { e.preventDefault(); e.shiftKey ? this.step(this.redo, this.undo) : this.step(this.undo, this.redo); } else if (e.code === 'KeyR') $('tRot').click(); else if (e.code === 'KeyX' || e.code === 'Delete') this.setTool(this.tool === 'del' ? 'add' : 'del'); });
  }
  goCat(c) { this.cat = c; const open = (k) => def(k).lvl <= this.S.lab; if (c === 'govde' || c === 'kanat') { const M = Object.keys(c === 'govde' ? BODY : WING).map((m) => m + '.' + this.shape[c]).filter(open); const own = M.filter((k) => this.free(def(k).inv) > 0); this.pick((own.length ? own : M).pop()); } else { const L = Object.keys(ITEM).filter((k) => ITEM[k].cat === c && open(k)); if (c === 'kokpit') { this.sel = this.S.ship[0].k; this.scan(); this.palette(); } else if (L.length) this.pick(L.pop()); else { this.sel = Object.keys(ITEM).find((k) => ITEM[k].cat === c); this.scan(); this.palette(); } } if (this.tool !== 'add') this.setTool('add'); const s = $('list').querySelector('.on'); if (s) s.scrollIntoView({ inline: 'center', block: 'nearest' }); }
  colors() { for (const b of $('pals').children) b.classList.toggle('on', +b.dataset.c === this.col); }
  palette() {
    const c = this.cat, S = this.S, two = c === 'govde' ? [BODY, SHAPE] : c === 'kanat' ? [WING, WSHAPE] : null, cnt = count(S.ship); for (const b of $('tabs').children) b.classList.toggle('on', b.dataset.cat === c);
    $('shapes').innerHTML = two ? Object.entries(two[1]).map(([s, h]) => `<button data-s="${s}" class="${this.shape[c] === s ? 'on' : ''}"><i style="${this.ico(def(this.sel).inv + '.' + s)}"></i><span>${h.short || h.name}</span></button>`).join('') : ''; $('shapes').hidden = !two;
    const L = two ? Object.keys(two[0]).map((m) => m + '.' + this.shape[c]) : Object.keys(ITEM).filter((k) => ITEM[k].cat === c), x = $('list').scrollLeft;
    $('list').innerHTML = L.map((k) => { const d = def(k), lk = d.lvl > S.lab, f = (S.inv[d.inv] || 0) - (cnt[d.inv] || 0), cur = c === 'kokpit' ? S.ship[0].k === k : this.sel === k, own = c === 'kokpit' && S.inv[k]; return `<button data-k="${k}" class="${lk ? 'lock' : ''} ${cur ? 'on' : ''}"><i style="${this.ico(k)}"></i><b>${two ? two[0][d.inv].name : d.name}</b><small>${lk ? `<svg class="ic"><use href="#i-lock"/></svg>Sv. ${d.lvl}` : f > 0 && c !== 'kokpit' ? `<em>${f} tane</em>` : own ? '<em>Senin</em>' : `<svg class="ic"><use href="#i-coin"/></svg>${this.nf(this.price(d.inv))}`}</small></button>`; }).join(''); $('list').scrollLeft = x;
    const d = def(this.sel), f = this.free(d.inv); $('edI').innerHTML = `<b>${d.name}</b><span>${this.about(d)}</span>`; $('edSell').hidden = !(f > 0 && priceOf(d.inv) && c !== 'kokpit'); $('edSell').textContent = `${f} fazlayı sat`;
  }
  about(d) { const a = [`Ağırlık ${(d.m * 10).toFixed(0)}`]; if (d.S) a.push(`Kaldırma ${(d.S * d.L * 10).toFixed(0)}`); if (d.T) a.push(`İtki ${d.T}`); if (d.cap) a.push(`Yakıt ${d.cap}`); if (d.J) a.push(`Güç ${d.J}`); a.push(`Sağlamlık ${Math.round(d.hp)}`); if (d.fin) a.push('Savrulmayı önler'); if (d.ctl) a.push('Dönüşü çevikleştirir'); if (d.tip) a.push('Süzülmeyi artırır'); if (d.shape === 'burun') a.push('Rüzgârı deler'); if (d.shape === 'kiris') a.push('Hafif iskelet'); if (d.info) a.push(d.info); return a.join(' · '); }
  refresh() {
    const S = this.S, st = (this.st = analyze(S.ship, S.up)), B = LABS[S.lab - 1]; this.com.visible = this.showBal; this.colm.visible = this.showBal && !!st.col; this.com.position.set(...st.com); if (st.col) this.colm.position.set(st.col[0], st.com[1], st.col[2]);
    const set = (i, t) => { $(i).textContent = t; }; set('sM', (st.M * 10).toFixed(0)); set('sG', st.S > 0.5 ? st.ld.toFixed(1) : '0'); set('sV', Math.round(st.launchV * 3.6) + ' km/s'); set('sT', st.T ? st.thrust.toFixed(1) : '0'); set('sF', st.fuel ? st.fuel.toFixed(0) + ' sn' : '0'); set('sN', `${st.n}/${B.max}`); $('sN').className = st.n >= B.max ? 'bad' : '';
    /* denge çubuğu: sol burun ağır, sağ kuyruk ağır */
    const x = st.S > 0.5 ? clamp(0.5 - (st.sm - 0.7) / 3.6, 0.02, 0.98) : 0.5; $('balN').style.left = x * 100 + '%'; $('bal').classList.toggle('off', st.S <= 0.5); const a = advice(st, S.ship)[0]; $('adv').textContent = a[1]; $('adv').className = a[0]; $('tUn').disabled = !this.undo.length; $('tRe').disabled = !this.redo.length;
    const nx = LABS[S.lab]; $('bLab').innerHTML = nx ? `<span>${B.name}</span><b>${nx.name} yap</b><em><svg class="ic"><use href="#i-coin"/></svg>${this.nf(nx.cost)}</em>` : `<span>Atölye son seviyede</span><b>${B.name}</b>`; $('bLab').className = !nx ? 'max' : S.money >= nx.cost ? 'ok' : ''; this.scan(); this.palette();
  }
  plans() {
    const S = this.S; $('plL').innerHTML = PLANS.map((p, i) => { const lk = p.lvl > S.lab, c = lk ? 0 : this.missing(p.ship); return `<li class="${lk ? 'lock' : ''}"><img alt="" src="${this.shot('p' + i, p.ship)}"><div><b>${p.name}</b><small>${lk ? LABS[p.lvl - 1].name + ' ile açılır' : `${p.ship.length} parça, ${c ? 'eksikler ' + this.nf(c) : 'parçaların tamam'}`}</small></div>${lk ? '' : `<button data-pl="${i}" class="${S.money >= c ? '' : 'no'}">Kur</button>`}</li>`; }).join('');
    $('plS').innerHTML = S.slots.map((q, i) => `<li>${q ? `<img alt="" src="${this.shot('s' + i + JSON.stringify(q).length + q.length, q)}">` : '<i></i>'}<div><b>Tasarım ${i + 1}</b><small>${q ? `${q.length} parça${this.missing(q) ? ', eksikler ' + this.nf(this.missing(q)) : ''}` : 'Boş'}</small></div><button data-ps="${i}">Kaydet</button><button data-pg="${i}" ${q ? '' : 'disabled'}>Yükle</button></li>`).join('');
  }

  /* ---------- simgeler: parçaların gerçek modelinden tek resim ---------- */
  stage(w, h, fill) {
    const R = this.R, s = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace; s.environment = this.scene.environment; s.environmentIntensity = 0.75; const l = new THREE.DirectionalLight(0xfff4e2, 2.6); l.position.set(-3, 6, 5); s.add(l, new THREE.HemisphereLight(0xffffff, 0x9a8f80, 0.9)); const cam = fill(s);
    const o = R.getRenderTarget(), a = R.getClearAlpha(), bg = R.shadowMap.enabled; R.setClearAlpha(0); R.setRenderTarget(rt); R.clear(); R.render(s, cam); const px = new Uint8Array(w * h * 4); R.readRenderTargetPixels(rt, 0, 0, w, h, px); R.setRenderTarget(o); R.setClearAlpha(a); R.shadowMap.enabled = bg; rt.dispose();
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); x.putImageData(im, 0, 0); return c.toDataURL('image/png');
  }
  icons() {
    const K = [...Object.keys(BODY).flatMap((m) => Object.keys(SHAPE).map((s) => m + '.' + s)), ...Object.keys(WING).flatMap((m) => Object.keys(WSHAPE).map((s) => m + '.' + s)), ...Object.keys(ITEM)]; this.idx = {}; this.rows = Math.ceil(K.length / COLS);
    this.sheet = this.stage(COLS * ICO, this.rows * ICO, (s) => { K.forEach((k, i) => { this.idx[k] = i; const g = geo(k), m = new THREE.Mesh(g, partMat), r = g.boundingSphere.radius * (def(k).cat === 'kanat' ? 0.86 : 1), h = new THREE.Group(); m.quaternion.copy(quat(k, 0)); m.position.copy(g.boundingSphere.center).multiplyScalar(-1); h.add(m); h.scale.setScalar(0.47 / r); h.rotation.set(0.5, def(k).cat === 'kanat' ? 0.5 : def(k).jet || def(k).prop ? 2.5 : -0.65, 0, 'XYZ'); h.position.set(i % COLS, -((i / COLS) | 0), 0); s.add(h); }); const c = new THREE.OrthographicCamera(-0.5, COLS - 0.5, 0.5, 0.5 - this.rows, 0.1, 10); c.position.z = 4; return c; });
  }
  shot(id, ship) {
    this.shots ||= {}; if (this.shots[id]) return this.shots[id]; if (Object.keys(this.shots).length > 40) this.shots = {}; const by = new Map(); let R = 1, c = [0, 0, 0]; const bb = new THREE.Box3(); for (const p of ship) { const k = p.k + (p.x < 0 ? '<' : '>'); by.set(k, [...(by.get(k) || []), p]); bb.expandByPoint(new V3(...center(p))); } bb.getCenter(new V3()).toArray(c); for (const p of ship) R = Math.max(R, Math.hypot(...center(p).map((v, i) => v - c[i])) + 0.8);
    return (this.shots[id] = this.stage(260, 170, (s) => { const g = new THREE.Group(); for (const [k, L] of by) { const m = new THREE.InstancedMesh(geo(L[0].k, k.endsWith('<')), partMat, L.length); m.frustumCulled = false; L.forEach((p, i) => { m.setMatrixAt(i, matrixOf(p)); const h = PAINT[p.c || 0]; m.setColorAt(i, h == null ? new THREE.Color(-1, -1, -1) : new THREE.Color(h)); }); m.position.set(-c[0], -c[1], -c[2]); g.add(m); } s.add(g); const cam = new THREE.PerspectiveCamera(28, 260 / 170, 0.1, 200); cam.position.set(0.72, 0.62, 0.9).normalize().multiplyScalar(R * 3.3); cam.lookAt(0, -R * 0.02, 0); return cam; }));
  }
}
void lvlOf;
