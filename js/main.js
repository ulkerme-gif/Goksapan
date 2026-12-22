// main.js — oyun döngüsü, durumlar (ana ekran → çekiş → uçuş → sonuç → evrim), kamera ve arayüz
import { THREE, U, fx, makeNoiseTex, clamp, lerp, damp, sstep, canvasTex } from './core.js';
import * as F from './flight.js';
import { MAPS } from './maps.js';
import { World } from './world.js';
import { Sky } from './sky.js';
import { Pad, STYLES, styleOf } from './pad.js';
import { makePlane } from './planes.js';
import { Particles, Trail, SpeedLines, Course, Post } from './fx.js';
import * as snd from './audio.js';

const $ = (i) => document.getElementById(i), ui = $('ui'), V3 = THREE.Vector3, Q = new URLSearchParams(location.search), TEST = Q.has('test');
const KEY = 'goksapan_v1';
let save = F.newSave();
try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && j.v === 1) save = { ...save, ...j, up: { ...save.up, ...j.up }, opt: { ...save.opt, ...j.opt } }; } catch (e) { /* kayıt yoksa yeni oyun */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* gizli mod */ } };
const nf = (n) => { n = Math.floor(n); return n < 1e5 ? n.toLocaleString('tr-TR') : n < 1e6 ? (n / 1e3).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' bin' : (n / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' mn'; };
const n1 = (n) => n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/* ==================== sahne ==================== */
const canvas = $('c');
const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: TEST, stencil: false, depth: false });
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.type = THREE.PCFShadowMap; R.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, 0.5, 6500); scene.add(cam); scene.fog = new THREE.FogExp2(0xffffff, 0.0005);
const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); sun.castShadow = true; sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.18; scene.add(sun, sun.target, hemi);
let world, sky, pad, course, parts, post, lines, trails = [], plane, P, map = MAPS[0], st = F.stats(save);
const flying = new V3(), tmp = new V3(), tmp2 = new V3();

/* ---------- kalite ---------- */
const QS = { low: { px: 1, bloom: 0, sh: 0, ms: 2, dens: 0.5, lod: 300 }, mid: { px: 1.5, bloom: 1, sh: 1024, ms: 4, dens: 0.85, lod: 420 }, high: { px: 2, bloom: 1, sh: 2048, ms: 4, dens: 1, lod: 720 } };
const touch = matchMedia('(pointer:coarse)').matches; let q = null, scale = 1, acc = 0, cnt = 0, bad = 0, good = 0;
const pickQ = () => (save.opt.q === 'auto' ? (touch ? 'mid' : 'high') : save.opt.q);
function applyQ(first) { const k = Q.get('q') || pickQ(); q = QS[k] || QS.mid; world.dens = q.dens; world.lodD = q.lod; R.shadowMap.enabled = sun.castShadow = q.sh > 0; if (q.sh) { sun.shadow.mapSize.set(q.sh, q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } scale = 1; resize(); if (!first) scene.traverse((o) => { if (o.material && o.material.isMaterial) o.material.needsUpdate = true; }); }
function resize() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, q.px) * scale; R.setPixelRatio(pr); R.setSize(w, h, false); const s = R.getDrawingBufferSize(new THREE.Vector2()); post.size(s.x, s.y, q.ms, q.bloom); cam.aspect = w / h; }
addEventListener('resize', () => post && resize()); addEventListener('orientationchange', () => setTimeout(() => post && resize(), 250));
function adapt(dt) { // kare hızına göre çözünürlüğü ayarla
  acc += dt; if (++cnt < 40) return; const ms = (acc / cnt) * 1000; acc = cnt = 0; if (ms > 21) { bad++; good = 0; } else if (ms < 17.4) { good++; bad = 0; } else bad = good = 0;
  if (bad >= 2 && scale > 0.5) { scale = Math.max(0.5, scale * 0.86); bad = 0; resize(); } else if (good >= 14 && scale < 1) { scale = Math.min(1, scale * 1.08); good = 0; resize(); }
}

/* ---------- bölüm yükleme ---------- */
const nextFrame = () => new Promise((r) => (TEST ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))));
async function prog(p, t) { $('lF').style.width = p * 100 + '%'; if (t) $('lT').textContent = t; await nextFrame(); }
async function loadMap(i, base = 0) {
  map = MAPS[i]; save.map = i; const S = (p) => base + (1 - base) * p; await prog(S(0.1), map.name + ' hazırlanıyor');
  const k = sky.bake(map); await prog(S(0.4)); scene.background = k.bg; scene.environment = k.env; scene.environmentIntensity = map.envI; scene.backgroundRotation.set(0, 0, 0);
  scene.fog.color.set(map.fog); scene.fog.density = map.fogDen; U.uFogSun.value.set(map.fogSun); U.uFogH.value = map.fogH; sun.color.set(map.sunCol); sun.intensity = map.sunI; hemi.color.set(map.sky); hemi.groundColor.set(map.gnd); hemi.intensity = map.hemiI;
  world.load(map); await prog(S(0.6)); world.update(0, true); await prog(S(0.85)); pad.g.position.set(0, map.H0 - 0.6, 0); markers.set(); st = F.stats(save); toIdle(true); updCam(0, true); R.setRenderTarget(post.rt); R.compile(scene, cam); R.setRenderTarget(null); tick(0.001); updCam(0, true); render(); await prog(1);
}

/* ---------- mesafe tabelaları ve rekor çizgisi ---------- */
const markers = {
  list: [], init() {
    const pole = new THREE.CylinderGeometry(0.22, 0.28, 9, 8), pm = fx(new THREE.MeshLambertMaterial({ color: 0xf3f4f6 }));
    for (let i = 0; i < 5; i++) { const g = new THREE.Group(), t = canvasTex(256, 112, () => {}), m = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 0.4), [pm, pm, pm, pm, fx(new THREE.MeshBasicMaterial({ map: t })), pm]); m.position.y = 10; m.castShadow = true; g.add(m); for (const s of [-1, 1]) { const p = new THREE.Mesh(pole, pm); p.position.set(s * 4.4, 3.4, -0.3); g.add(p); } scene.add(g); this.list.push({ g, t, n: -1 }); }
    const t = canvasTex(64, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,200,60,0)'); g.addColorStop(0.7, 'rgba(255,200,60,.22)'); g.addColorStop(1, 'rgba(255,220,120,.8)'); c.fillStyle = g; c.fillRect(0, 0, 64, 256); });
    this.rec = new THREE.Mesh(new THREE.PlaneGeometry(420, 34), fx(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); t.repeat.set(28, 1); this.rec.renderOrder = 3; scene.add(this.rec);
  },
  set() { this.step = [100, 250, 500, 500, 1000][map.i]; for (const m of this.list) m.n = -1; const b = save.best[map.i]; this.rec.visible = b > 60 && b < F.LENGTH[map.i] - 5; if (this.rec.visible) this.rec.position.set(0, Math.max(world.H(0, b), 0) + 15, -b); this.tick(0); },
  tick(d) { const f = Math.floor(d / this.step) + 1; for (let i = 0; i < 5; i++) { const n = f + i, m = this.list[n % 5]; if (m.n === n) continue; m.n = n; const D = n * this.step, x = n % 2 ? 34 : -34; m.g.visible = D < F.LENGTH[map.i] - 50 && D > 60; if (!m.g.visible) continue; m.g.position.set(x, Math.max(world.H(x, D), 0) - 1, -D); const c = m.t.image.getContext('2d'); c.fillStyle = '#1b2440'; c.fillRect(0, 0, 256, 112); c.strokeStyle = '#ffc02e'; c.lineWidth = 9; c.strokeRect(8, 8, 240, 96); c.fillStyle = '#fff'; c.font = '800 62px "Baloo 2",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(D >= 1000 ? n1(D / 1000).replace(',0', '') + ' km' : D + ' m', 128, 60); m.t.needsUpdate = true; } },
};

/* ==================== durum ==================== */
let state = 'load', T = 0, slow = 1, fl = null, pull = 0, aim = 0, needle = 0, launchQ = 1, run = null, shake = 0, flash = 0, endT = 0, debris = null, evo = null, camYaw = 0, camPitch = 0, fov = 58, orbit = 0, lastCreak = 0, turboHeld = false, recShown = false;
const LIFT = [0.1, 0.35, 0.75, 1.15, 0.6, 0.75, 0.5, 0.5, 0.35, 0.5];
const inp = { x: 0, y: 0, tx: 0, ty: 0, id: null, ox: 0, oy: 0, keys: new Set() };
const setUI = (c) => { ui.className = 's-' + c + (c === 'idle' && canEvo() ? ' ready' : ''); };
const canEvo = () => save.tier < F.TIERS.length - 1 && F.bought(save) >= F.TIERS[save.tier + 1].need;

function setPlane(p) { if (plane) { scene.remove(plane); plane.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); for (const m of [].concat(o.material)) { if (m.map) m.map.dispose(); m.dispose(); } }); } plane = p; P = p.userData; plane.rotation.order = 'YXZ'; scene.add(plane); }
function refreshPlane() { setPlane(makePlane(save.tier, save.up)); }
function seatPlane(pl, yaw) { pad.seat(pl, tmp).add(pad.g.position); plane.position.copy(tmp); plane.position.y += LIFT[save.tier]; plane.position.x += yaw * -2.2 * pl; plane.rotation.set(0.35, -yaw * 0.8, 0); }
function toIdle(quiet) {
  if (debris) restore(); state = 'idle'; T = 0; slow = 1; pull = 0; aim = 0; fl = null; inp.tx = inp.ty = inp.x = inp.y = 0; run = null; flash = 0; shake = 0; pad.free = false; pad.setLevel(save.up.sling); pad.setPull(0, 0); plane.visible = true; plane.scale.setScalar(1); seatPlane(0, 0); trails.forEach((t) => t.clear()); course.reset(1, map, 0, false); course.next = 1e9; course.nr = course.nt = course.nf = 1e9;
  if (!quiet) world.update(0, true); markers.set(); world.finDone = false; for (const c of world.chunks) for (const o of c.cols) o.done = 0; setUI('idle'); drawHome(); $('hint').style.display = save.flights < 4 ? '' : 'none';
}

/* ---------- çekiş ve fırlatma ---------- */
const PERF = 0.15, GOOD = 0.46;
{ const arc = (a) => { const f = (x) => { const an = Math.PI / 2 - x * 1.32; return `${160 + Math.cos(an) * 130} ${160 - Math.sin(an) * 130}`; }; return `M${f(-a)} A130 130 0 0 1 ${f(a)}`; }; $('zGood').setAttribute('d', arc(GOOD)); $('zPerf').setAttribute('d', arc(PERF)); }
function startPull() { if (state !== 'idle' || document.querySelector('.ov.on')) return false; state = 'pull'; T = 0; pull = 0; setUI('pull'); return true; }
function release() {
  if (state !== 'pull') return; if (pull < 0.22) { pull = 0; state = 'idle'; pad.setPull(0, 0); seatPlane(0, 0); setUI('idle'); return; }
  const a = Math.abs(needle); launchQ = a < PERF ? 1.15 : a < GOOD ? 1.05 : 0.97; state = 'launch'; T = 0; ui.className = 's-fly'; snd.sfx.launch(launchQ);
  save.flights++; st = F.stats(save); run = { coins: 0, coinV: 0, bonus: 0, rings: 0, n: 0 }; recShown = false; $('dVal').textContent = '0'; hud(true);
  if (launchQ > 1.1) banner('MÜKEMMEL!', 'Fırlatma hızı +%15'); else if (launchQ > 1) banner('GÜZEL!', 'Fırlatma hızı +%5');
}
function beginFlight() {
  fl = F.newFlight(st); fl.v = st.launchV * (0.5 + 0.5 * pull) * launchQ; fl.pitch = 0.36; fl.yaw = aim * 0.8; fl.x = plane.position.x; fl.y = plane.position.y; fl.d = -plane.position.z; state = 'fly'; T = 0; pad.snap(); shake = 0.55; camYaw = fl.yaw; camPitch = 0.3;
  course.reset((save.flights * 7919 + map.i * 13) >>> 0, map, F.LENGTH[map.i], st.thrust > 0);
  parts.burst(fl.x, fl.y - 1, -fl.d + 3, 26, () => ({ vx: (Math.random() - 0.5) * 16, vy: Math.random() * 7, vz: 4 + Math.random() * 14, life: 0.9, s0: 0.6, s1: 3.6, type: 3, a: 0.5, col: [0.95, 0.9, 0.82], drag: 2.5 }));
}

/* ---------- uçuş ---------- */
const env = () => ({ ceil: map.ceil, half: map.half, drag: map.drag });
const cb = {
  coin(c) { run.n++; const v = F.COIN[map.i]; run.coinV += v; snd.sfx.coin(); parts.burst(c.x, c.y, -c.d, 5, () => ({ vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, vz: -fl.v * 0.8 + (Math.random() - 0.5) * 8, life: 0.4, s0: 1.3, s1: 0, type: 2, col: [3, 1.9, 0.5], add: 1 })); if (run.n % 10 === 0) pop('+' + nf(v * 10 * st.income), 'y'); },
  ring(r) { run.rings++; fl.v += 7 + st.vb * 0.16; fl.lift += 5; shake = 0.35; run.zip = 0.7; snd.sfx.ring(); pop('HIZ!', 'b'); parts.burst(r.x, r.y, -r.d, 26, (t) => ({ vx: Math.cos(t * 6.28) * 16, vy: Math.sin(t * 6.28) * 16, vz: -fl.v * 0.5, life: 0.6, s0: 1.8, s1: 0, type: 2, col: [0.6, 2.2, 3.4], add: 1, drag: 1.5 })); },
  can() { fl.fuel = Math.min(st.fuel * 1.15, fl.fuel + st.fuel * 0.35 + 1.5); snd.sfx.can(); pop('Yakıt +', 'g'); },
  therm(q) { if (!q.said) { q.said = 1; setTimeout(() => (q.said = 0), 3000); pop('Termik! Yükseliyorsun', 'y'); hiss(); } },
};
const hiss = () => snd.sfx.ring();
function onArch() { const v = F.COIN[map.i] * 15; run.bonus += v; snd.sfx.record(); pop('KEMER GEÇİŞİ +' + nf(v * st.income), 'g'); }
function fly(dt) {
  const k = inp.keys, kx = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0), ky = (k.has('u') ? 1 : 0) - (k.has('d') ? 1 : 0); const tx = kx || inp.tx, ty = (ky || inp.ty) * (save.opt.inv ? -1 : 1); inp.x = damp(inp.x, tx, 9, dt); inp.y = damp(inp.y, ty, 9, dt);
  const n = Math.max(1, Math.ceil((fl.v * dt) / 2.4)), h = dt / n, e = env();
  for (let i = 0; i < n; i++) {
    if (state === 'win') { const ty = map.runY + 34; F.step(fl, { ...st, thrust: 0 }, { x: clamp(-fl.x * 0.012, -0.7, 0.7), y: clamp((ty - fl.y) * 0.05 + 0.25, -0.7, 0.8) }, { ...e, half: 999 }, h); fl.v = Math.max(fl.v, st.vb * 1.05); fl.y = Math.max(fl.y, map.runY + 14); }
    else F.step(fl, st, inp, e, h);
    if (state === 'fly') {
      const o = world.hit(fl.x, fl.y, fl.d, P.r * 2.1, onArch); if (o) return crash(o);
      const g = world.H(fl.x, fl.d), wet = g < -0.3 && !map.water.ice, y0 = Math.max(g, 0) + P.r * 0.95;
      if (fl.y < y0) { const sl = (world.H(fl.x, fl.d + 6) - g) / 6; fl.y = y0; if (!wet && (fl.vy < -17 || sl > 0.6 || fl.v * sl > 30)) return crash(); touch0(wet, g); if (state !== 'fly') return; }
      if (fl.d >= F.LENGTH[map.i]) win();
    }
  }
}
function touch0(wet, g) {
  const hard = fl.vy < -3.5; dust(wet, hard ? 22 : 6); if (hard) { wet ? snd.sfx.splash() : snd.sfx.thud(); shake = Math.max(shake, 0.4); }
  if (fl.v > st.vb * 0.95 && run.skips !== 3) { run.skips = (run.skips || 0) + 1; fl.pitch = 0.2 + Math.max(0, Math.atan((world.H(fl.x, fl.d + 8) - g) / 8)); fl.v *= 0.74; fl.y += 0.25; fl.vy = 4; fl.lift = 5; pop('Sekti!', ''); return; }
  state = wet ? 'sink' : 'slide'; T = 0; fl.vy = 0; run.wet = wet; $('warn').className = '';
}
const DUST = [[0.62, 0.52, 0.36], [0.95, 0.88, 0.7], [0.85, 0.52, 0.32], [1, 1, 1], [0.5, 0.5, 0.6]];
function dust(wet, n) { const c = wet ? [0.92, 0.98, 1] : DUST[map.i]; parts.burst(fl.x, fl.y - 0.6, -fl.d, n, () => ({ vx: (Math.random() - 0.5) * 9, vy: Math.random() * (wet ? 11 : 6), vz: -fl.v * 0.35 + (Math.random() - 0.5) * 8, life: wet ? 0.7 : 1.1, s0: wet ? 0.5 : 0.8, s1: wet ? 1.6 : 4, type: wet ? 0 : 3, a: wet ? 0.8 : 0.55, col: c, g: wet ? 16 : 0, drag: 1.5 })); }
function slide(dt) {
  T += dt; fl.v = Math.max(0, fl.v - (run.wet ? 26 : 13) * dt - fl.v * (run.wet ? 1.6 : 0.5) * dt); const cp = Math.cos(fl.yaw); fl.x += Math.sin(fl.yaw) * fl.v * dt; fl.d += cp * fl.v * dt; const g = Math.max(world.H(fl.x, fl.d), 0); fl.pitch = damp(fl.pitch, run.wet ? -0.12 : 0.03, 6, dt); fl.roll = damp(fl.roll, run.wet ? 0.1 : 0.12, 4, dt); fl.y = run.wet ? damp(fl.y, 0.2 - T * 0.5, 4, dt) : damp(fl.y, g + P.r * 0.95, 18, dt); if (fl.v > 3 && Math.random() < 0.8) dust(run.wet, 1);
  const o = world.hit(fl.x, fl.y, fl.d, P.r * 1.4); if (o && fl.v > 14) return crash(o); if (o) fl.v = 0; if (fl.v < 0.5 && T > 0.7) { endT += dt; if (endT > 0.55) finishRun('land'); }
}
function crash() {
  state = 'crash'; T = 0; endT = 0; slow = 0.28; shake = 1.3; flash = 0.16; snd.sfx.crash(); $('warn').className = ''; const v = new V3(Math.sin(fl.yaw) * fl.v, Math.max(fl.vy, -4), -Math.cos(fl.yaw) * fl.v), l = []; P.g.traverse((o) => { if (o.isMesh) l.push(o); }); debris = [];
  for (const m of l) { debris.push({ m, par: m.parent, p: m.position.clone(), q: m.quaternion.clone(), s: m.scale.clone(), vis: m.visible }); }
  for (const d of debris) { scene.attach(d.m); if (!d.m.geometry.boundingSphere) d.m.geometry.computeBoundingSphere(); const c = d.m.geometry.boundingSphere.center.clone(); d.c = c; const sp = 7 + Math.random() * 11, a = Math.random() * 6.28; d.v = new V3(v.x * 0.35 + Math.cos(a) * sp, v.y * 0.3 + 5 + Math.random() * 12, v.z * (0.12 + Math.random() * 0.35) + Math.sin(a) * sp); d.w = new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(13); if (d.m.material.isShaderMaterial) d.m.visible = false; }
  const x = fl.x, y = fl.y, z = -fl.d; parts.burst(x, y, z, 34, () => ({ vx: (Math.random() - 0.5) * 24 + v.x * 0.2, vy: Math.random() * 15, vz: (Math.random() - 0.5) * 24 + v.z * 0.2, life: 1.5 + Math.random(), s0: 1.5, s1: 8, type: 3, a: 0.6, col: [0.32, 0.31, 0.33], drag: 2 })); parts.burst(x, y, z, 46, () => ({ vx: (Math.random() - 0.5) * 44, vy: Math.random() * 26 - 4, vz: (Math.random() - 0.5) * 44, life: 0.5 + Math.random() * 0.7, s0: 1.4, s1: 0, type: 2, col: [4, 1.8, 0.5], add: 1, g: 22 })); if (save.tier > 1) parts.burst(x, y, z, 12, () => ({ vx: (Math.random() - 0.5) * 9, vy: Math.random() * 8, vz: (Math.random() - 0.5) * 9, life: 0.55, s0: 3, s1: 10, type: 0, a: 0.8, col: [3.2, 1.2, 0.3], add: 1 }));
  trails.forEach((t) => (t.off = 1));
}
const dq = new THREE.Quaternion();
function tickDebris(dt) { if (!debris) return; for (const d of debris) { const m = d.m; d.v.y -= 22 * dt; tmp.copy(d.c).multiply(m.scale).applyQuaternion(m.quaternion).add(m.position); tmp.addScaledVector(d.v, dt); const g = Math.max(world.H(tmp.x, -tmp.z), 0) + 0.2; if (tmp.y < g) { tmp.y = g; if (d.v.y < 0) d.v.y *= -0.35; d.v.x *= 0.72; d.v.z *= 0.72; d.w.multiplyScalar(0.6); } const w = d.w.length(); if (w > 0.05) { dq.setFromAxisAngle(tmp2.copy(d.w).normalize(), w * dt); m.quaternion.premultiply(dq); } m.position.copy(tmp).sub(tmp2.copy(d.c).multiply(m.scale).applyQuaternion(m.quaternion)); } }
function restore() { for (const d of debris) { d.par.add(d.m); d.m.position.copy(d.p); d.m.quaternion.copy(d.q); d.m.scale.copy(d.s); d.m.visible = d.vis; } debris = null; }
function win() { state = 'win'; T = 0; slow = 0.4; run.first = !save.done[map.i]; banner('VARIŞ!', map.name + ' tamamlandı'); snd.sfx.win(); flash = 0.35; }
const CONF = [[1.6, 0.25, 0.15], [1.7, 1.1, 0.1], [0.1, 0.8, 1.8], [0.3, 1.3, 0.35], [1.6, 1.6, 1.6]];
const confetti = (x, y, z, n, s = 26) => parts.burst(x, y, z, n, () => ({ vx: (Math.random() - 0.5) * s, vy: Math.random() * s * 0.8, vz: (Math.random() - 0.5) * s, life: 1.6 + Math.random() * 1.4, s0: 0.9, s1: 0.7, type: 1, col: CONF[(Math.random() * 5) | 0], g: 9, drag: 1.3, vr: (Math.random() - 0.5) * 16 }));

/* ---------- uçuş sonu ---------- */
function finishRun(why) {
  if (state === 'result') return; state = 'result'; const d = Math.min(fl.d, F.LENGTH[map.i]), i = map.i, rec = d > save.best[i] + 1, isWin = why === 'win'; const A = F.distPay(d, i), B = run.coinV, C = run.bonus, W = isWin && !save.done[i] ? F.FINISH[i] : 0, tot = Math.round((A + B + C) * st.income + W);
  save.best[i] = Math.max(save.best[i], d); save.money += tot; if (isWin) { if (!save.done[i]) { save.done[i] = 1; save.open = Math.max(save.open, Math.min(i + 1, 4)); } } store(); run.next = isWin && run.first && i < 4;
  $('rT').textContent = isWin ? (i === 4 && run.first ? 'OYUNU BİTİRDİN!' : 'BÖLÜM TAMAM!') : rec && save.flights > 1 ? 'YENİ REKOR!' : why === 'land' ? (run.wet ? 'Suya indin' : 'Yumuşak iniş') : 'Uçuş bitti'; $('rS').textContent = isWin ? (run.next ? 'Sıradaki: ' + MAPS[i + 1].name : map.name) : 'Bitişe ' + nf(F.LENGTH[i] - d) + ' m kaldı';
  const L = [['Mesafe', nf(A)], [`Altın (${run.n})`, nf(B)]]; if (C) L.push(['Kemer bonusu', nf(C)]); L.push(['Gelir çarpanı', '×' + st.income.toLocaleString('tr-TR', { maximumFractionDigits: 2 })]); if (W) L.push(['Bölüm ödülü', nf(W)]);
  $('rL').innerHTML = L.map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join(''); $('rP').querySelector('b').textContent = '0'; ui.className = 's-cut'; $('oRes').classList.add('on'); if (rec && !isWin && save.flights > 1) snd.sfx.record();
  const t0 = performance.now(), dv = $('rD').querySelector('b'), pv = $('rP').querySelector('b'); let c = 0; const go = () => { if (!$('oRes').classList.contains('on')) return; const t = (performance.now() - t0) / 1000, a = clamp(t / 0.8, 0, 1), b = clamp((t - 0.7) / 0.8, 0, 1); dv.textContent = nf(d * (1 - (1 - a) ** 3)); pv.textContent = nf(tot * (1 - (1 - b) ** 3)); [...$('rL').children].forEach((e, k) => t > 0.25 + k * 0.13 && e.classList.add('on')); if (b > 0 && b < 1 && ++c % 4 === 0) snd.sfx.count(); if (b < 1) requestAnimationFrame(go); else $('mVal').textContent = nf(save.money); }; go();
}
async function closeResult() { if (state !== 'result') return; $('oRes').classList.remove('on'); snd.sfx.click(); if (run.next) { ui.className = 's-load'; await loadMap(map.i + 1); store(); } else { flash = 0.5; toIdle(); } }

/* ---------- evrim ---------- */
function startEvo() { if (state !== 'idle' || !canEvo()) return; state = 'evolve'; T = 0; ui.className = 's-cut'; snd.sfx.evolve(); save.tier++; const old = F.stats({ ...save, tier: save.tier - 1 }); st = F.stats(save); store(); evo = { done: 0, next: null, old }; orbit = 0; $('eN').textContent = F.TIERS[save.tier].name; $('eT').textContent = F.TIERS[save.tier].tag; const S = [['Hız', '+' + Math.round((st.launchV - old.launchV) * 3.6) + ' km/s'], ['Süzülme', '+' + n1(st.ld - old.ld)]]; if (st.thrust) S.push([old.thrust ? 'İtiş' : 'Motor', old.thrust ? '+' + n1(st.thrust - old.thrust) : 'açıldı']); if (st.turbos && !old.turbos) S.push(['Turbo', 'açıldı']); $('eS').innerHTML = S.map(([a, b]) => `<span>${a} <b>${b}</b></span>`).join(''); }
function evolve(dt) {
  T += dt; const b = pad.g.position, rise = sstep(0, 1, T) * 11; plane.position.set(0, b.y + pad.rest.y + rise + 0.4, pad.rest.z); const sp = T < 1.15 ? T * T * 15 : 0; if (!evo.done) { plane.rotation.set(0.1, sp, 0); plane.scale.setScalar(1 - 0.35 * sstep(0.7, 1.15, T)); if (Math.random() < 0.9) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = 9; parts.emit(plane.position.x + Math.cos(a) * r, plane.position.y + (Math.random() - 0.5) * 9, plane.position.z + Math.sin(a) * r, { vx: -Math.cos(a) * 15, vz: -Math.sin(a) * 15, life: 0.55, s0: 1.4, s1: 0.2, type: 2, col: [3, 2.2, 0.8], add: 1 }); } }
  if (T > 0.1 && !evo.next) evo.next = makePlane(save.tier, save.up);
  if (T > 1.15 && !evo.done) { evo.done = 1; flash = 1; setPlane(evo.next); plane.position.set(0, b.y + pad.rest.y + rise + 0.4, pad.rest.z); confetti(plane.position.x, plane.position.y, plane.position.z, 130, 34); shake = 0.6; $('oEvo').classList.add('on'); }
  if (evo.done) { const k = T - 1.15; plane.rotation.set(0.08 + Math.sin(k * 1.3) * 0.05, 0, Math.sin(k * 0.9) * 0.12); plane.scale.setScalar(1 + 0.25 * Math.exp(-k * 5) * Math.cos(k * 14)); if (save.tier >= 2) P.tick(dt, 0.5, 0); }
}
function endEvo() { if (state !== 'evolve' || !evo.done) return; $('oEvo').classList.remove('on'); snd.sfx.click(); toIdle(true); }

/* ==================== kamera ==================== */
const camT = new V3(), look = new V3();
function updCam(dt, snap) {
  const asp = cam.aspect, port = asp < 1 ? 1 : 0, pp = plane.position; let tf = 56, k = 4;
  if (state === 'idle' || state === 'load') { orbit += dt; const s = Math.sin(orbit * 0.22) * 2.2, z = port ? 1.26 : 1; camT.set(pp.x + (12.5 + s) * z * (port ? 0.72 : 1), pp.y + 5.0 * z, pp.z + 15.5 * z); look.set(pp.x - 2.2 * (1 - port), pp.y - (port ? 3.4 : 2.7), pp.z - 6); tf = 54; k = 3.2; }
  else if (state === 'pull' || state === 'launch') { const b = 13 + pull * 3; camT.set(pp.x - Math.sin(aim) * -b * 0.5, pp.y + 4.6, pp.z + b); look.set(pp.x + Math.sin(aim) * 26, pp.y + 3.4, pp.z - 30); tf = 56 - pull * 5 + (state === 'launch' ? T * 45 : 0); k = state === 'launch' ? 14 : 6; }
  else if (state === 'evolve') { const a = 2.55 + T * 0.24, r = (port ? 20 : 15.5) * (1 + P.r * 0.12); camT.set(pp.x + Math.sin(a) * r, pp.y + 1.2, pp.z + Math.cos(a) * r); look.set(pp.x, pp.y - (port ? 2.6 : 2.3), pp.z); tf = 46; k = 5; }
  else if (state === 'crash' || (state === 'result' && debris)) { camT.set(fl.x + 9, fl.y + 9, -fl.d + 24); camT.y = Math.max(camT.y, world.H(camT.x, -camT.z) + 5); look.set(fl.x, fl.y - 1, -fl.d - 8); tf = 54; k = 2.2; }
  else if (state === 'win' || (state === 'result' && run && !debris && fl && fl.d >= F.LENGTH[map.i])) { const a = -0.5 - T * 0.35; camT.set(pp.x + Math.sin(a) * 19, pp.y + 4.5, pp.z + Math.cos(a) * 19); look.copy(pp); tf = 56; k = 3; }
  else {
    camYaw = damp(camYaw, fl.yaw * 0.8, 5, dt); camPitch = damp(camPitch, fl.pitch * 0.62, 4, dt); const D = 12.5 + P.r * 3 + (port ? 5 : 0), cp = Math.cos(camPitch), sy = Math.sin(camYaw), cy = Math.cos(camYaw);
    camT.set(pp.x - sy * cp * D, pp.y - Math.sin(camPitch) * D + 4.7 + P.r * 0.6, pp.z + cy * cp * D); const g = Math.max(world.H(camT.x, -camT.z), 0) + 2.2; if (camT.y < g) camT.y = g; look.set(pp.x + sy * 26, pp.y + Math.sin(camPitch) * 26 + 1.6, pp.z - cy * 26); const s = clamp(fl.v / 150, 0, 1); tf = 56 + s * 17 + (fl.turboT > 0 ? 11 : 0) + (run && run.zip > 0 ? 7 : 0);
    if (snap || state === 'slide' || state === 'sink') k = 7; else k = 0;
  }
  if (k === 0) { const z = cam.position.z; cam.position.x = damp(cam.position.x, camT.x, 11, dt); cam.position.y = damp(cam.position.y, camT.y, 9, dt); cam.position.z = damp(z - fl.v * dt * Math.cos(fl.yaw) * Math.cos(fl.pitch), camT.z, 9, dt); lookS.lerp(look, 1 - Math.exp(-14 * dt)); lookS.z = look.z; lookS.x = damp(lookS.x, look.x, 14, dt); }
  else if (snap) { cam.position.copy(camT); lookS.copy(look); } else { cam.position.lerp(camT, 1 - Math.exp(-k * dt)); lookS.lerp(look, 1 - Math.exp(-(k + 2) * dt)); }
  fov = snap ? tf : damp(fov, tf, 4.5, dt); const minH = 0.5; cam.fov = asp < 1.15 ? clamp((Math.atan(Math.tan(minH * (fov / 56)) / asp) * 360) / Math.PI, fov, 88) : fov; cam.lookAt(lookS);
  if (fl && (state === 'fly')) cam.rotateZ(-fl.roll * 0.13); if (shake > 0.01) { const t = U.uTime.value * 43; cam.position.x += Math.sin(t) * shake * 0.45; cam.position.y += Math.sin(t * 1.37 + 1) * shake * 0.45; shake *= Math.exp(-dt * 4.5); } cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
const lookS = new V3();

/* ==================== her kare ==================== */
function tick(rdt) {
  slow = state === 'crash' ? damp(slow, T > 0.32 ? 1 : 0.28, 5, rdt) : state === 'win' ? damp(slow, T > 0.55 ? 1 : 0.4, 4, rdt) : 1; const dt = rdt * slow; U.uTime.value += dt; let thr = 0, tur = 0, v = 0;
  if (state === 'pull') { T += dt; if (inp.keys.has('space')) pull = Math.min(1, pull + dt * 1.1); needle = Math.sin(T * 3.6); pad.setPull(pull, aim); seatPlane(pull, aim); $('needle').setAttribute('transform', `rotate(${needle * 75.6} 160 160)`); $('pullT').textContent = pull < 0.22 ? 'Geri çek' : Math.abs(needle) < PERF ? 'ŞİMDİ BIRAK!' : pull < 0.97 ? 'Güç %' + Math.round(pull * 100) : 'Tam güç! Yeşilde bırak'; if (Math.abs(pull - lastCreak) > 0.07) { lastCreak = pull; snd.sfx.creak(pull); } }
  else if (state === 'launch') { T += dt; const D = 0.30, t = clamp(T / D, 0, 1), p = lerp(pull, -0.42, t * t * (1.6 - 0.6 * t)); pad.setPull(Math.max(p, -0.05), aim * (1 - t)); seatPlane(p, 0); plane.rotation.y = -aim * 0.8; plane.position.x = lerp(aim * -2.2 * pull, 0, t); if (t >= 1) beginFlight(); }
  else if (state === 'fly' || state === 'win') {
    T += rdt; fly(dt); if (state === 'fly' || state === 'win') { course.tick(fl, dt, cb); if (run.zip > 0) run.zip -= dt; if (state === 'fly') { const b = save.best[map.i]; if (!recShown && b > 60 && fl.d > b) { recShown = true; banner('YENİ REKOR!', ''); snd.sfx.record(); confetti(fl.x, fl.y + 4, -fl.d - 24, 40); } } }
    if (state === 'win') { if (Math.random() < 0.22) confetti(fl.x + (Math.random() - 0.5) * 44, fl.y + Math.random() * 13, -fl.d - 26 - Math.random() * 30, 16); if (T > 3.1) finishRun('win'); }
    thr = fl.eng ? 1 : 0; tur = fl.turboT > 0 ? 1 : 0; v = fl.v; world.update(fl.d); markers.tick(fl.d);
  } else if (state === 'slide' || state === 'sink') { slide(dt); v = fl ? fl.v : 0; } else if (state === 'crash') { T += rdt; if (T > 2.1) finishRun('crash'); } else if (state === 'evolve') evolve(dt);
  if (fl && state !== 'crash' && state !== 'result' && !debris) { plane.position.set(fl.x, fl.y, -fl.d); const wob = state === 'fly' ? Math.sin(U.uTime.value * 2.1) * 0.015 : 0; plane.rotation.set(fl.pitch + wob, -fl.yaw, -fl.roll); } else if (state === 'result' && fl && !debris && fl.d >= F.LENGTH[map.i]) { fl.d += st.vb * dt; T += dt; plane.position.set(fl.x, fl.y, -fl.d); plane.rotation.set(0.04, -fl.yaw * 0.5, Math.sin(U.uTime.value) * 0.08); }
  tickDebris(dt); if (state !== 'evolve') P.tick(dt, state === 'idle' || state === 'pull' ? (save.tier >= 2 ? 0.28 : 0) : thr || (state === 'win' ? 0.6 : 0), tur); pad.tick(dt);
  // izler ve egzoz
  const fast = state === 'fly' || state === 'win'; trails.forEach((t, i) => { if (fast) { const a = P.tips[0], s = i ? -1 : 1; tmp.set(a.x * s, a.y, a.z).applyEuler(plane.rotation).add(plane.position); const c = clamp(Math.abs(fl.roll) * 0.85 + Math.max(0, inp.y) * 0.35 - 0.12 + tur + (run.zip > 0 ? 0.8 : 0), 0, 1); t.push(tmp, c * 0.42, 0.045); } t.tick(dt, cam); });
  if (fast && (tur || (thr && save.tier >= 3))) { tmp.copy(P.tail).applyEuler(plane.rotation).add(plane.position); const n = tur ? 2 : Math.random() < 0.4 ? 1 : 0; for (let i = 0; i < n; i++) parts.emit(tmp.x + (Math.random() - 0.5), tmp.y + (Math.random() - 0.5), tmp.z, { vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, vz: -fl.v * 0.25, life: tur ? 0.7 : 0.9, s0: 0.5, s1: tur ? 3.4 : 2.2, type: 3, a: tur ? 0.42 : 0.16, col: map.night ? [0.4, 0.42, 0.6] : [1, 1, 1] }); }
  parts.tick(dt); lines.tick(dt, v, fast ? clamp((v - 45) / 150, 0, 0.5) + tur * 0.6 + (run.zip > 0 ? 0.5 : 0) : 0); updCam(rdt); sky.update(fl ? fl.d : 0, cam);
  // güneş gölgesi uçağı izler
  { const c = plane.position, sz = q.sh > 1024 ? 105 : 80, g = Math.max(world.H(c.x, -c.z), 0), s = sun.shadow.camera; if (s.right !== sz) { s.left = s.bottom = -sz; s.right = s.top = sz; s.near = 1; s.far = 900; s.updateProjectionMatrix(); } const px = (sz * 2) / (q.sh || 1024); tmp.set(Math.round(c.x / px) * px, (state === 'fly' ? lerp(g, c.y, 0.35) : c.y), Math.round((c.z - (fast ? 45 : 14)) / px) * px); sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(map.sun, 420); }
  const f = post.fin.uniforms; flash = Math.max(0, flash - rdt * 1.5); f.fl.value = flash * flash; f.rad.value = damp(f.rad.value, fast ? clamp((v - 70) / 400, 0, 0.22) + tur * 1.3 + (run.zip > 0 ? 0.8 : 0) : 0, 6, rdt); f.bl.value = map.night ? 0.55 : 0.3; snd.engine(v, thr, tur, save.tier, rdt); if (fast || state === 'slide' || state === 'sink') hud();
}
const render = () => { R.info.reset(); post.render(scene, cam); };

/* ==================== arayüz ==================== */
let lastD = -1; const txt = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function hud(first) {
  if (first) { $('fuelBox').style.display = st.fuel ? '' : 'none'; $('turbo').style.display = st.turbos ? '' : 'none'; $('tN').textContent = st.turbos; $('turbo').className = ''; $('trBest').style.left = (save.best[map.i] / F.LENGTH[map.i]) * 100 + '%'; return; } if (!fl) return;
  txt('dVal', nf(Math.max(0, fl.d))); txt('spd', String(Math.round(fl.v * 3.6))); txt('alt', String(Math.max(0, Math.round(fl.y - Math.max(world.H(fl.x, fl.d), 0))))); const p = clamp(fl.d / F.LENGTH[map.i], 0, 1) * 100; $('trFill').style.width = p + '%'; $('trPlane').style.left = p + '%'; if (st.fuel) { const k = clamp(fl.fuel / st.fuel, 0, 1); $('fuel').style.height = k * 100 + '%'; $('fuelBox').className = 'fuel' + (k < 0.25 ? ' low' : ''); } if (st.turbos) { txt('tN', String(fl.turbos)); $('turbo').className = fl.turboT > 0 ? 'on' : fl.turbos ? '' : 'off'; }
  $('warn').className = state === 'fly' && fl.stall > 0.45 && fl.t > 1 ? 'on' : ''; txt('mVal', nf(save.money + (run ? run.coinV * st.income : 0)));
}
function pop(t, c) { const e = document.createElement('span'); e.textContent = t; e.className = c || ''; $('pops').append(e); setTimeout(() => e.remove(), 950); while ($('pops').children.length > 5) $('pops').firstChild.remove(); }
let banT; function banner(a, b) { const e = $('banner'); e.children[0].textContent = a; e.children[1].textContent = b; e.className = 'on'; clearTimeout(banT); banT = setTimeout(() => (e.className = ''), 1500); }
const ICON = { sling: 'sling', wing: 'wing', income: 'income', engine: 'engine', fuel: 'fuel', turbo: 'turbo' };
const eff = (s, id) => ({ sling: Math.round(s.launchV * 3.6) + ' km/s', wing: 'Süzülme ' + n1(s.ld), income: 'Kazanç ×' + s.income.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), engine: 'İtiş ' + n1(s.thrust), fuel: n1(s.fuel) + ' saniye', turbo: s.turbos + ' hak, güç ' + Math.round(s.turboV) })[id];
function drawHome() {
  st = F.stats(save); txt('mVal', nf(save.money)); txt('mapName', map.name); const L = F.LENGTH[map.i], b = save.best[map.i]; txt('mapInfo', b >= L ? 'Tamamlandı' : b > 0 ? `Rekor ${nf(b)} / ${nf(L)} m` : nf(L) + ' m'); $('trFill').style.width = (b / L) * 100 + '%'; $('trPlane').style.left = (b / L) * 100 + '%'; $('trBest').style.left = (b / L) * 100 + '%';
  $('cards').innerHTML = F.UPG.map((u) => { const l = save.up[u.id], lock = save.tier < u.from, mx = l >= u.max, c = F.cost(u.id, l), ok = save.money >= c; return `<button class="card ${lock ? 'lock' : mx ? 'max' : ok ? '' : 'no'}" data-u="${u.id}"><svg class="ic"><use href="#i-${lock ? 'lock' : ICON[u.id]}"/></svg><b>${u.name}</b><small>${lock ? F.TIERS[u.from].name + ' ile açılır' : 'Sv. ' + (l + 1) + '<br>' + eff(st, u.id)}</small>${lock ? '' : `<span class="pr">${mx ? 'EN ÜST' : `<svg class="ic"><use href="#i-coin"/></svg>${nf(c)}`}</span>`}</button>`; }).join('');
  const n = F.bought(save), t = save.tier; if (t < F.TIERS.length - 1) { const a = F.TIERS[t].need, z = F.TIERS[t + 1].need; txt('evoN', F.TIERS[t].name); txt('evoX', `Evrim ${Math.max(0, n - a)}/${z - a}`); $('evoF').style.width = clamp((n - a) / (z - a), 0, 1) * 100 + '%'; } else { txt('evoN', F.TIERS[t].name); txt('evoX', 'Son evrim'); $('evoF').style.width = '100%'; } if (state === 'idle') setUI('idle');
}
function buy(id) { if (state !== 'idle') return; const u = F.UPG.find((x) => x.id === id), l = save.up[id]; if (save.tier < u.from || l >= u.max) return snd.sfx.no(); const c = F.cost(id, l); if (save.money < c) { snd.sfx.no(); return; } save.money -= c; save.up[id]++; store(); snd.sfx.buy(); drawHome(); const e = $('cards').querySelector(`[data-u=${id}]`); if (e) e.classList.add('hit'); $('money').classList.remove('pop'); void $('money').offsetWidth; $('money').classList.add('pop'); if (id === 'sling') { const s = styleOf(save.up.sling); if (s !== styleOf(save.up.sling - 1)) { banner(STYLES[s].toUpperCase().replace('I', 'I'), 'Sapan evrimleşti'); snd.sfx.record(); confetti(0, pad.g.position.y + 8, -5, 50); } pad.setLevel(save.up.sling); pad.setPull(0, 0); } else if ((id === 'fuel' && (l === 0 || l % 5 === 4)) || (id === 'turbo' && l % 4 === 3)) { refreshPlane(); seatPlane(0, 0); }
  const p = plane.position; parts.burst(p.x, p.y, p.z, 22, (t) => ({ vx: Math.cos(t * 6.28) * 9, vy: 3 + Math.random() * 7, vz: Math.sin(t * 6.28) * 9, life: 0.7, s0: 1.3, s1: 0, type: 2, col: [2.6, 2, 0.7], add: 1, g: 6 })); plane.scale.setScalar(1.12); bump = 1; if (canEvo()) snd.sfx.record(); }
let bump = 0;
function drawMaps() { $('maps').innerHTML = MAPS.map((m, i) => { const lk = i > save.open; return `<button class="mp ${lk ? 'lock' : ''} ${i === map.i ? 'sel' : ''}" data-m="${i}"><img src="img/map${i}.jpg" alt=""><div><b>${m.name}</b><small>${lk ? 'Önceki bölümü bitir' : `${m.when}, ${nf(F.LENGTH[i])} m<br>Rekor ${nf(save.best[i])} m`}</small></div>${lk ? '<span class="lk"><svg class="ic"><use href="#i-lock"/></svg></span>' : save.done[i] ? '<span class="ok">Bitti</span>' : ''}</button>`; }).join(''); }
const seg = (id, v) => [...$(id).children].forEach((b) => b.classList.toggle('on', b.dataset.v === String(v))); const drawSet = () => { seg('sQ', save.opt.q); seg('sS', save.opt.snd ? 1 : 0); seg('sI', save.opt.inv ? 1 : 0); $('sR').textContent = 'Sıfırla'; };

ui.addEventListener('click', async (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.u) return buy(b.dataset.u); if (b.dataset.m) { const i = +b.dataset.m; if (i > save.open) return snd.sfx.no(); $('oMap').classList.remove('on'); snd.sfx.click(); if (i !== map.i) { ui.className = 's-load'; await loadMap(i); store(); } return; }
  if (b.hasAttribute('data-close')) { b.closest('.ov').classList.remove('on'); return snd.sfx.click(); }
  switch (b.id) { case 'bMap': if (state === 'idle') { drawMaps(); $('oMap').classList.add('on'); snd.sfx.click(); } break; case 'bSet': if (state === 'idle') { drawSet(); $('oSet').classList.add('on'); snd.sfx.click(); } break; case 'rB': closeResult(); break; case 'eB': endEvo(); break; case 'bEvo': startEvo(); break; case 'sR': if (b.textContent === 'Sıfırla') b.textContent = 'Emin misin? Tekrar bas'; else { const o = save.opt; save = F.newSave(); save.opt = o; store(); $('oSet').classList.remove('on'); ui.className = 's-load'; refreshPlane(); await loadMap(0); } break; }
  const p = b.parentElement; if (p.id === 'sQ') { save.opt.q = b.dataset.v; applyQ(); world.load(map); world.update(0, true); } else if (p.id === 'sS') { save.opt.snd = b.dataset.v === '1'; snd.setSound(save.opt.snd); } else if (p.id === 'sI') save.opt.inv = b.dataset.v === '1'; else return; store(); drawSet(); snd.sfx.click(); });

/* ---------- dokunma / fare / klavye ---------- */
const stick = $('stick'), nub = stick.firstElementChild, SR = 62;
canvas.addEventListener('pointerdown', (e) => { snd.unlock(); if (inp.id !== null) return; inp.id = e.pointerId; inp.ox = e.clientX; inp.oy = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* yok say */ } if (state === 'idle') startPull(); else if (state === 'fly' || state === 'launch') { stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; nub.style.transform = ''; stick.classList.add('on'); } });
canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== inp.id) return; const dx = e.clientX - inp.ox, dy = e.clientY - inp.oy; if (state === 'pull') { const m = clamp(innerHeight * 0.3, 110, 260); pull = clamp(Math.max(dy, 0) / m, 0, 1); aim = clamp(-dx / (m * 1.6), -0.42, 0.42); } else { const l = Math.hypot(dx, dy), k = l > SR ? SR / l : 1; inp.tx = (dx * k) / SR; inp.ty = (-dy * k) / SR; nub.style.transform = `translate(${dx * k}px,${dy * k}px)`; if (l > SR * 1.5) { const u = 1 - (SR * 1.5) / l; inp.ox += dx * u; inp.oy += dy * u; stick.style.left = inp.ox + 'px'; stick.style.top = inp.oy + 'px'; } } });
const upP = (e) => { if (e.pointerId !== inp.id) return; inp.id = null; inp.tx = inp.ty = 0; stick.classList.remove('on'); snd.unlock(); if (state === 'pull') release(); }; canvas.addEventListener('pointerup', upP); canvas.addEventListener('pointercancel', upP); addEventListener('touchend', () => snd.unlock(), { passive: true });
const doTurbo = () => { if (state === 'fly' && F.useTurbo(fl)) { snd.sfx.turbo(); shake = 0.7; pop('TURBO!', 'r'); } }; $('turbo').addEventListener('pointerdown', (e) => { e.preventDefault(); snd.unlock(); doTurbo(); });
const KM = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'space' };
addEventListener('keydown', (e) => { const k = KM[e.code]; if (k) e.preventDefault(); if (e.repeat) return; snd.unlock(); if (k) inp.keys.add(k); if (k === 'space') { if (state === 'idle') startPull(); else if (state === 'fly') doTurbo(); } if (e.code === 'Enter') { if (state === 'result') closeResult(); else if (state === 'evolve') endEvo(); else if (state === 'idle' && canEvo()) startEvo(); } });
addEventListener('keyup', (e) => { const k = KM[e.code]; if (k) inp.keys.delete(k); if (k === 'space' && state === 'pull') release(); }); addEventListener('blur', () => inp.keys.clear());
document.addEventListener('visibilitychange', () => { snd.suspend(document.hidden); last = 0; }); for (const n of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(n, (e) => e.preventDefault());

/* ==================== başlat ==================== */
let last = 0; function loop(t) { requestAnimationFrame(loop); if (document.hidden) return; const raw = last ? (t - last) / 1000 : 0.016; last = t; const dt = Math.min(raw, 0.05); if (state === 'load') return; if (bump > 0) { bump = Math.max(0, bump - dt * 5); if (state === 'idle') plane.scale.setScalar(1 + 0.12 * bump); } if (ui.classList.contains('s-load')) return; tick(dt); render(); if (raw < 0.25) adapt(raw); }
async function boot() {
  await prog(0.08, 'Yazı tipleri'); try { await Promise.race([Promise.all([document.fonts.load('800 40px "Baloo 2"', 'VARIŞ 0m'), document.fonts.load('800 20px Nunito', 'ığşİ')]), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* yedek yazı tipi */ }
  U.tN.value = makeNoiseTex(); await prog(0.16, 'Gökyüzü'); sky = new Sky(R, +Q.get('sky') || (touch ? 640 : 1024)); scene.add(sky.clouds); await prog(0.24, 'Hangar'); post = new Post(R); world = new World(scene); pad = new Pad(scene); parts = new Particles(scene); course = new Course(scene, world); lines = new SpeedLines(cam); trails = [new Trail(scene), new Trail(scene)]; markers.init(); applyQ(true); refreshPlane(); snd.setSound(save.opt.snd); if (Q.has('m')) save.map = +Q.get('m'); if (Q.has('tier')) { save.tier = +Q.get('tier'); refreshPlane(); }
  await loadMap(save.map, 0.3); if (!TEST) requestAnimationFrame(loop);
}
window.GS = { get course() { return course; }, get s() { return { state, fl, save, st, run, T, pull, map: map.i }; }, get save() { return save; }, tick, render, inp, THREE, scene, cam, R, world, F, startPull, release, setPull(p, n) { pull = p; T = n ?? T; }, closeResult, buy, startEvo, endEvo, loadMap, drawHome, refreshPlane, toIdle, doTurbo, get wo() { return world; }, get plane() { return plane; }, U, sun };
boot().then(() => (window.READY = 1)).catch((e) => { console.error(e); $('lT').textContent = 'Oyun açılamadı: ' + e.message; });
