package com.company.cms;

import com.company.cms.domain.leave.repository.LeaveBalanceRepository;
import com.company.cms.domain.leave.repository.LeaveRequestRepository;
import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.messenger.repository.ChatRoomRepository;
import com.company.cms.domain.messenger.service.MessengerService;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class LeaveControllerTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final String DEPT = "휴가테스트팀";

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
    private LeaveRequestRepository leaveRepository;
    @Autowired
    private LeaveBalanceRepository balanceRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private ChatRoomRepository roomRepository;

    private User employee;
    private User manager;
    private User otherManager;
    private User admin;

    @BeforeEach
    void setUp() {
        Role employeeRole = findOrCreateRole("ROLE_EMPLOYEE", "사원");
        Role managerRole = findOrCreateRole("ROLE_MANAGER", "팀장");
        employee = createUser("leave_employee", DEPT, employeeRole);
        manager = createUser("leave_manager", DEPT, employeeRole, managerRole);
        otherManager = createUser("leave_other_manager", "다른팀", employeeRole, managerRole);
        admin = createUser("leave_admin", DEPT, findOrCreateRole("ROLE_ADMIN", "관리자"));
    }

    @AfterEach
    void tearDown() {
        // 봇 알림으로 생긴 1:1 방을 지운다 (메시지·참여자는 FK CASCADE)
        userRepository.findByUsername(MessengerService.BOT_USERNAME).ifPresent(bot -> {
            for (User u : new User[] {employee, manager, otherManager, admin}) {
                roomRepository.findByDirectKey(ChatRoom.directKeyOf(bot.getId(), u.getId())).ifPresent(roomRepository::delete);
            }
        });
        deleteUser(employee);
        deleteUser(manager);
        deleteUser(otherManager);
        deleteUser(admin);
    }

    @Test
    void 직원의_연차는_같은_부서_팀장_1차_관리자_2차_승인을_거쳐_승인되고_잔여가_줄어든다() throws Exception {
        String emp = login(employee.getUsername());
        String mgr = login(manager.getUsername());
        String other = login(otherManager.getUsername());
        String adm = login(admin.getUsername());

        // 잔여 15일에서 시작
        mockMvc.perform(get("/api/intranet/leaves/balance").param("year", "2099").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.granted").value(15.0))
                .andExpect(jsonPath("$.remaining").value(15.0));

        // 2099-03-10(화)~11(수) 연차 2일 신청 → 팀장 차례, 잔여는 대기분을 미리 뺀 13일
        long id = request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2099-03-10\",\"endDate\":\"2099-03-11\",\"reason\":\"가족 행사\"}");
        mockMvc.perform(get("/api/intranet/leaves/balance").param("year", "2099").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.pending").value(2.0))
                .andExpect(jsonPath("$.pendingCount").value(1))
                .andExpect(jsonPath("$.remaining").value(13.0));
        // 사유가 없으면 400
        mockMvc.perform(post("/api/intranet/leaves").header("Authorization", "Bearer " + emp).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"ANNUAL\",\"startDate\":\"2099-05-04\",\"endDate\":\"2099-05-04\",\"reason\":\" \"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/intranet/leaves").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.content[0].id").value(id))
                .andExpect(jsonPath("$.content[0].status").value("PENDING"))
                .andExpect(jsonPath("$.content[0].step").value("TEAM_LEAD"))
                .andExpect(jsonPath("$.content[0].days").value(2.0))
                .andExpect(jsonPath("$.content[0].cancelable").value(true));

        // 결정권자에게는 봇 알림이 가지 않는다 (왼쪽 "알림" 카드로 본다). 봇 방은 늘 있지만 비어 있다
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + mgr))
                .andExpect(jsonPath("$[?(@.bot == true)].lastMessage").value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.nullValue())));

        // 겹치는 기간은 거절
        mockMvc.perform(post("/api/intranet/leaves").header("Authorization", "Bearer " + emp).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"ANNUAL\",\"startDate\":\"2099-03-11\",\"endDate\":\"2099-03-12\",\"reason\":\"겹침\"}"))
                .andExpect(status().isBadRequest());

        // 다른 부서 팀장·관리자·본인은 1차 승인 못 함. 같은 부서 팀장 승인함에만 보인다
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + other)).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + adm)).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + emp)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/intranet/leaves/approvals").header("Authorization", "Bearer " + mgr))
                .andExpect(jsonPath("$[?(@.id == %d)].requesterName".formatted(id)).value(employee.getFullName()));
        mockMvc.perform(get("/api/intranet/leaves/approvals").header("Authorization", "Bearer " + other))
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(id)).isEmpty());

        // 팀장 1차 승인 → 관리자 차례. 아직 잔여는 그대로(대기)
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + mgr)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"확인\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.step").value("ADMIN"))
                .andExpect(jsonPath("$.teamLeadName").value(manager.getFullName()))
                .andExpect(jsonPath("$.teamLeadNote").value("확인"));
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + mgr)).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/intranet/leaves/approvals").header("Authorization", "Bearer " + adm))
                .andExpect(jsonPath("$[?(@.id == %d)].step".formatted(id)).value("ADMIN"));

        // 관리자 2차(최종) 승인 → APPROVED, 사용 2일
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + adm))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.step").value("DONE"))
                .andExpect(jsonPath("$.adminName").value(admin.getFullName()));
        mockMvc.perform(get("/api/intranet/leaves/balance").param("year", "2099").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.used").value(2.0))
                .andExpect(jsonPath("$.pending").value(0.0))
                .andExpect(jsonPath("$.approvedCount").value(1))
                .andExpect(jsonPath("$.remaining").value(13.0));

        // STAR Bot: 신청자에게 팀장 1차 → 관리자 최종 승인 알림이 차례로 온다. 봇 방에는 답장할 수 없다
        MvcResult empRooms = mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$[?(@.bot == true)].lastMessage").value(org.hamcrest.Matchers.hasItem(org.hamcrest.Matchers.containsString("최종 승인 되었습니다"))))
                .andReturn();
        long botRoomId = -1;
        for (var node : objectMapper.readTree(empRooms.getResponse().getContentAsString())) {
            if (node.get("bot").asBoolean()) botRoomId = node.get("id").asLong();
        }
        mockMvc.perform(get("/api/intranet/chat/rooms/" + botRoomId + "/messages").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$[0].content").value(org.hamcrest.Matchers.containsString("팀장 승인 - 완료")))
                .andExpect(jsonPath("$[0].content").value(org.hamcrest.Matchers.containsString("최종 승인 - 대기")))
                .andExpect(jsonPath("$[0].senderName").value("STAR Bot"))
                .andExpect(jsonPath("$[1].content").value(org.hamcrest.Matchers.containsString("최종 승인 - 완료")));
        mockMvc.perform(post("/api/intranet/chat/rooms/" + botRoomId + "/messages").header("Authorization", "Bearer " + emp)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"content\":\"고마워\"}"))
                .andExpect(status().isForbidden());

        // 승인된 휴가는 근태 월별 표에 실린다
        mockMvc.perform(get("/api/intranet/attendance/records").param("month", "2099-03").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.leaves[0].id").value(id))
                .andExpect(jsonPath("$.leaves[0].type").value("ANNUAL"));

        // 시작 전이라 취소할 수 있고, 연차가 돌아온다
        mockMvc.perform(delete("/api/intranet/leaves/" + id).header("Authorization", "Bearer " + emp))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELED"));
        mockMvc.perform(get("/api/intranet/leaves/balance").param("year", "2099").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.used").value(0.0))
                .andExpect(jsonPath("$.remaining").value(15.0));
    }

    @Test
    void 반차는_0_5일이고_반려에는_사유가_필요하며_팀장_본인_신청은_관리자_승인만_받는다() throws Exception {
        String emp = login(employee.getUsername());
        String mgr = login(manager.getUsername());
        String adm = login(admin.getUsername());

        long half = request(emp, "{\"type\":\"HALF_AM\",\"startDate\":\"2099-03-12\",\"reason\":\"병원\"}");
        mockMvc.perform(get("/api/intranet/leaves").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.content[0].days").value(0.5))
                .andExpect(jsonPath("$.content[0].endDate").value("2099-03-12"));
        // 사유 없는 반려는 400, 사유가 있으면 REJECTED 로 끝나고 연차는 그대로
        mockMvc.perform(post("/api/intranet/leaves/" + half + "/reject").header("Authorization", "Bearer " + mgr)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\" \"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/intranet/leaves/" + half + "/reject").header("Authorization", "Bearer " + mgr)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"그날 발표가 있습니다\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.teamLeadNote").value("그날 발표가 있습니다"))
                .andExpect(jsonPath("$.cancelable").value(false));
        // STAR Bot: 반려 알림에 사유가 실린다
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$[?(@.bot == true)].lastMessage").value(org.hamcrest.Matchers.hasItem(org.hamcrest.Matchers.containsString("팀장 승인 - 반려"))));
        mockMvc.perform(get("/api/intranet/leaves/balance").param("year", "2099").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.remaining").value(15.0));

        // 병가는 연차를 쓰지 않지만 승인 대기 건수에는 들어간다
        request(emp, "{\"type\":\"SICK\",\"startDate\":\"2099-03-13\",\"endDate\":\"2099-03-13\",\"reason\":\"감기\"}");
        mockMvc.perform(get("/api/intranet/leaves/balance").param("year", "2099").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.pending").value(0.0))
                .andExpect(jsonPath("$.pendingCount").value(1));

        // 팀장의 신청은 바로 관리자 차례. 본인은 승인 못 하고, 관리자가 승인하면 끝
        long mine = request(mgr, "{\"type\":\"ANNUAL\",\"startDate\":\"2099-03-17\",\"endDate\":\"2099-03-17\",\"reason\":\"개인 사정\"}");
        mockMvc.perform(get("/api/intranet/leaves").header("Authorization", "Bearer " + mgr))
                .andExpect(jsonPath("$.content[0].step").value("ADMIN"));
        mockMvc.perform(post("/api/intranet/leaves/" + mine + "/approve").header("Authorization", "Bearer " + mgr)).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/intranet/leaves/" + mine + "/approve").header("Authorization", "Bearer " + adm))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.teamLeadName").isEmpty());

        // 남은 연차보다 많이는 못 쓴다 (15일 중 1일 사용, 20 평일 신청)
        mockMvc.perform(post("/api/intranet/leaves").header("Authorization", "Bearer " + mgr).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"ANNUAL\",\"startDate\":\"2099-04-01\",\"endDate\":\"2099-04-28\",\"reason\":\"장기 휴가\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 일정표_달력에는_내_휴가는_대기_중에도_보이고_남의_대기는_보이지_않는다() throws Exception {
        String emp = login(employee.getUsername());
        request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2026-11-02\",\"endDate\":\"2026-11-03\",\"reason\":\"가족 여행\"}");

        // 신청자 본인: 승인 전에도 달력에 보인다. 사유는 내려주지 않는다
        mockMvc.perform(get("/api/intranet/leaves/calendar")
                        .param("from", "2026-11-01").param("to", "2026-11-30")
                        .header("Authorization", "Bearer " + emp))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].status").value("PENDING"))
                .andExpect(jsonPath("$[0].mine").value(true))
                .andExpect(jsonPath("$[0].userName").value(employee.getFullName()))
                .andExpect(jsonPath("$[0].reason").doesNotExist());

        // 같은 부서 사람도, 다른 부서 사람도 남의 "대기 중" 휴가는 보지 않는다
        mockMvc.perform(get("/api/intranet/leaves/calendar")
                        .param("from", "2026-11-01").param("to", "2026-11-30")
                        .header("Authorization", "Bearer " + login(manager.getUsername())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/intranet/leaves/calendar")
                        .param("from", "2026-11-01").param("to", "2026-11-30")
                        .header("Authorization", "Bearer " + login(otherManager.getUsername())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void 관리자는_부서와_상관없이_승인된_휴가를_달력에서_보고_남의_대기는_보지_않는다() throws Exception {
        // 다른 부서 팀장의 휴가를 관리자가 최종 승인한다 (팀장 신청은 관리자 승인만 거친다)
        String other = login(otherManager.getUsername());
        String adm = login(admin.getUsername());
        long approvedId = request(other, "{\"type\":\"ANNUAL\",\"startDate\":\"2026-11-02\",\"endDate\":\"2026-11-03\",\"reason\":\"출장 후 휴식\"}");
        mockMvc.perform(post("/api/intranet/leaves/" + approvedId + "/approve").header("Authorization", "Bearer " + adm))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));

        // 같은 기간에 같은 부서 직원이 낸 대기 중 신청
        String emp = login(employee.getUsername());
        request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2026-11-04\",\"endDate\":\"2026-11-04\",\"reason\":\"개인 사정\"}");

        // 관리자: 다른 부서의 승인된 휴가는 보이고, 남의 대기 중 신청은 보이지 않는다
        mockMvc.perform(get("/api/intranet/leaves/calendar")
                        .param("from", "2026-11-01").param("to", "2026-11-30")
                        .header("Authorization", "Bearer " + adm))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(approvedId))
                .andExpect(jsonPath("$[0].department").value("다른팀"))
                .andExpect(jsonPath("$[0].mine").value(false));

        // 일반 직원: 다른 부서의 승인된 휴가는 보이지 않고, 자기 신청만 보인다
        mockMvc.perform(get("/api/intranet/leaves/calendar")
                        .param("from", "2026-11-01").param("to", "2026-11-30")
                        .header("Authorization", "Bearer " + emp))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].mine").value(true));
    }

    @Test
    void 달력_기간이_거꾸로거나_너무_길면_400_이다() throws Exception {
        String emp = login(employee.getUsername());

        mockMvc.perform(get("/api/intranet/leaves/calendar")
                        .param("from", "2026-11-30").param("to", "2026-11-01")
                        .header("Authorization", "Bearer " + emp))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/intranet/leaves/calendar")
                        .param("from", "2026-01-01").param("to", "2026-12-31")
                        .header("Authorization", "Bearer " + emp))
                .andExpect(status().isBadRequest());
    }

    private long request(String token, String json) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/intranet/leaves")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
    }

    @Test
    void 휴가_승인_반려_결과는_신청자의_알림으로_쌓이고_읽으면_사라진다() throws Exception {
        String emp = login(employee.getUsername());
        String mgr = login(manager.getUsername());
        String adm = login(admin.getUsername());
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + emp))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());

        // 2099-06-02(화)~03(수) 연차 → 팀장 1차 승인 → 신청자에게 "휴가 1차 승인"
        long id = request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2099-06-02\",\"endDate\":\"2099-06-03\",\"reason\":\"여행\"}");
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + mgr)).andExpect(status().isOk());
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].type").value("LEAVE_TEAM_APPROVED"))
                .andExpect(jsonPath("$[0].title").value("휴가 1차 승인"))
                .andExpect(jsonPath("$[0].body").value(org.hamcrest.Matchers.startsWith("연차 2일 · 2099-06-02 ~ 2099-06-03")))
                .andExpect(jsonPath("$[0].link").value("/intranet/attendance/leave"));
        // 결정한 팀장 본인에게는 쌓이지 않는다
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + mgr))
                .andExpect(jsonPath("$").isEmpty());

        // 관리자 최종 승인 → 최신 알림이 위
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + adm)).andExpect(status().isOk());
        MvcResult listed = mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].type").value("LEAVE_APPROVED"))
                .andExpect(jsonPath("$[0].title").value("휴가 최종 승인"))
                .andReturn();
        long latest = objectMapper.readTree(listed.getResponse().getContentAsString()).get(0).get("id").asLong();

        // 남의 알림은 읽음 처리할 수 없고, 본인이 읽으면 목록에서 빠진다
        mockMvc.perform(post("/api/intranet/notifications/" + latest + "/read").header("Authorization", "Bearer " + mgr))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/intranet/notifications/" + latest + "/read").header("Authorization", "Bearer " + emp))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].type").value("LEAVE_TEAM_APPROVED"));

        // 반려는 사유와 함께 남긴다 (2099-06-09 화, 하루)
        long second = request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2099-06-09\",\"endDate\":\"2099-06-09\",\"reason\":\"병원\"}");
        mockMvc.perform(post("/api/intranet/leaves/" + second + "/reject").header("Authorization", "Bearer " + mgr)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"마감 주간\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$[0].type").value("LEAVE_REJECTED"))
                .andExpect(jsonPath("$[0].body").value("연차 1일 · 2099-06-09\n사유: 마감 주간"));

        // 모두 읽음
        mockMvc.perform(post("/api/intranet/notifications/read-all").header("Authorization", "Bearer " + emp))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.updated").value(2));
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void STAR_Bot_방과_알림_카드의_휴가_알림은_어느_쪽에서_읽어도_함께_읽음이_된다() throws Exception {
        String emp = login(employee.getUsername());
        String mgr = login(manager.getUsername());
        String adm = login(admin.getUsername());

        // 2099-07-07(화)~08(수) 연차 → 팀장 1차 승인: 봇 메시지 1건 + 카드 알림 1건
        long id = request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2099-07-07\",\"endDate\":\"2099-07-08\",\"reason\":\"여행\"}");
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + mgr)).andExpect(status().isOk());
        long botRoomId = botRoomId(emp);
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.length()").value(1));
        expectBotUnread(emp, 1);

        // 1) 채팅에서 봇 방을 읽으면 카드 알림도 읽음이 된다. 새 메시지 없이 다시 조회해도 그대로
        mockMvc.perform(get("/api/intranet/chat/rooms/" + botRoomId + "/messages").header("Authorization", "Bearer " + emp)).andExpect(status().isOk());
        mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + emp)).andExpect(jsonPath("$").isEmpty());
        mockMvc.perform(get("/api/intranet/chat/rooms/" + botRoomId + "/messages").header("Authorization", "Bearer " + emp)).andExpect(status().isOk());
        expectBotUnread(emp, 0);

        // 2) 관리자 최종 승인 → 카드에서 그 알림을 읽으면(마지막 휴가 알림) 봇 방도 읽음
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + adm)).andExpect(status().isOk());
        expectBotUnread(emp, 1);
        mockMvc.perform(post("/api/intranet/notifications/" + latestNotificationId(emp) + "/read").header("Authorization", "Bearer " + emp))
                .andExpect(status().isNoContent());
        expectBotUnread(emp, 0);

        // 3) 휴가 알림이 둘 남았을 때 하나만 읽으면 봇 방은 그대로, "모두 읽음"을 하면 함께 읽음 (07-14 화, 07-21 화 반려)
        long second = request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2099-07-14\",\"endDate\":\"2099-07-14\",\"reason\":\"병원\"}");
        long third = request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2099-07-21\",\"endDate\":\"2099-07-21\",\"reason\":\"이사\"}");
        for (long leave : new long[] {second, third}) {
            mockMvc.perform(post("/api/intranet/leaves/" + leave + "/reject").header("Authorization", "Bearer " + mgr)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"마감 주간\"}"))
                    .andExpect(status().isOk());
        }
        expectBotUnread(emp, 2);
        mockMvc.perform(post("/api/intranet/notifications/" + latestNotificationId(emp) + "/read").header("Authorization", "Bearer " + emp))
                .andExpect(status().isNoContent());
        expectBotUnread(emp, 2);
        mockMvc.perform(post("/api/intranet/notifications/read-all").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.updated").value(1));
        expectBotUnread(emp, 0);
    }

    @Test
    void 내가_낸_진행_중_휴가_신청은_승인_단계와_함께_보이고_끝나거나_취소하면_빠진다() throws Exception {
        String emp = login(employee.getUsername());
        String mgr = login(manager.getUsername());
        String adm = login(admin.getUsername());
        mockMvc.perform(get("/api/intranet/leaves/pending").header("Authorization", "Bearer " + emp))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());

        // 2099-08-04(화)~05(수) 연차 → 팀장 차례
        long id = request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2099-08-04\",\"endDate\":\"2099-08-05\",\"reason\":\"여행\"}");
        mockMvc.perform(get("/api/intranet/leaves/pending").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(id))
                .andExpect(jsonPath("$[0].step").value("TEAM_LEAD"))
                .andExpect(jsonPath("$[0].teamLeadName").value(org.hamcrest.Matchers.nullValue()));
        // 남의 진행 중 신청은 내 현황에 보이지 않는다
        mockMvc.perform(get("/api/intranet/leaves/pending").header("Authorization", "Bearer " + mgr))
                .andExpect(jsonPath("$").isEmpty());

        // 팀장 1차 승인 → 관리자 차례, 승인한 팀장 이름이 붙는다
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + mgr)).andExpect(status().isOk());
        mockMvc.perform(get("/api/intranet/leaves/pending").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$[0].step").value("ADMIN"))
                .andExpect(jsonPath("$[0].teamLeadName").value(manager.getFullName()));

        // 최종 승인되면 빠진다
        mockMvc.perform(post("/api/intranet/leaves/" + id + "/approve").header("Authorization", "Bearer " + adm)).andExpect(status().isOk());
        mockMvc.perform(get("/api/intranet/leaves/pending").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$").isEmpty());

        // 취소해도 빠진다 (2099-08-11 화)
        long second = request(emp, "{\"type\":\"ANNUAL\",\"startDate\":\"2099-08-11\",\"endDate\":\"2099-08-11\",\"reason\":\"병원\"}");
        mockMvc.perform(get("/api/intranet/leaves/pending").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$.length()").value(1));
        mockMvc.perform(delete("/api/intranet/leaves/" + second).header("Authorization", "Bearer " + emp)).andExpect(status().isOk());
        mockMvc.perform(get("/api/intranet/leaves/pending").header("Authorization", "Bearer " + emp))
                .andExpect(jsonPath("$").isEmpty());
    }

    private long botRoomId(String token) throws Exception {
        MvcResult rooms = mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + token)).andReturn();
        for (var room : objectMapper.readTree(rooms.getResponse().getContentAsString())) {
            if (room.get("bot").asBoolean()) return room.get("id").asLong();
        }
        throw new AssertionError("STAR Bot 방이 없습니다");
    }

    private void expectBotUnread(String token, int count) throws Exception {
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$[?(@.bot == true)].unreadCount").value(org.hamcrest.Matchers.contains(count)));
    }

    private long latestNotificationId(String token) throws Exception {
        MvcResult listed = mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + token)).andReturn();
        return objectMapper.readTree(listed.getResponse().getContentAsString()).get(0).get("id").asLong();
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

    private User createUser(String username, String department, Role... roles) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_fullname")
                .email(username + "@example.com")
                .department(department)
                .build();
        userRepository.save(user);
        for (Role role : roles) {
            userRoleRepository.save(new UserRole(user, role));
        }
        return user;
    }

    private void deleteUser(User user) {
        userRepository.findByUsername(user.getUsername()).ifPresent(found -> {
            leaveRepository.deleteAll(leaveRepository.findAllByUserId(found.getId()));
            balanceRepository.deleteAll(balanceRepository.findAllByIdUserId(found.getId()));
            userRoleRepository.deleteAll(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
