package com.company.cms.domain.post.dto;

import java.time.LocalDateTime;

// 댓글 한 건. 목록은 쓴 순서대로 평평하게 내려가고, 답글은 parentId 로 원 댓글 아래에 모은다.
//  - 익명게시판 글: anonymousLabel 이 "글쓴이" 또는 "익명1"·"익명2"… (글 안에서 같은 사람은 같은 번호).
//    실명(authorId·authorName)은 본인·관리자에게만 실린다
//  - 그 밖의 글: anonymousLabel 은 null, authorName 이 실명
//  - 지운 댓글: content 는 안내 문구이고 작성자 정보는 비운다 (답글이 달려 자리만 지키는 경우)
public record PostCommentResponse(
        Long id,
        Long parentId,
        String content,
        LocalDateTime createdAt,
        LocalDateTime editedAt,
        boolean deleted,
        Long authorId,
        String authorName,
        String anonymousLabel,
        // 요청한 사람이 쓴 댓글
        boolean mine,
        boolean editable,
        boolean deletable
) {
}
