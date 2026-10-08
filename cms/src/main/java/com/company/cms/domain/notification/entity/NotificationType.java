package com.company.cms.domain.notification.entity;

import java.util.EnumSet;
import java.util.Set;

// 알림 종류. 화면이 종류별 색을 정한다.
public enum NotificationType {
    // 팀장이 1차 승인해 관리자 최종 승인을 기다리는 중
    LEAVE_TEAM_APPROVED,
    // 최종 승인
    LEAVE_APPROVED,
    // 반려 (팀장 또는 관리자)
    LEAVE_REJECTED,
    // 아직 열어 보지 않은 최근 공지 (저장하지 않고 글·읽음 기록에서 그때그때 계산한다: NotificationService)
    NOTICE,
    // 내 글에 댓글이 달림 / 내 댓글에 답글이 달림 (CommentNotifier)
    COMMENT, REPLY,
    // 근태 정정 요청이 승인됨 / 반려됨 (AttendanceCorrectionService)
    CORRECTION_APPROVED, CORRECTION_REJECTED,
    // 끝내지 않은 초과 근무를 자정(24:00)에 자동 종료함. 누르면 그 날짜의 정정 요청 양식으로 간다
    OVERTIME_AUTO_ENDED,
    // 근무 종료 뒤(18시 이후·주말 저녁)에 출근하고 다음 날이 지나도록 퇴근하지 않은 기록을 그 근무일 24:00 으로 자동 퇴근 처리함.
    // 누르면 그 날짜의 정정 요청 양식으로 간다
    CLOCK_OUT_AUTO_CLOSED,
    // 전자결재 (ApprovalService): 내 차례인 결재 요청 / 내 문서 최종 승인 / 내 문서 반려 / 참조자로 받은 문서
    APPROVAL_REQUESTED, APPROVAL_APPROVED, APPROVAL_REJECTED, APPROVAL_CC;

    // 같은 내용이 STAR Bot 방에도 가는 알림 (휴가 결과, 근태 정정 결과). 읽음 상태를 봇 방과 맞춘다
    public static final Set<NotificationType> BOT_ROOM = EnumSet.of(LEAVE_TEAM_APPROVED, LEAVE_APPROVED, LEAVE_REJECTED,
            CORRECTION_APPROVED, CORRECTION_REJECTED);
}
