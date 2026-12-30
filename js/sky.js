// 하늘: 대기 산란을 CPU 에서 계산해 작은 표(LUT)로 만들고 하늘, 안개, 바다 반사가 함께 쓴다
import * as THREE from 'three';
import { G, GLSL, LOW, SAFE, clamp, sstep, lerp } from './core.js';

const RE = 6371e3, RA = 6451e3, BR = [5.8e-6, 13.5e-6, 33.1e-6], BM = 5e-6, OZ = [0.65e-6, 1.88e-6, 0.085e-6], HR = 8000, HM = 1200, N = 64, SUN = 20;
const hitR = (y, mu, R) => { const b = y * mu, q = b * b - y * y + R * R; return q < 0 ? -1 : -b + Math.sqrt(q); };
const hitsGround = (r, mu) => mu < 0 && r * r * (1 - mu * mu) < RE * RE;
function optical(r, mu, n) { const L = hitR(r, mu, RA), ds = L / n; let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const t = (i + 0.5) * ds, h = Math.sqrt(r * r + t * t + 2 * r * mu * t) - RE; a += Math.exp(-h / HR) * ds; b += Math.exp(-h / HM) * ds; c += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds; } return [a, b, c]; }
export function transmit(alt, mu) { const r = RE + alt; if (hitsGround(r, mu)) return [0, 0, 0]; const o = optical(r, mu, 24); return BR.map((b, i) => Math.exp(-b * o[0] - BM * 1.1 * o[1] - OZ[i] * o[2])); }

const data = new Uint16Array(N * N * 4), lut = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
lut.minFilter = lut.magFilter = THREE.LinearFilter; G.uSky.value = lut;

function scatter(dx, dy, dz, sun) {
  const r0 = RE + 30, L = hitR(r0, dy, RA), n = 26, nu = dx * sun.x + dy * sun.y + dz * sun.z, out = [0, 0, 0];
  const pr = 0.0596831 * (1 + nu * nu), g = 0.8, pm = 0.1193662 * (1 - g * g) * (1 + nu * nu) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * nu, 1.5));
  let oa = 0, ob = 0, oc = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const t1 = L * Math.pow((i + 1) / n, 2), ds = t1 - prev, t = (t1 + prev) / 2; prev = t1;
    const y = r0 + dy * t, r = Math.sqrt(r0 * r0 + t * t + 2 * r0 * dy * t), h = r - RE, a = Math.exp(-h / HR) * ds, b = Math.exp(-h / HM) * ds, c = Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds;
    oa += a; ob += b; oc += c;
    const mu = clamp((dx * t * sun.x + y * sun.y + dz * t * sun.z) / r, -1, 1), sh = hitsGround(r, mu), o = sh ? null : optical(r, mu, 7);
    const ms = 0.055 * sstep(-0.16, 0.25, mu);
    for (let k = 0; k < 3; k++) {
      const Tv = Math.exp(-BR[k] * oa - BM * 1.1 * ob - OZ[k] * oc);
      if (o) out[k] += Tv * Math.exp(-BR[k] * o[0] - BM * 1.1 * o[1] - OZ[k] * o[2]) * (BR[k] * a * pr + BM * b * pm);
      out[k] += Tv * (BR[k] * a + BM * b) * ms * [0.75, 0.9, 1.1][k];
    }
  }
  return out.map(v => v * SUN);
}

// 부산(북위 35.16, 1월 1일) 태양 위치. 해운대 백사장은 대략 방위각 155도를 바라본다
const RISE = 7 + 32 / 60, NOON = 12 + 27 / 60;
export function sunAt(hour, dir = new THREE.Vector3()) {
  const la = 35.16 * Math.PI / 180, de = -23.0 * Math.PI / 180, H = (hour - NOON) * 15 * Math.PI / 180;
  const alt = Math.asin(Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(H)) + 0.0145; // 대기 굴절 포함
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(de) * Math.cos(la)) + Math.PI, rel = az - 155 * Math.PI / 180; // 바다 정면 기준, + 가 서쪽
  return dir.set(-Math.sin(rel) * Math.cos(alt), Math.sin(alt), Math.cos(rel) * Math.cos(alt));
}

const domeFrag = /* glsl */`
varying vec3 vD; uniform float uEnv; ${GLSL}
float cl(vec2 p){vec2 w=vec2(uTime*.0009,uTime*.0004);float a=texture2D(uNoise,p*.021+w).r,b=texture2D(uNoise,p*vec2(.055,.09)+w*2.+a*.05).r,c=texture2D(uNoise,p*.23-w).r;return a*.6+b*.3+c*.13;}
void main(){vec3 d=normalize(vD);vec3 dd=d;d.y=max(d.y,0.);d=normalize(d);vec3 c=skyL(d);
 float up=max(dd.y,0.);float cs=dot(d,uSunDir);
 // 별
 if(uNight>.02&&uEnv<.5){vec3 q=d*190.;vec3 g=floor(q);float s=h21(g.xy+g.z*17.3);float tw=.6+.4*sin(uTime*2.+s*900.);vec3 st=step(.9955,s)*smoothstep(.45,.0,length(fract(q)-.5))*tw*(.3+2.4*fract(s*7919.))*mix(vec3(1.,.86,.7),vec3(.75,.87,1.),fract(s*3571.));
  vec3 q2=d*420.;vec3 g2=floor(q2);float s2=h21(g2.xy*1.3+g2.z*7.7);st+=step(.994,s2)*smoothstep(.5,.0,length(fract(q2)-.5))*.55;
  float mw=exp(-pow(dot(d,normalize(vec3(.62,-.25,.45)))*4.2,2.))*(.45+.9*texture2D(uNoise,d.xy*.6+d.z*.3).r);st+=mw*vec3(.10,.11,.15);
  c+=st*uNight*uNight*smoothstep(.03,.35,up)*.05;
  // 도시 쪽 하늘의 불그스름한 빛
  c+=vec3(1.,.56,.30)*uNight*smoothstep(.35,-.75,d.z)*(.014*exp(-up*7.)+.0035*exp(-up*2.));
  // 달과 달무리
  float mc=dot(d,uMoon);vec3 mx=normalize(cross(vec3(0.,1.,0.),uMoon)),my=cross(uMoon,mx);vec2 mu=vec2(dot(d,mx),dot(d,my))/.0165;float ml=length(mu);
  float disc=smoothstep(1.,.93,ml)*step(0.,mc);float cr=texture2D(uNoise,mu*.11+.4).r*.6+texture2D(uNoise,mu*.31+.1).r*.4;
  c=max(c,vec3(1.,.95,.84)*(.16+.12*smoothstep(.35,.65,cr))*disc*uNight);
  c+=vec3(.75,.85,1.)*uNight*(pow(max(mc,0.),1400.)*.030+pow(max(mc,0.),120.)*.008+pow(max(mc,0.),14.)*.0022);}
 // 구름: 높은 권운 + 수평선의 낮은 구름
 vec2 p=d.xz/(d.y+.10);float n=cl(p*3.);vec2 sd=normalize(uSunDir.xz)*.35;float n2=cl((p+sd)*3.);
 float cov=mix(.72,.42,uCloud);float den=smoothstep(cov,cov+.26,n)*smoothstep(.015,.16,up);
 float lit=clamp(.55+(n-n2)*3.2,0.,1.4);float ph=.35+1.6*pow(max(cs,0.),6.)+3.*pow(max(cs,0.),60.);
 vec3 cc=uCloudSun*lit*ph*.075+uAmb*(.5+.35*lit)+vec3(.8,.88,1.)*uNight*lit*.012*pow(max(dot(d,uMoon),0.),10.)+vec3(1.,.58,.34)*uNight*.0075*smoothstep(.5,-.8,d.z)*lit;
 float az=atan(d.x,d.z);float bn=texture2D(uNoise,vec2(az*.55,d.y*5.+.13)+uTime*.0002).r*.65+texture2D(uNoise,vec2(az*1.9,d.y*17.)).r*.35;
 float band=smoothstep(.50,.66,bn)*smoothstep(.004,.03,up)*(1.-smoothstep(.06,.17,up))*uCloud*1.3;
 float lowS=smoothstep(.16,.0,abs(uSunDir.y-.01));vec3 bc=uCloudSun*ph*(.045+.05*lowS)*smoothstep(.75,.45,bn)+uAmb*.42+c*.25;
 c=mix(c,cc,den*.8);c=mix(c,bc,clamp(band,0.,.85));
 float thin=1.-.75*max(den*.6,band);
 c+=uSunCol*.012*(pow(max(cs,0.),900.)*2.+pow(max(cs,0.),90.)*.5)*thin;
 if(uEnv<.5){
  // 해: 수평선 가까이에서는 크고 붉고 살짝 눌려 보인다
  vec3 sx=normalize(cross(vec3(0.,1.,0.),uSunDir)),sy=cross(uSunDir,sx),v0=normalize(vD);float low=smoothstep(.13,.0,uSunDir.y);
  vec2 sp=vec2(dot(v0,sx),dot(v0,sy)*(1.+.13*low))/mix(.0085,.0150,low);sp.x*=1.+.05*low*sin(v0.y*900.+uTime*.9);float sr=length(sp);
  float dk=smoothstep(1.03,.95,sr)*step(0.,cs)*step(0.,dd.y);vec3 hot=mix(uSunCol*20.,c*.6+mix(vec3(1.,.40,.10),vec3(1.,.74,.38),smoothstep(-.005,.085,uSunDir.y))*uInv*mix(13.,8.,smoothstep(.2,1.,sr)),smoothstep(0.,.5,low));
  c=mix(c,hot,dk*(1.-.4*clamp(band,0.,1.)));
  // 해 주위로 퍼지는 빛줄기와 수평선의 붉은 띠
  vec3 gl=max(uCloudSun,uSunCol);float dawn=smoothstep(-.14,-.02,uSunDir.y)*smoothstep(.22,.04,uSunDir.y);vec2 rp=vec2(dot(d,sx),dot(d,sy)+max(-uSunDir.y,0.)*.4);float rr=length(rp),an=atan(rp.y,rp.x);
  float ray=texture2D(uNoise,vec2(an*.35+uTime*.0011,.21)).r*.6+texture2D(uNoise,vec2(an*.95-uTime*.0017,.63)).r*.4;ray=smoothstep(.42,.72,ray);
  c+=gl*dawn*step(0.,cs)*(ray*.021*exp(-rr*3.2)*smoothstep(.02,.22,rr)+.010*exp(-up*16.)*exp(-abs(rp.x)*1.7))*vec3(1.,.62,.36);}
 // 아래쪽: 수평선 색에 이어지는 지면 반사(환경맵용)
 if(dd.y<0.)c=mix(c,uAmb*.30+uSunCol*max(uSunDir.y,0.)*.06,smoothstep(0.,-.12,dd.y));
 if(uEnv>.5)c=mix(c,vec3(dot(c,vec3(.25,.6,.15))),.42);
 gl_FragColor=vec4(max(c,0.),1.);${SAFE}}`;
const domeMat = env => new THREE.ShaderMaterial({ uniforms: { ...G, uEnv: { value: env } }, side: THREE.BackSide, depthWrite: false, depthTest: !env,
  vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}', fragmentShader: domeFrag });

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.pmrem = new THREE.PMREMGenerator(renderer);
    const geo = new THREE.SphereGeometry(10, 48, 32);
    this.dome = new THREE.Mesh(geo, domeMat(0)); this.dome.frustumCulled = false; this.dome.renderOrder = 5; scene.add(this.dome);
    this.envScene = new THREE.Scene(); const e = new THREE.Mesh(geo, domeMat(1)); e.frustumCulled = false; this.envScene.add(e);
    this.light = new THREE.DirectionalLight(0xffffff, 1); this.light.castShadow = true; const s = this.light.shadow; s.mapSize.setScalar(LOW ? 1536 : 3072); s.autoUpdate = false;
    Object.assign(s.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 10, far: 1500 }); s.bias = -0.0004; s.normalBias = 0.12; s.radius = 2.2;
    scene.add(this.light, this.light.target); this.exposure = 1;
  }
  setHour(hour, env = true) { for (const _ of this.compute(hour, 99, env)); }
  // rows 줄마다 양보하는 제너레이터: 시간이 흐를 때 여러 프레임에 나눠 계산한다
  *compute(hour, rows = 4, env = true) {
    const sun = sunAt(hour), H = THREE.DataUtils.toHalfFloat, night = 1 - sstep(-0.115, 0.03, sun.y);
    const el = sun.y, hs = Math.hypot(sun.x, sun.z), rel = new THREE.Vector3(0, el, hs); let ar = 0, ag = 0, ab = 0, aw = 0;
    for (let j = 0; j < N; j++) { const s = j / (N - 1), dy = s * s, dh = Math.sqrt(1 - dy * dy);
      for (let i = 0; i < N; i++) { const a = i / (N - 1) * Math.PI, c = scatter(Math.sin(a) * dh, dy, Math.cos(a) * dh, rel), o = (j * N + i) * 4, f = Math.exp(-dy * 5);
        c[0] += 0.0015 + f * 0.0046 * night; c[1] += 0.0024 + f * 0.0044 * night; c[2] += 0.0052 + f * 0.0054 * night;
        data[o] = H(c[0]); data[o + 1] = H(c[1]); data[o + 2] = H(c[2]); data[o + 3] = H(1);
        const w = dy * 2 * s; ar += c[0] * w; ag += c[1] * w; ab += c[2] * w; aw += w; }
      if (j % rows === rows - 1) yield; }
    G.uNight.value = night; this.hour = hour;
    lut.needsUpdate = true; G.uAmb.value.setRGB(ar / aw, ag / aw, ab / aw);
    G.uSunDir.value.copy(sun); G.uSunAz.value.set(sun.x, sun.z).normalize();
    const up = sstep(-0.012, 0.012, sun.y), T = transmit(30, Math.max(sun.y, 0.002)), Tc = transmit(7000, Math.max(sun.y, -0.03)), cu = sstep(-0.075, -0.01, sun.y);
    G.uSunCol.value.setRGB(...T.map(v => v * SUN * up)); G.uCloudSun.value.setRGB(...Tc.map((v, i) => (v * 0.8 + 0.2 * [1, .42, .2][i] * (1 - sstep(0, .2, sun.y))) * SUN * cu));
    this.dir = sun.clone(); const L = this.light;
    if (sun.y > -0.012) { L.color.setRGB(...T); const m = Math.max(...T, 1e-4); L.color.multiplyScalar(1 / m); L.intensity = m * SUN * 0.2 * up; }
    else { this.dir.copy(G.uMoon.value); L.color.set('#b4c8ff'); L.intensity = 0.032 * sstep(-0.012, -0.12, sun.y); }
    const lum = (ar * 0.25 + ag * 0.6 + ab * 0.15) / aw + 0.02 * L.intensity; this.exposure = clamp(0.52 / Math.pow(lum + 0.004, 0.72), 0.3, 10) * (1 - 0.46 * sstep(-0.17, -0.05, sun.y) * sstep(0.19, 0.04, sun.y)); G.uInv.value = 1 / this.exposure;
    this.light.shadow.needsUpdate = true; if (env) this.bakeEnv();
  }
  bakeEnv() { const old = this.env; this.env = this.pmrem.fromScene(this.envScene, 0, 0.1, 100); this.scene.environment = this.env.texture; if (old) old.dispose(); this.scene.environmentIntensity = 1;
  }
  follow(p) { // 그림자맵을 텍셀에 맞춰 옮겨 흔들림을 없앤다
    const L = this.light, d = this.dir, t = 180 / L.shadow.mapSize.x, right = new THREE.Vector3(0, 1, 0).cross(d).normalize(), up = new THREE.Vector3().crossVectors(d, right);
    const a = Math.round(p.dot(right) / t) * t, b = Math.round(p.dot(up) / t) * t, c = p.dot(d), q = new THREE.Vector3().addScaledVector(right, a).addScaledVector(up, b).addScaledVector(d, c);
    L.target.position.copy(q); L.position.copy(q).addScaledVector(d, 900); L.target.updateMatrixWorld();
  }
}
export { RISE };
