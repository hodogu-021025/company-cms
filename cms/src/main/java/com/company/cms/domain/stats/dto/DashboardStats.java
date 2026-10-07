package com.company.cms.domain.stats.dto;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

// 관리자 통계 화면: 최근 30일(from~to, 한국 날짜) 일별 추이와 요약
public record DashboardStats(
        LocalDate from,
        LocalDate to,
        // 일별 방문자(고유 IP), 문의 접수, 가입, 순매출(결제 - 환불, 원). 빈 날은 0 으로 채운다
        List<DailyCount> dailyVisitors,
        List<DailyCount> dailyInquiries,
        List<DailyCount> dailySignups,
        List<DailyCount> dailyRevenue,
        Summary summary,
        // 많이 본 화면 (최근 30일, 위에서 5개)
        List<PageCount> topPages
) {

    public record Summary(
            long todayVisitors,
            // 기간 전체의 고유 방문자 (날마다 센 수의 합이 아니다)
            long visitors,
            long pageViews,
            long inquiries,
            long signups,
            long revenue,
            // 지금 전체 계정 수 (시스템 계정 제외)와 구독 중인 계정 수 (플랜별)
            long totalUsers,
            Map<String, Long> subscriptions
    ) {
    }

    public record PageCount(String path, long count) {
    }
}
