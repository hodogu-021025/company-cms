package com.company.cms.domain.attendance.dto;

import com.company.cms.domain.leave.dto.ApprovedLeave;

import java.util.List;

// 월별 기록. month 는 "2026-09". leaves 는 그 달에 걸친 승인된 휴가(표에 연차·반차·병가로 표시).
public record MonthlyAttendanceResponse(String month, List<AttendanceRecordResponse> records, AttendanceSummary summary, List<ApprovedLeave> leaves) {
}
