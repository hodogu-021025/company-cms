-- 대화방 상단 고정. 참여자별로 고정한 시각을 남기고(고정한 순서), 안 고정했으면 NULL.
-- 어느 기기에서 로그인해도 같은 고정 상태를 보도록 브라우저가 아니라 서버에 둔다.
ALTER TABLE chat_room_members ADD COLUMN pinned_at DATETIME(6) NULL AFTER joined_at;
