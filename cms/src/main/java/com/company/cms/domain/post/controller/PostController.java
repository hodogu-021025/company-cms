package com.company.cms.domain.post.controller;

import com.company.cms.common.dto.PageResponse;
import com.company.cms.common.security.AuthenticatedUser;
import com.company.cms.domain.post.dto.PostCreateRequest;
import com.company.cms.domain.post.dto.PostDetailResponse;
import com.company.cms.domain.post.dto.PostSummary;
import com.company.cms.domain.post.dto.PostUpdateRequest;
import com.company.cms.domain.post.entity.Post;
import com.company.cms.domain.post.entity.PostTag;
import com.company.cms.domain.post.service.PostAttachmentService;
import com.company.cms.domain.post.service.PostService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;

@RestController
@RequestMapping("/api/posts")
@RequiredArgsConstructor
public class PostController {

    private final PostService postService;
    private final PostAttachmentService postAttachmentService;

    // 카테고리는 id 나 slug 로 받는다 (프론트가 id 를 알려고 /categories 를 먼저 부르지 않게). 모르는 slug 면 빈 목록
    @GetMapping
    public ResponseEntity<List<PostSummary>> list(
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) String categorySlug,
            @RequestParam(required = false) Long cursor,
            @RequestParam(required = false, defaultValue = "20") int size,
            @RequestParam(required = false) String keyword,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        if (hasText(categorySlug)) {
            Optional<Long> resolved = postService.categoryIdBySlug(categorySlug);
            if (resolved.isEmpty()) return ResponseEntity.ok(List.of());
            categoryId = resolved.get();
        }
        Set<String> roles = rolesOf(currentUser);
        if (hasText(keyword)) {
            return ResponseEntity.ok(postService.searchPosts(keyword, categoryId, cursor, size, roles, viewerId(currentUser)));
        }
        return ResponseEntity.ok(postService.listPosts(categoryId, cursor, size, roles, viewerId(currentUser)));
    }

    // 공지사항 팀 공지 탭의 팀 목록 (직원에게는 모든 부서, 그 밖에는 빈 목록)
    @GetMapping("/notice-teams")
    public ResponseEntity<List<String>> noticeTeams(@AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(postService.noticeTeams(rolesOf(currentUser), viewerId(currentUser)));
    }

    // 번호 페이지 목록(공지사항·게시판 화면). 커서 목록(GET /api/posts)은 미리보기·더보기 용도로 그대로 둔다.
    @GetMapping("/page")
    public ResponseEntity<PageResponse<PostSummary>> page(
            @RequestParam(required = false) Long categoryId,
            @RequestParam(required = false) String categorySlug,
            @RequestParam(required = false) PostTag tag,
            // 공지사항의 전체 공지(all)/팀 공지(team) 탭. 없으면 볼 수 있는 것 전부
            @RequestParam(required = false) String scope,
            // 팀 공지 탭에서 고른 팀 (부서 이름)
            @RequestParam(required = false) String team,
            // true 면 보는 사람의 부서 팀 공지만 (인트라넷 홈의 "팀 공지" 칸). 부서가 없으면 빈 목록
            @RequestParam(defaultValue = "false") boolean myTeam,
            // 검색창: 제목·본문에 이 말이 든 글만 (최신순)
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "" + PostService.DEFAULT_LIST_PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        if (hasText(categorySlug)) {
            Optional<Long> resolved = postService.categoryIdBySlug(categorySlug);
            if (resolved.isEmpty()) {
                return ResponseEntity.ok(PageResponse.from(Page.empty(PageRequest.of(Math.max(page, 0), Math.max(size, 1))), Function.identity()));
            }
            categoryId = resolved.get();
        }
        if (myTeam) {
            team = postService.departmentOf(viewerId(currentUser));
            if (team == null) {
                return ResponseEntity.ok(PageResponse.from(Page.empty(PageRequest.of(Math.max(page, 0), Math.max(size, 1))), Function.identity()));
            }
        }
        return ResponseEntity.ok(PageResponse.from(postService.pagePosts(categoryId, tag, scope, team, q, page, size, rolesOf(currentUser), viewerId(currentUser)), Function.identity()));
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    // 내 글(임시저장 포함). 임시저장 글이 먼저 오고, 번호 페이지로 잘라 준다.
    @GetMapping("/my")
    public ResponseEntity<PageResponse<PostSummary>> myPosts(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "" + PostService.DEFAULT_LIST_PAGE_SIZE) int size,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        return ResponseEntity.ok(PageResponse.from(postService.listMyPosts(currentUser.userId(), page, size), Function.identity()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<PostDetailResponse> get(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        Post post = postService.getPost(id, rolesOf(currentUser), viewerId(currentUser));
        // 익명게시판 글의 작성자는 본인·관리자에게만 보인다
        return ResponseEntity.ok(PostDetailResponse.from(post, currentUser == null ? null : currentUser.userId(), currentUser != null && currentUser.isAdmin()));
    }

    @PostMapping
    public ResponseEntity<Map<String, Long>> create(
            @Valid @RequestBody PostCreateRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        // 공지사항은 직원·관리자만 쓴다 (화면은 직원에게만 "공지 작성"을 보이지만 서버가 최종 확인).
        // 그 밖의 게시판은 그 게시판을 읽을 수 있는 사람만 쓴다 (PostService.createPost)
        if (!currentUser.isEmployee() && postService.categoryIdBySlug(PostService.NOTICE_CATEGORY_SLUG).filter(id -> id.equals(request.categoryId())).isPresent()) {
            throw new AccessDeniedException("공지사항은 직원만 쓸 수 있습니다.");
        }
        Long postId = postService.createPost(currentUser.userId(), currentUser.roles(), request.categoryId(),
                request.title(), request.tag(), request.team(), request.content(), request.summary(), request.status());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("postId", postId));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Void> update(
            @PathVariable Long id,
            @Valid @RequestBody PostUpdateRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        postService.updatePost(id, currentUser.userId(), currentUser.isAdmin(),
                request.title(), request.tag(), request.team(), request.content(), request.summary());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        postService.deletePost(id, currentUser.userId(), currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/publish")
    public ResponseEntity<Void> publish(
            @PathVariable Long id,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        postService.publish(id, currentUser.userId(), currentUser.isAdmin());
        return ResponseEntity.noContent().build();
    }

    @PostMapping(value = "/{id}/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Long>> uploadAttachment(
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file,
            @AuthenticationPrincipal AuthenticatedUser currentUser) {
        Long attachmentId =
                postAttachmentService.uploadAttachment(id, currentUser.userId(), currentUser.isAdmin(), file);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("attachmentId", attachmentId));
    }

    private Set<String> rolesOf(AuthenticatedUser currentUser) {
        return currentUser == null ? Set.of() : currentUser.roles();
    }

    private static Long viewerId(AuthenticatedUser currentUser) {
        return currentUser == null ? null : currentUser.userId();
    }
}
