package com.company.cms.domain.attendance.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.attendance.dto.AttendanceRecordResponse;
import com.company.cms.domain.attendance.dto.MonthlyAttendanceResponse;
import com.company.cms.domain.attendance.dto.TodayAttendanceResponse;
import com.company.cms.domain.attendance.service.AttendanceService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.YearMonth;

// 근태 1단계: 내 출퇴근 기록. /api/intranet/** 은 SecurityConfig 에서 직원·관리자만 통과한다.
@RestController
@RequestMapping("/api/intranet/attendance")
@RequiredArgsConstructor
public class AttendanceController {

    private final AttendanceService attendanceService;

    @GetMapping("/today")
    public ResponseEntity<TodayAttendanceResponse> today(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(attendanceService.today(currentUser.userId()));
    }

    @PostMapping("/clock-in")
    public ResponseEntity<AttendanceRecordResponse> clockIn(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.status(HttpStatus.CREATED).body(attendanceService.clockIn(currentUser.userId()));
    }

    @PostMapping("/clock-out")
    public ResponseEntity<AttendanceRecordResponse> clockOut(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(attendanceService.clockOut(currentUser.userId()));
    }

    // 초과 근무는 18:00 자동 퇴근 뒤 본인이 눌러 시작하고 끝낸다
    @PostMapping("/overtime/start")
    public ResponseEntity<AttendanceRecordResponse> startOvertime(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(attendanceService.startOvertime(currentUser.userId()));
    }

    @PostMapping("/overtime/end")
    public ResponseEntity<AttendanceRecordResponse> endOvertime(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(attendanceService.endOvertime(currentUser.userId()));
    }

    // month = "2026-09"
    @GetMapping("/records")
    public ResponseEntity<MonthlyAttendanceResponse> records(
            @RequestParam @DateTimeFormat(pattern = "yyyy-MM") YearMonth month,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(attendanceService.month(currentUser.userId(), month));
    }
}
