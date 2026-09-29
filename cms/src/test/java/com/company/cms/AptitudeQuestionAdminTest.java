package com.company.cms;

import com.company.cms.domain.career.repository.AptitudeQuestionRepository;
import com.company.cms.domain.career.service.AptitudeQuestionService;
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

// 검사 관리: 팀장은 자기 부서 직군의 적성검사 문항만 만들고 고치고 지우며, 관리자는 모든 직군과 공통 문항을 다룬다
@SpringBootTest
@AutoConfigureMockMvc
class AptitudeQuestionAdminTest {

    private static final String RAW_PASSWORD = "test1234!";
    // 이 테스트가 만든 문항만 골라 지우기 위한 표시
    private static final String MARK = "[aptq-test] ";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private AptitudeQuestionRepository questionRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User employee;
    private User admin;
    private User devManager;
    private User opsManager;

    @BeforeEach
    void setUp() {
        employee = createUser("aptq_employee", "테스트부서", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
        admin = createUser("aptq_admin", "경영진", findOrCreateRole("ROLE_ADMIN", "관리자"));
        devManager = createUser("aptq_dev_manager", "개발팀", findOrCreateRole("ROLE_EMPLOYEE", "사원"), findOrCreateRole("ROLE_MANAGER", "팀장"));
        opsManager = createUser("aptq_ops_manager", "운영팀", findOrCreateRole("ROLE_EMPLOYEE", "사원"), findOrCreateRole("ROLE_MANAGER", "팀장"));
    }

    @AfterEach
    void tearDown() {
        questionRepository.findAll().stream().filter(q -> q.getQuestion().startsWith(MARK)).forEach(questionRepository::delete);
        for (User user : new User[] {employee, admin, devManager, opsManager}) deleteUser(user);
    }

    @Test
    void 팀장은_자기_직군_문항만_다루고_관리자는_공통_문항까지_다룬다() throws Exception {
        String employeeToken = login(employee.getUsername());
        String devToken = login(devManager.getUsername());
        String opsToken = login(opsManager.getUsername());
        String adminToken = login(admin.getUsername());

        // 직원은 검사 관리에 들어올 수 없다
        mockMvc.perform(get("/api/intranet/careers/questions").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isForbidden());

        // 개발팀 팀장이 develop 문항을 만든다. 필수 문항은 점수가 0
        MvcResult created = mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question("develop", true, "SQL 에서 중복을 없애는 키워드는?", "DISTINCT\nUNIQUE\nGROUP", 0, 3)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.postingGroup").value("develop"))
                .andExpect(jsonPath("$.required").value(true))
                .andExpect(jsonPath("$.points").value(0))
                .andExpect(jsonPath("$.choices.length()").value(3))
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        // 다른 직군이나 공통 문항은 만들 수 없다
        mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question("operate", false, "운영 문항", "가\n나", 1, 2)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(AptitudeQuestionService.OUT_OF_SCOPE_MESSAGE));
        mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question(null, false, "공통 문항", "가\n나", 1, 2)))
                .andExpect(status().isForbidden());

        // 목록: 개발팀 팀장에게는 보이고 운영팀 팀장에게는 없다. 운영팀 팀장은 고치거나 지울 수도 없다
        mockMvc.perform(get("/api/intranet/careers/questions").header("Authorization", "Bearer " + devToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id == %d)].question".formatted(id)).value(MARK + "SQL 에서 중복을 없애는 키워드는?"));
        mockMvc.perform(get("/api/intranet/careers/questions").header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(id)).isEmpty());
        mockMvc.perform(get("/api/intranet/careers/questions").param("group", "develop").header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/intranet/careers/questions/" + id).header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question("develop", false, "바꿔치기", "가\n나", 0, 1)))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/intranet/careers/questions/" + id).header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isForbidden());

        // 개발팀 팀장이 가산점 문항으로 고친다. 정답이 보기 밖이면 400
        mockMvc.perform(put("/api/intranet/careers/questions/" + id).header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question("develop", false, "SQL 에서 중복을 없애는 키워드는?", "DISTINCT\nUNIQUE", 5, 2)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/intranet/careers/questions/" + id).header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question("develop", false, "SQL 에서 중복을 없애는 키워드는?", "DISTINCT\nUNIQUE", 0, 2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.required").value(false))
                .andExpect(jsonPath("$.points").value(2))
                .andExpect(jsonPath("$.choices.length()").value(2));

        // 관리자는 공통 문항을 만들고 전체 목록에서 둘 다 본다
        MvcResult common = mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question(null, true, "회사 자료를 외부에 보내도 되는가?", "된다\n안 된다", 1, 0)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.postingGroup").isEmpty())
                .andReturn();
        long commonId = objectMapper.readTree(common.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(get("/api/intranet/careers/questions").param("size", "50").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)].question".formatted(id)).isNotEmpty())
                .andExpect(jsonPath("$.content[?(@.id == %d)].question".formatted(commonId)).isNotEmpty());
        mockMvc.perform(get("/api/intranet/careers/questions").param("group", "common").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(commonId)).isNotEmpty())
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(id)).isEmpty());
        // 공통 문항은 팀장 목록에 없다
        mockMvc.perform(get("/api/intranet/careers/questions").header("Authorization", "Bearer " + devToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(commonId)).isEmpty());

        // 세부: 특정 공고에만 붙는 문항. 목록의 세부 필터로 나뉘고, 없는 공고나 모든 직군 공통에는 붙일 수 없다
        MvcResult forPosting = mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question("develop", "backend-engineer", false, "Spring 의 의존성 주입 방식이 아닌 것은?", "생성자\n필드\n텔레파시", 2, 1)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.postingId").value("backend-engineer"))
                .andExpect(jsonPath("$.postingTitle").value("백엔드 개발자 (Spring Boot)"))
                .andReturn();
        long postingQuestionId = objectMapper.readTree(forPosting.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(get("/api/intranet/careers/questions").param("group", "develop").param("posting", "backend-engineer").header("Authorization", "Bearer " + devToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(postingQuestionId)).isNotEmpty())
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(id)).isEmpty());
        mockMvc.perform(get("/api/intranet/careers/questions").param("group", "develop").param("posting", "common").header("Authorization", "Bearer " + devToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(id)).isNotEmpty())
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(postingQuestionId)).isEmpty());
        mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question("develop", "no-such-posting", false, "없는 공고", "가\n나", 0, 1)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(question(null, "backend-engineer", false, "공통인데 공고", "가\n나", 0, 1)))
                .andExpect(status().isBadRequest());

        // 목록은 한 페이지씩: 크기 1로 읽으면 한 개와 페이지 정보가 온다
        mockMvc.perform(get("/api/intranet/careers/questions").param("size", "1").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.size").value(1))
                .andExpect(jsonPath("$.totalPages").value(org.hamcrest.Matchers.greaterThanOrEqualTo(2)));

        // 개발팀 팀장이 자기 문항을 지운다
        mockMvc.perform(delete("/api/intranet/careers/questions/" + id).header("Authorization", "Bearer " + devToken))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/intranet/careers/questions").header("Authorization", "Bearer " + devToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(id)).isEmpty());
    }

    private String question(String group, boolean required, String text, String choicesJoined, int answerIndex, int points) throws Exception {
        return question(group, null, required, text, choicesJoined, answerIndex, points);
    }

    private String question(String group, String postingId, boolean required, String text, String choicesJoined, int answerIndex, int points) throws Exception {
        var body = objectMapper.createObjectNode();
        if (group == null) body.putNull("postingGroup"); else body.put("postingGroup", group);
        if (postingId == null) body.putNull("postingId"); else body.put("postingId", postingId);
        body.put("required", required);
        body.put("question", MARK + text);
        var choices = body.putArray("choices");
        for (String c : choicesJoined.split("\n")) choices.add(c);
        body.put("answerIndex", answerIndex);
        body.put("points", points);
        body.put("active", true);
        body.put("sortOrder", 99);
        return objectMapper.writeValueAsString(body);
    }

    private String login(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(username, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private Role findOrCreateRole(String roleName, String description) {
        return roleRepository.findByRoleName(roleName)
                .orElseGet(() -> roleRepository.save(Role.builder().roleName(roleName).description(description).build()));
    }

    private User createUser(String username, String department, Role... roles) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_fullname")
                .email(username + "@example.com")
                .phoneNumber("01000000000")
                .department(department)
                .build();
        userRepository.save(user);
        for (Role role : roles) userRoleRepository.save(new UserRole(user, role));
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
