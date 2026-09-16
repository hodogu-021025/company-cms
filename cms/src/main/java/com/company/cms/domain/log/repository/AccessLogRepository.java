package com.company.cms.domain.log.repository;

import com.company.cms.domain.log.entity.AccessLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface AccessLogRepository extends JpaRepository<AccessLog, Long> {

    // 특정 경로의 기록만 (테스트가 자기 기록을 찾고 지울 때 전체를 훑지 않도록)
    List<AccessLog> findByRequestUri(String requestUri);

    // REQ-STAT-02: 최근 N일간 일별 방문자 수(고유 IP 기준 - IP는 마스킹되어 저장되므로 동일 대역은 한 명으로 집계됨)
    @Query("""
        SELECT FUNCTION('DATE', a.accessedAt), COUNT(DISTINCT a.ipAddress)
        FROM AccessLog a
        WHERE a.accessedAt >= :from
        GROUP BY FUNCTION('DATE', a.accessedAt)
        ORDER BY FUNCTION('DATE', a.accessedAt)
        """)
    List<Object[]> countDailyVisitors(@Param("from") LocalDateTime from);
}
