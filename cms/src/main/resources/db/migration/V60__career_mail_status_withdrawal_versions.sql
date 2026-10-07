-- 채용 관리 점검 (2026-10-07)
-- 1) 결과 안내 메일의 발송 상태: PENDING(보내는 중) / SENT(보냄) / FAILED(실패, 다시 보낼 수 있다). 보내지 않았으면 NULL.
--    notified_at 은 이제 실제로 보낸(SENT) 시각이다. 예전에 보낸 기록은 SENT 로 본다
ALTER TABLE career_applications
    ADD COLUMN result_mail_status VARCHAR(10) NULL COMMENT '결과 메일 발송 상태 (PENDING/SENT/FAILED)' AFTER notified_at,
    -- 2) 지원자가 탈퇴해 이름·연락처·이력서를 지운(익명화한) 시각
    ADD COLUMN withdrawn_at DATETIME(6) NULL COMMENT '지원자 탈퇴로 개인정보를 지운 시각' AFTER resume_purged_at,
    -- 3) 동시 수정 방지 (낙관적 잠금)
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

UPDATE career_applications SET result_mail_status = 'SENT' WHERE notified_at IS NOT NULL;

ALTER TABLE aptitude_questions
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0;

-- 4) 필수 문항은 점수가 없다(틀리면 불합격, AptitudeQuestionService.pointsOf). 처음 넣은 필수 문항(V37)이 1점으로 들어가
--    출제된 뒤에는 비활성화·순서 변경까지 "출제된 문항은 고칠 수 없다"로 거절됐다
UPDATE aptitude_questions SET points = 0 WHERE required = TRUE AND points <> 0;

-- 5) 지우지 못한 파일을 나중에 다시 지우기 위한 목록 (FileDeletionRetryService, 매일 새벽 다시 시도)
CREATE TABLE file_deletion_retries (
    retry_id   BIGINT       NOT NULL AUTO_INCREMENT,
    stored_url VARCHAR(500) NOT NULL COMMENT '지우지 못한 파일 위치',
    attempts   INT          NOT NULL DEFAULT 1 COMMENT '지금까지 시도한 횟수',
    created_at DATETIME(6)  NOT NULL,
    updated_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (retry_id),
    CONSTRAINT uk_file_deletion_retries_url UNIQUE (stored_url)
) COMMENT '지우지 못한 파일 다시 지우기';
