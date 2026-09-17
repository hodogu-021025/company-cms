-- 회원가입 이메일 인증. 이메일 하나에 행 하나(재발송하면 덮어쓴다).
-- 인증코드와 인증 완료 토큰은 평문이 아니라 해시만 둔다. 가입이 끝나면 행을 지우고, 남은 행은 하루 뒤 정리한다.
CREATE TABLE email_verifications (
    verification_id     BIGINT AUTO_INCREMENT PRIMARY KEY,
    email               VARCHAR(100) NOT NULL COMMENT '소문자로 정규화한 이메일',
    code_hash           VARCHAR(64)  NOT NULL COMMENT '6자리 인증코드의 SHA-256',
    expires_at          DATETIME(6)  NOT NULL COMMENT '인증코드 만료 시각',
    attempts            INT          NOT NULL DEFAULT 0 COMMENT '틀린 횟수',
    last_sent_at        DATETIME(6)  NOT NULL COMMENT '마지막 발송 시각(재발송 간격 제한)',
    verified_token_hash VARCHAR(64)  NULL COMMENT '코드 확인 뒤 가입 요청에 실어 보내는 토큰의 SHA-256',
    verified_until      DATETIME(6)  NULL COMMENT '그 토큰의 만료 시각',
    created_at          DATETIME(6)  NOT NULL,
    updated_at          DATETIME(6)  NOT NULL,
    UNIQUE KEY uk_email_verifications_email (email)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
