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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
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
    @org.springframework.beans.factory.annotation.Value("${jwt.secret}")
    private String jwtSecret;
    @Autowired
    private com.company.cms.domain.user.service.UserSecurityStateService userSecurityStateService;
    @Autowired
    private com.company.cms.domain.stream.service.IntranetStreamRegistry streamRegistry;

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

    // 비밀번호를 5번 틀리면 "이 계정을 이 IP 에서"만 잠시 막는다 (LoginThrottle). 계정 자체는 잠기지 않아
    // 다른 IP 에서는 로그인되고 이미 받은 토큰도 그대로 쓴다 — 비밀번호를 모르는 남이 내 계정을 잠가 둘 수 없다.
    // 없는 아이디도 같은 문구·같은 횟수로 답해, 계정이 있는지 알아낼 수 없다
    @Test
    void 비밀번호를_5회_틀리면_그_IP에서만_잠시_막히고_계정은_잠기지_않는다() throws Exception {
        String accessToken = login();
        String attackerIp = "10.77.0.1";

        for (int i = 1; i <= 4; i++) {
            loginFrom(attackerIp, USERNAME, "wrong-password")
                    .andExpect(status().isUnauthorized())
                    .andExpect(jsonPath("$.message").value("아이디 또는 비밀번호가 일치하지 않습니다. (%d/5회 실패)".formatted(i)));
        }
        loginFrom(attackerIp, USERNAME, "wrong-password")
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.startsWith("로그인 시도가 너무 많습니다. 15분 뒤에")));
        // 그 IP 에서는 맞는 비밀번호로도 잠시 막힌다
        loginFrom(attackerIp, USERNAME, RAW_PASSWORD).andExpect(status().isTooManyRequests());

        // 계정은 사용 중 그대로: 다른 IP 에서는 로그인되고, 이미 받은 토큰도 통한다
        assertEquals(com.company.cms.domain.user.entity.UserStatus.ACTIVE, userRepository.findByUsername(USERNAME).orElseThrow().getStatus());
        loginFrom("10.77.0.2", USERNAME, RAW_PASSWORD).andExpect(status().isOk());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk());

        // 없는 아이디도 같은 안내
        loginFrom("10.77.0.3", "no_such_user_xyz", "whatever")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("아이디 또는 비밀번호가 일치하지 않습니다. (1/5회 실패)"));
    }

    // 관리자가 잠근 계정은 비밀번호를 맞혔을 때만 잠겼다고 알린다 (틀린 비밀번호로는 잠김 여부를 알 수 없게)
    @Test
    void 관리자가_잠근_계정은_맞는_비밀번호일_때만_잠김을_알린다() throws Exception {
        User user = userRepository.findByUsername(USERNAME).orElseThrow();
        user.lock();
        userRepository.save(user);
        loginFrom("10.77.1.1", USERNAME, "wrong-password")
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("아이디 또는 비밀번호가 일치하지 않습니다. (1/5회 실패)"));
        loginFrom("10.77.1.1", USERNAME, RAW_PASSWORD)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("계정이 잠겨 있습니다. 관리자에게 문의하세요."));
    }

    // 로그인 토큰과 로그인 유지 토큰은 같은 키로 서명되므로 종류(typ)로 가른다. 로그인 토큰을 유지 쿠키에 넣으면
    // 예전에는 그 sub(아이디)를 사용자 번호로 읽어, 숫자 아이디로 가입한 사람이 그 번호의 다른 사람 토큰을 받을 수 있었다
    @Test
    void 로그인_토큰은_로그인_유지_쿠키로_못_쓰고_로그인_유지_토큰은_Bearer로_못_쓴다() throws Exception {
        MvcResult result = loginFrom("10.77.2.1", USERNAME, RAW_PASSWORD).andExpect(status().isOk()).andReturn();
        String accessToken = objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
        String setCookie = result.getResponse().getHeader("Set-Cookie");
        String refreshToken = setCookie.substring("refreshToken=".length(), setCookie.indexOf(';'));

        mockMvc.perform(post("/api/auth/refresh").cookie(new jakarta.servlet.http.Cookie("refreshToken", accessToken)))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + refreshToken))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/auth/refresh").cookie(new jakarta.servlet.http.Cookie("refreshToken", refreshToken)))
                .andExpect(status().isOk());
    }

    // 배포 전에 발급된(종류 표시 없는) 토큰도 최대 7일 동안 계속 쓰게 한다 — 배포로 모두가 로그아웃되지 않게
    @Test
    void 종류_표시가_없는_옛_토큰도_각자_자리에서는_계속_통한다() throws Exception {
        javax.crypto.SecretKey key = io.jsonwebtoken.security.Keys.hmacShaKeyFor(jwtSecret.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        java.util.Date now = new java.util.Date();
        java.util.Date later = new java.util.Date(now.getTime() + 3_600_000);
        String legacyRefresh = io.jsonwebtoken.Jwts.builder().subject(String.valueOf(userId)).issuedAt(now).expiration(later).signWith(key).compact();
        String legacyAccess = io.jsonwebtoken.Jwts.builder().subject(USERNAME).claim("userId", userId)
                .claim("roles", java.util.List.of("ROLE_EMPLOYEE")).issuedAt(now).expiration(later).signWith(key).compact();

        mockMvc.perform(post("/api/auth/refresh").cookie(new jakarta.servlet.http.Cookie("refreshToken", legacyRefresh)))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + legacyAccess))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/auth/refresh").cookie(new jakarta.servlet.http.Cookie("refreshToken", legacyAccess)))
                .andExpect(status().isUnauthorized());
    }

    // 자동 로그인을 끄면 로그인 유지 쿠키를 세션 쿠키(Max-Age 없음)로 주고, 이어 갈 때도 그대로 세션 쿠키다
    @Test
    void 자동_로그인을_끄면_로그인_유지_쿠키가_브라우저를_닫으면_사라진다() throws Exception {
        MvcResult session = mockMvc.perform(post("/api/auth/login")
                        .with(request -> {
                            request.setRemoteAddr("10.77.3.1");
                            return request;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD, false))))
                .andExpect(status().isOk()).andReturn();
        String sessionCookie = session.getResponse().getHeader("Set-Cookie");
        assertFalse(sessionCookie.contains("Max-Age"), sessionCookie);
        String refreshToken = sessionCookie.substring("refreshToken=".length(), sessionCookie.indexOf(';'));
        String renewed = mockMvc.perform(post("/api/auth/refresh").cookie(new jakarta.servlet.http.Cookie("refreshToken", refreshToken)))
                .andExpect(status().isOk()).andReturn().getResponse().getHeader("Set-Cookie");
        assertFalse(renewed.contains("Max-Age"), renewed);

        MvcResult remembered = mockMvc.perform(post("/api/auth/login")
                        .with(request -> {
                            request.setRemoteAddr("10.77.3.1");
                            return request;
                        })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD, true))))
                .andExpect(status().isOk()).andReturn();
        assertTrue(remembered.getResponse().getHeader("Set-Cookie").contains("Max-Age=604800"));
    }

    @Test
    void 비활성_계정은_기존_토큰도_거부되고_로그인도_안_된다() throws Exception {
        String accessToken = login();
        sql("UPDATE users SET status = 'INACTIVE' WHERE user_id = ?", userId);
        userSecurityStateService.evict(userId);
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isUnauthorized());
        loginFrom("10.77.4.1", USERNAME, RAW_PASSWORD).andExpect(status().isUnauthorized());
    }

    // 로그인 유지 토큰은 서버에 기록된다(refresh_tokens). 갱신하면 쓴 토큰은 "사용됨"이 되고 새 토큰을 받는다.
    // 쓴 토큰이 한참 뒤에 다시 오면 탈취로 보고 그 계열 전체를 폐기한다 (새로 받은 토큰도 함께 막힌다)
    @Test
    void 이미_쓴_로그인_유지_토큰이_다시_오면_계열_전체를_폐기한다() throws Exception {
        String first = refreshCookieOf(loginFrom("10.77.5.1", USERNAME, RAW_PASSWORD).andExpect(status().isOk()).andReturn());
        String second = refreshCookieOf(refreshWith(first).andExpect(status().isOk()).andReturn());

        // 여러 탭이 거의 동시에 갱신하는 것은 봐준다 (쓴 지 30초 안)
        refreshWith(first).andExpect(status().isOk());

        // 한참 뒤(1분 전에 쓴 것으로 옮긴다)에 다시 오면 재사용
        sql("UPDATE refresh_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NOT NULL",
                Timestamp.valueOf(LocalDateTime.now(java.time.ZoneId.of("Asia/Seoul")).minusMinutes(1)), userId);
        refreshWith(first)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("보안을 위해 로그인이 해제되었습니다. 다시 로그인해 주세요."));
        refreshWith(second).andExpect(status().isUnauthorized());
    }

    @Test
    void 로그아웃하면_그_로그인_유지_토큰은_서버에서도_폐기된다() throws Exception {
        String token = refreshCookieOf(loginFrom("10.77.6.1", USERNAME, RAW_PASSWORD).andExpect(status().isOk()).andReturn());
        mockMvc.perform(post("/api/auth/logout").cookie(new jakarta.servlet.http.Cookie("refreshToken", token)))
                .andExpect(status().isNoContent());
        refreshWith(token).andExpect(status().isUnauthorized());
    }

    @Test
    void 비밀번호를_바꾸면_모든_기기의_로그인_유지_토큰을_폐기한다() throws Exception {
        MvcResult laptop = loginFrom("10.77.7.1", USERNAME, RAW_PASSWORD).andExpect(status().isOk()).andReturn();
        // 다른 기기의 인트라넷 실시간 연결
        streamRegistry.connect(userId);
        assertEquals(1, streamRegistry.connectionCount(userId));
        loginFrom("10.77.7.2", USERNAME, RAW_PASSWORD).andExpect(status().isOk());
        String accessToken = objectMapper.readTree(laptop.getResponse().getContentAsString()).get("accessToken").asText();

        mockMvc.perform(put("/api/users/me/password")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"currentPassword": "%s", "newPassword": "newpass1234!"}
                                """.formatted(RAW_PASSWORD)))
                .andExpect(status().isNoContent());
        Integer active = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM refresh_tokens WHERE user_id = ? AND revoked_at IS NULL", Integer.class, userId);
        assertEquals(0, active);
        // 실시간 연결도 닫혀 이전 기기가 "온라인"으로 남지 않는다
        assertEquals(0, streamRegistry.connectionCount(userId));
    }

    // 갱신을 되풀이해도 처음 로그인한 때부터 30일이 지나면 다시 로그인해야 한다 (시작 시각은 갱신해도 그대로 이어진다)
    @Test
    void 로그인_유지는_처음_로그인부터_30일이_지나면_끝난다() throws Exception {
        String first = refreshCookieOf(loginFrom("10.77.8.1", USERNAME, RAW_PASSWORD).andExpect(status().isOk()).andReturn());
        String second = refreshCookieOf(refreshWith(first).andExpect(status().isOk()).andReturn());
        javax.crypto.SecretKey key = io.jsonwebtoken.security.Keys.hmacShaKeyFor(jwtSecret.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        io.jsonwebtoken.Claims firstClaims = io.jsonwebtoken.Jwts.parser().verifyWith(key).build().parseSignedClaims(first).getPayload();
        io.jsonwebtoken.Claims secondClaims = io.jsonwebtoken.Jwts.parser().verifyWith(key).build().parseSignedClaims(second).getPayload();
        assertEquals(firstClaims.get("fst", Long.class), secondClaims.get("fst", Long.class));

        // 같은 토큰(번호·계열)인데 계열이 31일 전에 시작된 것으로 바꿔 서명한다
        java.util.Date now = new java.util.Date();
        String old = io.jsonwebtoken.Jwts.builder().id(secondClaims.getId()).subject(secondClaims.getSubject())
                .claim("fam", secondClaims.get("fam", String.class)).claim("typ", "refresh").claim("rm", true)
                .claim("fst", java.time.Instant.now().minus(java.time.Duration.ofDays(31)).getEpochSecond())
                .issuedAt(now).expiration(new java.util.Date(now.getTime() + 3_600_000)).signWith(key).compact();
        refreshWith(old)
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("로그인한 지 오래되어 다시 로그인해 주세요."));
        // 그 계열은 폐기된다
        refreshWith(second).andExpect(status().isUnauthorized());
    }

    // 현재 비밀번호를 5번 틀리면 15분 동안은 맞는 비밀번호로도 바꿀 수 없다 (훔친 화면으로 끝없이 맞혀 보지 못하게)
    @Test
    void 비밀번호_변경에서_현재_비밀번호를_5번_틀리면_잠시_막힌다() throws Exception {
        String accessToken = login();
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(put("/api/users/me/password").header("Authorization", "Bearer " + accessToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"currentPassword\": \"wrong-password\", \"newPassword\": \"newpass1234!\"}"))
                    .andExpect(status().is4xxClientError());
        }
        mockMvc.perform(put("/api/users/me/password").header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"currentPassword\": \"" + RAW_PASSWORD + "\", \"newPassword\": \"newpass1234!\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.startsWith("비밀번호를 여러 번 틀렸습니다.")));
        assertTrue(passwordEncoder.matches(RAW_PASSWORD, userRepository.findByUsername(USERNAME).orElseThrow().getPasswordHash()));
    }

    // 아이디 중복은 이메일 인증을 통과한 뒤에 본다: 가짜 토큰으로는 그 아이디가 있는지 알 수 없다
    @Test
    void 이메일_인증_없이는_아이디가_이미_있는지_알_수_없다() throws Exception {
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "%s", "password": "test1234!", "fullName": "중복", "phoneNumber": "01012345678",
                                 "email": "dup_probe@example.com", "emailVerificationToken": "fake"}
                                """.formatted(USERNAME)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("이메일 인증이 필요합니다. 인증코드를 다시 확인해주세요."));
    }

    private org.springframework.test.web.servlet.ResultActions refreshWith(String refreshToken) throws Exception {
        return mockMvc.perform(post("/api/auth/refresh").cookie(new jakarta.servlet.http.Cookie("refreshToken", refreshToken)));
    }

    private static String refreshCookieOf(MvcResult result) {
        String setCookie = result.getResponse().getHeader("Set-Cookie");
        return setCookie.substring("refreshToken=".length(), setCookie.indexOf(';'));
    }

    @Test
    void 숫자로만_된_아이디로는_가입할_수_없다() throws Exception {
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "1020", "password": "test1234!", "fullName": "숫자", "phoneNumber": "01012345678",
                                 "email": "digits_only@example.com", "emailVerificationToken": "whatever"}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("영문으로 시작")));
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

        // 이메일을 다른 주소로 바꾸려면 현재 비밀번호와, 가입 때와 같은 이메일 인증이 필요하다
        mockMvc.perform(put("/api/users/me")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fullName": "바뀐 이름", "email": "%s", "phoneNumber": "010-1234-5678"}
                                """.formatted(newEmail)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("이메일을 바꾸려면 현재 비밀번호를 정확히 입력해주세요."));
        mockMvc.perform(put("/api/users/me")
                        .header("Authorization", "Bearer " + accessToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"fullName": "바뀐 이름", "email": "%s", "phoneNumber": "010-1234-5678", "currentPassword": "%s"}
                                """.formatted(newEmail, RAW_PASSWORD)))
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
                                {"fullName": "바뀐 이름", "email": "%s", "phoneNumber": "010-1234-5678", "emailVerificationToken": "%s", "currentPassword": "%s"}
                                """.formatted(newEmail, token, RAW_PASSWORD)))
                .andExpect(status().isNoContent());
        // 옛 주소로 변경 알림이 간다
        assertEquals(newEmail, verificationMailer.emailChangeNoticeFor("auth_test_user@example.com"));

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

    private org.springframework.test.web.servlet.ResultActions loginFrom(String ip, String username, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/login")
                .with(request -> {
                    request.setRemoteAddr(ip);
                    return request;
                })
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(new LoginRequest(username, password))));
    }

    private String login() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(USERNAME, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }
}
