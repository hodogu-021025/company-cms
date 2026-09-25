-- 공지 알림이 채팅 전체 방 대신 인트라넷 왼쪽 알림 카드로 간다 (아직 열어 보지 않은 최근 공지 = 목록의 N 표시와 같은 기준).
-- 전체 방에 쌓여 있던 공지 알림 메시지와 그 열을 지운다. notice_post_id 만 담던 인덱스(idx_chat_messages_notice_post)는 열과 함께 사라지고,
-- (room_id, message_id, deleted_at, notice_post_id) 인덱스는 앞 세 열로 남는다
DELETE FROM chat_messages WHERE notice_post_id IS NOT NULL;
ALTER TABLE chat_messages DROP COLUMN notice_summary, DROP COLUMN notice_post_id;
