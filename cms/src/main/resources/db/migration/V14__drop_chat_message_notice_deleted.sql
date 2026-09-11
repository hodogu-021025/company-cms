-- 공지가 삭제되면 알림 메시지도 함께 지우기로 해서 "삭제된 공지" 표시 컬럼은 쓰지 않는다.
ALTER TABLE chat_messages DROP COLUMN notice_deleted;
