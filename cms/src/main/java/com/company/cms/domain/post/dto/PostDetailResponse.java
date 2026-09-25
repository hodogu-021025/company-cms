package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.Post;
import com.company.cms.domain.post.entity.PostStatus;
import com.company.cms.domain.post.entity.PostTag;

import java.time.LocalDateTime;
import java.util.List;

public record PostDetailResponse(
        Long id,
        String title,
        PostTag tag,
        // 팀 공지의 부서 이름 (전체 공지·게시판 글은 null)
        String team,
        String content,
        String summary,
        Long viewCount,
        boolean pinned,
        PostStatus status,
        LocalDateTime publishedAt,
        Long categoryId,
        // 프론트가 "공지인지"를 알려고 /categories 를 따로 부르지 않게 slug 도 준다
        String categorySlug,
        String categoryName,
        // 익명게시판 글은 본인·관리자가 아니면 null / "익명"
        Long authorId,
        String authorName,
        List<AttachmentResponse> attachments
) {

    public static final String ANONYMOUS_AUTHOR = "익명";

    public static PostDetailResponse from(Post post, Long viewerId, boolean viewerIsAdmin) {
        boolean owner = viewerId != null && viewerId.equals(post.getAuthor().getId());
        boolean hideAuthor = post.isAnonymous() && !owner && !viewerIsAdmin;
        return new PostDetailResponse(
                post.getId(),
                post.getTitle(),
                post.getTag(),
                post.getTeam(),
                post.getContent(),
                post.getSummary(),
                post.getViewCount(),
                post.isPinned(),
                post.getStatus(),
                post.getPublishedAt(),
                post.getCategory().getId(),
                post.getCategory().getSlug(),
                post.getCategory().getName(),
                hideAuthor ? null : post.getAuthor().getId(),
                hideAuthor ? ANONYMOUS_AUTHOR : post.getAuthor().getFullName(),
                post.getAttachments().stream().map(AttachmentResponse::from).toList()
        );
    }
}
