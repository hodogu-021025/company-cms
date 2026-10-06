package com.company.cms;

import com.company.cms.domain.chat.repository.ChatUnansweredQuestionRepository;
import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class ChatQuestionControllerTest {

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
    private ChatUnansweredQuestionRepository questionRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;
    @Autowired
    private org.springframework.transaction.support.TransactionTemplate transactionTemplate;
    @Autowired
    private com.company.cms.domain.chat.service.ChatQuestionService chatQuestionService;

    private User member;
    private User admin;
    // 다른 테스트·개발 데이터와 섞이지 않도록 질문마다 고유 접미사를 붙인다
    private String marker;

    @BeforeEach
    void setUp() {
        Role memberRole = roleRepository.findByRoleName("ROLE_MEMBER")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_MEMBER").description("회원").build()));
        Role adminRole = roleRepository.findByRoleName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_ADMIN").description("관리자").build()));
        member = createUser("chat_q_member", memberRole);
        admin = createUser("chat_q_admin", adminRole);
        marker = "chatq" + System.nanoTime();
    }

    @AfterEach
    void tearDown() {
        questionRepository.deleteAll(questionRepository.findAll().stream()
                .filter(q -> q.getQuestion().contains(marker))
                .toList());
        deleteUser(member);
        deleteUser(admin);
    }

    @Test
    void 비회원도_미응답_질문을_보고할_수_있고_관리자_목록에서_같은_질문은_묶여_집계된다() throws Exception {
        report(null, "환불 되나요 " + marker + "?");
        report(null, "환불  되나요 " + marker);
        report(login(member.getUsername()), "환불 되나요 " + marker + "!");
        report(null, "결제수단 바꿀 수 있어요 " + marker);

        String adminToken = login(admin.getUsername());
        String normalized = "환불 되나요 " + marker;
        mockMvc.perform(get("/api/admin/chat/unanswered").param("size", "50").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.normalizedQuestion == '%s')].count".formatted(normalized)).value(3))
                .andExpect(jsonPath("$.content[?(@.normalizedQuestion == '결제수단 바꿀 수 있어요 %s')].count".formatted(marker)).value(1));
    }

    // 관리자는 어떤 질문이 들어오는지만 알면 된다. 방문자가 적은 전화번호·이메일은 저장 전에 가린다
    @Test
    void 질문에_적은_연락처는_가려서_저장한다() throws Exception {
        report(null, "환불 문의 010-1234-5678 me@example.com " + marker);
        var saved = questionRepository.findAll().stream().filter(q -> q.getQuestion().contains(marker)).findFirst().orElseThrow();
        org.junit.jupiter.api.Assertions.assertEquals("환불 문의 010-****-**** ***@*** " + marker, saved.getQuestion());
    }

    // 보관 기간(180일)이 지난 미응답 질문은 매일 새벽 정리된다
    @Test
    void 보관_기간이_지난_미응답_질문은_정리된다() throws Exception {
        report(null, "오래된 질문 " + marker);
        report(null, "최근 질문 " + marker);
        transactionTemplate.executeWithoutResult(s -> jdbcTemplate.update(
                "UPDATE chat_unanswered_questions SET created_at = ? WHERE question LIKE ?",
                java.time.LocalDateTime.now().minusDays(200), "오래된 질문 " + marker + "%"));
        chatQuestionService.purgeOld();
        var left = questionRepository.findAll().stream().filter(q -> q.getQuestion().contains(marker)).map(q -> q.getQuestion()).toList();
        org.junit.jupiter.api.Assertions.assertEquals(java.util.List.of("최근 질문 " + marker), left);
    }

    // 한 글자 키워드는 거의 모든 질문에 걸려 다른 답을 가로챈다
    @Test
    void 한_글자_키워드로는_답변_규칙을_만들_수_없다() throws Exception {
        mockMvc.perform(post("/api/admin/chat/rules").header("Authorization", "Bearer " + login(admin.getUsername()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"keywords\": [\"요\"], \"answer\": \"답\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 관리자는_질문_묶음을_삭제할_수_있다() throws Exception {
        report(null, "세금계산서 " + marker + "?");
        report(null, "세금계산서 " + marker);

        String adminToken = login(admin.getUsername());
        mockMvc.perform(delete("/api/admin/chat/unanswered")
                        .param("question", "세금계산서 " + marker)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(2));

        mockMvc.perform(get("/api/admin/chat/unanswered").param("size", "50").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.normalizedQuestion == '세금계산서 %s')]".formatted(marker)).doesNotExist());
    }

    @Test
    void 관리자가_아니면_목록을_볼_수_없다() throws Exception {
        mockMvc.perform(get("/api/admin/chat/unanswered").param("size", "50"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/admin/chat/unanswered").param("size", "50").header("Authorization", "Bearer " + login(member.getUsername())))
                .andExpect(status().isForbidden());
    }

    @Test
    void 빈_질문이나_300자를_넘는_질문은_거절한다() throws Exception {
        mockMvc.perform(post("/api/chat/unanswered")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"question\": \"   \"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/chat/unanswered")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"question\": \"" + "가".repeat(301) + "\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 한_곳에서_너무_자주_보내면_429로_막는다() throws Exception {
        // 다른 테스트와 섞이지 않게 이 테스트만의 주소에서 보낸다 (한 시간에 30번까지)
        String ip = "10.77.0." + (System.nanoTime() % 200 + 1);
        for (int i = 0; i < 30; i++) {
            mockMvc.perform(post("/api/chat/unanswered").with(r -> { r.setRemoteAddr(ip); return r; })
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(java.util.Map.of("question", "도배 " + marker + " " + i))))
                    .andExpect(status().isNoContent());
        }
        mockMvc.perform(post("/api/chat/unanswered").with(r -> { r.setRemoteAddr(ip); return r; })
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("question", "도배 " + marker + " 끝"))))
                .andExpect(status().isTooManyRequests());
        // 다른 곳에서는 그대로 받는다
        report(null, "다른 곳 질문 " + marker);
    }

    private void report(String token, String question) throws Exception {
        var request = post("/api/chat/unanswered")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(java.util.Map.of("question", question)));
        if (token != null) request.header("Authorization", "Bearer " + token);
        mockMvc.perform(request).andExpect(status().isNoContent());
    }

    private String login(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(username, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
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
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
