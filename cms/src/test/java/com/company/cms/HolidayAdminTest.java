package com.company.cms;

import com.company.cms.domain.holiday.HolidayEntryRepository;
import com.company.cms.domain.holiday.HolidayService;
import com.company.cms.domain.holiday.Holidays;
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

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 공휴일 관리: 공휴일은 DB 에 있고, 관리자가 더하고 빼면 근무일 계산과 달력에 바로 반영된다
@SpringBootTest
@AutoConfigureMockMvc
class HolidayAdminTest {

    private static final String RAW_PASSWORD = "test1234!";
    // 테스트가 넣고 지우는 날 (2029년이라 기존 공휴일과 겹치지 않는다)
    private static final LocalDate COMPANY_DAY = LocalDate.of(2029, 4, 10);

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private HolidayEntryRepository repository;
    @Autowired
    private HolidayService service;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User admin;
    private User employee;

    @BeforeEach
    void setUp() {
        admin = createUser("holiday_admin", findOrCreateRole("ROLE_ADMIN", "관리자"));
        employee = createUser("holiday_employee", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
    }

    @AfterEach
    void tearDown() {
        repository.findById(COMPANY_DAY).ifPresent(repository::delete);
        service.reload();
        deleteUser(admin);
        deleteUser(employee);
    }

    @Test
    void 관리자가_공휴일을_넣고_빼면_근무일_계산과_달력에_바로_반영된다() throws Exception {
        String adminToken = login(admin.getUsername());
        String employeeToken = login(employee.getUsername());

        // 옮겨 온 2026년 공휴일이 DB 에 있다. 인증키가 없는 환경이라 가져오기는 꺼져 있다
        mockMvc.perform(get("/api/admin/holidays").param("year", "2026").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.apiConfigured").value(false))
                .andExpect(jsonPath("$.holidays[?(@.date == '2026-09-25')].name").value("추석"));
        // 직원은 관리할 수 없다
        mockMvc.perform(get("/api/admin/holidays").param("year", "2026").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isForbidden());

        // 넣으면: 서버 안의 표와 직원 달력(공휴일 조회)에 바로 나온다
        assertFalse(Holidays.isHoliday(COMPANY_DAY));
        mockMvc.perform(put("/api/admin/holidays/" + COMPANY_DAY).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"창립기념일\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("MANUAL"));
        assertTrue(Holidays.isHoliday(COMPANY_DAY));
        mockMvc.perform(get("/api/intranet/holidays").param("from", "2029-04-01").param("to", "2029-04-30").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$[0].name").value("창립기념일"));
        // 같은 날에 다시 넣으면 이름만 바뀐다. 이름이 비면 400
        mockMvc.perform(put("/api/admin/holidays/" + COMPANY_DAY).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"회사 창립기념일\"}"))
                .andExpect(jsonPath("$.name").value("회사 창립기념일"));
        assertEquals("회사 창립기념일", Holidays.nameOf(COMPANY_DAY));
        mockMvc.perform(put("/api/admin/holidays/" + COMPANY_DAY).header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"name\":\" \"}"))
                .andExpect(status().isBadRequest());

        // 인증키가 없으면 가져오기는 400
        mockMvc.perform(post("/api/admin/holidays/import").param("year", "2029").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest());

        // 빼면 다시 근무일이다
        mockMvc.perform(delete("/api/admin/holidays/" + COMPANY_DAY).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());
        assertFalse(Holidays.isHoliday(COMPANY_DAY));
        mockMvc.perform(delete("/api/admin/holidays/" + COMPANY_DAY).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNotFound());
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
