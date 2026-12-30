// 도시: 구남로 상가, 해변 호텔, 엘시티와 마린시티를 닮은 고층 건물, 간판
import * as THREE from 'three';
import { M, G, Builder, plainMat, C, rng, slopeRot, solid, CITY_Y, clamp } from './core.js';
import { hills, hillH } from './ground.js';

// 건물 외벽 셰이더. aF = [양식, 씨앗, 면 너비, 높이]. 창 안쪽은 실내 매핑으로 깊이를 낸다
// 양식 0 상가(타일+창) 1 유리 커튼월 2 아파트 3 발코니 호텔 4 가로띠 창 5 초고층 유리 9 창 없음
const facade = () => M({ vertexColors: true, roughness: 0.8 }, {
  vp: 'attribute vec4 aF;varying vec4 vF;varying vec2 vT;', vm: 'vF=aF;vT=uv;', fp: 'varying vec4 vF;varying vec2 vT;float gls_=0.,shp_=0.;vec3 em_=vec3(0.);vec2 id_=vec2(0.);',
  color: `
  float st=floor(vF.x+.5),sd=floor(vF.y*7.+.5),W=vF.z;vec2 q=vT;vec3 wall=diffuseColor.rgb;float camD=length(vWP-cameraPosition);
  float g1=texture2D(uNoise,vec2(q.x*.05+sd*.137,q.y*.012)).r,g2=texture2D(uNoise,q*.33+sd*.137).r;
  if(vWN.y>.5||st>8.5||W<2.){wall*=.72+.45*texture2D(uNoise,vWP.xz*.07).r*(.6+.6*g2);}
  else{
   bool shop=(st<.5||st==4.)&&q.y<4.3;
   vec2 cs=st<.5?vec2(2.9,3.4):st<1.5?vec2(1.6,3.7):st<2.5?vec2(3.5,2.9):st<3.5?vec2(3.9,3.1):st<4.5?vec2(4.6,3.5):vec2(1.7,3.8);
   vec4 m=st<.5?vec4(.42,.42,1.,.5):st<1.5?vec4(.05,.05,.75,.04):st<2.5?vec4(.22,.22,.95,.4):st<3.5?vec4(.16,.16,.12,.5):st<4.5?vec4(.05,.05,1.15,.55):vec4(.045,.045,.42,.03);
   if(shop){cs=vec2(3.8,4.3);m=vec4(.12,.12,.35,1.15);}
   float cw=W/max(1.,floor(W/cs.x+.5));vec2 c=vec2(cw,cs.y);vec2 y0=vec2(q.x,shop?q.y:st<.5||st==4.?q.y-4.3:q.y);
   id_=floor(y0/c);vec2 f=y0-id_*c;vec2 aa=max(fwidth(y0),vec2(1e-4));
   vec2 lo=smoothstep(m.xz-aa,m.xz+aa,f),hi=1.-smoothstep(c-m.yw-aa,c-m.yw+aa,f);float w=lo.x*lo.y*hi.x*hi.y;
   float av=(1.-(m.x+m.y)/c.x)*(1.-(m.z+m.w)/c.y);w=mix(w,av,smoothstep(.22,.55,max(aa.x/c.x,aa.y/c.y)));
   if(y0.y+c.y*0.>vF.w-1.1&&st!=1.&&st!=5.)w=0.;
   vec3 rn=h23(id_+sd*37.+floor(vWN.xz*3.+.5)*11.);
   // 벽
   if(st<.5){vec2 t=fract(q/vec2(.3,.15));float tl=smoothstep(.0,.09,t.x)*smoothstep(.0,.14,t.y);wall*=mix(1.,.88+.12*tl,1.-smoothstep(8.,26.,camD));wall*=.92+.16*h21(floor(q/vec2(.3,.15)))*(1.-smoothstep(8.,40.,camD));}
   if(st==2.){float fl=smoothstep(.16+aa.y,.16-aa.y,abs(f.y-.12));wall*=1.-.22*fl;float pn=step(.72,h11(floor(q.x/(cw*3.))+sd));wall=mix(wall,wall*vec3(.62,.68,.78),pn*.7);}
   if(st==3.){float rec=smoothstep(m.x,m.x+.05,f.x)*(1.-smoothstep(c.x-.21,c.x-.16,f.x));wall*=mix(1.,.86,rec*step(f.y,2.7));}
   wall*=.80+.34*g1;wall*=.95+.1*g2;wall*=1.-.22*smoothstep(.55,.85,texture2D(uNoise,vec2(q.x*.35+sd*.137,q.y*.018)).r);
   // 창틀 그림자
   float rv=lo.x*lo.y*smoothstep(c.y-m.w-.38,c.y-m.w-.04,f.y);
   // 실내
   vec3 N=normalize(vWN),V=normalize(vWP-cameraPosition),T=normalize(vec3(N.z,0.,-N.x));
   vec3 rd=vec3(dot(V,T),V.y,max(-dot(V,N),.03));float depth=shop?6.:3.6;vec2 rm=shop?vec2(cw,4.3):c;
   float tx=((rd.x>0.?rm.x:0.)-f.x)/(abs(rd.x)<1e-3?1e-3:rd.x),ty=((rd.y>0.?rm.y:0.)-f.y)/(abs(rd.y)<1e-3?1e-3:rd.y),tz=depth/rd.z,tt=min(tx,min(ty,tz));
   vec3 hp=vec3(f,0.)+rd*tt;vec3 rc=mix(vec3(.52,.47,.40),vec3(.58,.60,.62),rn.x);
   if(tt==ty)rc*=rd.y>0.?1.15:.42;else if(tt==tz){rc*=.8;rc*=.7+.6*step(.5,h21(floor(hp.xy*vec2(1.6,2.2))+id_));}else rc*=.65;
   if(shop){vec3 th=mix(vec3(.62,.50,.36),h23(id_+sd*3.1+5.),.13)*.60;if(tt==ty&&rd.y>0.){vec2 lp=fract(hp.xz/vec2(1.25,1.5));rc=th*.8+vec3(3.2,2.8,2.2)*smoothstep(.16,.10,abs(lp.x-.5))*smoothstep(.36,.30,abs(lp.y-.5));}else if(tt==ty)rc=th*.35;else{float bd=step(1.5,hp.y)*step(hp.y,2.35)*step(.15,fract(hp.x/1.3+rn.y))*step(tt,tz+.001)*step(tz,tt+.001);rc=th*(.14+.86*smoothstep(.2,3.1,hp.y))*(1.-.45*smoothstep(.25,.5,abs(fract(hp.x/2.6)-.5)));rc=mix(rc,mix(vec3(1.05,.92,.68),h23(floor(vec2(hp.x/1.3+rn.y,3.))+id_)*1.1,.35),bd*.7);}
    // 탁자와 손님 실루엣
    float zt=(1.9+rn.z)/rd.z;vec2 tp=f+rd.xy*zt;if(zt<tt){float cx=abs(fract(tp.x/1.45+rn.x)-.5)*1.45;float tb=step(tp.y,.74)*step(cx,.46)*step(.62,tp.y+step(cx,.05));float ps=step(length(vec2(cx-.42,(tp.y-1.18)*.9)),.115)+step(cx,.62)*step(.24,cx)*step(tp.y,1.05)*step(.45,tp.y);float on=step(.35,h11(floor(tp.x/1.45+rn.x)+id_.x*7.+sd));rc=mix(rc,th*.10,clamp(tb+ps*on,0.,1.)*.88);}
    }if(false){float gd1=0.;float sh=step(.12,fract(hp.y/.55))*step(hp.y,2.4);vec3 gd=h23(floor(vec2((hp.x+hp.z)*4.,hp.y/.55))+id_*9.);if(tt!=ty)rc*=mix(1.,.42+.55*gd.x,sh);rc*=mix(vec3(1.),vec3(1.05,.93,.8)+.12*(gd-.5),sh);}rc*=1.-.5*step(abs(f.x-cw*.5),.05);
   rc*=1.-.55*clamp(hp.z/depth,0.,1.)*.8;
   float cur=step(.42,rn.y)*(shop?0.:1.);float cv=step(abs(f.x-c.x*.5),c.x*.5)*step(abs(f.x/c.x-.5),.5)*step(.5-abs(f.x/c.x-.5),.12+.36*rn.z);vec3 cc=mix(vec3(.62,.59,.54),vec3(.42,.46,.50),rn.z)*(.8+.2*sin(f.x*32.));
   rc=mix(rc,cc,cur*cv);
   float lit=shop?step(.12,rn.x):step(st==1.||st==4.?.70:st==5.?.60:.55,rn.z*.5+rn.x*.5);
   vec3 lc=mix(vec3(1.,.60,.27),vec3(1.,.86,.62),rn.y);lc=mix(lc,vec3(.72,.86,1.),step(.86,rn.x));{float br=fract(rn.y*7.3+rn.x*3.1);lc*=.22+1.5*br*br;}lc=mix(lc,vec3(.45,.62,1.)*.7,step(.955,fract(rn.x*11.7+rn.y*3.)));if(shop)lc=mix(vec3(1.,.82,.6),vec3(.95,.98,1.),rn.y);
   em_=rc*(uAmb*(shop?.10:.16)+lc*lit*(uNight*(shop?.17:.13)+(shop?.10:0.)))*w;
   float ff=smoothstep(60.,240.,camD);float ml=smoothstep(.30,.75,max(aa.x/c.x,aa.y/c.y));vec3 fl=mix(lc*lit,vec3(1.,.74,.46)*.36*(.5+texture2D(uNoise,y0*vec2(.013,.021)+sd*.1).r),ml);em_=mix(em_,(uAmb*.10+fl*uNight*.10)*w,ff);
   // 유리
   vec3 gc=st==5.?vec3(.09,.15,.17):st==1.?vec3(.08,.125,.15):vec3(.05,.065,.07);
   if(st==1.||st==5.){float sp=(1.-w);wall=mix(vec3(.30,.33,.34),vec3(.14,.19,.21),step(f.y,m.z)*step(m.x,f.x)*step(f.x,c.x-m.y));if(st==5.)wall=mix(wall,vec3(.62,.66,.67),step(f.x,.10)*step(.5,fract(id_.x*.25)*2.)*.8);wall*=.85+.3*g1;}
   if(shop)wall=mix(wall,vec3(.12,.12,.125),.75);
   diffuseColor.rgb=mix(wall,gc,w);diffuseColor.rgb*=1.-.55*rv*(1.-w);em_*=1.-.55*rv;gls_=w;shp_=shop?1.:0.;
   // 야간 경관 조명: 호텔 아래에서 비추는 빛, 초고층 세로 조명
   if(uNight>.02){if(st==3.||st==1.&&vF.w<200.)em_+=wall*(1.-w)*vec3(1.,.66,.36)*uNight*(.085*exp(-q.y/13.)+.03*smoothstep(vF.w-9.,vF.w,q.y))+(st==3.?vec3(1.,.74,.45):vec3(.55,.75,1.))*uNight*.30*smoothstep(.5,.2,abs(q.y-vF.w+.9))*step(30.,vF.w);
    if(st==5.){float lane=step(fract((id_.x+.5)/7.),.143)*step(f.x,.42);float sw=.55+.45*sin(q.y*.10-uTime*.7+id_.x*.35);vec3 led=mix(vec3(.25,.55,1.),vec3(1.,.55,.85),.5+.5*sin(uTime*.12+q.y*.012+vF.y));
     float far2=smoothstep(.5,1.6,fwidth(y0.x));em_+=led*uNight*sw*mix(lane*.16,.028,far2);em_+=vec3(1.,.8,.55)*uNight*.10*step(f.y,.32)*step(.5,h11(id_.y+floor(vF.y*3.)))*step(h11(id_.y*3.7),.22);}}
   if(st==3.){float rl=step(f.y,1.05)*step(.0,f.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.36,.37),rl*w*.55);}
   wall=diffuseColor.rgb;
   // 바닥에 닿는 부분의 간접 그늘
   wall*=.62+.38*smoothstep(0.,3.5,q.y);}
  diffuseColor.rgb=wall;`,
  rough: 'roughnessFactor=mix(.82,vF.x>.5&&vF.x<1.5||vF.x>4.5?.045:.08,gls_);', metal: 'metalnessFactor=gls_*(vF.x>.5&&vF.x<1.5||vF.x>4.5&&vF.x<8.?.85:.38);',
  normal: 'if(gls_>.01){vec3 j_=h23(id_*1.7+vF.y)-.5;normal=normalize(normal+j_*.022*gls_);}', emit: 'totalEmissiveRadiance+=em_;'
});

// ---- 간판 아틀라스 2048x2048: 가로 48칸(512x128) + 세로 16칸(128x512)
const H_SIGNS = ['돼지국밥', '밀면 전문', '씨앗호떡', '동백 횟집', '파도소리 카페', '해운대 약국', '바다분식', '원조 할매국밥', '24시 편의점', '갈매기 노래연습장', '조개구이', '해물파전', '달맞이 커피', '물회 · 회덮밥', '곰장어 구이', '오션 부동산', '해돋이 민박', '어묵 베이커리', '빙수 연구소', '청춘 포차', '바닷가 서점', '소금빵 제과점', '대구탕', '미포 해녀촌', '하늘안경', '파랑 사진관', '낙곱새 볶음', '모래사장 PC방', '웨이브 서프샵', '기념품 백화점', '구남로 치과', '오륙도 한의원', '수평선 미용실', '갯마을 칼국수', '복국 본점', '떡볶이 연구소', '바람개비 게스트하우스', '아침바다 김밥', '파라솔 맥주', '동해 활어', '온천 사우나', '등대 치킨', '해변 떡갈비', '은빛 네일', '관광안내소', '아쿠아리움', '해운대역', '해운대시장'];
const V_SIGNS = ['노래방', '모텔', '횟집', '카페', '사우나', '호텔', '약국', '국밥', '치과', '학원', '당구장', '포차', '미용실', '민박', '한의원', '밀면'];
const PAL = [['#c8261d', '#fff'], ['#f4f1e8', '#1b1b1b'], ['#0f4c81', '#fff'], ['#f2b705', '#241a05'], ['#1e1e20', '#f5f0e6'], ['#0b6e4f', '#fff'], ['#ffffff', '#c8261d'], ['#5a2a1a', '#ffe7b8'], ['#e85d1f', '#fff'], ['#f4f1e8', '#0f4c81']];
export const signText = H_SIGNS.join('') + V_SIGNS.join('');
function atlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 2048; const c = cv.getContext('2d'), R = rng(21), fonts = ['"Black Han Sans"', '"Do Hyeon"', '"Jua"', '"Noto Sans KR"']; c.textAlign = 'center'; c.textBaseline = 'middle';
  const fit = (t, f, s, w) => { do { c.font = `${f.includes('Noto') ? 900 : 400} ${s}px ${f}, sans-serif`; s -= 3; } while (c.measureText(t).width > w); };
  H_SIGNS.forEach((t, i) => { const x = i % 4 * 512, y = Math.floor(i / 4) * 128, p = i >= 44 ? ['#12406b', '#fff'] : PAL[(i * 7 + (i >> 2)) % PAL.length]; c.fillStyle = p[0]; c.fillRect(x, y, 512, 128); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x, y + 120, 512, 8);
    if (R() < 0.4) { c.fillStyle = p[1]; c.globalAlpha = 0.85; c.fillRect(x + 14, y + 12, 484, 3); c.fillRect(x + 14, y + 112, 484, 3); c.globalAlpha = 1; }
    c.fillStyle = p[1]; fit(t, fonts[i % 4], 92, 440); c.fillText(t, x + 256, y + 67); });
  V_SIGNS.forEach((t, i) => { const x = i * 128, p = PAL[(i * 3 + 1) % PAL.length]; c.fillStyle = p[0]; c.fillRect(x, 1536, 128, 512); c.fillStyle = p[1]; const n = t.length, s = Math.min(104, 440 / n); c.font = `400 ${s}px ${fonts[i % 3]}, sans-serif`; [...t].forEach((ch, k) => c.fillText(ch, x + 64, 1536 + 256 + (k - (n - 1) / 2) * s * 1.12)); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const uvH = i => { const x = i % 4, y = Math.floor(i / 4); return [x / 4 + 0.001, 1 - (y + 1) / 16 + 0.001, (x + 1) / 4 - 0.001, 1 - y / 16 - 0.001]; };
const uvV = i => [i / 16 + 0.001, 0.001, (i + 1) / 16 - 0.001, 0.249];

export function makeCity(scene) {
  const F = Object.assign(new Builder(), { wrap: true }), B = new Builder(), S = new Builder(), R = rng(11), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const wallCols = ['#cfc8ba', '#b9b2a6', '#8d8478', '#d8d5cd', '#8f6350', '#94826c', '#c3b299', '#7d8287', '#dcd2bd', '#6a5c50'];
  const pick = a => a[Math.floor(R() * a.length)];
  // 간판 상자: 법선 방향 (nx,nz), 중심 (x,y,z)
  const sign = (x, y, z, nx, nz, w, h, uv, depth = 0.22) => { const tx = nz, tz = -nx, a = depth / 2; B.box(x, y - h / 2, z, w + 0.08, h + 0.08, depth, { rot: Math.atan2(nx, nz), col: '#3a3a3c', f: [0.6, 0.3, 0, 0] });
    const p = (s, k, d) => V3(x + tx * s + nx * d, y + k, z + tz * s + nz * d); S.quad(p(-w / 2, -h / 2, a + 0.02), p(w / 2, -h / 2, a + 0.02), p(w / 2, h / 2, a + 0.02), p(-w / 2, h / 2, a + 0.02), { uv }); return p; };
  const signV = (x, y, z, nx, nz, w, h, uv) => { sign(x, y, z, nx, nz, w, h, uv, 0.3); const tx = nz, tz = -nx, p = (s, k) => V3(x + tx * s - nx * 0.17, y + k, z + tz * s - nz * 0.17); S.quad(p(w / 2, -h / 2), p(-w / 2, -h / 2), p(-w / 2, h / 2), p(w / 2, h / 2), { uv }); };

  function roofStuff(x, z, y, w, d, rot, near) {
    const cs = Math.cos(rot), sn = Math.sin(rot), at = (a, b) => [x + a * cs + b * sn, z - a * sn + b * cs];
    const e = 0.25; for (const [a, b, ww, dd] of [[0, d / 2 - e / 2, w, e], [0, -d / 2 + e / 2, w, e], [w / 2 - e / 2, 0, e, d], [-w / 2 + e / 2, 0, e, d]]) { const q = at(a, b); B.box(q[0], y, q[1], ww, 1.1, dd, { rot, col: '#a9a49a', f: [0.85, 0, 0, 0] }); }
    let q = at((R() - 0.5) * w * 0.4, (R() - 0.5) * d * 0.4); B.box(q[0], y, q[1], Math.min(5, w * 0.4), 3, Math.min(5, d * 0.4), { rot, col: '#b5afa4', f: [0.85, 0, 0, 0] });
    if (!near) return;
    q = at(w * 0.3, -d * 0.25); B.cyl(q[0], y + 0.6, q[1], 1.1, 1.9, { col: pick(['#d8a51c', '#2f6db3', '#c9ccce']), f: [0.5, 0, 0, 0], seg: 14 });
    for (let i = 0; i < 4; i++) { q = at((R() - 0.5) * w * 0.8, (R() - 0.5) * d * 0.8); B.box(q[0], y, q[1], 1, 1.3, 0.5, { rot, col: '#c9c9c4', f: [0.6, 0.2, 0, 0] }); }
  }
  function bld(x, v, w, d, h, st, col, o = {}) {
    const z = v + C(x), rot = o.rot ?? slopeRot(x), y = o.y ?? CITY_Y;
    F.box(x, y, z, w, h, d, { rot, col, face: true, bottom: false, f: [st, Math.floor(R() * 97) / 7, 0, h], topCol: o.top || pick(['#5d7a5c', '#8c8a84', '#77756f', '#4f6f58']) });
    if (o.roof !== false) roofStuff(x, z, y + h, w, d, rot, o.near); if (o.solid !== false && Math.abs(x) < 640 && v > -440) solid(x, v, w, d, h); return { x, z, rot };
  }
  const blocked = (x, z, r) => hills.some(q => hillH(q, x, z) > -2 || hillH(q, x + r, z) > -2 || hillH(q, x - r, z) > -2 || hillH(q, x, z + r) > -2);

  // ---- 구남로 양쪽 상가
  let hi = 0, vi = 0;
  for (const s of [-1, 1]) for (let v = -371; v < -154;) {
    let L = 13 + R() * 8; if (v < -267 && v + L > -268) L = Math.max(9, -267 - v); if (v >= -268 && v < -257) { v = -257; continue; } if (v + L > -160) L = -153 - v;
    const D = 18 + R() * 4, st = R() < 0.68 ? 0 : 4, fl = 4 + Math.floor(R() * R() * 11), h = 4.3 + fl * (st ? 3.5 : 3.4) + 1.1, x = s * (14 + D / 2), m = v + L / 2, z = m + C(x);
    F.box(x, CITY_Y, z, D, h, L - 0.25, { rot: 0, col: pick(wallCols), face: true, bottom: false, f: [st, Math.floor(R() * 97) / 7, 0, h], topCol: pick(['#4e7a56', '#55805c', '#8c8a84']) }); solid(x, m, D, L, h); roofStuff(x, z, CITY_Y + h, D, L - 0.25, 0, true);
    const fx = s * 14, nx = -s; // 앞면
    const n = Math.max(1, Math.round((L - 0.25) / 5.5)); for (let i = 0; i < n; i++) { const zz = z - L / 2 + (i + 0.5) * L / n; sign(fx + nx * 0.16, CITY_Y + 3.72, zz, nx, 0, L / n - 0.35, 1.02, uvH(hi++ % 44)); if (R() < 0.45) { const c = pick(['#a5342b', '#27496d', '#2f5d43', '#c9b48a', '#3a3a3c']); const a = CITY_Y + 3.12, w = L / n * 0.44; S.k; B.quad(V3(fx + nx * 1.5, a - 0.5, zz + s * w), V3(fx + nx * 1.5, a - 0.5, zz - s * w), V3(fx, a, zz - s * w), V3(fx, a, zz + s * w), { col: c, f: [0.9, 0, 0, 0] }); B.quad(V3(fx + nx * 1.5, a - 0.5, zz - s * w), V3(fx + nx * 1.5, a - 0.5, zz + s * w), V3(fx, a - 0.02, zz + s * w), V3(fx, a - 0.02, zz - s * w), { col: c, f: [0.9, 0, 0, 0] }); } }
    for (let f = 1; f <= Math.min(fl, 4); f++) if (R() < 0.55) sign(fx + nx * 0.12, CITY_Y + 4.3 + f * 3.45 - 0.05, z + (R() - 0.5) * L * 0.35, nx, 0, L * (0.35 + R() * 0.25), 0.82, uvH(hi++ % 44), 0.14);
    for (const e of [-1, 1]) if (R() < 0.85) { const hh = 4.6 + R() * 2.4, y = CITY_Y + 5.4 + hh / 2 + R() * 2.4; if (y + hh / 2 < CITY_Y + h) signV(fx + nx * 0.85, y, z + e * (L / 2 - 0.55), 0, 1, 1.15, hh, uvV(vi++ % 16)); }
    for (let i = 0; i < 3; i++) B.box(fx + nx * 0.3, CITY_Y + 4.42 + Math.floor(R() * fl) * (st ? 3.5 : 3.4), z + (R() - 0.5) * L * 0.8, 0.36, 0.58, 0.8, { col: '#a9aaa6', f: [0.6, 0.1, 0, 0] });
    v += L;
  }
  // ---- 뒤쪽 시가지
  for (let v = -166; v > -398; v -= 27) { if (Math.abs(v + 262) < 14) continue; for (let x = -640; x < 640; x += 27) { if (Math.abs(x) < 50 || R() < 0.06) continue; const w = 17 + R() * 6, d = 17 + R() * 5, big = R() < 0.14, h = big ? 55 + R() * 70 : 12 + R() * R() * 46, xx = x + 6; if (blocked(xx, v + C(xx), 14)) continue; const st = big ? pick([1, 2, 2]) : pick([0, 0, 2, 4]); const g = bld(xx, v, w, d, h, st, pick(wallCols), { near: v > -200 && Math.abs(x) < 300 });
    if (v > -170 && Math.abs(x) < 420 && (st === 0 || st === 4)) for (let i = -1; i <= 1; i++) sign(xx + i * w / 3.1 + Math.sin(g.rot) * (d / 2 + 0.15), CITY_Y + 3.7, g.z + Math.cos(g.rot) * (d / 2 + 0.15) + i * w / 3.1 * -Math.sin(g.rot), Math.sin(g.rot), Math.cos(g.rot), w / 3.4, 1, uvH(hi++ % 44)); } }
  // 역 뒤 아파트 단지와 먼 시가지
  for (let i = 0; i < 330; i++) { const x = (R() - 0.5) * 2600, v = -440 - R() * R() * 900, w = 22 + R() * 22, h = 45 + R() * 75 + (R() < 0.08 ? 60 : 0); if (blocked(x, v + 40, 30)) continue; bld(x, v, w, 13 + R() * 6, h, R() < 0.8 ? 2 : 1, pick(['#d9d6cf', '#cfcac0', '#c4c6c8', '#ddd6c8', '#b9b4aa']), { roof: false, solid: false, rot: (R() - 0.5) * 0.7 }); }
  for (let i = 0; i < 26; i++) { const x = -44 + (i % 13) * 7.3, v = -433 - (i > 12 ? 22 : 0); if (i % 3 === 0) bld(x, v, 20, 16, 26 + R() * 30, pick([0, 1, 4]), pick(wallCols)); }

  // ---- 해변 호텔들
  function hotel(x, v, w, d, h, st, col, slabs) {
    const g = bld(x, v, w, d, h, st, col, { top: '#8c8a84' }), f = Math.floor(h / 3.1), nx = Math.sin(g.rot), nz = Math.cos(g.rot);
    if (slabs) for (let i = 1; i < f; i++) { const y = CITY_Y + i * 3.1 - 0.12; B.box(g.x + nx * (d / 2 + 0.55), y, g.z + nz * (d / 2 + 0.55), w, 0.2, 1.1, { rot: g.rot, col: '#e4e0d6', f: [0.8, 0, 0, 0] }); B.box(g.x + nx * (d / 2 + 1.08), y + 0.2, g.z + nz * (d / 2 + 1.08), w, 0.85, 0.05, { rot: g.rot, col: '#5d7074', f: [0.12, 0.5, 0, 0] }); }
    if (slabs) for (let a = -w / 2; a <= w / 2 + 0.1; a += w / Math.round(w / 7.8)) B.box(g.x + Math.cos(g.rot) * a + nx * (d / 2 + 0.5), CITY_Y + 3, g.z - Math.sin(g.rot) * a + nz * (d / 2 + 0.5), 0.22, h - 4, 1.2, { rot: g.rot, col: '#d8d3c7', f: [0.8, 0, 0, 0] });
    // 저층부
    const pd = 9, px = g.x + nx * (d / 2 + pd / 2), pz = g.z + nz * (d / 2 + pd / 2); F.box(px, CITY_Y, pz, w * 0.8, 6.5, pd, { rot: g.rot, col: '#cbbfa9', face: true, bottom: false, f: [4, 5, 0, 6.5], topCol: '#a09a8c' }); solid(x, v + d / 2 + pd / 2, w * 0.8, pd, 6.5);
    B.box(g.x + nx * (d / 2 + pd + 2), CITY_Y + 4.4, g.z + nz * (d / 2 + pd + 2), 15, 0.35, 5, { rot: g.rot, col: '#6b5c48', f: [0.3, 0.5, 0, 0.0] });
    return g;
  }
  hotel(-92, -92, 92, 22, 62, 3, '#ddd8cc', true); hotel(-196, -90, 74, 26, 78, 1, '#cccccc'); hotel(-282, -92, 62, 22, 50, 3, '#c8b79c', true); hotel(-366, -92, 72, 24, 88, 2, '#d3d0c8');
  hotel(92, -92, 90, 24, 68, 3, '#e6dccb', true); hotel(190, -92, 64, 22, 52, 4, '#b7a78f'); hotel(264, -92, 52, 26, 96, 1, '#ccc'); hotel(326, -92, 44, 20, 46, 3, '#e0dcd2', true);
  { const g = hotel(-478, -58, 104, 24, 42, 3, '#ae8d72', true); void g; }

  // ---- 초고층: 층을 쌓아 만든 유선형 탑
  const oval = (a, b, e, n = 40) => Array.from({ length: n }, (_, i) => { const t = i / n * 6.28319, c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.pow(Math.abs(c), 2 / e) * a, Math.sign(s) * Math.pow(Math.abs(s), 2 / e) * b]; });
  const tri = (r, k, n = 45) => Array.from({ length: n }, (_, i) => { const t = i / n * 6.28319, q = r * (1 + k * Math.cos(3 * t)); return [Math.cos(t) * q, Math.sin(t) * q]; });
  function tower(poly, x, z, H, o = {}) { const N = o.n || 14, fh = o.st === 2 ? 2.9 : 3.8, y0 = o.y ?? CITY_Y; let y = y0; const sd = R() * 9; for (let i = 0; i < N; i++) { const t0 = i / N, t1 = (i + 1) / N, h = Math.max(fh, Math.round(H / N / fh) * fh), s0 = o.s ? o.s(t0) : 1, s1 = o.s ? o.s(t1) : 1; const last = i === N - 1; F.prism(poly.map(p => [p[0] * s0, p[1] * s0]), x + (o.lx ? o.lx(t0) : 0), y, z, h, { rot: o.rot || 0, taper: s1 / s0, smooth: true, col: o.col || '#ccc', f: [o.st ?? 5, sd, 0, 9999], topCol: '#6d7274' }); if (last) { for (let k = 0; k < 3; k++) F.prism(poly.map(p => [p[0] * s1 * (0.94 - k * 0.13), p[1] * s1 * (0.94 - k * 0.13)]), x + (o.lx ? o.lx(1) : 0), y + h + k * 4, z, 4, { rot: o.rot || 0, smooth: true, f: [9, 0, 0, 0], col: '#8d979a' }); } y += h; } return y; }
  const lz = x => -78 + C(x);
  F.box(428, CITY_Y, lz(428), 158, 27, 70, { rot: slopeRot(428), col: '#c9c6be', face: true, bottom: false, f: [1, 3, 0, 27], topCol: '#7c8a6d' }); solid(428, -78, 158, 72, 27);
  const L0 = tower(oval(25, 21, 3), 382, lz(382) - 6, 329, { s: t => 1 - 0.16 * t * t, rot: 0.2, n: 16 }), L1 = tower(oval(21, 18, 2.7), 442, lz(442) - 14, 271, { s: t => 1 - 0.13 * t * t, rot: -0.15 }), L2 = tower(oval(21, 18, 2.7), 482, lz(482) + 8, 266, { s: t => 1 - 0.13 * t * t, rot: 0.35 });
  const red = [[382, L0 + 12, lz(382) - 6], [442, L1 + 12, lz(442) - 14], [482, L2 + 12, lz(482) + 8]];
  // 마린시티
  const mc = [[-1180, 420, 241, 0], [-1235, 330, 226, 0], [-1290, 415, 212, 0], [-1130, 255, 234, 1], [-1185, 195, 218, 1], [-1110, 165, 164, 1], [-1350, 300, 150, 2], [-1400, 400, 130, 2], [-1300, 170, 160, 2], [-1420, 210, 120, 2], [-1230, 520, 110, 2], [-1340, 540, 95, 2], [-1480, 330, 140, 2], [-1540, 440, 105, 2]];
  for (const [x, z, h, k] of mc) { const y = k === 0 ? tower(tri(24, 0.17), x, z, h, { rot: x, s: t => 1 - 0.10 * t * t }) : k === 1 ? tower(oval(30, 13, 2.2), x, z, h, { rot: 0.5, s: t => Math.sqrt(1 - 0.62 * t * t), lx: t => 16 * Math.sin(t * 2.4) }) : tower(oval(17, 13, 4), x, z, h, { st: 2, col: '#d4d2cc', rot: x * 0.3, n: 8 }); if (h > 200) red.push([x, y + 12, z]); }
  // 물에 비칠 불빛 등록
  const refl = [...mc.filter(q => q[3] < 2).map(q => [q[0], q[1], 24, q[2] * 0.8, q[3] ? '#8fa6ff' : '#ffbf87', 0.05]), [382, lz(382), 26, 260, '#9db4ff', 0.04], [442, lz(442), 22, 220, '#ffc48c', 0.035], [482, lz(482), 22, 220, '#d3a2ff', 0.035], [533, 268, 1.6, 9, '#ff6a4a', 0.09]];
  refl.forEach((q, i) => { G.uLP.value[i].set(q[0], q[1], q[2], q[3]); G.uLC.value[i].set(q[4]).multiplyScalar(q[5]); });
  // 항공 장애등
  for (const p of red) B.box(p[0], p[1], p[2], 2.2, 2.2, 2.2, { col: '#ff2a18', f: [0.5, 0, 0.4, 0] });

  // ---- 미포 횟집 거리와 달맞이언덕 집들
  for (let i = 0; i < 5; i++) { const x = 516 + (i % 2) * 24, v = -30 - i * 19; if (blocked(x, v + C(x), 6)) continue; const g = bld(x, v, 18, 14, 9 + (i % 3) * 3.4, 0, pick(wallCols), { near: true }); sign(g.x - 9.2, CITY_Y + 3.7, g.z, -1, 0, 9, 1.1, uvH([3, 14, 23, 32, 39][i])); }
  const q = hills[1]; for (let i = 0; i < 95; i++) { const a = R() * 6.28, r = 0.25 + R() * 0.62, x = q.x + Math.cos(a) * q.rx * r, z = q.z + Math.sin(a) * q.rz * r, h = hillH(q, x, z); if (h < 14) continue; F.box(x, h - 5, z, 12 + R() * 9, 11 + R() * 14, 11 + R() * 6, { rot: R() * 3, col: pick(['#d8d2c4', '#c2a98c', '#e2ddd3', '#a9713f']), face: true, bottom: false, f: [pick([0, 2, 3]), i, 0, 99], topCol: pick(['#8a4b36', '#77756f', '#5f6a6c']) }); }

  // ---- 지하철역 입구, 안내소, 아쿠아리움
  for (const s of [-1, 1]) { const x = s * 24, z = -388 + C(x); B.box(x, CITY_Y, z + 1.6, 7, 1.1, 0.25, { col: '#8b8f91', f: [0.5, 0.2, 0, 0] }); B.box(x, CITY_Y, z - 1.6, 7, 1.1, 0.25, { col: '#8b8f91', f: [0.5, 0.2, 0, 0] }); for (const a of [-3, 0, 3]) for (const b of [-1.6, 1.6]) B.cyl(x + a, CITY_Y, z + b, 0.07, 3, { col: '#9aa0a2', f: [0.3, 0.8, 0, 0] }); B.box(x, CITY_Y + 3, z, 7.8, 0.18, 4.2, { col: '#6f8487', f: [0.12, 0.5, 0, 0] }); B.box(x, CITY_Y + 0.01, z, 6.4, 0.02, 3, { col: '#0a0a0b', f: [1, 0, 0, 0] }); sign(x - s * 3.95, CITY_Y + 2.7, z, -s, 0, 3.4, 0.85, uvH(46)); sign(x, CITY_Y + 2.7, z + 2.2, 0, 1, 3.4, 0.85, uvH(46)); solid(x, -388, 7.2, 3.6, 3); }
  { const x = 62, v = -24, z = v + C(x); F.prism(oval(17, 8, 2.6, 36), x, CITY_Y, z, 7.4, { smooth: true, f: [1, 2, 0, 99], col: '#ccc', topCol: '#c9d3d6' }); B.prism(oval(19.5, 10, 2.6, 36), x, CITY_Y + 7.4, z, 0.7, { smooth: true, bottom: true, col: '#e6e9ea', f: [0.35, 0.2, 0, 0] }); sign(x, CITY_Y + 6.1, z + 8.6, 0, 1, 9, 2, uvH(45)); solid(x, v, 34, 16, 8); }
  { const x = -60, v = -22, z = v + C(x); F.box(x, CITY_Y, z, 22, 4.6, 8, { col: '#d9d4c8', face: true, bottom: false, f: [4, 8, 0, 99], topCol: '#6f8a5a' }); B.box(x, CITY_Y + 4.6, z + 0.8, 24, 0.5, 11, { col: '#cfc7b6', f: [0.7, 0, 0, 0] }); sign(x, CITY_Y + 4.0, z + 4.2, 0, 1, 5.4, 1.1, uvH(44)); solid(x, v, 22, 8, 5); }

  const fm = facade(), f = F.split(fm), b = B.split(plainMat()), s = S.split(M({ map: atlas(), roughness: 0.42 }, { emit: 'totalEmissiveRadiance+=diffuseColor.rgb*(uNight*.15+.02);' }), false);
  scene.add(f, b, s); return red;
}
