package com.company.cms;

import com.company.cms.domain.career.repository.AptitudeQuestionRepository;
import com.company.cms.domain.career.repository.CareerPostingRepository;
import com.company.cms.domain.career.service.CareerPostingService;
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
import tools.jackson.databind.node.ObjectNode;

import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 공고 관리: 공고는 누구나 읽고, 팀장은 자기 부서 직군의 공고만, 관리자는 전부 만들고 고치고 지운다
@SpringBootTest
@AutoConfigureMockMvc
class CareerPostingAdminTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final String SLUG = "posting-test-qa-engineer";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private CareerPostingRepository postingRepository;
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
        employee = createUser("posting_employee", "테스트부서", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
        admin = createUser("posting_admin", "경영진", findOrCreateRole("ROLE_ADMIN", "관리자"));
        devManager = createUser("posting_dev_manager", "개발팀", findOrCreateRole("ROLE_EMPLOYEE", "사원"), findOrCreateRole("ROLE_MANAGER", "팀장"));
        opsManager = createUser("posting_ops_manager", "운영팀", findOrCreateRole("ROLE_EMPLOYEE", "사원"), findOrCreateRole("ROLE_MANAGER", "팀장"));
    }

    @AfterEach
    void tearDown() {
        questionRepository.findAll().stream().filter(q -> SLUG.equals(q.getPostingId())).forEach(questionRepository::delete);
        postingRepository.findByPostingGroupAndSlug("develop", SLUG).ifPresent(postingRepository::delete);
        for (User user : new User[] {employee, admin, devManager, opsManager}) deleteUser(user);
    }

    @Test
    void 공고는_누구나_읽고_팀장은_자기_직군만_관리자는_전부_만들고_고치고_지운다() throws Exception {
        // 공개 조회: 로그인 없이 목록과 한 건 (옮겨 온 공고 7개)
        mockMvc.perform(get("/api/careers/postings"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(greaterThanOrEqualTo(7)));
        mockMvc.perform(get("/api/careers/postings").param("group", "develop"))
                .andExpect(jsonPath("$[?(@.id == 'backend-engineer')].title").value("백엔드 개발자 (Spring Boot)"));
        mockMvc.perform(get("/api/careers/postings/develop/backend-engineer"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.team").value("플랫폼개발팀"))
                .andExpect(jsonPath("$.deadline").isEmpty())
                .andExpect(jsonPath("$.responsibilities.length()").value(4));
        mockMvc.perform(get("/api/careers/postings/develop/nope")).andExpect(status().isNotFound());

        String employeeToken = login(employee.getUsername());
        String devToken = login(devManager.getUsername());
        String opsToken = login(opsManager.getUsername());
        String adminToken = login(admin.getUsername());

        // 직원은 공고 관리에 못 들어온다
        mockMvc.perform(get("/api/intranet/careers/postings").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isForbidden());

        // 개발팀 팀장이 develop 공고를 만든다. 다른 직군은 못 만들고, 같은 주소는 두 번 못 만든다
        mockMvc.perform(post("/api/intranet/careers/postings").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body("develop", SLUG, "QA 엔지니어", null)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(SLUG))
                .andExpect(jsonPath("$.responsibilities.length()").value(2));
        mockMvc.perform(post("/api/intranet/careers/postings").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body("operate", SLUG, "운영 공고", null)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(CareerPostingService.OUT_OF_SCOPE_MESSAGE));
        mockMvc.perform(post("/api/intranet/careers/postings").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body("develop", SLUG, "중복", null)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerPostingService.DUPLICATE_MESSAGE));
        // 주소에 대문자·한글은 안 되고, 마감일이 게시일보다 앞서면 안 된다
        mockMvc.perform(post("/api/intranet/careers/postings").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body("develop", "QA-엔지니어", "주소 오류", null)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/intranet/careers/postings").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body("develop", SLUG + "-2", "기간 오류", "2026-01-01")))
                .andExpect(status().isBadRequest());

        // 공개 목록에 바로 나온다. 운영팀 팀장의 관리 목록에는 없고 고치지도 못한다
        mockMvc.perform(get("/api/careers/postings/develop/" + SLUG)).andExpect(jsonPath("$.title").value("QA 엔지니어"));
        mockMvc.perform(get("/api/intranet/careers/postings").param("size", "50").header("Authorization", "Bearer " + opsToken))
                .andExpect(jsonPath("$.content[?(@.id == '%s')]".formatted(SLUG)).isEmpty());
        mockMvc.perform(put("/api/intranet/careers/postings/develop/" + SLUG).header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body(null, null, "가로채기", null)))
                .andExpect(status().isForbidden());

        // 개발팀 팀장이 고친다 (주소는 그대로, 제목·마감일이 바뀐다)
        mockMvc.perform(put("/api/intranet/careers/postings/develop/" + SLUG).header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body("business", "other-slug", "QA 엔지니어 (자동화)", "2026-12-31")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(SLUG))
                .andExpect(jsonPath("$.group").value("develop"))
                .andExpect(jsonPath("$.title").value("QA 엔지니어 (자동화)"))
                .andExpect(jsonPath("$.deadline").value("2026-12-31"));

        // 관리 목록은 한 페이지씩
        mockMvc.perform(get("/api/intranet/careers/postings").param("size", "1").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.totalPages").value(greaterThanOrEqualTo(8)));

        // 이 공고에만 출제하는 문항이 있으면 지우지 않는다. 문항을 지우면 지울 수 있다
        MvcResult question = mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + devToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"postingGroup\":\"develop\",\"postingId\":\"" + SLUG + "\",\"required\":false,\"question\":\"테스트 문항\",\"choices\":[\"가\",\"나\"],\"answerIndex\":0,\"points\":1}"))
                .andExpect(status().isCreated())
                .andReturn();
        long questionId = objectMapper.readTree(question.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(delete("/api/intranet/careers/postings/develop/" + SLUG).header("Authorization", "Bearer " + devToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(delete("/api/intranet/careers/questions/" + questionId).header("Authorization", "Bearer " + devToken))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/intranet/careers/postings/develop/" + SLUG).header("Authorization", "Bearer " + devToken))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/careers/postings/develop/" + SLUG)).andExpect(status().isNotFound());
    }

    private String body(String group, String id, String title, String deadline) throws Exception {
        ObjectNode node = objectMapper.createObjectNode();
        if (group != null) node.put("group", group);
        if (id != null) node.put("id", id);
        node.put("title", title);
        node.put("team", "품질팀");
        node.put("employmentType", "정규직");
        node.put("experience", "경력 2년 이상");
        node.put("location", "서울 강남");
        node.put("postedOn", "2026-09-01");
        if (deadline == null) node.putNull("deadline"); else node.put("deadline", deadline);
        node.putArray("responsibilities").add("테스트 자동화").add("릴리스 검수");
        node.putArray("requirements").add("테스트 경험 2년 이상");
        node.putArray("preferred");
        return objectMapper.writeValueAsString(node);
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
