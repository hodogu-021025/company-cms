-- 공지 알림 카드에 공지 요약도 함께 보여주기 위해 게시 시점의 요약을 메시지에 같이 남긴다.
ALTER TABLE chat_messages ADD COLUMN notice_summary VARCHAR(500) NULL AFTER notice_post_id;
