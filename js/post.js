// post.js — son görüntü işleme: HDR hedef, parlama, ışık huzmeleri, hareket bulanıklığı ve renk düzeltme (3B LUT)
import { THREE, clamp, lerp } from './core.js';

/* ==================== renk düzeltme (color grading) ====================
   Bölümün görünümü 40³ bir tabloya pişirilir: HDR renk → poz, beyaz dengesi, log kontrast → ACES film eğrisi → gölge/parlak bölge renkleri,
   canlılık → sRGB. Ekranda bütün bunlar tek doku okumasıdır.
   temp: sıcak(+)/soğuk(-), tint: macenta(+)/yeşil(-), con: kontrast, vib: canlılık, sh/hi: gölge ve parlak bölge rengi, lift: siyah seviyesi */
const LOOK = {
  vadi: { temp: 0.03, con: 1.06, vib: 0.10, sh: [-0.012, 0.002, 0.020], hi: [0.018, 0.010, -0.014] },
  ada: { temp: 0.0, con: 1.08, vib: 0.14, sh: [-0.016, 0.010, 0.022], hi: [0.014, 0.008, -0.010] },
  istanbul: { temp: 0.05, con: 1.07, vib: 0.10, sh: [-0.010, 0.004, 0.026], hi: [0.030, 0.012, -0.022] },
  kanyon: { temp: 0.04, con: 1.09, vib: 0.06, sh: [0.010, -0.006, 0.024], hi: [0.030, 0.012, -0.020] },
  kahire: { temp: 0.06, con: 1.07, vib: 0.06, sh: [-0.004, 0.006, 0.014], hi: [0.026, 0.014, -0.026] },
  buzul: { temp: -0.04, con: 1.08, vib: 0.08, sh: [-0.012, 0.000, 0.028], hi: [0.022, 0.004, 0.000] },
  paris: { temp: 0.02, con: 1.04, vib: 0.08, sh: [-0.004, 0.000, 0.022], hi: [0.022, 0.010, -0.006] },
  tokyo: { temp: 0.0, tint: 0.03, con: 1.08, vib: 0.10, sh: [0.002, -0.008, 0.034], hi: [0.030, 0.004, 0.008] },
  newyork: { temp: 0.01, con: 1.09, vib: 0.10, sh: [-0.014, 0.004, 0.024], hi: [0.024, 0.012, -0.018] },
  dubai: { temp: 0.05, con: 1.06, vib: 0.06, sh: [0.000, 0.000, 0.026], hi: [0.030, 0.012, -0.014] },
  neon: { temp: -0.02, tint: 0.03, con: 1.12, vib: 0.14, sh: [-0.006, -0.004, 0.036], hi: [0.020, 0.000, 0.014], lift: 0.004 },
};
const LN = 40, L0 = -9, L1 = 5.5; // tablo aralığı: 2^-9 … 2^5.5
function bakeLUT(m, old) {
  const k = { temp: 0, tint: 0, con: 1.05, vib: 0.08, sh: [0, 0, 0], hi: [0, 0, 0], lift: 0, sat: 1.12, ...LOOK[m.id] }, g = m.grade || [1, 1, 1], d = old ? old.image.data : new Uint16Array(LN ** 3 * 4), H = THREE.DataUtils.toHalfFloat;
  for (const t of ['sh', 'hi']) { const y = k[t][0] * 0.2126 + k[t][1] * 0.7152 + k[t][2] * 0.0722; k[t] = k[t].map((v) => v - y); } // renk kayması parlaklığı değiştirmesin
  const wb = [(1 + k.temp) * g[0], (1 - k.tint) * g[1], (1 - k.temp) * g[2]], ax = Array.from({ length: LN }, (_, i) => 2 ** lerp(L0, L1, i / (LN - 1)) - 2 ** L0), P = 0.18, lum = (r, gg, b) => r * 0.2126 + gg * 0.7152 + b * 0.0722, fit = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081), srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); let o = 0;
  for (let z = 0; z < LN; z++) for (let y = 0; y < LN; y++) for (let x = 0; x < LN; x++) {
    let r = ax[x] * wb[0], q = ax[y] * wb[1], b = ax[z] * wb[2]; const l = lum(r, q, b); r = Math.max(0, l + (r - l) * k.sat); q = Math.max(0, l + (q - l) * k.sat); b = Math.max(0, l + (b - l) * k.sat);
    [r, q, b] = [r, q, b].map((v) => P * Math.pow(v / P, k.con)); // orta gri sabit kalır
    const e = 1.02 / 0.6; r *= e; q *= e; b *= e; const R = fit(0.59719 * r + 0.35458 * q + 0.04823 * b), G = fit(0.076 * r + 0.90834 * q + 0.01566 * b), B = fit(0.0284 * r + 0.13383 * q + 0.83777 * b);
    let c = [1.60475 * R - 0.53108 * G - 0.07367 * B, -0.10208 * R + 1.10813 * G - 0.00605 * B, -0.00327 * R - 0.07276 * G + 1.07602 * B].map((v) => srgb(clamp(v, 0, 1)));
    const Y = lum(...c), hi = Y * Y, sh = (1 - Y) ** 2 * Math.min(1, Y * 6), mx = Math.max(...c), mn = Math.min(...c), v = 1 + k.vib * (1 - (mx - mn)) * 1.6; // canlılık: soluk renkleri daha çok açar
    c = c.map((a, i) => clamp(Y + (a - Y) * v + k.hi[i] * hi * 1.6 + k.sh[i] * sh * 1.6 + k.lift * (1 - Y), 0, 1));
    d[o++] = H(c[0]); d[o++] = H(c[1]); d[o++] = H(c[2]); d[o++] = 15360;
  }
  const t = old || new THREE.Data3DTexture(d, LN, LN, LN); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

export class Post {
  constructor(r) {
    this.r = r; this.s = new THREE.Scene(); this.c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s.add(this.q);
    const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', mk = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 vUv;' + f, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } }, 'uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c=(texture2D(t,vUv+px*vec2(-1.,-1.)).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv+px*vec2(-1.,1.)).rgb+texture2D(t,vUv+px).rgb)*.25; if(th>0.){ c=min(c,vec3(12.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th*2.2,l); } gl_FragColor=vec4(c,1.); }');
    this.up = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, 'uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,vUv).rgb*.25; c+=(texture2D(t,vUv+px*vec2(1.,0.)).rgb+texture2D(t,vUv-px*vec2(1.,0.)).rgb+texture2D(t,vUv+px*vec2(0.,1.)).rgb+texture2D(t,vUv-px*vec2(0.,1.)).rgb)*.125; c+=(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+px*vec2(1.,-1.)).rgb+texture2D(t,vUv-px*vec2(1.,-1.)).rgb)*.0625; gl_FragColor=vec4(c*k,1.); }'); this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    /* ışık huzmeleri: parlak bölgeleri güneşten dışa doğru bulaştırır */
    this.rayM = mk({ t: { value: null }, sp: { value: new THREE.Vector2() }, k: { value: 0 } }, 'uniform sampler2D t; uniform vec2 sp; uniform float k; void main(){ vec2 v=(sp-vUv)*.052; vec2 q=vUv; vec3 c=vec3(0.); float w=1.; for(int i=0;i<18;i++){ q+=v; c+=min(texture2D(t,q).rgb,vec3(4.))*w; w*=.93; } gl_FragColor=vec4(c*.056*k,1.); }');
    this.sun = new THREE.Vector3(); this.rays = 0;
    /* Hareket bulanıklığı: her pikselin derinliğinden dünya konumu, oradan önceki karedeki yeri bulunur; aradaki yol boyunca örneklenir.
       Uçak kamerayla birlikte gittiği için "yakın" sayılan piksel hem bulanmaz hem de arkasına bulaşmaz. */
    this.fin = new THREE.ShaderMaterial({ defines: { MB: 0 }, uniforms: { lut: { value: null }, z: { value: null }, M: { value: new THREE.Matrix4() }, mb: { value: new THREE.Vector4(0, 20, 0.5, 6500) }, pl: { value: new THREE.Vector3(0.5, 0.5, 0.1) }, mood: { value: 0 }, sp: { value: new THREE.Vector2() }, fk: { value: 0 }, t: { value: null }, b: { value: null }, bl: { value: 0.5 }, rad: { value: 0 }, vig: { value: 1 }, fl: { value: 0 }, asp: { value: 1 } }, vertexShader: vs, depthTest: false, depthWrite: false, toneMapped: false, fragmentShader: `varying vec2 vUv; precision highp sampler3D; uniform sampler3D lut; uniform sampler2D t,b; uniform highp sampler2D z; uniform mat4 M; uniform vec4 mb; uniform vec3 pl; uniform float bl,rad,vig,fl,asp,fk,mood; uniform vec2 sp;
      float gh(vec2 u,float k,float r){ vec2 p=vec2(.5)+(sp-.5)*k; float d=length((u-p)*vec2(asp,1.)); return smoothstep(r,r*.82,d)*(.45+.55*smoothstep(r*.55,r,d)); }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      /* 0: uçağın kendisi, 1: dünya. Uçağın ekrandaki dairesi içinde ve ondan uzak olmayan pikseller uçaktır */
      float world(vec2 u, float q){ return max(smoothstep(mb.y,mb.y*1.25,mb.z*mb.w/(mb.w-q*(mb.w-mb.z))),smoothstep(.85,1.1,length((u-pl.xy)*vec2(asp,1.))/pl.z)); }
      vec3 scene(vec2 d){
      #if MB>0
        float q=texture2D(z,vUv).r, f0=world(vUv,q); vec4 p=M*vec4(vec3(vUv,q)*2.-1.,1.); vec2 v=(vUv-(p.xy/p.w*.5+.5))*mb.x+d*dot(d,d)*rad*.28; v*=f0; float l=length(v*vec2(asp,1.)); v*=min(1.,.075/max(l,1e-5));
        if(l<.0009) return texture2D(t,vUv).rgb; vec4 c=vec4(min(texture2D(t,vUv).rgb,vec3(14.)),1.)*.35; float j=ign(gl_FragCoord.xy)-.5;
        for(int i=0;i<MB;i++){ vec2 u=clamp(vUv+v*((float(i)+.5+j)/float(MB)-.5),vec2(.001),vec2(.999)); float w=world(u,texture2D(z,u).r)+.001; c+=vec4(min(texture2D(t,u).rgb,vec3(14.)),1.)*w; } return c.rgb/c.a;
      #else
        if(rad<.004) return texture2D(t,vUv).rgb; vec3 c=vec3(0.); float m=dot(d,d)*rad; for(int i=0;i<7;i++) c+=texture2D(t,vUv-d*m*float(i)*.055).rgb; return c/7.;
      #endif
      }
      void main(){ vec2 d=vUv-vec2(.5,.52); vec3 c=scene(d);
        c+=texture2D(b,vUv).rgb*bl; if(fk>.01){ float vs=fk*clamp(dot(texture2D(b,clamp(sp,0.,1.)).rgb,vec3(.33))*.4,0.,1.); c+=vs*(vec3(.30,.55,1.)*gh(vUv,-.35,.055)*.05+vec3(.35,1.,.6)*gh(vUv,-.75,.10)*.028+vec3(1.,.55,.3)*gh(vUv,.42,.03)*.07+vec3(.7,.4,1.)*gh(vUv,-1.25,.17)*.022); }
        vec2 v=d*vec2(min(asp,1.4),1.); c*=1.-vig*smoothstep(.18,.95,dot(v,v)*1.7)*.42; c=mix(c,vec3(3.),fl); if(mood>.004){ float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,vec3(l)*vec3(1.06,.98,.94),mood); }
        vec3 x=(log2(max(c,vec3(0.))+${(2 ** L0).toFixed(9)})-(${L0.toFixed(1)}))/${(L1 - L0).toFixed(1)}; c=texture(lut,clamp(x,0.,1.)*${((LN - 1) / LN).toFixed(6)}+${(0.5 / LN).toFixed(6)}).rgb;
        gl_FragColor=vec4(c+(ign(gl_FragCoord.xy+7.)-.5)/255.,1.); }` });
    this.mips = []; this.pv = new THREE.Matrix4(); this.cur = new THREE.Matrix4(); this.pc = new THREE.Vector3(); this.has = false;
  }
  grade(m) { this.fin.uniforms.lut.value = bakeLUT(m, this.fin.uniforms.lut.value); }
  size(w, h, samples, bloom, mb = 0) {
    if (this.rt) { if (this.rt.depthTexture) this.rt.depthTexture.dispose(); this.rt.dispose(); } for (const m of this.mips) m.dispose(); this.mips = []; this.bloom = bloom; this.w = w; this.h = h; this.has = false;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: true, stencilBuffer: false }); this.fin.uniforms.asp.value = w / h;
    if (mb) { this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.rt.depthTexture.format = THREE.DepthFormat; } this.fin.uniforms.z.value = this.rt.depthTexture; if (this.fin.defines.MB !== mb) { this.fin.defines.MB = mb; this.fin.needsUpdate = true; }
    if (bloom) { let a = w >> 1, b = h >> 1; for (let i = 0; i < 5; i++) { a = Math.max(a >> 1, 4); b = Math.max(b >> 1, 4); this.mips.push(new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false })); } if (this.rayRT) this.rayRT.dispose(); this.rayRT = new THREE.WebGLRenderTarget(this.mips[1].width, this.mips[1].height, { type: THREE.HalfFloatType, depthBuffer: false }); } else { this.mips.push(new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false })); }
  }
  /* güneşin ekrandaki yeri; ekran dışına çıkınca huzmeler söner */
  setSun(dir, cam, k) { const v = this.sun.copy(dir).multiplyScalar(1000).add(cam.position).project(cam); const f = this._f || (this._f = new THREE.Vector3()); cam.getWorldDirection(f); const front = f.dot(dir); v.x = v.x * 0.5 + 0.5; v.y = v.y * 0.5 + 0.5; const o = Math.max(Math.abs(v.x - 0.5), Math.abs(v.y - 0.5)); this.rays = front > 0.05 ? k * clamp((0.66 - o) / 0.22, 0, 1) : 0; }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.s, this.c); }
  /* k: perde açıklığı (0 kapalı), pos ve rad: uçağın yeri ve yarıçapı, dt: kare süresi */
  motion(cam, k, pos, rad, dt) {
    const f = this.fin.uniforms, M = f.M.value, d = cam.position.distanceTo(pos), near = d + rad, v = this.v || (this.v = new THREE.Vector3()); v.copy(pos).project(cam); f.pl.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, (rad / Math.max(d, 1) / Math.tan((cam.fov * Math.PI) / 360)) * 0.5); this.cur.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const jump = cam.position.distanceToSquared(this.pc) > 2500;
    if (this.has && !jump && k > 0 && dt > 0.002) { M.copy(this.cur).invert().premultiply(this.pv); f.mb.value.set(k * clamp(1 / 60 / dt, 0.25, 2), near, cam.near, cam.far); } else { M.identity(); f.mb.value.set(0, near, cam.near, cam.far); }
    this.pv.copy(this.cur); this.pc.copy(cam.position); this.has = true;
  }
  render(scene, cam) {
    const r = this.r, ac = r.autoClear; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); r.autoClear = false;
    if (this.bloom) { let src = this.rt, w = this.w, h = this.h; const d = this.down.uniforms, u = this.up.uniforms; this.mips.forEach((m, i) => { d.t.value = src.texture; d.px.value.set(1 / w, 1 / h); d.th.value = i ? 0 : 0.95; this.pass(this.down, m); src = m; w = m.width; h = m.height; }); for (let i = this.mips.length - 1; i > 0; i--) { const m = this.mips[i]; u.t.value = m.texture; u.px.value.set(1 / m.width, 1 / m.height); u.k.value = 0.85; this.pass(this.up, this.mips[i - 1]); }
      if (this.rays > 0.01) { const q = this.rayM.uniforms; q.t.value = this.mips[0].texture; q.sp.value.set(this.sun.x, this.sun.y); q.k.value = this.rays; this.pass(this.rayM, this.rayRT); u.t.value = this.rayRT.texture; u.px.value.set(1 / this.rayRT.width, 1 / this.rayRT.height); u.k.value = 1; this.pass(this.up, this.mips[0]); } }
    const f = this.fin.uniforms; f.sp.value.set(this.sun.x, this.sun.y); f.fk.value = this.bloom ? this.rays : 0; f.t.value = this.rt.texture; f.b.value = this.mips[0].texture; this.pass(this.fin, null); r.autoClear = ac;
  }
}
