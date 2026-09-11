-- 사내 채팅의 온라인 표시용. 인트라넷 채팅 API(방 목록·안 읽은 수 폴링)를 부를 때마다 갱신되며,
-- 최근 몇 분 안에 갱신됐으면 "온라인", 아니면 이 시각을 "마지막 접속"으로 보여준다.
ALTER TABLE users ADD COLUMN last_seen_at DATETIME(6) NULL AFTER last_login_at;
