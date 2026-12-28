// sky.js — gökyüzü bir kez "pişirilir": atmosferik saçılım, yıldızlar ve yüksek bulutlar. Alçak bulutlar clouds.js içinde canlı hesaplanır.
import { THREE, U, rng, clamp } from './core.js';
import { SCATTER, INSCAT } from './atmo.js';
import { Clouds } from './clouds.js';

/* Döşenebilir 3B gürültü (Perlin + Worley) */
function noise3D(N = 40) {
  const d = new Uint8Array(N * N * N * 2), r = rng(9), C = 5, pts = [];
  for (let i = 0; i < C * C * C * 3; i++) pts.push(r());
  const G = []; for (let i = 0; i < 4096; i++) G.push(r() * 2 - 1);
  const val = (x, y, z, p) => { // değer gürültüsü, p periyotlu
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let fx = x - xi, fy = y - yi, fz = z - zi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const g = (a, b, c) => G[(((a % p) * 73 + (b % p) * 179 + (c % p) * 283 + p * 11) & 4095)];
    const L = (a, b, t) => a + (b - a) * t;
    return L(L(L(g(xi, yi, zi), g(xi + 1, yi, zi), fx), L(g(xi, yi + 1, zi), g(xi + 1, yi + 1, zi), fx), fy),
      L(L(g(xi, yi, zi + 1), g(xi + 1, yi, zi + 1), fx), L(g(xi, yi + 1, zi + 1), g(xi + 1, yi + 1, zi + 1), fx), fy), fz);
  };
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, w = z / N, i = (z * N * N + y * N + x) * 2;
    let f = 0, a = 0.5, p = 5; for (let o = 0; o < 3; o++) { f += val(u * p, v * p, w * p, p) * a; p *= 2; a *= 0.5; }
    let best = 9; const cx = Math.floor(u * C), cy = Math.floor(v * C), cz = Math.floor(w * C);
    for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let e = -1; e <= 1; e++) {
      const gx = (cx + e + C) % C, gy = (cy + b + C) % C, gz = (cz + c + C) % C, k = (gz * C * C + gy * C + gx) * 3;
      const dx = cx + e + pts[k] - u * C, dy = cy + b + pts[k + 1] - v * C, dz = cz + c + pts[k + 2] - w * C; best = Math.min(best, dx * dx + dy * dy + dz * dz);
    }
    d[i] = clamp(f * 0.75 + 0.5, 0, 1) * 255; d[i + 1] = clamp(1 - Math.sqrt(best) * 1.05, 0, 1) * 255;
  }
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RGFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}

const SKY_FS = `
precision highp float; precision highp sampler3D;
varying vec3 vP; uniform sampler3D t3; uniform sampler2D tN;
uniform vec3 zen, mid, hor, fogC, fogS, sun, sunC, cLit, cDark; uniform float cover, stars, aurora, sunSize, moon; uniform vec3 air;
${SCATTER}
${INSCAT}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float dens(vec3 p){ float h=(p.y-900.)/900.; if(h<0.||h>1.)return 0.;
  vec2 a=texture(t3,p*.00016).rg; float cov=texture2D(tN,p.xz*.000035).r;
  float d=a.r*.62+a.g*.55-(1.-cover)*.86+(cov-.5)*.75; d-=h*h*.42; d*=smoothstep(0.,.1,h);
  if(d<=0.)return 0.; vec2 b=texture(t3,p*.0009).rg; d-=(1.-(b.r*.5+b.g*.6))*.26; return max(d,0.)*2.6; }
vec3 aur(vec3 d){ vec3 c=vec3(0.); if(d.y<.04)return c;
  for(int i=0;i<34;i++){ float t=(.8+float(i)*.045)/(d.y*1.6+.35); vec2 p=d.xz*t*1.5; float w=texture2D(tN,p*.035+vec2(.13,.4)).r-.5; float n=texture2D(tN,vec2(p.x*.09+w*.7,p.y*.03+w*.35)).r;
    float r=pow(1.-clamp(abs(n-.5)*9.,0.,1.),2.); float f=float(i)/34.; c+=r*mix(vec3(.05,.95,.5),vec3(.45,.18,.95),f)*exp(-f*2.6)*.095; }
  return c*smoothstep(.04,.28,d.y)*smoothstep(1.,.55,d.y); }
void main(){
  vec3 d=normalize(vP); float y=d.y, s=max(dot(d,sun),0.);
  vec3 f=mix(fogC,fogS,gsMie(dot(d,sun)));
  vec3 c=mix(hor,mid,smoothstep(0.,.24,y)); c=mix(c,zen,smoothstep(.14,.8,y));
  c+=sunC*(pow(s,5.)*.10+pow(s,28.)*.20);
  if(air.x>0.) c=mix(c,min(atmo(d,sun,air.y)*air.z,vec3(1.9)),air.x); // atmosferik saçılım
  if(stars>0.&&y>0.){ vec3 q=d*190.; vec3 id=floor(q); float h=h31(id); vec3 o=fract(q)-.5; float st=smoothstep(.985,1.,h)*smoothstep(.22,.0,length(o)); c+=st*stars*mix(vec3(.7,.8,1.),vec3(1.,.85,.7),h31(id+7.))*2.2*smoothstep(.05,.4,y);
    float mw=texture2D(tN,d.xz*.4+.2).r*smoothstep(.42,.0,abs(dot(d,normalize(vec3(.5,.35,-.6))))); c+=mw*vec3(.10,.09,.20)*stars*smoothstep(.1,.5,y)*.7; }
  if(aurora>0.) c+=aur(d)*aurora*1.25;
  float disc;
  if(moon>.5){ disc=smoothstep(.99885,.9990,s); vec3 mo=vec3(.95,.97,1.1)*(.65+.6*texture2D(tN,d.xy*3.).r); c=mix(c,mo*2.2,disc); c+=sunC*(pow(s,300.)*.6); }
  else { disc=smoothstep(cos(.0085*sunSize),cos(.0068*sunSize),s); c+=sunC*(disc*26.+pow(s,900.)*4.+pow(s,160.)*.9); }
  if(y>.015){ // hacimsel bulutlar
    float t0=900./y, t1=min(1800./y,t0+5200.); float st=(t1-t0)/36.; float t=t0+st*h31(d*977.); float T=1.; vec3 L=vec3(0.);
    float ph=.55+1.5*pow(s,10.)+.35*pow(s,2.);
    for(int i=0;i<36;i++){ if(T<.03)break; vec3 p=d*t; float dn=dens(p);
      if(dn>.01){ float od=0.; for(int j=1;j<=4;j++) od+=dens(p+sun*float(j*j)*38.)*float(j)*38.*.0042; 
        float hh=(p.y-900.)/900.; float li=exp(-od)*.85+exp(-od*.25)*.22; vec3 e=mix(cDark,cLit,clamp(li,0.,1.)*(.72+.35*hh)); e+=sunC*li*ph*.16;
        float a=1.-exp(-dn*st*.0052); L+=e*a*T; T*=1.-a; }
      t+=st; }
    float far=1.-exp(-pow(t0*.000085,1.35)); L=mix(L,f*(1.-T),far); T=mix(T,1.,far*.35); 
    c=c*T+L;
  }
  c=mix(f,c,smoothstep(-.005,.085,y));
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}`;

const PUFF_FS = `
precision highp float; precision highp sampler3D;
varying vec2 vUv; uniform sampler3D t3; uniform vec3 sun, sunC, cLit, cDark;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float dens(vec3 p,float id){ float r=length(p*vec3(1.,1.75,1.4)+vec3(0.,.28,0.)); float base=1.-r*1.12; if(p.y<-.42)base-=(-.42-p.y)*4.; vec3 o=vec3(id*.37,id*.71,id*.13);
  vec2 a=texture(t3,p*.33+o).rg, b=texture(t3,p*1.15+o).rg; float d=base+(a.r*.7+a.g*.7-.62)*.95-(1.-(b.r*.5+b.g*.6))*.26; return max(d,0.); }
void main(){ vec2 g=vUv*2.; float id=floor(g.x)+floor(g.y)*2.+1.; vec2 q=(fract(g)*2.-1.)*1.02;
  float T=1.; vec3 L=vec3(0.); float st=2./40.; float z=-1.+st*h21(vUv*777.);
  for(int i=0;i<40;i++){ vec3 p=vec3(q.x,q.y,-z); float dn=dens(p,id); if(dn>.005){ float od=0.; for(int j=1;j<=5;j++) od+=dens(p+sun*float(j)*.11,id)*.11*7.; float li=exp(-od)*.9+exp(-od*.25)*.2;
      vec3 e=mix(cDark,cLit,clamp(li,0.,1.)*(.7+.3*(p.y+.5)))+sunC*li*.12; float a=1.-exp(-dn*st*13.); L+=e*a*T; T*=1.-a; } z+=st; }
  float ed=smoothstep(1.,.86,max(abs(q.x),abs(q.y))); gl_FragColor=vec4(L*ed,(1.-T)*ed); }`;

export class Sky {
  constructor(renderer, size) {
    this.r = renderer; this.size = size;
    this.t3 = noise3D(); this.vol = new Clouds(renderer, this.t3);
    this.scene = new THREE.Scene();
    const C = () => ({ value: new THREE.Color() });
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false,
      uniforms: { t3: { value: this.t3 }, tN: U.tN, zen: C(), mid: C(), hor: C(), fogC: C(), fogS: C(), sun: U.uSunDir, sunC: C(), cLit: C(), cDark: C(), cover: { value: 0.5 }, stars: { value: 0 }, aurora: { value: 0 }, sunSize: { value: 1 }, moon: { value: 0 }, air: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY_FS,
    });
    this.scene.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), this.mat));
    this.cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cam = new THREE.CubeCamera(0.1, 50, this.cube);
    this.pm = new THREE.PMREMGenerator(renderer);
    this.puffRT = new THREE.WebGLRenderTarget(size > 300 ? 1024 : 512, size > 300 ? 1024 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
    this.puffMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: { t3: { value: this.t3 }, sun: U.uSunDir, sunC: C(), cLit: C(), cDark: C() }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: PUFF_FS });
    this.quadScene = new THREE.Scene(); this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.puffMat); q.frustumCulled = false; this.quadScene.add(q);
    this.initClouds();
  }
  bake(m) {
    const u = this.mat.uniforms, p = this.puffMat.uniforms;
    U.uSunDir.value.copy(m.sun);
    u.zen.value.set(m.zen); u.mid.value.set(m.mid); u.hor.value.set(m.hor); u.fogC.value.copy(m.fogC); u.fogS.value.copy(m.fogS); u.air.value.set(m.air.w, m.air.turb, m.air.sk); u.sunC.value.set(m.sunCol);
    u.cLit.value.set(m.cloudLit); u.cDark.value.set(m.cloudDark); u.cover.value = m.cloud - 0.05; u.stars.value = m.stars; u.aurora.value = m.aurora; u.sunSize.value = m.sunSize; u.moon.value = m.moon || 0;
    p.sunC.value.set(m.sunCol).multiplyScalar(m.night ? 0.3 : 1); p.cLit.value.set(m.cloudLit); p.cDark.value.set(m.cloudDark);
    const tm = this.r.toneMapping; this.r.toneMapping = THREE.NoToneMapping;
    this.cam.update(this.r, this.scene);
    this.r.setRenderTarget(this.puffRT); this.r.render(this.quadScene, this.quadCam); this.r.setRenderTarget(null);
    this.r.toneMapping = tm;
    U.tSky.value = this.cube.texture;
    if (this.env) this.env.dispose();
    this.env = this.pm.fromCubemap(this.cube.texture);
    this.map = m; this.vol.set(m); this.layClouds();
    return { bg: this.cube.texture, env: this.env.texture };
  }
  /* Yalnız düşük kalitede: güneşe göre ışıklandırılmış tabela bulutlar (billboard) */
  initClouds() {
    const N = 64, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2);
    g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv;
    this.off = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); this.par = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2);
    this.off.setUsage(THREE.DynamicDrawUsage); g.setAttribute('off', this.off); g.setAttribute('par', this.par);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tP: { value: this.puffRT.texture }, uSunDir: U.uSunDir, uFogSun: U.uFogSun, uFogH: U.uFogH, uFogX: U.uFogX, uFogR: U.uFogR },
      vertexShader: `attribute vec4 off; attribute vec2 par; varying vec2 vUv; varying float vA; ${THREE.ShaderChunk.fog_pars_vertex}
        void main(){ vec4 mvPosition=viewMatrix*vec4(off.xyz,1.); float dz=-mvPosition.z; vec2 k=position.xy*off.w*vec2(par.y,.8); vA=smoothstep(8.,70.,dz-off.w*.25);
        mvPosition.xy+=k; gl_Position=projectionMatrix*mvPosition; vec2 t=vec2(mod(par.x,2.),floor(par.x*.5)); vUv=(uv*.96+.02+t)*.5; ${THREE.ShaderChunk.fog_vertex} }`,
      fragmentShader: `uniform sampler2D tP; varying vec2 vUv; varying float vA; ${THREE.ShaderChunk.fog_pars_fragment}
        void main(){ vec4 c=texture2D(tP,vUv)*vA*.94; if(c.a<.004)discard; vec3 k=c.rgb/max(c.a,.001); k=gsFog(k); gl_FragColor=vec4(k*c.a,c.a); }`,
    });
    this.clouds = new THREE.Mesh(g, mat); this.clouds.frustumCulled = false; this.clouds.renderOrder = 5; this.N = N; this.list = [];
  }
  layClouds() {
    const r = rng(this.map.i * 31 + 5); this.list = [];
    for (let i = 0; i < this.map.puff * 2; i++) this.list.push({ x: (r() * 2 - 1) * 1500, z: r() * 3600, y: this.map.ceil + 5 + r() * 130, s: 55 + r() * 95, t: (r() * 4) | 0, a: (r() < 0.5 ? -1 : 1) * (1.2 + r() * 0.7) });
    this.clouds.geometry.instanceCount = this.list.length;
  }
  update(d, cam) {
    const L = this.list; this.clouds.visible = !this.vol.on; if (!L.length || this.vol.on) return;
    for (const c of L) { while (d - c.z > 260) c.z += 3600; while (c.z - d > 3340) c.z -= 3600; c.q = c.z - d; }
    L.sort((a, b) => b.q - a.q); // uzaktan yakına
    L.forEach((c, i) => { this.off.setXYZW(i, c.x, c.y, -c.z, c.s); this.par.setXY(i, c.t, c.a); });
    this.off.needsUpdate = this.par.needsUpdate = true;
  }
}
