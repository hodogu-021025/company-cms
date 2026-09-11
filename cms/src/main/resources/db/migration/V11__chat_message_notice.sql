-- 공지사항이 게시되면 사내 채팅 전체 방에 알림 메시지가 올라간다. 그 메시지는 공지 글 id 를 함께 갖고 있어
-- 화면에서 "공지 보기" 링크가 붙는 카드로 그려진다. 일반 메시지는 NULL.
ALTER TABLE chat_messages ADD COLUMN notice_post_id BIGINT NULL AFTER content;
