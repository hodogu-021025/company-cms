package com.company.cms.domain.attendance.dto;

import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.entity.AttendanceStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record AttendanceRecordResponse(
        Long id,
        LocalDate workDate,
        LocalDateTime clockIn,
        // 퇴근 전이면 null
        LocalDateTime clockOut,
        AttendanceStatus status,
        // 출근~퇴근 분. 퇴근 전이면 null
        Long workedMinutes
) {
    public static AttendanceRecordResponse from(AttendanceRecord record) {
        return new AttendanceRecordResponse(record.getId(), record.getWorkDate(), record.getClockIn(), record.getClockOut(),
                record.getStatus(), record.workedMinutes());
    }
}
