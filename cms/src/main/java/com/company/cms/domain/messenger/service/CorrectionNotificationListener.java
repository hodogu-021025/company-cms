package com.company.cms.domain.messenger.service;

import com.company.cms.domain.attendance.event.CorrectionDecidedEvent;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.LocalDateTime;

// STAR Bot 의 근태 정정 알림: 요청한 사람에게 승인·반려 결과를 보낸다 (휴가 알림과 같은 양식).
// 결정이 커밋된 뒤에 보낸다: 알림을 저장하다 실패해도 정정 결정이 되돌려지지 않게 (실패는 로그만 남긴다).
// 알림 카드의 같은 내용과 읽음 상태는 NotificationType.BOT_ROOM 으로 맞춰진다.
//   [알림]
//   근태 정정 승인
//   날짜: 2026-09-14 (월)
//   출근 09:00 · 퇴근 18:00 · 초과 근무 종료 21:30
//   처리: 개발팀장
@Component
@RequiredArgsConstructor
public class CorrectionNotificationListener {

    private static final String[] WEEKDAYS = {"월", "화", "수", "목", "금", "토", "일"};

    private static final Logger log = LoggerFactory.getLogger(CorrectionNotificationListener.class);

    private final MessengerService messengerService;

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    public void onDecided(CorrectionDecidedEvent e) {
        try {
            send(e);
        } catch (RuntimeException ex) {
            log.warn("STAR Bot 근태 정정 알림을 보내지 못했습니다: requesterId={}", e.requesterId(), ex);
        }
    }

    private void send(CorrectionDecidedEvent e) {
        StringBuilder text = new StringBuilder(LeaveNotificationListener.PREFIX)
                .append('\n').append(e.approved() ? "근태 정정 승인" : "근태 정정 반려")
                .append("\n날짜: ").append(e.workDate()).append(" (").append(WEEKDAYS[e.workDate().getDayOfWeek().getValue() - 1]).append(')');
        StringBuilder times = new StringBuilder();
        append(times, "출근", e.clockIn());
        append(times, "퇴근", e.clockOut());
        append(times, "초과 근무 종료", e.overtimeEnd());
        if (!times.isEmpty()) text.append('\n').append(times);
        text.append("\n처리: ").append(e.deciderName());
        if (!e.approved() && e.note() != null) text.append("\n사유: ").append(e.note());
        messengerService.sendBotMessage(e.requesterId(), text.toString());
    }

    private static void append(StringBuilder out, String label, LocalDateTime at) {
        if (at == null) return;
        if (!out.isEmpty()) out.append(" · ");
        out.append(label).append(' ').append(at.toLocalTime());
    }
}
