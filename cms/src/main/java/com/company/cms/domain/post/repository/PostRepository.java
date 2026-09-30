package com.company.cms.domain.post.repository;

import com.company.cms.domain.post.dto.PostSummary;
import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.entity.Post;
import com.company.cms.domain.post.entity.PostTag;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

// 목록 조회의 팀 공지 조건(:team, :seeAllTeams): 팀 공지(p.team 이 있는 글)는 seeAllTeams(직원)이거나 같은 부서(team)일 때만 보인다.
// 전체 공지·게시판 글(p.team 이 null)은 조건과 무관하게 보인다
public interface PostRepository extends JpaRepository<Post, Long> {

    // category/author를 즉시 로딩: 트랜잭션 종료 후(컨트롤러 등에서) 접근해도 LazyInitializationException이 나지 않도록 함
    @Query("""
        SELECT p FROM Post p
        JOIN FETCH p.category
        JOIN FETCH p.author
        WHERE p.id = :id AND p.deletedAt IS NULL
        """)
    Optional<Post> findByIdAndDeletedAtIsNull(@Param("id") Long id);

    // 상세 조회 전용: 응답 DTO 변환에 attachments까지 필요하므로 별도로 즉시 로딩
    @Query("""
        SELECT DISTINCT p FROM Post p
        JOIN FETCH p.category
        JOIN FETCH p.author
        LEFT JOIN FETCH p.attachments
        WHERE p.id = :id AND p.deletedAt IS NULL
        """)
    Optional<Post> findByIdWithAttachments(@Param("id") Long id);

    // 조회수 +1 을 DB 에서 바로 한다 (읽고-더하고-쓰기가 아니라 동시에 열어도 빠지지 않는다). Post.viewCount 주석 참고
    @Modifying
    @Query("UPDATE Post p SET p.viewCount = p.viewCount + 1 WHERE p.id = :id")
    void increaseViewCount(@Param("id") Long id);

    // 부서 이름이 바뀌면 그 부서의 팀 공지도 따라간다 (users.department 와 같은 규칙)
    @Modifying
    @Query("UPDATE Post p SET p.team = :to WHERE p.team = :from")
    void renameTeam(@Param("from") String from, @Param("to") String to);

    // "내 글" 목록: 상태(임시저장/발행) 무관하게 본인이 쓴 글 전부. 임시저장 글은 다른 조회 API에서는
    // 전부 PUBLISHED로 필터링돼서 안 보이므로, 작성자 본인이 이어서 쓸 글을 다시 찾을 유일한 통로다.
    // 이어 쓸 임시저장 글이 먼저 오고, 그 안에서는 최신순. 번호 페이지로 잘라 읽는다.
    @Query(value = """
        SELECT new com.company.cms.domain.post.dto.PostSummary(
            p.id, p.title, p.tag, p.team, p.summary, p.viewCount, p.isPinned, p.publishedAt,
            p.category.name, p.category.accessLevel,
            CASE WHEN p.tag = com.company.cms.domain.post.entity.PostTag.ANONYMOUS THEN '익명' ELSE p.author.fullName END)
        FROM Post p
        JOIN p.category
        JOIN p.author
        WHERE p.deletedAt IS NULL AND p.author.id = :authorId
        ORDER BY CASE WHEN p.status = com.company.cms.domain.post.entity.PostStatus.DRAFT THEN 0 ELSE 1 END, p.id DESC
        """,
        countQuery = "SELECT COUNT(p) FROM Post p WHERE p.deletedAt IS NULL AND p.author.id = :authorId")
    Page<PostSummary> findMyPage(@Param("authorId") Long authorId, Pageable pageable);

    // 고정 게시글: 커서 페이징 대상이 아니라 첫 페이지에서 별도로 항상 상단 노출 (카테고리당 소수이므로 페이지네이션 불필요)
    // content(LONGTEXT)는 목록에 필요 없으므로 DTO로 프로젝션해 로드하지 않음
    @Query("""
        SELECT new com.company.cms.domain.post.dto.PostSummary(
            p.id, p.title, p.tag, p.team, p.summary, p.viewCount, p.isPinned, p.publishedAt,
            p.category.name, p.category.accessLevel,
            CASE WHEN p.tag = com.company.cms.domain.post.entity.PostTag.ANONYMOUS THEN '익명' ELSE p.author.fullName END)
        FROM Post p
        JOIN p.category
        JOIN p.author
        WHERE p.deletedAt IS NULL
          AND p.status = com.company.cms.domain.post.entity.PostStatus.PUBLISHED
          AND p.isPinned = true
          AND p.category.accessLevel IN :allowedAccessLevels
          AND (:categoryId IS NULL OR p.category.id = :categoryId)
          AND (p.team IS NULL OR :seeAllTeams = true OR p.team = :team)
        ORDER BY p.id DESC
        """)
    List<PostSummary> findPinnedPosts(@Param("allowedAccessLevels") List<CategoryAccessLevel> allowedAccessLevels,
                                       @Param("categoryId") Long categoryId,
                                       @Param("team") String team,
                                       @Param("seeAllTeams") boolean seeAllTeams,
                                       Pageable pageable);

    // 일반(비고정) 게시글의 커서 기반(No-Offset) 목록 조회: 정렬 기준이 p.id 하나뿐이라 커서(p.id < :cursorId)와 정확히 대응함.
    @Query("""
        SELECT new com.company.cms.domain.post.dto.PostSummary(
            p.id, p.title, p.tag, p.team, p.summary, p.viewCount, p.isPinned, p.publishedAt,
            p.category.name, p.category.accessLevel,
            CASE WHEN p.tag = com.company.cms.domain.post.entity.PostTag.ANONYMOUS THEN '익명' ELSE p.author.fullName END)
        FROM Post p
        JOIN p.category
        JOIN p.author
        WHERE p.deletedAt IS NULL
          AND p.status = com.company.cms.domain.post.entity.PostStatus.PUBLISHED
          AND p.isPinned = false
          AND p.category.accessLevel IN :allowedAccessLevels
          AND (:categoryId IS NULL OR p.category.id = :categoryId)
          AND (:cursorId IS NULL OR p.id < :cursorId)
          AND (p.team IS NULL OR :seeAllTeams = true OR p.team = :team)
        ORDER BY p.id DESC
        """)
    List<PostSummary> findPostsByCursor(@Param("allowedAccessLevels") List<CategoryAccessLevel> allowedAccessLevels,
                                         @Param("categoryId") Long categoryId,
                                         @Param("cursorId") Long cursorId,
                                         @Param("team") String team,
                                         @Param("seeAllTeams") boolean seeAllTeams,
                                         Pageable pageable);

    // 키워드(제목+본문) 검색: MySQL FULLTEXT 인덱스(ft_posts_title_content) 기반. JPQL은 MATCH/AGAINST를 지원하지 않아 네이티브 쿼리로 작성.
    // 정렬은 관련도가 아니라 id DESC로 고정 — 커서 기반(No-Offset) 페이징이 성립하려면 정렬 기준이 커서 컬럼과 일치해야 하기 때문에,
    // 검색 결과에서는 고정글 우선 노출을 적용하지 않고 순수 최신순으로만 반환한다.
    @Query(value = """
        SELECT p.post_id, p.title, p.tag, p.team, p.summary, p.view_count, p.is_pinned, p.published_at,
               c.name, c.access_level, CASE WHEN p.tag = 'ANONYMOUS' THEN '익명' ELSE u.full_name END
        FROM posts p
        JOIN categories c ON c.category_id = p.category_id
        JOIN users u ON u.user_id = p.author_id
        WHERE p.deleted_at IS NULL
          AND p.status = 'PUBLISHED'
          AND c.access_level IN (:allowedAccessLevels)
          AND (:categoryId IS NULL OR p.category_id = :categoryId)
          AND (:cursorId IS NULL OR p.post_id < :cursorId)
          AND (p.team IS NULL OR :seeAllTeams = true OR p.team = :team)
          AND MATCH(p.title, p.content) AGAINST (:keyword IN NATURAL LANGUAGE MODE)
        ORDER BY p.post_id DESC
        """, nativeQuery = true)
    List<Object[]> searchPostsByCursor(@Param("allowedAccessLevels") List<String> allowedAccessLevels,
                                        @Param("categoryId") Long categoryId,
                                        @Param("cursorId") Long cursorId,
                                        @Param("keyword") String keyword,
                                        @Param("team") String team,
                                        @Param("seeAllTeams") boolean seeAllTeams,
                                        Pageable pageable);

    // 번호 기반 페이지 목록(공지사항·게시판 화면용). 고정글이 먼저, 그 다음 최신순.
    // 커서 목록(findPostsByCursor)과 달리 전체 건수를 함께 세어 페이지 번호를 그릴 수 있다.
    // tag 를 주면 그 말머리(일반게시판/익명게시판 등)만 센다. scope 는 공지사항의 전체 공지(ALL)/팀 공지(TEAM) 탭 (null 이면 둘 다)
    @Query(value = """
        SELECT new com.company.cms.domain.post.dto.PostSummary(
            p.id, p.title, p.tag, p.team, p.summary, p.viewCount, p.isPinned, p.publishedAt,
            p.category.name, p.category.accessLevel,
            CASE WHEN p.tag = com.company.cms.domain.post.entity.PostTag.ANONYMOUS THEN '익명' ELSE p.author.fullName END)
        FROM Post p
        JOIN p.category
        JOIN p.author
        WHERE p.deletedAt IS NULL
          AND p.status = com.company.cms.domain.post.entity.PostStatus.PUBLISHED
          AND p.category.accessLevel IN :allowedAccessLevels
          AND (:categoryId IS NULL OR p.category.id = :categoryId)
          AND (:tag IS NULL OR p.tag = :tag)
          AND (p.team IS NULL OR :seeAllTeams = true OR p.team = :team)
          AND (:scope IS NULL OR (:scope = 'ALL' AND p.team IS NULL) OR (:scope = 'TEAM' AND p.team IS NOT NULL))
          AND (:teamFilter IS NULL OR p.team = :teamFilter)
        ORDER BY p.isPinned DESC, p.id DESC
        """,
        countQuery = """
        SELECT COUNT(p) FROM Post p
        WHERE p.deletedAt IS NULL
          AND p.status = com.company.cms.domain.post.entity.PostStatus.PUBLISHED
          AND p.category.accessLevel IN :allowedAccessLevels
          AND (:categoryId IS NULL OR p.category.id = :categoryId)
          AND (:tag IS NULL OR p.tag = :tag)
          AND (p.team IS NULL OR :seeAllTeams = true OR p.team = :team)
          AND (:scope IS NULL OR (:scope = 'ALL' AND p.team IS NULL) OR (:scope = 'TEAM' AND p.team IS NOT NULL))
          AND (:teamFilter IS NULL OR p.team = :teamFilter)
        """)
    Page<PostSummary> findPage(@Param("allowedAccessLevels") List<CategoryAccessLevel> allowedAccessLevels,
                               @Param("categoryId") Long categoryId,
                               @Param("tag") PostTag tag,
                               @Param("team") String team,
                               @Param("seeAllTeams") boolean seeAllTeams,
                               @Param("scope") String scope,
                               @Param("teamFilter") String teamFilter,
                               Pageable pageable);

    // 번호 페이지 검색(공지사항·게시판 검색창): 제목·본문에 검색어가 든 글, 최신순. findPage 와 같은 조건에 검색 조건만 더한다.
    // 한글·숫자 단어는 전문 인덱스(ngram)로 찾고(searchPageFulltext), 그 밖(한 글자·영문 등)은 LIKE 로 찾는다(searchPageLike)
    String SEARCH_PAGE_FROM = """
        FROM posts p
        JOIN categories c ON c.category_id = p.category_id
        JOIN users u ON u.user_id = p.author_id
        WHERE p.deleted_at IS NULL
          AND p.status = 'PUBLISHED'
          AND c.access_level IN (:allowedAccessLevels)
          AND (:categoryId IS NULL OR p.category_id = :categoryId)
          AND (:tag IS NULL OR p.tag = :tag)
          AND (p.team IS NULL OR :seeAllTeams = true OR p.team = :team)
          AND (:scope IS NULL OR (:scope = 'ALL' AND p.team IS NULL) OR (:scope = 'TEAM' AND p.team IS NOT NULL))
          AND (:teamFilter IS NULL OR p.team = :teamFilter)
          AND MATCH(p.title, p.content) AGAINST (:booleanQuery IN BOOLEAN MODE)
        """;

    @Query(value = """
        SELECT p.post_id, p.title, p.tag, p.team, p.summary, p.view_count, p.is_pinned, p.published_at,
               c.name, c.access_level, CASE WHEN p.tag = 'ANONYMOUS' THEN '익명' ELSE u.full_name END
        """ + SEARCH_PAGE_FROM + " ORDER BY p.post_id DESC",
        countQuery = "SELECT COUNT(*) " + SEARCH_PAGE_FROM,
        nativeQuery = true)
    Page<Object[]> searchPageFulltext(@Param("allowedAccessLevels") List<String> allowedAccessLevels,
                                      @Param("categoryId") Long categoryId,
                                      @Param("tag") String tag,
                                      @Param("team") String team,
                                      @Param("seeAllTeams") boolean seeAllTeams,
                                      @Param("scope") String scope,
                                      @Param("teamFilter") String teamFilter,
                                      @Param("booleanQuery") String booleanQuery,
                                      Pageable pageable);

    String SEARCH_PAGE_LIKE_WHERE = """
        WHERE p.deletedAt IS NULL
          AND p.status = com.company.cms.domain.post.entity.PostStatus.PUBLISHED
          AND p.category.accessLevel IN :allowedAccessLevels
          AND (:categoryId IS NULL OR p.category.id = :categoryId)
          AND (:tag IS NULL OR p.tag = :tag)
          AND (p.team IS NULL OR :seeAllTeams = true OR p.team = :team)
          AND (:scope IS NULL OR (:scope = 'ALL' AND p.team IS NULL) OR (:scope = 'TEAM' AND p.team IS NOT NULL))
          AND (:teamFilter IS NULL OR p.team = :teamFilter)
          AND (LOWER(p.title) LIKE LOWER(CONCAT('%', :pattern, '%')) ESCAPE '!'
               OR LOWER(p.content) LIKE LOWER(CONCAT('%', :pattern, '%')) ESCAPE '!')
        """;

    @Query(value = """
        SELECT new com.company.cms.domain.post.dto.PostSummary(
            p.id, p.title, p.tag, p.team, p.summary, p.viewCount, p.isPinned, p.publishedAt,
            p.category.name, p.category.accessLevel,
            CASE WHEN p.tag = com.company.cms.domain.post.entity.PostTag.ANONYMOUS THEN '익명' ELSE p.author.fullName END)
        FROM Post p
        JOIN p.category
        JOIN p.author
        """ + SEARCH_PAGE_LIKE_WHERE + " ORDER BY p.id DESC",
        countQuery = "SELECT COUNT(p) FROM Post p " + SEARCH_PAGE_LIKE_WHERE)
    Page<PostSummary> searchPageLike(@Param("allowedAccessLevels") List<CategoryAccessLevel> allowedAccessLevels,
                                     @Param("categoryId") Long categoryId,
                                     @Param("tag") PostTag tag,
                                     @Param("team") String team,
                                     @Param("seeAllTeams") boolean seeAllTeams,
                                     @Param("scope") String scope,
                                     @Param("teamFilter") String teamFilter,
                                     @Param("pattern") String pattern,
                                     Pageable pageable);

    // 알림 카드용: 아직 열어 보지 않은 최근(since 이후) 공지. 목록의 N 표시와 같은 기준이고, 본인이 쓴 공지는 뺀다.
    // 팀 공지는 같은 부서(team)·관리자(seeAllTeams)에게만
    @Query("""
        SELECT new com.company.cms.domain.post.dto.PostSummary(
            p.id, p.title, p.tag, p.team, p.summary, p.viewCount, p.isPinned, p.publishedAt,
            p.category.name, p.category.accessLevel,
            CASE WHEN p.tag = com.company.cms.domain.post.entity.PostTag.ANONYMOUS THEN '익명' ELSE p.author.fullName END)
        FROM Post p
        JOIN p.category
        JOIN p.author
        WHERE p.deletedAt IS NULL
          AND p.status = com.company.cms.domain.post.entity.PostStatus.PUBLISHED
          AND p.category.slug = :categorySlug
          AND p.publishedAt > :since
          AND p.author.id <> :userId
          AND (p.team IS NULL OR :seeAllTeams = true OR p.team = :team)
          AND NOT EXISTS (SELECT 1 FROM PostRead r WHERE r.id.postId = p.id AND r.id.userId = :userId)
        ORDER BY p.publishedAt DESC
        """)
    List<PostSummary> findUnreadRecentNotices(@Param("categorySlug") String categorySlug,
                                               @Param("userId") Long userId,
                                               @Param("since") java.time.LocalDateTime since,
                                               @Param("team") String team,
                                               @Param("seeAllTeams") boolean seeAllTeams);

    // 계정 삭제 가능 여부 판단용: 게시글 작성자로 남아 있으면 삭제할 수 없다 (posts.author_id NOT NULL)
    @Query("SELECT COUNT(p) > 0 FROM Post p WHERE p.author.id = :userId")
    boolean existsByAuthorId(@Param("userId") Long userId);
}
