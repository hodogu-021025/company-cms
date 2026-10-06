-- 관리 기록: 관리자(문의 답변은 직원)가 계정·부서·공휴일·게시판 설정을 바꾼 내역.
-- 한 사람이 지워져도 기록은 남도록 행위자는 이름을 함께 적고 FK 는 NULL 로 바꾼다
CREATE TABLE admin_audit_logs (
    audit_id    BIGINT AUTO_INCREMENT PRIMARY KEY,
    actor_id    BIGINT       NULL COMMENT '바꾼 사람 (계정이 지워지면 NULL)',
    actor_name  VARCHAR(120) NOT NULL COMMENT '바꾼 사람 이름(아이디), 당시 값',
    action      VARCHAR(50)  NOT NULL COMMENT '무엇을 했는지 (관리자 권한 부여 등)',
    target      VARCHAR(200) NOT NULL COMMENT '대상 (계정·부서·날짜 등)',
    detail      VARCHAR(500) NULL COMMENT '덧붙이는 내용',
    created_at  DATETIME(6)  NOT NULL,
    CONSTRAINT fk_admin_audit_actor FOREIGN KEY (actor_id) REFERENCES users (user_id) ON DELETE SET NULL,
    INDEX idx_admin_audit_created (created_at)
);
