package com.company.cms;

import com.company.cms.domain.stats.dto.DailyCount;
import com.company.cms.domain.stats.dto.DashboardStats;
import com.company.cms.domain.stats.service.StatisticsService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class StatisticsServiceTest {

    private static final String MARKER_URI = "/__stats_test__";
    private static final String MARKER_EMAIL = "stats_test@example.com";

    @Autowired
    private StatisticsService statisticsService;
    @Autowired
    private JdbcTemplate jdbcTemplate;

    @AfterEach
    void tearDown() {
        jdbcTemplate.update("DELETE FROM access_logs WHERE request_uri = ?", MARKER_URI);
        jdbcTemplate.update("DELETE FROM inquiries WHERE email = ?", MARKER_EMAIL);
    }

    @Test
    void 최근_30일_방문자수는_고유_IP_기준으로_일자별_집계된다() {
        LocalDate today = LocalDate.now();
        LocalDate targetDate = today.minusDays(2);
        // 개발 DB를 그대로 쓰는 테스트라 그날의 실제 접속 로그가 이미 쌓여 있을 수 있다.
        // 절대값 대신 증가분으로 검증해야 "3건을 남긴 IP 2개 -> 2 증가"라는 고유 IP 집계 자체를 확인할 수 있다.
        long before = findByDate(statisticsService.getDashboardStats(true).dailyVisitors(), targetDate).count();

        insertAccessLog("9.9.9.0", targetDate.atTime(10, 0));
        insertAccessLog("9.9.9.0", targetDate.atTime(15, 0));
        insertAccessLog("8.8.8.0", targetDate.atTime(11, 0));

        DashboardStats stats = statisticsService.getDashboardStats(true);

        assertEquals(30, stats.dailyVisitors().size());
        assertEquals(today.minusDays(29), stats.dailyVisitors().get(0).date());
        assertEquals(today, stats.dailyVisitors().get(29).date());
        assertEquals(2, findByDate(stats.dailyVisitors(), targetDate).count() - before);
    }

    @Test
    void 데이터가_없는_날은_0으로_채워진다() {
        LocalDate today = LocalDate.now();
        insertAccessLog("9.9.9.0", today.atTime(9, 0));

        DashboardStats stats = statisticsService.getDashboardStats(true);

        assertEquals(0, findByDate(stats.dailyVisitors(), today.minusDays(10)).count());
    }

    @Test
    void 일별_문의_접수_건수도_집계된다() {
        LocalDate today = LocalDate.now();
        insertInquiry(today.minusDays(1).atTime(12, 0));
        insertInquiry(today.minusDays(1).atTime(13, 0));

        DashboardStats stats = statisticsService.getDashboardStats(true);

        assertTrue(findByDate(stats.dailyInquiries(), today.minusDays(1)).count() >= 2);
    }

    @Test
    void 관리자가_아니면_대시보드를_조회할_수_없다() {
        assertThrows(AccessDeniedException.class, () -> statisticsService.getDashboardStats(false));
    }

    private DailyCount findByDate(List<DailyCount> counts, LocalDate date) {
        return counts.stream().filter(c -> c.date().equals(date)).findFirst()
                .orElseThrow(() -> new AssertionError("해당 날짜가 결과에 없습니다: " + date));
    }

    private void insertAccessLog(String ip, LocalDateTime accessedAt) {
        jdbcTemplate.update(
                "INSERT INTO access_logs (ip_address, user_agent, request_uri, accessed_at) VALUES (?, ?, ?, ?)",
                ip, "junit-test-agent", MARKER_URI, accessedAt);
    }

    private void insertInquiry(LocalDateTime createdAt) {
        jdbcTemplate.update(
                "INSERT INTO inquiries (inquirer_name, email, subject, message, status, created_at, updated_at) " +
                        "VALUES (?, ?, ?, ?, 'PENDING', ?, ?)",
                "테스트고객", MARKER_EMAIL, "제목", "내용", createdAt, createdAt);
    }
}
