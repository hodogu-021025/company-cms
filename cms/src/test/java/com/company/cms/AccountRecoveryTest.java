package com.company.cms;

import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.entity.VerificationPurpose;
import com.company.cms.domain.user.mail.LoggingVerificationMailer;
import com.company.cms.domain.user.repository.EmailVerificationRepository;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 아이디 찾기와 비밀번호 재설정. 메일은 로그용 메일러에서 읽는다
@SpringBootTest
@AutoConfigureMockMvc
class AccountRecoveryTest {

    private static final String USERNAME = "recovery_tester";
    private static final String EMAIL = "recovery_tester@example.com";
    private static final String PASSWORD = "oldpass123!";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private LoggingVerificationMailer mailer;
    @Autowired
    private EmailVerificationRepository verificationRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    @BeforeEach
    void setUp() {
        Role role = roleRepository.findByRoleName("ROLE_MEMBER")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_MEMBER").description("회원").build()));
        User user = User.builder()
                .username(USERNAME)
                .passwordHash(passwordEncoder.encode(PASSWORD))
                .fullName("복구 테스터")
                .email(EMAIL)
                .build();
        userRepository.save(user);
        userRoleRepository.save(new UserRole(user, role));
    }

    @AfterEach
    void tearDown() {
        for (VerificationPurpose purpose : VerificationPurpose.values()) {
            verificationRepository.findByEmailAndPurpose(EMAIL, purpose).ifPresent(verificationRepository::delete);
        }
        userRepository.findByUsername(USERNAME).ifPresent(user -> {
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(user.getId()))
                    .toList());
            userRepository.delete(user);
        });
        mailer.clear();
    }

    @Test
    void 아이디_찾기는_가입된_이메일이면_아이디를_메일로_보내고_아니면_조용히_같은_답을_준다() throws Exception {
        mockMvc.perform(post("/api/auth/find-id").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"" + EMAIL.toUpperCase() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("가입된 이메일이면 아이디를 보냈습니다.\n메일함을 확인해주세요."));
        assertEquals(USERNAME, mailer.lastUsernameFor(EMAIL));

        mockMvc.perform(post("/api/auth/find-id").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"nobody_recovery@example.com\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("가입된 이메일이면 아이디를 보냈습니다.\n메일함을 확인해주세요."));
        assertNull(mailer.lastUsernameFor("nobody_recovery@example.com"));

        mockMvc.perform(post("/api/auth/find-id").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"bad\"}"))
                .andExpect(status().isBadRequest());
    }

    // 아이디·이메일이 맞는 조합도 곧바로 다시 요청하면 429 가 아니라 같은 200 (안 맞는 조합과 구별되지 않게). 새 코드는 보내지 않는다
    @Test
    void 비밀번호_재설정_코드를_곧바로_다시_요청해도_같은_답을_준다() throws Exception {
        String body = "{\"username\": \"" + USERNAME + "\", \"email\": \"" + EMAIL + "\"}";
        mockMvc.perform(post("/api/auth/password/send-code").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk());
        String code = mailer.lastResetCodeFor(EMAIL);
        assertNotNull(code);
        mockMvc.perform(post("/api/auth/password/send-code").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("아이디와 이메일이 맞으면 인증코드를 보냈습니다.\n메일함을 확인해주세요."));
        assertEquals(code, mailer.lastResetCodeFor(EMAIL), "60초 안에는 새 코드를 보내지 않는다");
    }

    // 코드 확인은 같은 IP 에서 한 시간에 30번까지 (여러 이메일에 걸쳐 코드를 맞혀 보는 것을 늦춘다)
    @Test
    void 인증코드_확인은_같은_IP에서_한_시간에_30번까지다() throws Exception {
        for (int i = 0; i < 30; i++) {
            mockMvc.perform(post("/api/auth/password/verify").with(request -> {
                                request.setRemoteAddr("10.66.0.1");
                                return request;
                            }).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"email\": \"nobody" + i + "@example.com\", \"code\": \"123456\"}"))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(post("/api/auth/email/verify").with(request -> {
                            request.setRemoteAddr("10.66.0.1");
                            return request;
                        }).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"nobody@example.com\", \"code\": \"123456\"}"))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void 비밀번호_재설정은_아이디와_이메일이_맞을_때만_코드를_보내고_토큰으로_한_번만_바꾼다() throws Exception {
        org.junit.jupiter.api.Assertions.assertFalse(userRepository.findByUsername(USERNAME).orElseThrow().isEmailVerified());
        // 아이디·이메일이 안 맞으면 같은 답이지만 코드는 없다
        mockMvc.perform(post("/api/auth/password/send-code").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\": \"" + USERNAME + "\", \"email\": \"someone_else@example.com\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("아이디와 이메일이 맞으면 인증코드를 보냈습니다.\n메일함을 확인해주세요."));
        assertNull(mailer.lastResetCodeFor("someone_else@example.com"));
        mockMvc.perform(post("/api/auth/password/send-code").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\": \"someone_else\", \"email\": \"" + EMAIL + "\"}"))
                .andExpect(status().isOk());
        assertNull(mailer.lastResetCodeFor(EMAIL));

        // 맞으면 재설정용 코드 (회원가입 코드와는 다른 메일)
        mockMvc.perform(post("/api/auth/password/send-code").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\": \"" + USERNAME + "\", \"email\": \"" + EMAIL + "\"}"))
                .andExpect(status().isOk());
        String code = mailer.lastResetCodeFor(EMAIL);
        assertNotNull(code);
        assertNull(mailer.lastCodeFor(EMAIL), "회원가입 코드 메일이 아니다");

        // 회원가입 확인 경로에는 통하지 않는다 (용도가 다르다)
        mockMvc.perform(post("/api/auth/email/verify").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"code\": \"" + code + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("먼저 인증코드를 요청해주세요."));

        MvcResult verified = mockMvc.perform(post("/api/auth/password/verify").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"code\": \"" + code + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String token = objectMapper.readTree(verified.getResponse().getContentAsString()).get("token").asText();

        // 짧은 비밀번호는 거절, 토큰 없이도 거절
        mockMvc.perform(post("/api/auth/password/reset").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"token\": \"" + token + "\", \"newPassword\": \"short\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/auth/password/reset").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"token\": \"wrong\", \"newPassword\": \"newpass456!\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("이메일 인증이 필요합니다. 인증코드를 다시 확인해주세요."));

        mockMvc.perform(post("/api/auth/password/reset").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"token\": \"" + token + "\", \"newPassword\": \"newpass456!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("비밀번호가 바뀌었습니다.\n새 비밀번호로 로그인해주세요."));
        // 그 주소로 받은 코드를 맞혀 재설정했으니, 인증 기록이 없던 계정도 이메일 인증 계정이 된다
        org.junit.jupiter.api.Assertions.assertTrue(userRepository.findByUsername(USERNAME).orElseThrow().isEmailVerified());

        // 새 비밀번호로만 로그인되고, 토큰은 다시 쓸 수 없다
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, PASSWORD))))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, "newpass456!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty());
        mockMvc.perform(post("/api/auth/password/reset").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"token\": \"" + token + "\", \"newPassword\": \"another789!\"}"))
                .andExpect(status().isBadRequest());
    }
}
