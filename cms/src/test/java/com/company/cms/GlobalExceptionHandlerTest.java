package com.company.cms;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 모든 오류 응답이 {"message": "..."} 한 가지 형태를 유지하고, 스택트레이스나 내부 클래스명이
// 클라이언트로 새지 않는지 고정한다. permitAll 경로(/api/auth/**, GET /api/inquiries/*)만 써서
// 보안 필터가 먼저 401로 끊지 않게 한다.
@SpringBootTest
@AutoConfigureMockMvc
class GlobalExceptionHandlerTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void 깨진_JSON은_400과_안내_메시지를_돌려준다() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("JSON")))
                .andExpect(content().string(not(containsString("Exception"))));
    }

    @Test
    void 없는_경로는_500이_아니라_404다() throws Exception {
        mockMvc.perform(get("/api/auth/no-such-endpoint"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void 지원하지_않는_메서드는_405다() throws Exception {
        mockMvc.perform(get("/api/auth/login"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    @Test
    void 경로변수_타입이_틀리면_400이다() throws Exception {
        // 로그인 없이 부를 수 있는 경로로 확인한다 (문의 상세는 로그인이 필요해졌다)
        mockMvc.perform(get("/api/posts/not-a-number"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").isNotEmpty())
                .andExpect(content().string(not(containsString("Exception"))));
    }
}
