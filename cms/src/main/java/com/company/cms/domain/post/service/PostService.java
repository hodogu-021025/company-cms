package com.company.cms.domain.post.service;

import com.company.cms.domain.department.repository.DepartmentRepository;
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
import com.company.cms.domain.post.repository.PostCommentRepository;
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
    // 검색어 길이 상한
    public static final int MAX_KEYWORD_LENGTH = 100;
    // 목록의 N 표시: 게시된 지 이 기간 안이고 아직 열어 보지 않은 글
    // 목록의 N 표시는 게시 후 이 기간 안의 안 읽은 글에만 붙는다. 지나면 안 읽었어도 사라진다
    public static final java.time.Duration NEW_WINDOW = java.time.Duration.ofDays(3);

    // 공지사항 카테고리(프론트 api/notices.ts 의 NOTICE_CATEGORY_SLUG 와 같은 값)
    public static final String NOTICE_CATEGORY_SLUG = "notice";

    private final PostRepository postRepository;
    private final PostReadRepository postReadRepository;
    private final PostCommentRepository commentRepository;
    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final DepartmentRepository departmentRepository;
    private final ApplicationEventPublisher eventPublisher;

    // 쓰기는 그 게시판을 읽을 수 있는 사람만, 사용 중인 게시판에만 한다. 회원가입은 누구나 할 수 있어
    // 로그인만으로는 부족하다 (고객 계정이 직원 게시판에 글을 올리지 못하게)
    @Transactional
    public Long createPost(Long authorId, Set<String> roles, Long categoryId, String title, PostTag tag, String team, String content, String summary, PostStatus status) {
        boolean isAdmin = roles.contains("ROLE_ADMIN");
        // 글에는 작성자 참조(FK)만 필요하다. 행을 읽지 않고 참조만 건다 (로그인한 사용자라 존재한다)
        User author = userRepository.getReferenceById(authorId);
        Category category = categoryRepository.findById(categoryId)
                .orElseThrow(() -> new EntityNotFoundException("카테고리를 찾을 수 없습니다."));
        if (!category.isActive()) {
            throw new IllegalArgumentException("사용하지 않는 게시판입니다.");
        }
        CategoryAccessPolicy.assertReadable(category.getAccessLevel(), roles);
        // 말머리는 카테고리에 맞는 것만 단다 (공지: 공지/중요/이벤트, 게시판: 일반/익명)
        PostTag resolvedTag = PostTag.resolve(tag, isNotice(category));

        Post post = Post.builder()
                .category(category)
                .author(author)
                .title(title)
                .tag(resolvedTag)
                .team(resolveTeam(team, isNotice(category), authorId, isAdmin))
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

    // 공지 범위. 팀 공지(부서 이름)는 공지사항에서만 뜻이 있고, 관리자는 아무 부서에나, 그 밖의 직원은 본인 부서에만 올릴 수 있다
    private String resolveTeam(String team, boolean notice, Long authorId, boolean isAdmin) {
        if (!notice || team == null || team.isBlank()) return null;
        String cleaned = team.strip();
        if (!departmentRepository.existsByName(cleaned)) {
            throw new IllegalArgumentException("없는 부서입니다: " + cleaned);
        }
        if (!isAdmin && !cleaned.equals(userRepository.findDepartmentById(authorId).orElse(null))) {
            throw new IllegalArgumentException("팀 공지는 본인 부서에만 올릴 수 있습니다.");
        }
        return cleaned;
    }

    // 팀 공지를 어디까지 보나: 직원(팀장·관리자 포함)은 모든 팀 것을 본다 (공지사항의 팀 공지 탭에서 팀별로 고른다).
    // 회원·비회원은 못 본다. 쓰기는 여전히 본인 부서에만(관리자는 모든 부서). 알림 카드의 "팀 공지"는 본인 부서 것만 알린다
    private record TeamView(boolean seeAll, String team) {
    }

    private static TeamView teamView(Set<String> viewerRoles, Long viewerId) {
        boolean staff = viewerRoles.contains("ROLE_ADMIN") || viewerRoles.contains("ROLE_MANAGER") || viewerRoles.contains("ROLE_EMPLOYEE");
        return new TeamView(viewerId != null && staff, null);
    }

    // 보는 사람의 부서 (비회원·부서 없음이면 null)
    @Transactional(readOnly = true)
    public String departmentOf(Long viewerId) {
        return viewerId == null ? null : userRepository.findDepartmentById(viewerId).orElse(null);
    }

    // 팀 공지 탭에 놓는 부서 순서. 여기 없는 부서는 그 뒤에 이름순으로 붙는다
    static final List<String> NOTICE_TEAM_ORDER = List.of("개발팀", "운영팀", "영업팀", "경영진");

    // 팀 공지 탭의 팀 목록: 직원에게는 부서 표의 모든 부서(NOTICE_TEAM_ORDER 순), 그 밖에는 없음
    @Transactional(readOnly = true)
    public List<String> noticeTeams(Set<String> viewerRoles, Long viewerId) {
        if (!teamView(viewerRoles, viewerId).seeAll()) return List.of();
        return departmentRepository.findAllByOrderByNameAsc().stream()
                .map(com.company.cms.domain.department.entity.Department::getName)
                .sorted(java.util.Comparator.comparingInt((String name) -> {
                    int index = NOTICE_TEAM_ORDER.indexOf(name);
                    return index < 0 ? NOTICE_TEAM_ORDER.size() : index;
                }))
                .toList();
    }

    // 공지사항 카테고리 글이 게시되면 사내 채팅(MessengerService)이 전체 방에 알림을 올리도록 이벤트를 낸다 (팀 공지는 채팅 쪽에서 거른다)
    private void announceIfNotice(Post post) {
        if (NOTICE_CATEGORY_SLUG.equals(post.getCategory().getSlug())) {
            eventPublisher.publishEvent(new NoticePublishedEvent(post.getId(), post.getAuthor().getId(), chatTitle(post), post.getSummary(), post.getTeam()));
        }
    }

    private static boolean isNotice(Category category) {
        return NOTICE_CATEGORY_SLUG.equals(category.getSlug());
    }

    // 채팅 알림 카드에 보이는 제목. 중요·이벤트 공지는 "[중요] 제목"처럼 말머리를 앞에 붙인다 (기본 "공지"는 붙이지 않는다)
    private static String chatTitle(Post post) {
        return post.getTag() == PostTag.NOTICE ? post.getTitle() : "[" + post.getTag().label() + "] " + post.getTitle();
    }

    // 열어 보면 로그인한 사용자의 읽음 기록을 남긴다 (목록의 N 표시가 사라진다).
    // 조회수는 사람마다 처음 읽을 때만 오른다 (읽음 기록이 새로 생길 때). 새로고침이나 작성자 본인이 봐서는 오르지 않는다
    @Transactional
    public Post getPost(Long postId, Set<String> viewerRoles, Long viewerId) {
        Post post = postRepository.findByIdWithAttachments(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."));

        assertCanRead(post, viewerRoles, viewerId);
        boolean firstRead = viewerId != null && postReadRepository.insertIgnore(postId, viewerId) > 0;
        boolean author = viewerId != null && viewerId.equals(post.getAuthor().getId());
        if (viewerId == null || (firstRead && !author)) {
            // DB 는 UPDATE 한 문장으로, 응답에 실을 엔티티 값은 메모리에서 맞춘다 (view_count 는 더티 체크 대상이 아니다)
            postRepository.increaseViewCount(postId);
            post.increaseViewCount();
        }

        return post;
    }

    // 댓글처럼 글에 딸린 것을 읽고 쓸 때: 조회수·읽음 기록 없이, 이 사람이 볼 수 있는 글인지만 확인한다
    public Post readablePost(Long postId, Set<String> viewerRoles, Long viewerId) {
        Post post = postRepository.findByIdAndDeletedAtIsNull(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."));
        assertCanRead(post, viewerRoles, viewerId);
        return post;
    }

    // 임시저장 글은 작성자·관리자만 (다른 사람에게는 없는 글), 카테고리 접근 등급, 그리고 팀 공지는 직원만
    private void assertCanRead(Post post, Set<String> viewerRoles, Long viewerId) {
        if (post.getStatus() == PostStatus.DRAFT && !post.getAuthor().getId().equals(viewerId) && !viewerRoles.contains("ROLE_ADMIN")) {
            throw new EntityNotFoundException("게시글을 찾을 수 없습니다.");
        }
        CategoryAccessPolicy.assertReadable(post.getCategory().getAccessLevel(), viewerRoles);
        if (post.getTeam() != null) {
            TeamView view = teamView(viewerRoles, viewerId);
            if (!view.seeAll()) {
                throw new AccessDeniedException("팀 공지는 직원만 볼 수 있습니다.");
            }
        }
    }

    // 로그인한 사용자에게는 "게시된 지 3일(NEW_WINDOW) 안이고 아직 열어 보지 않은 글"에 unread 를 켠다. 읽음 기록은 SQL 한 번으로 모아 본다.
    // 목록에 N 표시와 댓글 수를 붙인다
    private List<PostSummary> decorate(List<PostSummary> posts, Long viewerId) {
        return withCommentCounts(markUnread(posts, viewerId));
    }

    // 목록에 실린 글들의 댓글 수를 한 번에 세어 붙인다 (댓글이 하나도 없으면 목록을 그대로 둔다)
    private List<PostSummary> withCommentCounts(List<PostSummary> posts) {
        if (posts.isEmpty()) return posts;
        java.util.Map<Long, Long> counts = new java.util.HashMap<>();
        for (Object[] row : commentRepository.countLiveByPostIds(posts.stream().map(PostSummary::id).toList())) {
            counts.put((Long) row[0], ((Number) row[1]).longValue());
        }
        if (counts.isEmpty()) return posts;
        return posts.stream().map(p -> p.withCommentCount(counts.getOrDefault(p.id(), 0L))).toList();
    }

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
        TeamView view = teamView(viewerRoles, viewerId);
        Pageable pageable = cursorPage(size);

        List<PostSummary> generalPosts = postRepository.findPostsByCursor(allowedLevels, categoryId, cursorId, view.team(), view.seeAll(), pageable);

        // 고정글은 커서 페이징 대상이 아니라 첫 페이지(cursorId == null)에서만 상단에 얹어 보여준다.
        if (cursorId != null) {
            return decorate(generalPosts, viewerId);
        }

        List<PostSummary> pinnedPosts =
                postRepository.findPinnedPosts(allowedLevels, categoryId, view.team(), view.seeAll(), PageRequest.of(0, PINNED_LIMIT));

        List<PostSummary> result = new ArrayList<>(pinnedPosts);
        result.addAll(generalPosts);
        return decorate(result, viewerId);
    }

    // "내 글": 임시저장 글이 먼저, 그 다음 최신순. page(0부터)/size 로 잘라 읽는다.
    public Page<PostSummary> listMyPosts(Long authorId, int page, int size) {
        Page<PostSummary> found = postRepository.findMyPage(authorId, pageRequest(page, size));
        List<PostSummary> counted = withCommentCounts(found.getContent());
        return counted == found.getContent() ? found : new org.springframework.data.domain.PageImpl<>(counted, found.getPageable(), found.getTotalElements());
    }

    // 번호 기반 페이지 목록. 공지사항·게시판 화면이 page(0부터)/size 로 잘라 읽는다. 고정글이 먼저 온다.
    // tag 를 주면 그 말머리 글만 (게시판의 일반게시판/익명게시판 탭). scope 는 공지사항의 전체 공지(ALL)/팀 공지(TEAM) 탭
    // teamFilter: 팀 공지 탭에서 고른 팀 (없으면 모든 팀). keyword 가 있으면 제목·본문 검색 결과(최신순, 고정글 우선 없음)
    public Page<PostSummary> pagePosts(Long categoryId, PostTag tag, String scope, String teamFilter, String keyword, int page, int size, Set<String> viewerRoles, Long viewerId) {
        TeamView view = teamView(viewerRoles, viewerId);
        String resolvedScope = scope == null ? null : scope.strip().toUpperCase();
        if (resolvedScope != null && !resolvedScope.equals("ALL") && !resolvedScope.equals("TEAM")) resolvedScope = null;
        String team = teamFilter == null || teamFilter.isBlank() ? null : teamFilter.strip();
        String q = keyword == null ? "" : keyword.strip();
        if (q.length() > MAX_KEYWORD_LENGTH) {
            throw new IllegalArgumentException("검색어는 " + MAX_KEYWORD_LENGTH + "자까지 입력할 수 있습니다.");
        }
        Page<PostSummary> found;
        if (q.isEmpty()) {
            found = postRepository.findPage(allowedAccessLevels(viewerRoles), categoryId, tag, view.team(), view.seeAll(), resolvedScope, team, pageRequest(page, size));
        } else {
            String booleanQuery = com.company.cms.common.search.FulltextQuery.booleanPhrases(q);
            found = booleanQuery != null
                    ? postRepository.searchPageFulltext(allowedAccessLevels(viewerRoles).stream().map(Enum::name).toList(), categoryId,
                            tag == null ? null : tag.name(), view.team(), view.seeAll(), resolvedScope, team, booleanQuery, pageRequest(page, size))
                            .map(this::toPostSummary)
                    : postRepository.searchPageLike(allowedAccessLevels(viewerRoles), categoryId, tag, view.team(), view.seeAll(), resolvedScope, team,
                            com.company.cms.common.search.FulltextQuery.escapeLike(q), pageRequest(page, size));
        }
        List<PostSummary> marked = decorate(found.getContent(), viewerId);
        return marked == found.getContent() ? found : new org.springframework.data.domain.PageImpl<>(marked, found.getPageable(), found.getTotalElements());
    }

    private static Pageable pageRequest(int page, int size) {
        return PageRequest.of(Math.max(page, 0), Math.clamp(size, 1, MAX_PAGE_SIZE));
    }

    // 커서 목록·검색의 한 번 크기 (0 이하면 기본값, 상한 MAX_PAGE_SIZE)
    private static Pageable cursorPage(int size) {
        return PageRequest.of(0, Math.clamp(size > 0 ? size : DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE));
    }

    // 키워드 검색: 관련도가 아닌 최신순(id DESC) 커서 페이징이므로 고정글 우선 노출은 적용하지 않는다.
    public List<PostSummary> searchPosts(String keyword, Long categoryId, Long cursorId, int size, Set<String> viewerRoles, Long viewerId) {
        if (keyword == null || keyword.isBlank()) {
            throw new IllegalArgumentException("검색어를 입력해주세요.");
        }

        List<String> allowedLevelNames = allowedAccessLevels(viewerRoles).stream().map(Enum::name).toList();
        TeamView view = teamView(viewerRoles, viewerId);
        Pageable pageable = cursorPage(size);

        return decorate(postRepository.searchPostsByCursor(allowedLevelNames, categoryId, cursorId, keyword, view.team(), view.seeAll(), pageable)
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
                (String) row[4],
                ((Number) row[5]).longValue(),
                toBoolean(row[6]),
                toLocalDateTime(row[7]),
                (String) row[8],
                CategoryAccessLevel.valueOf((String) row[9]),
                (String) row[10]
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
    public void updatePost(Long postId, Long requesterId, boolean isAdmin, String title, PostTag tag, String team, String content, String summary) {
        Post post = postRepository.findByIdAndDeletedAtIsNull(postId)
                .orElseThrow(() -> new EntityNotFoundException("게시글을 찾을 수 없습니다."));

        assertOwnerOrAdmin(post, requesterId, isAdmin);
        // 말머리를 바꾸면 카테고리에 맞는지 확인하고, 안 보내면 그대로 둔다. 공지 범위는 보낸 대로 (비우면 전체 공지).
        // 팀을 그대로 두면 부서 확인을 건너뛴다 (부서를 옮긴 직원도 예전 부서에 쓴 팀 공지의 내용은 고칠 수 있게)
        String requestedTeam = team == null || team.isBlank() ? null : team.strip();
        String resolvedTeam = requestedTeam != null && requestedTeam.equals(post.getTeam())
                ? post.getTeam()
                : resolveTeam(team, isNotice(post.getCategory()), requesterId, isAdmin);
        post.update(title, tag == null ? null : PostTag.resolve(tag, isNotice(post.getCategory())), resolvedTeam, content, summary);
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
