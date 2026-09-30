package com.company.cms;

import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.entity.Post;
import com.company.cms.domain.post.entity.PostAttachment;
import com.company.cms.domain.post.repository.CategoryRepository;
import com.company.cms.domain.post.repository.PostAttachmentRepository;
import com.company.cms.domain.post.repository.PostRepository;
import com.company.cms.domain.post.service.PostAttachmentService;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

// 게시판 쓰기·읽기 규칙: 쓰기 권한, 임시저장 글, 본문·첨부 상한, 조회수, 팀 공지 수정, 검색
@SpringBootTest
@AutoConfigureMockMvc
class PostBoardRulesTest {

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
    private CategoryRepository categoryRepository;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private PostAttachmentRepository attachmentRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private com.company.cms.domain.department.repository.DepartmentRepository departmentRepository;
    // 이 테스트가 만든 부서·공지 카테고리 (테스트 DB 에 없을 때만 만들고 끝나면 지운다)
    private final List<Object> createdFixtures = new ArrayList<>();
    @Autowired
    private org.springframework.cache.CacheManager cacheManager;

    private User writer;
    private User reader;
    private User other;
    private User admin;
    private User member;
    private Category board;
    private final List<Long> createdPostIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        Role employeeRole = role("ROLE_EMPLOYEE", "사원");
        writer = createUser("board_writer", employeeRole);
        reader = createUser("board_reader", employeeRole);
        other = createUser("board_other", employeeRole);
        admin = createUser("board_admin", role("ROLE_ADMIN", "관리자"));
        member = createUser("board_member", role("ROLE_MEMBER", "회원"));
        board = categoryRepository.save(Category.builder()
                .name("사내게시판")
                .slug("board-rules-" + System.nanoTime())
                .accessLevel(CategoryAccessLevel.EMPLOYEE)
                .sortOrder(9)
                .build());
    }

    @AfterEach
    void tearDown() {
        createdPostIds.forEach(id -> postRepository.findById(id).ifPresent(postRepository::delete));
        categoryRepository.findById(board.getId()).ifPresent(categoryRepository::delete);
        for (Object fixture : createdFixtures) {
            if (fixture instanceof Category category) categoryRepository.delete(category);
            if (fixture instanceof com.company.cms.domain.department.entity.Department department) departmentRepository.delete(department);
        }
        // slug → id 캐시에 지운 카테고리 번호가 남지 않게 한다 (운영에서는 CategoryService 가 바꿀 때 지운다)
        var categoryIds = cacheManager.getCache("categoryIds");
        if (categoryIds != null) categoryIds.clear();
        for (User user : List.of(writer, reader, other, admin, member)) deleteUser(user);
    }

    // 회원가입은 누구나 할 수 있으므로, 로그인만으로는 직원 게시판에 쓸 수 없다. 사용하지 않는 게시판에도 쓸 수 없다
    @Test
    void 회원은_직원_게시판에_글을_쓸_수_없고_사용하지_않는_게시판에는_아무도_쓸_수_없다() throws Exception {
        mockMvc.perform(post("/api/posts").header("Authorization", "Bearer " + login(member.getUsername()))
                        .contentType(MediaType.APPLICATION_JSON).content(postJson("외부에서 쓴 글", "내용", "PUBLISHED")))
                .andExpect(status().isForbidden());

        Category found = categoryRepository.findById(board.getId()).orElseThrow();
        found.deactivate();
        categoryRepository.save(found);
        mockMvc.perform(post("/api/posts").header("Authorization", "Bearer " + login(writer.getUsername()))
                        .contentType(MediaType.APPLICATION_JSON).content(postJson("제목", "내용", "PUBLISHED")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("사용하지 않는 게시판입니다."));
    }

    @Test
    void 임시저장_글과_그_첨부는_작성자와_관리자만_본다() throws Exception {
        String writerToken = login(writer.getUsername());
        String readerToken = login(reader.getUsername());
        long draftId = createPost(writerToken, "임시 글", "쓰는 중", "DRAFT");

        mockMvc.perform(get("/api/posts/" + draftId).header("Authorization", "Bearer " + readerToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/posts/" + draftId + "/comments").header("Authorization", "Bearer " + readerToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/posts/" + draftId).header("Authorization", "Bearer " + writerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"));
        mockMvc.perform(get("/api/posts/" + draftId).header("Authorization", "Bearer " + login(admin.getUsername())))
                .andExpect(status().isOk());

        // 첨부도 글을 볼 수 없는 사람은 받을 수 없다 (저장소를 읽기 전에 막힌다)
        long attachmentId = saveAttachmentRow(draftId);
        mockMvc.perform(get("/api/attachments/" + attachmentId + "/download").header("Authorization", "Bearer " + readerToken))
                .andExpect(status().isNotFound());

        // 삭제된 글의 첨부도 받을 수 없다
        long publishedId = createPost(writerToken, "게시 글", "내용", "PUBLISHED");
        long deletedAttachment = saveAttachmentRow(publishedId);
        mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete("/api/posts/" + publishedId)
                        .header("Authorization", "Bearer " + writerToken))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/attachments/" + deletedAttachment + "/download").header("Authorization", "Bearer " + readerToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void 본문은_2만_자까지다() throws Exception {
        String writerToken = login(writer.getUsername());
        String tooLong = "가".repeat(Post.MAX_CONTENT_LENGTH + 1);
        mockMvc.perform(post("/api/posts").header("Authorization", "Bearer " + writerToken)
                        .contentType(MediaType.APPLICATION_JSON).content(postJson("긴 글", tooLong, "PUBLISHED")))
                .andExpect(status().isBadRequest());
        long id = createPost(writerToken, "글", "내용", "PUBLISHED");
        mockMvc.perform(put("/api/posts/" + id).header("Authorization", "Bearer " + writerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("title", "글", "content", tooLong))))
                .andExpect(status().isBadRequest());
    }

    // 새로고침이나 작성자 본인이 봐서는 오르지 않고, 사람마다 처음 읽을 때만 오른다
    @Test
    void 조회수는_사람마다_처음_읽을_때만_오른다() throws Exception {
        String writerToken = login(writer.getUsername());
        String readerToken = login(reader.getUsername());
        long id = createPost(writerToken, "조회수", "내용", "PUBLISHED");

        mockMvc.perform(get("/api/posts/" + id).header("Authorization", "Bearer " + writerToken));
        mockMvc.perform(get("/api/posts/" + id).header("Authorization", "Bearer " + writerToken))
                .andExpect(jsonPath("$.viewCount").value(0));
        mockMvc.perform(get("/api/posts/" + id).header("Authorization", "Bearer " + readerToken))
                .andExpect(jsonPath("$.viewCount").value(1));
        mockMvc.perform(get("/api/posts/" + id).header("Authorization", "Bearer " + readerToken))
                .andExpect(jsonPath("$.viewCount").value(1));
        mockMvc.perform(get("/api/posts/" + id).header("Authorization", "Bearer " + login(other.getUsername())))
                .andExpect(jsonPath("$.viewCount").value(2));
    }

    @Test
    void 첨부는_글_하나에_10개까지다() throws Exception {
        String writerToken = login(writer.getUsername());
        long id = createPost(writerToken, "첨부", "내용", "PUBLISHED");
        for (int i = 0; i < PostAttachmentService.MAX_ATTACHMENTS_PER_POST; i++) saveAttachmentRow(id);

        // 저장소에 올리기 전에 거절된다
        mockMvc.perform(multipart("/api/posts/" + id + "/attachments")
                        .file(new MockMultipartFile("file", "표.pdf", "application/pdf", new byte[] {1}))
                        .header("Authorization", "Bearer " + writerToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("첨부파일은 글 하나에 10개까지 올릴 수 있습니다."));
    }

    // 한글 단어는 전문 인덱스로, 영문처럼 인덱스로 못 찾는 말은 LIKE 로 찾는다
    @Test
    void 번호_페이지_목록에서_제목과_본문으로_검색한다() throws Exception {
        String writerToken = login(writer.getUsername());
        String readerToken = login(reader.getUsername());
        long korean = createPost(writerToken, "분기 실적 보고", "이번 분기 매출이 크게 늘었습니다", "PUBLISHED");
        long english = createPost(writerToken, "Weekly Sync", "회의 요약", "PUBLISHED");
        createPost(writerToken, "점심 메뉴", "오늘은 비빔밥", "PUBLISHED");

        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(board.getId())).param("q", "매출")
                        .header("Authorization", "Bearer " + readerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(korean));
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(board.getId())).param("q", "weekly")
                        .header("Authorization", "Bearer " + readerToken))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(english));
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(board.getId())).param("q", "없는말")
                        .header("Authorization", "Bearer " + readerToken))
                .andExpect(jsonPath("$.totalElements").value(0));
        // 검색어가 없으면 전체 목록
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(board.getId()))
                        .header("Authorization", "Bearer " + readerToken))
                .andExpect(jsonPath("$.totalElements").value(3));
    }

    // 부서를 옮겨도 예전 부서에 쓴 팀 공지의 내용은 고칠 수 있다. 다른 부서로 바꾸는 것은 여전히 막힌다.
    // 알림이 나가지 않도록 임시저장 공지로 확인한다
    @Test
    void 부서를_옮긴_직원도_예전_부서_팀_공지의_내용을_고칠_수_있다() throws Exception {
        for (String name : List.of("개발팀", "운영팀", "영업팀")) {
            if (!departmentRepository.existsByName(name)) {
                createdFixtures.add(departmentRepository.save(new com.company.cms.domain.department.entity.Department(name)));
            }
        }
        Long noticeId = categoryRepository.findBySlug(PostService.NOTICE_CATEGORY_SLUG).map(Category::getId).orElseGet(() -> {
            Category notice = categoryRepository.save(Category.builder().name("공지사항").slug(PostService.NOTICE_CATEGORY_SLUG)
                    .accessLevel(CategoryAccessLevel.EMPLOYEE).sortOrder(1).build());
            createdFixtures.add(notice);
            return notice.getId();
        });
        sql("UPDATE users SET department = ? WHERE user_id = ?", "개발팀", writer.getId());
        String writerToken = login(writer.getUsername());
        MvcResult created = mockMvc.perform(post("/api/posts").header("Authorization", "Bearer " + writerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("categoryId", noticeId, "title", "팀 공지",
                                "team", "개발팀", "content", "내용", "status", "DRAFT"))))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("postId").asLong();
        createdPostIds.add(id);

        sql("UPDATE users SET department = ? WHERE user_id = ?", "운영팀", writer.getId());
        mockMvc.perform(put("/api/posts/" + id).header("Authorization", "Bearer " + writerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("title", "팀 공지", "team", "개발팀", "content", "고친 내용"))))
                .andExpect(status().isNoContent());
        mockMvc.perform(put("/api/posts/" + id).header("Authorization", "Bearer " + writerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(java.util.Map.of("title", "팀 공지", "team", "영업팀", "content", "고친 내용"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("팀 공지는 본인 부서에만 올릴 수 있습니다."));
    }

    private String postJson(String title, String content, String status) throws Exception {
        return objectMapper.writeValueAsString(java.util.Map.of("categoryId", board.getId(), "title", title, "content", content, "status", status));
    }

    private long createPost(String token, String title, String content, String status) throws Exception {
        MvcResult created = mockMvc.perform(post("/api/posts").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(postJson(title, content, status)))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("postId").asLong();
        createdPostIds.add(id);
        return id;
    }

    // 저장소에 파일을 올리지 않고 첨부 행만 만든다 (규칙 확인용)
    private long saveAttachmentRow(long postId) {
        Post post = postRepository.findById(postId).orElseThrow();
        return attachmentRepository.save(PostAttachment.builder()
                .post(post)
                .originalFilename("자료.pdf")
                .storedUrl("test://not-stored")
                .fileSize(1L)
                .contentType("application/pdf")
                .build()).getId();
    }

    private void sql(String statement, Object... args) {
        transactionTemplate.executeWithoutResult(s -> jdbcTemplate.update(statement, args));
    }

    private Role role(String name, String description) {
        return roleRepository.findByRoleName(name)
                .orElseGet(() -> roleRepository.save(Role.builder().roleName(name).description(description).build()));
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
