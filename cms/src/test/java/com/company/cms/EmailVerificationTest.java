package com.company.cms;

import com.company.cms.domain.user.entity.VerificationPurpose;
import com.company.cms.domain.user.mail.LoggingVerificationMailer;
import com.company.cms.domain.user.repository.EmailVerificationRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 회원가입 이메일 인증: 코드 발송 → 확인 → 토큰으로 가입. 테스트 프로필은 메일 대신 로그용 메일러라 코드를 거기서 읽는다
@SpringBootTest
@AutoConfigureMockMvc
class EmailVerificationTest {

    private static final String EMAIL = "email_verify_test@example.com";
    private static final String USERNAME = "email_verify_tester";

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
    private UserRoleRepository userRoleRepository;

    @AfterEach
    void tearDown() {
        String adminEmail = userRepository.findByUsername("admin").map(u -> u.getEmail().toLowerCase()).orElse("");
        for (String email : List.of(EMAIL, "resend_" + EMAIL, "other_" + EMAIL, adminEmail)) {
            verificationRepository.findByEmailAndPurpose(email, VerificationPurpose.SIGNUP).ifPresent(verificationRepository::delete);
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
    void 코드를_받아_맞히면_토큰이_나오고_그_토큰으로만_한_번_가입할_수_있다() throws Exception {
        // 토큰 없이는 가입할 수 없다
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(signupJson(EMAIL, "")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(containsString("이메일 인증을 완료해주세요.")));
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(signupJson(EMAIL, "made-up-token")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("이메일 인증이 필요합니다. 인증코드를 다시 확인해주세요."));

        // 코드 요청 전에 확인부터 하면 안내한다
        mockMvc.perform(post("/api/auth/email/verify").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"code\": \"123456\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("먼저 인증코드를 요청해주세요."));

        // 대문자로 적어도 소문자로 맞춰 보낸다. 코드는 6자리 숫자
        mockMvc.perform(post("/api/auth/email/send-code").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL.toUpperCase() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("인증코드를 보냈습니다.\n메일함을 확인해주세요."));
        String code = mailer.lastCodeFor(EMAIL);
        assertNotNull(code);
        assertTrue(code.matches("\\d{6}"), code);

        // 틀리면 남은 횟수를 알려주고, 틀린 횟수는 남는다
        String wrong = code.equals("000000") ? "000001" : "000000";
        mockMvc.perform(post("/api/auth/email/verify").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"code\": \"" + wrong + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("인증코드가 올바르지 않습니다. (남은 횟수 4회)"));
        mockMvc.perform(post("/api/auth/email/verify").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"code\": \"" + wrong + "\"}"))
                .andExpect(jsonPath("$.message").value("인증코드가 올바르지 않습니다. (남은 횟수 3회)"));
        // 형식이 아니면 세지도 않는다
        mockMvc.perform(post("/api/auth/email/verify").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"code\": \"12\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("code: 인증코드는 숫자 6자리입니다."));

        // 맞히면 토큰. 앞뒤 공백은 무시한다
        MvcResult verified = mockMvc.perform(post("/api/auth/email/verify").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + EMAIL + "\", \"code\": \" " + code + " \"}"))
                .andExpect(status().isOk())
                .andReturn();
        String token = objectMapper.readTree(verified.getResponse().getContentAsString()).get("token").asText();
        assertTrue(token.length() >= 32);

        // 다른 이메일에 그 토큰을 붙여 가입할 수는 없다
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(signupJson("other_" + EMAIL, token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("이메일 인증이 필요합니다. 인증코드를 다시 확인해주세요."));

        // 짝이 맞는 이메일로 가입되고, 토큰은 한 번 쓰면 사라진다
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(signupJson(EMAIL, token)))
                .andExpect(status().isCreated());
        assertTrue(verificationRepository.findByEmailAndPurpose(EMAIL, VerificationPurpose.SIGNUP).isEmpty(), "가입이 끝나면 인증 행은 지워진다");
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(signupJson(EMAIL, token).replace(USERNAME, USERNAME + "2")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 같은_이메일에는_60초에_한_번만_보내고_다시_보내면_이전_코드는_무효가_된다() throws Exception {
        String email = "resend_" + EMAIL;
        mockMvc.perform(post("/api/auth/email/send-code").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"" + email + "\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/auth/email/send-code").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"" + email + "\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value(containsString("초 뒤에 다시 받을 수 있습니다.")));
    }

    @Test
    void 이미_가입된_이메일이면_같은_답을_주되_코드_대신_안내_메일만_보낸다() throws Exception {
        // admin 계정의 이메일로 요청한다
        String adminEmail = userRepository.findByUsername("admin").orElseThrow().getEmail();
        mockMvc.perform(post("/api/auth/email/send-code").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"" + adminEmail + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("인증코드를 보냈습니다.\n메일함을 확인해주세요."));
        assertNull(mailer.lastCodeFor(adminEmail.toLowerCase()));
        assertEquals(List.of(adminEmail.toLowerCase()), mailer.alreadyRegisteredNotices());

        // 가입 안 된 이메일과 똑같이 60초 안의 재요청은 429 (응답으로 가입 여부를 가를 수 없다)
        mockMvc.perform(post("/api/auth/email/send-code").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"" + adminEmail + "\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value(containsString("초 뒤에 다시 받을 수 있습니다.")));
    }

    @Test
    void 가짜_인증으로_가입해도_이메일이_가입돼_있는지는_알려주지_않는다() throws Exception {
        String adminEmail = userRepository.findByUsername("admin").orElseThrow().getEmail();
        mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(signupJson(adminEmail, "made-up-token")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("이메일 인증이 필요합니다. 인증코드를 다시 확인해주세요."));
    }

    @Test
    void 이메일_형식이_아니면_보내지_않는다() throws Exception {
        mockMvc.perform(post("/api/auth/email/send-code").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"not-an-email\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("email: 이메일 형식이 올바르지 않습니다."));
    }

    private static String signupJson(String email, String token) {
        return """
                {"username": "%s", "password": "test1234!", "fullName": "인증테스터",
                 "phoneNumber": "01011112222", "email": "%s", "emailVerificationToken": "%s"}
                """.formatted(USERNAME, email, token);
    }

    // 다른 테스트가 가입할 때 쓰는 도우미: 코드를 받아 맞히고 토큰을 돌려준다
    static String verifiedToken(MockMvc mockMvc, ObjectMapper objectMapper, LoggingVerificationMailer mailer, String email) throws Exception {
        mockMvc.perform(post("/api/auth/email/send-code").contentType(MediaType.APPLICATION_JSON).content("{\"email\": \"" + email + "\"}"))
                .andExpect(status().isOk());
        String code = mailer.lastCodeFor(email.toLowerCase());
        MvcResult verified = mockMvc.perform(post("/api/auth/email/verify").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + email + "\", \"code\": \"" + code + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(verified.getResponse().getContentAsString()).get("token").asText();
    }
}
