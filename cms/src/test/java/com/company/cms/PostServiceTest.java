package com.company.cms;

import com.company.cms.domain.post.dto.PostSummary;
import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.entity.Post;
import com.company.cms.domain.post.entity.PostStatus;
import com.company.cms.domain.post.repository.CategoryRepository;
import com.company.cms.domain.post.repository.PostRepository;
import com.company.cms.domain.post.service.PostService;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.access.AccessDeniedException;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
// MockMvc 를 쓰지 않아도 선언해 둔다. 이 선언이 없으면 이 클래스만 스프링 컨텍스트를 따로 띄워 테스트가 느려진다
@AutoConfigureMockMvc
class PostServiceTest {

    @Autowired
    private PostService postService;
    @Autowired
    private PostRepository postRepository;
    @Autowired
    private CategoryRepository categoryRepository;
    @Autowired
    private UserRepository userRepository;

    private User author;
    private User otherEmployee;
    private Category publicCategory;
    private Category employeeCategory;
    private final List<Long> createdPostIds = new ArrayList<>();

    @BeforeEach
    void setUp() {
        author = userRepository.save(User.builder()
                .username("post_test_author")
                .passwordHash("hash")
                .fullName("작성자")
                .email("post_test_author@example.com")
                .department("홍보")
                .build());

        otherEmployee = userRepository.save(User.builder()
                .username("post_test_other")
                .passwordHash("hash")
                .fullName("다른직원")
                .email("post_test_other@example.com")
                .department("총무")
                .build());

        publicCategory = categoryRepository.save(Category.builder()
                .name("공지사항")
                .slug("post-test-public-" + System.nanoTime())
                .accessLevel(CategoryAccessLevel.PUBLIC)
                .sortOrder(1)
                .build());

        employeeCategory = categoryRepository.save(Category.builder()
                .name("사내자료")
                .slug("post-test-employee-" + System.nanoTime())
                .accessLevel(CategoryAccessLevel.EMPLOYEE)
                .sortOrder(2)
                .build());
    }

    @AfterEach
    void tearDown() {
        createdPostIds.forEach(postRepository::deleteById);
        createdPostIds.clear();
        categoryRepository.delete(publicCategory);
        categoryRepository.delete(employeeCategory);
        userRepository.delete(author);
        userRepository.delete(otherEmployee);
    }

    @Test
    void 게시글_조회시_조회수가_증가하고_공개게시판은_비회원도_볼_수_있다() {
        Long postId = createPost(publicCategory);

        Post post = postService.getPost(postId, Set.of(), null);

        assertEquals(1L, post.getViewCount());
    }

    @Test
    void 사내게시판은_비회원이_조회할_수_없다() {
        Long postId = createPost(employeeCategory);

        assertThrows(AccessDeniedException.class, () -> postService.getPost(postId, Set.of(), null));
    }

    @Test
    void 사내게시판은_사원이면_조회할_수_있다() {
        Long postId = createPost(employeeCategory);

        Post post = postService.getPost(postId, Set.of("ROLE_EMPLOYEE"), null);

        assertEquals(1L, post.getViewCount());
    }

    @Test
    void 목록조회는_비회원에게_사내게시판_글을_보여주지_않는다() {
        createPost(publicCategory);
        createPost(employeeCategory);

        List<PostSummary> posts = postService.listPosts(null, null, 10, Set.of(), null);

        assertTrue(posts.stream().allMatch(p -> p.categoryAccessLevel() == CategoryAccessLevel.PUBLIC));
    }

    @Test
    void 고정된_게시글은_목록_최상단에_노출된다() {
        Long first = createPost(publicCategory);
        Long second = createPost(publicCategory);
        Long third = createPost(publicCategory);
        postService.pin(first, true);

        List<PostSummary> posts = postService.listPosts(publicCategory.getId(), null, 10, Set.of(), null);

        assertEquals(first, posts.get(0).id());
        assertEquals(third, posts.get(1).id());
        assertEquals(second, posts.get(2).id());
    }

    @Test
    void 관리자가_아니면_고정할_수_없다() {
        Long postId = createPost(publicCategory);

        assertThrows(AccessDeniedException.class, () -> postService.pin(postId, false));
    }

    @Test
    void 커서_기반_페이징이_동작한다() {
        Long first = createPost(publicCategory);
        Long second = createPost(publicCategory);
        Long third = createPost(publicCategory);

        List<PostSummary> firstPage = postService.listPosts(publicCategory.getId(), null, 2, Set.of(), null);
        assertEquals(List.of(third, second), firstPage.stream().map(PostSummary::id).toList());

        List<PostSummary> secondPage = postService.listPosts(publicCategory.getId(), second, 2, Set.of(), null);
        assertEquals(List.of(first), secondPage.stream().map(PostSummary::id).toList());
    }

    @Test
    void 고정글이_섞여있어도_커서_페이징에서_글이_누락되거나_중복되지_않는다() {
        // 회귀 테스트: 고정글(가장 오래된 id)과 다수의 일반글이 섞였을 때,
        // 예전 구현(ORDER BY isPinned DESC, id DESC + WHERE id < cursor)은
        // 페이지 경계가 고정글과 겹치면 이후 일반글이 통째로 누락되거나 중복 노출됐음.
        Long pinnedOld = createPost(publicCategory);
        Long p2 = createPost(publicCategory);
        Long p3 = createPost(publicCategory);
        Long p4 = createPost(publicCategory);
        Long p5 = createPost(publicCategory);
        postService.pin(pinnedOld, true);

        Set<Long> collected = new HashSet<>();
        Long cursor = null;
        int totalReturned = 0;
        for (int i = 0; i < 10; i++) {
            List<PostSummary> page = postService.listPosts(publicCategory.getId(), cursor, 2, Set.of(), null);
            if (page.isEmpty()) {
                break;
            }
            totalReturned += page.size();
            page.forEach(p -> collected.add(p.id()));
            // 다음 커서는 이번 페이지의 "일반글" 중 마지막 id로 이어간다 (고정글은 페이징 대상이 아님)
            Long lastGeneralId = page.stream().filter(p -> !p.pinned()).map(PostSummary::id)
                    .reduce((a, b) -> b).orElse(null);
            if (lastGeneralId == null) {
                break;
            }
            cursor = lastGeneralId;
        }

        assertEquals(Set.of(pinnedOld, p2, p3, p4, p5), collected);
        assertEquals(5, totalReturned, "중복 없이 5개 글이 정확히 한 번씩만 반환되어야 한다");
    }

    @Test
    void 작성자_본인은_게시글을_수정할_수_있다() {
        Long postId = createPost(publicCategory);

        postService.updatePost(postId, author.getId(), false, "수정된 제목", null, null, "수정된 내용", "요약");

        Post post = postRepository.findById(postId).orElseThrow();
        assertEquals("수정된 제목", post.getTitle());
    }

    @Test
    void 작성자가_아니면_수정할_수_없다() {
        Long postId = createPost(publicCategory);

        assertThrows(AccessDeniedException.class, () ->
                postService.updatePost(postId, otherEmployee.getId(), false, "제목", null, null, "내용", "요약"));
    }

    @Test
    void 관리자는_작성자가_아니어도_수정할_수_있다() {
        Long postId = createPost(publicCategory);

        postService.updatePost(postId, otherEmployee.getId(), true, "관리자 수정", null, null, "내용", "요약");

        Post post = postRepository.findById(postId).orElseThrow();
        assertEquals("관리자 수정", post.getTitle());
    }

    @Test
    void 게시글_삭제는_소프트_삭제이며_이후_조회되지_않는다() {
        Long postId = createPost(publicCategory);

        postService.deletePost(postId, author.getId(), false);

        assertThrows(EntityNotFoundException.class, () -> postService.getPost(postId, Set.of(), null));
        Post post = postRepository.findById(postId).orElseThrow();
        assertFalse(post.getDeletedAt() == null);
    }

    @Test
    void 임시저장_게시글은_발행일이_없고_목록에_노출되지_않는다() {
        Long postId = createDraft(publicCategory);

        Post post = postRepository.findById(postId).orElseThrow();
        assertEquals(PostStatus.DRAFT, post.getStatus());
        assertTrue(post.getPublishedAt() == null);

        List<PostSummary> posts = postService.listPosts(publicCategory.getId(), null, 10, Set.of(), null);
        assertTrue(posts.stream().noneMatch(p -> p.id().equals(postId)));
    }

    @Test
    void 작성자가_발행하면_발행일이_기록되고_목록에_노출된다() {
        Long postId = createDraft(publicCategory);

        postService.publish(postId, author.getId(), false);

        Post post = postRepository.findById(postId).orElseThrow();
        assertEquals(PostStatus.PUBLISHED, post.getStatus());
        assertTrue(post.getPublishedAt() != null);

        List<PostSummary> posts = postService.listPosts(publicCategory.getId(), null, 10, Set.of(), null);
        assertTrue(posts.stream().anyMatch(p -> p.id().equals(postId)));
    }

    @Test
    void 작성자가_아니면_발행할_수_없다() {
        Long postId = createDraft(publicCategory);

        assertThrows(AccessDeniedException.class, () -> postService.publish(postId, otherEmployee.getId(), false));
    }

    @Test
    void 제목에_포함된_키워드로_검색된다() {
        Long matched = createPostWithContent(publicCategory, "분기별 실적 발표 안내", "내용입니다");
        createPostWithContent(publicCategory, "전혀 다른 글", "상관없는 내용입니다");

        List<PostSummary> results = postService.searchPosts("실적", publicCategory.getId(), null, 10, Set.of(), null);

        assertTrue(results.stream().anyMatch(p -> p.id().equals(matched)));
        assertEquals(1, results.size());
    }

    @Test
    void 본문에_포함된_키워드로도_검색된다() {
        Long matched = createPostWithContent(publicCategory, "제목", "분기별 실적이 크게 개선되었습니다");

        List<PostSummary> results = postService.searchPosts("실적", publicCategory.getId(), null, 10, Set.of(), null);

        assertTrue(results.stream().anyMatch(p -> p.id().equals(matched)));
    }

    @Test
    void 접근권한이_없는_카테고리의_글은_검색결과에서_제외된다() {
        createPostWithContent(employeeCategory, "사내 실적 보고서", "내용");

        List<PostSummary> results = postService.searchPosts("실적", null, null, 10, Set.of(), null);

        assertTrue(results.isEmpty());
    }

    @Test
    void 빈_키워드로_검색하면_예외가_발생한다() {
        assertThrows(IllegalArgumentException.class, () ->
                postService.searchPosts("  ", null, null, 10, Set.of(), null));
    }

    private Long createPost(Category category) {
        Long id = postService.createPost(author.getId(), Set.of("ROLE_EMPLOYEE"), category.getId(), "제목", null, null, "내용", "요약", PostStatus.PUBLISHED);
        createdPostIds.add(id);
        return id;
    }

    private Long createDraft(Category category) {
        Long id = postService.createPost(author.getId(), Set.of("ROLE_EMPLOYEE"), category.getId(), "제목", null, null, "내용", "요약", PostStatus.DRAFT);
        createdPostIds.add(id);
        return id;
    }

    private Long createPostWithContent(Category category, String title, String content) {
        Long id = postService.createPost(author.getId(), Set.of("ROLE_EMPLOYEE"), category.getId(), title, null, null, content, "요약", PostStatus.PUBLISHED);
        createdPostIds.add(id);
        return id;
    }
}
