// flight.js — oyunun sayıları ve uçuş fiziği. Çizimden bağımsızdır; dengeyi değiştirmek için burayı düzenle.
export const G = 9.81;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* Evrim basamakları. need: bu uçağa geçmek için satın alınmış toplam yükseltme sayısı */
export const TIERS = [
  { name: 'Kâğıt Uçak', need: 0, tag: 'Defterden kopardın, katladın, hazır.' },
  { name: 'Karton Planör', need: 5, tag: 'Kargo kutusu, bant ve cesaret.' },
  { name: 'Balsa Planör', need: 12, tag: 'Lastik motorlu ilk pervanen. Motor ve yakıt açıldı!' },
  { name: 'Çift Kanatlı', need: 21, tag: 'Gerçek bir motor, iki kat kanat. Turbo açıldı!' },
  { name: 'Gümüş Avcı', need: 32, tag: 'Parlatılmış alüminyum, on iki silindir.' },
  { name: 'Hava Yarışçısı', need: 44, tag: 'Karbon gövde, ters dönen çift pervane.' },
  { name: 'İş Jeti', need: 55, tag: 'Pervaneye veda. İki turbofan.' },
  { name: 'Savaş Jeti', need: 66, tag: 'Art yakıcı yandı. Kulaklarını tut.' },
  { name: 'Hayalet', need: 77, tag: 'Radarda yok, rekor tablosunda var.' },
  { name: 'Uzay Uçağı', need: 88, tag: 'Gökyüzü artık sınır değil.' },
];

/* Yükseltmeler. from: kartın açıldığı evrim basamağı */
export const UPG = [
  { id: 'sling', name: 'Sapan', from: 0, base: 20, k: 1.325, max: 30 },
  { id: 'wing', name: 'Kanat', from: 0, base: 22, k: 1.325, max: 30 },
  { id: 'income', name: 'Gelir', from: 0, base: 28, k: 1.335, max: 30 },
  { id: 'engine', name: 'Motor', from: 2, base: 150, k: 1.325, max: 30 },
  { id: 'fuel', name: 'Yakıt', from: 2, base: 140, k: 1.325, max: 30 },
  { id: 'turbo', name: 'Turbo', from: 3, base: 500, k: 1.42, max: 20 },
];

export const newSave = () => ({
  v: 1, money: 0, tier: 0, map: 0, open: 0,
  up: { sling: 0, wing: 0, income: 0, engine: 0, fuel: 0, turbo: 0 },
  best: [0, 0, 0, 0, 0], done: [0, 0, 0, 0, 0], flights: 0,
  opt: { q: 'auto', snd: true, inv: false },
});
export const bought = (s) => UPG.reduce((n, u) => n + s.up[u.id], 0);
export const cost = (id, lvl) => { const u = UPG.find((q) => q.id === id); const c = u.base * Math.pow(u.k, lvl) * (1 + lvl * lvl * 0.01); return c < 100 ? Math.round(c) : c < 1000 ? Math.round(c / 5) * 5 : Math.round(c / 50) * 50; };

/* Kayıttan uçuş değerlerini üretir */
export function stats(s, add) {
  const u = add ? { ...s.up, [add]: s.up[add] + 1 } : s.up, t = s.tier;
  const hasEng = t >= 2;
  return {
    launchV: 21 + 1.15 * u.sling + 4.6 * t,
    ld: 3.4 + 0.13 * u.wing + 0.18 * t,           // süzülme oranı
    vb: 13 + 4.2 * t,                              // en verimli hız
    thrust: hasEng ? 2.2 + 0.24 * u.engine + 1.15 * (t - 2) : 0,
    fuel: hasEng ? 3 + 0.7 * u.fuel + 0.6 * (t - 2) : 0,
    turbos: t >= 3 ? 1 + Math.floor(u.turbo / 4) : 0,
    turboV: 12 + 1.6 * u.turbo + 2 * t,
    income: 1 + 0.16 * u.income,
    turn: 1 + 0.03 * t,
  };
}

/* Uçuş durumu */
export const newFlight = (st) => ({
  x: 0, y: 0, d: 0, v: 0, pitch: 0, yaw: 0, roll: 0, vy: 0,
  fuel: st.fuel, turbos: st.turbos, turboT: 0, t: 0, lift: 0, eng: false, stall: 0,
});

/* Tek fizik adımı. inp: {x,y} -1..1; env: {ceil, half} */
export function step(f, st, inp, env, dt) {
  f.t += dt;
  const { vb, ld } = st;
  f.eng = f.t > 0.7 && f.fuel > 0 && st.thrust > 0;
  if (f.eng) f.fuel = Math.max(0, f.fuel - dt);
  if (f.turboT > 0) f.turboT -= dt;

  // sürükleme: düşük hızda indüklenmiş, yüksek hızda parazit direnç
  const r = f.v / vb;
  const drag = (env.drag || 1) * (G / ld) * 0.5 * (r * r * 0.62 + 1.38 / Math.max(r * r, 0.3)) + 0.00022 * f.v * f.v;
  let a = -G * Math.sin(f.pitch) - drag;
  if (f.eng) a += st.thrust;
  if (f.turboT > 0) a += st.turboV * 1.15;
  f.v = Math.max(4, f.v + a * dt);

  // burun: girdi hedef açıyı belirler, hız düşükse burun kendiliğinden düşer
  const grip = clamp((f.v - vb * 0.52) / (vb * 0.36), 0, 1);
  f.stall = 1 - grip;
  const neutral = f.eng || f.turboT > 0 ? 0.045 : -0.85 / ld;
  let pt = neutral + (inp.y > 0 ? inp.y * 0.62 : inp.y * 0.8);
  const over = clamp((f.y - env.ceil + 25) / 50, 0, 1); // tavan: ince hava
  pt = pt * (1 - over) + Math.min(pt, -0.12) * over;
  pt = pt * grip + -0.75 * (1 - grip);
  f.pitch += (pt - f.pitch) * (1 - Math.exp(-dt * 3.4 * st.turn));

  // yatay: hedef yön + kenarlarda merkeze iten rüzgâr
  let yt = inp.x * 0.72;
  const e = Math.abs(f.x) - env.half;
  if (e > 0) yt -= Math.sign(f.x) * clamp(e / 60, 0, 1) * 1.1;
  f.yaw += (yt - f.yaw) * (1 - Math.exp(-dt * 2.9 * st.turn));
  const rt = clamp((yt - f.yaw) * 1.6 + f.yaw * 0.75, -1.15, 1.15);
  f.roll += (rt - f.roll) * (1 - Math.exp(-dt * 6));

  const cp = Math.cos(f.pitch);
  f.lift += (0 - f.lift) * (1 - Math.exp(-dt * 1.6));     // termikten kalan yükselme
  f.vy = Math.sin(f.pitch) * f.v + f.lift - f.stall * 3;
  f.x += Math.sin(f.yaw) * cp * f.v * dt;
  f.d += Math.cos(f.yaw) * cp * f.v * dt;
  f.y += f.vy * dt;
  return f;
}
export const useTurbo = (f) => { if (f.turbos > 0 && f.turboT <= 0) { f.turbos--; f.turboT = 1.1; return true; } return false; };

/* Uçuş kazancı */
export const distPay = (d, mapIdx) => d * 0.15 * (1 + mapIdx * 1.15);
export const COIN = [2, 6, 13, 25, 45];
export const FINISH = [250, 1000, 4000, 12000, 50000];
export const LENGTH = [1400, 3000, 5000, 8000, 12000];
