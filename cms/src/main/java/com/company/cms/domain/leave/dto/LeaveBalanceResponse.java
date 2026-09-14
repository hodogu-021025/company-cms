package com.company.cms.domain.leave.dto;

import java.math.BigDecimal;

// remaining = granted - used - pending (승인 대기 중인 연차 일수도 미리 뺀다).
// pendingCount / approvedCount 는 그 해의 승인 대기·최종 승인 건수(종류 무관).
public record LeaveBalanceResponse(int year, BigDecimal granted, BigDecimal used, BigDecimal pending, long pendingCount, long approvedCount, BigDecimal remaining) {
}
