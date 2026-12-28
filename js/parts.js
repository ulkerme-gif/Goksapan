// parts.js — oyunun bütün parçaları ve atölye seviyeleri. Çizimden bağımsızdır; dengeyi değiştirmek için burayı düzenle.
// Birimler: m ağırlık, hp dayanıklılık, cost fiyat, lvl açıldığı atölye seviyesi

/* Atölye seviyeleri. W: yarı genişlik, y: [alt, üst], z: [burun, kuyruk] hücre sınırı, max: parça sınırı */
export const LABS = [
  { name: 'Garaj', cost: 0, W: 3, y: [-1, 2], z: [-3, 4], max: 26, tag: 'Karton, bant ve cesaret.' },
  { name: 'Marangozhane', cost: 240, W: 4, y: [-1, 2], z: [-4, 5], max: 36, tag: 'Ahşap gövde, bez kanat ve ilk pervane.' },
  { name: 'Motorhane', cost: 1500, W: 4, y: [-1, 3], z: [-5, 6], max: 48, tag: 'Gerçek motor, yakıt tankı, havai fişek.' },
  { name: 'Metal Atölyesi', cost: 6000, W: 5, y: [-2, 3], z: [-5, 7], max: 62, tag: 'Alüminyum gövde ve yıldız motor.' },
  { name: 'Jet Tesisi', cost: 24000, W: 5, y: [-2, 3], z: [-6, 8], max: 78, tag: 'Pervaneye veda. Jet çağı başladı.' },
  { name: 'Karbon Laboratuvarı', cost: 85000, W: 6, y: [-2, 4], z: [-7, 9], max: 96, tag: 'Tüy kadar hafif, taş kadar sağlam.' },
  { name: 'Roket Üssü', cost: 260000, W: 7, y: [-2, 4], z: [-8, 10], max: 116, tag: 'Titanyum ve roket motoru.' },
  { name: 'Uzay Merkezi', cost: 750000, W: 7, y: [-3, 5], z: [-9, 11], max: 140, tag: 'İyon motoru, enerji kanadı, altın blok.' },
];

/* Gövde malzemeleri. Bir malzemeden alınan blok her biçimde kullanılır. skin: yüzey sürtünmesi */
export const BODY = {
  kar: { name: 'Karton', lvl: 1, m: 0.5, hp: 10, cost: 6, skin: 1.25 },
  ahs: { name: 'Ahşap', lvl: 2, m: 0.8, hp: 26, cost: 24, skin: 1.1 },
  pls: { name: 'Plastik', lvl: 3, m: 0.55, hp: 22, cost: 80, skin: 0.95 },
  alu: { name: 'Alüminyum', lvl: 4, m: 1.0, hp: 60, cost: 260, skin: 0.9 },
  cel: { name: 'Çelik', lvl: 5, m: 2.6, hp: 170, cost: 600, skin: 0.95 },
  krb: { name: 'Karbon', lvl: 6, m: 0.6, hp: 95, cost: 1900, skin: 0.72 },
  tit: { name: 'Titanyum', lvl: 7, m: 1.3, hp: 250, cost: 7000, skin: 0.8 },
  alt: { name: 'Altın', lvl: 8, m: 3, hp: 130, cost: 45000, skin: 0.8, inc: 0.02 },
};
/* f: önden, r: arkadan hava direnci (0 kusursuz … 1 düz duvar), k: ağırlık çarpanı, rot: çevirme sayısı */
export const SHAPE = {
  kup: { name: 'Küp', k: 1, f: 1, r: 1, rot: 1 },
  kama: { name: 'Kama', k: 0.6, f: 0.45, r: 0.5, rot: 4 },
  burun: { name: 'Burun', k: 0.6, f: 0.2, r: 0.15, rot: 2 },
  kiris: { name: 'Kiriş', k: 0.35, f: 0.22, r: 0.22, rot: 3 },
};
/* Kanat malzemeleri. L: kaldırma çarpanı, q: süzülme kalitesi */
export const WING = {
  kag: { name: 'Kâğıt', lvl: 1, m: 0.16, hp: 5, cost: 8, L: 1, q: 1 },
  bez: { name: 'Bez', lvl: 2, m: 0.35, hp: 14, cost: 42, L: 1.3, q: 1.16 },
  met: { name: 'Metal', lvl: 4, m: 0.8, hp: 50, cost: 460, L: 1.7, q: 1.36 },
  kfb: { name: 'Karbon', lvl: 6, m: 0.5, hp: 80, cost: 3600, L: 2.1, q: 1.66 },
  enj: { name: 'Enerji', lvl: 8, m: 0.35, hp: 110, cost: 32000, L: 2.7, q: 2.05 },
};
/* S: alan, ctl: kumanda, fin: dikey yüzey. size: [genişlik, yükseklik, uzunluk] hücre */
export const WSHAPE = {
  panel: { name: 'Kanat', S: 2, k: 1, size: [1, 1, 2], rot: 1 },
  uc: { name: 'Kanat ucu', short: 'Uç', S: 1.4, k: 0.7, size: [1, 1, 2], rot: 1, tip: 1 },
  flap: { name: 'Kanatçık', S: 0.9, k: 0.6, size: [1, 1, 1], rot: 1, ctl: 1 },
  dik: { name: 'Dikey kuyruk', short: 'Dikey', S: 0, k: 0.9, size: [1, 2, 2], rot: 2, fin: 2 },
};
/* Tekil parçalar */
export const ITEM = {
  e1: { cat: 'motor', name: 'Lastik pervane', lvl: 2, T: 28, m: 0.9, use: 0.7, hp: 14, cost: 130, f: 0.5, r: 0.8, prop: 1.35, snd: 1, rot: 2, info: 'Küçük ama dönüyor.' },
  e2: { cat: 'motor', name: 'Pistonlu motor', lvl: 3, T: 84, m: 2.4, use: 1.2, hp: 40, cost: 800, f: 0.55, r: 0.8, prop: 1.75, snd: 2, rot: 2, info: 'Dört silindir, bol gürültü.' },
  e3: { cat: 'motor', name: 'Yıldız motor', lvl: 4, T: 175, m: 5, use: 1.7, hp: 75, cost: 3600, f: 0.6, r: 0.8, prop: 2.2, snd: 2, rot: 2, info: 'On iki silindirlik dev pervane.' },
  e4: { cat: 'motor', name: 'Jet motoru', lvl: 5, T: 250, m: 6, use: 2.1, hp: 90, cost: 12000, f: 0.4, r: 0.3, jet: 1, snd: 3, size: [1, 1, 2], info: 'Arkası boş olmalı.' },
  e5: { cat: 'motor', name: 'Turbofan', lvl: 6, T: 390, m: 8, use: 2.4, hp: 110, cost: 45000, f: 0.42, r: 0.3, jet: 1, snd: 3, size: [1, 1, 2], info: 'Güçlü ve tutumlu.' },
  e6: { cat: 'motor', name: 'Roket motoru', lvl: 7, T: 740, m: 10, use: 5.4, hp: 190, cost: 140000, f: 0.5, r: 0.3, jet: 1, snd: 4, size: [1, 1, 2], info: 'Çok hızlı, çok susamış.' },
  e7: { cat: 'motor', name: 'İyon motoru', lvl: 8, T: 820, m: 5, use: 2.4, hp: 160, cost: 360000, f: 0.35, r: 0.25, jet: 1, snd: 4, size: [1, 1, 2], info: 'Mavi alev, az yakıt.' },
  t1: { cat: 'yakit', name: 'Bidon', lvl: 2, cap: 6, m: 0.5, hp: 14, cost: 60, f: 0.9, r: 0.9, info: 'Birkaç saniyelik yakıt.' },
  t2: { cat: 'yakit', name: 'Yakıt tankı', lvl: 3, cap: 16, m: 1.3, hp: 36, cost: 480, f: 0.45, r: 0.45, info: 'Orta boy depo.' },
  t3: { cat: 'yakit', name: 'Uzun tank', lvl: 5, cap: 56, m: 3.6, hp: 80, cost: 5500, f: 0.3, r: 0.3, size: [1, 1, 2], info: 'İki hücre, bol yakıt.' },
  t4: { cat: 'yakit', name: 'Buzlu tank', lvl: 7, cap: 170, m: 5, hp: 150, cost: 46000, f: 0.28, r: 0.28, size: [1, 1, 2], info: 'Soğutulmuş roket yakıtı.' },
  b1: { cat: 'roket', name: 'Havai fişek', lvl: 3, J: 190, m: 0.5, hp: 12, cost: 420, f: 0.25, r: 0.4, info: 'TURBO düğmesiyle ateşlenir, sonra düşer.' },
  b2: { cat: 'roket', name: 'İtki roketi', lvl: 5, J: 1000, m: 2, hp: 60, cost: 10000, f: 0.22, r: 0.4, size: [1, 1, 2], info: 'Sağlı sollu tak, birlikte ateşlensin.' },
  b3: { cat: 'roket', name: 'Dev roket', lvl: 7, J: 3300, m: 4, hp: 120, cost: 75000, f: 0.25, r: 0.4, size: [1, 1, 3], info: 'Üç hücre boyunda katı yakıt.' },
  c1: { cat: 'kokpit', name: 'Tabure', lvl: 1, m: 1, hp: 14, cost: 0, f: 0.85, r: 0.8, info: 'Emniyet kemeri yok.' },
  c2: { cat: 'kokpit', name: 'Açık kokpit', lvl: 3, m: 1.4, hp: 45, cost: 1100, f: 0.5, r: 0.5, info: 'Camı var, tavanı yok.' },
  c3: { cat: 'kokpit', name: 'Cam kokpit', lvl: 5, m: 1.8, hp: 110, cost: 13000, f: 0.28, r: 0.3, info: 'Rüzgârı keser.' },
  c4: { cat: 'kokpit', name: 'Uzay kapsülü', lvl: 7, m: 2.2, hp: 260, cost: 130000, f: 0.2, r: 0.25, info: 'En sağlam kedi kutusu.' },
  x1: { cat: 'ek', name: 'Tekerlek', lvl: 2, m: 0.4, hp: 24, cost: 90, f: 0.35, r: 0.35, wheel: 1, info: 'Yere inince kayarak devam eder.' },
  x2: { cat: 'ek', name: 'Balon', lvl: 2, m: 0.1, hp: 6, cost: 170, f: 0.7, r: 0.5, buoy: 2.4, size: [1, 2, 1], info: 'Uçağı hafifletir, rüzgârı tutar.' },
  x3: { cat: 'ek', name: 'Mıknatıs', lvl: 3, m: 0.7, hp: 30, cost: 1000, f: 0.5, r: 0.5, mag: 1, info: 'Altınları uzaktan çeker.' },
  x4: { cat: 'ek', name: 'Şamandıra', lvl: 3, m: 0.8, hp: 30, cost: 600, f: 0.25, r: 0.3, float: 1, size: [1, 1, 2], info: 'Suda seker, batmaz.' },
  x5: { cat: 'ek', name: 'Jiroskop', lvl: 4, m: 1.1, hp: 40, cost: 3000, f: 0.7, r: 0.7, gyro: 1, info: 'Dengesiz uçağı sakinleştirir.' },
  x6: { cat: 'ek', name: 'Altın kasası', lvl: 4, m: 2, hp: 60, cost: 7000, f: 0.9, r: 0.9, inc: 0.1, info: 'Kazanç +%10 (en çok 5 tane sayılır).' },
  x7: { cat: 'ek', name: 'Bayrak', lvl: 1, m: 0.1, hp: 5, cost: 30, f: 0.05, r: 0.05, inc: 0.03, size: [1, 2, 1], info: 'Seyirci sever: kazanç +%3 (en çok 4).' },
  x8: { cat: 'ek', name: 'Duman tüpü', lvl: 5, m: 0.4, hp: 20, cost: 2500, f: 0.3, r: 0.3, smoke: 1, info: 'Boyadığın renkte iz bırakır.' },
};

export const CATS = [['govde', 'Gövde'], ['kanat', 'Kanat'], ['motor', 'Motor'], ['yakit', 'Yakıt'], ['roket', 'Roket'], ['kokpit', 'Kokpit'], ['ek', 'Ek']];
/* boya kutusu; null = malzemenin kendi rengi */
export const PAINT = [null, 0xf0432e, 0xff8a1e, 0xffc02e, 0x37b24d, 0x18b7b0, 0x1f7dff, 0x6b45d9, 0xff6fb1, 0xf7f8fa, 0x23262e];

/* Parça anahtarı: "kar.kup", "bez.panel" ya da "e1". Depo anahtarı: malzeme ("kar", "bez") ya da "e1" */
const memo = {};
export function def(k) {
  if (memo[k]) return memo[k]; const [a, s] = k.split('.'); let d;
  if (s && BODY[a]) { const b = BODY[a], h = SHAPE[s]; if (!h) return null; d = { cat: 'govde', inv: a, shape: s, name: b.name + ' ' + h.name.toLocaleLowerCase('tr'), lvl: b.lvl, m: b.m * h.k, hp: b.hp * (s === 'kiris' ? 0.7 : 1), cost: b.cost, f: h.f, r: h.r, rot: h.rot, skin: b.skin, inc: s === 'kup' ? b.inc : 0, size: [1, 1, 1], solid: s !== 'kiris' }; }
  else if (s && WING[a]) { const b = WING[a], h = WSHAPE[s]; if (!h) return null; d = { cat: 'kanat', inv: a, shape: s, name: b.name + ' ' + h.name.toLocaleLowerCase('tr'), lvl: b.lvl, m: b.m * h.k, hp: b.hp, cost: b.cost, f: 0.05, r: 0.05, rot: h.rot, L: b.L, q: b.q, S: h.S, ctl: h.ctl || 0, tip: h.tip || 0, fin: h.fin || 0, size: h.size, skin: 0.35, wing: 1 }; }
  else if (ITEM[a] && !s) { const b = ITEM[a]; d = { ...b, inv: a, size: b.size || [1, 1, 1], rot: b.rot || 1, skin: 0.9, solid: !b.buoy && a !== 'x7' }; }
  else return null;
  return (memo[k] = d);
}
export const priceOf = (inv) => (BODY[inv] || WING[inv] || ITEM[inv]).cost;
export const lvlOf = (inv) => (BODY[inv] || WING[inv] || ITEM[inv]).lvl;
export const nameOf = (inv) => (BODY[inv] || WING[inv] || ITEM[inv]).name;
export const isInv = (inv) => !!(BODY[inv] || WING[inv] || ITEM[inv]);
