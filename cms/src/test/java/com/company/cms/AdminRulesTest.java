package com.company.cms;

import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.repository.AttendanceRecordRepository;
import com.company.cms.domain.holiday.Holidays;
import com.company.cms.domain.messenger.service.MessengerService;
import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.repository.CategoryRepository;
import com.company.cms.domain.post.service.CategoryService;
import com.company.cms.domain.post.service.PostService;
import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import com.company.cms.domain.user.service.UserService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.cache.CacheManager;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 관리자 화면 규칙: 기록이 있는 계정은 삭제 대신 잠금, 관리 기록, 자기 관리자 권한, 직원·팀장 권한, 알림 봇, 핵심 게시판, 공휴일 연도
@SpringBootTest
@AutoConfigureMockMvc
class AdminRulesTest {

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
    private AttendanceRecordRepository attendanceRepository;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private CacheManager cacheManager;

    private User admin;
    private User employee;
    private final List<User> extraUsers = new ArrayList<>();
    private Category createdNotice;

    @BeforeEach
    void setUp() {
        admin = createUser("admin_rules_admin", role("ROLE_ADMIN", "관리자"));
        employee = createUser("admin_rules_employee", role("ROLE_EMPLOYEE", "사원"));
    }

    @AfterEach
    void tearDown() {
        for (User user : List.of(admin, employee)) {
            sql("DELETE FROM admin_audit_logs WHERE actor_id = ?", user.getId());
        }
        attendanceRepository.deleteAll(attendanceRepository.findAllByUserId(employee.getId()));
        extraUsers.forEach(this::deleteUser);
        deleteUser(admin);
        deleteUser(employee);
        if (createdNotice != null) {
            categoryRepository.findById(createdNotice.getId()).ifPresent(categoryRepository::delete);
            var cache = cacheManager.getCache("categoryIds");
            if (cache != null) cache.clear();
        }
    }

    // 계정을 지우면 DB 가 근태·휴가·정정·댓글을 함께 지운다. 그런 기록이 있는 계정은 지우지 않고 잠근다 (퇴사 처리 = 잠금)
    @Test
    void 근태_기록이_있는_계정은_삭제할_수_없고_기록이_없으면_삭제된다() throws Exception {
        String adminToken = login(admin.getUsername());
        attendanceRepository.save(new AttendanceRecord(employee, LocalDate.of(2026, 9, 16), LocalDate.of(2026, 9, 16).atTime(9, 0), false));
        mockMvc.perform(delete("/api/admin/users/" + employee.getId()).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(UserService.HAS_RECORDS_MESSAGE));
        mockMvc.perform(post("/api/admin/users/" + employee.getId() + "/lock").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        User clean = createUser("admin_rules_clean", role("ROLE_MEMBER", "회원"));
        mockMvc.perform(delete("/api/admin/users/" + clean.getId()).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());
        assertFalse(userRepository.findById(clean.getId()).isPresent());
    }

    // 계정 관리에서 한 일은 누가·무엇을·누구에게 했는지 관리 기록에 남고, 최신이 먼저 보인다
    @Test
    void 관리_작업은_관리_기록에_남는다() throws Exception {
        String adminToken = login(admin.getUsername());
        mockMvc.perform(post("/api/admin/users/" + employee.getId() + "/lock").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());
        mockMvc.perform(post("/api/admin/users/" + employee.getId() + "/unlock").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        String employeeLabel = employee.getFullName() + "(" + employee.getUsername() + ")";
        mockMvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].action").value("계정 잠금 해제"))
                .andExpect(jsonPath("$.content[0].target").value(employeeLabel))
                .andExpect(jsonPath("$.content[0].actorName").value(admin.getFullName() + "(" + admin.getUsername() + ")"))
                .andExpect(jsonPath("$.content[1].action").value("계정 잠금"));
        // 관리자만 본다
        mockMvc.perform(get("/api/admin/audit-logs").header("Authorization", "Bearer " + login(employee.getUsername())))
                .andExpect(status().isForbidden());
    }

    // 화면만 막던 자기 관리자 권한 회수를 서버도 막는다 (관리자가 아무도 남지 않는 일을 막는다)
    @Test
    void 자기_관리자_권한은_회수할_수_없다() throws Exception {
        changeTier(login(admin.getUsername()), admin.getId(), "EMPLOYEE")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(UserService.SELF_ADMIN_REVOKE_MESSAGE));
        assertTrue(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(admin.getId(), List.of("ROLE_ADMIN")));
    }

    // 권한은 회원 < 직원 < 팀장 < 관리자 등급 하나로 고른다. 팀장은 직원 권한을 함께 갖고, 회원으로 내리면 직원 계열 권한이 모두 빠지고 부서도 비운다
    @Test
    void 등급을_고르면_그_등급의_권한만_남고_관리_기록에_바뀐_등급이_남는다() throws Exception {
        String adminToken = login(admin.getUsername());
        role("ROLE_MANAGER", "팀장");
        User member = createUser("admin_rules_member", role("ROLE_MEMBER", "회원"));

        // 회원에서 바로 팀장으로 (예전에는 직원 부여 → 팀장 부여 두 번이었다)
        changeTier(adminToken, member.getId(), "MANAGER").andExpect(status().isNoContent());
        assertTrue(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(member.getId(), List.of("ROLE_EMPLOYEE")));
        assertTrue(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(member.getId(), List.of("ROLE_MANAGER")));
        assertTrue(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(member.getId(), List.of("ROLE_MEMBER")));
        String detail = jdbcTemplate.queryForObject(
                "SELECT detail FROM admin_audit_logs WHERE actor_id = ? AND action = '권한 변경' ORDER BY created_at DESC LIMIT 1", String.class, admin.getId());
        org.junit.jupiter.api.Assertions.assertEquals("회원 → 팀장", detail);

        // 팀장에서 직원으로: 팀장 권한만 빠진다
        changeTier(adminToken, member.getId(), "EMPLOYEE").andExpect(status().isNoContent());
        assertFalse(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(member.getId(), List.of("ROLE_MANAGER")));
        assertTrue(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(member.getId(), List.of("ROLE_EMPLOYEE")));

        // 회원으로: 직원 계열 권한이 모두 빠지고 부서도 비운다
        sql("UPDATE users SET department = '테스트부서' WHERE user_id = ?", member.getId());
        changeTier(adminToken, member.getId(), "MEMBER").andExpect(status().isNoContent());
        assertFalse(userRoleRepository.existsByUser_IdAndRole_RoleNameIn(member.getId(), List.of("ROLE_EMPLOYEE", "ROLE_MANAGER", "ROLE_ADMIN")));
        org.junit.jupiter.api.Assertions.assertNull(userRepository.findById(member.getId()).orElseThrow().getDepartment());
    }

    private org.springframework.test.web.servlet.ResultActions changeTier(String token, Long userId, String tier) throws Exception {
        return mockMvc.perform(put("/api/admin/users/" + userId + "/tier").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"tier\": \"" + tier + "\"}"));
    }

    @Test
    void 알림_봇_계정은_관리할_수_없다() throws Exception {
        User bot = userRepository.findByUsername(MessengerService.BOT_USERNAME).orElseThrow();
        mockMvc.perform(post("/api/admin/users/" + bot.getId() + "/lock").header("Authorization", "Bearer " + login(admin.getUsername())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(UserService.BOT_MANAGED_MESSAGE));
    }

    // 공지사항·사내게시판은 화면과 서버가 주소로 찾는다. 주소를 바꾸거나 끌 수 없다
    @Test
    void 핵심_게시판은_주소를_바꾸거나_비활성화할_수_없다() throws Exception {
        Category notice = categoryRepository.findBySlug(PostService.NOTICE_CATEGORY_SLUG).orElseGet(() -> {
            createdNotice = categoryRepository.save(Category.builder().name("공지사항").slug(PostService.NOTICE_CATEGORY_SLUG)
                    .accessLevel(CategoryAccessLevel.EMPLOYEE).sortOrder(1).build());
            return createdNotice;
        });
        String adminToken = login(admin.getUsername());
        mockMvc.perform(post("/api/admin/categories/" + notice.getId() + "/deactivate").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CategoryService.PROTECTED_MESSAGE));
        mockMvc.perform(put("/api/admin/categories/" + notice.getId()).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\": \"공지사항\", \"slug\": \"notice-2\", \"accessLevel\": \"EMPLOYEE\", \"sortOrder\": 1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(CategoryService.PROTECTED_MESSAGE));
    }

    // 연도는 2000~2100. 저장한 공휴일은 저장이 끝난 뒤 서버의 공휴일 표에 바로 반영된다
    @Test
    void 공휴일_연도는_범위_안에서만_다루고_저장하면_바로_반영된다() throws Exception {
        String adminToken = login(admin.getUsername());
        mockMvc.perform(get("/api/admin/holidays").param("year", "1999").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());
        LocalDate day = LocalDate.of(2099, 4, 15);
        try {
            mockMvc.perform(put("/api/admin/holidays/" + day).header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"name\": \"창립기념일\"}"))
                    .andExpect(status().isOk());
            assertTrue(Holidays.isHoliday(day));
        } finally {
            mockMvc.perform(delete("/api/admin/holidays/" + day).header("Authorization", "Bearer " + adminToken));
        }
        assertFalse(Holidays.isHoliday(day));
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
        if (!username.equals("admin_rules_admin") && !username.equals("admin_rules_employee")) extraUsers.add(user);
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
