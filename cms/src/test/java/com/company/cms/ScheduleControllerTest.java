package com.company.cms;

import com.company.cms.domain.schedule.repository.ScheduleRepository;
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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class ScheduleControllerTest {

    private static final String RAW_PASSWORD = "test1234!";
    // 다른 테스트·데이터와 겹치지 않는 먼 미래의 날짜
    private static final String DATE = "2099-03-10";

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
    private ScheduleRepository scheduleRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User member;
    private User employeeA;
    private User employeeB;
    private User admin;

    @BeforeEach
    void setUp() {
        member = createUser("schedule_member", findOrCreateRole("ROLE_MEMBER", "회원"));
        employeeA = createUser("schedule_employee_a", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
        employeeB = createUser("schedule_employee_b", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
        admin = createUser("schedule_admin", findOrCreateRole("ROLE_ADMIN", "관리자"));
    }

    @AfterEach
    void tearDown() {
        // 계정을 지우면 일정은 FK ON DELETE CASCADE 로 함께 지워진다
        deleteUser(member);
        deleteUser(employeeA);
        deleteUser(employeeB);
        deleteUser(admin);
    }

    @Test
    void 일반_회원은_인트라넷_일정에_접근할_수_없다() throws Exception {
        String memberToken = login(member.getUsername());
        mockMvc.perform(get("/api/intranet/schedules").param("from", DATE).param("to", DATE)
                        .header("Authorization", "Bearer " + memberToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void 직원은_일정을_등록하고_기간으로_조회하며_시간이_잘못되면_거부된다() throws Exception {
        String token = login(employeeA.getUsername());

        mockMvc.perform(post("/api/intranet/schedules")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(DATE, 9, 11, "TEAM", "주간 회의")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.startHour").value(9))
                .andExpect(jsonPath("$.endHour").value(11))
                .andExpect(jsonPath("$.editable").value(true));

        // 종료가 시작보다 앞서면 400
        mockMvc.perform(post("/api/intranet/schedules")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(DATE, 14, 13, "TEAM", "잘못된 일정")))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/intranet/schedules").param("from", DATE).param("to", DATE)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.title == '주간 회의')]").exists());
    }

    @Test
    void 개인_일정은_본인만_보이고_팀_일정은_남이_고칠_수_없다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());
        String adminToken = login(admin.getUsername());

        long personalId = create(tokenA, body(DATE, 8, 9, "PERSONAL", "치과 예약"));
        long teamId = create(tokenA, body(DATE, 13, 15, "TEAM", "고객 미팅"));

        // B 에게는 팀 일정만 보이고 개인 일정은 안 보인다
        mockMvc.perform(get("/api/intranet/schedules").param("from", DATE).param("to", DATE)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(teamId)).exists())
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(personalId)).doesNotExist())
                .andExpect(jsonPath("$[?(@.id == %d)].editable".formatted(teamId)).value(false));

        // B 는 A 의 팀 일정을 고칠 수 없고(403), A 의 개인 일정은 존재도 알 수 없다(404)
        mockMvc.perform(put("/api/intranet/schedules/" + teamId)
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(DATE, 13, 16, "TEAM", "고객 미팅(연장)")))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/intranet/schedules/" + personalId)
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isNotFound());

        // 관리자는 남의 팀 일정을 고칠 수 있다
        mockMvc.perform(put("/api/intranet/schedules/" + teamId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body(DATE, 13, 16, "TEAM", "고객 미팅(연장)")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.endHour").value(16));

        // 본인은 자기 개인 일정을 지울 수 있다
        mockMvc.perform(delete("/api/intranet/schedules/" + personalId)
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNoContent());
    }

    private long create(String token, String json) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/intranet/schedules")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private static String body(String date, int start, int end, String type, String title) {
        return """
                {"date": "%s", "startHour": %d, "endHour": %d, "type": "%s", "title": "%s", "description": null}
                """.formatted(date, start, end, type, title);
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
            scheduleRepository.deleteAll(scheduleRepository.findAll().stream()
                    .filter(s -> s.getOwner().getId().equals(found.getId()))
                    .toList());
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
