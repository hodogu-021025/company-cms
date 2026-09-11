-- 공지가 삭제되면 채팅의 공지 알림은 지우지 않고 "삭제된 공지"로 표시만 바꾼다(링크는 끊는다).
ALTER TABLE chat_messages ADD COLUMN notice_deleted BIT(1) NOT NULL DEFAULT b'0' AFTER notice_summary;
