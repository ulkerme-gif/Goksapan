// main.js — oyun döngüsü, durumlar (ana ekran → atölye/tesis → çekiş → uçuş → sonuç), çarpışma, kamera ve arayüz
import { THREE, U, GFX, fx, makeNoiseTex, clamp, lerp, damp, sstep, canvasTex } from './core.js';
import * as F from './flight.js';
import { MAPS } from './maps.js';
import { World } from './world.js';
import { Sky } from './sky.js';
import { Pad, STYLES, styleOf } from './pad.js';
import { Craft, Debris } from './craft.js';
import { Editor } from './editor.js';
import { Base } from './base.js';
import { LABS, BODY, WING, ITEM, def } from './parts.js';
import { center, advice } from './ship.js';
import { PLANS } from './plans.js';
import * as T_ from './tycoon.js';
import { Particles, Trail, SpeedLines, Course } from './fx.js';
import { Post } from './post.js';
import { setAir } from './atmo.js';
import { bakePBR } from './pbr.js';
import { Life } from './life.js';
import * as S from './save.js';
import * as snd from './audio.js';

const $ = (i) => document.getElementById(i), ui = $('ui'), V3 = THREE.Vector3, Q = new URLSearchParams(location.search), TEST = Q.has('test');
/* ?lab=8&m=2 gibi bir adres "deneme modu"dur: istenen atölye ve bölüm açılır, para boldur, kayda dokunulmaz */
const TRY = Q.has('lab') || Q.has('m'), LAST = MAPS.length - 1;
let save = S.load() || S.newSave(), saveOk = true;
const store = () => { if (!TRY) saveOk = S.store(save); return saveOk; };
const nf = (n) => { n = Math.floor(n); return n < 1e5 ? n.toLocaleString('tr-TR') : n < 1e6 ? (n / 1e3).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' bin' : (n / 1e6).toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' mn'; };
const ns = (n) => (n < 100 ? n1(n) : nf(n));
const n1 = (n) => n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/* ==================== sahne ==================== */
const canvas = $('c');
const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: TEST, stencil: false, depth: false });
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.type = THREE.PCFShadowMap; R.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, 0.5, 6500); scene.add(cam); scene.fog = new THREE.FogExp2(0xffffff, 0.0005);
const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1); sun.castShadow = true; sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.18; scene.add(sun, sun.target, hemi);
let world, sky, pad, course, parts, post, lines, life, trails = [], plane, P, craft, deb, base, ed, map = MAPS[0], st = null;
const flying = new V3(), tmp = new V3(), tmp2 = new V3();

/* ---------- kalite ---------- */
/* cl: bulutun hedef satır sayısı (0 = tabela bulut), cs: ışın adımı, mb: hareket bulanıklığı örneği */
const QS = { low: { g: 0, px: 1, bloom: 0, sh: 0, ms: 2, dens: 0.5, lod: 300, cl: 0, cs: 0, mb: 0 }, mid: { g: 1, px: 1.5, bloom: 1, sh: 1024, ms: 4, dens: 0.85, lod: 420, cl: 380, cs: 26, mb: 6 }, high: { g: 2, px: 2, bloom: 1, sh: 2048, ms: 4, dens: 1, lod: 720, cl: 560, cs: 40, mb: 10 } };
const touch = matchMedia('(pointer:coarse)').matches; let q = null, scale = 1, lean = 0, acc = 0, cnt = 0, bad = 0, good = 0;
const pickQ = () => (save.opt.q === 'auto' ? (touch ? 'mid' : 'high') : save.opt.q);
function applyQ(first) { const k = Q.get('q') || pickQ(); q = QS[k] || QS.mid; GFX.q = q.g; world.dens = q.dens; world.lodD = q.lod; R.shadowMap.enabled = sun.castShadow = q.sh > 0; if (q.sh) { sun.shadow.mapSize.set(q.sh, q.sh); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } scale = 1; lean = 0; resize(); if (!first) scene.traverse((o) => { if (o.material && o.material.isMaterial) o.material.needsUpdate = true; }); }
function resize() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, q.px) * scale; R.setPixelRatio(pr); R.setSize(w, h, false); const s = R.getDrawingBufferSize(new THREE.Vector2()); post.size(s.x, s.y, q.ms, q.bloom, lean ? 0 : q.mb); sky.vol.size(s.x, s.y, q.cl ? clamp(s.y / q.cl, 2, 5) : 0, lean ? 16 : q.cs); cam.aspect = w / h; }
addEventListener('resize', () => post && resize()); addEventListener('orientationchange', () => setTimeout(() => post && resize(), 250));
function adapt(dt) { // kare hızına göre çözünürlüğü ayarla
  acc += dt; if (++cnt < 40) return; const ms = (acc / cnt) * 1000; acc = cnt = 0; if (ms > 21) { bad++; good = 0; } else if (ms < 17.4) { good++; bad = 0; } else bad = good = 0;
  if (bad >= 2 && scale > 0.5) { scale = Math.max(0.5, scale * 0.86); bad = 0; resize(); } else if (bad >= 2 && !lean && q.cl) { lean = 1; bad = 0; resize(); /* çözünürlük yetmediyse efektleri hafiflet */ } else if (good >= 14 && scale < 1) { scale = Math.min(1, scale * 1.08); good = 0; resize(); }
}

/* ---------- bölüm yükleme ---------- */
const nextFrame = () => new Promise((r) => (TEST ? setTimeout(r, 0) : requestAnimationFrame(() => setTimeout(r, 0))));
async function prog(p, t) { $('lF').style.width = p * 100 + '%'; if (t) $('lT').textContent = t; await nextFrame(); }
async function loadMap(i, p0 = 0) {
  map = MAPS[i]; save.map = i; const pr = (p) => p0 + (1 - p0) * p; await prog(pr(0.1), map.name + ' hazırlanıyor');
  map.air = setAir(map, scene.fog); const k = sky.bake(map); await prog(pr(0.4)); scene.background = k.bg; scene.environment = k.env; scene.environmentIntensity = map.envI; scene.backgroundRotation.set(0, 0, 0);
  sun.color.set(map.sunCol); sun.intensity = map.sunI; hemi.color.set(map.sky); hemi.groundColor.set(map.gnd); hemi.intensity = map.hemiI;
  U.uLit.value = map.lit || 0; U.uCS.value.w = Math.min(0.62, (map.shade ?? (map.night || map.water.ice ? 0 : 0.26)) * 2); post.grade(map);
  world.load(map); life.set(map, world); await prog(pr(0.6)); world.update(0, true); await prog(pr(0.85)); pad.g.position.set(0, map.H0 - 0.6, 0); markers.set(); base.place(pad.g.position, world.map.H); toIdle(true); updCam(0, true); R.setRenderTarget(post.rt); R.compile(scene, cam); R.setRenderTarget(null); tick(0.001); updCam(0, true); render(); await prog(1);
}

/* ---------- mesafe tabelaları ve rekor çizgisi ---------- */
const markers = {
  list: [], init() {
    const pole = new THREE.CylinderGeometry(0.22, 0.28, 9, 8), pm = fx(new THREE.MeshLambertMaterial({ color: 0xf3f4f6 }));
    for (let i = 0; i < 5; i++) { const g = new THREE.Group(), t = canvasTex(256, 112, () => {}), m = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 0.4), [pm, pm, pm, pm, fx(new THREE.MeshBasicMaterial({ map: t })), pm]); m.position.y = 10; m.castShadow = true; g.add(m); for (const s of [-1, 1]) { const p = new THREE.Mesh(pole, pm); p.position.set(s * 4.4, 3.4, -0.3); g.add(p); } scene.add(g); this.list.push({ g, t, n: -1 }); }
    const t = canvasTex(64, 256, (c) => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,200,60,0)'); g.addColorStop(0.7, 'rgba(255,200,60,.22)'); g.addColorStop(1, 'rgba(255,220,120,.8)'); c.fillStyle = g; c.fillRect(0, 0, 64, 256); });
    this.rec = new THREE.Mesh(new THREE.PlaneGeometry(420, 34), fx(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); t.repeat.set(28, 1); this.rec.renderOrder = 3; scene.add(this.rec);
  },
  set() { this.step = map.step; for (const m of this.list) m.n = -1; const b = save.best[map.i]; this.rec.visible = b > 60 && b < F.LENGTH[map.i] - 5; if (this.rec.visible) this.rec.position.set(0, Math.max(world.H(0, b), 0) + 15, -b); this.tick(0); },
  tick(d) { const f = Math.floor(d / this.step) + 1; for (let i = 0; i < 5; i++) { const n = f + i, m = this.list[n % 5]; if (m.n === n) continue; m.n = n; const D = n * this.step, x = n % 2 ? 34 : -34; m.g.visible = D < F.LENGTH[map.i] - 50 && D > 60; if (!m.g.visible) continue; m.g.position.set(x, Math.max(world.H(x, D), 0) - 1, -D); const c = m.t.image.getContext('2d'); c.fillStyle = '#1b2440'; c.fillRect(0, 0, 256, 112); c.strokeStyle = '#ffc02e'; c.lineWidth = 9; c.strokeRect(8, 8, 240, 96); c.fillStyle = '#fff'; c.font = '800 62px "Baloo 2",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(D >= 1000 ? n1(D / 1000).replace(',0', '') + ' km' : D + ' m', 128, 60); m.t.needsUpdate = true; } },
};

/* ==================== durum ==================== */
let state = 'load', T = 0, slow = 1, fl = null, pull = 0, aim = 0, needle = 0, launchQ = 1, run = null, shake = 0, flash = 0, endT = 0, wreck = false, up = null, lastBreak = 0, camYaw = 0, camPitch = 0, fov = 58, orbit = 0, lastCreak = 0, turboHeld = false, recShown = false;
const inp = { x: 0, y: 0, tx: 0, ty: 0, id: null, ox: 0, oy: 0, keys: new Set() };
const setUI = (c) => { ui.className = 's-' + c; };

/* uçağı kayıttaki tasarımdan yeniden kurar */
function refreshPlane() { if (!craft) { craft = new Craft(save.ship, save.up); plane = craft.root; P = craft; scene.add(plane); } else craft.build(save.ship, save.up); st = craft.spec; wreck = false; pad.tail = P.tail.z; pad.high = P.lift - 0.1; }
function seatPlane(pl, yaw) { pad.seat(pl, tmp).add(pad.g.position); plane.position.copy(tmp); plane.position.y += P.lift; plane.position.x += yaw * -2.2 * pl; plane.rotation.set(0.35, -yaw * 0.8, 0); }
function toIdle(quiet) {
  if (deb) deb.clear(); if (wreck || !craft || craft.alive.includes(false) || craft.ship !== save.ship) refreshPlane(); st = craft.spec; craft.firing = null; ed.close(); state = 'idle'; T = 0; slow = 1; pull = 0; aim = 0; fl = null; inp.tx = inp.ty = inp.x = inp.y = 0; run = null; flash = 0; shake = 0; pad.free = false; pad.setLevel(save.up.sling); pad.setPull(0, 0); plane.visible = true; plane.scale.setScalar(1); seatPlane(0, 0); trails.forEach((t) => t.clear()); course.reset(1, map, 0, false); course.next = 1e9; course.nr = course.nt = course.nf = 1e9;
  if (!quiet) world.update(0, true); markers.set(); world.finDone = false; for (const c of world.chunks) for (const o of c.cols) o.done = 0; setUI('idle'); drawHome(); checkGoal(); $('hint').style.display = save.flights < 3 && st.S > 1 ? '' : 'none';
}

/* ---------- çekiş ve fırlatma ---------- */
const PERF = 0.15, GOOD = 0.46;
{ const arc = (a) => { const f = (x) => { const an = Math.PI / 2 - x * 1.32; return `${160 + Math.cos(an) * 130} ${160 - Math.sin(an) * 130}`; }; return `M${f(-a)} A130 130 0 0 1 ${f(a)}`; }; $('zGood').setAttribute('d', arc(GOOD)); $('zPerf').setAttribute('d', arc(PERF)); }
function startPull() { if (state !== 'idle' || document.querySelector('.ov.on')) return false; state = 'pull'; T = 0; pull = 0; setUI('pull'); return true; }
function release() {
  if (state !== 'pull') return; if (pull < 0.22) { pull = 0; state = 'idle'; pad.setPull(0, 0); seatPlane(0, 0); setUI('idle'); return; }
  const a = Math.abs(needle); launchQ = a < PERF ? 1.15 : a < GOOD ? 1.05 : 0.97; state = 'launch'; T = 0; ui.className = 's-fly'; snd.sfx.launch(launchQ);
  save.flights++; st = craft.spec; run = { coins: 0, coinV: 0, bonus: 0, rings: 0, n: 0, parts: st.n, income: st.income, fired: 0, arch: 0, limp: 0, limp0: 0, vmax: 0, broke: 0, d: 0 }; recShown = false; $('dVal').textContent = '0'; hud(true);
  if (launchQ > 1.1) banner('MÜKEMMEL!', 'Fırlatma hızı +%15'); else if (launchQ > 1) banner('GÜZEL!', 'Fırlatma hızı +%5');
}
function beginFlight() {
  fl = F.newFlight(st); fl.mag = st.mag; fl.v = st.launchV * (0.5 + 0.5 * pull) * launchQ; fl.pitch = 0.36; fl.yaw = aim * 0.8; fl.x = plane.position.x; fl.y = plane.position.y; fl.d = -plane.position.z; state = 'fly'; T = 0; pad.snap(); shake = 0.55; camYaw = fl.yaw; camPitch = 0.3;
  course.reset((save.flights * 7919 + map.i * 13) >>> 0, map, F.LENGTH[map.i], st.thrust > 0);
  parts.burst(fl.x, fl.y - 1, -fl.d + 3, 26, () => ({ vx: (Math.random() - 0.5) * 16, vy: Math.random() * 7, vz: 4 + Math.random() * 14, life: 0.9, s0: 0.6, s1: 3.6, type: 3, a: 0.5, col: [0.95, 0.9, 0.82], drag: 2.5 }));
}

/* ---------- uçuş ---------- */
const env = () => ({ ceil: map.ceil, half: map.half, drag: map.drag });
const cb = {
  coin(c) { run.n++; const v = F.COIN[map.i]; run.coinV += v; snd.sfx.coin(); parts.burst(c.x, c.y, -c.d, 5, () => ({ vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, vz: -fl.v * 0.8 + (Math.random() - 0.5) * 8, life: 0.4, s0: 1.3, s1: 0, type: 2, col: [3, 1.9, 0.5], add: 1 })); if (run.n % 10 === 0) pop('+' + nf(v * 10 * run.income), 'y'); },
  ring(r) { run.rings++; fl.v += 7 + st.vb * 0.2; fl.lift += 5; shake = 0.35; run.zip = 0.7; snd.sfx.ring(); pop('HIZ!', 'b'); parts.burst(r.x, r.y, -r.d, 26, (t) => ({ vx: Math.cos(t * 6.28) * 16, vy: Math.sin(t * 6.28) * 16, vz: -fl.v * 0.5, life: 0.6, s0: 1.8, s1: 0, type: 2, col: [0.6, 2.2, 3.4], add: 1, drag: 1.5 })); },
  can() { fl.fuel = Math.min(st.cap * 1.15, fl.fuel + st.cap * 0.35 + 1.5 * st.use); snd.sfx.can(); pop('Yakıt +', 'g'); },
  therm(q) { if (!q.said) { q.said = 1; setTimeout(() => (q.said = 0), 3000); pop('Termik! Yükseliyorsun', 'y'); hiss(); } },
};
const hiss = () => snd.sfx.ring();
function onArch(o) { const v = F.COIN[map.i] * 15; run.bonus += v; run.arch++; snd.sfx.record(); pop((o.msg || 'KEMER GEÇİŞİ') + ' +' + nf(v * run.income), 'g'); }
function fly(dt) {
  const k = inp.keys, kx = (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0), ky = (k.has('u') ? 1 : 0) - (k.has('d') ? 1 : 0); const tx = kx || inp.tx, ty = (ky || inp.ty) * (save.opt.inv ? -1 : 1); inp.x = damp(inp.x, tx, 9, dt); inp.y = damp(inp.y, ty, 9, dt);
  const n = Math.max(1, Math.ceil((fl.v * dt) / 2.4)), h = dt / n, e = env();
  for (let i = 0; i < n; i++) {
    if (state === 'win') { const ty = map.runY + 34; F.step(fl, { ...st, thrust: 0, wob: 0, bias: 0, sway: 0, trim: 0, ld: 12 }, { x: clamp(-fl.x * 0.012, -0.7, 0.7), y: clamp((ty - fl.y) * 0.05 + 0.25, -0.7, 0.8) }, { ...e, half: 999 }, h); fl.v = Math.max(fl.v, st.vb * 1.05); fl.y = Math.max(fl.y, map.runY + 14); }
    else F.step(fl, st, inp, e, h);
    if (state === 'fly') {
      if (world.hit(fl.x, fl.y, fl.d, st.R * 2.05, onArch) && strike(h)) return;
      const g = world.H(fl.x, fl.d), wet = g < -0.3 && !map.water.ice, y0 = Math.max(g, 0) + P.bot * 0.95;
      if (fl.y < y0) { const sl = (world.H(fl.x, fl.d + 6) - g) / 6; fl.y = y0; if (!wet && (fl.vy < (st.wheel ? -27 : -17) || sl > 0.6 || fl.v * sl > 30)) return crash(); touch0(wet, g); if (state !== 'fly') return; }
      if (fl.d >= F.LENGTH[map.i]) win();
    }
  }
}
/* Parça parça çarpışma: hangi parça neye değdiyse o yıpranır, canı biten kopar, ona bağlı olanlar da gider */
const eu = new THREE.Euler(0, 0, 0, 'YXZ'), qt = new THREE.Quaternion();
function strike(h) {
  eu.set(fl.pitch, -fl.yaw, -fl.roll); qt.setFromEuler(eu); const dmg = 0.34 * fl.v * Math.min(1, (fl.v * h) / 2.4) + 1.5, out = []; let any = 0, sx = 0;
  for (let i = 0; i < craft.ship.length; i++) { if (!craft.alive[i]) continue; const c = center(craft.ship[i]); tmp.set(c[0], c[1], c[2]).applyQuaternion(qt); if (!world.hit(fl.x + tmp.x, fl.y + tmp.y, fl.d - tmp.z, 1.05)) continue; any++; sx += Math.sign(tmp.x); if ((craft.hp[i] -= dmg) <= 0) out.push(i); }
  if (!any) return false; if (out.includes(0)) { crash(); return true; }
  const k = Math.min(any / st.n, 0.6); fl.v *= 1 - 0.10 * k - 0.004; if (sx) { fl.yaw -= Math.sign(sx) * 0.02; fl.roll += Math.sign(sx) * 0.05; } shake = Math.max(shake, 0.35);
  if (out.length) lose(out); else if (T - lastBreak > 0.09) { lastBreak = T; snd.sfx.scrape(); parts.burst(fl.x + sx * 0.6, fl.y, -fl.d, 5, () => ({ vx: (Math.random() - 0.5) * 12, vy: Math.random() * 7, vz: -fl.v * 0.3, life: 0.4, s0: 0.7, s1: 0, type: 2, col: [3.4, 2, 0.7], add: 1, g: 18 })); }
  return false;
}
/* parça kaybı: enkazı savur, uçağın değerlerini yeniden hesapla */
function lose(L, soft) {
  const wing = () => craft.ship.some((p, i) => craft.alive[i] && def(p.k).S), n0 = st.S, cap = st.cap, v = new V3(Math.sin(fl.yaw) * Math.cos(fl.pitch) * fl.v, fl.vy, -Math.cos(fl.yaw) * Math.cos(fl.pitch) * fl.v); plane.position.set(fl.x, fl.y, -fl.d); plane.rotation.set(fl.pitch, -fl.yaw, -fl.roll); const gone = craft.drop(L);
  gone.slice(0, 26).forEach((i) => { const c = center(craft.ship[i]); deb.add(craft, i, new V3(v.x * 0.6 + c[0] * 1.6 + (Math.random() - 0.5) * 7, v.y * 0.5 + (soft ? -3 : 2 + Math.random() * 6), v.z * (soft ? 0.86 : 0.45 + Math.random() * 0.25)), soft ? 3 : 10); });
  st = craft.spec; if (craft.firing) st.boosts = st.boosts.filter((b) => !b.i.some((i) => craft.firing.includes(i))); fl.fuel = cap ? Math.min(fl.fuel, st.cap * 1.15) * (st.cap >= cap ? 1 : 0.85) : 0; fl.mag = st.mag; if (soft) return; run.broke += gone.length; if (st.S < n0 - 0.3 && !run.limp0) run.limp0 = fl.d; shake = Math.max(shake, 0.75); snd.sfx.snap(); if (T - lastBreak > 0.5) pop(gone.length > 1 ? gone.length + ' parça koptu!' : 'Parça koptu!', 'r'); lastBreak = T; void wing;
  tmp.set(...center(craft.ship[gone[0]])).applyEuler(plane.rotation).add(plane.position); parts.burst(tmp.x, tmp.y, tmp.z, 12, () => ({ vx: (Math.random() - 0.5) * 20 + v.x * 0.3, vy: Math.random() * 11, vz: v.z * 0.35 + (Math.random() - 0.5) * 16, life: 0.6 + Math.random() * 0.5, s0: 0.8, s1: 2.6, type: 3, a: 0.5, col: [0.75, 0.68, 0.58], drag: 2 }));
}
function touch0(wet, g) {
  const hard = fl.vy < -3.5; dust(wet, hard ? 22 : 6); if (hard) { wet ? snd.sfx.splash() : snd.sfx.thud(); shake = Math.max(shake, 0.4); }
  if (fl.v > st.vb * 0.95 && (run.skips || 0) < 3 + (wet ? st.float * 3 : 0)) { run.skips = (run.skips || 0) + 1; fl.pitch = 0.2 + Math.max(0, Math.atan((world.H(fl.x, fl.d + 8) - g) / 8)); fl.v *= wet && st.float ? 0.88 : st.wheel ? 0.86 : 0.74; fl.y += 0.25; fl.vy = 4; fl.lift = 5; pop('Sekti!', ''); return; }
  state = wet ? 'sink' : 'slide'; T = 0; endT = 0; fl.vy = 0; run.wet = wet; $('warn').className = '';
}
function dust(wet, n) { const c = wet ? [0.92, 0.98, 1] : map.dust; parts.burst(fl.x, fl.y - 0.6, -fl.d, n, () => ({ vx: (Math.random() - 0.5) * 9, vy: Math.random() * (wet ? 11 : 6), vz: -fl.v * 0.35 + (Math.random() - 0.5) * 8, life: wet ? 0.7 : 1.1, s0: wet ? 0.5 : 0.8, s1: wet ? 1.6 : 4, type: wet ? 0 : 3, a: wet ? 0.8 : 0.55, col: c, g: wet ? 16 : 0, drag: 1.5 })); }
function slide(dt) {
  const roll = !run.wet && st.wheel, flt = run.wet && st.float; T += dt; fl.v = Math.max(0, fl.v - (run.wet ? (flt ? 7 : 26) : roll ? 2.4 : 13) * dt - fl.v * (run.wet ? (flt ? 0.35 : 1.6) : roll ? 0.07 : 0.5) * dt);
  if ((roll || flt) && fl.fuel > 0 && st.thrust) { fl.v += st.thrust * 0.7 * dt; fl.fuel = Math.max(0, fl.fuel - st.use * dt); } // tekerlek ya da şamandırayla yeniden kalkılabilir
  const kx = (inp.keys.has('r') ? 1 : 0) - (inp.keys.has('l') ? 1 : 0) || inp.tx, ky = ((inp.keys.has('u') ? 1 : 0) - (inp.keys.has('d') ? 1 : 0) || inp.ty) * (save.opt.inv ? -1 : 1); if (roll || flt) fl.yaw = damp(fl.yaw, clamp(kx * 0.6, -0.7, 0.7), 1.6, dt); if ((roll || flt) && st.S > 0.5 && fl.v > st.vs * 1.45 && ky > 0.25) { state = 'fly'; T = 1; fl.y += 0.6; fl.pitch = 0.22; fl.vy = 4; fl.lift = 4; fl.t = 2; pop('Kalkış!', 'g'); return; }
  const cp = Math.cos(fl.yaw); fl.x += Math.sin(fl.yaw) * fl.v * dt; fl.d += cp * fl.v * dt; const g0 = world.H(fl.x, fl.d), g = Math.max(g0, 0); if (!run.wet && g0 < -0.6 && !map.water.ice) { run.wet = true; snd.sfx.splash(); } fl.pitch = damp(fl.pitch, run.wet ? (flt ? 0.03 : -0.12) : 0.03, 6, dt); fl.roll = damp(fl.roll, roll || flt ? 0 : 0.1, 4, dt); fl.y = run.wet ? damp(fl.y, flt ? P.bot * 0.8 : P.bot * 0.4 - T * 0.5, 4, dt) : damp(fl.y, g + P.bot * 0.95, 18, dt); if (fl.v > 3 && Math.random() < 0.8) dust(run.wet, 1); run.d = fl.d;
  if (fl.v > 3 && world.hit(fl.x, fl.y, fl.d, st.R * 2.05)) { const v0 = fl.v; if (strike(dt)) return; if (v0 > 6) fl.v *= 0.97; } if (fl.d >= F.LENGTH[map.i]) return win(); if (fl.v < 0.5 && T > 0.7) { endT += dt; if (endT > 0.55) finishRun('land'); }
}
function crash() {
  state = 'crash'; T = 0; endT = 0; slow = 0.28; shake = 1.3; flash = 0.16; wreck = true; snd.sfx.crash(); $('warn').className = ''; const v = new V3(Math.sin(fl.yaw) * fl.v, Math.max(fl.vy, -4), -Math.cos(fl.yaw) * fl.v); plane.position.set(fl.x, fl.y, -fl.d); plane.rotation.set(fl.pitch, -fl.yaw, -fl.roll);
  const all = craft.ship.map((_, i) => i).filter((i) => craft.alive[i]); run.broke += all.length; for (const i of all.slice(0, 60)) { const sp = 6 + Math.random() * 11, a = Math.random() * 6.28; deb.add(craft, i, new V3(v.x * 0.35 + Math.cos(a) * sp, v.y * 0.3 + 5 + Math.random() * 12, v.z * (0.12 + Math.random() * 0.35) + Math.sin(a) * sp), 13); } plane.visible = false;
  const x = fl.x, y = fl.y, z = -fl.d; parts.burst(x, y, z, 34, () => ({ vx: (Math.random() - 0.5) * 24 + v.x * 0.2, vy: Math.random() * 15, vz: (Math.random() - 0.5) * 24 + v.z * 0.2, life: 1.5 + Math.random(), s0: 1.5, s1: 8, type: 3, a: 0.6, col: [0.32, 0.31, 0.33], drag: 2 })); parts.burst(x, y, z, 46, () => ({ vx: (Math.random() - 0.5) * 44, vy: Math.random() * 26 - 4, vz: (Math.random() - 0.5) * 44, life: 0.5 + Math.random() * 0.7, s0: 1.4, s1: 0, type: 2, col: [4, 1.8, 0.5], add: 1, g: 22 })); if (st.cap) parts.burst(x, y, z, 12, () => ({ vx: (Math.random() - 0.5) * 9, vy: Math.random() * 8, vz: (Math.random() - 0.5) * 9, life: 0.55, s0: 3, s1: 10, type: 0, a: 0.8, col: [3.2, 1.2, 0.3], add: 1 }));
}
function win() { state = 'win'; T = 0; slow = 0.4; run.first = !save.done[map.i]; banner('VARIŞ!', map.name + ' tamamlandı'); snd.sfx.win(); flash = 0.35; }
const CONF = [[1.6, 0.25, 0.15], [1.7, 1.1, 0.1], [0.1, 0.8, 1.8], [0.3, 1.3, 0.35], [1.6, 1.6, 1.6]];
const confetti = (x, y, z, n, s = 26) => parts.burst(x, y, z, n, () => ({ vx: (Math.random() - 0.5) * s, vy: Math.random() * s * 0.8, vz: (Math.random() - 0.5) * s, life: 1.6 + Math.random() * 1.4, s0: 0.9, s1: 0.7, type: 1, col: CONF[(Math.random() * 5) | 0], g: 9, drag: 1.3, vr: (Math.random() - 0.5) * 16 }));

/* ---------- uçuş sonu ---------- */
function finishRun(why) {
  if (state === 'result') return; state = 'result'; const d = Math.min(fl.d, F.LENGTH[map.i]), i = map.i, rec = d > save.best[i] + 1, isWin = why === 'win'; const A = F.distPay(d, i), B = run.coinV, C = run.bonus, D = why === 'land' && (run.wet ? st.float : st.wheel) ? A * 0.2 : 0, W = isWin && !save.done[i] ? F.FINISH[i] : 0, tot = Math.round((A + B + C + D) * run.income + W); run.d = d; if (run.limp0) run.limp = d - run.limp0;
  save.best[i] = Math.max(save.best[i], d); save.money += tot; if (isWin) { if (!save.done[i]) { save.done[i] = 1; save.open = Math.max(save.open, Math.min(i + 1, LAST)); } } store(); run.next = isWin && run.first && i < LAST; save.last = null; lastRun = { d, n: run.n, fired: run.fired, arch: run.arch, parts: run.parts, limp: run.limp, vmax: run.vmax };
  $('rT').textContent = isWin ? (i === LAST && run.first ? 'OYUNU BİTİRDİN!' : 'BÖLÜM TAMAM!') : rec && save.flights > 1 ? 'YENİ REKOR!' : why === 'land' ? (run.wet ? 'Suya indin' : 'Yumuşak iniş') : 'Uçuş bitti'; $('rS').textContent = isWin ? (run.next ? 'Sıradaki: ' + MAPS[i + 1].name : map.name) : 'Bitişe ' + nf(F.LENGTH[i] - d) + ' m kaldı';
  const L = [['Mesafe', nf(A)], [`Altın (${run.n})`, nf(B)]]; if (C) L.push(['Geçiş bonusu', nf(C)]); if (D) L.push(['Yumuşak iniş', nf(D)]); if (run.broke) L.push([`Kopan parça (${run.broke})`, 'tamir edildi']); L.push(['Gelir çarpanı', '×' + run.income.toLocaleString('tr-TR', { maximumFractionDigits: 2 })]); if (W) L.push(['Bölüm ödülü', nf(W)]);
  $('rL').innerHTML = L.map(([a, b]) => `<li><span>${a}</span><b>${b}</b></li>`).join(''); $('rP').querySelector('b').textContent = '0'; ui.className = 's-cut'; $('oRes').classList.add('on'); if (rec && !isWin && save.flights > 1) snd.sfx.record();
  const t0 = performance.now(), dv = $('rD').querySelector('b'), pv = $('rP').querySelector('b'); let c = 0; const go = () => { if (!$('oRes').classList.contains('on')) return; const t = (performance.now() - t0) / 1000, a = clamp(t / 0.8, 0, 1), b = clamp((t - 0.7) / 0.8, 0, 1); dv.textContent = nf(d * (1 - (1 - a) ** 3)); pv.textContent = nf(tot * (1 - (1 - b) ** 3)); [...$('rL').children].forEach((e, k) => t > 0.25 + k * 0.13 && e.classList.add('on')); if (b > 0 && b < 1 && ++c % 4 === 0) snd.sfx.count(); if (b < 1) requestAnimationFrame(go); else $('mVal').textContent = nf(save.money); }; go();
}
let lastRun = null;
async function closeResult() { if (state !== 'result') return; $('oRes').classList.remove('on'); snd.sfx.click(); if (run.next) { ui.className = 's-load'; await loadMap(map.i + 1); store(); } else { flash = 0.5; toIdle(); } }

/* ---------- atölye ---------- */
function openBuild() { if (state !== 'idle') return; state = 'build'; T = 0; setUI('build'); if (!ed.sheet) ed.icons(); refreshPlane(); ed.open(pad.g.position); plane.position.copy(ed.pos); plane.rotation.set(0, 0, 0); pad.sling.visible = false; showRails(false); drawTop(); const g = T_.GOALS[save.goal]; if (save.flights < 2) ed.toast('Parça seç, mavi noktalardan birine dokun', 0, 4200); else if (g && save.goal < 12) ed.toast('Görev: ' + g.t, 0, 3000); }
function closeBuild() { if (state !== 'build') return; pad.sling.visible = true; showRails(true); snd.sfx.click(); toIdle(true); }
/* atölyede uçağın altına giren ray, kızak ve lastikler gizlenir */
const showRails = (v) => { for (const o of pad.move) o.visible = v; pad.cart.visible = v; for (const b of pad.bands) b.visible = v; pad.pouch.visible = v; };
function upgradeLab() {
  const n = LABS[save.lab]; if (!n) return; if (save.money < n.cost) { snd.sfx.no(); return ed.toast(`${nf(n.cost - save.money)} para daha lazım`, 1); }
  save.money -= n.cost; save.lab++; store(); up = 1; snd.sfx.evolve(); flash = 0.7; $('eN').textContent = n.name; $('eT').textContent = n.tag; const L = [...Object.entries(BODY).map(([k, v]) => [v, k + '.kup']), ...Object.entries(WING).map(([k, v]) => [v, k + '.panel']), ...Object.entries(ITEM).map(([k, v]) => [v, k])].filter(([v]) => v.lvl === save.lab);
  $('eS').innerHTML = L.map(([v, k]) => `<span class="np"><i style="${ed.ico(k)}"></i>${v.name}</span>`).join('') + `<span>En çok <b>${n.max}</b> parça</span>`; ui.className = 's-cut'; $('oEvo').classList.add('on'); ed.frame(); plane.position.copy(ed.spot(pad.g.position, ed.pos)); ed.g.position.copy(ed.pos); ed.d1 = ed.fitD(); confetti(plane.position.x, plane.position.y + 2, plane.position.z, 110, 30);
}
function endUp() { if (!up) return; up = null; $('oEvo').classList.remove('on'); snd.sfx.click(); setUI('build'); ed.refresh(); checkGoal(); drawTop(); }

/* ---------- tesisler ---------- */
function openBase() { if (state !== 'idle') return; state = 'base'; T = 0; setUI('base'); snd.sfx.click(); drawBase(); drawTop(); }
function closeBase() { if (state !== 'base') return; snd.sfx.click(); toIdle(true); }
function drawBase() {
  const r = T_.rate(save.fac); $('bsR').textContent = r ? `Saniyede ${ns(r)} para` : 'İlk tesisini kur';
  $('facs').innerHTML = T_.FAC.map((f) => { const l = save.fac[f.id] || 0, lk = f.lvl > save.lab, mx = l >= T_.FMAX, c = T_.facCost(f, l); return `<button data-f="${f.id}" class="${lk ? 'lock' : ''}"><b>${f.name}</b><small>${lk ? LABS[f.lvl - 1].name + ' ile açılır' : l ? `Sv. ${l}, saniyede ${ns(T_.facRate(f, l))}${mx ? '' : ` <em>+${ns(T_.facRate(f, l + 1) - T_.facRate(f, l))}</em>`}` : f.tag}</small>${lk ? '' : `<span class="pr ${mx ? 'max' : save.money >= c ? '' : 'no'}">${mx ? 'EN ÜST' : `<svg class="ic"><use href="#i-coin"/></svg>${nf(c)}`}</span>`}</button>`; }).join('');
}
function buyFac(id) { const f = T_.FAC.find((q) => q.id === id), l = save.fac[id] || 0, c = T_.facCost(f, l); if (f.lvl > save.lab || l >= T_.FMAX || save.money < c) return snd.sfx.no(); save.money -= c; save.fac[id] = l + 1; store(); snd.sfx.buy(); base.sync(save.fac, id); const p = base.top(id, tmp); if (p) parts.burst(p.x, p.y, p.z, 26, (t) => ({ vx: Math.cos(t * 6.28) * 9, vy: 4 + Math.random() * 8, vz: Math.sin(t * 6.28) * 9, life: 0.9, s0: 1.6, s1: 0, type: 2, col: [2.8, 2, 0.6], add: 1, g: 7 })); drawBase(); drawTop(); checkGoal(); }
let tE = 0, tS = 0;
function earn(dt) { const r = T_.rate(save.fac); if (r > 0) save.money += r * dt; tE += dt; tS += dt; if (tE > 0.5) { tE = 0; if (r > 0 && (state === 'idle' || state === 'build' || state === 'base')) { drawTop(); if (state === 'base') { for (const b of $('facs').children) { const f = T_.FAC.find((q) => q.id === b.dataset.f), e = b.querySelector('.pr'); if (e && !e.classList.contains('max')) e.classList.toggle('no', save.money < T_.facCost(f, save.fac[f.id] || 0)); } } else if (state === 'idle') affordable(); } } if (tS > 15 && state !== 'load') { tS = 0; store(); } }
const drawTop = () => txt('mVal', nf(save.money));
function away() { const s = Math.min((Date.now() - save.at) / 1000, T_.OFFLINE), r = T_.rate(save.fac); if (!save.at || s < 60 || !r || TRY) return; const g = Math.floor(s * r * 0.5); if (g < 1) return; save.money += g; store(); drawHome(); setTimeout(() => { banner('+' + nf(g), 'Sen yokken tesislerin kazandı'); snd.sfx.buy(); }, 700); }

/* ---------- görevler ---------- */
function checkGoal() {
  let n = 0, pay = 0; while (save.goal < T_.GOALS.length && n < 4 && T_.GOALS[save.goal].ok(save, craft.spec, lastRun)) { pay += T_.GOALS[save.goal].pay; save.goal++; n++; }
  if (n) { save.money += pay; store(); snd.sfx.record(); const e = $('goal'); e.classList.add('hit'); setTimeout(() => e.classList.remove('hit'), 900); if (state === 'build') ed.toast(`Görev tamam! +${nf(pay)}`); else banner('GÖREV TAMAM!', '+' + nf(pay) + ' para'); if (state === 'idle') drawHome(); if (state === 'build') ed.refresh(); if (state === 'base') drawBase(); drawTop(); } drawGoal();
}
function drawGoal() { const g = T_.GOALS[save.goal]; $('goal').hidden = !g; if (g) { txt('goT', g.t); txt('goP', '+' + nf(g.pay)); } }

/* ==================== kamera ==================== */
const camT = new V3(), look = new V3();
function updCam(dt, snap) {
  const asp = cam.aspect, port = asp < 1 ? 1 : 0, pp = plane.position; let tf = 56, k = 4;
  if (state === 'idle' || state === 'load') { orbit += dt; const s = Math.sin(orbit * 0.22) * 2.2, z = (port ? 1.26 : 1) * clamp(0.62 + st.R * 0.085, 1, 1.75); camT.set(pp.x + (13.5 + s) * z * (port ? 0.72 : 1), pp.y + 5.6 * z, pp.z + 16.5 * z); look.set(pp.x - 2.2 * (1 - port), pp.y - (port ? 5.6 * z : 2.7), pp.z - 6); tf = 54; k = 3.2; }
  else if (state === 'pull' || state === 'launch') { const b = 13 + pull * 3; camT.set(pp.x - Math.sin(aim) * -b * 0.5, pp.y + 4.6, pp.z + b); look.set(pp.x + Math.sin(aim) * 26, pp.y + 3.4, pp.z - 30); tf = 56 - pull * 5 + (state === 'launch' ? T * 45 : 0); k = state === 'launch' ? 14 : 6; }
  else if (state === 'build') { if (up) ed.yaw += dt * 0.35; ed.tick(dt); ed.camera(camT, look, port); camT.y = Math.max(camT.y, world.H(camT.x, -camT.z) + 1.2, pad.g.position.y + 1.6); tf = 46; k = 12; }
  else if (state === 'base') { const g = pad.g.position, a = Math.sin(T * 0.12) * 0.22; camT.set(g.x + Math.sin(a) * 58, g.y + (port ? 34 : 25), g.z - 22 + Math.cos(a) * -8); camT.y = Math.max(camT.y, world.H(camT.x, -camT.z) + 8); look.set(g.x, g.y - (port ? 7 : 1), g.z + 24); tf = port ? 62 : 50; k = 3; }
  else if (state === 'crash' || (state === 'result' && wreck)) { camT.set(fl.x + 9, fl.y + 9, -fl.d + 24); camT.y = Math.max(camT.y, world.H(camT.x, -camT.z) + 5); look.set(fl.x, fl.y - 1, -fl.d - 8); tf = 54; k = 2.2; }
  else if (state === 'win' || (state === 'result' && run && !wreck && fl && fl.d >= F.LENGTH[map.i])) { const a = -0.5 - T * 0.35; camT.set(pp.x + Math.sin(a) * 19, pp.y + 4.5, pp.z + Math.cos(a) * 19); look.copy(pp); tf = 56; k = 3; }
  else {
    camYaw = damp(camYaw, fl.yaw * 0.8, 5, dt); camPitch = damp(camPitch, fl.pitch * 0.62, 4, dt); const D = 11.5 + P.r * 4 + (port ? 5 : 0), cp = Math.cos(camPitch), sy = Math.sin(camYaw), cy = Math.cos(camYaw);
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
  fdt = rdt;   slow = state === 'crash' ? damp(slow, T > 0.32 ? 1 : 0.28, 5, rdt) : state === 'win' ? damp(slow, T > 0.55 ? 1 : 0.4, 4, rdt) : 1; const dt = rdt * slow; U.uTime.value += dt; let thr = 0, tur = 0, v = 0;
  if (state === 'pull') { T += dt; if (inp.keys.has('space')) pull = Math.min(1, pull + dt * 1.1); needle = Math.sin(T * 3.6); pad.setPull(pull, aim); seatPlane(pull, aim); $('needle').setAttribute('transform', `rotate(${needle * 75.6} 160 160)`); $('pullT').textContent = pull < 0.22 ? 'Geri çek' : Math.abs(needle) < PERF ? 'ŞİMDİ BIRAK!' : pull < 0.97 ? 'Güç %' + Math.round(pull * 100) : 'Tam güç! Yeşilde bırak'; if (Math.abs(pull - lastCreak) > 0.07) { lastCreak = pull; snd.sfx.creak(pull); } }
  else if (state === 'launch') { T += dt; const D = 0.30, t = clamp(T / D, 0, 1), p = lerp(pull, -0.42, t * t * (1.6 - 0.6 * t)); pad.setPull(Math.max(p, -0.05), aim * (1 - t)); seatPlane(p, 0); plane.rotation.y = -aim * 0.8; plane.position.x = lerp(aim * -2.2 * pull, 0, t); if (t >= 1) beginFlight(); }
  else if (state === 'fly' || state === 'win') {
    T += rdt; fly(dt); if (state === 'fly' || state === 'win') { course.tick(fl, dt, cb); if (run.zip > 0) run.zip -= dt; if (state === 'fly') { const b = save.best[map.i]; if (!recShown && b > 60 && fl.d > b) { recShown = true; banner('YENİ REKOR!', ''); snd.sfx.record(); confetti(fl.x, fl.y + 4, -fl.d - 24, 40); } } }
    if (state === 'win') { if (Math.random() < 0.22) confetti(fl.x + (Math.random() - 0.5) * 44, fl.y + Math.random() * 13, -fl.d - 26 - Math.random() * 30, 16); if (T > 3.1) finishRun('win'); }
    thr = fl.eng ? 1 : 0; tur = fl.turboT > 0 ? 1 : 0; v = fl.v; world.update(fl.d); markers.tick(fl.d);
  } else if (state === 'slide' || state === 'sink') { slide(dt); v = fl ? fl.v : 0; } else if (state === 'crash') { T += rdt; if (T > 2.1) finishRun('crash'); } else if (state === 'build' || state === 'base') T += rdt;
  if (fl && run) { run.vmax = Math.max(run.vmax, fl.v); if (craft.firing && fl.turboT <= 0) { const L = craft.firing; craft.firing = null; if (state === 'fly') { lose(L, 1); pop('Boş roket atıldı', ''); } } }
  if (fl && state !== 'crash' && state !== 'result' && !wreck) { plane.position.set(fl.x, fl.y, -fl.d); const wob = state === 'fly' ? Math.sin(U.uTime.value * 2.1) * 0.015 : 0; plane.rotation.set(fl.pitch + wob, -fl.yaw, -fl.roll); } else if (state === 'result' && fl && !wreck && fl.d >= F.LENGTH[map.i]) { fl.d += st.vb * dt; T += dt; plane.position.set(fl.x, fl.y, -fl.d); plane.rotation.set(0.04, -fl.yaw * 0.5, Math.sin(U.uTime.value) * 0.08); }
  deb.tick(dt); base.tick(dt); P.tick(dt, state === 'idle' || state === 'pull' || state === 'build' ? (st.T ? (state === 'build' ? 0.12 : 0.28) : 0) : thr || (state === 'win' ? 0.6 : 0), tur, v); pad.tick(dt);
  // izler ve egzoz
  const fast = state === 'fly' || state === 'win'; trails.forEach((t, i) => { if (fast) { const a = P.tips[i]; tmp.copy(a).applyEuler(plane.rotation).add(plane.position); const c = clamp(Math.abs(fl.roll) * 0.85 + Math.max(0, inp.y) * 0.35 - 0.12 + tur + (run.zip > 0 ? 0.8 : 0), 0, 1); t.push(tmp, c * 0.42, 0.045); } t.tick(dt, cam); });
  if (fast && P.smoke) { const L = P.smoke; for (let i = 0; i < L.length; i++) { const q = (i - (L.length - 1) / 2) * 0.55; tmp.set(q, P.tail.y, P.tail.z + 1).applyEuler(plane.rotation).add(plane.position); parts.emit(tmp.x, tmp.y, tmp.z, { vx: (Math.random() - 0.5) * 0.7, vy: (Math.random() - 0.5) * 0.7, vz: -fl.v * 0.1, life: 1.5, s0: 0.5, s1: 2.6, type: 3, a: 0.5, col: L[i] }); } } else if (fast && (tur || (thr && st.snd >= 2))) { tmp.copy(P.tail).applyEuler(plane.rotation).add(plane.position); const n = tur ? 2 : Math.random() < 0.4 ? 1 : 0; for (let i = 0; i < n; i++) parts.emit(tmp.x + (Math.random() - 0.5), tmp.y + (Math.random() - 0.5), tmp.z, { vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, vz: -fl.v * 0.25, life: tur ? 0.7 : 0.9, s0: 0.5, s1: tur ? 3.4 : 2.2, type: 3, a: tur ? 0.42 : 0.16, col: map.night ? [0.4, 0.42, 0.6] : [1, 1, 1] }); }
  parts.tick(dt); lines.tick(dt, v, fast ? clamp((v - 45) / 150, 0, 0.5) + tur * 0.6 + (run.zip > 0 ? 0.5 : 0) : 0); updCam(rdt); sky.update(fl ? fl.d : 0, cam); life.tick(dt, fl ? fl.d : 0, plane.position.y, cam); post.setSun(map.sun, cam, map.night ? 0 : 0.4);
  // güneş gölgesi uçağı izler
  { const c = plane.position, sz = q.sh > 1024 ? 105 : 80, g = Math.max(world.H(c.x, -c.z), 0), s = sun.shadow.camera; if (s.right !== sz) { s.left = s.bottom = -sz; s.right = s.top = sz; s.near = 1; s.far = 900; s.updateProjectionMatrix(); } const px = (sz * 2) / (q.sh || 1024); tmp.set(Math.round(c.x / px) * px, (state === 'fly' ? lerp(g, c.y, 0.35) : c.y), Math.round((c.z - (fast ? 45 : 14)) / px) * px); sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(map.sun, 420); }
  const f = post.fin.uniforms; flash = Math.max(0, flash - rdt * 1.5); f.fl.value = flash * flash; f.mood.value = damp(f.mood.value, state === 'crash' || (state === 'result' && wreck) ? 0.5 : 0, 3, rdt); f.rad.value = damp(f.rad.value, fast && save.opt.mb ? clamp((v - 70) / 400, 0, 0.22) + tur * 1.3 + (run.zip > 0 ? 0.8 : 0) : 0, 6, rdt); f.bl.value = map.night ? 0.55 : 0.3; snd.engine(v, thr, tur, tur && !thr ? 4 : st.snd, rdt); if (fast || state === 'slide' || state === 'sink') hud();
}
/* bulutlar → hareket matrisi → sahne ve son işleme */
let fdt = 0.016; const MOVE = { fly: 1, launch: 1, win: 1, slide: 1, sink: 1, crash: 0.6 };
const render = () => { R.info.reset(); sky.vol.render(cam); post.motion(cam, save.opt.mb ? 0.6 * (MOVE[state] || 0) : 0, plane.position, Math.max(Math.abs(P.tips[0].x), P.r * 2, 3) * 1.25 + 1, fdt); post.render(scene, cam); };

/* ==================== arayüz ==================== */
let lastD = -1; const txt = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function hud(first) {
  if (first) { $('fuelBox').style.display = st.cap && st.T ? '' : 'none'; $('turbo').style.display = st.boosts.length ? '' : 'none'; $('tN').textContent = st.boosts.length; run.tb = st.boosts.length; $('turbo').className = ''; $('trBest').style.left = (save.best[map.i] / F.LENGTH[map.i]) * 100 + '%'; return; } if (!fl) return;
  txt('dVal', nf(Math.max(0, fl.d))); txt('spd', String(Math.round(fl.v * 3.6))); txt('alt', String(Math.max(0, Math.round(fl.y - Math.max(world.H(fl.x, fl.d), 0))))); const p = clamp(fl.d / F.LENGTH[map.i], 0, 1) * 100; $('trFill').style.width = p + '%'; $('trPlane').style.left = p + '%'; if ($('fuelBox').style.display !== 'none') { const k = st.cap ? clamp(fl.fuel / st.cap, 0, 1) : 0; $('fuel').style.height = k * 100 + '%'; $('fuelBox').className = 'fuel' + (k < 0.25 ? ' low' : ''); } if (run && run.tb) { txt('tN', String(st.boosts.length)); $('turbo').className = fl.turboT > 0 ? 'on' : st.boosts.length ? '' : 'off'; }
  $('warn').className = state === 'fly' && fl.stall > 0.45 && fl.t > 1 ? 'on' : ''; txt('mVal', nf(save.money + (run ? run.coinV * run.income : 0)));
}
function pop(t, c) { const e = document.createElement('span'); e.textContent = t; e.className = c || ''; $('pops').append(e); setTimeout(() => e.remove(), 950); while ($('pops').children.length > 5) $('pops').firstChild.remove(); }
let banT; function banner(a, b) { const e = $('banner'); e.children[0].textContent = a; e.children[1].textContent = b; e.className = 'on'; clearTimeout(banT); banT = setTimeout(() => (e.className = ''), 1500); }
function drawHome() {
  drawTop(); txt('mapName', map.name); const L = F.LENGTH[map.i], b = save.best[map.i]; txt('mapInfo', b >= L ? 'Tamamlandı' : b > 0 ? `Rekor ${nf(b)} / ${nf(L)} m` : nf(L) + ' m'); $('trFill').style.width = (b / L) * 100 + '%'; $('trPlane').style.left = (b / L) * 100 + '%'; $('trBest').style.left = (b / L) * 100 + '%';
  const a = advice(st, save.ship)[0], up1 = (id, icon, sub) => { const u = F.UPG[id], l = save.up[id], mx = l >= u.max, c = F.cost(id, l); return `<button class="card" data-u="${id}" data-c="${mx ? '' : c}"><svg class="ic"><use href="#i-${icon}"/></svg><b>${u.name}</b><small>Sv. ${l + 1}<br>${sub}</small><span class="pr">${mx ? 'EN ÜST' : `<svg class="ic"><use href="#i-coin"/></svg>${nf(c)}`}</span></button>`; }, r = T_.rate(save.fac);
  $('cards').innerHTML = `<button class="card go ${a[0] === 'bad' ? 'nudge' : ''}" data-go="build"><svg class="ic"><use href="#i-shop"/></svg><b>Atölye</b><small>${a[0] === 'ok' ? `${LABS[save.lab - 1].name}, ${st.n} parça` : a[1]}</small><span class="pr">Uçağını kur</span></button>` + up1('sling', 'sling', Math.round(st.launchV * 3.6) + ' km/s') + up1('inc', 'income', 'Kazanç ×' + st.income.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })) + `<button class="card fac" data-go="base"><svg class="ic"><use href="#i-fac"/></svg><b>Tesisler</b><small>${r ? 'Saniyede ' + ns(r) + ' para' : 'Uçmadan da kazan'}</small><span class="pr">Kur, büyüt</span></button>`; affordable(); drawGoal();
}
function affordable() { for (const b of $('cards').querySelectorAll('[data-u]')) { const c = b.dataset.c; b.classList.toggle('no', c !== '' && save.money < +c); b.classList.toggle('max', c === ''); } }
function buy(id) {
  if (state !== 'idle') return; const u = F.UPG[id], l = save.up[id], c = F.cost(id, l); if (l >= u.max || save.money < c) return snd.sfx.no(); save.money -= c; save.up[id]++; store(); snd.sfx.buy(); refreshPlane(); seatPlane(0, 0); drawHome(); const e = $('cards').querySelector(`[data-u=${id}]`); if (e) e.classList.add('hit'); $('money').classList.remove('pop'); void $('money').offsetWidth; $('money').classList.add('pop');
  if (id === 'sling') { const s = styleOf(save.up.sling); if (s !== styleOf(save.up.sling - 1)) { banner(STYLES[s], 'Sapan yenilendi'); snd.sfx.record(); confetti(0, pad.g.position.y + 8, -5, 50); } pad.setLevel(save.up.sling); pad.setPull(0, 0); } bump = 1; checkGoal();
}
let bump = 0;
function drawMaps() { $('maps').innerHTML = MAPS.map((m, i) => { const lk = i > save.open; return `<button class="mp ${lk ? 'lock' : ''} ${i === map.i ? 'sel' : ''}" data-m="${i}"><img src="img/map-${m.id}.jpg" loading="lazy" alt=""><div><b>${m.name}</b><small>${lk ? 'Önceki bölümü bitir' : `${m.when}, ${nf(F.LENGTH[i])} m<br>Rekor ${nf(save.best[i])} m`}</small></div>${lk ? '<span class="lk"><svg class="ic"><use href="#i-lock"/></svg></span>' : save.done[i] ? '<span class="ok">Bitti</span>' : ''}</button>`; }).join(''); }
const seg = (id, v) => [...$(id).children].forEach((b) => b.classList.toggle('on', b.dataset.v === String(v))); const drawSet = () => { seg('sQ', save.opt.q); seg('sB', save.opt.mb ? 1 : 0); seg('sS', save.opt.snd ? 1 : 0); seg('sI', save.opt.inv ? 1 : 0); };

/* ---------- kayıt penceresi: tarayıcı, kayıt yerleri, dosya, sıfırlama ---------- */
const when = (t) => { if (!t) return 'henüz yok'; const d = new Date(t), n = new Date(), h = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === n.toDateString() ? 'bugün ' + h : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) + ' ' + h; };
const sum = (s) => `${LABS[s.lab - 1].name}, ${s.ship.length} parçalık uçak, ${MAPS[s.map].name}, ${nf(s.money)} para`;
const say = (t, bad) => { const e = $('svM'); e.textContent = t; e.className = bad ? 'bad' : 'ok'; };
function drawSave() {
  $('svA').textContent = TRY ? 'Deneme modundasın, ilerleme kaydedilmiyor.' : saveOk ? 'Her uçuştan sonra kendiliğinden kaydedilir. Son kayıt: ' + when(save.at) + '.' : 'Tarayıcı kayda izin vermiyor. İlerlemeni kaybetmemek için dosyaya kaydet.';
  $('svL').innerHTML = Array.from({ length: S.SLOTS }, (_, i) => { const q = S.readSlot(i); return `<li><div><b>Kayıt ${i + 1}</b><small>${q ? sum(q) + '<br>' + when(q.at) : 'Boş'}</small></div><button data-sv="${i}">Kaydet</button><button data-ld="${i}" ${q ? '' : 'disabled'}>Yükle</button></li>`; }).join('');
  $('svR').innerHTML = Object.entries(S.RESET).map(([k, r]) => `<button data-rs="${k}">${r.name}</button>`).join(''); const u = S.stashed(); $('svU').hidden = !u; if (u) $('svU').querySelector('small').textContent = sum(u);
}
let onYes = null; function ask(t, p, yes, f, red) { $('askT').textContent = t; $('askP').textContent = p; $('askY').textContent = yes; $('askY').classList.toggle('red', !!red); onYes = f; $('oAsk').classList.add('on'); }
/* yeni kaydı oyuna uygular; önceki hâl "Geri al" için saklanır */
async function useSave(n, title, keep = true) { if (keep) S.stash(save); else S.unstash(); const o = save.opt; save = { ...n, opt: o }; store(); for (const e of document.querySelectorAll('.ov.on')) e.classList.remove('on'); ui.className = 's-load'; wreck = true; lastRun = null; base.sync(save.fac); refreshPlane(); await loadMap(save.map); banner(title, LABS[save.lab - 1].name); }
/* Oyun bir Claude sayfasında açıldıysa dosya onun kaydetme penceresinden geçer; GitHub Pages'te bu değer boştur */
const host = window.claude && window.claude.use ? Promise.resolve(window.claude.use('downloads')).catch(() => null) : null;
async function fileOut() {
  if (host) { const f = S.toFile(save), d = await Promise.race([host, new Promise((r) => setTimeout(r, 4000, null))]); if (!d) return say('Bu pencere dosya kaydetmeye izin vermiyor, kayıt yerlerini kullan.', 1); try { await d.save({ filename: f.name, data: await f.text() }); say('Kaydedildi: ' + f.name); } catch (e) { say(e && e.code === 'declined' ? '' : 'Dosya kaydedilemedi, tekrar dene.', 1); } return; }
  const f = S.toFile(save), app = navigator.standalone || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
  if (app && touch && navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return say('Kayıt dosyası hazır.'); } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); say('Kaydedildi: ' + f.name);
}
$('svF').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const n = await S.fromFile(f); if (!n) { snd.sfx.no(); return say('Bu dosya bir GökSapan kaydı değil ya da bozulmuş.', 1); } say(''); ask('Dosyadan yükle', sum(n) + '. Şu anki ilerlemenin yerine geçecek.', 'Yükle', () => useSave(n, 'KAYIT YÜKLENDİ')); });
function saveClick(b) {
  const d = b.dataset; if (TRY && !b.closest('#oAsk')) { say('Deneme modunda kayıt kapalı. Adresteki ?lab ve ?m kısmını silip aç.', 1); return true; }
  if (d.sv) { const i = +d.sv, q = S.readSlot(i), go = () => { const ok = S.writeSlot(i, save); $('oAsk').classList.remove('on'); drawSave(); ok ? (snd.sfx.buy(), say(`Kayıt ${i + 1} yazıldı.`)) : say('Tarayıcı kayda izin vermiyor, dosyaya kaydet.', 1); }; q ? ask(`Kayıt ${i + 1} dolu`, `Üzerine yazılsın mı? İçindeki: ${sum(q)}.`, 'Üzerine yaz', go) : go(); }
  else if (d.ld) { const q = S.readSlot(+d.ld); if (q) ask(`Kayıt ${+d.ld + 1} yüklensin mi?`, sum(q) + '. Şu anki ilerlemenin yerine geçecek.', 'Yükle', () => useSave(q, 'KAYIT YÜKLENDİ')); }
  else if (d.rs) { const r = S.RESET[d.rs]; ask(r.name, r.text, 'Sıfırla', () => useSave(S.clean(r.run(save)), 'SIFIRLANDI'), 1); }
  else if (b.id === 'svN') { const ok = store(); drawSave(); ok ? (snd.sfx.buy(), say('Kaydedildi.')) : say('Tarayıcı kayda izin vermiyor, dosyaya kaydet.', 1); }
  else if (b.id === 'svO') fileOut(); else if (b.id === 'svI') $('svF').click();
  else if (b.id === 'svU') { const u = S.stashed(); if (u) useSave(u, 'GERİ ALINDI', false); }
  else if (b.id === 'askY') { const f = onYes; onYes = null; $('oAsk').classList.remove('on'); f && f(); } else if (b.id === 'askN') { onYes = null; $('oAsk').classList.remove('on'); snd.sfx.click(); }
  else return false; return true;
}
const openSave = () => { drawSave(); say(''); $('oSet').classList.remove('on'); $('oSave').classList.add('on'); snd.sfx.click(); };

ui.addEventListener('click', async (e) => { const b = e.target.closest('button'); if (!b || !b.isConnected || b.closest('#dock,#tools,#pals')) return; if (b.closest('#oSave,#oAsk') && !b.hasAttribute('data-close')) return saveClick(b); if (b.dataset.u) return buy(b.dataset.u); if (b.dataset.go) { snd.sfx.click(); return b.dataset.go === 'build' ? openBuild() : openBase(); } if (b.dataset.f) return buyFac(b.dataset.f); if (b.dataset.pl) { if (ed.apply(PLANS[+b.dataset.pl].ship, PLANS[+b.dataset.pl].name)) $('oPlan').classList.remove('on'); return; } if (b.dataset.ps) { save.slots[+b.dataset.ps] = JSON.parse(JSON.stringify(save.ship)); store(); snd.sfx.buy(); return ed.plans(); } if (b.dataset.pg) { if (ed.apply(save.slots[+b.dataset.pg], 'Tasarım ' + (+b.dataset.pg + 1))) $('oPlan').classList.remove('on'); return; } if (b.dataset.m) { const i = +b.dataset.m; if (i > save.open) return snd.sfx.no(); $('oMap').classList.remove('on'); snd.sfx.click(); if (i !== map.i) { ui.className = 's-load'; await loadMap(i); store(); } return; }
  if (b.hasAttribute('data-close')) { b.closest('.ov').classList.remove('on'); return snd.sfx.click(); }
  switch (b.id) { case 'bMap': if (state === 'idle') { drawMaps(); $('oMap').classList.add('on'); snd.sfx.click(); } break; case 'bSet': if (state === 'idle') { drawSet(); $('oSet').classList.add('on'); snd.sfx.click(); } break; case 'rB': closeResult(); break; case 'eB': endUp(); break; case 'bLab': upgradeLab(); break; case 'bFly': closeBuild(); break; case 'bsB': closeBase(); break; case 'bSave': case 'sR': if (state === 'idle') openSave(); break; }
  const p = b.parentElement; if (p.id === 'sQ') { save.opt.q = b.dataset.v; applyQ(); world.load(map); world.update(0, true); } else if (p.id === 'sS') { save.opt.snd = b.dataset.v === '1'; snd.setSound(save.opt.snd); } else if (p.id === 'sI') save.opt.inv = b.dataset.v === '1'; else if (p.id === 'sB') save.opt.mb = b.dataset.v === '1'; else return; store(); drawSet(); snd.sfx.click(); });

/* ---------- dokunma / fare / klavye ---------- */
const stick = $('stick'), nub = stick.firstElementChild, SR = 62;
canvas.addEventListener('pointerdown', (e) => { snd.unlock(); if (inp.id !== null || state === 'build' || state === 'base') return; inp.id = e.pointerId; inp.ox = e.clientX; inp.oy = e.clientY; try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* yok say */ } if (state === 'idle') startPull(); else if (state === 'fly' || state === 'launch') { stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px'; nub.style.transform = ''; stick.classList.add('on'); } });
canvas.addEventListener('pointermove', (e) => { if (e.pointerId !== inp.id) return; const dx = e.clientX - inp.ox, dy = e.clientY - inp.oy; if (state === 'pull') { const m = clamp(innerHeight * 0.3, 110, 260); pull = clamp(Math.max(dy, 0) / m, 0, 1); aim = clamp(-dx / (m * 1.6), -0.42, 0.42); } else { const l = Math.hypot(dx, dy), k = l > SR ? SR / l : 1; inp.tx = (dx * k) / SR; inp.ty = (-dy * k) / SR; nub.style.transform = `translate(${dx * k}px,${dy * k}px)`; if (l > SR * 1.5) { const u = 1 - (SR * 1.5) / l; inp.ox += dx * u; inp.oy += dy * u; stick.style.left = inp.ox + 'px'; stick.style.top = inp.oy + 'px'; } } });
const upP = (e) => { if (e.pointerId !== inp.id) return; inp.id = null; inp.tx = inp.ty = 0; stick.classList.remove('on'); snd.unlock(); if (state === 'pull') release(); }; canvas.addEventListener('pointerup', upP); canvas.addEventListener('pointercancel', upP); addEventListener('touchend', () => snd.unlock(), { passive: true });
/* sıradaki roket grubunu ateşler; bitince grup uçaktan ayrılır */
const doTurbo = () => { if (state !== 'fly' || fl.turboT > 0 || craft.firing || !st.boosts.length) return; const b = st.boosts.shift(); F.fire(fl, b.a); craft.firing = b.i; run.fired++; snd.sfx.turbo(); shake = 0.7; pop('ATEŞ!', 'r'); }; $('turbo').addEventListener('pointerdown', (e) => { e.preventDefault(); snd.unlock(); doTurbo(); });
const KM = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'space' };
addEventListener('keydown', (e) => { const k = KM[e.code]; if (k) e.preventDefault(); if (e.repeat) return; snd.unlock(); if (k) inp.keys.add(k); if (k === 'space') { if (state === 'idle') startPull(); else if (state === 'fly') doTurbo(); } if (e.code === 'Enter') { if (state === 'result') closeResult(); else if (up) endUp(); else if (state === 'build' && !document.querySelector('.ov.on')) closeBuild(); } });
addEventListener('keyup', (e) => { const k = KM[e.code]; if (k) inp.keys.delete(k); if (k === 'space' && state === 'pull') release(); }); addEventListener('blur', () => inp.keys.clear());
document.addEventListener('visibilitychange', () => { snd.suspend(document.hidden); last = 0; }); for (const n of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(n, (e) => e.preventDefault());

/* ==================== başlat ==================== */
let last = 0; function loop(t) { requestAnimationFrame(loop); if (document.hidden) return; const raw = last ? (t - last) / 1000 : 0.016; last = t; const dt = Math.min(raw, 0.05); if (state === 'load') return; earn(Math.min(raw, 1)); if (bump > 0) { bump = Math.max(0, bump - dt * 5); if (state === 'idle') plane.scale.setScalar(1 + 0.12 * bump); } if (ui.classList.contains('s-load')) return; tick(dt); render(); if (raw < 0.25) adapt(raw); }
async function boot() {
  await prog(0.08, 'Yazı tipleri'); try { await Promise.race([Promise.all([document.fonts.load('800 40px "Baloo 2"', 'VARIŞ 0m'), document.fonts.load('800 20px Nunito', 'ığşİ')]), new Promise((r) => setTimeout(r, 2500))]); } catch (e) { /* yedek yazı tipi */ }
  U.tN.value = makeNoiseTex(); await prog(0.12, 'Yüzey dokuları'); U.tP.value = bakePBR(R, touch ? 256 : 512); await prog(0.16, 'Gökyüzü'); sky = new Sky(R, +Q.get('sky') || (touch ? 640 : 1024)); scene.add(sky.clouds, sky.vol.mesh); await prog(0.24, 'Hangar'); post = new Post(R); world = new World(scene); pad = new Pad(scene); parts = new Particles(scene); course = new Course(scene, world); life = new Life(scene); lines = new SpeedLines(cam); deb = new Debris(scene, (x, d) => world.H(x, d)); base = new Base(scene); base.sync(save.fac); ed = new Editor({ scene, cam, R, canvas, save: () => save, store, nf, sfx: snd.sfx, rebuild: () => { refreshPlane(); plane.position.copy(ed.pos); plane.rotation.set(0, 0, 0); }, onChange: () => { drawTop(); checkGoal(); } }); trails = [new Trail(scene), new Trail(scene)]; markers.init(); applyQ(true); refreshPlane(); snd.setSound(save.opt.snd); if (TRY) { const lab = clamp(+(Q.get('lab') ?? save.lab) | 0, 1, LABS.length); if (Q.has('lab')) { save.lab = lab; save.ship = PLANS[lab - 1].ship; save.money = 1e9; save.up = { sling: Math.round(lab * 4.6), inc: lab * 3 }; } save = S.clean({ ...save, map: +(Q.get('m') ?? save.map), open: LAST }) || save; wreck = true; refreshPlane(); base.sync(save.fac); }
  await loadMap(save.map, 0.3); away(); if (!TEST) requestAnimationFrame(loop);
}
window.GS = { get course() { return course; }, get s() { return { state, fl, save, st, run, T, pull, map: map.i, up }; }, get save() { return save; }, tick, render, inp, THREE, scene, cam, R, F, startPull, release, setPull(p, n) { pull = p; T = n ?? T; }, closeResult, buy, loadMap, drawHome, refreshPlane, toIdle, doTurbo, openBuild, closeBuild, openBase, closeBase, upgradeLab, endUp, buyFac, lose, strike, earn, get ed() { return ed; }, get craft() { return craft; }, get base() { return base; }, get deb() { return deb; }, get wo() { return world; }, get plane() { return plane; }, U, sun, S, MAPS, useSave, openSave, updCam, get post() { return post; }, get life() { return life; }, state(v) { state = v; } };
boot().then(() => (window.READY = 1)).catch((e) => { console.error(e); $('lT').textContent = 'Oyun açılamadı: ' + e.message; });
