package com.company.cms.domain.post.event;

// 공지사항(slug=notice 카테고리) 글이 게시됐을 때 PostService 가 발행한다. 사내 채팅이 받아 전체 방에 알린다.
public record NoticePublishedEvent(Long postId, Long authorId, String title, String summary) {
}
