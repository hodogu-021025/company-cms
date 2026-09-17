package com.company.cms;

import com.company.cms.domain.messenger.entity.ChatRoom;
import com.company.cms.domain.messenger.repository.ChatMessageRepository;
import com.company.cms.domain.messenger.repository.ChatRoomRepository;
import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.repository.CategoryRepository;
import com.company.cms.domain.post.repository.PostRepository;
import com.company.cms.domain.post.service.PostService;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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
    private ChatMessageRepository messageRepository;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User member;
    private User employeeA;
    private User employeeB;
    private User admin;

    @BeforeEach
    void setUp() {
        member = createUser("chat_member", findOrCreateRole("ROLE_MEMBER", "회원"));
        employeeA = createUser("chat_employee_a", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
        employeeB = createUser("chat_employee_b", findOrCreateRole("ROLE_EMPLOYEE", "사원"));
        admin = createUser("chat_admin", findOrCreateRole("ROLE_ADMIN", "관리자"));
    }

    @AfterEach
    void tearDown() {
        // 1:1 방을 지우면 참여자·메시지는 FK CASCADE 로 함께 지워진다. 전체 방 참여 기록은 계정 삭제 때 CASCADE.
        roomRepository.findByDirectKey(ChatRoom.directKeyOf(employeeA.getId(), employeeB.getId())).ifPresent(roomRepository::delete);
        // 목록을 열면 자동으로 생기는 STAR Bot 방도 지운다
        userRepository.findByUsername(com.company.cms.domain.messenger.service.MessengerService.BOT_USERNAME).ifPresent(bot -> {
            for (User u : new User[] {member, employeeA, employeeB, admin}) {
                roomRepository.findByDirectKey(ChatRoom.directKeyOf(bot.getId(), u.getId())).ifPresent(roomRepository::delete);
            }
        });
        deleteUser(member);
        deleteUser(employeeA);
        deleteUser(employeeB);
        deleteUser(admin);
    }

    @Test
    void 직원은_전체_방을_보고_동료와_1대1_대화를_주고받으며_안_읽은_수가_맞게_센다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());

        // 방 목록 첫 줄은 항상 전체 방
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].type").value("COMPANY"))
                .andExpect(jsonPath("$[0].name").value("공지"))
                .andExpect(jsonPath("$[1].name").value("STAR Bot"))
                .andExpect(jsonPath("$[1].bot").value(true));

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
                .andExpect(jsonPath("$.unread").value(1))
                .andExpect(jsonPath("$.messages").value(1))
                .andExpect(jsonPath("$.notices").value(0));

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
    void 공지사항이_게시되면_전체_방에_알림_메시지가_올라가고_작성자_외에는_안_읽음으로_잡힌다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());
        // 두 사람 다 전체 방에 들어가 있는 상태에서 시작 (안 읽은 수가 0)
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenA));
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenB));

        // 공지사항 카테고리(slug=notice)는 개발 DB 에 있을 수도, 없을 수도 있다
        boolean createdCategory = categoryRepository.findBySlug(PostService.NOTICE_CATEGORY_SLUG).isEmpty();
        Category notice = categoryRepository.findBySlug(PostService.NOTICE_CATEGORY_SLUG)
                .orElseGet(() -> categoryRepository.save(Category.builder().name("공지사항").slug(PostService.NOTICE_CATEGORY_SLUG).accessLevel(CategoryAccessLevel.PUBLIC).sortOrder(0).build()));
        Long draftId = null;
        Long publishedId = null;
        try {
            // 임시저장으로 만들면 알림이 없고, 게시하는 순간 올라간다
            MvcResult draft = mockMvc.perform(post("/api/posts")
                            .header("Authorization", "Bearer " + tokenA)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"categoryId\": %d, \"title\": \"추석 연휴 근무 안내\", \"content\": \"내용\", \"summary\": null, \"status\": \"DRAFT\"}".formatted(notice.getId())))
                    .andExpect(status().isCreated())
                    .andReturn();
            draftId = objectMapper.readTree(draft.getResponse().getContentAsString()).get("postId").asLong();
            mockMvc.perform(get("/api/intranet/chat/unread").header("Authorization", "Bearer " + tokenB))
                    .andExpect(jsonPath("$.unread").value(0));

            mockMvc.perform(post("/api/posts/" + draftId + "/publish").header("Authorization", "Bearer " + tokenA))
                    .andExpect(status().isNoContent());
            // 다시 게시해도 알림은 한 번뿐
            mockMvc.perform(post("/api/posts/" + draftId + "/publish").header("Authorization", "Bearer " + tokenA))
                    .andExpect(status().isNoContent());

            // 바로 게시로 만든 공지도 알림이 올라간다
            MvcResult published = mockMvc.perform(post("/api/posts")
                            .header("Authorization", "Bearer " + tokenA)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"categoryId\": %d, \"title\": \"주차장 이용 안내\", \"content\": \"내용\", \"summary\": \"지하 2층은 9월 말까지 공사\", \"status\": \"PUBLISHED\"}".formatted(notice.getId())))
                    .andExpect(status().isCreated())
                    .andReturn();
            publishedId = objectMapper.readTree(published.getResponse().getContentAsString()).get("postId").asLong();

            // B 에게는 안 읽은 알림 2건(공지 2, 일반 0), 작성자 A 에게는 0건
            mockMvc.perform(get("/api/intranet/chat/unread").header("Authorization", "Bearer " + tokenB))
                    .andExpect(jsonPath("$.unread").value(2))
                    .andExpect(jsonPath("$.notices").value(2))
                    .andExpect(jsonPath("$.messages").value(0));
            mockMvc.perform(get("/api/intranet/chat/unread").header("Authorization", "Bearer " + tokenA))
                    .andExpect(jsonPath("$.unread").value(0));

            // 전체 방 마지막 메시지가 공지 알림이고, 메시지에는 공지 글 id 가 실려 있다
            mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenB))
                    .andExpect(jsonPath("$[0].type").value("COMPANY"))
                    .andExpect(jsonPath("$[0].lastMessage").value("📢 새 공지: 주차장 이용 안내"))
                    .andExpect(jsonPath("$[0].lastSenderName").value(employeeA.getFullName()));
            long companyRoomId = roomRepository.findFirstByType(com.company.cms.domain.messenger.entity.ChatRoomType.COMPANY).orElseThrow().getId();
            mockMvc.perform(get("/api/intranet/chat/rooms/" + companyRoomId + "/messages").header("Authorization", "Bearer " + tokenB))
                    .andExpect(jsonPath("$[?(@.noticePostId == %d)].content".formatted(draftId)).value("📢 새 공지: 추석 연휴 근무 안내"))
                    .andExpect(jsonPath("$[?(@.noticePostId == %d)].noticeSummary".formatted(publishedId)).value("지하 2층은 9월 말까지 공사"))
                    .andExpect(jsonPath("$[?(@.noticePostId == %d)].noticeSummary".formatted(draftId)).value(org.hamcrest.Matchers.contains(org.hamcrest.Matchers.nullValue())));

            // 공지 제목·요약을 고치면 알림 카드도 같은 내용으로 바뀐다
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/posts/" + publishedId)
                            .header("Authorization", "Bearer " + tokenA)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\": \"주차장 이용 안내 (수정)\", \"content\": \"내용\", \"summary\": \"지하 2층 공사는 10월 초까지\"}"))
                    .andExpect(status().isNoContent());
            mockMvc.perform(get("/api/intranet/chat/rooms/" + companyRoomId + "/messages").header("Authorization", "Bearer " + tokenB))
                    .andExpect(jsonPath("$[?(@.noticePostId == %d)].content".formatted(publishedId)).value("📢 새 공지: 주차장 이용 안내 (수정)"))
                    .andExpect(jsonPath("$[?(@.noticePostId == %d)].noticeSummary".formatted(publishedId)).value("지하 2층 공사는 10월 초까지"));

            // 공지를 지우면 그 알림 메시지도 채팅방에서 사라지고, 다른 공지 알림은 남는다
            mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/posts/" + publishedId)
                            .header("Authorization", "Bearer " + tokenA))
                    .andExpect(status().isNoContent());
            mockMvc.perform(get("/api/intranet/chat/rooms/" + companyRoomId + "/messages").header("Authorization", "Bearer " + tokenB))
                    .andExpect(jsonPath("$[?(@.noticePostId == %d)]".formatted(publishedId)).doesNotExist())
                    .andExpect(jsonPath("$[?(@.noticePostId == %d)]".formatted(draftId)).exists());
        } finally {
            for (Long postId : new Long[] {draftId, publishedId}) {
                if (postId == null) continue;
                messageRepository.deleteAll(messageRepository.findAll().stream().filter(m -> postId.equals(m.getNoticePostId())).toList());
                postRepository.deleteById(postId);
            }
            if (createdCategory) categoryRepository.delete(notice);
        }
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

    @Test
    void 파일을_붙여_보내면_참여자만_받을_수_있고_허용되지_않는_확장자는_거절한다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());
        String adminToken = login(admin.getUsername());
        long roomId = openDirect(tokenA, employeeB.getId());

        // A 가 사진을 글과 함께 보낸다
        byte[] png = new byte[] {(byte) 0x89, 'P', 'N', 'G', 0, 1, 2, 3};
        MvcResult sent = mockMvc.perform(multipart("/api/intranet/chat/rooms/" + roomId + "/attachments")
                        .file(new MockMultipartFile("file", "회의록.png", "image/png", png))
                        .param("content", "  어제 회의록  ")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.content").value("어제 회의록"))
                .andExpect(jsonPath("$.attachment.filename").value("회의록.png"))
                .andExpect(jsonPath("$.attachment.size").value(png.length))
                .andExpect(jsonPath("$.attachment.contentType").value("image/png"))
                .andReturn();
        long messageId = objectMapper.readTree(sent.getResponse().getContentAsString()).get("id").asLong();

        // 글 없이 파일만 보내면 본문이 "📎 파일명" 이 되어 방 목록 미리보기에 보인다
        mockMvc.perform(multipart("/api/intranet/chat/rooms/" + roomId + "/attachments")
                        .file(new MockMultipartFile("file", "표.xlsx", "application/vnd.ms-excel", new byte[] {1}))
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.content").value("📎 표.xlsx"));

        // 상대(B)는 목록에서 첨부를 보고 내려받을 수 있다
        mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").header("Authorization", "Bearer " + tokenB))
                .andExpect(jsonPath("$[?(@.id == %d)].attachment.downloadUrl".formatted(messageId)).value("/api/intranet/chat/attachments/" + messageId + "/download"));
        MvcResult downloaded = mockMvc.perform(get("/api/intranet/chat/attachments/" + messageId + "/download").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", "image/png"))
                .andReturn();
        org.junit.jupiter.api.Assertions.assertArrayEquals(png, downloaded.getResponse().getContentAsByteArray());

        // 그 방에 없는 관리자는 받을 수 없다 (1:1 방은 참여자만)
        mockMvc.perform(get("/api/intranet/chat/attachments/" + messageId + "/download").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        // 허용되지 않는 확장자는 400
        mockMvc.perform(multipart("/api/intranet/chat/rooms/" + roomId + "/attachments")
                        .file(new MockMultipartFile("file", "memo.txt", "text/plain", new byte[] {1}))
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 대화방을_상단_고정하면_전체_방_다음에_오고_해제하면_원래_순서로_돌아간다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        long roomId = openDirect(tokenA, employeeB.getId());

        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenA))
                .andExpect(jsonPath("$[?(@.id == %d)].pinned".formatted(roomId)).value(false));

        mockMvc.perform(post("/api/intranet/chat/rooms/" + roomId + "/pin").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenA))
                .andExpect(jsonPath("$[0].type").value("COMPANY"))
                .andExpect(jsonPath("$[1].bot").value(true))
                .andExpect(jsonPath("$[2].id").value(roomId))
                .andExpect(jsonPath("$[2].pinned").value(true));

        // 상대(B)에게는 고정이 아니다 (참여자별 설정)
        String tokenB = login(employeeB.getUsername());
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenB))
                .andExpect(jsonPath("$[?(@.id == %d)].pinned".formatted(roomId)).value(false));

        // 전체 방은 고정할 수 없다
        MvcResult rooms = mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenA)).andReturn();
        long companyId = objectMapper.readTree(rooms.getResponse().getContentAsString()).get(0).get("id").asLong();
        mockMvc.perform(post("/api/intranet/chat/rooms/" + companyId + "/pin").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isBadRequest());

        mockMvc.perform(delete("/api/intranet/chat/rooms/" + roomId + "/pin").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenA))
                .andExpect(jsonPath("$[?(@.id == %d)].pinned".formatted(roomId)).value(false));
    }

    @Test
    void before_로_이전_메시지_한_페이지를_받고_읽은_위치는_움직이지_않는다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());
        long roomId = openDirect(tokenA, employeeB.getId());
        // 52건을 보내면 첫 창(50건)에 앞의 2건이 들어오지 않는다
        long firstId = -1;
        for (int i = 1; i <= 52; i++) {
            MvcResult sent = mockMvc.perform(post("/api/intranet/chat/rooms/" + roomId + "/messages")
                            .header("Authorization", "Bearer " + tokenA)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"content\": \"메시지 " + i + "\"}"))
                    .andExpect(status().isCreated())
                    .andReturn();
            long id = objectMapper.readTree(sent.getResponse().getContentAsString()).get("id").asLong();
            if (firstId < 0) firstId = id;
        }

        // B 가 방을 열면 최근 50건. 그 창의 첫 메시지 앞(before)을 물으면 남은 2건이 오래된 순으로 온다
        MvcResult window = mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(50))
                .andReturn();
        long oldestInWindow = objectMapper.readTree(window.getResponse().getContentAsString()).get(0).get("id").asLong();
        mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").param("before", String.valueOf(oldestInWindow))
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(firstId))
                .andExpect(jsonPath("$[0].content").value("메시지 1"))
                .andExpect(jsonPath("$[1].content").value("메시지 2"));
        // 그보다 앞은 없다
        mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").param("before", String.valueOf(firstId))
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        // 이전 메시지를 본 것은 읽은 위치를 바꾸지 않는다: 창을 연 뒤라 안읽음은 이미 0이고, 방에 없는 사람은 403
        mockMvc.perform(get("/api/intranet/chat/unread").header("Authorization", "Bearer " + tokenB))
                .andExpect(jsonPath("$.messages").value(0));
        mockMvc.perform(get("/api/intranet/chat/rooms/" + roomId + "/messages").param("before", String.valueOf(oldestInWindow))
                        .header("Authorization", "Bearer " + login(member.getUsername())))
                .andExpect(status().isForbidden());
    }

    @Test
    void 답장은_원본_요약을_함께_내려주고_다른_방이나_삭제된_메시지에는_답장할_수_없다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());
        long roomId = openDirect(tokenA, employeeB.getId());
        String messagesPath = "/api/intranet/chat/rooms/" + roomId + "/messages";
        long originalId = sendAndGetId(messagesPath, tokenA, "{\"content\": \"오늘 회의 자료 준비됐나요?\"}");

        // B 가 A 의 메시지에 답장하면 응답과 창 모두에 원본 요약(보낸 사람·본문)이 붙는다
        mockMvc.perform(post(messagesPath)
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"네, 방금 올렸습니다\", \"replyToId\": " + originalId + "}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.replyTo.id").value(originalId))
                .andExpect(jsonPath("$.replyTo.senderName").value(employeeA.getFullName()))
                .andExpect(jsonPath("$.replyTo.content").value("오늘 회의 자료 준비됐나요?"))
                .andExpect(jsonPath("$.replyTo.deleted").value(false));
        mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].replyTo").isEmpty())
                .andExpect(jsonPath("$[1].replyTo.id").value(originalId));

        // 다른 방의 메시지에는 답장할 수 없다 (그 방의 사람이 아니면 원본 내용을 알 수 없어야 한다)
        long otherRoomId = openDirect(tokenA, admin.getId());
        long otherRoomMessageId = sendAndGetId("/api/intranet/chat/rooms/" + otherRoomId + "/messages", tokenA, "{\"content\": \"관리자와의 대화\"}");
        mockMvc.perform(post(messagesPath)
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"엿보기\", \"replyToId\": " + otherRoomMessageId + "}"))
                .andExpect(status().isBadRequest());

        // 원본이 지워지면 답장은 남고 요약만 삭제 표시가 된다. 지워진 메시지에 새로 답장할 수는 없다
        mockMvc.perform(delete("/api/intranet/chat/messages/" + originalId).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk());
        mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenB))
                .andExpect(jsonPath("$[1].replyTo.deleted").value(true))
                .andExpect(jsonPath("$[1].replyTo.content").value("삭제된 메시지입니다"));
        mockMvc.perform(post(messagesPath)
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"늦은 답장\", \"replyToId\": " + originalId + "}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 내_메시지의_안_읽은_수는_상대가_방을_열면_0이_되고_그때_ETag_도_바뀐다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());
        long roomId = openDirect(tokenA, employeeB.getId());
        String messagesPath = "/api/intranet/chat/rooms/" + roomId + "/messages";
        long messageId = sendAndGetId(messagesPath, tokenA, "{\"content\": \"점심 같이 드실래요?\"}");

        // 보낸 사람 창: 상대가 아직 안 읽었으니 1. 같은 ETag 로 다시 물으면 304
        MvcResult mine = mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)].unreadBy".formatted(messageId)).value(1))
                .andReturn();
        String etag = mine.getResponse().getHeader("ETag");
        mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenA).header("If-None-Match", etag))
                .andExpect(status().isNotModified());

        // 상대가 방을 열어 읽으면, 보낸 사람의 옛 ETag 는 더 이상 맞지 않고 새 창에서 숫자가 사라진다.
        // 상대 화면에서는 남의 메시지라 처음부터 0 이다 (숫자는 내 메시지 옆에만 보인다)
        mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)].unreadBy".formatted(messageId)).value(0));
        mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenA).header("If-None-Match", etag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)].unreadBy".formatted(messageId)).value(0));
    }

    @Test
    void 방_안_검색은_단어가_든_메시지만_대소문자_없이_찾고_와일드카드는_글자_그대로_본다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());
        long roomId = openDirect(tokenA, employeeB.getId());
        String messagesPath = "/api/intranet/chat/rooms/" + roomId + "/messages";
        sendAndGetId(messagesPath, tokenA, "{\"content\": \"내일 Meeting 자료 부탁해요\"}");
        sendAndGetId(messagesPath, tokenB, "{\"content\": \"진행률 100% 달성\"}");
        long deletedId = sendAndGetId(messagesPath, tokenB, "{\"content\": \"meeting 취소됐어요\"}");
        mockMvc.perform(delete("/api/intranet/chat/messages/" + deletedId).header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk());

        // 대소문자 없이 찾고, 지워진 메시지는 빠진다
        mockMvc.perform(get(messagesPath + "/search").param("q", "MEETING").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].content").value("내일 Meeting 자료 부탁해요"))
                .andExpect(jsonPath("$[0].mine").value(true));
        // % 와 _ 는 와일드카드가 아니라 글자로 찾는다
        mockMvc.perform(get(messagesPath + "/search").param("q", "100%").header("Authorization", "Bearer " + tokenA))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].content").value("진행률 100% 달성"));
        mockMvc.perform(get(messagesPath + "/search").param("q", "1_0").header("Authorization", "Bearer " + tokenA))
                .andExpect(jsonPath("$.length()").value(0));
        // 빈 검색어는 빈 결과, 방에 없는 사람은 403
        mockMvc.perform(get(messagesPath + "/search").param("q", "   ").header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get(messagesPath + "/search").param("q", "meeting").header("Authorization", "Bearer " + login(member.getUsername())))
                .andExpect(status().isForbidden());
    }

    private long sendAndGetId(String messagesPath, String token, String json) throws Exception {
        MvcResult sent = mockMvc.perform(post(messagesPath)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(sent.getResponse().getContentAsString()).get("id").asLong();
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

    @Test
    void 전체_방에는_관리자만_글을_쓸_수_있다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String adminToken = login(admin.getUsername());
        // 방 목록을 한 번 읽어 전체 방에 참여시킨다
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + tokenA)).andExpect(status().isOk());
        mockMvc.perform(get("/api/intranet/chat/rooms").header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());
        long companyRoomId = roomRepository.findFirstByType(com.company.cms.domain.messenger.entity.ChatRoomType.COMPANY).orElseThrow().getId();

        // 직원은 거절
        mockMvc.perform(post("/api/intranet/chat/rooms/" + companyRoomId + "/messages")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"직원이 쓴 글\"}"))
                .andExpect(status().isForbidden());

        // 관리자는 가능하고, 직원에게 안 읽은 메시지로 잡힌다
        MvcResult sent = mockMvc.perform(post("/api/intranet/chat/rooms/" + companyRoomId + "/messages")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"전체 공지입니다\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        long messageId = objectMapper.readTree(sent.getResponse().getContentAsString()).get("id").asLong();
        try {
            mockMvc.perform(get("/api/intranet/chat/rooms/" + companyRoomId + "/messages").header("Authorization", "Bearer " + tokenA))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[?(@.id == %d)].content".formatted(messageId)).value("전체 공지입니다"));
        } finally {
            messageRepository.deleteById(messageId);
        }
    }

    @Test
    void 내_메시지는_수정_삭제하고_관리자는_모든_메시지를_삭제하며_폴링은_바뀐_게_없으면_304로_답한다() throws Exception {
        String tokenA = login(employeeA.getUsername());
        String tokenB = login(employeeB.getUsername());
        long roomId = openDirect(tokenA, employeeB.getId());
        String messagesPath = "/api/intranet/chat/rooms/" + roomId + "/messages";

        MvcResult sent = mockMvc.perform(post(messagesPath)
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"오늘 3시 회의\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        long messageId = objectMapper.readTree(sent.getResponse().getContentAsString()).get("id").asLong();

        // 첫 조회는 200 + ETag. 같은 ETag 로 다시 물으면 본문 없이 304
        MvcResult first = mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isOk())
                .andExpect(header().exists("ETag"))
                .andExpect(jsonPath("$[?(@.id == %d)].editedAt".formatted(messageId)).value(org.hamcrest.Matchers.contains((Object) null)))
                .andExpect(jsonPath("$[?(@.id == %d)].deleted".formatted(messageId)).value(false))
                .andReturn();
        String etag = first.getResponse().getHeader("ETag");
        mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenB).header("If-None-Match", etag))
                .andExpect(status().isNotModified())
                .andExpect(content().string(""));

        // 남의 메시지는 고칠 수 없다
        mockMvc.perform(patch("/api/intranet/chat/messages/" + messageId)
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"남이 고침\"}"))
                .andExpect(status().isForbidden());

        // 본인은 고칠 수 있고, 고치면 상대의 옛 ETag 는 더 이상 맞지 않아 새 창(200)을 받는다
        mockMvc.perform(patch("/api/intranet/chat/messages/" + messageId)
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"  오늘 4시 회의  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("오늘 4시 회의"))
                .andExpect(jsonPath("$.editedAt").isNotEmpty())
                .andExpect(jsonPath("$.deleted").value(false));
        mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenB).header("If-None-Match", etag))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)].content".formatted(messageId)).value("오늘 4시 회의"));

        // 삭제는 행을 남기고 본문만 안내 문구로 바꾼다. 상대도 그렇게 본다. 지운 뒤에는 다시 손댈 수 없다
        mockMvc.perform(delete("/api/intranet/chat/messages/" + messageId).header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/intranet/chat/messages/" + messageId).header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true))
                .andExpect(jsonPath("$.content").value("삭제된 메시지입니다"))
                .andExpect(jsonPath("$.attachment").isEmpty());
        mockMvc.perform(get(messagesPath).header("Authorization", "Bearer " + tokenB))
                .andExpect(jsonPath("$[?(@.id == %d)].deleted".formatted(messageId)).value(true));
        mockMvc.perform(patch("/api/intranet/chat/messages/" + messageId)
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"다시\"}"))
                .andExpect(status().isBadRequest());
        org.junit.jupiter.api.Assertions.assertTrue(messageRepository.findById(messageId).isPresent(), "소프트 삭제라 행은 남는다");

        // 관리자는 (그 방의 참여자가 아니어도) 누구의 메시지든 지울 수 있다. 고치는 것은 여전히 본인만
        String adminToken = login(admin.getUsername());
        MvcResult second = mockMvc.perform(post(messagesPath)
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"B 의 글\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        long secondId = objectMapper.readTree(second.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(patch("/api/intranet/chat/messages/" + secondId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"관리자가 고침\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/intranet/chat/messages/" + secondId).header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.deleted").value(true));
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
