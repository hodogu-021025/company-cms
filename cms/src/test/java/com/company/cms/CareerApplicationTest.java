package com.company.cms;

import com.company.cms.domain.career.entity.AptitudeQuestion;
import com.company.cms.domain.career.repository.AptitudeQuestionRepository;
import com.company.cms.domain.career.repository.CareerApplicationRepository;
import com.company.cms.domain.career.service.CareerApplicationService;
import com.company.cms.domain.career.mail.LoggingCareerMailer;
import com.company.cms.domain.career.entity.ApplicationStatus;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.stream.Collectors;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 채용 지원서: 로그인한 회원이 이력서와 함께 접수하고(지원자 정보는 계정에서), 관리자만 목록·상태·파일을 다룬다
@SpringBootTest
@AutoConfigureMockMvc
class CareerApplicationTest {

    private static final String RAW_PASSWORD = "test1234!";
    // 지원자 계정의 이메일. createUser 가 username@example.com 으로 만든다
    private static final String EMAIL = "career_test_employee@example.com";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private CareerApplicationRepository repository;
    @Autowired
    private CareerApplicationService service;
    @Autowired
    private LoggingCareerMailer mailer;
    @Autowired
    private AptitudeQuestionRepository questionRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private PlatformTransactionManager transactionManager;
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

    @BeforeEach
    void setUp() {
        employee = createUser("career_test_employee", findOrCreateRole("ROLE_EMPLOYEE", "사원"), "01012345678");
        admin = createUser("career_test_admin", findOrCreateRole("ROLE_ADMIN", "관리자"), null);
    }

    @AfterEach
    void tearDown() {
        // 이 테스트가 만든 지원서와 파일을 지운다
        repository.findAll().stream()
                .filter(a -> EMAIL.equals(a.getApplicantEmail()))
                .forEach(a -> service.delete(a.getId()));
        deleteUser(employee);
        deleteUser(admin);
    }

    @Test
    void 로그인한_회원이_이력서와_함께_접수하면_계정_정보가_들어가고_관리자만_목록에서_보고_상태를_바꾸고_파일을_받는다() throws Exception {
        byte[] resume = "%PDF-1.4 test resume".getBytes(StandardCharsets.UTF_8);
        String request = "{\"postingGroup\": \"develop\", \"postingId\": \"backend-engineer\", \"postingTitle\": \"백엔드 개발자 (Spring Boot)\", \"message\": \"잘 부탁드립니다.\"}";
        // 로그인 없이는 접수할 수 없다
        mockMvc.perform(multipart("/api/careers/applications").file(requestPart(request))
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", resume)))
                .andExpect(status().isUnauthorized());

        String employeeToken = login(employee.getUsername());
        MvcResult submitted = mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + employeeToken)
                        .file(requestPart(request))
                        .file(new MockMultipartFile("file", "이력서 홍지원.pdf", "application/pdf", resume)))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(submitted.getResponse().getContentAsString()).get("applicationId").asLong();
        // 이력서만 낸 상태: 적성검사 안내 메일이 가고, 접수 확인 메일은 아직 없다
        assertTrue(mailer.testInvites().stream().anyMatch(m -> EMAIL.equals(m.to()) && m.applicationId() == id));
        assertTrue(mailer.receivedMails().stream().noneMatch(m -> EMAIL.equals(m.to())));

        // 직원은 볼 수 없고 관리자만 본다. 검사 전 지원서는 기본 목록에 없고 "검사 대기" 필터에서만 보이며, 상태를 바꿀 수 없다
        mockMvc.perform(get("/api/admin/careers/applications").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isForbidden());
        String adminToken = login(admin.getUsername());
        mockMvc.perform(get("/api/admin/careers/applications").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(id)).isEmpty());
        mockMvc.perform(get("/api/admin/careers/applications").param("status", "TEST_PENDING").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("TEST_PENDING"));
        mockMvc.perform(patch("/api/admin/careers/applications/" + id + "/status").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"REVIEWING\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.TEST_STAGE_MESSAGE));

        // 적성검사: 본인만 볼 수 있고, 문항에는 정답이 실리지 않는다. 필수를 모두 맞히면 통과 → 접수, 접수 확인 메일
        mockMvc.perform(get("/api/careers/applications/" + id + "/test").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/careers/applications/" + id + "/test").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$.state").value("NOT_STARTED"))
                .andExpect(jsonPath("$.timeLimitMinutes").value(30));
        String started = mockMvc.perform(post("/api/careers/applications/" + id + "/test/start").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.questions").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        assertFalse(started.contains("answerIndex"));
        mockMvc.perform(post("/api/careers/applications/" + id + "/test/submit").header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON).content(answersJson(allCorrect("develop"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("PASSED"));
        assertTrue(mailer.receivedMails().stream().anyMatch(m -> EMAIL.equals(m.to()) && "백엔드 개발자 (Spring Boot)".equals(m.postingTitle())));

        // 관리자는 문항별 답안(지원자의 답·정답)을 본다. 지원자 본인은 못 본다 (/api/admin/**)
        mockMvc.perform(get("/api/admin/careers/applications/" + id + "/test").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/careers/applications/" + id + "/test").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true))
                .andExpect(jsonPath("$.requiredCorrect").value(3))
                .andExpect(jsonPath("$.items").isNotEmpty())
                .andExpect(jsonPath("$.items[0].correct").value(true))
                .andExpect(jsonPath("$.items[0].correctIndex").isNumber())
                .andExpect(jsonPath("$.items[0].answerIndex").isNumber());

        // 이제 관리자 기본 목록에 접수로 보인다. 지원자 이름·이메일·연락처는 계정의 것, 검사 결과(필수 전부·가산점 만점)가 붙는다
        mockMvc.perform(get("/api/admin/careers/applications").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)].applicantName".formatted(id)).value(employee.getFullName()))
                .andExpect(jsonPath("$[?(@.id == %d)].applicantEmail".formatted(id)).value(EMAIL))
                .andExpect(jsonPath("$[?(@.id == %d)].applicantPhone".formatted(id)).value("010-1234-5678"))
                .andExpect(jsonPath("$[?(@.id == %d)].originalFilename".formatted(id)).value("이력서 홍지원.pdf"))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("RECEIVED"))
                .andExpect(jsonPath("$[?(@.id == %d)].test.requiredCorrect".formatted(id)).value(3))
                .andExpect(jsonPath("$[?(@.id == %d)].test.requiredTotal".formatted(id)).value(3))
                .andExpect(jsonPath("$[?(@.id == %d)].test.bonusScore".formatted(id)).value(5));

        // 상태를 바꾸면 목록의 필터에도 반영된다
        mockMvc.perform(patch("/api/admin/careers/applications/" + id + "/status").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"REVIEWING\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REVIEWING"));
        // 검토 중으로 바꿀 때는 메일이 없고 notified_at 도 비어 있다
        assertTrue(mailer.resultMails().stream().noneMatch(m -> EMAIL.equals(m.to())));
        mockMvc.perform(get("/api/admin/careers/applications").param("status", "REVIEWING").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("REVIEWING"));
        mockMvc.perform(get("/api/admin/careers/applications").param("status", "RECEIVED").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(id)).isEmpty());

        // 지원현황: 지원한 본인만 자기 지원서를 본다 (바뀐 상태 그대로). 다른 계정에는 없고, 로그인 없이는 못 본다
        mockMvc.perform(get("/api/careers/applications/mine").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)].postingTitle".formatted(id)).value("백엔드 개발자 (Spring Boot)"))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("REVIEWING"))
                .andExpect(jsonPath("$[?(@.id == %d)].originalFilename".formatted(id)).value("이력서 홍지원.pdf"));
        mockMvc.perform(get("/api/careers/applications/mine").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(id)).isEmpty());
        mockMvc.perform(get("/api/careers/applications/mine")).andExpect(status().isUnauthorized());

        // 합격으로 바꾸며 notify 를 켜면 결과 메일이 나가고 notifiedAt 이 찍힌다. 지원자의 지원현황에도 합격이 보인다
        mockMvc.perform(patch("/api/admin/careers/applications/" + id + "/status").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"ACCEPTED\", \"sendMail\": true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.notifiedAt").isNotEmpty());
        assertTrue(mailer.resultMails().stream().anyMatch(m -> EMAIL.equals(m.to()) && m.result() == ApplicationStatus.ACCEPTED));
        mockMvc.perform(get("/api/careers/applications/mine").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("ACCEPTED"));

        // 이력서 파일은 관리자만 받는다. 이름은 한글 그대로
        MvcResult downloaded = mockMvc.perform(get("/api/admin/careers/applications/" + id + "/download").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("filename*=UTF-8''")))
                .andReturn();
        assertArrayEquals(resume, downloaded.getResponse().getContentAsByteArray());
        mockMvc.perform(get("/api/admin/careers/applications/" + id + "/download"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 필수_문항을_틀리면_불합격이고_재응시와_같은_채용기간_재지원은_안_되며_시간이_지나면_불합격이다() throws Exception {
        String request = "{\"postingGroup\": \"develop\", \"postingId\": \"backend-engineer\", \"postingTitle\": \"화면이 보낸 제목은 쓰지 않는다\"}";
        String employeeToken = login(employee.getUsername());
        long id = submit(employeeToken, request);
        // 제목은 서버의 공고 사본에서 온다
        assertTrue(repository.findById(id).orElseThrow().getPostingTitle().equals("백엔드 개발자 (Spring Boot)"));

        mockMvc.perform(post("/api/careers/applications/" + id + "/test/start").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$.state").value("IN_PROGRESS"));
        // 필수 하나를 틀리고 선택은 모두 맞혀도 불합격
        Map<Long, Integer> answers = new HashMap<>(allCorrect("develop"));
        AptitudeQuestion required = questionRepository.findActiveForGroup("develop").stream().filter(AptitudeQuestion::isRequired).findFirst().orElseThrow();
        answers.put(required.getId(), (required.getAnswerIndex() + 1) % required.choiceList().size());
        mockMvc.perform(post("/api/careers/applications/" + id + "/test/submit").header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON).content(answersJson(answers)))
                .andExpect(jsonPath("$.state").value("FAILED"))
                .andExpect(jsonPath("$.failReason").value("WRONG_REQUIRED"));
        assertTrue(repository.findById(id).orElseThrow().getStatus() == ApplicationStatus.TEST_FAILED);
        assertTrue(mailer.testFailureMails().stream().anyMatch(m -> EMAIL.equals(m.to()) && "WRONG_REQUIRED".equals(m.failReason())));

        // 재응시 없음, 같은 공고·같은 채용 기간 재지원 없음
        mockMvc.perform(post("/api/careers/applications/" + id + "/test/submit").header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON).content(answersJson(allCorrect("develop"))))
                .andExpect(status().isBadRequest());
        mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + employeeToken).file(requestPart(request))
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", new byte[] {1})))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.ALREADY_APPLIED_MESSAGE));

        // 다른 공고: 시작한 뒤 30분이 지나도록 제출하지 않으면 시간 초과 불합격 (늦게 온 제출도 채점하지 않는다)
        long second = submit(employeeToken, "{\"postingGroup\": \"operate\", \"postingId\": \"service-operations-manager\", \"postingTitle\": \"x\"}");
        mockMvc.perform(post("/api/careers/applications/" + second + "/test/start").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$.state").value("IN_PROGRESS"));
        // 풀이 autocommit=false 라 트랜잭션 안에서 바꿔야 실제로 저장된다. 서비스 시계(한국 시간)보다 확실히 과거로
        new TransactionTemplate(transactionManager).executeWithoutResult(s -> jdbcTemplate.update(
                "UPDATE aptitude_attempts SET expires_at = ? WHERE application_id = ?",
                java.sql.Timestamp.valueOf(java.time.LocalDateTime.now(java.time.ZoneId.of("Asia/Seoul")).minusHours(1)), second));
        mockMvc.perform(post("/api/careers/applications/" + second + "/test/submit").header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON).content(answersJson(allCorrect("operate"))))
                .andExpect(jsonPath("$.state").value("FAILED"))
                .andExpect(jsonPath("$.failReason").value("TIME_OVER"));

        // 없는 공고에는 지원할 수 없다
        mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + employeeToken)
                        .file(requestPart("{\"postingGroup\": \"develop\", \"postingId\": \"no-such-posting\", \"postingTitle\": \"x\"}"))
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", new byte[] {1})))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.POSTING_NOT_FOUND_MESSAGE));
    }

    // 문항 id → 정답 (이 직군이 받는 문항 전부)
    private Map<Long, Integer> allCorrect(String group) {
        return questionRepository.findActiveForGroup(group).stream()
                .collect(Collectors.toMap(AptitudeQuestion::getId, AptitudeQuestion::getAnswerIndex));
    }

    private String answersJson(Map<Long, Integer> answers) throws Exception {
        return objectMapper.writeValueAsString(Map.of("answers", answers));
    }

    private long submit(String token, String requestJson) throws Exception {
        MvcResult result = mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + token)
                        .file(requestPart(requestJson))
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", "%PDF-1.4".getBytes(StandardCharsets.UTF_8))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("applicationId").asLong();
    }

    @Test
    void 파일이_없거나_이력서_형식이_아니거나_계정에_연락처가_없으면_받지_않는다() throws Exception {
        String request = "{\"postingGroup\": \"develop\", \"postingId\": \"backend-engineer\", \"postingTitle\": \"백엔드 개발자\"}";
        String employeeToken = login(employee.getUsername());
        mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + employeeToken).file(requestPart(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.FILE_REQUIRED_MESSAGE));
        mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + employeeToken).file(requestPart(request))
                        .file(new MockMultipartFile("file", "photo.png", "image/png", new byte[] {1, 2, 3})))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.FILE_TYPE_MESSAGE));
        // 결과를 전화로 안내하므로 계정에 연락처가 없으면 400 (관리자 테스트 계정은 연락처 없이 만든다)
        mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + login(admin.getUsername())).file(requestPart(request))
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", new byte[] {1})))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.PHONE_REQUIRED_MESSAGE));
        assertTrue(repository.findAll().stream().noneMatch(a -> EMAIL.equals(a.getApplicantEmail())));
    }

    private static MockMultipartFile requestPart(String json) {
        return new MockMultipartFile("request", "request", MediaType.APPLICATION_JSON_VALUE, json.getBytes(StandardCharsets.UTF_8));
    }

    private String login(String username) throws Exception {
        MvcResult result = mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(username, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private Role findOrCreateRole(String roleName, String description) {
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
