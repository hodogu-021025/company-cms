package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.Post;
import com.company.cms.domain.post.entity.PostStatus;

import java.time.LocalDateTime;
import java.util.List;

public record PostDetailResponse(
        Long id,
        String title,
        String content,
        String summary,
        Long viewCount,
        boolean pinned,
        PostStatus status,
        LocalDateTime publishedAt,
        Long categoryId,
        String categoryName,
        Long authorId,
        String authorName,
        List<AttachmentResponse> attachments
) {

    public static PostDetailResponse from(Post post) {
        return new PostDetailResponse(
                post.getId(),
                post.getTitle(),
                post.getContent(),
                post.getSummary(),
                post.getViewCount(),
                post.isPinned(),
                post.getStatus(),
                post.getPublishedAt(),
                post.getCategory().getId(),
                post.getCategory().getName(),
                post.getAuthor().getId(),
                post.getAuthor().getFullName(),
                post.getAttachments().stream().map(AttachmentResponse::from).toList()
        );
    }
}
