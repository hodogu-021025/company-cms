package com.company.cms.domain.attendance.dto;

import com.company.cms.domain.attendance.entity.AttendanceRecord;

import java.util.List;

// 한 달 요약. 출근일은 출근을 찍은 날 수(초과 근무만 한 날은 빼고), 총 근무 분은 퇴근까지 찍힌 날만 더한다.
public record AttendanceSummary(int workedDays, int lateDays, int earlyLeaveDays, long totalWorkedMinutes,
                                // 초과 근무가 있던 날 수와 그 합계 분
                                int overtimeDays, long totalOvertimeMinutes,
                                // 결근 일수 (AttendanceRules.countAbsentDays)
                                int absentDays) {

    public static AttendanceSummary of(List<AttendanceRecord> records) {
        int worked = 0;
        int late = 0;
        int early = 0;
        long minutes = 0;
        int overtimeDays = 0;
        long overtimeMinutes = 0;
        for (AttendanceRecord r : records) {
            if (!r.isOvertimeOnly()) worked++;
            if (r.getStatus().isLate()) late++;
            if (r.getStatus().isEarlyLeave()) early++;
            Long workedMinutes = r.workedMinutes();
            if (workedMinutes != null) minutes += workedMinutes;
            long overtime = r.overtimeMinutes();
            if (overtime > 0) {
                overtimeDays++;
                overtimeMinutes += overtime;
            }
        }
        return new AttendanceSummary(worked, late, early, minutes, overtimeDays, overtimeMinutes, 0);
    }

    public AttendanceSummary withAbsentDays(int absent) {
        return new AttendanceSummary(workedDays, lateDays, earlyLeaveDays, totalWorkedMinutes, overtimeDays, totalOvertimeMinutes, absent);
    }
}
