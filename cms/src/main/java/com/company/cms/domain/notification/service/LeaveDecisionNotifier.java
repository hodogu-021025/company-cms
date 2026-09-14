package com.company.cms.domain.notification.service;

import com.company.cms.domain.leave.event.LeaveDecidedEvent;
import com.company.cms.domain.notification.entity.NotificationType;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

// 휴가 신청이 승인·반려되면 신청자의 알림 카드에 남긴다 (STAR Bot 채팅 알림과 함께, 같은 트랜잭션 안에서).
// 결정할 차례인 신청은 알림으로 쌓지 않고 카드가 /api/intranet/leaves/approvals 로 그때그때 계산해 보여준다.
@Component
@RequiredArgsConstructor
public class LeaveDecisionNotifier {

    public static final String LEAVE_PAGE = "/intranet/attendance/leave";

    private final NotificationService notificationService;

    @EventListener
    public void onDecided(LeaveDecidedEvent e) {
        // "연차 2일 · 2026-10-05 ~ 2026-10-06"
        String range = e.startDate().equals(e.endDate()) ? e.startDate().toString() : e.startDate() + " ~ " + e.endDate();
        String summary = e.typeLabel() + " " + e.days() + "일 · " + range;
        if (!e.approved()) {
            notificationService.notify(e.requesterId(), NotificationType.LEAVE_REJECTED, "휴가 반려",
                    summary + (e.note() == null ? "" : "\n사유: " + e.note()), LEAVE_PAGE);
        } else if (e.finalDecision()) {
            notificationService.notify(e.requesterId(), NotificationType.LEAVE_APPROVED, "휴가 최종 승인", summary, LEAVE_PAGE);
        } else {
            notificationService.notify(e.requesterId(), NotificationType.LEAVE_TEAM_APPROVED, "휴가 1차 승인",
                    summary + "\n팀장 승인 완료 · 최종 승인 대기", LEAVE_PAGE);
        }
    }
}
