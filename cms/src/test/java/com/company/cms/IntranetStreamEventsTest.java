package com.company.cms;

import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.messenger.repository.ChatRoomRepository;
import com.company.cms.domain.messenger.service.MessengerService;
import com.company.cms.domain.notification.entity.NotificationType;
import com.company.cms.domain.notification.service.NotificationService;
import com.company.cms.domain.stream.event.IntranetStreamEvent;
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
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 2단계: 어떤 요청이 신호를 내고, 어떤 요청은 내지 않아야 하는지 (docs/sse-migration.md 5.1절의 조건).
// 신호가 되풀이되거나(읽음) 쓸데없이 나가는(이미 있는 방·같은 고정 값) 것을 막는 조건을 발행된 이벤트로 확인한다.
@SpringBootTest
@AutoConfigureMockMvc
@RecordApplicationEvents
class IntranetStreamEventsTest {

    private static final String RAW_PASSWORD = "test1234!";

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private ApplicationEvents events;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private ChatRoomRepository roomRepository;
    @Autowired
    private NotificationService notificationService;

    private User alice;
    private User bob;

    @BeforeEach
    void setUp() {
        Role employeeRole = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        alice = createUser("events_alice", employeeRole);
        bob = createUser("events_bob", employeeRole);
    }

    @AfterEach
    void tearDown() {
        roomRepository.findByDirectKey(ChatRoom.directKeyOf(alice.getId(), bob.getId())).ifPresent(roomRepository::delete);
        userRepository.findByUsername(MessengerService.BOT_USERNAME).ifPresent(bot -> {
            for (User user : new User[] {alice, bob}) {
                roomRepository.findByDirectKey(ChatRoom.directKeyOf(bot.getId(), user.getId())).ifPresent(roomRepository::delete);
            }
        });
        deleteUser(alice);
        deleteUser(bob);
    }

    @Test
    void 새_1대1_방을_만들_때만_두_사람에게_알리고_이미_있는_방을_열면_알리지_않는다() throws Exception {
        String aliceToken = login(alice);
        long roomId = openDirect(aliceToken, bob.getId());
        assertEquals(List.of(IntranetStreamEvent.chat(List.of(alice.getId(), bob.getId()), roomId)), streamEvents());

        events.clear();
        openDirect(aliceToken, bob.getId());
        openDirect(login(bob), alice.getId());
        assertEquals(List.of(), streamEvents());
    }

    @Test
    void 메시지를_보내면_참여자_전원에게_알린다() throws Exception {
        String aliceToken = login(alice);
        long roomId = openDirect(aliceToken, bob.getId());
        events.clear();

        send(aliceToken, roomId, "안녕하세요");

        assertEquals(List.of(IntranetStreamEvent.chat(List.of(alice.getId(), bob.getId()), roomId)), streamEvents());
    }

    @Test
    void 읽은_위치가_앞으로_갈_때만_방_참여자_전원에게_알리고_새_메시지_없이_다시_조회하면_알리지_않는다() throws Exception {
        String aliceToken = login(alice);
        String bobToken = login(bob);
        long roomId = openDirect(aliceToken, bob.getId());
        send(bobToken, roomId, "회의 자료 올렸어요");
        events.clear();

        // 본인의 다른 탭 배지와, 보낸 사람(bob) 화면의 읽음 표시 숫자를 맞추기 위해 방 참여자 전원에게 알린다
        mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk());
        assertEquals(List.of(IntranetStreamEvent.chat(List.of(alice.getId(), bob.getId()), roomId)), streamEvents());

        events.clear();
        mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isOk());
        assertEquals(List.of(), streamEvents());
    }

    @Test
    void 상단_고정은_값이_바뀔_때만_본인에게_목록_수준으로_알린다() throws Exception {
        String aliceToken = login(alice);
        long roomId = openDirect(aliceToken, bob.getId());
        events.clear();

        mockMvc.perform(post("/api/intranet/chat/rooms/" + roomId + "/pin").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().is2xxSuccessful());
        assertEquals(List.of(IntranetStreamEvent.chat(List.of(alice.getId()), null)), streamEvents());

        events.clear();
        mockMvc.perform(post("/api/intranet/chat/rooms/" + roomId + "/pin").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().is2xxSuccessful());
        assertEquals(List.of(), streamEvents());
    }

    @Test
    void 알림을_읽으면_본인_알림_카드에_알리고_이미_읽은_알림은_알리지_않는다() throws Exception {
        String aliceToken = login(alice);
        notificationService.notify(alice.getId(), NotificationType.LEAVE_APPROVED, "휴가 최종 승인", "연차 1일 · 2099-09-01", "/intranet/attendance/leave");
        MvcResult listed = mockMvc.perform(get("/api/intranet/notifications").header("Authorization", "Bearer " + aliceToken)).andReturn();
        long notificationId = objectMapper.readTree(listed.getResponse().getContentAsString()).get(0).get("id").asLong();
        events.clear();

        mockMvc.perform(post("/api/intranet/notifications/" + notificationId + "/read").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isNoContent());
        assertEquals(1, streamEvents().stream().filter(e -> e.equals(IntranetStreamEvent.notifications(List.of(alice.getId()), false))).count());

        events.clear();
        mockMvc.perform(post("/api/intranet/notifications/" + notificationId + "/read").header("Authorization", "Bearer " + aliceToken))
                .andExpect(status().isNoContent());
        assertEquals(List.of(), streamEvents());
    }

    private List<IntranetStreamEvent> streamEvents() {
        return events.stream(IntranetStreamEvent.class).toList();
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

    private void send(String token, long roomId, String content) throws Exception {
        mockMvc.perform(post("/api/intranet/chat/rooms/" + roomId + "/messages")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("content", content))))
                .andExpect(status().isCreated());
    }

    private String login(User user) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(user.getUsername(), RAW_PASSWORD))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
    }

    private User createUser(String username, Role role) {
        User user = User.builder()
                .username(username)
                .passwordHash(passwordEncoder.encode(RAW_PASSWORD))
                .fullName(username + "_fullname")
                .email(username + "@example.com")
                .department("이벤트테스트팀")
                .build();
        userRepository.save(user);
        userRoleRepository.save(new UserRole(user, role));
        return user;
    }

    private void deleteUser(User user) {
        userRepository.findByUsername(user.getUsername()).ifPresent(found -> {
            userRoleRepository.deleteAllInBatch(userRoleRepository.findAll().stream()
                    .filter(ur -> ur.getUser().getId().equals(found.getId()))
                    .toList());
            userRepository.delete(found);
        });
    }
}
