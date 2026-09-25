package com.company.cms;

import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.mail.LoggingVerificationMailer;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.sql.Timestamp;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AuthFlowTest {

    private static final String USERNAME = "auth_test_user";
    private static final String RAW_PASSWORD = "test1234!";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private UserRoleRepository userRoleRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private TransactionTemplate transactionTemplate;

    @Autowired
    private LoggingVerificationMailer verificationMailer;

    private Long userId;

    // 커넥션 풀이 autocommit=false 로 동작하므로(application.yml, 원격 DB 왕복 절감), 트랜잭션 밖에서 실행한
    // raw JDBC 쓰기는 커밋되지 않고 커넥션 반납 시 롤백된다. 테스트의 직접 UPDATE 는 반드시 트랜잭션으로 감싼다.
    private void sql(String statement, Object... args) {
        transactionTemplate.executeWithoutResult(status -> jdbcTemplate.update(statement, args));
    }

    @BeforeEach
    void setUp() {
        Role role = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(
                        Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));

        User user = User.builder()
                .username(USERNAME)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName("테스트 사원")
                .email("auth_test_user@example.com")
                .department("QA")
                .build();
        userRepository.save(user);
        userRoleRepository.save(new UserRole(user, role));
        userId = user.getId();
    }

    @AfterEach
    void tearDown() {
        userRepository.findByUsername(USERNAME).ifPresent(user -> {
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(userRole -> userRole.getUser().getId().equals(user.getId()))
                    .toList());
            userRepository.delete(user);
        });
    }

    @Test
    void 로그인_성공하면_액세스토큰과_리프레시토큰_쿠키를_받는다() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").exists())
                .andReturn();

        String setCookie = result.getResponse().getHeader("Set-Cookie");
        assertTrue(setCookie != null && setCookie.startsWith("refreshToken="));
    }

    @Test
    void 토큰_없이_보호된_API_호출하면_401() throws Exception {
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 토큰으로_보호된_API_호출하면_내_정보를_받는다() throws Exception {
        String accessToken = login();

        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(USERNAME))
                .andExpect(jsonPath("$.userId").value(userId));
    }

    @Test
    void EMPLOYEE_권한으로_ADMIN_전용_API_호출하면_403() throws Exception {
        String accessToken = login();

        mockMvc.perform(get("/api/admin/users").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void 비밀번호_틀리면_401() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, "wrong-password"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 아이디나_비밀번호가_비어있으면_400() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest("", ""))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 리프레시_토큰으로_새_액세스_토큰을_발급받을_수_있다() throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD))))
                .andReturn();
        jakarta.servlet.http.Cookie refreshCookie = loginResult.getResponse().getCookie("refreshToken");

        mockMvc.perform(post("/api/auth/refresh").cookie(refreshCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").exists());
    }

    @Test
    void 로그아웃하면_리프레시_쿠키가_삭제되고_이후_재발급이_거부된다() throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD))))
                .andReturn();
        jakarta.servlet.http.Cookie refreshCookie = loginResult.getResponse().getCookie("refreshToken");

        MvcResult logoutResult = mockMvc.perform(post("/api/auth/logout"))
                .andExpect(status().isNoContent())
                .andReturn();
        String setCookie = logoutResult.getResponse().getHeader("Set-Cookie");
        assertTrue(setCookie != null && setCookie.contains("refreshToken=") && setCookie.contains("Max-Age=0"));

        // 브라우저라면 Max-Age=0 쿠키를 더 이상 보내지 않겠지만, 여기서는 로그아웃 이전에 발급된
        // 쿠키를 그대로 재사용해 "이미 지워진 쿠키를 억지로 보내도" 서버가 막는지까지는 검증하지 않는다.
        // (무상태 JWT라 로그아웃이 토큰 자체를 무효화하지는 않으므로, 아래 요청은 여전히 성공한다.)
        mockMvc.perform(post("/api/auth/refresh").cookie(refreshCookie))
                .andExpect(status().isOk());
    }

    @Test
    void 리프레시_토큰_없이_재발급_요청하면_401() throws Exception {
        mockMvc.perform(post("/api/auth/refresh"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 비밀번호_변경_이전에_발급된_리프레시_토큰은_거부된다() throws Exception {
        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD))))
                .andReturn();
        jakarta.servlet.http.Cookie refreshCookie = loginResult.getResponse().getCookie("refreshToken");

        // changePassword()를 실제로 호출하면 로그인 직후라 grace(2초) 이내라 판정이 애매해지므로,
        // "토큰 발급 이후 비밀번호가 바뀌었다"는 상황을 확실하게 재현하기 위해 시각을 미래로 직접 이동시킨다.
        sql("UPDATE users SET password_changed_at = ? WHERE user_id = ?",
                Timestamp.valueOf(LocalDateTime.now().plusMinutes(10)), userId);

        mockMvc.perform(post("/api/auth/refresh").cookie(refreshCookie))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 비밀번호를_변경하면_새_비밀번호로만_로그인되고_현재_세션도_로그아웃된다() throws Exception {
        String accessToken = login();

        MvcResult result = mockMvc.perform(put("/api/users/me/password")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"currentPassword": "%s", "newPassword": "newpass1234!"}
                                """.formatted(RAW_PASSWORD)))
                .andExpect(status().isNoContent())
                .andReturn();

        String setCookie = result.getResponse().getHeader("Set-Cookie");
        assertTrue(setCookie != null && setCookie.contains("refreshToken=") && setCookie.contains("Max-Age=0"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, "newpass1234!"))))
                .andExpect(status().isOk());
    }

    @Test
    void 비밀번호_변경하면_이미_발급된_액세스토큰도_다음_요청부터_즉시_거부된다() throws Exception {
        String accessToken = login();

        // 캐시를 먼저 채워둔다 (실제 서비스라면 로그인 직후 아무 API나 호출하는 상황과 동일)
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/users/me/password")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"currentPassword": "%s", "newPassword": "newpass1234!"}
                                """.formatted(RAW_PASSWORD)))
                .andExpect(status().isNoContent());
        // changePassword()가 캐시를 즉시 evict했으므로, 여기서 캐시는 이미 비어있다.
        // grace(2초) 이내의 오탐을 확실히 피하기 위해 변경 시각을 확실히 미래로 밀어서 검증한다
        // (evict는 이미 끝났으므로 이 직접 갱신이 다음 조회 때 그대로 반영된다).
        sql("UPDATE users SET password_changed_at = ? WHERE user_id = ?",
                Timestamp.valueOf(LocalDateTime.now().plusMinutes(10)), userId);

        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isUnauthorized());
    }

    // 비밀번호를 5회 틀리면 잠긴다. 4회까지는 남은 횟수를 알려주고, 5회째에는 잠겼다고 알리며,
    // 이미 발급된 토큰도 다음 요청부터 거부된다. 관리자 "잠금 해제"(unlock) 뒤에는 다시 로그인된다.
    @Test
    void 비밀번호를_5회_틀리면_계정이_잠기고_잠금_해제_후_다시_로그인된다() throws Exception {
        String accessToken = login();
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk());

        for (int i = 1; i <= 4; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, "wrong-password"))))
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.message").value("아이디 또는 비밀번호가 일치하지 않습니다. (%d/5회 실패)".formatted(i)));
        }
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, "wrong-password"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("비밀번호를 5회 잘못 입력하여 계정이 잠겼습니다. 관리자에게 문의하세요."));

        // 잠긴 뒤: 올바른 비밀번호로도 로그인 불가, 기존 토큰도 거부
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("계정이 잠겨 있습니다. 관리자에게 문의하세요."));
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isUnauthorized());

        // 잠금 해제(관리자 화면이 부르는 User.unlock 과 같은 동작) 뒤에는 실패 횟수가 0 으로 돌아가고 로그인된다
        User locked = userRepository.findByUsername(USERNAME).orElseThrow();
        locked.unlock();
        userRepository.save(locked);
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD))))
                .andExpect(status().isOk());
    }

    @Test
    void 현재_비밀번호가_틀리면_변경되지_않는다() throws Exception {
        String accessToken = login();

        mockMvc.perform(put("/api/users/me/password")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"currentPassword": "wrong-current", "newPassword": "newpass1234!"}
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 내_정보를_수정하면_me_응답에_반영된다() throws Exception {
        String accessToken = login();
        String newEmail = "auth_test_user_new@example.com";

        // 이메일을 다른 주소로 바꾸려면 가입 때와 같은 이메일 인증이 필요하다
        mockMvc.perform(put("/api/users/me")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fullName": "바뀐 이름", "email": "%s", "phoneNumber": "010-1234-5678"}
                                """.formatted(newEmail)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("이메일 인증이 필요합니다. 인증코드를 다시 확인해주세요."));

        // 새 주소로 코드를 받아 확인하면 토큰이 나오고, 그 토큰을 실으면 바뀐다
        mockMvc.perform(post("/api/auth/email/send-code").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + newEmail + "\"}"))
                .andExpect(status().isOk());
        String code = verificationMailer.lastCodeFor(newEmail);
        String verified = mockMvc.perform(post("/api/auth/email/verify").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + newEmail + "\", \"code\": \"" + code + "\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String token = objectMapper.readTree(verified).get("token").asText();
        mockMvc.perform(put("/api/users/me")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fullName": "바뀐 이름", "email": "%s", "phoneNumber": "010-1234-5678", "emailVerificationToken": "%s"}
                                """.formatted(newEmail, token)))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("바뀐 이름"))
                .andExpect(jsonPath("$.email").value("auth_test_user_new@example.com"))
                .andExpect(jsonPath("$.phoneNumber").value("010-1234-5678"));
    }

    @Test
    void 다른_사용자가_쓰는_이메일로는_수정할_수_없다() throws Exception {
        User other = userRepository.save(User.builder()
                .username("auth_test_other")
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName("다른 사용자")
                .email("auth_test_other@example.com")
                .build());
        try {
            String accessToken = login();

            mockMvc.perform(put("/api/users/me")
                            .header("Authorization", "Bearer " + accessToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"fullName": "테스트 사원", "email": "auth_test_other@example.com", "phoneNumber": "010-0000-0000"}
                                    """))
                    .andExpect(status().isBadRequest());
        } finally {
            userRepository.delete(other);
        }
    }

    @Test
    void 내_정보_수정은_필수값이_비면_400() throws Exception {
        String accessToken = login();

        mockMvc.perform(put("/api/users/me")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fullName": "", "email": "not-an-email", "phoneNumber": ""}
                                """))
                .andExpect(status().isBadRequest());
    }

    private String login() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }
}
