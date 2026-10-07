package com.company.cms;

import com.company.cms.domain.log.repository.AccessLogRepository;
import com.company.cms.domain.log.service.AccessLogService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 방문 신호: 로그인 없이 보내고, 공개 화면 경로만 방문으로 남는다 (직원 화면·API 경로·봇·형식이 틀린 경로는 버린다)
@SpringBootTest
@AutoConfigureMockMvc
class VisitControllerTest {

    private static final String UA = "Mozilla/5.0 (visit-test)";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private AccessLogService accessLogService;
    @Autowired
    private AccessLogRepository accessLogRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;

    @AfterEach
    void tearDown() {
        transactionTemplate.executeWithoutResult(s -> jdbcTemplate.update("DELETE FROM access_logs WHERE request_uri LIKE '/__visit_test%' OR user_agent = ?", UA));
    }

    @Test
    void 공개_화면_방문만_남고_직원_화면_API_봇_형식이_틀린_경로는_버린다() throws Exception {
        visit("/__visit_test_public", UA).andExpect(status().isNoContent());
        visit("/intranet/attendance", UA).andExpect(status().isNoContent());
        visit("/admin/users", UA).andExpect(status().isNoContent());
        visit("/board/3", UA).andExpect(status().isNoContent());
        visit("/api/posts", UA).andExpect(status().isNoContent());
        visit("not-a-path", UA).andExpect(status().isNoContent());
        visit("/__visit_test_bot", "Googlebot/2.1").andExpect(status().isNoContent());
        mockMvc.perform(post("/api/visits").contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isNoContent());
        accessLogService.flush();

        assertEquals(1, accessLogRepository.findByRequestUri("/__visit_test_public").size());
        assertEquals(0, accessLogRepository.findByRequestUri("/__visit_test_bot").size());
        assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM access_logs WHERE user_agent = ? AND request_uri <> ?",
                Integer.class, UA, "/__visit_test_public"));
    }

    @Test
    void 보관_기간이_지난_방문_기록은_지운다() {
        transactionTemplate.executeWithoutResult(s -> {
            jdbcTemplate.update("INSERT INTO access_logs (ip_address, user_agent, request_uri, accessed_at) VALUES ('1.1.1.0', 'old', '/__visit_test_old', ?)",
                    LocalDateTime.now().minusDays(91));
            jdbcTemplate.update("INSERT INTO access_logs (ip_address, user_agent, request_uri, accessed_at) VALUES ('1.1.1.0', 'new', '/__visit_test_new', ?)",
                    LocalDateTime.now().minusDays(89));
        });

        assertTrue(accessLogService.purgeOld() >= 1);
        assertEquals(0, accessLogRepository.findByRequestUri("/__visit_test_old").size());
        assertEquals(1, accessLogRepository.findByRequestUri("/__visit_test_new").size());
    }

    private org.springframework.test.web.servlet.ResultActions visit(String path, String userAgent) throws Exception {
        return mockMvc.perform(post("/api/visits").header("User-Agent", userAgent)
                .contentType(MediaType.APPLICATION_JSON).content("{\"path\": \"" + path + "\"}"));
    }
}
