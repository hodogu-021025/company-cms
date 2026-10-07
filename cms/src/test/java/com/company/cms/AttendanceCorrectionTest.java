package com.company.cms;

import com.company.cms.domain.attendance.AttendanceRules;
import com.company.cms.domain.attendance.entity.AttendanceRecord;
import com.company.cms.domain.attendance.entity.AttendanceStatus;
import com.company.cms.domain.attendance.repository.AttendanceRecordRepository;
import com.company.cms.domain.attendance.repository.AttendanceCorrectionRepository;
import com.company.cms.domain.attendance.entity.AttendanceCorrection;
import com.company.cms.domain.attendance.service.AttendanceCorrectionService;
import com.company.cms.domain.notification.entity.Notification;
import com.company.cms.domain.notification.entity.NotificationType;
import com.company.cms.domain.notification.repository.NotificationRepository;
import com.company.cms.domain.notification.service.NotificationService;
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
import org.springframework.cache.CacheManager;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class AttendanceCorrectionTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final String DEPT = "정정테스트A";
    private static final String OTHER_DEPT = "정정테스트B";
    private static final String BASE = "/api/intranet/attendance/corrections";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private RoleRepository roleRepository;
    @Autowired private UserRoleRepository userRoleRepository;
    @Autowired private AttendanceRecordRepository recordRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private TransactionTemplate transactionTemplate;
    @Autowired private CacheManager cacheManager;
    @Autowired private Clock clock;
    @Autowired private AttendanceService attendanceService;
    @Autowired private AttendanceCorrectionRepository correctionRepository;
    @Autowired private NotificationRepository notificationRepository;
    @Autowired private NotificationService notificationService;

    private User worker;
    private User lead;
    private User otherLead;
    private User admin;
    private LocalDate pastWorkday;

    @BeforeEach
    void setUp() {
        worker = createUser("corr_worker", DEPT, role("ROLE_EMPLOYEE", "사원"));
        lead = createUser("corr_lead", DEPT, role("ROLE_MANAGER", "팀장"));
        otherLead = createUser("corr_other_lead", OTHER_DEPT, role("ROLE_MANAGER", "팀장"));
        admin = createUser("corr_admin", null, role("ROLE_ADMIN", "관리자"));
        // 입사일(계정 생성일)을 한 달 전으로 옮겨 지난 날짜를 정정할 수 있게 한다
        transactionTemplate.executeWithoutResult(s ->
                jdbcTemplate.update("UPDATE users SET created_at = ? WHERE user_id IN (?, ?)", LocalDate.now(clock).minusDays(30).atStartOfDay(), worker.getId(), lead.getId()));
        var joinDates = cacheManager.getCache("userJoinDates");
        if (joinDates != null) joinDates.clear();
        LocalDate d = LocalDate.now(clock).minusDays(1);
        while (!AttendanceRules.isWorkday(d)) d = d.minusDays(1);
        pastWorkday = d;
    }

    @AfterEach
    void tearDown() {
        for (User user : List.of(worker, lead, otherLead, admin)) deleteUser(user);
    }

    @Test
    void 기록이_없는_날을_요청하면_같은_부서_팀장이_승인해_기록이_생기고_알림이_간다() throws Exception {
        String workerToken = login(worker);
        long id = create(workerToken, pastWorkday, "09:00", "18:00", "출근 버튼을 못 눌렀습니다");

        // 같은 날짜에 또 요청할 수 없다
        mockMvc.perform(post(BASE).header("Authorization", "Bearer " + workerToken).contentType(MediaType.APPLICATION_JSON)
                        .content(body(pastWorkday, "09:05", "18:00", "다시")))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get(BASE + "/mine").header("Authorization", "Bearer " + workerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(id))
                .andExpect(jsonPath("$.content[0].status").value("PENDING"));

        // 다른 부서 팀장에게는 보이지 않고 처리할 수도 없다. 직원은 결정함을 볼 수 없다
        String otherToken = login(otherLead);
        mockMvc.perform(get(BASE + "/approvals").header("Authorization", "Bearer " + otherToken))
                .andExpect(jsonPath("$[?(@.id == " + id + ")]").isEmpty());
        mockMvc.perform(post(BASE + "/" + id + "/approve").header("Authorization", "Bearer " + otherToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get(BASE + "/approvals").header("Authorization", "Bearer " + workerToken))
                .andExpect(status().isForbidden());

        String leadToken = login(lead);
        mockMvc.perform(get(BASE + "/approvals").header("Authorization", "Bearer " + leadToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + id + ")].requesterName").value("corr_worker_fullname"))
                .andExpect(jsonPath("$[?(@.id == " + id + ")].reason").value("출근 버튼을 못 눌렀습니다"));
        mockMvc.perform(post(BASE + "/" + id + "/approve").header("Authorization", "Bearer " + leadToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.deciderName").value("corr_lead_fullname"));

        AttendanceRecord record = recordRepository.findByUserIdAndWorkDate(worker.getId(), pastWorkday).orElseThrow();
        assertEquals(pastWorkday.atTime(9, 0), record.getClockIn());
        assertEquals(pastWorkday.atTime(18, 0), record.getClockOut());
        assertEquals(AttendanceStatus.NORMAL, record.getStatus());

        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + workerToken))
                .andExpect(jsonPath("$[?(@.type == 'CORRECTION_APPROVED')].title").value("근태 정정 승인"));
        // 이미 처리된 요청은 다시 처리하거나 취소할 수 없다
        mockMvc.perform(post(BASE + "/" + id + "/approve").header("Authorization", "Bearer " + login(admin)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(delete(BASE + "/" + id).header("Authorization", "Bearer " + workerToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 자정에_자동_종료된_초과_근무는_알림으로_알리고_실제_종료_시각으로_정정할_수_있다() throws Exception {
        // 출퇴근한 날의 초과 근무와, 초과 근무만 한 날 (둘 다 끝내지 않음)
        AttendanceRecord worked = new AttendanceRecord(worker, pastWorkday, pastWorkday.atTime(9, 0), false);
        worked.clockOut(pastWorkday.atTime(18, 0), false);
        worked.startOvertime(pastWorkday.atTime(19, 0));
        recordRepository.save(worked);
        // 초과 근무만 한 날은 쉬는 날일 수도 있다. 자정 작업이 되돌아보는 기간(7일) 안에 두려고 바로 전날로 잡는다
        LocalDate earlier = pastWorkday.minusDays(1);
        recordRepository.save(AttendanceRecord.overtimeOnly(worker, earlier, earlier.atTime(19, 0)));

        attendanceService.autoEndOvertime(LocalDate.now(clock));
        String workerToken = login(worker);
        // 날짜마다 알림이 남고, 누르면 그 날짜의 정정 요청 양식으로 간다
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + workerToken))
                .andExpect(jsonPath("$[?(@.link == '/intranet/attendance?correct=" + pastWorkday + "')].type").value("OVERTIME_AUTO_ENDED"))
                .andExpect(jsonPath("$[?(@.link == '/intranet/attendance?correct=" + earlier + "')].title").value("초과 근무 자동 종료"));

        // 시작보다 이른 종료는 받지 않는다
        mockMvc.perform(post(BASE).header("Authorization", "Bearer " + workerToken).contentType(MediaType.APPLICATION_JSON)
                        .content(body(pastWorkday, "09:00", "18:00", "18:30", "잘못")))
                .andExpect(status().isBadRequest());
        // 출퇴근은 그대로, 초과 근무 종료만 21:30 으로
        long id = createWith(workerToken, body(pastWorkday, "09:00", "18:00", "21:30", "21시 30분에 끝났습니다"));
        // 초과 근무만 한 날은 출퇴근 없이 종료 시각만
        long onlyId = createWith(workerToken, body(earlier, null, null, "20:00", "20시에 끝났습니다"));

        String leadToken = login(lead);
        mockMvc.perform(get(BASE + "/approvals").header("Authorization", "Bearer " + leadToken))
                .andExpect(jsonPath("$[?(@.id == " + id + ")].before.overtimeEnd").value(pastWorkday.plusDays(1) + "T00:00:00"))
                .andExpect(jsonPath("$[?(@.id == " + onlyId + ")].clockIn").value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())));
        mockMvc.perform(post(BASE + "/" + id + "/approve").header("Authorization", "Bearer " + leadToken)).andExpect(status().isOk());
        mockMvc.perform(post(BASE + "/" + onlyId + "/approve").header("Authorization", "Bearer " + leadToken)).andExpect(status().isOk());

        AttendanceRecord fixed = recordRepository.findByUserIdAndWorkDate(worker.getId(), pastWorkday).orElseThrow();
        assertEquals(pastWorkday.atTime(21, 30), fixed.getOvertimeEnd());
        assertEquals(pastWorkday.atTime(18, 0), fixed.getClockOut());
        assertEquals(150, fixed.overtimeMinutes());
        AttendanceRecord onlyFixed = recordRepository.findByUserIdAndWorkDate(worker.getId(), earlier).orElseThrow();
        assertEquals(earlier.atTime(20, 0), onlyFixed.getOvertimeEnd());
        assertEquals(true, onlyFixed.isOvertimeOnly());
    }

    @Test
    void 지각_기록을_정정하면_관리자_승인_뒤_판정이_다시_매겨진다() throws Exception {
        AttendanceRecord late = new AttendanceRecord(worker, pastWorkday, pastWorkday.atTime(9, 40), true);
        late.clockOut(pastWorkday.atTime(18, 0), false);
        recordRepository.save(late);

        long id = create(login(worker), pastWorkday, "08:58", "18:00", "외근 후 출근");
        mockMvc.perform(get(BASE + "/approvals").header("Authorization", "Bearer " + login(admin)))
                .andExpect(jsonPath("$[?(@.id == " + id + ")].before.clockIn").value(pastWorkday + "T09:40:00"));
        mockMvc.perform(post(BASE + "/" + id + "/approve").header("Authorization", "Bearer " + login(admin)))
                .andExpect(status().isOk());

        AttendanceRecord record = recordRepository.findByUserIdAndWorkDate(worker.getId(), pastWorkday).orElseThrow();
        assertEquals(pastWorkday.atTime(8, 58), record.getClockIn());
        assertEquals(AttendanceStatus.NORMAL, record.getStatus());
        // 덮어쓰기 전 값이 요청에 남는다 (내 요청 목록에서 "기존" 으로 보인다)
        mockMvc.perform(get(BASE + "/mine").header("Authorization", "Bearer " + login(worker)))
                .andExpect(jsonPath("$.content[0].status").value("APPROVED"))
                .andExpect(jsonPath("$.content[0].before.clockIn").value(pastWorkday + "T09:40:00"))
                .andExpect(jsonPath("$.content[0].before.clockOut").value(pastWorkday + "T18:00:00"));
    }

    // 월 기록에 그 달의 처리 중인 정정 요청 날짜가 실린다 (표의 "정정 대기 중" 표시는 이것으로, 내 요청 목록의 쪽과 무관하게)
    @Test
    void 월_기록에_처리_중인_정정_요청_날짜가_실린다() throws Exception {
        String token = login(worker);
        create(token, pastWorkday, "09:00", "18:00", "출근 누락");
        mockMvc.perform(get("/api/intranet/attendance/records").param("month", java.time.YearMonth.from(pastWorkday).toString())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pendingCorrectionDates[0]").value(pastWorkday.toString()));
    }

    // 결정이 끝난 요청을 다시 결정하면 "이미 처리된 요청" (팀장과 관리자가 거의 동시에 눌러도 요청을 잠가 한 번만 처리된다)
    @Test
    void 이미_결정한_정정은_다시_결정할_수_없다() throws Exception {
        long id = create(login(worker), pastWorkday, "09:00", "18:00", "출근 누락");
        mockMvc.perform(post(BASE + "/" + id + "/approve").header("Authorization", "Bearer " + login(lead))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());
        mockMvc.perform(post(BASE + "/" + id + "/reject").header("Authorization", "Bearer " + login(admin))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\": \"늦게 누름\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("이미 처리된 요청입니다."));
    }

    @Test
    void 지난달_이전_날짜는_정정할_수_없고_같은_날짜의_대기_요청은_DB도_하나만_받는다() throws Exception {
        LocalDate tooOld = AttendanceCorrectionService.oldestCorrectable(LocalDate.now(clock)).minusDays(1);
        mockMvc.perform(post(BASE).header("Authorization", "Bearer " + login(worker)).contentType(MediaType.APPLICATION_JSON)
                        .content(body(tooOld, "09:00", "18:00", "오래된 기록")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(AttendanceCorrectionService.TOO_OLD_MESSAGE));

        // 앱의 중복 검사를 거치지 않고 저장해도 대기 요청은 하나만 들어간다 (동시에 들어온 경우)
        correctionRepository.saveAndFlush(new AttendanceCorrection(worker, pastWorkday, pastWorkday.atTime(9, 0), pastWorkday.atTime(18, 0), null, "첫 요청"));
        assertThrows(org.springframework.dao.DataIntegrityViolationException.class, () ->
                correctionRepository.saveAndFlush(new AttendanceCorrection(worker, pastWorkday, pastWorkday.atTime(9, 1), pastWorkday.atTime(18, 0), null, "동시 요청")));
    }

    @Test
    void 알림_카드_요약은_한_번에_알림과_결정할_요청을_주고_직원에게는_결정함을_주지_않는다() throws Exception {
        long id = create(login(worker), pastWorkday, "09:00", "18:00", "기록 누락");
        mockMvc.perform(get("/api/intranet/notifications/summary").header("Authorization", "Bearer " + login(lead)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correctionApprovals[?(@.id == " + id + ")].requesterName").value("corr_worker_fullname"))
                .andExpect(jsonPath("$.leaveApprovals").isArray())
                .andExpect(jsonPath("$.notifications").isArray())
                .andExpect(jsonPath("$.careerPending.count").exists());
        mockMvc.perform(get("/api/intranet/notifications/summary").header("Authorization", "Bearer " + login(worker)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correctionApprovals").isEmpty())
                .andExpect(jsonPath("$.leaveApprovals").isEmpty())
                .andExpect(jsonPath("$.careerPending").doesNotExist());
    }

    @Test
    void 읽은_지_오래된_알림만_정리하고_안_읽은_알림과_최근에_읽은_알림은_남긴다() {
        java.time.LocalDateTime now = java.time.LocalDateTime.now(clock);
        Notification oldRead = new Notification(worker, NotificationType.COMMENT, "오래전 읽음", null, null, now.minusDays(200));
        oldRead.markRead(now.minusDays(100));
        Notification recentRead = new Notification(worker, NotificationType.COMMENT, "최근 읽음", null, null, now.minusDays(10));
        recentRead.markRead(now.minusDays(5));
        Notification unread = new Notification(worker, NotificationType.COMMENT, "안 읽음", null, null, now.minusDays(200));
        notificationRepository.saveAll(List.of(oldRead, recentRead, unread));

        notificationService.purgeReadBefore(now.minusDays(90));
        List<String> left = notificationRepository.findAll().stream()
                .filter(n -> n.getUser().getId().equals(worker.getId())).map(Notification::getTitle).toList();
        assertEquals(false, left.contains("오래전 읽음"));
        assertEquals(true, left.contains("최근 읽음"));
        assertEquals(true, left.contains("안 읽음"));
    }

    @Test
    void 반려는_사유가_필요하고_본인_요청은_처리할_수_없으며_잘못된_시각은_받지_않는다() throws Exception {
        String workerToken = login(worker);
        // 앞으로 올 날짜, 출근보다 이른 퇴근, 사유 없음, 과거 날짜인데 퇴근 없음
        for (String bad : List.of(
                body(LocalDate.now(clock).plusDays(1), "09:00", "18:00", "미래"),
                body(pastWorkday, "18:00", "09:00", "거꾸로"),
                body(pastWorkday, "09:00", "18:00", " "),
                body(pastWorkday, "09:00", null, "퇴근 없음"))) {
            mockMvc.perform(post(BASE).header("Authorization", "Bearer " + workerToken).contentType(MediaType.APPLICATION_JSON).content(bad))
                    .andExpect(status().isBadRequest());
        }

        long id = create(workerToken, pastWorkday, "09:00", "18:00", "기록 누락");
        String leadToken = login(lead);
        mockMvc.perform(post(BASE + "/" + id + "/reject").header("Authorization", "Bearer " + leadToken))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post(BASE + "/" + id + "/reject").header("Authorization", "Bearer " + leadToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"증빙이 필요합니다\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.decisionNote").value("증빙이 필요합니다"));
        assertEquals(true, recordRepository.findByUserIdAndWorkDate(worker.getId(), pastWorkday).isEmpty());

        // 팀장 본인 요청은 본인이 처리할 수 없고, 취소는 본인만
        long own = create(leadToken, pastWorkday, "09:00", "18:00", "팀장 누락");
        mockMvc.perform(post(BASE + "/" + own + "/approve").header("Authorization", "Bearer " + leadToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete(BASE + "/" + own).header("Authorization", "Bearer " + workerToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete(BASE + "/" + own).header("Authorization", "Bearer " + leadToken))
                .andExpect(status().isNoContent());
    }

    private long create(String token, LocalDate date, String in, String out, String reason) throws Exception {
        return createWith(token, body(date, in, out, reason));
    }

    private long createWith(String token, String json) throws Exception {
        MvcResult result = mockMvc.perform(post(BASE).header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(json))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    private String body(LocalDate date, String in, String out, String reason) throws Exception {
        return body(date, in, out, null, reason);
    }

    private String body(LocalDate date, String in, String out, String overtimeEnd, String reason) throws Exception {
        Map<String, Object> map = new java.util.HashMap<>();
        map.put("workDate", date.toString());
        map.put("clockIn", in);
        map.put("clockOut", out);
        map.put("overtimeEnd", overtimeEnd);
        map.put("reason", reason);
        return objectMapper.writeValueAsString(map);
    }

    private String login(User user) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(user.getUsername(), RAW_PASSWORD))))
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

    // 정정 요청·알림은 계정을 지우면 DB 에서 함께 지워진다 (ON DELETE CASCADE)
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
