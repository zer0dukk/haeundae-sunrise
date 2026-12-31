// 백사장 캠프파이어와 앉을 수 있는 통나무 의자
import * as THREE from 'three';
import { M, G, GLSL, Builder, C, sandH, rng, solid } from './core.js';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const FIRES = [[22, 31], [-104, 29], [214, 30]]; // (x, v)

export function makeCamp(scene) {
  const B = new Builder(), R = rng(91), seats = [], fires = [], I = new THREE.Matrix4(), q = new THREE.Quaternion();
  const logG = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), capG = new THREE.CircleGeometry(1, 16), stoneG = new THREE.IcosahedronGeometry(1, 1); logG.rotateZ(Math.PI / 2);
  const log = (c, dir, len, r, bark, wood) => { q.setFromUnitVectors(V3(1, 0, 0), dir); B.add(logG, I.compose(c, q, V3(len, r, r)), { col: bark, f: [0.95, 0, 0, 0] }); for (const s of [-1, 1]) { const k = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), s * Math.PI / 2)), p = c.clone().addScaledVector(dir, s * len / 2); B.add(capG, I.compose(p, k, V3(r, r, 1)), { col: wood, f: [0.85, 0, 0, 0] }); B.add(capG, I.compose(p.addScaledVector(dir, s * 0.004), k, V3(r * 0.55, r * 0.55, 1)), { col: '#8a6238', f: [0.85, 0, 0, 0] }); } };
  for (const [x, v] of FIRES) {
    const z = v + C(x), y = sandH(x, z); fires.push({ x, v, y, z });
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + R() * 0.15, s = 0.15 + R() * 0.07; B.add(stoneG, I.compose(V3(x + Math.cos(a) * 0.72, y + 0.06, z + Math.sin(a) * 0.72), q.setFromEuler(new THREE.Euler(R() * 6, R() * 6, 0)), V3(s * 1.2, s * 0.8, s)), { col: ['#5a554e', '#6b655c', '#474440'][i % 3], f: [0.9, 0, 0, 0] }); }
    B.cyl(x, y - 0.1, z, 0.62, 0.13, { col: '#1a1512', seg: 18, f: [1, 0, 0, 0] });
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + R() * 0.4, lo = V3(Math.cos(a) * 0.42, 0.05, Math.sin(a) * 0.42), hi = V3(-Math.cos(a) * 0.05, 0.62, -Math.sin(a) * 0.05), d = hi.clone().sub(lo); log(V3(x, y, z).add(lo.clone().lerp(hi, 0.5)), d.clone().normalize(), d.length(), 0.055 + R() * 0.02, '#33251b', '#7a5430'); }
    for (let i = 0; i < 9; i++) { const a = R() * 6.28, r = R() * 0.34; B.box(x + Math.cos(a) * r, y + 0.03, z + Math.sin(a) * r, 0.09, 0.05, 0.08, { rot: a, col: '#ff4a12', f: [0.9, 0, 0.12, 0.05] }); }
    // 통나무는 모두 불의 도시 쪽에만 둔다(바다를 등지는 자리 없음). 각도를 작게 잡아 바다를 보는 카메라에는 다 뒷모습이다. 앞줄 3개, 사이에 뒷줄 2개로 어긋나게
    for (const [a, D] of [[-0.7, 3.2], [0.02, 3.05], [0.68, 3.25], [-0.37, 4.85], [0.33, 5]]) { const lx = x + Math.sin(a) * D, lz = z - Math.cos(a) * D, ly = sandH(lx, lz), t = V3(Math.cos(a), 0, Math.sin(a)); log(V3(lx, ly + 0.14, lz), t, 1.6, 0.17, ['#5a4433', '#4f3d30', '#64503c', '#574235'][Math.floor(R() * 4)], '#c39a68'); for (let k = 0; k < 2; k++) log(V3(lx, ly + 0.03, lz).addScaledVector(t, k ? 0.55 : -0.55).add(V3(Math.sin(a) * 0.24, 0, -Math.cos(a) * 0.24)), V3(-Math.sin(a), 0, Math.cos(a)), 0.2, 0.06, '#4a392c', '#a07c50');
      const lv = lz - C(lx); seats.push({ x: lx, v: lv, yaw: -a, tx: t.x, tz: t.z, y: ly }); solid(lx, lv, Math.abs(t.x) * 1.6 + 0.3, Math.abs(t.z) * 1.6 + 0.3, 0.45); }
    solid(x, v, 1.35, 1.35, 1.2);
    // 장작더미
    for (let i = 0; i < 6; i++) { const r = i < 3 ? 0 : i < 5 ? 1 : 2, k = i < 3 ? i - 1 : i < 5 ? i - 3.5 : 0; log(V3(x + 3.7, y + 0.11 + r * 0.17, z + 0.9 + k * 0.21), V3(1, 0, 0.05).normalize(), 0.75, 0.1, '#54402f', '#c9a272'); }
  }
  // 나무껍질과 돌 표면
  scene.add(B.mesh(M({ vertexColors: true }, { vp: 'attribute vec4 aF;varying vec4 vF;varying vec2 vT;', vm: 'vF=aF;vT=uv;', fp: 'varying vec4 vF;varying vec2 vT;',
    color: 'float bk_=step(.94,vF.x)*step(vF.x,.96);float r1_=texture2D(uNoise,vec2(vT.x*1.1,vT.y*.22)+vF.x).g,r2_=texture2D(uNoise,vec2(vT.x*3.,vT.y*.9)).r,wd_=texture2D(uNoise,vT*.5).r;float ht_=r1_*.65+r2_*.35;diffuseColor.rgb*=mix(.75+.5*wd_,.35+1.25*ht_,bk_);',
    rough: 'roughnessFactor=vF.x;', normal: 'normal=bumpN(normal,ht_*.022*bk_*(1.-smoothstep(5.,14.,length(vViewPosition))),-vViewPosition);', emit: 'totalEmissiveRadiance+=vColor.rgb*(vF.z*uNight+vF.w)+diffuseColor.rgb*vec3(1.,.5,.22)*uNight*.022;' })));

  const n = fires.length, plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), mk = (geo, vs, fs) => { const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: vs, fragmentShader: fs }), n); m.frustumCulled = false; const o = new THREE.Object3D(); fires.forEach((f, i) => { o.position.set(f.x, f.y + 0.03, f.z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); scene.add(m); return m; };
  // 불꽃: 카메라를 향하는 판에 노이즈로 그린다. 밝기는 노출에 맞춰 낮에도 보인다
  mk(plane, `varying vec2 vU;varying float vS;void main(){vU=vec2(uv.x*2.-1.,uv.y);vec3 o=instanceMatrix[3].xyz;vS=fract(o.x*.137);vec3 e=cameraPosition-o;vec3 r=normalize(vec3(e.z,0.,-e.x));vec3 f=normalize(vec3(e.x,0.,e.z));vec3 p=o+r*position.x*1.9+vec3(0.,position.y*2.1,0.)+f*.12;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    `varying vec2 vU;varying float vS;${GLSL}void main(){float y=vU.y,t=uTime;vec2 b=vec2(vU.x*.10+vS,y*.13);float n=texture2D(uNoise,b-vec2(0.,t*.21)).r-.5,n2=texture2D(uNoise,b*2.3-vec2(t*.03,t*.47)).r-.5;
     float x=vU.x+n*1.5*y+n2*.5*y;float w=.60*pow(max(1.-y,0.),.75)*smoothstep(-.05,.16,y);float d=w-abs(x)+(n2*.9+n*.5)*(.15+y*.8);d*=smoothstep(1.,.75,y);
     float a=smoothstep(.0,.22,d);vec3 c=mix(vec3(1.,.13,.012),vec3(1.,.45,.07),smoothstep(.04,.26,d));c=mix(c,vec3(1.,.80,.36),smoothstep(.24,.5,d+.12*(1.-y)));gl_FragColor=vec4(c*a*2.1*uInv,1.);}`).renderOrder = 12;
  // 모래에 번지는 불빛
  mk(new THREE.PlaneGeometry(15, 15, 24, 24).rotateX(-Math.PI / 2), `varying vec2 vU;varying float vS;${GLSL}void main(){vU=uv*2.-1.;vec4 w=instanceMatrix*vec4(position,1.);w.y=cSand(w.xz)+.04;vS=w.x;gl_Position=projectionMatrix*viewMatrix*w;gl_Position.z-=.0012*gl_Position.w;}`, `varying vec2 vU;varying float vS;${GLSL}void main(){float f=.8+.35*texture2D(uNoise,vec2(uTime*.13,.3)).r;float a=pow(max(0.,1.-length(vU)),2.4)*uNight*f;gl_FragColor=vec4(vec3(1.,.42,.13)*a*.05,1.);}`).renderOrder = 3;
  // 불티
  const N = 34, sp = new THREE.BufferGeometry(), P = [], S = []; for (const f of fires) for (let i = 0; i < N; i++) { P.push(f.x, f.y, f.z); S.push(R(), R(), R()); } sp.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sp.setAttribute('aS', new THREE.Float32BufferAttribute(S, 3));
  const sm = new THREE.Points(sp, new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 aS;uniform float uTime;varying float vA;void main(){float k=fract(uTime*(.22+aS.x*.3)+aS.y);float a=aS.z*6.283+uTime*.8;vec3 p=position+vec3(cos(a)*(.12+k*.55)+k*.5,.35+k*(1.8+aS.x*1.9),sin(a*1.3)*(.12+k*.5));vA=(1.-k)*smoothstep(0.,.1,k);vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(26./-v.z,1.,5.);}', fragmentShader: 'varying float vA;uniform float uInv;void main(){if(length(gl_PointCoord-.5)>.5)discard;gl_FragColor=vec4(vec3(1.,.45,.12)*vA*1.6*uInv,1.);}' })); sm.frustumCulled = false; sm.renderOrder = 12; scene.add(sm);
  // 실제 조명은 하나만 두고 가장 가까운 불로 옮긴다
  const L = new THREE.PointLight('#ff9148', 0, 26, 1.7); scene.add(L);
  return { seats, fires, update(t, pl) {
    let b = fires[0], bd = 1e9; for (const f of fires) { const d = Math.hypot(f.x - pl.x, f.v - pl.v); if (d < bd) { bd = d; b = f; } } this.near = bd;
    const k = 1 + 0.16 * Math.sin(t * 11.3) * Math.sin(t * 7.1) + 0.1 * Math.sin(t * 23); L.position.set(b.x + Math.sin(t * 9) * 0.05, b.y + 0.95, b.z + Math.cos(t * 7) * 0.05); L.intensity = k * (0.35 + 1.5 * G.uNight.value) * Math.max(0, Math.min(1, (70 - bd) / 25));
  } };
}
