-- 근태 정정 요청에 초과 근무 종료 시각을 더한다 (자정 24:00 자동 종료된 초과 근무를 실제 끝난 시각으로 고칠 때).
-- 초과 근무만 한 날은 출퇴근 시각이 없어, 그 날의 요청은 초과 근무 종료만 담고 clock_in 을 비워 둔다.
ALTER TABLE attendance_corrections
    MODIFY clock_in DATETIME(6) NULL,
    ADD COLUMN overtime_end DATETIME(6) NULL AFTER clock_out;
