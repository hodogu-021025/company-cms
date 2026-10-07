package com.company.cms;

import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.messenger.entity.ChatRoomType;
import com.company.cms.domain.messenger.repository.ChatMessageRepository;
import com.company.cms.domain.messenger.repository.ChatRoomRepository;
import com.company.cms.domain.messenger.service.MessengerService;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
import com.company.cms.domain.stream.service.IntranetStreamRegistry;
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
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 2단계: 데이터가 바뀌면 실제 스트림 연결에 신호가 도착하는지 (docs/sse-migration.md 5절, 10절).
// MockMvc 는 스트림을 읽지 못하므로 진짜 포트로 연결해 읽는다. 유지 신호가 끼어들지 않게 간격을 길게 둔다.
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "intranet.stream.heartbeat-ms=600000")
@AutoConfigureMockMvc
class IntranetStreamSignalTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final String DEPT = "신호테스트팀";
    private static final Duration WAIT = Duration.ofSeconds(10);
    // 오지 않아야 하는 신호를 이만큼 기다린다
    private static final Duration QUIET = Duration.ofMillis(800);
    private static final String END = "<end>";

    @LocalServerPort
    private int port;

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
    @Autowired
    private IntranetStreamRegistry streamRegistry;
    @Autowired
    private ChatRoomRepository roomRepository;
    @Autowired
    private ChatMessageRepository messageRepository;
    @Autowired
    private ApplicationEventPublisher eventPublisher;
    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private com.company.cms.domain.attendance.service.AttendanceService attendanceService;
    @Autowired
    private com.company.cms.domain.attendance.repository.AttendanceRecordRepository attendanceRecordRepository;
    @Autowired
    private java.time.Clock clock;

    private final HttpClient httpClient = HttpClient.newBuilder().connectTimeout(WAIT).build();
    private final List<Stream<String>> openStreams = new ArrayList<>();
    private final List<Long> createdMessageIds = new ArrayList<>();

    private User alice;
    private User bob;
    private User carol;
    private User manager;
    private User otherManager;
    private User admin;

    @BeforeEach
    void setUp() {
        Role employeeRole = findOrCreateRole("ROLE_EMPLOYEE", "사원");
        Role managerRole = findOrCreateRole("ROLE_MANAGER", "팀장");
        alice = createUser("signal_alice", DEPT, employeeRole);
        bob = createUser("signal_bob", DEPT, employeeRole);
        carol = createUser("signal_carol", "다른팀", employeeRole);
        manager = createUser("signal_manager", DEPT, employeeRole, managerRole);
        otherManager = createUser("signal_other_manager", "다른팀", employeeRole, managerRole);
        admin = createUser("signal_admin", DEPT, findOrCreateRole("ROLE_ADMIN", "관리자"));
    }

    @AfterEach
    void tearDown() {
        openStreams.forEach(Stream::close);
        createdMessageIds.forEach(messageRepository::deleteById);
        for (User user : new User[] {alice, bob, carol, manager, otherManager, admin}) {
            streamRegistry.closeUser(user.getId(), IntranetStreamRegistry.CloseReason.SHUTDOWN);
        }
        roomRepository.findByDirectKey(ChatRoom.directKeyOf(alice.getId(), bob.getId())).ifPresent(roomRepository::delete);
        userRepository.findByUsername(MessengerService.BOT_USERNAME).ifPresent(bot -> {
            for (User user : new User[] {alice, bob, carol, manager, otherManager, admin}) {
                roomRepository.findByDirectKey(ChatRoom.directKeyOf(bot.getId(), user.getId())).ifPresent(roomRepository::delete);
            }
        });
        for (User user : new User[] {alice, bob, carol, manager, otherManager, admin}) {
            deleteUser(user);
        }
    }

    @Test
    void 메시지를_보내면_1초_안에_참여자_연결에만_chat_신호가_간다() throws Exception {
        String aliceToken = login(alice);
        long roomId = openDirect(aliceToken, bob.getId());
        BlockingQueue<String> bobFrames = connect(bob);
        BlockingQueue<String> carolFrames = connect(carol);

        long sentAt = System.nanoTime();
        mockMvc.perform(post("/api/intranet/chat/rooms/" + roomId + "/messages")
                        .header("Authorization", "Bearer " + aliceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"점심 같이 먹어요\"}"))
                .andExpect(status().isCreated());

        assertEquals("event:chat data:{\"roomId\":" + roomId + ",\"broadcast\":false}", poll(bobFrames));
        long elapsedMs = Duration.ofNanos(System.nanoTime() - sentAt).toMillis();
        assertTrue(elapsedMs < 1000, "신호 도착까지 " + elapsedMs + "ms");
        // 방에 없는 사람에게는 가지 않는다
        assertNull(pollQuietly(carolFrames));
    }

    @Test
    void 롤백된_작업의_신호는_보내지_않고_커밋된_작업만_보낸다() throws Exception {
        BlockingQueue<String> bobFrames = connect(bob);
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);

        transaction.executeWithoutResult(status -> {
            eventPublisher.publishEvent(IntranetStreamEvent.chat(List.of(bob.getId()), 991L));
            status.setRollbackOnly();
        });
        assertNull(pollQuietly(bobFrames));

        transaction.executeWithoutResult(status -> eventPublisher.publishEvent(IntranetStreamEvent.chat(List.of(bob.getId()), 992L)));
        assertEquals("event:chat data:{\"roomId\":992,\"broadcast\":false}", poll(bobFrames));
    }

    @Test
    void 공지_방_메시지는_참여자를_따지지_않고_연결된_직원_전원에게_흩어_재조회_표시와_함께_간다() throws Exception {
        long companyRoomId = roomRepository.findFirstByType(ChatRoomType.COMPANY).orElseThrow().getId();
        BlockingQueue<String> bobFrames = connect(bob);
        BlockingQueue<String> carolFrames = connect(carol);

        MvcResult sent = mockMvc.perform(post("/api/intranet/chat/rooms/" + companyRoomId + "/messages")
                        .header("Authorization", "Bearer " + login(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"오늘 전체 회의는 3시입니다\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        createdMessageIds.add(objectMapper.readTree(sent.getResponse().getContentAsString()).get("id").asLong());

        String expected = "event:chat data:{\"roomId\":" + companyRoomId + ",\"broadcast\":true}";
        assertEquals(expected, poll(bobFrames));
        assertEquals(expected, poll(carolFrames));
    }

    @Test
    void 휴가_신청은_신청자와_같은_부서_팀장과_관리자에게만_notifications_신호를_보낸다() throws Exception {
        BlockingQueue<String> aliceFrames = connect(alice);
        BlockingQueue<String> managerFrames = connect(manager);
        BlockingQueue<String> adminFrames = connect(admin);
        BlockingQueue<String> otherManagerFrames = connect(otherManager);

        // 2099-09-01(화) 연차
        mockMvc.perform(post("/api/intranet/leaves")
                        .header("Authorization", "Bearer " + login(alice))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"ANNUAL\",\"startDate\":\"2099-09-01\",\"endDate\":\"2099-09-01\",\"reason\":\"병원\"}"))
                .andExpect(status().isCreated());

        String expected = "event:notifications data:{\"broadcast\":true}";
        assertEquals(expected, poll(aliceFrames));
        assertEquals(expected, poll(managerFrames));
        assertEquals(expected, poll(adminFrames));
        assertNull(pollQuietly(otherManagerFrames));
    }

    @Test
    void 근태가_바뀌면_본인_연결에만_attendance_신호가_가고_자동_퇴근도_알린다() throws Exception {
        BlockingQueue<String> aliceFrames = connect(alice);
        BlockingQueue<String> bobFrames = connect(bob);
        LocalDate today = LocalDate.now(clock);

        // 출근 (근무 종료 뒤 출근은 받지 않으므로 오전 시각으로 부른다)
        attendanceService.clockIn(alice.getId(), today.atTime(9, 0));
        assertEquals("event:attendance data:{\"broadcast\":false}", poll(aliceFrames));
        assertNull(pollQuietly(bobFrames));

        // 18:00 자동 퇴근도 페이지를 켜 둔 본인에게 알린다
        attendanceService.autoClockOut(today.atTime(18, 0));
        assertEquals("event:attendance data:{\"broadcast\":false}", poll(aliceFrames));
        assertNull(pollQuietly(bobFrames));
    }

    private long openDirect(String token, Long otherUserId) throws Exception {
        MvcResult opened = mockMvc.perform(post("/api/intranet/chat/rooms/direct")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\": " + otherUserId + "}"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(opened.getResponse().getContentAsString()).get("id").asLong();
    }

    // 티켓을 받아 연결하고, 첫 connected 주석까지 확인한 뒤 이후 신호를 받는 큐를 돌려준다
    private BlockingQueue<String> connect(User user) throws Exception {
        MvcResult issued = mockMvc.perform(post("/api/intranet/stream/ticket").header("Authorization", "Bearer " + login(user)))
                .andExpect(status().isOk())
                .andReturn();
        String ticket = objectMapper.readTree(issued.getResponse().getContentAsString()).get("ticket").asText();
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/intranet/stream?ticket=" + ticket))
                .header("Accept", "text/event-stream")
                .GET()
                .build();
        HttpResponse<Stream<String>> response = httpClient.send(request, HttpResponse.BodyHandlers.ofLines());
        assertEquals(200, response.statusCode());
        Stream<String> lines = response.body();
        openStreams.add(lines);
        BlockingQueue<String> frames = drainInBackground(lines);
        assertEquals(":connected", poll(frames));
        return frames;
    }

    // 빈 줄로 끝나는 한 이벤트를 "필드:값" 들을 공백으로 이은 한 줄로 읽는다. 스트림이 끝나면 END
    private static String nextFrame(Iterator<String> lines) {
        StringBuilder frame = new StringBuilder();
        while (lines.hasNext()) {
            String line = lines.next();
            if (line.isEmpty()) {
                if (!frame.isEmpty()) return frame.toString();
                continue;
            }
            if (!frame.isEmpty()) frame.append(' ');
            frame.append(line);
        }
        return frame.isEmpty() ? END : frame.toString();
    }

    private static BlockingQueue<String> drainInBackground(Stream<String> lines) {
        BlockingQueue<String> frames = new LinkedBlockingQueue<>();
        Thread reader = new Thread(() -> {
            Iterator<String> iterator = lines.iterator();
            try {
                String frame;
                do {
                    frame = nextFrame(iterator);
                    frames.add(frame);
                } while (!frame.equals(END));
            } catch (RuntimeException e) {
                frames.add(END);
            }
        }, "sse-signal-test-reader");
        reader.setDaemon(true);
        reader.start();
        return frames;
    }

    private static String poll(BlockingQueue<String> frames) throws InterruptedException {
        String frame = frames.poll(WAIT.toMillis(), TimeUnit.MILLISECONDS);
        if (frame == null) fail("스트림에서 신호가 오지 않았습니다.");
        return frame;
    }

    // 오지 않아야 하는 신호: 잠시 기다려 온 것이 있으면 돌려준다 (없으면 null)
    private static String pollQuietly(BlockingQueue<String> frames) throws InterruptedException {
        return frames.poll(QUIET.toMillis(), TimeUnit.MILLISECONDS);
    }

    private String login(User user) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(user.getUsername(), RAW_PASSWORD))))
                .andExpect(status().isOk())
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
            attendanceRecordRepository.deleteAll(attendanceRecordRepository.findAllByUserId(found.getId()));
            userRoleRepository.deleteAllInBatch(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
