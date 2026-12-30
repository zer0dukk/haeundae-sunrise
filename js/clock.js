// 현실 시각(한국 시간)으로 정하는 하늘. 접속한 모두가 같은 순간에 같은 하늘을 본다
//   00:00:00 해돋이 시작(6분 20초) → 01:00 까지 아침 → 5분 동안 하루가 빠르게 지나감 → 자정까지 밤
import { clamp } from './core.js';

// 해돋이: 별이 지는 새벽부터 아침까지. 해가 수평선을 넘는 구간이 가장 느리다
const KT = [0, 100, 160, 290, 380], KH = [6.6, 7.25, 7.47, 7.67, 8.2], KS = KT.slice(1).map((t, i) => (KH[i + 1] - KH[i]) / (t - KT[i])), KM = KT.map((_, i) => i === 0 ? KS[0] : i === 4 ? KS[3] : 2 / (1 / KS[i - 1] + 1 / KS[i])), RISE = 7.533;
export const LEN = 380, NIGHT = KH[0];
export const hAt = t => { t = clamp(t, 0, LEN); let i = 0; while (i < 3 && t > KT[i + 1]) i++; const d = KT[i + 1] - KT[i], u = (t - KT[i]) / d; return KH[i] * (1 + 2 * u) * (1 - u) ** 2 + d * KM[i] * u * (1 - u) ** 2 + KH[i + 1] * u * u * (3 - 2 * u) + d * KM[i + 1] * u * u * (u - 1); };
export const riseT = (() => { let a = 0, b = LEN; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (hAt(m) < RISE) a = m; else b = m; } return a; })();

// 기기 시계가 틀려도 같이 보도록 페이지를 준 서버의 시각에 맞춘다. 서버 시각은 1초 단위라 1.5초 넘게 다를 때만 고친다
let off = 0; const DAY = 86400, KST = 9 * 3600, MORNING = 3600, LAPSE = 300;
export async function sync() { try { const a = Date.now(), r = await fetch(location.href.split('#')[0], { method: 'HEAD', cache: 'no-store' }), b = Date.now(), d = Date.parse(r.headers.get('date')) + 500 - (a + b) / 2; if (Number.isFinite(d) && b - a < 4000) off = Math.abs(d) > 1500 ? d : 0; } catch {} }
// 시험용: 주소에 ?at=23:59:50 을 붙이면 내 화면만 그 시각부터 흐른다
const at = /[?&]at=(\d\d):(\d\d):(\d\d)/.exec(location.search), t0 = Date.now(), shift = at ? (() => { const s = +at[1] * 3600 + +at[2] * 60 + +at[3]; return (s - (t0 / 1000 + KST) % DAY) * 1000; })() : 0;
export const now = () => Date.now() + (at ? shift : off);

export function live(ms = now()) {
  const k = ms / 1000 + KST, s = k % DAY, d = new Date(k * 1000), first = d.getUTCMonth() === 0 && d.getUTCDate() === 1 ? d.getUTCFullYear() : 0;
  if (s < LEN) return { mode: 'rise', s, left: 0, hour: hAt(s), first };
  if (s < MORNING) return { mode: 'morning', s, left: DAY - s, hour: 8.2 + (s - LEN) / (MORNING - LEN) * 1.4, first };
  if (s < MORNING + LAPSE) { const u = (s - MORNING) / LAPSE; return { mode: 'lapse', s, left: DAY - s, hour: 9.6 + 9.6 * u * u * (3 - 2 * u), first }; }
  return { mode: 'night', s, left: DAY - s, hour: NIGHT, first };
}
export const hms = s => { s = Math.max(0, Math.floor(s)); return [s / 3600, s / 60 % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'); };
