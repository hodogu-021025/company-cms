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

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class MessengerControllerTest {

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
    private ChatRoomRepository roomRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User member;
    private User employeeA;
    private User employeeB;

    @BeforeEach
    void setUp() {
        member = createUser("chat_member", findOrCreateRole("ROLE_MEMBER", "회원"));
        employeeA = createUser("chat_employee_a", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
        employeeB = createUser("chat_employee_b", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
    }

    @AfterEach
    void tearDown() {
        // 1:1 방을 지우면 참여자·메시지는 FK CASCADE 로 함께 지워진다. 전체 방 참여 기록은 계정 삭제 때 CASCADE.
        roomRepository.findByDirectKey(ChatRoom.directKeyOf(employeeA.getId(), employeeB.getId())).ifPresent(roomRepository::delete);
        deleteUser(member);
        deleteUser(employeeA);
        deleteUser(employeeB);
    }

    @Test
    void 직원은_전체_방을_보고_동료와_1대1_대화를_주고받으며_안_읽은_수가_맞게_센다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());

        // 방 목록 첫 줄은 항상 전체 방
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].type").value("COMPANY"))
                .andExpect(jsonPath("$[0].name").value("전체"));

        // 대화 상대 목록에는 나는 빠지고 동료는 있고 회원은 없다
        mockMvc.perform(get("/api/intranet/chat/users").header("Authorization", "Bearer " + tokenA))
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(employeeA.getId())).doesNotExist())
                .andExpect(jsonPath("$[?(@.id == %d)].fullName".formatted(employeeB.getId())).value(employeeB.getFullName()))
                // B 는 아직 채팅을 연 적이 없다: 오프라인이고 마지막 접속은 로그인 시각으로 대신 보인다
                .andExpect(jsonPath("$[?(@.id == %d)].online".formatted(employeeB.getId())).value(false))
                .andExpect(jsonPath("$[?(@.id == %d)].lastSeenAt".formatted(employeeB.getId())).isNotEmpty())
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(member.getId())).doesNotExist());

        // A 가 B 와 1:1 방을 연다. 두 번 열어도 같은 방
        long roomId = openDirect(tokenA, employeeB.getId());
        long again = openDirect(tokenA, employeeB.getId());
        org.junit.jupiter.api.Assertions.assertEquals(roomId, again);

        // A 가 메시지를 보낸다
        MvcResult sent = mockMvc.perform(post("/api/intranet/chat/rooms/" + roomId + "/messages")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"  점심 같이 먹을래요?  \"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.content").value("점심 같이 먹을래요?"))
                .andExpect(jsonPath("$.mine").value(true))
                .andReturn();
        long messageId = objectMapper.readTree(sent.getResponse().getContentAsString()).get("id").asLong();

        // B 의 방 목록: 그 방이 상대 이름으로 보이고 안 읽은 메시지 1건, 총합도 1
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenB))
                .andExpect(jsonPath("$[?(@.id == %d)].name".formatted(roomId)).value(employeeA.getFullName()))
                .andExpect(jsonPath("$[?(@.id == %d)].unreadCount".formatted(roomId)).value(1))
                .andExpect(jsonPath("$[?(@.id == %d)].lastMessage".formatted(roomId)).value("점심 같이 먹을래요?"));
        mockMvc.perform(get("/api/intranet/chat/unread").header("Authorization", "Bearer " + tokenB))
                .andExpect(jsonPath("$.unread").value(1));

        // B 가 읽으면 mine=false 로 보이고 안 읽은 수는 0 이 된다
        mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].senderName").value(employeeA.getFullName()))
                .andExpect(jsonPath("$[0].mine").value(false));
        mockMvc.perform(get("/api/intranet/chat/unread").header("Authorization", "Bearer " + tokenB))
                .andExpect(jsonPath("$.unread").value(0));

        // B 가 방금 채팅을 폴링했으므로 A 가 보는 상대 목록과 1:1 방에서 B 는 온라인이다
        mockMvc.perform(get("/api/intranet/chat/users").header("Authorization", "Bearer " + tokenA))
                .andExpect(jsonPath("$[?(@.id == %d)].online".formatted(employeeB.getId())).value(true));
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenA))
                .andExpect(jsonPath("$[?(@.id == %d)].otherOnline".formatted(roomId)).value(true))
                .andExpect(jsonPath("$[?(@.id == %d)].otherLastSeenAt".formatted(roomId)).isNotEmpty());

        // 폴링: 마지막 id 뒤에는 아직 아무것도 없다
        mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").param("after", String.valueOf(messageId))
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(jsonPath("$.length()").value(0));

        // 참여하지 않은 사람은 방을 볼 수 없다 (회원은 애초에 인트라넷 API 가 막힌다)
        mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").header("Authorization", "Bearer " + login(member.getUsername())))
                .andExpect(status().isForbidden());
    }

    @Test
    void 회원과는_대화방을_만들_수_없고_빈_메시지는_거절한다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        mockMvc.perform(post("/api/intranet/chat/rooms/direct")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\": " + member.getId() + "}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/intranet/chat/rooms/direct")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\": " + employeeA.getId() + "}"))
                .andExpect(status().isBadRequest());

        long roomId = openDirect(tokenA, employeeB.getId());
        mockMvc.perform(post("/api/intranet/chat/rooms/" + roomId + "/messages")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"   \"}"))
                .andExpect(status().isBadRequest());
    }

    private long openDirect(String token, Long otherId) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/intranet/chat/rooms/direct")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"userId\": " + otherId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("DIRECT"))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asLong();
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
