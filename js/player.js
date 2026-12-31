// 스프라이트 캐릭터: 시트 재생, 이동, 충돌, 3인칭 카메라, 발자국
import * as THREE from 'three';
import { M, G, C, groundH, sandH, shoreV, colliders, clamp, lerp, CITY_Y } from './core.js';
import { sheet, TALL } from './characters.js';

// 스프라이트 시트 규격(기본): 가로 = 걷기 프레임, 세로 = 방향(아래, 왼쪽, 오른쪽, 위). 투명 PNG
export const SHEET = { cols: 4, rows: 4, height: TALL };

// 통나무에 앉은 자리: 옆에서 보면 엉덩이가 통나무 가운데에, 앞뒤에서 보면 통나무 겉면 바로 앞뒤에 오게 놓는다. 숨 쉬듯 아주 조금 오르내린다
export function placeSit(mesh, blob, x, y, z, face, yaw, w, h, drawn, t) {
  const c = Math.cos(face - yaw), d = 0.03 + (c < 0 ? -0.2 * c : 0.01 * c), fx = Math.sin(face), fz = Math.cos(face);
  mesh.position.set(x + fx * d, y + (drawn ? -0.01 - 0.02 * Math.max(0, c) : -0.2 * h), z + fz * d); mesh.scale.set(w, h * (1 + 0.008 * Math.sin(t * 2.1 + x)), 1); mesh.rotation.set(0, yaw + Math.PI, 0); blob.position.set(x + fx * 0.24, y + 0.03, z + fz * 0.24);
}

export class Player {
  constructor(scene, cam, dom) {
    this.fov = cam.fov;
    this.cam = cam; this.dom = dom; this.x = 0; this.v = -386; this.y = CITY_Y; this.vy = 0; this.vx = 0; this.vz = 0; this.face = 0; this.fr = 0; this.yaw = 0; this.pitch = 0.16; this.dist = 7.5; this.zoom = 7.5; this.keys = {}; this.stick = { x: 0, y: 0 }; this.moving = false; this.look = new THREE.Vector3();
    const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    this.mat = M({ map: null, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, specularIntensity: 0, envMapIntensity: 1.15 }, { color: 'float cd_=length(vWP-cameraPosition);if(cd_<2.1&&h21(floor(gl_FragCoord.xy))>smoothstep(.7,2.1,cd_))discard;diffuseColor.rgb*=mix(1.,.47,smoothstep(.12,.5,uSunDir.y));', normal: 'normal=normalize((viewMatrix*vec4(normalize(vec3(uSunDir.x*.7,.75,uSunDir.z*.7)),0.)).xyz);', emit: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.82,.62)*uNight*.045;' }, THREE.MeshPhysicalMaterial);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; scene.add(this.mesh); this.useCharacter(0);
    const bl = document.createElement('canvas'); bl.width = bl.height = 64; const c = bl.getContext('2d'), gr = c.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(0,0,0,.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bl), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.blob.renderOrder = 4; scene.add(this.blob);
    // 발자국
    this.fpN = 160; this.fpI = 0; this.fpD = 0; this.fpS = 1; this.fpA = new Float32Array(this.fpN).fill(-1e3); const fg = new THREE.PlaneGeometry(0.17, 0.36).rotateX(-Math.PI / 2); fg.setAttribute('aT', new THREE.InstancedBufferAttribute(this.fpA, 1));
    this.fp = new THREE.InstancedMesh(fg, new THREE.ShaderMaterial({ uniforms: { uTime: G.uTime, uInv: G.uInv }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'attribute float aT;varying vec2 vU;varying float vA;uniform float uTime;void main(){vU=uv;vA=1.-smoothstep(25.,60.,uTime-aT);gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 vU;varying float vA;uniform float uInv;void main(){vec2 p=vU*2.-1.;float s=length((p-vec2(0.,.35))/vec2(.85,.6)),h=length((p+vec2(0.,.62))/vec2(.62,.34));float a=1.-smoothstep(.7,1.,min(s,h));gl_FragColor=vec4(vec3(.06,.045,.03)*min(uInv,1.)*.6,a*.42*vA);}' }), this.fpN); this.fp.frustumCulled = false; this.fp.renderOrder = 3; const o = new THREE.Object3D(); o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < this.fpN; i++) this.fp.setMatrixAt(i, o.matrix); scene.add(this.fp);
    this.bind();
  }
  // src: canvas/img. 행 1 = 좌우만(오른쪽 그림을 뒤집음), 4 = 아래/왼/오른/위, 8 = 아래부터 시계방향 8방향
  useSheet(src, cols, rows, height = 1.72, pixel) {
    const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, t = new THREE.Texture(src); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; pixel = pixel ?? h / rows <= 160;
    t.magFilter = pixel ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.repeat.set(1 / cols, 1 / rows); this.stand4 = this.sit4 = null; this.tex = t; this.mat.map = t; this.mat.needsUpdate = true;
    this.mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5, side: THREE.DoubleSide }); this.cols = cols; this.rows = rows; this.h = height; this.w = height * (w / cols) / (h / rows);
  }
  // 도트 캐릭터 n번(js/characters.js 의 CAST 순서). 선 그림과 앉은 그림을 함께 쓴다
  useCharacter(n) { this.useSheet(sheet(n), 4, 4, TALL, true); this.stand4 = this.tex; const t = this.tex.clone(); t.source = new THREE.Source(sheet(n, true)); t.needsUpdate = true; this.sit4 = t; if (this.sit) this.setTex(t); }
  bind() {
    const d = this.dom, K = this.keys, typing = e => /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range';
    addEventListener('keydown', e => { if (typing(e) || e.ctrlKey || e.metaKey) return; if (!e.repeat) { const f = /^(KeyW|KeyA|KeyS|KeyD|Arrow)/.test(e.code), now = performance.now(); if (f) { if (this.lastK === e.code && now - this.lastT < 280) this.dash = e.code; this.lastK = e.code; this.lastT = now; } if (e.code === 'KeyR') this.onrun?.(!this.runOn); if (e.code === 'KeyE') this.toggleSit(); } K[e.code] = 1; if (/^(Arrow|Space)/.test(e.code) && e.target.tagName !== 'BUTTON') e.preventDefault(); }); addEventListener('keyup', e => { K[e.code] = 0; if (this.dash === e.code) this.dash = null; }); addEventListener('blur', () => { for (const k in K) K[k] = 0; this.dash = null; });
    const pts = new Map(); let pinch = 0;
    d.addEventListener('pointerdown', e => { d.focus({ preventScroll: true }); pts.set(e.pointerId, [e.clientX, e.clientY]); try { d.setPointerCapture(e.pointerId); } catch {} pinch = 0; });
    d.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (pts.size === 1) { this.yaw -= dx * 0.0052; this.pitch = clamp(this.pitch + dy * 0.004, -0.32, 1.25); this.userYaw = 1.6; } else { const [a, b] = [...pts.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoom = clamp(this.zoom * pinch / l, 2.2, 26); pinch = l; } });
    for (const n of ['pointerup', 'pointercancel']) d.addEventListener(n, e => { pts.delete(e.pointerId); pinch = 0; });
    d.addEventListener('wheel', e => { e.preventDefault(); this.zoom = clamp(this.zoom * Math.exp(e.deltaY * 0.0011), 2.2, 26); }, { passive: false });
  }
  blocked(x, v) { const r = 0.3; for (const c of colliders) if (x > c.x0 - r && x < c.x1 + r && v > c.v0 - r && v < c.v1 + r && this.y < this.floor0 + c.h) return true; return false; }
  allowed(x, v) { if (x < -474 || x > 503 || v < -401) return false; return v < 0 || sandH(x, v + C(x)) > -0.85; }
  // 앉기: 가까운 통나무를 찾아 불을 바라보고 앉는다
  nearSeat() { let b = null, bd = 1.9; for (const s of this.seats || []) { const dx = this.x - s.x, dz = this.v - s.v, a = dx * s.tx + dz * s.tz < 0 ? -0.46 : 0.46, d = Math.hypot(dx - s.tx * a, dz - s.tz * a); if (d < bd) { bd = d; b = { ...s, a }; } } if (b && this.taken) { const free = a => !this.taken(b.x + b.tx * a, b.v + b.tz * a); if (!free(b.a)) { b.a = -b.a; if (!free(b.a)) return null; } } return b; }
  toggleSit() { if (this.sit) { this.standUp(); return; } const s = this.nearSeat(); if (!s || this.y > this.floor0 + 0.6) return; this.sit = { x: s.x + s.tx * s.a, v: s.v + s.tz * s.a, y: s.y, yaw: s.yaw, turn: 1 }; this.vx = this.vz = this.vy = 0; if (this.sit4) this.setTex(this.sit4); }
  standUp() { this.sit = null; if (this.stand4) this.setTex(this.stand4); }
  setTex(t) { t.repeat.copy(this.tex.repeat); this.tex = t; this.mat.map = t; this.mesh.customDepthMaterial.map = t; }
  put(x, v, yaw, pitch) { if (this.sit) this.standUp(); this.x = x; this.v = v; this.yaw = yaw; if (pitch !== undefined) this.pitch = pitch; this.y = groundH(x, v + C(x)); this.vy = this.vx = this.vz = 0; this.face = yaw; this.look.set(x, this.y + 1.35, v + C(x)); this.floor0 = this.y; }
  update(dt, t) {
    const K = this.keys; if (this.sit && (K.KeyW || K.KeyA || K.KeyS || K.KeyD || K.ArrowUp || K.ArrowDown || K.ArrowLeft || K.ArrowRight || K.Space || Math.hypot(this.stick.x, this.stick.y) > 0.3)) this.standUp(); if (this.sit) return this.sitting(dt);
    let ix = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + this.stick.x, iy = (K.KeyW || K.ArrowUp ? 1 : 0) - (K.KeyS || K.ArrowDown ? 1 : 0) + this.stick.y; const l = Math.hypot(ix, iy), m = Math.min(1, l); if (l > 1e-3) { ix /= l; iy /= l; }
    const z = this.v + C(this.x), gy = groundH(this.x, z), wade = gy < 0 ? clamp(1 + gy * 0.7, 0.35, 1) : 1, run = this.runOn || this.dash || K.ShiftLeft || K.ShiftRight || Math.hypot(this.stick.x, this.stick.y) > 0.93, sp = (run ? 8.8 : 3.6) * m * wade, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    // yaw=0 이면 카메라는 +z(바다)를 본다. 화면 오른쪽 = -x
    const tx = (sy * iy - cy * ix) * sp, tz = (cy * iy + sy * ix) * sp, k = 1 - Math.exp(-dt * (run ? 6 : 12)); this.vx += (tx - this.vx) * k; this.vz += (tz - this.vz) * k; const nx = this.x + this.vx * dt, nv = this.v + this.vz * dt - (C(nx) - C(this.x)); this.floor0 = gy;
    if (this.blocked(this.x, this.v)) { this.x = nx; this.v = nv; } else { if (this.allowed(nx, this.v) && !this.blocked(nx, this.v)) this.x = nx; else this.vx *= 0.3; if (this.allowed(this.x, nv) && !this.blocked(this.x, nv)) this.v = nv; else this.vz *= 0.3; }
    const g2 = groundH(this.x, this.v + C(this.x)), air = this.y > g2 + 0.35; if (K.Space && !air && this.vy <= 0) this.vy = 5; this.vy -= 14 * dt; this.y += this.vy * dt; if (this.y <= g2) { this.y = lerp(this.y, g2, 1 - Math.exp(-dt * 22)); if (g2 - this.y > 0.5) this.y = g2; this.vy = Math.max(0, this.vy); } else if (this.vy <= 0 && this.y - g2 < 0.3) { this.y = lerp(this.y, g2, 1 - Math.exp(-dt * 22)); this.vy = 0; }
    const v = Math.hypot(this.vx, this.vz); this.moving = v > 0.35; if (this.moving) { this.face = Math.atan2(this.vx, this.vz); this.fr += dt * (3.2 + Math.min(v, 9) * 1.15); } else this.fr = 0;
    // 카메라: 오래 걸으면 천천히 뒤로 돌아온다
    this.userYaw = Math.max(0, (this.userYaw || 0) - dt); if (this.moving && !this.userYaw && Math.abs(ix) > 0.2 && iy > -0.3) this.yaw -= ix * dt * 0.75;
    // 프레임 선택
    let rel = this.face - this.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel)); let row = 0, flip = false; const a = Math.abs(rel); // 0 = 멀어짐(뒷모습), 양수 = 화면 왼쪽
    if (this.rows === 4) row = a < 0.8 ? 3 : a > 2.35 ? 0 : rel > 0 ? 1 : 2; else if (this.rows === 1) { if (a > 0.3 && a < 2.85) this.fl = rel > 0; flip = !!this.fl; } else if (this.rows === 8) row = ((Math.round((Math.PI - rel) / (Math.PI / 4)) % 8) + 8) % 8; else row = a < 1.57 ? Math.min(1, this.rows - 1) : 0;
    const f = Math.floor(this.fr) % this.cols; this.tex.offset.set((f + (flip ? 1 : 0)) / this.cols, 1 - (row + 1) / this.rows); this.tex.repeat.x = (flip ? -1 : 1) / this.cols;
    const wz = this.v + C(this.x), fast = clamp((v - 4.2) / 4, 0, 1); this.fast = lerp(this.fast || 0, fast, 1 - Math.exp(-dt * 6)); const bob = (this.cols === 1 && this.moving ? Math.abs(Math.sin(this.fr * 1.7)) * 0.07 : 0) + Math.abs(Math.sin(this.fr * 1.57)) * 0.09 * this.fast; this.mesh.position.set(this.x, this.y - 0.03 + bob, wz); this.mesh.scale.set(this.w, this.h, 1); this.mesh.rotation.set(0, this.yaw + Math.PI, Math.sin(rel) * 0.17 * this.fast); this.puff(dt, t, v, g2, wz); this.blob.position.set(this.x, g2 + 0.025, wz); this.blob.rotation.y = this.yaw; this.blob.material.opacity = clamp(1 - (this.y - g2), 0.2, 1);
    // 발자국(모래에서만)
    if (this.v > 2.2 && g2 > 0.02 && this.moving && this.y - g2 < 0.1) { this.fpD += v * dt; if (this.fpD > 0.55) { this.fpD = 0; this.fpS *= -1; const o = new THREE.Object3D(), i = this.fpI++ % this.fpN; o.position.set(this.x + Math.cos(this.face) * 0.12 * this.fpS, g2 + 0.02, wz - Math.sin(this.face) * 0.12 * this.fpS); o.rotation.y = this.face + Math.PI; o.updateMatrix(); this.fp.setMatrixAt(i, o.matrix); this.fpA[i] = t; this.fp.instanceMatrix.needsUpdate = true; this.fp.geometry.attributes.aT.needsUpdate = true; } }
    this.camera(dt);
  }
  sitting(dt) {
    const s = this.sit; this.x = s.x; this.v = s.v; this.y = s.y; this.floor0 = s.y; this.moving = false; this.face = s.yaw; this.fr = 0; this.fast = 0;
    if (s.turn > 0) { s.turn -= dt * 0.7; const d = Math.atan2(Math.sin(s.yaw * 0.6 - this.yaw), Math.cos(s.yaw * 0.6 - this.yaw)); this.yaw += d * (1 - Math.exp(-dt * 4)); if (this.userYaw > 1.5) s.turn = 0; }
    this.userYaw = Math.max(0, (this.userYaw || 0) - dt); let rel = s.yaw - this.yaw; rel = Math.atan2(Math.sin(rel), Math.cos(rel)); const a = Math.abs(rel); let row = 0, flip = false; if (this.rows === 4) row = a < 0.8 ? 3 : a > 2.35 ? 0 : rel > 0 ? 1 : 2; else if (this.rows === 1) flip = rel > 0; else if (this.rows === 8) row = ((Math.round((Math.PI - rel) / (Math.PI / 4)) % 8) + 8) % 8; else row = a < 1.57 ? Math.min(1, this.rows - 1) : 0;
    this.tex.offset.set((flip ? 1 : 0) / this.cols, 1 - (row + 1) / this.rows); this.tex.repeat.x = (flip ? -1 : 1) / this.cols; const z = s.v + C(s.x); placeSit(this.mesh, this.blob, s.x, s.y, z, s.yaw, this.yaw, this.w, this.h, !!this.sit4, G.uTime.value); this.puff(dt, G.uTime.value, 0, s.y, z); this.camera(dt);
  }
  // 달릴 때 발밑에 이는 모래
  puff(dt, t, v, y, z) {
    if (!this.pf) { const N = 48, g = new THREE.BufferGeometry(); this.pp = new Float32Array(N * 3); this.pt = new Float32Array(N).fill(-99); g.setAttribute('position', new THREE.BufferAttribute(this.pp, 3)); g.setAttribute('aT', new THREE.BufferAttribute(this.pt, 1)); this.pf = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: G, transparent: true, depthWrite: false, vertexShader: 'attribute float aT;uniform float uTime;varying float vA;void main(){float k=clamp((uTime-aT)/.7,0.,1.);float s=fract(aT*91.7)*6.283;vA=(1.-k)*step(k,.999);vec3 p=position+vec3(cos(s)*k*.35,k*.42-k*k*.2,sin(s)*k*.35);vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=(60.+160.*k)/max(-q.z,.5);}', fragmentShader: 'varying float vA;uniform vec3 uAmb,uSunCol;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.72,.62,.48)*(uAmb*1.6+uSunCol*.06),smoothstep(1.,.1,r)*vA*.32);}' })); this.pf.frustumCulled = false; this.pf.renderOrder = 11; this.mesh.parent.add(this.pf); this.pi = 0; this.pd = 0; }
    if (v > 5.5 && this.v > 2 && y > 0.05 && this.y - y < 0.15) { this.pd += v * dt; if (this.pd > 0.5) { this.pd = 0; for (let j = 0; j < 2; j++) { const i = this.pi++ % 48; this.pp.set([this.x + (Math.random() - 0.5) * 0.3, y + 0.06, z + (Math.random() - 0.5) * 0.3], i * 3); this.pt[i] = t - j * 0.03; } this.pf.geometry.attributes.position.needsUpdate = this.pf.geometry.attributes.aT.needsUpdate = true; } }
  }
  camera(dt) {
    const wz = this.v + C(this.x), hgt = this.h * (this.sit ? 0.55 : 0.78) + this.zoom * 0.045; this.look.lerp(new THREE.Vector3(this.x, this.y + hgt, wz), 1 - Math.exp(-dt * 14)); const fov = this.fov + 9 * (this.fast || 0); if (Math.abs(fov - this.cam.fov) > 0.02) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); } const cp = Math.cos(this.pitch), dir = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp); let D = this.zoom; const walls = this.walls ||= colliders.filter(c => c.h > 2.2 && c.x1 - c.x0 > 1);
    for (let s = 0.6; s <= this.zoom; s += 0.35) { const x = this.look.x + dir.x * s, y = this.look.y + dir.y * s, z = this.look.z + dir.z * s, v = z - C(x); let hit = false; for (const c of walls) if (x > c.x0 - 0.35 && x < c.x1 + 0.35 && v > c.v0 - 0.35 && v < c.v1 + 0.35 && y < CITY_Y + c.h) { hit = true; break; } if (hit) { D = Math.max(1.5, s - 0.35); break; } }
    this.dist = D < this.dist ? D : lerp(this.dist, D, 1 - Math.exp(-dt * 5)); const p = this.cam.position.copy(this.look).addScaledVector(dir, this.dist); p.y = Math.max(p.y, Math.max(groundH(p.x, p.z), 0) + 0.45); this.cam.lookAt(this.look.x, this.look.y + 0.12, this.look.z);
  }
}
