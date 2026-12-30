// 공통 도구: 좌표계, 지형 높이, 공유 유니폼, 재질 도우미, 지오메트리 빌더
// 좌표: x+ = 동쪽(미포), x- = 서쪽(동백섬), z+ = 바다, 단위 m
// 해안선이 휘어 있으므로 배치는 (x, v) 로 한다. 월드 z = v + C(x), v=0 이 산책로 끝(백사장 시작)
import * as THREE from 'three';

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export const CITY_Y = 4;
export const C = x => { const a = Math.min(Math.abs(x), 520) / 500; return 40 * a * a; };
export const shoreV = x => 58 + 4 * Math.sin(x * 0.013) + 2.5 * Math.sin(x * 0.041 + 1);
const undul = (x, z) => 0.05 * Math.sin(x * 0.31 + Math.sin(z * 0.23) * 1.7) * Math.sin(z * 0.27 + x * 0.05) + 0.03 * Math.sin(x * 0.83 + z * 0.47);
export function sandH(x, z) {
  const v = z - C(x), s = shoreV(x), d = v - s;
  let h = d < 0 ? 3 * (1 - Math.pow(clamp(v / s, 0, 1), 1.6)) : -9 * (1 - Math.exp(-d * 0.0092));
  return h + undul(x, z) * clamp(v / 6, 0, 1) * sstep(6, -10, d);
}
// 걸을 수 있는 바닥 높이. 0<v<2 는 계단
export function groundH(x, z) {
  const v = z - C(x);
  if (v <= 0) return CITY_Y;
  if (v < 2) return CITY_Y - Math.min(1, Math.ceil(v / 0.4) * 0.2);
  return sandH(x, z);
}
export const P = (x, v, y = 0) => new THREE.Vector3(x, y, v + C(x));
export const slopeRot = x => -Math.atan((C(x + 1) - C(x - 1)) / 2);

// ---- 타일링 노이즈 텍스처: R=fbm G=능선형 B,A=잔물결 기울기
function makeNoise() {
  const N = 512, r = rng(7), data = new Uint8Array(N * N * 4);
  const layer = f => { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = r(); return (x, y) => {
    const fx = x / N * f, fy = y / N * f, ix = Math.floor(fx), iy = Math.floor(fy); let tx = fx - ix, ty = fy - iy;
    tx = tx * tx * tx * (tx * (tx * 6 - 15) + 10); ty = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
    const x0 = ix % f, x1 = (ix + 1) % f, y0 = (iy % f) * f, y1 = ((iy + 1) % f) * f;
    return lerp(lerp(g[y0 + x0], g[y0 + x1], tx), lerp(g[y1 + x0], g[y1 + x1], tx), ty); }; };
  const A = [8, 16, 32, 64, 128, 256].map(layer), B = [10, 20, 40, 80].map(layer);
  const waves = []; for (let i = 0; i < 46; i++) { const a = r() * 6.283, k = 3 + Math.floor(r() * r() * 34); waves.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.283]); }
  const sinT = new Float32Array(4096); for (let i = 0; i < 4096; i++) sinT[i] = Math.sin(i / 4096 * 6.2831853);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 0, w = 0.5, s = 0; for (const l of A) { a += l(x, y) * w; s += w; w *= 0.55; } a /= s;
    let b = 0; w = 0.5; s = 0; for (const l of B) { b += (1 - Math.abs(2 * l(x, y) - 1)) * w; s += w; w *= 0.5; } b /= s;
    let gx = 0, gy = 0; for (const q of waves) { const k = Math.hypot(q[0], q[1]) || 1, c = sinT[(((q[0] * x + q[1] * y) * 8 + q[2] * 652) | 0) & 4095] / Math.pow(k, 0.35); gx += q[0] / k * c; gy += q[1] / k * c; }
    const o = (y * N + x) * 4;
    data[o] = clamp((a - 0.5) * 1.9 + 0.5, 0, 1) * 255; data[o + 1] = clamp((b - 0.25) * 1.45, 0, 1) * 255;
    data[o + 2] = clamp(gx * 0.12 + 0.5, 0, 1) * 255; data[o + 3] = clamp(gy * 0.12 + 0.5, 0, 1) * 255;
  }
  const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export const G = {
  uTime: { value: 0 }, uSky: { value: null }, uNoise: { value: makeNoise() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunAz: { value: new THREE.Vector2(0, 1) }, uSunCol: { value: new THREE.Color() },
  uCloudSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uNight: { value: 0 }, uFog: { value: 1 / 7000 }, uCloud: { value: 0.5 }, uInv: { value: 1 },
  uMoon: { value: new THREE.Vector3(0.30, 0.235, 0.90).normalize() }, // 달은 바다 위에 뜬다
  uLP: { value: Array.from({ length: 14 }, () => new THREE.Vector4(0, 1e5, 1, 1)) }, uLC: { value: Array.from({ length: 14 }, () => new THREE.Color(0, 0, 0)) } // 물에 비치는 불빛: (x, z, 반폭, 높이), 색
};

export const GLSL = /* glsl */`
uniform float uTime,uNight,uFog,uCloud,uInv; uniform vec3 uMoon; uniform sampler2D uSky,uNoise; uniform vec3 uSunDir,uSunCol,uCloudSun,uAmb; uniform vec2 uSunAz;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h23(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float cC(float x){float a=min(abs(x),520.)/500.;return 40.*a*a;}
float cShore(float x){return 58.+4.*sin(x*.013)+2.5*sin(x*.041+1.);}
float cSand(vec2 p){float v=p.y-cC(p.x),s=cShore(p.x),d=v-s;
  float h=d<0.?3.*(1.-pow(clamp(v/s,0.,1.),1.6)):-9.*(1.-exp(-d*.0092));
  float u=.05*sin(p.x*.31+sin(p.y*.23)*1.7)*sin(p.y*.27+p.x*.05)+.03*sin(p.x*.83+p.y*.47);
  return h+u*clamp(v/6.,0.,1.)*(1.-smoothstep(-10.,6.,d));}
vec3 skyL(vec3 d){float az=acos(clamp(dot(normalize(d.xz+vec2(1e-5)),uSunAz),-.99999,.99999))/3.14159265;
  return texture2D(uSky,vec2(az*63./64.+.5/64.,sqrt(clamp(d.y,0.,1.))*63./64.+.5/64.)).rgb;}
vec3 aerial(vec3 c,vec3 wp){vec3 e=wp-cameraPosition;float L=length(e);vec3 d=e/L;float f=1.-exp(-L*uFog);
  return mix(c,skyL(normalize(vec3(d.x,max(d.y,0.)*.6+.015,d.z))),f);}
`;
const BUMP = /* glsl */`
vec3 bumpN(vec3 n,float h,vec3 vp){vec3 sx=dFdx(vp),sy=dFdy(vp);vec3 r1=cross(sy,n),r2=cross(n,sx);float det=dot(sx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);vec3 q=abs(det)*n-g;float l2=dot(q,q);return l2>1e-24?q*inversesqrt(l2):n;}
`;
// 비정상 값(NaN, 무한대)이 빛 번짐을 타고 화면 전체를 덮지 않게 막는다
export const SAFE = 'if(!(gl_FragColor.r>=0.&&gl_FragColor.g>=0.&&gl_FragColor.b>=0.))gl_FragColor.rgb=vec3(0.);gl_FragColor.rgb=min(gl_FragColor.rgb,vec3(400.));';
// 휴대폰처럼 약한 기기는 처음부터 가볍게 만든다
export const LOW = typeof matchMedia !== 'undefined' && (matchMedia('(pointer:coarse)').matches || (navigator.deviceMemory || 8) <= 4) || /[?&]low/.test(location.search);
// 거리에 따라 켜고 끄는 조각들
export const chunks = []; // {m, x, z, r, near, far}
export const cullChunks = (x, z) => { for (const c of chunks) { const d = Math.hypot(c.x - x, c.z - z) - c.r; c.m.visible = d < c.far && d >= c.near; } };
let keyN = 0;
// 모든 재질은 여기서 만든다(대기 원근 + 셰이더 조각 삽입)
export function M(params, o = {}, Base = THREE.MeshStandardMaterial) {
  const m = new Base(params), key = 'm' + (keyN++);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${GLSL}varying vec3 vWP;varying vec3 vWN;\n${o.vp || ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${o.vn || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vm || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n{vec4 w_=vec4(transformed,1.);
        #ifdef USE_INSTANCING
        w_=instanceMatrix*w_;
        #endif
        vWP=(modelMatrix*w_).xyz;vWN=inverseTransformDirection(transformedNormal,viewMatrix);}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}${BUMP}varying vec3 vWP;varying vec3 vWN;\n${o.fp || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${o.color || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.metal || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emit || ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>\ngl_FragColor.rgb+=diffuseColor.rgb*vec3(1.,.72,.44)*(uNight*.026*exp(-max(vWP.y-4.,0.)/5.)*(1.-.94*smoothstep(-6.,22.,vWP.z-cC(vWP.x)))*(1.-smoothstep(34.,75.,vWP.z-cC(vWP.x)))*(1.-smoothstep(480.,560.,abs(vWP.x))));\ngl_FragColor.rgb=aerial(gl_FragColor.rgb,vWP);${SAFE}`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// ---- 지오메트리 빌더: 정점색 + 속성 하나(vec4 aF)를 가진 큰 메시 하나로 합친다
const _c = new THREE.Color();
export class Builder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.f = []; this.i = []; this.k = 0; }
  vert(x, y, z, nx, ny, nz, u, v, c, f) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(c.r, c.g, c.b); this.f.push(f[0], f[1], f[2], f[3]); return this.k++; }
  // 볼록 다각형 기둥. poly: [[dx,dz],...] (위에서 볼 때 반시계), o: rot, col, f, top(지붕 속성), taper, smooth
  prism(poly, x, y, z, h, o = {}) {
    const rot = o.rot || 0, cs = Math.cos(rot), sn = Math.sin(rot), col = _c.set(o.col ?? '#ccc').clone(), f = o.f || [0.8, 0, 0, 0], n = poly.length, tp = o.taper ?? 1;
    const tr = ([a, b], s) => [x + (a * cs + b * sn) * s, z + (-a * sn + b * cs) * s];
    let area = 0; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const pts = area > 0 ? poly.slice().reverse() : poly;
    const nor = []; for (let i = 0; i < n; i++) { const a = tr(pts[i], 1), b = tr(pts[(i + 1) % n], 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; nor.push([-(b[1] - a[1]) / l, (b[0] - a[0]) / l, l]); }
    let per = 0; const total = nor.reduce((s, q) => s + q[2], 0);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a0 = tr(pts[i], 1), b0 = tr(pts[j], 1), a1 = tr(pts[i], tp), b1 = tr(pts[j], tp), N = nor[i];
      let na = N, nb = N, u0 = 0, u1 = N[2], ff = f;
      if (o.smooth) { const q = nor[(i - 1 + n) % n], r = nor[j]; const m = (s, t) => { const X = s[0] + t[0], Z = s[1] + t[1], l = Math.hypot(X, Z) || 1; return [X / l, Z / l]; }; na = m(N, q); nb = m(N, r); u0 = per; u1 = per + N[2]; if (this.wrap) ff = [f[0], f[1], total, f[3]]; }
      else if (o.face) ff = [f[0], f[1], N[2], f[3]];
      per += N[2];
      const v = [this.vert(a0[0], y, a0[1], na[0], 0, na[1], u0, 0, col, ff), this.vert(b0[0], y, b0[1], nb[0], 0, nb[1], u1, 0, col, ff), this.vert(b1[0], y + h, b1[1], nb[0], 0, nb[1], u1, h, col, ff), this.vert(a1[0], y + h, a1[1], na[0], 0, na[1], u0, h, col, ff)];
      this.i.push(v[0], v[1], v[2], v[0], v[2], v[3]);
    }
    const tc = o.topCol ? _c.set(o.topCol).clone() : col, tf = o.topF || f, base = this.k;
    for (const q of pts) { const a = tr(q, tp); this.vert(a[0], y + h, a[1], 0, 1, 0, a[0], a[1], tc, tf); }
    for (let i = 1; i < n - 1; i++) this.i.push(base, base + i, base + i + 1);
    if (o.bottom) { const b = this.k; for (const q of pts) { const a = tr(q, 1); this.vert(a[0], y, a[1], 0, -1, 0, a[0], a[1], col, tf); } for (let i = 1; i < n - 1; i++) this.i.push(b, b + i + 1, b + i); }
    return this;
  }
  box(x, y, z, w, h, d, o = {}) { return this.prism([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], x, y, z, h, { bottom: true, ...o }); }
  cyl(x, y, z, r, h, o = {}) { const n = o.seg || 10, q = []; for (let i = 0; i < n; i++) q.push([Math.cos(i / n * 6.2832) * r, Math.sin(i / n * 6.2832) * r]); return this.prism(q, x, y, z, h, { smooth: true, ...o }); }
  // 임의 사각형 a,b,c,d (앞면에서 반시계), uv=[u0,v0,u1,v1]
  quad(a, b, c, d, o = {}) {
    const e = new THREE.Vector3().subVectors(b, a), g = new THREE.Vector3().subVectors(d, a), N = e.cross(g).normalize(), col = _c.set(o.col ?? '#fff').clone(), f = o.f || [0.8, 0, 0, 0], U = o.uv || [0, 0, 1, 1];
    const s = this.k; this.vert(a.x, a.y, a.z, N.x, N.y, N.z, U[0], U[1], col, f); this.vert(b.x, b.y, b.z, N.x, N.y, N.z, U[2], U[1], col, f); this.vert(c.x, c.y, c.z, N.x, N.y, N.z, U[2], U[3], col, f); this.vert(d.x, d.y, d.z, N.x, N.y, N.z, U[0], U[3], col, f);
    this.i.push(s, s + 1, s + 2, s, s + 2, s + 3); return this;
  }
  // 점 목록을 따라가는 관(나무줄기, 레일)
  tube(pts, rad, o = {}) {
    const n = o.seg || 6, col = _c.set(o.col ?? '#888').clone(), f = o.f || [0.8, 0, 0, 0]; let prev = null, len = 0;
    pts.forEach((q, i) => {
      const t = new THREE.Vector3().subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(), up = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const s = up.cross(t).normalize(), w = new THREE.Vector3().crossVectors(t, s), r = typeof rad === 'function' ? rad(i / (pts.length - 1)) : rad, ring = []; if (i) len += q.distanceTo(pts[i - 1]);
      for (let k = 0; k <= n; k++) { const a = k / n * 6.2832, d = s.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)); ring.push(this.vert(q.x + d.x * r, q.y + d.y * r, q.z + d.z * r, d.x, d.y, d.z, k / n, len, col, f)); }
      if (prev) for (let k = 0; k < n; k++) this.i.push(prev[k], prev[k + 1], ring[k], prev[k + 1], ring[k + 1], ring[k]);
      prev = ring;
    }); return this;
  }
  // 다른 BufferGeometry 를 행렬 적용해 추가
  add(geo, mat, o = {}) {
    const g = geo.clone().applyMatrix4(mat), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, col = _c.set(o.col ?? '#888').clone(), f = o.f || [0.8, 0, 0, 0], b = this.k;
    for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), u ? u.getX(i) : 0, u ? u.getY(i) : 0, col, f);
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(b + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.i.push(b + i);
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(this.f, 4));
    g.setIndex(this.i); return g;
  }
  mesh(mat, cast = true, recv = true) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = cast; m.receiveShadow = recv; return m; }
  // 큰 메시를 구역별로 나눠 화면 밖 구역은 그리지 않는다. 정점은 함께 쓰고 인덱스만 나눈다
  split(mat, cast = true, recv = true, S = 130) {
    const g = this.geo(), p = this.p, cells = new Map(), group = new THREE.Group();
    for (let i = 0; i < this.i.length; i += 3) { const a = this.i[i], b = this.i[i + 1], c = this.i[i + 2], k = Math.floor((p[a * 3] + p[b * 3] + p[c * 3]) / 3 / S) + ',' + Math.floor((p[a * 3 + 2] + p[b * 3 + 2] + p[c * 3 + 2]) / 3 / S); let q = cells.get(k); if (!q) cells.set(k, q = []); q.push(a, b, c); }
    const v = new THREE.Vector3();
    for (const q of cells.values()) { const h = new THREE.BufferGeometry(); for (const n in g.attributes) h.setAttribute(n, g.attributes[n]); h.setIndex(q); const box = new THREE.Box3(); for (const i of q) box.expandByPoint(v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])); h.boundingBox = box; h.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(h, mat); m.castShadow = cast; m.receiveShadow = recv; group.add(m); }
    return group;
  }
}
// 일반 재질: aF = [거칠기, 금속성, 밤 발광 세기, 상시 발광]
export const plainMat = (extra = {}) => M({ vertexColors: true, ...extra }, {
  vp: 'attribute vec4 aF;varying vec4 vF;', vm: 'vF=aF;', fp: 'varying vec4 vF;',
  color: 'float gr_=texture2D(uNoise,vWP.xz*.11+vWP.y*.17).r;diffuseColor.rgb*=.86+.28*gr_;',
  rough: 'roughnessFactor=clamp(vF.x+(gr_-.5)*.18,.04,1.);', metal: 'metalnessFactor=vF.y;', emit: 'totalEmissiveRadiance+=vColor.rgb*(vF.z*uNight+vF.w);'
});
export const colliders = []; // {x,v,w,d,h} 축정렬 상자((x,v) 공간)
export const solid = (x, v, w, d, h = 99) => colliders.push({ x0: x - w / 2, x1: x + w / 2, v0: v - d / 2, v1: v + d / 2, h });
