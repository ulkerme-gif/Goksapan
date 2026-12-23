// flight.js — oyunun sayıları ve uçuş fiziği. Çizimden bağımsızdır; dengeyi değiştirmek için burayı düzenle.
export const G = 9.81;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* Evrim basamakları.
   need: bu uçağa geçmek için satın alınmış toplam yükseltme sayısı
   p:    uçağın gücü (fırlatma hızı, süzülme, itiş bundan hesaplanır)
   snd:  0 motorsuz, 1 küçük pervane, 2 pistonlu, 3 jet, 4 roket */
export const TIERS = [
  { name: 'Kâğıt Uçak', need: 0, p: 0, snd: 0, tag: 'Defterden kopardın, katladın, hazır.' },
  { name: 'Karton Planör', need: 5, p: 0.95, snd: 0, tag: 'Kargo kutusu, bant ve cesaret.' },
  { name: 'Balsa Planör', need: 12, p: 1.9, snd: 1, tag: 'Lastik motorlu ilk pervanen. Motor ve yakıt açıldı!' },
  { name: 'Öncü', need: 21, p: 2.4, snd: 1, tag: 'Bez, tel, çıta. Havacılık böyle başladı.' },
  { name: 'Çift Kanatlı', need: 30, p: 2.95, snd: 2, tag: 'Gerçek bir motor, iki kat kanat. Turbo açıldı!' },
  { name: 'Üç Kanatlı', need: 40, p: 3.4, snd: 2, tag: 'İki kanat yetmedi, bir tane daha ekledik.' },
  { name: 'Deniz Uçağı', need: 50, p: 3.85, snd: 2, tag: 'Gövdesi tekne, kalbi kuş.' },
  { name: 'Gümüş Avcı', need: 60, p: 4.35, snd: 2, tag: 'Parlatılmış alüminyum, on iki silindir.' },
  { name: 'Çift Gövde', need: 70, p: 4.8, snd: 2, tag: 'İki motor, iki kuyruk, tek kedi.' },
  { name: 'Hava Yarışçısı', need: 80, p: 5.3, snd: 2, tag: 'Karbon gövde, ters dönen çift pervane.' },
  { name: 'Gümüş Yolcu', need: 90, p: 5.75, snd: 2, tag: 'Yirmi bir koltuk, hepsi pencere kenarı.' },
  { name: 'İş Jeti', need: 100, p: 6.25, snd: 3, tag: 'Pervaneye veda. İki turbofan.' },
  { name: 'Akrobasi Jeti', need: 110, p: 6.75, snd: 3, tag: 'Dumanı renkli, dönüşü keskin.' },
  { name: 'Jumbo', need: 120, p: 7.2, snd: 3, tag: 'Dört motor, iki kat. Sapan bunu nasıl attı?' },
  { name: 'Savaş Jeti', need: 130, p: 7.75, snd: 3, tag: 'Art yakıcı yandı. Kulaklarını tut.' },
  { name: 'Değişken Kanat', need: 140, p: 8.25, snd: 3, tag: 'Hızlandıkça kanatlarını geriye katlar.' },
  { name: 'Süpersonik Yolcu', need: 150, p: 8.75, snd: 3, tag: 'Kahvaltı İstanbul, öğle yemeği New York.' },
  { name: 'Kara Ok', need: 160, p: 9.3, snd: 3, tag: 'Göğün sınırında, sesin üç katında.' },
  { name: 'Hayalet', need: 170, p: 9.8, snd: 3, tag: 'Radarda yok, rekor tablosunda var.' },
  { name: 'Uzay Uçağı', need: 180, p: 10.4, snd: 4, tag: 'Gökyüzü artık sınır değil.' },
  { name: 'Yıldız Avcısı', need: 190, p: 11.0, snd: 4, tag: 'Dört iyon motoru, bir galaksi.' },
  { name: 'Altın Anka', need: 200, p: 11.8, snd: 4, tag: 'Küllerinden doğdu. Son evrim.' },
];
export const T_ENGINE = 2, T_TURBO = 4;

/* Bölümler. len: uzunluk (m), H0: tepe yüksekliği, ceil: tavan, half: yarı genişlik, drag: hava direnci,
   coin: bir altının değeri, pay: metre başına para, finish: ilk bitirme ödülü, step: tabela aralığı, g: ortalama zemin (yalnız simülasyon) */
export const STAGES = [
  { id: 'vadi', len: 1500, H0: 34, ceil: 165, half: 170, drag: 1.0, coin: 2, pay: 0.14, finish: 220, step: 100, g: 9 },
  { id: 'ada', len: 3000, H0: 44, ceil: 185, half: 190, drag: 1.2, coin: 3, pay: 0.21, finish: 600, step: 250, g: 5 },
  { id: 'istanbul', len: 4500, H0: 62, ceil: 215, half: 165, drag: 1.45, coin: 5, pay: 0.3, finish: 1300, step: 250, g: 2 },
  { id: 'kanyon', len: 6000, H0: 66, ceil: 215, half: 150, drag: 1.7, coin: 7, pay: 0.44, finish: 2600, step: 500, g: 14 },
  { id: 'kahire', len: 7500, H0: 70, ceil: 225, half: 170, drag: 2.0, coin: 10, pay: 0.62, finish: 4800, step: 500, g: 6 },
  { id: 'buzul', len: 9000, H0: 78, ceil: 245, half: 170, drag: 2.3, coin: 14, pay: 0.86, finish: 8500, step: 500, g: 14 },
  { id: 'paris', len: 10500, H0: 74, ceil: 255, half: 165, drag: 2.7, coin: 19, pay: 1.1, finish: 15000, step: 500, g: 5 },
  { id: 'tokyo', len: 12500, H0: 80, ceil: 265, half: 165, drag: 3.15, coin: 26, pay: 1.4, finish: 27000, step: 1000, g: 6 },
  { id: 'newyork', len: 14500, H0: 86, ceil: 285, half: 165, drag: 3.7, coin: 36, pay: 1.75, finish: 48000, step: 1000, g: 4 },
  { id: 'dubai', len: 17000, H0: 88, ceil: 300, half: 170, drag: 4.3, coin: 50, pay: 2.15, finish: 90000, step: 1000, g: 5 },
  { id: 'neon', len: 20000, H0: 84, ceil: 285, half: 170, drag: 5.0, coin: 70, pay: 2.7, finish: 250000, step: 1000, g: 6 },
];

/* Yükseltmeler. from: kartın açıldığı evrim basamağı, base: ilk fiyat, k: fiyatın büyüme hızı */
export const UPG = [
  { id: 'sling', name: 'Sapan', from: 0, base: 20, k: 1.22, max: 50 },
  { id: 'wing', name: 'Kanat', from: 0, base: 22, k: 1.22, max: 50 },
  { id: 'income', name: 'Gelir', from: 0, base: 28, k: 1.23, max: 50 },
  { id: 'engine', name: 'Motor', from: T_ENGINE, base: 150, k: 1.21, max: 50 },
  { id: 'fuel', name: 'Yakıt', from: T_ENGINE, base: 140, k: 1.21, max: 50 },
  { id: 'turbo', name: 'Turbo', from: T_TURBO, base: 500, k: 1.25, max: 32 },
];

/* credit: eski sürümden taşınan kayıtlarda evrim çubuğunu dengeleyen ek sayı */
export const bought = (s) => UPG.reduce((n, u) => n + s.up[u.id], s.credit || 0);
export const cost = (id, lvl) => {
  const u = UPG.find((q) => q.id === id), c = u.base * Math.pow(u.k, lvl) * (1 + Math.min(lvl, 20) ** 2 * 0.01);
  if (c < 100) return Math.round(c);
  const e = Math.pow(10, Math.floor(Math.log10(c)) - 1) / 2; return Math.round(c / e) * e;
};

/* Kayıttan uçuş değerlerini üretir */
export function stats(s, add) {
  const u = add ? { ...s.up, [add]: s.up[add] + 1 } : s.up, t = TIERS[s.tier].p;
  const hasEng = s.tier >= T_ENGINE;
  return {
    launchV: 21 + 1.15 * u.sling + 4.6 * t,
    ld: 3.4 + 0.13 * u.wing + 0.18 * t,           // süzülme oranı
    vb: 13 + 4.2 * t,                              // en verimli hız
    thrust: hasEng ? 2.2 + 0.24 * u.engine + 1.15 * (t - 1.9) : 0,
    fuel: hasEng ? 3 + 0.7 * u.fuel + 0.6 * (t - 1.9) : 0,
    turbos: s.tier >= T_TURBO ? 1 + Math.floor(u.turbo / 4) : 0,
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
export const distPay = (d, mapIdx) => d * STAGES[mapIdx].pay;
export const COIN = STAGES.map((m) => m.coin);
export const FINISH = STAGES.map((m) => m.finish);
export const LENGTH = STAGES.map((m) => m.len);
