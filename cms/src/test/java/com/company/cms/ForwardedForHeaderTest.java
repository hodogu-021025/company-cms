package com.company.cms;

import com.company.cms.domain.log.entity.AccessLog;
import com.company.cms.domain.log.repository.AccessLogRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

@SpringBootTest
@AutoConfigureMockMvc
class ForwardedForHeaderTest {

    private static final String MARKER_URI = "/api/categories";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private AccessLogRepository accessLogRepository;

    @AfterEach
    void tearDown() {
        accessLogRepository.findAll().stream()
                .filter(log -> "203.0.113.0".equals(log.getIpAddress()))
                .forEach(accessLogRepository::delete);
    }

    @Test
    void nginx가_넘겨주는_X_Forwarded_For를_실제_방문자_IP로_인식한다() throws Exception {
        mockMvc.perform(get(MARKER_URI).header("X-Forwarded-For", "203.0.113.5"));

        AccessLog log = waitForLogWithIp("203.0.113.0");
        assertEquals("203.0.113.0", log.getIpAddress());
    }

    private AccessLog waitForLogWithIp(String maskedIp) throws InterruptedException {
        for (int i = 0; i < 20; i++) {
            Optional<AccessLog> found = accessLogRepository.findAll().stream()
                    .filter(log -> maskedIp.equals(log.getIpAddress()))
                    .findFirst();
            if (found.isPresent()) {
                return found.get();
            }
            Thread.sleep(100);
        }
        fail("X-Forwarded-For 기반 로그가 시간 내에 기록되지 않았습니다.");
        return null;
    }
}
