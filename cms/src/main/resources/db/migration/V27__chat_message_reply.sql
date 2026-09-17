-- 답장: 메시지가 어떤 메시지에 대한 답인지 가리킨다. 원본이 지워져도 답장은 남는다 (참조만 비운다).
ALTER TABLE chat_messages
    ADD COLUMN reply_to_id BIGINT NULL COMMENT '답장 대상 메시지' AFTER notice_summary,
    ADD CONSTRAINT fk_chat_messages_reply_to FOREIGN KEY (reply_to_id) REFERENCES chat_messages (message_id) ON DELETE SET NULL;
