// save.js — kayıt: yeni oyun, eski sürümden taşıma, doğrulama, tarayıcı kaydı, kayıt yerleri ve dosya
import { TIERS, STAGES, UPG, bought } from './flight.js';

const KEY = 'goksapan_v2', OLD = 'goksapan_v1', SLOT = 'goksapan_yer', UNDO = 'goksapan_geri', APP = 'goksapan';
const NT = TIERS.length, NM = STAGES.length, zeros = () => Array(NM).fill(0);

export const newSave = () => ({
  v: 2, at: 0, money: 0, tier: 0, map: 0, open: 0, credit: 0,
  up: Object.fromEntries(UPG.map((u) => [u.id, 0])),
  best: zeros(), done: zeros(), flights: 0,
  opt: { q: 'auto', snd: true, inv: false },
});

/* İlk sürümde 10 uçak ve 5 bölüm vardı; yeni sıradaki yerleri */
const T_MAP = [0, 1, 2, 4, 7, 9, 11, 14, 18, 19], M_MAP = [0, 1, 3, 5, 10];
function fromV1(j) {
  const s = newSave(), a = (x) => (Array.isArray(x) ? x : []); s.money = j.money; s.flights = j.flights; s.opt = j.opt; s.up = j.up;
  s.tier = T_MAP[j.tier | 0] ?? 0; s.map = M_MAP[j.map | 0] ?? 0; s.open = M_MAP[j.open | 0] ?? 0;
  M_MAP.forEach((n, i) => { s.done[n] = a(j.done)[i]; s.best[n] = s.done[n] ? STAGES[n].len : a(j.best)[i]; }); // uzatılan bölümlerde "bitti" bozulmasın
  return s;
}

/* Dışarıdan gelen her kaydı güvenli değerlere çeker. Tanınmayan veride null döner. */
export function clean(j) {
  if (!j || typeof j !== 'object' || (j.v !== 1 && j.v !== 2) || typeof j.up !== 'object' || !j.up) return null;
  const old = j.v === 1; if (old) j = fromV1(j);
  const num = (v, hi) => { v = Number(v); return Number.isFinite(v) ? Math.min(Math.max(v, 0), hi) : 0; }, int = (v, hi) => Math.floor(num(v, hi));
  const s = newSave(), o = j.opt || {};
  s.money = num(j.money, 1e12); s.tier = int(j.tier, NT - 1); s.open = int(j.open, NM - 1); s.map = int(j.map, s.open); s.flights = int(j.flights, 1e7); s.at = int(j.at, 9e15); s.credit = int(j.credit, 400);
  for (const u of UPG) s.up[u.id] = int(j.up[u.id], u.max);
  for (let i = 0; i < NM; i++) { s.best[i] = num(j.best?.[i], STAGES[i].len); s.done[i] = j.done?.[i] ? 1 : 0; }
  s.opt.q = ['auto', 'low', 'mid', 'high'].includes(o.q) ? o.q : 'auto'; s.opt.snd = o.snd !== false; s.opt.inv = !!o.inv;
  if (old) s.credit = Math.max(0, TIERS[s.tier].need - bought(s)); // eski uçak yeni sıraya denk gelsin
  return s;
}

/* ---------- tarayıcı ---------- */
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
export const load = () => clean(get(KEY)) || clean(get(OLD));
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
  if (file.size > 2e5) return null;
  try { const j = JSON.parse(await file.text()); return j && j.app === APP ? clean(j) : null; } catch (e) { return null; }
}

/* ---------- sıfırlama ---------- */
export const RESET = {
  best: { name: 'Rekorları sıfırla', text: 'Bölüm rekorların silinir. Uçakların, paran ve açık bölümlerin kalır.', run: (s) => ({ ...s, best: zeros() }) },
  plane: { name: 'Uçağı ve parayı sıfırla', text: 'Kâğıt uçağa dönersin, yükseltmeler ve para silinir. Açık bölümlerin ve rekorların kalır.', run: (s) => { const n = newSave(); return { ...s, money: 0, tier: 0, credit: 0, up: n.up, map: 0 }; } },
  all: { name: 'Her şeyi sıfırla', text: 'Oyuna en baştan başlarsın. Kayıt yerlerin ve ayarların kalır.', run: (s) => ({ ...newSave(), opt: s.opt }) },
};
