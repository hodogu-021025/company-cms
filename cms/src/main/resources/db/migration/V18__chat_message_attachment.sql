-- 사내 채팅 메시지에 파일 하나를 붙일 수 있다. 파일 자체는 게시글·문의 첨부와 같은 저장소(로컬 볼륨 또는 S3)에 두고
-- 여기에는 원래 이름·저장 위치·크기·종류만 남긴다. 파일 없는 메시지는 네 컬럼 모두 NULL.
ALTER TABLE chat_messages
    ADD COLUMN attachment_filename     VARCHAR(255) NULL AFTER notice_summary,
    ADD COLUMN attachment_stored_url   VARCHAR(500) NULL AFTER attachment_filename,
    ADD COLUMN attachment_size         BIGINT       NULL AFTER attachment_stored_url,
    ADD COLUMN attachment_content_type VARCHAR(100) NULL AFTER attachment_size;
