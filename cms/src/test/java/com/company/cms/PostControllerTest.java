package com.company.cms;

import com.company.cms.domain.department.entity.Department;
import com.company.cms.domain.department.repository.DepartmentRepository;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class PostControllerTest {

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
    private DepartmentRepository departmentRepository;
    @Autowired
    private JdbcTemplate jdbcTemplate;
    @Autowired
    private TransactionTemplate transactionTemplate;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private User employee;
    private User otherEmployee;
    private User admin;
    private User member;
    private Category category;
    private Category employeeCategory;
    private final List<Long> createdPostIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        Role employeeRole = roleRepository.findByRoleName("ROLE_EMPLOYEE")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_EMPLOYEE").description("사원").build()));
        Role adminRole = roleRepository.findByRoleName("ROLE_ADMIN")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_ADMIN").description("관리자").build()));

        employee = createUser("post_ctrl_employee", employeeRole);
        otherEmployee = createUser("post_ctrl_other", employeeRole);
        admin = createUser("post_ctrl_admin", adminRole);
        Role memberRole = roleRepository.findByRoleName("ROLE_MEMBER")
                .orElseGet(() -> roleRepository.save(Role.builder().roleName("ROLE_MEMBER").description("회원").build()));
        member = createUser("post_ctrl_member", memberRole);

        category = categoryRepository.save(Category.builder()
                .name("공지사항")
                .slug("post-ctrl-test-" + System.nanoTime())
                .accessLevel(CategoryAccessLevel.PUBLIC)
                .sortOrder(1)
                .build());

        employeeCategory = categoryRepository.save(Category.builder()
                .name("사내자료")
                .slug("post-ctrl-emp-test-" + System.nanoTime())
                .accessLevel(CategoryAccessLevel.EMPLOYEE)
                .sortOrder(2)
                .build());
    }

    @AfterEach
    void tearDown() {
        createdPostIds.forEach(postRepository::deleteById);
        createdPostIds.clear();
        categoryRepository.delete(category);
        categoryRepository.delete(employeeCategory);
        deleteUser(employee);
        deleteUser(otherEmployee);
        deleteUser(admin);
        deleteUser(member);
    }

    @Test
    void 제목이_비어있으면_400() throws Exception {
        String employeeToken = login(employee.getUsername());

        mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "", "content": "내용", "summary": "요약", "status": "PUBLISHED"}
                                """.formatted(category.getId())))
                .andExpect(status().isBadRequest());
    }

    @Test
    void 게시글_생성_조회_수정_삭제_전체_흐름() throws Exception {
        String employeeToken = login(employee.getUsername());

        MvcResult createResult = mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "제목", "content": "본문", "summary": "요약", "status": "PUBLISHED"}
                                """.formatted(category.getId())))
                .andExpect(status().isCreated())
                .andReturn();
        Long postId = ((Number) objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("postId").numberValue()).longValue();
        createdPostIds.add(postId);

        // 상세 조회 - 응답에 비밀번호 해시가 절대 노출되면 안 됨
        MvcResult getResult = mockMvc.perform(get("/api/posts/" + postId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("제목"))
                .andExpect(jsonPath("$.authorName").value(employee.getFullName()))
                .andReturn();
        assertFalse(getResult.getResponse().getContentAsString().contains("passwordHash"));

        // 작성자가 아니면 수정 불가
        String otherToken = login(otherEmployee.getUsername());
        mockMvc.perform(put("/api/posts/" + postId)
                        .header("Authorization", "Bearer " + otherToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title": "해킹시도", "content": "내용", "summary": "요약"}
                                """))
                .andExpect(status().isForbidden());

        // 작성자 본인은 수정 가능
        mockMvc.perform(put("/api/posts/" + postId)
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title": "수정된 제목", "content": "수정된 내용", "summary": "요약"}
                                """))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/posts/" + postId))
                .andExpect(jsonPath("$.title").value("수정된 제목"));

        // 목록 조회는 비로그인도 가능
        mockMvc.perform(get("/api/posts").param("categoryId", String.valueOf(category.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").exists());

        // 삭제는 작성자 본인만
        mockMvc.perform(delete("/api/posts/" + postId).header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/posts/" + postId))
                .andExpect(status().isNotFound());
    }

    @Test
    void 번호_페이지_목록은_고정글이_먼저_오고_전체_건수와_페이지_수를_함께_준다() throws Exception {
        String employeeToken = login(employee.getUsername());
        String adminToken = login(admin.getUsername());
        Long first = createPublished(employeeToken, "페이지 글 1");
        Long second = createPublished(employeeToken, "페이지 글 2");
        Long third = createPublished(employeeToken, "페이지 글 3");
        // 가장 오래된 글을 고정하면 첫 페이지 맨 앞에 온다
        mockMvc.perform(post("/api/admin/posts/" + first + "/pin").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(category.getId())).param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[0].id").value(first))
                .andExpect(jsonPath("$.content[0].pinned").value(true))
                .andExpect(jsonPath("$.content[1].id").value(third));

        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(category.getId())).param("size", "2").param("page", "1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(second));

        // 카테고리를 slug 로 넘겨도 같은 결과. 모르는 slug 면 빈 페이지·빈 목록 (오류가 아니다)
        mockMvc.perform(get("/api/posts/page").param("categorySlug", category.getSlug()).param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content[0].id").value(first));
        mockMvc.perform(get("/api/posts/page").param("categorySlug", "no-such-slug-" + System.nanoTime()).param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.content.length()").value(0));
        mockMvc.perform(get("/api/posts").param("categorySlug", category.getSlug()).param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].id").value(first));
        mockMvc.perform(get("/api/posts").param("categorySlug", "no-such-slug"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void 내_글_목록은_임시저장_글이_먼저_오고_번호_페이지로_잘린다() throws Exception {
        String employeeToken = login(employee.getUsername());
        Long olderPublished = createPublished(employeeToken, "발행 글 1");
        Long draft = createDraft(employeeToken, "초안 글");
        Long newerPublished = createPublished(employeeToken, "발행 글 2");
        // 남의 글은 내 글에 섞이지 않는다
        createPublished(login(otherEmployee.getUsername()), "남의 글");

        mockMvc.perform(get("/api/posts/my").param("size", "2").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.content[0].id").value(draft))
                .andExpect(jsonPath("$.content[0].publishedAt").isEmpty())
                .andExpect(jsonPath("$.content[1].id").value(newerPublished));

        mockMvc.perform(get("/api/posts/my").param("size", "2").param("page", "1").header("Authorization", "Bearer " + employeeToken))
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].id").value(olderPublished));

        mockMvc.perform(get("/api/posts/my"))
                .andExpect(status().isUnauthorized());
    }

    private Long createDraft(String token, String title) throws Exception {
        return createWithStatus(token, title, "DRAFT");
    }

    private Long createPublished(String token, String title) throws Exception {
        return createWithStatus(token, title, "PUBLISHED");
    }

    private Long createWithStatus(String token, String title, String status) throws Exception {
        MvcResult created = mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "%s", "content": "내용", "summary": null, "status": "%s"}
                                """.formatted(category.getId(), title, status)))
                .andExpect(status().isCreated())
                .andReturn();
        Long postId = ((Number) objectMapper.readTree(created.getResponse().getContentAsString()).get("postId").numberValue()).longValue();
        createdPostIds.add(postId);
        return postId;
    }

    @Test
    void 키워드로_게시글을_검색할_수_있다() throws Exception {
        String employeeToken = login(employee.getUsername());

        MvcResult createResult = mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "분기별 실적 발표 안내", "content": "내용", "summary": "요약", "status": "PUBLISHED"}
                                """.formatted(category.getId())))
                .andReturn();
        Long postId = ((Number) objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("postId").numberValue()).longValue();
        createdPostIds.add(postId);

        mockMvc.perform(get("/api/posts").param("keyword", "실적"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == %d)]".formatted(postId)).exists());

        mockMvc.perform(get("/api/posts").param("keyword", "전혀상관없는검색어아무거나"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    void 임시저장_발행_흐름() throws Exception {
        String employeeToken = login(employee.getUsername());

        MvcResult createResult = mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "초안", "content": "내용", "summary": "요약", "status": "DRAFT"}
                                """.formatted(category.getId())))
                .andReturn();
        Long postId = ((Number) objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("postId").numberValue()).longValue();
        createdPostIds.add(postId);

        // DRAFT는 목록에 노출되지 않는다
        mockMvc.perform(get("/api/posts").param("categoryId", String.valueOf(category.getId())))
                .andExpect(jsonPath("$[?(@.title == '초안')]").isEmpty());

        mockMvc.perform(post("/api/posts/" + postId + "/publish").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/posts/" + postId))
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.publishedAt").exists());
    }

    @Test
    void 관리자만_게시글을_고정할_수_있다() throws Exception {
        String employeeToken = login(employee.getUsername());
        String adminToken = login(admin.getUsername());

        MvcResult createResult = mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "제목", "content": "내용", "summary": "요약", "status": "PUBLISHED"}
                                """.formatted(category.getId())))
                .andReturn();
        Long postId = ((Number) objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("postId").numberValue()).longValue();
        createdPostIds.add(postId);

        mockMvc.perform(post("/api/admin/posts/" + postId + "/pin").header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/posts/" + postId + "/pin").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/posts/" + postId))
                .andExpect(jsonPath("$.pinned").value(true));
    }

    @Test
    void 첨부파일_업로드_다운로드_삭제_흐름() throws Exception {
        String employeeToken = login(employee.getUsername());

        MvcResult createResult = mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "제목", "content": "내용", "summary": "요약", "status": "PUBLISHED"}
                                """.formatted(category.getId())))
                .andReturn();
        Long postId = ((Number) objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("postId").numberValue()).longValue();
        createdPostIds.add(postId);

        MockMultipartFile file = new MockMultipartFile("file", "hello.png", "image/png", "fake-image-bytes".getBytes());

        MvcResult uploadResult = mockMvc.perform(multipart("/api/posts/" + postId + "/attachments")
                        .file(file)
                        .header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isCreated())
                .andReturn();
        Long attachmentId = ((Number) objectMapper.readTree(uploadResult.getResponse().getContentAsString())
                .get("attachmentId").numberValue()).longValue();

        MvcResult detailResult = mockMvc.perform(get("/api/posts/" + postId))
                .andExpect(jsonPath("$.attachments[0].originalFilename").value("hello.png"))
                .andReturn();
        String downloadUrl = objectMapper.readTree(detailResult.getResponse().getContentAsString())
                .get("attachments").get(0).get("downloadUrl").asText();

        assertTrue(downloadUrl.startsWith("/api/attachments/") && downloadUrl.endsWith("/download"));

        // 공개(PUBLIC) 카테고리 글의 첨부파일이라 비로그인 상태로도 다운로드 가능
        mockMvc.perform(get(downloadUrl))
                .andExpect(status().isOk())
                .andExpect(content().bytes("fake-image-bytes".getBytes()));

        mockMvc.perform(delete("/api/attachments/" + attachmentId).header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isNoContent());

        mockMvc.perform(get(downloadUrl))
                .andExpect(status().isNotFound());
    }

    @Test
    void 사내게시판_첨부파일은_비회원이_다운로드할_수_없고_사원은_가능하다() throws Exception {
        String employeeToken = login(employee.getUsername());

        MvcResult createResult = mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + employeeToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "제목", "content": "내용", "summary": "요약", "status": "PUBLISHED"}
                                """.formatted(employeeCategory.getId())))
                .andReturn();
        Long postId = ((Number) objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("postId").numberValue()).longValue();
        createdPostIds.add(postId);

        MockMultipartFile file = new MockMultipartFile("file", "internal.pdf", "application/pdf", "internal-only-bytes".getBytes());
        MvcResult uploadResult = mockMvc.perform(multipart("/api/posts/" + postId + "/attachments")
                        .file(file)
                        .header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isCreated())
                .andReturn();
        Long attachmentId = ((Number) objectMapper.readTree(uploadResult.getResponse().getContentAsString())
                .get("attachmentId").numberValue()).longValue();
        String downloadUrl = "/api/attachments/" + attachmentId + "/download";

        // 비회원은 다운로드 불가 (403 - 인증은 없지만 권한 부족으로 간주)
        mockMvc.perform(get(downloadUrl))
                .andExpect(status().isForbidden());

        // 사원은 다운로드 가능
        mockMvc.perform(get(downloadUrl).header("Authorization", "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(content().bytes("internal-only-bytes".getBytes()));
    }

    @Test
    void 말머리는_카테고리에_맞는_것만_달_수_있고_비우면_기본값이다() throws Exception {
        String token = login(employee.getUsername());
        // 게시판(공지가 아닌) 카테고리: 비우면 일반게시판
        Long plain = createPublished(token, "말머리 없음");
        mockMvc.perform(get("/api/posts/" + plain).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tag").value("GENERAL"));

        // 공지 말머리(중요)는 게시판 글에 달 수 없다
        mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "잘못된 말머리", "tag": "IMPORTANT", "content": "내용", "summary": null, "status": "PUBLISHED"}
                                """.formatted(category.getId())))
                .andExpect(status().isBadRequest());

        // 수정으로 바꿀 때도 같은 규칙, 말머리를 안 보내면 그대로
        mockMvc.perform(put("/api/posts/" + plain)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"수정\", \"tag\": \"EVENT\", \"content\": \"내용\", \"summary\": null}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(put("/api/posts/" + plain)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"수정\", \"content\": \"내용\", \"summary\": null}"))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/posts/" + plain).header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.tag").value("GENERAL"));
    }

    @Test
    void 익명게시판_글은_본인과_관리자에게만_작성자가_보인다() throws Exception {
        String authorToken = login(employee.getUsername());
        MvcResult created = mockMvc.perform(post("/api/posts")
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"categoryId": %d, "title": "익명 글", "tag": "ANONYMOUS", "content": "내용", "summary": null, "status": "PUBLISHED"}
                                """.formatted(category.getId())))
                .andExpect(status().isCreated())
                .andReturn();
        Long postId = ((Number) objectMapper.readTree(created.getResponse().getContentAsString()).get("postId").numberValue()).longValue();
        createdPostIds.add(postId);

        // 목록에서는 누구에게나 "익명"
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(category.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].tag").value("ANONYMOUS"))
                .andExpect(jsonPath("$.content[0].authorName").value("익명"));
        // 말머리로 거른다 (일반게시판 탭에는 안 보이고 익명게시판 탭에만 보인다)
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(category.getId())).param("tag", "GENERAL"))
                .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(postId)).doesNotExist());
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(category.getId())).param("tag", "ANONYMOUS"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(postId));

        // 다른 사원·비회원에게는 작성자가 숨겨진다
        mockMvc.perform(get("/api/posts/" + postId).header("Authorization", "Bearer " + login(otherEmployee.getUsername())))
                .andExpect(jsonPath("$.authorName").value("익명"))
                .andExpect(jsonPath("$.authorId").value(org.hamcrest.Matchers.nullValue()));
        mockMvc.perform(get("/api/posts/" + postId))
                .andExpect(jsonPath("$.authorName").value("익명"));

        // 본인과 관리자는 실명을 본다 (본인은 수정·삭제 버튼을 위해 authorId 도 받는다)
        mockMvc.perform(get("/api/posts/" + postId).header("Authorization", "Bearer " + authorToken))
                .andExpect(jsonPath("$.authorName").value(employee.getFullName()))
                .andExpect(jsonPath("$.authorId").value(employee.getId()));
        mockMvc.perform(get("/api/posts/" + postId).header("Authorization", "Bearer " + login(admin.getUsername())))
                .andExpect(jsonPath("$.authorName").value(employee.getFullName()));

        // 일반게시판으로 바꾸면 다시 실명
        mockMvc.perform(put("/api/posts/" + postId)
                        .header("Authorization", "Bearer " + authorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\": \"익명 글\", \"tag\": \"GENERAL\", \"content\": \"내용\", \"summary\": null}"))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/posts/" + postId))
                .andExpect(jsonPath("$.authorName").value(employee.getFullName()));
    }

    @Test
    void 새_글은_읽기_전까지_unread_이고_열어_보면_사라진다() throws Exception {
        String authorToken = login(employee.getUsername());
        String readerToken = login(otherEmployee.getUsername());
        Long postId = createPublished(authorToken, "새 공지");

        // 비회원에게는 표시하지 않는다
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(category.getId())))
                .andExpect(jsonPath("$.content[0].unread").value(false));
        // 다른 사원에게는 새 글
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(category.getId())).header("Authorization", "Bearer " + readerToken))
                .andExpect(jsonPath("$.content[0].unread").value(true));
        // 열어 보면 읽음 기록이 남고 N 이 사라진다 (두 번 열어도 문제없다)
        mockMvc.perform(get("/api/posts/" + postId).header("Authorization", "Bearer " + readerToken)).andExpect(status().isOk());
        mockMvc.perform(get("/api/posts/" + postId).header("Authorization", "Bearer " + readerToken)).andExpect(status().isOk());
        mockMvc.perform(get("/api/posts/page").param("categoryId", String.valueOf(category.getId())).header("Authorization", "Bearer " + readerToken))
                .andExpect(jsonPath("$.content[0].unread").value(false));
        // 작성자는 아직 열어 보지 않았으니 새 글로 보인다
        mockMvc.perform(get("/api/posts").param("categoryId", String.valueOf(category.getId())).header("Authorization", "Bearer " + authorToken))
                .andExpect(jsonPath("$[?(@.id == %d)].unread".formatted(postId)).value(true));
    }

    @Test
    void 게시된_지_3일이_지난_글은_읽지_않았어도_N_이_사라진다() throws Exception {
        String authorToken = login(employee.getUsername());
        String readerToken = login(otherEmployee.getUsername());
        Long recent = createPublished(authorToken, "이틀 전 글");
        Long old = createPublished(authorToken, "나흘 전 글");
        // 게시 시각은 API 로 못 바꾸니 DB 에서 직접 되돌린다 (경계: 3일 안이면 N, 지나면 없음).
        // 풀 커넥션이 autocommit=false 라 트랜잭션 없이 UPDATE 하면 반납될 때 롤백되므로 명시적으로 커밋한다
        transactionTemplate.executeWithoutResult(tx -> {
            jdbcTemplate.update("UPDATE posts SET published_at = DATE_SUB(NOW(), INTERVAL 2 DAY) WHERE post_id = ?", recent);
            jdbcTemplate.update("UPDATE posts SET published_at = DATE_SUB(NOW(), INTERVAL 4 DAY) WHERE post_id = ?", old);
        });

        mockMvc.perform(get("/api/posts").param("categoryId", String.valueOf(category.getId())).header("Authorization", "Bearer " + readerToken))
                .andExpect(jsonPath("$[?(@.id == %d)].unread".formatted(recent)).value(true))
                .andExpect(jsonPath("$[?(@.id == %d)].unread".formatted(old)).value(false));
    }

    @Test
    void 팀_공지는_모든_직원이_보고_목록의_scope_와_team_으로_거른다() throws Exception {
        // 공지사항 카테고리(slug=notice)는 마이그레이션이 만든다. 없으면(빈 DB) 여기서 만들고 끝에 지운다
        Category notice = categoryRepository.findBySlug("notice").orElse(null);
        boolean createdNotice = notice == null;
        if (createdNotice) {
            notice = categoryRepository.save(Category.builder().name("공지사항").slug("notice").accessLevel(CategoryAccessLevel.EMPLOYEE).sortOrder(0).build());
        }
        // 부서는 이름으로 이어진다: 직원은 "테스트부서", 다른 직원은 다른 부서
        Department dept = departmentRepository.findByName("테스트부서").orElseGet(() -> departmentRepository.save(new Department("테스트부서")));
        otherEmployee.changeDepartment("post_ctrl_other_dept");
        userRepository.save(otherEmployee);
        try {
            String token = login(employee.getUsername());
            String otherToken = login(otherEmployee.getUsername());
            String adminToken = login(admin.getUsername());

            // 회원(비직원)은 공지를 쓸 수 없다. 직원은 본인 부서에만 팀 공지를 올릴 수 있다
            mockMvc.perform(post("/api/posts").header("Authorization", "Bearer " + login(member.getUsername())).contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"categoryId": %d, "title": "회원 공지", "tag": "NOTICE", "content": "내용", "status": "PUBLISHED"}
                                    """.formatted(notice.getId())))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post("/api/posts").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"categoryId": %d, "title": "다른 팀 공지", "tag": "NOTICE", "team": "post_ctrl_other_dept", "content": "내용", "status": "PUBLISHED"}
                                    """.formatted(notice.getId())))
                    .andExpect(status().isBadRequest());
            long teamPost = createNotice(token, notice.getId(), "우리 팀 공지", "테스트부서");
            long allPost = createNotice(token, notice.getId(), "전체 공지", null);

            // 알림 카드: 아직 열어 보지 않은 최근 공지가 "새 공지"/"팀 공지"로 보인다. 팀 공지는 같은 부서·관리자에게만, 본인 글은 빠진다
            String notifications = "/api/intranet/notifications";
            mockMvc.perform(get(notifications).header("Authorization", "Bearer " + otherToken))
                    .andExpect(jsonPath("$[?(@.postId == %d)].title".formatted(allPost)).value("새 공지"))
                    .andExpect(jsonPath("$[?(@.postId == %d)].body".formatted(allPost)).value("전체 공지"))
                    .andExpect(jsonPath("$[?(@.postId == %d)].link".formatted(allPost)).value("/board/" + allPost))
                    .andExpect(jsonPath("$[?(@.postId == %d)]".formatted(teamPost)).isEmpty());
            mockMvc.perform(get(notifications).header("Authorization", "Bearer " + adminToken))
                    .andExpect(jsonPath("$[?(@.postId == %d)].title".formatted(teamPost)).value("팀 공지 · 테스트부서"))
                    .andExpect(jsonPath("$[?(@.postId == %d)]".formatted(allPost)).isNotEmpty());
            mockMvc.perform(get(notifications).header("Authorization", "Bearer " + token))
                    .andExpect(jsonPath("$[?(@.postId == %d)]".formatted(allPost)).isEmpty());
            // 알림을 누르면(읽음 기록) 카드에서 빠진다
            mockMvc.perform(post(notifications + "/notice/" + allPost + "/read").header("Authorization", "Bearer " + otherToken))
                    .andExpect(status().isNoContent());
            mockMvc.perform(get(notifications).header("Authorization", "Bearer " + otherToken))
                    .andExpect(jsonPath("$[?(@.postId == %d)]".formatted(allPost)).isEmpty());

            // 상세: 직원은 다른 부서 팀 공지도 보고, 비회원은 못 본다 (열어 보면 읽음 기록이 남아 알림에서 빠진다)
            mockMvc.perform(get("/api/posts/" + teamPost).header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.team").value("테스트부서"));
            mockMvc.perform(get("/api/posts/" + teamPost).header("Authorization", "Bearer " + adminToken)).andExpect(status().isOk());
            mockMvc.perform(get("/api/posts/" + teamPost).header("Authorization", "Bearer " + otherToken)).andExpect(status().isOk());
            mockMvc.perform(get("/api/posts/" + teamPost)).andExpect(status().isForbidden());
            // 공지사항은 인트라넷 전용이라 전체 공지도 비회원은 못 본다
            mockMvc.perform(get("/api/posts/" + allPost)).andExpect(status().isForbidden());
            mockMvc.perform(get("/api/posts/" + allPost).header("Authorization", "Bearer " + otherToken)).andExpect(status().isOk()).andExpect(jsonPath("$.team").isEmpty());

            // 목록: 비회원에게는 아무것도, 직원(다른 부서 포함)과 관리자에게는 둘 다
            String list = "/api/posts/page";
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50"))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(teamPost)).isEmpty())
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(allPost)).isEmpty());
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50").header("Authorization", "Bearer " + otherToken))
                    .andExpect(jsonPath("$.content[?(@.id == %d)].team".formatted(teamPost)).value("테스트부서"))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(allPost)).isNotEmpty());
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50").header("Authorization", "Bearer " + token))
                    .andExpect(jsonPath("$.content[?(@.id == %d)].team".formatted(teamPost)).value("테스트부서"))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(allPost)).isNotEmpty());
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50").header("Authorization", "Bearer " + adminToken))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(teamPost)).isNotEmpty());
            // scope=team 은 팀 공지만, scope=all 은 전체 공지만
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50").param("scope", "team").header("Authorization", "Bearer " + token))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(teamPost)).isNotEmpty())
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(allPost)).isEmpty());
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50").param("scope", "all").header("Authorization", "Bearer " + token))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(teamPost)).isEmpty())
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(allPost)).isNotEmpty());
            // 팀 공지 탭에서 팀을 고르면 그 팀 공지만 (다른 부서 직원도)
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50").param("scope", "team").param("team", "테스트부서")
                            .header("Authorization", "Bearer " + otherToken))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(teamPost)).isNotEmpty());
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50").param("scope", "team").param("team", "post_ctrl_other_dept")
                            .header("Authorization", "Bearer " + otherToken))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(teamPost)).isEmpty());
            // 홈의 팀 공지 칸(myTeam): 본인 부서 것만. 다른 부서 직원에게는 이 팀 공지가 오지 않는다
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50").param("scope", "team").param("myTeam", "true")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(teamPost)).isNotEmpty());
            mockMvc.perform(get(list).param("categorySlug", "notice").param("size", "50").param("scope", "team").param("myTeam", "true")
                            .header("Authorization", "Bearer " + otherToken))
                    .andExpect(jsonPath("$.content[?(@.id == %d)]".formatted(teamPost)).isEmpty());
            // 팀 목록: 직원에게는 부서 표의 모든 부서, 비회원에게는 없음
            mockMvc.perform(get("/api/posts/notice-teams").header("Authorization", "Bearer " + otherToken))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", org.hamcrest.Matchers.hasItem("테스트부서")));
            mockMvc.perform(get("/api/posts/notice-teams")).andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty());

            // 알림 카드 뒷정리: 위에서 관리자가 팀 공지 상세를 열어 봤으니(읽음 기록) 그 알림은 빠지고 전체 공지만 남는다
            mockMvc.perform(get(notifications).header("Authorization", "Bearer " + adminToken))
                    .andExpect(jsonPath("$[?(@.postId == %d)]".formatted(teamPost)).isEmpty())
                    .andExpect(jsonPath("$[?(@.postId == %d)]".formatted(allPost)).isNotEmpty());
            // 모두 읽음은 공지 알림도 비운다
            mockMvc.perform(post(notifications + "/read-all").header("Authorization", "Bearer " + adminToken))
                    .andExpect(jsonPath("$.updated").value(1));
            mockMvc.perform(get(notifications).header("Authorization", "Bearer " + adminToken))
                    .andExpect(jsonPath("$[?(@.postId == %d)]".formatted(allPost)).isEmpty());

            // 수정으로 전체 공지로 되돌리면 누구나 본다
            mockMvc.perform(put("/api/posts/" + teamPost).header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"title\": \"우리 팀 공지\", \"team\": null, \"content\": \"내용\", \"summary\": null}"))
                    .andExpect(status().isNoContent());
            mockMvc.perform(get("/api/posts/" + teamPost).header("Authorization", "Bearer " + otherToken)).andExpect(status().isOk()).andExpect(jsonPath("$.team").isEmpty());
        } finally {
            createdPostIds.forEach(postRepository::deleteById);
            createdPostIds.clear();
            if (createdNotice) categoryRepository.delete(notice);
            if (dept != null && departmentRepository.findByName("테스트부서").isPresent() && userRepository.findStaffMemberRowsByDepartment(List.of("ROLE_EMPLOYEE", "ROLE_ADMIN", "ROLE_MANAGER"), "테스트부서").isEmpty()) {
                departmentRepository.delete(dept);
            }
        }
    }

    private long createNotice(String token, Long categoryId, String title, String team) throws Exception {
        String body = objectMapper.writeValueAsString(java.util.Map.of("categoryId", categoryId, "title", title, "tag", "NOTICE",
                "content", "내용", "status", "PUBLISHED") );
        if (team != null) body = body.substring(0, body.length() - 1) + ",\"team\":\"" + team + "\"}";
        String response = mockMvc.perform(post("/api/posts").header("Authorization", "Bearer " + token).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = objectMapper.readTree(response).get("postId").asLong();
        createdPostIds.add(id);
        return id;
    }

    @Test
    void 팀_공지_탭의_팀은_개발팀_운영팀_영업팀_경영진_순이고_나머지는_뒤에_이름순이다() throws Exception {
        List<String> order = List.of("개발팀", "운영팀", "영업팀", "경영진");
        List<Department> created = new java.util.ArrayList<>();
        for (String name : List.of("경영진", "영업팀", "개발팀", "운영팀", "가나다팀")) {
            if (departmentRepository.findByName(name).isEmpty()) created.add(departmentRepository.save(new Department(name)));
        }
        try {
            String body = mockMvc.perform(get("/api/posts/notice-teams").header("Authorization", "Bearer " + login(employee.getUsername())))
                    .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
            List<String> teams = java.util.Arrays.asList(objectMapper.readValue(body, String[].class));
            assertEquals(order, teams.subList(0, 4));
            // 순서에 없는 부서는 경영진 뒤에
            assertTrue(teams.indexOf("가나다팀") > teams.indexOf("경영진"));
        } finally {
            departmentRepository.deleteAll(created);
        }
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
