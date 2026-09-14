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
    LEAVE_REJECTED;

    // 휴가 알림. 같은 내용이 STAR Bot 방에도 가므로 읽음 상태를 봇 방과 맞춘다
    public static final Set<NotificationType> LEAVE = EnumSet.of(LEAVE_TEAM_APPROVED, LEAVE_APPROVED, LEAVE_REJECTED);
}
