// 도트 캐릭터 6명. 그림은 tools/draw.py 로 만들어 sprites.js 에 넣었다.
// 시트: 칸 112x168, 줄 = 앞, 왼쪽, 오른쪽, 뒤 / 걷기 시트는 가로 4칸, 앉기 시트는 1칸
import DATA from './sprites.js';
export const CW = 112, CH = 168, TALL = 2.0;
export const CAST = [['sprout', '별싹이'], ['icecream', '아림'], ['pink', '구렙헤'], ['beret', '반빨'], ['leaf', '니다'], ['brown', '박박이']].map(([id, name]) => ({ id, name }));
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const IMG = await Promise.all(DATA.map(p => Promise.all(p.map(load))));
// 두 시트의 크기를 4x4 로 맞춘다(앉기는 첫 칸만 쓰므로 같은 그림을 네 번)
const make = (img, rep) => { const cv = document.createElement('canvas'); cv.width = CW * 4; cv.height = CH * 4; const c = cv.getContext('2d'); for (let f = 0; f < (rep ? 4 : 1); f++) c.drawImage(img, f * CW, 0); return cv; };
export const sheet = (n, sit) => make(IMG[n][sit ? 1 : 0], sit);
export function portrait(n) { const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH - 8; cv.getContext('2d').drawImage(IMG[n][0], 0, -8); return cv; }
