package com.company.cms;

import com.company.cms.domain.inquiry.repository.InquiryRepository;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class InquiryControllerTest {

    private static final String RAW_PASSWORD = "test1234!";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private com.company.cms.domain.inquiry.mail.LoggingInquiryMailer inquiryMailer;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private InquiryRepository inquiryRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User member;
    private User employee;
    private User admin;
    private final List<Long> createdInquiryIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        member = createUser("inquiry_ctrl_member", findOrCreateRole("ROLE_MEMBER", "회원"));
        employee = createUser("inquiry_ctrl_employee", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
        admin = createUser("inquiry_ctrl_admin", findOrCreateRole("ROLE_ADMIN", "관리자"));
    }

    @AfterEach
    void tearDown() {
        createdInquiryIds.forEach(inquiryRepository::deleteById);
        createdInquiryIds.clear();
        deleteUser(member);
        deleteUser(employee);
        deleteUser(admin);
    }

    @Test
    void 로그인하지_않으면_문의를_등록할_수_없다() throws Exception {
        mockMvc.perform(multipart("/api/inquiries").file(requestPart("고객", "customer@example.com")))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 필수값이_비어있으면_400() throws Exception {
        String token = login(member.getUsername());

        mockMvc.perform(multipart("/api/inquiries")
                        .file(requestPart("", "customer@example.com"))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 이메일_형식이_틀리면_400() throws Exception {
        String token = login(member.getUsername());

        mockMvc.perform(multipart("/api/inquiries")
                        .file(requestPart("고객", "not-an-email"))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 등록한_문의는_PENDING이고_작성자에게는_연락처가_보인다() throws Exception {
        String token = login(member.getUsername());
        Long inquiryId = createInquiry(token);

        mockMvc.perform(get("/api/inquiries/" + inquiryId).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.email").value("customer@example.com"))
                .andExpect(jsonPath("$.isOwner").value(true));
    }

    // 문의는 공개하지 않는다: 비로그인은 401, 다른 회원은 상세·목록 모두 403. 고객은 /mine 으로 자기 문의만 본다
    @Test
    void 문의는_작성자와_직원만_본다() throws Exception {
        String token = login(member.getUsername());
        Long inquiryId = createInquiry(token);

        mockMvc.perform(get("/api/inquiries/" + inquiryId)).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/inquiries")).andExpect(status().isUnauthorized());

        User other = createUser("inquiry_ctrl_other", findOrCreateRole("ROLE_MEMBER", "회원"));
        try {
            String otherToken = login(other.getUsername());
            mockMvc.perform(get("/api/inquiries/" + inquiryId).header("Authorization", "Bearer " + otherToken))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/inquiries").header("Authorization", "Bearer " + otherToken))
                    .andExpect(status().isForbidden());
            mockMvc.perform(get("/api/inquiries").header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
        } finally {
            deleteUser(other);
        }
    }

    @Test
    void 첨부는_5개까지이고_하나라도_잘못되면_파일을_남기지_않는다() throws Exception {
        String token = login(member.getUsername());
        long filesBefore = uploadedFileCount();

        var tooMany = multipart("/api/inquiries").file(requestPart("고객", "customer@example.com"));
        for (int i = 0; i < 6; i++) tooMany.file(new MockMultipartFile("files", "자료" + i + ".pdf", "application/pdf", new byte[] {1}));
        mockMvc.perform(tooMany.header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("첨부파일은 5개까지 올릴 수 있습니다."));

        // 두 번째 파일의 확장자가 허용되지 않으면 첫 번째 파일도 저장소에 올리지 않는다
        mockMvc.perform(multipart("/api/inquiries").file(requestPart("고객", "customer@example.com"))
                        .file(new MockMultipartFile("files", "자료.pdf", "application/pdf", new byte[] {1}))
                        .file(new MockMultipartFile("files", "실행.exe", "application/octet-stream", new byte[] {1}))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
        assertEquals(filesBefore, uploadedFileCount());
    }

    @Test
    void 입력이_너무_길면_400() throws Exception {
        String token = login(member.getUsername());
        String json = """
                {"inquirerName": "%s", "email": "customer@example.com", "phone": "010-1234-5678", "subject": "제목", "message": "내용"}
                """.formatted("가".repeat(51));
        mockMvc.perform(multipart("/api/inquiries")
                        .file(new MockMultipartFile("request", "", MediaType.APPLICATION_JSON_VALUE, json.getBytes(StandardCharsets.UTF_8)))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("이름은 50자까지 적을 수 있습니다.")));
        Long inquiryId = createInquiry(token);
        mockMvc.perform(post("/api/inquiries/" + inquiryId + "/answers")
                        .header("Authorization", "Bearer " + login(employee.getUsername()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("answerContent", "가".repeat(5001)))))
                .andExpect(status().isBadRequest());
    }

    // 한 계정이 한 시간에 등록할 수 있는 수를 넘으면 429 (테스트 설정은 15건)
    @Test
    void 한_계정이_너무_자주_문의하면_막는다() throws Exception {
        String token = login(member.getUsername());
        for (int i = 0; i < 15; i++) createInquiry(token);
        mockMvc.perform(multipart("/api/inquiries").file(requestPart("고객", "customer@example.com"))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.message").value(com.company.cms.domain.inquiry.service.InquiryService.TOO_MANY_MESSAGE));
    }

    // 문의를 지우면 첨부 파일도 저장소에서 지운다 (삭제가 저장된 뒤에)
    @Test
    void 문의를_지우면_첨부_파일도_지운다() throws Exception {
        String token = login(member.getUsername());
        long filesBefore = uploadedFileCount();
        MvcResult created = mockMvc.perform(multipart("/api/inquiries").file(requestPart("고객", "customer@example.com"))
                        .file(new MockMultipartFile("files", "자료.pdf", "application/pdf", new byte[] {1, 2, 3}))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("inquiryId").asLong();
        assertEquals(filesBefore + 1, uploadedFileCount());
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/inquiries/" + id)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
        assertEquals(filesBefore, uploadedFileCount());
    }

    private static long uploadedFileCount() throws java.io.IOException {
        java.nio.file.Path dir = java.nio.file.Path.of("./build/test-uploads");
        if (!java.nio.file.Files.exists(dir)) return 0;
        try (var files = java.nio.file.Files.walk(dir)) {
            return files.filter(java.nio.file.Files::isRegularFile).count();
        }
    }

    @Test
    void 직원에게는_문의자_연락처가_가려지고_관리자에게만_보인다() throws Exception {
        Long inquiryId = createInquiry(login(member.getUsername()));

        // 직원: 문의는 읽되 개인정보는 "비공개"
        mockMvc.perform(get("/api/inquiries/" + inquiryId).header("Authorization", "Bearer " + login(employee.getUsername())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.inquirerName").value("비공개"))
                .andExpect(jsonPath("$.email").value("비공개"));

        // 관리자: 그대로 보인다
        mockMvc.perform(get("/api/inquiries/" + inquiryId).header("Authorization", "Bearer " + login(admin.getUsername())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("customer@example.com"));

        // 목록에서도 같은 규칙
        mockMvc.perform(get("/api/inquiries").header("Authorization", "Bearer " + login(employee.getUsername())))
                .andExpect(jsonPath("$.content[?(@.id == %d)].inquirerName".formatted(inquiryId)).value(org.hamcrest.Matchers.hasItem("비공개")));
    }

    @Test
    void 답변_등록하면_완료처리되고_응답에_비밀번호_해시가_노출되지_않는다() throws Exception {
        Long inquiryId = createInquiry(login(member.getUsername()));
        String employeeToken = login(employee.getUsername());

        mockMvc.perform(post("/api/inquiries/" + inquiryId + "/answers")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"answerContent": "답변 내용입니다."}
                                """))
                .andExpect(status().isNoContent());

        MvcResult result = mockMvc.perform(get("/api/inquiries/" + inquiryId)
                        .header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.answers[0].authorName").value(employee.getFullName()))
                .andReturn();
        assertFalse(result.getResponse().getContentAsString().contains("passwordHash"));
        // 고객에게 답변 등록 안내 메일이 간다 (답변 내용은 싣지 않는다)
        assertTrue(inquiryMailer.answeredMails().stream().anyMatch(m -> m.inquiryId().equals(inquiryId) && m.to().equals("customer@example.com")));
    }

    @Test
    void 회원은_직원이_아니므로_답변할_수_없다() throws Exception {
        String memberToken = login(member.getUsername());
        Long inquiryId = createInquiry(memberToken);

        mockMvc.perform(post("/api/inquiries/" + inquiryId + "/answers")
                        .header("Authorization", "Bearer " + memberToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"answerContent": "내가 내 문의에 답변"}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void 완료된_문의는_작성자도_수정할_수_없다() throws Exception {
        String memberToken = login(member.getUsername());
        Long inquiryId = createInquiry(memberToken);

        mockMvc.perform(post("/api/inquiries/" + inquiryId + "/answers")
                        .header("Authorization", "Bearer " + login(employee.getUsername()))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"answerContent": "답변 내용입니다."}
                                """))
                .andExpect(status().isNoContent());

        mockMvc.perform(put("/api/inquiries/" + inquiryId)
                        .header("Authorization", "Bearer " + memberToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inquirerName": "고객", "email": "customer@example.com", "phone": "010-1234-5678", "subject": "수정된 제목", "message": "수정된 내용"}
                                """))
                .andExpect(status().isForbidden());
    }

    @Test
    void 답변한_직원이_담당자가_되어_내_담당_목록에_보인다() throws Exception {
        Long inquiryId = createInquiry(login(member.getUsername()));
        String employeeToken = login(employee.getUsername());

        mockMvc.perform(post("/api/inquiries/" + inquiryId + "/answers")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"answerContent": "답변 내용입니다."}
                                """))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/inquiries/my").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(inquiryId)).exists());
    }

    @Test
    void 문의_목록은_최신순으로_한_페이지에_10건씩_내려준다() throws Exception {
        String memberToken = login(member.getUsername());
        Long newestId = null;
        for (int i = 0; i < 12; i++) {
            newestId = createInquiry(memberToken);
        }

        // 다른 테스트가 남긴 문의가 함께 셀 수 있으므로 절대 건수 대신 "페이지 크기·페이지 수·정렬" 규칙만 확인한다.
        String employeeToken = login(employee.getUsername());
        MvcResult first = mockMvc.perform(get("/api/inquiries").param("page", "0").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(10))
                .andExpect(jsonPath("$.content.length()").value(10))
                .andExpect(jsonPath("$.content[0].id").value(newestId))
                .andReturn();
        var body = objectMapper.readTree(first.getResponse().getContentAsString());
        long total = body.get("totalElements").asLong();
        int totalPages = body.get("totalPages").asInt();
        assertTrue(total >= 12);
        assertEquals((int) Math.ceil(total / 10.0), totalPages);

        // 마지막 페이지에는 나머지 건수만 온다
        int lastPage = totalPages - 1;
        int expectedOnLast = (int) (total - 10L * lastPage);
        mockMvc.perform(get("/api/inquiries").param("page", String.valueOf(lastPage)).header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(expectedOnLast));

        // size 는 상한(50)을 넘길 수 없다
        mockMvc.perform(get("/api/inquiries").param("size", "500").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(50));
    }

    @Test
    void 문의_연락처는_하이픈이_들어간_표준_형식으로_저장된다() throws Exception {
        String memberToken = login(member.getUsername());
        String json = """
                {"inquirerName": "고객", "email": "customer@example.com", "phone": "010 1234 5678", "subject": "제목", "message": "내용"}
                """;
        MvcResult created = mockMvc.perform(multipart("/api/inquiries")
                        .file(new MockMultipartFile("request", "", MediaType.APPLICATION_JSON_VALUE, json.getBytes(StandardCharsets.UTF_8)))
                        .header("Authorization", "Bearer " + memberToken))
                .andExpect(status().isCreated())
                .andReturn();
        Long id = ((Number) objectMapper.readTree(created.getResponse().getContentAsString()).get("inquiryId").numberValue()).longValue();
        createdInquiryIds.add(id);

        mockMvc.perform(get("/api/inquiries/" + id).header("Authorization", "Bearer " + memberToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phone").value("010-1234-5678"));
    }

    private MockMultipartFile requestPart(String inquirerName, String email) {
        String json = """
                {"inquirerName": "%s", "email": "%s", "phone": "010-1234-5678", "subject": "제목", "message": "내용"}
                """.formatted(inquirerName, email);
        return new MockMultipartFile("request", "", MediaType.APPLICATION_JSON_VALUE,
                json.getBytes(StandardCharsets.UTF_8));
    }

    private Long createInquiry(String token) throws Exception {
        MvcResult result = mockMvc.perform(multipart("/api/inquiries")
                        .file(requestPart("고객", "customer@example.com"))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andReturn();
        Long id = ((Number) objectMapper.readTree(result.getResponse().getContentAsString())
                .get("inquiryId").numberValue()).longValue();
        createdInquiryIds.add(id);
        return id;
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
                .orElseGet(() -> roleRepository.save(
                        Role.builder().roleName(roleName).description(description).build()));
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
