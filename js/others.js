// 함께 접속한 사람들: 받은 상태로 그리고, 다음 소식이 올 때까지는 마지막 속도로 움직임을 잇는다
import * as THREE from 'three';
import { C, groundH, clamp, lerp } from './core.js';
import { CAST, sheet, TALL } from './characters.js';

const num = (v, a, b) => Number.isFinite(v) ? clamp(v, a, b) : null, MAX = 40, src = {};
const source = (c, sit) => src[c + (sit ? 's' : '')] ||= new THREE.Source(sheet(c, sit));
export const cleanName = s => String(s ?? '').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim().slice(0, 10);

export class Others {
  constructor(scene, pl, cam) { this.scene = scene; this.pl = pl; this.cam = cam; this.map = new Map(); this.movers = 0; this.box = document.getElementById('tags'); this.v = new THREE.Vector3(); this.onchange = () => {}; this.geo = pl.mesh.geometry; }
  recv(p) {
    const x = num(p.x, -600, 600), z = num(p.z, -500, 300); if (x === null || z === null) return; const c = CAST[p.c] && Number.isInteger(p.c) ? p.c : 0, sit = p.s === 1; let o = this.map.get(p.i), fresh = false;
    if (!o) { if (this.map.size >= MAX) return; fresh = true; o = this.make(); o.x = x; o.z = z; o.y = groundH(x, z); this.map.set(p.i, o); }
    if (o.c !== c || o.sit !== sit) { o.c = c; o.sit = sit; const old = o.tex; o.tex = this.pl.tex.clone(); o.tex.source = source(c, sit); o.tex.repeat.set(1 / 4, 1 / 4); o.tex.needsUpdate = true; o.mat.map = o.depth.map = o.tex; old?.dispose(); }
    o.tx = x; o.tz = z; o.vx = num(p.vx, -10, 10) ?? 0; o.vz = num(p.vz, -10, 10) ?? 0; o.face = num(p.f, -7, 7) ?? 0; if (p.j === 1 && !o.air) { o.vy = 5; o.air = true; } o.age = 0; o.at = performance.now();
    const n = cleanName(p.n) || CAST[c].name; if (n !== o.name) { o.name = n; o.tag.textContent = n; } if (fresh) this.onchange();
  }
  make() {
    // 내 캐릭터의 재질을 복제하면 셰이더를 새로 만들지 않아 누가 들어와도 끊기지 않는다
    const m = this.pl.mat, mat = m.clone(); mat.onBeforeCompile = m.onBeforeCompile; mat.customProgramCacheKey = m.customProgramCacheKey;
    const mesh = new THREE.Mesh(this.geo, mat), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5, side: THREE.DoubleSide }); mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.renderOrder = 1;
    const blob = new THREE.Mesh(this.pl.blob.geometry, this.pl.blob.material.clone()); blob.renderOrder = 4; this.scene.add(mesh, blob); const tag = document.createElement('span'); this.box.append(tag);
    return { mesh, mat, depth, blob, tag, vy: 0, fr: 0, fast: 0, sp: 0, dir: null };
  }
  drop(i) { const o = this.map.get(i); if (!o) return; this.map.delete(i); this.scene.remove(o.mesh, o.blob); o.mat.dispose(); o.depth.dispose(); o.tex.dispose(); o.blob.material.dispose(); o.tag.remove(); this.onchange(); }
  clear() { for (const i of [...this.map.keys()]) this.drop(i); }
  expire() { const t = performance.now(); for (const [i, o] of this.map) if (t - o.at > 75000) this.drop(i); }
  // 통나무의 그 자리에 누가 앉아 있는지
  taken(x, v) { for (const o of this.map.values()) if (o.sit && Math.hypot(o.tx - x, o.tz - v - C(x)) < 0.5) return true; return false; }
  update(dt) {
    const W = innerWidth, H = innerHeight, yaw = this.pl.yaw, cam = this.cam; this.movers = 0;
    for (const o of this.map.values()) {
      o.age += dt; if (o.vx || o.vz) { this.movers++; if (o.age < 2.2) { o.tx += o.vx * dt; o.tz += o.vz * dt; } }
      const dx = o.tx - o.x, dz = o.tz - o.z, d = Math.hypot(dx, dz), k = d > 12 ? 1 : 1 - Math.exp(-dt * 9); o.x += dx * k; o.z += dz * k; const real = d > 12 ? 0 : d * k / Math.max(dt, 1e-3); o.sp = lerp(o.sp, real, 1 - Math.exp(-dt * 14));
      if (o.dir === null) o.dir = o.face; o.dir += Math.atan2(Math.sin(o.face - o.dir), Math.cos(o.face - o.dir)) * (1 - Math.exp(-dt * 14));
      const g = groundH(o.x, o.z); if (o.air) { o.vy -= 14 * dt; o.y += o.vy * dt; if (o.y <= g) { o.y = g; o.air = false; o.vy = 0; } } else o.y = lerp(o.y, g, 1 - Math.exp(-dt * 22));
      const moving = !o.sit && o.sp > 0.35; if (moving) o.fr += dt * (3.2 + Math.min(o.sp, 9) * 1.15); else o.fr = 0; o.fast = lerp(o.fast, moving ? clamp((o.sp - 4.2) / 4, 0, 1) : 0, 1 - Math.exp(-dt * 6));
      const rel = Math.atan2(Math.sin(o.dir - yaw), Math.cos(o.dir - yaw)), a = Math.abs(rel), row = a < 0.8 ? 3 : a > 2.35 ? 0 : rel > 0 ? 1 : 2; o.tex.offset.set(Math.floor(o.fr) % 4 / 4, 1 - (row + 1) / 4);
      const m = o.mesh, h = TALL, w = this.pl.w; m.scale.set(w, h, 1);
      if (o.sit) { const nr = 0.3 * Math.max(0, -Math.cos(rel)), fx = Math.sin(o.face), fz = Math.cos(o.face); m.position.set(o.x + fx * 0.26 - Math.sin(yaw) * nr, o.y - 0.02, o.z + fz * 0.26 - Math.cos(yaw) * nr); m.rotation.set(0, yaw + Math.PI, 0); }
      else { m.position.set(o.x, o.y - 0.03 + Math.abs(Math.sin(o.fr * 1.57)) * 0.09 * o.fast, o.z); m.rotation.set(0, yaw + Math.PI, Math.sin(rel) * 0.17 * o.fast); }
      o.blob.position.set(m.position.x, g + 0.025, m.position.z); o.blob.rotation.y = yaw; o.blob.material.opacity = clamp(1 - (o.y - g), 0.2, 1);
      // 이름표
      const far = Math.hypot(o.x - cam.position.x, o.z - cam.position.z); m.visible = o.blob.visible = far < 320; const q = this.v.set(m.position.x, o.y + h * (o.sit ? 0.72 : 0.98), m.position.z).project(cam), show = q.z < 1 && far < 80 && Math.abs(q.x) < 1.1 && Math.abs(q.y) < 1.1;
      o.tag.style.display = show ? '' : 'none'; if (show) { o.tag.style.transform = `translate(${((q.x + 1) / 2 * W).toFixed(1)}px,${((1 - q.y) / 2 * H).toFixed(1)}px) translate(-50%,-100%)`; o.tag.style.opacity = clamp((80 - far) / 30, 0, 1).toFixed(2); }
    }
  }
}
