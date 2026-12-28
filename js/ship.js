// ship.js — uçağın kendisi: parça listesi, yerleştirme kuralları ve uçuş değerlerinin hesabı. Çizimden bağımsızdır.
// Parça: { k: anahtar, x, y, z: sol-alt-ön hücre, r: yön, c: boya sırası }. Burun -z yönündedir. İlk parça her zaman kokpittir (0,0,0).
import { def, LABS, PAINT } from './parts.js';

const { abs, max, min, sqrt, hypot } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const key = (x, y, z) => (x + 32) * 4096 + (y + 32) * 64 + (z + 32);
export const cells = (p) => { const [w, h, l] = def(p.k).size, o = []; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let k = 0; k < l; k++) o.push([p.x + i, p.y + j, p.z + k]); return o; };
export const center = (p) => { const [w, h, l] = def(p.k).size; return [p.x + (w - 1) / 2, p.y + (h - 1) / 2, p.z + (l - 1) / 2]; };
export function occupy(ship) { const m = new Map(); ship.forEach((p, i) => { for (const [x, y, z] of cells(p)) m.set(key(x, y, z), i); }); return m; }

/* Yerleştirme: '' uygunsa, değilse kısa açıklama */
export function why(ship, p, lab, occ = occupy(ship)) {
  const B = LABS[lab - 1], d = def(p.k); if (!d) return 'Bilinmeyen parça'; if (d.lvl > lab) return `Atölye ${d.lvl}. seviyede açılır`; let near = false;
  for (const [x, y, z] of cells(p)) {
    if (abs(x) > B.W || y < B.y[0] || y > B.y[1] || z < B.z[0] || z > B.z[1]) return 'Atölyeye sığmıyor'; if (x === 0 && y === 1 && z === 0) return 'Orası kedinin yeri'; if (occ.has(key(x, y, z))) return 'Burası dolu';
    near ||= occ.has(key(x + 1, y, z)) || occ.has(key(x - 1, y, z)) || occ.has(key(x, y + 1, z)) || occ.has(key(x, y - 1, z)) || occ.has(key(x, y, z + 1)) || occ.has(key(x, y, z - 1));
  }
  return near ? '' : 'Bir parçaya değmeli';
}
/* Kokpite bağlı olmayan parçaların sıraları */
export function loose(ship) {
  const occ = occupy(ship), seen = new Set([0]), q = [0];
  while (q.length) for (const [x, y, z] of cells(ship[q.pop()])) for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const i = occ.get(key(x + a, y + b, z + c)); if (i !== undefined && !seen.has(i)) { seen.add(i); q.push(i); } }
  return ship.map((_, i) => i).filter((i) => !seen.has(i));
}
export const mirrorOf = (p) => { const w = def(p.k).size[0]; return { ...p, x: -p.x - (w - 1) }; };
export const count = (ship) => { const n = {}; for (const p of ship) { const i = def(p.k).inv; n[i] = (n[i] || 0) + 1; } return n; };

/* ==================== uçuş değerleri ====================
   Hava direnci: önden bakınca görünen her sütunun ön ve arka parçası sayılır; sivri burun ve kuyruk direnci düşürür.
   Süzülme: açıklık / √direnç. Uzun ince kanat iyi süzülür. Stol hızı: √(ağırlık / kanat alanı).
   Denge: kaldırma merkezi ağırlık merkezinin biraz arkasında olmalı. */
export function analyze(ship, up = {}) {
  const n = ship.length, occ = occupy(ship), front = new Map(); let M = 0, buoy = 0, S = 0, wq = 0, skin = 0, T = 0, use = 0, cap = 0, cx = 0, cy = 0, cz = 0, lx = 0, lz = 0, tx = 0, inc = 0, box = 0, flag = 0, mag = 0, gyro = 0, wheel = 0, flt = 0, tips = 0, x0 = 9, x1 = -9, y0 = 0, z0 = 0, z1 = 0, R = 1, snd = 0, smoke = [], blocked = []; const boost = new Map();
  for (let i = 0; i < n; i++) {
    const p = ship[i], d = def(p.k), [x, y, z] = center(p); M += d.m; cx += d.m * x; cy += d.m * y; cz += d.m * z; if (d.buoy) buoy += d.buoy; R = max(R, hypot(x, y, z) + 0.8); y0 = min(y0, p.y); z0 = min(z0, p.z); z1 = max(z1, p.z + d.size[2] - 1);
    skin += (d.skin || 0) * d.size[2] * 0.03;
    if (d.inc) { if (p.k === 'x6') box++; else if (p.k === 'x7') flag++; else inc += d.inc; } if (d.mag) mag++; if (d.gyro) gyro++; if (d.wheel) wheel++; if (d.float) flt++; if (d.smoke) smoke.push(PAINT[p.c || 0] ?? 0xffffff);
    if (d.S) { const f = occ.get(key(p.x, p.y, p.z - 1)), b = f !== undefined && def(ship[f].k).solid ? 0.6 : 1, a = d.S * d.L * b; S += a; wq += a * d.q; lx += a * x; lz += a * (z - 0.25 * (d.size[2] - 1)); x0 = min(x0, x); x1 = max(x1, x); tips += d.tip; }
    if (d.T) { // pervanenin önü, jetin arkası açık olmalı
      const back = d.jet || p.r === 1, qz = back ? p.z + d.size[2] : p.z - 1, o = occ.has(key(p.x, p.y, qz)); if (o) blocked.push(i); const t = o ? 0 : d.T; T += t; use += o ? 0 : d.use; tx += t * x; if (t) snd = max(snd, d.snd);
    }
    if (d.cap) cap += d.cap; if (d.J) { const g = `${p.k}|${abs(x)}|${p.y}|${p.z}`; boost.set(g, [...(boost.get(g) || []), i]); }
    for (const [a, b, c] of cells(p)) { const q = a * 100 + b, e = front.get(q); if (!e) front.set(q, [c, i, c, i]); else { if (c < e[0]) { e[0] = c; e[1] = i; } if (c > e[2]) { e[2] = c; e[3] = i; } } }
  }
  cx /= M; cy /= M; cz /= M; if (S) { lx /= S; lz /= S; wq /= S; tx = T ? tx / T : 0; }
  let CdA = 0.12 + skin; for (const [, e] of front) { const a = ship[e[1]], b = ship[e[3]], A = def(a.k), Z = def(b.k); let f = A.f, r = Z.r; if (A.shape === 'kama') f = a.r === 0 || a.r === 2 ? 0.4 : 0.95; if (A.shape === 'burun') f = a.r === 1 ? 0.9 : A.f; if (Z.shape === 'kama') r = b.r === 1 || b.r === 3 ? 0.4 : 0.95; if (Z.shape === 'burun') r = b.r === 1 ? Z.r : 0.9; CdA += f * 0.62 + r * 0.2; }
  let fin = 0, ctl = 0, tail = 0; for (const p of ship) { const d = def(p.k), z = center(p)[2] - cz; if (d.fin) fin += d.fin * d.L * clamp(z, -4, 8); if (d.ctl) ctl += d.ctl * d.L * (0.6 + abs(z) * 0.35); if (d.S && z > 1.2) tail += d.S * d.L * 0.12 * z; }
  const W = max(M - buoy, M * 0.4), span = S ? x1 - x0 + 1 : 1, root = sqrt(M), fly = S > 0.5;
  const ld = fly ? 1.12 * Math.pow(span, 0.8) * wq * (1 + min(tips, 2) * 0.04) / sqrt(CdA) : 0.35;
  const vb = clamp((17.5 * sqrt(W)) / (Math.pow(CdA, 0.25) * sqrt(span)) * (1 + 0.32 * (wq - 1)), 9, 90), vs = fly ? 13.5 * sqrt(W / S) : 220;
  const sm = fly ? lz - cz : 0, sl = up.sling || 0, auth = clamp(0.62 + (ctl * 0.34 + tail * 0.3) / root, 0.62, 1.75);
  const over = max(0, sm - 1.35), under = max(0, 0.12 - sm), calm = 1 / (1 + gyro * 1.4);
  const wob = fly ? min(1.6, under * 0.85) * calm : 0, trim = fly ? -min(0.42, over * 0.13) / auth : 0, bias = fly ? clamp(((lx - cx) * -0.55 - (T ? (tx - cx) * 0.16 * min(1.5, T / M / 6) : 0)) / max(span * 0.16, 0.8), -1.2, 1.2) : 0, sway = fly ? clamp(0.62 - (fin * 0.55) / root, 0, 0.62) * calm : 0;
  const groups = [...boost.values()].map((g) => ({ i: g, a: g.reduce((s, i) => s + def(ship[i].k).J, 0) / M })).sort((a, b) => b.i.length - a.i.length || a.a - b.a);
  return {
    n, M, W, S, CdA, span, ld: min(ld, 26), vb, vs, sm, trim, wob, bias, sway, turn: 0.72 + 0.42 * auth, auth, com: [cx, cy, cz], col: S ? [lx, cy, lz] : null, y0, z0, z1, R, snd, blocked,
    T, thrust: T / M, use, cap, fuel: use ? cap / use : 0, boosts: groups, turbos: groups.length, mag, wheel, float: flt, gyro, smoke,
    launchV: (25 + 2.7 * sl) * sqrt(34 / (34 + M)), income: (1 + 0.12 * (up.inc || 0)) * (1 + inc + min(box, 5) * 0.1 + min(flag, 4) * 0.03),
  };
}
/* Atölyedeki uyarılar; ilki en önemlisi */
export function advice(st, ship) {
  const a = []; if (st.S < 0.5) a.push(['bad', 'Kanat yok, taş gibi düşer']);
  else { if (st.wob > 0.35) a.push(['bad', 'Kuyruğu ağır: burna ağırlık koy ya da kanadı geriye al']); if (st.trim < -0.12) a.push(['bad', 'Burnu ağır: kanadı öne al ya da kuyruğa ağırlık koy']); if (abs(st.bias) > 0.12) a.push(['bad', (st.bias > 0 ? 'Sağa' : 'Sola') + ' çekiyor: iki yanı eşitle']); if (st.vs > st.launchV * 0.8) a.push(['bad', 'Çok ağır: kanat ekle, hafiflet ya da sapanı güçlendir']); }
  if (st.blocked.length) a.push(['bad', def(ship[st.blocked[0]].k).jet || ship[st.blocked[0]].r === 1 ? 'Motorun arkası kapalı, çalışmaz' : 'Pervanenin önü kapalı, dönmez']); if (st.T && !st.cap) a.push(['bad', 'Motor var, yakıt yok']);
  if (st.S >= 0.5) { if (st.sway > 0.3) a.push(['warn', 'Dikey kuyruk ekle, yoksa savrulur']); if (st.wob > 0.05 && st.wob <= 0.35) a.push(['warn', 'Biraz kuyruk ağır, sallanır']); if (st.cap && !st.T) a.push(['warn', 'Yakıt var, motor yok']); if (st.CdA > 2.4 + st.n * 0.09) a.push(['warn', 'Rüzgârı çok tutuyor: öne burun tak']); }
  if (!a.length) a.push(['ok', 'Uçmaya hazır']); return a;
}

/* Kayıttan ya da dosyadan gelen tasarımı temizler */
export function cleanShip(list, lab) {
  const cock = Array.isArray(list) && list[0] && def(String(list[0].k))?.cat === 'kokpit' ? String(list[0].k) : 'c1', out = [{ k: cock, x: 0, y: 0, z: 0, r: 0, c: pc(list?.[0]?.c) }]; if (!Array.isArray(list)) return out; const occ = occupy(out); let left = list.slice(1, 160), hit = true;
  while (hit) { hit = false; left = left.filter((q) => { const k = String(q?.k), d = def(k); if (!d || d.cat === 'kokpit') return false; const p = { k, x: q.x | 0, y: q.y | 0, z: q.z | 0, r: clamp(q.r | 0, 0, d.rot - 1), c: pc(q.c) }; if (out.length >= LABS[lab - 1].max || why(out, p, lab, occ)) return true; out.push(p); for (const [x, y, z] of cells(p)) occ.set(key(x, y, z), out.length - 1); hit = true; return false; }); }
  return out;
}
const pc = (c) => clamp(c | 0, 0, PAINT.length - 1);
/* kısa yazım: "kar.kup 0 0 1 r c; …" ("*" iki yana birden koyar) */
export function parse(txt) { const o = []; for (const s of txt.trim().split(/\s*;\s*/)) { if (!s) continue; const two = s[0] === '*', [k, x, y, z, r = 0, c = 0] = s.replace('*', '').trim().split(/\s+/).map((v, i) => (i ? +v : v)), p = { k, x, y, z, r, c }; o.push(p); if (two && x) o.push(mirrorOf(p)); } return o; }
