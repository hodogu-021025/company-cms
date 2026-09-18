package com.company.cms;

import com.company.cms.domain.messenger.dto.ChatMessageResponse;
import com.company.cms.domain.messenger.dto.ChatRoomSummary;
import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.messenger.repository.ChatRoomRepository;
import com.company.cms.domain.messenger.service.MessengerService;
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
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

// 사내 채팅 검색: 전문 인덱스(ngram, V33)로 찾고 한 글자 검색어는 LIKE 로 되돌아간다
@SpringBootTest
@AutoConfigureMockMvc
class MessengerSearchTest {

    private static final String RAW_PASSWORD = "test1234!";

    @Autowired
    private MessengerService messengerService;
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

    private User me;
    private User other;
    private long roomId;

    @BeforeEach
    void setUp() {
        Role employeeRole = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        me = createUser("chat_search_me", employeeRole);
        other = createUser("chat_search_other", employeeRole);
        ChatRoomSummary room = messengerService.openDirectRoom(me.getId(), other.getId());
        roomId = room.id();
    }

    @AfterEach
    void tearDown() {
        roomRepository.findByDirectKey(ChatRoom.directKeyOf(me.getId(), other.getId())).ifPresent(roomRepository::delete);
        deleteUser(other);
        deleteUser(me);
    }

    @Test
    void 검색식은_한글_단어마다_따옴표로_묶고_그_밖에는_LIKE_로_간다() {
        assertEquals("+\"회의자료\"", MessengerService.fulltextQuery("회의자료"));
        assertEquals("+\"회의\" +\"자료\"", MessengerService.fulltextQuery("  회의   자료 "));
        assertEquals("+\"3시\"", MessengerService.fulltextQuery("3시"));
        // 한 글자, 영문, 검색식 문자는 인덱스로 찾지 않는다
        assertNull(MessengerService.fulltextQuery("회"));
        assertNull(MessengerService.fulltextQuery("회의 a"));
        assertNull(MessengerService.fulltextQuery("hello"));
        assertNull(MessengerService.fulltextQuery("+회의*"));
    }

    @Test
    void 방_안에서_단어가_든_메시지만_최신순으로_찾는다() {
        long first = messengerService.send(roomId, me.getId(), false, "내일 회의 자료 준비 부탁").id();
        messengerService.send(roomId, other.getId(), false, "점심 뭐 먹지").id();
        long third = messengerService.send(roomId, me.getId(), false, "회의는 3시로 미룹니다").id();
        long fourth = messengerService.send(roomId, other.getId(), false, "Hello Team").id();

        List<Long> ids = messengerService.search(roomId, me.getId(), "회의").stream().map(ChatMessageResponse::id).toList();
        assertEquals(List.of(third, first), ids);

        // 두 단어는 모두 들어 있어야 한다
        assertEquals(List.of(first), messengerService.search(roomId, me.getId(), "회의 자료").stream().map(ChatMessageResponse::id).toList());

        // 대소문자를 가리지 않는다
        assertEquals(List.of(fourth), messengerService.search(roomId, me.getId(), "hello").stream().map(ChatMessageResponse::id).toList());

        // 한 글자는 LIKE 로 찾는다
        assertEquals(List.of(third, first), messengerService.search(roomId, me.getId(), "회").stream().map(ChatMessageResponse::id).toList());

        assertTrue(messengerService.search(roomId, me.getId(), "야근").isEmpty());
        assertTrue(messengerService.search(roomId, me.getId(), "   ").isEmpty());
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
