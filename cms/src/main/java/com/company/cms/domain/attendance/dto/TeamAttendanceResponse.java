package com.company.cms.domain.attendance.dto;

import com.company.cms.domain.attendance.entity.AttendanceStatus;
import com.company.cms.domain.leave.entity.LeaveType;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// 팀 근태: 팀장은 자기 부서, 관리자는 전체(부서로 거를 수 있다). 사람마다 오늘 상태와 그 달 요약
public record TeamAttendanceResponse(
        String month,
        LocalDate today,
        // 관리자면 true (부서 고르기를 보여준다)
        boolean all,
        // 표에 나온 부서들 (관리자의 부서 고르기용)
        List<String> departments,
        List<Member> members
) {
    public record Member(Long userId, String name, String department, Today today, AttendanceSummary summary) {
    }

    // 오늘 상태. state: OFF(주말·공휴일, 기록 없음) / LEAVE(승인된 휴가) / BEFORE(출근 전) / WORKING(근무 중) /
    // OVERTIME(초과 근무 중) / DONE(퇴근). 시각과 판정은 기록이 있을 때만.
    // leaveType 은 오늘 승인된 휴가가 있을 때 그 종류 (연차·반차·병가), 없으면 null
    public record Today(String state, LocalDateTime clockIn, LocalDateTime clockOut, AttendanceStatus status, LeaveType leaveType) {
    }
}
