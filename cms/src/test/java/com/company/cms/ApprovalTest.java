package com.company.cms;

import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import com.company.cms.domain.user.service.UserSecurityStateService;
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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 전자결재: 기안 → 팀장 → 관리자 결재선, 반려·회수·다시 기안, 참조자, 볼 수 있는 사람, 지출결의서 필수 칸
@SpringBootTest
@AutoConfigureMockMvc
class ApprovalTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final String DEPARTMENT = "결재테스트팀";
    private static final String API = "/api/intranet/approvals";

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
    private UserSecurityStateService userSecurityStateService;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private com.company.cms.domain.department.repository.DepartmentRepository departmentRepository;
    @Autowired
    private com.company.cms.domain.department.service.DepartmentService departmentService;

    private final List<User> users = new ArrayList<>();
    private User drafter;
    private User lead;
    private User admin;
    private User other;
    private User cc;
    private String drafterToken;
    private String leadToken;
    private String adminToken;
    private String otherToken;
    private String ccToken;

    @BeforeEach
    void setUp() throws Exception {
        drafter = createUser("approval_test_drafter", DEPARTMENT, "ROLE_EMPLOYEE");
        lead = createUser("approval_test_lead", DEPARTMENT, "ROLE_EMPLOYEE", "ROLE_MANAGER");
        admin = createUser("approval_test_admin", null, "ROLE_ADMIN");
        other = createUser("approval_test_other", "결재테스트다른팀", "ROLE_EMPLOYEE");
        cc = createUser("approval_test_cc", "결재테스트다른팀", "ROLE_EMPLOYEE");
        drafterToken = login(drafter);
        leadToken = login(lead);
        adminToken = login(admin);
        otherToken = login(other);
        ccToken = login(cc);
    }

    @AfterEach
    void tearDown() {
        for (User user : users) {
            // 결재 문서를 지우면 결재선·참조자·이력·첨부가 함께 지워진다
            sql("DELETE FROM approval_documents WHERE drafter_id = ?", user.getId());
        }
        for (User user : users) {
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream().filter(ur -> ur.getUser().getId().equals(user.getId())).toList());
            userRepository.findById(user.getId()).ifPresent(userRepository::delete);
            userSecurityStateService.evict(user.getId());
        }
    }

    @Test
    void 기안하면_팀장_다음_관리자가_결재하고_최종_승인되면_기안자에게_알린다() throws Exception {
        JsonNode draft = json(create(drafterToken, general("출장 기안", List.of(cc.getId()))).andExpect(status().isCreated()));
        long id = draft.get("id").asLong();
        assertEquals("DRAFT", draft.get("status").asText());
        assertTrue(draft.get("docNo").isNull());
        assertTrue(draft.get("permissions").get("submit").asBoolean());

        JsonNode submitted = json(mockMvc.perform(post(API + "/" + id + "/submit").header("Authorization", bearer(drafterToken))).andExpect(status().isOk()));
        assertEquals("IN_PROGRESS", submitted.get("status").asText());
        assertTrue(submitted.get("docNo").asText().matches("\\d{4}-\\d{4}"));
        assertEquals(2, submitted.get("steps").size());
        assertEquals("TEAM_LEAD", submitted.get("steps").get(0).get("role").asText());
        assertEquals(DEPARTMENT, submitted.get("steps").get(0).get("department").asText());
        assertEquals("ADMIN", submitted.get("steps").get(1).get("role").asText());
        // 상신하면 고칠 수 없고, 결재 전이라 회수는 된다
        assertFalse(submitted.get("permissions").get("edit").asBoolean());
        assertTrue(submitted.get("permissions").get("withdraw").asBoolean());

        // 팀장 차례: 팀장 결재함에 있고 결재 요청 알림이 갔다. 관리자는 아직 결재할 수 없다
        assertTrue(boxIds(leadToken, "PENDING").contains(id));
        assertFalse(boxIds(adminToken, "PENDING").contains(id));
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", bearer(leadToken)))
                .andExpect(jsonPath("$[?(@.type == 'APPROVAL_REQUESTED')].link").value("/intranet/approval/" + id));
        // 참조자에게도 알림이 가고 참조함에 보인다
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", bearer(ccToken)))
                .andExpect(jsonPath("$[?(@.type == 'APPROVAL_CC')].link").value("/intranet/approval/" + id));
        assertTrue(boxIds(ccToken, "CC").contains(id));
        mockMvc.perform(post(API + "/" + id + "/approve").header("Authorization", bearer(adminToken))).andExpect(status().isForbidden());
        // 기안자 본인은 결재하지 않는다
        mockMvc.perform(post(API + "/" + id + "/approve").header("Authorization", bearer(drafterToken))).andExpect(status().isForbidden());

        decide(leadToken, id, "approve", "좋습니다").andExpect(status().isOk())
                .andExpect(jsonPath("$.currentStep").value(2))
                .andExpect(jsonPath("$.steps[0].decision").value("APPROVED"))
                .andExpect(jsonPath("$.steps[0].deciderName").value(lead.getFullName()));
        // 결재가 시작되면 회수할 수 없다
        mockMvc.perform(post(API + "/" + id + "/withdraw").header("Authorization", bearer(drafterToken))).andExpect(status().isBadRequest());
        assertTrue(boxIds(adminToken, "PENDING").contains(id));
        assertFalse(boxIds(leadToken, "PENDING").contains(id));
        assertTrue(boxIds(leadToken, "DONE").contains(id));

        decide(adminToken, id, "approve", null).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.completedAt").isNotEmpty())
                .andExpect(jsonPath("$.history.length()").value(3))
                .andExpect(jsonPath("$.permissions.copy").value(false));
        // 다시 기안은 기안자만
        mockMvc.perform(get(API + "/" + id).header("Authorization", bearer(drafterToken))).andExpect(jsonPath("$.permissions.copy").value(true));
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", bearer(drafterToken)))
                .andExpect(jsonPath("$[?(@.type == 'APPROVAL_APPROVED')].link").value("/intranet/approval/" + id));
        // 끝난 문서는 다시 결재하지 않는다
        decide(adminToken, id, "approve", null).andExpect(status().isBadRequest());
        assertTrue(boxIds(drafterToken, "DRAFTED").contains(id));
    }

    @Test
    void 반려는_사유가_필요하고_반려된_문서는_복사해_다시_기안한다() throws Exception {
        long id = submitNew(general("구매 기안", List.of()));
        decide(leadToken, id, "reject", "  ").andExpect(status().isBadRequest());
        decide(leadToken, id, "reject", "예산 초과").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.steps[0].comment").value("예산 초과"));
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", bearer(drafterToken)))
                .andExpect(jsonPath("$[?(@.type == 'APPROVAL_REJECTED')].body").value(lead.getFullName() + ": 예산 초과"));

        JsonNode copy = json(mockMvc.perform(post(API + "/" + id + "/copy").header("Authorization", bearer(drafterToken))).andExpect(status().isCreated()));
        assertEquals("DRAFT", copy.get("status").asText());
        assertEquals("구매 기안", copy.get("title").asText());
        assertTrue(copy.get("docNo").isNull());
        // 남의 문서는 복사하지 않는다
        mockMvc.perform(post(API + "/" + id + "/copy").header("Authorization", bearer(leadToken))).andExpect(status().isForbidden());
    }

    @Test
    void 결재_전에는_회수해_고친_뒤_같은_번호로_다시_상신한다() throws Exception {
        long id = submitNew(general("회수 기안", List.of()));
        String docNo = json(mockMvc.perform(get(API + "/" + id).header("Authorization", bearer(drafterToken)))).get("docNo").asText();

        mockMvc.perform(post(API + "/" + id + "/withdraw").header("Authorization", bearer(drafterToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("WITHDRAWN"))
                .andExpect(jsonPath("$.steps.length()").value(0));
        assertFalse(boxIds(leadToken, "PENDING").contains(id));
        mockMvc.perform(put(API + "/" + id).header("Authorization", bearer(drafterToken)).contentType(MediaType.APPLICATION_JSON)
                        .content(general("회수 기안 (고침)", List.of())))
                .andExpect(status().isOk());
        mockMvc.perform(post(API + "/" + id + "/submit").header("Authorization", bearer(drafterToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.docNo").value(docNo))
                .andExpect(jsonPath("$.title").value("회수 기안 (고침)"))
                .andExpect(jsonPath("$.steps.length()").value(2));
        // 상신한 적 있는 문서는 지우지 않는다 (임시저장만)
        mockMvc.perform(delete(API + "/" + id).header("Authorization", bearer(drafterToken))).andExpect(status().isBadRequest());
    }

    @Test
    void 지출결의서는_금액_지출일_거래처가_필요하다() throws Exception {
        create(drafterToken, expense(null, "2026-10-01", "문구점")).andExpect(status().isBadRequest());
        create(drafterToken, expense(0L, "2026-10-01", "문구점")).andExpect(status().isBadRequest());
        create(drafterToken, expense(35000L, null, "문구점")).andExpect(status().isBadRequest());
        create(drafterToken, expense(35000L, "2026-10-01", " ")).andExpect(status().isBadRequest());
        create(drafterToken, expense(35000L, "2026-10-01", "문구점")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.form").value("EXPENSE"))
                .andExpect(jsonPath("$.amount").value(35000))
                .andExpect(jsonPath("$.payee").value("문구점"));
        // 기안서에 넣은 금액은 버린다
        create(drafterToken, """
                {"form": "GENERAL", "title": "t", "content": "c", "amount": 100, "payee": "x"}""")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.amount").isEmpty());
    }

    @Test
    void 임시저장은_기안자만_보고_상신한_문서는_결재선_참조자_관리자만_본다() throws Exception {
        long draftId = json(create(drafterToken, general("비공개 초안", List.of()))).get("id").asLong();
        mockMvc.perform(get(API + "/" + draftId).header("Authorization", bearer(adminToken))).andExpect(status().isForbidden());
        mockMvc.perform(get(API + "/" + draftId).header("Authorization", bearer(drafterToken))).andExpect(status().isOk());
        // 남의 임시저장은 고치거나 지울 수 없다
        mockMvc.perform(delete(API + "/" + draftId).header("Authorization", bearer(otherToken))).andExpect(status().isForbidden());

        long id = submitNew(general("공유 문서", List.of(cc.getId())));
        mockMvc.perform(get(API + "/" + id).header("Authorization", bearer(otherToken))).andExpect(status().isForbidden());
        mockMvc.perform(get(API + "/" + id).header("Authorization", bearer(ccToken))).andExpect(status().isOk())
                .andExpect(jsonPath("$.permissions.decide").value(false));
        mockMvc.perform(get(API + "/" + id).header("Authorization", bearer(leadToken))).andExpect(status().isOk())
                .andExpect(jsonPath("$.permissions.decide").value(true));
        mockMvc.perform(get(API + "/" + id).header("Authorization", bearer(adminToken))).andExpect(status().isOk());
        // 참조자는 사용 중인 직원만 (회원 계정은 안 된다)
        User member = createUser("approval_test_member", null, "ROLE_MEMBER");
        create(drafterToken, general("참조 오류", List.of(member.getId()))).andExpect(status().isBadRequest());
        // 임시저장은 지울 수 있다
        mockMvc.perform(delete(API + "/" + draftId).header("Authorization", bearer(drafterToken))).andExpect(status().isNoContent());
    }

    @Test
    void 팀장이_기안하면_관리자만_결재하고_팀장이_없어지면_관리자가_팀장_단계를_대신한다() throws Exception {
        long leadDoc = json(create(leadToken, general("팀장 기안", List.of()))).get("id").asLong();
        mockMvc.perform(post(API + "/" + leadDoc + "/submit").header("Authorization", bearer(leadToken)))
                .andExpect(jsonPath("$.steps.length()").value(1))
                .andExpect(jsonPath("$.steps[0].role").value("ADMIN"));

        long id = submitNew(general("팀장 퇴사 전 기안", List.of()));
        // 상신 뒤 팀장이 잠기면(퇴사) 관리자 결재함에 팀장 단계가 보이고 관리자가 대신 결재한다
        sql("UPDATE users SET status = 'LOCKED' WHERE user_id = ?", lead.getId());
        userSecurityStateService.evict(lead.getId());
        assertTrue(boxIds(adminToken, "PENDING").contains(id));
        decide(adminToken, id, "approve", null).andExpect(status().isOk()).andExpect(jsonPath("$.currentStep").value(2));
        // 같은 관리자가 두 단계를 모두 결재하지 않는다
        decide(adminToken, id, "approve", null).andExpect(status().isForbidden());
        assertFalse(boxIds(adminToken, "PENDING").contains(id));
    }

    @Test
    void 첨부는_고칠_수_있을_때만_올리고_볼_수_있는_사람만_받는다() throws Exception {
        long id = json(create(drafterToken, general("첨부 기안", List.of()))).get("id").asLong();
        MockMultipartFile file = new MockMultipartFile("file", "견적서.pdf", "application/pdf", "%PDF-1.4".getBytes());
        long attachmentId = json(mockMvc.perform(multipart(API + "/" + id + "/attachments").file(file).header("Authorization", bearer(drafterToken)))
                .andExpect(status().isCreated())).get("id").asLong();
        mockMvc.perform(post(API + "/" + id + "/submit").header("Authorization", bearer(drafterToken)))
                .andExpect(jsonPath("$.attachments[0].filename").value("견적서.pdf"));
        // 상신 뒤에는 첨부를 바꿀 수 없다
        mockMvc.perform(multipart(API + "/" + id + "/attachments").file(file).header("Authorization", bearer(drafterToken))).andExpect(status().isBadRequest());
        mockMvc.perform(delete(API + "/attachments/" + attachmentId).header("Authorization", bearer(drafterToken))).andExpect(status().isBadRequest());
        mockMvc.perform(get(API + "/attachments/" + attachmentId + "/download").header("Authorization", bearer(leadToken))).andExpect(status().isOk());
        mockMvc.perform(get(API + "/attachments/" + attachmentId + "/download").header("Authorization", bearer(otherToken))).andExpect(status().isForbidden());
    }

    // 상신 뒤 부서 이름이 바뀌어도 그 부서 팀장의 결재 차례가 유지된다 (아직 결재하지 않은 팀장 단계의 부서가 따라간다)
    @Test
    void 부서_이름이_바뀌어도_팀장_결재_차례가_유지된다() throws Exception {
        com.company.cms.domain.department.entity.Department department = departmentRepository.findByName(DEPARTMENT)
                .orElseGet(() -> departmentRepository.save(new com.company.cms.domain.department.entity.Department(DEPARTMENT)));
        long id = submitNew(general("부서 변경 전 기안", List.of()));
        String renamed = DEPARTMENT + "2";
        try {
            departmentService.rename(department.getId(), renamed, true);
            assertTrue(boxIds(leadToken, "PENDING").contains(id));
            mockMvc.perform(get(API + "/" + id).header("Authorization", bearer(leadToken)))
                    .andExpect(jsonPath("$.steps[0].department").value(renamed))
                    .andExpect(jsonPath("$.permissions.decide").value(true));
            // 진행 중인 문서는 다시 기안(복사)하지 않는다 (회수해서 고친다)
            mockMvc.perform(post(API + "/" + id + "/copy").header("Authorization", bearer(drafterToken))).andExpect(status().isBadRequest());
        } finally {
            departmentService.rename(department.getId(), DEPARTMENT, true);
            departmentRepository.delete(departmentRepository.findByName(DEPARTMENT).orElseThrow());
        }
    }

    // 관리자가 한 명뿐이면 팀장 단계를 대신 결재한 그 관리자의 승인으로 최종 승인까지 끝난다 (예전에는 진행 중에서 멈췄다)
    @Test
    void 관리자가_한_명뿐이면_대신_결재가_최종_승인까지_끝낸다() throws Exception {
        // 이 테스트 동안 다른 관리자는 잠가 둔다 (테스트 DB 의 다른 관리자 계정)
        List<Long> otherAdmins = jdbcTemplate.queryForList("""
                SELECT DISTINCT u.user_id FROM users u JOIN user_roles ur ON ur.user_id = u.user_id JOIN roles r ON r.role_id = ur.role_id
                WHERE r.role_name = 'ROLE_ADMIN' AND u.status = 'ACTIVE' AND u.user_id <> ?""", Long.class, admin.getId());
        otherAdmins.forEach(id -> sql("UPDATE users SET status = 'LOCKED' WHERE user_id = ?", id));
        try {
            long id = submitNew(general("관리자 한 명", List.of()));
            sql("UPDATE users SET status = 'LOCKED' WHERE user_id = ?", lead.getId());
            userSecurityStateService.evict(lead.getId());

            decide(adminToken, id, "approve", null).andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("APPROVED"))
                    .andExpect(jsonPath("$.steps[0].deciderName").value(admin.getFullName()))
                    .andExpect(jsonPath("$.steps[1].deciderName").value(admin.getFullName()))
                    .andExpect(jsonPath("$.history[2].comment").value("결재할 다른 관리자가 없어 대신 결재와 함께 최종 승인"));
        } finally {
            otherAdmins.forEach(id -> sql("UPDATE users SET status = 'ACTIVE' WHERE user_id = ?", id));
        }
    }

    // 상신 뒤 팀장이 잠기면(퇴사) 그 부서의 팀장 단계에서 기다리는 문서를 관리자에게 "대신 결재" 요청으로 알린다
    @Test
    void 팀장이_잠기면_그_부서에서_기다리는_문서를_관리자에게_알린다() throws Exception {
        long id = submitNew(general("팀장 잠김", List.of()));
        mockMvc.perform(post("/api/admin/users/" + lead.getId() + "/lock").header("Authorization", bearer(adminToken)))
                .andExpect(status().isNoContent());

        Integer handed = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM notifications WHERE user_id = ? AND type = 'APPROVAL_REQUESTED' AND title LIKE '%팀장 대신%' AND link = ?",
                Integer.class, admin.getId(), "/intranet/approval/" + id);
        assertEquals(1, handed);
        // 결재 대기 수에도 잡힌다 (알림 카드의 "결재 대기")
        mockMvc.perform(get("/api/intranet/notifications/summary").header("Authorization", bearer(adminToken)))
                .andExpect(jsonPath("$.approvalPending").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));
    }

    @Test
    void 알림_카드_요약에_결재_대기_수가_실리고_직원은_0이다() throws Exception {
        submitNew(general("대기 수", List.of()));
        mockMvc.perform(get("/api/intranet/notifications/summary").header("Authorization", bearer(leadToken)))
                .andExpect(jsonPath("$.approvalPending").value(1));
        mockMvc.perform(get("/api/intranet/notifications/summary").header("Authorization", bearer(otherToken)))
                .andExpect(jsonPath("$.approvalPending").value(0));
    }

    // 참조자 후보에는 부서가 없는 직원(관리자 등)도 들어가고 나는 빠진다. 고객 계정은 들어가지 않는다
    @Test
    void 참조자_후보에_부서_없는_직원도_들어가고_나는_빠진다() throws Exception {
        JsonNode list = json(mockMvc.perform(get(API + "/cc-candidates").header("Authorization", bearer(drafterToken))).andExpect(status().isOk()));
        List<Long> ids = new ArrayList<>();
        list.forEach(n -> ids.add(n.get("id").asLong()));
        assertTrue(ids.contains(admin.getId()));
        assertTrue(ids.contains(cc.getId()));
        assertFalse(ids.contains(drafter.getId()));
    }

    // ── 도우미 ──

    private long submitNew(String body) throws Exception {
        long id = json(create(drafterToken, body).andExpect(status().isCreated())).get("id").asLong();
        mockMvc.perform(post(API + "/" + id + "/submit").header("Authorization", bearer(drafterToken))).andExpect(status().isOk());
        return id;
    }

    private ResultActions create(String token, String body) throws Exception {
        return mockMvc.perform(post(API).header("Authorization", bearer(token)).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions decide(String token, long id, String action, String comment) throws Exception {
        String body = comment == null ? "{}" : objectMapper.writeValueAsString(java.util.Map.of("comment", comment));
        return mockMvc.perform(post(API + "/" + id + "/" + action).header("Authorization", bearer(token))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private List<Long> boxIds(String token, String box) throws Exception {
        JsonNode page = json(mockMvc.perform(get(API).param("box", box).header("Authorization", bearer(token))).andExpect(status().isOk()));
        List<Long> ids = new ArrayList<>();
        page.get("content").forEach(n -> ids.add(n.get("id").asLong()));
        return ids;
    }

    private String general(String title, List<Long> ccIds) throws Exception {
        return objectMapper.writeValueAsString(java.util.Map.of("form", "GENERAL", "title", title, "content", "본문입니다", "ccUserIds", ccIds));
    }

    private String expense(Long amount, String expenseDate, String payee) throws Exception {
        java.util.Map<String, Object> body = new java.util.HashMap<>();
        body.put("form", "EXPENSE");
        body.put("title", "문구 구입");
        body.put("content", "사무용품");
        body.put("amount", amount);
        body.put("expenseDate", expenseDate);
        body.put("payee", payee);
        return objectMapper.writeValueAsString(body);
    }

    private JsonNode json(ResultActions actions) throws Exception {
        return objectMapper.readTree(actions.andReturn().getResponse().getContentAsString());
    }

    private void sql(String statement, Object... args) {
        transactionTemplate.executeWithoutResult(s -> jdbcTemplate.update(statement, args));
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private String login(User user) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(user.getUsername(), RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private User createUser(String username, String department, String... roleNames) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_name")
                .email(username + "@example.com")
                .phoneNumber("01012340000")
                .department(department)
                .build();
        userRepository.save(user);
        for (String roleName : roleNames) {
            Role role = roleRepository.findByRoleName(roleName)
                    .orElseGet(() -> roleRepository.save(Role.builder().roleName(roleName).description(roleName).build()));
            userRoleRepository.save(new UserRole(user, role));
        }
        users.add(user);
        return user;
    }
}
