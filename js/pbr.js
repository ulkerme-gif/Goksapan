// pbr.js — fiziksel tabanlı (PBR) yüzey dokuları: açılışta GPU'da bir kez üretilir, dosya indirilmez
// Doku dizisi, katman başına RGBA: RG = normal eğimi, B = pürüzlülük, A = yükseklik (aynı zamanda ortam gölgesi)
// Katmanlar: 0 çim, 1 kaya, 2 kum, 3 kar, 4 toprak/çakıl, 5 taş kaplama ve asfalt
import { THREE } from './core.js';

const BAKE = `precision highp float; varying vec2 vUv; uniform float L, N;
vec2 h2(vec2 p, float k){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+k*.173); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p, float per, float k){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); 
  return mix(mix(h2(mod(i,per),k).x,h2(mod(i+vec2(1.,0.),per),k).x,f.x),mix(h2(mod(i+vec2(0.,1.),per),k).x,h2(mod(i+1.,per),k).x,f.x),f.y); }
float fb(vec2 u, float per, float k, int o){ float s=0., a=.5, w=0.; for(int i=0;i<7;i++){ if(i>=o) break; s+=a*vn(u*per,per,k+float(i)); w+=a; per*=2.; a*=.5; } return s/w; }
/* hücre: x en yakın, y kenar uzaklığı, z kimlik */
vec3 cell(vec2 u, float per, float k){ vec2 p=u*per, i=floor(p), f=fract(p); float a=9., b=9., id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)), q=mod(i+o,per); vec2 r=o+.1+.8*h2(q,k)-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=h2(q,k+5.).y; } else if(d<b) b=d; } a=sqrt(a); b=sqrt(b); return vec3(a,b-a,id); }
/* x: yükseklik 0..1, y: pürüzlülük */
vec2 srf(vec2 u){
  if(L<.5){ // çim: rastgele yönlere yatmış ince yapraklar
    float h=0.; for(int k=0;k<4;k++){ float K=float(k), per=22.+K*5.; vec2 q=u*per+K*3.7, c=floor(q), f=fract(q); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(float(x),float(y)), id=mod(c+o,per); vec2 r=h2(id,K*2.), e=h2(id,K*2.+11.); float a=r.x*6.2832; vec2 v=f-o-.2-.6*e; v=vec2(cos(a)*v.x+sin(a)*v.y,-sin(a)*v.x+cos(a)*v.y); v.y+=v.x*v.x*(e.y-.5)*.9; float l=v.x/.95, w=.115*(1.-l*l*.7); h=max(h,(.35+.65*r.y)*step(abs(l),1.)*(1.-l*l*.55)*max(0.,1.-v.y*v.y/(w*w))); } }
    h=h*.72+.28*fb(u,7.,2.,4); return vec2(h,.94-.20*h); }
  if(L<1.5){ // kaya: katmanlı kırıklar
    vec2 w=u+.05*vec2(fb(u,5.,1.,3)-.5,fb(u,5.,7.,3)-.5); vec3 a=cell(w,5.,2.), b=cell(w+.02*(fb(u,16.,3.,2)-.5),13.,4.); float r=1.-abs(fb(u,6.,11.,6)*2.-1.);
    float h=.30*a.z+.24*smoothstep(0.,.16,a.y)+.14*b.z+.12*smoothstep(0.,.12,b.y)+.30*r*r; h*=.72+.4*fb(u,32.,5.,3); return vec2(h,.58+.36*fb(u,12.,21.,4)); }
  if(L<2.5){ // kum: rüzgâr dalgacıkları ve taneler
    float wv=u.y*15.+1.7*fb(u,4.,3.,3)*2.; float t=fract(wv); float rp=t<.7?t/.7:(1.-t)/.3; rp=rp*rp*(3.-2.*rp); float g=vn(u*200.,200.,4.); return vec2(.16+rp*.52+g*.16+.12*fb(u,24.,8.,3),.80+.14*g); }
  if(L<3.5){ // kar: yumuşak tümsek, ince buz kabuğu
    float h=.62*fb(u,5.,3.,3)+.24*fb(u,20.,6.,3)+.10*vn(u*150.,150.,2.); return vec2(h,.42+.34*fb(u,18.,13.,3)); }
  if(L<4.5){ // toprak ve çakıl
    vec3 a=cell(u,20.,1.), b=cell(u+.3,44.,6.); float st=step(.62,a.z)*sqrt(max(0.,1.-a.x*a.x*5.)), s2=step(.5,b.z)*sqrt(max(0.,1.-b.x*b.x*5.)); float h=.34*fb(u,10.,2.,5)+.46*st+.24*s2; return vec2(h,mix(.93,.62,max(st,s2*.8))); }
  // asfalt/taş: sıkışmış mıcır ve ince çatlaklar
  vec3 a=cell(u,90.,2.), c=cell(u+.03*fb(u,9.,3.,3),4.,8.); float h=.55+.3*(1.-a.x)*a.z+.12*fb(u,14.,4.,3); h*=mix(.55,1.,smoothstep(0.,.018,c.y)); return vec2(h,.66+.24*fb(u,8.,2.,4)); }
void main(){ float e=1./N; vec2 s=srf(vUv); float a=srf(vUv+vec2(e,0.)).x, b=srf(vUv+vec2(0.,e)).x; float k=L<.5?.022:L<1.5?.085:L<2.5?.030:L<3.5?.040:L<4.5?.045:.022;
  vec2 g=-vec2(a-s.x,b-s.x)/e*k; g=g/sqrt(1.+dot(g,g)); gl_FragColor=vec4(g*.5+.5,s.y,s.x); }`;

export function bakePBR(R, N = 512) {
  const rt = new THREE.WebGLArrayRenderTarget(N, N, 6, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, type: THREE.UnsignedByteType });
  const t = rt.texture; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 6; t.colorSpace = THREE.NoColorSpace;
  const s = new THREE.Scene(), c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: { L: { value: 0 }, N: { value: N } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: BAKE });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q);
  for (let i = 0; i < 6; i++) { m.uniforms.L.value = i; R.setRenderTarget(rt, i); R.render(s, c); }
  R.setRenderTarget(null); m.dispose(); q.geometry.dispose(); return t;
}

/* Arazide kullanım. wA: çim, kaya, kum, kar ağırlığı; wB: toprak, kaplama. Sonuç: pR pürüzlülük, pH yükseklik, pN dünya uzayında normal sapması */
export const PBR = `
uniform mediump sampler2DArray tP; vec4 wA; vec2 wB; float wWet, pR, pH; vec3 pN;
vec4 pT(vec2 u, float l){ vec4 a=texture(tP,vec3(u,l)); 
#if GSQ>0
  vec4 b=texture(tP,vec3(mat2(.8,.6,-.6,.8)*u*.213,l)); a=vec4(a.rg*.62+b.rg*.38,a.ba*.55+b.ba*.45);
#endif
  return a; }
void pL(float w, float l, vec2 u, float k){ if(w<.03) return; vec4 t=pT(u,l); pN.xz+=(t.rg*2.-1.)*w*k; pR+=t.b*w; pH+=t.a*w; }
void pbrMix(vec3 p, vec3 n){ pN=vec3(0.); pR=0.; pH=0.; float W=dot(wA,vec4(1.))+wB.x+wB.y; if(W<.01){ pR=.85; pH=.5; return; } wA/=W; wB/=W;
  pL(wA.x,0.,p.xz*.26,.55); pL(wA.z,2.,p.xz*.11,.8); pL(wA.w,3.,p.xz*.055,.6); pL(wB.x,4.,p.xz*.13,1.); pL(wB.y,5.,p.xz*.16,.6);
  if(wA.y>.03){ vec3 b=pow(abs(n),vec3(4.)); b/=b.x+b.y+b.z; float s=.042; vec4 a=vec4(0.);
    if(b.x>.05){ vec4 t=pT(p.zy*s,1.); a+=vec4(0.,t.gr*2.-1.,0.)*b.x; pR+=t.b*b.x*wA.y; pH+=t.a*b.x*wA.y; }
    if(b.z>.05){ vec4 t=pT(p.xy*s,1.); a+=vec4(t.rg*2.-1.,0.,0.)*b.z; pR+=t.b*b.z*wA.y; pH+=t.a*b.z*wA.y; }
    if(b.y>.05){ vec4 t=pT(p.xz*s,1.); a+=vec4(t.r*2.-1.,0.,t.g*2.-1.,0.)*b.y; pR+=t.b*b.y*wA.y; pH+=t.a*b.y*wA.y; }
    pN+=a.xyz*wA.y*1.25; }
  pR=mix(pR,.16,wWet); }`;
