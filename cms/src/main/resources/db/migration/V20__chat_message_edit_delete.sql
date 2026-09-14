-- 내가 보낸 메시지 수정·삭제.
--  edited_at : 마지막으로 고친 시각 (안 고쳤으면 NULL). 화면에 "수정됨" 표시.
--  deleted_at: 삭제한 시각. 행은 남기고(소프트 삭제) 본문을 "삭제된 메시지입니다" 로 바꾼다.
--              읽은 위치(last_read_message_id)·방 목록의 마지막 메시지 계산이 흔들리지 않게 행을 지우지 않는다.
ALTER TABLE chat_messages
    ADD COLUMN edited_at  DATETIME(6) NULL AFTER attachment_content_type,
    ADD COLUMN deleted_at DATETIME(6) NULL AFTER edited_at;
