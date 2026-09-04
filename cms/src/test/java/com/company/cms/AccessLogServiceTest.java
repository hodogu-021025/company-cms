package com.company.cms;

import com.company.cms.domain.log.entity.AccessLog;
import com.company.cms.domain.log.repository.AccessLogRepository;
import com.company.cms.domain.log.service.AccessLogService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

@SpringBootTest
class AccessLogServiceTest {

    private static final String MARKER_URI = "/__access_log_service_test__";

    @Autowired
    private AccessLogService accessLogService;
    @Autowired
    private AccessLogRepository accessLogRepository;

    @AfterEach
    void tearDown() {
        accessLogRepository.findAll().stream()
                .filter(log -> MARKER_URI.equals(log.getRequestUri()))
                .forEach(accessLogRepository::delete);
    }

    @Test
    void 접근기록시_IP가_마스킹되어_비동기로_저장된다() throws InterruptedException {
        accessLogService.record("192.168.1.123", "junit-agent", MARKER_URI);

        AccessLog saved = waitForLog();

        assertEquals("192.168.1.0", saved.getIpAddress());
        assertEquals("junit-agent", saved.getUserAgent());
    }

    private AccessLog waitForLog() throws InterruptedException {
        for (int i = 0; i < 20; i++) {
            Optional<AccessLog> found = accessLogRepository.findAll().stream()
                    .filter(log -> MARKER_URI.equals(log.getRequestUri()))
                    .findFirst();
            if (found.isPresent()) {
                return found.get();
            }
            Thread.sleep(100);
        }
        fail("비동기 로그 기록이 시간 내에 완료되지 않았습니다.");
        return null;
    }
}
