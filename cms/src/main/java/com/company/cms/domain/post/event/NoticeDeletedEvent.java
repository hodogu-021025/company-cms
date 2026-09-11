package com.company.cms.domain.post.event;

// 공지사항 글이 삭제됐을 때 PostService 가 발행한다. 사내 채팅이 받아 그 공지의 알림 카드를 "삭제된 공지"로 바꾼다.
public record NoticeDeletedEvent(Long postId) {
}
