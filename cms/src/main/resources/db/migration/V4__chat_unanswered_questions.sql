-- 챗봇이 규칙으로 답하지 못한 질문을 모아 두는 표. 관리자가 어떤 질문이 자주 들어오는지 보고
-- 답변 규칙을 추가하는 데 쓴다. 비회원 질문도 남기므로 user_id 는 선택이고, 로그 성격이라
-- 사용자 삭제와 얽히지 않도록 외래키는 두지 않는다.
CREATE TABLE chat_unanswered_questions (
    question_id         BIGINT       NOT NULL AUTO_INCREMENT,
    created_at          DATETIME(6)  NOT NULL,
    updated_at          DATETIME(6)  NOT NULL,
    question            VARCHAR(300) NOT NULL,
    -- 소문자·공백 정리·끝 문장부호 제거본. 같은 질문을 묶어 세는 기준.
    normalized_question VARCHAR(300) NOT NULL,
    user_id             BIGINT       NULL,
    PRIMARY KEY (question_id),
    KEY idx_chat_unanswered_normalized (normalized_question)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
