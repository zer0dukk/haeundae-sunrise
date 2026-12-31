// 채팅: 방에 있는 사람끼리만 주고받고 어디에도 저장하지 않는다. 화면에는 채팅 기록(최근 60줄)과 머리 위 말풍선으로 보인다
export const cleanChat = s => [...String(s ?? '').replace(/[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/gu, ' ').trim()].slice(0, 80).join('');
const $ = id => document.getElementById(id);

export function makeChat({ send, mine, pl, dom }) {
  const form = $('chat'), input = $('msg'), log = $('chatlog'), btn = $('talk'), box = $('chatbox'); let last = 0, shut = false, unread = 0;
  // 기록 창은 '닫기'로 감춘다. 감춘 동안 온 말은 버튼에 개수로 보이고, 채팅을 열면 다시 나온다
  const show = () => { box.hidden = shut || !log.children.length; btn.textContent = unread ? `채팅 ${unread}` : '채팅'; };
  const add = (who, text) => { const p = document.createElement('p'), b = document.createElement('b'); b.textContent = who; p.append(b, ' ' + text); const end = log.scrollHeight - log.scrollTop - log.clientHeight < 40; log.append(p); while (log.children.length > 60) log.firstChild.remove(); if (shut) unread++; show(); if (end) log.scrollTop = log.scrollHeight; };
  const open = () => { if (shut) { shut = false; unread = 0; show(); log.scrollTop = log.scrollHeight; } form.hidden = false; btn.setAttribute('aria-expanded', 'true'); for (const k in pl.keys) pl.keys[k] = 0; pl.dash = null; input.focus({ preventScroll: true }); };
  const close = () => { form.hidden = true; btn.setAttribute('aria-expanded', 'false'); dom.focus({ preventScroll: true }); };
  btn.onclick = () => form.hidden || shut ? open() : close();
  $('msgx').onclick = close; $('logx').onclick = () => { shut = true; show(); close(); };
  form.onsubmit = e => { e.preventDefault(); const text = cleanChat(input.value); if (!text) return close(); if (performance.now() - last < 1000) return; if (!send(text)) { add('알림', '지금은 연결이 끊겨 보내지 못했어요'); return; } last = performance.now(); add(mine(), text); input.value = ''; close(); };
  input.onkeydown = e => { if (e.code === 'Escape') { e.preventDefault(); close(); } };
  addEventListener('keydown', e => { if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.isComposing && !/^(INPUT|BUTTON|A|SELECT|TEXTAREA)$/.test(e.target.tagName) && !btn.hidden) { e.preventDefault(); open(); } });
  return { add, show: () => { btn.hidden = false; } };
}
