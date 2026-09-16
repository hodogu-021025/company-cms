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
        Long workedMinutes,
        // 초과 근무 구간 (버튼으로 시작·종료). 시작 전이면 둘 다 null
        LocalDateTime overtimeStart,
        LocalDateTime overtimeEnd,
        // 끝난 초과 근무의 분. 진행 중이면 0 (화면이 시작 시각부터 직접 센다)
        long overtimeMinutes,
        // 근무 종료 뒤 출근 없이 초과 근무만 한 날. 출근·퇴근 시각은 의미가 없으니 화면에서 숨긴다
        boolean overtimeOnly
) {
    public static AttendanceRecordResponse from(AttendanceRecord record) {
        return new AttendanceRecordResponse(record.getId(), record.getWorkDate(), record.getClockIn(), record.getClockOut(),
                record.getStatus(), record.workedMinutes(), record.getOvertimeStart(), record.getOvertimeEnd(), record.overtimeMinutes(),
                record.isOvertimeOnly());
    }
}
