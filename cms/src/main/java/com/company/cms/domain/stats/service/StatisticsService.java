package com.company.cms.domain.stats.service;

import com.company.cms.domain.inquiry.repository.InquiryRepository;
import com.company.cms.domain.log.repository.AccessLogRepository;
import com.company.cms.domain.stats.dto.DailyCount;
import com.company.cms.domain.stats.dto.DashboardStats;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StatisticsService {

    private static final int DASHBOARD_PERIOD_DAYS = 30;

    private final AccessLogRepository accessLogRepository;
    private final InquiryRepository inquiryRepository;

    public DashboardStats getDashboardStats(boolean isAdmin) {
        if (!isAdmin) {
            throw new AccessDeniedException("관리자 전용 기능입니다.");
        }

        LocalDate today = LocalDate.now();
        LocalDate from = today.minusDays(DASHBOARD_PERIOD_DAYS - 1L);
        LocalDateTime fromDateTime = from.atStartOfDay();

        List<DailyCount> dailyVisitors = fillGaps(accessLogRepository.countDailyVisitors(fromDateTime), from, today);
        List<DailyCount> dailyInquiries = fillGaps(inquiryRepository.countDailyInquiries(fromDateTime), from, today);

        return new DashboardStats(dailyVisitors, dailyInquiries);
    }

    private List<DailyCount> fillGaps(List<Object[]> rows, LocalDate from, LocalDate to) {
        Map<LocalDate, Long> countsByDate = rows.stream()
                .collect(Collectors.toMap(row -> toLocalDate(row[0]), row -> (Long) row[1]));

        List<DailyCount> result = new ArrayList<>();
        for (LocalDate date = from; !date.isAfter(to); date = date.plusDays(1)) {
            result.add(new DailyCount(date, countsByDate.getOrDefault(date, 0L)));
        }
        return result;
    }

    private LocalDate toLocalDate(Object value) {
        if (value instanceof LocalDate localDate) {
            return localDate;
        }
        if (value instanceof Date sqlDate) {
            return sqlDate.toLocalDate();
        }
        throw new IllegalStateException("예상치 못한 날짜 타입입니다: " + value.getClass());
    }
}
