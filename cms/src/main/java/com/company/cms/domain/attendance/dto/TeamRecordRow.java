package com.company.cms.domain.attendance.dto;

import com.company.cms.domain.attendance.AttendanceDay;
import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.entity.AttendanceStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;

// 팀 근태·정정 결정함이 읽는 하루 기록: 엔티티를 만들지 않고 필요한 열만 (사람 수 × 날짜 수만큼 읽으므로)
public record TeamRecordRow(Long userId, LocalDate workDate, LocalDateTime clockIn, LocalDateTime clockOut,
                            LocalDateTime overtimeStart, LocalDateTime overtimeEnd, AttendanceStatus status, String note)
        implements AttendanceDay {

    @Override
    public LocalDate getWorkDate() {
        return workDate;
    }

    @Override
    public LocalDateTime getClockIn() {
        return clockIn;
    }

    @Override
    public LocalDateTime getClockOut() {
        return clockOut;
    }

    @Override
    public LocalDateTime getOvertimeStart() {
        return overtimeStart;
    }

    @Override
    public LocalDateTime getOvertimeEnd() {
        return overtimeEnd;
    }

    @Override
    public AttendanceStatus getStatus() {
        return status;
    }

    @Override
    public boolean isOvertimeOnly() {
        return AttendanceRecord.OVERTIME_ONLY_NOTE.equals(note);
    }
}
