package com.company.cms;

import com.company.cms.domain.career.entity.CareerApplication;
import com.company.cms.domain.career.repository.AptitudeQuestionRepository;
import com.company.cms.domain.career.repository.CareerApplicationRepository;
import com.company.cms.domain.career.repository.CareerPostingRepository;
import com.company.cms.domain.career.service.AptitudeQuestionService;
import com.company.cms.domain.career.service.AptitudeTestService;
import com.company.cms.domain.career.service.CareerApplicationService;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 채용 규칙: 문항 없는 공고, 게시일 전 공고, 이력서 보관 기간, 출제된 문항 잠금
@SpringBootTest
@AutoConfigureMockMvc
class CareerRulesTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final String EMAIL = "career_rules_applicant@example.com";
    private static final Path UPLOAD_DIR = Path.of("./build/test-uploads");

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private CareerApplicationRepository applicationRepository;
    @Autowired
    private CareerApplicationService applicationService;
    @Autowired
    private CareerPostingRepository postingRepository;
    @Autowired
    private AptitudeQuestionRepository questionRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private com.company.cms.domain.career.mail.LoggingCareerMailer careerMailer;
    @Autowired
    private AptitudeTestService aptitudeTestService;

    private User applicant;
    private User admin;
    private final List<String> createdPostingSlugs = new ArrayList<>();
    private final List<Long> createdQuestionIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        applicant = createUser("career_rules_applicant", role("ROLE_MEMBER", "회원"), "01055556666");
        admin = createUser("career_rules_admin", role("ROLE_ADMIN", "관리자"), null);
    }

    @AfterEach
    void tearDown() {
        applicationRepository.findAll().stream()
                .filter(a -> EMAIL.equals(a.getApplicantEmail()))
                .forEach(a -> applicationService.delete(a.getId()));
        createdQuestionIds.forEach(id -> questionRepository.findById(id).ifPresent(questionRepository::delete));
        createdPostingSlugs.forEach(slug -> postingRepository.findByPostingGroupAndSlug("develop", slug).ifPresent(postingRepository::delete));
        deleteUser(applicant);
        deleteUser(admin);
    }

    // 문항이 하나도 없는 공고: 이력서를 저장소에 올리기 전에 거절하고, 공고 관리 목록에는 문항 0개로 보인다
    @Test
    void 문항이_없는_공고는_이력서를_올리기_전에_거절한다() throws Exception {
        String slug = createPosting(LocalDate.now().minusDays(1));
        List<Long> deactivated = jdbcTemplate.queryForList("SELECT question_id FROM aptitude_questions WHERE active = TRUE", Long.class);
        sql("UPDATE aptitude_questions SET active = FALSE WHERE active = TRUE");
        try {
            long filesBefore = uploadedFileCount();
            mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + login(applicant.getUsername()))
                            .file(requestPart(slug))
                            .file(new MockMultipartFile("file", "이력서.pdf", "application/pdf", "%PDF".getBytes(StandardCharsets.UTF_8))))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(AptitudeTestService.NO_QUESTIONS_MESSAGE));
            assertEquals(filesBefore, uploadedFileCount());

            mockMvc.perform(get("/api/intranet/careers/postings").param("group", "develop").param("size", "50")
                            .header("Authorization", "Bearer " + login(admin.getUsername())))
                    .andExpect(jsonPath("$.content[?(@.id == '%s')].questionCount".formatted(slug)).value(0));
        } finally {
            for (Long id : deactivated) sql("UPDATE aptitude_questions SET active = TRUE WHERE question_id = ?", id);
        }
    }

    // 게시일을 앞으로 잡아 둔 공고: 공개 목록·상세에 없고 지원도 받지 않는다. 관리 목록에는 있다
    @Test
    void 게시일_전_공고는_공개되지_않고_지원도_받지_않는다() throws Exception {
        String slug = createPosting(LocalDate.now().plusDays(10));
        mockMvc.perform(get("/api/careers/postings").param("group", "develop"))
                .andExpect(jsonPath("$[?(@.id == '%s')]".formatted(slug)).isEmpty());
        mockMvc.perform(get("/api/careers/postings/develop/" + slug))
                .andExpect(status().isNotFound());
        mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + login(applicant.getUsername()))
                        .file(requestPart(slug))
                        .file(new MockMultipartFile("file", "이력서.pdf", "application/pdf", "%PDF".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.POSTING_NOT_OPEN_MESSAGE));
        mockMvc.perform(get("/api/intranet/careers/postings").param("group", "develop").param("size", "50")
                        .header("Authorization", "Bearer " + login(admin.getUsername())))
                .andExpect(jsonPath("$.content[?(@.id == '%s')]".formatted(slug)).isNotEmpty());
    }

    // 불합격·적성검사 탈락이 정해진 지 보관 기간(180일)이 지나면 이력서 파일만 지우고 지원 기록은 남긴다
    @Test
    void 결과가_정해진_지_보관_기간이_지난_이력서는_지운다() throws Exception {
        MvcResult submitted = mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + login(applicant.getUsername()))
                        .file(requestPart("backend-engineer"))
                        .file(new MockMultipartFile("file", "이력서.pdf", "application/pdf", "%PDF".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(submitted.getResponse().getContentAsString()).get("applicationId").asLong();

        // 아직 기간 안: 남는다
        sql("UPDATE career_applications SET status = 'REJECTED', decided_at = ? WHERE application_id = ?", LocalDateTime.now().minusDays(10), id);
        applicationService.purgeExpiredResumes();
        assertNotNull(applicationRepository.findById(id).orElseThrow().getStoredUrl());

        // 기간이 지남: 파일을 지우고 기록은 남긴다
        sql("UPDATE career_applications SET decided_at = ? WHERE application_id = ?", LocalDateTime.now().minusDays(200), id);
        applicationService.purgeExpiredResumes();
        CareerApplication purged = applicationRepository.findById(id).orElseThrow();
        assertNull(purged.getStoredUrl());
        assertNotNull(purged.getResumePurgedAt());

        String adminToken = login(admin.getUsername());
        mockMvc.perform(get("/api/intranet/careers/applications/" + id + "/download").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.RESUME_PURGED_MESSAGE));
        mockMvc.perform(get("/api/intranet/careers/applications").param("status", "REJECTED").param("size", "50")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)].downloadUrl".formatted(id)).value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())))
                .andExpect(jsonPath("$.content[?(@.id == %d)].resumePurgedAt".formatted(id)).isNotEmpty());
    }

    // 출제된 문항은 채점에 쓰이는 내용을 고치거나 지울 수 없다. 활성·순서는 바꿀 수 있다
    @Test
    void 출제된_문항은_보기와_정답을_고치거나_지울_수_없다() throws Exception {
        String adminToken = login(admin.getUsername());
        MvcResult created = mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(question(1, true)))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();
        createdQuestionIds.add(id);
        sql("UPDATE aptitude_questions SET served = TRUE WHERE question_id = ?", id);

        mockMvc.perform(put("/api/intranet/careers/questions/" + id).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(question(0, true)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(AptitudeQuestionService.SERVED_EDIT_MESSAGE));
        mockMvc.perform(put("/api/intranet/careers/questions/" + id).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(question(1, false)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.served").value(true));
        mockMvc.perform(delete("/api/intranet/careers/questions/" + id).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(AptitudeQuestionService.SERVED_DELETE_MESSAGE));
    }

    // 처음 넣은 필수 문항은 1점으로 들어가 있었다(V60 에서 0점으로 바로잡음). 그런 문항도 출제된 뒤 비활성화·순서 변경은 된다
    @Test
    void 점수가_남아_있는_출제된_필수_문항도_비활성화할_수_있다() throws Exception {
        String adminToken = login(admin.getUsername());
        ObjectNode body = (ObjectNode) objectMapper.readTree(question(1, true));
        body.put("required", true);
        MvcResult created = mockMvc.perform(post("/api/intranet/careers/questions").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();
        createdQuestionIds.add(id);
        sql("UPDATE aptitude_questions SET served = TRUE, points = 1 WHERE question_id = ?", id);

        body.put("active", false);
        body.put("sortOrder", 5);
        mockMvc.perform(put("/api/intranet/careers/questions/" + id).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
    }

    // 같은 공고라도 게시일이 다르면 다른 채용 기간이다. 지원서가 들어온 뒤에는 게시일을 바꿔 새 기간을 열 수 없다 (내용은 고칠 수 있다)
    @Test
    void 지원서가_들어온_공고는_게시일을_바꿀_수_없다() throws Exception {
        LocalDate postedOn = LocalDate.now().minusDays(1);
        String slug = createPosting(postedOn);
        String adminToken = login(admin.getUsername());
        mockMvc.perform(get("/api/intranet/careers/postings").param("group", "develop").param("size", "50").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == '%s')].hasApplications".formatted(slug)).value(org.hamcrest.Matchers.contains(false)));
        mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + login(applicant.getUsername()))
                        .file(requestPart(slug))
                        .file(new MockMultipartFile("file", "이력서.pdf", "application/pdf", "%PDF".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/intranet/careers/postings").param("group", "develop").param("size", "50").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == '%s')].hasApplications".formatted(slug)).value(org.hamcrest.Matchers.contains(true)));
        mockMvc.perform(put("/api/intranet/careers/postings/develop/" + slug).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(postingBody(slug, postedOn.minusDays(1), "규칙 확인 공고")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(com.company.cms.domain.career.service.CareerPostingService.POSTED_ON_LOCKED_MESSAGE));
        mockMvc.perform(put("/api/intranet/careers/postings/develop/" + slug).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(postingBody(slug, postedOn, "규칙 확인 공고 (수정)")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("규칙 확인 공고 (수정)"));
    }

    // 탈퇴: 지원서의 이름·연락처·메시지를 지우고 이력서 파일도 지운다. 진행 중이던 적성검사가 끝나도 메일을 보내지 않는다
    @Test
    void 탈퇴하면_지원서의_개인정보와_이력서를_지우고_메일을_보내지_않는다() throws Exception {
        String token = login(applicant.getUsername());
        long filesBefore = uploadedFileCount();
        MvcResult submitted = mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + token)
                        .file(requestPart("backend-engineer"))
                        .file(new MockMultipartFile("file", "이력서.pdf", "application/pdf", "%PDF".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(submitted.getResponse().getContentAsString()).get("applicationId").asLong();
        try {
            assertEquals(filesBefore + 1, uploadedFileCount());
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/users/me").header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"password\": \"" + RAW_PASSWORD + "\"}"))
                    .andExpect(status().isNoContent());

            CareerApplication withdrawn = applicationRepository.findById(id).orElseThrow();
            assertEquals("탈퇴한 지원자", withdrawn.getApplicantName());
            assertEquals("", withdrawn.getApplicantEmail());
            assertEquals("", withdrawn.getApplicantPhone());
            assertNull(withdrawn.getStoredUrl());
            assertNotNull(withdrawn.getWithdrawnAt());
            assertEquals(filesBefore, uploadedFileCount());

            // 진행 중이던 검사가 시간 초과로 끝나도 탈퇴한 지원자에게는 메일을 보내지 않는다
            int failuresBefore = careerMailer.testFailureMails().size();
            sql("UPDATE aptitude_attempts SET expires_at = ? WHERE application_id = ?", LocalDateTime.now(java.time.ZoneId.of("Asia/Seoul")).minusHours(1), id);
            aptitudeTestService.expireOverdue();
            assertEquals(com.company.cms.domain.career.entity.ApplicationStatus.TEST_FAILED, applicationRepository.findById(id).orElseThrow().getStatus());
            assertEquals(failuresBefore, careerMailer.testFailureMails().size());

            // 관리자 화면에는 탈퇴로 보이고 결과 메일을 보낼 수 없다
            mockMvc.perform(get("/api/intranet/careers/applications").param("status", "TEST_FAILED").param("size", "50")
                            .header("Authorization", "Bearer " + login(admin.getUsername())))
                    .andExpect(jsonPath("$.content[?(@.id == %d)].withdrawn".formatted(id)).value(org.hamcrest.Matchers.contains(true)));
        } finally {
            applicationService.delete(id);
        }
    }

    private String postingBody(String slug, LocalDate postedOn, String title) throws Exception {
        ObjectNode node = objectMapper.createObjectNode();
        node.put("group", "develop");
        node.put("id", slug);
        node.put("title", title);
        node.put("team", "개발팀");
        node.put("employmentType", "정규직");
        node.put("experience", "경력 무관");
        node.put("location", "서울");
        node.put("postedOn", postedOn.toString());
        node.putNull("deadline");
        node.putArray("responsibilities").add("서비스 개발");
        node.putArray("requirements").add("Java 경험");
        node.putArray("preferred");
        return objectMapper.writeValueAsString(node);
    }

    private String question(int answerIndex, boolean active) throws Exception {
        ObjectNode body = objectMapper.createObjectNode();
        body.put("postingGroup", "develop");
        body.putNull("postingId");
        body.put("required", false);
        body.put("question", "[career-rules] 협업 도구로 알맞은 것은?");
        body.putArray("choices").add("메신저").add("팩스");
        body.put("answerIndex", answerIndex);
        body.put("points", 1);
        body.put("active", active);
        body.put("sortOrder", 999);
        return objectMapper.writeValueAsString(body);
    }

    private String createPosting(LocalDate postedOn) throws Exception {
        String slug = "career-rules-" + System.nanoTime();
        ObjectNode node = objectMapper.createObjectNode();
        node.put("group", "develop");
        node.put("id", slug);
        node.put("title", "규칙 확인 공고");
        node.put("team", "개발팀");
        node.put("employmentType", "정규직");
        node.put("experience", "경력 무관");
        node.put("location", "서울");
        node.put("postedOn", postedOn.toString());
        node.putNull("deadline");
        node.putArray("responsibilities").add("서비스 개발");
        node.putArray("requirements").add("Java 경험");
        node.putArray("preferred");
        mockMvc.perform(post("/api/intranet/careers/postings").header("Authorization", "Bearer " + login(admin.getUsername()))
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(node)))
                .andExpect(status().isCreated());
        createdPostingSlugs.add(slug);
        return slug;
    }

    private static MockMultipartFile requestPart(String postingId) {
        String json = "{\"postingGroup\": \"develop\", \"postingId\": \"" + postingId + "\", \"postingTitle\": \"공고\"}";
        return new MockMultipartFile("request", "request", MediaType.APPLICATION_JSON_VALUE, json.getBytes(StandardCharsets.UTF_8));
    }

    private static long uploadedFileCount() throws IOException {
        if (!Files.exists(UPLOAD_DIR)) return 0;
        try (Stream<Path> files = Files.walk(UPLOAD_DIR)) {
            return files.filter(Files::isRegularFile).count();
        }
    }

    private void sql(String statement, Object... args) {
        transactionTemplate.executeWithoutResult(s -> jdbcTemplate.update(statement, args));
    }

    private String login(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(username, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private Role role(String roleName, String description) {
        return roleRepository.findByRoleName(roleName)
                .orElseGet(() -> roleRepository.save(Role.builder().roleName(roleName).description(description).build()));
    }

    private User createUser(String username, Role role, String phoneNumber) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_fullname")
                .email(username + "@example.com")
                .phoneNumber(phoneNumber)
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
