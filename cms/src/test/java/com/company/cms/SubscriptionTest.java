package com.company.cms;

import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.mail.LoggingVerificationMailer;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class SubscriptionTest {

    private static final String USERNAME = "subscription_test_member";
    private static final String PASSWORD = "test1234!";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private LoggingVerificationMailer mailer;

    private String token;
    @Autowired
    private com.company.cms.domain.user.repository.RoleRepository roleRepository;
    @Autowired
    private com.company.cms.domain.user.service.UserSecurityStateService userSecurityStateService;

    @BeforeEach
    void setUp() throws Exception {
        String email = USERNAME + "@example.com";
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "%s", "password": "%s", "fullName": "구독테스터",
                                 "phoneNumber": "01000000000", "email": "%s", "emailVerificationToken": "%s"}
                                """.formatted(USERNAME, PASSWORD, email, EmailVerificationTest.verifiedToken(mockMvc, objectMapper, mailer, email))))
                .andExpect(status().isCreated());

        MvcResult login = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, PASSWORD))))
                .andReturn();
        token = objectMapper.readTree(login.getResponse().getContentAsString()).get("accessToken").asText();
    }

    @AfterEach
    void tearDown() {
        userRepository.findByUsername(USERNAME).ifPresent(user -> {
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(user.getId()))
                    .toList());
            userRepository.delete(user);
        });
    }

    @Test
    void 가입_전화번호는_010으로_시작하는_숫자_11자리만_받고_하이픈을_넣어_저장한다() throws Exception {
        // setUp 에서 01000000000 으로 가입했다
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phoneNumber").value("010-0000-0000"));

        for (String phone : new String[] {"010-1234-5678", "0212345678", "0101234567", "011123456789", "01112345678"}) {
            mockMvc.perform(post("/api/auth/signup")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"username": "%s_phone", "password": "%s", "fullName": "형식검사",
                                     "phoneNumber": "%s", "email": "%s_phone@example.com", "emailVerificationToken": "dummy"}
                                    """.formatted(USERNAME, PASSWORD, phone, USERNAME)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(
                            "phoneNumber: 전화번호는 010으로 시작하는 숫자 11자리로 입력해주세요. (예: 01012345678)"));
        }
    }

    @Test
    void 가입_직후에는_FREE_플랜이고_구독_상태가_아니다() throws Exception {
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.plan").value("FREE"))
                .andExpect(jsonPath("$.billingCycle").value("MONTHLY"))
                .andExpect(jsonPath("$.subscribed").value(false));
    }

    // 결제·변경·해지·자동 갱신은 BillingTest
}
