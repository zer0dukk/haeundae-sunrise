// 소품: 소나무, 가로수, 동백, 가로등, 벤치, 자동차, 배, 등대, 갈매기, 해변 조형물
import * as THREE from 'three';
import { LOW, chunks, M, G, GLSL, Builder, plainMat, C, P, groundH, sandH, shoreV, rng, slopeRot, solid, CITY_Y, clamp, lerp } from './core.js';
import { hills, hillH } from './ground.js';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function cardTex(kind) {
  const n = 512, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'), R = rng(kind.length * 31);
  if (kind === 'pine') { c.lineCap = 'round'; for (let i = 0; i < 30; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * n * 0.36, x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d, L = 52 + R() * 34; const out = Math.atan2(y - n / 2, x - n / 2); c.strokeStyle = '#5a4630'; c.lineWidth = 4; c.beginPath(); c.moveTo(n / 2 + (x - n / 2) * 0.55, n / 2 + (y - n / 2) * 0.55); c.lineTo(x, y); c.stroke(); for (let k = 0; k < 40; k++) { const b = out + (R() - 0.5) * 4.6, l = L * (0.55 + R() * 0.45), g = 60 + R() * 60; c.strokeStyle = `rgb(${g * 0.62 + 12},${g + 8},${g * 0.42})`; c.lineWidth = 2.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); } } }
  else for (let i = 0; i < (kind === 'hill' ? 900 : 430); i++) { const a = R() * 6.28, d = Math.sqrt(R()) * n * 0.45, x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d, s = kind === 'hill' ? 9 + R() * 9 : 15 + R() * 13, g = 58 + R() * 78; c.save(); c.translate(x, y); c.rotate(R() * 6.28); c.fillStyle = kind === 'hill' ? `rgb(${g * 0.72 + 8},${g},${g * 0.42})` : `rgb(${g * 0.60},${g * 0.94},${g * 0.42})`; c.beginPath(); c.ellipse(0, 0, s, s * 0.46, 0, 0, 6.3); c.fill(); c.strokeStyle = 'rgba(190,210,150,.25)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-s, 0); c.lineTo(s, 0); c.stroke(); c.restore(); if (kind === 'camellia' && i % 26 === 0) { c.fillStyle = '#b81f2e'; c.beginPath(); c.arc(x, y, 17, 0, 6.3); c.fill(); c.fillStyle = '#7d1320'; c.beginPath(); c.arc(x + 3, y + 4, 11, 0, 6.3); c.fill(); c.fillStyle = '#e8b93a'; c.beginPath(); c.arc(x, y, 6, 0, 6.3); c.fill(); } }
  // 투명 부분의 색 번짐 방지
  const im = c.getImageData(0, 0, n, n), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 48; d[i + 1] = 62; d[i + 2] = 28; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), n, n); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// clusters: [x,y,z,rx,ry,카드 수,카드 크기]
function foliage(clusters, seed) {
  const R = rng(seed), p = [], n = [], u = [], a = [], idx = []; let k = 0; const e = new THREE.Euler(), q = V3();
  for (const c of clusters) for (let i = 0; i < c[5]; i++) {
    const t = R() * 6.283, y = R() * 2 - 1, r = Math.sqrt(1 - y * y), s = 0.62 + 0.38 * R(), d = V3(Math.cos(t) * r, y, Math.sin(t) * r), ctr = V3(c[0] + d.x * c[3] * s, c[1] + d.y * c[4] * s, c[2] + d.z * c[3] * s); e.set(-1.57 + (R() - 0.5) * 1.9, R() * 6.28, (R() - 0.5) * 1.6, 'YXZ');
    const N = d.clone().multiplyScalar(0.8).add(V3(0, 0.45, 0)).normalize(), ao = clamp(0.42 + 0.4 * (d.y * 0.5 + 0.5) + 0.25 * (s - 0.62) * 2.6, 0, 1.1), z = c[6] * (0.75 + R() * 0.5);
    for (const [x0, y0] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.set(x0 * z, y0 * z, 0).applyEuler(e).add(ctr); p.push(q.x, q.y, q.z); n.push(N.x, N.y, N.z); u.push(x0 / 2 + 0.5, y0 / 2 + 0.5); a.push(ao); }
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3); k += 4;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aO', new THREE.Float32BufferAttribute(a, 1)); g.setIndex(idx); return g;
}
const leafMat = (map, sway = 1, cut = 0.42) => M({ map, alphaTest: cut, side: THREE.DoubleSide, roughness: 0.75, alphaToCoverage: true }, {
  vp: 'attribute float aO;varying float vO;varying float vR;', vm: `vO=aO;{vec3 ip=vec3(0.);
   #ifdef USE_INSTANCING
   ip=instanceMatrix[3].xyz;
   #endif
   vR=h21(floor(ip.xz*3.));float w=uTime*1.3+ip.x*.12+ip.z*.09;transformed.xz+=vec2(sin(w),cos(w*.83))*.012*${sway.toFixed(2)}*max(position.y,0.);transformed.y+=sin(uTime*3.1+position.x*2.3+position.z*1.9)*.018*${sway.toFixed(2)};}`,
  fp: 'varying float vO;varying float vR;', color: '{float cd=length(vWP-cameraPosition);if(cd<3.4&&h21(floor(gl_FragCoord.xy))>smoothstep(1.,3.4,cd))discard;}diffuseColor.rgb*=vO*(.78+.5*vR);diffuseColor.r*=.88+.3*vR;',
  normal: 'normal=normalize(vNormal);', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*uSunCol*.05*pow(max(dot(normalize(vWP-cameraPosition),uSunDir),0.),4.)*vO;'
});
// 인스턴스를 구역별로 나눈다. o.max = 이 거리 밖은 숨김, o.far = 멀리서 쓸 가벼운 모양, o.lod = 바꾸는 거리
function inst(scene, geo, mat, list, o = {}) {
  const S = 90, cells = new Map(); for (const q of list) { const k = Math.floor(q.x / S) + ',' + Math.floor(q.z / S); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q); }
  const reg = (m, near, far) => { m.computeBoundingSphere(); const b = m.boundingSphere; chunks.push({ m, x: b.center.x, z: b.center.z, r: b.radius, near, far }); };
  for (const l of cells.values()) { if (o.far) { const L = LOW ? o.lod * 0.55 : o.lod; reg(inst1(scene, geo, mat, l, o), -1e9, L); reg(inst1(scene, o.far, mat, l, { ...o, cast: false }), L, o.max || 1e9); } else reg(inst1(scene, geo, mat, l, o), -1e9, (o.max || 1e9) * (LOW ? 0.6 : 1)); }
}
function inst1(scene, geo, mat, list, o = {}) {
  const m = new THREE.InstancedMesh(geo, mat, list.length), d = new THREE.Object3D(), col = new THREE.Color();
  list.forEach((q, i) => { d.position.set(q.x, q.y, q.z); d.rotation.set(q.rx || 0, q.r || 0, q.rz || 0); d.scale.setScalar(q.s || 1); d.updateMatrix(); m.setMatrixAt(i, d.matrix); if (q.c) m.setColorAt(i, col.set(q.c)); });
  m.castShadow = o.cast !== false; m.receiveShadow = o.recv !== false; if (o.map) m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: o.map, alphaTest: 0.42, side: THREE.DoubleSide }); scene.add(m); return m;
}
const light = (cl, k = 3, s = 1.62) => cl.map(c => [...c.slice(0, 5), Math.ceil(c[5] / k), c[6] * s]);

export function makeProps(scene) {
  const R = rng(77), pm = plainMat(), texP = cardTex('pine'), texL = cardTex('leaf'), texC = cardTex('camellia'), texH = cardTex('hill');
  // ---- 곰솔: 굽은 줄기 + 납작한 수관 덩어리
  const pines = [1, 2, 3].map(k => { const r = rng(k * 13), T = new Builder(), H = 7.5 + r() * 2.5, bend = (r() - 0.5) * 2.4, b2 = (r() - 0.5) * 2, at = t => V3(Math.sin(t * 2.6) * bend, H * t, Math.sin(t * 3.4 + k) * b2 * t), bark = { col: '#463d37', f: [0.95, 0, 0, 0], seg: 9 };
    T.tube(Array.from({ length: 12 }, (_, i) => at(i / 11)), t => 0.24 * (1 - t * 0.72) + 0.09 * Math.exp(-t * 14), bark); const cl = [];
    for (let i = 0; i < 9; i++) { const t = 0.55 + 0.45 * i / 8, a = i * 2.4 + r(), L = (1.15 - t) * 5 + 0.7, s = at(t), e = V3(s.x + Math.cos(a) * L, s.y + 0.5 + r() * 0.5, s.z + Math.sin(a) * L); T.tube([s, s.clone().lerp(e, 0.5).add(V3(0, -0.12, 0)), e], q => 0.08 * (1 - q * 0.7), { ...bark, seg: 5 }); cl.push([e.x, e.y + 0.2, e.z, 1.35 + r() * 0.5, 0.5, 30, 0.6]); } const tp = at(1); cl.push([tp.x, tp.y + 0.2, tp.z, 1.5, 0.6, 34, 0.6]);
    return { trunk: T.geo(), leaf: foliage(cl, k * 7), far: foliage(light(cl, 3.2, 1.7), k * 7), list: [] }; });
  const mp = leafMat(texP);
  for (let x = -470; x < 505; x += 5.2) for (const v of [-29.5, -23, -17.5]) { if (Math.abs(x) < 80 && Math.abs(x) > 40 && v > -36) continue; if (Math.abs(x) <= 40 || R() < 0.42) continue; const xx = x + (R() - 0.5) * 3, vv = v + (R() - 0.5) * 3; if (Math.abs(((xx % 62) + 62) % 62 - 31) < 3.4) continue; const s = 0.8 + R() * 0.5; pines[Math.floor(R() * 3)].list.push({ x: xx, y: CITY_Y - 0.05, z: vv + C(xx), r: R() * 6.28, s, rx: (R() - 0.5) * 0.12, rz: (R() - 0.5) * 0.12 }); solid(xx, vv, 0.6, 0.6, 1); }
  for (const p of pines) { inst(scene, p.trunk, pm, p.list); inst(scene, p.leaf, mp, p.list, { map: texP, far: p.far, lod: 60 }); }
  // ---- 구남로 가로수와 화단
  const B = new Builder(), T = new Builder(); T.tube([V3(0, 0, 0), V3(0.05, 1.3, 0.03), V3(-0.03, 2.6, 0)], t => 0.11 - 0.04 * t, { col: '#6e6455', f: [0.9, 0, 0, 0] }); for (let i = 0; i < 6; i++) { const a = i * 1.05; T.tube([V3(-0.02, 2.2 + i * 0.1, 0), V3(Math.cos(a) * 0.9, 3.4 + (i % 3) * 0.3, Math.sin(a) * 0.9)], 0.035, { col: '#6e6455', f: [0.9, 0, 0, 0], seg: 4 }); }
  const crownC = [[0, 3.9, 0, 1.35, 1.15, 95, 0.44], [0.5, 4.5, 0.3, 0.9, 0.8, 34, 0.4], [-0.5, 3.6, -0.3, 1, 0.8, 34, 0.4]], crown = foliage(crownC, 5), st = [], bush = [], bushC = [];
  const bench = (x, v, rot) => { const z = v + C(x), y = CITY_Y, c = Math.cos(rot), s = Math.sin(rot); for (let i = 0; i < 4; i++) B.box(x + s * (i * 0.13 - 0.2), y + 0.43, z + c * (i * 0.13 - 0.2), 1.9, 0.045, 0.105, { rot, col: '#8a5c37', f: [0.6, 0, 0, 0] }); for (let i = 0; i < 2; i++) B.box(x - s * 0.3, y + 0.62 + i * 0.16, z - c * 0.3, 1.9, 0.11, 0.04, { rot, col: '#8a5c37', f: [0.6, 0, 0, 0] }); for (const e of [-0.8, 0.8]) { B.box(x + c * e, y, z - s * e, 0.06, 0.43, 0.48, { rot, col: '#2b2d2f', f: [0.4, 0.7, 0, 0] }); B.box(x + c * e - s * 0.27, y + 0.4, z - s * e - c * 0.27, 0.06, 0.5, 0.05, { rot, col: '#2b2d2f', f: [0.4, 0.7, 0, 0] }); } solid(x, v, 1.9, 0.7, 0.5); };
  for (let v = -362; v < -160; v += 13.5) for (const s of [-1, 1]) { if (Math.abs(v + 262) < 7) continue; const x = s * 8.6, z = v + C(x); B.box(x, CITY_Y, z, 2.2, 0.5, 4.6, { col: '#8c8780', f: [0.75, 0, 0, 0] }); B.box(x, CITY_Y + 0.5, z, 1.9, 0.02, 4.3, { col: '#2f2418', f: [1, 0, 0, 0] }); solid(x, v, 2.2, 4.6, 0.6); st.push({ x, y: CITY_Y + 0.45, z, r: R() * 6, s: 0.95 + R() * 0.3 }); for (const e of [-1.5, 1.5, -0.7, 0.7]) (R() < 0.5 ? bushC : bush).push({ x: x + (R() - 0.5) * 0.5, y: CITY_Y + 0.62, z: z + e, r: R() * 6, s: 0.55 + R() * 0.2 }); bench(s * 6.6, v + 5.6, -s * Math.PI / 2); }
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const x = s * (20 + (i % 2) * 7), v = -112 + i * 19, z = v + C(x); B.cyl(x, CITY_Y, z, 1.7, 0.55, { col: '#8c8780', seg: 24, f: [0.75, 0, 0, 0] }); solid(x, v, 3.2, 3.2, 0.6); st.push({ x, y: CITY_Y + 0.5, z, r: R() * 6, s: 1.25 }); for (let k = 0; k < 5; k++) bushC.push({ x: x + Math.cos(k * 1.26) * 1.05, y: CITY_Y + 0.72, z: z + Math.sin(k * 1.26) * 1.05, r: k, s: 0.6 }); }
  for (let x = -466; x < 500; x += 1.15) if (Math.abs(x) > 41 && !(Math.abs(x) < 82)) { if (Math.abs(((x % 62) + 62) % 62 - 31) < 3) continue; (R() < 0.6 ? bushC : bush).push({ x, y: CITY_Y + 0.25, z: -14.8 + C(x) + (R() - 0.5) * 0.3, r: R() * 6, s: 0.6 + R() * 0.2 }); }
  inst(scene, T.geo(), pm, st); inst(scene, crown, leafMat(texL), st, { map: texL, far: foliage(light(crownC), 5), lod: 45 });
  const bc = [[0, 0.3, 0, 0.85, 0.6, 30, 0.42]], bg = foliage(bc, 8), bf = foliage(light(bc, 3.4, 1.7), 8); inst(scene, bg, leafMat(texL, 0.4), bush, { map: texL, far: bf, lod: 28 }); inst(scene, bg, leafMat(texC, 0.4), bushC, { map: texC, far: bf, lod: 28 });
  // ---- 언덕 숲
  const hg = foliage([[0, 3.6, 0, 2.4, 2.2, 9, 2.7], [0.6, 5.8, 0.2, 1.6, 1.2, 4, 2.2]], 4), ht = [];
  for (const q of hills) for (let i = 0; i < q.trees; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 0.985, x = q.x + Math.cos(a) * q.rx * r, z = q.z + Math.sin(a) * q.rz * r, y = hillH(q, x, z); if (y < 6.5) continue; ht.push({ x, y: y - 1.2, z, r: R() * 6.28, s: (q.h > 100 ? 1.35 : 1.05) * (0.75 + R() * 0.6) }); }
  inst(scene, hg, leafMat(texH, 0.5, 0.35), ht, { cast: false });
  // ---- 가로등 + 바닥 빛 웅덩이
  const L = new Builder(), lamps = [], met = { col: '#33373a', f: [0.4, 0.75, 0, 0] };
  L.cyl(0, 0, 0, 0.14, 0.5, met); L.cyl(0, 0.5, 0, 0.065, 5.1, met); L.tube([V3(0, 5.5, 0), V3(0, 5.85, 0.25), V3(0, 5.95, 0.9)], 0.045, met); L.box(0, 5.88, 1.1, 0.26, 0.09, 0.7, met); L.box(0, 5.85, 1.1, 0.2, 0.03, 0.6, { col: '#ffd9a0', f: [0.4, 0, 1.3, 0.02] });
  for (let x = -473 + 22; x <= 496; x += 22) lamps.push({ x, v: -1.2, r: Math.PI }); for (let v = -366; v < -158; v += 22) for (const s of [-1, 1]) lamps.push({ x: s * 11.6, v, r: -s * Math.PI / 2 }); for (let x = -470; x <= 490; x += 27) if (Math.abs(x) > 14) { lamps.push({ x, v: -125.3, r: Math.PI }); lamps.push({ x: x + 13, v: -146.7, r: 0 }); } for (const s of [-1, 1]) for (const v of [-104, -80, -56, -32]) lamps.push({ x: s * 34, v, r: -s * Math.PI / 2 });
  for (const l of lamps) { l.y = CITY_Y; l.z = l.v + C(l.x); solid(l.x, l.v, 0.3, 0.3, 1); } inst(scene, L.geo(), pm, lamps);
  // 가로등 머리의 빛 번짐
  { const hp = [], hc = []; for (const l of lamps) { hp.push(l.x + Math.sin(l.r) * 1.1, CITY_Y + 5.84, l.z + Math.cos(l.r) * 1.1); } const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3)); const hm = new THREE.Points(hg, new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying float vK;void main(){vec4 p=viewMatrix*vec4(position,1.);float d=-p.z;p.xyz*=1.-.5/max(d,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(1500./d,5.,420.);vK=smoothstep(2.,14.,d);}', fragmentShader: 'varying float vK;uniform float uNight;void main(){float r=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-r),3.2)*.045+pow(max(0.,1.-r),14.)*.22;gl_FragColor=vec4(vec3(1.,.74,.44)*a*uNight*vK,1.);}' })); hm.frustumCulled = false; hm.renderOrder = 13; scene.add(hm); }
  const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(17, 17).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 vU;varying vec3 vP;void main(){vU=uv*2.-1.;vec4 w=instanceMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: `varying vec2 vU;varying vec3 vP;${GLSL}void main(){float r=length(vU);float a=pow(max(0.,1.-r),2.2)*uNight;a*=.75+.5*texture2D(uNoise,vP.xz*.17).r;gl_FragColor=vec4(vec3(1.,.72,.42)*a*.075,1.);}` }), lamps.length);
  { const d = new THREE.Object3D(); lamps.forEach((l, i) => { d.position.set(l.x + Math.sin(l.r) * 1.2, CITY_Y + 0.03, l.z + Math.cos(l.r) * 1.2); d.updateMatrix(); pool.setMatrixAt(i, d.matrix); }); pool.frustumCulled = false; pool.renderOrder = 3; scene.add(pool); }
  // ---- 겨울 빛 장식: 구남로를 가로지르는 줄전구, 가로수 전구, 산책로 줄전구
  const bulbs = [], wires = new Builder(), hue = ['#ffb35c', '#ffc987', '#ffe2b8', '#ffb35c', '#8fc4ff'];
  const string = (a, b, sag, n, pick) => { const at = t => { const p = a.clone().lerp(b, t); p.y -= sag * 4 * t * (1 - t); return p; }; wires.tube(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.012, { col: '#17181a', seg: 3 }); for (let i = 0; i < n; i++) { const p = at((i + 0.5) / n); bulbs.push({ x: p.x, y: p.y - 0.07, z: p.z, s: 0.062, c: pick(i) }); } };
  for (let v = -363, k = 0; v < -158; v += 8.4, k++) { if (Math.abs(v + 262) < 4) continue; const z = v + 0.02; string(V3(-13.9, CITY_Y + 8.2, z), V3(13.9, CITY_Y + 8.2, z + (k % 2 ? 4.2 : -4.2)), 1.5, 34, i => k % 4 === 3 ? '#8fc4ff' : hue[i % 3]); }
  for (let x = -451; x < 480; x += 22) string(P(x, -1.2, CITY_Y + 5.5), P(x + 22, -1.2, CITY_Y + 5.5), 1.1, 20, i => hue[i % 3]);
  for (const t of st) if (Math.abs(t.x) < 10) for (let i = 0; i < 46; i++) { const a = R() * 6.28, y = R() * 2 - 1, r = Math.sqrt(1 - y * y); bulbs.push({ x: t.x + Math.cos(a) * r * 1.55 * t.s, y: t.y + (3.95 + y * 1.3) * t.s, z: t.z + Math.sin(a) * r * 1.55 * t.s, s: 0.045, c: hue[i % 5] }); }
  inst(scene, new THREE.IcosahedronGeometry(1, 0), M({ color: '#fff', roughness: 0.3 }, { emit: 'totalEmissiveRadiance+=diffuseColor.rgb*uNight*.24*(.6+.4*sin(uTime*1.7+vWP.x*9.+vWP.z*7.));' }), bulbs, { cast: false, recv: false, max: 210 }); scene.add(wires.mesh(pm, false, false));
  // ---- 산책로 벤치, 난간 기둥, 쓰레기통, 볼라드
  for (let x = -455; x < 495; x += 15.5) if (Math.abs(x) > 42) bench(x, -12.4, slopeRot(x)); for (let i = -3; i <= 3; i++) if (i) bench(i * 9, -7, 0);
  for (let x = -36; x <= 36; x += 2.2) if (Math.abs(x) < 13 || Math.abs(x) > 16) { const z = -119.5 + C(x); B.cyl(x, CITY_Y, z, 0.13, 0.75, { col: '#77736c', f: [0.7, 0, 0, 0] }); }
  // ---- HAEUNDAE 글자 조형물
  const bar = (x0, x1, y0, y1, k) => { const z = 5.5 + C(k + (x0 + x1) / 2); B.box(k + (x0 + x1) / 2, sandH(k, z) + 0.95 + y0, z, x1 - x0, y1 - y0, 0.7, { col: '#f4f5f3', f: [0.35, 0, 0.05, 0] }); };
  const dia = (a, b, k) => { const w = 0.42, z = 5.5 + C(k), g = sandH(k, z) + 0.95, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), m = new THREE.Matrix4().compose(V3(k + (a[0] + b[0]) / 2, g + (a[1] + b[1]) / 2, z), new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), Math.atan2(dy, dx)), V3(1, 1, 1)); B.add(new THREE.BoxGeometry(l + w * 0.6, w, 0.68), m, { col: '#f4f5f3', f: [0.35, 0, 0.05, 0] }); };
  const GL = { H: k => { bar(0, .45, 0, 2.6, k); bar(1.25, 1.7, 0, 2.6, k); bar(.45, 1.25, 1.08, 1.5, k); }, A: k => { dia([.1, 0.05], [.85, 2.45], k); dia([1.6, 0.05], [.85, 2.45], k); bar(.45, 1.25, .7, 1.08, k); }, E: k => { bar(0, .45, 0, 2.6, k); bar(.45, 1.5, 0, .42, k); bar(.45, 1.35, 1.1, 1.5, k); bar(.45, 1.5, 2.18, 2.6, k); }, U: k => { bar(0, .45, .3, 2.6, k); bar(1.25, 1.7, .3, 2.6, k); bar(.15, 1.55, 0, .45, k); }, N: k => { bar(0, .45, 0, 2.6, k); bar(1.25, 1.7, 0, 2.6, k); dia([.3, 2.35], [1.4, .25], k); }, D: k => { bar(0, .45, 0, 2.6, k); bar(.45, 1.35, 0, .42, k); bar(.45, 1.35, 2.18, 2.6, k); bar(1.25, 1.7, .35, 2.25, k); } };
  // 산책로 쪽에서 바다를 보며 읽히도록 놓는다(바다를 볼 때 오른쪽은 x-)
  { const M2 = new Builder(), keep = B.p.length; void M2; [...'HAEUNDAE'].forEach((ch, i) => GL[ch](17 + i * 2.15)); for (let i = keep; i < B.p.length; i += 3) { B.p[i] = -B.p[i]; B.n[i] = -B.n[i]; } const vi = keep / 3; for (let i = 0; i < B.i.length; i += 3) if (B.i[i] >= vi) { const t = B.i[i + 1]; B.i[i + 1] = B.i[i + 2]; B.i[i + 2] = t; } solid(-26, 5.5, 18.6, 1.4, 3.6); B.box(-26, 1.6, 5.6, 18.8, 2.25, 1.5, { col: '#6f6a63', f: [0.8, 0, 0, 0] }); }
  // ---- 망루
  for (const x of [-330, -170, 150, 310]) { const v = 34, z = v + C(x), g = sandH(x, z), w = { col: '#e9e6de', f: [0.6, 0, 0, 0] }; for (const a of [-1, 1]) for (const b of [-1, 1]) B.tube([V3(x + a * 1.3, g - 0.4, z + b * 1.3), V3(x + a * 0.95, g + 3, z + b * 0.95)], 0.07, w); B.box(x, g + 3, z, 2.4, 0.14, 2.4, w); B.box(x, g + 3.14, z - 0.4, 1.9, 1.9, 1.3, { col: '#c43a26', f: [0.5, 0, 0, 0] }); B.box(x, g + 3.7, z + 0.27, 1.6, 0.9, 0.05, { col: '#22333a', f: [0.08, 0.6, 0, 0] }); B.box(x, g + 5.04, z, 2.7, 0.12, 2.7, w); for (let i = 0; i < 8; i++) B.box(x, g + 0.2 + i * 0.37, z + 1.55 - i * 0.07, 0.7, 0.05, 0.08, w); solid(x, v, 2.8, 2.8, 5); }
  // ---- 미포 방파제와 등대
  { const x0 = 512; for (let i = 0; i < 24; i++) B.box(x0 + i * 0.9, -4, 60 + i * 7 + C(512), 8, 6.6, 7.6, { rot: 0.13, col: '#8e8a83', f: [0.9, 0, 0, 0] }); const lh = (x, z, c) => { B.cyl(x, 2.6, z, 2.6, 1, { col: '#9a968f', seg: 20 }); B.cyl(x, 3.6, z, 1.35, 7.5, { col: c, taper: 0.74, seg: 20, f: [0.5, 0, 0, 0] }); B.cyl(x, 11.1, z, 1.55, 0.25, { col: c, seg: 20 }); B.cyl(x, 11.35, z, 0.75, 1.5, { col: '#fff2c8', seg: 12, f: [0.1, 0, 0.9, 0.05] }); B.cyl(x, 12.85, z, 1, 0.9, { col: c, taper: 0.1, seg: 16 }); }; lh(533, 266, '#c8281e'); lh(-640, 422, '#f0efe9'); B.box(-640, -4, 422, 14, 6.8, 14, { col: '#8e8a83' }); }
  scene.add(B.split(pm));

  // ---- 배
  const ship = (b, s, hull, cargo) => { const pr = (w, l) => [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l * 0.32], [0, l / 2], [-w / 2, l * 0.32]]; b.prism(pr(16 * s, 110 * s), 0, -2 * s, 0, 10 * s, { col: hull, f: [0.6, 0, 0, 0] }); b.box(0, 8 * s, -42 * s, 13 * s, 15 * s, 13 * s, { col: '#e8e6df', f: [0.5, 0, 0.035, 0] }); b.box(0, 23 * s, -45 * s, 5 * s, 6 * s, 5 * s, { col: '#b8562c' }); if (cargo) for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) b.box(0, (8 + j * 3.2) * s, (-26 + i * 10) * s, 14.5 * s, 3 * s, 9.2 * s, { col: ['#8c3324', '#2b5578', '#5f7a4a', '#b98a2f', '#7d7f80'][(i * 3 + j * 2) % 5] }); };
  const boats = []; const addBoat = (s, hull, cargo, x, z, vx, r) => { const b = new Builder(); ship(b, s, hull, cargo); const m = b.mesh(pm, false); m.position.set(x, 0, z); m.rotation.y = r; scene.add(m); boats.push({ m, vx, x, s }); };
  addBoat(1.7, '#5b2320', true, 1500, 7200, -3, -1.57); addBoat(1.5, '#20364d', true, -900, 8600, 3, 1.57); addBoat(1.2, '#2a2d30', false, 3200, 6100, -2, -1.57); addBoat(0.36, '#f0eee6', false, 260, 640, -2.2, -1.57); addBoat(0.13, '#e6e3da', false, 410, 330, 0.9, 1.4); addBoat(0.12, '#3b6d8c', false, 120, 950, 0.7, 1.7); addBoat(0.12, '#d9d4c8', false, -260, 820, -0.6, -1.4);
  // 먼바다 고기잡이배의 집어등
  { const f = new Builder(); [[-520, 3300], [180, 3900], [620, 3100]].forEach(([x, z], i) => { f.box(x, 0, z, 26, 3, 7, { col: '#c9ccc8', f: [0.6, 0, 0, 0] }); for (let k = 0; k < 5; k++) f.box(x - 9 + k * 4.5, 7, z, 1.8, 1.4, 1.8, { col: '#e9fff2', f: [0.3, 0, 1.6, 0] }); G.uLP.value[10 + i].set(x, z, 16, 300); G.uLC.value[10 + i].set('#d5ffe6').multiplyScalar(0.05); }); scene.add(f.mesh(pm, false, false)); }
  // 오륙도
  const ir = new Builder(); [[-2300, 4300, 60, 42], [-2200, 4390, 45, 33], [-2120, 4460, 38, 27], [-2050, 4540, 30, 20], [-2400, 4240, 70, 38]].forEach(([x, z, r, h], i) => ir.prism(Array.from({ length: 11 }, (_, k) => [Math.cos(k * 0.571) * r * (0.8 + 0.4 * R()), Math.sin(k * 0.571) * r * (0.7 + 0.4 * R())]), x, -3, z, h, { col: '#4d4a3a', taper: 0.55, f: [1, 0, 0, 0] })); scene.add(ir.mesh(pm, false));

  // ---- 자동차
  const carG = [new Builder(), new Builder()], prof = new THREE.Shape(); [[-2.2, .35], [-2.25, .85], [-2.05, .98], [-1.55, 1.02], [-1.0, 1.44], [0.35, 1.47], [1.15, 1.0], [2.05, .84], [2.25, .62], [2.22, .35]].forEach((p, i) => i ? prof.lineTo(p[0], p[1]) : prof.moveTo(p[0], p[1])); prof.closePath();
  const ex = new THREE.ExtrudeGeometry(prof, { depth: 1.5, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.09, bevelSegments: 3 }).translate(0, 0, -0.75).rotateY(-Math.PI / 2), I = new THREE.Matrix4(); carG[0].add(ex, I, { col: '#fff', f: [0.22, 0.35, 0, 0] });
  const gls = { col: '#0b0f12', f: [0.05, 0.6, 0, 0] }, win = pts => { const s = new THREE.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); return new THREE.ShapeGeometry(s); }; const wp = [[-1.4, 1.03], [-.95, 1.36], [.3, 1.39], [.92, 1.03]];
  carG[1].add(win(wp), new THREE.Matrix4().makeRotationY(-Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(-0.885, 0, 0)), gls); carG[1].add(win(wp.map(p => [-p[0], p[1]])), new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(0.885, 0, 0)), gls);
  carG[1].quad(V3(-.72, 1.06, 1.17), V3(.72, 1.06, 1.17), V3(.62, 1.5, .47), V3(-.62, 1.5, .47), gls); carG[1].quad(V3(.7, 1.09, -1.66), V3(-.7, 1.09, -1.66), V3(-.62, 1.47, -1.13), V3(.62, 1.47, -1.13), gls);
  for (const a of [-1.38, 1.38]) for (const b of [-0.78, 0.78]) { const m = new THREE.Matrix4().makeRotationZ(Math.PI / 2).premultiply(new THREE.Matrix4().makeTranslation(b, 0.34, a)); carG[1].add(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18), m, { col: '#141414', f: [0.9, 0, 0, 0] }); carG[1].add(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10), m, { col: '#9a9c9e', f: [0.3, 0.8, 0, 0] }); }
  for (const s of [-0.62, 0.62]) { carG[1].box(s, 0.62, 2.3, 0.36, 0.13, 0.08, { col: '#fff3d6', f: [0.1, 0, 0.9, 0.05] }); carG[1].box(s, 0.78, -2.31, 0.36, 0.12, 0.08, { col: '#c4150e', f: [0.2, 0, 0.4, 0.02] }); }
  const cols = ['#e9e9e7', '#e9e9e7', '#1b1c1e', '#1b1c1e', '#8f9396', '#5c6064', '#27405f', '#7a1c1c', '#d6d2c6'], cars = []; for (let i = 0; i < 22; i++) { const s = i % 2 ? 1 : -1, ln = i % 4 < 2 ? 2.6 : 7.3; cars.push({ x: (i / 22 - 0.5) * 1040 + R() * 20, v: -136 + s * ln, dir: s > 0 ? 1 : -1, sp: 8 + R() * 4, cur: 9, c: cols[Math.floor(R() * cols.length)] }); } for (let i = 0; i < 14; i++) { const x = (i < 7 ? -330 : 130) + i * 26; cars.push({ x, v: -37.2, dir: 1, sp: 0, cur: 0, park: 1, c: cols[Math.floor(R() * cols.length)] }); solid(x, -37.2, 4.6, 1.9, 1.4); }
  const cm = carG.map(g => { const m = new THREE.InstancedMesh(g.geo(), pm, cars.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m; }); cars.forEach((c, i) => cm[0].setColorAt(i, new THREE.Color(c.c)));

  // 전조등 불빛
  const beam = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.2, 13).rotateX(-Math.PI / 2).translate(0, 0.04, 8.6), new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 vU;void main(){vU=vec2(uv.x*2.-1.,1.-uv.y);gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vU;uniform float uNight;void main(){float y=vU.y,w=.35+.65*y;float a=smoothstep(w,w*.3,abs(vU.x))*smoothstep(0.,.12,y)*pow(1.-y,1.6);gl_FragColor=vec4(vec3(1.,.9,.72)*a*uNight*.075,1.);}' }), 22); beam.frustumCulled = false; beam.renderOrder = 3; scene.add(beam);
  // ---- 갈매기
  const g = new Builder(), wh = { col: '#eceeee', f: [0.7, 0, 0, 0] }; g.tube([V3(0, 0, -0.3), V3(0, 0.02, -0.12), V3(0, 0.03, 0.08), V3(0, 0.05, 0.22), V3(0, 0.04, 0.3)], t => [0.02, 0.07, 0.085, 0.055, 0.012][Math.round(t * 4)], wh); for (const s of [-1, 1]) for (const f of [0, 1]) { const q = (a, b, c, d, col) => f ? g.quad(d, c, b, a, { col, f: [0.7, 0, 0, 0] }) : g.quad(a, b, c, d, { col, f: [0.7, 0, 0, 0] }); q(V3(0, .03, -.1), V3(s * .34, .03, -.09), V3(s * .34, .03, .13), V3(0, .03, .12), '#a9b1b6'); q(V3(s * .34, .03, -.09), V3(s * .68, .03, -.2), V3(s * .66, .03, -.07), V3(s * .34, .03, .13), '#7f898f'); }
  const gm = M({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }, { vp: 'attribute vec4 aF;attribute vec2 aFl;', vm: '{float a=sin(uTime*7.5+aFl.x)*aFl.y;float x=abs(position.x);transformed.y+=x*(.15+a*.75)-max(x-.34,0.)*(a*.7+.25);if(aFl.y<0.){transformed.x*=.28;transformed.y=position.y;}}' });
  const gg = g.geo(), NG = 46, gull = [], fl = new Float32Array(NG * 2); for (let i = 0; i < NG; i++) { const sit = i >= 32; gull.push({ sit, cx: (R() - 0.5) * (sit ? 120 : 260), cz: sit ? 0 : 60 + R() * 70, r: 14 + R() * 40, y: 9 + R() * 20, w: (0.14 + R() * 0.12) * (R() < 0.5 ? -1 : 1), p: R() * 6.28, d: 38 + R() * 10 }); fl[i * 2] = R() * 6.28; fl[i * 2 + 1] = sit ? -1 : 0.6; }
  gg.setAttribute('aFl', new THREE.InstancedBufferAttribute(fl, 2)); const gi = new THREE.InstancedMesh(gg, gm, NG); gi.castShadow = true; gi.frustumCulled = false; scene.add(gi);

  const o = new THREE.Object3D();
  return { lamps, update(t, dt, pl) {
    cars.forEach((c, i) => {
      if (!c.park) { let tgt = c.sp; const ahead = (pl.x - c.x) * c.dir; if (Math.abs(pl.v - c.v) < 2.6 && ahead > 0 && ahead < 16) tgt = ahead < 6 ? 0 : 3; for (const k of cars) if (k !== c && !k.park && k.v === c.v) { const a = (k.x - c.x) * c.dir; if (a > 0 && a < 11) tgt = Math.min(tgt, a < 6.5 ? 0 : k.cur); } c.cur += clamp(tgt - c.cur, -9 * dt, 3 * dt); c.x += c.cur * c.dir * dt; if (Math.abs(c.x) > 530) c.x = -Math.sign(c.x) * 529; }
      else if (t > 0.1 && c.done) return; c.done = 1;
      o.position.set(c.x, CITY_Y, c.v + C(c.x)); o.rotation.set(0, c.dir * Math.PI / 2 + slopeRot(c.x), 0); o.scale.setScalar(c.park ? 1 : clamp((530 - Math.abs(c.x)) / 8, 0.01, 1)); o.updateMatrix(); cm[0].setMatrixAt(i, o.matrix); cm[1].setMatrixAt(i, o.matrix); if (i < 22) beam.setMatrixAt(i, o.matrix);
    }); beam.instanceMatrix.needsUpdate = cm[0].instanceMatrix.needsUpdate = cm[1].instanceMatrix.needsUpdate = true;
    gull.forEach((q, i) => {
      const a = q.p + t * q.w; if (q.sit) { const z = q.d + C(q.cx); let y = sandH(q.cx, z) + 0.14; const near = Math.hypot(pl.x - q.cx, pl.v - q.d); q.fly = lerp(q.fly || 0, near < 7 ? 1 : 0, dt * (near < 7 ? 1.6 : 0.15)); y += q.fly * 9; o.position.set(q.cx + q.fly * 5, y, z + q.fly * 8); o.rotation.set(0, q.p + 0.4 * Math.sin(t * 0.3 + q.p), 0); fl[i * 2 + 1] = q.fly > 0.03 ? 0.7 : -1; }
      else { const wob = Math.sin(t * 0.21 + q.p * 3); o.position.set(q.cx + Math.cos(a) * q.r * 1.7, q.y + wob * 3, q.cz + Math.sin(a) * q.r); o.rotation.set(0, -a + (q.w > 0 ? 0 : Math.PI), q.w > 0 ? 0.3 : -0.3); fl[i * 2 + 1] = 0.12 + 0.6 * clamp(Math.sin(t * 0.5 + q.p * 5) * 2, 0, 1); }
      o.scale.setScalar(q.sit ? 1.05 : 1.25); o.updateMatrix(); gi.setMatrixAt(i, o.matrix);
    }); gi.instanceMatrix.needsUpdate = true; gg.attributes.aFl.needsUpdate = true;
    for (const b of boats) { b.m.position.x = b.x + ((b.vx * t) % 1500); b.m.position.y = Math.sin(t * 0.6 + b.x) * 0.25; b.m.rotation.z = Math.sin(t * 0.5 + b.x) * 0.02 / Math.max(b.s, 0.4); }
  } };
}
