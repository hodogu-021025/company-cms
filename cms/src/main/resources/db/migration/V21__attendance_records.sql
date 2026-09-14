-- 근태 1단계: 출퇴근 기록. 사람마다 하루 한 행(UNIQUE user_id + work_date).
--  clock_in / clock_out : 버튼을 누른 서버 시각 (Asia/Seoul). 퇴근을 아직 안 눌렀으면 clock_out 은 NULL.
--  status : NORMAL / LATE(지각) / EARLY_LEAVE(조퇴) / LATE_EARLY_LEAVE(지각+조퇴). 판정 기준은 AttendanceRules(09:00~18:00).
--  note   : 나중 단계에서 관리자 정정 사유 등을 적는 자리.
-- 계정이 삭제되면 그 사람의 기록도 함께 지운다.
CREATE TABLE attendance_records (
    record_id   BIGINT      NOT NULL AUTO_INCREMENT,
    created_at  DATETIME(6) NOT NULL,
    updated_at  DATETIME(6) NOT NULL,
    user_id     BIGINT      NOT NULL,
    work_date   DATE        NOT NULL,
    clock_in    DATETIME(6) NOT NULL,
    clock_out   DATETIME(6) NULL,
    status      VARCHAR(20) NOT NULL,
    note        VARCHAR(200) NULL,
    PRIMARY KEY (record_id),
    UNIQUE KEY uk_attendance_user_date (user_id, work_date),
    KEY idx_attendance_date (work_date),
    CONSTRAINT fk_attendance_user FOREIGN KEY (user_id) REFERENCES users (user_id) ON DELETE CASCADE
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;
