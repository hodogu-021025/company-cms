-- 초과 근무를 별도 구간으로 기록한다.
-- 18:00 이 되면 서버가 자동으로 퇴근 처리하고, 더 일할 사람은 "초과 근무" 버튼을 눌러 이 구간을 연다.
-- 그래서 초과 근무는 18:00 을 넘겼다고 저절로 쌓이지 않고, 본인이 누른 시간만 남는다.
ALTER TABLE attendance_records
    ADD COLUMN overtime_start DATETIME NULL COMMENT '초과 근무 시작(버튼)' AFTER clock_out,
    ADD COLUMN overtime_end   DATETIME NULL COMMENT '초과 근무 종료(버튼)' AFTER overtime_start;
