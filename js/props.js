// props.js — ağaç, ev, kaya, bina... hepsi kodla üretilir (hi = yakın, lo = uzak model)
import { THREE, fx, cloudShade, rng, noise, tint, merge, box, cyl, clamp } from './core.js';

/* ---------- malzemeler ---------- */
const V_INST = `vec3 iP=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;`;
/* yaprak: PBR + ışık geçirgenliği (güneşe karşı bakınca yaprak içten parlar) */
export const matFol = fx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uTime; uniform float uWind;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n${V_INST} vO=position+iP*.37; float k=max(position.y-1.5,0.)*.018*uWind; transformed.x+=sin(uTime*1.7+iP.x*.05+iP.z*.04+position.y*.2)*k; transformed.z+=cos(uTime*1.3+iP.x*.07)*k*.7;\n#endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform sampler2D tN; float gL;')
    .replace('#include <color_fragment>', `#include <color_fragment>\n gL=texture2D(tN,vO.xy*.09+vO.z*.071).g*.5+texture2D(tN,vO.zy*.11+vO.x*.05).g*.5; diffuseColor.rgb*=.45+1.1*gL;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal=normalize(normal+(gL-.5)*vec3(1.1,1.4,.6));`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(1.02-.5*gL,.4,1.);')
    .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=.62+.6*gL; reflectedLight.indirectSpecular*=gL;
#if NUM_DIR_LIGHTS > 0 && defined( USE_FOG )
 { vec3 gV=normalize(vFogW); float tr=pow(max(dot(gV,uSunDir),0.),3.)*.9+.12*max(dot(gV,uSunDir)+.2,0.); reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*vec3(1.05,1.25,.55)*tr*gL*.55; }
#endif`); cloudShade(s);
}, 'fol');
const SOLID = (s, vs = '') => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uTime;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n vO=position;\n#ifdef USE_INSTANCING\n${V_INST} vO+=iP*.31; ${vs}\n#endif`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform sampler2D tN;')
    .replace('#include <color_fragment>', `#include <color_fragment>\n float gl0=step(1.8,max(vColor.r,vColor.b)); vec3 gE=vColor.rgb*gl0; float gn=texture2D(tN,vO.xy*.06+vO.z*.05).a*.5+texture2D(tN,vO.zy*.13+vO.x*.09).g*.5; diffuseColor.rgb=mix(diffuseColor.rgb*(.62+.76*gn),vec3(0.),gl0);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness*(1.35-.75*gn),.12,1.);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance+=gE;'); cloudShade(s);
};
export const matSolid = fx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), (s) => SOLID(s), 'solid');
export const matSpin = fx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), (s) => SOLID(s, `float sa=uTime*1.5+iP.x; float sc=cos(sa),ss=sin(sa); transformed.xy=mat2(sc,ss,-ss,sc)*transformed.xy; `), 'spin');
export const matSlow = fx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), (s) => SOLID(s, `float sa=uTime*.10+iP.x; float sc=cos(sa),ss=sin(sa); transformed.xy=mat2(sc,ss,-ss,sc)*transformed.xy; `), 'slow');
export const matBob = fx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), (s) => SOLID(s, `transformed.y+=sin(uTime*.7+iP.x)*1.2; transformed.x+=sin(uTime*.4+iP.z)*.8;`), 'bob');
export const matSea = fx(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }), (s) => SOLID(s, `transformed.y+=sin(uTime*1.1+iP.x)*.25; transformed.x+=position.y*sin(uTime*.9+iP.z)*.05;`), 'sea');

/* Gökdelen: pencereler ve neon kenarlar gölgelendiricide */
export const matTower = fx(new THREE.MeshStandardMaterial({ roughness: 0.6 }), (s) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vT; varying vec3 vTN; varying float vS; varying vec3 vSc;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n vSc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vT=position*vSc; vTN=normal; vS=instanceColor.r;\n#endif`)
    .replace('#include <color_vertex>', '#ifdef USE_COLOR\nvColor=vec3(1.);\n#endif');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vT; varying vec3 vTN; varying float vS; varying vec3 vSc; uniform float uTime; uniform sampler2D tN;
    float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}`)
    .replace('#include <color_fragment>', `
    float up=step(.5,abs(vTN.y)); vec2 w=vec2(abs(vTN.x)>abs(vTN.z)?vT.z:vT.x,vT.y); float sd=floor(vS*97.);
    vec2 cs=vS<.33?vec2(3.2,3.6):vS<.66?vec2(2.2,3.4):vec2(5.,3.2); vec2 id=floor(w/cs), f=fract(w/cs); float r=h2(id+sd), fl=h2(vec2(id.y,sd+3.));
    float fade=clamp(1.-max(fwidth(w.x),fwidth(w.y))*.42,0.,1.); vec2 e=vS>.66?vec2(.03,.24):vec2(.16,.2);
    float win=smoothstep(e.x,e.x+.05,f.x)*smoothstep(e.x,e.x+.05,1.-f.x)*smoothstep(e.y,e.y+.05,f.y)*smoothstep(.1,.15,1.-f.y);
    float lit=step(.60,r*.65+fl*.35)*(.35+.9*h2(id+sd+5.)); vec3 wc=mix(vec3(1.,.68,.34),vec3(.55,.78,1.),step(.62,h2(vec2(sd,1.))*.6+.4*h2(id+1.)));
    vec3 E=wc*mix(.16,win*lit,fade)*1.5*(1.-up)*smoothstep(1.,4.,vT.y);
    vec3 nc=vS<.2?vec3(1.,.12,.55):vS<.4?vec3(.1,.85,1.):vS<.55?vec3(.55,.25,1.):vS<.7?vec3(1.,.45,.08):vec3(.15,1.,.65); float hasN=step(.45,fract(vS*7.3));
    vec2 ed=vSc.xz*.5-abs(vT.xz); float crown=smoothstep(1.7,.7,abs(vSc.y-vT.y-1.8)); float edge=smoothstep(.55,.2,min(ed.x+ed.y,8.))*step(.62,fract(vS*13.7));
    E+=nc*(crown*hasN*2.6*(1.-up)+edge*2.2)*(.85+.15*sin(uTime*2.+vS*40.));
    float sg=step(.72,fract(vS*5.1))*step(.5,abs(vTN.z)); vec2 sp=(vec2(vT.x,vT.y-vSc.y*.62))/vec2(vSc.x*.30,min(vSc.y*.16,9.)); if(sg>.5&&max(abs(sp.x),abs(sp.y))<1.){ float bar=step(.35,h2(floor(sp*vec2(4.,5.)+floor(uTime*1.5+vS*9.)))); E=mix(nc,nc.brg,sp.y*.5+.5)*(.5+1.6*bar)*(1.-smoothstep(.93,1.,max(abs(sp.x),abs(sp.y)))); }
    diffuseColor.rgb=mix(vec3(.05,.055,.09),vec3(.13,.11,.15),vS)*(.8+.4*texture2D(tN,w*.05).g); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.03,.05),win*fade*(1.-up));`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.62,.12,win*fade*(1.-up));')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=E;');
}, 'tower');

/* ---------- geometri yardımcıları ---------- */
const smoothN = (g, cx, cy, cz, sq = 1) => { // taçtan dışa bakan yumuşak normaller
  const p = g.attributes.position, n = g.attributes.normal; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.set(p.getX(i) - cx, (p.getY(i) - cy) * sq, p.getZ(i) - cz).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g;
};
const blob = (r, x, y, z, det, sy, seed, jit = 0.16) => {
  const g = new THREE.IcosahedronGeometry(r, det), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + jit * (noise(a / r * 1.9 + seed, b / r * 1.9 + c / r * 2.3 + seed * 2) * 1.6); p.setXYZ(i, a * k + x, b * k * sy + y, c * k + z); }
  g.deleteAttribute('uv'); return g;
};
const shade = (y0, y1, a = 0.42) => (c, x, y) => { const t = clamp((y - y0) / (y1 - y0), 0, 1); c.multiplyScalar(a + (1.25 - a) * t); };

export function broadleaf(col, lo, wide = 1, h = 1, seed = 1) { // lo: 1 uzak, 2 çok sade
  const L = [], B = lo ? [[lo > 1 ? 4.4 : 4.0, 0, 7.4, 0, lo > 1 ? 0 : 1]] : [[3.3, 0, 8.6, 0, 1], [2.6, 2.3, 6.8, 0.7, 1], [2.5, -1.9, 6.5, 1.5, 1], [2.4, -0.2, 6.3, -2.2, 1]];
  for (const [r, x, y, z, d] of B) L.push(tint(smoothN(blob(r, x * wide, y * h, z * wide, d, 0.86, seed + x, 0.2), 0, 6 * h, 0, 0.8), col, shade(3.6 * h, 11 * h)));
  L.push(tint(cyl(0.32, 0.55, 5 * h, lo ? 4 : 6, 0, 2.4 * h, 0), 0x5b4330)); return merge(L);
}
function pine(lo) {
  const L = [], n = lo ? 3 : 5, r = rng(4), s = lo ? 6 : 9;
  for (let i = 0; i < n; i++) {
    const t = i / n, R = 3.5 * (1 - t * 0.78), H = 4.8 - t * 1.6, y = 2.2 + t * 11.6, pos = [], top = [0, y + H, 0];
    for (let k = 0; k < s; k++) { const a0 = (k / s) * 6.283 + i, a1 = ((k + 1) / s) * 6.283 + i, r0 = R * (k % 2 ? 0.74 : 1.06), r1 = R * ((k + 1) % s % 2 ? 0.74 : 1.06), d0 = k % 2 ? 0.35 : -0.25, d1 = (k + 1) % s % 2 ? 0.35 : -0.25;
      const A = [Math.cos(a0) * r0, y + d0, Math.sin(a0) * r0], B = [Math.cos(a1) * r1, y + d1, Math.sin(a1) * r1]; pos.push(...top, ...B, ...A, ...A, ...B, 0, y + 0.7, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); smoothN(g, 0, y - R * 0.4, 0, 0.9);
    L.push(tint(g, 0x1f3d30, (c, x, yy, z, k) => { const out = Math.hypot(x, z) / R, m = k % 6; if (m < 3) { const sn = clamp(0.95 - out * 0.62 + (r() - 0.5) * 0.35, 0, 1); c.lerp(new THREE.Color(0xe9f1ff), sn * 0.85); } else c.multiplyScalar(0.45); }));
  }
  L.push(tint(cyl(0.25, 0.42, 3, 5, 0, 1.3, 0), 0x3c2c22)); return merge(L);
}
function palm(lo) {
  const L = [], sg = lo ? 3 : 6; let px = 0, py = 0;
  for (let i = 0; i < sg; i++) { const t = (i + 1) / sg, nx = t * t * 2.4, ny = t * 9.4, h = Math.hypot(nx - px, ny - py), g = new THREE.CylinderGeometry(0.24 - t * 0.06, 0.3 - t * 0.06, h * 1.04, lo ? 4 : 6); g.rotateZ(-Math.atan2(nx - px, ny - py)); g.translate((px + nx) / 2, (py + ny) / 2, 0); L.push(tint(g, i % 2 ? 0x8a6b48 : 0x77593a)); px = nx; py = ny; }
  const fr = lo ? 6 : 10, st = lo ? 2 : 5;
  for (let f = 0; f < fr; f++) {
    const a = (f / fr) * 6.283 + (f % 2) * 0.2, len = 4.4 + (f % 3) * 0.5, up = f % 2 ? 0.95 : 0.45, pos = []; let P = [px, py, 0], W = 0.15; const ca = Math.cos(a), sa = Math.sin(a);
    const at = (t) => [px + ca * len * t, py + up * len * t * 0.9 - t * t * len * (0.75 + up * 0.35), sa * len * t], wd = (t) => 0.95 * Math.sin(Math.PI * Math.min(t * 0.86 + 0.12, 1));
    for (let i = 0; i < st; i++) { const A = at(i / st), B = at((i + 1) / st), w0 = wd(i / st), w1 = wd((i + 1) / st); for (const s of [-1, 1]) { const A2 = [A[0] - sa * w0 * s, A[1] - w0 * 0.38, A[2] + ca * w0 * s], B2 = [B[0] - sa * w1 * s, B[1] - w1 * 0.38, B[2] + ca * w1 * s]; const q = [...A, ...B, ...B2, ...A, ...B2, ...A2], w = [...A, ...B2, ...B, ...A, ...A2, ...B2]; pos.push(...q, ...w); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setY(i, 0.35);
    L.push(tint(g, 0x4d8a2e, (c, x, y) => c.multiplyScalar(0.75 + clamp((y - py + 1.5) * 0.18, 0, 0.6))));
  }
  if (!lo) for (let i = 0; i < 3; i++) L.push(tint(new THREE.IcosahedronGeometry(0.26, 0).translate(px + Math.cos(i * 2.1) * 0.35, py - 0.3, Math.sin(i * 2.1) * 0.35), 0x5a3d22));
  return merge(L);
}
function rock(col, det = 1, seed = 2, sy = 0.8, snow) {
  const g = blob(1.6, 0, 0.7, 0, det, sy, seed, 0.38); g.computeVertexNormals();
  return merge([tint(g, col, (c, x, y, z, i) => { const t = clamp(y / 2, 0, 1); c.multiplyScalar(0.55 + 0.6 * t); if (snow && g.attributes.normal.getY(i) > 0.45) c.set(0xe4edff); })]);
}
function pillar(col, h, r, seed, bands) { // deniz sütunu / peri bacası
  const g = new THREE.CylinderGeometry(1, 1, h, 14, 16, false).toNonIndexed(), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h + 0.5, a = Math.atan2(p.getZ(i), p.getX(i)); let k = r * (1.05 - y * 0.52 + 0.24 * noise(y * 5 + seed, seed)) * (1 + 0.32 * noise(Math.cos(a) * 1.7 + seed, Math.sin(a) * 1.7 + y * 5)); if (bands) k *= 1 + 0.12 * Math.sin(y * 34) + (y > 0.86 ? 0.35 : 0); if (y > 0.99) k *= 0.8; const R = Math.hypot(p.getX(i), p.getZ(i)); p.setXYZ(i, Math.cos(a) * k * R, y * h, Math.sin(a) * k * R); }
  g.computeVertexNormals(); return tint(g, col, (c, x, y, z) => { if (bands) { const s = Math.sin(y * 0.62 + noise(x * 0.2, z * 0.2) * 2); c.lerp(new THREE.Color(s > 0.2 ? 0xd58a55 : 0x7d2f1a), Math.abs(s) * 0.6); } else c.multiplyScalar(0.65 + y / h * 0.5); });
}
function house(wall, roof, lit, snow) {
  const L = [tint(box(8, 5, 10, 0, 2.5, 0), wall, shade(-3, 5, 0.6))], rf = new THREE.BufferGeometry();
  const w = 4.9, l = 5.8, y0 = 4.8, y1 = 8.6, q = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d];
  rf.setAttribute('position', new THREE.Float32BufferAttribute([...q([w, y0, l], [w, y0, -l], [0, y1, -l], [0, y1, l]), ...q([-w, y0, -l], [-w, y0, l], [0, y1, l], [0, y1, -l]), ...q([w, y0 - 0.4, l], [-w, y0 - 0.4, l], [-w, y0 - 0.4, -l], [w, y0 - 0.4, -l])], 3)); rf.computeVertexNormals();
  L.push(tint(rf, snow ? 0xe8f0ff : roof));
  const gb = new THREE.BufferGeometry(); gb.setAttribute('position', new THREE.Float32BufferAttribute([4, 5, 5, 0, 8.3, 5, -4, 5, 5, -4, 5, -5, 0, 8.3, -5, 4, 5, -5], 3)); gb.computeVertexNormals(); L.push(tint(gb, wall));
  L.push(tint(box(1.1, 3.2, 1.1, 2.2, 8, 2), 0x8d5a48));
  const wc = lit ? null : 0x31465a;
  for (const z of [-3, 0, 3]) for (const s of [-1, 1]) { const g = box(0.12, 1.6, 1.2, 4.02 * s, 2.9, z); L.push(wc ? tint(g, wc) : tint(g, 0xffffff, (c) => c.setRGB(3.4, 1.9, 0.7))); }
  for (const x of [-2.3, 2.3]) for (const s of [-1, 1]) { const g = box(1.2, 1.6, 0.12, x, 2.9, 5.02 * s); L.push(wc ? tint(g, wc) : tint(g, 0xffffff, (c) => c.setRGB(3.4, 1.9, 0.7))); }
  L.push(tint(box(1.5, 2.7, 0.14, 0, 1.35, 5.03), 0x6b4128)); return merge(L);
}
function balloonGeo() {
  const pts = []; for (let i = 0; i <= 18; i++) { const t = i / 18, a = t * Math.PI * 0.86; pts.push(new THREE.Vector2(Math.sin(a) * 8 * (1 - 0.1 * t) + (t > 0.97 ? 0 : 0), 11 + Math.cos(a) * 8.6 - t * 2.6)); } pts.reverse();
  const g = new THREE.LatheGeometry(pts, 24), L = []; const A = new THREE.Color(0xe8432e), B = new THREE.Color(0xfff3dc), C = new THREE.Color(0xf6a821);
  L.push(tint(g, 0xffffff, (c, x, y, z) => { const k = Math.floor(((Math.atan2(z, x) + Math.PI + 0.001) / 6.2832) * 12) % 3; c.copy(k === 0 ? A : k === 1 ? B : C); if (y > 8.5 && y < 10.4) c.set(0x27407a); }));
  L.push(tint(box(2.1, 1.6, 2.1, 0, -2.1, 0), 0x8a5a2f), tint(box(2.3, 0.25, 2.3, 0, -1.3, 0), 0x5b3a1e));
  for (const x of [-1, 1]) for (const z of [-1, 1]) L.push(tint(cyl(0.05, 0.05, 4.4, 4, x * 1.05, 0.8, z * 1.05), 0x333333));
  L.push(tint(cyl(0.3, 0.5, 0.9, 6, 0, 0.4, 0), 0xffffff, (c) => c.setRGB(5, 2.2, 0.5))); return merge(L).translate(0, -6, 0);
}
export function archGeo(col, bands) {
  const R = 19, g = new THREE.TorusGeometry(R, 5.4, 12, 40, Math.PI * 1.06).toNonIndexed(); g.rotateZ(-0.03 * Math.PI); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(y, x), cx = Math.cos(a) * R, cy = Math.sin(a) * R; const k = (1 + 0.42 * noise(a * 3.1 + 4, z * 0.16 + 2)) * (1.45 - 0.62 * Math.sin(clamp(a, 0, Math.PI))) * (1 + 0.22 * noise(x * 0.3, y * 0.3 + z)); p.setXYZ(i, cx + (x - cx) * k, cy + (y - cy) * k, z * k); }
  g.computeVertexNormals(); return merge([tint(g, col, (c, x, y, z) => { if (bands) { const s = Math.sin(y * 0.6 + noise(x * 0.1, z * 0.2) * 2); c.lerp(new THREE.Color(s > 0 ? 0xdc9560 : 0x7d2f1a), Math.abs(s) * 0.55); } else { c.multiplyScalar(0.7 + y * 0.012); if (y > R + 2.5) c.lerp(new THREE.Color(0x4c7a34), 0.75); } })]);
}

/* ---------- katalog ---------- */
const cache = {};
export const KINDS = {
  leaf: () => ({ hi: broadleaf(0x4f8a2b, 0, 1, 1, 1), lo: broadleaf(0x4f8a2b, 1, 1, 1, 1), mat: matFol, r: 3.1, h: 11 }),
  poplar: () => ({ hi: merge([tint(smoothN(blob(2.1, 0, 9.4, 0, 1, 3.5, 3, 0.16), 0, 8, 0, 0.4), 0x4a7d2a, shade(1.5, 16)), tint(cyl(0.25, 0.4, 3, 5, 0, 1.4, 0), 0x5b4330)]), mat: matFol, r: 1.9, h: 16 }),
  jungle: () => ({ hi: broadleaf(0x2f7a2c, 0, 1.25, 1.05, 5), lo: broadleaf(0x2f7a2c, 1, 1.2, 1.05, 5), mat: matFol, r: 3.7, h: 12 }),
  bush: () => ({ hi: merge([tint(smoothN(blob(1.5, 0, 0.9, 0, 1, 0.75, 7, 0.25), 0, 0, 0), 0x4b7f2c, shade(-0.3, 2.2))]), mat: matFol, near: 900 }),
  pine: () => ({ hi: pine(0), lo: pine(1), mat: matFol, r: 2.3, h: 16 }),
  palm: () => ({ hi: palm(0), lo: palm(1), mat: matFol, r: 1.7, h: 10.5 }),
  cactus: () => { const g = (r, h, x, y, z) => new THREE.CapsuleGeometry(r, h, 3, 9).translate(x, y, z), c = 0x5a7d3f; const L = [g(0.62, 5.4, 0, 3, 0), g(0.4, 1.9, 1.75, 4.3, 0), g(0.36, 1.4, -1.6, 3.4, 0), new THREE.CapsuleGeometry(0.38, 1.2, 3, 8).rotateZ(1.57).translate(1, 3.1, 0), new THREE.CapsuleGeometry(0.34, 1, 3, 8).rotateZ(1.57).translate(-0.9, 2.5, 0)]; return { hi: merge(L.map((q) => tint(q, c, (k, x, y, z) => k.multiplyScalar(0.72 + 0.4 * Math.abs(Math.sin(Math.atan2(z, x) * 5)))))), mat: matSolid, r: 1.5, h: 6.6, near: 1500 }; },
  scrub: () => ({ hi: merge([tint(smoothN(blob(0.95, 0, 0.5, 0, 1, 0.7, 11, 0.4), 0, 0, 0), 0x8a7a3e, shade(-0.3, 1.4))]), mat: matFol, near: 800 }),
  house: () => ({ hi: house(0xf1e4cc, 0xb5482c), mat: matSolid }),
  cabin: () => ({ hi: house(0x7a4d30, 0x5a3a28, 1, 1), mat: matSolid }),
  hut: () => ({ hi: merge([tint(cyl(2.8, 2.8, 2.6, 8, 0, 2.8, 0), 0xc9a26a), tint(new THREE.ConeGeometry(4.4, 3.8, 10).translate(0, 6, 0), 0xb98d4e, shade(3, 8, 0.7)), tint(box(1.2, 2, 0.2, 0, 2.6, 2.75), 0x4a3320), ...[0, 1, 2, 3].map((i) => tint(cyl(0.14, 0.14, 2.6, 4, Math.cos(i * 1.57 + 0.78) * 2.4, 0.6, Math.sin(i * 1.57 + 0.78) * 2.4), 0x6b4a2c))]), mat: matSolid, near: 1600 }),
  bale: () => ({ hi: merge([tint(new THREE.CylinderGeometry(1.1, 1.1, 1.7, 12).rotateZ(1.57).translate(0, 1, 0), 0xd9b356)]), mat: matSolid, near: 800 }),
  stack: () => ({ hi: merge([pillar(0x7d7466, 52, 9.5, 3), tint(smoothN(blob(6.2, 0, 51, 0, 1, 0.42, 5, 0.3), 0, 48, 0), 0x3f7a30, shade(46, 54))]), mat: matSolid }),
  spire: () => ({ hi: merge([pillar(0xa5512f, 60, 7.6, 6, 1)]), mat: matSolid }),
  berg: () => { const g = blob(8, 0, 7, 0, 1, 1.6, 4, 0.55); g.computeVertexNormals(); return { hi: merge([tint(g, 0xbfe6f7, (c, x, y) => c.multiplyScalar(0.7 + clamp(y / 22, 0, 0.5)))]), mat: matSolid }; },
  boat: () => { const hull = new THREE.CylinderGeometry(1.5, 0.9, 1.6, 10, 1).scale(1, 1, 2.9).translate(0, 0.5, 0), sail = (a) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...a.slice(0, 3), ...a.slice(6, 9), ...a.slice(3, 6)], 3)); g.computeVertexNormals(); return g; }; return { hi: merge([tint(hull, 0xfbfbf7), tint(box(2.3, 0.14, 7, 0, 1.3, 0), 0xb27a45), tint(cyl(0.08, 0.1, 11, 5, 0, 6.5, -0.4), 0xdddddd), tint(sail([0, 11.6, -0.3, 0.5, 2.2, -0.2, 0.9, 2.2, 4.4]), 0xffffff), tint(sail([0, 10.6, -0.7, 0.3, 1.9, -0.9, 0.7, 1.7, -4.2]), 0xff6a4d)]), mat: matSea }; },
  turbT: () => ({ hi: merge([tint(cyl(0.7, 1.5, 46, 10, 0, 23, 0), 0xf4f6f8), tint(box(1.9, 1.9, 5, 0, 46.6, 0.6), 0xeef1f4)]), mat: matSolid }),
  turbR: () => { const L = [tint(new THREE.SphereGeometry(1.15, 10, 8).translate(0, 0, 0), 0xf4f6f8)]; for (let i = 0; i < 3; i++) L.push(tint(new THREE.CylinderGeometry(0.16, 0.85, 20, 5).scale(1, 1, 0.3).translate(0, 10.8, 0).rotateZ(i * 2.0944), 0xffffff, (c, x, y) => { if (Math.hypot(x, y) > 17) c.set(0xe23b2e); })); return { hi: merge(L), mat: matSpin }; },
  balloon: () => ({ hi: balloonGeo(), mat: matBob }),
  tower: () => ({ hi: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat: matTower }),
  tower2: () => ({ hi: merge([box(1, 0.56, 1, 0, 0.28, 0), box(0.74, 0.3, 0.74, 0, 0.7, 0), box(0.44, 0.15, 0.44, 0, 0.925, 0)]), mat: matTower }),
  tower3: () => ({ hi: new THREE.CylinderGeometry(0.5, 0.5, 1, 20).translate(0, 0.5, 0), mat: matTower }),
  lamp: () => ({ hi: merge([tint(cyl(0.18, 0.3, 9, 5, 0, 4.5, 0), 0x22222c), tint(new THREE.IcosahedronGeometry(0.75, 0).translate(0, 9.3, 0), 0xffffff, (c) => c.setRGB(6, 0.5, 0.3))]), mat: matSolid }),
};
export function kind(name, map) {
  const key = name + (name === 'rock' || name === 'arch' ? map.id : '');
  if (cache[key]) return cache[key];
  if (name === 'rock') return (cache[key] = { hi: rock(map.rock ?? 0x8d8a80, 1, 2, 0.8, map.id === 'buzul'), mat: matSolid, near: 1100 });
  if (name === 'arch') return (cache[key] = { hi: archGeo(map.id === 'kanyon' ? 0xa5512f : 0x8a8070, map.id === 'kanyon'), mat: matSolid });
  return (cache[key] = KINDS[name]());
}
