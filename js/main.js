// 조립: 렌더러, 후처리, 루프, 화면 조작
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { G, C, LOW, cullChunks, clamp, lerp, groundH } from './core.js';
import { Sky } from './sky.js';
import { makeOcean } from './ocean.js';
import { makeGround } from './ground.js';
import { makeCity, signText } from './city.js';
import { makeProps } from './props.js';
import { makeCamp } from './camp.js';
import { Player } from './player.js';
import { CAST, portrait } from './characters.js';
import { hAt, riseT, LEN, live, sync, hms } from './clock.js';
import { Net } from './net.js';
import { Others, cleanName } from './others.js';

// 멀티플레이가 열리는 주소. 외부 연결이 막힌 곳(claude.ai)에서는 이 주소로 안내한다
const HOME = 'https://zer0dukk.github.io/haeundae-sunrise/', SOLO = !/(^|\.)github\.io$|^localhost$|^127\./.test(location.hostname);

const $ = id => document.getElementById(id), test = location.search.includes('test'), frame = () => new Promise(r => setTimeout(r, 0));
const step = async (t, p) => { $('loadt').textContent = t; $('bar').style.width = p + '%'; await frame(); await frame(); };
const touch = matchMedia('(pointer:coarse)').matches;

async function start(saved = {}) {
  let r; try { r = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch { $('loadt').textContent = '이 브라우저에서 WebGL을 켤 수 없어 맵을 열지 못했어요. 하드웨어 가속을 켜거나 다른 브라우저로 열어 주세요.'; return; }
  r.shadowMap.enabled = true; r.shadowMap.type = LOW ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; r.toneMapping = THREE.AgXToneMapping;
  await step('간판 글씨 받는 중', 8); try { await Promise.race([Promise.all(['Black Han Sans', 'Do Hyeon', 'Jua'].map(f => document.fonts.load(`40px "${f}"`, signText)).concat(document.fonts.load('900 40px "Noto Sans KR"', signText))), new Promise(q => setTimeout(q, 5000))]); } catch {}
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, 0.25, 60000), sky = new Sky(scene, r);
  await step('모래와 도로 까는 중', 22); makeGround(scene); makeOcean(scene);
  await step('건물 세우는 중', 42); makeCity(scene); const camp = makeCamp(scene);
  await step('소나무 심는 중', 64); const props = makeProps(scene), pl = new Player(scene, cam, r.domElement); pl.seats = camp.seats;

  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: LOW ? 2 : 4 }), comp = new EffectComposer(r, rt), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.16, 0.7, 1.0); { const f = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => f(w / 2, h / 2); }
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uW: { value: 0 }, uN: { value: 0 } }, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vU;uniform sampler2D tDiffuse;uniform float uW,uN;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec3 c=texture2D(tDiffuse,vU).rgb;float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.17+.16*uW-.10*uN);c=clamp(c,0.,1.);c=mix(c,c*c*(3.-2.*c),.55);c=pow(c,vec3(1.04));c=mix(c,c*vec3(1.045,1.,.94),uW*.8);vec2 q=vU-.5;c*=1.-(.30+.35*uN)*dot(q,q);c*=vec3(1.025,1.,.965);c+=(h(gl_FragCoord.xy)-.5)/200.;gl_FragColor=vec4(c,1.);}` });
  comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(new OutputPass()); comp.addPass(grade);
  // 캔버스 크기는 창이 바뀔 때만 바꾸고, 자동 화질은 안쪽 그림의 해상도만 조절한다.
  // 캔버스 크기를 바꾸면 내용이 지워지므로 반드시 같은 프레임에서 다시 그린다(검은 깜빡임 방지)
  const base = Math.min(devicePixelRatio || 1, LOW ? 1.25 : 1.5); let ratio = LOW ? Math.min(base, 1) : base, cw = 0, ch = 0, dirty = true;
  const size = () => { dirty = false; const w = innerWidth || 1, h = innerHeight || 1; if (w !== cw || h !== ch) { cw = w; ch = h; r.setPixelRatio(base); r.setSize(w, h, false); cam.aspect = w / h; pl.fov = cam.fov = w < h ? 62 : 50; cam.updateProjectionMatrix(); } comp.setPixelRatio(ratio); comp.setSize(w, h); }; size(); addEventListener('resize', () => { dirty = true; });
  let lost = false; r.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; ratio = Math.max(0.6, ratio * 0.75); $('phase').hidden = false; $('phase').textContent = '화면을 다시 불러오는 중이에요'; }); r.domElement.addEventListener('webglcontextrestored', () => { lost = false; dirty = true; phaseS = '-'; applyHour(hour); });

  // ---- 시간
  // 평소에는 현실 시각(clock.js)을 따르고, '미리 보기'를 누른 사람의 화면만 따로 움직인다
  let playT = 0, phaseS = '-', preview = false, L = live();
  const phase = () => { let s = ''; const rise = t => { const left = Math.ceil(riseT - t); return left > 0 ? `해 뜨기까지 ${left >= 60 ? Math.floor(left / 60) + '분 ' : ''}${left % 60}초` : t < 300 ? (L.mode === 'rise' && L.first ? `${L.first}년 첫 해가 떠오르고 있어요` : '해가 떠오르고 있어요') : ''; };
    if (play) s = rise(playT); else if (!preview && L.mode === 'rise') s = rise(L.s); else if (!preview && L.mode === 'night' && L.left <= 60) s = `해돋이 시작까지 ${Math.ceil(L.left)}초`;
    if (s && pl.v <= -14) s += '. 백사장으로 가면 잘 보여요'; if (s !== phaseS) { phaseS = s; $('phase').textContent = s; $('phase').hidden = !s; } };
  let hour = L.hour, wantHour = null, play = false, gen = null, expo = 1, turn = 0;
  const label = h => { const m = Math.round(h * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }, showHour = () => { $('hour').value = hour; $('clock').textContent = label(hour); }, setPreview = on => { preview = on; if (!on) play = false; $('hour').hidden = !on; $('until').hidden = on; $('play').textContent = on ? '현재 시각으로' : '해돋이 미리 보기'; $('play').setAttribute('aria-pressed', on); if (on) showHour(); };
  const applyHour = (h, env) => { sky.setHour(h, env); expo = sky.exposure; bloom.strength = 0.16 + 0.20 * G.uNight.value; grade.uniforms.uN.value = G.uNight.value; const e = Math.asin(sky.dir.y); grade.uniforms.uW.value = clamp(1 - Math.abs(e - 0.03) / 0.22, 0, 1); }; setPreview(false); await step('하늘 계산하는 중', 82); await Promise.race([sync(), new Promise(q => setTimeout(q, 2500))]); L = live(); hour = L.hour; applyHour(hour); r.toneMappingExposure = expo; showHour();
  $('hour').oninput = e => { play = false; hour = +e.target.value; wantHour = hour; showHour(); };
  $('play').onclick = () => { if (!preview && L.mode === 'night' && L.left < 12) return; setPreview(!preview); if (preview) { play = true; playT = 0; hour = hAt(0); wantHour = hour; showHour(); if (pl.v > -14 && !pl.sit) turn = 3; } r.domElement.focus({ preventScroll: true }); };

  // ---- 장소
  const SPOTS = { station: [0, -391, 0, 0.13], gunam: [0, -236, 0, 0.14], plaza: [6, -58, 0.1, 0.16], beach: [-14, 22, 0.5, 0.12], fire: [18.6, 25.4, 0.2, 0.14], mipo: [430, 24, -1.35, 0.14], dongbaek: [-420, 26, 1.45, 0.14] };
  // 여러 명이 같은 곳으로 가도 겹치지 않게 조금씩 흩어 놓는다
  const go = k => { const [x, v, ...r2] = SPOTS[k], j = test ? 0 : 1.6; pl.put(x + (Math.random() * 2 - 1) * j, v - Math.random() * j, ...r2); pl.camera(1); r.domElement.focus({ preventScroll: true }); }; document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
  const where = () => { const { x, v } = pl; return v < -372 ? '해운대역 앞 광장' : v < -152 ? (Math.abs(x) < 14 ? '구남로' : '구남로 골목') : v < -120 ? '해운대해변로' : v < 0 ? (Math.abs(x) < 40 ? '이벤트 광장' : v < -36 ? '호텔 앞길' : x > 380 ? '미포 산책로' : x < -340 ? '동백섬 입구' : '소나무 산책로') : groundH(x, v + C(x)) < 0.15 ? '물가' : '백사장'; };
  go('station'); if (saved.p) { pl.put(saved.p[0], saved.p[1], saved.p[2], saved.p[3]); pl.zoom = saved.p[4]; }
  let who = 0; window.claude?.hot?.snapshot?.(() => ({ p: [pl.x, pl.v, pl.yaw, pl.pitch, pl.zoom], who }));

  // ---- 달리기, 앉기 버튼
  pl.onrun = on => { pl.runOn = on; $('run').setAttribute('aria-pressed', on); }; $('run').onclick = () => { pl.onrun(!pl.runOn); r.domElement.focus({ preventScroll: true }); }; $('sit').onclick = () => { pl.toggleSit(); r.domElement.focus({ preventScroll: true }); };
  let sitS = ''; const sitUI = () => { const s = pl.sit ? '일어나기 (E)' : pl.nearSeat() ? '앉기 (E)' : ''; if (s !== sitS) { sitS = s; $('sit').hidden = !s; if (s) $('sit').textContent = touch ? s.slice(0, -4) : s; } };

  // ---- 캐릭터 고르기
  const CKEY = 'haeundae-char', panel = $('panel'), cast = $('cast');
  const choose = (n, save) => { who = n; pl.useCharacter(n); cast.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', i === n)); if (save) try { localStorage.setItem(CKEY, n); } catch {} };
  CAST.forEach((c, i) => { const b = document.createElement('button'); b.append(portrait(i), c.name); b.onclick = () => choose(i, true); cast.append(b); });
  $('sprite').onclick = () => { panel.hidden = !panel.hidden; $('sprite').setAttribute('aria-expanded', !panel.hidden); }; $('close').onclick = () => { panel.hidden = true; $('sprite').setAttribute('aria-expanded', 'false'); };
  { let k = saved.who; try { k ??= localStorage.getItem(CKEY); } catch {} choose(CAST[k] ? +k : 0, false); }

  // ---- 같이 걷기
  const NKEY = 'haeundae-name', nick = $('nick'); try { nick.value = cleanName(localStorage.getItem(NKEY)); } catch {} nick.oninput = () => { try { localStorage.setItem(NKEY, cleanName(nick.value)); } catch {} }; nick.onkeydown = e => { if (e.code === 'Enter' && !e.isComposing) $('close').click(); };
  const others = new Others(scene, pl, cam); pl.taken = (x, v) => others.taken(x, v); let net = null, netS = 'wait'; const R2 = v => Math.round(v * 100) / 100;
  const mine = () => { const s = pl.sit, go = !s && pl.moving && !document.hidden; return { n: cleanName(nick.value) || CAST[who].name, c: who, x: R2(pl.x), z: R2(pl.v + C(pl.x)), vx: go ? R2(pl.vx) : 0, vz: go ? R2(pl.vz) : 0, f: R2(Math.atan2(Math.sin(pl.face), Math.cos(pl.face))), s: s ? 1 : 0, j: pl.vy > 1 ? 1 : 0 }; };
  const people = fail => { const el = $('people'); el.textContent = netS === 'on' ? (others.map.size ? `${others.map.size + 1}명 함께` : '나 혼자') : fail > 2 ? '연결 안 됨' : '연결 중'; }; others.onchange = () => people(0);
  const connect = () => { if (SOLO) { const a = document.createElement('a'); a.href = HOME; a.target = '_blank'; a.rel = 'noopener'; a.textContent = '친구와 함께 걷기'; $('people').replaceChildren(a); } else { net = new Net(others, mine, (s, fail) => { netS = s; people(fail); }); document.addEventListener('visibilitychange', () => { if (net.on) net.send(); }); } };

  // ---- 파도 소리(합성): 물가에 가까울수록 크다
  let au = null; $('sound').onclick = () => { if (!au) { const A = new (window.AudioContext || window.webkitAudioContext)(), n = A.sampleRate * 6, buf = A.createBuffer(2, n, A.sampleRate); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let b = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b = b * 0.985 + w * 0.06; d[i] = b * 1.4 + w * 0.05; } for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k); } } const mk = (f, q) => { const s = A.createBufferSource(); s.buffer = buf; s.loop = true; s.loopEnd = (n - 4000) / A.sampleRate; const l = A.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = f; l.Q.value = q; const g = A.createGain(); g.gain.value = 0; s.connect(l).connect(g).connect(A.destination); s.start(); return { g, l }; }; au = { A, low: mk(320, 0.3), hi: mk(2600, 0.2), on: false }; const fs = A.createBufferSource(), fb = A.createBuffer(1, A.sampleRate * 5, A.sampleRate), fd = fb.getChannelData(0); for (let k = 0; k < 90; k++) { const at = Math.floor(Math.random() * (fd.length - 900)), am = 0.15 + Math.random() ** 3; for (let i = 0; i < 700; i++) fd[at + i] += (Math.random() * 2 - 1) * am * Math.exp(-i / (40 + 120 * Math.random())); } fs.buffer = fb; fs.loop = true; au.fire = A.createGain(); au.fire.gain.value = 0; fs.connect(au.fire).connect(A.destination); fs.start(); } au.on = !au.on; au.A.resume(); $('sound').setAttribute('aria-pressed', au.on); };
  const audio = t => { if (!au) return; const now = au.A.currentTime; au.fire.gain.setTargetAtTime(au.on ? 0.5 * Math.exp(-camp.near / 5) : 0, now, 0.3); const near = Math.exp(-Math.max(0, 58 - pl.v) / 60) * (au.on ? 1 : 0), w = 0.5 + 0.5 * Math.sin(t * 3.1 / 17 * 6.283 + 1.2); au.low.g.gain.setTargetAtTime(near * (0.5 + 0.4 * w), now, 0.4); au.hi.g.gain.setTargetAtTime(near * (0.05 + 0.32 * w * w * w), now, 0.3); };

  // ---- 터치 조이스틱
  const joy = $('joy'), knob = $('knob'); let jid = null; const jm = e => { const b = joy.getBoundingClientRect(), R = b.width / 2; let x = (e.clientX - b.left - R) / R, y = (e.clientY - b.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`; pl.stick.x = Math.abs(x) < 0.12 ? 0 : x; pl.stick.y = Math.abs(y) < 0.12 ? 0 : -y; };
  joy.onpointerdown = e => { jid = e.pointerId; joy.setPointerCapture(jid); jm(e); }; joy.onpointermove = e => { if (e.pointerId === jid) jm(e); }; joy.onpointerup = joy.onpointercancel = () => { jid = null; knob.style.transform = ''; pl.stick.x = pl.stick.y = 0; };
  addEventListener('keydown', e => { if (/INPUT|SELECT/.test(e.target.tagName) && e.target.type !== 'range') return; if (e.code === 'KeyH' && !e.ctrlKey && !e.metaKey) document.body.classList.toggle('clean'); if (e.code === 'Escape') { document.body.classList.remove('clean'); panel.hidden = true; } });

  let frameN = 0; const tick = (t, dt) => { G.uTime.value = t; pl.update(dt, t); others.update(dt); camp.update(t, pl); G.uInv.value = 1 / r.toneMappingExposure; props.update(t, dt, pl); cullChunks(cam.position.x, cam.position.z); if (frameN++ % (LOW ? 3 : 2) === 0) sky.light.shadow.needsUpdate = true; sky.follow(new THREE.Vector3(pl.x, pl.y, pl.v + C(pl.x)).add(new THREE.Vector3(Math.sin(pl.yaw), 0, Math.cos(pl.yaw)).multiplyScalar(38))); };
  await step('마지막 정리 중', 92);
  if (test) { document.body.classList.add('ready'); $('load').remove(); window.pl = pl; window.simTick = tick; window.dbg = { r, scene, cam, comp, rt, THREE, props, G }; window.others = others; window.hAt = hAt; window.riseT = riseT; window.sunY = () => sky.dir.y; window.simDraw = () => { comp.render(); return r.domElement.toDataURL('image/jpeg', 0.9); }; window.sitUI = sitUI; window.go = go; window.info = () => r.info.render;
    window.shot = (pos, look, h, t = 20, sim = 0) => { applyHour(h); r.toneMappingExposure = expo; if (typeof pos === 'string') { go(pos); } else if (look === 'p') { pl.put(...pos); if (sim < 0) { pl.zoom = pl.dist = -sim; sim = 0; } pl.camera(1); } tick(t, 0.016); for (let i = 0; i < sim; i++) tick(t + i / 30, 1 / 30); if (look && look !== 'p') { cam.position.set(...pos); cam.lookAt(...look); sky.follow(new THREE.Vector3(...pos).lerp(new THREE.Vector3(...look), 0.5)); } sky.light.shadow.needsUpdate = true; cullChunks(cam.position.x, cam.position.z); r.info.autoReset = false; r.info.reset(); comp.render(); return r.domElement.toDataURL('image/jpeg', 0.9); }; window.ready = 1; return; }
  tick(0, 0.016); comp.render(); $('bar').style.width = '100%'; document.body.classList.add('ready'); setTimeout(() => $('load').remove(), 900); r.domElement.focus({ preventScroll: true }); connect(); setInterval(sync, 600000);

  // ---- 루프 + 자동 화질 조절
  let last = performance.now(), T = 0, acc = 0, cnt = 0, lastSet = 0, lastWhere = '', settle = 2.5, envAt = 0, envDue = false, lastUntil = '';
  r.setAnimationLoop(now => {
    const raw = (now - last) / 1000; last = now; if (lost) return; const dt = Math.min(raw, 0.05); T += dt;
    // 자동 화질: 그리기 전에 바꿔야 빈 화면이 보이지 않는다. 내려간 화질은 다시 올리지 않아 오르내림이 없다
    if (settle > 0) settle -= raw; else if (raw < 1) { acc += raw; cnt++; if (acc > 2) { const fps = cnt / acc; acc = cnt = 0; if (fps < 40 && ratio > 0.55) { ratio = Math.max(0.55, ratio * (fps < 24 ? 0.72 : 0.85)); dirty = true; settle = 1; } } }
    if (dirty) size();
    if (wantHour !== null && now - lastSet > 90) { gen = null; applyHour(wantHour, false); wantHour = null; lastSet = now; envDue = true; }
    // 현실 시각. 자정 10초 전에는 미리 보기를 끝내 모두 같은 해돋이를 본다
    { const was = L.mode; L = live(); if (preview && L.mode === 'night' && L.left < 10) setPreview(false); if (was === 'night' && L.mode === 'rise') { setPreview(false); if (pl.v > -14 && !pl.sit) turn = 3; }
      if (!preview) { const far = Math.abs(L.hour - hour) > 0.15; hour = L.hour; if (far) wantHour = hour; else if (!gen && wantHour === null && Math.abs(hour - sky.hour) > (L.mode === 'morning' ? 0.004 : 1e-5)) gen = sky.compute(hour, 2, false);
        const u = hms(L.s); if (u !== lastUntil) { lastUntil = u; $('clock').textContent = u; $('until').textContent = L.mode === 'rise' ? '지금 해돋이가 진행 중이에요' : `자정 해돋이까지 ${hms(Math.ceil(L.left))}`; } } else lastUntil = ''; }
    if (play) { playT += Math.min(raw, 0.25); hour = hAt(playT); if (playT >= LEN) play = false; showHour(); if (!gen) gen = sky.compute(hour, 2, false); }
    if (gen && gen.next().done) { gen = null; expo = sky.exposure; envDue = true; grade.uniforms.uW.value = clamp(1 - Math.abs(Math.asin(sky.dir.y) - 0.03) / 0.22, 0, 1); }
    if (envDue && now - envAt > (play || !preview && (L.mode === 'rise' || L.mode === 'lapse') ? 2500 : 250) && now - lastSet > 200) { envDue = false; envAt = now; sky.bakeEnv(); }
    r.toneMappingExposure = lerp(r.toneMappingExposure, expo, 1 - Math.exp(-dt * 5));
    if (turn > 0) { turn -= dt; if (pl.userYaw > 0 || pl.moving) turn = 0; else { const a = Math.atan2(G.uSunAz.value.x, G.uSunAz.value.y), e = Math.atan2(Math.sin(a - pl.yaw), Math.cos(a - pl.yaw)), k = 1 - Math.exp(-dt * 1.8); pl.yaw += e * k; pl.pitch += (0.05 - pl.pitch) * k; } }
    phase(); bloom.strength = 0.16 + 0.20 * G.uNight.value; grade.uniforms.uN.value = G.uNight.value; tick(T, dt); net?.update(); audio(T); comp.render(); window.__frame?.(r.domElement, ratio);
    const w = where(); if (w !== lastWhere) { lastWhere = w; $('place').textContent = w; } sitUI();
  });
}
const boot = s => start(s || {}).catch(e => { console.error(e); $('loadt').textContent = '맵을 여는 중에 문제가 생겼어요. 새로고침해 주세요.'; });
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
