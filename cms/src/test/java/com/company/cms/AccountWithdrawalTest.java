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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 마이페이지의 계정 탈퇴 (DELETE /api/users/me)
@SpringBootTest
@AutoConfigureMockMvc
class AccountWithdrawalTest {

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

    private User member;
    private User employee;
    private User admin;

    @BeforeEach
    void setUp() {
        member = createUser("withdraw_member", findOrCreateRole("ROLE_MEMBER", "회원"));
        employee = createUser("withdraw_employee", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
        admin = createUser("withdraw_admin", findOrCreateRole("ROLE_ADMIN", "관리자"));
    }

    @AfterEach
    void tearDown() {
        deleteUser(member);
        deleteUser(employee);
        deleteUser(admin);
    }

    @Test
    void 회원은_비밀번호를_맞게_넣어야_탈퇴되고_탈퇴하면_로그인할_수_없다() throws Exception {
        String token = login(member.getUsername());

        mockMvc.perform(delete("/api/users/me").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\": \"wrong-password\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("비밀번호가 일치하지 않습니다."));
        assertTrue(userRepository.findByUsername(member.getUsername()).isPresent());

        // 맞으면 삭제되고 리프레시 쿠키도 지운다
        mockMvc.perform(delete("/api/users/me").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\": \"" + RAW_PASSWORD + "\"}"))
                .andExpect(status().isNoContent())
                .andExpect(header().string("Set-Cookie", org.hamcrest.Matchers.containsString("refreshToken=;")));
        assertTrue(userRepository.findByUsername(member.getUsername()).isEmpty());
        mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(member.getUsername(), RAW_PASSWORD))))
                .andExpect(status().isUnauthorized());
        // 지워진 계정의 토큰은 더 이상 통하지 않는다
        mockMvc.perform(delete("/api/users/me").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"password\": \"" + RAW_PASSWORD + "\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 직원과_관리자_계정은_스스로_탈퇴할_수_없다() throws Exception {
        for (User user : new User[] {employee, admin}) {
            mockMvc.perform(delete("/api/users/me").header("Authorization", "Bearer " + login(user.getUsername()))
                            .contentType(MediaType.APPLICATION_JSON).content("{\"password\": \"" + RAW_PASSWORD + "\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value("직원·관리자 계정은 스스로 탈퇴할 수 없습니다. 관리자에게 요청해주세요."));
            assertTrue(userRepository.findByUsername(user.getUsername()).isPresent());
        }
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

    private User createUser(String username, Role role) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_fullname")
                .email(username + "@example.com")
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
