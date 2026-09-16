package com.company.cms.domain.attendance.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

// 오늘 카드. record 가 null 이면 아직 출근 전. now 는 서버 시각(화면의 "근무 중 n시간" 계산 기준).
public record TodayAttendanceResponse(
        LocalDate date,
        LocalDateTime now,
        boolean workday,
        AttendanceRecordResponse record,
        // "09:00" / "18:00"
        String workStart,
        String workEnd,
        // 점심시간 "12:00" / "13:00" (근무 시간에서 빠지고, 화면의 근무 현황 막대에도 표시된다)
        String lunchStart,
        String lunchEnd,
        // 지각 허용 분 (화면 안내용)
        int lateAllowanceMinutes
) {
}
