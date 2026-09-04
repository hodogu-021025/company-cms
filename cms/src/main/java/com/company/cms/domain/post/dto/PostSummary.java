package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.CategoryAccessLevel;

import java.time.LocalDateTime;

public record PostSummary(
        Long id,
        String title,
        String summary,
        Long viewCount,
        boolean pinned,
        LocalDateTime publishedAt,
        String categoryName,
        CategoryAccessLevel categoryAccessLevel,
        String authorName
) {
}
