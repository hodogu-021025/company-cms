package com.company.cms.domain.notification.controller;

import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.attendance.dto.CorrectionDtos;
import com.company.cms.domain.attendance.service.AttendanceCorrectionService;
import com.company.cms.domain.career.dto.CareerPendingSummary;
import com.company.cms.domain.career.service.CareerApplicationService;
import com.company.cms.domain.leave.dto.LeaveRequestResponse;
import com.company.cms.domain.leave.service.LeaveService;
import com.company.cms.domain.notification.dto.NotificationResponse;
import com.company.cms.domain.notification.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.function.Supplier;

// 인트라넷 왼쪽 "알림" 카드가 한 번에 읽는 것 (예전에는 요청 5개를 따로 보냈다: 휴가 결정함, 알림, 내 휴가 진행 현황,
// 채용 대기 요약, 근태 정정 결정함). 요청마다 붙던 인증 처리와 왕복을 한 번으로 줄인다.
// 결정함·채용 요약은 팀장·관리자만 읽고, 부가 정보(내 휴가 현황·채용 요약·정정 결정함)는 실패해도 나머지는 보낸다
@RestController
@RequiredArgsConstructor
public class AlertSummaryController {

    private static final Logger log = LoggerFactory.getLogger(AlertSummaryController.class);

    private final NotificationService notificationService;
    private final LeaveService leaveService;
    private final CareerApplicationService careerApplicationService;
    private final AttendanceCorrectionService correctionService;
    private final com.company.cms.domain.approval.service.ApprovalService approvalService;

    public record AlertSummary(
            List<NotificationResponse> notifications,
            // 팀장·관리자: 결정할 차례인 휴가 신청
            List<LeaveRequestResponse> leaveApprovals,
            // 내가 낸 진행 중인 휴가 신청 (승인 현황)
            List<LeaveRequestResponse> myPendingLeaves,
            // 팀장·관리자: 검토를 기다리는 지원서 요약 (직원이면 null)
            CareerPendingSummary careerPending,
            // 팀장·관리자: 결정할 근태 정정 요청
            List<CorrectionDtos.Response> correctionApprovals,
            // 팀장·관리자: 결재할 차례인 결재 문서 수 (알림을 읽어도 처리할 때까지 카드에 남는다)
            long approvalPending
    ) {
    }

    @GetMapping("/api/intranet/notifications/summary")
    public ResponseEntity<AlertSummary> summary(@AuthenticationPrincipal AuthenticatedUser me) {
        boolean canDecide = me.isManager() || me.isAdmin();
        return ResponseEntity.ok(new AlertSummary(
                notificationService.unread(me.userId(), me.isAdmin()),
                canDecide ? leaveService.approvals(me) : List.of(),
                optional("내 휴가 현황", () -> leaveService.myPending(me.userId()), List.of()),
                canDecide ? optional("채용 대기 요약", () -> careerApplicationService.pendingSummary(careerApplicationService.scopeFor(me)), null) : null,
                canDecide ? optional("근태 정정 결정함", () -> correctionService.approvals(me), List.of()) : List.of(),
                canDecide ? optional("결재 대기 수", () -> approvalService.pendingCount(me), 0L) : 0L));
    }

    private static <T> T optional(String what, Supplier<T> read, T fallback) {
        try {
            return read.get();
        } catch (RuntimeException e) {
            log.warn("알림 카드의 {}을(를) 읽지 못해 빼고 보냅니다: {}", what, e.getMessage());
            return fallback;
        }
    }
}
