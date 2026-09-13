package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.entity.PostTag;

import java.time.LocalDateTime;

// 목록용 글 요약. 익명게시판 글의 authorName 은 "익명"으로 내려간다 (repository 의 CASE 식).
public record PostSummary(
        Long id,
        String title,
        PostTag tag,
        String summary,
        Long viewCount,
        boolean pinned,
        LocalDateTime publishedAt,
        String categoryName,
        CategoryAccessLevel categoryAccessLevel,
        String authorName
) {
}
