-- 근태 정정 요청 보완
--  1) 승인할 때 덮어쓰기 전 그 날 기록(출근·퇴근·초과 근무 종료)을 남긴다. 누가 언제 무엇을 무엇으로 바꿨는지 추적하려고.
--     had_record = 0 이면 기록이 없던 날이라 새로 만든 것이다 (승인 전에는 NULL)
--  2) 한 사람의 같은 날짜에 대기 중인 요청은 하나만: 대기일 때만 값이 있는 생성 열에 유니크를 건다
--     (동시에 두 요청이 들어와 둘 다 앱의 중복 검사를 통과해도 DB 가 막는다. NULL 은 여러 개여도 된다)
ALTER TABLE attendance_corrections
    ADD COLUMN had_record          TINYINT(1)  NULL AFTER decision_note,
    ADD COLUMN before_clock_in     DATETIME(6) NULL AFTER had_record,
    ADD COLUMN before_clock_out    DATETIME(6) NULL AFTER before_clock_in,
    ADD COLUMN before_overtime_end DATETIME(6) NULL AFTER before_clock_out,
    ADD COLUMN pending_date DATE AS (CASE WHEN status = 'PENDING' THEN work_date END) STORED,
    ADD UNIQUE KEY uk_att_correction_pending (user_id, pending_date);
