package com.company.cms.domain.attendance;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;

// 출퇴근 판정 규칙. 1단계에서는 고정값이고, 관리자 설정 단계에서 DB 값으로 옮길 수 있게 한곳에 모아 둔다.
//  - 근무시간 09:00 ~ 18:00, 지각 허용 10분
//  - 출근이 09:10 을 넘으면 지각(09:10:00 까지는 정상), 퇴근이 18:00 전이면 조퇴
//  - 주말(토·일)은 판정하지 않는다 (기록은 남길 수 있지만 지각·조퇴로 잡지 않는다)
public final class AttendanceRules {

    public static final LocalTime WORK_START = LocalTime.of(9, 0);
    public static final LocalTime WORK_END = LocalTime.of(18, 0);
    public static final int LATE_ALLOWANCE_MINUTES = 10;

    private AttendanceRules() {
    }

    public static boolean isWorkday(LocalDate date) {
        DayOfWeek day = date.getDayOfWeek();
        return day != DayOfWeek.SATURDAY && day != DayOfWeek.SUNDAY;
    }

    public static boolean isLate(LocalDate date, LocalTime clockIn) {
        return isWorkday(date) && clockIn.isAfter(WORK_START.plusMinutes(LATE_ALLOWANCE_MINUTES));
    }

    public static boolean isEarlyLeave(LocalDate date, LocalTime clockOut) {
        return isWorkday(date) && clockOut.isBefore(WORK_END);
    }
}
