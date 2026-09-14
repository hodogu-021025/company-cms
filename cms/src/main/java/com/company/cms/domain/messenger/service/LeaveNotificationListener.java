package com.company.cms.domain.messenger.service;

import com.company.cms.domain.leave.event.LeaveDecidedEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

// STAR Bot 의 휴가 알림: 신청자에게 승인·반려 진행 상태표를 보낸다 (같은 트랜잭션 안에서 이벤트를 받는다).
// 결정권자(팀장·관리자)에게는 봇 알림 대신 인트라넷 왼쪽 "알림" 카드에 결정할 신청이 뜬다 (NotificationCard).
// 신청자의 알림 카드 기록은 notification 도메인의 LeaveDecisionNotifier 가 남긴다.
// 양식: 첫 줄 "[알림]"(화면에서 파란색), 그 아래 줄들.
@Component
@RequiredArgsConstructor
public class LeaveNotificationListener {

    public static final String PREFIX = "[알림]";
    private static final String[] WEEKDAYS = {"월", "화", "수", "목", "금", "토", "일"};

    private final MessengerService messengerService;

    @EventListener
    public void onDecided(LeaveDecidedEvent e) {
        messengerService.sendBotMessage(e.requesterId(), statusBoard(e));
    }

    // 신청자에게 보내는 진행 상태표
    //   [알림]
    //   휴가 신청 승인
    //   휴가 종류: 연차 (2일)
    //   시작일: 2026-09-17 (목)
    //   종료일: 2026-09-19 (토)
    //   팀장 승인 - 완료 (개발팀장)
    //   최종 승인 - 대기
    //   최종 승인이 필요합니다.
    private static String statusBoard(LeaveDecidedEvent e) {
        String teamLead;
        String finalLine;
        String closing;
        if (!e.approved()) {
            String by = " (" + e.deciderName() + ")";
            if (e.finalDecision()) {
                teamLead = e.teamLeadSkipped() ? "팀장 승인 - 생략" : "팀장 승인 - 완료" + nameOf(e.teamLeadName());
                finalLine = "최종 승인 - 반려" + by;
            } else {
                teamLead = "팀장 승인 - 반려" + by;
                finalLine = "최종 승인 - 진행 안 함";
            }
            closing = "반려되었습니다." + (e.note() == null ? "" : "\n사유: " + e.note());
        } else if (e.finalDecision()) {
            teamLead = e.teamLeadSkipped() ? "팀장 승인 - 생략" : "팀장 승인 - 완료" + nameOf(e.teamLeadName());
            finalLine = "최종 승인 - 완료 (" + e.deciderName() + ")";
            closing = "최종 승인 되었습니다.";
        } else {
            teamLead = "팀장 승인 - 완료 (" + e.deciderName() + ")";
            finalLine = "최종 승인 - 대기";
            closing = "최종 승인이 필요합니다.";
        }
        return PREFIX
                + "\n" + (e.approved() ? "휴가 신청 승인" : "휴가 신청 반려")
                + "\n휴가 종류: " + e.typeLabel() + " (" + e.days() + "일)"
                + "\n시작일: " + withWeekday(e.startDate())
                + "\n종료일: " + withWeekday(e.endDate())
                + "\n" + teamLead
                + "\n" + finalLine
                + "\n" + closing;
    }

    // "2099-05-18 (월)"
    private static String withWeekday(LocalDate date) {
        return date + " (" + WEEKDAYS[date.getDayOfWeek().getValue() - 1] + ")";
    }

    private static String nameOf(String name) {
        return name == null ? "" : " (" + name + ")";
    }
}
