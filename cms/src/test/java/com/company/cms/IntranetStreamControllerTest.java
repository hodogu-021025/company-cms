package com.company.cms;

import com.company.cms.domain.stream.service.IntranetStreamRegistry;
import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import com.company.cms.domain.user.service.UserService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Iterator;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 인트라넷 SSE 스트림 (docs/sse-migration.md 6, 7, 10절).
// MockMvc 는 SseEmitter 가 비동기로 쓰는 내용을 읽지 못하므로, 실제로 흐르는 신호는 진짜 포트로 띄워 HttpClient 로 읽는다.
// 유지 신호 간격은 테스트가 오래 기다리지 않게 짧게 줄인다.
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "intranet.stream.heartbeat-ms=300")
@AutoConfigureMockMvc
class IntranetStreamControllerTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final Duration WAIT = Duration.ofSeconds(10);

    @LocalServerPort
    private int port;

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
    private UserService userService;
    @Autowired
    private IntranetStreamRegistry streamRegistry;

    private final HttpClient httpClient = HttpClient.newBuilder().connectTimeout(WAIT).build();

    private User member;
    private User employee;

    @BeforeEach
    void setUp() {
        member = createUser("stream_member", findOrCreateRole("ROLE_MEMBER", "회원"));
        employee = createUser("stream_employee", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
    }

    @AfterEach
    void tearDown() {
        streamRegistry.closeUser(employee.getId(), IntranetStreamRegistry.CloseReason.SHUTDOWN);
        deleteUser(member);
        deleteUser(employee);
    }

    @Test
    void 티켓은_직원만_받는다() throws Exception {
        mockMvc.perform(post("/api/intranet/stream/ticket"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/intranet/stream/ticket").header("Authorization", "Bearer " + login(member)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/intranet/stream/ticket").header("Authorization", "Bearer " + login(employee)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticket").isString())
                .andExpect(jsonPath("$.expiresInSeconds").value(30));
    }

    @Test
    void 티켓이_없거나_틀리거나_이미_쓴_것이면_연결할_수_없다() throws Exception {
        mockMvc.perform(get("/api/intranet/stream"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/intranet/stream").param("ticket", "not-a-ticket"))
                .andExpect(status().isUnauthorized());

        String ticket = issueTicket(login(employee));
        try (Stream<String> first = openStream(ticket, 200)) {
            assertEquals(":connected", nextFrame(first.iterator()));
            mockMvc.perform(get("/api/intranet/stream").param("ticket", ticket))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Test
    void 티켓을_받은_뒤_잠긴_계정은_연결할_수_없다() throws Exception {
        String ticket = issueTicket(login(employee));

        userService.lockUser(employee.getId(), -1L, true);

        mockMvc.perform(get("/api/intranet/stream").param("ticket", ticket))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 연결하면_connected_뒤로_ping_이_오고_계정이_잠기면_revoked_로_닫힌다() throws Exception {
        String ticket = issueTicket(login(employee));

        try (Stream<String> lines = openStream(ticket, 200)) {
            BlockingQueue<String> frames = drainInBackground(lines);

            assertEquals(":connected", poll(frames));
            assertEquals(":ping", poll(frames));
            assertEquals(1, streamRegistry.connectionCount(employee.getId()));

            userService.lockUser(employee.getId(), -1L, true);

            String frame;
            while ((frame = poll(frames)).equals(":ping")) {
                // 잠그기 직전에 나간 유지 신호는 건너뛴다
            }
            assertEquals("event:bye data:{\"reason\":\"revoked\"}", frame);
            assertEquals(END, poll(frames));
            assertEquals(0, streamRegistry.connectionCount(employee.getId()));
        }
    }

    private static final String END = "<end>";

    // 실제 포트로 스트림을 열고 응답 헤더를 확인한 뒤 줄 단위 본문을 돌려준다
    private Stream<String> openStream(String ticket, int expectedStatus) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/intranet/stream?ticket=" + ticket))
                .header("Accept", "text/event-stream")
                .timeout(WAIT)
                .GET()
                .build();
        HttpResponse<Stream<String>> response = httpClient.send(request, HttpResponse.BodyHandlers.ofLines());
        assertEquals(expectedStatus, response.statusCode());
        assertTrue(response.headers().firstValue("Content-Type").orElse("").startsWith("text/event-stream"));
        assertEquals("no-cache", response.headers().firstValue("Cache-Control").orElse(""));
        assertEquals("no", response.headers().firstValue("X-Accel-Buffering").orElse(""));
        return response.body();
    }

    // 빈 줄로 끝나는 한 이벤트를 "필드:값" 들을 공백으로 이은 한 줄로 읽는다. 스트림이 끝나면 END
    private static String nextFrame(Iterator<String> lines) {
        StringBuilder frame = new StringBuilder();
        while (lines.hasNext()) {
            String line = lines.next();
            if (line.isEmpty()) {
                if (!frame.isEmpty()) return frame.toString();
                continue;
            }
            if (!frame.isEmpty()) frame.append(' ');
            frame.append(line);
        }
        return frame.isEmpty() ? END : frame.toString();
    }

    private static BlockingQueue<String> drainInBackground(Stream<String> lines) {
        BlockingQueue<String> frames = new LinkedBlockingQueue<>();
        Thread reader = new Thread(() -> {
            Iterator<String> iterator = lines.iterator();
            try {
                String frame;
                do {
                    frame = nextFrame(iterator);
                    frames.add(frame);
                } while (!frame.equals(END));
            } catch (RuntimeException e) {
                frames.add(END);
            }
        }, "sse-test-reader");
        reader.setDaemon(true);
        reader.start();
        return frames;
    }

    private static String poll(BlockingQueue<String> frames) throws InterruptedException {
        String frame = frames.poll(WAIT.toMillis(), TimeUnit.MILLISECONDS);
        if (frame == null) fail("스트림에서 신호가 오지 않았습니다.");
        return frame;
    }

    private String issueTicket(String token) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/intranet/stream/ticket").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        return body.get("ticket").asText();
    }

    private String login(User user) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(user.getUsername(), RAW_PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private Role findOrCreateRole(String roleName, String description) {
        return roleRepository.findByRoleName(roleName)
                .orElseGet(() -> roleRepository.save(Role.builder().roleName(roleName).description(description).build()));
    }

    private User createUser(String username, Role role) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_fullname")
                .email(username + "@example.com")
                .department("테스트부서")
                .build();
        userRepository.save(user);
        userRoleRepository.save(new UserRole(user, role));
        return user;
    }

    private void deleteUser(User user) {
        userRepository.findByUsername(user.getUsername()).ifPresent(found -> {
            userRoleRepository.deleteAllInBatch(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
