// flight.js — oyunun sayıları ve uçuş fiziği. Çizimden bağımsızdır. Uçağın kendi değerleri ship.js içinde hesaplanır.
export const G = 9.81;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* Bölümler. len: uzunluk (m), H0: tepe yüksekliği, ceil: tavan, half: yarı genişlik, drag: hava direnci,
   coin: bir altının değeri, pay: metre başına para, finish: ilk bitirme ödülü, step: tabela aralığı, g: ortalama zemin (yalnız simülasyon) */
export const STAGES = [
  { id: 'vadi', len: 1500, H0: 34, ceil: 165, half: 170, drag: 1.0, coin: 2, pay: 0.14, finish: 220, step: 100, g: 9 },
  { id: 'ada', len: 3000, H0: 44, ceil: 185, half: 190, drag: 1.08, coin: 3, pay: 0.21, finish: 600, step: 250, g: 5 },
  { id: 'istanbul', len: 4500, H0: 62, ceil: 215, half: 165, drag: 1.16, coin: 5, pay: 0.3, finish: 1300, step: 250, g: 2 },
  { id: 'kanyon', len: 6000, H0: 66, ceil: 215, half: 150, drag: 1.25, coin: 7, pay: 0.44, finish: 2600, step: 500, g: 14 },
  { id: 'kahire', len: 7500, H0: 70, ceil: 225, half: 170, drag: 1.35, coin: 10, pay: 0.62, finish: 4800, step: 500, g: 6 },
  { id: 'buzul', len: 9000, H0: 78, ceil: 245, half: 170, drag: 1.46, coin: 14, pay: 0.86, finish: 8500, step: 500, g: 14 },
  { id: 'paris', len: 10500, H0: 74, ceil: 255, half: 165, drag: 1.58, coin: 19, pay: 1.1, finish: 15000, step: 500, g: 5 },
  { id: 'tokyo', len: 12500, H0: 80, ceil: 265, half: 165, drag: 1.72, coin: 26, pay: 1.4, finish: 27000, step: 1000, g: 6 },
  { id: 'newyork', len: 14500, H0: 86, ceil: 285, half: 165, drag: 1.88, coin: 36, pay: 1.75, finish: 48000, step: 1000, g: 4 },
  { id: 'dubai', len: 17000, H0: 88, ceil: 300, half: 170, drag: 2.06, coin: 50, pay: 2.15, finish: 90000, step: 1000, g: 5 },
  { id: 'neon', len: 20000, H0: 84, ceil: 285, half: 170, drag: 2.3, coin: 70, pay: 2.7, finish: 250000, step: 1000, g: 6 },
];

/* Yükseltmeler: her seviyede fiyat k katına çıkar */
export const UPG = {
  sling: { name: 'Sapan', base: 25, k: 1.235, max: 40 },
  inc: { name: 'Gelir', base: 40, k: 1.27, max: 40 },
};
const round = (c) => { if (c < 100) return Math.round(c); const e = Math.pow(10, Math.floor(Math.log10(c)) - 1) / 2; return Math.round(c / e) * e; };
export const cost = (id, lvl) => round(UPG[id].base * Math.pow(UPG[id].k, lvl));

/* Uçuş durumu. cap: takılı tankların toplamı, yakıt aynı birimde tutulur */
export const newFlight = (st) => ({
  x: 0, y: 0, d: 0, v: 0, pitch: 0, yaw: 0, roll: 0, vy: 0,
  fuel: st.cap, turboT: 0, turboA: 0, t: 0, lift: 0, eng: false, stall: 0, wp: 0,
});

/* Tek fizik adımı. st: ship.js analyze() sonucu, inp: {x,y} -1..1, env: {ceil, half, drag} */
export function step(f, st, inp, env, dt) {
  f.t += dt;
  const { vb, ld, vs } = st;
  f.eng = f.t > 0.7 && f.fuel > 0 && st.thrust > 0;
  if (f.eng) f.fuel = Math.max(0, f.fuel - st.use * dt);
  if (f.turboT > 0) f.turboT -= dt;

  // sürükleme: düşük hızda kanadın taşıma direnci, yüksek hızda gövdenin rüzgâr direnci
  const r = f.v / vb;
  const drag = (env.drag || 1) * (G / ld) * 0.5 * (r * r * 0.62 + 1.38 / Math.max(r * r, 0.3)) + 0.00022 * f.v * f.v;
  let a = -G * Math.sin(f.pitch) - drag;
  if (f.eng) a += st.thrust;
  if (f.turboT > 0) a += f.turboA;
  f.v = Math.max(4, f.v + a * dt);

  // burun: girdi hedef açıyı belirler; hız stola yaklaşınca burun kendiliğinden düşer
  const grip = clamp((f.v - vs) / (vs * 0.65), 0, 1);
  f.stall = 1 - grip;
  const neutral = f.eng || f.turboT > 0 ? 0.045 : -0.85 / Math.max(ld, 2.5);
  let pt = neutral + (inp.y > 0 ? inp.y * 0.62 : inp.y * 0.8) + st.trim; // burnu ağır uçak hep aşağı bakar
  if (st.wob > 0) { // kuyruğu ağır uçak kendi kendine kalkar, sallanır
    f.wp += dt * (2.2 + st.wob); pt += st.wob * (0.16 + 0.5 * Math.sin(f.wp) + 0.22 * Math.sin(f.wp * 2.3 + 1));
  }
  const over = clamp((f.y - env.ceil + 25) / 50, 0, 1); // tavan: ince hava
  pt = pt * (1 - over) + Math.min(pt, -0.12) * over;
  pt = pt * grip + -0.75 * (1 - grip);
  f.pitch += (pt - f.pitch) * (1 - Math.exp(-dt * 3.2 * st.turn));

  // yatay: hedef yön, eşit olmayan kanatların çekmesi, kuyruksuz savrulma ve kenarlarda merkeze iten rüzgâr
  let yt = inp.x * 0.72 + st.bias * 0.75 * (0.35 + 0.65 * grip) + st.sway * 0.42 * Math.sin(f.t * 1.9) * grip;
  const e = Math.abs(f.x) - env.half;
  if (e > 0) yt -= Math.sign(f.x) * clamp(e / 60, 0, 1) * 1.1;
  f.yaw += (yt - f.yaw) * (1 - Math.exp(-dt * 2.7 * st.turn));
  const rt = clamp((yt - f.yaw) * 1.6 + f.yaw * 0.75 + st.bias * 0.5, -1.25, 1.25);
  f.roll += (rt - f.roll) * (1 - Math.exp(-dt * 6));

  const cp = Math.cos(f.pitch);
  f.lift += (0 - f.lift) * (1 - Math.exp(-dt * 1.6));     // termikten kalan yükselme
  f.vy = Math.sin(f.pitch) * f.v + f.lift - f.stall * 3;
  f.x += Math.sin(f.yaw) * cp * f.v * dt;
  f.d += Math.cos(f.yaw) * cp * f.v * dt;
  f.y += f.vy * dt;
  return f;
}
/* Kademeyi ateşler: a toplam hız kazancı (m/s), 1,1 saniyeye yayılır */
export const fire = (f, a) => { f.turboT = 1.1; f.turboA = a / 1.1; };

/* Uçuş kazancı */
export const distPay = (d, mapIdx) => d * STAGES[mapIdx].pay;
export const COIN = STAGES.map((m) => m.coin);
export const FINISH = STAGES.map((m) => m.finish);
export const LENGTH = STAGES.map((m) => m.len);
