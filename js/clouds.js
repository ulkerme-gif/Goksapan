// clouds.js — canlı hacimsel bulutlar. Bulut katı içinden ışın yürütülür (ray marching), her adımda güneşe doğru ikinci bir yürüyüşle gölge bulunur.
// Düşük çözünürlükte çizilir, önceki karelerle birleştirilir (yeniden izdüşüm), sonra sahnenin içine kendi derinliğiyle konur:
// dağ ya da kule bulutun önündeyse bulutu tam çözünürlükte keser, kenarda hale kalmaz.
import { THREE, U, COVER, clamp } from './core.js';

const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const MARCH = `precision highp sampler3D; layout(location=1) out vec4 o1;
varying vec2 vUv; uniform mat4 iP, cW; uniform vec3 cp, sun, sunC, cLit, cDark; uniform sampler3D t3; uniform sampler2D tN; uniform float fr, steps, night, tm; ${COVER}
/* kabarık yoğunluk; dt=1 ise ince ayrıntı da eklenir */
float dens(vec3 p, float cv, float dt){ float h=(p.y-uCS.x)/(uCS.y-uCS.x); if(h<=0.||h>=1.) return 0.; float top=mix(.42,1.,cv);
  vec2 a=texture(t3,(p+vec3(uCW.x,0.,uCW.y))*vec3(.0040,.0052,.0040)).rg; float lb=.20*(1.-a.g); float pr=smoothstep(lb,lb+.13,h)*smoothstep(top,top*.42,h); float d=cv*1.10*pr-(1.-(a.r*.42+a.g*.72))*.84; if(d<=0.) return 0.;
  if(dt>.5){ vec2 b=texture(t3,(p+vec3(uCW.x*1.3,tm*1.2,uCW.y*1.3))*.0185).rg; d-=(1.-(b.r*.45+b.g*.70))*.40*(1.-smoothstep(.05,.7,d)); }
  return clamp(d*6.,0.,1.); }
void main(){ vec4 v=iP*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(mat3(cW)*(v.xyz/v.w)); gl_FragColor=vec4(0.); o1=vec4(0.);
  float dy=abs(d.y)<1e-4?1e-4:d.y, a=(uCS.x-cp.y)/dy, b=(uCS.y-cp.y)/dy; float t0=max(min(a,b),0.), t1=min(max(a,b),3300.); if(t1<=t0||t0>3200.) return; t1=min(t1,t0+1700.);
  float st=(t1-t0)/steps, jt=fract(52.9829189*fract(dot(gl_FragCoord.xy+fr*5.588238,vec2(.06711056,.00583715)))); float t=t0+st*jt, T=1., zt=0., za=0.; vec3 L=vec3(0.);
  float c=dot(d,sun); float ph=min(mix(.64/pow(1.36-1.2*c,1.5),.75,.5),3.2); // iki loblu Henyey–Greenstein, ortalaması ~1
  for(int i=0;i<64;i++){ if(float(i)>=steps||T<.03) break; vec3 p=cp+d*t; float cv=gsCover(p.xz);
    if(cv>.02){ float q=dens(p,cv,1.); if(q>.004){ float od=0., s=9.; vec3 r=p; for(int j=0;j<4;j++){ r+=sun*s; od+=dens(r,cv,0.)*s; s*=1.75; } od*=.040;
        float h=clamp((p.y-uCS.x)/(uCS.y-uCS.x),0.,1.); float li=(exp(-od)*.80+exp(-od*.28)*.34)*(1.-.45*exp(-q*9.)); // çok saçılım yaklaşığı ve toz şekeri etkisi
        vec3 e=mix(cDark,cLit,clamp(li,0.,1.)*(.50+.56*h))*(1.16-.26*q)*(.74+.55*texture(t3,p*.0118+.3).g)+sunC*li*ph*.20*(1.-night*.7);
        float k=1.-exp(-q*st*.034); L+=e*k*T; zt+=t*k*T; za+=k*T; T*=1.-k; } }
    t+=st; }
  float al=1.-T; al*=smoothstep(3250.,2300.,t0); if(za<.001) return; float sc=al/max(1.-T,1e-4);
  gl_FragColor=vec4(L*sc,al); o1=vec4(zt/za*al*.01,al,0.,1.); }`;
/* zamansal birleştirme: komşuluk sınırına kırpılmış önceki kare */
const RESOLVE = `layout(location=1) out vec4 o1; varying vec2 vUv; uniform sampler2D c0, c1, h0, h1; uniform mat4 iP, cW, pV; uniform vec3 cp; uniform vec2 px; uniform float keep;
void main(){ vec4 c=texture2D(c0,vUv), z=texture2D(c1,vUv), lo=c, hi=c, s=c; 
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ if(x==0&&y==0) continue; vec4 q=texture2D(c0,vUv+vec2(float(x),float(y))*px); lo=min(lo,q); hi=max(hi,q); s+=q; z=z.g<.02?max(z,texture2D(c1,vUv+vec2(float(x),float(y))*px)):z; }
  s/=9.; float t=z.g>.002?z.r/z.g*100.:1200.; vec4 v=iP*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(mat3(cW)*(v.xyz/v.w)); vec4 q=pV*vec4(cp+d*t,1.); vec2 u=q.xy/q.w*.5+.5;
  float k=keep*step(0.,q.w)*step(max(abs(u.x-.5),abs(u.y-.5)),.5); vec4 a=mix(c,s,.5);
  if(k>0.){ vec4 e=(hi-lo)*.35; vec4 h=clamp(texture2D(h0,u),lo-e,hi+e); a=mix(a,h,k); z=mix(z,texture2D(h1,u),k*.8); }
  gl_FragColor=a; o1=z; }`;

export class Clouds {
  constructor(r, t3) {
    this.r = r; this.on = false; this.i = 0; this.fr = 0; this.keep = 0;
    this.s = new THREE.Scene(); this.c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s.add(this.q);
    const M4 = () => ({ value: new THREE.Matrix4() }), C = () => ({ value: new THREE.Color() }), mk = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    const iP = M4(), cW = M4(), cp = { value: new THREE.Vector3() }; this.sh = { iP, cW, cp };
    this.march = mk({ iP, cW, cp, sun: U.uSunDir, sunC: C(), cLit: C(), cDark: C(), t3: { value: t3 }, tN: U.tN, uCS: U.uCS, uCW: U.uCW, fr: { value: 0 }, steps: { value: 36 }, night: { value: 0 }, tm: U.uTime }, MARCH);
    this.res = mk({ iP, cW, cp, c0: { value: null }, c1: { value: null }, h0: { value: null }, h1: { value: null }, pV: M4(), px: { value: new THREE.Vector2() }, keep: { value: 0 } }, RESOLVE);
    /* sahne içindeki perde: rengi ve ağırlıklı ortalama derinliği yazar */
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: true, fog: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uSunDir: U.uSunDir, uFogSun: U.uFogSun, uFogH: U.uFogH, uFogX: U.uFogX, uFogR: U.uFogR, c0: { value: null }, c1: { value: null }, wh: { value: new THREE.Vector2(1, 1) }, iP, cW },
      vertexShader: `${THREE.ShaderChunk.fog_pars_vertex} varying vec4 vPz; void main(){ vFogW=vec3(0.); vPz=vec4(projectionMatrix[2][2],projectionMatrix[3][2],0.,0.); gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec4 vPz; uniform sampler2D c0,c1; uniform vec2 wh; uniform mat4 iP,cW; ${THREE.ShaderChunk.fog_pars_fragment}
        void main(){ vec2 u=gl_FragCoord.xy/wh; vec4 c=texture2D(c0,u); if(c.a<.004) discard; vec4 z=texture2D(c1,u); float t=z.r/max(z.g,.0001)*100.; vec4 v=iP*vec4(u*2.-1.,1.,1.); vec3 d=normalize(v.xyz/v.w); float vz=max(-d.z*t,1.);
          gl_FragDepth=clamp((-vPz.x*vz+vPz.y)/vz*.5+.5,0.,1.); vec3 k=gsFogV(c.rgb/c.a,mat3(cW)*d*t); float al=c.a*smoothstep(4.,45.,t); gl_FragColor=vec4(k*al,al); }`,
    });
    this.mesh = new THREE.Mesh(this.q.geometry, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false; this.pv = new THREE.Matrix4(); this.w0 = new THREE.Vector3();
  }
  /* div 0: kapalı (düşük kalitede eski tabela bulutlar) */
  size(w, h, div, steps) {
    if (this.rt) for (const t of this.rt) t.dispose(); this.rt = null; this.on = div > 0; this.mesh.visible = this.on; if (!this.on) return;
    const a = Math.max(8, Math.round(w / div)), b = Math.max(8, Math.round(h / div)); this.mat.uniforms.wh.value.set(w, h); this.res.uniforms.px.value.set(1 / a, 1 / b); this.march.uniforms.steps.value = steps; this.keep = 0;
    this.rt = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(a, b, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
  }
  set(m) {
    const u = this.march.uniforms, y0 = m.ceil + 14, n = clamp((m.puff - 5) / 21, 0, 1); u.sunC.value.set(m.sunCol).multiplyScalar(m.night ? 0.3 : 1); u.cLit.value.set(m.cloudLit); u.cDark.value.set(m.cloudDark); u.night.value = m.night || 0;
    U.uCS.value.set(y0, y0 + 165 + 45 * n, 0.60 - 0.075 * n, U.uCS.value.w); this.keep = 0;
  }
  cut() { this.keep = 0; }
  pass(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.s, this.c); }
  render(cam) {
    if (!this.on || !this.rt) return; const S = this.sh, r = this.r, ac = r.autoClear; r.autoClear = false; cam.updateMatrixWorld(); S.iP.value.copy(cam.projectionMatrixInverse); S.cW.value.copy(cam.matrixWorld); S.cp.value.copy(cam.position);
    U.uCW.value.set(U.uTime.value * 5.5, U.uTime.value * 2.4); this.fr = (this.fr + 1) % 64; this.march.uniforms.fr.value = this.fr;
    if (cam.position.distanceToSquared(this.w0) > 3600) this.keep = 0; this.w0.copy(cam.position);
    const [raw, A, B] = this.rt, to = this.i ? A : B, from = this.i ? B : A; this.i ^= 1; this.pass(this.march, raw); const u = this.res.uniforms;
    u.c0.value = raw.textures[0]; u.c1.value = raw.textures[1]; u.h0.value = from.textures[0]; u.h1.value = from.textures[1]; u.pV.value.copy(this.pv); u.keep.value = this.keep; this.pass(this.res, to);
    this.mat.uniforms.c0.value = to.textures[0]; this.mat.uniforms.c1.value = to.textures[1]; this.keep = 0.86; this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); r.autoClear = ac;
  }
}
