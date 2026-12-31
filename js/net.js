// 멀티플레이 통신: Supabase Realtime 의 공개 방송 채널만 쓴다. 데이터베이스에는 아무것도 저장하지 않는다
// 무료 한도(초당 100개, 한 달 200만 개, 받는 사람 수만큼 센다)를 넘지 않게 보내는 간격을 사람 수에 맞춘다
const URL_ = 'wss://ygrxzkjxiaaiozcyoier.supabase.co/realtime/v1/websocket?vsn=1.0.0&apikey=sb_publishable_FlnIpnt_manWubDtkGKp7A_lh2PgiYX';
const ROOM = 24; // 한 방의 최대 인원. 넘치면 다음 방으로 간다
export const ME = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(36).padStart(2, '0')).join('');

export class Net {
  // others: 받은 상태를 넘길 곳. mine(): 지금 내 상태
  constructor(others, mine, onstatus) { this.o = others; this.mine = mine; this.st = onstatus; this.room = 1; this.fail = 0; this.ref = 1; this.on = false; this.sentAt = 0; this.last = null;
    this.room = /[?&]room=([a-z0-9-]{1,20})/.exec(location.search)?.[1] || 1; this.open();
    setInterval(() => this.beat(), 1000);
    addEventListener('pagehide', () => this.bye()); addEventListener('pageshow', e => { if (e.persisted) { clearTimeout(this.retry); this.open(); } });
    addEventListener('online', () => { if (!this.on) { clearTimeout(this.retry); this.open(); } }); }
  get topic() { return 'realtime:haeundae-' + this.room; }
  raw(topic, event, payload) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify({ topic, event, payload, ref: String(++this.ref), join_ref: this.jr })); }
  cast(p) { if (this.on) this.raw(this.topic, 'broadcast', { type: 'broadcast', event: 's', payload: { i: ME, ...p } }); }
  open() {
    this.st('wait', this.fail); const old = this.ws; if (old) { old.onclose = old.onmessage = null; old.close(); } let ws; try { ws = this.ws = new WebSocket(URL_); } catch { return this.lost(); }
    ws.onopen = () => { this.pong = performance.now(); this.join(); };
    ws.onclose = () => this.lost();
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.pong = performance.now(); if (m.topic !== this.topic) return;
      if (m.event === 'phx_reply' && m.ref === this.jr) { if (m.payload?.status === 'ok') { this.on = true; this.fail = 0; this.st('on'); this.hello(); this.full = setTimeout(() => { if (typeof this.room === 'number' && this.o.map.size >= ROOM) { this.cast({ bye: 1 }); this.on = false; this.raw(this.topic, 'phx_leave', {}); this.o.clear(); this.room++; this.join(); } }, 2500); } else ws.close(); }
      else if (m.event === 'phx_error' || m.event === 'phx_close') { if (this.on) ws.close(); }
      else if (m.event === 'broadcast' && m.payload?.event === 's') this.hear(m.payload.payload); };
  }
  join() { this.jr = String(++this.ref); this.ws.send(JSON.stringify({ topic: this.topic, event: 'phx_join', ref: this.jr, join_ref: this.jr, payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false } } })); }
  lost() { clearTimeout(this.full); clearTimeout(this.retry); this.on = false; this.fail++; this.st('wait', this.fail); this.retry = setTimeout(() => this.open(), Math.min(30000, 1000 * 2 ** Math.min(this.fail, 5)) * (0.7 + Math.random() * 0.6)); }
  say(p) { if (!this.on) return false; this.cast(p); return true; }
  hello() { this.send({ q: 1 }); }
  bye() { this.cast({ bye: 1 }); this.on = false; this.ws?.close(1000); }
  hear(p) { if (!p || typeof p !== 'object' || typeof p.i !== 'string' || p.i.length > 16 || p.i === ME) return; if (p.bye) return this.o.drop(p.i); if ('t' in p) return this.o.hear(p); this.o.recv(p); if (p.q === 1 && !this.ans) this.ans = setTimeout(() => { this.ans = 0; this.send(); }, 80 + Math.random() * 700); }
  send(extra) { const s = this.mine(); this.last = s; this.sentAt = performance.now(); this.cast({ ...s, ...extra }); }
  beat() { const t = performance.now(), n = this.o.map.size + 1; if (this.ws?.readyState === 1 && t - (this.hb || 0) > 25000) { if (t - this.pong > 90000) { this.ws.onclose = null; this.ws.close(); return this.lost(); } this.hb = t; this.raw('phoenix', 'heartbeat', {}); } if (this.on && n > 1 && t - this.sentAt > Math.max(20, n * n / 30) * 1000) this.send(); this.o.expire(); }
  // 매 프레임 부른다. 방향이나 속도가 바뀌었을 때, 그리고 걷는 동안 가끔 위치를 바로잡으러 보낸다
  update() {
    if (!this.on || !this.o.map.size) return; const t = performance.now(), n = this.o.map.size + 1, a = this.last, gap = Math.max(200, n * (this.o.movers + 1) / 70 * 1000), dt = t - this.sentAt; if (dt < gap) return; const s = this.mine();
    const turned = !a || Math.hypot(s.vx - a.vx, s.vz - a.vz) > 0.9 || (!s.vx && !s.vz) !== (!a.vx && !a.vz) || s.s !== a.s || s.c !== a.c || s.n !== a.n || s.j && !a.j || Math.hypot(s.x - a.x, s.z - a.z) > 14;
    if (turned || (s.vx || s.vz) && dt > Math.max(1000, gap * 2)) this.send();
  }
}
