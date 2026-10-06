package com.company.cms;

import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.repository.CategoryRepository;
import com.company.cms.domain.post.repository.PostRepository;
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
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class PostCommentControllerTest {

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
    private PasswordEncoder passwordEncoder;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;

    private User writer;
    private User first;
    private User second;
    private User admin;
    private User member;
    private Category board;
    private final List<Long> createdPostIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        Role employeeRole = role("ROLE_EMPLOYEE", "사원");
        writer = createUser("cmt_writer", employeeRole);
        first = createUser("cmt_first", employeeRole);
        second = createUser("cmt_second", employeeRole);
        admin = createUser("cmt_admin", role("ROLE_ADMIN", "관리자"));
        member = createUser("cmt_member", role("ROLE_MEMBER", "회원"));
        // 사내 게시판처럼 직원 전용 카테고리 (공지가 아니라 일반·익명 말머리를 쓴다)
        board = categoryRepository.save(Category.builder()
                .name("사내게시판")
                .slug("cmt-test-" + System.nanoTime())
                .accessLevel(CategoryAccessLevel.EMPLOYEE)
                .sortOrder(9)
                .build());
    }

    @AfterEach
    void tearDown() {
        createdPostIds.forEach(postRepository::deleteById);
        categoryRepository.delete(board);
        for (User user : List.of(writer, first, second, admin, member)) deleteUser(user);
    }

    @Test
    void 익명게시판_댓글은_글쓴이와_익명_번호로_보이고_실명은_본인과_관리자에게만_보인다() throws Exception {
        String writerToken = login(writer.getUsername());
        String firstToken = login(first.getUsername());
        String secondToken = login(second.getUsername());
        long postId = createPost(writerToken, "ANONYMOUS");

        long c1 = comment(firstToken, postId, "첫 댓글", null);
        long c2 = comment(writerToken, postId, "글쓴이 댓글", null);
        long c3 = comment(secondToken, postId, "두 번째 사람", null);
        long c4 = comment(firstToken, postId, "첫 사람 다시", null);

        String path = "/api/posts/" + postId + "/comments";
        // second 가 보면: 남의 실명은 없고 번호만, 자기 댓글에는 실명이 실린다
        mockMvc.perform(get(path).header("Authorization", "Bearer " + secondToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)].anonymousLabel".formatted(c1)).value("익명1"))
                .andExpect(jsonPath("$[?(@.id == %d)].authorName".formatted(c1)).value(contains(nullValue())))
                .andExpect(jsonPath("$[?(@.id == %d)].anonymousLabel".formatted(c2)).value("글쓴이"))
                .andExpect(jsonPath("$[?(@.id == %d)].anonymousLabel".formatted(c3)).value("익명2"))
                .andExpect(jsonPath("$[?(@.id == %d)].authorName".formatted(c3)).value(second.getFullName()))
                .andExpect(jsonPath("$[?(@.id == %d)].mine".formatted(c3)).value(true))
                .andExpect(jsonPath("$[?(@.id == %d)].anonymousLabel".formatted(c4)).value("익명1"));
        // 관리자는 모두의 실명을 본다
        mockMvc.perform(get(path).header("Authorization", "Bearer " + login(admin.getUsername())))
                .andExpect(jsonPath("$[?(@.id == %d)].authorName".formatted(c1)).value(first.getFullName()))
                .andExpect(jsonPath("$[?(@.id == %d)].deletable".formatted(c1)).value(true))
                .andExpect(jsonPath("$[?(@.id == %d)].editable".formatted(c1)).value(false));
    }

    @Test
    void 답글은_한_단계만_붙고_고치기는_본인만_지우기는_본인과_관리자가_하며_글을_못_보면_댓글도_못_본다() throws Exception {
        String writerToken = login(writer.getUsername());
        String firstToken = login(first.getUsername());
        String secondToken = login(second.getUsername());
        long postId = createPost(writerToken, "GENERAL");
        String path = "/api/posts/" + postId + "/comments";

        long top = comment(firstToken, postId, "원 댓글", null);
        // 내 글에 댓글이 달리면 글쓴이에게 알림 (댓글 쓴 본인에게는 없다)
        String notifications = "/api/intranet/notifications";
        mockMvc.perform(get(notifications).header("Authorization", "Bearer " + writerToken))
                .andExpect(jsonPath("$[?(@.type == 'COMMENT')].title").value("내 글에 댓글 · 댓글 테스트"))
                .andExpect(jsonPath("$[?(@.type == 'COMMENT')].body").value(first.getFullName() + ": 원 댓글"))
                .andExpect(jsonPath("$[?(@.type == 'COMMENT')].link").value("/board/" + postId));
        mockMvc.perform(get(notifications).header("Authorization", "Bearer " + firstToken))
                .andExpect(jsonPath("$[?(@.type == 'COMMENT')]").isEmpty());
        long reply = comment(secondToken, postId, "답글", top);
        // 내 댓글에 답글이 달리면 원 댓글 작성자에게 답글 알림, 글쓴이에게는 댓글 알림
        mockMvc.perform(get(notifications).header("Authorization", "Bearer " + firstToken))
                .andExpect(jsonPath("$[?(@.type == 'REPLY')].title").value("내 댓글에 답글 · 댓글 테스트"))
                .andExpect(jsonPath("$[?(@.type == 'REPLY')].body").value(second.getFullName() + ": 답글"));
        mockMvc.perform(get(notifications).header("Authorization", "Bearer " + writerToken))
                .andExpect(jsonPath("$[?(@.type == 'COMMENT')]", hasSize(2)));
        // 답글에 답하면 같은 원 댓글 아래에 붙는다
        long replyToReply = comment(firstToken, postId, "답글의 답글", reply);
        // 알림은 원 댓글 작성자(본인)가 아니라 답한 답글의 작성자에게 간다
        mockMvc.perform(get(notifications).header("Authorization", "Bearer " + secondToken))
                .andExpect(jsonPath("$[?(@.type == 'REPLY')].body").value(first.getFullName() + ": 답글의 답글"));
        mockMvc.perform(get(notifications).header("Authorization", "Bearer " + firstToken))
                .andExpect(jsonPath("$[?(@.type == 'REPLY')]", hasSize(1)));
        // 목록에는 답글까지 센 댓글 수가 실린다
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(board.getId())).header("Authorization", "Bearer " + writerToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)].commentCount".formatted(postId)).value(3));
        mockMvc.perform(get(path).header("Authorization", "Bearer " + writerToken))
                .andExpect(jsonPath("$[?(@.id == %d)].parentId".formatted(reply)).value((int) top))
                .andExpect(jsonPath("$[?(@.id == %d)].parentId".formatted(replyToReply)).value((int) top))
                // 일반 글은 실명, 익명 표시 없음
                .andExpect(jsonPath("$[?(@.id == %d)].authorName".formatted(top)).value(first.getFullName()))
                .andExpect(jsonPath("$[?(@.id == %d)].anonymousLabel".formatted(top)).value(contains(nullValue())));

        // 빈 댓글은 받지 않는다
        mockMvc.perform(post(path).header("Authorization", "Bearer " + firstToken).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"   \"}"))
                .andExpect(status().isBadRequest());

        // 고치기: 본인만
        mockMvc.perform(patch(path + "/" + top).header("Authorization", "Bearer " + secondToken).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"남이 고침\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch(path + "/" + top).header("Authorization", "Bearer " + firstToken).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"  고친 댓글  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").value("고친 댓글"))
                .andExpect(jsonPath("$.editedAt").isNotEmpty());
        // 쓴 지 5분이 지나면 고칠 수 없다 (풀이 autocommit=false 라 트랜잭션 안에서 바꿔야 저장된다)
        transactionTemplate.executeWithoutResult(s -> jdbcTemplate.update("UPDATE post_comments SET created_at = ? WHERE comment_id = ?",
                java.sql.Timestamp.valueOf(java.time.LocalDateTime.now().minusMinutes(6)), top));
        mockMvc.perform(patch(path + "/" + top).header("Authorization", "Bearer " + firstToken).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"너무 늦음\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get(path).header("Authorization", "Bearer " + firstToken))
                .andExpect(jsonPath("$[?(@.id == %d)].editable".formatted(top)).value(false))
                .andExpect(jsonPath("$[?(@.id == %d)].deletable".formatted(top)).value(true));

        // 지우기: 남의 것은 못 지우고, 답글이 남아 있는 원 댓글은 "삭제된 댓글입니다"로 자리를 지킨다
        mockMvc.perform(delete(path + "/" + top).header("Authorization", "Bearer " + secondToken)).andExpect(status().isForbidden());
        mockMvc.perform(delete(path + "/" + top).header("Authorization", "Bearer " + firstToken)).andExpect(status().isNoContent());
        mockMvc.perform(get(path).header("Authorization", "Bearer " + writerToken))
                .andExpect(jsonPath("$[?(@.id == %d)].deleted".formatted(top)).value(true))
                .andExpect(jsonPath("$[?(@.id == %d)].content".formatted(top)).value("삭제된 댓글입니다"))
                .andExpect(jsonPath("$[?(@.id == %d)].authorName".formatted(top)).value(contains(nullValue())));
        // 지운 댓글에는 답글을 달 수 없다
        mockMvc.perform(post(path).header("Authorization", "Bearer " + secondToken).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"늦은 답글\", \"parentId\": %d}".formatted(top)))
                .andExpect(status().isBadRequest());
        // 관리자는 남의 답글도 지운다. 답글이 모두 지워지면 지운 원 댓글도 목록에서 빠진다
        String adminToken = login(admin.getUsername());
        mockMvc.perform(delete(path + "/" + reply).header("Authorization", "Bearer " + adminToken)).andExpect(status().isNoContent());
        mockMvc.perform(delete(path + "/" + replyToReply).header("Authorization", "Bearer " + firstToken)).andExpect(status().isNoContent());
        mockMvc.perform(get(path).header("Authorization", "Bearer " + writerToken))
                .andExpect(jsonPath("$.length()").value(0));
        // 지운 댓글은 목록의 댓글 수에서 빠진다
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(board.getId())).header("Authorization", "Bearer " + writerToken))
                .andExpect(jsonPath("$.content[?(@.id == %d)].commentCount".formatted(postId)).value(0));

        // 글을 볼 수 없는 회원·비회원은 댓글도 보거나 쓸 수 없다
        String memberToken = login(member.getUsername());
        mockMvc.perform(get(path).header("Authorization", "Bearer " + memberToken)).andExpect(status().isForbidden());
        mockMvc.perform(get(path)).andExpect(status().isForbidden());
        mockMvc.perform(post(path).header("Authorization", "Bearer " + memberToken).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\": \"회원 댓글\"}"))
                .andExpect(status().isForbidden());
    }

    private long createPost(String token, String tag) throws Exception {
        MvcResult created = mockMvc.perform(post("/api/posts").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "댓글 테스트", "tag": "%s", "content": "내용", "status": "PUBLISHED"}
                                """.formatted(board.getId(), tag)))
                .andExpect(status().isCreated())
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("postId").asLong();
        createdPostIds.add(id);
        return id;
    }

    private long comment(String token, long postId, String content, Long parentId) throws Exception {
        String body = parentId == null
                ? "{\"content\": \"%s\"}".formatted(content)
                : "{\"content\": \"%s\", \"parentId\": %d}".formatted(content, parentId);
        MvcResult created = mockMvc.perform(post("/api/posts/" + postId + "/comments").header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();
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
