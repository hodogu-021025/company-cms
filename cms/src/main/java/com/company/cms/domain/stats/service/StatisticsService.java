package com.company.cms.domain.stats.service;

import com.company.cms.domain.billing.PaymentRepository;
import com.company.cms.domain.inquiry.repository.InquiryRepository;
import com.company.cms.domain.log.repository.AccessLogRepository;
import com.company.cms.domain.messenger.service.MessengerService;
import com.company.cms.domain.stats.dto.DailyCount;
import com.company.cms.domain.stats.dto.DashboardStats;
import com.company.cms.domain.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Date;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

// 관리자 통계 (관리 메뉴 "통계"): 최근 30일 방문자·문의·가입·순매출 추이와 요약, 많이 본 화면.
// 날짜는 한국 시간(Clock) 기준이다
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StatisticsService {

    public static final int DASHBOARD_PERIOD_DAYS = 30;
    private static final int TOP_PAGES = 5;

    private final AccessLogRepository accessLogRepository;
    private final InquiryRepository inquiryRepository;
    private final UserRepository userRepository;
    private final PaymentRepository paymentRepository;
    private final Clock clock;

    public DashboardStats getDashboardStats(boolean isAdmin) {
        if (!isAdmin) {
            throw new AccessDeniedException("관리자 전용 기능입니다.");
        }

        LocalDate today = LocalDate.now(clock);
        LocalDate from = today.minusDays(DASHBOARD_PERIOD_DAYS - 1L);
        LocalDateTime since = from.atStartOfDay();

        List<DailyCount> visitors = fillGaps(accessLogRepository.countDailyVisitors(since), from, today);
        List<DailyCount> inquiries = fillGaps(inquiryRepository.countDailyInquiries(since), from, today);
        List<DailyCount> signups = fillGaps(userRepository.countDailySignups(since, MessengerService.BOT_USERNAME), from, today);
        List<DailyCount> revenue = fillGaps(paymentRepository.sumDailyNetRevenue(since), from, today);

        Map<String, Long> subscriptions = new LinkedHashMap<>();
        for (Object[] row : userRepository.countSubscriptionsByPlan()) {
            subscriptions.put(String.valueOf(row[0]), ((Number) row[1]).longValue());
        }
        DashboardStats.Summary summary = new DashboardStats.Summary(
                visitors.get(visitors.size() - 1).count(),
                accessLogRepository.countVisitorsSince(since),
                accessLogRepository.countPageViewsSince(since),
                sum(inquiries),
                sum(signups),
                sum(revenue),
                userRepository.countByUsernameNot(MessengerService.BOT_USERNAME),
                subscriptions);
        List<DashboardStats.PageCount> topPages = accessLogRepository.topPages(since, PageRequest.of(0, TOP_PAGES)).stream()
                .map(row -> new DashboardStats.PageCount((String) row[0], ((Number) row[1]).longValue()))
                .toList();

        return new DashboardStats(from, today, visitors, inquiries, signups, revenue, summary, topPages);
    }

    private static long sum(List<DailyCount> counts) {
        return counts.stream().mapToLong(DailyCount::count).sum();
    }

    private List<DailyCount> fillGaps(List<Object[]> rows, LocalDate from, LocalDate to) {
        Map<LocalDate, Long> countsByDate = rows.stream()
                .collect(Collectors.toMap(row -> toLocalDate(row[0]), row -> ((Number) row[1]).longValue()));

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
