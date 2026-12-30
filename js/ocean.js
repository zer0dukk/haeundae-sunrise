// 바다: 먼바다 너울 + 해안으로 밀려와 부서지는 파도 + 모래 위로 오르내리는 물자락
import * as THREE from 'three';
import { G, GLSL, C, shoreV, LOW, SAFE } from './core.js';

const WAVE = /* glsl */`
const float SL=17.,SC=3.1;
float wob(float x){return .42*sin(x*.017+.6)+.26*sin(x*.043+uTime*.02)+.10*sin(x*.13+1.);}
// 해안 파도. 반환: 높이, 위상 f, 파도 번호, 세기
vec4 surf(float x,float d){float ph=d/SL*(1.+.25*exp(-d*.03))+uTime*SC/SL+wob(x);float id=floor(ph),f=ph-id;
 float s=.55+.6*h11(id*7.7)+.0;float xm=.55+.45*sin(x*.021+id*2.4)*sin(x*.0083-id*1.1);
 float A=.95*s*(.45+.75*xm)*(1.-smoothstep(45.,120.,d))*smoothstep(-2.,20.,d);
 float g=f-.5;float pr=exp(-g*g/(g<0.?.0055:.030));
 return vec4(A*pr,f,id,s*(.4+.8*xm));}
float swash(float x){float q=fract(uTime*SC/SL+wob(x)+.45);float id=floor(uTime*SC/SL+wob(x)+.45);float r=q<.32?sin(q/.32*1.5708):1.-smoothstep(.32,1.,q);return (.16+.30*h11(id*3.1)+.05*sin(x*.27+id)+.03*sin(x*.71))*r-.06;}
vec3 sw(vec2 p,vec2 k,float a,float t){float l=length(k),w=sqrt(9.8*l);float q=dot(p,k)-t*w;return vec3(a*sin(q),a*cos(q)*k);}
vec3 swell(vec2 p,float fd){vec3 r=vec3(0);float t=uTime;
 r+=sw(p,vec2(.012,-.075),.26,t);r+=sw(p,vec2(-.05,-.12),.15,t);r+=sw(p,vec2(.12,-.17),.085,t);r+=sw(p,vec2(-.23,-.22),.045,t)*fd;r+=sw(p,vec2(.22,-.45),.028,t)*fd;return r;}
`;
const vs = /* glsl */`
attribute float aD; varying vec3 vW; varying float vDd; ${GLSL}${WAVE}
void main(){vec3 p=position;float d=aD;float dist=length(p-cameraPosition);
 float far=smoothstep(25.,130.,d);float fd=1.-smoothstep(200.,700.,dist);
 float y=swell(p.xz,fd).x*far*(1.-smoothstep(1500.,4000.,dist))+surf(p.x,d).x;y+=swash(p.x)*(1.-smoothstep(0.,14.,d));
 p.y=y;vW=p;vDd=d;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const fs = /* glsl */`
varying vec3 vW; varying float vDd; ${GLSL}${WAVE}
uniform vec4 uLP[14];uniform vec3 uLC[14];
float ig(vec2 p){return h21(p);}
void main(){
 float d=vDd;vec2 p=vW.xz;vec3 E=cameraPosition-vW;float dist=length(E);vec3 V=E/dist;
 float bed=cSand(p);float dep=vW.y-bed;if(dep<0.||(d<-30.))discard;
 float far=smoothstep(25.,130.,d),fd=1.-smoothstep(200.,700.,dist);
 // 법선: 너울 + 해안파도 기울기 + 잔물결
 vec2 g=swell(p,fd).yz*far*(1.-smoothstep(1500.,4000.,dist));
 vec4 s0=surf(p.x,d);float e=.35;g.y+=(surf(p.x,d+e).x-s0.x)/e;g.x+=(surf(p.x+1.,d).x-s0.x)*.8;
 float shal=smoothstep(.0,1.4,dep);
 vec2 r1=texture2D(uNoise,p*.031+uTime*vec2(.006,-.012)).ba-.5,r2=texture2D(uNoise,p*.083+uTime*vec2(-.017,-.013)).ba-.5,r3=texture2D(uNoise,p*.0067+uTime*vec2(.0014,-.002)).ba-.5;
 float gust=texture2D(uNoise,p*.0017+uTime*.0006).r;
 g+=(r1*.42+r2*.30*(1.-smoothstep(30.,220.,dist)))*(.25+.75*shal)*(.55+.9*gust)*(1.-.65*smoothstep(150.,1800.,dist))+r3*.30*far*(.5+gust);
 vec3 N=normalize(vec3(-g.x,1.,-g.y));
 float sig=mix(.018,.062,smoothstep(20.,900.,dist))*(.6+.8*gust);
 float nv=clamp(dot(N,V),.02,1.);
 vec3 R=reflect(-V,N);R.y=abs(R.y)+sig*1.1*(1.-nv);R=normalize(R);
 float F=.02+.98*pow(1.-nv,5.)/(1.+9.*sig);
 vec3 refl=skyL(R);
 // 구름을 약하게 반사
 vec2 cp=R.xz/(R.y+.10);float cn=texture2D(uNoise,cp*.063+vec2(uTime*.0009,uTime*.0004)).r;refl=mix(refl,uCloudSun*.035+uAmb*.7,smoothstep(mix(.72,.42,uCloud),1.,cn)*.5*smoothstep(.02,.2,R.y));
 // 태양 반짝임
 vec3 H=normalize(V+uSunDir);float ch=clamp(dot(N,H),1e-3,1.),t2=(1.-ch*ch)/(ch*ch);float al=sig*1.25+.0025;
 float D=exp(-t2/al)/(3.1416*al*ch*ch*ch*ch);float Fh=.02+.98*pow(clamp(1.-dot(V,H),0.,1.),5.);
 float spark=mix(1.,smoothstep(.35,.95,texture2D(uNoise,p*.9+uTime*.21).r)*2.3,1.-smoothstep(5.,140.,dist));
 vec3 spec=uSunCol*min(D*Fh/(4.*max(nv,.12)),40.)*spark*smoothstep(-.01,.02,uSunDir.y)*mix(.06,.32,smoothstep(.0,.12,uSunDir.y));
 // 달빛 길과 물에 비친 도시 불빛
 if(uNight>.02){vec3 Hm=normalize(V+uMoon);float cm=clamp(dot(N,Hm),1e-3,1.),tm=(1.-cm*cm)/(cm*cm);float Dm=exp(-tm/al)/(3.1416*al*cm*cm*cm*cm);float Fm=.02+.98*pow(clamp(1.-dot(V,Hm),0.,1.),5.);
  spec+=vec3(.82,.90,1.)*uNight*uNight*uNight*min(Dm*Fm/(4.*max(nv,.12)),30.)*spark*.075;
  float rl=length(R.xz);vec2 rh=R.xz/rl;float re=R.y/rl;vec3 ls=vec3(0.);
  for(int i=0;i<14;i++){vec2 l=uLP[i].xy-p;float ld=length(l);l/=ld;float c=dot(rh,l);if(c>.8){float az=rh.x*l.y-rh.y*l.x,w=uLP[i].z/ld+.010,top=uLP[i].w/ld;ls+=uLC[i]*exp(-az*az/(w*w))*(1.-smoothstep(top*.6,top*1.25+.03,re));}}
  spec+=ls*uNight*(.35+.65*F)*(.5+.9*spark*.6);}
 // 물속 산란
 vec3 irr=uAmb*2.6+uSunCol*max(uSunDir.y,.0)*.35;
 vec3 deep=vec3(.004,.030,.044),mid=vec3(.018,.082,.090),sh=vec3(.11,.185,.150);
 vec3 body=mix(mix(sh,mid,smoothstep(.2,2.2,dep)),deep,smoothstep(2.,8.5,dep));
 float back=pow(max(dot(-V,normalize(vec3(uSunDir.x,.05,uSunDir.z))),0.),3.);
 body*=irr;body+=vec3(.03,.20,.16)*s0.x*(uAmb*1.2+uSunCol*.10*back)*smoothstep(.15,.7,s0.x);
 float a=1.-exp(-dep*mix(1.25,.7,shal));
 // 포말
 float n1=texture2D(uNoise,p*vec2(.11,.16)+vec2(0.,uTime*.012)).r,n2=texture2D(uNoise,p*.37+vec2(uTime*.01,uTime*.03)).g,n3=texture2D(uNoise,p*1.3).r;
 float lace=n2*.62+n3*.26+n1*.25;
 float br=smoothstep(27.,15.,d+8.*(n1-.5)-9.*(s0.w-.7));float f=s0.y;
 float crest=smoothstep(.40,.475,f)*(1.-smoothstep(.50,.62,f))*br;
 float trail=smoothstep(.47,.52,f)*(1.-smoothstep(.55,1.05,f))*br*smoothstep(1.,6.,d);
 float foam=clamp(crest*smoothstep(.18,.42,lace)*1.15,0.,1.);
 foam=max(foam,smoothstep(1.03-trail*.72,1.22-trail*.72,lace+.18)*.85);
 float low=(1.-smoothstep(4.,24.,d));foam=max(foam,low*smoothstep(.70,.86,lace)*.55);
 float edge=(1.-smoothstep(.0,.05+.05*n1,dep));float rim=edge*smoothstep(.0,.012,dep);
 foam=max(foam,rim*smoothstep(.30,.62,lace)*.95);
 float cap=smoothstep(.80,.93,gust*.42+n1*.36+n2*.30)*far*(1.-smoothstep(250.,900.,dist));foam=max(foam,cap*.5);
 vec3 fc=(uAmb*2.9+uSunCol*(.10+.26*max(uSunDir.y,0.)))*vec3(.92,.95,.96)*(.72+.36*n3);
 fc+=vec3(1.,.82,.58)*.035*uNight*(1.-smoothstep(0.,60.,d));body+=vec3(.9,.7,.45)*.004*uNight*(1.-smoothstep(0.,90.,d));
 float al2=clamp(a+F*(1.-a),0.,1.);vec3 col=body*a*(1.-F)+refl*F+spec;
 col*=smoothstep(0.,.02,dep);al2*=smoothstep(0.,.02,dep);
 col=mix(col,fc,foam);al2=mix(al2,1.,foam);
 vec3 fo=aerial(vec3(0.),vW);float tr=exp(-dist*uFog);
 gl_FragColor=vec4(col*tr+fo*al2,clamp(al2,0.,1.));${SAFE}}`;

export function makeOcean(scene) {
  const xs = [], ds = [];
  for (let x = -560; x <= 560; x += LOW ? 6 : 4) xs.push(x); let s = 4, x = 560; while (x < 30000) { x += s; s *= 1.22; xs.push(x); xs.unshift(-x); }
  for (let d = -16; d < 60; d += LOW ? 1.3 : 0.95) ds.push(d); s = 1; x = 60; while (x < 45000) { ds.push(x); x += s; s *= LOW ? 1.16 : 1.11; }
  const nx = xs.length, nd = ds.length, p = new Float32Array(nx * nd * 3), a = new Float32Array(nx * nd), idx = [];
  for (let j = 0; j < nd; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; p[k * 3] = xs[i]; p[k * 3 + 2] = C(xs[i]) + shoreV(xs[i]) + ds[j]; a[k] = ds[j]; if (i < nx - 1 && j < nd - 1) idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aD', new THREE.BufferAttribute(a, 1)); g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ uniforms: G, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 10; scene.add(o); return o;
}
