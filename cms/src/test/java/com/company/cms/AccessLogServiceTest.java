package com.company.cms;

import com.company.cms.domain.log.entity.AccessLog;
import com.company.cms.domain.log.repository.AccessLogRepository;
import com.company.cms.domain.log.service.AccessLogService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

// MockMvc 를 쓰지 않아도 선언해 둔다. 이 선언이 없으면 이 클래스만 스프링 컨텍스트를 따로 띄워 테스트가 느려진다
@SpringBootTest
@AutoConfigureMockMvc
class AccessLogServiceTest {

    private static final String MARKER_URI = "/__access_log_service_test__";

    @Autowired
    private AccessLogService accessLogService;
    @Autowired
    private AccessLogRepository accessLogRepository;

    @AfterEach
    void tearDown() {
        accessLogRepository.deleteAll(accessLogRepository.findByRequestUri(MARKER_URI));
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
            Optional<AccessLog> found = accessLogRepository.findByRequestUri(MARKER_URI).stream().findFirst();
            if (found.isPresent()) {
                return found.get();
            }
            Thread.sleep(100);
        }
        fail("비동기 로그 기록이 시간 내에 완료되지 않았습니다.");
        return null;
    }
}
