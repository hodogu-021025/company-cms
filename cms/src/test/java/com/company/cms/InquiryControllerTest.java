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

    @Test
    void 비로그인_조회에는_문의자_연락처가_가려진다() throws Exception {
        String token = login(member.getUsername());
        Long inquiryId = createInquiry(token);

        mockMvc.perform(get("/api/inquiries/" + inquiryId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("비공개"))
                .andExpect(jsonPath("$.isOwner").value(false));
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
        MvcResult first = mockMvc.perform(get("/api/inquiries").param("page", "0"))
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
        mockMvc.perform(get("/api/inquiries").param("page", String.valueOf(lastPage)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(expectedOnLast));

        // size 는 상한(50)을 넘길 수 없다
        mockMvc.perform(get("/api/inquiries").param("size", "500"))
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
