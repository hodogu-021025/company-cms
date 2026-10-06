package com.company.cms;

import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.messenger.repository.ChatRoomRepository;
import com.company.cms.domain.user.dto.LoginRequest;
import com.company.cms.domain.user.entity.Role;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.entity.UserRole;
import com.company.cms.domain.user.repository.RoleRepository;
import com.company.cms.domain.user.repository.UserRepository;
import com.company.cms.domain.user.repository.UserRoleRepository;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 사내 채팅 API 가 요청 한 번에 SQL 을 몇 번 보내는지 센다. 채팅은 몇 초마다 읽는 화면이라 쿼리 수가 곧 서버 부담이고,
// DB 가 멀리 있을 때(예전 Aiven, 지금도 개발 PC 의 SSH 터널)는 곧 화면 로딩 시간이다. 상한을 넘으면 누군가 N+1 을 다시 넣은 것이다.
@SpringBootTest
@AutoConfigureMockMvc
// 통계 수집은 이 클래스에서만 켠다. 그래서 컨텍스트가 하나 더 뜨지만, test 프로필 전체에 켜면 모든 테스트가
// 쿼리마다 통계 비용을 진다. 둘 중 무엇이 빠른지는 이 PC에서 측정 편차가 커서 가리지 못했고, 범위가 좁은 쪽을 택했다
@TestPropertySource(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
class MessengerQueryCountTest {

    private static final String RAW_PASSWORD = "test1234!";
    private static final int ROOMS = 4;

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private EntityManagerFactory entityManagerFactory;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private UserRoleRepository userRoleRepository;
    @Autowired
    private ChatRoomRepository roomRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private com.company.cms.domain.messenger.service.MessengerService messengerService;

    private User me;
    private final List<User> others = new ArrayList<>();
    private Statistics statistics;

    @BeforeEach
    void setUp() {
        Role employeeRole = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        me = createUser("chat_qc_me", employeeRole);
        for (int i = 0; i < ROOMS; i++) others.add(createUser("chat_qc_other_" + i, employeeRole));
        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
    }

    @AfterEach
    void tearDown() {
        // 목록을 열면 자동으로 생기는 STAR Bot 방
        userRepository.findByUsername(com.company.cms.domain.messenger.service.MessengerService.BOT_USERNAME)
                .flatMap(bot -> roomRepository.findByDirectKey(ChatRoom.directKeyOf(bot.getId(), me.getId())))
                .ifPresent(roomRepository::delete);
        for (User other : others) {
            roomRepository.findByDirectKey(ChatRoom.directKeyOf(me.getId(), other.getId())).ifPresent(roomRepository::delete);
            deleteUser(other);
        }
        deleteUser(me);
    }

    @Test
    void 채팅_API_는_방_수와_무관하게_적은_쿼리로_답한다() throws Exception {
        String myToken = login(me.getUsername());
        // 1:1 방 4개를 만들고 각 방에서 상대가 메시지를 2개씩 보낸다 (내게는 안 읽음 8건)
        for (User other : others) {
            String otherToken = login(other.getUsername());
            MvcResult opened = mockMvc.perform(post("/api/intranet/chat/rooms/direct")
                            .header("Authorization", "Bearer " + otherToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"userId\": " + me.getId() + "}"))
                    .andExpect(status().isOk())
                    .andReturn();
            long roomId = objectMapper.readTree(opened.getResponse().getContentAsString()).get("id").asLong();
            for (int i = 0; i < 2; i++) {
                mockMvc.perform(post("/api/intranet/chat/rooms/" + roomId + "/messages")
                                .header("Authorization", "Bearer " + otherToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content("{\"content\": \"메시지 " + i + "\"}"))
                        .andExpect(status().isCreated());
            }
        }
        // 전체 방 참여까지 끝낸 뒤부터 잰다
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + myToken)).andExpect(status().isOk());
        long firstRoomId = roomRepository.findByDirectKey(ChatRoom.directKeyOf(me.getId(), others.get(0).getId())).orElseThrow().getId();

        long rooms = count(() -> mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + myToken)).andExpect(status().isOk()));
        long unread = count(() -> mockMvc.perform(get("/api/intranet/chat/unread").header("Authorization", "Bearer " + myToken)).andExpect(status().isOk()));
        long users = count(() -> mockMvc.perform(get("/api/intranet/chat/users").header("Authorization", "Bearer " + myToken)).andExpect(status().isOk()));
        long messages = count(() -> mockMvc.perform(get("/api/intranet/chat/rooms/" + firstRoomId + "/messages").header("Authorization", "Bearer " + myToken)).andExpect(status().isOk()));
        long send = count(() -> mockMvc.perform(post("/api/intranet/chat/rooms/" + firstRoomId + "/messages")
                        .header("Authorization", "Bearer " + myToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"답장\"}"))
                .andExpect(status().isCreated()));

        System.out.printf("[chat query count] rooms(%d개)=%d unread=%d users=%d messages=%d send=%d%n", ROOMS + 1, rooms, unread, users, messages, send);

        // 로그인 필터의 사용자 조회 등 요청마다 드는 고정 비용을 포함한 상한. 방이 늘어도 늘지 않아야 한다.
        assertTrue(rooms <= 8, "rooms list: " + rooms + " queries");
        assertTrue(unread <= 4, "unread: " + unread + " queries");
        assertTrue(users <= 4, "users: " + users + " queries");
        assertTrue(messages <= 6, "messages: " + messages + " queries");
        assertTrue(send <= 7, "send: " + send + " queries");
    }

    @Test
    void STAR_Bot_방을_다시_폴링할_때는_알림_읽음_연동_쿼리가_붙지_않는다() throws Exception {
        String myToken = login(me.getUsername());
        // 방 목록을 열어 STAR Bot 방을 만들고, 봇이 휴가 알림을 하나 보낸다
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + myToken)).andExpect(status().isOk());
        messengerService.sendBotMessage(me.getId(), "[알림]\n휴가 신청 승인");
        Long botId = userRepository.findByUsername(com.company.cms.domain.messenger.service.MessengerService.BOT_USERNAME).orElseThrow().getId();
        long botRoomId = roomRepository.findByDirectKey(ChatRoom.directKeyOf(botId, me.getId())).orElseThrow().getId();

        // 처음 읽을 때: 읽은 위치가 움직였으니 휴가 알림 읽음 UPDATE 가 한 번 붙는다
        long firstRead = count(() -> mockMvc.perform(get("/api/intranet/chat/rooms/" + botRoomId + "/messages").header("Authorization", "Bearer " + myToken)).andExpect(status().isOk()));
        String[] firstQueries = statistics.getQueries();
        // 새 메시지 없이 다시 폴링: 연동 쿼리가 붙지 않아야 한다
        long poll = count(() -> mockMvc.perform(get("/api/intranet/chat/rooms/" + botRoomId + "/messages").header("Authorization", "Bearer " + myToken)).andExpect(status().isOk()));
        String[] pollQueries = statistics.getQueries();

        System.out.printf("[chat query count] botRoom firstRead=%d poll=%d%n", firstRead, poll);
        assertTrue(Arrays.stream(firstQueries).anyMatch(q -> q.contains("Notification")), "처음 읽으면 휴가 알림도 읽음 처리한다: " + Arrays.toString(firstQueries));
        assertTrue(Arrays.stream(pollQueries).noneMatch(q -> q.contains("Notification")), "폴링에는 알림 쿼리가 없어야 한다: " + Arrays.toString(pollQueries));
        assertTrue(firstRead <= 7, "bot room first read: " + firstRead + " queries");
        assertTrue(poll <= 6, "bot room poll: " + poll + " queries");
    }

    private interface Action {
        void run() throws Exception;
    }

    private long count(Action action) throws Exception {
        statistics.clear();
        action.run();
        // 어떤 HQL 이 나갔는지도 남긴다 (상한을 넘었을 때 무엇이 늘었는지 바로 보이게)
        System.out.println("[chat queries] " + String.join(" | ", statistics.getQueries()));
        return statistics.getPrepareStatementCount();
    }

    private String login(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(username, RAW_PASSWORD))))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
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
