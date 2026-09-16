package com.company.cms.domain.attendance.dto;

import com.company.cms.domain.attendance.entity.AttendanceRecord;

import java.util.List;

// 한 달 요약. 출근일은 기록이 있는 날 수, 총 근무 분은 퇴근까지 찍힌 날만 더한다.
public record AttendanceSummary(int workedDays, int lateDays, int earlyLeaveDays, long totalWorkedMinutes,
                                // 초과 근무가 있던 날 수와 그 합계 분
                                int overtimeDays, long totalOvertimeMinutes) {

    public static AttendanceSummary of(List<AttendanceRecord> records) {
        int late = 0;
        int early = 0;
        long minutes = 0;
        int overtimeDays = 0;
        long overtimeMinutes = 0;
        for (AttendanceRecord r : records) {
            if (r.getStatus().isLate()) late++;
            if (r.getStatus().isEarlyLeave()) early++;
            Long worked = r.workedMinutes();
            if (worked != null) minutes += worked;
            long overtime = r.overtimeMinutes();
            if (overtime > 0) {
                overtimeDays++;
                overtimeMinutes += overtime;
            }
        }
        return new AttendanceSummary(records.size(), late, early, minutes, overtimeDays, overtimeMinutes);
    }
}
