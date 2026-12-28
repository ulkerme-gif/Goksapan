// audio.js — tüm sesler WebAudio ile üretilir, ses dosyası yok
let C, out, wind, eng, noiseBuf, on = true;
const now = () => C.currentTime;
export function unlock() {
  if (C) { if (C.state !== 'running') C.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  C = new A(); out = C.createGain(); out.gain.value = on ? 0.7 : 0; const cp = C.createDynamicsCompressor(); out.connect(cp); cp.connect(C.destination);
  noiseBuf = C.createBuffer(1, C.sampleRate * 2, C.sampleRate); const d = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.6 + w * 0.4; d[i] = b * 1.4; }
  const n = C.createBufferSource(); n.buffer = noiseBuf; n.loop = true; const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 400; f.Q.value = 0.5; const g = C.createGain(); g.gain.value = 0; n.connect(f); f.connect(g); g.connect(out); n.start(); wind = { f, g };
  const o1 = C.createOscillator(), o2 = C.createOscillator(), n2 = C.createBufferSource(), nf = C.createBiquadFilter(), ng = C.createGain(), og = C.createGain(), lp = C.createBiquadFilter(), eg = C.createGain(); n2.buffer = noiseBuf; n2.loop = true; o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = 80; o2.frequency.value = 40; nf.type = 'lowpass'; nf.frequency.value = 900; lp.type = 'lowpass'; lp.frequency.value = 700; og.gain.value = 0.3; ng.gain.value = 0; eg.gain.value = 0;
  o1.connect(og); o2.connect(og); og.connect(lp); lp.connect(eg); n2.connect(nf); nf.connect(ng); ng.connect(eg); eg.connect(out); o1.start(); o2.start(); n2.start(); eng = { o1, o2, lp, og, ng, nf, eg };
}
export const setSound = (v) => { on = v; if (C) out.gain.setTargetAtTime(v ? 0.7 : 0, now(), 0.05); };
export const suspend = (v) => { if (C) v ? C.suspend() : C.resume(); };
const env = (g, a, v, d) => { const t = now(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
function tone(f, d, { type = 'sine', v = 0.2, to, a = 0.005, at = 0 } = {}) { if (!C) return; setTimeout(() => { const o = C.createOscillator(), g = C.createGain(); o.type = type; o.frequency.setValueAtTime(f, now()); if (to) o.frequency.exponentialRampToValueAtTime(to, now() + d); env(g, a, v, d); o.connect(g); g.connect(out); o.start(); o.stop(now() + d + a + 0.05); }, at * 1000); }
function hiss(d, { f = 800, to, q = 0.8, v = 0.3, type = 'bandpass', a = 0.01, at = 0 } = {}) { if (!C) return; setTimeout(() => { const n = C.createBufferSource(), b = C.createBiquadFilter(), g = C.createGain(); n.buffer = noiseBuf; n.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, now()); if (to) b.frequency.exponentialRampToValueAtTime(to, now() + d); env(g, a, v, d); n.connect(b); b.connect(g); g.connect(out); n.start(0, Math.random()); n.stop(now() + d + a + 0.05); }, at * 1000); }
/* her kare: v hız, thr motor, tur turbo, tier uçak */
/* kind: 0 motorsuz, 1 küçük pervane, 2 pistonlu, 3 jet, 4 roket */
export function engine(v, thr, tur, kind, dt) {
  if (!C) return; const t = now(), k = 0.08; const fly = v > 0 ? 1 : 0; wind.g.gain.setTargetAtTime(fly * Math.min(0.34, 0.03 + v * 0.0032), t, k); wind.f.frequency.setTargetAtTime(260 + v * 9, t, k);
  const jet = kind >= 3, base = kind < 2 ? 130 : kind === 4 ? 58 : jet ? 90 : 78; const p = base * (0.75 + v * 0.004 + tur * 0.3); eng.o1.frequency.setTargetAtTime(p, t, k); eng.o2.frequency.setTargetAtTime(p * (jet ? 1.01 : 0.5), t, k); eng.og.gain.setTargetAtTime(jet ? 0.07 : 0.3, t, k); eng.ng.gain.setTargetAtTime(jet ? 0.9 : 0.12 + tur * 0.9, t, k); eng.nf.frequency.setTargetAtTime((jet ? 700 : 500) + v * 5 + tur * 1600, t, k); eng.lp.frequency.setTargetAtTime(420 + v * 5, t, k); eng.eg.gain.setTargetAtTime(Math.min(0.42, thr * (kind < 2 ? 0.09 : 0.15) + tur * 0.3), t, k);
}
let coinN = 0, coinT = 0; const SC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const sfx = {
  click: () => tone(520, 0.07, { type: 'triangle', v: 0.18, to: 760 }),
  no: () => { tone(190, 0.13, { type: 'square', v: 0.06 }); tone(150, 0.16, { type: 'square', v: 0.06, at: 0.09 }); },
  buy: () => { tone(520, 0.1, { type: 'triangle', v: 0.2 }); tone(780, 0.12, { type: 'triangle', v: 0.2, at: 0.06 }); tone(1040, 0.2, { type: 'triangle', v: 0.18, at: 0.12 }); hiss(0.12, { f: 3000, v: 0.05 }); },
  place: (c) => { const m = c === 'motor' || c === 'roket'; tone(m ? 170 : 300, 0.05, { type: 'triangle', v: 0.26, to: m ? 90 : 200 }); hiss(0.05, { f: m ? 1400 : 2600, q: 2, v: 0.16 }); tone(m ? 420 : 640, 0.06, { type: 'triangle', v: 0.1, at: 0.05 }); },
  remove: () => { tone(420, 0.09, { type: 'triangle', v: 0.16, to: 190 }); hiss(0.08, { f: 1800, to: 700, v: 0.1 }); },
  paint: () => { hiss(0.16, { f: 3600, to: 5200, q: 1.4, v: 0.14 }); },
  snap: () => { hiss(0.22, { f: 2200, to: 380, v: 0.5, type: 'lowpass' }); tone(210, 0.12, { type: 'square', v: 0.12, to: 70 }); for (let i = 0; i < 2; i++) hiss(0.05, { f: 1800 + Math.random() * 1500, q: 6, v: 0.2, at: 0.05 + i * 0.07 }); },
  scrape: () => hiss(0.09, { f: 1500 + Math.random() * 1200, q: 3, v: 0.16 }),
  coin: () => { const t = performance.now(); coinN = t - coinT < 900 ? Math.min(coinN + 1, SC.length - 1) : 0; coinT = t; const f = 880 * Math.pow(2, SC[coinN] / 12); tone(f, 0.09, { type: 'square', v: 0.045 }); tone(f * 1.5, 0.22, { type: 'sine', v: 0.11, at: 0.045 }); },
  creak: (p) => { tone(110 + p * 150, 0.07, { type: 'sawtooth', v: 0.035, to: 90 + p * 170 }); hiss(0.05, { f: 500 + p * 900, q: 6, v: 0.09 }); },
  launch: (q) => { hiss(0.75, { f: 350, to: 2600, v: 0.5, q: 0.7 }); tone(150, 0.32, { type: 'triangle', v: 0.4, to: 48 }); tone(320, 0.2, { type: 'sawtooth', v: 0.08, to: 90 }); if (q > 1.1) [0, 4, 7, 12].forEach((n, i) => tone(660 * 2 ** (n / 12), 0.22, { type: 'triangle', v: 0.13, at: 0.1 + i * 0.05 })); },
  ring: () => { hiss(0.5, { f: 600, to: 3800, v: 0.26 }); [0, 7, 12].forEach((n, i) => tone(523 * 2 ** (n / 12), 0.25, { type: 'triangle', v: 0.14, at: i * 0.045 })); },
  can: () => { tone(300, 0.12, { v: 0.25, to: 520 }); tone(420, 0.14, { v: 0.22, to: 700, at: 0.09 }); tone(620, 0.2, { v: 0.2, to: 940, at: 0.18 }); },
  turbo: () => { hiss(1.2, { f: 300, to: 1700, v: 0.5, type: 'lowpass', a: 0.03 }); tone(70, 0.9, { type: 'sawtooth', v: 0.16, to: 190 }); },
  crash: () => { hiss(0.9, { f: 1700, to: 130, v: 0.75, type: 'lowpass' }); tone(100, 0.4, { type: 'square', v: 0.18, to: 34 }); for (let i = 0; i < 5; i++) hiss(0.07, { f: 1200 + Math.random() * 2200, q: 5, v: 0.24, at: 0.1 + Math.random() * 0.6 }); },
  thud: () => { tone(120, 0.16, { type: 'sine', v: 0.4, to: 50 }); hiss(0.25, { f: 700, to: 200, v: 0.3, type: 'lowpass' }); },
  splash: () => { hiss(0.65, { f: 2400, to: 380, v: 0.42, q: 0.5 }); tone(260, 0.15, { v: 0.12, to: 110 }); },
  win: () => [0, 4, 7, 12, 7, 12, 16, 19].forEach((n, i) => { tone(523 * 2 ** (n / 12), i > 6 ? 0.8 : 0.22, { type: 'triangle', v: 0.2, at: i * 0.12 }); tone(261 * 2 ** (n / 12), 0.25, { type: 'square', v: 0.035, at: i * 0.12 }); }),
  evolve: () => { hiss(1.3, { f: 250, to: 6000, v: 0.3, q: 1.5, a: 0.9 }); for (let i = 0; i < 14; i++) tone(330 * 2 ** (i / 12), 0.12, { type: 'triangle', v: 0.09, at: i * 0.075 }); [0, 4, 7, 12, 16].forEach((n) => tone(523 * 2 ** (n / 12), 1.3, { type: 'triangle', v: 0.13, at: 1.15 })); hiss(0.9, { f: 5000, to: 900, v: 0.25, at: 1.12 }); },
  count: () => tone(1250, 0.03, { type: 'square', v: 0.028 }),
  record: () => [0, 5, 9, 12].forEach((n, i) => tone(587 * 2 ** (n / 12), 0.2, { type: 'triangle', v: 0.17, at: i * 0.08 })),
};
