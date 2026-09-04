package com.company.cms.domain.stats.dto;

import java.util.List;

public record DashboardStats(List<DailyCount> dailyVisitors, List<DailyCount> dailyInquiries) {
}
