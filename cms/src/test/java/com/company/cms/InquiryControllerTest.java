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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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

    private User employee;
    private User admin;
    private final List<Long> createdInquiryIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        Role employeeRole = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        Role adminRole = roleRepository.findByRoleName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_ADMIN").description("관리자").build()));

        employee = createUser("inquiry_ctrl_employee", employeeRole);
        admin = createUser("inquiry_ctrl_admin", adminRole);
    }

    @AfterEach
    void tearDown() {
        createdInquiryIds.forEach(inquiryRepository::deleteById);
        createdInquiryIds.clear();
        deleteUser(employee);
        deleteUser(admin);
    }

    @Test
    void 필수값이_비어있으면_400() throws Exception {
        mockMvc.perform(post("/api/inquiries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inquirerName": "", "email": "customer@example.com", "phone": "010-1234-5678", "subject": "제목", "message": "내용"}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 이메일_형식이_틀리면_400() throws Exception {
        mockMvc.perform(post("/api/inquiries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inquirerName": "고객", "email": "not-an-email", "phone": "010-1234-5678", "subject": "제목", "message": "내용"}
                                """))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 비회원도_문의를_등록할_수_있고_직원_없이는_상세조회가_안된다() throws Exception {
        MvcResult createResult = mockMvc.perform(post("/api/inquiries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inquirerName": "고객", "email": "customer@example.com", "phone": "010-1234-5678", "subject": "제목", "message": "내용"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        Long inquiryId = ((Number) objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("inquiryId").numberValue()).longValue();
        createdInquiryIds.add(inquiryId);

        mockMvc.perform(get("/api/inquiries/" + inquiryId))
                .andExpect(status().isUnauthorized());

        String employeeToken = login(employee.getUsername());
        mockMvc.perform(get("/api/inquiries/" + inquiryId).header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"));
    }

    @Test
    void 관리자만_문의를_배정할_수_있다() throws Exception {
        Long inquiryId = createInquiry();
        String employeeToken = login(employee.getUsername());
        String adminToken = login(admin.getUsername());

        mockMvc.perform(post("/api/admin/inquiries/" + inquiryId + "/assign")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"employeeId": %d}
                                """.formatted(employee.getId())))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/inquiries/" + inquiryId + "/assign")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"employeeId": %d}
                                """.formatted(employee.getId())))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/inquiries/" + inquiryId).header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.assignedUserName").value(employee.getFullName()));
    }

    @Test
    void 답변_등록하면_완료처리되고_응답에_비밀번호_해시가_노출되지_않는다() throws Exception {
        Long inquiryId = createInquiry();
        String employeeToken = login(employee.getUsername());

        mockMvc.perform(post("/api/inquiries/" + inquiryId + "/answers")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"answerContent": "답변 내용입니다."}
                                """))
                .andExpect(status().isNoContent());

        MvcResult result = mockMvc.perform(get("/api/inquiries/" + inquiryId).header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.answers[0].authorName").value(employee.getFullName()))
                .andReturn();
        assertFalse(result.getResponse().getContentAsString().contains("passwordHash"));
    }

    @Test
    void 내_담당_문의_목록을_조회할_수_있다() throws Exception {
        Long inquiryId = createInquiry();
        String adminToken = login(admin.getUsername());
        String employeeToken = login(employee.getUsername());

        mockMvc.perform(post("/api/admin/inquiries/" + inquiryId + "/assign")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"employeeId": %d}
                                """.formatted(employee.getId())));

        mockMvc.perform(get("/api/inquiries/my").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(inquiryId)).exists());
    }

    private Long createInquiry() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/inquiries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"inquirerName": "고객", "email": "customer@example.com", "phone": "010-1234-5678", "subject": "제목", "message": "내용"}
                                """))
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
