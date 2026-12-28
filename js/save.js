// save.js — kayıt: yeni oyun, eski sürümden taşıma, doğrulama, tarayıcı kaydı, kayıt yerleri ve dosya
import { STAGES, UPG } from './flight.js';
import { LABS, isInv, priceOf } from './parts.js';
import { cleanShip, count } from './ship.js';
import { PLANS, START, START_INV } from './plans.js';
import { FAC, FMAX, GOALS } from './tycoon.js';

const KEY = 'goksapan_v3', OLD = ['goksapan_v2', 'goksapan_v1'], SLOT = 'goksapan_yer', UNDO = 'goksapan_geri', APP = 'goksapan';
const NM = STAGES.length, zeros = () => Array(NM).fill(0), copy = (o) => JSON.parse(JSON.stringify(o));

/* lab: atölye seviyesi, inv: sahip olunan parçalar (uçağa takılı olanlar dahil), slots: kayıtlı tasarımlar, goal: sıradaki görev */
export const newSave = () => ({
  v: 3, at: 0, money: 0, lab: 1, map: 0, open: 0, goal: 0, up: { sling: 0, inc: 0 }, fac: {}, inv: { ...START_INV }, ship: copy(START), slots: [null, null, null],
  best: zeros(), done: zeros(), flights: 0, opt: { q: 'auto', snd: true, inv: false, mb: true },
});

/* Evrimli eski sürümün kaydı: para, bölümler ve rekorlar kalır; uçağın basamağına denk bir atölye ve o seviyenin hazır uçağı verilir */
const LAB_OF = [1, 1, 2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 6, 6, 6, 6, 7, 7, 8, 8], T_MAP = [0, 1, 2, 4, 7, 9, 11, 14, 18, 19], M_MAP = [0, 1, 3, 5, 10];
function fromOld(j) {
  const s = newSave(), a = (x) => (Array.isArray(x) ? x : []), v1 = j.v === 1, tier = v1 ? T_MAP[j.tier | 0] ?? 0 : j.tier | 0; s.money = j.money; s.flights = j.flights; s.opt = j.opt; s.at = j.at;
  if (v1) { s.map = M_MAP[j.map | 0] ?? 0; s.open = M_MAP[j.open | 0] ?? 0; M_MAP.forEach((n, i) => { s.done[n] = a(j.done)[i]; s.best[n] = s.done[n] ? STAGES[n].len : a(j.best)[i]; }); } else { s.map = j.map; s.open = j.open; s.best = a(j.best); s.done = a(j.done); }
  s.lab = LAB_OF[Math.min(Math.max(tier, 0), 21)]; s.up = { sling: Math.round((j.up?.sling || 0) * 0.8), inc: Math.round((j.up?.income || 0) * 0.8) }; if (tier > 0 || j.flights > 3) { s.ship = copy(PLANS[s.lab - 1].ship); const n = count(s.ship); for (const k in n) s.inv[k] = Math.max(s.inv[k] || 0, n[k]); s.goal = -1; }
  return s;
}

/* Dışarıdan gelen her kaydı güvenli değerlere çeker. Tanınmayan veride null döner. */
export function clean(j) {
  if (!j || typeof j !== 'object' || ![1, 2, 3].includes(j.v) || typeof j.up !== 'object' || !j.up) return null; if (j.v < 3) j = fromOld(j);
  const num = (v, hi) => { v = Number(v); return Number.isFinite(v) ? Math.min(Math.max(v, 0), hi) : 0; }, int = (v, hi) => Math.floor(num(v, hi)), s = newSave(), o = j.opt || {};
  s.money = num(j.money, 1e13); s.lab = Math.max(1, int(j.lab, LABS.length)); s.open = int(j.open, NM - 1); s.map = int(j.map, s.open); s.flights = int(j.flights, 1e7); s.at = int(j.at, 9e15);
  for (const u in UPG) s.up[u] = int(j.up[u], UPG[u].max); for (const f of FAC) { const l = int(j.fac?.[f.id], FMAX); if (l) s.fac[f.id] = l; }
  if (j.inv && typeof j.inv === 'object') { s.inv = {}; for (const k in j.inv) if (isInv(k)) { const n = int(j.inv[k], 999); if (n) s.inv[k] = n; } }
  s.ship = cleanShip(j.ship, s.lab); const n = count(s.ship); for (const k in n) if ((s.inv[k] || 0) < n[k]) s.inv[k] = n[k]; for (const k of ['c1']) s.inv[k] = Math.max(1, s.inv[k] || 0);
  if (Array.isArray(j.slots)) s.slots = [0, 1, 2].map((i) => (Array.isArray(j.slots[i]) ? cleanShip(j.slots[i], LABS.length) : null));
  for (let i = 0; i < NM; i++) { s.best[i] = num(j.best?.[i], STAGES[i].len); s.done[i] = j.done?.[i] ? 1 : 0; }
  if (j.goal === -1) { s.goal = 0; GOALS.forEach((g, i) => { if (/yap$|kur$|bitir$/.test(g.t) && g.ok(s, {}, null)) s.goal = i + 1; }); } else s.goal = int(j.goal, GOALS.length);
  s.opt.q = ['auto', 'low', 'mid', 'high'].includes(o.q) ? o.q : 'auto'; s.opt.snd = o.snd !== false; s.opt.inv = !!o.inv; s.opt.mb = o.mb !== false; return s;
}
void priceOf;

/* ---------- tarayıcı ---------- */
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
export const load = () => clean(get(KEY)) || clean(get(OLD[0])) || clean(get(OLD[1]));
export const store = (s) => { s.at = Date.now(); return put(KEY, s); };

export const SLOTS = 3;
export const readSlot = (i) => clean(get(SLOT + i));
export const writeSlot = (i, s) => put(SLOT + i, { ...s, at: Date.now() });

/* Yükleme ya da sıfırlamadan önceki hâl; "Geri al" bunu kullanır */
export const stash = (s) => put(UNDO, s);
export const stashed = () => clean(get(UNDO));
export const unstash = () => { try { localStorage.removeItem(UNDO); } catch (e) { /* yok say */ } };

/* ---------- dosya ---------- */
export function toFile(s) {
  const d = new Date(), z = (n) => String(n).padStart(2, '0');
  const name = `goksapan-kayit-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}.json`;
  return new File([JSON.stringify({ app: APP, ...s, at: Date.now() }, null, 1)], name, { type: 'application/json' });
}
export async function fromFile(file) {
  if (file.size > 4e5) return null;
  try { const j = JSON.parse(await file.text()); return j && j.app === APP ? clean(j) : null; } catch (e) { return null; }
}

/* ---------- sıfırlama ---------- */
export const RESET = {
  best: { name: 'Rekorları sıfırla', text: 'Bölüm rekorların silinir. Uçağın, parçaların, paran ve açık bölümlerin kalır.', run: (s) => ({ ...s, best: zeros() }) },
  plane: { name: 'Uçağı ve parayı sıfırla', text: 'Garaja dönersin; parçalar, tesisler ve para silinir. Açık bölümlerin, rekorların ve kayıtlı tasarımların kalır.', run: (s) => ({ ...newSave(), best: s.best, done: s.done, open: s.open, slots: s.slots, flights: s.flights, opt: s.opt }) },
  all: { name: 'Her şeyi sıfırla', text: 'Oyuna en baştan başlarsın. Kayıt yerlerin ve ayarların kalır.', run: (s) => ({ ...newSave(), opt: s.opt }) },
};
