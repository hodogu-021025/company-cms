package com.company.cms.domain.post.dto;

import com.company.cms.domain.post.entity.CategoryAccessLevel;
import com.company.cms.domain.post.entity.PostTag;

import java.time.LocalDateTime;

// 목록용 글 요약. 익명게시판 글의 authorName 은 "익명"으로 내려간다 (repository 의 CASE 식).
// team 은 팀 공지의 부서 이름 (전체 공지·게시판 글은 null).
// unread 는 "로그인한 사용자가 아직 열어 보지 않은, 게시 3일 안의 글"(목록의 N 표시). 조회 뒤 PostService 가 채운다.
public record PostSummary(
        Long id,
        String title,
        PostTag tag,
        String team,
        String summary,
        Long viewCount,
        boolean pinned,
        LocalDateTime publishedAt,
        String categoryName,
        CategoryAccessLevel categoryAccessLevel,
        String authorName,
        boolean unread
) {

    // JPQL 생성자 프로젝션과 네이티브 검색이 쓰는 생성자. unread 는 나중에 withUnread 로 채운다
    public PostSummary(Long id, String title, PostTag tag, String team, String summary, Long viewCount, boolean pinned,
                       LocalDateTime publishedAt, String categoryName, CategoryAccessLevel categoryAccessLevel, String authorName) {
        this(id, title, tag, team, summary, viewCount, pinned, publishedAt, categoryName, categoryAccessLevel, authorName, false);
    }

    public PostSummary withUnread(boolean value) {
        return value == unread ? this : new PostSummary(id, title, tag, team, summary, viewCount, pinned, publishedAt, categoryName, categoryAccessLevel, authorName, value);
    }
}
