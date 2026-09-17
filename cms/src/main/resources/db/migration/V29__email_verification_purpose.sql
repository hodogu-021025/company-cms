-- 이메일 인증을 회원가입 말고 비밀번호 재설정에도 쓴다. 용도마다 따로 진행되도록 (이메일, 용도) 조합으로 한 행.
ALTER TABLE email_verifications
    ADD COLUMN purpose VARCHAR(20) NOT NULL DEFAULT 'SIGNUP' COMMENT 'SIGNUP | PASSWORD_RESET' AFTER email,
    DROP INDEX uk_email_verifications_email,
    ADD UNIQUE KEY uk_email_verifications_email_purpose (email, purpose);
