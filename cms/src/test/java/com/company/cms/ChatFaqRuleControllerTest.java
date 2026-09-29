package com.company.cms;

import com.company.cms.domain.chat.repository.ChatFaqRuleRepository;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class ChatFaqRuleControllerTest {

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
    private ChatFaqRuleRepository ruleRepository;
    @Autowired
    private ChatUnansweredQuestionRepository questionRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User member;
    private User admin;
    private String marker;

    @BeforeEach
    void setUp() {
        Role memberRole = roleRepository.findByRoleName("ROLE_MEMBER")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_MEMBER").description("회원").build()));
        Role adminRole = roleRepository.findByRoleName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_ADMIN").description("관리자").build()));
        member = createUser("chat_rule_member", memberRole);
        admin = createUser("chat_rule_admin", adminRole);
        marker = "faq" + System.nanoTime();
    }

    @AfterEach
    void tearDown() {
        ruleRepository.deleteAll(ruleRepository.findAll().stream().filter(r -> r.getAnswer().contains(marker)).toList());
        questionRepository.deleteAll(questionRepository.findAll().stream().filter(q -> q.getQuestion().contains(marker)).toList());
        deleteUser(member);
        deleteUser(admin);
    }

    @Test
    void 관리자가_규칙을_만들면_공개_목록에_나오고_계기가_된_미응답_질문은_지워진다() throws Exception {
        String question = "세금계산서 되나요 " + marker;
        mockMvc.perform(post("/api/chat/unanswered").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"question\": \"" + question + "?\"}"))
                .andExpect(status().isNoContent());

        String adminToken = login(admin.getUsername());
        mockMvc.perform(post("/api/admin/chat/rules")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"keywords": [" 세금계산서 ", "계산서", "세금계산서"], "answer": "마이페이지에서 발행돼요 %s",
                                 "linkLabel": "마이페이지", "linkTo": "/mypage", "resolveQuestion": "%s"}
                                """.formatted(marker, question)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.keywords.length()").value(2))
                .andExpect(jsonPath("$.keywords[0]").value("세금계산서"))
                .andExpect(jsonPath("$.active").value(true));

        // 비회원이 읽는 공개 목록
        mockMvc.perform(get("/api/chat/rules"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.answer == '마이페이지에서 발행돼요 %s')].linkTo".formatted(marker)).value("/mypage"));

        // 규칙을 만들면서 지목한 미응답 질문 묶음은 사라진다
        mockMvc.perform(get("/api/admin/chat/unanswered").param("size", "50").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.normalizedQuestion == '%s')]".formatted(question)).doesNotExist());
    }

    @Test
    void 비활성_규칙은_공개_목록에서_빠지고_관리자_목록에는_남는다() throws Exception {
        String adminToken = login(admin.getUsername());
        MvcResult created = mockMvc.perform(post("/api/admin/chat/rules")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"keywords\": [\"배송\"], \"answer\": \"배송 답변 " + marker + "\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(put("/api/admin/chat/rules/" + id)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"keywords\": [\"배송\", \"택배\"], \"answer\": \"배송 답변 " + marker + "\", \"active\": false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.keywords.length()").value(2));

        mockMvc.perform(get("/api/chat/rules"))
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(id)).doesNotExist());
        mockMvc.perform(get("/api/admin/chat/rules").param("size", "50").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)].active".formatted(id)).value(false));

        mockMvc.perform(delete("/api/admin/chat/rules/" + id).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/admin/chat/rules/" + id).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void 회원은_규칙을_만들_수_없고_키워드가_없으면_400() throws Exception {
        mockMvc.perform(post("/api/admin/chat/rules")
                        .header("Authorization", "Bearer " + login(member.getUsername()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"keywords\": [\"x\"], \"answer\": \"y " + marker + "\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/chat/rules")
                        .header("Authorization", "Bearer " + login(admin.getUsername()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"keywords\": [], \"answer\": \"y " + marker + "\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 키워드는_20개_합쳐_500자까지_쉼표없이_링크는_사이트_안_경로만_받고_비회원은_관리_목록을_못_본다() throws Exception {
        String adminToken = login(admin.getUsername());
        java.util.function.Function<String, org.springframework.test.web.servlet.ResultActions> save = body -> {
            try {
                return mockMvc.perform(post("/api/admin/chat/rules").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body));
            } catch (Exception e) {
                throw new RuntimeException(e);
            }
        };
        String answer = "\"answer\": \"검증 " + marker + "\"";
        // 21개
        String many = java.util.stream.IntStream.range(0, 21).mapToObj(i -> "\"k" + i + "\"").collect(java.util.stream.Collectors.joining(","));
        save.apply("{\"keywords\": [" + many + "], " + answer + "}").andExpect(status().isBadRequest());
        // 50자 × 11개 = 합쳐 500자 초과 (예전에는 DB 오류로 500)
        String longOnes = java.util.stream.IntStream.range(0, 11).mapToObj(i -> "\"" + ("가".repeat(47)) + i + "x\"").collect(java.util.stream.Collectors.joining(","));
        save.apply("{\"keywords\": [" + longOnes + "], " + answer + "}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("500자")));
        // 쉼표가 든 키워드
        save.apply("{\"keywords\": [\"세금,계산서\"], " + answer + "}").andExpect(status().isBadRequest());
        // 외부 주소·"//host" 링크
        save.apply("{\"keywords\": [\"링크\"], " + answer + ", \"linkLabel\": \"밖\", \"linkTo\": \"https://evil.example\"}").andExpect(status().isBadRequest());
        save.apply("{\"keywords\": [\"링크\"], " + answer + ", \"linkLabel\": \"밖\", \"linkTo\": \"//evil.example\"}").andExpect(status().isBadRequest());
        // 비회원은 관리 목록을 못 본다
        mockMvc.perform(get("/api/admin/chat/rules")).andExpect(status().isUnauthorized());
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
