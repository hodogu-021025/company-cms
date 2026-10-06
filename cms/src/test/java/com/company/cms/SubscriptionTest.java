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

    @Test
    void 연간_결제로_구독하면_주기가_저장되고_해지하면_월간으로_돌아온다() throws Exception {
        mockMvc.perform(post("/api/users/me/subscribe")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"plan\": \"PRO\", \"billingCycle\": \"YEARLY\"}"))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("PRO"))
                .andExpect(jsonPath("$.billingCycle").value("YEARLY"));

        // 주기를 생략하면 월간
        subscribe("LITE").andExpect(status().isNoContent());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.billingCycle").value("MONTHLY"));

        mockMvc.perform(post("/api/users/me/subscribe")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"plan\": \"LITE\", \"billingCycle\": \"YEARLY\"}"))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/api/users/me/unsubscribe").header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("FREE"))
                .andExpect(jsonPath("$.billingCycle").value("MONTHLY"));
    }

    @Test
    void 유료_플랜을_구독하면_플랜이_바뀌고_해지하면_FREE로_돌아온다() throws Exception {
        subscribe("LITE").andExpect(status().isNoContent());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("LITE"))
                .andExpect(jsonPath("$.subscribed").value(true));

        subscribe("SUPER").andExpect(status().isNoContent());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("SUPER"));

        mockMvc.perform(post("/api/users/me/unsubscribe").header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.plan").value("FREE"))
                .andExpect(jsonPath("$.subscribed").value(false));
    }

    // 마이페이지가 구독 시작일·다음 결제 예정일을 보여주도록 시작(또는 플랜·주기 변경) 시각을 남긴다
    @Test
    void 구독_시작일은_구독할_때_남고_같은_플랜을_다시_눌러도_그대로이며_해지하면_비워진다() throws Exception {
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.subscribedAt").isEmpty());
        subscribe("LITE").andExpect(status().isNoContent());
        String first = objectMapper.readTree(mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andReturn().getResponse().getContentAsString()).get("subscribedAt").asText();
        org.junit.jupiter.api.Assertions.assertFalse(first.isBlank() || first.equals("null"));

        subscribe("LITE").andExpect(status().isNoContent());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.subscribedAt").value(first));

        mockMvc.perform(post("/api/users/me/unsubscribe").header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.subscribedAt").isEmpty());
    }

    // 구독은 고객 계정의 일이다. 직원 권한이 있으면 구독·해지를 받지 않는다
    @Test
    void 직원_계정은_구독을_바꿀_수_없다() throws Exception {
        var user = userRepository.findByUsername(USERNAME).orElseThrow();
        var employeeRole = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(com.company.cms.domain.user.entity.Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        userRoleRepository.save(new com.company.cms.domain.user.entity.UserRole(user, employeeRole));
        userSecurityStateService.evict(user.getId());

        subscribe("PRO").andExpect(status().isForbidden());
        mockMvc.perform(post("/api/users/me/unsubscribe").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void FREE나_없는_플랜으로는_구독할_수_없다() throws Exception {
        subscribe("FREE").andExpect(status().isBadRequest());
        subscribe("PLATINUM").andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/users/me/subscribe")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    private org.springframework.test.web.servlet.ResultActions subscribe(String plan) throws Exception {
        return mockMvc.perform(post("/api/users/me/subscribe")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"plan\": \"" + plan + "\"}"));
    }
}
