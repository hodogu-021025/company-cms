package com.company.cms.domain.log.service;

import com.company.cms.common.util.IpMaskingUtil;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentLinkedQueue;

// 방문 기록. 화면이 페이지를 열 때 보내는 방문 신호(VisitController)를 큐에 모았다가 잠깐마다 한 배치로 쓴다
// (rewriteBatchedStatements 로 여러 행 INSERT 한 문장이 된다). 통계(StatisticsService)는 일 단위라 몇 초 늦어도 상관없다.
// request_uri 에는 방문한 화면 경로(/pricing 등)가 들어간다. "/api/" 로 시작하거나 "/error" 인 행은 예전 API 요청 단위 기록이라 통계에서 뺀다.
//
// access-log.enabled=false 면 아무것도 남기지 않는다. 개발 PC 는 운영 DB 를 함께 쓰므로(SSH 터널) 로컬 서버의 방문이
// 운영 통계에 섞이지 않게 application-local.yml 에서 끈다.
@Slf4j
@Service
@RequiredArgsConstructor
public class AccessLogService {

    // 한 번에 쓰는 최대 행 수. 큐가 그보다 길면 다음 차례에 이어서 쓴다
    static final int FLUSH_LIMIT = 500;
    private static final int USER_AGENT_MAX = 500;
    private static final int REQUEST_URI_MAX = 255;

    private final JdbcTemplate jdbcTemplate;
    // 풀의 커넥션이 autocommit=false 라(application.yml) 트랜잭션 없이 쓰면 커밋되지 않고 사라진다.
    // @PreDestroy 에서도 부르는 메서드라 @Transactional 프록시 대신 직접 트랜잭션을 연다
    private final TransactionTemplate transactionTemplate;
    private final ConcurrentLinkedQueue<Entry> pending = new ConcurrentLinkedQueue<>();

    @org.springframework.beans.factory.annotation.Value("${access-log.enabled:true}")
    private boolean enabled = true;
    // 방문 기록을 남겨 두는 날 수 (IP 뒷자리는 가렸지만 브라우저 정보도 있어 오래 두지 않는다). 그 뒤에는 매일 새벽 purgeOld 가 지운다
    @org.springframework.beans.factory.annotation.Value("${access-log.retention-days:90}")
    private int retentionDays = 90;

    private record Entry(String ipAddress, String userAgent, String requestUri, LocalDateTime accessedAt) {
    }

    public void record(String ipAddress, String userAgent, String requestUri) {
        if (!enabled) return;
        pending.add(new Entry(IpMaskingUtil.mask(ipAddress), cut(userAgent, USER_AGENT_MAX), cut(requestUri, REQUEST_URI_MAX),
                LocalDateTime.now()));
    }

    // 모인 기록을 한 배치로 쓴다. 종료할 때도 한 번 더 써서 마지막 방문이 사라지지 않게 한다
    @Scheduled(fixedDelayString = "${access-log.flush-ms:1000}", initialDelayString = "${access-log.flush-ms:1000}")
    @PreDestroy
    public void flush() {
        List<Entry> batch = new ArrayList<>();
        Entry entry;
        while (batch.size() < FLUSH_LIMIT && (entry = pending.poll()) != null) {
            batch.add(entry);
        }
        if (batch.isEmpty()) return;
        try {
            transactionTemplate.executeWithoutResult(status -> jdbcTemplate.batchUpdate(
                    "INSERT INTO access_logs (ip_address, user_agent, request_uri, accessed_at) VALUES (?, ?, ?, ?)",
                    batch,
                    batch.size(),
                    (ps, e) -> {
                        ps.setString(1, e.ipAddress());
                        ps.setString(2, e.userAgent());
                        ps.setString(3, e.requestUri());
                        ps.setTimestamp(4, Timestamp.valueOf(e.accessedAt()));
                    }));
        } catch (RuntimeException ex) {
            // 통계용 기록이라 서비스는 계속 간다. 이 배치는 버린다 (다시 넣으면 DB 장애 동안 큐가 끝없이 자란다)
            log.warn("접속 로그 {}건을 쓰지 못했습니다: {}", batch.size(), ex.getMessage());
        }
    }

    // 매일 새벽 (BatchJobs): 보관 기간이 지난 방문 기록을 지운다
    public int purgeOld() {
        Integer deleted = transactionTemplate.execute(status -> jdbcTemplate.update(
                "DELETE FROM access_logs WHERE accessed_at < ?", Timestamp.valueOf(LocalDateTime.now().minusDays(retentionDays))));
        int count = deleted == null ? 0 : deleted;
        if (count > 0) log.info("보관 기간({}일)이 지난 방문 기록 {}건을 지웠습니다.", retentionDays, count);
        return count;
    }

    private static String cut(String value, int max) {
        return value != null && value.length() > max ? value.substring(0, max) : value;
    }
}
