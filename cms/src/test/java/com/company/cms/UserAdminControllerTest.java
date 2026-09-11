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

    private User employee;
    private User admin;
    private String newUsername;

    @BeforeEach
    void setUp() {
        Role employeeRole = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        Role adminRole = roleRepository.findByRoleName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_ADMIN").description("관리자").build()));

        employee = createUser("useradmin_ctrl_employee", employeeRole);
        admin = createUser("useradmin_ctrl_admin", adminRole);
        newUsername = "useradmin_ctrl_new_" + System.nanoTime();
    }

    @AfterEach
    void tearDown() {
        userRepository.findByUsername(newUsername).ifPresent(this::deleteUser);
        deleteUser(employee);
        deleteUser(admin);
    }

    @Test
    void 관리자가_아니면_사용자를_생성할_수_없다() throws Exception {
        String employeeToken = login(employee.getUsername());

        mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "%s", "password": "test1234!", "fullName": "새직원", "email": "%s@example.com", "department": "총무", "roleNames": ["ROLE_EMPLOYEE"]}
                                """.formatted(newUsername, newUsername)))
                .andExpect(status().isForbidden());
    }

    @Test
    void 관리자는_사용자를_생성할_수_있고_비밀번호_해시는_응답에_노출되지_않는다() throws Exception {
        String adminToken = login(admin.getUsername());

        mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "%s", "password": "test1234!", "fullName": "새직원", "email": "%s@example.com", "department": "총무", "roleNames": ["ROLE_EMPLOYEE"]}
                                """.formatted(newUsername, newUsername)))
                .andExpect(status().isCreated());

        MvcResult listResult = mockMvc.perform(get("/api/admin/users").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.username == '%s')].roles[0]".formatted(newUsername)).value("ROLE_EMPLOYEE"))
                .andReturn();
        assertFalse(listResult.getResponse().getContentAsString().contains("passwordHash"));
        assertFalse(listResult.getResponse().getContentAsString().contains("test1234"));
    }

    @Test
    void 이미_존재하는_아이디로_생성하면_400() throws Exception {
        String adminToken = login(admin.getUsername());

        mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "%s", "password": "test1234!", "fullName": "중복", "email": "duplicate@example.com", "department": "총무", "roleNames": ["ROLE_EMPLOYEE"]}
                                """.formatted(employee.getUsername())))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 권한_없이_생성하면_400() throws Exception {
        String adminToken = login(admin.getUsername());

        mockMvc.perform(post("/api/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username": "%s", "password": "test1234!", "fullName": "새직원", "email": "%s@example.com", "department": "총무", "roleNames": []}
                                """.formatted(newUsername, newUsername)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 관리자는_권한을_부여하고_회수할_수_있다() throws Exception {
        String adminToken = login(admin.getUsername());

        mockMvc.perform(post("/api/admin/users/" + employee.getId() + "/roles")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"roleName": "ROLE_ADMIN"}
                                """))
                .andExpect(status().isNoContent());

        // 이미 부여된 권한을 다시 부여하면 400
        mockMvc.perform(post("/api/admin/users/" + employee.getId() + "/roles")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"roleName": "ROLE_ADMIN"}
                                """))
                .andExpect(status().isBadRequest());

        mockMvc.perform(delete("/api/admin/users/" + employee.getId() + "/roles/ROLE_ADMIN")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());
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
        // 잠긴 상태는 엔티티의 lock() 으로 바로 만든다 (5회 실패 자동 잠금 경로는 AuthFlowTest 가 검증).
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
