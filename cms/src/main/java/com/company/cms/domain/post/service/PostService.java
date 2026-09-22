package com.company.cms.domain.post.service;

import com.company.cms.domain.post.dto.PostSummary;
import com.company.cms.domain.post.entity.Category;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.entity.Post;
import com.company.cms.domain.post.entity.PostStatus;
import com.company.cms.domain.post.entity.PostTag;
import com.company.cms.domain.post.event.NoticeDeletedEvent;
import com.company.cms.domain.post.event.NoticePublishedEvent;
import com.company.cms.domain.post.event.NoticeUpdatedEvent;
import com.company.cms.domain.post.repository.CategoryRepository;
import com.company.cms.domain.post.repository.PostReadRepository;
import com.company.cms.domain.post.repository.PostRepository;
import com.company.cms.domain.user.entity.User;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PostService {

    private static final int DEFAULT_PAGE_SIZE = 20;
    public static final int DEFAULT_LIST_PAGE_SIZE = 10;
    private static final int MAX_PAGE_SIZE = 50;
    private static final int PINNED_LIMIT = 5;
    // 목록의 N 표시: 게시된 지 이 기간 안이고 아직 열어 보지 않은 글
    // 목록의 N 표시는 게시 후 이 기간 안의 안 읽은 글에만 붙는다. 지나면 안 읽었어도 사라진다
    static final java.time.Duration NEW_WINDOW = java.time.Duration.ofDays(3);

    // 공지사항 카테고리(프론트 api/notices.ts 의 NOTICE_CATEGORY_SLUG 와 같은 값)
    public static final String NOTICE_CATEGORY_SLUG = "notice";

    private final PostRepository postRepository;
    private final PostReadRepository postReadRepository;
    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional
    public Long createPost(Long authorId, Long categoryId, String title, PostTag tag, String content, String summary, PostStatus status) {
        // 글에는 작성자 참조(FK)만 필요하다. 행을 읽지 않고 참조만 건다 (로그인한 사용자라 존재한다)
        User author = userRepository.getReferenceById(authorId);
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new EntityNotFoundException("카테고리를 찾을 수 없습니다."));
        // 말머리는 카테고리에 맞는 것만 단다 (공지: 공지/중요/이벤트, 게시판: 일반/익명)
        PostTag resolvedTag = PostTag.resolve(tag, isNotice(category));

        Post post = Post.builder()
                .category(category)
                .author(author)
                .title(title)
                .tag(resolvedTag)
                .content(content)
                .summary(summary)
                .status(status)
                .build();

        Post saved = postRepository.save(post);
        if (status == PostStatus.PUBLISHED) announceIfNotice(saved);
        return saved.getId();
    }

    @Transactional
    public void publish(Long postId, Long requesterId, boolean isAdmin) {
        Post post = postRepository.findByIdAndDeletedAtIsNull(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."));

        assertOwnerOrAdmin(post, requesterId, isAdmin);
        boolean wasPublished = post.getStatus() == PostStatus.PUBLISHED;
        post.publish();
        // 임시저장 → 게시로 바뀐 순간에만 알린다 (이미 게시된 글을 다시 눌러도 알림이 중복되지 않게)
        if (!wasPublished) announceIfNotice(post);
    }

    // 공지사항 카테고리 글이 게시되면 사내 채팅(MessengerService)이 전체 방에 알림을 올리도록 이벤트를 낸다
    private void announceIfNotice(Post post) {
        if (NOTICE_CATEGORY_SLUG.equals(post.getCategory().getSlug())) {
            eventPublisher.publishEvent(new NoticePublishedEvent(post.getId(), post.getAuthor().getId(), chatTitle(post), post.getSummary()));
        }
    }

    private static boolean isNotice(Category category) {
        return NOTICE_CATEGORY_SLUG.equals(category.getSlug());
    }

    // 채팅 알림 카드에 보이는 제목. 중요·이벤트 공지는 "[중요] 제목"처럼 말머리를 앞에 붙인다 (기본 "공지"는 붙이지 않는다)
    private static String chatTitle(Post post) {
        return post.getTag() == PostTag.NOTICE ? post.getTitle() : "[" + post.getTag().label() + "] " + post.getTitle();
    }

    // 열어 보면 로그인한 사용자의 읽음 기록을 남긴다 (목록의 N 표시가 사라진다)
    @Transactional
    public Post getPost(Long postId, Set<String> viewerRoles, Long viewerId) {
        Post post = postRepository.findByIdWithAttachments(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."));

        CategoryAccessPolicy.assertReadable(post.getCategory().getAccessLevel(), viewerRoles);
        // DB 는 UPDATE 한 문장으로, 응답에 실을 엔티티 값은 메모리에서 맞춘다 (view_count 는 더티 체크 대상이 아니다)
        postRepository.increaseViewCount(postId);
        post.increaseViewCount();
        if (viewerId != null) postReadRepository.insertIgnore(postId, viewerId);

        return post;
    }

    // 로그인한 사용자에게는 "게시된 지 3일(NEW_WINDOW) 안이고 아직 열어 보지 않은 글"에 unread 를 켠다. 읽음 기록은 SQL 한 번으로 모아 본다.
    private List<PostSummary> markUnread(List<PostSummary> posts, Long viewerId) {
        if (viewerId == null || posts.isEmpty()) return posts;
        LocalDateTime since = LocalDateTime.now().minus(NEW_WINDOW);
        List<Long> candidates = posts.stream()
                .filter(p -> p.publishedAt() != null && p.publishedAt().isAfter(since))
                .map(PostSummary::id)
                .toList();
        if (candidates.isEmpty()) return posts;
        Set<Long> read = new HashSet<>(postReadRepository.findReadPostIds(viewerId, candidates));
        return posts.stream().map(p -> p.withUnread(candidates.contains(p.id()) && !read.contains(p.id()))).toList();
    }

    // 목록 조회가 카테고리를 slug 로 받을 때 id 로 바꾼다. 프론트가 id 를 알려고 /categories 를 먼저 부르지 않게 한다.
    // 목록 요청마다 한 번씩 나가던 조회라 캐시한다 (CategoryService 가 카테고리를 바꿀 때 지운다). 없는 slug 도 캐시된다
    @Cacheable(cacheNames = "categoryIds", key = "#slug")
    public java.util.Optional<Long> categoryIdBySlug(String slug) {
        return categoryRepository.findBySlug(slug).map(Category::getId);
    }

    public List<PostSummary> listPosts(Long categoryId, Long cursorId, int size, Set<String> viewerRoles, Long viewerId) {
        List<CategoryAccessLevel> allowedLevels = allowedAccessLevels(viewerRoles);
        Pageable pageable = PageRequest.of(0, size > 0 ? size : DEFAULT_PAGE_SIZE);

        List<PostSummary> generalPosts = postRepository.findPostsByCursor(allowedLevels, categoryId, cursorId, pageable);

        // 고정글은 커서 페이징 대상이 아니라 첫 페이지(cursorId == null)에서만 상단에 얹어 보여준다.
        if (cursorId != null) {
            return markUnread(generalPosts, viewerId);
        }

        List<PostSummary> pinnedPosts =
                postRepository.findPinnedPosts(allowedLevels, categoryId, PageRequest.of(0, PINNED_LIMIT));

        List<PostSummary> result = new ArrayList<>(pinnedPosts);
        result.addAll(generalPosts);
        return markUnread(result, viewerId);
    }

    // "내 글": 임시저장 글이 먼저, 그 다음 최신순. page(0부터)/size 로 잘라 읽는다.
    public Page<PostSummary> listMyPosts(Long authorId, int page, int size) {
        return postRepository.findMyPage(authorId, pageRequest(page, size));
    }

    // 번호 기반 페이지 목록. 공지사항·게시판 화면이 page(0부터)/size 로 잘라 읽는다. 고정글이 먼저 온다.
    // tag 를 주면 그 말머리 글만 (게시판의 일반게시판/익명게시판 탭).
    public Page<PostSummary> pagePosts(Long categoryId, PostTag tag, int page, int size, Set<String> viewerRoles, Long viewerId) {
        Page<PostSummary> found = postRepository.findPage(allowedAccessLevels(viewerRoles), categoryId, tag, pageRequest(page, size));
        List<PostSummary> marked = markUnread(found.getContent(), viewerId);
        return marked == found.getContent() ? found : new org.springframework.data.domain.PageImpl<>(marked, found.getPageable(), found.getTotalElements());
    }

    private static Pageable pageRequest(int page, int size) {
        return PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, MAX_PAGE_SIZE));
    }

    // 키워드 검색: 관련도가 아닌 최신순(id DESC) 커서 페이징이므로 고정글 우선 노출은 적용하지 않는다.
    public List<PostSummary> searchPosts(String keyword, Long categoryId, Long cursorId, int size, Set<String> viewerRoles, Long viewerId) {
        if (keyword == null || keyword.isBlank()) {
            throw new IllegalArgumentException("검색어를 입력해주세요.");
        }

        List<String> allowedLevelNames = allowedAccessLevels(viewerRoles).stream().map(Enum::name).toList();
        Pageable pageable = PageRequest.of(0, size > 0 ? size : DEFAULT_PAGE_SIZE);

        return markUnread(postRepository.searchPostsByCursor(allowedLevelNames, categoryId, cursorId, keyword, pageable)
                .stream()
                .map(this::toPostSummary)
                .toList(), viewerId);
    }

    private PostSummary toPostSummary(Object[] row) {
        return new PostSummary(
                ((Number) row[0]).longValue(),
                (String) row[1],
                PostTag.valueOf((String) row[2]),
                (String) row[3],
                ((Number) row[4]).longValue(),
                toBoolean(row[5]),
                toLocalDateTime(row[6]),
                (String) row[7],
                CategoryAccessLevel.valueOf((String) row[8]),
                (String) row[9]
        );
    }

    private boolean toBoolean(Object value) {
        if (value instanceof Boolean bool) {
            return bool;
        }
        return ((Number) value).intValue() != 0;
    }

    private LocalDateTime toLocalDateTime(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof LocalDateTime localDateTime) {
            return localDateTime;
        }
        if (value instanceof java.sql.Timestamp timestamp) {
            return timestamp.toLocalDateTime();
        }
        throw new IllegalStateException("예상치 못한 날짜 타입입니다: " + value.getClass());
    }

    @Transactional
    public void updatePost(Long postId, Long requesterId, boolean isAdmin, String title, PostTag tag, String content, String summary) {
        Post post = postRepository.findByIdAndDeletedAtIsNull(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."));

        assertOwnerOrAdmin(post, requesterId, isAdmin);
        // 말머리를 바꾸면 카테고리에 맞는지 확인하고, 안 보내면 그대로 둔다
        post.update(title, tag == null ? null : PostTag.resolve(tag, isNotice(post.getCategory())), content, summary);
        // 게시된 공지의 제목·요약이 바뀌면 채팅의 알림 카드도 따라가게 한다
        if (post.getStatus() == PostStatus.PUBLISHED && NOTICE_CATEGORY_SLUG.equals(post.getCategory().getSlug())) {
            eventPublisher.publishEvent(new NoticeUpdatedEvent(post.getId(), chatTitle(post), post.getSummary()));
        }
    }

    @Transactional
    public void deletePost(Long postId, Long requesterId, boolean isAdmin) {
        Post post = postRepository.findByIdAndDeletedAtIsNull(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."));

        assertOwnerOrAdmin(post, requesterId, isAdmin);
        post.softDelete();
        // 채팅에 올라간 공지 알림도 함께 지워지게 한다 (삭제된 글로 이어지는 링크가 남지 않도록)
        if (NOTICE_CATEGORY_SLUG.equals(post.getCategory().getSlug())) {
            eventPublisher.publishEvent(new NoticeDeletedEvent(post.getId()));
        }
    }

    @Transactional
    public void pin(Long postId, boolean isAdmin) {
        assertAdmin(isAdmin);
        postRepository.findByIdAndDeletedAtIsNull(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."))
                .pin();
    }

    @Transactional
    public void unpin(Long postId, boolean isAdmin) {
        assertAdmin(isAdmin);
        postRepository.findByIdAndDeletedAtIsNull(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."))
                .unpin();
    }

    private List<CategoryAccessLevel> allowedAccessLevels(Set<String> viewerRoles) {
        if (viewerRoles.contains("ROLE_ADMIN")) {
            return List.of(CategoryAccessLevel.PUBLIC, CategoryAccessLevel.EMPLOYEE, CategoryAccessLevel.ADMIN);
        }
        if (viewerRoles.contains("ROLE_EMPLOYEE")) {
            return List.of(CategoryAccessLevel.PUBLIC, CategoryAccessLevel.EMPLOYEE);
        }
        return List.of(CategoryAccessLevel.PUBLIC);
    }

    private void assertOwnerOrAdmin(Post post, Long requesterId, boolean isAdmin) {
        if (isAdmin) {
            return;
        }
        if (!post.getAuthor().getId().equals(requesterId)) {
            throw new AccessDeniedException("본인이 작성한 게시글만 수정/삭제할 수 있습니다.");
        }
    }

    private void assertAdmin(boolean isAdmin) {
        if (!isAdmin) {
            throw new AccessDeniedException("관리자 전용 기능입니다.");
        }
    }
}
