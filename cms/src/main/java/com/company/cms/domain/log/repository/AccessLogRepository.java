package com.company.cms.domain.log.repository;

import com.company.cms.domain.log.entity.AccessLog;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

// 방문 기록. request_uri 가 "/api/" 로 시작하거나 "/error" 인 행은 예전 API 요청 단위 기록이라 통계에서 뺀다 (보관 기간이 지나면 지워진다)
public interface AccessLogRepository extends JpaRepository<AccessLog, Long> {

    // 특정 경로의 기록만 (테스트가 자기 기록을 찾고 지울 때 전체를 훑지 않도록)
    List<AccessLog> findByRequestUri(String requestUri);

    // 최근 N일간 일별 방문자 수 (고유 IP 기준. IP 는 뒷자리를 가려 저장하므로 같은 대역은 한 명으로 센다)
    @Query("""
        SELECT FUNCTION('DATE', a.accessedAt), COUNT(DISTINCT a.ipAddress)
        FROM AccessLog a
        WHERE a.accessedAt >= :from AND a.requestUri NOT LIKE '/api/%' AND a.requestUri <> '/error'
        GROUP BY FUNCTION('DATE', a.accessedAt)
        ORDER BY FUNCTION('DATE', a.accessedAt)
        """)
    List<Object[]> countDailyVisitors(@Param("from") LocalDateTime from);

    // 기간 전체의 고유 방문자 수 (날마다 센 수를 더하면 같은 사람이 여러 번 세진다)
    @Query("SELECT COUNT(DISTINCT a.ipAddress) FROM AccessLog a WHERE a.accessedAt >= :from AND a.requestUri NOT LIKE '/api/%' AND a.requestUri <> '/error'")
    long countVisitorsSince(@Param("from") LocalDateTime from);

    @Query("SELECT COUNT(a) FROM AccessLog a WHERE a.accessedAt >= :from AND a.requestUri NOT LIKE '/api/%' AND a.requestUri <> '/error'")
    long countPageViewsSince(@Param("from") LocalDateTime from);

    // 많이 본 화면 (경로, 방문 수)
    @Query("""
        SELECT a.requestUri, COUNT(a) FROM AccessLog a
        WHERE a.accessedAt >= :from AND a.requestUri NOT LIKE '/api/%' AND a.requestUri <> '/error'
        GROUP BY a.requestUri
        ORDER BY COUNT(a) DESC
        """)
    List<Object[]> topPages(@Param("from") LocalDateTime from, Pageable limit);
}
