package com.company.cms.domain.post.event;

// 댓글이 달렸을 때 PostCommentService 가 발행한다. CommentNotifier 가 글쓴이(내 글에 댓글)와 답한 댓글의 작성자(내 댓글에 답글)에게 알린다.
//  - commenterLabel: 알림에 보일 댓글 작성자. 익명게시판 글이면 "익명"(실명이 새지 않게), 아니면 실명
//  - parentAuthorId: 답글이면 답한 그 댓글의 작성자 (답글에 답했으면 그 답글의 작성자), 아니면 null
public record CommentPostedEvent(Long postId, String postTitle, Long commenterId, String commenterLabel, String excerpt,
                                 Long postAuthorId, Long parentAuthorId) {
}
