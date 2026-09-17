package com.company.cms.domain.leave.dto;

import java.math.BigDecimal;

// 한 해의 신청 집계 (잔여 카드용). 한 쿼리로 세 값을 함께 센다
public record LeaveYearStats(
        // 승인 대기 중인 연차·반차 일수 — 잔여에서 미리 뺀다
        BigDecimal pendingDays,
        // 승인 대기 건수 (종류 무관)
        long pendingCount,
        // 최종 승인 건수 (종류 무관)
        long approvedCount
) {
}
