-- 관리자가 화면에서 등록하는 챗봇 답변 규칙. 코드에 든 기본 규칙(요금제·기능 등) 뒤에 합쳐져
-- 배포 없이 답변을 추가할 수 있다. keywords 는 쉼표로 구분한 목록이다.
CREATE TABLE chat_faq_rules (
    rule_id    BIGINT       NOT NULL AUTO_INCREMENT,
    created_at DATETIME(6)  NOT NULL,
    updated_at DATETIME(6)  NOT NULL,
    keywords   VARCHAR(500) NOT NULL,
    answer     TEXT         NOT NULL,
    link_label VARCHAR(50)  NULL,
    link_to    VARCHAR(200) NULL,
    active     BIT(1)       NOT NULL DEFAULT b'1',
    PRIMARY KEY (rule_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
