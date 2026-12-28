// tycoon.js — para kazandıran tesisler ve görevler (yalnız sayılar ve kurallar; binaların modeli base.js içinde)
import { LABS, def } from './parts.js';
import { STAGES } from './flight.js';

/* rate: 1. seviyede saniyelik kazanç */
export const FAC = [
  { id: 'limon', name: 'Limonata Tezgâhı', lvl: 1, base: 60, rate: 0.3, tag: 'Uçuş izleyen susar.' },
  { id: 'teras', name: 'Seyir Terası', lvl: 2, base: 650, rate: 1.3, tag: 'Biletli manzara.' },
  { id: 'muze', name: 'Uçak Müzesi', lvl: 3, base: 4500, rate: 5, tag: 'Kırılan parçaların da bir değeri var.' },
  { id: 'okul', name: 'Uçuş Okulu', lvl: 4, base: 24000, rate: 18, tag: 'Yavru kediler pilot oluyor.' },
  { id: 'otel', name: 'Pilot Oteli', lvl: 5, base: 100000, rate: 60, tag: 'Her odadan pist görünür.' },
  { id: 'fabrika', name: 'Parça Fabrikası', lvl: 6, base: 420000, rate: 190, tag: 'Her seviye parçaları %1 ucuzlatır.' },
];
export const FMAX = 20;
const nice = (c) => { const e = Math.pow(10, Math.max(0, Math.floor(Math.log10(c)) - 1)) / 2; return Math.round(c / e) * e; };
export const facCost = (f, l) => nice(f.base * Math.pow(1.36, l));
/* her 5 seviyede kazanç bir kat daha artar */
export const facRate = (f, l) => (l ? f.rate * l * (1 + 0.5 * Math.floor(l / 5)) : 0);
export const rate = (fac) => FAC.reduce((s, f) => s + facRate(f, fac[f.id] || 0), 0);
export const discount = (fac) => 1 - 0.01 * (fac.fabrika || 0);
export const OFFLINE = 4 * 3600; // yokken en çok 4 saatlik, yarı hızda kazanç

/* Görevler sırayla gelir. ok(s: kayıt, st: uçak değerleri, r: son uçuş) */
const has = (s, f) => s.ship.some((p) => f(def(p.k), p)), nOf = (s, f) => s.ship.filter((p) => f(def(p.k), p)).length;
export const GOALS = [
  { t: 'Atölyede gövdenin yanlarına en az 4 kanat tak', pay: 30, ok: (s) => nOf(s, (d) => d.S) >= 4 },
  { t: 'Üstüne dikey kuyruk tak, savrulma bitsin', pay: 30, ok: (s) => has(s, (d) => d.fin) },
  { t: 'Bir uçuşta 150 m git', pay: 50, ok: (s, st, r) => r && r.d >= 150 },
  { t: 'Limonata Tezgâhı kur', pay: 60, ok: (s) => (s.fac.limon || 0) > 0 },
  { t: 'Sapanı 3. seviyeye çıkar', pay: 80, ok: (s) => s.up.sling >= 2 },
  { t: 'Atölyeyi Marangozhane yap', pay: 150, ok: (s) => s.lab >= 2 },
  { t: 'Uçağa pervane ve bidon tak', pay: 200, ok: (s, st) => st.T > 0 && st.cap > 0 },
  { t: 'Yeşil Vadi’yi bitir', pay: 300, ok: (s) => s.done[0] },
  { t: 'Bir uçuşta 25 altın topla', pay: 350, ok: (s, st, r) => r && r.n >= 25 },
  { t: 'Atölyeyi Motorhane yap', pay: 500, ok: (s) => s.lab >= 3 },
  { t: 'Uçakta bir roket ateşle', pay: 500, ok: (s, st, r) => r && r.fired > 0 },
  { t: 'Kemerin ya da köprünün altından geç', pay: 900, ok: (s, st, r) => r && r.arch > 0 },
  { t: 'Turkuaz Adalar’ı bitir', pay: 1200, ok: (s) => s.done[1] },
  { t: 'En çok 16 parçayla 1.500 m uç', pay: 1800, ok: (s, st, r) => r && r.parts <= 16 && r.d >= 1500 },
  { t: 'Metal Atölyesi kur', pay: 2500, ok: (s) => s.lab >= 4 },
  { t: 'Bir kanadı koptuktan sonra 300 m daha uç', pay: 4000, ok: (s, st, r) => r && r.limp >= 300 },
  { t: 'Kızıl Kanyon’u bitir', pay: 7000, ok: (s) => s.done[3] },
  { t: 'Jet Tesisi kur', pay: 10000, ok: (s) => s.lab >= 5 },
  { t: 'Saatte 500 km hıza ulaş', pay: 15000, ok: (s, st, r) => r && r.vmax >= 500 / 3.6 },
  { t: 'Buzul Geçidi’ni bitir', pay: 25000, ok: (s) => s.done[5] },
  { t: 'Karbon Laboratuvarı kur', pay: 35000, ok: (s) => s.lab >= 6 },
  { t: 'Bir uçuşta üç roket kademesi ateşle', pay: 50000, ok: (s, st, r) => r && r.fired >= 3 },
  { t: 'Tokyo’yu bitir', pay: 80000, ok: (s) => s.done[7] },
  { t: 'Roket Üssü kur', pay: 120000, ok: (s) => s.lab >= 7 },
  { t: 'Uzay Merkezi kur', pay: 300000, ok: (s) => s.lab >= 8 },
  { t: 'Neon Şehir’i bitir', pay: 1000000, ok: (s) => s.done[STAGES.length - 1] },
];
void LABS;
