# 해운대 산책 맵

부산 해운대를 모티브로 만든 3D 맵을 여럿이 함께 걷고, 한국 시간 자정에 시작되는 해돋이를 같이 봅니다.

열기: https://zer0dukk.github.io/haeundae-sunrise/

빌드 과정은 없습니다. `index.html`과 `js/`를 그대로 정적 호스팅합니다.

- `js/clock.js`: 현실 시각에 맞춘 밤과 해돋이
- `js/net.js`: 멀티플레이 통신 (Supabase Realtime 방송)
- `js/others.js`: 다른 사람 캐릭터, 이름표, 말풍선
- `js/chat.js`: 채팅
- 시험용 주소: `?at=23:59:50`은 내 화면만 그 시각부터, `?room=이름`은 따로 떨어진 방
