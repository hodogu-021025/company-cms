package com.company.cms;

import com.company.cms.domain.career.entity.AptitudeQuestion;
import com.company.cms.domain.career.repository.AptitudeQuestionRepository;
import com.company.cms.domain.career.repository.CareerApplicationRepository;
import com.company.cms.domain.career.service.AptitudeTestService;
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
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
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
    private AptitudeTestService aptitudeTestService;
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
    // 팀장: 개발팀 팀장은 develop 직군 지원서를 보고, 운영팀 팀장은 보지 못한다
    private User devManager;
    private User opsManager;

    @BeforeEach
    void setUp() {
        employee = createUser("career_test_employee", findOrCreateRole("ROLE_EMPLOYEE", "사원"), "01012345678");
        admin = createUser("career_test_admin", findOrCreateRole("ROLE_ADMIN", "관리자"), null);
        devManager = createManager("career_test_dev_manager", "개발팀");
        opsManager = createManager("career_test_ops_manager", "운영팀");
    }

    @AfterEach
    void tearDown() {
        // 이 테스트가 만든 지원서와 파일을 지운다
        repository.findAll().stream()
                .filter(a -> EMAIL.equals(a.getApplicantEmail()))
                .forEach(a -> service.delete(a.getId()));
        deleteUser(employee);
        deleteUser(admin);
        deleteUser(devManager);
        deleteUser(opsManager);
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
        // 이력서를 낸 순간 적성검사가 시작된다 (검사 중). 접수 확인 메일은 아직 없다
        assertTrue(repository.findById(id).orElseThrow().getStatus() == ApplicationStatus.TEST_IN_PROGRESS);
        assertTrue(mailer.receivedMails().stream().noneMatch(m -> EMAIL.equals(m.to())));

        // 직원은 볼 수 없고 관리자만 본다. 검사 중 지원서는 기본 목록에 없고 "검사 중" 필터에서만 보이며, 상태를 바꿀 수 없다
        mockMvc.perform(get("/api/intranet/careers/applications").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isForbidden());
        String adminToken = login(admin.getUsername());
        mockMvc.perform(get("/api/intranet/careers/applications").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(id)).isEmpty());
        mockMvc.perform(get("/api/intranet/careers/applications").param("status", "TEST_IN_PROGRESS").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)].status".formatted(id)).value("TEST_IN_PROGRESS"));
        // 팀장은 자기 부서 직군만: 개발팀 팀장에게는 보이고 파일도 받지만, 운영팀 팀장에게는 목록에 없고 파일도 403
        String devManagerToken = login(devManager.getUsername());
        String opsManagerToken = login(opsManager.getUsername());
        mockMvc.perform(get("/api/intranet/careers/applications").param("status", "TEST_IN_PROGRESS").header("Authorization", "Bearer " + devManagerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id == %d)].status".formatted(id)).value("TEST_IN_PROGRESS"));
        mockMvc.perform(get("/api/intranet/careers/applications/" + id + "/download").header("Authorization", "Bearer " + devManagerToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/intranet/careers/applications").param("status", "TEST_IN_PROGRESS").header("Authorization", "Bearer " + opsManagerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(id)).isEmpty());
        mockMvc.perform(get("/api/intranet/careers/applications/" + id + "/download").header("Authorization", "Bearer " + opsManagerToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.OUT_OF_SCOPE_MESSAGE));
        mockMvc.perform(get("/api/intranet/careers/scope").header("Authorization", "Bearer " + devManagerToken))
                .andExpect(jsonPath("$.all").value(false))
                .andExpect(jsonPath("$.groups[0]").value("develop"));
        mockMvc.perform(get("/api/intranet/careers/scope").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.all").value(true))
                .andExpect(jsonPath("$.groups.length()").value(3));
        mockMvc.perform(patch("/api/intranet/careers/applications/" + id + "/status").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"ACCEPTED\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.TEST_STAGE_MESSAGE));

        // 적성검사: 본인만 볼 수 있고, 바로 문항이 나오며(이미 시작됨) 정답은 실리지 않는다. 필수를 모두 맞히면 통과 → 접수, 접수 확인 메일
        mockMvc.perform(get("/api/careers/applications/" + id + "/test").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        String started = mockMvc.perform(get("/api/careers/applications/" + id + "/test").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.timeLimitMinutes").value(30))
                .andExpect(jsonPath("$.questions").isNotEmpty())
                .andExpect(jsonPath("$.expiresAt").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        assertFalse(started.contains("answerIndex"));
        // 출제 순서: 필수 문항이 모두 앞에, 가산점 문항이 뒤에
        List<Boolean> requiredFlags = new ArrayList<>();
        objectMapper.readTree(started).get("questions").forEach(q -> requiredFlags.add(q.get("required").asBoolean()));
        int firstBonus = requiredFlags.indexOf(false);
        assertTrue(firstBonus == -1 || !requiredFlags.subList(firstBonus, requiredFlags.size()).contains(true), "필수 문항은 가산점 문항보다 앞에 나와야 한다: " + requiredFlags);
        mockMvc.perform(post("/api/careers/applications/" + id + "/test/submit").header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON).content(answersJson(allCorrect("develop"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("PASSED"));
        // 알림 카드용 요약: 개발팀 팀장에게는 검토 대기 1건 이상과 최근 지원자, 운영팀 팀장에게는 0건
        mockMvc.perform(get("/api/intranet/careers/applications/pending").header("Authorization", "Bearer " + devManagerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andExpect(jsonPath("$.latestPostingTitle").value("백엔드 개발자 (Spring Boot)"));
        mockMvc.perform(get("/api/intranet/careers/applications/pending").header("Authorization", "Bearer " + opsManagerToken))
                .andExpect(jsonPath("$.count").value(0))
                .andExpect(jsonPath("$.latestApplicantName").isEmpty());
        // 목록은 한 페이지씩: 크기 1로 읽으면 한 건과 페이지 정보가 온다
        mockMvc.perform(get("/api/intranet/careers/applications").param("size", "1").header("Authorization", "Bearer " + devManagerToken))
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(1))
                .andExpect(jsonPath("$.totalElements").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
        assertTrue(mailer.receivedMails().stream().anyMatch(m -> EMAIL.equals(m.to()) && "백엔드 개발자 (Spring Boot)".equals(m.postingTitle())));

        // 관리자는 문항별 답안(지원자의 답·정답)을 본다. 지원자 본인은 못 본다 (/api/admin/**)
        mockMvc.perform(get("/api/intranet/careers/applications/" + id + "/test").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/intranet/careers/applications/" + id + "/test").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.passed").value(true))
                .andExpect(jsonPath("$.requiredCorrect").value(3))
                .andExpect(jsonPath("$.items").isNotEmpty())
                .andExpect(jsonPath("$.items[0].correct").value(true))
                .andExpect(jsonPath("$.items[0].correctIndex").isNumber())
                .andExpect(jsonPath("$.items[0].answerIndex").isNumber());

        // 이제 관리자 기본 목록에 접수로 보인다. 지원자 이름·이메일·연락처는 계정의 것, 검사 결과(필수 전부·가산점 만점)가 붙는다
        mockMvc.perform(get("/api/intranet/careers/applications").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id == %d)].applicantName".formatted(id)).value(employee.getFullName()))
                .andExpect(jsonPath("$.content[?(@.id == %d)].applicantEmail".formatted(id)).value(EMAIL))
                .andExpect(jsonPath("$.content[?(@.id == %d)].applicantPhone".formatted(id)).value("010-1234-5678"))
                .andExpect(jsonPath("$.content[?(@.id == %d)].originalFilename".formatted(id)).value("이력서 홍지원.pdf"))
                .andExpect(jsonPath("$.content[?(@.id == %d)].status".formatted(id)).value("RECEIVED"))
                .andExpect(jsonPath("$.content[?(@.id == %d)].test.requiredCorrect".formatted(id)).value(3))
                .andExpect(jsonPath("$.content[?(@.id == %d)].test.requiredTotal".formatted(id)).value(3))
                .andExpect(jsonPath("$.content[?(@.id == %d)].test.bonusScore".formatted(id)).value(5));

        // 상태를 바꾸면 목록의 필터에도 반영된다. sendMail 을 켜지 않으면 결과 메일은 나가지 않는다
        mockMvc.perform(patch("/api/intranet/careers/applications/" + id + "/status").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"REJECTED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"));
        assertTrue(mailer.resultMails().stream().noneMatch(m -> EMAIL.equals(m.to())));
        mockMvc.perform(get("/api/intranet/careers/applications").param("status", "REJECTED").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)].status".formatted(id)).value("REJECTED"));
        mockMvc.perform(get("/api/intranet/careers/applications").param("status", "RECEIVED").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(id)).isEmpty());

        // 지원현황: 지원한 본인만 자기 지원서를 본다. 결과(불합격)는 안내 메일을 보내기 전까지 "접수"(검토 중)로 보인다.
        // 다른 계정에는 없고, 로그인 없이는 못 본다
        mockMvc.perform(get("/api/careers/applications/mine").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)].postingTitle".formatted(id)).value("백엔드 개발자 (Spring Boot)"))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("RECEIVED"))
                .andExpect(jsonPath("$[?(@.id == %d)].originalFilename".formatted(id)).value("이력서 홍지원.pdf"));
        mockMvc.perform(get("/api/careers/applications/mine").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(id)).isEmpty());
        mockMvc.perform(get("/api/careers/applications/mine")).andExpect(status().isUnauthorized());

        // 합격으로 바꾸며 notify 를 켜면 결과 메일을 보내기 시작하고(PENDING), 보내고 나면 SENT 와 보낸 시각이 적힌다.
        // 그때부터 지원자의 지원현황에도 합격이 보인다
        mockMvc.perform(patch("/api/intranet/careers/applications/" + id + "/status").header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"ACCEPTED\", \"sendMail\": true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACCEPTED"))
                .andExpect(jsonPath("$.resultMailStatus").value("PENDING"));
        assertTrue(mailer.resultMails().stream().anyMatch(m -> EMAIL.equals(m.to()) && m.result() == ApplicationStatus.ACCEPTED));
        mockMvc.perform(get("/api/intranet/careers/applications").param("status", "ACCEPTED").header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)].resultMailStatus".formatted(id)).value("SENT"))
                .andExpect(jsonPath("$.content[?(@.id == %d)].notifiedAt".formatted(id)).isNotEmpty());
        mockMvc.perform(get("/api/careers/applications/mine").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("ACCEPTED"));

        // 이력서 파일은 관리자만 받는다. 이름은 한글 그대로
        MvcResult downloaded = mockMvc.perform(get("/api/intranet/careers/applications/" + id + "/download").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", containsString("filename*=UTF-8''")))
                .andReturn();
        assertArrayEquals(resume, downloaded.getResponse().getContentAsByteArray());
        mockMvc.perform(get("/api/intranet/careers/applications/" + id + "/download"))
                .andExpect(status().isUnauthorized());
    }

    // 결과 메일: 같은 결과로는 한 번만 보내고, 결과를 바꾸면 발송 기록이 지워져 바뀐 결과를 다시 안내할 수 있다.
    // 메일 서버 오류로 못 보내면 실패로 남고 다시 보낼 수 있다. 지원자는 메일을 받은 결과만 본다
    @Test
    void 결과_메일은_결과마다_한_번_보내고_결과가_바뀌거나_실패하면_다시_보낼_수_있다() throws Exception {
        String employeeToken = login(employee.getUsername());
        String adminToken = login(admin.getUsername());
        long id = submit(employeeToken, "{\"postingGroup\": \"develop\", \"postingId\": \"backend-engineer\", \"postingTitle\": \"x\"}");
        mockMvc.perform(post("/api/careers/applications/" + id + "/test/submit").header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON).content(answersJson(allCorrect("develop"))))
                .andExpect(jsonPath("$.state").value("PASSED"));
        String status = "/api/intranet/careers/applications/" + id + "/status";

        // 불합격 메일을 보낸다 → 지원자에게 불합격이 보인다. 같은 결과로 다시 보내면 거절
        mockMvc.perform(patch(status).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"REJECTED\", \"sendMail\": true}"))
                .andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertEquals("SENT", mailState(adminToken, id, "REJECTED"));
        mockMvc.perform(get("/api/careers/applications/mine").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("REJECTED"));
        mockMvc.perform(patch(status).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"REJECTED\", \"sendMail\": true}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.MAIL_ALREADY_SENT_MESSAGE));

        // 결과를 합격으로 바꾼다(메일 없이) → 발송 기록이 지워지고, 지원자에게는 다시 검토 중
        mockMvc.perform(patch(status).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"ACCEPTED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.resultMailStatus").isEmpty())
                .andExpect(jsonPath("$.notifiedAt").isEmpty());
        mockMvc.perform(get("/api/careers/applications/mine").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("RECEIVED"));

        // 합격 메일이 메일 서버 오류로 실패 → FAILED, 다시 보내면 SENT
        mailer.failNextResult();
        mockMvc.perform(patch(status).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"ACCEPTED\", \"sendMail\": true}"))
                .andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertEquals("FAILED", mailState(adminToken, id, "ACCEPTED"));
        long acceptedMails = mailer.resultMails().stream().filter(m -> EMAIL.equals(m.to()) && m.result() == ApplicationStatus.ACCEPTED).count();
        mockMvc.perform(patch(status).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\": \"ACCEPTED\", \"sendMail\": true}"))
                .andExpect(status().isOk());
        org.junit.jupiter.api.Assertions.assertEquals("SENT", mailState(adminToken, id, "ACCEPTED"));
        org.junit.jupiter.api.Assertions.assertEquals(acceptedMails + 1, mailer.resultMails().stream().filter(m -> EMAIL.equals(m.to()) && m.result() == ApplicationStatus.ACCEPTED).count());
        mockMvc.perform(get("/api/careers/applications/mine").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(id)).value("ACCEPTED"));

        // 결정 시각은 결과가 바뀔 때만 찍힌다 (메일만 보낸다고 이력서 보관 기간이 다시 시작되지 않는다)
        java.time.LocalDateTime decidedAt = repository.findById(id).orElseThrow().getDecidedAt();
        org.junit.jupiter.api.Assertions.assertNotNull(decidedAt);
    }

    private String mailState(String adminToken, long id, String status) throws Exception {
        String body = mockMvc.perform(get("/api/intranet/careers/applications").param("status", status).param("size", "50")
                        .header("Authorization", "Bearer " + adminToken))
                .andReturn().getResponse().getContentAsString();
        for (tools.jackson.databind.JsonNode row : objectMapper.readTree(body).get("content")) {
            if (row.get("id").asLong() == id) return row.get("resultMailStatus").isNull() ? null : row.get("resultMailStatus").asText();
        }
        throw new AssertionError("지원서가 목록에 없다: " + id);
    }

    @Test
    void 필수_문항을_틀리면_불합격이고_재응시와_같은_채용기간_재지원은_안_되며_시간이_지나면_불합격이다() throws Exception {
        String request = "{\"postingGroup\": \"develop\", \"postingId\": \"backend-engineer\", \"postingTitle\": \"화면이 보낸 제목은 쓰지 않는다\"}";
        String employeeToken = login(employee.getUsername());
        long id = submit(employeeToken, request);
        // 제목은 서버의 공고 사본에서 온다
        assertTrue(repository.findById(id).orElseThrow().getPostingTitle().equals("백엔드 개발자 (Spring Boot)"));

        // 필수 하나를 틀리고 선택은 모두 맞혀도 불합격 (검사는 제출과 함께 이미 시작돼 있다)
        Map<Long, Integer> answers = new HashMap<>(allCorrect("develop"));
        AptitudeQuestion required = questionRepository.findActiveForPosting("develop", "backend-engineer").stream().filter(AptitudeQuestion::isRequired).findFirst().orElseThrow();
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

        // 다른 공고: 30분이 지나도록 제출하지 않으면 시간 초과 불합격 (늦게 온 제출도 채점하지 않는다)
        long second = submit(employeeToken, "{\"postingGroup\": \"operate\", \"postingId\": \"service-operations-manager\", \"postingTitle\": \"x\"}");
        // 풀이 autocommit=false 라 트랜잭션 안에서 바꿔야 실제로 저장된다. 서비스 시계(한국 시간)보다 확실히 과거로
        new TransactionTemplate(transactionManager).executeWithoutResult(s -> jdbcTemplate.update(
                "UPDATE aptitude_attempts SET expires_at = ? WHERE application_id = ?",
                java.sql.Timestamp.valueOf(java.time.LocalDateTime.now(java.time.ZoneId.of("Asia/Seoul")).minusHours(1)), second));
        mockMvc.perform(post("/api/careers/applications/" + second + "/test/submit").header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON).content(answersJson(allCorrect("operate"))))
                .andExpect(jsonPath("$.state").value("FAILED"))
                .andExpect(jsonPath("$.failReason").value("TIME_OVER"));
        // 시간 초과는 제한 시각에 끝난 것으로 적는다 (늦게 처리한 시각을 적으면 "걸린 시간"이 부풀었다)
        java.util.Map<String, Object> times = jdbcTemplate.queryForMap("SELECT expires_at, submitted_at FROM aptitude_attempts WHERE application_id = ?", second);
        org.junit.jupiter.api.Assertions.assertEquals(times.get("expires_at"), times.get("submitted_at"));

        // 없는 공고에는 지원할 수 없다
        mockMvc.perform(multipart("/api/careers/applications").header("Authorization", "Bearer " + employeeToken)
                        .file(requestPart("{\"postingGroup\": \"develop\", \"postingId\": \"no-such-posting\", \"postingTitle\": \"x\"}"))
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", new byte[] {1})))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CareerApplicationService.POSTING_NOT_FOUND_MESSAGE));
    }

    // 마감이 지나도록 검사를 시작하지 않은 지원서를 두 서버(또는 예약 작업과 지원자 화면)가 동시에 정리해도 불합격 메일은 한 번만 간다
    @Test
    void 마감_지난_미응시_지원서를_동시에_정리해도_불합격_메일은_한_번만_간다() throws Exception {
        String employeeToken = login(employee.getUsername());
        long id = submit(employeeToken, "{\"postingGroup\": \"develop\", \"postingId\": \"backend-engineer\", \"postingTitle\": \"x\"}");
        // 제출과 함께 시작된 응시를 지우고 마감을 어제로 당겨 "시작하지 않은 채 마감이 지난" 지원서로 만든다
        new TransactionTemplate(transactionManager).executeWithoutResult(s -> {
            jdbcTemplate.update("DELETE FROM aptitude_attempts WHERE application_id = ?", id);
            jdbcTemplate.update("UPDATE career_applications SET posting_deadline = ? WHERE application_id = ?",
                    java.sql.Date.valueOf(java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).minusDays(1)), id);
        });
        long before = notTakenMails();

        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        java.util.concurrent.CountDownLatch go = new java.util.concurrent.CountDownLatch(1);
        List<java.util.concurrent.Future<Object>> runs = new java.util.ArrayList<>();
        for (int i = 0; i < 2; i++) {
            runs.add(pool.submit(() -> {
                go.await();
                aptitudeTestService.expireOverdue();
                return null;
            }));
        }
        go.countDown();
        for (java.util.concurrent.Future<Object> run : runs) run.get(30, java.util.concurrent.TimeUnit.SECONDS);
        pool.shutdown();

        assertTrue(repository.findById(id).orElseThrow().getStatus() == ApplicationStatus.TEST_FAILED);
        org.junit.jupiter.api.Assertions.assertEquals(1, notTakenMails() - before);
    }

    private long notTakenMails() {
        return mailer.testFailureMails().stream().filter(m -> EMAIL.equals(m.to()) && AptitudeTestService.NOT_TAKEN.equals(m.failReason())).count();
    }

    // 문항 id → 정답 (이 공고 지원자가 받는 문항 전부. 테스트의 지원서는 모두 백엔드 개발자 공고)
    private Map<Long, Integer> allCorrect(String group) {
        return questionRepository.findActiveForPosting(group, "backend-engineer").stream()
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

    // 팀장: 직원 역할에 팀장 역할을 얹고 부서를 준다
    private User createManager(String username, String department) {
        User user = createUser(username, findOrCreateRole("ROLE_EMPLOYEE", "사원"), "01099990000");
        user.changeDepartment(department);
        userRepository.save(user);
        userRoleRepository.save(new UserRole(user, findOrCreateRole("ROLE_MANAGER", "팀장")));
        return user;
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
