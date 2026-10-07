package com.company.cms;

import com.company.cms.domain.stats.dto.DailyCount;
import com.company.cms.domain.stats.dto.DashboardStats;
import com.company.cms.domain.stats.service.StatisticsService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.security.access.AccessDeniedException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
// MockMvc 를 쓰지 않아도 선언해 둔다. 이 선언이 없으면 이 클래스만 스프링 컨텍스트를 따로 띄워 테스트가 느려진다
@AutoConfigureMockMvc
class StatisticsServiceTest {

    private static final String MARKER_URI = "/__stats_test__";
    private static final String MARKER_EMAIL = "stats_test@example.com";

    @Autowired
    private StatisticsService statisticsService;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;

    // 커넥션 풀이 autocommit=false 로 동작하므로(application.yml, 원격 DB 왕복 절감), 트랜잭션 밖에서 실행한
    // raw JDBC 쓰기는 커밋되지 않고 커넥션 반납 시 롤백된다. 테스트의 직접 INSERT/DELETE 는 반드시 트랜잭션으로 감싼다.
    private void sql(String statement, Object... args) {
        transactionTemplate.executeWithoutResult(status -> jdbcTemplate.update(statement, args));
    }

    @AfterEach
    void tearDown() {
        sql("DELETE FROM access_logs WHERE request_uri = ?", MARKER_URI);
        sql("DELETE FROM inquiries WHERE email = ?", MARKER_EMAIL);
    }

    // 서비스는 한국 날짜(Clock)로 센다. 테스트 JVM 은 UTC 라 LocalDate.now() 를 쓰면 저녁(KST 자정 이후)에 하루가 어긋난다
    private static LocalDate today() {
        return LocalDate.now(com.company.cms.common.config.ClockConfig.ZONE);
    }

    @Test
    void 최근_30일_방문자수는_고유_IP_기준으로_일자별_집계된다() {
        LocalDate today = today();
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
        LocalDate today = today();
        insertAccessLog("9.9.9.0", today.atTime(9, 0));

        DashboardStats stats = statisticsService.getDashboardStats(true);

        assertEquals(0, findByDate(stats.dailyVisitors(), today.minusDays(10)).count());
    }

    // 예전 API 요청 단위 기록("/api/..." 경로와 "/error")은 방문으로 세지 않는다
    @Test
    void API_요청_기록은_방문자에서_빠지고_요약과_많이_본_화면은_방문_기록으로_센다() {
        LocalDate today = today();
        DashboardStats before = statisticsService.getDashboardStats(true);
        sql("INSERT INTO access_logs (ip_address, user_agent, request_uri, accessed_at) VALUES (?, ?, ?, ?)",
                "7.7.7.0", "junit-test-agent", "/api/__stats_test__", today.atTime(0, 30));
        sql("INSERT INTO access_logs (ip_address, user_agent, request_uri, accessed_at) VALUES (?, ?, ?, ?)",
                "7.7.7.0", "junit-stats-error-agent", "/error", today.atTime(0, 30));
        insertAccessLog("6.6.6.0", today.atTime(0, 30));
        insertAccessLog("6.6.6.0", today.atTime(0, 40));
        try {
            DashboardStats after = statisticsService.getDashboardStats(true);
            assertEquals(1, after.summary().todayVisitors() - before.summary().todayVisitors());
            assertEquals(2, after.summary().pageViews() - before.summary().pageViews());
            assertEquals(today, after.to());
            assertEquals(30, after.dailySignups().size());
            assertEquals(30, after.dailyRevenue().size());
            assertTrue(after.topPages().size() <= 5);
            assertTrue(after.topPages().stream().noneMatch(p -> p.path().startsWith("/api/")));
        } finally {
            sql("DELETE FROM access_logs WHERE request_uri = ?", "/api/__stats_test__");
            sql("DELETE FROM access_logs WHERE user_agent = ?", "junit-stats-error-agent");
        }
    }

    @Test
    void 일별_문의_접수_건수도_집계된다() {
        LocalDate today = today();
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
        sql(
                "INSERT INTO access_logs (ip_address, user_agent, request_uri, accessed_at) VALUES (?, ?, ?, ?)",
                ip, "junit-test-agent", MARKER_URI, accessedAt);
    }

    private void insertInquiry(LocalDateTime createdAt) {
        sql(
                "INSERT INTO inquiries (inquirer_name, email, subject, message, status, created_at, updated_at) " +
                        "VALUES (?, ?, ?, ?, 'PENDING', ?, ?)",
                "테스트고객", MARKER_EMAIL, "제목", "내용", createdAt, createdAt);
    }
}
