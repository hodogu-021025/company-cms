package com.company.cms.domain.leave.controller;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.leave.dto.LeaveBalanceResponse;
import com.company.cms.domain.leave.dto.LeaveCalendarEntry;
import com.company.cms.domain.leave.dto.LeaveDecisionInput;
import com.company.cms.domain.leave.dto.LeaveRequestInput;
import com.company.cms.domain.leave.dto.LeaveRequestResponse;
import com.company.cms.domain.leave.service.LeaveService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

// 근태 2단계: 휴가. /api/intranet/** 은 직원·관리자만. 승인 권한(팀장·관리자)은 서비스에서 확인한다.
@RestController
@RequestMapping("/api/intranet/leaves")
@RequiredArgsConstructor
public class LeaveController {

    private final LeaveService leaveService;

    @GetMapping("/balance")
    public ResponseEntity<LeaveBalanceResponse> balance(@RequestParam(required = false) Integer year, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(leaveService.balance(me.userId(), year));
    }

    @GetMapping
    public ResponseEntity<PageResponse<LeaveRequestResponse>> mine(@RequestParam(defaultValue = "0") int page, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(leaveService.myRequests(me.userId(), page));
    }

    // 내가 낸 진행 중 신청 (인트라넷 알림 카드의 승인 현황)
    // 일정표 달력이 쓰는 휴가 목록 (내 것과 같은 부서의 승인된 휴가)
    @GetMapping("/calendar")
    public ResponseEntity<List<LeaveCalendarEntry>> calendar(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(leaveService.calendar(me.userId(), me.isAdmin(), from, to));
    }

    @GetMapping("/pending")
    public ResponseEntity<List<LeaveRequestResponse>> myPending(@AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(leaveService.myPending(me.userId()));
    }

    @PostMapping
    public ResponseEntity<LeaveRequestResponse> request(@Valid @RequestBody LeaveRequestInput input, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.status(HttpStatus.CREATED).body(leaveService.request(me, input));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<LeaveRequestResponse> cancel(@PathVariable Long id, @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(leaveService.cancel(id, me.userId()));
    }

    // 내가 결정할 차례인 신청 (팀장: 같은 부서 1차, 관리자: 2차)
    @GetMapping("/approvals")
    public ResponseEntity<List<LeaveRequestResponse>> approvals(@AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(leaveService.approvals(me));
    }

    @PostMapping("/{id}/approve")
    public ResponseEntity<LeaveRequestResponse> approve(@PathVariable Long id, @RequestBody(required = false) @Valid LeaveDecisionInput input,
                                                        @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(leaveService.approve(id, me, input == null ? null : input.note()));
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<LeaveRequestResponse> reject(@PathVariable Long id, @Valid @RequestBody LeaveDecisionInput input,
                                                       @AuthenticationPrincipal AuthenticatedUser me) {
        return ResponseEntity.ok(leaveService.reject(id, me, input.note()));
    }
}
