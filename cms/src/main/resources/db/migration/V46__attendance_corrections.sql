-- 근태 정정 요청: 출퇴근을 못 찍었거나 잘못 찍은 날의 출근·퇴근 시각을 고쳐 달라는 요청.
-- 같은 부서 팀장(ROLE_MANAGER) 또는 관리자가 한 번에 승인·반려한다. 승인되면 그 날 근태 기록을 만들거나 고친다.
--  status : PENDING / APPROVED / REJECTED / CANCELED
--  clock_out : 오늘 날짜의 요청이면 비워 둘 수 있다 (출근만 고칠 때)
-- 결정한 사람 계정이 삭제되면 참조만 NULL, 요청한 사람 계정이 삭제되면 요청도 지운다.
CREATE TABLE attendance_corrections (
    correction_id  BIGINT       NOT NULL AUTO_INCREMENT,
    created_at     DATETIME(6)  NOT NULL,
    updated_at     DATETIME(6)  NOT NULL,
    user_id        BIGINT       NOT NULL,
    work_date      DATE         NOT NULL,
    clock_in       DATETIME(6)  NOT NULL,
    clock_out      DATETIME(6)  NULL,
    reason         VARCHAR(300) NOT NULL,
    status         VARCHAR(20)  NOT NULL,
    decider_id     BIGINT       NULL,
    decided_at     DATETIME(6)  NULL,
    decision_note  VARCHAR(200) NULL,
    PRIMARY KEY (correction_id),
    KEY idx_att_correction_user (user_id, work_date),
    KEY idx_att_correction_status (status, created_at),
    CONSTRAINT fk_att_correction_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE,
    CONSTRAINT fk_att_correction_decider FOREIGN KEY (decider_id) REFERENCES users (user_id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
