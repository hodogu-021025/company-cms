package com.company.cms;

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

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class UserAdminControllerTest {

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
    private PasswordEncoder passwordEncoder;
    @Autowired
    private com.company.cms.domain.user.mail.LoggingVerificationMailer mailer;

    private User employee;
    private User admin;

    @BeforeEach
    void setUp() {
        Role employeeRole = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        Role adminRole = roleRepository.findByRoleName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_ADMIN").description("관리자").build()));

        employee = createUser("useradmin_ctrl_employee", employeeRole);
        admin = createUser("useradmin_ctrl_admin", adminRole);
    }

    @AfterEach
    void tearDown() {
        deleteUser(employee);
        deleteUser(admin);
    }

    // 이메일 인증을 마친 계정만 목록에 인증 표시가 붙는다. 가입은 인증을 거쳐야 하므로 가입한 계정은 인증된 계정이다
    @Test
    void 목록에는_이메일_인증을_마친_계정만_인증으로_표시된다() throws Exception {
        String email = "useradmin_ctrl_signup@example.com";
        mockMvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "useradmin_ctrl_signup", "password": "%s", "fullName": "가입회원",
                                 "phoneNumber": "01000000000", "email": "%s", "emailVerificationToken": "%s"}
                                """.formatted(RAW_PASSWORD, email, EmailVerificationTest.verifiedToken(mockMvc, objectMapper, mailer, email))))
                .andExpect(status().isCreated());
        User signedUp = userRepository.findByUsername("useradmin_ctrl_signup").orElseThrow();
        try {
            String adminToken = login(admin.getUsername());
            mockMvc.perform(get("/api/admin/users").header("Authorization", "Bearer " + adminToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[?(@.username == 'useradmin_ctrl_signup')].emailVerified").value(true))
                    // 인증 없이 만든 계정 (예전 계정·시드 계정과 같다)
                    .andExpect(jsonPath("$[?(@.username == '%s')].emailVerified".formatted(employee.getUsername())).value(false));
        } finally {
            deleteUser(signedUp);
        }
    }

    @Test
    void 관리자도_계정을_직접_만들_수_없고_목록에는_비밀번호가_나오지_않는다() throws Exception {
        String adminToken = login(admin.getUsername());

        // 계정은 회원가입으로만 생긴다. 관리자는 권한을 부여할 뿐이다
        mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "useradmin_ctrl_new", "password": "test1234!", "fullName": "새직원", "email": "useradmin_ctrl_new@example.com", "roleNames": ["ROLE_EMPLOYEE"]}
                                """))
                .andExpect(status().isMethodNotAllowed());
        assertFalse(userRepository.findByUsername("useradmin_ctrl_new").isPresent());

        MvcResult listResult = mockMvc.perform(get("/api/admin/users").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.username == '%s')].roles[0]".formatted(employee.getUsername())).value("ROLE_EMPLOYEE"))
                .andReturn();
        assertFalse(listResult.getResponse().getContentAsString().contains("passwordHash"));
        assertFalse(listResult.getResponse().getContentAsString().contains(RAW_PASSWORD));
    }

    @Test
    void 관리자는_권한_등급을_올리고_내릴_수_있다() throws Exception {
        String adminToken = login(admin.getUsername());

        changeTier(adminToken, employee.getId(), "ADMIN").andExpect(status().isNoContent());
        // 관리자는 관리자 권한만 갖는다 (어디서나 직원으로도 취급된다)
        org.junit.jupiter.api.Assertions.assertTrue(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(employee.getId(), java.util.List.of("ROLE_ADMIN")));
        org.junit.jupiter.api.Assertions.assertFalse(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(employee.getId(), java.util.List.of("ROLE_EMPLOYEE")));

        // 같은 등급으로 다시 바꾸면 400, 없는 등급도 400
        changeTier(adminToken, employee.getId(), "ADMIN").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("이미 관리자 권한입니다."));
        changeTier(adminToken, employee.getId(), "OWNER").andExpect(status().isBadRequest());

        changeTier(adminToken, employee.getId(), "EMPLOYEE").andExpect(status().isNoContent());
        org.junit.jupiter.api.Assertions.assertFalse(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(employee.getId(), java.util.List.of("ROLE_ADMIN")));
    }

    private org.springframework.test.web.servlet.ResultActions changeTier(String token, Long userId, String tier) throws Exception {
        return mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/admin/users/" + userId + "/tier")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"tier\": \"" + tier + "\"}"));
    }

    // 필터는 토큰에 적힌 권한이 아니라 지금 권한을 쓴다. 권한을 빼면 토큰 만료(30분)를 기다리지 않고 다음 요청부터 막힌다
    @Test
    void 권한을_빼면_이미_받은_토큰으로도_바로_막힌다() throws Exception {
        String employeeToken = login(employee.getUsername());
        mockMvc.perform(get("/api/intranet/departments").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk());

        changeTier(login(admin.getUsername()), employee.getId(), "MEMBER").andExpect(status().is2xxSuccessful());
        mockMvc.perform(get("/api/intranet/departments").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void 관리자는_계정을_잠글_수_있고_자기_자신은_잠글_수_없다() throws Exception {
        String adminToken = login(admin.getUsername());
        String employeeToken = login(employee.getUsername());

        mockMvc.perform(post("/api/admin/users/" + employee.getId() + "/lock")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        // 잠긴 뒤에는 올바른 비밀번호로도 로그인할 수 없고, 이미 받은 토큰도 바로 거부된다
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(employee.getUsername(), RAW_PASSWORD))))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isUnauthorized());

        // 자기 자신은 잠글 수 없다
        mockMvc.perform(post("/api/admin/users/" + admin.getId() + "/lock")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 관리자는_계정을_삭제할_수_있고_그_계정의_문의는_남는다() throws Exception {
        String adminToken = login(admin.getUsername());
        String employeeToken = login(employee.getUsername());

        // 삭제될 계정이 남긴 문의
        String json = """
                {"inquirerName": "직원", "email": "employee@example.com", "phone": "010-1234-5678", "subject": "제목", "message": "내용"}
                """;
        MvcResult created = mockMvc.perform(multipart("/api/inquiries")
                        .file(new MockMultipartFile("request", "", MediaType.APPLICATION_JSON_VALUE, json.getBytes(StandardCharsets.UTF_8)))
                        .header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isCreated())
                .andReturn();
        long inquiryId = objectMapper.readTree(created.getResponse().getContentAsString()).get("inquiryId").asLong();

        // 자기 자신은 삭제할 수 없다
        mockMvc.perform(delete("/api/admin/users/" + admin.getId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());

        mockMvc.perform(delete("/api/admin/users/" + employee.getId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        // 삭제된 계정은 로그인할 수 없고 기존 토큰도 거부된다
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(employee.getUsername(), RAW_PASSWORD))))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isUnauthorized());

        // 문의는 남고 작성자 연결만 끊긴다 (관리자에게는 여전히 보인다)
        mockMvc.perform(get("/api/inquiries/" + inquiryId).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.subject").value("제목"));
        mockMvc.perform(delete("/api/inquiries/" + inquiryId).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());
    }

    @Test
    void 관리자는_잠긴_계정을_잠금해제할_수_있다() throws Exception {
        // 잠긴 상태는 엔티티의 lock() 으로 바로 만든다 (로그인 실패로는 계정을 잠그지 않는다 — LoginThrottle).
        User locked = userRepository.findById(employee.getId()).orElseThrow();
        locked.lock();
        userRepository.save(locked);

        // 계정이 잠겨서 올바른 비밀번호로도 로그인 실패
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(employee.getUsername(), RAW_PASSWORD))))
                .andExpect(status().isUnauthorized());

        String adminToken = login(admin.getUsername());
        mockMvc.perform(post("/api/admin/users/" + employee.getId() + "/unlock")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(employee.getUsername(), RAW_PASSWORD))))
                .andExpect(status().isOk());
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
