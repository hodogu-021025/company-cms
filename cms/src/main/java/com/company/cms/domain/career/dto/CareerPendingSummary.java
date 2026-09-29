package com.company.cms.domain.career.dto;

// 알림 카드용: 검토를 기다리는 지원서(접수 상태) 건수와 가장 최근 한 건. 목록 전체를 내려받지 않고 건수만 센다
public record CareerPendingSummary(long count, String latestApplicantName, String latestPostingTitle) {

    public static final CareerPendingSummary NONE = new CareerPendingSummary(0, null, null);
}
