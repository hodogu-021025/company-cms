package com.company.cms.domain.post.service;

import com.company.cms.domain.post.dto.PostCommentResponse;
import com.company.cms.domain.post.entity.Post;
import com.company.cms.domain.post.entity.PostComment;
import com.company.cms.domain.post.entity.PostStatus;
import com.company.cms.domain.post.event.CommentPostedEvent;
import com.company.cms.domain.post.repository.PostCommentRepository;
import com.company.cms.domain.user.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

// 공지·게시글 댓글. 글을 볼 수 있는 사람만 댓글을 보고 쓴다 (PostService.readablePost: 카테고리 등급 + 팀 공지 부서).
// 답글은 한 단계만: 답글에 답하면 같은 원 댓글 아래에 붙는다. 고치기는 본인만, 지우기는 본인·관리자.
// 익명게시판 글의 댓글은 "글쓴이" / "익명1"·"익명2"… 로 보이고 실명은 본인·관리자에게만 간다
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PostCommentService {

    public static final String AUTHOR_LABEL = "글쓴이";

    private final PostCommentRepository commentRepository;
    private final PostService postService;
    private final UserRepository userRepository;
    private final ApplicationEventPublisher eventPublisher;

    // 알림 본문에 싣는 댓글 앞부분 길이
    private static final int EXCERPT_LENGTH = 80;

    // 쿼리: 글(1) + 댓글·작성자(1)
    public List<PostCommentResponse> list(Long postId, Set<String> viewerRoles, Long viewerId) {
        Post post = postService.readablePost(postId, viewerRoles, viewerId);
        return toResponses(post, commentRepository.findAllByPostIdWithAuthor(postId), viewerId, viewerRoles.contains("ROLE_ADMIN"));
    }

    @Transactional
    public PostCommentResponse create(Long postId, Long userId, Set<String> roles, String content, Long parentId) {
        Post post = postService.readablePost(postId, roles, userId);
        if (post.getStatus() != PostStatus.PUBLISHED) {
            throw new IllegalArgumentException("게시된 글에만 댓글을 달 수 있습니다.");
        }
        PostComment parent = null;
        // 답글 알림을 받을 사람: 답한 그 댓글의 작성자 (답글에 답했으면 원 댓글 작성자가 아니라 그 답글 작성자)
        Long answeredAuthorId = null;
        if (parentId != null) {
            parent = commentRepository.findById(parentId)
                    .filter(c -> c.getPost().getId().equals(postId))
                    .orElseThrow(() -> new IllegalArgumentException("답글을 달 댓글을 찾을 수 없습니다."));
            if (parent.isDeleted()) {
                throw new IllegalArgumentException("삭제된 댓글에는 답글을 달 수 없습니다.");
            }
            answeredAuthorId = parent.getAuthor().getId();
            // 한 단계만: 답글에 답하면 원 댓글 아래에 붙인다
            if (parent.getParent() != null) parent = parent.getParent();
        }
        PostComment saved = commentRepository.save(new PostComment(post, userRepository.getReferenceById(userId), parent, content.strip()));
        // 글쓴이·답한 댓글의 작성자에게 알림 (CommentNotifier). 익명게시판 글이면 실명 대신 "익명"으로
        String commenterLabel = post.isAnonymous() ? "익명" : userRepository.findById(userId).map(u -> u.getFullName()).orElse("직원");
        eventPublisher.publishEvent(new CommentPostedEvent(post.getId(), post.getTitle(), userId, commenterLabel, excerpt(saved.getContent()),
                post.getAuthor().getId(), answeredAuthorId));
        return responseFor(post, saved.getId(), userId, roles);
    }

    @Transactional
    public PostCommentResponse update(Long postId, Long commentId, Long userId, Set<String> roles, String content) {
        PostComment comment = requireComment(postId, commentId);
        // 글은 여기서 읽은 것을 그대로 쓴다 (comment.getPost() 는 아직 안 읽은 프록시라 다시 읽게 된다)
        Post post = postService.readablePost(postId, roles, userId);
        if (!comment.getAuthor().getId().equals(userId)) {
            throw new AccessDeniedException("내가 쓴 댓글만 고칠 수 있습니다.");
        }
        if (comment.isDeleted()) {
            throw new IllegalArgumentException("삭제된 댓글입니다.");
        }
        LocalDateTime now = LocalDateTime.now();
        if (!comment.isEditableAt(now)) {
            throw new IllegalArgumentException("댓글은 쓴 지 " + PostComment.EDIT_WINDOW.toMinutes() + "분 안에만 고칠 수 있습니다.");
        }
        comment.edit(content.strip(), now);
        return responseFor(post, commentId, userId, roles);
    }

    @Transactional
    public void delete(Long postId, Long commentId, Long userId, Set<String> roles) {
        PostComment comment = requireComment(postId, commentId);
        postService.readablePost(postId, roles, userId);
        if (!comment.getAuthor().getId().equals(userId) && !roles.contains("ROLE_ADMIN")) {
            throw new AccessDeniedException("내가 쓴 댓글만 지울 수 있습니다.");
        }
        if (!comment.isDeleted()) comment.softDelete(LocalDateTime.now());
    }

    private PostComment requireComment(Long postId, Long commentId) {
        return commentRepository.findById(commentId)
                .filter(c -> c.getPost().getId().equals(postId))
                .orElseThrow(() -> new EntityNotFoundException("댓글을 찾을 수 없습니다."));
    }

    // 쓰거나 고친 댓글 하나의 응답. 익명 번호는 글 전체 순서로 정해지므로 목록을 다시 만들어 그 댓글을 고른다
    private PostCommentResponse responseFor(Post post, Long commentId, Long viewerId, Set<String> roles) {
        return toResponses(post, commentRepository.findAllByPostIdWithAuthor(post.getId()), viewerId, roles.contains("ROLE_ADMIN")).stream()
                .filter(r -> r.id().equals(commentId))
                .findFirst()
                .orElseThrow();
    }

    private static String excerpt(String content) {
        String oneLine = content.replaceAll("\s+", " ").strip();
        return oneLine.length() > EXCERPT_LENGTH ? oneLine.substring(0, EXCERPT_LENGTH) + "…" : oneLine;
    }

    private List<PostCommentResponse> toResponses(Post post, List<PostComment> comments, Long viewerId, boolean viewerIsAdmin) {
        boolean anonymous = post.isAnonymous();
        LocalDateTime now = LocalDateTime.now();
        Long postAuthorId = post.getAuthor().getId();
        // 익명 번호: 글쓴이를 뺀 사람마다 처음 댓글을 쓴 순서로 1, 2, … (지운 댓글도 번호는 그대로 둔다)
        Map<Long, Integer> anonymousNumbers = new HashMap<>();
        for (PostComment c : comments) {
            Long authorId = c.getAuthor().getId();
            if (!authorId.equals(postAuthorId)) anonymousNumbers.putIfAbsent(authorId, anonymousNumbers.size() + 1);
        }
        // 지운 댓글은 살아 있는 답글이 있을 때만 자리를 남긴다. 지운 답글은 뺀다
        Set<Long> parentsWithLiveReplies = new HashSet<>();
        for (PostComment c : comments) {
            if (c.getParent() != null && !c.isDeleted()) parentsWithLiveReplies.add(c.getParent().getId());
        }
        return comments.stream()
                .filter(c -> !c.isDeleted() || (c.getParent() == null && parentsWithLiveReplies.contains(c.getId())))
                .map(c -> {
                    Long authorId = c.getAuthor().getId();
                    boolean mine = authorId.equals(viewerId);
                    boolean deleted = c.isDeleted();
                    String label = !anonymous || deleted ? null
                            : authorId.equals(postAuthorId) ? AUTHOR_LABEL : "익명" + anonymousNumbers.get(authorId);
                    boolean showRealName = !deleted && (!anonymous || mine || viewerIsAdmin);
                    return new PostCommentResponse(
                            c.getId(),
                            c.getParent() == null ? null : c.getParent().getId(),
                            c.getContent(),
                            c.getCreatedAt(),
                            c.getEditedAt(),
                            deleted,
                            showRealName ? authorId : null,
                            showRealName ? c.getAuthor().getFullName() : null,
                            label,
                            mine,
                            mine && c.isEditableAt(now),
                            (mine || viewerIsAdmin) && !deleted);
                })
                .toList();
    }
}
