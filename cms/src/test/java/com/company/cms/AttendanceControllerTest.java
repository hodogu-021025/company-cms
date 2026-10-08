package com.company.cms;

import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.dto.AttendanceRecordResponse;
import com.company.cms.domain.attendance.dto.AttendanceSummary;
import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.entity.AttendanceStatus;
import com.company.cms.domain.attendance.repository.AttendanceRecordRepository;
import com.company.cms.domain.attendance.service.AttendanceService;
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
import java.time.LocalTime;
import java.time.YearMonth;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AttendanceControllerTest {

    private static final String RAW_PASSWORD = "test1234!";
    // 시각에 따라 달라지는 규칙은 정해진 날짜·시각으로 서비스를 불러 확인한다 (2026-09-16 수요일, 09-19 토요일)
    private static final LocalDate WEDNESDAY = LocalDate.of(2026, 9, 16);
    private static final LocalDate SATURDAY = LocalDate.of(2026, 9, 19);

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
    @Autowired
    private AttendanceService attendanceService;
    @Autowired
    private com.company.cms.domain.leave.repository.LeaveRequestRepository leaveRepository;
    @Autowired
    private com.company.cms.domain.notification.repository.NotificationRepository notificationRepository;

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
        LocalDateTime clockIn;
        String expectedStatus;
        long recordId;
        LocalTime nowTime = LocalTime.now(clock);
        boolean afterWorkEnd = AttendanceRules.isAfterWorkEnd(today, nowTime);
        if (afterWorkEnd || AttendanceRules.isLunchTime(today, nowTime)) {
            // 근무일 18시 뒤나 점심시간에 테스트가 돌면 출근이 거절된다. 이어지는 흐름은 09:00 에 출근한 기록으로 확인한다
            mockMvc.perform(post("/api/intranet/attendance/clock-in").header("Authorization", "Bearer " + token))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.message").value(afterWorkEnd ? AttendanceService.AFTER_WORK_END_MESSAGE : AttendanceService.LUNCH_TIME_MESSAGE));
            AttendanceRecord seeded = recordRepository.save(new AttendanceRecord(employee, today, today.atTime(9, 0), false));
            clockIn = seeded.getClockIn();
            expectedStatus = "NORMAL";
            recordId = seeded.getId();
        } else {
            MvcResult clockedIn = mockMvc.perform(post("/api/intranet/attendance/clock-in").header("Authorization", "Bearer " + token))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.workDate").value(today.toString()))
                    .andExpect(jsonPath("$.clockOut").isEmpty())
                    .andExpect(jsonPath("$.overtimeOnly").value(false))
                    .andReturn();
            JsonNode record = objectMapper.readTree(clockedIn.getResponse().getContentAsString());
            clockIn = LocalDateTime.parse(record.get("clockIn").asText());
            expectedStatus = AttendanceRules.isLate(today, clockIn.toLocalTime()) ? "LATE" : "NORMAL";
            assertEquals(expectedStatus, record.get("status").asText());
            recordId = record.get("id").asLong();
        }

        // 두 번은 안 된다
        mockMvc.perform(post("/api/intranet/attendance/clock-in").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/intranet/attendance/today").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.record.id").value(recordId));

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

    @Test
    void 자정을_넘겨_일해도_어제의_열린_기록을_마감할_수_있다() throws Exception {
        String token = login(employee.getUsername());
        LocalDate yesterday = LocalDate.now(clock).minusDays(1);
        // 어제 근무 종료 뒤(19:00, 주말·공휴일처럼 18시 뒤에도 출근할 수 있는 날)에 출근해 자정을 넘겨 일하는 중
        recordRepository.save(new AttendanceRecord(employee, yesterday, yesterday.atTime(19, 0), false));

        // 오늘 카드에는 어제의 열린 기록이 그대로 보인다 (그래야 퇴근을 찍을 수 있다)
        mockMvc.perform(get("/api/intranet/attendance/today").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.record.workDate").value(yesterday.toString()))
                .andExpect(jsonPath("$.record.clockOut").doesNotExist());

        // 마감하지 않은 채로 다시 출근할 수는 없다
        mockMvc.perform(post("/api/intranet/attendance/clock-in").header("Authorization", "Bearer " + token))
                .andExpect(status().isBadRequest());

        // 퇴근을 누르면 어제 기록이 마감된다. 조퇴가 아니고, 누르지 않은 초과 근무는 0이다
        mockMvc.perform(post("/api/intranet/attendance/clock-out").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workDate").value(yesterday.toString()))
                .andExpect(jsonPath("$.status").value("NORMAL"))
                .andExpect(jsonPath("$.overtimeMinutes").value(0));
    }

    @Test
    void 근무_종료_시각이_되면_퇴근하지_않은_기록을_자동으로_마감한다() throws Exception {
        String token = login(employee.getUsername());
        LocalDate today = LocalDate.now(clock);
        recordRepository.save(new AttendanceRecord(employee, today, today.atTime(9, 0), false));

        int closed = attendanceService.autoClockOut(today.atTime(18, 0));

        assertTrue(closed >= 1);
        mockMvc.perform(get("/api/intranet/attendance/today").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.record.clockOut").value(today + "T18:00:00"))
                // 자동 마감은 조퇴로 잡지 않는다
                .andExpect(jsonPath("$.record.status").value("NORMAL"))
                // 09:00~18:00 에서 점심시간 1시간을 뺀 8시간
                .andExpect(jsonPath("$.record.workedMinutes").value(480))
                .andExpect(jsonPath("$.lunchStart").value("12:00"))
                .andExpect(jsonPath("$.lunchEnd").value("13:00"));
    }

    @Test
    void 초과_근무는_퇴근_뒤_18시부터_버튼으로_시작하고_끝낸다() throws Exception {
        Long userId = employee.getId();
        AttendanceRecord record = recordRepository.save(new AttendanceRecord(employee, WEDNESDAY, WEDNESDAY.atTime(9, 0), false));

        // 퇴근 전에는 시작할 수 없다
        assertThrows(IllegalArgumentException.class, () -> attendanceService.startOvertime(userId, WEDNESDAY.atTime(18, 30)));

        // 17:30 에 일찍 퇴근해도 18:00 전에는 시작할 수 없다
        record = recordRepository.findById(record.getId()).orElseThrow();
        record.clockOut(WEDNESDAY.atTime(17, 30), true);
        recordRepository.save(record);
        IllegalArgumentException early = assertThrows(IllegalArgumentException.class,
                () -> attendanceService.startOvertime(userId, WEDNESDAY.atTime(17, 59)));
        assertEquals(AttendanceService.BEFORE_WORK_END_OVERTIME_MESSAGE, early.getMessage());

        // 18:00 부터 시작되고, 두 번 누를 수는 없다
        AttendanceRecordResponse started = attendanceService.startOvertime(userId, WEDNESDAY.atTime(18, 0));
        assertEquals(WEDNESDAY.atTime(18, 0), started.overtimeStart());
        assertThrows(IllegalArgumentException.class, () -> attendanceService.startOvertime(userId, WEDNESDAY.atTime(18, 5)));

        // 끝내면 종료 시각이 남고, 다시 끝낼 수는 없다
        AttendanceRecordResponse ended = attendanceService.endOvertime(userId, WEDNESDAY.atTime(19, 0));
        assertEquals(WEDNESDAY.atTime(19, 0), ended.overtimeEnd());
        assertEquals(60, ended.overtimeMinutes());
        assertThrows(IllegalArgumentException.class, () -> attendanceService.endOvertime(userId, WEDNESDAY.atTime(19, 5)));

        // API 로도 시작한 초과 근무가 없으면 끝낼 수 없다 (오늘 기록 없음)
        mockMvc.perform(post("/api/intranet/attendance/overtime/end").header("Authorization", "Bearer " + login(employee.getUsername())))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 초과_근무는_자정에_그날_24시로_자동_종료되고_작업이_건너뛰어져도_다음날_끝내거나_출근할_수_있다() {
        Long userId = employee.getId();
        LocalDate thursday = WEDNESDAY.plusDays(1);
        AttendanceRecord record = new AttendanceRecord(employee, WEDNESDAY, WEDNESDAY.atTime(9, 0), false);
        record.clockOut(WEDNESDAY.atTime(18, 0), false);
        recordRepository.save(record);
        attendanceService.startOvertime(userId, WEDNESDAY.atTime(20, 0));

        // 자정 작업: 그 날 24:00 으로 끝난다 (4시간). 한 번 더 돌아도 대상이 없다
        assertEquals(1, attendanceService.autoEndOvertime(thursday));
        AttendanceRecord ended = recordRepository.findByUserIdAndWorkDate(userId, WEDNESDAY).orElseThrow();
        assertEquals(thursday.atStartOfDay(), ended.getOvertimeEnd());
        assertEquals(240, ended.overtimeMinutes());
        assertEquals(0, attendanceService.autoEndOvertime(thursday));
        // 끝난 뒤 새벽에는 어제 기록을 다시 보여주지 않는다 (오늘은 출근 전)
        assertNull(attendanceService.today(userId, thursday.atTime(0, 30)).record());
        recordRepository.delete(ended);

        // 자정 작업이 건너뛰어진 경우: 새벽에도 어제의 열린 초과 근무가 보여 끝낼 수 있고, 끝난 시각은 24:00 을 넘지 않는다
        AttendanceRecord again = new AttendanceRecord(employee, WEDNESDAY, WEDNESDAY.atTime(9, 0), false);
        again.clockOut(WEDNESDAY.atTime(18, 0), false);
        recordRepository.save(again);
        attendanceService.startOvertime(userId, WEDNESDAY.atTime(19, 0));
        var shown = attendanceService.today(userId, thursday.atTime(1, 0)).record();
        assertEquals(WEDNESDAY, shown.workDate());
        assertNull(shown.overtimeEnd());
        AttendanceRecordResponse closed = attendanceService.endOvertime(userId, thursday.atTime(1, 0));
        assertEquals(thursday.atStartOfDay(), closed.overtimeEnd());
        assertEquals(300, closed.overtimeMinutes());
        recordRepository.delete(recordRepository.findByUserIdAndWorkDate(userId, WEDNESDAY).orElseThrow());

        // 끝내지 않고 다음 날 출근하면: 어제 초과 근무를 24:00 으로 끝내 두고 출근된다
        AttendanceRecord third = new AttendanceRecord(employee, WEDNESDAY, WEDNESDAY.atTime(9, 0), false);
        third.clockOut(WEDNESDAY.atTime(18, 0), false);
        recordRepository.save(third);
        attendanceService.startOvertime(userId, WEDNESDAY.atTime(21, 0));
        attendanceService.clockIn(userId, thursday.atTime(9, 0));
        assertEquals(thursday.atStartOfDay(), recordRepository.findByUserIdAndWorkDate(userId, WEDNESDAY).orElseThrow().getOvertimeEnd());
        assertTrue(recordRepository.findByUserIdAndWorkDate(userId, thursday).isPresent());
    }

    @Test
    void 주말에는_18시_전에도_퇴근_뒤_초과_근무를_시작할_수_있다() {
        AttendanceRecord record = new AttendanceRecord(employee, SATURDAY, SATURDAY.atTime(10, 0), false);
        record.clockOut(SATURDAY.atTime(14, 0), false);
        recordRepository.save(record);
        AttendanceRecordResponse started = attendanceService.startOvertime(employee.getId(), SATURDAY.atTime(14, 30));
        assertEquals(SATURDAY.atTime(14, 30), started.overtimeStart());
    }

    @Test
    void 근무일_점심시간에는_출근할_수_없고_13시가_되면_출근된다() {
        Long userId = employee.getId();
        IllegalArgumentException refused = assertThrows(IllegalArgumentException.class,
                () -> attendanceService.clockIn(userId, WEDNESDAY.atTime(12, 30)));
        assertEquals(AttendanceService.LUNCH_TIME_MESSAGE, refused.getMessage());
        assertTrue(recordRepository.findByUserIdAndWorkDate(userId, WEDNESDAY).isEmpty());

        AttendanceRecordResponse clocked = attendanceService.clockIn(userId, WEDNESDAY.atTime(13, 0));
        assertEquals(WEDNESDAY.atTime(13, 0), clocked.clockIn());
    }

    @Test
    void 오전_반차가_승인된_날은_13시_10분까지_출근해도_지각이_아니다() {
        Long userId = employee.getId();
        var halfDay = new com.company.cms.domain.leave.entity.LeaveRequest(employee, com.company.cms.domain.leave.entity.LeaveType.HALF_AM,
                WEDNESDAY, WEDNESDAY, new java.math.BigDecimal("0.5"), "병원", com.company.cms.domain.leave.entity.LeaveStep.ADMIN);
        halfDay.approveByAdmin(employee, null, WEDNESDAY.minusDays(1).atTime(10, 0));
        leaveRepository.save(halfDay);

        // 반차가 없는 평일(월요일)에는 13:05 출근이 지각이다
        LocalDate monday = WEDNESDAY.minusDays(2);
        assertEquals(AttendanceStatus.LATE, attendanceService.clockIn(userId, monday.atTime(13, 5)).status());

        AttendanceRecordResponse clocked = attendanceService.clockIn(userId, WEDNESDAY.atTime(13, 5));
        assertEquals(AttendanceStatus.NORMAL, clocked.status());
    }

    @Test
    void 근무일_18시_뒤에는_출근할_수_없고_출근_없이_초과_근무만_기록한다() {
        Long userId = employee.getId();
        IllegalArgumentException refused = assertThrows(IllegalArgumentException.class,
                () -> attendanceService.clockIn(userId, WEDNESDAY.atTime(18, 0)));
        assertEquals(AttendanceService.AFTER_WORK_END_MESSAGE, refused.getMessage());

        // 초과 근무를 누르면 출근 없이 초과 근무만 하는 기록이 생긴다 (정규 근무 0분, 판정 없음)
        AttendanceRecordResponse started = attendanceService.startOvertime(userId, WEDNESDAY.atTime(19, 0));
        assertTrue(started.overtimeOnly());
        assertEquals(WEDNESDAY, started.workDate());
        assertEquals(WEDNESDAY.atTime(19, 0), started.clockIn());
        assertEquals(WEDNESDAY.atTime(19, 0), started.clockOut());
        assertEquals(0L, started.workedMinutes());
        assertEquals(AttendanceStatus.NORMAL, started.status());
        assertEquals(WEDNESDAY.atTime(19, 0), started.overtimeStart());

        // 그날은 이제 출근도, 초과 근무 재시작도 안 된다
        assertThrows(IllegalArgumentException.class, () -> attendanceService.clockIn(userId, WEDNESDAY.atTime(19, 5)));
        assertThrows(IllegalArgumentException.class, () -> attendanceService.startOvertime(userId, WEDNESDAY.atTime(19, 10)));

        AttendanceRecordResponse ended = attendanceService.endOvertime(userId, WEDNESDAY.atTime(21, 30));
        assertEquals(150, ended.overtimeMinutes());
        assertTrue(ended.overtimeOnly());

        // 월 요약: 출근일에는 세지 않고 초과 근무에만 더한다
        AttendanceSummary summary = attendanceService.month(userId, YearMonth.from(WEDNESDAY)).summary();
        // 계정이 방금 만들어져(입사일 = 오늘) 9/16 이전은 결근으로 세지 않는다
        assertEquals(new AttendanceSummary(0, 0, 0, 0, 1, 150, 0), summary);
    }

    @Test
    void 근무일_18시_전에는_출근_기록_없이_초과_근무를_시작할_수_없다() {
        IllegalArgumentException refused = assertThrows(IllegalArgumentException.class,
                () -> attendanceService.startOvertime(employee.getId(), WEDNESDAY.atTime(17, 59)));
        assertEquals(AttendanceService.BEFORE_WORK_END_OVERTIME_MESSAGE, refused.getMessage());
        assertTrue(recordRepository.findAllByUserId(employee.getId()).isEmpty());
    }

    @Test
    void 주말에는_18시_뒤에도_출근할_수_있다() {
        AttendanceRecordResponse clockedIn = attendanceService.clockIn(employee.getId(), SATURDAY.atTime(20, 0));
        assertEquals(SATURDAY.atTime(20, 0), clockedIn.clockIn());
        assertEquals(AttendanceStatus.NORMAL, clockedIn.status());
        assertFalse(clockedIn.overtimeOnly());
    }

    @Test
    void 자동_퇴근은_열린_기록을_한_번에_마감하고_근무_종료_뒤_출근은_건드리지_않는다() throws Exception {
        LocalDate today = LocalDate.now(clock);
        LocalDateTime at = AttendanceRules.workEndOf(today);
        // 직원은 09:00 출근(대상), 회원 계정 행은 18:30 출근(대상 아님)
        recordRepository.save(new AttendanceRecord(employee, today, today.atTime(9, 0), false));
        recordRepository.save(new AttendanceRecord(member, today, today.atTime(18, 30), false));

        // 18:00 전에는 오늘 기록을 닫지 않는다 (서버가 켜질 때도 부르므로)
        assertEquals(0, attendanceService.autoClockOut(today.atTime(17, 59)));
        int closed = attendanceService.autoClockOut(at);

        assertTrue(closed >= 1);
        AttendanceRecord closedRecord = recordRepository.findByUserIdAndWorkDate(employee.getId(), today).orElseThrow();
        assertEquals(at, closedRecord.getClockOut());
        assertEquals(AttendanceService.AUTO_CLOCK_OUT_NOTE, closedRecord.getNote());
        assertEquals(AttendanceStatus.NORMAL, closedRecord.getStatus());
        AttendanceRecord evening = recordRepository.findByUserIdAndWorkDate(member.getId(), today).orElseThrow();
        assertFalse(evening.isClockedOut());
        // 다시 돌리면 마감할 것이 없다
        assertEquals(0, attendanceService.autoClockOut(at));
    }

    // 18:00 에 서버가 꺼져 있어 자동 퇴근을 놓친 날: 다음 날 출근하면 그날 18:00 으로 마감되고(출근이 막히지 않는다),
    // 퇴근을 눌러도 다음 날 시각이 아니라 그날 18:00 으로 마감된다 (근무 시간이 부풀지 않는다)
    @Test
    void 자동_퇴근을_놓친_어제_기록은_출근하거나_퇴근을_누르면_그날_18시로_마감된다() throws Exception {
        String token = login(employee.getUsername());
        LocalDate yesterday = LocalDate.now(clock).minusDays(1);
        recordRepository.save(new AttendanceRecord(employee, yesterday, yesterday.atTime(9, 0), false));

        mockMvc.perform(post("/api/intranet/attendance/clock-out").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.workDate").value(yesterday.toString()))
                .andExpect(jsonPath("$.clockOut").value(yesterday + "T18:00:00"))
                .andExpect(jsonPath("$.workedMinutes").value(480));
        assertEquals(AttendanceService.AUTO_CLOCK_OUT_NOTE, recordRepository.findByUserIdAndWorkDate(employee.getId(), yesterday).orElseThrow().getNote());
    }

    @Test
    void 자동_퇴근은_놓친_지난_날도_그날_18시로_되짚어_마감한다() {
        LocalDate today = LocalDate.now(clock);
        LocalDate threeDaysAgo = today.minusDays(3);
        recordRepository.save(new AttendanceRecord(employee, threeDaysAgo, threeDaysAgo.atTime(9, 30), true));

        assertTrue(attendanceService.autoClockOut(today.atTime(10, 0)) >= 1);
        AttendanceRecord closedRecord = recordRepository.findByUserIdAndWorkDate(employee.getId(), threeDaysAgo).orElseThrow();
        assertEquals(AttendanceRules.workEndOf(threeDaysAgo), closedRecord.getClockOut());
        // 판정(지각)은 그대로
        assertEquals(AttendanceStatus.LATE, closedRecord.getStatus());
    }

    // 7일보다 오래 빠진 자동 퇴근도 되짚는다 (예전에는 7일만 되짚어 오래된 기록이 "근무 중"으로 남았다)
    @Test
    void 자동_퇴근은_오래전에_놓친_날도_그날_18시로_마감한다() {
        LocalDate today = LocalDate.now(clock);
        LocalDate longAgo = today.minusDays(20);
        recordRepository.save(new AttendanceRecord(employee, longAgo, longAgo.atTime(9, 0), false));

        attendanceService.autoClockOut(today.atTime(10, 0));
        assertEquals(AttendanceRules.workEndOf(longAgo), recordRepository.findByUserIdAndWorkDate(employee.getId(), longAgo).orElseThrow().getClockOut());
    }

    // 근무 종료 뒤(19:00)에 출근한 기록: 자정을 넘겨 일할 수 있으니 다음 날까지는 두고, 그 뒤에도 열려 있으면 그날 24:00 으로 마감하고
    // 정정 요청 알림을 남긴다 (예전에는 자동 퇴근 대상이 아니라 영영 "근무 중"이었다)
    @Test
    void 근무_종료_뒤_출근한_기록은_다음_날이_지나도_열려_있으면_그날_24시로_마감한다() {
        LocalDate today = LocalDate.now(clock);
        LocalDate yesterday = today.minusDays(1);
        LocalDate twoDaysAgo = today.minusDays(2);
        recordRepository.save(new AttendanceRecord(employee, twoDaysAgo, twoDaysAgo.atTime(19, 0), false));
        recordRepository.save(new AttendanceRecord(member, yesterday, yesterday.atTime(19, 0), false));

        attendanceService.autoClockOut(today.atTime(10, 0));

        AttendanceRecord old = recordRepository.findByUserIdAndWorkDate(employee.getId(), twoDaysAgo).orElseThrow();
        assertEquals(today.minusDays(1).atStartOfDay(), old.getClockOut());
        assertEquals(AttendanceService.MIDNIGHT_CLOCK_OUT_NOTE, old.getNote());
        assertEquals(1, notificationRepository.countUnreadOfTypes(employee.getId(),
                java.util.List.of(com.company.cms.domain.notification.entity.NotificationType.CLOCK_OUT_AUTO_CLOSED)));
        // 어제 저녁에 출근한 사람은 아직 자정을 넘겨 일하는 중일 수 있어 그대로 둔다
        assertNull(recordRepository.findByUserIdAndWorkDate(member.getId(), yesterday).orElseThrow().getClockOut());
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
            leaveRepository.deleteAll(leaveRepository.findAllByUserId(found.getId()));
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
