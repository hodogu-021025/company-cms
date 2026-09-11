package com.company.cms.domain.post.event;

// 게시된 공지사항 글의 제목·요약이 수정됐을 때 PostService 가 발행한다. 사내 채팅이 받아 알림 카드 내용을 맞춘다.
public record NoticeUpdatedEvent(Long postId, String title, String summary) {
}
