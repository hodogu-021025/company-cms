package com.company.cms.domain.attendance.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.attendance.dto.TeamAttendanceResponse;
import com.company.cms.domain.attendance.service.TeamAttendanceService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import com.company.cms.domain.attendance.dto.MonthlyAttendanceResponse;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.YearMonth;

// 팀 근태: 팀장은 자기 부서, 관리자는 전체(department 로 거른다). 직원은 403
@RestController
@RequestMapping("/api/intranet/attendance/team")
@RequiredArgsConstructor
public class TeamAttendanceController {

    private final TeamAttendanceService teamAttendanceService;

    // month = "2026-09"
    @GetMapping
    public ResponseEntity<TeamAttendanceResponse> team(
            @RequestParam @DateTimeFormat(pattern = "yyyy-MM") YearMonth month,
            @RequestParam(required = false) String department,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(teamAttendanceService.team(currentUser, month, department));
    }

    // 표에서 한 사람을 펼쳤을 때 그 사람의 그 달 날짜별 기록 (관리자: 누구든, 팀장: 같은 부서)
    @GetMapping("/{userId}")
    public ResponseEntity<MonthlyAttendanceResponse> member(
            @PathVariable Long userId,
            @RequestParam @DateTimeFormat(pattern = "yyyy-MM") YearMonth month,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(teamAttendanceService.member(currentUser, userId, month));
    }
}
