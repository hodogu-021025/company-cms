package com.company.cms.domain.attendance.dto;

import com.company.cms.domain.leave.dto.ApprovedLeave;

import java.time.LocalDate;
import java.util.List;

// 월별 기록. month 는 "2026-09". leaves 는 그 달에 걸친 승인된 휴가(표에 연차·반차·병가로 표시).
// joinedOn 은 입사일(계정 생성일). 그 전 날짜는 결근으로 보지 않는다
// pendingCorrectionDates 는 그 달에 처리 중인 내 정정 요청의 날짜 (표에 "정정 대기 중"으로 표시하고 같은 날 다시 요청하지 않게)
public record MonthlyAttendanceResponse(String month, List<AttendanceRecordResponse> records, AttendanceSummary summary, List<ApprovedLeave> leaves,
                                        LocalDate joinedOn, List<LocalDate> pendingCorrectionDates) {
}
