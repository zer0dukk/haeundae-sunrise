// 땅: 백사장, 계단, 도시 바닥(도로, 구남로, 산책로), 동백섬과 달맞이언덕, 먼 산
import * as THREE from 'three';
import { LOW, M, Builder, plainMat, C, P, sandH, groundH, rng, sstep, clamp, lerp, slopeRot, CITY_Y } from './core.js';

function grid(xs, zs, h) {
  const nx = xs.length, nz = zs.length, p = [], idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const z = typeof zs[j] === 'function' ? zs[j](xs[i]) : zs[j]; p.push(xs[i], h(xs[i], z), z); if (i < nx - 1 && j < nz - 1) { const k = j * nx + i; idx.push(k, k + nx, k + 1, k + 1, k + nx, k + nx + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(nx * nz * 2), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const range = (a, b, s) => { const r = []; for (let x = a; x <= b + 1e-6; x += s) r.push(x); return r; };

// ---- 언덕
export const hills = [
  { x: -705, z: 175, rx: 205, rz: 235, h: 46, name: '동백섬', trees: 1500, seed: 3 },
  { x: 985, z: 60, rx: 420, rz: 400, h: 125, name: '달맞이언덕', trees: 2600, seed: 9 }
];
const n2 = (x, z) => Math.sin(x * 0.021 + 1.3) * Math.sin(z * 0.027 + 0.4) * 0.5 + Math.sin(x * 0.053 + z * 0.031) * 0.25 + Math.sin(x * 0.11 - z * 0.13) * 0.1;
export function hillH(q, x, z) {
  const dx = (x - q.x) / q.rx, dz = (z - q.z) / q.rz, a = Math.atan2(dz, dx), r = Math.hypot(dx, dz) * (1 + 0.07 * Math.sin(a * 3 + q.seed) + 0.05 * Math.sin(a * 7 + q.seed * 2) + 0.02 * Math.sin(a * 17));
  if (r > 1.12) return -12; const t = clamp(1 - r, -0.12, 1);
  return t < 0 ? t * 100 : 5.5 * sstep(0, 0.03, t) + (q.h - 5.5) * Math.pow(sstep(0.0, 0.95, t), 0.8) * (1 + 0.28 * n2(x, z));
}

export function makeGround(scene) {
  // 백사장
  const sand = M({ color: '#cdb48c', roughness: 0.95 }, {
    fp: 'float sN_,sW_,sF_;',
    color: `vec2 p_=vWP.xz;float a_=texture2D(uNoise,p_*.013).r,b_=texture2D(uNoise,p_*.12).r,c_=texture2D(uNoise,p_*1.7).r,e_=texture2D(uNoise,p_*6.1).r;
      float camD=length(vWP-cameraPosition);
      sW_=smoothstep(.62,.20,vWP.y+(a_-.5)*.5+(b_-.5)*.12);sF_=smoothstep(.30,.03,vWP.y+(a_-.5)*.18);
      vec3 cs_=mix(vec3(.60,.475,.33),vec3(.76,.64,.475),a_*.6+b_*.4);cs_*=.90+.13*c_+.10*(e_-.5);
      float sp_=h21(floor(p_*95.));cs_=mix(cs_,cs_*(sp_>.9?1.22:sp_<.08?.72:1.),(1.-smoothstep(3.,16.,camD))*.8);
      cs_*=1.-.16*smoothstep(.62,.8,texture2D(uNoise,p_*vec2(.05,.4)).g)*smoothstep(.95,.5,vWP.y);
      cs_=mix(cs_,cs_*vec3(.44,.42,.42),sW_);diffuseColor.rgb=cs_;`,
    rough: 'roughnessFactor=mix(mix(.96,.42,sW_),.09,sF_);',
    normal: `{float h_=(b_*.05+c_*.007+e_*.0015*(1.-smoothstep(2.,10.,camD)));
      vec2 c0=floor(p_*1.15);vec2 f0=fract(p_*1.15);float dn=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec2 o=vec2(float(i),float(j));vec3 r=h23(c0+o);float l=length((f0-o-r.xy)*vec2(1.5,1.));dn=max(dn,(1.-smoothstep(.10,.42,l))*step(.35,r.z));}
      h_-=dn*.032*(1.-sW_)*smoothstep(.0,.35,texture2D(uNoise,p_*.02).r);
      normal=bumpN(normal,h_*(1.-.93*sW_)*(1.-smoothstep(25.,110.,camD)),-vViewPosition);}`
  });
  const xs = range(-560, 560, LOW ? 5 : 4), zs = range(1.9, 150, LOW ? 2.1 : 1.6).map(v => x => v + C(x)); for (const q of [170, 220, 320, 600, 1200]) zs.push(x => q + C(x));
  const beach = new THREE.Mesh(grid(xs, zs, (x, z) => sandH(x, z)), sand); beach.receiveShadow = true; scene.add(beach);

  // 도시 바닥: 구역은 셰이더에서 (x,v) 로 판정
  const floor = M({ color: '#fff', roughness: 0.85 }, {
    fp: `float gR_=.85,gH_=0.;
      float ln(float d,float w){float a=fwidth(d);return 1.-smoothstep(w-a,w+a,abs(d));}
      float brick(vec2 p,vec2 s,float g,out vec2 id){vec2 q=p/s;q.x+=.5*mod(floor(q.y),2.);id=floor(q);vec2 f=fract(q)*s;vec2 e=min(f,s-f);float w=max(fwidth(p.x),fwidth(p.y));float m=1.-smoothstep(g,g+w,min(e.x,e.y));return m*(1.-smoothstep(.12,.5,w/min(s.x,s.y)));}
      vec3 granite(vec2 p,vec2 s,vec3 a,vec3 b,float g){vec2 id;float m=brick(p,s,g,id);float r=h21(id);vec3 c=mix(a,b,r);c*=.93+.14*texture2D(uNoise,p*.9).r;c*=.82+.36*texture2D(uNoise,p*.045).r;c*=1.-.45*m;gH_=-m*.006+r*.0015;return c;}`,
    color: `float X=vWP.x,V=vWP.z-cC(vWP.x);vec2 q_=vec2(X,V);float nA=texture2D(uNoise,q_*.02).r,nB=texture2D(uNoise,q_*.17).r,nC=texture2D(uNoise,q_*2.3).r;float ax=abs(X);
      vec3 c=vec3(.5);
      vec3 asp=vec3(.105,.106,.11)*(.72+.5*nA)*(.8+.4*nC);float cr=smoothstep(.93,.99,texture2D(uNoise,q_*.028+.3).g);
      bool plaza=ax<38.&&V>-120.;
      if(V>-14.||plaza){ // 산책로와 이벤트 광장: 화강석 + 물결 띠
        c=granite(q_,vec2(1.2,.6),vec3(.50,.475,.44),vec3(.60,.57,.52),.006);gR_=.62;
        float w=V+7.+1.6*sin(X*.16);if(!plaza||V>-13.){float m=ln(w,.42)+ln(w-1.3,.16);c=mix(c,vec3(.17,.20,.23),clamp(m,0.,1.)*.82);}
        if(plaza&&V<-16.){float r=length(q_-vec2(0.,-62.));float m=ln(mod(r+1.5*sin(atan(X,V+62.)*6.),7.)-3.5,.35);c=mix(c,vec3(.30,.27,.25),m*.6*step(r,34.));}
        c=mix(c,vec3(.33,.32,.31),smoothstep(-.42,-.38,V));
      } else if(V>-34.){ // 소나무 정원
        float pth=1.-smoothstep(2.4,2.5,abs(mod(X,62.)-31.));
        vec3 g=mix(vec3(.15,.125,.07),vec3(.135,.16,.058),smoothstep(.35,.62,nA+.3*(nB-.5)))*(.6+.75*nC);
        c=mix(g,granite(q_,vec2(.4,.2),vec3(.40,.33,.28),vec3(.50,.43,.36),.005),pth);gR_=mix(.98,.8,pth);if(pth<.5)gH_=nC*.006+nB*.02;
      } else if(V>-126.){ // 호텔 앞 보도
        c=granite(q_,vec2(.6,.3),vec3(.38,.37,.36),vec3(.47,.46,.44),.005);gR_=.75;
        if(V>-39.&&V<-35.5){c=asp;gH_=nC*.004;}
      } else if(V>-146.){ // 해운대해변로
        c=asp;gH_=nC*.004;gR_=.88;float r=V+136.;float wear=.55+.45*smoothstep(.25,.55,nB);
        float zb=step(ax,8.)*step(.45,fract(V/1.0));float stp=step(9.5,ax)*step(ax,10.1)*step(0.,r*sign(X)*1.);
        float mk=zb*(1.-smoothstep(9.2,9.3,abs(r)))+stp;
        if(ax>11.){mk+=ln(abs(r)-5.,.07)*step(fract(X/8.),.45)+ln(abs(r)-9.5,.07);c=mix(c,vec3(.70,.47,.07),(ln(abs(r)-.16,.06))*wear);}
        c=mix(c,vec3(.74),clamp(mk,0.,1.)*wear);
        float tr=ln(abs(abs(r)-2.6)-.85,.35)+ln(abs(abs(r)-7.3)-.85,.35);c*=1.-.14*tr;
      } else if(V>-152.){c=granite(q_,vec2(.4,.2),vec3(.37,.30,.27),vec3(.47,.40,.35),.005);gR_=.82;
        float tac=step(abs(V+147.6),.3);c=mix(c,vec3(.62,.45,.06)*(.8+.3*nC),tac);
      } else if((ax<13.&&V>-372.)||(ax<46.&&V>-402.&&V<=-372.)){ // 구남로 광장
        vec2 id;c=granite(q_,vec2(.9,.45),vec3(.43,.41,.385),vec3(.55,.525,.49),.006);gR_=.66;
        float w=X+2.4*sin(V*.055);float m=ln(w,1.1)*.9+ln(abs(w)-2.1,.14);if(V>-372.)c=mix(c,granite(q_.yx,vec2(.45,.225),vec3(.13,.16,.19),vec3(.22,.26,.30),.005),clamp(m,0.,1.)*.85);
        if(V>-330.&&V<-288.&&ax<4.){c=mix(granite(q_,vec2(1.),vec3(.23,.24,.25),vec3(.29,.30,.31),.008),vec3(.03),1.-smoothstep(.09,.11,length(vec2(mod(X,2.)-1.,mod(V,2.)-1.))));gR_=.16+.25*nB;}
        c=mix(c,vec3(.25),ln(ax-12.6,.16));
      } else {c=asp;gH_=nC*.004;gR_=.88;
        float al=abs(V+262.);if(ax<150.&&al<4.)c=mix(c,vec3(.66),ln(al-3.4,.06)*.7);
        if(V<-404.&&V>-424.){float r=V+414.;c=mix(c,vec3(.68,.46,.08),ln(abs(r)-.16,.06)*.8);c=mix(c,vec3(.7),(ln(abs(r)-5.,.07)*step(fract(X/8.),.45)+ln(abs(r)-9.5,.07)+step(ax,7.)*step(.45,fract(V)))*.75);}
      }
      c*=1.-.35*cr*step(gR_,.95);float stain=smoothstep(.60,.80,texture2D(uNoise,q_*.06+.7).r);c*=1.-.16*stain;gR_-=.12*stain;
      diffuseColor.rgb=c;`,
    emit: `if(uNight>.02){ // 가게 불빛이 바닥으로 새어 나오고 간판 색이 어린다
      float d_=13.9-ax;if(V<-152.&&V>-372.&&d_>-.2){float cell=floor(V/5.2);vec3 sc=mix(vec3(1.,.70,.40),h23(vec2(cell,sign(X)*3.)),.14);float on=.45+.55*h11(cell+sign(X)*40.);float gl2=smoothstep(.62,.0,abs(fract(V/5.2)-.5));
        totalEmissiveRadiance+=diffuseColor.rgb*sc*uNight*on*(.17*exp(-max(d_,0.)/2.1)*(.4+.6*gl2)+.03*exp(-max(d_,0.)/6.));
        vec3 rv=reflect(normalize(vWP-cameraPosition),vec3(0.,1.,0.));float wx=(sign(rv.x)*13.9-X)/(abs(rv.x)<1e-3?1e-3:rv.x);float hy=rv.y*wx,hz=V+rv.z*wx;if(wx>0.&&hy<12.){float c2=floor(hz/5.2);float f_=.03+.5*pow(1.-max(rv.y,0.),6.);vec3 s2=mix(vec3(1.,.74,.46),h23(vec2(c2,sign(rv.x)*3.+9.)),smoothstep(2.6,4.,hy)*.30);totalEmissiveRadiance+=s2*uNight*f_*(1.-gR_*.75)*.16*(1.-.75*smoothstep(3.2,5.5,hy))*(.45+.55*smoothstep(.5,.12,abs(fract(hz/5.2)-.5)))*smoothstep(12.,3.,hy)*(.55+.6*nB);}
      }}`,
    rough: 'roughnessFactor=clamp(gR_,.05,1.);', normal: 'normal=bumpN(normal,gH_*(1.-smoothstep(12.,60.,length(vWP-cameraPosition))),-vViewPosition);'
  });
  const cx = [-3200, -1700, -900, ...range(-560, 560, 5), 900, 1700, 3200], cv = [-1500, -700, -424, -404, -372, -152, -126, -60, -34, -14, 0].map(v => x => v + C(x));
  const city = new THREE.Mesh(grid(cx, cv, () => CITY_Y), floor); city.receiveShadow = true; scene.add(city);

  // 계단식 호안 + 백사장 밖 호안
  const B = new Builder();
  for (let x = -520; x < 520; x += 8) { const m = x + 4, r = slopeRot(m), L = 8.12; for (let k = 0; k < 5; k++) B.box(m, CITY_Y - 0.2 * (k + 1) - 1.2, C(m) + 0.2 + k * 0.4, L, 1.2, 0.4, { rot: r, col: k % 2 ? '#8f8a82' : '#99948b', f: [0.85, 0, 0, 0] }); }
  for (const s of [-1, 1]) B.box(s * 1900, -4, C(520) + 0.6, 2760, 8, 1.6, { col: '#7d7a74', f: [0.9, 0, 0, 0] });
  // 마린시티 매립지
  B.box(-1330, -4, 330, 620, 8, 560, { col: '#77756f', f: [0.9, 0, 0, 0] });
  scene.add(B.mesh(plainMat()));

  // 언덕 지형
  const hm = M({ color: '#3a4426', roughness: 0.97 }, { color: `float a_=texture2D(uNoise,vWP.xz*.03).r,b_=texture2D(uNoise,vWP.xz*.21+vWP.y*.1).r;float st_=1.-smoothstep(.55,.86,vWN.y);
     vec3 rk=mix(vec3(.21,.185,.155),vec3(.42,.37,.31),b_)*(.7+.5*texture2D(uNoise,vec2(vWP.x+vWP.z,vWP.y*3.)*.11).g);vec3 gr=mix(vec3(.075,.095,.035),vec3(.17,.155,.075),a_)*(.6+.8*b_);
     float shore=1.-smoothstep(5.,11.,vWP.y+(a_-.5)*5.);diffuseColor.rgb=mix(gr,rk,clamp(max(st_*.8,shore),0.,1.));diffuseColor.rgb*=mix(1.,.45,smoothstep(1.1,.2,vWP.y));`,
    normal: 'normal=bumpN(normal,(b_*.7+texture2D(uNoise,vWP.xz*.6+vWP.y*.3).g*.3)*(.3+max(st_,shore)),-vViewPosition);' });
  for (const q of hills) { const m = new THREE.Mesh(grid(range(q.x - q.rx * 1.2, q.x + q.rx * 1.2, q.rx / 48), range(q.z - q.rz * 1.2, q.z + q.rz * 1.2, q.rz / 48), (x, z) => hillH(q, x, z)), hm); m.receiveShadow = true; scene.add(m); }

  // 도시 뒤 산(장산 등)
  const mt = M({ color: '#333', roughness: 1 }, { color: 'float a_=texture2D(uNoise,vWP.xz*.0021).r,b_=texture2D(uNoise,vWP.xz*.013+vWP.y*.01).r;diffuseColor.rgb=mix(vec3(.055,.07,.035),vec3(.15,.125,.075),a_)*(.55+.8*b_);', normal: 'normal=bumpN(normal,b_*26.+a_*20.,-vViewPosition);' });
  const pk = [[300, -3100, 1500, 1100, 600], [-1500, -3900, 1500, 1100, 420], [1900, -2300, 1300, 1000, 330], [-3200, -3000, 1500, 1200, 390], [3300, -1700, 1400, 1300, 300], [-600, -2600, 900, 600, 220], [1100, -1500, 520, 420, 150]];
  scene.add(new THREE.Mesh(grid(range(-5600, 5600, 90), range(-5400, -900, 90), (x, z) => { let h = 0; for (const p of pk) { const r = Math.hypot((x - p[0]) / p[2], (z - p[1]) / p[3]); h = Math.max(h, p[4] * Math.pow(Math.max(0, 1 - r), 1.15) * (1.12 + 0.2 * n2(x * 0.18, z * 0.18) + 0.1 * n2(x * 0.55, z * 0.5))); } return h + 2; }), mt));

  // 갯바위
  const R = rng(5), rg = new THREE.IcosahedronGeometry(1, 2), rp = rg.attributes.position;
  for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), k = 1 + 0.22 * Math.sin(x * 4 + y * 3) + 0.16 * Math.sin(z * 6 - y * 5) + 0.1 * Math.sin(x * 11); rp.setXYZ(i, x * k, Math.round(y * k * 3.2) / 3.2 * 0.72, z * k); } rg.computeVertexNormals();
  const rm = M({ color: '#6b6156', roughness: 0.9 }, { color: 'float b_=texture2D(uNoise,(vWP.xz+vWP.y)*.35).r;diffuseColor.rgb*=.5+.9*b_;float wt_=smoothstep(1.3,.4,vWP.y+b_*.5);diffuseColor.rgb*=1.-.6*wt_;', rough: 'roughnessFactor=mix(.92,.3,wt_);', normal: 'normal=bumpN(normal,b_*.25,-vViewPosition);' });
  const rocks = [], o = new THREE.Object3D();
  for (const q of hills) for (let i = 0; i < 620; i++) { const a = R() * 6.283, r = 0.96 + R() * 0.09, x = q.x + Math.cos(a) * q.rx * r, z = q.z + Math.sin(a) * q.rz * r; const h = hillH(q, x, z); if (h < -6 || h > 5.5) continue; rocks.push([x, Math.max(h, -0.7) - 0.1, z, 0.8 + R() * R() * 5]); }
  for (let i = 0; i < 90; i++) { const s = i % 2 ? 1 : -1, x = s * (s > 0 ? 505 + R() * 14 : 476 + R() * 36), v = 2 + R() * 80; rocks.push([x, sandH(x, v + C(x)) - 0.2, v + C(x), 0.7 + R() * 2.2]); }
  const ri = new THREE.InstancedMesh(rg, rm, rocks.length); rocks.forEach((k, i) => { o.position.set(k[0], k[1], k[2]); o.rotation.set(R() * 0.5, R() * 6.28, R() * 0.5); o.scale.set(k[3] * (0.8 + R() * 0.7), k[3] * (0.6 + R() * 0.5), k[3]); o.updateMatrix(); ri.setMatrixAt(i, o.matrix); }); ri.castShadow = ri.receiveShadow = true; scene.add(ri);
}
