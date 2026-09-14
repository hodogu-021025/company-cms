package com.company.cms;

import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.repository.AttendanceRecordRepository;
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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AttendanceControllerTest {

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
    private AttendanceRecordRepository recordRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private Clock clock;

    private User member;
    private User employee;

    @BeforeEach
    void setUp() {
        member = createUser("attendance_member", findOrCreateRole("ROLE_MEMBER", "회원"));
        employee = createUser("attendance_employee", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
    }

    @AfterEach
    void tearDown() {
        deleteUser(member);
        deleteUser(employee);
    }

    @Test
    void 직원은_출근_퇴근을_하루_한_번씩_찍고_월별_기록과_요약을_본다() throws Exception {
        String token = login(employee.getUsername());
        LocalDate today = LocalDate.now(clock);

        // 출근 전: 오늘 카드에 기록이 없다
        mockMvc.perform(get("/api/intranet/attendance/today").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.date").value(today.toString()))
                .andExpect(jsonPath("$.record").isEmpty())
                .andExpect(jsonPath("$.workStart").value("09:00"))
                .andExpect(jsonPath("$.workEnd").value("18:00"))
                .andExpect(jsonPath("$.lateAllowanceMinutes").value(10));

        // 출근: 서버 시각으로 기록되고, 9시를 넘겼는지에 따라 지각이 정해진다
        MvcResult clockedIn = mockMvc.perform(post("/api/intranet/attendance/clock-in").header("Authorization", "Bearer " + token))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.workDate").value(today.toString()))
                .andExpect(jsonPath("$.clockOut").isEmpty())
                .andReturn();
        JsonNode record = objectMapper.readTree(clockedIn.getResponse().getContentAsString());
        LocalDateTime clockIn = LocalDateTime.parse(record.get("clockIn").asText());
        String expectedStatus = AttendanceRules.isLate(today, clockIn.toLocalTime()) ? "LATE" : "NORMAL";
        assertEquals(expectedStatus, record.get("status").asText());

        // 두 번은 안 된다
        mockMvc.perform(post("/api/intranet/attendance/clock-in").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/intranet/attendance/today").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.record.id").value(record.get("id").asLong()));

        // 퇴근: 18시 전이면 조퇴가 더해진다
        MvcResult clockedOut = mockMvc.perform(post("/api/intranet/attendance/clock-out").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.clockOut").isNotEmpty())
                .andExpect(jsonPath("$.workedMinutes").isNumber())
                .andReturn();
        JsonNode out = objectMapper.readTree(clockedOut.getResponse().getContentAsString());
        LocalDateTime clockOut = LocalDateTime.parse(out.get("clockOut").asText());
        boolean late = "LATE".equals(expectedStatus);
        boolean early = AttendanceRules.isEarlyLeave(today, clockOut.toLocalTime());
        String expectedFinal = late && early ? "LATE_EARLY_LEAVE" : late ? "LATE" : early ? "EARLY_LEAVE" : "NORMAL";
        assertEquals(expectedFinal, out.get("status").asText());
        mockMvc.perform(post("/api/intranet/attendance/clock-out").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());

        // 월별 기록에 오늘이 들어 있고 요약이 맞다
        mockMvc.perform(get("/api/intranet/attendance/records").param("month", YearMonth.from(today).toString())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.month").value(YearMonth.from(today).toString()))
                .andExpect(jsonPath("$.records[0].workDate").value(today.toString()))
                .andExpect(jsonPath("$.summary.workedDays").value(1))
                .andExpect(jsonPath("$.summary.lateDays").value(late ? 1 : 0))
                .andExpect(jsonPath("$.summary.earlyLeaveDays").value(early ? 1 : 0));

        // 잘못된 달 형식은 400
        mockMvc.perform(get("/api/intranet/attendance/records").param("month", "2026-9").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 일반_회원은_근태에_접근할_수_없다() throws Exception {
        String token = login(member.getUsername());
        mockMvc.perform(get("/api/intranet/attendance/today").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/intranet/attendance/clock-in").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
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
            recordRepository.deleteAll(recordRepository.findAllByUserId(found.getId()));
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
