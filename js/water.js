// water.js — dalga gölgelendiricisi: Gerstner dalgaları (tepe sivri, çukur geniş), köpük, tepeden sızan ışık ve GGX güneş parıltısı
// Uzun dalgalar köşeleri oynatır; hepsinin eğimi piksel başına toplanır. Dalga boyu ne kadarsa hızı odur (derin su: ω² = g·k).
import { THREE, U, COVER, GFX } from './core.js';

/* [yön°, dalga boyu m, yükseklik m, diklik] */
const WAVES = [[14, 68, 0.85, 0.8], [-27, 43, 0.6, 0.8], [47, 30, 0.40, 0.85], [-6, 19, 0.27, 0.9], [-52, 12.5, 0.18, 0.9], [29, 7.6, 0.105, 0.9], [-38, 4.7, 0.062, 0.9]];
const row = WAVES.map(([a, L, A, Q]) => { const k = (Math.PI * 2) / L, r = (a * Math.PI) / 180, f = (v) => v.toFixed(6); return `vec4(${f(Math.sin(r) * k)},${f(-Math.cos(r) * k)},${f(A)},${f(Math.sqrt(9.81 * k))})`; });
const Q = WAVES.map((w) => w[3]);
/* faz: dot(k,p) - ωt. Türevler açık yazılır, sonlu fark yok */
const vert = row.slice(0, 3).map((w, i) => `{ vec4 w=${w}; float ph=dot(w.xy,p)-w.w*t, c=cos(ph); o.y+=w.z*sin(ph); o.xz+=normalize(w.xy)*w.z*${Q[i].toFixed(2)}*c; }`).join('\n');
const frag = (n) => row.slice(0, n).map((w, i) => `{ vec4 w=${w}; float fd=1.-smoothstep(.12,.45,px/${WAVES[i][1].toFixed(1)}); float ph=dot(w.xy,p${i > 1 ? '+warp' : ''})-w.w*t, s=sin(ph), c=cos(ph); g+=w.xy*w.z*c*fd; h+=w.z*s; j+=${Q[i].toFixed(2)}*length(w.xy)*w.z*s*fd; lost+=.5*dot(w.xy,w.xy)*w.z*w.z*(1.-fd*fd); }`).join('\n');

export function waterMat(m, lit) {
  const n = GFX.q > 1 ? 7 : GFX.q ? 6 : 4;
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...U, deep: { value: new THREE.Color(m.water.deep) }, shal: { value: new THREE.Color(m.water.shal) }, foam: { value: m.water.foam }, refl: { value: m.water.ref }, ice: { value: m.water.ice || 0 }, sunC: { value: new THREE.Color(m.sunCol) }, clC: { value: new THREE.Color(m.cloudLit).multiplyScalar(m.night ? 0.5 : 0.92) }, lit: { value: lit }, night: { value: m.night || 0 }, calm: { value: m.water.calm ?? 1 }, wv: { value: (m.water.ice ? 0 : 1) * (m.water.wave ?? (m.water.calm ? 0.45 : 1)) } },
    vertexShader: `attribute float depth; uniform float uTime, wv; varying float vD, vH; varying vec3 vW; varying vec2 vP; ${THREE.ShaderChunk.fog_pars_vertex}
      void main(){ vD=depth; vec4 w=modelMatrix*vec4(position,1.); vec2 p=w.xz; vP=p; float t=uTime; vec3 o=vec3(0.);
        ${vert}
        float k=wv*smoothstep(.4,6.5,depth)*(1.-smoothstep(700.,1500.,length(w.xyz-cameraPosition))); o*=k; vH=o.y; w.xyz+=o; vW=w.xyz; vec4 mvPosition=viewMatrix*w; gl_Position=projectionMatrix*mvPosition; ${THREE.ShaderChunk.fog_vertex} }`,
    fragmentShader: `varying float vD, vH; varying vec3 vW; varying vec2 vP; uniform sampler2D tN; uniform samplerCube tSky; uniform float uTime, foam, refl, ice, lit, night, calm, wv; uniform vec3 deep, shal, sunC, clC; ${THREE.ShaderChunk.fog_pars_fragment} ${COVER}
      void main(){ if(vD<-.6)discard; vec2 p=vP; vec3 V=normalize(vFogW); float dist=length(vFogW), px=max(length(dFdx(vP)),length(dFdy(vP)));
        float t=uTime, tt=uTime*(1.-ice); vec2 g=vec2(0.); float h=0., j=0., lost=0.;
        vec2 gu=textureLod(tN,vP*.0041+t*.002,2.).ra; float gust=.45+1.15*gu.x; vec2 warp=(textureLod(tN,vP*.0016+.21,3.).ra-.5)*22.; // esinti: dalga her yerde aynı değil
        ${frag(n)}
        g*=gust; h*=gust; j*=gust;
        float sh=wv*smoothstep(.1,5.,vD); g*=sh; h*=sh; j*=sh; lost*=sh*sh;
        vec4 a=texture2D(tN,p*.011+tt*vec2(.010,.006)), b=texture2D(tN,p*.037-tt*vec2(.015,.010)), c=mix(vec4(.5),texture2D(tN,mat2(.8,.6,-.6,.8)*p*.067+tt*vec2(.022,.017)),1.-.75*smoothstep(60.,420.,dist)), e=mix(vec4(.5),texture2D(tN,mat2(.6,-.8,.8,.6)*p*.19-tt*vec2(.05,.03)),1.-smoothstep(25.,190.,dist));
        float k=mix(.26,.06,smoothstep(80.,1400.,dist))*(1.-ice*.75)*calm; vec2 mic=vec2((a.r-b.r)*.45+(c.r-.5)*.6+(e.r-.5)*.8,(a.a-b.a)*.45+(c.a-.5)*.5+(e.a-.5)*.7)*k;
        vec3 N=normalize(vec3(mic.x-g.x,1.,mic.y-g.y));
        float al2=clamp(.0035+lost*1.6+.010*smoothstep(150.,1600.,dist),.0035,.05); // piksele sığmayan dalgalar pürüzlülüğe dönüşür
        vec3 R=reflect(V,N); R.y=abs(R.y); float nv=clamp(dot(-V,normalize(mix(N,vec3(0.,1.,0.),calm<.99?.45:0.))),0.,1.); float fr=.02+.98*pow(1.-nv,5.)/(1.+al2*18.); fr*=refl;
        if(calm<.99) R=normalize(vec3(R.x,max(R.y,.0)*.8+.12,R.z)); vec3 sky=textureCube(tSky,R,calm<.99?2.6:smoothstep(60.,900.,dist)*2.5).rgb; sky=min(sky,vec3(5.));
        if(R.y>.03){ float cv=gsCover(vW.xz+R.xz/R.y*(uCS.x+50.))*smoothstep(.03,.16,R.y); sky=mix(sky,clC,cv*.62); }
        float dp=max(vD,0.); vec3 col=mix(shal,deep,1.-exp(-dp*.24))*lit*(.90+.2*a.r)*clamp(1.+dot(N.xz,normalize(uSunDir.xz+1e-4))*2.6*sh+h*.22,.45,1.7); // dalganın güneşe bakan yüzü açık, sırtı koyu
        float crest=clamp(h*.42+.32,0.,1.); vec3 L=uSunDir; float thru=pow(max(dot(V,normalize(L+vec3(0.,-.25,0.))),0.),3.);
        col+=shal*sunC*lit*(thru*.85+.10)*crest*crest*sh*(1.-ice)*(night>.5?0.:1.); // tepelerden sızan ışık
        if(ice>.5){ float cr=smoothstep(.80,.93,b.a)+.6*smoothstep(.82,.95,c.a); vec3 sn=vec3(.78,.86,.96)*lit; col=mix(col,sn*1.1,clamp(cr*.5+smoothstep(.48,.62,a.r)*.75,0.,1.)); fr*=.55; }
        vec3 H=normalize(L-V); float nh=max(dot(N,H),0.), dn=nh*nh*(al2-1.)+1.; float sp=al2/(3.1416*dn*dn)*(.02+.98*pow(1.-max(dot(H,L),0.),5.))*.25; sp=min(sp*(night>.5?1.4:5.5),7.)*(1.-ice*.7)*smoothstep(-.02,.08,L.y);
        vec3 o=mix(col,sky,clamp(fr,0.,1.))+sunC*sp;
        if(night>.5){ float hu=texture2D(tN,vec2(p.x*.0075,p.y*.0009)).r; vec3 nc=mix(vec3(1.,.12,.5),vec3(.08,.65,1.),smoothstep(.40,.60,hu)); nc=mix(nc,vec3(1.,.55,.16),smoothstep(.56,.70,texture2D(tN,vec2(p.x*.013+.4,p.y*.0013)).r)); float gl=smoothstep(.46,.74,texture2D(tN,vec2(p.x*.031+(b.r-.5)*.05+g.x*.12,p.y*.0021)).r)*(.25+.95*smoothstep(.40,.66,a.r*.4+b.r*.35+c.r*.25)); o+=nc*gl*.85*(.3+.7*smoothstep(12.,2.,vD)); }
        float w=sin(dp*2.2-uTime*1.3+a.r*9.)*.5+.5; float fo=foam*(smoothstep(1.7,.1,dp)*(.35+.65*w)+smoothstep(.45,.0,dp))*smoothstep(.36,.62,c.g*.5+b.a*.5);
        float br=smoothstep(.17,.42,j)*smoothstep(.42,.66,e.a*.45+c.b*.30+e.b*.35)*(1.-smoothstep(250.,1000.,dist)); fo+=foam*br*.7*step(ice,.5); // kırılan tepeler
        o=mix(o,vec3(.93)*lit*1.3,clamp(fo,0.,1.)*(1.-ice));
        float al=clamp(1.-exp(-dp*mix(.55,3.,ice))+fr*.8+fo,0.,1.)*smoothstep(-.6,.05,vD);
        gl_FragColor=vec4(gsFog(o),al); }`,
  });
}
