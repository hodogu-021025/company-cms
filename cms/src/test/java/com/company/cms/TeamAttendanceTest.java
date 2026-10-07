package com.company.cms;

import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.repository.AttendanceRecordRepository;
import com.company.cms.domain.attendance.service.TeamAttendanceService;
import com.company.cms.domain.leave.entity.LeaveRequest;
import com.company.cms.domain.leave.entity.LeaveStep;
import com.company.cms.domain.leave.entity.LeaveType;
import com.company.cms.domain.leave.repository.LeaveRequestRepository;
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

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.List;

import static org.hamcrest.Matchers.hasItems;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class TeamAttendanceTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final String DEPT_A = "팀근태A";
    private static final String DEPT_B = "팀근태B";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRoleRepository userRoleRepository;
    @Autowired private AttendanceRecordRepository recordRepository;
    @Autowired private LeaveRequestRepository leaveRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private Clock clock;

    private User lead;
    private User worker;
    private User other;
    private User admin;

    @BeforeEach
    void setUp() {
        lead = createUser("team_att_lead", DEPT_A, role("ROLE_MANAGER", "팀장"));
        worker = createUser("team_att_worker", DEPT_A, role("ROLE_EMPLOYEE", "사원"));
        other = createUser("team_att_other", DEPT_B, role("ROLE_EMPLOYEE", "사원"));
        admin = createUser("team_att_admin", null, role("ROLE_ADMIN", "관리자"));
    }

    @AfterEach
    void tearDown() {
        for (User user : List.of(lead, worker, other, admin)) deleteUser(user);
    }

    @Test
    void 팀장은_자기_부서_사람들의_오늘_상태와_한_달_요약을_본다() throws Exception {
        LocalDate today = LocalDate.now(clock);
        // 오늘 출근해 아직 근무 중
        recordRepository.save(new AttendanceRecord(worker, today, today.atTime(8, 55), false));
        // 지난달 첫 근무일에 지각
        YearMonth lastMonth = YearMonth.from(today).minusMonths(1);
        LocalDate lateDay = lastMonth.atDay(1);
        while (!AttendanceRules.isWorkday(lateDay)) lateDay = lateDay.plusDays(1);
        AttendanceRecord late = new AttendanceRecord(worker, lateDay, lateDay.atTime(9, 30), true);
        late.clockOut(lateDay.atTime(18, 0), false);
        recordRepository.save(late);

        String token = login(lead.getUsername());
        // 이번 달: 오늘 상태는 한 달 기록에서 꺼낸다. 다른 부서 사람은 오지 않는다
        mockMvc.perform(get("/api/intranet/attendance/team").param("month", YearMonth.from(today).toString())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.all").value(false))
                .andExpect(jsonPath("$.members.length()").value(2))
                .andExpect(jsonPath("$.members[?(@.name == 'team_att_other_fullname')]").isEmpty())
                .andExpect(jsonPath("$.members[?(@.userId == " + worker.getId() + ")].today.state").value("WORKING"))
                .andExpect(jsonPath("$.members[?(@.userId == " + worker.getId() + ")].today.clockIn").value(today + "T08:55:00"))
                .andExpect(jsonPath("$.members[?(@.userId == " + lead.getId() + ")].today.state")
                        .value(AttendanceRules.isWorkday(today) ? "BEFORE" : "OFF"));

        // 지난달: 요약은 그 달, 오늘 상태는 따로 읽은 오늘 기록
        mockMvc.perform(get("/api/intranet/attendance/team").param("month", lastMonth.toString())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.month").value(lastMonth.toString()))
                .andExpect(jsonPath("$.members[?(@.userId == " + worker.getId() + ")].summary.workedDays").value(1))
                .andExpect(jsonPath("$.members[?(@.userId == " + worker.getId() + ")].summary.lateDays").value(1))
                .andExpect(jsonPath("$.members[?(@.userId == " + worker.getId() + ")].today.state").value("WORKING"));
    }

    @Test
    void 자정을_넘겨_일하는_사람은_오늘_칸에_근무_중으로_보인다() throws Exception {
        LocalDate today = LocalDate.now(clock);
        LocalDate yesterday = today.minusDays(1);
        // 어제 19:00 에 출근해(주말·공휴일처럼) 아직 퇴근하지 않았다. 오늘 기록은 없다
        recordRepository.save(new AttendanceRecord(worker, yesterday, yesterday.atTime(19, 0), false));
        mockMvc.perform(get("/api/intranet/attendance/team").param("month", YearMonth.from(today).toString())
                        .header("Authorization", "Bearer " + login(lead.getUsername())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members[?(@.userId == " + worker.getId() + ")].today.state").value("WORKING"))
                .andExpect(jsonPath("$.members[?(@.userId == " + worker.getId() + ")].today.clockIn").value(yesterday + "T19:00:00"));
    }

    @Test
    void 관리자는_모든_부서를_보고_부서로_거르며_휴가자는_휴가로_보인다() throws Exception {
        LocalDate today = LocalDate.now(clock);
        LeaveRequest leave = new LeaveRequest(other, LeaveType.SICK, today, today, BigDecimal.ONE, "테스트", LeaveStep.ADMIN);
        leave.approveByAdmin(admin, null, LocalDateTime.now(clock));
        leaveRepository.save(leave);

        String token = login(admin.getUsername());
        // 전체: 부서 고르기 목록은 읽은 사람들의 부서에서
        mockMvc.perform(get("/api/intranet/attendance/team").param("month", YearMonth.from(today).toString())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.all").value(true))
                .andExpect(jsonPath("$.departments", hasItems(DEPT_A, DEPT_B)));
        // 부서로 거르면 그 부서 사람만 (부서 목록은 부서 표에서)
        mockMvc.perform(get("/api/intranet/attendance/team").param("month", YearMonth.from(today).toString())
                        .param("department", DEPT_B)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.all").value(true))
                .andExpect(jsonPath("$.members.length()").value(1))
                .andExpect(jsonPath("$.members[0].userId").value(other.getId()))
                .andExpect(jsonPath("$.members[0].department").value(DEPT_B))
                .andExpect(jsonPath("$.members[0].today.state").value("LEAVE"))
                .andExpect(jsonPath("$.members[0].today.leaveType").value("SICK"));
    }

    @Test
    void 표에서_펼친_사람의_날짜별_기록은_관리자와_같은_부서_팀장만_본다() throws Exception {
        LocalDate today = LocalDate.now(clock);
        recordRepository.save(new AttendanceRecord(worker, today, today.atTime(8, 55), false));
        String month = YearMonth.from(today).toString();
        mockMvc.perform(get("/api/intranet/attendance/team/" + worker.getId()).param("month", month)
                        .header("Authorization", "Bearer " + login(lead.getUsername())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.month").value(month))
                .andExpect(jsonPath("$.records[0].clockIn").value(today + "T08:55:00"));
        // 다른 부서 사람은 팀장이 볼 수 없고, 관리자는 볼 수 있다. 직원은 누구의 것도 볼 수 없다
        mockMvc.perform(get("/api/intranet/attendance/team/" + other.getId()).param("month", month)
                        .header("Authorization", "Bearer " + login(lead.getUsername())))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/intranet/attendance/team/" + other.getId()).param("month", month)
                        .header("Authorization", "Bearer " + login(admin.getUsername())))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/intranet/attendance/team/" + lead.getId()).param("month", month)
                        .header("Authorization", "Bearer " + login(worker.getUsername())))
                .andExpect(status().isForbidden());
    }

    @Test
    void 직원은_팀_근태를_볼_수_없다() throws Exception {
        mockMvc.perform(get("/api/intranet/attendance/team").param("month", YearMonth.now(clock).toString())
                        .header("Authorization", "Bearer " + login(worker.getUsername())))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value(TeamAttendanceService.NOT_ALLOWED_MESSAGE));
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

    private User createUser(String username, String department, Role role) {
        deleteUser(User.builder().username(username).build());
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_fullname")
                .email(username + "@example.com")
                .department(department)
                .build();
        userRepository.save(user);
        userRoleRepository.save(new UserRole(user, role));
        return user;
    }

    private void deleteUser(User user) {
        userRepository.findByUsername(user.getUsername()).ifPresent(found -> {
            leaveRepository.deleteAll(leaveRepository.findAllByUserId(found.getId()));
            recordRepository.deleteAll(recordRepository.findAllByUserId(found.getId()));
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
